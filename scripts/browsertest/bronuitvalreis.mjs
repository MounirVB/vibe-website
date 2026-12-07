#!/usr/bin/env node
/* ============================================================================
   DE BRONUITVALREIS — §64, de dertiende uitbreiding die geen reis was
   ----------------------------------------------------------------------------
     node scripts/browsertest/bronuitvalreis.mjs [--json] [--houd]

   §64 noemt veertien uitbreidingen op de twaalf paginareizen. Vier daarvan
   stonden in het bewijsveld van ACC-04 als NIET gemeten als reis, elk met een
   grond. Dit bestand is gebouwd voor de vierde, want die grond hield niet:
   "bronuitval in de browser" was niet onmeetbaar — er was alleen nooit een
   reis voor gebouwd.

   TWEE VAN DE DRIE ANDERE GRONDEN ZIJN SINDSDIEN VERVALLEN, en dat hoort hier
   te staan omdat deze kop ze eerst als geldig noteerde:

     bedrijventerreinrapportage  VERVALLEN. De grond was juist — er was geen
                                 veld voor een terrein — en hij is weggenomen:
                                 `#bedrijventerrein` staat in het formulier,
                                 `valideer()` neemt het veld aan bij precies
                                 één vastgoedtype, en de lead draagt het met
                                 herkomstklasse DOOR_GEBRUIKER_VERSTREKT plus
                                 het signaal `bedrijventerrein_benoemd`. Wat
                                 ONVERANDERD blijft: de rapportage gaat over de
                                 GEMEENTE (`entiteit: 'gebied'` in
                                 contracten.mjs) en het veld belooft niets
                                 anders — het register waarschuwt zelf dat een
                                 gemeentegetal geen terreingetal is, gemiddeld
                                 een factor elf mis.
     gegevensupload              VERVALLEN. "Geen route neemt een upload aan"
                                 was waar tot commit 625ffb75; sinds die commit
                                 bestaat POST /r/:id/upload (§46) en noemt het
                                 publieke statusantwoord hem zelf in het veld
                                 `documenten`. Het aanleverblok op het
                                 statusscherm bedient hem nu, en de paginareis
                                 meet dat met een echt bestand.
     Authority-product           HOUDT, en nu als meting: de licentiepoort van
                                 die producten kent precies twee
                                 uitgiftestanden, INTERN en GESLOTEN, en geen
                                 publieke; de bestanden gaan naar `uitvoer/` en
                                 railpack.json sluit `uitvoer` uit van het
                                 gepubliceerde artefact. Zie
                                 `browsertest/veertien.mjs`, dat die drie
                                 metingen in zijn eindoordeel meeneemt.

   WAAROM BRONUITVAL GEEN CODE NODIG HAD om te ontstaan, en dat is het punt. Er
   is geen code voor nodig om een bronstoring te maken: `RAPPORT_TIMEOUT_MS`
   bestaat al (scripts/rapport/bronnen.mjs:237) en op `1` haalt geen enkele
   externe bron zijn tijdslimiet. Dat is een ECHTE uitval van PDOK, de 3DBAG en
   PVGIS in één omgevingsvariabele, zonder één endpoint aan te raken en zonder
   één verzoek naar buiten dat iets van die bronnen vraagt.

   ════════════════ WAT DEZE REIS MEET, EN WAAROM JUIST DIT ═════════════════
   De vraag is niet of de keten faalt — dat doet zij, en dat hoort. De vraag is
   WAT DE BEZOEKER TE ZIEN KRIJGT. Bevinding 9 van §66 ging precies daarover:
   een inrichtingsfout van ons werd aan de bezoeker gepresenteerd als een fout
   in ZIJN adres ("Dit adres is niet teruggevonden"). Die omkering is het
   ergste wat een storing kan doen, want zij stuurt de bezoeker weg met de
   overtuiging dat hij hier niets te zoeken heeft.

   DE METING HANGT AAN EEN STRUCTUREEL KENMERK EN NIET AAN EEN TEKST.
   `aanvraag.js` zet op elke melding `data-aard`, met drie waarden:

       adres      een uitspraak over het adres van de bezoeker
       bron       een bronstoring bij een register
       techniek   een storing of inrichtingsfout aan onze kant

   De eis is één regel: bij bronuitval mag `data-aard` NOOIT `adres` zijn. Op
   de tekst meten zou deze reis laten breken op een komma, en zou haar groen
   laten blijven als iemand de tekst van GEEN_TREFFER hergebruikt voor een
   storing.

   ════════════════ TWEE RONDEN, WANT ÉÉN RONDE MEET NIETS ══════════════════
   Een reis die alleen de kapotte wereld bekijkt, kan niet weten of zij iets
   ziet. Daarom draait zij twee keer, op twee eigen servers:

       bron UIT   RAPPORT_TIMEOUT_MS=1   elke bron valt uit
       bron AAN   de normale tijdslimiet  de reis komt verder dan de locatiestap

   Zonder dat verschil is "er stond een technische melding" geen uitspraak: die
   had er ook kunnen staan omdat de pagina stuk is. Dat is dezelfde regel die
   de rest van dit harnas hanteert — meet de KOPPELING, niet de omgeving.

   ════════════════ WAT DEZE REIS NIET DOET ════════════════════════════════
   Zij raakt de werkboom niet: de rapportopslag gaat naar een wegwerpmap buiten
   de repository, want de ontwikkelserver schrijft daar zijn beheersleutel in.
   Zij beëindigt alleen de PID's die zij zelf heeft gestart, nooit op patroon.
   En de ronde met bron AAN doet de verzoeken die een gewone adresvraag doet —
   één naar de PDOK-locatieserver — en niets meer.
   ========================================================================== */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { profielVoor, cdpOpdrachten } from './profielen.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = resolve(HIER, '..', '..');
