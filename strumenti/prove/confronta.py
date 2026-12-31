"""Fa gli stessi conti di controlla.js con la versione Python della skill. Uso: python confronta.py <domande.json> <risposte.json>"""
import json
import pathlib
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "headhunter" / "scripts"))
import headhunter as h  # noqa: E402

domande = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"))
criteri = domande["criteri"]


def esito(x):
    return [x["punteggio"], x["prima_dei_tetti"], x["da"], x["a"], x["affidabilita"], x["fascia"], x["livello"], [g["punteggio"] for g in x["gruppi"]], [t["nome"] for t in x["tetti_applicati"]], x["da_sapere"], x["avvisi"]]


aziende = [h.valuta(x, criteri["aziende"]) for x in domande["aziende"]]
mappa = {h.normale(x["nome"]): x for x in aziende}
annunci = [h.valuta(x, criteri["annunci"], mappa) for x in domande["annunci"]]
regole = h.leggi_regole(domande["contesto"])
documenti = [[[p["dove"], p["parola"]] for p in h.problemi(d["dati"], regole)] for d in domande["documenti"]]
ricerche = []
for t in domande["ricerche"]:
    s, q = h.stato(t), h.coda(t)
    ricerche.append([s, h.riga(s), [x["id"] for x in q["da"]], q["scartate"], q["parola"], [h.chiavi(x) for x in t["trovati"].values()]])
pathlib.Path(sys.argv[2]).write_text(json.dumps({"aziende": list(map(esito, aziende)), "annunci": list(map(esito, annunci)), "documenti": documenti, "ricerche": ricerche}, ensure_ascii=False), encoding="utf-8")
