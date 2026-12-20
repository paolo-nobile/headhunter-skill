// Crea lo spazio di lavoro per una ricerca di lavoro copiando i modelli della skill.
// Uso: node crea_spazio.js <cartella di lavoro>
// Non sovrascrive mai un file esistente: elenca quelli saltati.
const fs = require("fs");
const path = require("path");

const target = path.resolve(process.argv[2] || ".");
const source = path.join(__dirname, "..", "assets", "spazio");
const created = [];
const skipped = [];

function copy(dir) {
  for (const entry of fs.readdirSync(path.join(source, dir), { withFileTypes: true })) {
    const rel = path.join(dir, entry.name);
    const dest = path.join(target, rel);
    if (entry.isDirectory()) {
      fs.mkdirSync(dest, { recursive: true });
      copy(rel);
    } else if (fs.existsSync(dest)) {
      skipped.push(rel);
    } else {
      fs.copyFileSync(path.join(source, rel), dest);
      created.push(rel);
    }
  }
}

fs.mkdirSync(target, { recursive: true });
copy("");
console.log(`Spazio di lavoro: ${target}`);
console.log(`Creati ${created.length} file.`);
if (skipped.length) console.log(`Già presenti, lasciati com'erano (${skipped.length}):\n  ` + skipped.join("\n  "));
console.log("Prossimo passo: cd cv && npm install");
