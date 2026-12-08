/* ============================================================
   VIBE ENERGY — Brochure-API
   ------------------------------------------------------------
   POST /api/brochure
   Valideert de aanvraag, mailt de lead naar het interne advieskanaal
   en stuurt de bezoeker een mail met de brochurelink, via Resend.

   ENV:
     RESEND_API_KEY  (verplicht in productie; nooit in git/client)
     APP_ORIGIN      toegestane CORS-origins, kommagescheiden
                     (default: https://www.vibeenergy.nl,https://vibeenergy.nl)
     RESEND_STUB=1   alleen voor tests: geen echte Resend-calls
     PORT            (Railway zet deze)
   ============================================================ */
import express from "express";
import crypto from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { witteLijst } from "../scripts/witte-lijst.mjs";
import { maakRapportRoutes } from "./rapport/index.js";
import { maakBeheerRoutes, sleutelgrendel } from "./rapport/beheer.js";
import { startAlarmwacht } from "./rapport/alarm.js";
import { maakNiveauRoutes } from "./rapport/intern-niveaus.js";
import { foutmuur } from "./rapport/foutmuur.js";
import { toetsVerwijzing, meldingBij, REDEN } from "../scripts/rapport/uitgifte.mjs";
/* Alleen om te MELDEN of er een browser is; deze module start er geen. Zie de
   toelichting bij `pdf` in /api/intern/rapportage/toestand. */
import { vindBrowser } from "../scripts/rapport/pdf.mjs";
import * as opslag from "./rapport/opslag.js";

/* ============================================================================
   §46 DOELBINDING — PER GEGEVEN ÉÉN DOEL, EN EEN WEIGERING BUITEN DAT DOEL
   ----------------------------------------------------------------------------
   §46 somt elf technische voorzieningen op. Tien ervan bestonden;
   DOELBINDING bestond niet — het woord kwam in de hele boom één keer voor,
   namelijk in de opdracht zelf. Er was geen doelregistratie per gegeven en
   geen plek waar een gebruik buiten het vastgelegde doel wordt geweigerd.
   Het nabije analogon, de licentiepoort, gaat over gebruiksrechten op
   BRONDATA en niet over persoonsgegevens.

   DIT IS GEEN DOCUMENT MAAR EEN GRENDEL. Een doelregister dat alleen wordt
   AFGEDRUKT, is een belofte; §46 vraagt een technische voorziening. De
   mailopbouw hieronder krijgt daarom niet meer de hele lead mee, maar de
   uitkomst van `voorDoel()` — een veld dat niet bij het doel hoort, is in die
   uitkomst simpelweg AFWEZIG en kan dus niet per ongeluk worden gerenderd.

   HET SCHERPSTE GEVAL, en dat is geen theorie: de bezoekersmail. Die diende
   één doel — de brochure leveren — en kreeg het TELEFOONNUMMER van de
   bezoeker mee omdat het hele `lead`-object werd doorgegeven. De sjabloon
   gebruikte het niet, dus het ging niet mee naar buiten; maar wie er morgen
   een regel aan toevoegt, heeft het bij de hand. Dat is precies het verschil
   tussen dataminimalisatie als gewoonte en als voorziening.

   GEEN JURIDISCHE UITSPRAAK. §46 eindigt met "Neem geen definitieve
   juridische besluiten namens de directie". Dit register legt daarom het
   FEITELIJKE doel vast waarvoor een veld wordt gebruikt, en noemt geen
   grondslag. Het conceptbeleid staat in docs/RELEASE-VOORWAARDEN.md V11.
========================================================================== */
export const DOEL = Object.freeze({
  LEVERING: "LEVERING",
  OPVOLGING: "OPVOLGING",
  TEMPOGRENS: "TEMPOGRENS",
  LOGBOEK: "LOGBOEK",
});

/**
 * Per gegeven: waarvoor het is verzameld, en voor welke doelen het mag worden
 * gebruikt.
 *
 * `doelen` IS EEN LIJST EN GEEN VLAG. Een veld kan meer dan één doel dienen —
 * een e-mailadres is nodig om te leveren EN om op te volgen — en een
 * tweewaardige "mag/mag niet" zou dat niet kunnen uitdrukken zonder het veld
 * voor beide doelen vrij te geven.
 */
export const DOELREGISTER = Object.freeze({
  name: {
    waarvoor: "de aanhef in de mail aan de bezoeker en de naam in de salesmelding",
    doelen: [DOEL.LEVERING, DOEL.OPVOLGING],
  },
  email: {
    waarvoor: "de brochure afleveren en de aanvraag kunnen opvolgen",
    doelen: [DOEL.LEVERING, DOEL.OPVOLGING, DOEL.TEMPOGRENS],
  },
  phone: {
    waarvoor: "de aanvraag telefonisch opvolgen",
    /* MET OPZET NIET `LEVERING`. Een telefoonnummer draagt niets bij aan het
       afleveren van een brochure. */
    doelen: [DOEL.OPVOLGING],
  },
  brochure: {
    waarvoor: "weten welk document is gevraagd",
    doelen: [DOEL.LEVERING, DOEL.OPVOLGING],
  },
  page: {
    waarvoor: "weten welke pagina de aanvraag opleverde — een uitspraak over een PAGINA",
    doelen: [DOEL.OPVOLGING],
  },
  ts: {
    waarvoor: "het tijdstip van de aanvraag in de salesmelding",
    doelen: [DOEL.OPVOLGING],
  },
});

