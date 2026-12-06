#!/usr/bin/env node
/* ============================================================================
   DE DASHBOARDREIS — §64, de negende uitbreiding op desktop én mobiel
   ----------------------------------------------------------------------------
   Gebruik:
     node scripts/browsertest/dashboardreis.mjs [--json] [--gemeente Arnhem]
         [--geen-afdrukken] [--afdrukmap uitvoer/browserreizen]

   WAAROM DIT BESTAAT. Het gatenregister van deze ronde draagt G-8585b073 met
   zoveel woorden: *"er is geen browserreis voor het Dashboard terwijl §64 die
   op desktop én mobiel eist. Gemeten: het twaalf-reizenscript navigeert niet
   naar het beheerscherm"* — met een sonde op `/beheer/` in
   scripts/browsertest-twaalf.mjs. Die sonde had gelijk.

   DE VERLEIDING WAS OM HET ANDERS TE CLASSIFICEREN, en dat is precies wat de
   order verbiedt: een acceptatiecriterium bijstellen zodat een bestaande
   meting erin past. Het dashboard IS een scherm in een browser; de ketenlaag
   eronder was gemeten (api/test/beheer-dashboard-ontsluiting.test.mjs leest de
   routes en de bron van het scherm), maar niemand had de pagina ooit geopend.

   ════════════════ WAT DEZE REIS MEET, EN WAAROM JUIST DIT ═════════════════

   1 · DE POORT HOUDT. Eerst een VERKEERDE sleutel. Een beheerscherm dat
       opengaat zonder de juiste sleutel is het ergste wat hier kan gebeuren,
       en dat is alleen te zien door het te proberen. Deze stap is de reden dat
       de reis met een foutpoging begint en niet eindigt.
   2 · DE JUISTE SLEUTEL OPENT HEM. Zonder deze tegenproef meet stap 1 niets:
       een scherm dat NOOIT opengaat, weigert ook een verkeerde sleutel.
   3 · HET SCHERM TOONT DE KETEN EN NIET DE LEGE STAAT. Daarom doet deze reis
       eerst een ECHTE aanvraag over HTTP, wacht tot de rapportage GEREED is,
       en meet daarna of de telling op het scherm MEEBEWEEGT. Een dashboard dat
       op een leeg systeem groen afdrukt, is de val die in deze boom op naam
       staat: een acceptatie die de lege staat meet.
   4 · WELKE PANELEN GEVULD ZIJN, als telling en met de lege erbij. Het scherm
       vult elk paneel met zijn EIGEN foutafhandeling: een struikelende route
       zet de reden IN het paneel in plaats van het scherm om te leggen. Een
       reis die alleen `#scherm` zichtbaar ziet, zou dus zestien stille
       foutmeldingen groen afdrukken.
   5 · BEIDE HELFTEN, met het profiel uit `profielen.mjs` — dus met de
       pixelratio, het aanraakscherm en de User-Agent van een telefoon en niet
       alleen met een smalle viewport.

   ════════════════ WAT DEZE REIS NIET DOET ════════════════════════════════

   Zij pint geen aantal panelen en geen aantal rapportages. Wat zij eist is een
   VERSCHIL: meer gevulde panelen dan nul, en een telling die na een echte
   aanvraag hoger staat dan ervoor. Een toets die 'zestien panelen' vastlegt,
   houdt het zeventiende tegen.

   Zij raakt de werkboom niet: de rapportopslag gaat naar een wegwerpmap buiten
   de repository, want de ontwikkelserver schrijft daar zijn beheersleutel in.
   Zij beëindigt alleen de PID's die zij zelf heeft gestart, nooit op patroon.
   En zij doet per helft de verzoeken van één gewone gebiedsaanvraag.

   ════════════════ 6 · ZIJ DRUKT HET SCHERM AF — ONDERDEEL 20 ══════════════

   `scripts/eindoplevering.mjs` vult onderdeel 20 van §35 ('Dashboardbeelden')
   uit `uitvoer/browserreizen/` en pakt daar uitsluitend beeldbestanden met
   'beheer' of 'dashboard' in de naam op. Er stonden er NUL, dus schreef dat
   onderdeel een `ONTBREEKT.md` — en `scripts/release/paragraaf20.mjs` leest
   zo'n aanmelding als AANGEMELD en niet als GEVULD.

   DIT IS DE REIS DIE DIE BEELDEN HOORT TE MAKEN, en niet een apart script: zij
   is de enige plek in deze boom waar het beheerscherm werkelijk wordt geopend,
   met de juiste sleutel, ná een echte aanvraag. Een tweede script zou de
   opstelling (dev-server, wegwerpopslag, sleutel, profiel) moeten nabouwen en
   daarmee de zwakste van de twee worden.

   VIER MOMENTEN PER HELFT en niet één: de dichte poort, de weigering van een
   verkeerde sleutel, het geopende dashboard en het geopende dossier. Vier keer
   hetzelfde open scherm bewijst de helft van wat deze reis meet. De namen,
   de keuring en de PNG-controle staan in `./afdruk.mjs`.
   ========================================================================== */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { profielVoor, cdpOpdrachten } from './profielen.mjs';
import { MOMENTEN, maakAfdrukker, keurAfdrukken } from './afdruk.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = resolve(HIER, '..', '..');
const { vindBrowser } = await import(join(WORTEL, 'scripts', 'rapport', 'pdf.mjs'));

