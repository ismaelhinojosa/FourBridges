// Runs production adapter and local mail personalization checks with synthetic data, fetch and SMTP mocks.
// Does not load .env, call external APIs, or read any .fourbridges-local files.
const {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync}=require("node:fs");
const {tmpdir}=require("node:os");
const {join,dirname}=require("node:path");
const {spawnSync}=require("node:child_process");
const root=join(__dirname,".."),dir=mkdtempSync(join(tmpdir(),"fb-v9-test-"));
try {
  const paths=["lib/appointment-policy.ts","lib/google-availability.ts","lib/local-reservations.ts","lib/local-mail.ts","lib/contact-mail.ts","app/api/contact/route.ts",...["config","store","action-links","calendar","mail","http"].map(x=>"lib/booking-production/"+x+".ts")];
  for(const path of paths){
    const dest=join(dir,path);mkdirSync(dirname(dest),{recursive:true});
    const text=readFileSync(join(root,path),"utf8").replace(/(from ["'])(\.[^"']+)(["'])/g,"$1$2.ts$3");
    writeFileSync(dest,text);
  }
  mkdirSync(join(dir,"node_modules/nodemailer"),{recursive:true});
  writeFileSync(join(dir,"node_modules/nodemailer/package.json"),'{"name":"nodemailer","type":"module","exports":"./index.js"}');
  writeFileSync(join(dir,"node_modules/nodemailer/index.js"),'export default {createTransport(options){globalThis.smtpOptions=options;return {async sendMail(mail){globalThis.sentMail=mail;if(globalThis.smtpFail)throw Error("mock delivery failure");return {accepted:[mail.to]}}}}}');
  writeFileSync(join(dir,"test.mjs"),String.raw`
import assert from "node:assert/strict";
import {productionBookingConfig,bookingDatabaseConfig,BookingConfigError} from "./lib/booking-production/config.ts";
import {createBookingStore,BookingDatabaseUnavailable} from "./lib/booking-production/store.ts";
import {adminLink,validAdminLink,bookingRateHash} from "./lib/booking-production/action-links.ts";
import {createProductionCalendar,ProductionSlotOccupied} from "./lib/booking-production/calendar.ts";
import {createBookingHandlers,verifyTurnstile} from "./lib/booking-production/http.ts";
import {productionMail,processProductionMail} from "./lib/booking-production/mail.ts";
import {scheduleDays} from "./lib/appointment-policy.ts";
import {openLocalReservations,ReservationInvalid} from "./lib/local-reservations.ts";
import {describeMail,htmlTestMail} from "./lib/local-mail.ts";
import {DatabaseSync} from "node:sqlite";
import {existsSync,mkdirSync,writeFileSync} from "node:fs";
import {POST as contactPost} from "./app/api/contact/route.ts";
const env={NODE_ENV:"production",VERCEL_ENV:"production",BOOKING_ENABLED:"true",BOOKING_PROCESSING_ENABLED:"true",BOOKING_STAGE:"live",BOOKING_DB_URL:"https://fake.supabase.co",BOOKING_DB_SECRET:"sb_secret_"+"a".repeat(30),
BOOKING_ORIGIN:"https://example.invalid",BOOKING_ADMIN_EMAIL:"advisor@example.invalid",BOOKING_SMTP_HOST:"smtp.example.invalid",BOOKING_SMTP_PORT:"587",BOOKING_SMTP_USER:"sender@example.invalid",
BOOKING_SMTP_PASS:"fake-credential-only",BOOKING_FROM_EMAIL:"sender@example.invalid",BOOKING_GOOGLE_CALENDAR_ID:"calendar@example.invalid",BOOKING_GOOGLE_CLIENT_ID:"fake.apps.googleusercontent.com",
BOOKING_GOOGLE_CLIENT_SECRET:"fake-google-secret",BOOKING_GOOGLE_REFRESH_TOKEN:"fake-google-refresh-token",BOOKING_ACTION_SECRET:"a".repeat(64),BOOKING_RATE_SECRET:"b".repeat(64),CRON_SECRET:"c".repeat(64),
BOOKING_PENDING_HOLD_MINUTES:"120",BOOKING_PAYMENT_HOLD_MINUTES:"240",BOOKING_RETENTION_DAYS:"90",BOOKING_PRICE:"80.00",BOOKING_CURRENCY:"EUR",
BOOKING_TRANSFER_INSTRUCTIONS:"Fictional bank instructions only.",BOOKING_TURNSTILE_SITE_KEY:"fake_site_key",BOOKING_TURNSTILE_SECRET:"fake_secret_key"};
let passed=0;const pass=s=>{passed++;console.log("PASS",s)};
for(const e of [{...env,BOOKING_ENABLED:"false"},{...env,VERCEL_ENV:"preview"},{...env,NODE_ENV:"development"},{...env,BOOKING_PRICE:""},{...env,CRON_SECRET:env.BOOKING_RATE_SECRET}])assert.throws(()=>productionBookingConfig(e),BookingConfigError);
assert.throws(()=>bookingDatabaseConfig({...env,BOOKING_DB_URL:"https://not-supabase.invalid"}),BookingConfigError);
assert.throws(()=>bookingDatabaseConfig({...env,BOOKING_DB_SECRET:"sb_publishable_fake"}),BookingConfigError);
const conf=productionBookingConfig(env);pass("configuration fails closed for disabled/preview/missing or invalid secrets");
let dbCalls=0;
const db=createBookingStore(conf.database,async(url,init)=>{dbCalls++;assert.equal(url,"https://fake.supabase.co/rest/v1/rpc/fb_booking_v1");assert.equal(init.headers.apikey,env.BOOKING_DB_SECRET);assert.equal(init.headers.Authorization,undefined);assert.equal(init.redirect,"error");return Response.json({ok:true,schema:1});});
assert.equal((await db.rpc({op:"health"})).schema,1);
assert.deepEqual(await db.rpc({op:"reserve",time:Date.now()}),{ok:false,code:"invalid"});
assert.equal(dbCalls,1);pass("database adapter uses server secret and rejects invalid appointment time");
const dbFail=createBookingStore(conf.database,async()=>Response.json({error:"private"}, {status:500}));
await assert.rejects(()=>dbFail.rpc({op:"health"}),BookingDatabaseUnavailable);pass("database failure is sanitized");
const id="12345678-1234-1234-1234-123456789abc",expires=Date.now()+3600000;
const url=new URL(adminLink(conf.origin,conf.actionSecret,id,"review",expires)),token=new URLSearchParams(url.hash.slice(1)).get("token");
assert.equal(url.origin,conf.origin);assert.ok(validAdminLink(conf.actionSecret,id,"review",expires,token));
assert.equal(validAdminLink(conf.actionSecret,id,"payment",expires,token),false);
assert.equal(validAdminLink(conf.actionSecret,id,"review",expires+1,token),false);
assert.equal(validAdminLink(conf.actionSecret,id,"review",expires,token,expires),false);
assert.equal(bookingRateHash(conf.rateSecret,"192.0.2.1").length,64);pass("admin links bind phase, ID and expiration");
const time=scheduleDays(Date.now(),"Europe/Madrid").flat()[0],eventId="fb"+id.replace(/-/g,"");
const record={id,start_ms:time,mode:"video",calendar_id:conf.google.calendarId,event_id:eventId};
let external=null,writes=0,marked=0,occupied=false;
const fakeFetch=async(url,init)=>{
 if(url==="https://oauth2.googleapis.com/token")return Response.json({access_token:"fake",expires_in:3600});
 assert.equal(init.headers.Authorization,"Bearer fake");
 if(url==="https://www.googleapis.com/calendar/v3/freeBusy"){
  return Response.json({calendars:{[conf.google.calendarId]:{busy:occupied?[{start:new Date(time).toISOString(),end:new Date(time+3600000).toISOString()}]:[]}}});
 }
 if(init.method==="POST"){writes++;assert.ok(marked);const body=JSON.parse(init.body);assert.equal(body.id,eventId);assert.equal(body.attendees,undefined);assert.equal(body.visibility,"private");assert.ok(!body.summary.includes("[TEST]"));external={...body,conferenceData:{entryPoints:[{entryPointType:"video",uri:"https://meet.google.com/abc-defg-hij"}]}};return Response.json(external);}
 return external?Response.json(external):Response.json({}, {status:404});
};
const cal=createProductionCalendar(conf.google,fakeFetch,async()=>{});
occupied=true;await assert.rejects(()=>cal.ensureEvent(record,async()=>{marked++}),ProductionSlotOccupied);assert.equal(writes,0);
occupied=false;assert.equal((await cal.ensureEvent(record,async()=>{marked++})).meetUrl,"https://meet.google.com/abc-defg-hij");
assert.equal((await cal.ensureEvent(record,async()=>{marked++})).eventId,eventId);assert.equal(writes,1);pass("Calendar blocks busy times, persists intent first, and reuses deterministic event");
const r={id,start_ms:time,expires_ms:expires,mode:"video",name:"Fictional <Name>",email:"client@example.invalid",phone:"",subject:"Demo",message:"<script>test</script>",language:"en",meet_url:"https://meet.google.com/abc-defg-hij"};
const job={id,lease:id,kind:"review"};
const review=productionMail(job,r,conf);
assert.equal(review.to,conf.adminEmail);assert.ok(review.html.includes("&lt;script&gt;"));assert.ok(!review.html.includes("<script>"));
assert.match(review.text,/\/api\/booking\/manage/);
const payment=productionMail({...job,kind:"payment"},r,conf);
assert.equal(payment.to,r.email);assert.ok(payment.text.includes(env.BOOKING_TRANSFER_INSTRUCTIONS));assert.ok(!payment.text.includes("/api/booking/manage"));
const confirmation=productionMail({...job,kind:"confirmation"},r,conf);
assert.ok(confirmation.html.includes("https://meet.google.com/abc-defg-hij"));assert.ok(confirmation.subject.includes("Consultation confirmed"));
pass("advisor and client mail separated, HTML escaped, payment details only in payment instructions");
for(const [language,greeting] of [["es","Hola, "],["en","Hello, "],["pt","Olá, "]]){
  for(const kind of ["receipt","payment","rejected","expired","confirmation","reminder"]){
    const greetingText=greeting+r.name;
    const message=productionMail({...job,kind},{...r,language},conf);
    assert.ok(message.text.startsWith(greetingText));
    assert.ok(message.html.includes(greeting+"Fictional &lt;Name&gt;"));
    assert.ok(!message.html.includes("<Name>"));
    assert.equal(message.to,r.email);
  }
  for(const kind of ["review","payment_review"]){
    const message=productionMail({...job,kind},{...r,language},conf);
    assert.ok(message.text.includes("Cliente: "+r.name));assert.equal(message.to,conf.adminEmail);
  }
}
pass("production greetings follow the saved client name and language, safely escaped in every customer email");
// Reopen a legacy database without local_test_names; it must migrate without altering existing reservations.
const previousNodeEnv=process.env.NODE_ENV;process.env.NODE_ENV="test";
try {
  const legacy=new DatabaseSync("legacy.sqlite");
  legacy.exec("CREATE TABLE reservations(id TEXT PRIMARY KEY NOT NULL,time INTEGER NOT NULL,mode TEXT NOT NULL,state TEXT NOT NULL,created INTEGER NOT NULL)");
  legacy.prepare("INSERT INTO reservations VALUES(?,?,?,?,?)").run(id,time,"phone","pending",Date.now());
  legacy.close();
  const local=openLocalReservations("legacy.sqlite");
  const times=scheduleDays(Date.now(),"Europe/Madrid").flat();
  const demoName="María <Prueba>";
  const fresh=local.reserve(times[1],"video",Date.now(),demoName);
  assert.equal(local.list().find(x=>x.id===id).state,"pending");
  assert.throws(()=>local.reserve(times[2],"phone",Date.now(),"Bad\nName"),ReservationInvalid);
  local.close();
  const again=openLocalReservations("legacy.sqlite");
  const receipt=again.listMail(fresh.id).find(x=>x.kind==="receipt");
  assert.equal(receipt.displayName,demoName);
  for(const kind of ["receipt","payment","rejected","confirmation","reminder","reminder_preview"]){
    const fake={...receipt,kind};
    assert.ok(describeMail(fake,"http://localhost:3000").body.startsWith("Hola, "+demoName+":"));
    const html=htmlTestMail(fake,"http://localhost:3000");
    assert.ok(html.includes("María &lt;Prueba&gt;"));assert.ok(!html.includes("<Prueba>"));
  }
  assert.ok(describeMail({...receipt,kind:"request"},"http://localhost:3000").body.includes("Cliente de prueba: "+demoName));
  const other=again.reserve(times[2],"phone");
  assert.ok(describeMail(again.listMail(other.id).find(x=>x.kind==="receipt"),"http://localhost:3000").body.startsWith("Hola:"));
  assert.equal(again.listMail(other.id).find(x=>x.kind==="receipt").displayName,"");
  again.close();
  pass("local SQLite migration preserves old reservations and stores only a fictional display name for personalized mail");
} finally{if(previousNodeEnv===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=previousNodeEnv;}

let completed;
const queue={rpc:async op=>op.op==="claim_mail"?{ok:true,job:{...job,kind:"confirmation"},reservation:r}:(completed=op,{ok:true})};
assert.equal(await processProductionMail(queue,conf,async()=>true),"sent");assert.equal(globalThis.smtpOptions.requireTLS,true);assert.equal(globalThis.sentMail.to,r.email);assert.equal(completed.outcome,"sent");
pass("queue uses TLS, records successful SMTP submission");
assert.throws(()=>productionBookingConfig({...env,BOOKING_ENABLED:"false"}),BookingConfigError);
assert.equal(productionBookingConfig({...env,BOOKING_ENABLED:"false"},"processing").stage,"live");
assert.throws(()=>productionBookingConfig({...env,BOOKING_PROCESSING_ENABLED:"false"},"processing"),BookingConfigError);
const stage=productionBookingConfig({...env,BOOKING_STAGE:"staging",BOOKING_TEST_EMAIL:"test@example.invalid",BOOKING_GOOGLE_CALENDAR_ID:"test@group.calendar.google.com"});
assert.equal(productionMail({...job,kind:"payment"},r,stage).to,"test@example.invalid");
assert.equal(productionMail(job,r,stage).to,"test@example.invalid");
assert.equal(await processProductionMail(queue,conf,async()=>false),"calendar_review");
assert.equal(completed.outcome,"uncertain");
pass("staging redirects every recipient, paused bookings can drain queue, changed calendar event stops stale mail");
assert.equal(await verifyTurnstile("fake","192.0.2.1",conf,async()=>Response.json({success:true,hostname:"example.invalid",action:"booking_request"})),true);
assert.equal(await verifyTurnstile("fake","192.0.2.1",conf,async()=>Response.json({success:true,hostname:"evil.invalid",action:"booking_request"})),false);
assert.equal(await verifyTurnstile("fake","192.0.2.1",conf,async()=>Response.json({success:true,hostname:"example.invalid",action:"wrong"})),false);
pass("Turnstile validation binds correct hostname and action");
let requestWrites=0,st="pending",paymentRecorded=false,confirmed=false,adminLease="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",rejectCaptcha=false,calBusy=false;
const fakeStore={rpc:async op=>{
 if(op.op==="busy")return {ok:true,busy:[]};
 if(op.op==="reserve"){requestWrites++;assert.ok(!("challenge" in op));assert.equal(op.ipHash.length,64);return {ok:true,id:op.id,state:"pending"};}
 const reservation={id,start_ms:time,mode:"video",expires_ms:expires,state:st,payment_verified_ms:paymentRecorded?Date.now():null,event_id:eventId,calendar_id:conf.google.calendarId};
 if(op.op==="inspect")return {ok:true,reservation};
 if(op.op==="approve"){st="approved";return {ok:true,state:st};}
 if(op.op==="begin_confirmation"){paymentRecorded=true;return {ok:true,lease:adminLease,done:false,reservation};}
 if(op.op==="mark_attempted"){assert.equal(op.lease,adminLease);return {ok:true};}
 if(op.op==="finish_confirmation"){assert.equal(op.meetUrl,"https://meet.google.com/abc-defg-hij");st="confirmed";confirmed=true;return {ok:true};}
 if(op.op==="release_confirmation"||op.op==="expire"||op.op==="purge")return {ok:true};
 throw Error("Unexpected RPC: "+op.op);
}};
const mockCalendar={busy:async()=>calBusy?[time]:[],ensureEvent:async(record,mark)=>{await mark();return {eventId,meetUrl:"https://meet.google.com/abc-defg-hij"};},checkEvent:async()=>true};
const deps={config:()=>conf,store:()=>fakeStore,calendar:()=>mockCalendar,captcha:async()=>!rejectCaptcha,mail:async()=> "idle"};
const handlers=createBookingHandlers(deps);
const off=createBookingHandlers({...deps,config:()=>{throw Error();}});
assert.equal((await off.availability()).status,404);
assert.deepEqual(await off.publicConfig().json(),{enabled:false});
assert.equal((await handlers.availability()).status,200);
const cfg=await handlers.publicConfig().json();assert.deepEqual(Object.keys(cfg).sort(),["enabled","siteKey","stage"]);
const post=(path,body,origin=conf.origin,ip="192.0.2.1")=>new Request(conf.origin+path,{method:"POST",headers:{origin,"content-type":"application/json","x-vercel-forwarded-for":ip},body:JSON.stringify(body)});
const booking={id,time,mode:"video",duration:50,language:"es",name:"Test",email:"test@example.invalid",phone:"",subject:"Test",message:"Fictional data",challenge:"fake"};
assert.equal((await handlers.request(post("/api/booking/request",booking,"https://evil.invalid"))).status,403);
assert.equal((await handlers.request(post("/api/booking/request",booking,conf.origin,"spoofed"))).status,503);
rejectCaptcha=true;assert.equal((await handlers.request(post("/api/booking/request",booking))).status,403);rejectCaptcha=false;
calBusy=true;assert.equal((await handlers.request(post("/api/booking/request",booking))).status,409);calBusy=false;
assert.equal(requestWrites,0);
const accepted=await handlers.request(post("/api/booking/request",booking));assert.equal(accepted.status,201);assert.deepEqual(await accepted.json(),{success:true,state:"received"});assert.equal(requestWrites,1);
pass("public endpoints hide secrets, fail closed, check origin, trusted IP, captcha and Google availability");
const linkParams=(phase,expiry)=>Object.fromEntries(new URLSearchParams(new URL(adminLink(conf.origin,conf.actionSecret,id,phase,expiry)).hash.slice(1)));
const adminParams=linkParams("review",expires);
const admin={...adminParams,expires:Number(adminParams.expires)};
const manage=async extra=>handlers.manage(post("/api/booking/manage",{...admin,...extra}));
assert.equal((await manage({action:"approve",token:"f".repeat(64)})).status,403);
assert.equal((await manage({action:"verify",confirmed:true})).status,409);
const inspected=await (await manage({action:"inspect"})).json();assert.equal(inspected.canApprove,true);assert.equal(st,"pending");assert.equal(inspected.email,undefined);
assert.equal((await manage({action:"approve"})).status,200);assert.equal(st,"approved");
assert.equal((await manage({action:"approve"})).status,409);
const paymentParams=linkParams("payment",time+86400000);
const pay={...paymentParams,expires:Number(paymentParams.expires)};
assert.equal((await handlers.manage(post("/api/booking/manage",{...pay,action:"verify",confirmed:false}))).status,409);
assert.equal(paymentRecorded,false);
assert.equal((await handlers.manage(post("/api/booking/manage",{...pay,action:"verify",confirmed:true}))).status,200);
assert.ok(confirmed);
pass("email actions require signed phase and explicit bank verification, no direct confirmation on review");
assert.equal((await handlers.job(new Request(conf.origin+"/api/booking/jobs"))).status,403);
assert.equal((await handlers.job(new Request(conf.origin+"/api/booking/jobs",{headers:{authorization:"Bearer "+conf.schedulerSecret}}))).status,200);
pass("worker and maintenance protected by independent bearer secret");
const oldEnv={...process.env},oldFetch=globalThis.fetch;
try{
  const enquiry={name:"María <Prueba>",email:"client@example.invalid",phone:"+12345678",subject:"Información",message:"<script>fictional test</script>"};
  const contactRequest=(body=enquiry,origin="http://localhost:3000",url="http://localhost:3000/api/contact")=>new Request(url,{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify(body)});
  globalThis.fetch=async()=>{throw Error("An ordinary contact must not access Calendar or database");};
  process.env.NODE_ENV="development";
  globalThis.sentMail=undefined;
  assert.equal((await contactPost(contactRequest(enquiry,"https://other.invalid"))).status,403);
  const noGmail=await contactPost(contactRequest());assert.deepEqual(await noGmail.json(),{success:true,preview:true,testContactSent:false});assert.equal(globalThis.sentMail,undefined);
  mkdirSync(".fourbridges-local",{recursive:true});
  writeFileSync(".fourbridges-local/gmail-test.json",JSON.stringify({user:"test.only@gmail.com",appPassword:"0000000000000000"}));
  assert.equal((await contactPost(contactRequest({...enquiry,email:"invalid"}))).status,400);
  const localContact=await contactPost(contactRequest());assert.deepEqual(await localContact.json(),{success:true,preview:true,testContactSent:true});
  assert.equal(globalThis.sentMail.to,"test.only@gmail.com");assert.equal(globalThis.sentMail.from,"test.only@gmail.com");assert.equal(globalThis.sentMail.replyTo,undefined);assert.ok(globalThis.sentMail.subject.startsWith("[PRUEBA]"));
  assert.ok(globalThis.sentMail.text.includes(enquiry.name));assert.ok(globalThis.sentMail.html.includes("María &lt;Prueba&gt;"));assert.ok(globalThis.sentMail.html.includes("&lt;script&gt;"));assert.ok(!globalThis.sentMail.html.includes("<script>"));
  assert.equal(existsSync(".fourbridges-local/reservations.sqlite"),false);
  globalThis.smtpFail=true;
  const uncertain=await contactPost(contactRequest());assert.equal(uncertain.status,502);assert.equal((await uncertain.json()).code,"contact_delivery_uncertain");
  globalThis.smtpFail=false;
  pass("ordinary local enquiry sends only to configured test Gmail, no reply-to, booking or Calendar; failure is explicit");
  process.env.NODE_ENV="production";
  Object.assign(process.env,{BOOKING_STAGE:"live",SMTP_HOST:"smtp.example.invalid",SMTP_PORT:"465",SMTP_USER:"sender@example.invalid",SMTP_PASS:"fake-test-password",CONTACT_EMAIL:"advisor@example.invalid"});
  const liveContact=await contactPost(contactRequest());assert.equal(liveContact.status,200);assert.equal(globalThis.sentMail.to,"advisor@example.invalid");assert.equal(globalThis.sentMail.replyTo,enquiry.email);assert.equal(globalThis.sentMail.subject,"Four Bridges · "+enquiry.subject);assert.ok(!globalThis.sentMail.subject.startsWith("[PRUEBA]"));
  assert.equal((await contactPost(contactRequest({...enquiry,appointment:{time,duration:50,mode:"video"}}))).status,400);
  assert.equal(existsSync(".fourbridges-local/reservations.sqlite"),false);
  process.env.BOOKING_STAGE="staging";delete process.env.BOOKING_TEST_EMAIL;
  assert.equal((await contactPost(contactRequest())).status,503);
  process.env.BOOKING_TEST_EMAIL="test@example.invalid";
  assert.equal((await contactPost(contactRequest())).status,200);
  assert.equal(globalThis.sentMail.to,"test@example.invalid");assert.equal(globalThis.sentMail.replyTo,undefined);assert.ok(globalThis.sentMail.subject.startsWith("[PRUEBA]"));
  pass("ordinary production enquiry preserves original contact SMTP destination and reply-to; staging redirects, booking cannot use that route");
} finally{
  globalThis.fetch=oldFetch;globalThis.smtpFail=false;
  for(const key of Object.keys(process.env))if(!(key in oldEnv))delete process.env[key];
  Object.assign(process.env,oldEnv);
}
console.log(passed+" production adapter and route checks passed; no external services contacted");
`);
  const result=spawnSync(process.execPath,[join(dir,"test.mjs")],{cwd:dir,stdio:"inherit"});
  if(result.error)throw result.error;process.exitCode=result.status??1;
} finally {rmSync(dir,{recursive:true,force:true});}
