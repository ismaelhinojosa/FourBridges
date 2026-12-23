import {createHmac,timingSafeEqual} from "node:crypto";
export type AdminPhase="review"|"payment";
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
function sign(secret:string,id:string,phase:AdminPhase,expires:number) {
  return createHmac("sha256",secret).update(["fb-booking-v1",id,phase,String(expires)].join("|")).digest("hex");
}
export function adminLink(origin:string,secret:string,id:string,phase:AdminPhase,expires:number) {
  if(!uuid.test(id)||!Number.isSafeInteger(expires)||!["review","payment"].includes(phase))throw Error("Invalid link");
  const url=new URL("/api/booking/manage",origin);
  url.hash=new URLSearchParams({id,phase,expires:String(expires),token:sign(secret,id,phase,expires)}).toString();
  return url.href;
}
export function validAdminLink(secret:string,id:string,phase:unknown,expires:number,token:unknown,now=Date.now()) {
  if(!uuid.test(id)||(phase!=="review"&&phase!=="payment")||!Number.isSafeInteger(expires)||expires<=now||
    typeof token!=="string"||! /^[a-f0-9]{64}$/.test(token))return false;
  return timingSafeEqual(Buffer.from(token,"hex"),Buffer.from(sign(secret,id,phase,expires),"hex"));
}
export function bookingRateHash(secret:string,ip:string) {
  if(!ip||ip.length>128)throw Error("Missing network identifier");
  return createHmac("sha256",secret).update("fb-rate-v1|"+ip).digest("hex");
}
