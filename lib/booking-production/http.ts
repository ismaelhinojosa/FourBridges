import {isIP} from "node:net";
import {timingSafeEqual} from "node:crypto";
import {validAppointmentTime,scheduleDays,CONSULTATION_MINUTES} from "../appointment-policy";
import {productionBookingConfig} from "./config";
import {createBookingStore} from "./store";
import {createProductionCalendar,ProductionSlotOccupied,ProductionMeetPending,ProductionMeetFailed} from "./calendar";
import {validAdminLink,bookingRateHash} from "./action-links";
import {processProductionMail} from "./mail";

type Config=ReturnType<typeof productionBookingConfig>;
type Store=ReturnType<typeof createBookingStore>;
type Calendar=ReturnType<typeof createProductionCalendar>;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const email=/^[^\s@<>,;:"\\]+@[^\s@<>,;:"\\]+\.[^\s@<>,;:"\\]+$/;
const basicHeaders={"Cache-Control":"no-store, private","Referrer-Policy":"strict-origin","X-Content-Type-Options":"nosniff"};
const response=(body:object,status=200)=>Response.json(body,{status,headers:basicHeaders});
const fail=(code:string,status:number)=>response({success:false,code},status);
const disabled=()=>fail("unavailable",404);
class InvalidBody extends Error {}
async function readJSON(request:Request,limit=24576):Promise<Record<string,unknown>>{
  if(!request.headers.get("content-type")?.startsWith("application/json")||!request.body)throw new InvalidBody();
  const length=request.headers.get("content-length");if(length&&(!/^\d+$/.test(length)||Number(length)>limit))throw new InvalidBody();
  const reader=request.body.getReader();const chunks:Uint8Array[]=[];let total=0;
  try {
    while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit){await reader.cancel();throw new InvalidBody();}chunks.push(value);}
    const bytes=new Uint8Array(total);let at=0;for(const c of chunks){bytes.set(c,at);at+=c.length;}
    const parsed:unknown=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
    if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw new InvalidBody();
    return parsed as Record<string,unknown>;
  }catch{throw new InvalidBody();}finally{reader.releaseLock();}
}
const sameOrigin=(r:Request,c:Config)=>r.headers.get("origin")===c.origin;
const trustedIP=(r:Request)=>{const ip=r.headers.get("x-vercel-forwarded-for")?.trim()??"";return isIP(ip)?ip:null;};
const cronAuthorized=(r:Request,c:Config)=>{const supplied=r.headers.get("authorization")??"",expected="Bearer "+c.schedulerSecret;return supplied.length===expected.length&&Buffer.byteLength(supplied)===Buffer.byteLength(expected)&&timingSafeEqual(Buffer.from(supplied),Buffer.from(expected));};
function textField(value:unknown,max:number,optional=false,lines=false){
  if(typeof value!=="string")throw new InvalidBody();
  const s=value.trim();
  if((!optional&&!s)||s.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(s)||(!lines&&/[\r\n\t]/.test(s)))throw new InvalidBody();
  return s;
}
export async function verifyTurnstile(token:string,ip:string,c:Config,request:typeof fetch=fetch){
  const r=await request("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",
    headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({secret:c.turnstileSecret,response:token,remoteip:ip}),
    cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
  if(!r.ok)throw Error("Challenge service unavailable");
  const data=await r.json();
  return data.success===true&&data.hostname===new URL(c.origin).hostname&&data.action==="booking_request";
}
type Reservation={id:string;state:string;start_ms:number;expires_ms:number;mode:"video"|"phone";payment_verified_ms?:number|null;calendar_id?:string|null;event_id?:string|null;meet_url?:string|null};
function reservation(value:unknown,id:string):Reservation{
  if(!value||typeof value!=="object")throw Error("Invalid reservation");
  const r=value as Reservation;
  if(r.id!==id||!Number.isSafeInteger(r.start_ms)||!Number.isSafeInteger(r.expires_ms)||!["pending","approved","confirmed","rejected","expired"].includes(r.state)||!["video","phone"].includes(r.mode))throw Error("Invalid reservation");
  return r;
}
type Dependencies={config:(mode:"public"|"processing")=>Config;store:(c:Config)=>Store;calendar:(c:Config)=>Calendar;captcha:typeof verifyTurnstile;mail:typeof processProductionMail};
const defaults:Dependencies={config:mode=>productionBookingConfig(process.env,mode),store:c=>createBookingStore(c.database),calendar:c=>createProductionCalendar(c.google),captcha:verifyTurnstile,mail:processProductionMail};
function config(deps:Dependencies,mode:"public"|"processing"){try{return deps.config(mode);}catch{return null;}}
function requireOk(result:{ok:boolean}){if(!result.ok)throw Error("Database operation failed");}
export function createBookingHandlers(deps:Dependencies=defaults){
  // Short per-instance cache avoids repeated Calendar reads; reservations always recheck.
  let busyCache:{key:string;until:number;promise:Promise<number[]>}|undefined;
  async function getAvailability(c:Config){
    const key=c.database.url+"|"+c.google.calendarId;
    if(busyCache?.key===key&&busyCache.until>Date.now())return busyCache.promise;
    const slotTimes=scheduleDays(Date.now(),"Europe/Madrid").flat();
    const promise=(async()=>{
      const [db,google]=await Promise.all([deps.store(c).rpc({op:"busy"}),deps.calendar(c).busy(slotTimes)]);
      if(!db.ok||!Array.isArray(db.busy)||!db.busy.every(x=>Number.isSafeInteger(x)))throw Error();
      const slots=new Set(slotTimes);
      return [...new Set([...db.busy,...google])].filter(x=>slots.has(x));
    })();
    busyCache={key,until:Date.now()+15000,promise};
    try{return await promise;}catch(error){if(busyCache?.promise===promise)busyCache=undefined;throw error;}
  }
  return {
    publicConfig(){
      const c=config(deps,"public");
      return c?response({enabled:true,siteKey:c.turnstileSiteKey,stage:c.stage}):response({enabled:false});
    },
    async availability(){
      const c=config(deps,"public");if(!c)return disabled();
      try{return response({success:true,source:"google-booking",busyTimes:await getAvailability(c)});}catch{return fail("unavailable",503);}
    },
    async request(request:Request){
      const c=config(deps,"public");if(!c)return disabled();
      if(!sameOrigin(request,c))return fail("origin",403);
      const ip=trustedIP(request);if(!ip)return fail("unavailable",503);
      try{
        const body=await readJSON(request);
        const id=body.id,time=body.time,mode=body.mode,language=body.language;
        if(typeof id!=="string"||!uuid.test(id)||!validAppointmentTime(time)||body.duration!==CONSULTATION_MINUTES||
          (mode!=="video"&&mode!=="phone")||(language!=="es"&&language!=="en"&&language!=="pt"))throw new InvalidBody();
        const name=textField(body.name,100),clientEmail=textField(body.email,254),phone=textField(body.phone??"",32,true),
          subject=textField(body.subject,150),message=textField(body.message,3000,false,true),challenge=textField(body.challenge,2048);
        if(!email.test(clientEmail)||(phone&&!/^(?=.*\d)[+0-9 ().-]+$/.test(phone))||(mode==="phone"&&!phone))throw new InvalidBody();
        if(!(await deps.captcha(challenge,ip,c)))return fail("captcha",403);
        if((await deps.calendar(c).busy([time])).length)return fail("conflict",409);
        const result=await deps.store(c).rpc({op:"reserve",id,time,mode,name,email:clientEmail,phone,subject,message,language,ipHash:bookingRateHash(c.rateSecret,ip),holdMinutes:c.pendingHoldMinutes});
        if(!result.ok)return result.code==="conflict"?fail("conflict",409):result.code==="rate_limit"?fail("rate_limit",429):result.code==="invalid"?fail("invalid",400):fail("unavailable",503);
        if(result.state==="expired"||result.state==="rejected")return fail("conflict",409);
        busyCache=undefined;
        // Never expose reservation/contact objects or the signed administration links.
        return response({success:true,state:"received"},201);
      }catch(error){return error instanceof InvalidBody?fail("invalid",400):fail("unavailable",503);}
    },
    async manage(request:Request){
      const c=config(deps,"processing");if(!c)return disabled();
      if(!sameOrigin(request,c))return fail("origin",403);
      try{
        const body=await readJSON(request,4096);
        const id=body.id,phase=body.phase,expires=body.expires,token=body.token,action=body.action;
        if(typeof id!=="string"||!uuid.test(id)||typeof expires!=="number"||
          !validAdminLink(c.actionSecret,id,phase,expires,token)||(phase!=="review"&&phase!=="payment"))return fail("link",403);
        const store=deps.store(c);
        const inspected=await store.rpc({op:"inspect",id});
        if(!inspected.ok)return fail("link",404);
        const r=reservation(inspected.reservation,id),now=Date.now();
        const canApprove=phase==="review"&&r.state==="pending"&&r.expires_ms>now&&r.start_ms>now;
        const canReject=(canApprove||phase==="payment"&&r.state==="approved"&&r.expires_ms>now)&&!r.payment_verified_ms;
        const canVerify=phase==="payment"&&r.state==="approved"&&(!!r.payment_verified_ms||r.expires_ms>now&&r.start_ms>now);
        if(action==="inspect")return response({success:true,state:r.state,time:r.start_ms,mode:r.mode,deadline:r.expires_ms,
          paymentRecorded:!!r.payment_verified_ms,canApprove,canReject,canVerify,price:phase==="payment"?c.price:undefined,currency:phase==="payment"?c.currency:undefined,stage:c.stage});
        if(action==="approve"&&canApprove){
          if((await deps.calendar(c).busy([r.start_ms])).length)return fail("occupied",409);
          const result=await store.rpc({op:"approve",id,holdMinutes:c.paymentHoldMinutes});
          return result.ok?response({success:true,state:"approved"}):fail("conflict",409);
        }
        if(action==="reject"&&canReject&&body.confirmed===true){
          const result=await store.rpc({op:"reject",id});
          busyCache=undefined;
          return result.ok?response({success:true,state:"rejected"}):fail("conflict",409);
        }
        if(action!=="verify"||!canVerify||body.confirmed!==true)return fail("conflict",409);
        const begin=await store.rpc({op:"begin_confirmation",id,calendarId:c.google.calendarId});
        if(!begin.ok)return fail("conflict",409);
        if(begin.done===true)return response({success:true,state:"confirmed"});
        const lease=begin.lease;
        if(typeof lease!=="string"||!uuid.test(lease))throw Error();
        let finished=false;
        try{
          const booked=reservation(begin.reservation,id);
          if(typeof booked.calendar_id!=="string"||typeof booked.event_id!=="string")throw Error();
          const event=await deps.calendar(c).ensureEvent({id,start_ms:booked.start_ms,mode:booked.mode,event_id:booked.event_id,calendar_id:booked.calendar_id},async()=>{
            requireOk(await store.rpc({op:"mark_attempted",id,lease}));
          });
          requireOk(await store.rpc({op:"finish_confirmation",id,lease,meetUrl:event.meetUrl}));
          finished=true;busyCache=undefined;
          return response({success:true,state:"confirmed"});
        }catch(error){
          return response({success:false,paymentRecorded:true,code:error instanceof ProductionSlotOccupied?"occupied_after_payment":error instanceof ProductionMeetPending?"meet_pending":error instanceof ProductionMeetFailed?"meet_failed":"confirmation_pending"},409);
        }finally{
          if(!finished){try{await store.rpc({op:"release_confirmation",id,lease});}catch{/* persisted lease recovers after expiry */}}
        }
      }catch(error){return error instanceof InvalidBody?fail("invalid",400):fail("unavailable",503);}
    },
    async job(request:Request,maintenance=false){
      const c=config(deps,"processing");if(!c)return disabled();
      if(!cronAuthorized(request,c))return fail("authorization",403);
      try{
        const store=deps.store(c);
        if(maintenance){
          requireOk(await store.rpc({op:"expire"}));
          const result=await store.rpc({op:"purge",retentionDays:c.retentionDays});requireOk(result);
          return response({success:true});
        }
        const calendar=deps.calendar(c);
        const outcome=await deps.mail(store,c,r=>calendar.checkEvent(r));
        return response({success:true,outcome});
      }catch{return fail("unavailable",503);}
    },
  };
}
