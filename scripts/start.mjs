#!/usr/bin/env node
/* ============================================================================
   START — één procedure die het hele lokale platform opzet en nameet
   ----------------------------------------------------------------------------
     node scripts/start.mjs                    opzetten en laten draaien
     node scripts/start.mjs --controleer       opzetten, nameten, afsluiten
     node scripts/start.mjs --poort 4100       een andere poort
     node scripts/start.mjs --json             de stand als JSON (met --controleer)

   §74 van de opdracht: "De directie moet het volledige platform kunnen
   beoordelen zonder tientallen afzonderlijke scripts handmatig te starten."
   §73: "Geen verzameling afzonderlijke demonstraties."

   DIT SCRIPT START NIETS ZELF OP NIEUW. Het is een dirigent, geen tweede
   orkest (§7: geen parallelle componenten). De server is
   `scripts/dev-server.mjs`, de scheduler is `scripts/sync/scheduler/cli.mjs`,
   de profielmigratie is `scripts/rapport/gebiedsprofielen/cli.mjs`. Wat hier
   staat is de VOLGORDE, de omgeving, en de nameting.

   EN DE NAMETING IS HET PUNT. §73 noemt negentien onderdelen die in één
   platform moeten zitten. Dit script vraagt ze na bij de DRAAIENDE opstelling
   en niet aan de broncode. Een laag met groene toetsen die door de draaiende
   server niet wordt aangeroepen, is in dit script geen DRAAIT maar
   AANWEZIG_NIET_ONTSLOTEN — met de reden erbij. Dat onderscheid is de hele
   reden dat deze nameting bestaat: drie keer eerder in dit project bleek een
   laag met toetsen nul aanroepers te hebben.

   WAT ER GEEN DATABASE IS. §74 noemt database-initialisatie en migraties.
   Gemeten: deze repository heeft geen database. De wortel-`package.json`
   draagt nul afhankelijkheden, `api/package.json` draagt alleen express, en de
   persistentie is het bestandssysteem — `api/rapport/opslag.js` voor de
   rapportages en JSON-registers in `data/`. De migratiestap die er WEL is,
   is de profielversie (`profielen:migreer`); die draait hier mee als
   droogloop. Er wordt dus geen database geïnitialiseerd omdat er geen is, en
   dat staat in de uitvoer in plaats van dat het wordt overgeslagen.

   MAIL EN CRM STAAN IN TESTMODUS. Dat zet de ontwikkelserver zelf af en dit
   script meet na dat het ook werkelijk zo staat. Er gaat niets naar buiten.
   ========================================================================== */
import { spawn } from 'node:child_process';
import {
  existsSync, readFileSync, readdirSync, statSync, mkdtempSync, mkdirSync,
} from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
/* DE TELLER VAN BEVESTIGDE LEADS KOMT UIT DE BRON. Zie `telBevestigd()` in
   api/adapters/crm.js: controle 17 telde RIJEN, en dat is niet hetzelfde. */
import { telBevestigd } from '../api/adapters/crm.js';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const argv = process.argv.slice(2);
const vlag = (n, d) => {
  const i = argv.indexOf(`--${n}`);
  return i === -1 ? d : argv[i + 1];
};
const heeft = (n) => argv.includes(`--${n}`);

const POORT = Number(vlag('poort', process.env.PORT || 4000));
const CONTROLEER = heeft('controleer');
const ALS_JSON = heeft('json');
const GEDULD_MS = Number(vlag('geduld', 180000));
/* De fasekeuze van §56. `null` betekent: alle vier, en dat is de standaard —
   een schakelaar die het gedrag zonder vlag verandert, breekt elke bestaande
   aanroep. */
const FASEKEUZE = (() => {
  const v = vlag('fase', null);
  if (v === null || v === undefined) return null;
  const letter = String(v).trim().toUpperCase();
  if (!['A', 'B', 'C', 'D'].includes(letter)) {
    console.error(`'${v}' is geen fase uit §56; bekend zijn A, B, C en D.`);
    process.exit(2);
  }
  return letter;
})();

const uit = (s = '') => { if (!ALS_JSON) console.log(s); };
const BASIS = `http://127.0.0.1:${POORT}`;

/* ============================================================================
   HET FASEREGISTER VAN §56 — en waarom een etiket niet genoeg was
   ----------------------------------------------------------------------------
   §56 beschrijft vier fasen en eist twee dingen: "Maak iedere fase zelfstandig
   activeerbaar waar architectonisch mogelijk" en "Eén ontbrekende databron mag
   niet alle productiewaarde blokkeren."

   DE TWEEDE HELFT WAS GEBOUWD, DE EERSTE NIET. De degradatie-eis zit in
   `scripts/rapport/integratiebeheer.mjs`: per bron een status, een gevolg en
   een terugval, met `schakelUit()` en `schakelIn()`. Maar de fasen zelf
   bestonden hier alleen als ETIKET — vier regels tekst die in de uitvoer
   werden meegedragen. Er was geen register waarin stond welke §56-onderdelen
   bij welke fase horen, welke §73-metingen die fase meten, of waarmee een fase
   te activeren is; en er was geen manier om één fase apart te valideren.

   DIT REGISTER IS DAT, EN HET IS DATA. De §56-onderdelen staan er letterlijk
   zoals de opdracht ze opsomt, zodat `scripts/test/start-fasen.test.mjs` ze
   tegen §56 in `01-opdracht-final-completion.md` kan leggen. Dezelfde opzet
   als `PARAGRAAF_60` in de herstelproef, en om dezelfde reden: een kop die een
   indeling BEWEERT en een lijst die iets anders doet, is het defect dat dit
   project al tien keer heeft gezet.

   `--fase <A|B|C|D>` DRAAIT ÉÉN FASE, en dat is geen snelkoppeling maar de
   meting zelf: een fase die alleen te valideren is door de andere drie mee te
   draaien, is niet zelfstandig activeerbaar. Fase A en D vragen de drie
   proefrapportages NIET — dat staat in `vraagt_rapportages` — en zijn dus in
   seconden na te meten zonder de Report Engine.

   `activeerbaar_via` NOEMT DE SCHAKELAAR DIE ER WERKELIJK IS, en waar die
   ontbreekt staat dat met de reden. §56 zegt "waar architectonisch mogelijk";
   een register dat voor elke fase een schakelaar verzint, leest als een
   afdwinging en is er geen.
   ========================================================================== */
