"""Gli strumenti della skill headhunter in un file solo, per gli ambienti senza Node.js (per esempio ChatGPT nel browser).

Fa gli stessi conti di punteggi.js e preseleziona.js: a parità di voti i punteggi sono identici.

    python headhunter.py preseleziona [--cartella .] [--quante 60]   aziende in ordine di affinità con l'assessment
    python headhunter.py punteggi     [--cartella .]                 punteggi da 1 a 100, Classifica.md e Cruscotto.html
    python headhunter.py ricerca      [--cartella .]                 che cosa è stato letto e che cosa manca: esce con errore finché non è finita
             --nuova · --da-aprire · --letto <portale> --annunci file.json · --non-letto <portale> --perche "..."
             --da-guardare · --scarta "id id" --perche "..."
    python headhunter.py cv       cv.json      [--uscita .]          CV in Word (e PDF, se c'è LibreOffice)
                                                                     si ferma se contiene qualcosa di "Da non dichiarare" (CONTESTO.md)
    python headhunter.py lettera  lettera.json [--uscita .]          lettera in Word (e PDF)
    python headhunter.py criteri      [--cartella .]                 scrive criteri.json, per cambiare i pesi

I dati (ricerca.json, aziende.json, annunci.json, criteri.json, aziende.csv o censimento.csv) si cercano in
<cartella>/ricerche/dati e poi in <cartella>. Serve solo Python 3.9+; per CV e lettere la libreria python-docx.
"""
import argparse
import csv
import datetime
import hashlib
import html
import io
import json
import math
import pathlib
import re
import shutil
import subprocess
import unicodedata

CRITERI_INCLUSI = None  # nella versione per ChatGPT qui ci sono i criteri predefiniti
PORTALI_INCLUSI = None  # e qui l'elenco dei portali

OGGI = datetime.date.today().isoformat()


def tondo(x):
    return math.floor(x + 0.5)  # come Math.round


def normale(s):
    s = unicodedata.normalize("NFD", str(s or ""))
    s = re.sub("[\u0300-\u036f]", "", s).lower().replace("ß", "ss").replace("&", " e ")
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def numero(x):
    try:
        v = float(x)
        return v if math.isfinite(v) else None
    except (TypeError, ValueError):
        return None


def dove(cartella, *nomi):
    base = pathlib.Path(cartella)
    for nome in nomi:
        for d in (base / "ricerche" / "dati", base):
            if (d / nome).exists():
                return d / nome
    return None


def leggi(cartella, nome, predefinito):
    f = dove(cartella, nome)
    return json.loads(f.read_text(encoding="utf-8-sig")) if f else predefinito


def leggi_criteri(cartella):
    c = leggi(cartella, "criteri.json", None)
    if c is None and CRITERI_INCLUSI:
        c = json.loads(CRITERI_INCLUSI)
    if c is None:
        vicino = pathlib.Path(__file__).resolve().parent.parent / "assets/spazio/ricerche/dati/criteri.json"
        if not vicino.exists():
            raise SystemExit("Manca criteri.json.")
        c = json.loads(vicino.read_text(encoding="utf-8"))
    for sezione in ("aziende", "annunci"):
        somma = sum(k["peso"] for g in c[sezione]["gruppi"] for k in g["criteri"])
        if abs(somma - 100) > 0.001:
            raise SystemExit(f'criteri.json: i pesi di "{sezione}" sommano a {somma}, devono fare 100.')
    return c


# ---------------------------------------------------------------- preselezione

FORME = {"SA": 15, "Succursale svizzera": 15, "Succursale estera": 15, "Ente di diritto pubblico": 25, "Cooperativa": 10, "Fondazione": 8}
GRUPPO = re.compile(r"\b(?:international|group|gruppo|groupe|europe|switzerland|suisse|schweiz|svizzera|global|worldwide)\b")
PICCOLE = re.compile(r"\b(?:studio (?:medico|dentistico|legale|d architettura|di architettura|fisio\w*)|fisio\w*|farmacia|parrucch\w*|coiffeur|hair|estetic\w*|beauty|nails?|barber|bar|ristorante|osteria|pizzeria|grotto|trattoria|kebab|take away|garage|carrozzeria|autolavaggio|pittura|gessatura|idraulic\w*|sanitari|giardin(?:ier\w*|aggio)|piastrell\w*|ponteggi|immobiliare|immobiliari|immo|real estate|fiduciaria|pulizie|taxi|panetteria|macelleria|asilo nido|spitex)\b")
# Una fondazione che dà soltanto aiuti in denaro non ha posti da offrire, anche se il settore è giusto
# Un'agenzia di collocamento pubblica gli annunci di altre aziende: serve a chiunque cerchi. Chi presta personale di cura è un'altra cosa.
AGENZIA = re.compile(r"\b(?:collocamento (?:privat|temporane|fisso|a tempo|professional|e (?:il |al |la )?(?:prestito|fornitura|selezione))|agenzia (?:privata )?(?:di collocamento|per il lavoro)|(?:prestito|fornitura|ricerca|selezione|collocamento|reclutamento|messa a disposizione)(?: \w+){0,3} (?:di|del|dei) (?:personale|quadri|dirigenti|manodopera)|personale (?:a|in) prestito|personalvermittl|personalverleih|arbeitsvermittl|placement (?:de|du) personnel|location de services)")
NOME_AGENZIA = re.compile(r"^(?:manpower|adecco|randstad|gi group|ok ?job|careerplus|hays|robert half|michael page|page personnel|kelly services|interiman|synergie (?:suisse|sa|ag)|experis|flexsis|yellowshark|universal job|academic work|work selection|coople|rocken|nemensis)\b")
NON_AGENZIE = ("Sanità e sociale", "Servizi alla persona", "Alimentare e bevande")
AIUTI = re.compile(r"\b(?:erogazion\w*|erogare|elargi\w*|aiut\w* (?:finanziar|economic)\w*|finanziariamente|sussidi\w*|bors[ae] di studio|beneficenza|assegnazione)\b")
GESTISCE = re.compile(r"\b(?:gesti\w*|condu(?:zione|rre)|eserci\w*|amministra\w*|cur[ae] (?:a domicilio|infermier\w*|medic\w*))\b")
FILIALI = re.compile(r"\b(?:gruppo|group|consociate|affiliate|filiali|succursali|multinazional\w*)\b")


def nocciolo(nome):
    n = re.sub(r"(?i)\b(?:in liquidazione|succursale.*|zweigniederlassung.*)$", "", re.sub(r",.*$", "", nome))
    return re.sub(r"\s+", " ", re.sub(r"\b(?:sa|ag|sagl|gmbh|ltd|sarl|srl|spa)\b", " ", normale(n))).strip()