const { vindBrowser } = await import(join(WORTEL, 'scripts', 'rapport', 'pdf.mjs'));

const argv = process.argv.slice(2);
const ALS_JSON = argv.includes('--json');
const ADRES = (() => {
  const i = argv.indexOf('--adres');
  return i === -1 ? 'Utrechtseweg 310, Arnhem' : argv[i + 1];
})();

const uit = (s = '') => { if (!ALS_JSON) console.log(s); };
const wacht = (ms) => new Promise((r) => { setTimeout(r, ms); });

/* ----------------------------------------------------------------------------
   DE AARDEN DIE `aanvraag.js` KENT
   ----------------------------------------------------------------------------
   Deze drie staan hier als LITERAL en niet uit de pagina gelezen. Zou deze
   reis de lijst uit `aanvraag.js` halen, dan zou een vierde aard die daar
   wordt bijgezet hier automatisch geldig zijn — en dan meet de poort zijn
   eigen gemeten object. Komt er een aard bij, dan hoort deze lijst een
   bewuste wijziging te zijn.
-------------------------------------------------------------------------- */
export const AARD = Object.freeze({
  ADRES: 'adres',
  BRON: 'bron',
  TECHNIEK: 'techniek',
});

/**
 * Het oordeel over één gemeten melding.
 *
 * STAAT APART EN IS PUUR, zodat de regel te toetsen is zonder browser en
 * zonder server. `scripts/browsertest/test/bronuitval.test.mjs` draait hem op
 * de zes gevallen die kunnen voorkomen.
 *
 * @param {{aard: string|null, tekst: string|null}} melding
 * @returns {{ok: boolean, omkering: boolean, waarom: string}}
 *   `omkering` is het ene geval dat erger is dan een storing: een storing die
 *   als een uitspraak over het adres van de bezoeker wordt gebracht.
 */
export function keurBronmelding(melding) {
  const aard = melding?.aard ?? null;
  const tekst = String(melding?.tekst ?? '').trim();
  if (!tekst) {
    return {
      ok: false,
      omkering: false,
      waarom: 'er staat GEEN melding bij een uitgevallen bron; de bezoeker krijgt een '
        + 'stille pagina en weet niet of hij moet wachten of iets anders moet invullen',
    };
  }
  if (aard === AARD.ADRES) {
    return {
      ok: false,
      omkering: true,
      waarom: 'DE OMKERING: de pagina doet bij een uitgevallen bron een uitspraak over het '
        + `ADRES van de bezoeker ("${tekst.slice(0, 80)}"). Een storing van ons wordt dan een `
        + 'fout van hem, en die stuurt hem weg',
    };
  }
  if (aard !== AARD.BRON && aard !== AARD.TECHNIEK) {
    return {
      ok: false,
      omkering: false,
      waarom: `de melding draagt aard '${aard === null ? 'GEEN' : aard}'; bij een bronstoring `
        + `horen dat '${AARD.BRON}' of '${AARD.TECHNIEK}' te zijn, zodat uit het antwoord zelf `
        + 'blijkt van wie het probleem is',
    };
  }
  /* EN ZIJ MOET HET ZEGGEN. Een technische aard in een attribuut is voor een
     bezoeker onzichtbaar; de TEKST moet hem vertellen dat het niet aan zijn
     adres ligt. Dit is de enige plek waar op tekst wordt gemeten, en op één
     woordgroep die in alle vier de storingsteksten van `aanvraag.js` staat. */
  const zegtHetZelf = /zegt niets over (uw|het) adres/i.test(tekst);
  return {
    ok: zegtHetZelf,
    omkering: false,
    waarom: zegtHetZelf
      ? `de melding is van aard '${aard}' en zegt zelf dat het niets over het adres zegt`
      : `de melding is van aard '${aard}' maar zegt de bezoeker niet dat dit niets over zijn `
        + `adres zegt ("${tekst.slice(0, 80)}")`,
  };
}