export const FASEREGISTER = Object.freeze({
  A: Object.freeze({
    letter: 'A',
    titel: 'website, aanvraagroutes, conversie, bestaande SEO',
    /* Letterlijk de vier punten die §56 onder "Fase A:" opsomt. */
    onderdelen: Object.freeze([
      'Technische websiteverbeteringen',
      'Veilige aanvraagroutes',
      'Conversie-integratie',
      'Bestaande SEO-verbeteringen',
    ]),
    metingen: Object.freeze([1, 2, 3, 16, 19]),
    vraagt_rapportages: false,
    activeerbaar_via:
      'de statische webroot en `scripts/dev-server.mjs` zijn er altijd; de PUBLICATIE van '
      + 'SEO-pagina\'s staat per rapportagetype in `data/seo/vlaggen.json` en per batch in '
      + '`data/seo/publicatiebesluit.json`. Beide zijn gemeten bestanden en geen code.',
    zelfstandig: true,
  }),
  B: Object.freeze({
    letter: 'B',
    titel: 'niveau 1 Report Engine, Capacity Intelligence binnen de rechten, CRM, e-mail, analytics',
    onderdelen: Object.freeze([
      'Niveau 1 Report Engine',
      'Capacity Intelligence binnen toegestane gebruiksvormen',
      'CRM',
      'E-mail',
      'Analytics',
    ]),
    metingen: Object.freeze([4, 8, 9, 11, 12]),
    vraagt_rapportages: true,
    activeerbaar_via:
      '`schakelIn()` en `schakelUit()` per bron in `scripts/rapport/integratiebeheer.mjs` — dat is '
      + 'de degradatie-eis van §56 — plus `MAIL_MODUS` en `CRM_MODUS` in de omgeving, die deze '
      + 'procedure zelf op `test` zet.',
    zelfstandig: true,
  }),
  C: Object.freeze({
    letter: 'C',
    titel: 'niveau 2, niveau 3, offerte-integratie, Commercial Intelligence',
    onderdelen: Object.freeze([
      'Niveau 2 individuele analyse',
      'Niveau 3 businesscase',
      'Offerte-integratie',
      'Commercial Intelligence',
    ]),
    metingen: Object.freeze([5, 6, 7, 10, 13, 17, 18]),
    vraagt_rapportages: true,
    activeerbaar_via:
      'de BEHEERSLEUTEL. Elke interne route van deze fase hangt achter `sleutelgrendel()` in '
      + '`scripts/dev-server.mjs`; zonder sleutel antwoorden zij 401 en is de fase dicht. Dat is '
      + 'gemeten in onderdeel 16 van deze nameting: met sleutel 200, zonder sleutel geen 200.',
    /* DE EERLIJKE KANT: fase C draait in HETZELFDE serverproces als A en B.
       Hij is apart te VALIDEREN (`--fase C`) en niet apart te DEPLOYEN, en §56
       zegt zelf "waar architectonisch mogelijk". */
    zelfstandig: false,
    niet_zelfstandig_omdat:
      'de interne routes van deze fase worden door hetzelfde proces uitgeleverd als de publieke '
      + 'website van fase A (`scripts/dev-server.mjs` mount beide op één poort). De fase is apart '
      + 'te valideren en niet apart uit te rollen; dat is een architectuurgegeven en geen vlag.',
  }),
  D: Object.freeze({
    letter: 'D',
    titel: 'SEO-publicatiebatches, Authority-producten, geografische intelligence',
    onderdelen: Object.freeze([
      'Datagedreven SEO-publicatiebatches',
      'Authority-producten',
      'Uitgebreide geografische intelligence',
      'Verdere commerciële optimalisatie',
    ]),
    metingen: Object.freeze([14, 15]),
    vraagt_rapportages: false,
    activeerbaar_via:
      '`data/seo/publicatiebesluit.json` voor de batches en `node scripts/authority/maak-producten.mjs` '
      + 'voor de producten; de actualisatiecyclus draait per aanroep van '
      + '`scripts/sync/scheduler/cli.mjs` en is geen daemon.',
    zelfstandig: true,
  }),
});

/** De leesbare kop per fase, opgebouwd uit het register. */
const FASE = Object.fromEntries(
  Object.values(FASEREGISTER).map((f) => [f.letter, `${f.letter} — ${f.titel}`]),
);

/** Hoort deze meting bij de gekozen fase? Zonder keuze: alles. */
const inFase = (nr) => {
  if (!FASEKEUZE) return true;
  return FASEREGISTER[FASEKEUZE].metingen.includes(nr);
};

/* ============================================================================
   STAP 1 — DE VOORVLUCHT
   ----------------------------------------------------------------------------
   Wat moet er kloppen voordat er iets start. Elke regel is een MEETBARE
   uitspraak; een voorvlucht die alleen "ok" zegt heeft niets gemeten.
   ========================================================================== */
function voorvlucht() {
  const r = [];
  const meet = (naam, fn) => {
    try { r.push({ naam, ...fn() }); } catch (e) { r.push({ naam, ok: false, waarde: e.message }); }
  };

  meet('node', () => {
    const [groot] = process.versions.node.split('.').map(Number);
    return { ok: groot >= 20, waarde: `v${process.versions.node}`, eis: 'v20 of hoger' };
  });

  meet('express voor de API', () => {
    const p = join(WORTEL, 'api', 'node_modules', 'express', 'package.json');
    if (!existsSync(p)) {
      return { ok: false, waarde: 'ontbreekt', herstel: 'npm install --prefix api' };
    }
    return { ok: true, waarde: `v${JSON.parse(readFileSync(p, 'utf8')).version}` };
  });

  meet('de webroot is de repositorywortel', () => {
    const ok = existsSync(join(WORTEL, 'index.html')) && existsSync(join(WORTEL, 'railpack.json'));
    return { ok, waarde: ok ? 'index.html en railpack.json staan in de wortel' : 'index.html of railpack.json ontbreekt' };
  });

  meet('registers in data/', () => {
    const d = join(WORTEL, 'data');
    if (!existsSync(d)) return { ok: false, waarde: 'data/ ontbreekt' };
    const mappen = readdirSync(d).filter((x) => statSync(join(d, x)).isDirectory());
    return { ok: mappen.length > 0, waarde: `${mappen.length} mappen: ${mappen.join(', ')}` };
  });

  meet('gebiedsprofielen', () => {
    const idx = join(WORTEL, 'data', 'gebiedsprofielen', 'index.json');
    if (!existsSync(idx)) return { ok: true, waarde: 'geen index — de profielen worden op aanvraag gebouwd' };
    const j = JSON.parse(readFileSync(idx, 'utf8'));
    const n = Array.isArray(j) ? j.length : Object.keys(j.profielen || j).length;
    return { ok: true, waarde: `${n} profielen in de index` };
  });

  meet('schrijfbare tijdelijke map', () => {
    const m = mkdtempSync(join(tmpdir(), 'vibe-start-proef-'));
    return { ok: existsSync(m), waarde: m };
  });

  return r;
}

/* ============================================================================
   STAP 2 — DE OMGEVING
   ----------------------------------------------------------------------------
   Eén opslagmap per start, buiten de repository. De sleutels maakt de
   ontwikkelserver zelf aan (per start opnieuw, met opzet); dit script LEEST ze
   uit het sleutelbestand dat hij wegschrijft en drukt ze niet af.
   ========================================================================== */
function omgeving() {
  const opslag = process.env.RAPPORT_OPSLAG || mkdtempSync(join(tmpdir(), 'vibe-platform-'));
  mkdirSync(opslag, { recursive: true });
  return {
    ...process.env,
    RAPPORT_OPSLAG: opslag,
    MAIL_MODUS: 'test',
    CRM_MODUS: 'test',
    PORT: String(POORT),
  };
}

/* ============================================================================
   STAP 3 — DE GEGEVENSLAAG
   ----------------------------------------------------------------------------
   Geen database om te initialiseren (zie de kop). Wat er WEL is: de
   profielvorm, en die controleren wij als DROOGLOOP — `--migreer --droog`
   schrijft niets. Een startprocedure die bij elke start migreert, is een
   startprocedure die ooit data kwijtraakt.
   ========================================================================== */
async function gegevenslaag(env) {
  const uitkomst = await draai('node', ['scripts/rapport/gebiedsprofielen/cli.mjs', '--migreer', '--droog'], env, 120000);
  return {
    naam: 'profielvorm (droogloop, schrijft niets)',
    ok: uitkomst.code === 0,
    waarde: uitkomst.code === 0
      ? (uitkomst.uit.trim().split('\n').slice(-1)[0] || 'geen uitvoer')
      : `exit ${uitkomst.code}: ${(uitkomst.fout || uitkomst.uit).trim().split('\n').slice(-1)[0]}`,
  };
}

function draai(cmd, args, env, ms) {
  return new Promise((klaar) => {
    const p = spawn(cmd, args, { cwd: WORTEL, env });
    let u = ''; let f = '';
    const t = setTimeout(() => { p.kill('SIGTERM'); }, ms);
    p.stdout.on('data', (d) => { u += d; });
    p.stderr.on('data', (d) => { f += d; });
    p.on('close', (code) => { clearTimeout(t); klaar({ code, uit: u, fout: f }); });
    p.on('error', (e) => { clearTimeout(t); klaar({ code: -1, uit: u, fout: e.message }); });
  });
}