const argv = process.argv.slice(2);
const ALS_JSON = argv.includes('--json');
const vlag = (n, d) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };
const GEMEENTE = vlag('gemeente', 'Arnhem');
/* ----------------------------------------------------------------------------
   DE AFDRUKMAP

   STANDAARD AAN, met `--geen-afdrukken` eruit. Dat is omgekeerd aan een
   gewone vlag en met reden: onderdeel 20 was AANGEMELD omdat niemand de
   afdrukken maakte, en een stand die standaard uit staat laat dat precies zo.
   De map is `uitvoer/browserreizen/`, want dát is de map waaruit
   `scripts/eindoplevering.mjs` onderdeel 20 vult — een eigen map ernaast zou
   beelden opleveren die nergens aankomen.
-------------------------------------------------------------------------- */
const AFDRUKKEN = !argv.includes('--geen-afdrukken');
const AFDRUKMAP = resolve(WORTEL, vlag('afdrukmap', join('uitvoer', 'browserreizen')));

const uit = (s = '') => { if (!ALS_JSON) console.log(s); };
const wacht = (ms) => new Promise((r) => { setTimeout(r, ms); });

/* ----------------------------------------------------------------------------
   DE PANELEN DIE HET SCHERM DRAAGT

   Deze lijst staat hier als EIGEN lijst en wordt niet uit beheer/index.html
   gelezen. Zou deze reis de id's uit die pagina halen, dan zou een paneel dat
   daar verdwijnt hier automatisch niet meer worden gemist — en dan meet de
   poort zijn eigen gemeten object. Verdwijnt er een paneel, dan hoort deze
   lijst een bewuste wijziging te zijn.

   HET IS GEEN EIS DAT ALLE PANELEN GEVULD ZIJN. Sommige zijn op een verse
   opstelling met reden leeg (er is geen uitzondering, er is geen geopend
   dossier). De meting is daarom een TELLING met de lege erbij, en niet een
   alles-of-niets.
-------------------------------------------------------------------------- */
export const PANELEN = Object.freeze([
  'kpi', 'wachtrij', 'aandacht', 'rapportages', 'congestie', 'adapters',
  'bronnen', 'uitzonderingen', 'kansen', 'netbeheerders', 'vlaggen',
  /* `beveiliging` IS ER IN DEZE RONDE BIJ GEKOMEN — §42 'Beveiligingsstatus',
     het gat G-980d850b. Hem hier erbij zetten is geen administratie: de reis
     eist van elk paneel in deze lijst dat het INHOUD krijgt, dus valt zij om
     als de route struikelt of als het scherm haar niet opvraagt. */
  'beveiliging',
  /* `alarm` IS ER IN DEZE RONDE BIJ GEKOMEN — §9 'Monitoring', de post die
     `scripts/release/deploymentplan.mjs` als enige van de zestien §59-posten
     NIET VOORBEREID meldde. */
  'alarm',
  'synchronisaties', 'keten', 'overgangen',
]);

/* ----------------------------------------------------------------------------
   DE ZIN WAARMEE EEN PANEEL ZIJN EIGEN FOUT TOONT

   `paneel()` in beheer/beheer.js schrijft bij een struikelende route
   `dit paneel is niet op te halen: <reden>` IN het vak. Die zin staat hier
   omdat de reis hem moet herkennen; dat zij in beide bestanden gelijk is, is
   een EIGENSCHAP die scripts/browsertest/test/dashboardreis.test.mjs tegen de
   bron van het scherm legt. Haar hier verzinnen zou een bak opleveren die
   altijd leeg blijft en dus nooit iets vindt.
-------------------------------------------------------------------------- */
export const FOUTZIN = 'dit paneel is niet op te halen';

/**
 * Het oordeel over één gemeten helft.
 *
 * STAAT APART EN IS PUUR, zodat de regel te toetsen is zonder browser en
 * zonder server. `scripts/browsertest/test/dashboardreis.test.mjs` draait hem
 * op de gevallen die kunnen voorkomen.
 *
 * @param {{poortDicht: boolean|null, verkeerdeSleutelGeweigerd: boolean|null,
 *          schermOpen: boolean|null, tellingVoor: number|null,
 *          tellingNa: number|null, gevuld: string[]|null, fout: string|null}} m
 * @returns {{ok: boolean, bevindingen: string[]}}
 */
