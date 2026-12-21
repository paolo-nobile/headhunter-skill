// Genera una lettera di motivazione (A4) con lo stesso stile dei CV.
// Uso: node letter.js <nome>   (legge letters/<nome>.js, scrive out/<file>.docx e .pdf)
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { Document, Packer, Paragraph, TextRun, AlignmentType, BorderStyle } = require("docx");

const FONT = "Arial";
const SIZE = 21; // 10.5pt
const ACCENT = "1F4E79";
const GRAY = "505050";
const run = (text, o = {}) => new TextRun({ text, font: FONT, size: SIZE, ...o });
const para = (text, o = {}, p = {}) => new Paragraph({ spacing: { after: 160, line: 300 }, ...p, children: [run(text, o)] });

const name = process.argv[2];
const l = require(path.join(__dirname, "letters", name));
if (!require("./controllo").viaLibera(l, name)) process.exit(1);

const children = [
  new Paragraph({ spacing: { after: 20 }, children: [run(l.name.toUpperCase(), { bold: true, size: 32, color: ACCENT })] }),
  new Paragraph({
    spacing: { after: 400 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: ACCENT, space: 4 } },
    children: [run(l.contact, { color: GRAY })],
  }),
  ...l.recipient.map((r, i) => para(r, {}, { spacing: { after: i === l.recipient.length - 1 ? 300 : 0 } })),
  para(l.date, {}, { alignment: AlignmentType.RIGHT, spacing: { after: 300 } }),
  para(l.subject, { bold: true }, { spacing: { after: 300 } }),
  para(l.greeting),
  ...l.body.map((t) => para(t, {}, { alignment: AlignmentType.JUSTIFIED })),
  para(l.closing, {}, { spacing: { before: 200, after: 500 } }),
  para(l.name),
];

const doc = new Document({
  creator: l.name,
  title: l.subject,
  styles: { default: { document: { run: { font: FONT, size: SIZE } } } },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1247, right: 1247 } } },
    children,
  }],
});

const outDir = path.join(__dirname, "out");
fs.mkdirSync(outDir, { recursive: true });
const docx = path.join(outDir, `${l.file}.docx`);
Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync(docx, buf);
  execFileSync(require("./soffice")(), ["--headless", "--convert-to", "pdf", "--outdir", outDir, docx], { stdio: "ignore" });
  console.log(`out/${l.file}.docx, out/${l.file}.pdf`);
});
