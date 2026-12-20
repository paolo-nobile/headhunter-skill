// Versione di esempio con dati inventati: copiala, cambia "file" e sostituisci i contenuti
// con i fatti verificati di CONTESTO.md. Una riga = un fatto dell'archivio.
module.exports = {
  file: "CV_Anna_Esempio_Marketing_IT",
  photo: false, // true per cv/foto.png, oppure un percorso: "foto-nuova.png"
  // bodySize: 21, airy: true,  // per le versioni su due pagine
  name: "Anna Esempio",
  headline: "Digital Marketing | Campagne e contenuti | Dati e processi",
  contact: [
    "Via Esempio 1, 0000 Città  |  +00 00 000 00 00  |  anna.esempio@example.com",
    "linkedin.com/in/anna-esempio",
  ],
  labels: {
    profile: "Profilo",
    skills: "Competenze",
    experience: "Esperienza professionale",
    education: "Formazione e certificati",
  },
  profile:
    "Specialista di marketing digitale con esperienza in campagne a pagamento, contenuti ed eventi. " +
    "Nel ruolo attuale ho ridisegnato il calendario editoriale e portato la newsletter a un tasso di apertura del 48%. " +
    "Unisco creatività e analisi dei dati; lavoro in tre lingue.",
  skills: [
    ["Marketing digitale", "Google Ads, Meta Ads, Google Analytics, SEO, newsletter"],
    ["Contenuti", "copywriting, Photoshop, Canva, video brevi"],
    ["Dati", "Excel avanzato, dashboard, basi di SQL"],
    ["Lingue", "italiano (madrelingua), inglese (C1), tedesco (B2)"],
  ],
  experience: [
    {
      title: "Marketing Specialist",
      dates: "gen 2022 – oggi",
      org: "Azienda Esempio SA, Città – beni di consumo",
      bullets: [
        "Ridisegnato il calendario editoriale e la segmentazione della newsletter: apertura dal 31% al 48% in 6 mesi",
        "Gestite campagne Google Ads e Meta Ads con budget annuo di circa 80'000: costo per contatto -22%",
        "Organizzati 12 eventi per clienti all'anno, fino a 300 partecipanti",
      ],
    },
    {
      title: "Marketing Assistant",
      dates: "mar 2019 – dic 2021",
      line: "Agenzia Esempio Sagl: contenuti social e reportistica per 8 clienti",
    },
  ],
  education: [
    { title: "Bachelor in Comunicazione", detail: "Università Esempio", dates: "2019" },
    { title: "Certificati", detail: "Google Ads, Google Analytics", dates: "2023" },
  ],
  // extra: { heading: "Altre attività", bullets: ["..."] },
};
