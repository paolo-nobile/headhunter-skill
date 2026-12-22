// Guida Chrome senza installare niente: avvia un browser headless e apre schede via DevTools.
const { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
const CHROME = process.env.CHROME || ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(fs.existsSync);
async function avvia() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "video-"));
  const p = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", "--hide-scrollbars", "--force-color-profile=srgb", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const url = await new Promise((ok, no) => { let s = ""; p.stderr.on("data", (d) => { s += d; const m = s.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); p.on("exit", () => no(new Error("Chrome chiuso: " + s))); });
  const ws = new WebSocket(url); await new Promise((ok) => (ws.onopen = ok));
  let id = 0; const attese = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data), a = attese.get(m.id); if (a) { attese.delete(m.id); m.error ? a[1](new Error(m.error.message)) : a[0](m.result); } };
  const manda = (method, params = {}, sessionId) => new Promise((ok, no) => { attese.set(++id, [ok, no]); ws.send(JSON.stringify({ id, method, params, sessionId })); });
  return {
    async scheda(u, w, h) {
      const { targetId } = await manda("Target.createTarget", { url: "about:blank", newWindow: true });
      const { sessionId } = await manda("Target.attachToTarget", { targetId, flatten: true });
      const c = (m, q) => manda(m, q, sessionId);
      await c("Page.enable"); if (w) await c("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
      await c("Page.navigate", { url: u });
      const js = async (x) => { const r = await c("Runtime.evaluate", { expression: x, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
      for (let i = 0; i < 200 && !(await js("document.readyState==='complete' && location.href!=='about:blank'").catch(() => false)); i++) await new Promise((r) => setTimeout(r, 25));
      return { js, foto: async (opt) => Buffer.from((await c("Page.captureScreenshot", { optimizeForSpeed: true, ...opt })).data, "base64") };
    },
    async chiudi() { await manda("Browser.close").catch(() => {}); ws.close(); await new Promise((r) => setTimeout(r, 400)); try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} },
  };
}
module.exports = { avvia };
