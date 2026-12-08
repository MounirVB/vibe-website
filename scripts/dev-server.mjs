#!/usr/bin/env node
/* ============================================================================
   ONTWIKKELSERVER — de statische site én de API op één poort
   ----------------------------------------------------------------------------
   node scripts/dev-server.mjs [--poort 4000]

   In productie zijn dit twee dingen: een statische site en een API op een
   eigen host (ADR-001). Lokaal zet die scheiding alleen CORS in de weg, en
   een browsertest die op CORS stukloopt, test CORS en niet de aanvraagreis.

   De mail- en CRM-adapter staan hier ALTIJD in testmodus, ongeacht de
   omgeving. Een ontwikkelserver die per ongeluk een echte lead aanmaakt, is
   precies het scenario dat de opdracht verbiedt.
   ========================================================================== */
import { readFileSync, existsSync, statSync, mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, extname, dirname, resolve, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = resolve(HIER, '..');

/* Express staat in api/node_modules en niet in de wortel. Dat is met opzet:
   de statische site heeft geen afhankelijkheden, en daar komt er ook geen bij
   voor een ontwikkelhulpmiddel. Deze server leent hem van de API. */
const { default: express } = await import(
  pathToFileURL(join(WORTEL, 'api', 'node_modules', 'express', 'index.js')).href
);

const argv = process.argv.slice(2);
const vlag = (n, d) => {
  const i = argv.indexOf(`--${n}`);
  return i === -1 ? d : argv[i + 1];
};
const POORT = Number(vlag('poort', process.env.PORT || 4000));

process.env.MAIL_MODUS = 'test';
process.env.CRM_MODUS = 'test';
/* DE ONTWIKKELSLEUTELS WORDEN PER START GEGENEREERD.
   Hier stonden vaste waarden in de broncode. Dat is om twee redenen fout.

   Ten eerste is een sleutel in een repository geen sleutel meer: hij staat in
   elke kloon, in elke back-up en in elk opleveringspakket. De controle op het
   manifest van deze oplevering vond hem precies daar.

   Ten tweede is een VASTE ontwikkelsleutel degene die ooit in productie komt
   te staan, omdat hij werkt en niemand hem hoeft te verzinnen. Een sleutel
   die bij elke start verandert, dwingt af dat productie er een eigen krijgt.

   De gegenereerde sleutel wordt bij het starten afgedrukt, zodat een
   browsertest of een proef hem kan overnemen. Wie een vaste sleutel wil —
   bijvoorbeeld om tussen herstarts ingelogd te blijven — zet hem in de
   omgeving. */
const nieuweSleutel = () => randomBytes(36).toString('base64url');

process.env.RAPPORT_UITGIFTE_SLEUTEL = process.env.RAPPORT_UITGIFTE_SLEUTEL || nieuweSleutel();
process.env.RAPPORT_OPSLAG = process.env.RAPPORT_OPSLAG
  || mkdtempSync(join(tmpdir(), 'vibe-dev-rapporten-'));

process.env.RAPPORT_BEHEER_SLEUTEL = process.env.RAPPORT_BEHEER_SLEUTEL || nieuweSleutel();

const { maakRapportRoutes } = await import(join(WORTEL, 'api', 'rapport', 'index.js'));
const { maakBeheerRoutes, sleutelgrendel } = await import(join(WORTEL, 'api', 'rapport', 'beheer.js'));
const { maakNiveauRoutes } = await import(join(WORTEL, 'api', 'rapport', 'intern-niveaus.js'));
/* DE TELLER KOMT UIT DE BRON EN WORDT HIER NIET NAGEMAAKT. Zie `telBevestigd()`
   in api/adapters/crm.js: rijen tellen is niet hetzelfde als bevestigde leads
   tellen, en vier lezers deden dat eerste. */
const { telBevestigd } = await import(join(WORTEL, 'api', 'adapters', 'crm.js'));
/* DE FOUTMUUR KOMT UIT DE BRON. Zie de toelichting onderaan dit bestand: hier
   stond een eigen exemplaar, en `api/server.js` had er geen. */
const { foutmuur } = await import(join(WORTEL, 'api', 'rapport', 'foutmuur.js'));

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '8kb' }));

const keten = maakRapportRoutes({
  log: (bericht, ctx) => console.log(`[rapportage] ${bericht}`, JSON.stringify(ctx || {})),
});
app.use('/api/public/site', keten.routes);
app.use('/', keten.uitgifteRoutes);

app.use('/api/intern/beheer', maakBeheerRoutes({
  wachtrij: keten.wachtrij, mail: keten.mail, crm: keten.crm,
  verwerkOpnieuw: keten.verwerkOpnieuw,
}));

