// Genera il PDF del portfolio da portfolio.html con Chrome o Edge in modalità headless.
// Uso: node build.js [nome del PDF]   (default: Esempi_di_lavoro.pdf)
// Si può indicare il browser con la variabile CHROME.
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const { execFileSync } = require("child_process");

function browser() {
  if (process.env.CHROME) return process.env.CHROME;
  const pf = process.env["ProgramFiles"] || "C:\\Program Files";
  const pf86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
  const local = process.env.LOCALAPPDATA || "";
  const candidates = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    path.join(pf, "Google\\Chrome\\Application\\chrome.exe"),
    path.join(pf86, "Google\\Chrome\\Application\\chrome.exe"),
    path.join(local, "Google\\Chrome\\Application\\chrome.exe"),
    path.join(pf86, "Microsoft\\Edge\\Application\\msedge.exe"),
    path.join(pf, "Microsoft\\Edge\\Application\\msedge.exe"),
    "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/microsoft-edge",
  ];
  for (const c of candidates) if (c && fs.existsSync(c)) return c;
  throw new Error("Chrome o Edge non trovati: indica il percorso con la variabile CHROME.");
}

const html = path.join(__dirname, "portfolio.html");
const pdf = path.join(__dirname, process.argv[2] || "Esempi_di_lavoro.pdf");
execFileSync(browser(), [
  "--headless=new", "--disable-gpu", "--no-pdf-header-footer",
  `--print-to-pdf=${pdf}`, pathToFileURL(html).href,
], { stdio: "ignore" });
console.log(pdf);