def preseleziona(cartella=".", quante=60, zitto=False):
    """Ordina le aziende del territorio secondo ricerca.json, cioè secondo l'assessment della persona."""
    f = dove(cartella, "censimento.csv", "aziende_ticino.csv", "aziende.csv")
    if not f:
        raise SystemExit("Manca l'elenco delle aziende (aziende_ticino.csv).")
    righe = list(csv.DictReader(io.StringIO(f.read_text(encoding="utf-8-sig")), delimiter=";"))
    filtri = leggi(cartella, "ricerca.json", {})
    elenco = lambda k: [normale(x) for x in filtri.get(k) or [] if normale(x)]
    preferiti, esclusi, parole, luoghi = elenco("settori_preferiti"), elenco("settori_esclusi"), elenco("parole_attivita"), elenco("luoghi")
    solo = filtri.get("solo_luoghi") is True
    # Un nome con la virgola ("Fondazione patrizia, Casa anziani, Losone") si cerca intero, gli altri anche senza forma giuridica
    segnalate = [(x, normale(x), "" if "," in x else nocciolo(x)) for x in filtri.get("aziende_segnalate") or [] if normale(x)]
    f_agenzie = dove(cartella, "agenzie.csv")
    autorizzate = {nocciolo(x["nome"]).replace(" ", "") for x in csv.DictReader(io.StringIO(f_agenzie.read_text(encoding="utf-8-sig")), delimiter=";")} if f_agenzie else set()
    e_segnalata = lambda nome: any(normale(nome) == intero or (corto and (nocciolo(nome) + " ").startswith(corto + " ")) for _, intero, corto in segnalate)
    in_zona = lambda r: normale(r["comune"]) in luoghi
    if not preferiti and not parole:
        print("Attenzione: settori_preferiti e parole_attivita sono vuoti in ricerca.json. Compilali con l'assessment, altrimenti l'ordine è uguale per tutti.")
    attive = [r for r in righe if r.get("tipo", "operativa") not in ("in liquidazione", "uscita dal registro")]
    # Anche le parole dei ruoli dicono dove cercare; quelle che stanno in più di un'azienda su cento ("progettazione") non distinguono niente
    testi = [f' {normale(r["nome"])} {normale(r["attivita"])}' for r in attive]
    dei_ruoli = [p for p in dict.fromkeys(normale(x) for y in filtri.get("famiglie") or [] for x in (y.get("titoli") or []) + (y.get("cerca") or [])) if len(p) >= 5]
    for p in dei_ruoli:
        if not any(p.startswith(q) and (q != p or q in parole) for q in parole + dei_ruoli) and 0 < sum(f" {p}" in t for t in testi) <= len(attive) / 100:
            parole.append(p)
    guidato = bool(preferiti or parole or segnalate)
    attive.sort(key=lambda r: (not in_zona(r), -len(r["attivita"])))  # tra sedi con lo stesso nome vince quella in zona
    sedi_qui = {}
    for r in attive:
        sedi_qui[nocciolo(r["nome"])] = sedi_qui.get(nocciolo(r["nome"]), 0) + 1
    quanti = lambda r, che: int((re.search(r"(\d+) " + che, r.get("indizi") or "") or [0, 0])[1])
    viste, scelte, scartate, lontane = set(), [], 0, 0
    for r in attive:
        n, nome, testo, motivi = nocciolo(r["nome"]), normale(r["nome"]), normale(r["attivita"]), []
        segnalata = e_segnalata(r["nome"])
        if r["settore"] == "Previdenza e fondi" or (not segnalata and normale(r["settore"]) in esclusi):
            continue
        personale = "fondo di previdenza" in (r.get("indizi") or "")
        dichiara = bool(AGENZIA.search(testo) or NOME_AGENZIA.search(nome))
        agenzia = r["settore"] not in NON_AGENZIE and (dichiara or n.replace(" ", "") in autorizzate)  # molte hanno solo un recapito
        if (r.get("tipo") or "operativa") != "operativa" and not segnalata and not personale and not agenzia:
            continue
        if solo and not segnalata and not in_zona(r):
            lontane += 1
            continue
        if n in viste:
            continue
        viste.add(n)
        punti, dimensione, sedi = 0, FORME.get(r["forma"], 0), max(sedi_qui.get(n, 0), quanti(r, "sedi iscritte"))
        in_settore, trovate = normale(r["settore"]) in preferiti, [p for p in parole if f" {p}" in f" {nome} {testo}"]
        affine = segnalata or in_settore or bool(trovate) or agenzia
        for vale, quanto, motivo in (
            (segnalata, 60, "segnalata"),
            (in_settore, 45, "settore in linea"),
            (trovate, min(50, 20 + len(trovate) * 10), "attività: " + ", ".join(trovate[:3])),
            (agenzia, 25, "agenzia: annunci di altre aziende" if dichiara else "agenzia: autorizzata dalla Confederazione"),
            (affine and in_zona(r), 10, "nella zona"),
            (affine and r.get("carriere"), 10, "ha una pagina lavora con noi"),
            (r["forma"] == "Fondazione" and AIUTI.search(testo) and not GESTISCE.search(testo), -40, "sembra dare solo aiuti in denaro"),
        ):
            if vale:
                punti += quanto
                motivi.append(motivo)
        for vale, quanto, motivo in (
            (personale, 35, "fondo di previdenza del personale"),
            (sedi >= 2, 15 if sedi >= 3 else 8, f"{sedi} sedi iscritte"),
            (GRUPPO.search(nome), 8, "nome da gruppo"),
            (FILIALI.search(testo), 5, "parla di gruppo o filiali"),
        ):
            if vale:
                dimensione += quanto
                motivi.append(motivo)
        # Gli indizi di dimensione valgono metà per chi non c'entra con il profilo
        punti += dimensione if affine or not guidato else dimensione // 2
        if not affine and not personale and sedi < 2 and (PICCOLE.search(nome) or (r["forma"] not in FORME and not motivi)):
            scartate += 1
            continue
        accanto = quanti(r, "società allo stesso indirizzo")
        if accanto >= 15:
            punti -= 25 if accanto >= 40 else 15
            motivi.append(f"{accanto} società allo stesso indirizzo")
        scelte.append({"punti": punti, **{k: r.get(k, "") for k in ("nome", "comune", "forma", "settore")}, "motivi": "; ".join(motivi), **{k: r.get(k, "") for k in ("attivita", "sito", "carriere", "uid")}})
    scelte.sort(key=lambda x: (-x["punti"], x["nome"].lower()))
    if not scelte:
        raise SystemExit("Nessuna azienda con questi filtri: controlla luoghi e solo_luoghi in ricerca.json.")
    uscita = f.parent / "preselezione.csv"
    with uscita.open("w", encoding="utf-8-sig", newline="") as o:
        w = csv.DictWriter(o, scelte[0].keys(), delimiter=";")
        w.writeheader()
        w.writerows(scelte)
    if not zitto:
        print(f"{len(righe)} aziende, {scartate} tolte perché di solito a piccola scala e fuori dalla ricerca, " + (f"{lontane} fuori dai comuni scelti, " if solo else "") + f"{len(scelte)} in {uscita}.")
        cerca = lambda settore, parti: settore in preferiti or any(re.search(parti, p) for p in parole)
        buchi = [nome for nome, vero in (
            ("la sanità", cerca("sanita e sociale", "anzian|ospedal|clinic|infermier|spitex") and not any("albo cantonale" in r["attivita"] for r in righe)),  # in Ticino gli albi sono già nei dati
            ("la scuola", cerca("istruzione e ricerca", "scuol|insegn|docent")),
            ("gli enti pubblici", cerca("enti pubblici", "amministrazione (?:comunale|cantonale)")),
        ) if vero]
        if buchi:
            print(f"INCOMPLETO per {' e '.join(buchi)}: qui mancano associazioni, enti comunali e strutture di gruppi con sede altrove. Prima di consigliare o valutare, chiedi alla persona chi manca e confronta con l'elenco ufficiale del cantone (svizzera.md, sezione 5).")
        # Un nome scritto male non deve sparire in silenzio
        nomi_settori, comuni = sorted({r["settore"] for r in righe if r["settore"]}), {normale(r["comune"]) for r in righe}
        ignoti = [s for s in (filtri.get("settori_preferiti") or []) + (filtri.get("settori_esclusi") or []) if normale(s) not in map(normale, nomi_settori)]
        if ignoti:
            print(f'ATTENZIONE, settori che non esistono: {", ".join(ignoti)}. Quelli validi: {" | ".join(nomi_settori)}')
        fuori = [x for x in filtri.get("luoghi") or [] if normale(x) not in comuni]
        if fuori:
            print(f'Non sono comuni dell\'elenco (le frazioni stanno sotto il loro comune): {", ".join(fuori)}')
        mancanti = [d for d, intero, corto in segnalate if not any(normale(x["nome"]) == intero or (corto and (nocciolo(x["nome"]) + " ").startswith(corto + " ")) for x in scelte)]
        if mancanti:
            print(f'Segnalate ma non nell\'elenco (ente pubblico, altro nome o altra sede). Aggiungile a mano in aziende.json: {", ".join(mancanti)}')
        print("Sono ordinate per leggerle, NON sono punteggi. Le prime:")
        for x in scelte[:quante]:
            print(f'{x["punti"]:4}  {x["nome"]} | {x["comune"]} | {x["settore"]} | {x["motivi"]}' + (f' | {x["carriere"]}' if x["carriere"] else ""))
    return scelte


# ---------------------------------------------------------------- punteggi (stesse regole di lib/calcolo.js)

def da_stelle(stelle, recensioni):
    n = max(0, numero(recensioni) or 0)
    return ((stelle - 1) / 4 * 10 * n + 5 * 10) / (n + 10)