/**
 * Mag dit veld voor dit doel worden gebruikt?
 *
 * EEN ONBEKEND VELD IS GEEN TOESTEMMING. `DOELREGISTER[veld]` geeft voor een
 * naam als `constructor` of `__proto__` op een gewoon objectliteral een
 * WAARDE terug, en `waarde.doelen` zou dan `undefined` zijn — wat met een
 * `?.includes()` stil `false` oplevert maar met een `||`-terugval gevaarlijk
 * wordt. Daarom gaat de vraag via `Object.hasOwn`.
 */
export function magVoorDoel(veld, doel) {
  if (!Object.hasOwn(DOELREGISTER, veld)) {
    return { ok: false, waarom: `'${veld}' staat niet in het doelregister` };
  }
  const regel = DOELREGISTER[veld];
  if (!regel.doelen.includes(doel)) {
    return {
      ok: false,
      waarom: `'${veld}' is verzameld voor ${regel.doelen.join(" en ")}, niet voor ${doel}`,
    };
  }
  return { ok: true };
}

/**
 * Beperkt een verzameling gegevens tot wat voor dit doel mag.
 *
 * GEEFT EEN NIEUW OBJECT TERUG en muteert het origineel niet: een aanroeper
 * die per ongeluk het origineel blijft gebruiken, hoort dat aan de ONTBREKENDE
 * velden te merken en niet aan een stille verandering elders.
 */
export function voorDoel(doel, gegevens = {}) {
  const toegestaan = {};
  const geweigerd = [];
  for (const veld of Object.keys(gegevens)) {
    const u = magVoorDoel(veld, doel);
    if (u.ok) toegestaan[veld] = gegevens[veld];
    else geweigerd.push({ veld, waarom: u.waarom });
  }
  return { doel, toegestaan, geweigerd };
}

const app = express();
app.set("trust proxy", 1);
app.disable("x-powered-by");

const RESEND_API_KEY = process.env.RESEND_API_KEY || "";
const STUB = process.env.RESEND_STUB === "1";
const SITE = "https://www.vibeenergy.nl";
/* ══════════ DE TWEE ADRESSEN ZIJN GEMETEN, NIET GEKOZEN ════════════════════
   Hier stond `no-reply@vibeenergy.nl` als afzender en `sales@vibeenergy.nl`
   als interne bestemming. Beide zijn op 7 december 2026 nagemeten tegen de
   mailkanalen die het Vibe-platform voor entiteit VIBE ACTIEF heeft staan
   (tabel `mail_kanalen`, gelezen met de service-role sleutel van de dienst
   costa-select-dashboard):

     code      afzender_adres            actief
     noreply   noreply@vibeenergy.nl     true
     sales     advies@vibeenergy.nl      true
     default   info@vibeenergy.nl        true
     finance   facturen@vibeenergy.nl    true

   Geen van de twee adressen hierboven stond erbij: `no-reply@` draagt een
   streepje dat het echte kanaal niet heeft, en de interne bestemming heet
   `advies@` en niet `sales@`. §5 van de opdracht zegt: "Hergebruik een
   aantoonbaar bestaande goedgekeurde interne alarmbestemming. Verzin geen
   e-mailadres." Deze twee waren verzonnen — aannemelijk, en daarom erger dan
   zichtbaar fout.

   WAT DIT WEL EN NIET AANTOONT. `mail_kanalen` is een KANAALconfiguratie en
   geen postbusinventaris: dat `advies@vibeenergy.nl` een actief kanaal is, is
   gemeten; dat `sales@vibeenergy.nl` geen bestaande postbus IS, is NIET
   gemeten. Resend verifieert bovendien het DOMEIN en niet de postbus, dus de
   oude afzender zou technisch hebben verzonden. Het verschil zit in wat er
   daarna gebeurt: een antwoord op een afzender die niemand leest en een
   leadmelding naar een bestemming die in geen enkele configuratie voorkomt,
   verdwijnen beide stil. Deze twee waarden zijn daarom de gemeten actieve
   kanalen, en de meting staat erbij zodat zij narekenbaar is. */
const FROM = "Vibe Energy <noreply@vibeenergy.nl>";
const SALES = "advies@vibeenergy.nl"; // vast, niet overschrijfbaar vanuit de client

const ALLOWED_ORIGINS = (process.env.APP_ORIGIN || "https://www.vibeenergy.nl,https://vibeenergy.nl")
  .split(",").map((s) => s.trim()).filter(Boolean);

/* Whitelist: brochure-id -> titel, document en bronpagina. De client levert
   alleen het id; URL en titel komen altijd van de server. */
const BROCHURES = witteLijst({
  home:          { title: "Van energiekosten naar energieopbrengsten", doc: "energie-als-vastgoedopbrengst.html", page: "/" },
  exploitatie:   { title: "Exploitatie zonder investering",            doc: "exploitatie-zonder-investering.html", page: "/oplossing-exploitatie" },
  energielabel:  { title: "Energielabel verhogen",                     doc: "energielabel-verhogen.html",          page: "/oplossing-energielabel" },
  laadplein:     { title: "Laadplein zonder netverzwaring",            doc: "laadplein-zonder-verzwaring.html",    page: "/oplossing-laadplein" },
  netcongestie:  { title: "Netcongestie oplossen",                     doc: "netcongestie-oplossen.html",          page: "/oplossing-netcongestie" },
});

/* ---------- rate limiting + dedupe (in-memory) ---------- */
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_IP = 5;
const MAX_PER_EMAIL = 3;
const ipHits = new Map();     // ip -> [timestamps]
const emailHits = new Map();  // email -> [timestamps]
const sentKeys = new Map();   // dedupeKey -> timestamp