export function keurDashboardhelft(m) {
  const bevindingen = [];
  if (m.fout) return { ok: false, bevindingen: [`de helft viel om: ${m.fout}`] };

  /* `null` is NIET GEMETEN en dat is iets anders dan `false`. Een helft die
     een stap niet heeft kunnen doen, mag niet als geslaagd lezen. */
  if (m.poortDicht !== true) {
    bevindingen.push(m.poortDicht === null
      ? 'niet gemeten of het scherm achter een poort staat'
      : 'het beheerscherm stond open zonder sleutel');
  }
  if (m.verkeerdeSleutelGeweigerd !== true) {
    bevindingen.push(m.verkeerdeSleutelGeweigerd === null
      ? 'niet gemeten of een verkeerde sleutel wordt geweigerd'
      : 'een VERKEERDE sleutel opende het beheerscherm');
  }
  if (m.schermOpen !== true) {
    bevindingen.push(m.schermOpen === null
      ? 'niet gemeten of de juiste sleutel het scherm opent'
      : 'de juiste sleutel opende het scherm niet; dan meet de weigering hierboven niets');
  }
  /* DE KOPPELING MET DE KETEN. Een telling die niet meebeweegt, betekent dat
     het scherm niet naar deze opstelling kijkt — en dan meet de hele reis de
     lege staat. */
  if (m.tellingVoor === null || m.tellingNa === null) {
    bevindingen.push('de rapportagetelling is niet aan beide zijden gemeten');
  } else if (!(m.tellingNa > m.tellingVoor)) {
    bevindingen.push(`de rapportagetelling bewoog niet mee na een echte aanvraag `
      + `(${m.tellingVoor} → ${m.tellingNa}); het scherm toont de lege staat`);
  }
  if (!Array.isArray(m.gevuld) || m.gevuld.length === 0) {
    bevindingen.push('geen enkel paneel kreeg inhoud');
  }
  /* EEN PANEEL DAT ZIJN EIGEN FOUT TOONT, IS GEEN GEVULD PANEEL. Zie de
     toelichting bij stap 7: dit is de bak die een struikelende route zichtbaar
     maakt in plaats van hem als inhoud te tellen. */
  if (Array.isArray(m.foutpanelen) && m.foutpanelen.length > 0) {
    bevindingen.push(`${m.foutpanelen.length} paneel(en) tonen hun eigen foutmelding: `
      + m.foutpanelen.join(' | '));
  }

  /* ========================================================================
     DE NIVEAUOVERGANG VANAF HET SCHERM — §64, niveau 1 → niveau 2
     ------------------------------------------------------------------------
     Het gatenregister droeg G-302df785: *"browseracceptatie van de
     niveauovergangen: het beheerscherm bestaat en de niveauroutes zitten
     erachter, dus is het ontbreken van de reis een ontbrekende lokale
     implementatie"*. Dit is die reis, en zij meet de WEIGERING even hard als
     de overgang — want een keten die alles doorlaat is geen keten.
     ======================================================================== */
  if (m.dossierGeopend !== true) {
    bevindingen.push(m.dossierGeopend === null
      ? 'niet gemeten of het dossier van DEZE rapportage te openen is'
      : 'het geopende dossier was niet dat van deze rapportage');
  }
  if (m.verzetGelukt !== true) {
    bevindingen.push(m.verzetGelukt === null
      ? 'de eerste niveauovergang is niet gemeten'
      : `de eerste niveauovergang lukte niet vanaf het scherm: ${m.verzetmelding || 'geen melding'}`);
  }
  /* DE WEIGERING MET DE VOORWAARDE ERIN. Een 409 die alleen "mag niet" zegt,
     laat een beheerder raden; de overgangstabel KENT de voorwaarde en het
     scherm hoort haar door te geven. */
  if (m.weigeringMetVoorwaarde !== true) {
    bevindingen.push(m.weigeringMetVoorwaarde === null
      ? 'niet gemeten of een overgang zonder gegeven wordt geweigerd'
      : 'een overgang naar GEGEVENS_ONTVANGEN werd NIET geweigerd terwijl er geen enkel '
        + `gegeven was, of de weigering noemde de voorwaarde niet (${m.weigeringNiveau || 'geen melding'})`);
  }
  if (m.gegevenVastgelegd !== true) {
    bevindingen.push(m.gegevenVastgelegd === null
      ? 'niet gemeten of een gegeven vanaf het scherm is vast te leggen'
      : `een gegeven kon niet worden vastgelegd: ${m.gegevenmelding || 'geen melding'}`);
  }
  /* EN DAARNA MOET HET WÉL MOGEN. Zonder deze tegenproef meet de weigering
     hierboven niets: een route die ALTIJD weigert, weigert ook terecht. */
  if (m.tweedeVerzetGelukt !== true) {
    bevindingen.push(m.tweedeVerzetGelukt === null
      ? 'de overgang NA het gegeven is niet gemeten'
      : 'na het vastleggen van een gegeven lukte de overgang nog niet; dan meet de weigering '
        + 'hierboven niets');
  }
  /* DIT VELD IS EEN KRUISCONTROLE EN GEEN EIGEN EIS, en daarom is `null` hier
     wél toegestaan: de overgang zelf is hierboven al gemeten. Wat deze regel
     toevoegt is dat het SCHERM de nieuwe stand ook toont — een route die
     verzet terwijl het scherm de oude stand blijft tonen, laat een beheerder
     op verouderde informatie besluiten. */
  if (m.gesprekNa !== null && m.gesprekNa !== 'GEGEVENS_ONTVANGEN') {
    bevindingen.push(`het scherm toont na de overgang '${m.gesprekNa}' en niet GEGEVENS_ONTVANGEN`);
  }

  /* ========================================================================
     DE AFDRUKKEN — ONDERDEEL 20 VAN §35
     ------------------------------------------------------------------------
     DRIETALLIG, EN DE DERDE STAND IS HIER HET PUNT. `keurAfdrukken()` geeft
     `stand: null` zodra de reis GEEN afdrukken vroeg, en dan hoort er geen
     bevinding te komen: `--geen-afdrukken` is een keuze en geen defect. Zou
     deze regel `!== true` toetsen, dan meldde elke reis zonder afdrukken een
     bevinding en zou niemand de vlag meer gebruiken.

     DE KEURING ZELF PINT GEEN AANTAL: zij eist per GEVRAAGD moment één
     leesbare PNG met een naam die de opleverlaag oppakt. Komt er een moment
     bij, dan schuift de eis mee.
     ====================================================================== */
  if (m.afdrukken?.stand === false) {
    for (const b of m.afdrukken.bevindingen) bevindingen.push(`afdruk: ${b}`);
  }
  return { ok: bevindingen.length === 0, bevindingen };
}