def valuta(scheda, sezione, aziende=None):
    nome, avvisi = scheda.get("nome") or f'{scheda.get("titolo")} – {scheda.get("azienda")}', []
    voti = scheda.get("voti") or {}
    noti = {c["id"] for g in sezione["gruppi"] for c in g["criteri"]}
    avvisi += [f'{nome}: criterio sconosciuto "{k}", ignorato' for k in voti if k not in noti]
    avvisi += [f'{nome}: "{k}" deve avere voto e prova, conta come non disponibile' for k, v in voti.items() if k in noti and v is not None and not isinstance(v, dict)]
    voti = {k: v for k, v in voti.items() if isinstance(v, dict)}

    requisiti = []
    for r in scheda.get("requisiti") or []:
        tipo, ambito = str(r.get("tipo") or "").strip().lower(), str(r.get("ambito") or "").strip().lower()
        if tipo not in ("obbligatorio", "preferenziale"):
            avvisi.append(f'{nome}: "{r.get("testo")}" ha tipo "{"" if r.get("tipo") is None else r["tipo"]}", lo tratto come obbligatorio')
            tipo = "obbligatorio"
        if ambito not in ("", "lingue", "formazione", "generico"):
            avvisi.append(f'{nome}: "{r.get("testo")}" ha ambito "{r["ambito"]}" non previsto, lo conto tra i requisiti')
            ambito = ""
        v = numero(r.get("copertura"))
        copertura = 0.5 if v is None else min(1, max(0, v))
        if v is not None and copertura > 0 and not str(r.get("prova") or "").strip():
            avvisi.append(f'{nome}: "{r.get("testo")}" dichiarato coperto senza prova, conta 0')
            copertura = 0
        requisiti.append({**r, "tipo": tipo, "ambito": ambito, "ignota": v is None, "copertura": copertura})
    contati = [r for r in requisiti if not r["ambito"]]
    if any(r["tipo"] == "obbligatorio" for r in contati) and not any(r.get("principale") for r in contati):
        avvisi.append(f'{nome}: nessun requisito segnato come "principale"')

    def voto(c):
        calcolo = c.get("calcolo") or ""
        if calcolo.startswith("requisiti:"):
            lista = [r for r in contati if r["tipo"] == calcolo.split(":")[1]]
            if not lista:
                return {"na": True, "prova": "l'annuncio non ne indica, o contano già in lingue e titoli"} if requisiti else {"nd": True}
            somma, ignoti = sum(r["copertura"] for r in lista), sum(r["ignota"] for r in lista)
            su10 = lambda x: x / len(lista) * 10
            return {"v": su10(somma), "giu": su10(somma - ignoti / 2), "su": su10(somma + ignoti / 2), "sicuro": 1 - ignoti / len(lista), "certezza": "verificato", "prova": f"{somma:g} su {len(lista)}" + (f", {ignoti} da chiarire" if ignoti else "")}
        dato = voti.get(c["id"])
        if calcolo == "punteggio_azienda" and (scheda.get("voti") or {}).get(c["id"]) is None:
            az = (aziende or {}).get(normale(scheda.get("azienda")))
            return {"v": az["punteggio"] / 10, "certezza": "verificato" if az["affidabilita"] >= 60 else "stima", "prova": f'punteggio dell\'azienda: {az["punteggio"]}'} if az else {"nd": True}
        if not dato or (dato.get("voto") is None and ("voto" in dato or dato.get("stelle") is None)):
            return {"nd": True, "prova": (dato or {}).get("prova")}
        if dato.get("voto") == "na":
            return {"na": True, "prova": dato.get("prova")}
        if not str(dato.get("prova") or "").strip():
            avvisi.append(f'{nome}: "{c["nome"]}" ha un voto senza prova, conta come non disponibile')
            return {"nd": True}
        if dato.get("stelle") is not None:
            s, n = numero(dato["stelle"]), numero(dato.get("recensioni")) or 0
            if s is None or not 1 <= s <= 5:
                avvisi.append(f'{nome}: "{c["nome"]}" stelle non valide')
                return {"nd": True}
            return {"v": da_stelle(s, n), "certezza": "verificato" if n >= 10 else "stima", "prova": f'{s:g} stelle su {n:g} recensioni. {dato["prova"]}', "fonte": dato.get("fonte")}
        v = numero(dato["voto"])
        if v is None or not 0 <= v <= 10:
            avvisi.append(f'{nome}: "{c["nome"]}" ha voto {dato["voto"]}, deve stare tra 0 e 10')
            return {"nd": True}
        if dato.get("certezza") and dato["certezza"] not in ("verificato", "stima"):
            avvisi.append(f'{nome}: "{c["nome"]}" certezza "{dato["certezza"]}" non prevista, uso "stima"')
        return {"v": v, "certezza": "verificato" if dato.get("certezza") == "verificato" else "stima", "prova": dato["prova"], "fonte": dato.get("fonte")}

    # Un dato mancante vale 5 su 10 e allarga l'intervallo; una stima può sbagliare di 2; ciò che non si applica esce dal conto
    peso = somma = basso = alto = noto = 0
    gruppi = []
    for g in sezione["gruppi"]:
        gp = gs = 0
        righe = []
        for c in g["criteri"]:
            r = voto(c)
            if r.get("na"):
                righe.append({**c, **r, "punti": None})
                continue
            nd, stima = r.get("nd"), r.get("certezza") == "stima"
            v = 5 if nd else r["v"]
            giu = r.get("giu", 0 if nd else max(0, v - 2) if stima else v)
            su = r.get("su", 10 if nd else min(10, v + 2) if stima else v)
            p = c["peso"]
            peso, somma, basso, alto = peso + p, somma + p * v / 10, basso + p * giu / 10, alto + p * su / 10
            noto += p * r.get("sicuro", 0 if nd else 0.5 if stima else 1)
            gp, gs = gp + p, gs + p * v / 10
            righe.append({**c, **r, "voto": v, "punti": p * v / 10})
        gruppi.append({"nome": g["nome"], "peso": gp, "punti": gs, "punteggio": tondo(gs / gp * 100) if gp else None, "criteri": righe})
    su100 = lambda x: x / peso * 100 if peso else 0

    tetti = []
    segnati = scheda.get("tetti") or []
    segnati = [segnati] if isinstance(segnati, str) else segnati
    for t in segnati:
        if t in sezione["tetti"]:
            tetti.append(sezione["tetti"][t])
        else:
            avvisi.append(f'{nome}: tetto sconosciuto "{t}"')
    auto = sezione.get("tetti_automatici")
    if auto:
        obb = [r for r in requisiti if r["tipo"] == "obbligatorio"]
        pesati = [r for r in obb if not r["ambito"]]
        quota = sum(r["copertura"] for r in pesati) / len(pesati) if pesati else 1
        if quota < 0.5:
            tetti.append(auto["meta_scoperta"])
        elif auto.get("principale_scoperto") and any(r.get("principale") and r["copertura"] == 0 for r in obb):
            tetti.append(auto["principale_scoperto"])
        elif any(r["ambito"] != "generico" and r["copertura"] == 0 for r in obb):
            tetti.append(auto["obbligatorio_scoperto"])
    sapere = []
    stip = next((c for g in gruppi for c in g["criteri"] if c["id"] == "stipendio"), None)
    if stip and stip.get("nd") and requisiti and sezione["tetti"].get("sotto_minimo") and "sotto_minimo" not in segnati:
        sapere.append(f'Lo stipendio non è noto: se è sotto il minimo, il punteggio non supera {sezione["tetti"]["sotto_minimo"]["massimo"]}')
    chiarire = [str(r.get("testo")) for r in requisiti if r["ignota"] and r["ambito"] != "generico"]
    if chiarire:
        sapere.append("Da chiarire con la persona: " + "; ".join(chiarire))
    affidabilita = tondo(noto / (peso or 1) * 100)
    if affidabilita < 40:
        sapere.append("Dati certi sotto il 40%: il punteggio è provvisorio, servono altre prove prima di decidere")
    massimo = min([100] + [t["massimo"] for t in tetti])
    chiudi = lambda x: max(1, min(massimo, tondo(su100(x))))
    punteggio, prima = chiudi(somma), max(1, tondo(su100(somma)))
    fascia = next(f for f in sezione["fasce"] if punteggio >= f["da"])
    livello = next((l["nome"] for l in sezione.get("livelli") or [] if punteggio >= l["da"]), "")
    return {**scheda, "requisiti": requisiti, "punteggio": punteggio, "prima_dei_tetti": prima, "da": chiudi(basso), "a": chiudi(alto), "affidabilita": affidabilita, "fascia": fascia["nome"], "livello": livello, "cosa_fare": fascia["cosa_fare"], "gruppi": gruppi, "tetti_applicati": [t for t in tetti if t["massimo"] < prima], "da_sapere": sapere, "avvisi": avvisi}


def testo_voto(c):
    if c.get("na"):
        return "non si applica"
    if c.get("nd"):
        return "n.d. (conta 5)"
    return f'{tondo(c["voto"] * 10) / 10:g}'.replace(".", ",") + (" (stima)" if c.get("certezza") == "stima" else "")