/* ============================================================================
   STAP 4 — DE DIENSTEN
   ----------------------------------------------------------------------------
   Eén kindproces: de ontwikkelserver, die website, API, uitgifteroute,
   beheerscherm, mailtestadapter en CRM-testadapter op één poort zet. De
   scheduler is met opzet GEEN langlopende dienst — zijn eigen kop zegt dat:
   geen cron, geen daemon, geen watcher. Hij draait per cyclus, en deze
   procedure draait er één in een geïsoleerde werkmap zodat de keten is
   aangetoond zonder de echte opslag te raken.
   ========================================================================== */
function startServer(env) {
  const p = spawn('node', ['scripts/dev-server.mjs', '--poort', String(POORT)], {
    cwd: WORTEL, env, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const regels = [];
  p.stdout.on('data', (d) => {
    const s = String(d);
    regels.push(s);
    if (!CONTROLEER) process.stdout.write(s);
  });
  p.stderr.on('data', (d) => {
    const s = String(d);
    regels.push(s);
    if (!CONTROLEER) process.stderr.write(s);
  });
  return { proces: p, regels };
}

async function wachtTotLuistert(ms = 30000) {
  const eind = Date.now() + ms;
  while (Date.now() < eind) {
    try {
      const a = await fetch(`${BASIS}/`, { signal: AbortSignal.timeout(2000) });
      if (a.status) return true;
    } catch { /* nog niet */ }
    await new Promise((k) => { setTimeout(k, 200); });
  }
  return false;
}

/* De beheersleutel staat met opzet niet op stdout; de server schrijft hem naar
   een bestand met rechten 0600. Dit script leest hem daar en geeft hem nooit
   door aan een logregel. */
function beheersleutel(env) {
  const p = join(env.RAPPORT_OPSLAG, 'beheersleutel.txt');
  if (!existsSync(p)) return null;
  return readFileSync(p, 'utf8').trim() || null;
}

/* ============================================================================
   STAP 5 — DE NAMETING VAN §73
   ----------------------------------------------------------------------------
   Negentien onderdelen, elk met een eigen meting op de DRAAIENDE opstelling.

   DE DRIE STANDEN, en het verschil doet ertoe:
     DRAAIT                     de draaiende opstelling levert het.
     AANWEZIG_NIET_ONTSLOTEN    de laag bestaat en heeft toetsen, maar de
                                draaiende opstelling ontsluit haar niet.
     ONTBREEKT                  er is geen laag.
   ========================================================================== */
const STAND = {
  DRAAIT: 'DRAAIT',
  AANWEZIG_NIET_ONTSLOTEN: 'AANWEZIG_NIET_ONTSLOTEN',
  ONTBREEKT: 'ONTBREEKT',
};

/* Een module die bestaat én een toetsbestand heeft. Dit is wat
   AANWEZIG_NIET_ONTSLOTEN onderbouwt: niet "het bestand staat er" maar "het
   bestand staat er en er wordt op getoetst". */
function laag(paden, toetsen = []) {
  const bestaat = paden.filter((p) => existsSync(join(WORTEL, p)));
  const t = toetsen.filter((p) => existsSync(join(WORTEL, p)));
  return { bestaat, toetsen: t, volledig: bestaat.length === paden.length };
}

async function haal(pad, opties = {}) {
  try {
    const a = await fetch(`${BASIS}${pad}`, { signal: AbortSignal.timeout(20000), ...opties });
    const tekst = await a.text();
    let json = null;
    try { json = JSON.parse(tekst); } catch { /* geen json */ }
    return { status: a.status, tekst, json, bytes: Buffer.byteLength(tekst) };
  } catch (e) {
    return { status: 0, tekst: '', json: null, bytes: 0, fout: e.message };
  }
}

/* ----------------------------------------------------------------------------
   DE RAPPORTAGES DIE DEZE PROCEDURE ZELF LAAT MAKEN
   ----------------------------------------------------------------------------
   DRIE, en dat is geen overdaad. De modulekeuze in `modules.mjs` hangt aan de
   ENTITEIT, gemeten: `gebouwkenmerken` en `dak` draaien niet bij entiteit
   `gebied` of `portefeuille`, en de portefeuillemodule draait ALLEEN bij
   entiteit `portefeuille`. Eén rapportage kan dus nooit alle zes
   intelligencelagen aantonen; wie dat toch beweert, heeft iets anders gemeten.

   HET VERZOEK IS VLAK, niet genest. Gemeten: `api/rapport/aanvraag.js` leest
   `body.email`, `body.rol`, `body.straat` — op het hoogste niveau. Een genest
   `{aanvraag, contact}` levert 422 'geen geldig e-mailadres' op, omdat
   `body.email` dan leeg is. Die val heeft deze nameting zelf gevonden, en de
   vlakke vorm staat hier vast zodat zij niet terugkomt.

   HET ADRES WORDT EERST OPGELOST. Utrechtseweg 310 in Arnhem is AMBIGU: zeven
   verblijfsobjecten op hetzelfde huisnummer. De adresstap levert een
   `voorstel` met een `vbo_id`, en dat gaat mee in het verzoek. Zonder die stap
   meet de nameting de ambiguïteit in plaats van de keten.

   HET E-MAILADRES STAAT OP `.invalid`. Dat topniveaudomein is door RFC 2606
   gereserveerd en kan niet bestaan — er is dus geen scenario waarin een
   bericht uit deze proef bij iemand aankomt. De mailadapter staat bovendien in
   testmodus en legt alleen vast.
-------------------------------------------------------------------------- */
const AFGEROND = new Set(['GEREED', 'ONVOLDOENDE_DATA', 'MISLUKT']);

async function losAdresOp() {
  const a = await haal('/api/public/site/adres', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ straat: 'Utrechtseweg', huisnummer: 310, plaats: 'Arnhem' }),
  });
  const v = a.json?.voorstel || a.json?.kandidaten?.[0] || null;
  const toev = a.json?.kandidaten?.find((k) => k.vbo_id === v?.vbo_id)?.toevoeging;
  return {
    uitkomst: a.json?.uitkomst || null,
    kandidaten: a.json?.kandidaten?.length ?? 0,
    locatie: v ? { ...v, ...(toev ? { toevoeging: toev } : {}) } : null,
  };
}

async function vraagAan(naam, velden, sleutel) {
  const merk = `start-${naam}-${Date.now().toString(36)}`;
  const aanvraag = await haal('/api/public/site/rapport', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'Idempotency-Key': merk },
    body: JSON.stringify({
      ...velden,
      naam: 'Startprocedure',
      email: `${merk}@voorbeeld.invalid`,
      organisatie: 'Vibe (proef)',
    }),
  });
  if (!aanvraag.json?.rapport_id) {
    return {
      ok: false, naam,
      waarom: `aanvraag gaf ${aanvraag.status}: ${aanvraag.json?.fout || aanvraag.tekst.slice(0, 120)}`,
    };
  }

  const id = aanvraag.json.rapport_id;
  const eind = Date.now() + GEDULD_MS;
  let laatste = null;
  while (Date.now() < eind) {
    laatste = await haal(`/api/public/site/rapport/${id}`);
    if (AFGEROND.has(laatste.json?.status)) break;
    await new Promise((k) => { setTimeout(k, 1000); });
  }

  /* De interne kant: het beheerscherm kent de rapportage met al haar modules.
     Zonder sleutel geen meting — en dan zeggen wij dat, in plaats van te doen
     alsof de rapportage leeg was. */
  let intern = null;
  if (sleutel) {
    intern = await haal(`/api/intern/beheer/rapportage/${id}`, { headers: { 'x-beheer-sleutel': sleutel } });
  }
  return {
    ok: true, naam, id,
    status: laatste?.json?.status || 'onbekend',
    publiek: laatste?.json || null,
    intern: intern?.json?.rapportage || intern?.json || null,
  };
}

