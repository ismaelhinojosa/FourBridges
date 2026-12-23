const test = require("node:test");
const assert = require("node:assert/strict");
const { PDFDocument } = require("pdf-lib");
const { getDemoQuote, maxFileBytes } = require("../.next/translation-demo-tests/demo-pricing.js");
const { inspectDocument } = require("../.next/translation-demo-tests/local-document.js");

test("demo quote uses integer cents and the selected urgency", () => {
  assert.deepEqual(getDemoQuote(3, "certified", true), { subtotal: 10500, surcharge: 3150, total: 13650 });
  assert.equal(getDemoQuote(4, "standard", false).total, 10000);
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