def punteggi(cartella=".", zitto=False):
    """Calcola tutto e scrive Classifica.md e Cruscotto.html. Restituisce (annunci, aziende)."""
    criteri = leggi_criteri(cartella)

    def lista(nome):
        x = leggi(cartella, nome + ".json", [])
        return x if isinstance(x, list) else x.get(nome) or []

    az = [valuta(x, criteri["aziende"]) for x in lista("aziende")]
    mappa = {normale(n): x for x in az for n in [x["nome"], *(x.get("altri_nomi") or [])]}
    an = [valuta(x, criteri["annunci"], mappa) for x in lista("annunci")]
    for lista in (az, an):
        lista.sort(key=lambda x: (-x["punteggio"], -x["affidabilita"]))
    base = pathlib.Path(cartella)
    base = base / "ricerche" if (base / "ricerche").is_dir() else base
    (base / "Classifica.md").write_text(classifica(an, az, criteri), encoding="utf-8")
    (base / "Cruscotto.html").write_text(cruscotto(an, az, criteri, stato(carica(cartella))), encoding="utf-8")
    if not zitto:
        for w in [w for x in an + az for w in x["avvisi"]]:
            print("Attenzione: " + w)
        for titolo, lista in (("Annunci", an), ("Aziende", az)):
            for x in lista:
                print(f'{titolo}: {x["punteggio"]:3} ({x["da"]}-{x["a"]}) {x["fascia"]}, {x["livello"]}  {x.get("nome") or x["titolo"] + " – " + x["azienda"]}  [dati certi {x["affidabilita"]}%]')
        print(f'Creati {base / "Classifica.md"} e {base / "Cruscotto.html"}')
    return an, az


# ---------------------------------------------------------------- la ricerca degli annunci (stesse regole di lib/avanzamento.js)
# Qui i portali li apre l'assistente: questo file tiene il conto di che cosa è stato letto e non lascia dire "finita" prima del tempo.

POCHE = 4
NOMI_PORTALI = re.compile(r"(?:jobup|jobs ch|jobscout24|jobcloud|jobagent|indeed)\Z")
CODICE_LUNGO = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", re.I)


def titolo_nudo(t):
    t = re.sub(r"[0-9]{1,3}\s*(?:-|–|bis|a|to)?\s*[0-9]{0,3}\s*%", " ", str(t or ""))
    return normale(re.sub(r"\((?:[a-z]{1,2}[/|, *]*){1,4}\)|\b[mfwhd](?:/[mfwhdx]){1,3}\b", " ", t, flags=re.I | re.A))


def azienda_nuda(a):
    n = re.sub(r"\s+", " ", re.sub(r"\b(?:sa|ag|sagl|gmbh|ltd|sarl|srl|spa|schweiz|suisse|svizzera|switzerland)\b", " ", normale(a))).strip()
    return "" if NOMI_PORTALI.match(n) else n


def chiavi(x):
    """Due annunci sono lo stesso se coincide una di queste chiavi."""
    link, uuid = str(x.get("link") or ""), None
    if re.search(r"job(?:s|up|scout24)\.ch", link):
        uuid = CODICE_LUNGO.search(link)
    gemello, azienda = x.get("gemello") or (uuid[0].lower() if uuid else ""), azienda_nuda(x.get("azienda"))
    return [k for k in (
        gemello and "g" + gemello,
        azienda and f"c{titolo_nudo(x.get('titolo'))}|{azienda}",
        link and "l" + re.sub(r"^https?://(?:www\.)?|[?#].*\Z|/\Z", "", link).lower() + (re.sub(r"^[^?#]*", "", link) if re.search(r"[?#]", link) else ""),
    ) if k]


def codice(s):
    n, t = int(hashlib.sha1(s.encode("utf-8")).hexdigest()[:10], 16), ""
    while n:
        n, r = divmod(n, 36)
        t = "0123456789abcdefghijklmnopqrstuvwxyz"[r] + t
    return t.rjust(8, "0")


INTERE = {"intern", "sales", "store", "advisor"}  # valgono solo intere: "intern" non è "internazionale"


def contiene(testo, parole):
    return any((f" {p} " if len(p) <= 4 or p in INTERE else f" {p}") in f" {testo} " for p in parole)


def famiglie(filtri):
    return [x for x in filtri.get("famiglie") or [] if x and x.get("nome") and x.get("cerca")]


def carica(cartella):
    v = leggi(cartella, "annunci.json", [])
    return {"filtri": leggi(cartella, "ricerca.json", {}), "copertura": leggi(cartella, "copertura.json", None), "trovati": leggi(cartella, "trovati.json", {}),
            "esiti": {"annunci": {}, "aperti": {}, "aggiunti": {}, **leggi(cartella, "esiti.json", {})}, "valutati": v if isinstance(v, list) else v.get("annunci") or []}


def coda(tutto):
    """Ogni annuncio trovato con il suo stato; "da" sono quelli che nessuno ha ancora guardato, dal più vicino ai ruoli cercati."""
    f, es = tutto["filtri"], tutto["esiti"]
    ruoli = [p for p in map(normale, [*(f.get("parole_ruolo") or []), *(p for x in famiglie(f) for p in [*(x.get("titoli") or []), *x["cerca"]])]) if p]
    escluse = [p for p in map(normale, f.get("parole_escluse") or []) if p]
    noti = {k for v in tutto["valutati"] for k in chiavi(v)}
    da, conto = [], {"valutate": 0, "scartate": 0, "parola": 0}
    insieme = {**tutto["trovati"], **es["aggiunti"]}
    for i, a in insieme.items():
        t = titolo_nudo(a.get("titolo"))
        vicino = contiene(t, ruoli)
        if any(k in noti for k in chiavi(a)):
            conto["valutate"] += 1
        elif es["annunci"].get(i):
            conto["scartate"] += 1
        elif not vicino and any(contiene(t, [p]) for p in escluse):
            conto["parola"] += 1
        else:
            da.append({"id": i, **a, "inLinea": vicino})
    da.sort(key=lambda x: str(x.get("data") or ""), reverse=True)
    da.sort(key=lambda x: (not x["inLinea"], -len(x.get("parole") or [])))
    return {"da": da, "totale": len(insieme), **conto}


def stato(tutto):
    f, c, aperti = tutto["filtri"], tutto["copertura"], tutto["esiti"]["aperti"]
    if not c:
        return None
    manca, non_letti, fam = [], [], famiglie(f)
    vale = lambda x: bool(x) and (x.get("giro") == c["giro"] or bool(x.get("sempre")))
    if len(fam) < POCHE and not f.get("poche_famiglie_perche"):
        manca.append(f'famiglie di ruoli: ce ne sono {len(fam)}, ne servono almeno {POCHE} (o il motivo in "poche_famiglie_perche")')
    quota, fatti = 0, 0
    for i, p in c["portali"].items():
        e = aperti.get(i)
        if vale(e):
            quota, fatti = quota + 1, fatti + 1
            if e["esito"] == "non letto":
                non_letti.append({"nome": p["nome"], "perche": e["perche"]})
            elif e.get("perche"):
                non_letti.append({"nome": p["nome"], "perche": 'letto in parte: ' + re.sub(r"^in parte:\s*", "", e["perche"], flags=re.I)})
            continue
        if p["modo"] == "browser":
            manca.append(f'{p["nome"]}: da aprire nel browser ({p["perche"]})')
            continue
        r = list(p["ricerche"].values())
        buone = [x for x in r if x.get("fatto")]
        somma = 0
        for x in r:
            somma += 1 if x.get("fatto") else min(0.95, x["lette"] / x["pagine"]) if x.get("pagine") else 0
        quota += somma / len(r) if r else 0
        if r and len(buone) == len(r) and not any(x.get("tronca") for x in buone) and any(x.get("annunci") for x in r):
            fatti += 1
            if p.get("parziale"):
                non_letti.append({"nome": p["nome"], "perche": p["parziale"]})
        elif c.get("fine"):
            male = [x for x in r if not x.get("fatto")]
            come = (male[0].get("errore") if male else None) or ("troppe pagine: servono parole più precise" if any(x.get("tronca") for x in r) else "nessun annuncio trovato, la pagina potrebbe essere cambiata")
            manca.append(f'{p["nome"]}: {("non letto" if len(r) == 1 else f"{len(male)} ricerche su {len(r)} non lette") if male else "lettura da controllare"} ({come})')
    s, k = c.get("siti") or {}, c.get("carriere") or {}
    n = lambda x, chiave: x.get(chiave) or 0
    tutte = aperti.get("carriere")
    pagine = k.get("da_aprire") or []
    da_aprire = [x for x in pagine if not vale(aperti.get(x["id"])) and not vale(tutte)]
    if c.get("fine") and n(s, "totale") > n(s, "fatte"):
        manca.append(f'siti delle aziende: {s["totale"] - n(s, "fatte")} ancora da cercare')
    if s.get("limite"):
        non_letti.append({"nome": "Aziende", "perche": f'cercato il sito delle prime {s["totale"]} su {s["tutte"]}, per tua scelta'})
    if s.get("mute"):
        non_letti.append({"nome": "Siti delle aziende", "perche": f'{s["mute"]} non hanno risposto nemmeno al secondo tentativo'})
    if s.get("agenzie_fuori"):
        non_letti.append({"nome": "Agenzie del personale", "perche": f'{len(s["agenzie_fuori"])} autorizzate ma assenti dal censimento, da cercare a mano: {", ".join(s["agenzie_fuori"])}'})
    if s.get("agenzie_errore"):
        non_letti.append({"nome": "Agenzie del personale", "perche": s["agenzie_errore"]})
    if s.get("vietate"):
        non_letti.append({"nome": "Siti delle aziende", "perche": f'{s["vietate"]} non accettano la lettura automatica'})
    if s.get("assente"):
        non_letti.append({"nome": "Aziende del territorio", "perche": s["assente"]})
    if s.get("manca"):
        manca.append('aziende del territorio: manca il censimento (territorio.md), oppure il motivo in "senza_censimento_perche"')
    if c.get("fine") and n(k, "totale") > n(k, "lette"):
        manca.append(f'pagine "lavora con noi": {k["totale"] - n(k, "lette")} non ancora lette')
    if da_aprire:
        manca.append(f"pagine di aziende da aprire a mano: {len(da_aprire)} (elenco: --da-aprire)")
    for x in pagine:
        e = aperti.get(x["id"]) or tutte
        if vale(e) and e["esito"] == "non letto":
            non_letti.append({"nome": x["nome"], "perche": e["perche"]})
    non_letti += k.get("non_lette") or []
    q = coda(tutto)
    if q["da"]:
        manca.append(f'annunci da guardare: {len(q["da"])} su {q["totale"]}')
    if not c.get("fine"):
        manca.insert(0, "lettura automatica non conclusa")
    fasi = []
    for nome, fatte, totale, peso, q_ in (("Portali", fatti, len(c["portali"]), 60, quota / len(c["portali"]) if c["portali"] else 0), ("Siti delle aziende", n(s, "fatte"), n(s, "totale"), n(s, "totale") / 40, None),
                                          ('Pagine "lavora con noi"', n(k, "lette"), n(k, "totale"), n(k, "totale") / 20, None), ("Annunci guardati", q["totale"] - len(q["da"]), q["totale"], 45, None)):
        if totale or not c.get("fine"):
            fasi.append({"nome": nome, "fatte": fatte, "totale": totale, "peso": peso, "quota": q_ if q_ is not None else fatte / totale if totale else 0})
    parti = 0
    for x in fasi:
        parti += x["quota"] * x["peso"]
    perc = 100 if not manca else min(99, math.floor(parti / sum(x["peso"] for x in fasi) * 100)) if fasi else 0
    return {"giro": c["giro"], "fine": c.get("fine"), "finita": not manca, "perc": perc, "fasi": fasi, "manca": manca, "nonLetti": non_letti, "valutate": q["valutate"], "famiglie": [x["nome"] for x in fam]}


