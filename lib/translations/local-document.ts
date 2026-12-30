import { maxFileBytes, maxPagesPerFile } from "./demo-pricing";

export type LocalDocument = {
  id: string;
  name: string;
  size: number;
  pages: number;
  kind: "pdf" | "image";
};

export type DocumentError = "size" | "format" | "unreadable" | "pages";

export async function inspectDocument(file: File): Promise<LocalDocument> {
  if (file.size === 0 || file.size > maxFileBytes) throw new Error("size");
  if (!/^[^/\\\u0000-\u001f\u202a-\u202e\u2066-\u2069]{1,250}\.(pdf|jpg|jpeg|png)$/i.test(file.name)) throw new Error("format");
  const ext = file.name.split(".").pop()?.toLowerCase();
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const pdf = ext === "pdf" && new TextDecoder().decode(head).startsWith("%PDF-");
  const jpeg = (ext === "jpg" || ext === "jpeg") && head[0] === 255 && head[1] === 216 && head[2] === 255;
  const png = ext === "png" && [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => head[i] === v);
  if (!pdf && !jpeg && !png) throw new Error("format");
  let pages = 1;
  if (pdf) {
    try {
      const { PDFDocument } = await import("pdf-lib");
      const doc = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false });
      pages = doc.getPageCount();
    } catch {
      throw new Error("unreadable");
    }
  } else {
    try {
      const bitmap = await createImageBitmap(file);
      bitmap.close();
    } catch {
      throw new Error("unreadable");
    }
  }
  if (pages < 1 || pages > maxPagesPerFile) throw new Error("pages");
  // Only transient metadata is retained; no upload, persistence or document rendering.
  return { id: crypto.randomUUID(), name: file.name, size: file.size, pages, kind: pdf ? "pdf" : "image" };
}
