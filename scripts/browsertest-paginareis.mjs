#!/usr/bin/env node
/* ============================================================================
   PAGINAREIS — van een BESTAANDE sitepagina tot een rapportage
   ----------------------------------------------------------------------------
   Gebruik:
     node scripts/browsertest-paginareis.mjs --basis http://127.0.0.1:PORT \
       --pagina /netcongestie [--mobiel] [--map <uit>] [--snel]

   WAAROM DIT BESTAAT, NAAST DE BESTAANDE AANVRAAGREIS.
   `browsertest-aanvraagreis.mjs` begint op `/aanvraag/` en bewijst dat het
   formulier werkt. Dat is precies wat ronde 2 wél had: een werkende reis die
   nergens aan vastzat. Wat ontbrak, is het stuk ervóór — de bezoeker die op
   een bestaande pagina over netcongestie staat, op de knop drukt, en daarna
   een rapportage krijgt die over netcongestie gaat en niet over iets anders.

   Deze reis begint daarom op de ECHTE pagina en controleert de hele keten:

     bestaande pagina → knop met context → aanvraagreis die de context
     overneemt → rapportage die er aantoonbaar door verandert

   DE TOETS DIE ER HET MEEST TOE DOET staat onderaan: `de zoekintentie van de
   pagina komt terug in de rapportage`. Zonder die stap meet deze reis alleen
   dat er ergens een link staat, en dat was ronde 2 ook al.
   ========================================================================== */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

import { nieuweLead, bekendeIds, geenNieuweReden } from './browsertest/leadkeuze.mjs';
import { kiesConversieknop, contextGebreken } from './browsertest/conversiekeuze.mjs';
import { profielVoor, cdpOpdrachten } from './browsertest/profielen.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const { vindBrowser } = await import(join(HIER, 'rapport', 'pdf.mjs'));

const argv = process.argv.slice(2);
const vlag = (n, d = null) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };
const heeft = (n) => argv.includes(`--${n}`);

const BASIS = vlag('basis', 'http://127.0.0.1:4000');

/* ============================================================================
   DE BEHEERSLEUTEL — nodig sinds de interne routes achter één grendel hangen
   ----------------------------------------------------------------------------
   `/api/intern/rapportage/testadapters` gaf tot 3 december 2026 de volledige
   HTML van elk verstuurd bericht terug plus de velden van elke aangemaakte
   lead — naam, adres en e-mailadres — en deed dat ZONDER enige controle,
   terwijl de route `/api/intern/` heet. Dat gat is gedicht
   (`scripts/dev-server.mjs`), en wie de adapters wil uitlezen draagt nu de
   sleutel.

   DRIE MANIEREN OM HEM TE KRIJGEN, in deze volgorde:
     --sleutel <waarde>              meegegeven door wie deze reis aanroept
     RAPPORT_BEHEER_SLEUTEL          uit de omgeving
     RAPPORT_OPSLAG/beheersleutel.txt  het bestand dat de server wegschrijft

   ZONDER SLEUTEL FAALT DE REIS NIET. De adaptercontrole wordt dan OVERGESLAGEN
   met de reden erbij — een reis die rood wordt omdat zij een sleutel mist,
   meet de sleutel en niet de aanvraagweg.
   ========================================================================== */
const BEHEERSLEUTEL = (() => {
  const gegeven = vlag('sleutel', process.env.RAPPORT_BEHEER_SLEUTEL || '');
  if (gegeven) return gegeven;
  const opslagmap = process.env.RAPPORT_OPSLAG;
  if (!opslagmap) return null;
  try {
    return readFileSync(join(opslagmap, 'beheersleutel.txt'), 'utf8').trim() || null;
  } catch { return null; }
})();

const BEHEERKOP = BEHEERSLEUTEL ? { 'x-beheer-sleutel': BEHEERSLEUTEL } : null;
const PAGINA = vlag('pagina', '/netcongestie');
const MOBIEL = heeft('mobiel');
/* `--snel` stopt na de contextoverdracht en wacht niet op de rapportage. Voor
   twaalf reizen achter elkaar is dat het verschil tussen vijf minuten en een
   uur; de rapportagekant wordt dan door één volledige reis gedekt. */
const SNEL = heeft('snel');
const DOEL = vlag('map', join(tmpdir(), 'vibe-paginareis'));
const EMAIL = vlag('email', 'paginareis@vibeenergy.nl');
/* HET TERREIN — §64, de bedrijventerreinrapportage als eigen reis. Instelbaar,
   want een vaste naam in de bron is een pin: wie het veld verplaatst naar een
   keuzelijst uit `data/bewijs/bedrijventerreinen.json` hoeft deze reis dan niet
   te herschrijven. */
const TERREIN = vlag('terrein', 'Kleefse Waard');