/* ============================================================ de opstelling */
function startServer({ sleutel }) {
  const opslag = mkdtempSync(join(tmpdir(), 'vibe-dashboard-opslag-'));
  const kind = spawn('node', [join(WORTEL, 'scripts', 'dev-server.mjs'), '--poort', '0'], {
    cwd: WORTEL,
    env: {
      ...process.env,
      /* BUITEN DE WERKBOOM. De ontwikkelserver schrijft hier zijn
         beheersleutel in; een `git add -A` heeft die eerder al meegenomen. */
      RAPPORT_OPSLAG: opslag,
      RAPPORT_BEHEER_SLEUTEL: sleutel,
      MAIL_MODUS: 'test',
      CRM_MODUS: 'test',
      RAPPORT_MAX_PER_IP: '200',
      RAPPORT_MAX_PER_EMAIL: '200',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let tekst = '';
  kind.stdout.on('data', (d) => { tekst += d.toString(); });
  kind.stderr.on('data', (d) => { tekst += d.toString(); });
  return {
    kind,
    opslag,
    async poort(limiet = 30000) {
      const tot = Date.now() + limiet;
      while (Date.now() < tot) {
        const m = /127\.0\.0\.1:(\d+)/.exec(tekst);
        if (m) return Number(m[1]);
        if (kind.exitCode !== null) throw new Error(`de server stopte met ${kind.exitCode}: ${tekst.slice(-300)}`);
        await wacht(200);
      }
      throw new Error(`de server startte niet binnen ${limiet} ms: ${tekst.slice(-300)}`);
    },
    stop() {
      try { kind.kill('SIGTERM'); } catch { /* al weg */ }
      try { rmSync(opslag, { recursive: true, force: true }); } catch { /* laat staan */ }
    },
  };
}

/** Een Chrome via CDP, met dezelfde opzet als de rest van dit harnas. */
async function startBrowser(browser) {
  const werkmap = mkdtempSync(join(tmpdir(), 'vibe-dashboard-chrome-'));
  const profielmap = join(werkmap, 'profiel');
  const kind = spawn(browser, [
    '--headless', '--disable-gpu', '--no-sandbox', '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars',
    '--disable-component-update', '--remote-debugging-port=0',
    `--user-data-dir=${profielmap}`, 'about:blank',
  ], { stdio: 'ignore' });

  const padBestand = join(profielmap, 'DevToolsActivePort');
  const tot = Date.now() + 20000;
  let url = null;
  while (Date.now() < tot && !url) {
    if (existsSync(padBestand)) {
      const [p, route] = readFileSync(padBestand, 'utf8').trim().split('\n');
      if (p && route) url = `ws://127.0.0.1:${p}${route}`;
    }
    if (!url) await wacht(80);
  }
  if (!url) {
    try { kind.kill('SIGTERM'); } catch { /* al weg */ }
    throw new Error('Chrome opende geen debugpoort');
  }

  const ws = new WebSocket(url);
  await new Promise((ok, mis) => {
    ws.addEventListener('open', ok, { once: true });
    ws.addEventListener('error', () => mis(new Error('geen verbinding met Chrome')), { once: true });
  });

  let nr = 0;
  const open = new Map();
  ws.addEventListener('message', (e) => {
    let b; try { b = JSON.parse(e.data); } catch { return; }
    if (b.id && open.has(b.id)) {
      const { ok, mis } = open.get(b.id);
      open.delete(b.id);
      if (b.error) mis(new Error(b.error.message)); else ok(b.result);
    }
  });
  const stuur = (methode, params = {}, sessionId) => new Promise((ok, mis) => {
    const id = ++nr;
    const klok = setTimeout(() => { open.delete(id); mis(new Error(`${methode} gaf geen antwoord`)); }, 30000);
    open.set(id, { ok: (v) => { clearTimeout(klok); ok(v); }, mis: (e) => { clearTimeout(klok); mis(e); } });
    ws.send(JSON.stringify({ id, method: methode, params, ...(sessionId ? { sessionId } : {}) }));
  });

  return {
    stuur,
    stop() {
      try { ws.close(); } catch { /* al dicht */ }
      try { kind.kill('SIGTERM'); } catch { /* al weg */ }
      try { rmSync(werkmap, { recursive: true, force: true }); } catch { /* laat staan */ }
    },
  };
}

/* ----------------------------------------------- één echte gebiedsaanvraag */
/**
 * Doet een aanvraag over HTTP en wacht tot zij GEREED of ONVOLDOENDE_DATA is.
 *
 * NIET VIA DE BROWSER, en dat is met opzet: wat deze reis meet is of het
 * BEHEERSCHERM de keten toont. Zou de aanvraag door hetzelfde venster worden
 * gedaan, dan was de reis een aanvraagreis met een dashboard eraan.
 */
async function echteAanvraag({ basis, email }) {
  const r = await fetch(`${basis}/api/public/site/rapport`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      vastgoedtype: 'gebied', gemeente: GEMEENTE, naam: 'Dashboardreis', email,
    }),
  });
  const j = await r.json();
  if (!j?.rapport_id) throw new Error(`de aanvraag gaf geen rapport_id (HTTP ${r.status})`);
  const tot = Date.now() + 180000;
  for (;;) {
    const s = await (await fetch(`${basis}/api/public/site/rapport/${j.rapport_id}`)).json();
    if (s.status && s.status !== 'IN_BEHANDELING') return { rapport_id: j.rapport_id, status: s.status };
    if (Date.now() > tot) throw new Error('de rapportage werd niet afgerond binnen 180 s');
    await wacht(500);
  }
}