function prune(map, windowMs) {
  const cut = Date.now() - windowMs;
  for (const [k, v] of map) {
    const kept = Array.isArray(v) ? v.filter((t) => t > cut) : v > cut ? v : null;
    if (!kept || (Array.isArray(kept) && !kept.length)) map.delete(k);
    else map.set(k, kept);
  }
}
setInterval(() => { prune(ipHits, WINDOW_MS); prune(emailHits, WINDOW_MS); prune(sentKeys, WINDOW_MS); }, 60 * 1000).unref();

function hit(map, key, max) {
  const now = Date.now();
  const arr = (map.get(key) || []).filter((t) => t > now - WINDOW_MS);
  if (arr.length >= max) return false;
  arr.push(now);
  map.set(key, arr);
  return true;
}

/* ---------- CORS: alleen eigen origins, geen * ---------- */
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Idempotency-Key");
    res.setHeader("Access-Control-Max-Age", "86400");
  }
  if (req.method === "OPTIONS") return res.status(204).end();
  next();
});

app.use(express.json({ limit: "8kb" }));
app.use((err, _req, res, next) => {
  if (err) return res.status(400).json({ ok: false, error: "bad_request" });
  next();
});

app.get("/health", (_req, res) => res.json({ ok: true }));

/* ---------- rapportageroutes ----------
   De Report Engine hangt hier onder. Eén plek waar de routes, de wachtrij, de
   opslag en de adapters elkaar raken — zie api/rapport/index.js. De mail- en
   CRM-adapter staan standaard in TESTMODUS: er gaat niets naar een echte
   ontvanger tenzij MAIL_MODUS respectievelijk CRM_MODUS op "live" staat. */
const rapportage = maakRapportRoutes({
  log: (bericht, context) => {
    /* Geen persoonsgegevens in de log, en nooit een ondertekende verwijzing:
       een link in een serverlog is een link die iedereen met logtoegang kan
       gebruiken. */
    const veilig = { ...context };
    delete veilig.email; delete veilig.naam; delete veilig.link;
    console.log(`[rapportage] ${bericht}`, JSON.stringify(veilig));
  },
});
app.use("/api/public/site", rapportage.routes);

/* ============================================================================
   §46 GEGEVENSINZAGE — WAT HEBBEN WIJ OVER DEZE RAPPORTAGE
   ----------------------------------------------------------------------------
   GEMETEN GAT. `grep -rn "inzage"` over scripts, docs, api en intelligence
   gaf uitsluitend treffers over "terinzagelegging" in de Authority Engine.
   Er was geen ingang, geen functie en geen toets die een aanvrager een
   overzicht van zijn eigen gegevens geeft, terwijl §46 Gegevensinzage als
   zelfstandige voorziening noemt.

   DE AUTHENTICATIE IS DEZELFDE ALS VAN DE PDF, en dat is een keuze met een
   reden. Er zijn drie opties, en twee ervan zijn slechter:

     · een inlog per aanvrager  — vraagt een wachtwoord en dus een NIEUW
                                  persoonsgegeven om een inzagerecht te
                                  dienen; dat is het omgekeerde van §46;
     · inzage op e-mailadres    — dan kan iedereen het adres van een ander
                                  opvragen. Bovendien onmogelijk: de
                                  contactgegevens staan niet in de
                                  rapportopslag (`schoonAanvraag()` laat ze
                                  vallen);
     · de ONDERTEKENDE verwijzing die de aanvrager al per mail heeft — een
                                  HMAC over id en vervaltijd, met dezelfde
                                  sleutel en dezelfde vervaltermijn als de
                                  PDF-route.

   De derde is gekozen. Geen tweede mechanisme dus, en daarmee ook geen tweede
   mechanisme dat kan achterlopen op het eerste.

   WAT HET ANTWOORD DRAAGT. Per bewaard veld de WAARDE plus het doel waarvoor
   het is bewaard, de twee termijnen, en met zoveel woorden wat er NIET is
   bewaard. Dat laatste hoort erbij: een inzage die alleen opsomt wat er is,
   laat de vraag "en mijn telefoonnummer dan?" onbeantwoord.

   DEZELFDE 404 ALS DE PDF-ROUTE voor een onbekend én een verlopen id. Een
   verschil zou verraden welke id's bestaan.
========================================================================== */

/** Waarom een bewaard aanvraagveld er staat. Eén regel per veld. */
export const INZAGE_DOELEN = Object.freeze({
  vastgoedtype: "de rapportage kiezen en opnieuw kunnen maken",
  rol: "de rapportage op de juiste lezer richten",
  straat: "het pand identificeren",
  huisnummer: "het pand identificeren",
  toevoeging: "het pand identificeren",
  postcode: "het pand identificeren en de netcapaciteit opzoeken",
  plaats: "het pand identificeren",
  gemeente: "het gebiedsprofiel opzoeken",
  vbo_id: "het pand eenduidig vastleggen (BAG-verblijfsobject)",
  pand_id: "het pand eenduidig vastleggen (BAG-pand)",
  synthetisch: "markeren dat dit geen echte aanvraag is",
  doelstelling: "de rapportage op de vraag richten",
  kwalificatie: "een uitspraak over het PAND, niet over de aanvrager",
  intentie: "een uitspraak over het PAND, niet over de aanvrager",
  herkomst_url: "weten welke pagina de aanvraag opleverde — een pad op de eigen site",
  campagne: "weten welke campagne de aanvraag opleverde",
});

/* Wat deze opslag met opzet NIET bewaart. Dit staat in het antwoord omdat een
   inzage zonder die kant onvolledig is. */
