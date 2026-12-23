// Production Calendar adapter; uses only the official server-side configuration.
// Local development continues to use the separate tested Google files.
import {randomUUID} from "node:crypto";
import {slotsOverlapping,parseBusyCalendar} from "../google-availability";
import {CONSULTATION_MINUTES,BUFFER_MINUTES} from "../appointment-policy";
import type {productionBookingConfig} from "./config";
type Config=ReturnType<typeof productionBookingConfig>["google"];
type Reservation={id:string;start_ms:number;mode:"video"|"phone";event_id:string;calendar_id:string};
type Event={id?:string;status?:string;start?:{dateTime?:string};end?:{dateTime?:string};extendedProperties?:{private?:Record<string,string>};conferenceData?:{createRequest?:{status?:{statusCode?:string}};entryPoints?:{entryPointType?:string;uri?:string}[]}};
export class ProductionCalendarUnavailable extends Error {}
export class ProductionSlotOccupied extends Error {}
export class ProductionMeetPending extends Error {}
export class ProductionMeetFailed extends Error {}

export function createProductionCalendar(config:Config,request:typeof fetch=fetch,delay:(ms:number)=>Promise<void>=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
  let cached:{token:string;expires:number}|undefined;
  async function token(){
    if(cached&&cached.expires>Date.now())return cached.token;
    const response=await request("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},
      body:new URLSearchParams({client_id:config.clientId,client_secret:config.clientSecret,refresh_token:config.refreshToken,grant_type:"refresh_token"}),
      cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
    const data=await response.json();
    if(!response.ok||typeof data.access_token!=="string"||!data.access_token||!Number.isFinite(data.expires_in))throw new ProductionCalendarUnavailable();
    if(typeof data.scope==="string"&&!["https://www.googleapis.com/auth/calendar.events.freebusy","https://www.googleapis.com/auth/calendar.events.owned"].every(s=>data.scope.split(/\s+/).includes(s)))throw new ProductionCalendarUnavailable();
    cached={token:data.access_token,expires:Date.now()+Math.max(0,Math.min(3600,data.expires_in)-60)*1000};
    return cached.token;
  }
  async function call(url:string,init:RequestInit={}){
    const response=await request(url,{...init,headers:{"Content-Type":"application/json",Authorization:"Bearer "+await token()},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
    if(response.status===401)cached=undefined;
    return response;
  }
  async function busy(times:number[]){
    if(!times.length)return [];
    try{
      const response=await call("https://www.googleapis.com/calendar/v3/freeBusy",{method:"POST",body:JSON.stringify({
        timeMin:new Date(Math.min(...times)-BUFFER_MINUTES*60000).toISOString(),
        timeMax:new Date(Math.max(...times)+(CONSULTATION_MINUTES+BUFFER_MINUTES)*60000).toISOString(),
        timeZone:"Europe/Madrid",items:[{id:config.calendarId}]
      })});
      if(!response.ok)throw new ProductionCalendarUnavailable();
      return slotsOverlapping(times,parseBusyCalendar(await response.json(),config.calendarId));
    }catch{throw new ProductionCalendarUnavailable();}
  }
  const base="https://www.googleapis.com/calendar/v3/calendars/"+encodeURIComponent(config.calendarId)+"/events";
  async function ensureEvent(record:Reservation,markAttempted:()=>Promise<void>){
    if(record.calendar_id!==config.calendarId||record.event_id!=="fb"+record.id.replace(/-/g,""))throw new ProductionCalendarUnavailable();
    const url=base+"/"+encodeURIComponent(record.event_id);
    function valid(event:Event){
      if(event.id!==record.event_id||event.status==="cancelled"||event.extendedProperties?.private?.fourbridgesReservation!==record.id||
        Date.parse(event.start?.dateTime??"")!==record.start_ms||Date.parse(event.end?.dateTime??"")!==record.start_ms+CONSULTATION_MINUTES*60000)throw new ProductionCalendarUnavailable();
      return event;
    }
    async function read(){const response=await call(url);if(response.status===404)return null;if(!response.ok)throw new ProductionCalendarUnavailable();return valid(await response.json());}
    let event=await read();
    if(!event){
      if(record.start_ms<=Date.now()||(await busy([record.start_ms])).length)throw new ProductionSlotOccupied();
      // Must commit the attempt marker before any possible external event write.
      await markAttempted();
      const response=await call(base+"?sendUpdates=none&conferenceDataVersion=1",{method:"POST",body:JSON.stringify({
        id:record.event_id,summary:record.mode==="video"?"Four Bridges · Consulta por videollamada":"Four Bridges · Consulta por teléfono",
        start:{dateTime:new Date(record.start_ms).toISOString(),timeZone:"Europe/Madrid"},
        end:{dateTime:new Date(record.start_ms+CONSULTATION_MINUTES*60000).toISOString(),timeZone:"Europe/Madrid"},
        transparency:"opaque",visibility:"private",extendedProperties:{private:{fourbridgesReservation:record.id}},
        ...(record.mode==="video"?{conferenceData:{createRequest:{requestId:record.event_id,conferenceSolutionKey:{type:"hangoutsMeet"}}}}:{})
      })});
      if(response.status===409){event=await read();if(!event)throw new ProductionCalendarUnavailable();}
      else {if(!response.ok)throw new ProductionCalendarUnavailable();event=valid(await response.json());}
    }else{
      await markAttempted();
      if(record.mode==="video"&&event.conferenceData?.createRequest?.status?.statusCode==="failure"){
        const response=await call(url+"?sendUpdates=none&conferenceDataVersion=1",{method:"PATCH",body:JSON.stringify({conferenceData:{createRequest:{requestId:randomUUID(),conferenceSolutionKey:{type:"hangoutsMeet"}}}})});
        if(!response.ok)throw new ProductionCalendarUnavailable();event=valid(await response.json());
      }
    }
    if(record.mode==="phone")return {eventId:record.event_id,meetUrl:""};
    for(let i=0;i<4;i++){
      if(event.conferenceData?.createRequest?.status?.statusCode==="failure")throw new ProductionMeetFailed();
      const meet=event.conferenceData?.entryPoints?.find(x=>x.entryPointType==="video")?.uri;
      if(typeof meet==="string"&&/^https:\/\/meet\.google\.com\/[a-z0-9-]+$/i.test(meet))return {eventId:record.event_id,meetUrl:meet};
      if(i<3){await delay(1100);event=await read();if(!event)throw new ProductionCalendarUnavailable();}
    }
    throw new ProductionMeetPending();
  }
  async function checkEvent(record:{id:string;start_ms:number;mode:"video"|"phone";event_id?:string|null;calendar_id?:string|null;meet_url?:string|null}){
    if(record.calendar_id!==config.calendarId||record.event_id!=="fb"+record.id.replace(/-/g,""))return false;
    const response=await call(base+"/"+encodeURIComponent(record.event_id));
    if(response.status===404||response.status===410)return false;
    if(!response.ok)throw new ProductionCalendarUnavailable();
    const event=await response.json() as Event;
    if(event.id!==record.event_id||event.status==="cancelled"||event.extendedProperties?.private?.fourbridgesReservation!==record.id||
      Date.parse(event.start?.dateTime??"")!==record.start_ms||Date.parse(event.end?.dateTime??"")!==record.start_ms+CONSULTATION_MINUTES*60000)return false;
    if(record.mode==="video")return event.conferenceData?.entryPoints?.some(x=>x.entryPointType==="video"&&x.uri===record.meet_url)??false;
    return true;
  }
  return {busy,ensureEvent,checkEvent};
}
