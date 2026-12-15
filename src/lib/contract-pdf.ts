import regular from "@/assets/NotoSans-Regular.ttf.asset.json";
import bold from "@/assets/NotoSans-Bold.ttf.asset.json";
import type { ContractDocument } from "./contract";

/** Renders the contract as an A4 PDF in the browser. Call from an event handler only. */
export async function contractPdf(doc: ContractDocument): Promise<Blob> {
  const [{ PDFDocument, rgb, degrees }, fontkit, regularBytes, boldBytes] = await Promise.all([
    import("pdf-lib"),
    import("@pdf-lib/fontkit"),
    fetch(regular.url).then((r) => { if (!r.ok) throw new Error("font"); return r.arrayBuffer(); }),
    fetch(bold.url).then((r) => { if (!r.ok) throw new Error("font"); return r.arrayBuffer(); }),
  ]);
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit.default);
  pdf.setTitle(`${doc.title} ${doc.number}${doc.draft ? " (loyiha)" : ""}`);
  pdf.setLanguage("uz");
  const font = await pdf.embedFont(regularBytes, { subset: true });
  const strong = await pdf.embedFont(boldBytes, { subset: true });
  const W = 595.28, H = 841.89, M = 56, width = W - 2 * M;
  const ink = rgb(0.1, 0.12, 0.11), muted = rgb(0.4, 0.43, 0.41), warn = rgb(0.72, 0.2, 0.12);
  let page = pdf.addPage([W, H]);
  let y = H - M;
  const wrap = (text: string, f: typeof font, size: number, max: number) => {
    const lines: string[] = [];
    let line = "";
    for (const word of text.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (f.widthOfTextAtSize(next, size) > max && line) { lines.push(line); line = word; } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  };
  const room = (need: number) => { if (y - need < M + 24) { page = pdf.addPage([W, H]); y = H - M; } };
  const write = (text: string, f: typeof font, size: number, color = ink, x = M, max = width, gap = 4) => {
    for (const line of wrap(text, f, size, max)) {
      room(size + gap);
      page.drawText(line, { x, y: y - size, size, font: f, color });
      y -= size + gap;
    }
  };
  for (const line of wrap(doc.title, strong, 13, width)) {
    page.drawText(line, { x: M + (width - strong.widthOfTextAtSize(line, 13)) / 2, y: y - 13, size: 13, font: strong, color: ink });
    y -= 19;
  }
  y -= 6;
  const bannerLines = wrap(doc.banner, strong, 9.5, width - 20);
  const bh = bannerLines.length * 14 + 12;
  page.drawRectangle({ x: M, y: y - bh, width, height: bh, borderColor: doc.draft ? warn : muted, borderWidth: 1 });
  let by = y - 8;
  for (const line of bannerLines) { page.drawText(line, { x: M + 10, y: by - 9.5, size: 9.5, font: strong, color: doc.draft ? warn : ink }); by -= 14; }
  y -= bh + 14;
  for (const b of doc.blocks) {
    if (b.kind === "heading") { y -= 8; room(30); write(b.text, strong, 11.5); y -= 2; }
    else if (b.kind === "field") {
      room(16);
      const top = y;
      write(`${b.label ?? ""}:`, strong, 10, ink, M, 150);
      const after = y;
      y = top;
      write(b.text, font, 10, ink, M + 160, width - 160);
      y = Math.min(y, after) - 2;
    } else { write(b.text, font, 10); y -= 3; }
  }
  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    if (doc.draft) p.drawText("LOYIHA", { x: 120, y: 250, size: 110, font: strong, color: rgb(0.86, 0.86, 0.86), opacity: 0.35, rotate: degrees(50) });
    const foot = `${doc.number}${doc.draft ? " · LOYIHA — imzolanmagan" : ""} · OlibKet · ${i + 1} / ${pages.length}`;
    p.drawText(foot, { x: M, y: 30, size: 8, font, color: muted });
  });
  const bytes = await pdf.save();
  return new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], { type: "application/pdf" });
}
