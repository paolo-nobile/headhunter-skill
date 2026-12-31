// Classificazione per settore dal nome e dallo scopo sociale (italiano, tedesco, francese, inglese).
// È una prima etichetta automatica per orientarsi tra migliaia di aziende, non un codice ufficiale:
// quando un'azienda entra nella lista corta, il settore si corregge a mano.
const SETTORI = {
  "Veicolo o immobiliare": /holding|partecipazion|beteiligung|participation|immobil|liegenschaft|real estate|grundst[uü]ck|patrimonio proprio|eigenen verm[oö]gens|compravendita di (?:beni )?immobil/,
  "Previdenza e fondi": /cassa pension|previdenza (?:professional|a favore)|fondo di previdenza|personalvorsorge|pensionskasse|vorsorgestiftung|pr[eé]voyance|wohlfahrtsfonds/,
  "Banche, finanza e assicurazioni": /\bbanc|\bbank|banque|assicura|versicher|assurance|insurance|gestione patrimonial|verm[oö]gensverwalt|gestion de fortune|asset management|wealth|intermediazione finanziari|fintech|servizi finanziari|finanzdienst/,
  "Fiduciarie, legale e revisione": /fiduciari|treuhand|fiduciaire|revision|contabil|buchhalt|comptab|studio legale|avvocat|rechtsanw|notai|notar|consulenza fiscal|steuerberat/,
  "Informatica e software": /informatic|informatik|software|\bit\b|intelligenza artificiale|k[uü]nstliche intelligenz|artificial intelligence|programmazion|cloud|cyber|telematic|digitalizz|piattaform[ae] (?:digital|online)|sviluppo di app|blockchain|crypto|criptovalut|\bdati\b|\bdata\b/,
  "Telecomunicazioni": /telecom|telefoni[ae]|fernmelde|rete mobile/,
  "Marketing, comunicazione e pubblicità": /marketing|pubblicit|werb(?:ung|eagentur)|publicit|advertis|comunicazion[ei] (?:aziendal|digital|visiv)|kommunikationsagentur|branding|contenut[oi] (?:creativ|digital|multimedial|pubblicitar|editorial)|contenus? (?:cr[eé]atif|num[eé]rique|publicitaire)|agence de communication|relazioni pubbliche|public relations|web design|grafica\b|social media/,
  "Media, editoria e audiovisivo": /editori|editric|giornal|verlag|zeitung|radio|television|televisiv|audiovisiv|cinemato|\bfilm|video produzion|stampa di|tipografi|drucker/,
  "Eventi, cultura e sport": /\beventi|manifestazion|veranstaltung|[eé]v[eé]nement|\bevents?\b|cultura|teatr|\bmusei|museo|museum|festival|concert|sportiv|\bsport|calcio|hockey|fitness|palestr/,
  "Turismo, alberghi e ristorazione": /turis|tourism|albergh|\bhotel|gastgewerbe|h[oô]tel|ristorant|restaurant|\bbar\b|gastronom|catering|agenzia (?:di )?viagg|reiseb[uü]ro|casin[oò]/,
  "Moda, lusso e gioielli": /\bmoda|abbigliament|bekleidung|v[eê]tement|fashion|calzatur|schuh|pelletteri|gioiell|schmuck|bijou|orolog|uhren|montre|horloger|cosmetic|kosmetik|profum/,
  "Farmaceutica e biotecnologie": /farmaceut|pharma|biotec|principi attivi|medicinal|arzneimittel|m[eé]dicament/,
  "Tecnologia medica": /dispositivi medic|medizinprodukt|medtech|apparecch\w* medic|medizintechn|ortopedi|protesi|dental/,
  "Sanità e sociale": /ospedal|spital|h[oô]pital|clinic|klinik|studio medic|arztpraxis|cabinet m[eé]dical|farmaci[ae]\b|apothek|fisioterap|cure a domicilio|spitex|anzian|altersheim|alters- und pflegeheim|assistenza (?:sociale|e cura|agli?)|cure (?:medic|infermier|palliativ)|cas[ae] di (?:riposo|cura)|assistenza (?:sanitaria|infermieristic)|cur[ae] infermieristic|personale (?:sanitario|infermieristico)|strutture sanitarie|aiuto domiciliare|disabil|invalid[ie]|andicap|handicap|medico-?social|centro medico|psicolog/,
  "Istruzione e ricerca": /universit|scuol|schule|[eé]cole\b|formazion[ei] (?:professional|continu)|weiterbildung|istituto di ricerca|forschung|recherche scientifique|ricerca scientific|didattic|asilo nido|kinderkrippe/,
  "Materie prime e trading": /materie prime|rohstoff|mati[eè]res premi[eè]res|commodit|petrol|metalli preziosi|edelmetall|raffin|acciaio|stahlhandel|cereali|trading di/,
  "Energia e ambiente": /energi[ae]|elettricit|strom(?:versorg|prod)|[eé]lectricit|fotovolt|photovolt|gas naturale|rifiut|entsorg|recycl|riciclag|acquedott|trattamento (?:delle )?acque/,
  "Industria e macchine": /macchin|maschinen|machines|meccanic|mechani|produzione (?:e|di)(?!.{0,40}(?:contenut|film|video|audiovisiv|event|spettacol|manifestazion|concert|musical))|fabbricazion|herstellung|fabrication|manufactur|elettronic|elektron|plastic|kunststoff|stampagg|metallurg|automazion|precision/,
  "Alimentare e bevande": /alimentar|lebensmittel|denr[eé]es|generi alimentari|\bvin[io]\b|wein|panetteri|b[aä]ckerei|pasticceri|macelleri|metzgerei|salum|cioccolat|schokolad|bevande|getr[aä]nk|caff[eè]|kaffee|\bbirr/,
  "Commercio e distribuzione": /commercio|handel|commerce|vendita|verkauf|vente|import|export|supermercat|negozi|e-commerce|online ?shop|distribuzion(?!.{0,40}(?:contenut|film|video|audiovisiv))/,
  "Trasporti e logistica": /trasport|transport|logisti|spedizion|spedition|magazzin|lagerung|corrier|ferrovi|eisenbahn|aeroport|flughafen|\btaxi/,
  "Costruzioni, impianti e architettura": /edil|costruzion|bauunternehm|\bbau\b|construction|architett|architekt|ingegneri|ingenieur|ing[eé]nierie|genio civile|impiant|sanit[aä]r|riscaldament|heizung|elettricist|pittur|falegnam|schreinerei|carpenteri|pavimentazion|gessator|giardin|gartenbau/,
  "Personale e consulenza aziendale": /collocamento|personalvermittl|personalverleih|prestito di personale|fornitura di personale|placement de personnel|risorse umane|human resources|consulenza (?:aziendal|strategic|organizzativ|gestional|alle imprese)|unternehmensberat|conseil (?:aux|en) entreprise|business consult|management consult/,
  "Auto e veicoli": /automobil|autoveicol|garage|carrozzeri|motoveicol|fahrzeug|v[eé]hicule/,
  "Servizi alla persona e pulizie": /pulizi|reinigung|nettoyage|parrucchier|coiffeur|estetic|beauty|lavanderi|sicurezza privat|sorveglianz|sicherheitsdienst/,
};

// Il nome pesa più dello scopo; nello scopo conta di più ciò che viene detto per primo.
function settore(nome, scopo) {
  const n = String(nome || "").toLowerCase(), s = String(scopo || "").toLowerCase();
  let migliore = "Altro", punti = 0;
  for (const [etichetta, re] of Object.entries(SETTORI)) {
    let p = re.test(n) ? 3 : 0;
    const dove = s.search(re);
    if (dove >= 0) p += dove < 60 ? 2.5 : dove < 160 ? 1.5 : 0.7;
    // "Partecipazioni" e "immobili" compaiono in moltissimi scopi sociali come clausola standard:
    // valgono solo se non c'è un'attività vera accanto.
    if (etichetta === "Veicolo o immobiliare") p *= 0.45;
    if (p > punti) { punti = p; migliore = etichetta; }
  }
  return migliore;
}

// "Enti pubblici" non esce mai dal registro: è l'etichetta di cantoni e comuni, aggiunti a mano
module.exports = { SETTORI: Object.keys(SETTORI).concat("Enti pubblici", "Altro"), settore };