/* De commerciële keten na de rapportage: niveau 2, niveau 3, de
   offertevoorbereiding en de portefeuille. Achter DEZELFDE grendel als de
   rest van `/api/intern/beheer` — zie de toelichting in `api/server.js`. Deze
   regel maakt het verschil tussen een laag met toetsen en een laag die in de
   opstelling zit; `scripts/start.mjs --controleer` meet dat na. */
app.use('/api/intern/beheer', sleutelgrendel(), maakNiveauRoutes({
  mail: keten.mail, crm: keten.crm,
}));

/* DEZELFDE GRENDEL ALS IN api/server.js. GEMETEN: deze route gaf hier 200 met
   én zonder sleutel — er zat helemaal geen controle op, terwijl zij
   /api/intern/ heet. De ontwikkelserver luistert alleen op 127.0.0.1, dus het
   risico is klein; maar een route die in de ontwikkelopstelling open staat en
   in productie dicht, is een route waarvan niemand het gedrag kent. */
app.get('/api/intern/rapportage/toestand', sleutelgrendel(), (_req, res) => {
  /* DE EIGEN GRENDEL IS VERVANGEN DOOR DE GEDEELDE. Hier stond een eigen
     controle met `req.get('x-beheer-sleutel') !== sleutel` — een gewone
     stringvergelijking, die stopt bij het eerste afwijkende teken en daarmee
     lekt hoeveel tekens er klopten. `sleutelgrendel()` gebruikt
     `timingSafeEqual`. Twee grendels voor dezelfde sleutel is er één te veel,
     en het was de zwakkere die hier stond. */
  return res.json({
    ok: true,
    wachtrij: keten.wachtrij.toestand(),
    mail: { modus: keten.mail.modus, verzonden: keten.mail.verzonden.length },
    /* `geregistreerd` TELT BEVESTIGDE LEADS EN GEEN RIJEN — bevinding 19, de
       helft bij de lezers. En `afgekeurd` staat ERBIJ: zonder dat getal is een
       start waarin elke registratie werd afgekeurd niet te onderscheiden van
       een start waarin er niets is aangevraagd. Beide gaven tot nu toe 0. */
    crm: {
      modus: keten.crm.modus,
      geregistreerd: telBevestigd(keten.crm.geregistreerd),
      afgekeurd: keten.crm.afgekeurd.length,
    },
  });
});

/* Wat de testadapters hebben vastgelegd — zodat een browsertest de mail en de
   lead kan controleren zonder in de serveruitvoer te hoeven lezen.

   ACHTER DE SLEUTEL GEZET op 3 december 2026, en dit was een ECHT gat. Deze
   route gaf de VOLLEDIGE HTML van elk verstuurd bericht terug plus de velden
   van elke aangemaakte lead — dus naam, adres en e-mailadres van iedereen die
   in deze sessie een rapportage had aangevraagd — en zij deed dat zonder enige
   controle, terwijl zij `/api/intern/` heet.

   De route ernaast (`/toestand`) had die grendel al; deze was vergeten. Dat
   de ontwikkelserver alleen op 127.0.0.1 luistert, maakt het risico klein en
   het gat niet kleiner: een route die in de ontwikkelopstelling open staat en
   in productie dicht, is een route waarvan niemand het gedrag kent.

   GEVONDEN DOOR `scripts/release/releasebranch.mjs`, controle 9: elke
   `app.use`/`app.get` op een `/api/intern`-pad moet aantoonbaar achter een
   sleutelgrendel hangen. Die controle was voor dit soort gaten gebouwd en
   vond er meteen één. */
app.get('/api/intern/rapportage/testadapters', sleutelgrendel(), (_req, res) => res.json({
  ok: true,
  mail: keten.mail.verzonden.map((m) => ({ aan: m.aan, onderwerp: m.onderwerp, html: m.html })),
  crm: keten.crm.geregistreerd.map((g) => ({
    rapport_id: g.lead.rapport_id, uitkomst: g.uitkomst,
    velden: g.lead.velden, signalen: g.lead.signalen,
    /* DE ZES ASSEN VAN §11 STAAN HIER OOK, en dat was een gat: de lead draagt
       ze, en deze projectie liet ze vallen. Een browsertest of een nameting
       die de kwalificatie wil controleren, zag dan een lead zonder assen en
       kon niet onderscheiden of de laag ze niet maakte of deze weergave ze
       niet doorgaf. */
    assen: g.lead.assen || null,
    verzoek: g.verzoek,
    /* DE UITKOMST REIST MEE, want zonder haar kan een lezer niet op
       `uitkomst.ok` tellen en blijft hem alleen `.length` over. Zie
       `telBevestigd()`. */
    uitkomst: g.uitkomst,
  })),
  /* DE AFGEKEURDE POGINGEN, zonder persoonsgegeven — de lijst in de adapter
     draagt met opzet geen lead en geen verzoek. Een browserreis die op een
     ontbrekende lead stuit, kan hier zien OF er een poging was en waarom zij
     is afgekeurd, in plaats van alleen 'geen'. */
  afgekeurd: keten.crm.afgekeurd.map((a) => ({
    rapport_id: a.rapport_id, waarom: a.waarom, tijd: a.tijd,
  })),
}));