export const INZAGE_NIET_BEWAARD = Object.freeze([
  { wat: "naam", waar: "het CRM — api/rapport/opslag.js · schoonAanvraag() laat dit veld vallen" },
  { wat: "e-mailadres", waar: "het CRM, en in de verstuurde mail" },
  { wat: "telefoonnummer", waar: "het CRM" },
  { wat: "IP-adres", waar: "nergens bewaard; alleen in het geheugen voor de tempogrens" },
]);

app.get("/r/:id/inzage", (req, res) => {
  const { id } = req.params;
  const u = toetsVerwijzing({ rapportId: id, t: req.query.t, s: req.query.s });
  if (!u.ok) {
    const m = meldingBij(u.reden);
    return res.status(m.status).json({ ok: false, fout: u.reden, kop: m.kop, waarom: m.tekst });
  }
  const meta = opslag.lees(id);
  if (!meta || opslag.isVerlopen(meta)) {
    const m = meldingBij(REDEN.VERLOPEN);
    return res.status(m.status).json({ ok: false, fout: REDEN.VERLOPEN, kop: m.kop, waarom: m.tekst });
  }

  const bewaard = [];
  for (const [veld, waarde] of Object.entries(meta.aanvraag || {})) {
    bewaard.push({
      veld,
      waarde,
      /* EEN VELD ZONDER VASTGELEGD DOEL IS EEN BEVINDING EN GEEN LEEG VELD.
         Zou `schoonAanvraag()` een veld toelaten dat hier niet staat, dan
         hoort de aanvrager dat te LEZEN in plaats van het niet te zien. */
      doel: Object.hasOwn(INZAGE_DOELEN, veld)
        ? INZAGE_DOELEN[veld]
        : "GEEN DOEL VASTGELEGD — dit veld hoort hier te worden verantwoord",
    });
  }

  /* ==========================================================================
     DE DOCUMENTEN HOREN IN DE INZAGE, EN DAT IS GEEN AANVULLING MAAR EEN EIS.
     --------------------------------------------------------------------------
     §46 noemt Gegevensinzage en Veilige documentuploads als twee
     voorzieningen. Zodra de tweede bestaat, is de eerste zonder haar
     ONVOLLEDIG: wie een energienota heeft opgestuurd en vraagt wat wij over
     hem hebben, krijgt anders een antwoord waarin dat document niet voorkomt.

     METADATA EN GEEN INHOUD, met het ophaalpad erbij. De bytes gaan via
     `GET /r/:id/upload/:nummer` — dezelfde handtekening, en daar met de
     inhoudssoort uit de keuring en `Content-Disposition: attachment`.
  ======================================================================== */
  const documenten = (meta.dossier?.uploads || []).map((u) => ({
    nummer: u.nummer,
    soort: u.soort,
    bytes: u.bytes,
    /* DE NAAM DIE U HEBT MEEGESTUURD — drietallig: `null` betekent dat er geen
       bruikbare naam bij zat, niet dat de naam leeg was. */
    uw_bestandsnaam: u.naam ?? null,
    regels: u.regels ?? null,
    ontvangen: u.ontvangen,
    doel: 'het document dat u zelf hebt aangeleverd voor uw energieanalyse',
    ophalen: `/r/${id}/upload/${u.nummer}`,
  }));

  return res.json({
    ok: true,
    rapport_id: id,
    status: meta.status,
    aangemaakt: meta.aangemaakt,
    vervalt: meta.vervalt,
    bewaard,
    /* `aantal: 0` IS NIET HETZELFDE ALS AFWEZIG, en daarom staat dit veld er
       altijd: een inzage zonder de rubriek laat de vraag "en mijn nota dan?"
       onbeantwoord, en een lege lijst antwoordt haar. */
    documenten,
    niet_bewaard: INZAGE_NIET_BEWAARD,
    termijn: {
      wat: "de rapportage, de aangeleverde documenten en alles hierboven worden op de "
        + "vervaldatum verwijderd",
      instelbaar_met: "RAPPORT_BEWAARTERMIJN_MS",
      verwijdering_op_verzoek:
        "een verzoek op dit rapport_id kan eerder worden uitgevoerd; "
        + "zie docs/RELEASE-VOORWAARDEN.md V11",
    },
  });
});

app.use("/", rapportage.uitgifteRoutes);

/* ---------------------------------------------------------------------------
   HET BEHEERSCHERM, EINDELIJK AANGESLOTEN
   ---------------------------------------------------------------------------
   GEMETEN GAT, en het is van de stilste soort. `api/rapport/beheer.js` bestaat,
   draagt `maakBeheerRoutes()` met een sleutelgrendel, en wordt door een eigen
   toetsbestand van 281 regels gecontroleerd — inclusief een haak die de BRON
   van het bestand leest. Maar `maakBeheerRoutes` werd NERGENS aangeroepen
   behalve in die toets: gemeten met een zoekopdracht over api/ en scripts/.

   Gevolg: het dashboard onder `beheer/` had geen enkele route om mee te praten.
   Elke knop erin wees naar een pad dat 404 gaf. Een laag met eigen toetsen en
   nul aanroepers is in deze ronde drie keer voorgekomen; dit was de derde.

   AANSLUITEN OPENT NIETS. Zonder `RAPPORT_BEHEER_SLEUTEL` geeft elke route 503
   met de reden erbij — dat is het eerste wat de router doet, en het is in
   `api/test/beheer.test.mjs` getoetst. Met een sleutel maar zonder kop is het
   401, en een verkeerde sleutel verraadt niets over de goede. De grendel zat
   er dus al; alleen de deur ontbrak.

   DE DEPENDENCIES KOMEN UIT DEZELFDE FABRIEK die de publieke routes maakt, en
   dat is met opzet: twee keer een wachtrij of twee keer een opslag aanmaken
   geeft een dashboard dat een ANDERE toestand laat zien dan de keten die de
   rapportages maakt. Dat is erger dan geen dashboard.
   ------------------------------------------------------------------------- */