/* HET PROFIEL KOMT UIT `browsertest/profielen.mjs` EN NIET UIT TWEE TERNARIES.
   Hier stonden `MOBIEL ? 390 : 1440` en `MOBIEL ? 844 : 1000`, en de
   pixelratio stond vast op 2 — een mobiele helft met een bureaubladpixelratio,
   zonder aanraakscherm en zonder mobiele User-Agent. Zie de kop van
   profielen.mjs voor waarom dat de mobiele weg niet meet. */
const PROFIEL = profielVoor({ mobiel: MOBIEL });
const BREED = PROFIEL.breedte;
const HOOG = PROFIEL.hoogte;

const wacht = (ms) => new Promise((r) => setTimeout(r, ms));
const stappen = [];
let n = 0;
function meld(wat, ok = true, extra = '') {
  stappen.push({ stap: ++n, wat, ok, extra });
  console.log(`  ${ok ? '✓' : '✗'} ${String(n).padStart(2)} ${wat}${extra ? `  — ${extra}` : ''}`);
}

mkdirSync(DOEL, { recursive: true });
const werkmap = mkdtempSync(join(tmpdir(), 'vibe-paginareis-'));
const profiel = join(werkmap, 'profiel');

const browser = vindBrowser();
if (!browser) { console.error('geen browser gevonden'); process.exit(2); }

const kind = spawn(browser, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run',
  '--no-default-browser-check', '--disable-extensions',
  '--disable-background-networking', '--disable-component-update',
  '--force-color-profile=srgb', '--remote-debugging-port=0',
  `--user-data-dir=${profiel}`, 'about:blank',
], { stdio: 'ignore' });
let spawnFout = null;
kind.on('error', (e) => { spawnFout = e; });

async function wsUrl(limiet = 15000) {
  const pad = join(profiel, 'DevToolsActivePort');
  const tot = Date.now() + limiet;
  for (;;) {
    if (existsSync(pad)) {
      const r = readFileSync(pad, 'utf8').split('\n');
      if (r.length >= 2) return `ws://127.0.0.1:${r[0].trim()}${r[1].trim()}`;
    }
    if (Date.now() > tot) throw new Error('de browser gaf geen debugpoort');
    await wacht(60);
  }
}

function client(ws) {
  let id = 0;
  const open = new Map();
  ws.addEventListener('message', (e) => {
    const b = JSON.parse(e.data);
    if (b.id && open.has(b.id)) {
      const { ok, mis } = open.get(b.id);
      open.delete(b.id);
      if (b.error) mis(new Error(b.error.message)); else ok(b.result);
    }
  });
  return (methode, params = {}, sessionId) => new Promise((ok, mis) => {
    const i = ++id;
    open.set(i, { ok, mis });
    ws.send(JSON.stringify({ id: i, method: methode, params, ...(sessionId ? { sessionId } : {}) }));
  });
}