def riga(s):
    n = tondo(s["perc"] / 100 * 24)
    return f'{"█" * n}{"░" * (24 - n)} {s["perc"]}%  ' + " · ".join(f'{x["nome"]} {x["fatte"]}/{x["totale"]}' for x in s["fasi"])


def portali_della_zona(cartella, filtri):
    paese = filtri.get("portali_paese") or "svizzera"
    vicino = pathlib.Path(__file__).resolve().parent / "portali" / f"{paese}.json"
    tutti = json.loads(vicino.read_text(encoding="utf-8"))["portali"] if vicino.exists() else json.loads(PORTALI_INCLUSI)["portali"] if PORTALI_INCLUSI and paese == "svizzera" else []
    tutti = tutti + (leggi(cartella, "portali.json", {}).get("portali") or [])
    cantoni, esclusi = filtri.get("cantoni") or [], filtri.get("portali_esclusi") or {}
    return [p for p in tutti if p["id"] not in esclusi and (not p.get("cantoni") or not cantoni or set(p["cantoni"]) & set(cantoni))]


def ricerca(o):
    """Tiene il conto della ricerca. Esce con errore finché manca qualcosa."""
    dati = (dove(o.cartella, "ricerca.json") or pathlib.Path(o.cartella) / "ricerca.json").parent
    adesso, tutto = datetime.datetime.now(), carica(o.cartella)
    f, c, es = tutto["filtri"], tutto["copertura"], tutto["esiti"]
    ids = [x for x in re.split(r"[\s,;]+", o.letto or o.non_letto or o.scarta or "") if x]
    motivo = (o.perche or "").strip()

    def scrivi(nome, x):
        (dati / nome).write_text(json.dumps(x, ensure_ascii=False, indent=1), encoding="utf-8")

    if o.nuova or not c:
        if len(famiglie(f)) < POCHE and not f.get("poche_famiglie_perche"):
            raise SystemExit(f'In ricerca.json servono almeno {POCHE} famiglie di ruoli: "famiglie": [{{ "nome": "...", "cerca": ["parola", ...], "titoli": ["pezzo di titolo", ...] }}], prese da tutto il profilo e dal portfolio. Oppure scrivi il motivo in "poche_famiglie_perche".')
        elenco = portali_della_zona(o.cartella, f)
        if not elenco:
            raise SystemExit('Nessun portale: elencali in portali.json, {"portali": [{"id": "...", "nome": "...", "browser": "https://...", "perche": "si apre a mano"}]}.')
        if not f.get("cantoni"):
            print('Attenzione: "cantoni" è vuoto in ricerca.json, l\'elenco comprende i portali di tutte le regioni.')
        aziende = leggi(o.cartella, "aziende.json", [])
        aziende = aziende if isinstance(aziende, list) else aziende.get("aziende") or []
        c = {"giro": adesso.isoformat()[:16], "fine": adesso.isoformat(), "cantoni": f.get("cantoni") or [], "famiglie": [x["nome"] for x in famiglie(f)], "esclusi": f.get("portali_esclusi") or {},
             "portali": {p["id"]: {"nome": p["nome"], "tipo": p.get("tipo"), "modo": "browser", "perche": p.get("perche") or "si legge con la ricerca web, fino all'ultima pagina", "url": p.get("browser") or p.get("sito") or p.get("url") or re.sub(r"(https?://[^/]+).*", r"\1", p.get("cerca") or "")} for p in elenco},
             "siti": {"assente": "aperte solo le pagine delle aziende valutate: qui la lettura automatica di tutte le altre non c'è"},
             "carriere": {"da_aprire": [{"id": codice(x["carriere"]), "nome": x["nome"], "url": x["carriere"], "motivo": "azienda valutata"} for x in aziende if x.get("carriere")]}}
        scrivi("copertura.json", c)
        tutto = {**tutto, "copertura": c}
    if o.letto or o.non_letto:
        if o.non_letto and len(motivo) < 8:
            raise SystemExit('Serve il motivo, in parole che la persona capisca: --perche "..."')
        noti = {*c["portali"], "carriere", *(x["id"] for x in c["carriere"].get("da_aprire") or [])}
        for i in ids:
            if i not in noti:
                raise SystemExit(f'"{i}" non è tra i portali o le pagine di questa ricerca: guarda --da-aprire.')
            es["aperti"][i] = {"esito": "letto" if o.letto else "non letto", "perche": motivo, "giro": c["giro"], "quando": OGGI, **({"sempre": True} if o.sempre else {})}
        if o.annunci:
            base = {**tutto["trovati"], **es["aggiunti"]}
            per, nuovi = {k: i for i, x in base.items() for k in chiavi(x)}, 0
            for x in json.loads(pathlib.Path(o.annunci).read_text(encoding="utf-8-sig")):
                if not x.get("titolo") or not x.get("link"):
                    continue
                gia = next((per[k] for k in chiavi(x) if k in per), None)
                i = gia or codice(chiavi(x)[0])
                if not gia:
                    base[i] = es["aggiunti"][i] = {"titolo": str(x["titolo"])[:180], **{k: x.get(k) or "" for k in ("azienda", "luogo", "link", "data")}, "dal": OGGI, "fonti": [], "parole": []}
                    nuovi += 1
                if ids[0] not in base[i]["fonti"]:
                    base[i]["fonti"].append(ids[0])
                per.update({k: i for k in chiavi(x)})
            print(f"Annunci nuovi: {nuovi}.")
    if o.scarta:
        if not motivo:
            raise SystemExit('Serve un motivo: --perche "..."')
        for i in ids:
            if i not in tutto["trovati"] and i not in es["aggiunti"]:
                raise SystemExit(f"Nessun annuncio con il codice {i}.")
            es["annunci"][i] = motivo
    if ids:
        es["aggiornato"] = int(adesso.timestamp() * 1000)
        scrivi("esiti.json", es)
    s = stato(tutto)
    if o.da_guardare:
        for x in coda(tutto)["da"][:o.quante]:
            print(f'{x["id"]} {"*" if x["inLinea"] else " "} {x["titolo"]} | {x.get("azienda")} | {x.get("luogo")} | {x.get("link")}')
    elif o.da_aprire:
        fatto = lambda i: any(e and (e["giro"] == c["giro"] or e.get("sempre")) for e in (es["aperti"].get(i),))
        for i, p in c["portali"].items():
            if p["modo"] == "browser" and not fatto(i):
                print(f'{i} | {p["nome"]} | {p["url"]} | {p["perche"]}')
        for x in c["carriere"].get("da_aprire") or []:
            if not fatto(x["id"]) and not fatto("carriere"):
                print(f'{x["id"]} | {x["nome"]} | {x["url"]} | {x["motivo"]}')
    print(riga(s))
    if s["nonLetti"]:
        print("Non letti, con il motivo:\n" + "\n".join(f'  - {x["nome"]}: {x["perche"]}' for x in s["nonLetti"]))
    if not s["finita"]:
        raise SystemExit("NON è finita. Manca:\n" + "\n".join("  - " + x for x in s["manca"]))
    print("Ricerca completa: tutto quello che si poteva leggere è stato letto, e ogni annuncio ha un esito.")