/* ----------------------------------------------------------------------------
   DE KWALIFICATIEANTWOORDEN KOMEN UIT DE ROUTE DIE DE VRAGEN STELT
   ----------------------------------------------------------------------------
   §13 van de startprocedure mat Commercial Intelligence op de TELLING van de
   publieke vragenlijst, en die lijst is maximaal vier vragen lang
   (`MAX_VRAGEN` in scripts/rapport/kwalificatie.mjs). Daarmee stond het
   onderdeel op DRAAIT zodra er een formulier was.

   WAT ER ONTBRAK is de andere helft: wordt een ANTWOORD door de keten
   doorgegeven, en ontsluit de interne weg de uitkomst? Die meting vraagt
   antwoorden, en antwoorden vragen sleutels. De sleutels worden daarom hier
   bij de route zelf OPGEHAALD en niet in dit script opgeschreven — een eigen
   lijst zou een vraag kunnen dragen die `schoonKwalificatie()` stil weggooit,
   en dan meet de nameting een fictie (valkuil 3).

   Alle antwoorden staan op `true`. Dat is geen uitspraak over een pand: het
   adres is verzonnen noch bestaand gemaakt — het is het eigen kantoor in de
   aanvraag van deze proef — en de velden zijn ja/nee-voorkeuren van een
   aanvrager, geen pandgegevens.
-------------------------------------------------------------------------- */
async function kwalificatieantwoorden({ vastgoedtype, rol }) {
  const a = await haal(`/api/public/site/kwalificatie?type=${encodeURIComponent(vastgoedtype)}&rol=${encodeURIComponent(rol)}`);
  const sleutels = (a.json?.vragen || []).map((v) => v.sleutel).filter((s) => typeof s === 'string');
  return {
    status: a.status,
    sleutels,
    antwoorden: Object.fromEntries(sleutels.map((s) => [s, true])),
  };
}

async function deRapportages(sleutel) {
  const adres = await losAdresOp();
  const kw = await kwalificatieantwoorden({ vastgoedtype: 'kantoorpand', rol: 'eigenaar' });
  const pand = await vraagAan('pand', {
    ...(adres.locatie || { straat: 'Utrechtseweg', huisnummer: 310, plaats: 'Arnhem' }),
    vastgoedtype: 'kantoorpand', rol: 'eigenaar',
    /* DE ANTWOORDEN GAAN MEE. Zonder dit veld is `aanvraag.kwalificatie` in de
       meta `null` en meet onderdeel 13 hieronder niets; dat is precies de
       koppeling die daar wordt vastgelegd: zonder antwoorden niets, met
       antwoorden deze sleutels. */
    ...(kw.sleutels.length ? { kwalificatie: kw.antwoorden } : {}),
  }, sleutel);
  const gebied = await vraagAan('gebied', {
    gemeente: 'Arnhem', vastgoedtype: 'gebied', rol: 'gemeente',
  }, sleutel);
  /* De portefeuille staat met opzet niet in de publieke aanvraagreis
     (`in_aanvraagreis: false`) en `portefeuille_bestand` staat in
     `VERBODEN_AANVRAAGVELDEN`. Dit verzoek hoort dus te WEIGEREN, en die
     weigering is zelf de meting: de laag bestaat, de publieke weg ontsluit
     haar niet. */
  const portefeuille = await vraagAan('portefeuille', {
    gemeente: 'Arnhem', vastgoedtype: 'portefeuille', rol: 'beheerder',
  }, sleutel);
  return { adres, kwalificatie: kw, pand, gebied, portefeuille };
}