/* ------------------------------------------------------------ statische site */
const TYPEN = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif',
  '.ico': 'image/x-icon', '.pdf': 'application/pdf', '.xml': 'application/xml',
};

app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  const vraagPad = decodeURIComponent(req.path);
  /* Padtraversal: normaliseren en daarna eisen dat het binnen de wortel blijft.
     Een `..` in een verzoek mag nooit buiten de site kunnen lezen. */
  const kandidaten = [vraagPad];
  if (!extname(vraagPad)) kandidaten.push(`${vraagPad}.html`, join(vraagPad, 'index.html'));
  if (vraagPad.endsWith('/')) kandidaten.push(join(vraagPad, 'index.html'));

  for (const k of kandidaten) {
    const vol = normalize(join(WORTEL, k));
    if (!vol.startsWith(WORTEL)) continue;
    if (!existsSync(vol) || !statSync(vol).isFile()) continue;
    res.setHeader('Content-Type', TYPEN[extname(vol)] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(readFileSync(vol));
  }
  return next();
});

app.use((_req, res) => res.status(404).type('html').send('<h1>404</h1>'));

/* Het laatste vangnet. De routers vangen hun eigen fouten af; dit vangt wat
   daarbuiten valt — en vooral: het vervangt de standaardpagina van express,
   die een stacktrace met absolute paden afdrukt.

   HIER STOND EEN EIGEN EXEMPLAAR, en dat was de helft van een gemeten gat:
   deze server droeg het vangnet wél en `api/server.js` — de server die de
   publieke routes van §47 draagt — niet. Een tweede implementatie naast een
   bestaande wordt de zwakste; hier was het de ONTBREKENDE tweede die de
   productieserver een stacktrace liet afdrukken. De muur staat nu één keer in
   `api/rapport/foutmuur.js` en wordt door beide servers hergebruikt, zodat
   een verbetering aan de een niet langs de ander heen kan. */
app.use(foutmuur({
  log: (bericht, ctx) => console.error(`[foutmuur] ${bericht}`, JSON.stringify(ctx)),
}));

const server = app.listen(POORT, '127.0.0.1', () => {
  const p = server.address().port;
  console.log(`ontwikkelserver op http://127.0.0.1:${p}`);
  console.log(`  aanvraagreis   http://127.0.0.1:${p}/aanvraag/`);
  console.log(`  beheer         http://127.0.0.1:${p}/beheer/`);
  /* DE SLEUTEL GAAT NAAR EEN BESTAND, NIET NAAR STDOUT.

     GEMETEN: `console.log(... ${RAPPORT_BEHEER_SLEUTEL})` zette de WAARDE op
     stdout. Wie de server start met `> log.txt` — en dat doet iedereen die
     hem op de achtergrond draait — maakt daarmee een bestand met een geldig
     geheim erin. Gemeten in de scratchpad van deze machine: 13 logbestanden
     over 12 ontwikkelsessies, waarvan er één bij een op dat moment DRAAIENDE
     server hoorde.

     `api/server.js` doet het al goed: die drukt `present` of `MISSING` af en
     nooit de waarde. Hier kan dat niet helemaal, want wie het beheerscherm
     wil openen heeft de sleutel nodig. Dus: het bestand draagt hem, met
     rechten 0600, en stdout draagt alleen het PAD.

     Het bestand staat in de opslagmap, die al wegwerpmateriaal is en per
     sessie verschilt. */
  const sleutelbestand = join(process.env.RAPPORT_OPSLAG, 'beheersleutel.txt');
  try {
    mkdirSync(process.env.RAPPORT_OPSLAG, { recursive: true });
    writeFileSync(sleutelbestand, `${process.env.RAPPORT_BEHEER_SLEUTEL}\n`, { mode: 0o600 });
    console.log(`  beheersleutel  ${sleutelbestand} (rechten 0600; staat met opzet NIET in dit log)`);
  } catch (e) {
    console.log(`  beheersleutel  staat in RAPPORT_BEHEER_SLEUTEL; niet weg te schrijven: ${e.code || e.message}`);
  }
  console.log(`  toestand       http://127.0.0.1:${p}/api/intern/rapportage/toestand`);
  console.log(`  opslag         ${process.env.RAPPORT_OPSLAG}`);
  console.log('  mail en CRM staan in TESTMODUS — er gaat niets naar buiten');
});