def nome_di(x):
    return x.get("nome") or f'{x.get("titolo")}, {x.get("azienda")}'


def classifica(an, az, criteri):
    cella = lambda s: re.sub(r"\s+", " ", str(s or "").replace("|", "/")).strip()
    link = lambda t, u: f"[{cella(t)}]({u})" if re.match(r"https?://", u or "") else cella(t)
    out = [f"# Classifica – {OGGI}", "", "Generata da headhunter.py. Tra parentesi l'intervallo in cui può muoversi il punteggio, vista la parte stimata o mancante.", ""]
    for titolo, lista in (("Annunci", an), ("Aziende", az)):
        out += [f"## {titolo} ({len(lista)})", "", "| Punteggio | Fascia | Nome | Luogo | Dati certi |", "|---|---|---|---|---|"]
        out += [f'| **{x["punteggio"]}** ({x["da"]}–{x["a"]}) | {x["fascia"]}, {x["livello"].lower()} | {link(nome_di(x), x.get("link") or x.get("sito"))} | {cella(x.get("luogo"))} | {x["affidabilita"]}% |' for x in lista] + [""]
    out += ["---", "", "# Dettaglio dei voti", ""]
    for x in an + az:
        out += [f'### {nome_di(x)} – {x["punteggio"]}/100', ""]
        if x["tetti_applicati"]:
            out += [f'Senza limiti sarebbe {x["prima_dei_tetti"]}: ' + "; ".join(f'{t["nome"]} (massimo {t["massimo"]})' for t in x["tetti_applicati"]) + ".", ""]
        out += [s + "." for s in x["da_sapere"]]
        for r in x["requisiti"]:
            stato = "da chiarire" if r["ignota"] else "coperto" if r["copertura"] >= 1 else "in parte" if r["copertura"] > 0 else "**manca**"
            out.append(f'- {stato}: {cella(r.get("testo"))} ({r["tipo"]}{", principale" if r.get("principale") else ""})' + (f' – {cella(r["prova"])}' if r.get("prova") else ""))
        out += ["", "| Criterio | Voto | Peso | Perché |", "|---|---|---|---|"]
        out += [f'| {c["nome"]} | {testo_voto(c)} | {c["peso"]} | {cella(c.get("prova"))}{" " + link("fonte", c["fonte"]) if c.get("fonte") else ""} |' for g in x["gruppi"] for c in g["criteri"]] + [""]
    return "\n".join(out)


STILE = """:root{color-scheme:light dark;--f:light-dark(#f6f7f9,#121314);--c:light-dark(#fff,#191919);--t:light-dark(#191919,#efefef);--q:light-dark(#5d6166,#a6a9ad);--l:light-dark(#e1e4e8,#303336);--v:light-dark(#dbe9fb,#1c3352);--a:light-dark(#1b64be,#84b9f3)}
*{box-sizing:border-box}body{margin:0 auto;max-width:980px;padding:24px 16px;background:var(--f);color:var(--t);font:15px/1.5 system-ui,sans-serif}h1{font-size:25px;margin:0}h2{font-size:19px;margin:28px 0 10px}small,.q{color:var(--q);font-size:13px}a{color:var(--a)}
details{background:var(--c);border:1px solid var(--l);border-radius:10px;margin-bottom:8px}summary{display:grid;grid-template-columns:70px minmax(0,1fr) auto;gap:14px;align-items:center;padding:10px 14px;cursor:pointer;list-style:none}summary strong{font-size:28px;line-height:1.1;display:block}summary b,summary small{display:block}
.corpo{border-top:1px solid var(--l);padding:10px 14px;overflow-x:auto}.tetto{border-left:3px solid #e3b341;padding-left:10px}table{border-collapse:collapse;width:100%;font-size:14px}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid var(--l);vertical-align:top}.barra{display:block;width:90px;height:8px;margin-top:7px;border-radius:4px;background:var(--v);overflow:hidden}.barra i{display:block;height:100%;background:#257de0}
.legenda{display:flex;flex-wrap:wrap;gap:6px 18px;margin:0 0 12px;padding:0;list-style:none;font-size:13px}@media(max-width:600px){summary{grid-template-columns:60px minmax(0,1fr)}summary>:last-child{grid-column:2}}"""


def fascia_ricerca(s):
    if not s:
        return ""
    e = lambda x: html.escape(str(x))
    sbarra = lambda q: f'<span class="barra"><i style="width:{q * 100:.0f}%"></i></span>'
    tendina = lambda titolo, voci: f'<details><summary><span>{len(voci)}</span><span>{titolo}</span></summary><ul class="corpo">{"".join(f"<li>{e(v)}</li>" for v in voci)}</ul></details>' if voci else ""
    fasi = "".join(f'<li>{e(x["nome"])}: <b>{x["fatte"]} di {x["totale"]}</b> {sbarra(x["quota"])}</li>' for x in s["fasi"])
    return f'<h2>{"Ricerca completa" if s["finita"] else "Ricerca in corso"}: {s["perc"]}%</h2><ul class="legenda">{fasi}</ul>' + tendina("Che cosa manca", s["manca"]) + tendina("Non letti, e perché", [f'{x["nome"]}: {x["perche"]}' for x in s["nonLetti"]])


def cruscotto(an, az, criteri, avanzamento=None):
    e = lambda s: html.escape(str(s or ""), quote=True)
    a = lambda t, u: f'<a href="{e(u)}" target="_blank" rel="noopener noreferrer">{e(t)}</a>' if re.match(r"https?://", u or "") else ""

    def scheda(x):
        righe = "".join(
            f'<tr><th colspan="4">{e(g["nome"])}: {g["punteggio"] if g["punteggio"] is not None else "–"}/100</th></tr>' + "".join(
                f'<tr><td>{e(c["nome"])}</td><td>{"" if c.get("na") or c.get("nd") else f"""<span class="barra"><i style="width:{c["voto"] * 10:.0f}%"></i></span>"""}</td><td>{testo_voto(c)}</td><td class="q">{e(c.get("prova"))} {a("Fonte", c.get("fonte"))}</td></tr>' for c in g["criteri"])
            for g in x["gruppi"])
        req = "".join(f'<li><b>{"Da chiarire" if r["ignota"] else "Coperto" if r["copertura"] >= 1 else "In parte" if r["copertura"] > 0 else "Manca"}</b>: {e(r.get("testo"))} <small>{e(r.get("prova"))}</small></li>' for r in x["requisiti"])
        tetti = "".join(f'<p class="tetto"><b>Punteggio limitato a {t["massimo"]}</b>: {e(t["nome"])}. Sarebbe {x["prima_dei_tetti"]}.</p>' for t in x["tetti_applicati"]) + "".join(f'<p class="tetto">{e(s)}.</p>' for s in x["da_sapere"])
        sotto = " · ".join(e(s) for s in (x.get("azienda"), x.get("settore"), x.get("luogo"), x.get("stato")) if s)
        return f'<details><summary><span><strong>{x["punteggio"]}</strong><small>{x["da"]}–{x["a"]}</small></span><span><b>{e(x.get("nome") or x.get("titolo"))}</b><small>{sotto}</small></span><span><b>{e(x["fascia"])}</b><small>{e(x["livello"])}</small></span></summary><div class="corpo"><p>{e(x.get("cosa_fa"))} {a("Annuncio", x.get("link"))} {a("Sito", x.get("sito"))} {a("Lavora con noi", x.get("carriere"))}</p><p><b>Cosa fare:</b> {e(x["cosa_fare"])}.</p>{tetti}{f"<ul>{req}</ul>" if req else ""}<table>{righe}</table><p class="q">Dati certi: {x["affidabilita"]}% del peso.</p></div></details>'

    def parte(titolo, lista, s):
        livelli = s.get("livelli") or []
        legenda = "".join(f'<li><b>{max(1, l["da"])}–{livelli[i - 1]["da"] - 1 if i else 100}</b> {e(l["nome"])}</li>' for i, l in reversed(list(enumerate(livelli))))
        return f'<h2>{titolo} ({len(lista)})</h2><ul class="legenda">{legenda}</ul>' + ("".join(map(scheda, lista)) or '<p class="q">Ancora nessuno.</p>')

    return f'<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cruscotto della ricerca</title><style>{STILE}</style></head><body><h1>Cruscotto della ricerca</h1><small>Aggiornato il {".".join(reversed(OGGI.split("-")))}. Apri una riga per vedere i voti che compongono il punteggio.</small>{fascia_ricerca(avanzamento)}{parte("Annunci", an, criteri["annunci"])}{parte("Aziende", az, criteri["aziende"])}</body></html>'


