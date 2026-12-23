import { bookingDatabaseConfig } from "./config";
import { validAppointmentTime } from "../appointment-policy";

// Only trusted server code may import this module. The public endpoint to be
// wired later must never forward arbitrary RPC operations or full responses.
type Mode="video"|"phone";
export type BookingInput={id:string;time:number;mode:Mode;name:string;email:string;phone:string;subject:string;message:string;language:"es"|"en"|"pt";ipHash:string;holdMinutes:number};
export type BookingOp =
  | {op:"health"|"busy"|"claim_mail"|"expire"}
  | ({op:"reserve"} & BookingInput)
  | {op:"inspect"|"reject";id:string}
  | {op:"approve";id:string;holdMinutes:number}
  | {op:"begin_confirmation";id:string;calendarId:string}
  | {op:"mark_attempted"|"release_confirmation";id:string;lease:string}
  | {op:"finish_confirmation";id:string;lease:string;meetUrl:string}
  | {op:"finish_mail";id:string;lease:string;outcome:"sent"|"uncertain"|"retry_safe"}
  | {op:"purge";retentionDays:number};
export class BookingDatabaseUnavailable extends Error {}
type RpcResponse={ok:boolean;code?:string;[key:string]:unknown};
export function createBookingStore(configuration=bookingDatabaseConfig(),request:typeof fetch=fetch){
  const {url,key}=configuration;
  async function rpc(op:BookingOp):Promise<RpcResponse>{
    if(op.op==="reserve"&&!validAppointmentTime(op.time))return {ok:false,code:"invalid"};
    try{
      const response=await request(url+"/rest/v1/rpc/fb_booking_v1",{
        method:"POST",headers:{apikey:key,"Content-Type":"application/json","Accept":"application/json"},
        body:JSON.stringify({p:op}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)
      });
      if(!response.ok)throw new BookingDatabaseUnavailable();
      const data=await response.json();
      if(typeof data!=="object"||data===null||typeof data.ok!=="boolean")throw new BookingDatabaseUnavailable();
      return data;
    }catch{throw new BookingDatabaseUnavailable("Booking database unavailable");}
  }
  return {rpc};
}