app.use("/api/intern/beheer", maakBeheerRoutes({
  wachtrij: rapportage.wachtrij,
  mail: rapportage.mail,
  crm: rapportage.crm,
  verwerkOpnieuw: rapportage.verwerkOpnieuw,
}));

/* ---------------------------------------------------------------------------
   DE ALARMWACHT — §9 'Monitoring', PROD-06
   ---------------------------------------------------------------------------
   GEMETEN GAT. `node scripts/release/deploymentplan.mjs` meldde van de zestien
   §59-onderdelen precies één NIET VOORBEREID, met de grond: *"er is geen
   alarmPAD in de acquisitiemotor: niets in api/ verstuurt een melding wanneer
   de wachtrij vastloopt of een bron uitvalt."* De BESTEMMING bestond wél —
   RESEND_API_KEY staat op twee Railway-diensten — dus was dit een ontbrekende
   lokale implementatie en geen externe blokkade.

   HIER, EN NIET IN EEN EIGEN DIENST. §9 zegt *"Hergebruik bestaande services
   wanneer dit technisch verantwoord is"* en *"Voorkom onnodige vaste
   infrastructuurkosten."* De wachtrij zit in dit proces, de mailadapter zit in
   dit proces; een aparte monitoringdienst zou beide over het netwerk moeten
   bevragen en een vaste container kosten om minder te weten.

   DEZELFDE ADAPTERS ALS DE KETEN, uit dezelfde fabriek — om dezelfde reden als
   bij de beheermount hierboven: een tweede wachtrij zou een andere toestand
   bewaken dan de keten die de rapportages maakt.

   ER GAAT HIERDOOR NIETS NAAR BUITEN. De mailadapter staat standaard in
   testmodus en achter de vlag `email`, en zonder `ALARM_ONTVANGER` is er geen
   bestemming. Alle drie moeten tegelijk staan voordat er een bericht vertrekt.
   ------------------------------------------------------------------------- */
startAlarmwacht({ wachtrij: rapportage.wachtrij, mail: rapportage.mail });

/* ---------------------------------------------------------------------------
   DE COMMERCIËLE KETEN NA DE RAPPORTAGE — ACHTER DEZELFDE GRENDEL
   ---------------------------------------------------------------------------
   §39 t/m §42: in het BESTAANDE beveiligde dashboard, geen apart publiek
   beheerscherm. Dus: hetzelfde pad, dezelfde sleutel, dezelfde grendel —
   `sleutelgrendel()` staat één keer in `beheer.js` en wordt hier hergebruikt.

   DE GRENDEL STAAT HIER EXPLICIET en niet binnen de router, omdat
   `app.use(pad, router)` de middleware van de ANDERE router op dat pad niet
   overneemt. Zonder deze regel zou `/api/intern/beheer/niveaus` open staan
   terwijl `/api/intern/beheer/overzicht` ernaast dicht zit — en dat is het
   soort gat dat niemand ziet omdat het pad er beveiligd uitziet.
   ------------------------------------------------------------------------- */
app.use("/api/intern/beheer", sleutelgrendel(), maakNiveauRoutes({
  /* DEZELFDE adapters als de publieke keten, uit dezelfde fabriek. Twee keer
     een mailadapter aanmaken geeft twee grootboeken, en dan toont het
     beheerscherm een ander verzendoverzicht dan de keten die verstuurt. */
  mail: rapportage.mail,
  crm: rapportage.crm,
}));

/* ============================================================================
   DEZE ROUTE DRAAGT NU DE GEDEELDE GRENDEL, EN DAT IS DE DERDE CORRECTIE HIER.
   ----------------------------------------------------------------------------
   De twee correcties die eronder beschreven staan, hebben de route dichter
   gemaakt maar met een EIGEN grendel. Een onafhankelijke securityreview mat op
   3 december 2026 wat die eigen grendel miste ten opzichte van
   `sleutelgrendel()` in api/rapport/beheer.js:

     · GEEN MINIMUMLENGTE. Gemeten: met alleen `BEHEER_SLEUTEL` van ÉÉN teken
       antwoordde deze route 200, terwijl de beheerroutes op 503 stonden omdat
       de sleutel te kort was. 94 pogingen vonden dat ene teken.
     · `!==` IN PLAATS VAN EEN CONSTANTE-TIJDVERGELIJKING. Een eigen
       stringvergelijking stopt bij het eerste verschil.
     · EEN TWEEDE VARIABELENAAM. `BEHEER_SLEUTEL` werd hier wél gelezen en in
       `sleutelgrendel()` niet, dus de twee lagen konden een andere sleutel
       geldig vinden.

   DE LES IS NIET "deze route was te zwak". De les is dat een TWEEDE grendel
   naast een bestaande altijd de zwakste wordt: hij erft geen verbetering. Toen
   `sleutelgrendel()` een minimumlengte kreeg, kreeg deze route die niet.
   Daarom staat hier nu geen eigen controle meer.

   ÉÉN GEDRAGSWIJZIGING, en zij is bewust. Deze route gaf bij een foute sleutel
   een **404** met de grond: "een route onder /api/intern/ hoort voor iemand
   zonder sleutel niet te bestaan". Dat is een verdedigbare keuze, maar
   `sleutelgrendel()` geeft **401**, en dat is wat `api/rapport/beheer.js` —
   de primaire beheerlaag — altijd al deed. Twee verschillende antwoorden op
   dezelfde vraag is zelf een lek: het verschil tussen 404 en 401 vertelt een
   aanvaller wélke route een grendel draagt. Eén antwoord voor alle interne
   routes weegt zwaarder dan de obscuriteit van een 404.

   NAGEMETEN op 3 december 2026, beide routes identiek:
     sleutel van 1 teken  → 503 op BEIDE (was: 200 op deze, 503 op beheer)
     juiste sleutel       → 200, Cache-Control: no-store
     foute sleutel        → 401
   ========================================================================== */