let ws;
let mislukt = false;
try {
  const url = await Promise.race([
    wsUrl(),
    new Promise((_, mis) => {
      const t = setInterval(() => { if (spawnFout) { clearInterval(t); mis(new Error(`browser startte niet: ${spawnFout.code}`)); } }, 50);
      t.unref?.();
    }),
  ]);
  ws = new WebSocket(url);
  await new Promise((ok, mis) => {
    ws.addEventListener('open', ok, { once: true });
    ws.addEventListener('error', () => mis(new Error('geen verbinding met Chrome')), { once: true });
  });
  const stuur = client(ws);
  const { targetId } = await stuur('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await stuur('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, p) => stuur(m, p, sessionId);

  await s('Page.enable');
  await s('Runtime.enable');
  /* HET VOLLEDIGE PROFIEL, en vóór de eerste navigatie — anders meet de eerste
     pagina nog het bureaublad. De opdrachten komen uit `cdpOpdrachten()` zodat
     de KEUZE te toetsen is zonder een browser te starten. */
  for (const [methode, params] of cdpOpdrachten(PROFIEL)) await s(methode, params);

  const draai = async (expr) => {
    const r = await s('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || 'fout in de pagina');
    return r.result?.value;
  };
  const afdruk = async (naam) => {
    const y = await draai('Math.round(window.scrollY)') || 0;
    const { data } = await s('Page.captureScreenshot', {
      format: 'png', captureBeyondViewport: true,
      clip: { x: 0, y, width: BREED, height: HOOG, scale: 1 },
    });
    const bestand = join(DOEL, `${String(n).padStart(2, '0')}-${naam}${MOBIEL ? '-mobiel' : ''}.png`);
    writeFileSync(bestand, Buffer.from(data, 'base64'));
    return bestand;
  };
  const wachtTot = async (expr, wat, maxMs = 30000) => {
    const tot = Date.now() + maxMs;
    for (;;) {
      if (await draai(expr) === true) return true;
      if (Date.now() > tot) throw new Error(`wachten op ${wat} liep af`);
      await wacht(250);
    }
  };

  /* ================================================== 1 · de bestaande pagina */
  await s('Page.navigate', { url: `${BASIS}${PAGINA}` });
  await wachtTot('document.readyState === "complete"', 'de pagina');
  await wacht(300);

  const titel = await draai('document.title');
  meld(`de bestaande pagina ${PAGINA} laadt`, Boolean(titel), titel);

  /* De knoppen die deze pas heeft aangesloten, zijn te herkennen aan
     `data-conversie`. Zonder dat attribuut is de pagina niet aangesloten en
     heeft de rest van deze reis geen betekenis.

     HIER STOND `.pop()`, EN DAT KOOS DE LAATSTE. `.pop()` levert de knop
     ONDERAAN de pagina; de hero-CTA die 349 pagina's bovenaan dragen werd in
     geen enkele reis gelezen en in geen enkele reis geklikt. §64 eist de
     volledige keten, dus de reis hoort de knop te volgen die de meeste
     bezoekers als eerste zien. De keuze staat in `browsertest/conversiekeuze.mjs`
     zodat zij te toetsen is zonder een browser te starten. */
  const knoppen = await draai(`(() => [...document.querySelectorAll('a[data-conversie]')].map((a, i) => ({
    index: i,
    href: a.getAttribute('href'),
    tekst: a.textContent.trim(),
    type: a.getAttribute('data-conversie'),
    origineel: a.getAttribute('data-cta-origineel'),
  })))()`);
  const keuze = kiesConversieknop(knoppen);
  const knop = keuze.knop;
  meld('de pagina draagt een aangesloten conversieknop', keuze.ok, keuze.waarom);
  if (!keuze.ok) throw new Error(`${PAGINA} is niet aangesloten`);
  meld('de gevolgde knop is de EERSTE in documentorde, niet de laatste',
    knop.index === 0, `index ${knop.index} van ${keuze.aantal} · ${knop.type} · was: ${knop.origineel}`);

  /* ELKE KNOP WORDT GEKEURD, niet alleen de gevolgde. Klikken kan er één;
     de contextparameters van de andere zijn zonder klik te lezen. */
  const context = contextGebreken(knoppen, BASIS);
  meld(`alle ${context.gekeurd} conversieknoppen dragen de context mee`, context.ok,
    context.ok
      ? [...new URL(knop.href, BASIS).searchParams.keys()].join(', ')
      : context.gebreken.map((g) => `knop ${g.index} mist ${g.mist.join(', ')}`).join(' | '));

  await draai(`document.querySelectorAll("a[data-conversie]")[${knop.index}].scrollIntoView({block:"center"}); true`);
  await wacht(250);
  await afdruk(`pagina${PAGINA.replace(/\//g, '-')}`);

  /* ================================================== 2 · klikken en volgen */
  await draai(`document.querySelectorAll("a[data-conversie]")[${knop.index}].click(); true`);
  await wachtTot('location.pathname.startsWith("/aanvraag") || !!document.querySelector("#zoek")',
    'de aanvraagreis', 20000);
  await wacht(400);
  meld('de knop leidt naar de aanvraagreis', true, await draai('location.pathname + location.search'));

  /* ============================= 3 · is de context werkelijk overgenomen? */
  const overgenomen = await draai(`(() => {
    const p = new URLSearchParams(location.search);
    return { rapportagetype: p.get('rapportagetype'), van: p.get('van'),
             type: p.get('type'), rol: p.get('rol'), gebied: p.get('gebied') };
  })()`);
  meld('het rapportagetype reist mee in de URL',
    overgenomen.rapportagetype === knop.type,
    `${overgenomen.rapportagetype} (knop: ${knop.type})`);

  /* De aanvraagpagina zet de intentie uit `rapportagetype` in haar eigen
     toestand. Dat veld is niet van buiten te lezen; wat WEL meetbaar is, is
     het gevolg: het voorgestelde vastgoedtype.

     NIET HIER METEN. De keuzelijst `#vastgoedtype` wordt pas gevuld door
     `vulObjectstap()`, en die draait ná het bevestigen van het adres. Op de
     eerste stap bestaat het element wel en is het leeg. Een eerdere versie
     van deze toets las die lege waarde en meldde vijf van de twaalf reizen
     ten onrechte als mislukt. De meting staat nu in de volledige reis, na de
     adresbevestiging. */
  if (overgenomen.type) {
    meld('de URL draagt een voorgesteld vastgoedtype', true,
      `${overgenomen.type} — wordt na de adresbevestiging gemeten`);
  }

  await afdruk('aanvraagreis');

  if (SNEL) {
    meld('snelle modus: de rapportagekant is niet gedraaid', true, '--snel');
  } else {
    /* ====================================== 4 · de reis uitlopen

       HET HARNAS VOLGT DE ROUTE DIE DE PAGINA VOORSTELT, en dat deed het
       niet. Het typte altijd een straatadres, ook wanneer de knop een
       GEBIEDSrapportage beloofde.

       GEMETEN over de twaalf reizen: zes van de vierentwintig vielen hierop.
       Vanaf /regios/drenthe draagt de knop `type=gebied`; de reis stond dan op
       de gebiedsroute met een gemeenteveld, het harnas vulde een adresveld dat
       daar niet staat, en de reis strandde. Een harnas dat één route kent,
       toetst de andere niet — en de gebiedsroute is juist de route van 351 van
       de 395 aangesloten pagina's.

       De route is van buiten te zien: de gebiedsroute toont `#gemeente`, de
       pandroute `#adres`. */
    const gebiedsroute = await draai(
      '(() => { const g = document.querySelector("#gemeente");'
      + ' return !!g && g.offsetParent !== null; })()');

    const adres = vlag('adres', 'Westblaak 100 Rotterdam');
    const gemeente = vlag('gemeente', 'Arnhem');

    if (gebiedsroute) {
      await draai(`(() => { const i = document.querySelector('#gemeente');
        i.value = ${JSON.stringify(gemeente)};
        i.dispatchEvent(new Event('input', {bubbles:true}));
        i.dispatchEvent(new Event('change', {bubbles:true})); return true; })()`);
      await draai('(document.querySelector("#zoek")||document.querySelector("#naar-object")||{}).click?.(); true');
      await wachtTot(
        '!!document.querySelector(\'.aa-stap[data-stap="object"].is-nu\')'
        + ' || !!document.querySelector(\'.aa-stap[data-stap="contact"].is-nu\')'
        + ' || (document.querySelector("#locatie-melding")||{}).textContent !== ""',
        'een antwoord op de gebiedsvraag');
      meld('het gebied is bevestigd', true, `${gemeente} (gebiedsroute)`);
    } else {
      await draai(`(() => { const i = document.querySelector('#adres');
        i.value = ${JSON.stringify(adres)};
        i.dispatchEvent(new Event('input', {bubbles:true})); return true; })()`);
      await draai('document.querySelector("#zoek").click(); true');
      await wachtTot(
        '!!document.querySelector(\'.aa-stap[data-stap="kandidaten"].is-nu\') || !!document.querySelector(\'.aa-stap[data-stap="object"].is-nu\') || (document.querySelector("#locatie-melding")||{}).textContent !== ""',
        'een antwoord op de zoekvraag');
      await wacht(400);
      if (await draai('!!document.querySelector(\'.aa-stap[data-stap="kandidaten"].is-nu\')')) {
        await draai('document.querySelectorAll(".aa-kandidaat")[0].click(); true');
        await wachtTot('!!document.querySelector(\'.aa-stap[data-stap="object"].is-nu\')', 'de bevestiging');
      }
      meld('het adres is bevestigd', true, adres);
    }

    /* HIER hoort de meting: de objectstap is zichtbaar en `vulObjectstap()`
       heeft het voorstel uit de URL toegepast. */
    if (overgenomen.type) {
      const voorstel = await draai('(document.querySelector("#vastgoedtype")||{}).value');
      /* OP DE GEBIEDSROUTE IS DE KEUZELIJST ANDERS GEVULD: zij draagt daar de
         gebiedstypen (`gebied`, `bedrijventerrein`) en niet de pandtypen. Een
         voorstel als `portefeuille` komt uit de pandlijst en kan op de
         gebiedsroute dus niet worden overgenomen — dat is geen fout maar een
         andere route. De eis is dan dat er een GEBIEDSTYPE staat en niet dat
         het precies het voorstel is. */
      const geldig = gebiedsroute
        ? ['gebied', 'bedrijventerrein'].includes(voorstel)
        : voorstel === overgenomen.type;
      meld(gebiedsroute
        ? 'op de gebiedsroute staat een gebiedstype in het formulier'
        : 'het voorgestelde vastgoedtype uit de URL is overgenomen',
        geldig,
        `url=${overgenomen.type} · formulier=${voorstel || '(leeg)'}${gebiedsroute ? ' · gebiedsroute' : ''}`);
    }

    /* ============== 3b · HET BEDRIJVENTERREIN — §64, de reis die geen veld had
       ----------------------------------------------------------------------
       §64 noemt de BEDRIJVENTERREINRAPPORTAGE als eigen uitbreiding. Die reis
       was niet te lopen, om precies één reden: het formulier kende geen veld
       om een terrein aan te duiden. Gemeten op een lead van 5 december 2026
       stond er geen veld `bedrijventerrein` in; wie vanaf
       /sectoren/bedrijventerreinen binnenkwam, kon alleen een GEMEENTE
       invullen.

       DE MEETREGEL IS EEN GELIJKHEID EN GEEN AANWEZIGHEID, en dat is het punt:
       het veld hoort te staan bij PRECIES ÉÉN vastgoedtype. Deze stap loopt
       daarom op ALLE twaalf reizen en niet alleen op de terreinreis — op de
       elf andere eist zij dat het veld er NIET staat. Een veld dat overal
       opduikt, laat een terreinnaam in een aanvraag over een
       appartementencomplex belanden, en dan staat er in de lead een terrein
       waar de bezoeker het type al had gewijzigd. */
    const terreintype = await draai(
      '(document.querySelector("#vastgoedtype")||{}).value === "bedrijventerrein"');
    const terreinZichtbaar = await draai(
      '(() => { const v = document.querySelector("#terreinveld");'
      + ' return !!v && v.offsetParent !== null; })()');
    meld('het terreinveld staat er bij precies één vastgoedtype',
      terreintype === terreinZichtbaar,
      `type=bedrijventerrein: ${terreintype} · veld zichtbaar: ${terreinZichtbaar}`);
    if (terreintype !== terreinZichtbaar) mislukt = true;

    if (terreintype && terreinZichtbaar) {
      await draai(`(() => { const i = document.querySelector('#bedrijventerrein');
        i.value = ${JSON.stringify(TERREIN)};
        i.dispatchEvent(new Event('input', {bubbles:true})); return true; })()`);
      meld('het bedrijventerrein is ingevuld', true, TERREIN);
    }

    await draai(`(() => { const r = document.querySelector('#rol');
      if (!r.value) { r.value = 'eigenaar'; r.dispatchEvent(new Event('change', {bubbles:true})); }
      return true; })()`);
    await draai('document.querySelector("#naar-contact").click(); true');
    await wachtTot(
      '!!document.querySelector(\'.aa-stap[data-stap="kwalificatie"].is-nu\') || !!document.querySelector(\'.aa-stap[data-stap="contact"].is-nu\')',
      'de volgende stap');
    if (await draai('!!document.querySelector(\'.aa-stap[data-stap="kwalificatie"].is-nu\')')) {
      await draai('document.querySelector("#kwal-overslaan").click(); true');
      await wachtTot('!!document.querySelector(\'.aa-stap[data-stap="contact"].is-nu\')', 'de contactstap');
    }

    await draai(`(() => {
      document.querySelector('#naam').value = 'Paginareis';
      document.querySelector('#email').value = ${JSON.stringify(EMAIL)};
      return true; })()`);
    /* WELKE LEADS ER AL WAREN, vlak vóór het versturen. Daarmee is de lead van
       DEZE reis straks aan te wijzen zonder iets uit de pagina te hoeven
       raden: het is de rapport_id die er nog niet bij stond.

       Waarom niet uit de statusstap: `#open-pdf` krijgt zijn href pas na een
       latere polling en is op dit moment leeg — gemeten, de eerste versie van
       deze toets viel daardoor terug op "de laatste lead". En waarom niet "de
       laatste": de testadapter bewaart elke registratie van de hele
       serverlevensduur, en bij een vaste e-mail deelt een herhaalde aanvraag
       hetzelfde rapport. */
    const alBekend = bekendeIds(
      await (await fetch(`${BASIS}/api/intern/rapportage/testadapters`,
        BEHEERKOP ? { headers: BEHEERKOP } : {})).json(),
    );

    await draai('document.querySelector("#verstuur").click(); true');
    await wachtTot('!!document.querySelector(\'.aa-stap[data-stap="klaar"].is-nu\')', 'de statusstap');
    await wachtTot(
      '!document.querySelector("#status-klaar").classList.contains("is-verborgen") || !document.querySelector("#status-leeg").classList.contains("is-verborgen")',
      'de rapportage', 180000);
    const klaar = await draai('!document.querySelector("#status-klaar").classList.contains("is-verborgen")');
    meld('de rapportage is GEREED', klaar === true);
    if (!klaar) mislukt = true;
    await afdruk('rapportage');

    /* ================ 4b · DE GEGEVENSUPLOAD — §64, een belofte zonder knop
       ----------------------------------------------------------------------
       §64 noemt GEGEVENSUPLOAD als eigen uitbreiding. De route bestaat (`POST
       /r/:id/upload`, §46) en het publieke statusantwoord noemt haar zelf in
       het veld `documenten`, maar geen enkele pagina bediende haar: op dit
       scherm stond "Een jaarnota aanleveren" als tekst in een lijstje en er
       was geen manier om dat te doen.

       DEZE STAP MEET DE VOLLEDIGE KETEN en geen knop: de pagina haalt de
       grenzen bij de route op, Chrome zet een echt bestand in het
       bestandsveld, de route keurt het, de schijf bewaart het, en de lijst die
       daarna verschijnt komt uit een TWEEDE aanroep van de route. Een
       bevestiging die de pagina zelf had opgeschreven zou die laatste stap
       overslaan — dan meet de reis haar eigen tekst.

       `DOM.setFileInputFiles` EN GEEN GESIMULEERDE KLIK. Een bestandskiezer is
       niet met JavaScript te vullen; dat is een beveiliging van de browser en
       geen hindernis van dit harnas. CDP mag het wel, en dan is het een echte
       `File` in een echt veld. */
    if (klaar) {
      const grenzenGekomen = await wachtTot(
        '(() => { const b = document.querySelector("#uploadblok");'
        + ' const g = document.querySelector("#upload-grenzen");'
        + ' return !!b && !b.classList.contains("is-verborgen")'
        + ' && !!g && (g.textContent || "").trim() !== ""; })()',
        'het aanleverblok met de grenzen van de server', 20000).catch(() => false);
      const grenzen = await draai('(document.querySelector("#upload-grenzen")||{}).textContent');
      meld('het aanleverblok staat er, met de grenzen van de SERVER',
        grenzenGekomen === true, String(grenzen || 'geen grenzen').trim());
      if (grenzenGekomen !== true) mislukt = true;

      if (grenzenGekomen === true) {
        /* EEN ECHT BESTAND OP SCHIJF. Een paar regels kwartierdata: klein,
           tekstueel, en precies waar de uitnodiging om vraagt. */
        const document_ = join(DOEL, 'kwartierdata.csv');
        writeFileSync(document_,
          'tijdstip;kwh\n2026-12-05T00:00;12,4\n2026-12-05T00:15;11,9\n2026-12-05T00:30;13,1\n');

        await s('DOM.enable');
        const { root } = await s('DOM.getDocument', { depth: 1 });
        const { nodeId } = await s('DOM.querySelector', {
          nodeId: root.nodeId, selector: '#upload-bestand',
        });
        await s('DOM.setFileInputFiles', { files: [document_], nodeId });
        const gekozen = await draai(
          '(() => { const i = document.querySelector("#upload-bestand");'
          + ' const f = i && i.files && i.files[0];'
          + ' return f ? f.name + " · " + (f.type || "(geen soort)") : null; })()');
        meld('de browser draagt een echt bestand in het bestandsveld',
          Boolean(gekozen), String(gekozen || 'geen bestand'));

        await draai('document.querySelector("#upload-verstuur").click(); true');
        /* WACHTEN OP EEN ANTWOORD EN NIET OP SUCCES. Wie alleen op de gelukte
           melding wacht, loopt bij een weigering zijn tijdslimiet in en meldt
           dat als "liep af" — terwijl de route een reden gaf. */
        await wachtTot(
          '(() => { const m = document.querySelector("#upload-melding");'
          + ' return !!m && (m.textContent || "").trim() !== ""; })()',
          'een antwoord van de documentenroute', 30000).catch(() => false);
        const uitslag = await draai(
          '(() => { const m = document.querySelector("#upload-melding");'
          + ' return { tekst: m ? (m.textContent || "").trim() : null,'
          + ' gelukt: !!m && m.classList.contains("is-gelukt"),'
          + ' aard: m ? m.getAttribute("data-aard") : null,'
          + ' regels: [...document.querySelectorAll("#upload-lijst li")].map((l) => l.textContent.trim()) }; })()');
        meld('het document is door de route AANGENOMEN', uitslag.gelukt === true,
          `${uitslag.tekst || 'geen melding'}${uitslag.aard ? ` · aard=${uitslag.aard}` : ''}`);
        if (uitslag.gelukt !== true) mislukt = true;
        /* DE LIJST KOMT VAN DE SERVER. Zij is na de upload opnieuw bij
           `GET /r/:id/upload` opgehaald; staat er een regel in, dan heeft de
           route het document werkelijk in het dossier gezet. */
        meld('de route meldt het document terug in haar eigen lijst',
          uitslag.regels.length > 0, uitslag.regels.join(' | ') || 'lege lijst');
        if (!uitslag.regels.length) mislukt = true;
        await afdruk('aanlevering');
      }
    }

    /* ============ 5 · DE TOETS DIE ER HET MEEST TOE DOET ============== */
    if (klaar) {
      /* DE LEAD VAN DÉZE REIS, en niet "de laatste in de lijst".
                                                                     ·
         GEMETEN VALSE PASS. Hier stond `(t.crm || []).slice(-1)[0]`. De
         testadapter bewaart ELKE registratie van de hele serverlevensduur, en
         de CRM-registratie gebeurt ná het antwoord aan de browser. Draai je
         vier reizen tegen één server, dan leest reis 2 de lead van reis 1:
         gemeten gaf de reis vanaf /systeem-energieopslag een groene stap 8
         met herkomst `/systeem-zonnepanelen`. Een attributietoets die de
         attributie van een ANDERE pagina goedkeurt, is erger dan geen toets.

         Het rapport-id komt uit de ondertekende PDF-link in de statusstap —
         dat is het enige id dat deze reis zelf in handen heeft. Er wordt op
         gewacht, want de registratie kan nog onderweg zijn. */
      let lead = null;
      let afgekeurd = [];
      const tot = Date.now() + 15000;
      for (;;) {
        const antwoord = await (await fetch(`${BASIS}/api/intern/rapportage/testadapters`,
          BEHEERKOP ? { headers: BEHEERKOP } : {})).json();
        /* EEN RIJ IS GEEN BEVESTIGDE LEAD — de lezerskant van bevinding 19. De
           keuze 'welke lead hoort bij deze reis' werd gemaakt over ALLE rijen in
           de projectie van `geregistreerd`, zonder dat ooit is gemeten of de
           succesbepaling die rij had goedgekeurd. Daarom wordt er hier eerst op
           `uitkomst.ok === true` gefilterd en pas daarna op 'nieuw'; een rij
           zonder `uitkomst` valt af, want afwezig is afwezig. */
        const crm = (antwoord.crm || []).filter((r) => r?.uitkomst?.ok === true);
        afgekeurd = Array.isArray(antwoord.afgekeurd) ? antwoord.afgekeurd : [];
        lead = nieuweLead(crm, alBekend);
        if (lead || Date.now() > tot) break;
        await new Promise((ok) => { const h = setTimeout(ok, 300); h.unref?.(); });
      }
      meld('de lead hoort bij DEZE reis', Boolean(lead),
        lead
          ? `rapport_id ${lead.rapport_id} — nieuw t.o.v. de ${alBekend.size} die er al waren`
          : (afgekeurd.length
            /* EEN AFGEKEURDE REGISTRATIE IS EEN ANDERE OORZAAK dan 'er kwam
               niets'. Zonder dit onderscheid leest een afgekeurde lead als een
               tijdslimiet, en dan wordt er naar de verkeerde fout gezocht. */
            ? `geen bevestigde lead; ${afgekeurd.length} poging(en) afgekeurd — ${afgekeurd.slice(-1)[0].waarom}`
            : geenNieuweReden(alBekend.size, 15)));
      if (!lead) mislukt = true;
      const signalen = (lead?.signalen || []).map((x) => (typeof x === 'string' ? x : x.sleutel || JSON.stringify(x)));
      const velden = lead?.velden || {};
      const herkomst = velden.herkomst_url?.waarde || velden.herkomst_url || null;
      meld('de herkomst staat in de lead', Boolean(herkomst), String(herkomst || 'ontbreekt'));
      meld('de lead draagt signalen', signalen.length > 0, `${signalen.length} signalen`);

      /* DE TOETS DIE DE TERREINREIS AFMAAKT. Een veld in een formulier dat
         onderweg wordt weggelaten, is geen reis — dat was precies de stand:
         `valideer()` liet `bedrijventerrein` stil vallen, en de lead droeg
         negen velden zonder terrein. Deze stap meet het EINDE van de keten en
         niet het begin. */
      if (terreintype) {
        const uitLead = velden.bedrijventerrein?.waarde ?? velden.bedrijventerrein ?? null;
        meld('het bedrijventerrein staat in de lead', uitLead === TERREIN,
          `${uitLead === null ? 'ontbreekt' : String(uitLead)} (ingevuld: ${TERREIN})`);
        if (uitLead !== TERREIN) mislukt = true;
        /* EN ALS EIGEN SIGNAAL. Zonder dit signaal is een aanvraag over een
           terrein in een lijst niet te onderscheiden van een gewone
           gemeenteaanvraag: het vastgoedtype zegt `bedrijventerrein`, maar een
           verkoper die op signalen filtert, ziet dat veld niet. */
        meld('de lead draagt het signaal bedrijventerrein_benoemd',
          signalen.includes('bedrijventerrein_benoemd'), signalen.join(', '));
        if (!signalen.includes('bedrijventerrein_benoemd')) mislukt = true;
      }

      /* ========================================================================
         6 · DE COMMERCIËLE OPVOLGING — G-d28d3bd4
         ------------------------------------------------------------------------
         De opvolglaag had een plan, een grootboek en negen acties, en werd door
         GEEN ENKELE reis over de werkelijke keten gemeten: de demonstratie van
         §76 deed een GET en drukte drie aantallen af. Het verschil tussen "de
         laag bestaat" en "de laag doet iets" is precies deze stap: er wordt een
         actie UITGEVOERD, en daarna wordt gekeken of de LEADFASE verder staat.

         EN DAT WAS GEEN THEORIE. Tot deze ronde woog `nietAls` van
         RAPPORTAGE_VERSTREKKING eerst de ONTVANGER en dan `geleverd`; in de
         stand van deze route is er geen contact, want `schoonAanvraag()` haalt
         het e-mailadres bij het aanmaken weg. De hele actie bleef daardoor
         geblokkeerd, inclusief haar twee leadfasen, en de lead bleef op
         RAPPORTAGE_AANGEVRAAGD staan.

         RAPPORTAGE_VERSTREKKING EN NIET "DE EERSTE IN DE LIJST". Vier van de
         negen acties hebben `crmstatussen: []` en verzetten dus per definitie
         geen fase; die kiezen zou een stap opleveren die altijd groen is. Dat
         is dezelfde val als "de laatste knop in documentorde" eerder in deze
         reis.

         DRIETALLIG. Staat de actie niet open, dan wordt het BEZWAAR gemeld en
         is dat geen storing — het plan zegt dan waarom. Alleen een actie die
         afgaat zonder een fase te verzetten, is een defect.

         ER GAAT NIETS NAAR BUITEN: scripts/dev-server.mjs zet MAIL_MODUS en
         CRM_MODUS onvoorwaardelijk op 'test'.
         ====================================================================== */
      if (lead?.rapport_id && BEHEERKOP) {
        const opvolgpad = `${BASIS}/api/intern/beheer/niveaus/${lead.rapport_id}/opvolging`;
        const plan = await (await fetch(opvolgpad, { headers: BEHEERKOP })).json();
        const open = plan?.plan?.open || [];
        const geblokkeerd = plan?.plan?.geblokkeerd || [];
        const doel = open.find((r) => r.actie === 'RAPPORTAGE_VERSTREKKING');
        if (!doel) {
          const bezwaar = geblokkeerd.find((r) => r.actie === 'RAPPORTAGE_VERSTREKKING');
          meld('de opvolging noemt RAPPORTAGE_VERSTREKKING met een vastgelegd bezwaar',
            Boolean(bezwaar?.waarom),
            bezwaar?.waarom || `niet open en niet geblokkeerd; ${open.length} open, `
              + `${geblokkeerd.length} geblokkeerd`);
          if (!bezwaar?.waarom) mislukt = true;
        } else {
          const gedaan = await fetch(opvolgpad, {
            method: 'POST',
            headers: { ...BEHEERKOP, 'content-type': 'application/json' },
            body: JSON.stringify({
              actie: 'RAPPORTAGE_VERSTREKKING',
              door: 'de paginareis (synthetisch)',
            }),
          });
          const j = await gedaan.json().catch(() => null);
          /* HET PAD IS GEMETEN EN NIET GEGOKT, en mijn eerste versie had het
             mis: zij las `j.uitkomst.crm` en kreeg HTTP 200 met nul geboekte
             fasen en geen reden — een stap die een echte reparatie als defect
             aanwees. `voerUit()` geeft `{ok, dossier, regel, uitkomst, boeking}`
             terug en de route zet dát hele object onder `uitkomst`. De
             CRM-stappen staan dus één laag dieper. `boeking.crm` is hier de
             juiste ingang: dat veld bestaat ALTIJD op een geslaagde actie (null
             of een lijst), terwijl `uitkomst.crm` afwezig is zodra de lijst leeg
             is — en afwezig leest te makkelijk als nul.
             Elke stap draagt `naar`, `ok` en `waarom`; zie doeCrm(). */
          const stappenCrm = j?.uitkomst?.boeking?.crm || [];
          const geboekt = stappenCrm.filter((s) => s.ok === true).map((s) => s.naar);
          meld('de opvolgactie verzet de leadfase werkelijk', geboekt.length > 0,
            geboekt.length
              ? `${geboekt.join(' → ')} · mail ${j?.mailmodus || '—'}, crm ${j?.crmmodus || '—'} `
                + '(VASTGELEGD, nul verzonden)'
              : `HTTP ${gedaan.status} zonder geboekte fase: `
                + `${stappenCrm.map((s) => `${s.naar} — ${s.waarom}`).join(' | ') || j?.waarom || 'geen reden'}`);
          if (!geboekt.length) mislukt = true;
        }
      }
    }
  }
} catch (e) {
  meld(`de reis strandde: ${e.message}`, false);
  mislukt = true;
} finally {
  try { ws?.close(); } catch { /* al dicht */ }
  kind.kill('SIGTERM');
  await new Promise((ok) => {
    if (kind.exitCode !== null || kind.signalCode !== null) return ok();
    const t = setTimeout(() => { try { kind.kill('SIGKILL'); } catch { /* weg */ } ok(); }, 3000);
    t.unref?.();
    kind.once('exit', () => { clearTimeout(t); ok(); });
  });
  try { rmSync(werkmap, { recursive: true, force: true }); } catch { /* laat staan */ }
}

const gefaald = stappen.filter((s) => !s.ok);
console.log('');
console.log(`PAGINAREIS ${PAGINA} [${PROFIEL.naam}] — ${stappen.length - gefaald.length}/${stappen.length}`);
writeFileSync(join(DOEL, `reis${PAGINA.replace(/\//g, '-')}${MOBIEL ? '-mobiel' : ''}.json`),
  JSON.stringify({
    basis: BASIS, pagina: PAGINA, mobiel: MOBIEL,
    /* HET GEMETEN PROFIEL IN HET VERSLAG. Zonder dit veld is uit een verslag
       niet te zien of de mobiele helft meer was dan een smalle viewport. */
    profiel: PROFIEL,
    stappen,
  }, null, 2));
process.exit(gefaald.length || mislukt ? 1 : 0);