# ---------------------------------------------------------------- CV e lettere in Word (stessa impaginazione del generatore in cv/)

def documento(corpo, margini):
    try:
        import docx
    except ImportError:
        raise SystemExit("Serve la libreria python-docx: pip install python-docx")
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    from docx.shared import Mm, Pt
    d = docx.Document()
    s = d.sections[0]
    s.page_width, s.page_height = Mm(210), Mm(297)
    s.top_margin, s.bottom_margin, s.left_margin, s.right_margin = (Mm(m) for m in margini)
    st = d.styles["Normal"]
    st.font.name, st.font.size = "Arial", Pt(corpo)
    fonts = st.element.get_or_add_rPr().get_or_add_rFonts()
    for k in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        fonts.set(qn(k), "Arial")
    st.paragraph_format.space_before = st.paragraph_format.space_after = Pt(0)

    def paragrafo(pezzi, prima=0, dopo=0, riga=1.0, linea=False, tab=None, elenco=False, allinea=None, segue=False):
        from docx.enum.text import WD_TAB_ALIGNMENT
        from docx.shared import RGBColor
        p = d.add_paragraph()
        f = p.paragraph_format
        f.space_before, f.space_after, f.line_spacing, f.keep_with_next = Pt(prima), Pt(dopo), riga, segue
        if allinea is not None:
            p.alignment = allinea
        if tab:
            f.tab_stops.add_tab_stop(tab, WD_TAB_ALIGNMENT.RIGHT)
        if elenco:
            f.left_indent, f.first_line_indent = Mm(5.3), Mm(-3.9)
            f.tab_stops.add_tab_stop(Mm(5.3))
        for testo, stile in pezzi:
            r = p.add_run(testo)
            r.bold, r.italic = stile.get("b"), stile.get("i")
            if stile.get("pt"):
                r.font.size = Pt(stile["pt"])
            if stile.get("c"):
                r.font.color.rgb = RGBColor.from_string(stile["c"])
        if linea:
            bordi, b = OxmlElement("w:pBdr"), OxmlElement("w:bottom")
            for k, v in (("val", "single"), ("sz", "8"), ("space", "1"), ("color", ACCENTO)):
                b.set(qn("w:" + k), v)
            bordi.append(b)
            # pBdr va prima di spaziature e rientri, altrimenti Word segnala il file
            dopo_di = [x for x in p._p.get_or_add_pPr() if x.tag in (qn("w:pStyle"), qn("w:keepNext"), qn("w:keepLines"), qn("w:widowControl"))]
            dopo_di[-1].addnext(bordi) if dopo_di else p._p.get_or_add_pPr().insert(0, bordi)
        return p

    return d, paragrafo, s.page_width - s.left_margin - s.right_margin


ACCENTO, GRIGIO = "1F4E79", "505050"


# "Da non dichiarare" di CONTESTO.md: stesse regole di cv/controllo.js
SEZIONE = re.compile(r"non dichiarare|do not (?:claim|declare)|nicht angeben|ne pas (?:d[ée]clarer|mentionner)", re.I)
TITOLI = re.compile(r"^(?:titol[oi]|titles?|titel|titres?)\s*:\s*", re.I)
ESCLUSI = {"file", "photo", "labels", "name", "contact", "recipient", "date", "dates", "greeting", "closing"}


def piatto(s):
    return re.sub("[\u0300-\u036f]", "", unicodedata.normalize("NFD", str(s))).lower()


def cerca(parola):
    inizio = parola.endswith("*")
    corpo = piatto(parola[:-1] if inizio else parola).strip()
    if not corpo:
        raise SystemExit(f'"Da non dichiarare": parola non valida "{parola}"')
    pezzi = [re.escape(p) for p in re.split(r"[\s-]+", corpo) if p]
    return parola, re.compile(r"(?:^|[^a-z0-9])" + r"[\s-]+".join(pezzi) + ("" if inizio else r"(?![a-z0-9])"))


def leggi_regole(contesto):
    """La tabella | Parole | Solo insieme a | Salvo se c'è | Perché |. None = la sezione non c'è."""
    righe = contesto.splitlines()
    da = next((i for i, r in enumerate(righe) if re.match(r"#{1,6}\s", r) and SEZIONE.search(r)), None)
    if da is None:
        return None
    fine = next((i for i, r in enumerate(righe) if i > da and re.match(r"#{1,6}\s", r)), len(righe))
    elenco = lambda cella: [cerca(p) for p in (re.sub(r'^[`"«“]+|[`"»”]+$', "", x.strip()).strip() for x in cella.split(",")) if p]
    regole = []
    for r in [r for r in righe[da + 1:fine] if r.strip().startswith("|")][2:]:
        celle = [c.strip() for c in re.sub(r"^\||\|$", "", r.strip()).split("|")]
        parole, insieme, salvo, perche = (celle + [""] * 4)[:4]
        if re.match(r"^<.*>$", parole) or not (parole + insieme + salvo + perche):
            continue
        if not parole:
            raise SystemExit(f'"Da non dichiarare": riga senza parole: {r.strip()}')
        regole.append({"titoli": bool(TITOLI.match(parole)), "parole": elenco(TITOLI.sub("", parole)), "insieme": elenco(insieme), "salvo": elenco(salvo), "perche": perche or "fatto non verificato"})
    return regole


def frasi(dato, posto="", titolo=False):
    if isinstance(dato, str):
        for f in re.split(r"(?<=[.!?;])\s+", dato):
            yield posto, titolo, f
    elif isinstance(dato, (list, tuple)):
        for x in dato:
            yield from frasi(": ".join(x) if posto == "skills" and isinstance(x, (list, tuple)) else x, posto, titolo)
    elif isinstance(dato, dict):
        for k, x in dato.items():
            if k not in ESCLUSI:
                yield from frasi(x, f"{posto} > {k}" if posto else k, k == "title")


def problemi(dati, regole):
    trovati = []
    for posto, titolo, frase in frasi(dati):
        testo = piatto(frase)
        c = lambda x: x[1].search(testo)
        if "[?]" in frase:
            trovati.append({"dove": posto, "frase": frase, "parola": "[?]", "perche": "fatto ancora da verificare"})
        for r in regole:
            parola = next((p for p in r["parole"] if c(p)), None) if titolo or not r["titoli"] else None
            if parola and (not r["insieme"] or any(map(c, r["insieme"]))) and not any(map(c, r["salvo"])):
                trovati.append({"dove": posto, "frase": frase, "parola": parola[0], "perche": r["perche"]})
    return trovati


def via_libera(dati, file, cartella="."):
    """Si ferma se il documento contiene qualcosa che la persona non può dichiarare."""
    posti = [pathlib.Path(cartella), pathlib.Path(cartella) / "..", *list(pathlib.Path(file).resolve().parents)[:3]]
    contesto = next((p / "CONTESTO.md" for p in posti if (p / "CONTESTO.md").exists()), None)
    regole = leggi_regole(contesto.read_text(encoding="utf-8-sig")) if contesto else None
    if regole is None:
        raise SystemExit(f'{file}: NON creato. In CONTESTO.md manca la sezione "### Da non dichiarare" con la sua tabella: senza, non posso controllare cosa c\'è scritto.')
    if not regole:
        print('La tabella "Da non dichiarare" di CONTESTO.md è vuota, quindi ho cercato solo i fatti segnati [?].')
    trovati = problemi(dati, regole)
    if trovati:
        raise SystemExit(f'{file}: NON creato, {len(trovati)} cose da togliere (tabella "Da non dichiarare" di CONTESTO.md):\n' + "\n".join(f'  - {t["dove"]}: "{t["parola"]}", {t["perche"]}\n      {t["frase"][:160]}' for t in trovati))


