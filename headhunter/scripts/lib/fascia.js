// La fascia in alto nel cruscotto: a che punto è la ricerca. La pagina è un file sul disco e non può chiedere dati in rete,
// quindi rilegge ogni pochi secondi dati/avanzamento.js, che ricerca.js riscrive mentre lavora.
const STILE = `.ricerca{background:var(--carta);border:1px solid var(--linea);border-radius:10px;padding:14px 16px;margin:16px 0}.ricerca[hidden]{display:none}.ricerca h2{font-size:17px;margin:0;display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline}.ricerca h2 b{font-size:22px;font-weight:650;font-variant-numeric:tabular-nums}
.ricerca>.barra{height:12px;border-radius:6px;margin:10px 0 12px}.ricerca>.barra i{transition:width .6s}.ricerca.viva>.barra i{background-image:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.45) 50%,transparent 70%);background-size:200% 100%;animation:scorre 1.8s linear infinite}@keyframes scorre{from{background-position:150% 0}to{background-position:-50% 0}}
.fasi{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px 20px;margin:0;padding:0;list-style:none}.fasi span{display:flex;justify-content:space-between;gap:8px;font-size:13px}.fasi b{font-weight:600;white-space:nowrap;font-variant-numeric:tabular-nums}.fasi .barra{height:6px;margin-top:4px}
.ricerca p{margin:10px 0 0;font-size:14px;max-width:90ch}.ricerca details{margin-top:8px;font-size:14px}.ricerca summary{display:list-item;list-style:revert;padding:2px 0;color:var(--link)}.ricerca summary::-webkit-details-marker{display:revert}.ricerca details ul{margin:6px 0 0;padding-left:20px;max-height:40vh;overflow-y:auto}.ricerca li{margin:2px 0}
@media (prefers-reduced-motion:reduce){.ricerca.viva>.barra i{animation:none}}@media print{.ricerca .bottone{display:none}}`;

const CODICE = `
(()=>{const f=document.getElementById('ricerca');if(!f)return;
  const el=(t,x,c)=>{const n=document.createElement(t);if(x!==undefined)n.textContent=x;if(c)n.className=c;return n};
  const sbarra=(p,etichetta)=>{const b=el('span',undefined,'barra'),i=el('i');b.setAttribute('role','progressbar');b.setAttribute('aria-valuenow',Math.round(p));b.setAttribute('aria-valuemin',0);b.setAttribute('aria-valuemax',100);b.setAttribute('aria-label',etichetta);i.style.width=p+'%';b.append(i);return b};
  const giorno=t=>new Date(t).toLocaleDateString('it-CH',{day:'numeric',month:'long',year:'numeric'}),mille=n=>String(n).replace(/\\B(?=(\\d{3})+(?!\\d))/g,"'");
  const aperti=new Set();let ultimo=0,prima=null;
  const tendina=(chiave,titolo,voci)=>{const d=el('details'),u=el('ul');d.append(el('summary',titolo));voci.forEach(v=>u.append(el('li',v)));d.append(u);d.open=aperti.has(chiave);d.ontoggle=()=>d.open?aperti.add(chiave):aperti.delete(chiave);return d};
  function disegna(s){
    prima=s;const ferma=!s.finita&&Date.now()-s.aggiornato>6e5,h=el('h2');f.hidden=false;f.className='ricerca'+(s.finita||ferma?'':' viva');
    h.append(el('span',s.finita?'Ricerca completa del '+giorno(s.fine||s.aggiornato):ferma?'Ricerca ferma':'Ricerca in corso'),el('b',s.perc+'%'));
    const u=el('ul',undefined,'fasi');
    for(const x of s.fasi){const l=el('li'),t=el('span',x.nome);t.append(el('b',x.totale?mille(x.fatte)+' di '+mille(x.totale):'in attesa'));l.append(t,sbarra(x.quota*100,x.nome));u.append(l)}
    const frase=s.finita?'Tutto quello che si poteva leggere è stato letto, e ogni annuncio trovato ha un esito.'+(s.famiglie.length?' Ruoli cercati: '+s.famiglie.join(', ')+'.':''):ferma?'Per riprendere da qui scrivi a Claude: «continua la ricerca».':s.fine?'La lettura è conclusa. Ora gli annunci si guardano uno per uno.':(s.adesso?s.adesso+' ':'')+'Puoi lasciare aperta questa pagina: si aggiorna da sola.';
    f.replaceChildren(h,sbarra(s.perc,'Avanzamento della ricerca'),u,el('p',frase));
    if(!s.finita&&s.manca.length)f.append(tendina('manca','Che cosa manca ('+s.manca.length+')',s.manca));
    if(s.nonLetti.length)f.append(tendina('non','Non letti, e perché ('+s.nonLetti.length+')',s.nonLetti.map(x=>x.nome+': '+x.perche)));
    // Il cruscotto è stato rifatto: si ricarica da solo se nessuno lo sta usando, altrimenti si propone
    if(s.cruscotto>+f.dataset.creato+3000){
      if(!document.querySelector('.scheda[open],section input:focus')&&![...document.querySelectorAll('section input')].some(i=>i.value))location.reload();
      else{const b=el('button','Ci sono risultati nuovi: aggiorna la pagina','bottone');b.onclick=()=>location.reload();const p=el('p');p.append(b);f.append(p)}
    }
  }
  let vuoti=0;window.avanzamento=s=>{vuoti=0;if(s.aggiornato!==ultimo||s.cruscotto>+f.dataset.creato+3000){ultimo=s.aggiornato;disegna(s)}};
  const dato=document.getElementById('ricerca-dati');if(dato)window.avanzamento(JSON.parse(dato.textContent));
  const chiedi=()=>{const s=document.createElement('script');s.src='dati/avanzamento.js?t='+Date.now();s.onload=()=>s.remove();s.onerror=()=>{s.remove();vuoti++};document.head.append(s)};
  if(location.protocol==='file:'||/^(localhost|127\\.)/.test(location.hostname)){chiedi();setInterval(()=>{if(vuoti<5)chiedi();if(prima&&!prima.finita)disegna(prima)},4000)}
})();`;

// Il testo passa per un blocco di dati: "<" si scrive in modo che nessun nome preso dal web possa chiudere lo script
const html = (stato, creato) => `<div id="ricerca" class="ricerca" data-creato="${creato}" aria-live="off" hidden></div>${stato ? `<script type="application/json" id="ricerca-dati">${JSON.stringify(stato).replace(/</g, "\\u003c")}</script>` : ""}`;
module.exports = { CODICE, STILE, html };
