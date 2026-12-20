// Trova LibreOffice su Linux, macOS e Windows (o usa la variabile SOFFICE).
const fs = require("fs");
module.exports = function soffice() {
  if (process.env.SOFFICE) return process.env.SOFFICE;
  const candidates = [
    "/Applications/LibreOffice.app/Contents/MacOS/soffice",
    "C:\\Program Files\\LibreOffice\\program\\soffice.exe",
    "C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe",
  ];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return "soffice";
};