async function nameting({ sleutel, rapportages, env }) {
  const m = [];
  const voeg = (nr, naam, fase, stand, bewijs, waarom = null) => m.push({ nr, naam, fase, stand, bewijs, waarom });

  /* 1 · WEBSITE */
  if (inFase(1)) {
    const a = await haal('/');
    voeg(1, 'Website', 'A', a.status === 200 ? STAND.DRAAIT : STAND.ONTBREEKT,
      `GET / → ${a.status}, ${a.bytes} bytes`);
  }

  /* 2 · SEO-PAGINA'S. Niet de telling uit het register, maar een pagina die de
     draaiende server werkelijk uitlevert — en de telling erbij. */
  if (inFase(2)) {
    const reg = join(WORTEL, 'data', 'seo', 'routes.json');
    let aantal = null; let proef = null;
    if (existsSync(reg)) {
      const j = JSON.parse(readFileSync(reg, 'utf8'));
      const lijst = Array.isArray(j) ? j : (j.routes || j.paginas || []);
      aantal = lijst.length;
      const eerste = lijst.map((x) => (typeof x === 'string' ? x : (x.pad || x.url || x.route))).find(Boolean);
      if (eerste) proef = await haal(eerste.startsWith('/') ? eerste : `/${eerste}`);
    }
    const ok = proef?.status === 200;
    voeg(2, "SEO-pagina's", 'A', ok ? STAND.DRAAIT : (aantal ? STAND.AANWEZIG_NIET_ONTSLOTEN : STAND.ONTBREEKT),
      aantal === null ? 'data/seo/routes.json ontbreekt'
        : `${aantal} routes in het register; proefpagina → ${proef ? proef.status : 'niet geprobeerd'}`);
  }

  /* 3 · CONVERSIEFLOW. Het formulier én de adresstap die eronder hangt. */
  if (inFase(3)) {
    const pag = await haal('/aanvraag/');
    const adres = await haal('/api/public/site/adres', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ straat: 'Utrechtseweg', huisnummer: 310, plaats: 'Arnhem' }),
    });
    const ok = pag.status === 200 && adres.status === 200;
    voeg(3, 'Conversieflow', 'A', ok ? STAND.DRAAIT : STAND.ONTBREEKT,
      `GET /aanvraag/ → ${pag.status}; POST /adres → ${adres.status} (${adres.json?.uitkomst || 'geen uitkomst'})`,
      ok ? null : 'de aanvraagweg antwoordt niet volledig');
  }

  /* 4 · NIVEAU 1 REPORT ENGINE. De rapportages die deze procedure zelf heeft
     aangevraagd. Dit is het anker van de hele nameting. */
  if (inFase(4)) {
    const gereed = [rapportages.pand, rapportages.gebied].filter((r) => r.ok && r.status === 'GEREED');
    const bewijs = [rapportages.pand, rapportages.gebied, rapportages.portefeuille]
      .map((r) => `${r.naam}: ${r.ok ? `${r.status}${r.intern?.pdf_bytes ? `, pdf ${r.intern.pdf_bytes} bytes in ${r.intern.duur_ms} ms` : ''}` : r.waarom}`)
      .join(' · ');
    voeg(4, 'Niveau 1 Report Engine', 'B', gereed.length >= 2 ? STAND.DRAAIT : STAND.ONTBREEKT,
      bewijs, gereed.length >= 2 ? null : 'de keten leverde geen twee afgeronde rapportages op');
  }

  /* 5 en 6 · NIVEAU 2 EN NIVEAU 3. Beide bestaan als module met toetsen. De
     vraag die hier wordt gesteld is een andere: ontsluit de draaiende
     opstelling ze? */
  if (inFase(5) || inFase(6)) {
    const l2 = laag(['scripts/rapport/niveaus.mjs', 'api/rapport/niveaus.js'],
      ['scripts/rapport/test/niveaus.test.mjs', 'api/test/niveauketen.test.mjs']);
    const route = await haal('/api/intern/beheer/niveaus', { headers: sleutel ? { 'x-beheer-sleutel': sleutel } : {} });
    const ontsloten = route.status === 200;
    voeg(5, 'Niveau 2 individuele analyse', 'C',
      ontsloten ? STAND.DRAAIT : (l2.volledig ? STAND.AANWEZIG_NIET_ONTSLOTEN : STAND.ONTBREEKT),
      `${l2.bestaat.length}/2 modules, ${l2.toetsen.length} toetsbestanden; /api/intern/beheer/niveaus → ${route.status}`,
      ontsloten ? null
        : 'de niveaulaag draait niet in de opstelling: er is geen route die haar aanroept');

    const l3 = laag(['scripts/rapport/businesscase.mjs'], ['scripts/rapport/test/businesscase.test.mjs']);
    voeg(6, 'Niveau 3 businesscase', 'C',
      ontsloten ? STAND.DRAAIT : (l3.volledig ? STAND.AANWEZIG_NIET_ONTSLOTEN : STAND.ONTBREEKT),
      `${l3.bestaat.length}/1 module, ${l3.toetsen.length} toetsbestanden; dezelfde route als niveau 2`,
      ontsloten ? null : 'de businesscase is alleen vanuit een toets of de CLI te bereiken');
  }

  /* 7 · OFFERTEVOORBEREIDING.
     DE WEIGERING IS HIER HET BEWIJS, en dat vraagt uitleg. Deze nameting
     levert geen vijftien synthetische gegevens aan — dat doet
     `scripts/demonstratie.mjs`, waar synthetische invoer het punt is. Wat hier
     wordt gemeten is of de ROUTE bestaat en of zij de juiste grond voor een
     weigering geeft:

       404  de route is niet aangesloten → de laag zit niet in het platform.
       409  de route draait en zegt dat het dossier nog niet zover is → goed.
       422  de route draait en mist de naam van de opsteller → ook goed.
       200  er was al een volledig dossier, en dat mag ook.

     Een offerte-overdracht die ZONDER businesscase 200 geeft, zou het ergste
     van de drie zijn; daar is deze meting dus ook een haak op. */
  if (inFase(7)) {
    const l = laag(
      ['scripts/rapport/offerte/contract.mjs', 'scripts/rapport/offerte/adapter.mjs'],
      ['scripts/rapport/offerte/test/contract.test.mjs'],
    );
    const id = rapportages.pand.id;
    const route = id
      ? await haal(`/api/intern/beheer/niveaus/${id}/offerte`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(sleutel ? { 'x-beheer-sleutel': sleutel } : {}) },
        body: JSON.stringify({ door: 'de startprocedure' }),
      })
      : { status: 0, json: null };
    const ontsloten = [200, 409, 422].includes(route.status);
    voeg(7, 'Offertevoorbereiding', 'C',
      ontsloten ? STAND.DRAAIT : (l.volledig ? STAND.AANWEZIG_NIET_ONTSLOTEN : STAND.ONTBREEKT),
      `${l.bestaat.length}/2 modules, ${l.toetsen.length} toetsbestanden; `
      + `POST /niveaus/<id>/offerte → ${route.status}`
      + (route.json?.waarom ? ` — "${String(route.json.waarom).slice(0, 110)}"` : ''),
      ontsloten ? null : 'de overdracht naar de offerte is niet via de opstelling aan te roepen');
  }

  /* 8 t/m 13 · DE ZES INTELLIGENCELAGEN.
     Het bewijs komt uit de rapportage die deze procedure heeft laten maken:
     welke modules zitten er in? Dat is sterker dan een bestandstelling, want
     het meet of de laag in HET PLATFORM zit (§73: geen verzameling
     afzonderlijke demonstraties). */
  /* De modulesleutels per rapportage, zoals de draaiende keten ze heeft
     opgeleverd. GEMETEN op deze opstelling, niet uit een lijst overgenomen:
     samenvatting, locatieprofiel, gebouwkenmerken, dak, kansen, subsidies,
     infrastructuur, wetgeving, initiatieven, netbeheerder, praktijkcases,
     vervolgstappen. Een module met status LEEG telt WEL mee: de laag heeft
     gedraaid en haar uitkomst was "niets gevonden, en dit is waarom" — dat is
     precies wat deze architectuur van een lege laag verwacht. */
  const sleutelsVan = (r) => new Set((r?.intern?.modules || []).map((m) => m.sleutel).filter(Boolean));
  const modulesPand = sleutelsVan(rapportages.pand);
  const modulesGebied = sleutelsVan(rapportages.gebied);
  const alleModules = new Set([...modulesPand, ...modulesGebied]);

  const INTELLIGENCE = [
    [8, 'Area Intelligence', 'B',
      ['scripts/rapport/gebieden', 'scripts/rapport/gebiedsprofielen', 'scripts/rapport/module-gebied.mjs'],
      ['locatieprofiel', 'initiatieven']],
    [9, 'Property Intelligence', 'B',
      ['api/rapport/adres.js', 'scripts/rapport/adapters'],
      ['gebouwkenmerken', 'dak']],
    [11, 'Capacity Intelligence', 'B',
      ['scripts/rapport/capaciteit', 'scripts/rapport/module-infrastructuur.mjs'],
      ['infrastructuur', 'netbeheerder']],
    [12, 'Opportunity Intelligence', 'B',
      ['scripts/rapport/kansen', 'scripts/rapport/module-kansen.mjs'],
      ['kansen']],
  ];

  for (const [nr, naam, fase, paden, verwacht] of INTELLIGENCE) {
    if (!inFase(nr)) continue;
    const l = laag(paden);
    const gezien = verwacht.filter((s) => alleModules.has(s));
    const stand = gezien.length === verwacht.length ? STAND.DRAAIT
      : (gezien.length ? STAND.DRAAIT : (l.volledig ? STAND.AANWEZIG_NIET_ONTSLOTEN : STAND.ONTBREEKT));
    voeg(nr, naam, fase, stand,
      gezien.length
        ? `in de rapportages van deze start: ${gezien.join(', ')} (${gezien.length}/${verwacht.length} verwachte modules)`
        : `${l.bestaat.length}/${paden.length} paden aanwezig; geen van ${verwacht.join('/')} in de uitkomst`,
      gezien.length === verwacht.length ? null
        : `niet aangetroffen: ${verwacht.filter((s) => !alleModules.has(s)).join(', ')}`);
  }

  /* 10 · PORTFOLIO INTELLIGENCE. De publieke aanvraagreis ontsluit deze laag
     met OPZET niet: `VASTGOEDTYPEN.portefeuille` draagt
     `in_aanvraagreis: false` en `portefeuille_bestand` staat in
     `VERBODEN_AANVRAAGVELDEN`. Een geüploade objectlijst hoort achter de
     beheersleutel en niet in een publiek formulier. De vraag is dus niet of de
     publieke weg hem aanneemt — dat mag hij niet — maar of de INTERNE weg hem
     ontsluit. */
  /* ==========================================================================
     DE POORT REKENDE HTTP 400 ALS BEWIJS VAN ONTSLUITING.
     --------------------------------------------------------------------------
     Hier stond `const ontsloten = [200, 400, 422].includes(route.status)` over
     een droogloop. Drie dingen waren daar mis, en alle drie zijn gemeten:

       1 · 400 EN 422 ZIJN WEIGERINGEN. 422 geeft deze route zodra er geen
           bruikbare lijst in het verzoek zit; 400 komt van `express.json()`
           vóór de router, bij een lichaam dat geen geldige JSON is. Een poort
           die een weigering als ontsluiting telt, staat ook groen als de
           verwerking helemaal niet werkt. Alleen 200 blijft over.
       2 · DE DROOGLOOP VERWERKT GEEN LIJST. `{droog:true}` laat de route zeggen
           wat zij AAN zou nemen; er gaat geen enkel pand door
           `verwerkPortefeuille()`. Een nameting die daarop DRAAIT zet, meet de
           advertentie en niet de laag.
       3 · DE JSON-WEG HAALT EEN ECHTE LIJST NOOIT. Gemeten:
           `api/server.js:204` zet `express.json({ limit: '8kb' })` en
           `data/voorbeeld/portefeuille-voorbeeld.csv` is 8.798 bytes. Een
           objectlijst van betekenis moet dus als `text/csv` komen — daar geldt
           het plafond van de route zelf (2 MiB). Juist op die weg geeft een
           echte lijst 200, en niet 400 zoals het register bij de JSON-weg
           veronderstelde.

     DRAAIT VRAAGT NU EEN VERWERKTE LIJST: status 200 én panden in de uitkomst.
     De droogloop blijft als tweede meetpunt in het bewijs staan, want een
     droogloop die iets anders adverteert dan de route aanneemt, is zelf een
     bevinding.
     ======================================================================== */
  if (inFase(10)) {
    const l = laag(['scripts/rapport/portefeuille.mjs', 'scripts/rapport/module-portefeuille.mjs'],
      ['scripts/rapport/test/portefeuille.test.mjs']);
    const droogloop = await haal('/api/intern/beheer/portefeuille', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(sleutel ? { 'x-beheer-sleutel': sleutel } : {}) },
      body: JSON.stringify({ droog: true }),
    });

    /* DE ECHTE OBJECTLIJST. Het voorbeeldbestand draagt met opzet verzonnen
       straatnamen — de kop van dat bestand zegt dat zelf — zodat deze meting
       geen uitspraak over een bestaand pand doet. Staat het bestand er niet,
       dan is dat de uitkomst en niet een stille overslag. */
    const csvPad = join(WORTEL, 'data', 'voorbeeld', 'portefeuille-voorbeeld.csv');
    const csv = existsSync(csvPad) ? readFileSync(csvPad, 'utf8') : null;
    const lijst = csv === null
      ? { status: 0, json: null, fout: 'data/voorbeeld/portefeuille-voorbeeld.csv ontbreekt' }
      : await haal('/api/intern/beheer/portefeuille', {
        method: 'POST',
        headers: { 'content-type': 'text/csv', ...(sleutel ? { 'x-beheer-sleutel': sleutel } : {}) },
        body: csv,
      });
    const panden = lijst.json?.portefeuille?.panden?.length ?? 0;
    const verwerkt = lijst.status === 200 && panden > 0;

    /* Wat de PUBLIEKE weg met dit type doet, gemeten in plaats van aangenomen:
       hij neemt het verzoek aan en komt uit op ONVOLDOENDE_DATA, omdat er geen
       objectlijst bij kan. Dat is samenhangend — `in_aanvraagreis: false` zegt
       dat het formulier het type niet AANBIEDT, niet dat de API het moet
       afwijzen. De regel die wél bindend is: er komt langs de publieke weg
       nooit een portefeuilleRAPPORTAGE met panden uit, want de panden kunnen
       er niet in. */
    const publiek = rapportages.portefeuille.ok
      ? `publieke weg → ${rapportages.portefeuille.status}`
      : `publieke weg geweigerd: ${rapportages.portefeuille.waarom}`;
    voeg(10, 'Portfolio Intelligence', 'C',
      verwerkt ? STAND.DRAAIT : (l.volledig ? STAND.AANWEZIG_NIET_ONTSLOTEN : STAND.ONTBREEKT),
      `${l.bestaat.length}/2 modules; ${publiek}; droogloop → ${droogloop.status}; `
      + `POST text/csv van ${csv === null ? 0 : Buffer.byteLength(csv)} bytes → ${lijst.status}, `
      + `${panden} panden verwerkt`,
      verwerkt ? null
        : `de interne route verwerkte geen objectlijst: ${lijst.status} met ${panden} panden`
          + `${lijst.fout ? ` (${lijst.fout})` : ''}. Een droogloop die 200 geeft, bewijst alleen dat `
          + 'de route bestaat — niet dat zij een lijst kan verwerken');
  }

  /* ==========================================================================
     13 · COMMERCIAL INTELLIGENCE — DRIE METINGEN, NIET ÉÉN TELLING.
     --------------------------------------------------------------------------
     DIT ONDERDEEL STOND OP DRAAIT ZODRA ER MEER DAN NUL PUBLIEKE VRAGEN WAREN.
     Dat zijn maximaal vier formuliervragen (`MAX_VRAGEN` in
     scripts/rapport/kwalificatie.mjs), en de toelichting hierboven beloofde al
     dat ook de kwalificatie-UITKOMST en de leadtoewijzing werden gemeten —
     terwijl er in het blok geen enkele interne aanroep stond. OPL-01 erft die
     meting, dus de zwakte plantte zich voort.

     WAT ER NU WORDT GEMETEN, en elk van de drie moet kloppen:

       a · DE VRAGEN. De publieke route levert ze; zonder vragen is er geen
           formulier.
       b · DE UITKOMST GAAT DOOR DE KETEN. De pandaanvraag van deze start is
           MET antwoorden gedaan (zie `kwalificatieantwoorden()`), en de
           interne rapportageroute hoort die antwoorden terug te geven in
           `aanvraag.kwalificatie`. Dat is de KOPPELING en niet de omgeving:
           zonder antwoorden is dat veld `null`, met antwoorden draagt het
           precies de sleutels die de publieke route noemde.
       c · DE LEADTOEWIJZING IS ONTSLOTEN. `/api/intern/beheer/niveaus`
           levert per dossier `toegewezen_aan`. Gemeten wordt dat het dossier
           van déze rapportage in dat overzicht staat en dat het veld er is —
           de WAARDE is bij een vers dossier `null`, en dat staat zo in het
           bewijs. `null` als uitkomst melden is iets anders dan `null` als
           afwezigheid lezen (valkuil 4), en een toewijzing uitvoeren zou een
           dossier muteren; dat doet een nameting niet.
     ======================================================================== */
  if (inFase(13)) {
    const l = laag(['scripts/rapport/kwalificatie.mjs', 'scripts/rapport/intentie.mjs'],
      ['scripts/rapport/test/kwalificatie.test.mjs']);
    const vragen = await haal('/api/public/site/kwalificatie');
    const n = vragen.json?.vragen?.length ?? 0;

    /* b · de uitkomst in de interne meta van de eigen pandrapportage */
    const gevraagd = rapportages.kwalificatie?.sleutels || [];
    const terug = rapportages.pand.intern?.aanvraag?.kwalificatie || null;
    const terugSleutels = terug ? Object.keys(terug) : [];
    const doorgegeven = gevraagd.length > 0
      && gevraagd.every((s) => Object.hasOwn(terug || {}, s));

    /* c · de leadtoewijzing in het interne niveau-overzicht */
    const overzicht = sleutel
      ? await haal('/api/intern/beheer/niveaus', { headers: { 'x-beheer-sleutel': sleutel } })
      : { status: 0, json: null };
    const dossiers = overzicht.json?.dossiers || [];
    const eigen = dossiers.find((d) => d.rapport_id === rapportages.pand.id) || null;
    const toewijzingOntsloten = overzicht.status === 200 && Boolean(eigen)
      && Object.hasOwn(eigen, 'toegewezen_aan');

    const alledrie = n > 0 && doorgegeven && toewijzingOntsloten;
    voeg(13, 'Commercial Intelligence', 'C',
      alledrie ? STAND.DRAAIT : (l.volledig ? STAND.AANWEZIG_NIET_ONTSLOTEN : STAND.ONTBREEKT),
      `GET /kwalificatie → ${vragen.status}, ${n} vragen; ${gevraagd.length} antwoorden meegegeven en `
      + `${terugSleutels.length} terug uit de interne meta; /niveaus → ${overzicht.status}, `
      + `${dossiers.length} dossiers, eigen dossier ${eigen ? 'gevonden' : 'NIET gevonden'}, `
      + `toegewezen_aan ${eigen && Object.hasOwn(eigen, 'toegewezen_aan') ? `= ${JSON.stringify(eigen.toegewezen_aan)}` : 'ONTBREEKT als veld'}; `
      + `${l.bestaat.length}/2 modules aanwezig`,
      alledrie ? null
        : [
          n > 0 ? null : 'de publieke route levert geen kwalificatievragen',
          doorgegeven ? null
            : `de kwalificatie-uitkomst komt niet door de keten: ${gevraagd.length} antwoorden `
              + `meegegeven, terug ${terug ? terugSleutels.join(', ') : 'null'}`,
          toewijzingOntsloten ? null
            : `de leadtoewijzing is niet ontsloten: /niveaus gaf ${overzicht.status}`
              + `${sleutel ? '' : ' (geen beheersleutel)'}`,
        ].filter(Boolean).join('; '));
  }

  /* 14 · AUTHORITY ENGINE.
     HET BEWIJS IS EEN TELLING EN NIET "het bestand bestaat". Dat verschil is
     door de eigen toets van deze procedure afgedwongen: een bewijsregel zonder
     een getal is een bewering. Geteld wordt wat er werkelijk op schijf staat —
     het aantal gerenderde bestanden en het aantal productmappen. */
  if (inFase(14)) {
    const l = laag(['scripts/authority/maak-producten.mjs', 'scripts/authority/producten'], ['scripts/authority/test']);
    const map = join(WORTEL, 'uitvoer', 'authority', 'producten');
    const hub = join(map, 'index.html');
    const gebouwd = existsSync(hub);
    let bestanden = 0;
    let producten = 0;
    if (gebouwd) {
      const loop = (m) => {
        for (const naam of readdirSync(m)) {
          const vol = join(m, naam);
          if (statSync(vol).isDirectory()) { producten += (m === map ? 1 : 0); loop(vol); } else bestanden += 1;
        }
      };
      loop(map);
    }
    const toetsen = existsSync(join(WORTEL, 'scripts', 'authority', 'test'))
      ? readdirSync(join(WORTEL, 'scripts', 'authority', 'test')).filter((x) => x.endsWith('.test.mjs')).length
      : 0;
    voeg(14, 'Authority Engine', 'D',
      gebouwd ? STAND.DRAAIT : (l.volledig ? STAND.AANWEZIG_NIET_ONTSLOTEN : STAND.ONTBREEKT),
      gebouwd
        ? `${bestanden} gerenderde bestanden in ${producten} productmappen onder uitvoer/authority/producten/, `
          + `${toetsen} toetsbestanden`
        : `${l.bestaat.length}/2 paden aanwezig, ${toetsen} toetsbestanden; 0 bestanden gebouwd `
          + '(npm run authority:producten:schrijf)',
      gebouwd ? null : 'de producten zijn nog niet weggeschreven in deze werkboom');
  }

  /* 15 · AUTOMATISCHE ACTUALISATIE. Eén cyclus in een EIGEN werkmap, zodat de
     nameting de echte opslag niet aanraakt. Zonder `--echt` gaat er niets naar
     buiten; dat is hier precies de bedoeling. */
  if (inFase(15)) {
    const werkmap = mkdtempSync(join(tmpdir(), 'vibe-start-scheduler-'));
    const grond = await draai('node', ['scripts/sync/scheduler/cli.mjs', 'grondleg', '--werkmap', werkmap], env, 180000);
    const cyclus = grond.code === 0
      ? await draai('node', ['scripts/sync/scheduler/cli.mjs', 'synthetisch', '--werkmap', werkmap], env, 300000)
      : { code: grond.code, uit: '', fout: 'grondleg faalde' };
    const oordeel = /CYCLUS\s+\S+\s+—\s+(\S+)/.exec(cyclus.uit || '')?.[1] || null;
    const naarBuiten = /verzoeken naar buiten:\s*(\d+)/.exec(cyclus.uit || '')?.[1] ?? '?';
    voeg(15, 'Automatische actualisatie', 'D',
      cyclus.code === 0 ? STAND.DRAAIT : STAND.AANWEZIG_NIET_ONTSLOTEN,
      cyclus.code === 0
        ? `één synthetische cyclus in een eigen werkmap: oordeel ${oordeel}, ${naarBuiten} verzoeken naar buiten`
        : `exit ${cyclus.code}: ${(cyclus.fout || cyclus.uit).trim().split('\n').slice(-1)[0]}`,
      cyclus.code === 0 ? null : 'de scheduler kon in deze opstelling geen cyclus afronden');
  }

  /* 16 · DASHBOARD. Twee metingen: staat het scherm er, en antwoordt de
     interne route MET sleutel en weigert zij ZONDER. Een beheerscherm dat
     zonder sleutel opengaat, is geen beheerscherm. */
  if (inFase(16)) {
    const scherm = await haal('/beheer/');
    const metSleutel = sleutel
      ? await haal('/api/intern/beheer/overzicht', { headers: { 'x-beheer-sleutel': sleutel } })
      : { status: 0 };
    const zonder = await haal('/api/intern/beheer/overzicht');
    const ok = scherm.status === 200 && metSleutel.status === 200 && zonder.status !== 200;
    voeg(16, 'Dashboard', 'A', ok ? STAND.DRAAIT : STAND.AANWEZIG_NIET_ONTSLOTEN,
      `GET /beheer/ → ${scherm.status}; overzicht met sleutel → ${metSleutel.status}, zonder sleutel → ${zonder.status}`,
      ok ? null : 'het scherm of de grendel antwoordt niet zoals verwacht');
  }

  /* 17 en 18 · DE TESTADAPTERS. Niet "staat de modus op test" maar: wat hebben
     zij in deze start werkelijk vastgelegd, en staan zij aantoonbaar dicht? */
  if (inFase(17) || inFase(18)) {
    const t = await haal('/api/intern/rapportage/testadapters',
      sleutel ? { headers: { 'x-beheer-sleutel': sleutel } } : {});
    const toestand = sleutel
      ? await haal('/api/intern/rapportage/toestand', { headers: { 'x-beheer-sleutel': sleutel } })
      : { json: null };
    const mailModus = toestand.json?.mail?.modus || null;
    const crmModus = toestand.json?.crm?.modus || null;
    const mails = t.json?.mail?.length ?? null;
    /* ======================================================================
       BEVESTIGDE LEADS, GEEN RIJEN — de lezerskant van bevinding 19.
       ----------------------------------------------------------------------
       Hier stond `t.json?.crm?.length ?? null`. Dat telt elke rij in de
       projectie van `geregistreerd`, en niet de rijen waarvan de
       succesbepaling `ok: true` zei. De bron scheidt die twee inmiddels zelf,
       dus gaf rijen tellen hetzelfde getal — maar deze controle MAT dat niet;
       zij leunde erop. `telBevestigd()` meet het, en hij geeft `null` bij een
       ontbrekende lijst en `0` bij nul bevestigde leads.

       EN DE AFGEKEURDE POGINGEN TELLEN MEE IN HET OORDEEL. Tot nu toe stond
       deze controle op DRAAIT zolang de modus `test` was, ongeacht de
       uitkomsten: een start waarin elke registratie werd AFGEKEURD gaf
       "0 lead(s) vastgelegd" en een groene stand. Dat is dezelfde stand als
       een start waarin niemand iets aanvroeg, en dat zijn twee verschillende
       dingen. */
    const leads = telBevestigd(t.json?.crm);
    const afgekeurd = Array.isArray(t.json?.afgekeurd) ? t.json.afgekeurd.length : null;
    const crmOk = crmModus === 'test' && afgekeurd !== null ? afgekeurd === 0 : crmModus === 'test';

    voeg(17, 'CRM-testintegratie', 'C',
      crmOk ? STAND.DRAAIT : STAND.AANWEZIG_NIET_ONTSLOTEN,
      `modus ${crmModus || 'onbekend'}; `
      + `${leads === null ? 'geen meting' : `${leads} bevestigde lead(s), nul verstuurd`}`
      + `${afgekeurd === null ? '' : `; ${afgekeurd} afgekeurd`}`,
      crmModus !== 'test'
        ? 'de CRM-modus is niet als test gemeten'
        : (crmOk ? null : `${afgekeurd} registratie(s) zijn door de succesbepaling afgekeurd`));

    voeg(18, 'E-mailtestintegratie', 'C',
      mailModus === 'test' ? STAND.DRAAIT : STAND.AANWEZIG_NIET_ONTSLOTEN,
      `modus ${mailModus || 'onbekend'}; ${mails === null ? 'geen meting' : `${mails} bericht(en) vastgelegd, nul verzonden`}`,
      mailModus === 'test' ? null : 'de mailmodus is niet als test gemeten');
  }

  /* 19 · PRODUCTIECONFIGURATIE. Niet "er is een plan" maar: bestaan de
     bestanden die een uitrol nodig heeft, en zeggen de vlaggen wat er aan
     staat. */
  if (inFase(19)) {
    const bestanden = [
      'railpack.json', 'docs/RELEASE-VOORWAARDEN.md', 'data/seo/vlaggen.json',
      'intelligence/.env.voorbeeld',
    ];
    const aanwezig = bestanden.filter((p) => existsSync(join(WORTEL, p)));
    voeg(19, 'Productieconfiguratie', 'A',
      aanwezig.length === bestanden.length ? STAND.DRAAIT : STAND.AANWEZIG_NIET_ONTSLOTEN,
      `${aanwezig.length}/${bestanden.length} configuratiebestanden aanwezig: ${aanwezig.join(', ')}`,
      aanwezig.length === bestanden.length ? null
        : `ontbreekt: ${bestanden.filter((p) => !aanwezig.includes(p)).join(', ')}`);
  }

  return m;
}