app.get("/api/intern/rapportage/toestand", sleutelgrendel(), (req, res) => {
  /* Operationeel inzicht voor het dashboard (§47). Geen klantgegevens, alleen
     tellingen.

     TWEE DINGEN GEMETEN EN GEREPAREERD.

     1. TWEE NAMEN VOOR DEZELFDE SLEUTEL. Hier stond `BEHEER_SLEUTEL`,
        terwijl de rest van het systeem — scripts/dev-server.mjs en
        api/rapport/beheer.js — `RAPPORT_BEHEER_SLEUTEL` gebruikt. Wie de
        laatste zet, en dat is wat elke andere laag voorschrijft, laat deze
        route dus volledig open staan. Beide namen worden nu gelezen.

     2. "WANNEER DIE IS GEZET" IS GEEN GRENDEL. Een route onder /api/intern/
        die zonder sleutel gewoon antwoordt, is open — en of hij open staat,
        hing af van een omgevingsvariabele die iemand moest onthouden.
        Zonder sleutel antwoordt hij nu 503 met wat er moet worden gezet,
        zoals api/rapport/beheer.js dat al deed. Dat is een gedragsverandering
        voor een opstelling waar de variabele ontbreekt; de melding zegt
        precies wat er moet gebeuren. */
  return res.json({
    ok: true,
    wachtrij: rapportage.wachtrij.toestand(),
    mail: { modus: rapportage.mail.modus },
    crm: { modus: rapportage.crm.modus },
    /* ====================================================================
       IS ER EEN BROWSER, EN DUS EEN PDF?
       --------------------------------------------------------------------
       GEMETEN DEFECT, 8 december 2026. `maakEnBewaar()` in
       api/rapport/index.js zegt met zoveel woorden: "De hoogtemeting en de
       PDF vragen een browser. Zonder browser leveren wij de HTML — een
       rapportage zonder PDF is minder, maar geen mislukking." Dat is een
       verdedigbare keuze, maar zij was STIL: zonder browser werd er niets
       gelogd, niets in de meta gezet en niets aan een beheerder gemeld.

       WAT DAT IN PRODUCTIE BETEKENDE, nagemeten op een echte reis vanaf
       www.vibeenergy.nl: rapport VB9LYjExjw66ZhingYd5WA kwam GEREED met elf
       modules en `heeftPdf: false`. De statusroute laat `pdf` dan weg, de
       pagina zet de knop "Open uw rapportage" op `#`, en de mail krijgt geen
       link mee. De bezoeker leest dus "uw rapportage is klaar" en heeft geen
       enkele manier om haar te openen — en `/r/<id>` levert ALLEEN een PDF,
       dus er is ook geen terugval naar de HTML.

       Deze regel maakt die stand van buiten meetbaar. Hij draagt geen pad en
       geen versie naar buiten: alleen of er een browser IS. Een beheerder
       die `pdf.browser: false` ziet, weet waarom er geen link in de mail
       stond; zonder deze regel was dat alleen uit de broncode te raden. */
    pdf: {
      browser: Boolean(vindBrowser()),
      waarom: vindBrowser()
        ? 'er is een browser; de rapportage krijgt een PDF en dus een ondertekende link'
        : 'GEEN BROWSER IN DEZE OMGEVING. De rapportage komt wel GEREED, maar zonder PDF — en '
          + 'daarmee zonder ondertekende link in de pagina en zonder knop in de e-mail. '
          + 'scripts/rapport/pdf.mjs zoekt Chrome, Chromium en Edge op de vaste plekken van dit '
          + 'platform; zet CHROME_PAD naar het uitvoerbare bestand of voeg chromium aan het '
          + 'bouwproces toe.',
    },
  });
});

/* ----------------------------------------------------------------------------
   §46 DOELBINDING, DE VASTLEGGING — opvraagbaar, achter de grendel
   ----------------------------------------------------------------------------
   §46 vraagt doelbinding als VOORZIENING; die staat hierboven en wordt in de
   brochureroute afgedwongen. Dit is de andere helft: het register moet ook te
   LEZEN zijn, anders is niet te controleren waarvoor een gegeven is verzameld
   zonder de code te openen.

   ACHTER DE SLEUTELGRENDEL en niet publiek, en dat is geen voorzichtigheid.
   Het register vertelt precies welke velden deze API verzamelt; dat is
   inrichtingsinformatie en hoort bij de interne routes. Wat een AANVRAGER
   mag weten, staat in `GET /r/:id/inzage` — daar met zijn eigen gegevens
   erbij.

   HET DRAAGT GEEN ENKELE WAARDE. Alleen veldnamen, doelen en toelichtingen.
-------------------------------------------------------------------------- */
app.get("/api/intern/privacy/doelbinding", sleutelgrendel(), (_req, res) => res.json({
  ok: true,
  doelen: Object.values(DOEL),
  register: Object.fromEntries(
    Object.entries(DOELREGISTER).map(([veld, r]) => [veld, { waarvoor: r.waarvoor, doelen: r.doelen }]),
  ),
  /* WAT DE RAPPORTOPSLAG BEWAART is een andere verzameling dan wat de
     brochureroute verzamelt; beide staan hier, zodat een lezer niet hoeft te
     raden welk register bij welke route hoort. */
  rapportopslag: INZAGE_DOELEN,
  niet_bewaard: INZAGE_NIET_BEWAARD,
  conceptbeleid: "docs/RELEASE-VOORWAARDEN.md V11 — ter vaststelling door de directie",
}));