def controlla(dati, servono, file):
    """Ferma subito un file incompleto e segnala i segnaposto rimasti."""
    mancano = [k for k in servono if not dati.get(k)]
    if mancano:
        raise SystemExit(f"Nel file {file} manca: {', '.join(mancano)}. Parti dal modello.")
    testi = lambda x: [x] if isinstance(x, str) else [t for y in (x.values() if isinstance(x, dict) else x if isinstance(x, list) else []) for t in testi(y)]
    segnaposto = sorted({m for t in testi(dati) for m in re.findall(r"\[[^\]\n]{2,40}\]|<[^>\n]{2,40}>", t)})
    if segnaposto:
        print("ATTENZIONE, da completare prima di inviare: " + ", ".join(segnaposto))


def salva(d, nome, uscita):
    cartella = pathlib.Path(uscita)
    cartella.mkdir(parents=True, exist_ok=True)
    f = cartella / f"{nome}.docx"
    d.save(f)
    print(f"Creato {f}")
    noti = ("/Applications/LibreOffice.app/Contents/MacOS/soffice", r"C:\Program Files\LibreOffice\program\soffice.exe")
    ufficio = shutil.which("soffice") or shutil.which("libreoffice") or next((x for x in noti if pathlib.Path(x).exists()), None)
    if ufficio:
        subprocess.run([ufficio, "--headless", "--convert-to", "pdf", "--outdir", str(cartella), str(f)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=180)
        if f.with_suffix(".pdf").exists():
            print(f'Creato {f.with_suffix(".pdf")}')
    else:
        print("LibreOffice non c'è: per il PDF apri il file in Word e salva come PDF.")
    return f


def a_destra(run):
    from docx.oxml import parse_xml
    from docx.oxml.ns import nsdecls, qn
    dentro = run._r.find(qn("w:drawing")).find(qn("wp:inline"))
    ancora = parse_xml(
        f'<wp:anchor {nsdecls("wp", "a", "r")} distT="0" distB="0" distL="114300" distR="0" simplePos="0" relativeHeight="1" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1">'
        '<wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="margin"><wp:align>right</wp:align></wp:positionH>'
        '<wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV></wp:anchor>')
    for pezzo in list(dentro):
        ancora.append(pezzo)
        if pezzo.tag == qn("wp:extent"):
            ancora.append(parse_xml(f'<wp:wrapSquare {nsdecls("wp")} wrapText="bothSides"/>'))
    dentro.getparent().replace(dentro, ancora)


def cv(dati, uscita="."):
    """CV a colonna singola. dati = dizionario con le chiavi di cv/variants/esempio-it.js."""
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    from docx.shared import Mm
    controlla(dati, ["file", "name", "headline", "contact", "labels", "profile", "skills", "experience", "education"], "del CV")
    if isinstance(dati["contact"], str):
        dati = {**dati, "contact": [dati["contact"]]}
    for r in dati["experience"]:
        if not r.get("line") and not (r.get("org") and r.get("bullets")):
            raise SystemExit(f'Esperienza "{r.get("title")}": servono "org" e "bullets", oppure una "line" per i ruoli brevi.')
    arioso = bool(dati.get("airy"))
    d, p, largo = documento((dati.get("bodySize") or 20) / 2, (11, 10, 14, 14))
    d.core_properties.author, d.core_properties.title = dati["name"], f'CV {dati["name"]}'
    L, riga = dati["labels"], 1.15 if arioso else 1.03
    titolo = lambda t: p([(t.upper(), {"b": 1, "pt": 11, "c": ACCENTO})], prima=12 if arioso else 8, dopo=4, linea=True, segue=True)
    punto = lambda t: p([("•\t" + t, {})], dopo=2 if arioso else 1, riga=riga, elenco=True)
    testa = p([(dati["name"].upper(), {"b": 1, "pt": 18, "c": ACCENTO})], dopo=1)
    if dati.get("photo"):  # percorso di un'immagine quadrata: sta in alto a destra e il testo le gira intorno
        immagine = testa.add_run()
        immagine.add_picture(str(dati["photo"]), width=Mm(27.5), height=Mm(27.5))
        a_destra(immagine)
    p([(dati["headline"], {"b": 1, "pt": 11})], dopo=3)
    for i, c in enumerate(dati["contact"]):
        p([(c, {"c": GRIGIO} if i == len(dati["contact"]) - 1 else {})], dopo=1)
    titolo(L["profile"])
    p([(dati["profile"], {})], dopo=2, riga=1.08, allinea=WD_ALIGN_PARAGRAPH.JUSTIFY)
    titolo(L["skills"])
    for etichetta, testo in dati["skills"]:
        p([(etichetta + ": ", {"b": 1}), (testo, {})], prima=1, dopo=2, riga=riga)
    titolo(L["experience"])
    for r in dati["experience"]:
        p([(r["title"], {"b": 1}), *([(" – " + r["line"], {})] if r.get("line") else []), ("\t" + r["dates"], {"c": GRIGIO})], prima=9 if arioso else 5, tab=largo, segue=not r.get("line"))
        if not r.get("line"):
            p([(r["org"], {"i": 1, "c": GRIGIO})], dopo=1, segue=True)
            for b in r["bullets"]:
                punto(b)
    titolo(L["education"])
    for x in dati["education"]:
        p([(x["title"], {"b": 1}), *([(" – " + x["detail"], {})] if x.get("detail") else []), ("\t" + (x.get("dates") or ""), {"c": GRIGIO})], prima=2, dopo=0 if x.get("note") else 1.5, tab=largo)
        if x.get("note"):
            p([(x["note"], {"c": GRIGIO})], dopo=1.5)
    if dati.get("extra"):
        titolo(dati["extra"]["heading"])
        for b in dati["extra"]["bullets"]:
            punto(b)
    return salva(d, dati["file"], uscita)


def lettera(dati, uscita="."):
    """Lettera di una pagina. dati = dizionario con le chiavi di cv/letters/esempio.js."""
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    controlla(dati, ["file", "name", "contact", "recipient", "date", "subject", "greeting", "body", "closing"], "della lettera")
    if not isinstance(dati["contact"], str):
        dati = {**dati, "contact": "  |  ".join(dati["contact"])}
    if isinstance(dati["recipient"], str):
        dati = {**dati, "recipient": [dati["recipient"]]}
    d, p, _ = documento(10.5, (20, 20, 22, 22))
    d.core_properties.author, d.core_properties.title = dati["name"], dati["subject"]
    p([(dati["name"].upper(), {"b": 1, "pt": 16, "c": ACCENTO})], dopo=1)
    p([(dati["contact"], {"c": GRIGIO})], dopo=20, linea=True)
    for i, r in enumerate(dati["recipient"]):
        p([(r, {})], dopo=15 if i == len(dati["recipient"]) - 1 else 0)
    p([(dati["date"], {})], dopo=15, allinea=WD_ALIGN_PARAGRAPH.RIGHT)
    p([(dati["subject"], {"b": 1})], dopo=15)
    p([(dati["greeting"], {})], dopo=8, riga=1.25)
    for t in dati["body"]:
        p([(t, {})], dopo=8, riga=1.25, allinea=WD_ALIGN_PARAGRAPH.JUSTIFY)
    p([(dati["closing"], {})], prima=10, dopo=25)
    p([(dati["name"], {})])
    return salva(d, dati["file"], uscita)


if __name__ == "__main__":
    x = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    x.add_argument("comando", choices=["preseleziona", "punteggi", "ricerca", "cv", "lettera", "criteri"])
    x.add_argument("file", nargs="?", help="il file .json di cv o lettera")
    x.add_argument("--cartella", default=".")
    x.add_argument("--uscita", default=".")
    x.add_argument("--quante", type=int, default=60)
    for nome in ("--letto", "--non-letto", "--annunci", "--scarta", "--perche"):
        x.add_argument(nome)
    for nome in ("--nuova", "--da-aprire", "--da-guardare", "--sempre"):
        x.add_argument(nome, action="store_true")
    o = x.parse_args()
    if o.comando == "preseleziona":
        preseleziona(o.cartella, o.quante)
    elif o.comando == "ricerca":
        ricerca(o)
    elif o.comando == "punteggi":
        punteggi(o.cartella)
    elif o.comando == "criteri":
        c, f = leggi_criteri(o.cartella), (dove(o.cartella, "aziende.json") or pathlib.Path(o.cartella) / "x").parent / "criteri.json"
        if f.exists():
            raise SystemExit(f"{f} c'è già: modificalo lì.")
        f.write_text(json.dumps(c, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f'Creato {f}. I pesi di "aziende" e di "annunci" devono sempre sommare a 100.')
    else:
        if not o.file:
            x.error("indica il file .json")
        contenuti = json.loads(pathlib.Path(o.file).read_text(encoding="utf-8-sig"))
        via_libera(contenuti, o.file, o.cartella)
        {"cv": cv, "lettera": lettera}[o.comando](contenuti, o.uscita)
