// Crea il registro delle candidature (Excel) con il riepilogo mensile verso l'obiettivo.
// Uso: node registro.js <percorso.xlsx> [obiettivo mensile, default 12] [primo mese AAAA-MM, default il mese corrente]
// Non sovrascrive un registro esistente.
const fs = require("fs");
const path = require("path");
const ExcelJS = require("exceljs");

const file = process.argv[2] || path.join(__dirname, "..", "ricerche", "Registro_candidature.xlsx");
const target = Number(process.argv[3] || 12);
const start = process.argv[4] ? new Date(process.argv[4] + "-01T00:00:00Z") : new Date();
if (fs.existsSync(file)) {
  console.error(`Esiste già: ${file}. Non lo sovrascrivo.`);
  process.exit(1);
}

const ROWS = 300;
const ACCENT = "FF1F4E79";
const STATI = ["Da inviare", "Pronta da inviare", "In attesa", "Colloquio", "Rifiutata", "Offerta", "Ritirata"];
const MODALITA = ["Online", "E-mail", "Posta", "Di persona", "Telefono", "Candidatura spontanea"];

const wb = new ExcelJS.Workbook();
const head = (ws) => ws.getRow(1).eachCell((c) => {
  c.font = { bold: true, color: { argb: "FFFFFFFF" } };
  c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ACCENT } };
  c.alignment = { vertical: "middle" };
});

const c = wb.addWorksheet("Candidature", { views: [{ state: "frozen", ySplit: 1 }] });
c.columns = [
  { header: "Data", key: "data", width: 12, style: { numFmt: "dd.mm.yyyy" } },
  { header: "Azienda", width: 26 },
  { header: "Luogo", width: 16 },
  { header: "Posto", width: 34 },
  { header: "Persona di contatto", width: 22 },
  { header: "Modalità", width: 14 },
  { header: "Tramite servizio per l'impiego", width: 14 },
  { header: "N. posto", width: 16 },
  { header: "Versione CV", width: 24 },
  { header: "Esito", width: 18 },
  { header: "Data esito", width: 12, style: { numFmt: "dd.mm.yyyy" } },
  { header: "Note", width: 50 },
];
head(c);
const list = (values) => ({ type: "list", allowBlank: true, formulae: [`"${values.join(",")}"`] });
for (let r = 2; r <= ROWS; r++) {
  c.getCell(`F${r}`).dataValidation = list(MODALITA);
  c.getCell(`G${r}`).dataValidation = list(["Sì", "No"]);
  c.getCell(`J${r}`).dataValidation = list(STATI);
}

const m = wb.addWorksheet("Riepilogo mensile", { views: [{ state: "frozen", ySplit: 1 }] });
m.columns = [
  { header: "Mese", width: 14, style: { numFmt: "mmm yyyy" } },
  { header: "Candidature", width: 13 },
  { header: "Obiettivo", width: 11 },
  { header: "Mancanti", width: 11 },
  { header: "Stato", width: 22 },
  { header: "", width: 3 },
  { header: "Obiettivo mensile", width: 18 },
  { header: "", width: 8 },
];
head(m);
m.getCell("F1").fill = undefined;
m.getCell("H1").value = target;
m.getCell("H1").font = { bold: true };
for (let i = 0; i < 18; i++) {
  const r = i + 2;
  m.getCell(`A${r}`).value = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
  m.getCell(`B${r}`).value = { formula: `COUNTIFS(Candidature!$A:$A,">="&A${r},Candidature!$A:$A,"<"&EDATE(A${r},1))` };
  m.getCell(`C${r}`).value = { formula: "$H$1" };
  m.getCell(`D${r}`).value = { formula: `MAX(0,C${r}-B${r})` };
  m.getCell(`E${r}`).value = { formula: `IF(B${r}>=C${r},"Obiettivo raggiunto","Ne mancano "&D${r})` };
}

fs.mkdirSync(path.dirname(file), { recursive: true });
wb.xlsx.writeFile(file).then(() => console.log(`Creato ${file} (obiettivo ${target} al mese)`));
