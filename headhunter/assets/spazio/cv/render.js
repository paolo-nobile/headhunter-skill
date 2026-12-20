// Impagina un CV (A4, colonna singola, compatibile ATS) a partire da un oggetto di contenuti.
// I contenuti di ogni versione stanno in variants/*.js; build.js genera .docx e .pdf.
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, AlignmentType, TabStopType,
  BorderStyle, LevelFormat, ImageRun, HorizontalPositionRelativeFrom,
  VerticalPositionRelativeFrom, HorizontalPositionAlign, TextWrappingType,
} = require("docx");

const FONT = "Arial";
const BODY = 20;          // 10pt (half-points); una versione può chiedere 21 (10.5pt)
let body = BODY;
let airy = false;          // più interlinea per le versioni su due pagine
const ACCENT = "1F4E79";
const GRAY = "505050";
// A4: 11906 x 16838 DXA, margini laterali 1.4 cm
const MARGIN = 794;
const RIGHT_TAB = 11906 - 2 * MARGIN;
const PHOTO = 104;        // px, circa 2.75 cm

const run = (text, o = {}) => new TextRun({ text, font: FONT, size: body, ...o });

const heading = (text) => new Paragraph({
  spacing: { before: airy ? 240 : 160, after: 80 },
  keepNext: true,
  border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: ACCENT, space: 1 } },
  children: [run(text.toUpperCase(), { bold: true, size: 22, color: ACCENT })],
});

const bullet = (text) => new Paragraph({
  numbering: { reference: "bullets", level: 0 },
  spacing: { before: 0, after: airy ? 40 : 20, line: airy ? 276 : 245 },
  children: [run(text)],
});

// Riga con titolo in grassetto, dettaglio opzionale e date allineate a destra
const titled = (title, dates, detail, before) => new Paragraph({
  spacing: { before, after: 0 },
  tabStops: [{ type: TabStopType.RIGHT, position: RIGHT_TAB }],
  keepNext: true,
  children: [
    run(title, { bold: true }),
    ...(detail ? [run(" – " + detail)] : []),
    run("\t" + dates, { color: GRAY }),
  ],
});

const note = (text) => new Paragraph({
  spacing: { after: 20 },
  keepNext: true,
  children: [run(text, { italics: true, color: GRAY })],
});

const role = (r) => {
  const before = airy ? 180 : 100;
  if (r.line) return [titled(r.title, r.dates, r.line, before)];
  return [titled(r.title, r.dates, null, before), note(r.org), ...r.bullets.map(bullet)];
};

const labelled = ([label, text]) => new Paragraph({
  spacing: { before: 20, after: 40, line: airy ? 276 : 250 },
  children: [run(label + ": ", { bold: true }), run(text)],
});

const education = (e) => [
  new Paragraph({
    spacing: { before: 40, after: e.note ? 0 : 30 },
    tabStops: [{ type: TabStopType.RIGHT, position: RIGHT_TAB }],
    children: [
      run(e.title, { bold: true }),
      ...(e.detail ? [run(" – " + e.detail)] : []),
      run("\t" + (e.dates || ""), { color: GRAY }),
    ],
  }),
  ...(e.note ? [new Paragraph({ spacing: { after: 30 }, children: [run(e.note, { color: GRAY })] })] : []),
];

// cv.photo: true usa cv/foto.png; una stringa è un percorso relativo alla cartella cv/ (PNG quadrato)
const photoRun = (cv) => new ImageRun({
  type: "png",
  data: fs.readFileSync(path.join(__dirname, typeof cv.photo === "string" ? cv.photo : "foto.png")),
  transformation: { width: PHOTO, height: PHOTO },
  altText: { title: "Foto", description: `Foto di ${cv.name}`, name: "foto" },
  floating: {
    horizontalPosition: { relative: HorizontalPositionRelativeFrom.MARGIN, align: HorizontalPositionAlign.RIGHT },
    verticalPosition: { relative: VerticalPositionRelativeFrom.PARAGRAPH, offset: 0 },
    wrap: { type: TextWrappingType.SQUARE },
    margins: { left: 114300 },
  },
});

function build(cv) {
  body = cv.bodySize || BODY;
  airy = Boolean(cv.airy);
  const L = cv.labels;
  const children = [
    new Paragraph({
      spacing: { after: 20 },
      children: [...(cv.photo ? [photoRun(cv)] : []), run(cv.name.toUpperCase(), { bold: true, size: 36, color: ACCENT })],
    }),
    new Paragraph({
      spacing: { after: 60 },
      children: [run(cv.headline, { bold: true, size: 22 })],
    }),
    ...cv.contact.map((c, i) => new Paragraph({
      spacing: { after: 20 },
      children: [run(c, i === cv.contact.length - 1 ? { color: GRAY } : {})],
    })),
    new Paragraph({ spacing: { after: 0 }, children: [] }),

    heading(L.profile),
    new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      spacing: { after: 40, line: 260 },
      children: [run(cv.profile)],
    }),

    heading(L.skills),
    ...cv.skills.map(labelled),

    heading(L.experience),
    ...cv.experience.flatMap(role),

    heading(L.education),
    ...cv.education.flatMap(education),

    ...(cv.extra ? [heading(cv.extra.heading), ...cv.extra.bullets.map(bullet)] : []),
  ];

  const doc = new Document({
    creator: cv.name,
    title: `CV ${cv.name}`,
    styles: { default: { document: { run: { font: FONT, size: body } } } },
    numbering: {
      config: [{
        reference: "bullets",
        levels: [{
          level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT,
          style: { paragraph: { indent: { left: 300, hanging: 220 } } },
        }],
      }],
    },
    sections: [{
      properties: {
        page: {
          size: { width: 11906, height: 16838 },
          margin: { top: 624, bottom: 567, left: MARGIN, right: MARGIN },
        },
      },
      children,
    }],
  });
  return Packer.toBuffer(doc);
}

module.exports = { build };