/* ------------------------------------------------------------------ de helft */
async function helft({ profiel, browser, basis, sleutel, email, afdrukmap = null }) {
  let bro = null;
  const m = {
    profiel: profiel.naam,
    afdrukken: null,
    poortDicht: null,
    foutpanelen: null,
    verkeerdeSleutelGeweigerd: null,
    weigeringstekst: null,
    schermOpen: null,
    tellingVoor: null,
    tellingNa: null,
    rapport: null,
    gevuld: null,
    leeg: null,
    dossierGeopend: null,
    verzetGelukt: null,
    verzetmelding: null,
    weigeringMetVoorwaarde: null,
    weigeringNiveau: null,
    gegevenVastgelegd: null,
    gegevenmelding: null,
    tweedeVerzetGelukt: null,
    gesprekNa: null,
    fout: null,
  };
  try {
    bro = await startBrowser(browser);
    const { targetId } = await bro.stuur('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await bro.stuur('Target.attachToTarget', { targetId, flatten: true });
    const s = (meth, p) => bro.stuur(meth, p, sessionId);
    await s('Page.enable');
    await s('Runtime.enable');
    /* HET VOLLEDIGE PROFIEL, vóór de eerste navigatie. */
    for (const [meth, p] of cdpOpdrachten(profiel)) await s(meth, p);

    const draai = async (expr) => {
      const r = await s('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || 'fout in de pagina');
      return r.result?.value;
    };
    const wachtTot = async (expr, wat, maxMs = 30000) => {
      const tot = Date.now() + maxMs;
      for (;;) {
        if (await draai(expr) === true) return true;
        if (Date.now() > tot) throw new Error(`wachten op ${wat} liep af`);
        await wacht(200);
      }
    };

    /* DE AFDRUKKER KRIJGT DE CDP-VERZENDER EN START NIETS. Zie de kop van
       ./afdruk.mjs: deze reis heeft al een browser, een profiel en een
       geopend scherm — dat is precies wat een tweede script zou moeten
       nabouwen. */
    const afdrukker = maakAfdrukker({
      s, draai, map: afdrukmap, profiel: profiel.naam,
      /* DE PIXELRATIO VAN HET PROFIEL GAAT MEE, want hij bepaalt hoe groot
         het beeld werkelijk wordt. Hem hier weglaten was de oorzaak van de
         omgevallen bureaubladhelft van 5 december; zie de kop van
         ./afdruk.mjs bij `schaalVoor()`. */
      ratio: profiel.pixelratio,
      aan: Boolean(afdrukmap),
    });

    await s('Page.navigate', { url: `${basis}/beheer/` });
    await wachtTot('document.readyState === "complete" && !!document.querySelector("#sleutel")',
      'het beheerscherm');
    await wacht(200);

    /* 1 · de poort staat dicht */
    m.poortDicht = await draai(
      '(() => { const p = document.querySelector("#poort");'
      + ' const sc = document.querySelector("#scherm");'
      + ' return !!p && p.offsetParent !== null'
      + ' && !!sc && sc.classList.contains("is-verborgen"); })()');
    /* AFDRUK NA DE METING EN NIET ERVOOR. Het beeld hoort te tonen wat de
       meting hierboven zag; een afdruk vóór de meting kan een scherm laten
       zien dat een tel later alsnog opengaat. */
    await afdrukker.neem('poort');

    /* 2 · een VERKEERDE sleutel wordt geweigerd */
    await draai(`(() => { const i = document.querySelector('#sleutel');
      i.value = ${JSON.stringify(`niet-de-sleutel-${randomBytes(6).toString('hex')}`)};
      return true; })()`);
    await draai('document.querySelector("#open").click(); true');
    await wachtTot(
      '(() => { const m = document.querySelector("#poort-melding");'
      + ' return !!m && (m.textContent || "").trim() !== ""; })()',
      'een antwoord op de verkeerde sleutel', 20000).catch(() => false);
    const naVerkeerd = await draai(
      '(() => { const mm = document.querySelector("#poort-melding");'
      + ' const sc = document.querySelector("#scherm");'
      + ' return { tekst: mm ? (mm.textContent || "").trim() : null,'
      + ' dicht: !!sc && sc.classList.contains("is-verborgen") }; })()');
    m.weigeringstekst = naVerkeerd.tekst;
    m.verkeerdeSleutelGeweigerd = naVerkeerd.dicht === true && Boolean(naVerkeerd.tekst);
    await afdrukker.neem('weigering');

    /* 3 · de JUISTE sleutel opent het scherm */
    await draai(`(() => { const i = document.querySelector('#sleutel');
      i.value = ${JSON.stringify(sleutel)}; return true; })()`);
    await draai('document.querySelector("#open").click(); true');
    m.schermOpen = await wachtTot(
      '(() => { const sc = document.querySelector("#scherm");'
      + ' return !!sc && !sc.classList.contains("is-verborgen"); })()',
      'het geopende beheerscherm', 40000).catch(() => false) === true;

    /* 4 · de telling VÓÓR de aanvraag */
    const telling = async () => {
      const t = await draai('(document.querySelector("#rapport-telling")||{}).textContent');
      const n = /(\d+)/.exec(String(t || ''));
      return n ? Number(n[1]) : null;
    };
    m.tellingVoor = await telling();

    /* 5 · een ECHTE aanvraag, buiten de browser om */
    m.rapport = await echteAanvraag({ basis, email });

    /* 6 · ververs het scherm en meet opnieuw */
    await draai('document.querySelector("#ververs").click(); true');
    await wachtTot(
      `(() => { const t = (document.querySelector("#rapport-telling")||{}).textContent || "";
        const n = /(\\d+)/.exec(t); return n ? Number(n[1]) > ${m.tellingVoor ?? -1} : false; })()`,
      'een hogere rapportagetelling na het verversen', 30000).catch(() => false);
    m.tellingNa = await telling();

    /* ======================================================================
       7 · WELKE PANELEN INHOUD KREGEN, WELKE LEEG BLEVEN — EN WELKE HUN
           EIGEN FOUTMELDING TONEN
       ----------------------------------------------------------------------
       DE DERDE BAK IS ER OP 5 DECEMBER 2026 BIJ GEKOMEN, en zij dicht een
       valse groene in dit harnas zelf. `paneel()` in beheer/beheer.js vangt
       per vak zijn eigen fout en zet de REDEN in het vak — goed gedrag, maar
       daarmee is `textContent` niet leeg en telde zo'n paneel hier als
       GEVULD. Een dashboard waarvan vier routes struikelen, meldde dus
       "16 van 16 panelen met inhoud".

       DE TEKST KOMT UIT HET SCHERM EN STAAT HIER NIET TWEE KEER: `FOUTZIN`
       is één constante die in beide bestanden wordt gebruikt, en
       scripts/browsertest/test/dashboardreis.test.mjs legt haar tegen de
       bron van beheer/beheer.js. Twee los opgeschreven zinnen lopen uiteen
       zodra er één wordt geherformuleerd, en dan meet deze bak niets meer.
       ====================================================================== */
    const panelen = await draai(`(() => {
      const uit = { gevuld: [], leeg: [], fout: [] };
      for (const id of ${JSON.stringify(PANELEN)}) {
        const v = document.getElementById(id);
        if (!v) { uit.leeg.push(id + ' (bestaat niet)'); continue; }
        const t = (v.textContent || '').trim();
        if (!t) { uit.leeg.push(id); continue; }
        if (t.includes(${JSON.stringify(FOUTZIN)})) {
          uit.fout.push(id + ': ' + t.slice(0, 120));
          continue;
        }
        uit.gevuld.push(id);
      }
      return uit;
    })()`);
    m.gevuld = panelen.gevuld;
    m.leeg = panelen.leeg;
    m.foutpanelen = panelen.fout;
    /* HET BEELD VAN HET VOLLE DASHBOARD, na de echte aanvraag en na het
       verversen. Dit is het beeld dat §30 ("Controleer iedere pagina
       visueel") over het beheerscherm beantwoordt. */
    await afdrukker.neem('overzicht');

    /* ======================================================================
       8 · HET DOSSIER VAN DÉZE RAPPORTAGE, en niet "de eerste in de lijst"
       ----------------------------------------------------------------------
       De tabel toont geen rapport-id, dus is de rij van deze reis niet van
       buiten aan te wijzen. Wat WEL te zien is, is `#dossier-telling`: dat
       veld draagt het id van het geopende dossier. Deze stap klikt daarom de
       knoppen af tot de telling het eigen id noemt — en meldt het aantal
       knoppen erbij, zodat "er was er maar één" geen stille aanname is.

       "De eerste in de lijst" of "de laatste" zou hier precies de val zijn
       die dit harnas eerder heeft gekost: een attributiemeting die de
       attributie van een ander dossier goedkeurt. */
    const open = await draai(`(async () => {
      const knoppen = [...document.querySelectorAll('#rapportages button')]
        .filter((b) => /open dossier/i.test(b.textContent || ''));
      for (const b of knoppen) {
        b.click();
        for (let i = 0; i < 100; i += 1) {
          await new Promise((r) => setTimeout(r, 200));
          const t = ((document.querySelector('#dossier-telling') || {}).textContent || '').trim();
          if (t === ${JSON.stringify(m.rapport.rapport_id)}) return { ok: true, knoppen: knoppen.length };
        }
      }
      return { ok: false, knoppen: knoppen.length };
    })()`);
    m.dossierGeopend = open.ok === true;

    /* De gesprekstand zoals het SCHERM hem toont, uit de dossiertabel. */
    const gesprekUitScherm = () => draai(`(() => {
      const rijen = [...document.querySelectorAll('#dossier tr')];
      for (const r of rijen) {
        const c = r.querySelectorAll('td, th');
        if (c.length >= 2 && /^gesprek$/i.test((c[0].textContent || '').trim())) {
          return (c[1].textContent || '').trim();
        }
      }
      return null;
    })()`);

    /* ----------------------------------------------- de verzetknop bedienen
       DE BLOKKEN WORDEN OP HUN VELDEN GEVONDEN en niet op hun positie of hun
       kop. Een index zou omvallen zodra er een actieblok bijkomt, en een
       koptekst zodra iemand hem herformuleert; `[data-veld="naar"]` is de
       structuur waar de actie werkelijk aan hangt. */
    const verzet = (naar) => draai(`(async () => {
      const blok = [...document.querySelectorAll('#dossier-acties .bh-actie')]
        .find((b) => b.querySelector('[data-veld="naar"]'));
      if (!blok) return { fout: true, melding: 'er is geen blok met een doelstand' };
      const sel = blok.querySelector('[data-veld="naar"]');
      const opties = [...sel.options].map((o) => o.value);
      if (!opties.includes(${JSON.stringify(naar)})) {
        return { fout: true, melding: 'de keuzelijst biedt deze stand niet: ' + opties.join(', ') };
      }
      sel.value = ${JSON.stringify(naar)};
      for (const [veld, waarde] of [['waarom', 'dashboardreis'], ['door', 'dashboardreis']]) {
        const i = blok.querySelector('[data-veld="' + veld + '"]');
        if (i) i.value = waarde;
      }
      const mm = document.querySelector('#dossier-melding');
      mm.textContent = '';
      mm.className = 'bh-melding';
      blok.querySelector('button').click();
      for (let i = 0; i < 200; i += 1) {
        await new Promise((r) => setTimeout(r, 200));
        const t = (mm.textContent || '').trim();
        if (t) return { fout: mm.classList.contains('is-fout'), melding: t };
      }
      return { fout: true, melding: 'het scherm gaf geen antwoord' };
    })()`);

    if (m.dossierGeopend) {
      /* 8a · de overgang die MAG: er is geen voorwaarde op deze stap */
      const een = await verzet('UITGENODIGD_VOOR_GEGEVENS');
      m.verzetGelukt = een.fout === false;
      m.verzetmelding = een.melding;

      /* 8b · de overgang die NIET mag, met de voorwaarde uit de tabel erin */
      const twee = await verzet('GEGEVENS_ONTVANGEN');
      m.weigeringNiveau = twee.melding;
      m.weigeringMetVoorwaarde = twee.fout === true
        && /geen enkel gegeven/i.test(String(twee.melding || ''));

      /* 8c · één gegeven vastleggen, vanaf hetzelfde scherm */
      const drie = await draai(`(async () => {
        const blok = [...document.querySelectorAll('#dossier-acties .bh-actie')]
          .find((b) => b.querySelector('[data-veld="sleutel"]'));
        if (!blok) return { fout: true, melding: 'er is geen blok om een gegeven aan te leveren' };
        const sel = blok.querySelector('[data-veld="sleutel"]');
        const opties = [...sel.options].map((o) => o.value);
        const keuze = opties.find((o) => o === 'jaarverbruik_kwh') || opties.find(Boolean);
        if (!keuze) return { fout: true, melding: 'de keuzelijst met gegevenssoorten is leeg' };
        sel.value = keuze;
        blok.querySelector('[data-veld="waarde"]').value = '250000';
        const d = blok.querySelector('[data-veld="door"]');
        if (d) d.value = 'dashboardreis';
        const mm = document.querySelector('#dossier-melding');
        mm.textContent = '';
        mm.className = 'bh-melding';
        blok.querySelector('button').click();
        for (let i = 0; i < 200; i += 1) {
          await new Promise((r) => setTimeout(r, 200));
          const t = (mm.textContent || '').trim();
          if (t) return { fout: mm.classList.contains('is-fout'), melding: t, sleutel: keuze };
        }
        return { fout: true, melding: 'het scherm gaf geen antwoord' };
      })()`);
      m.gegevenVastgelegd = drie.fout === false;
      m.gegevenmelding = `${drie.melding}${drie.sleutel ? ` (${drie.sleutel})` : ''}`;

      /* 8d · en NU moet dezelfde overgang wél mogen */
      const vier = await verzet('GEGEVENS_ONTVANGEN');
      m.tweedeVerzetGelukt = vier.fout === false;
      m.gesprekNa = await gesprekUitScherm();
    }

    /* 9 · het dossier zoals het scherm het NA de overgang toont */
    await afdrukker.neem('dossier');
    m.afdrukken = keurAfdrukken({
      rijen: afdrukker.rijen,
      gevraagd: afdrukmap ? MOMENTEN.map((x) => x.sleutel) : [],
    });
  } catch (e) {
    m.fout = e.message;
  } finally {
    bro?.stop();
    await wacht(200);
  }
  return m;
}

/* ============================================================================
   UITVOER — ALLEEN ALS DIT BESTAND ZELF WORDT GEDRAAID
   ----------------------------------------------------------------------------
   Zonder deze grendel draait de hele opstelling bij het IMPORTEREN, en sluit
   de `process.exit` hieronder de testrunner af vóór de eerste toets. Dat is de
   exit-0-val waar `bronuitvalreis.mjs` op naam staat: een poort die afsluit
   voordat zij meet, meldt succes.
   ========================================================================== */
if (import.meta.url !== `file://${process.argv[1]}`) {
  /* Als module geïmporteerd: alleen de exports, geen opstelling. */
} else {
  const browser = vindBrowser();
  uit('='.repeat(96));
  uit('DE DASHBOARDREIS — §64, het beheerscherm op desktop én mobiel');
  uit('='.repeat(96));
  uit('');

  if (!browser) {
    uit('NIET GEMETEN — geen Chrome, Chromium of Edge op deze machine.');
    uit('              Zet CHROME_PAD naar het uitvoerbare bestand.');
    uit('');
    uit('EINDOORDEEL DASHBOARDREIS = NIET GEMETEN — geen browser');
    process.exit(0);
  }

  const sleutel = randomBytes(36).toString('base64url');
  const server = startServer({ sleutel });
  const bevindingen = [];
  const helften = [];
  try {
    const poort = await server.poort();
    const basis = `http://127.0.0.1:${poort}`;
    uit(`browser   ${browser}`);
    uit(`server    ${basis}`);
    uit(`gemeente  ${GEMEENTE}`);
    uit(`afdrukken ${AFDRUKKEN ? AFDRUKMAP : 'UIT (--geen-afdrukken)'}`);
    uit('');

    for (const profiel of [profielVoor({ mobiel: false }), profielVoor({ mobiel: true })]) {
      const m = await helft({
        profiel, browser, basis, sleutel,
        email: `dashboardreis-${Date.now()}@vibeenergy.nl`,
        afdrukmap: AFDRUKKEN ? AFDRUKMAP : null,
      });
      helften.push(m);
      const k = keurDashboardhelft(m);

      uit('-'.repeat(96));
      uit(`HELFT ${m.profiel}`);
      uit(`  poort dicht zonder sleutel:      ${m.poortDicht}`);
      uit(`  verkeerde sleutel geweigerd:     ${m.verkeerdeSleutelGeweigerd}`
        + `${m.weigeringstekst ? `  ("${m.weigeringstekst.slice(0, 70)}")` : ''}`);
      uit(`  juiste sleutel opent het scherm: ${m.schermOpen}`);
      uit(`  rapportagetelling:               ${m.tellingVoor} → ${m.tellingNa}`
        + `${m.rapport ? `  (${m.rapport.status})` : ''}`);
      uit(`  panelen met inhoud:              ${m.gevuld ? m.gevuld.length : 'NIET GEMETEN'} van ${PANELEN.length}`);
      if (m.leeg?.length) uit(`  leeg gebleven:                   ${m.leeg.join(', ')}`);
      if (m.foutpanelen?.length) uit(`  EIGEN FOUTMELDING:               ${m.foutpanelen.join(' | ')}`);
      uit(`  dossier van DEZE rapportage:     ${m.dossierGeopend}`);
      uit(`  overgang 1 (mag):                ${m.verzetGelukt}  "${m.verzetmelding || ''}"`);
      uit(`  overgang 2 zonder gegeven:       geweigerd met de voorwaarde: ${m.weigeringMetVoorwaarde}`);
      uit(`                                   "${m.weigeringNiveau || ''}"`);
      uit(`  gegeven vastgelegd:              ${m.gegevenVastgelegd}  "${m.gegevenmelding || ''}"`);
      uit(`  overgang 2 NA het gegeven:       ${m.tweedeVerzetGelukt}  → gesprek: ${m.gesprekNa}`);
      /* `null` IS HIER NIET NUL. 'afdrukken staan uit' en 'nul van de vier
         gelukt' zijn twee verschillende mededelingen, en de tweede is een
         defect. */
      uit(`  afdrukken (onderdeel 20):        ${m.afdrukken === null || m.afdrukken.stand === null
        ? 'NIET GEMETEN — afdrukken staan uit'
        : `${m.afdrukken.gemeten} van ${m.afdrukken.gevraagd} leesbaar`}`);
      uit(`  ${k.ok ? 'GOED' : 'BEVINDING'} — ${k.ok ? 'de reis loopt' : k.bevindingen.join(' | ')}`);
      for (const b of k.bevindingen) bevindingen.push(`[${m.profiel}] ${b}`);
    }
  } catch (e) {
    bevindingen.push(`de opstelling viel om: ${e.message}`);
  } finally {
    server.stop();
  }

  uit('');
  const oordeel = bevindingen.length ? `BEVINDINGEN — ${bevindingen.length}` : 'PASS';
  for (const b of bevindingen) uit(`  · ${b}`);
  uit(`EINDOORDEEL DASHBOARDREIS = ${oordeel}`);

  if (ALS_JSON) {
    console.log(JSON.stringify({
      gemeente: GEMEENTE,
      browser,
      afdrukmap: AFDRUKKEN ? AFDRUKMAP : null,
      helften,
      oordeel,
      bevindingen,
    }, null, 2));
  }
  process.exit(bevindingen.length ? 1 : 0);
}
