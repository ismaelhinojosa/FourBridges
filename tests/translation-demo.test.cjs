const test = require("node:test");
const assert = require("node:assert/strict");
const { PDFDocument } = require("pdf-lib");
const { getDemoQuote, maxFileBytes } = require("../.next/translation-demo-tests/demo-pricing.js");
const { inspectDocument } = require("../.next/translation-demo-tests/local-document.js");

test("demo quote uses integer cents and the selected urgency", () => {
  assert.deepEqual(getDemoQuote(3, "certified", true), { subtotal: 6000, surcharge: 1200, total: 7200 });
  assert.equal(getDemoQuote(4, "standard", false).total, 8000);
});

test("counts actual PDF pages and retains only metadata", async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage(); pdf.addPage(); pdf.addPage();
  const result = await inspectDocument(new File([await pdf.save()], "sample.pdf", { type: "application/pdf" }));
  assert.equal(result.pages, 3);
  assert.equal(result.kind, "pdf");
  assert.deepEqual(Object.keys(result).sort(), ["id", "kind", "name", "pages", "size"]);
});

test("rejects a fake PDF, an empty file, an oversized file and a broken PDF", async () => {
  await assert.rejects(inspectDocument(new File(["not pdf"], "fake.pdf")), { message: "format" });
  await assert.rejects(inspectDocument(new File([], "empty.pdf")), { message: "size" });
  await assert.rejects(inspectDocument(new File([new Uint8Array(maxFileBytes + 1)], "big.pdf")), { message: "size" });
  await assert.rejects(inspectDocument(new File(["%PDF-1.7 invalid"], "broken.pdf")), { message: "unreadable" });
});

const { calculateDemoQuote, defaultPricing, parseDemoPricing } = require("../.next/translation-demo-tests/demo-pricing.js");
test("configurable per-document price, minimum and urgent fee are consistent", () => {
  const pricing = structuredClone(defaultPricing);
  pricing.rates.standard = { cents: 1500, unit: "document" };
  pricing.minimumCents = 4000;
  pricing.urgencyPercent = 20;
  assert.deepEqual(calculateDemoQuote(3, 2, "standard", true, pricing), { base: 3000, minimumAdjustment: 1000, subtotal: 4000, surcharge: 800, total: 4800 });
  assert.equal(calculateDemoQuote(0, 0, "standard", true, pricing).total, 0);
  assert.deepEqual(parseDemoPricing(pricing), pricing);
});
test("rejects malformed, unsafe and unavailable demo rates", () => {
  for (const patch of [
    { minimumCents: -1 }, { minimumCents: 2.5 }, { urgencyPercent: 101 }, { urgencyPercent: null },
    { enabledLanguages: ["es"] }, { enabledLanguages: ["es","es"] }, { enabledLanguages: ["es","xx"] },
    { rates: { ...defaultPricing.rates, standard: { cents: 0, unit: "page" } } },
    { rates: { ...defaultPricing.rates, standard: { cents: 500, unit: "word" } } },
  ]) assert.equal(parseDemoPricing({ ...defaultPricing, ...patch }), null);
});

test("approved rates, deadlines and combined orders", () => {
  const {estimate, defaults, deadline} = require("../.next/translation-demo-tests/demo-pricing.js");
  for (const c of ["EUR","USD","BRL"]) {
    const p = defaults(c);
    assert.equal(estimate(3,2,"sworn",false,p,1).total,c==="BRL"?76000:15000);
    assert.equal(estimate(3,2,"sworn",true,p,1).total,c==="BRL"?88000:17400);
    assert.equal(estimate(3,2,null,true,p,2).total,c==="BRL"?32000:6000);
  }
  assert.deepEqual([29,30,31].map(n=>deadline("text",n,1)),["seven","ten","fifteen"]);
  assert.deepEqual([4,5].map(n=>deadline("civil",10,n)),["week","ten"]);
});
test("reject misleading names and prefixed content",async()=>{
  for (const name of ["bad.pdf.exe","../bad.pdf","bad.pdf"]) {
    await assert.rejects(inspectDocument(new File(["junk%PDF-1.7"],name)),{message:"format"});
  }
});
