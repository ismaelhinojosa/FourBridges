import { readFileSync } from "node:fs";
import { join } from "node:path";
import { timingSafeEqual } from "node:crypto";
import { deliverTestMail, gmailTestConfig, localTestOrigin } from "../../../../lib/local-mail";
import { withLocalReservations } from "../../../../lib/local-reservations";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:object,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
function workerConfig(request:Request) {
  try {
    const supplied=request.headers.get("authorization");
    if(!/^Bearer [a-f0-9]{64}$/.test(supplied??"")) return null;
    const value=JSON.parse(readFileSync(join(process.cwd(),".fourbridges-local","mail-worker.json"),"utf8"));
    if(typeof value.secret!=="string"||! /^[a-f0-9]{64}$/.test(value.secret) ||
       !Number.isSafeInteger(value.since)||value.since<=0||value.since>Date.now()) return null;
    if(!timingSafeEqual(Buffer.from(supplied!.slice(7)),Buffer.from(value.secret)))return null;
    return {since:value.since};
  } catch{return null;}
}
export async function POST(request:Request) {
  const origin=localTestOrigin(request);
  if(!origin)return reply({success:false},404);
  if(request.headers.has("origin")||!request.headers.get("content-type")?.startsWith("application/json"))return reply({success:false},403);
  const config=workerConfig(request);
  if(!config)return reply({success:false},403);
  if(!gmailTestConfig())return reply({success:false,code:"gmail_not_configured"},503);
  try{
    const next=withLocalReservations(db=>db.dueMail(config.since)[0]);
    if(!next)return reply({success:true,outcome:"idle"});
    const outcome=await deliverTestMail(next.id,origin);
    // Reply without email addresses, bodies, tokens, or other personal data.
    return reply({success:true,outcome,kind:next.kind});
  }catch{return reply({success:false,code:"worker_error"},503);}
}
