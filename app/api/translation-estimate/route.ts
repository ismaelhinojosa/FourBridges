import { currencies, defaults, estimate, maxFiles, maxPagesPerFile, services } from "../../../lib/translations/demo-pricing";

const limit = 1024;
function reply(status: number, body: object = {error: "invalid_request"}) {
  return Response.json(body, {status, headers: {
    "Cache-Control":"no-store", "X-Content-Type-Options":"nosniff",
  }});
}

// No user, file, contact, language, payment or client pricing fields.
export async function POST(request: Request) {
  if (process.env.NEXT_PUBLIC_FOURBRIDGES_DEMO !== "1") return reply(404);
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return reply(403);
  if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(request.headers.get("content-type") ?? "")) return reply(415);
  if (Number(request.headers.get("content-length")) > limit) return reply(413);
  if (!request.body) return reply(400);
  const reader = request.body.getReader();
  const buffer = new Uint8Array(limit);
  let length = 0;
  try {
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      if (length + value.length > limit) {
        void reader.cancel().catch(()=>{});
        return reply(413);
      }
      buffer.set(value,length);
      length += value.length;
    }
    const input = JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(buffer.subarray(0,length)));
    if (!input || Object.keys(input).sort().join("|") !== "apostilleEligibility|apostilles|currency|mode|pages|service|urgent") return reply(400);
    const {currency,mode,pages,service,urgent,apostilles,apostilleEligibility} = input;
    if (!currencies.includes(currency) || !["translate","both","apostille"].includes(mode)
      || typeof urgent !== "boolean" || !Array.isArray(pages) || !pages.length || pages.length > maxFiles
      || !pages.every((n: number)=>Number.isInteger(n) && n>=1 && n<=maxPagesPerFile)
      || !Number.isInteger(apostilles) || apostilles<0 || apostilles>pages.length
      || (apostilles > 0 ? apostilleEligibility !== "digital" : apostilleEligibility !== null)
      || (mode==="translate" && apostilles!==0) || (mode==="both" && apostilles===0)
      || (mode==="apostille" ? service!==null || urgent || apostilles!==pages.length : !services.includes(service))) return reply(400);
    const result = estimate(pages.reduce((a:number,b:number)=>a+b,0),pages.length,service,urgent,defaults(currency),apostilles);
    return reply(200,{currency,total:result.total,urgencyPercent: defaults(currency).urgencyPercent, surcharge: result.surcharge, urgentPending: false, urgentDeliveryPending: urgent, estimateOnly:true});
  } catch {
    return reply(400);
  } finally { reader.releaseLock(); }
}