if (STUB) app.get("/__stub/sent", (_req, res) => res.json(stubSent));

/* ---------- Resend ---------- */
const stubSent = []; // alleen gevuld in stub-mode, voor tests
async function resendSend(payload, idempotencyKey) {
  if (STUB) {
    if (process.env.RESEND_STUB_FAIL === "1") return { ok: false, status: 500 };
    stubSent.push({ ...payload, idempotencyKey });
    return { ok: true, id: "stub-" + crypto.randomUUID() };
  }
  if (!RESEND_API_KEY) return { ok: false, status: 503, error: "not_configured" };
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 15000);
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(payload),
      signal: ac.signal,
    });
    const body = await r.json().catch(() => ({}));
    if (r.ok) return { ok: true, id: body.id || "" };
    // geen provider-payload naar de client; alleen serverlog zonder secrets
    console.error(`[brochure] resend ${r.status} for ${payload.to}: ${JSON.stringify(body).slice(0, 300)}`);
    return { ok: false, status: r.status };
  } catch (e) {
    console.error(`[brochure] resend error: ${e.name || e.message}`);
    return { ok: false, status: 504 };
  } finally {
    clearTimeout(timer);
  }
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function salesHtml({ name, email, phone, brochure, page, ts }) {
  return `<div style="font-family:Arial,Helvetica,sans-serif;color:#0f2230;font-size:15px;line-height:1.7">
<h2 style="margin:0 0 12px;color:#06121C">Nieuwe brochureaanvraag</h2>
<p style="margin:0">
<strong>Naam:</strong> ${esc(name || "—")}<br>
<strong>E-mail:</strong> ${esc(email)}<br>
<strong>Telefoon:</strong> ${esc(phone)}<br>
<strong>Brochure:</strong> ${esc(brochure.title)}<br>
<strong>Bronpagina:</strong> ${esc(SITE + brochure.page)}<br>
<strong>Tijdstip:</strong> ${esc(ts)}</p></div>`;
}

function visitorHtml({ name, brochure }) {
  const first = (name || "").trim().split(/\s+/)[0];
  const hi = first ? `Beste ${esc(first)},` : "Beste,";
  const url = `${SITE}/${brochure.doc}`;
  return `<div style="font-family:Arial,Helvetica,sans-serif;color:#0f2230;max-width:560px;margin:0 auto">
<div style="background:#06121C;padding:26px 28px"><span style="color:#00ADEF;font-weight:700;letter-spacing:.04em;font-size:18px">VIBE ENERGY</span></div>
<div style="padding:30px 28px;font-size:15px;line-height:1.6">
<p style="margin:0 0 14px">${hi}</p>
<p style="margin:0 0 14px">Bedankt voor uw interesse. Uw brochure <strong>${esc(brochure.title)}</strong> staat voor u klaar:</p>
<p style="margin:22px 0"><a href="${esc(url)}" style="display:inline-block;background:#00ADEF;color:#041018;font-weight:700;text-decoration:none;padding:13px 24px;border-radius:4px">Brochure openen &rarr;</a></p>
<p style="margin:14px 0 0;color:#5b6b76;font-size:13px">Werkt de knop niet? Kopieer deze link:<br>${esc(url)}</p>
<p style="margin:22px 0 0">Vragen? Beantwoord gerust deze e-mail.<br>&mdash; Team Vibe Energy</p>
</div></div>`;
}

