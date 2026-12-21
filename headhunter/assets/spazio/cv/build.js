// Genera tutte le versioni del CV in out/ (.docx), poi le converte in PDF con LibreOffice.
// Uso: node build.js [nome-versione ...]   (senza argomenti genera tutte le versioni)
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { build } = require("./render");
const { viaLibera } = require("./controllo");

const variantsDir = path.join(__dirname, "variants");
const outDir = path.join(__dirname, "out");
fs.mkdirSync(outDir, { recursive: true });

const wanted = process.argv.slice(2);
const names = fs.readdirSync(variantsDir)
  .filter((f) => f.endsWith(".js"))
  .map((f) => f.slice(0, -3))
  .filter((n) => wanted.length === 0 || wanted.includes(n));

(async () => {
  for (const name of names) {
    const cv = require(path.join(variantsDir, name));
    if (!viaLibera(cv, name)) { process.exitCode = 1; continue; }
    const docx = path.join(outDir, `${cv.file}.docx`);
    fs.writeFileSync(docx, await build(cv));
    execFileSync(require("./soffice")(), ["--headless", "--convert-to", "pdf", "--outdir", outDir, docx], { stdio: "ignore" });
    console.log(`${name}: out/${cv.file}.docx, out/${cv.file}.pdf`);
  }
})();
