// Builds samples/google-meet-pm-workflows.docx from its plain-text source,
// laid out like a Google Meet transcript exported from Google Docs (File > Download > .docx).
// Usage: node scripts/make-sample-docx.mjs
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";

const here = path.dirname(fileURLToPath(import.meta.url));
const source = path.join(here, "sample-sources", "google-meet-pm-workflows.txt");
const output = path.join(here, "..", "samples", "google-meet-pm-workflows.docx");

const lines = (await readFile(source, "utf8")).split("\n");
const timestamp = /^\d{2}:\d{2}:\d{2}$/;
const speakerLine = /^([A-Z][\w'.-]+(?: [A-Z][\w'.-]+){0,3}): (.+)$/;

const paragraphs = lines.map((line, index) => {
  if (index === 0) return new Paragraph({ text: line, heading: HeadingLevel.TITLE });
  if (line === "Attendees" || line === "Transcript") {
    return new Paragraph({ text: line, heading: HeadingLevel.HEADING_1 });
  }
  if (timestamp.test(line)) {
    return new Paragraph({ children: [new TextRun({ text: line, bold: true })] });
  }
  const match = line.match(speakerLine);
  if (match) {
    return new Paragraph({
      children: [new TextRun({ text: `${match[1]}: `, bold: true }), new TextRun(match[2])],
    });
  }
  return new Paragraph({ text: line });
});

const doc = new Document({ sections: [{ children: paragraphs }] });
await writeFile(output, await Packer.toBuffer(doc));
console.log(`Wrote ${path.relative(process.cwd(), output)}`);