/* ---------- endpoint ---------- */
app.post("/api/brochure", async (req, res) => {
  const b = req.body || {};

  // honeypot: bots die het verborgen veld invullen krijgen een nep-succes
  if (typeof b.website === "string" && b.website.trim() !== "") {
    return res.json({ ok: true });
  }

  const name = String(b.name || "").trim().slice(0, 200);
  const email = String(b.email || "").trim().slice(0, 254);
  const phone = String(b.phone || "").trim().slice(0, 40);
  const slug = String(b.brochure || "").trim();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return res.status(422).json({ ok: false, error: "email" });
  }
  if (phone.replace(/\D/g, "").length < 8) {
    return res.status(422).json({ ok: false, error: "phone" });
  }
  const brochure = BROCHURES[slug];
  if (!brochure) {
    return res.status(422).json({ ok: false, error: "brochure" });
  }

  const ip = req.ip || "unknown";
  if (!hit(ipHits, ip, MAX_PER_IP) || !hit(emailHits, email.toLowerCase(), MAX_PER_EMAIL)) {
    return res.status(429).json({ ok: false, error: "rate_limited" });
  }

  // server-side dedupe: zelfde e-mail + brochure binnen het venster -> geen tweede mail
  const dedupeKey = crypto.createHash("sha256").update(`${email.toLowerCase()}|${slug}`).digest("hex");
  if (sentKeys.has(dedupeKey)) {
    return res.json({ ok: true, deduped: true });
  }

  const ts = new Date().toLocaleString("nl-NL", { timeZone: "Europe/Amsterdam", dateStyle: "full", timeStyle: "short" });
  const lead = { name, email, phone, brochure, page: brochure.page, ts };

  /* ==========================================================================
     §46 DOELBINDING, HIER AFGEDWONGEN EN NIET ALLEEN BESCHREVEN.

     De twee mails dienen TWEE VERSCHILLENDE DOELEN, en krijgen daarom twee
     verschillende verzamelingen. `voorDoel()` laat weg wat niet bij het doel
     hoort; een sjabloon kan dus niet renderen wat het niet mag hebben.

     Wat er wordt geweigerd, gaat naar het logboek — met de VELDNAAM en de
     reden, nooit met de waarde. Een doelbinding die stil weglaat, is niet te
     controleren.
     ====================================================================== */
  const voorOpvolging = voorDoel(DOEL.OPVOLGING, lead);
  const voorLevering = voorDoel(DOEL.LEVERING, lead);
  for (const uitkomst of [voorOpvolging, voorLevering]) {
    for (const g of uitkomst.geweigerd) {
      /* DE VELDNAAM EN DE REDEN, NOOIT DE WAARDE. Een logregel met het
         telefoonnummer erin zou de minimalisatie die hier wordt afgedwongen,
         op dezelfde regel weer ongedaan maken. */
      console.log(`[doelbinding] doel=${uitkomst.doel} geweigerd=${g.veld} reden=${g.waarom}`);
    }
  }

  // 1) salesmail — verplicht voor succes
  const sales = await resendSend({
    from: FROM,
    to: [SALES],
    reply_to: email,
    subject: `Nieuwe brochureaanvraag — ${brochure.title}`,
    html: salesHtml(voorOpvolging.toegestaan),
  }, `brochure-sales-${dedupeKey}`);

  if (!sales.ok) {
    return res.status(sales.status === 503 ? 503 : 502).json({ ok: false, error: "mail_failed" });
  }
  sentKeys.set(dedupeKey, Date.now());

  // 2) bezoekersmail — best effort; falen maakt de lead niet ongedaan
  const visitor = await resendSend({
    from: FROM,
    to: [email],
    reply_to: SALES,
    subject: `Uw Vibe Energy brochure — ${brochure.title}`,
    /* LEVERING, en dus ZONDER telefoonnummer, zonder bronpagina en zonder
       tijdstip. Die drie dienen de opvolging en niet de levering. */
    html: visitorHtml(voorLevering.toegestaan),
  }, `brochure-visitor-${dedupeKey}`);

  return res.json({ ok: true, id: sales.id, visitorMail: !!visitor.ok });
});

app.use((_req, res) => res.status(404).json({ ok: false, error: "not_found" }));

/* ----------------------------------------------------------------------------
   DE FOUTMUUR — ALS LAATSTE, EN DAAROM HIER
   ----------------------------------------------------------------------------
   GEMETEN GAT, 5 december 2026. `GET /r/%ZZ` gaf op deze server HTTP 400 met
   een HTML-pagina van express erin: `URIError: Failed to decode param '%ZZ'`
   met een volledige stacktrace, de gebruikersnaam van de machine en het pad
   naar `api/node_modules/express/lib/router/index.js`. Hetzelfde op
   `/r/%ZZ/inzage` en `/r/%ZZ/gegeven`. Zonder sleutel, zonder handtekening,
   zonder geldig rapport-id — §47 "Onveilige foutmeldingen" én "Gegevenslekken"
   op dezelfde regel.

   DE AFHANDELAAR DIE HIERBOVEN BIJ `express.json()` STAAT, KON DIT NIET ZIEN.
   Express geeft een fout alleen aan de afhandelaars die NA de fout in de
   stapel staan; die ene staat op regel 205, vóór elke route. Hij vangt dus
   precies de ontleedfout van de JSON-body en niets erachter. En een URIError
   uit `decode_param` ontstaat in de router van express, dus vóór élke eigen
   route — alleen een muur op app-niveau, na de 404, ziet hem.

   DEZELFDE MUUR ALS IN `scripts/dev-server.mjs`, uit één bestand. Die server
   had dit vangnet al en deze niet; twee implementaties van één voorziening is
   er één te veel, en het was de productieserver die de zwakste droeg.
-------------------------------------------------------------------------- */
app.use(foutmuur({
  log: (bericht, context) => console.error(`[foutmuur] ${bericht}`, JSON.stringify(context)),
}));

/* ----------------------------------------------------------------------------
   DE INGANG — EN UITSLUITEND ALS DIT BESTAND ZELF WORDT UITGEVOERD
   ----------------------------------------------------------------------------
   `app.listen()` stond hier zonder voorwaarde. Daardoor was dit bestand niet
   te IMPORTEREN: een toets die het doelregister of de inzagetabel wil lezen,
   startte er een server bij op `PORT` of 3000 — en in een werkboom waar
   tientallen sessies draaien, is dat een poortbotsing die als een defect
   leest.

   ALLE BESTAANDE AANROEPERS SPAWNEN DIT BESTAND (`node server.js`), gemeten
   over de hele boom: `api/test/api.test.mjs:50`,
   `api/test/sec47-adversarieel.test.mjs` en
   `scripts/release/test/apibouwpoort.test.mjs`. Voor hen verandert er niets;
   het startcommando in `api/package.json` blijft `node server.js`.
-------------------------------------------------------------------------- */
const port = process.env.PORT || 3000;
const IS_HOOFDMODULE = Boolean(process.argv[1])
  && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (IS_HOOFDMODULE) {
  app.listen(port, () => console.log(`[brochure-api] listening on :${port} (stub=${STUB}, key=${RESEND_API_KEY ? "present" : "MISSING"})`));
}

export { app };
