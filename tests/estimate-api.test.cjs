// Compile with npx tsc --types node --skipLibCheck --target es2022 --module commonjs --outDir .next/api-tests app/api/translation-estimate/route.ts
const { POST } = require("../.next/api-tests/app/api/translation-estimate/route.js");
const test = require("node:test");
const assert = require("node:assert/strict");
const data = {mode:"both",currency:"BRL",service:"sworn",pages:[2,1],urgent:false,apostilles:1,apostilleEligibility:"digital"};
function send(body, headers={}) {
  return POST(new Request("https://example.test/api/translation-estimate",{
    method:"POST",headers:{"content-type":"application/json",...headers},
    body:typeof body==="string"?body:JSON.stringify(body)
  }));
}
test("preview-only estimate with bounded, strictly validated inputs", async()=>{
  process.env.NEXT_PUBLIC_FOURBRIDGES_DEMO="0";
  assert.equal((await send(data)).status,404);
  process.env.NEXT_PUBLIC_FOURBRIDGES_DEMO="1";
  const result=await send(data);
  assert.equal(result.headers.get("cache-control"),"no-store");
  assert.deepEqual(await result.json(),{currency:"BRL",total:76000,urgencyPercent:20,surcharge:0,urgentPending:false,urgentDeliveryPending:false,estimateOnly:true});
  for(const patch of [{pages:[]},{pages:[1.5]},{pages:[0]},{pages:[201]},{pages:Array(11).fill(1)},
    {pages:["1"]},{currency:"GBP"},{total:1},{rates:{}},{email:"example@example.com"},{service:"bad"},
    {urgent:"true"},{apostilles:3},{apostilles:-1},{apostilleEligibility:"physical"},{apostilleEligibility:"unknown"},{apostilleEligibility:null},{mode:"translate"},{mode:"apostille"}])
    assert.equal((await send({...data,...patch})).status,400);
  assert.equal((await send("x".repeat(1025))).status,413);
  assert.equal((await send("{")).status,400);
  assert.equal((await send(data,{"sec-fetch-site":"cross-site"})).status,403);
  assert.equal((await send(data,{"content-type":"text/plain"})).status,415);
  const urgent = await (await send({...data,urgent:true})).json();
  assert.deepEqual(urgent,{currency:"BRL",total:88000,urgencyPercent:20,surcharge:12000,urgentPending:false,urgentDeliveryPending:true,estimateOnly:true});
  assert.equal((await send({...data,mode:"apostille",service:null,apostilles:2,urgent:true})).status,400);
  assert.equal((await send({...data,mode:"translate",apostilles:0,apostilleEligibility:"digital"})).status,400);
  assert.equal((await send({...data,mode:"translate",apostilles:0,apostilleEligibility:null})).status,200);
  assert.equal((await (await send({...data,mode:"apostille",service:null,apostilles:2})).json()).total,32000);
});