/* ========================================================================== */
async function hoofd() {
  uit('='.repeat(92));
  uit('VIBE ACQUISITION ENGINE — LOKALE STARTPROCEDURE');
  uit('='.repeat(92));
  uit('');

  /* --- voorvlucht ---------------------------------------------------------- */
  uit('1 · VOORVLUCHT');
  const vv = voorvlucht();
  for (const r of vv) {
    uit(`  ${r.ok ? 'GOED' : 'FOUT'}  ${r.naam.padEnd(34)} ${r.waarde}${r.herstel ? ` — herstel: ${r.herstel}` : ''}`);
  }
  if (vv.some((r) => !r.ok)) {
    uit('');
    uit('De voorvlucht is niet rond. Er wordt niets gestart.');
    process.exit(1);
  }
  uit('');

  /* --- omgeving ----------------------------------------------------------- */
  const env = omgeving();
  uit('2 · OMGEVING');
  uit(`  opslag        ${env.RAPPORT_OPSLAG}`);
  uit('  mail          testmodus (er gaat niets naar buiten)');
  uit('  CRM           testmodus (er wordt geen lead aangemaakt)');
  uit('  sleutels      per start nieuw gegenereerd door de server, niet in dit log');
  uit('');

  /* --- gegevenslaag ------------------------------------------------------- */
  uit('3 · GEGEVENSLAAG');
  uit('  Er is geen database. De persistentie is het bestandssysteem plus de');
  uit('  JSON-registers in data/. Er valt dus niets te initialiseren; wat er');
  uit('  wel is, is de profielvorm, en die wordt droog nagelopen.');
  const g = await gegevenslaag(env);
  uit(`  ${g.ok ? 'GOED' : 'FOUT'}  ${g.naam.padEnd(34)} ${g.waarde}`);
  uit('');

  /* --- diensten ----------------------------------------------------------- */
  uit('4 · DIENSTEN');
  const { proces } = startServer(env);
  const opruimen = () => { try { proces.kill('SIGTERM'); } catch { /* al weg */ } };
  process.on('SIGINT', () => { opruimen(); process.exit(130); });
  process.on('SIGTERM', () => { opruimen(); process.exit(143); });

  if (!await wachtTotLuistert()) {
    uit('  FOUT  de server luistert niet binnen 30 seconden');
    opruimen();
    process.exit(1);
  }
  const sleutel = beheersleutel(env);
  uit(`  GOED  website en API        ${BASIS}`);
  uit(`  GOED  aanvraagreis          ${BASIS}/aanvraag/`);
  uit(`  GOED  beheerscherm          ${BASIS}/beheer/`);
  uit(`  ${sleutel ? 'GOED' : 'LET OP'}  beheersleutel         ${sleutel ? `${join(env.RAPPORT_OPSLAG, 'beheersleutel.txt')} (rechten 0600)` : 'niet gevonden — het beheerscherm blijft dicht'}`);
  uit('');

  if (!CONTROLEER) {
    uit('5 · HET PLATFORM DRAAIT');
    uit('');
    uit('  Voor de nameting van alle negentien onderdelen uit §73:');
    uit('      node scripts/start.mjs --controleer');
    uit('');
    uit('  Afsluiten met Ctrl-C. De opslagmap is wegwerpmateriaal en blijft staan.');
    uit('');
    return;
  }

  /* --- nameting ----------------------------------------------------------- */
  uit('5 · NAMETING — de negentien onderdelen uit §73');
  uit('');
  const rapportages = await deRapportages(sleutel);
  uit(`  adresstap: ${rapportages.adres.uitkomst} op ${rapportages.adres.kandidaten} kandidaten`
    + `${rapportages.adres.locatie?.vbo_id ? `, opgelost naar vbo ${rapportages.adres.locatie.vbo_id}` : ''}`);
  uit('');
  const metingen = await nameting({ sleutel, rapportages, env });

  const breed = 30;
  for (const f of ['A', 'B', 'C', 'D']) {
    const rij = metingen.filter((x) => x.fase === f);
    if (!rij.length) continue;
    uit(`  FASE ${FASE[f]}`);
    for (const r of rij) {
      uit(`    ${String(r.nr).padStart(2)} ${r.naam.padEnd(breed)} ${r.stand}`);
      uit(`       ${r.bewijs}`);
      if (r.waarom) uit(`       waarom niet: ${r.waarom}`);
    }
    uit('');
  }

  const draait = metingen.filter((x) => x.stand === STAND.DRAAIT).length;
  const niet = metingen.filter((x) => x.stand === STAND.AANWEZIG_NIET_ONTSLOTEN);
  const weg = metingen.filter((x) => x.stand === STAND.ONTBREEKT);

  uit('='.repeat(92));
  uit(`DRAAIT ${draait}/${metingen.length}   AANWEZIG_NIET_ONTSLOTEN ${niet.length}   ONTBREEKT ${weg.length}`);
  if (niet.length) uit(`  niet ontsloten: ${niet.map((x) => x.naam).join(', ')}`);
  if (weg.length) uit(`  ontbreekt:      ${weg.map((x) => x.naam).join(', ')}`);
  uit(`EINDOORDEEL = ${weg.length === 0 && niet.length === 0 ? 'PASS' : 'DEELS'}`);
  uit('='.repeat(92));

  if (ALS_JSON) {
    console.log(JSON.stringify({
      poort: POORT, opslag: env.RAPPORT_OPSLAG, voorvlucht: vv, gegevenslaag: g,
      rapportages: Object.fromEntries(['pand', 'gebied', 'portefeuille'].map((k) => [k, {
        ok: rapportages[k].ok, id: rapportages[k].id || null,
        status: rapportages[k].status || null, waarom: rapportages[k].waarom || null,
      }])),
      metingen,
      samenvatting: { draait, niet_ontsloten: niet.length, ontbreekt: weg.length, totaal: metingen.length },
    }, null, 2));
  }

  opruimen();
  /* Exitcode 0 ook bij DEELS: dit script MEET, het keurt niet af. De poort die
     afkeurt is `scripts/oplevering.mjs`. Een nameting die bij elke
     onvolkomenheid exit 1 geeft, wordt met `|| true` aangeroepen en meet
     daarna niets meer. */
  process.exit(0);
}

/* ----------------------------------------------------------------------------
   DE INGANG — en UITSLUITEND als dit bestand zelf wordt uitgevoerd
   ----------------------------------------------------------------------------
   DIT STOND ER NIET, en daardoor was het FASEREGISTER niet te toetsen: een
   `import` van dit bestand startte de hele opstelling. Dezelfde grens als in
   `scripts/release/herstelproef.mjs`, en om dezelfde reden — het register moet
   tegen §56 in de opdracht te leggen zijn zonder een server te starten.
-------------------------------------------------------------------------- */
const IS_HOOFDMODULE = Boolean(process.argv[1])
  && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (IS_HOOFDMODULE) {
  hoofd().catch((e) => {
    console.error(`startprocedure afgebroken: ${e?.stack || e}`);
    process.exit(1);
  });
}