/* ============================================================ de opstelling */
function startServer({ timeoutMs }) {
  const opslag = mkdtempSync(join(tmpdir(), 'vibe-bronuitval-opslag-'));
  const kind = spawn('node', [join(WORTEL, 'scripts', 'dev-server.mjs'), '--poort', '0'], {
    cwd: WORTEL,
    env: {
      ...process.env,
      /* BUITEN DE WERKBOOM. De ontwikkelserver schrijft hier zijn
         beheersleutel in; een `git add -A` heeft die eerder al een keer
         meegenomen. */
      RAPPORT_OPSLAG: opslag,
      MAIL_MODUS: 'test',
      CRM_MODUS: 'test',
      RAPPORT_MAX_PER_IP: '200',
      RAPPORT_MAX_PER_EMAIL: '200',
      ...(timeoutMs === null ? {} : { RAPPORT_TIMEOUT_MS: String(timeoutMs) }),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let tekst = '';
  kind.stdout.on('data', (d) => { tekst += d.toString(); });
  kind.stderr.on('data', (d) => { tekst += d.toString(); });
  return {
    kind,
    opslag,
    uitvoer: () => tekst,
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
  const werkmap = mkdtempSync(join(tmpdir(), 'vibe-bronuitval-chrome-'));
  const profiel = join(werkmap, 'profiel');
  const kind = spawn(browser, [
    '--headless', '--disable-gpu', '--no-sandbox', '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars',
    '--disable-component-update', '--remote-debugging-port=0',
    `--user-data-dir=${profiel}`, 'about:blank',
  ], { stdio: 'ignore' });

  const padBestand = join(profiel, 'DevToolsActivePort');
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

/* ------------------------------------------------------------------ de ronde */
async function ronde({ naam, timeoutMs, browser, profiel }) {
  const server = startServer({ timeoutMs });
  let bro = null;
  try {
    const poort = await server.poort();
    const basis = `http://127.0.0.1:${poort}`;
    bro = await startBrowser(browser);
    const { targetId } = await bro.stuur('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await bro.stuur('Target.attachToTarget', { targetId, flatten: true });
    const s = (m, p) => bro.stuur(m, p, sessionId);
    await s('Page.enable');
    await s('Runtime.enable');
    /* HET PROFIEL UIT `profielen.mjs`, EN VÓÓR DE EERSTE NAVIGATIE. Hier stond
       één vaste viewport van 1440 bij 1000 — een reis die alleen het bureaublad
       meet, terwijl §64 elke reis op desktop EN mobiel vraagt. De mobiele helft
       kreeg daarmee nooit een meting, en een storingsmelding die op een
       telefoon buiten beeld valt is een storing die de bezoeker niet ziet. */
    for (const [methode, params] of cdpOpdrachten(profiel)) await s(methode, params);

    const draai = async (expr) => {
      const r = await s('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || 'fout in de pagina');
      return r.result?.value;
    };

    await s('Page.navigate', { url: `${basis}/aanvraag/` });
    const tot = Date.now() + 30000;
    for (;;) {
      if (await draai('document.readyState === "complete" && !!document.querySelector("#zoek")') === true) break;
      if (Date.now() > tot) throw new Error('de aanvraagpagina laadde niet');
      await wacht(200);
    }

    /* DE REIS START ALLEEN ALS DE PAGINA HAAR CONFIGURATIE HEEFT. Staat de
       zoekknop dicht omdat de API-origin niet is ingericht, dan meet deze reis
       de inrichting en niet de bronuitval; dat hoort in de uitkomst te staan. */
    const knopDicht = await draai('!!document.querySelector("#zoek").disabled');

    await draai(`(() => { const i = document.querySelector('#adres'); i.value = ${JSON.stringify(ADRES)};
      i.dispatchEvent(new Event('input', {bubbles:true})); return true; })()`);
    await draai('document.querySelector("#zoek").click(); true');

    /* WACHTEN OP EEN ANTWOORD, en niet op een melding. Bij bron AAN komt er
       geen melding maar een stapovergang; wie alleen op de melding wacht, loopt
       daar zijn tijdslimiet in en noemt dat een uitkomst. */
    const totAntwoord = Date.now() + 60000;
    for (;;) {
      const klaar = await draai(
        '(() => { const m = document.querySelector("#locatie-melding");'
        + ' const melding = m && (m.textContent || "").trim() !== "";'
        + ' const verder = !!document.querySelector(\'.aa-stap[data-stap="object"].is-nu\')'
        + ' || !!document.querySelector(\'.aa-stap[data-stap="kandidaten"].is-nu\');'
        + ' return melding || verder; })()',
      );
      if (klaar === true) break;
      if (Date.now() > totAntwoord) break;
      await wacht(250);
    }
    await wacht(400);

    const gemeten = await draai(
      '(() => { const m = document.querySelector("#locatie-melding");'
      + ' return { tekst: m ? (m.textContent || "").trim() : null,'
      + ' aard: m ? m.getAttribute("data-aard") : null,'
      + ' klassen: m ? m.className : null,'
      + ' opObject: !!document.querySelector(\'.aa-stap[data-stap="object"].is-nu\'),'
      + ' opKandidaten: !!document.querySelector(\'.aa-stap[data-stap="kandidaten"].is-nu\') }; })()',
    );

    return { naam, timeoutMs, profiel: profiel.naam, basis, knopDicht, ...gemeten, fout: null };
  } catch (e) {
    return {
      naam, timeoutMs, profiel: profiel.naam, fout: e.message,
      tekst: null, aard: null, opObject: false, opKandidaten: false,
    };
  } finally {
    bro?.stop();
    server.stop();
    await wacht(200);
  }
}

/* ============================================================================
   UITVOER — ALLEEN ALS DIT BESTAND ZELF WORDT GEDRAAID
   ----------------------------------------------------------------------------
   GEMETEN VAL, en zij was de mijne. Zonder deze grendel liep dit hele blok bij
   het IMPORTEREN van de module. `scripts/browsertest/test/bronuitval.test.mjs`
   importeert `keurBronmelding()` en startte daarmee twee servers en twee
   browsers; de `process.exit(0)` onderaan sloot de testrunner af vóór de
   eerste toets, en `node --test` meldde "tests 1 · pass 1". Acht toetsen die
   nooit hebben gedraaid, als groene uitslag.

   Dat is dezelfde vorm als de exit-0-val uit de meetvallen van deze
   repository: een poort die afsluit voordat zij meet, meldt succes.
   ========================================================================== */
if (import.meta.url !== `file://${process.argv[1]}`) {
  /* Als module geïmporteerd: alleen de exports, geen opstelling. */
} else {
const browser = vindBrowser();
uit('='.repeat(96));
uit('DE BRONUITVALREIS — §64, bronuitval in de browser');
uit('='.repeat(96));
uit('');

if (!browser) {
  uit('NIET GEMETEN — geen Chrome, Chromium of Edge op deze machine.');
  uit('              Zet CHROME_PAD naar het uitvoerbare bestand.');
  uit('');
  uit('EINDOORDEEL BRONUITVALREIS = NIET GEMETEN — geen browser');
  process.exit(0);
}
uit(`browser   ${browser}`);
uit(`adres     ${ADRES}`);
uit('');

/* BEIDE HELFTEN, want §64 vraagt elke reis op desktop EN mobiel. Het profiel
   komt uit `profielen.mjs` en daarmee uit het MOBIEL-profiel van
   scripts/seo/lib/echte-browser.mjs: viewport, pixelratio, aanraakscherm én
   User-Agent via CDP-emulatie. Een meegegeven User-Agent alleen is de meetfout
   die in dit onderzoek drie keer de verkeerde kant op heeft gewezen.

   BRON UIT EERST, binnen elke helft. Die ronde doet GEEN enkel geslaagd
   verzoek naar buiten — elke aanroep valt op zijn tijdslimiet van 1 ms — en is
   dus de goedkoopste voor de registers van derden. Over beide helften samen
   doet deze reis twee gewone adresvragen aan de PDOK-locatieserver en niets
   meer. */
const HELFTEN = [profielVoor({ mobiel: false }), profielVoor({ mobiel: true })];
const bevindingen = [];
const alleRonden = [];

for (const profiel of HELFTEN) {
  const metUitval = await ronde({ naam: 'bron UIT', timeoutMs: 1, browser, profiel });
  const metBron = await ronde({ naam: 'bron AAN', timeoutMs: null, browser, profiel });
  alleRonden.push(metUitval, metBron);

  for (const r of [metUitval, metBron]) {
    uit('-'.repeat(96));
    uit(`RONDE ${r.naam} · ${r.profiel}`
      + `${r.timeoutMs === null ? '  (normale tijdslimiet)' : `  (RAPPORT_TIMEOUT_MS=${r.timeoutMs})`}`);
    if (r.fout) { uit(`  de ronde viel om: ${r.fout}`); continue; }
    uit(`  zoekknop dicht:   ${r.knopDicht}`);
    uit(`  melding aard:     ${r.aard === null ? 'GEEN' : r.aard}`);
    uit(`  melding tekst:    ${r.tekst ? `${r.tekst.slice(0, 110)}${r.tekst.length > 110 ? '…' : ''}` : 'GEEN'}`);
    uit(`  stap object:      ${r.opObject}   kandidaten: ${r.opKandidaten}`);
  }
  uit('');

  /* ------------------------------------------------------------ het oordeel
     PER HELFT, en elke bevinding draagt de helft waarin zij valt. Een
     bevinding zonder helft laat niet zien of de mobiele weg het probleem is. */
  const waar = ` [${profiel.naam}]`;
  if (metUitval.fout) {
    bevindingen.push(`de ronde met bron UIT viel om${waar}: ${metUitval.fout}`);
  } else if (metUitval.knopDicht) {
    /* Dit is GEEN bevinding over bronuitval: de pagina kon niet starten omdat
       haar API-origin hier niet is ingericht. Dat hoort als zodanig te staan en
       niet als een geslaagde of gefaalde bronmeting. */
    bevindingen.push(`de zoekknop stond dicht${waar}; deze ronde meet de inrichting van de `
      + 'API-origin en niet de bronuitval');
  } else {
    const k = keurBronmelding(metUitval);
    uit(`BRON UIT  ${k.ok ? 'GOED' : 'BEVINDING'}${waar} — ${k.waarom}`);
    if (!k.ok) bevindingen.push(`bij bronuitval${waar}: ${k.waarom}`);
    /* EN DE REIS MAG NIET DOORLOPEN. Een pagina die bij een uitgevallen
       Basisregistratie tóch naar de objectstap gaat, draagt een adres dat
       nergens is bevestigd. */
    if (metUitval.opObject || metUitval.opKandidaten) {
      bevindingen.push(`bij bronuitval${waar} gaat de reis tóch verder dan de locatiestap; dan `
        + 'reist er een adres mee dat geen register heeft bevestigd');
    }
  }

  if (metBron.fout) {
    bevindingen.push(`de ronde met bron AAN viel om${waar}: ${metBron.fout}`);
  } else if (metBron.knopDicht) {
    bevindingen.push(`de zoekknop stond dicht in de ronde met bron AAN${waar}`);
  } else {
    /* ═══ DE KOPPELING ═══ Zonder deze controle is de ronde hierboven geen
       meting: een technische melding bij bronuitval zegt niets als de pagina
       diezelfde melding ook geeft als alles werkt. */
    const verder = metBron.opObject || metBron.opKandidaten;
    uit(`BRON AAN  ${verder ? 'GOED' : 'BEVINDING'}${waar} — de reis komt ${verder ? 'wél' : 'NIET'} verder dan de locatiestap`);
    if (!verder) {
      bevindingen.push(`met werkende bronnen komt de reis ook niet verder dan de locatiestap${waar}; `
        + `dan meet de ronde met bron UIT niets (melding: ${metBron.tekst || 'geen'})`);
    }
    if (metBron.aard === AARD.ADRES) {
      /* Een echte GEEN-treffer op dit adres is geen bevinding over bronuitval,
         maar wel een signaal dat de controleronde het verkeerde adres gebruikt. */
      bevindingen.push(`met werkende bronnen geeft dit adres een uitspraak van aard 'adres'${waar}; `
        + 'kies een adres dat de registers kennen, anders vergelijkt deze reis twee weigeringen');
    }
  }
  uit('');
}

const oordeel = bevindingen.length
  ? `BEVINDINGEN — ${bevindingen.length}`
  : 'PASS — op beide helften levert een uitgevallen bron een melding van onze kant, en met '
    + 'werkende bronnen loopt dezelfde reis door';
for (const b of bevindingen) uit(`  · ${b}`);
uit(`EINDOORDEEL BRONUITVALREIS = ${oordeel}`);

if (ALS_JSON) {
  console.log(JSON.stringify({
    adres: ADRES,
    browser,
    helften: HELFTEN.map((p) => p.naam),
    ronden: alleRonden,
    oordeel,
    bevindingen,
  }, null, 2));
}

process.exit(argv.includes('--streng') && bevindingen.length ? 1 : 0);
}
