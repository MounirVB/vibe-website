#!/usr/bin/env node
/* ============================================================================
   DE AANVRAAGREIS IN EEN ECHTE BROWSER — §46
   ----------------------------------------------------------------------------
   node scripts/browsertest-aanvraagreis.mjs --basis http://127.0.0.1:4000 \
        --map /tmp/reis [--mobiel] [--adres "Kerkstraat 1 Land van Cuijk"]
        [--email <adres>] [--zonder-verzenden]

   `--zonder-verzenden` stopt vlak vóór de klik op Verstuur. Tot daar doet de
   reis alleen GET-verzoeken en een POST naar /adres: geen rapportage, geen
   e-mail, geen lead. Daarmee is de hele voorkant tegen de ECHTE site te meten
   zonder een spoor achter te laten — en dat is de enige manier om de
   productiereis te doen zolang MAIL_MODUS en CRM_MODUS daar op `live` staan en
   er geen verzoekveld bestaat om één aanvraag als test te merken.

   Dit is geen eenheidstest maar een REIS: bezoek de pagina, typ een adres,
   kies een kandidaat, kies een type en een rol, vul contactgegevens in,
   verstuur, wacht op de rapportage, open de beveiligde link.

   Elke stap levert een schermafdruk op. Een reis die stilletjes op stap 3
   strandt, is anders niet van een geslaagde te onderscheiden.

   Chrome wordt aangestuurd via het DevTools-protocol met de ingebouwde
   WebSocket van Node — geen puppeteer, geen playwright.
   ========================================================================== */
import { spawn } from 'node:child_process';
import { readFileSync, existsSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
const { vindBrowser } = await import(join(HIER, 'rapport', 'pdf.mjs'));

const argv = process.argv.slice(2);
const vlag = (n, d) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };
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
const DOEL = vlag('map', join(tmpdir(), 'vibe-reis'));
const KWAL = process.env.KWAL || 'antwoord';   /* antwoord | overslaan */
const MOBIEL = heeft('mobiel');
const ADRES = vlag('adres', 'Kerkstraat 1 Land van Cuijk');
const TYPE = vlag('type', 'bedrijfspand');
const ROL = vlag('rol', 'eigenaar');
const EMAIL = vlag('email', 'browsertest@vibeenergy.nl');

const BREED = MOBIEL ? 390 : 1440;
const HOOG = MOBIEL ? 844 : 1000;

const wacht = (ms) => new Promise((r) => setTimeout(r, ms));
const stappen = [];
let n = 0;

function meld(wat, ok = true, extra = '') {
  stappen.push({ stap: ++n, wat, ok, extra });
  console.log(`  ${ok ? '✓' : '✗'} ${String(n).padStart(2)} ${wat}${extra ? `  — ${extra}` : ''}`);
}

async function wsUrl(profiel, limiet = 15000) {
  const pad = join(profiel, 'DevToolsActivePort');
  const tot = Date.now() + limiet;
  while (Date.now() < tot) {
    if (existsSync(pad)) {
      const [p, route] = readFileSync(pad, 'utf8').trim().split('\n');
      if (p && route) return `ws://127.0.0.1:${p}${route}`;
    }
    await wacht(60);
  }
  throw new Error('Chrome opende geen debugpoort');
}

function client(ws) {
  let id = 1;
  const open = new Map();
  ws.addEventListener('message', (e) => {
    let b; try { b = JSON.parse(e.data); } catch { return; }
    if (b.id && open.has(b.id)) {
      const { ok, mis } = open.get(b.id);
      open.delete(b.id);
      b.error ? mis(new Error(b.error.message)) : ok(b.result);
    }
  });
  return (methode, params = {}, sessionId) => new Promise((ok, mis) => {
    const i = id++;
    const klok = setTimeout(() => { if (open.has(i)) { open.delete(i); mis(new Error(`${methode} gaf geen antwoord`)); } }, 30000);
    klok.unref?.();
    open.set(i, { ok: (v) => { clearTimeout(klok); ok(v); }, mis: (e) => { clearTimeout(klok); mis(e); } });
    ws.send(JSON.stringify({ id: i, method: methode, params, ...(sessionId ? { sessionId } : {}) }));
  });
}

const browser = vindBrowser();
if (!browser) { console.error('geen browser gevonden'); process.exit(2); }

const werkmap = mkdtempSync(join(tmpdir(), 'vibe-reis-chrome-'));
const profiel = join(werkmap, 'profiel');
mkdirSync(DOEL, { recursive: true });

const kind = spawn(browser, [
  '--headless', '--disable-gpu', '--no-sandbox', '--no-first-run',
  '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars',
  '--disable-background-networking', '--disable-component-update',
  '--force-color-profile=srgb', '--remote-debugging-port=0',
  `--user-data-dir=${profiel}`, 'about:blank',
], { stdio: 'ignore' });
let spawnFout = null;
kind.on('error', (e) => { spawnFout = e; });

let ws;
let mislukt = false;
try {
  const url = await Promise.race([
    wsUrl(profiel),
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
  await s('Emulation.setDeviceMetricsOverride', { width: BREED, height: HOOG, deviceScaleFactor: 2, mobile: MOBIEL });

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

  /* ------------------------------------------------------------ de reis */
  /* `--query` ZET DE ATTRIBUTIEPARAMETERS ERACHTER, zoals een echte bezoeker
     ze van een landingspagina meekrijgt: `van`, `rapportagetype`, `type`,
     `rol`, `gebied` en `campagne`. Zonder die mogelijkheid was de attributie
     alleen te meten door een aanvraag te VERSTUREN, en dat is op productie een
     echte lead. */
  const QUERY = vlag('query', '');
  await s('Page.navigate', { url: `${BASIS}/aanvraag/${QUERY ? (QUERY.startsWith('?') ? QUERY : `?${QUERY}`) : ''}` });
  await wachtTot('document.readyState === "complete" && !!document.querySelector("#zoek")', 'de pagina');
  await wacht(400);
  meld('de aanvraagpagina laadt', true, await afdruk('aanvraagpagina'));

  const titel = await draai('document.title');
  meld('de pagina draagt een titel', /rapportage/i.test(titel), titel);

  await draai(`(() => { const i = document.querySelector('#adres'); i.value = ${JSON.stringify(ADRES)};
    i.dispatchEvent(new Event('input', {bubbles:true})); return true; })()`);
  meld('het adres is ingevuld', true, ADRES);

  await draai('document.querySelector("#zoek").click(); true');
  await wachtTot(
    '!!document.querySelector(\'.aa-stap[data-stap="kandidaten"].is-nu\') || !!document.querySelector(\'.aa-stap[data-stap="object"].is-nu\') || (document.querySelector("#locatie-melding")||{}).textContent !== ""',
    'een antwoord op de zoekvraag'
  );
  await wacht(500);

  const opKandidaten = await draai('!!document.querySelector(\'.aa-stap[data-stap="kandidaten"].is-nu\')');
  if (opKandidaten) {
    const aantal = await draai('document.querySelectorAll(".aa-kandidaat").length');
    meld('de kandidatenkeuze verschijnt', aantal > 1, `${aantal} kandidaten — de server koos NIET`);
    await afdruk('kandidaten');
    await draai('document.querySelectorAll(".aa-kandidaat")[0].click(); true');
    await wachtTot('!!document.querySelector(\'.aa-stap[data-stap="object"].is-nu\')', 'de bevestiging');
    meld('de keuze is server-side bevestigd', true);
  } else {
    const melding = await draai('(document.querySelector("#locatie-melding")||{}).textContent');
    const opObject = await draai('!!document.querySelector(\'.aa-stap[data-stap="object"].is-nu\')');
    meld('het adres is eenduidig gevonden', opObject, melding || '');
    if (!opObject) throw new Error(`de reis strandde op de locatiestap: ${melding}`);
  }

  await wacht(300);
  const adresregel = await draai('(document.querySelector("#object-adres")||{}).textContent');
  meld('het bevestigde adres staat in beeld', Boolean(adresregel), adresregel);
  await afdruk('vastgoedtype');

  await draai(`(() => { const t = document.querySelector('#vastgoedtype');
    t.value = ${JSON.stringify(TYPE)}; t.dispatchEvent(new Event('change', {bubbles:true}));
    const r = document.querySelector('#rol'); r.value = ${JSON.stringify(ROL)};
    r.dispatchEvent(new Event('change', {bubbles:true})); return true; })()`);
  meld('vastgoedtype en rol zijn gekozen', true, `${TYPE} · ${ROL}`);

  /* ══ WAT DE LANDINGSPAGINA AL WEET, WORDT NIET OPNIEUW GEVRAAGD ═══════════
     §3 van docs/strategisch-dossier/20-opdracht-blokkades-oplossen.md: "Gebruik
     de exacte terreinidentificatie vanuit de landingspagina" en "De bezoeker
     mag niet opnieuw hoeven invoeren wat de landingspagina al weet." De 804
     terreinpagina's sturen `bedrijventerrein=<registernaam>` mee; het veld moet
     daarmee gevuld staan ZODRA het type is gekozen, met een hint waar die
     waarde vandaan komt.

     DE STAP HANGT AAN DE QUERY EN NIET AAN HET TYPE ALLEEN: zonder
     `bedrijventerrein=` in de URL is er niets voor te vullen, en dan hoort het
     veld LEEG te zijn — dat is de andere helft van de meting en geen
     overslaan. */
  if (TYPE === 'bedrijventerrein') {
    const uitQuery = new URLSearchParams(QUERY.replace(/^\?/, '')).get('bedrijventerrein');
    const veld = await draai('(() => { const e = document.querySelector("#bedrijventerrein"); return e ? e.value : null; })()');
    const hint = await draai('((document.querySelector("#terrein-hint")||{}).textContent||"").trim()');
    const zichtbaar = await draai('(() => { const v = document.querySelector("#terreinveld"); return !!v && !v.classList.contains("is-verborgen"); })()');
    meld('het terreinveld staat open bij dit vastgoedtype', zichtbaar === true);
    if (uitQuery) {
      meld('de terreinnaam uit de landingspagina is voorgevuld', veld === uitQuery,
        `veld="${veld}" (verwacht "${uitQuery}")`);
      meld('de bezoeker ziet waar die waarde vandaan komt', hint.length > 0, hint);
    } else {
      meld('zonder terreinnaam in de URL blijft het veld leeg', veld === '',
        `veld="${veld}" — een voorgevulde waarde zonder bron is een verzinsel`);
    }
  }

  /* ------------------------------------- de optionele kwalificatiestap (§10)
     TWEE UITGANGEN, en de reis moet ze beide kunnen. Met KWAL=overslaan
     wordt de overslaanknop gebruikt; standaard worden de vragen beantwoord.
     Dat de stap HELEMAAL kan ontbreken is geen fout: zij verschijnt alleen
     als de server vragen teruggeeft. */
  await draai('document.querySelector("#naar-contact").click(); true');
  await wachtTot(
    '!!document.querySelector(\'.aa-stap[data-stap="kwalificatie"].is-nu\') || !!document.querySelector(\'.aa-stap[data-stap="contact"].is-nu\')',
    'de kwalificatie- of contactstap'
  );
  await wacht(300);

  const opKwal = await draai('!!document.querySelector(\'.aa-stap[data-stap="kwalificatie"].is-nu\')');
  if (opKwal) {
    const vragen = await draai('document.querySelectorAll(".aa-kwal-vraag").length');
    meld('de optionele kwalificatiestap verschijnt', vragen > 0 && vragen <= 4, `${vragen} vragen`);

    const metReden = await draai('[...document.querySelectorAll(".aa-kwal-vraag")].every(v => (v.querySelector(".aa-kwal-waarom")||{}).textContent?.trim())');
    meld('elke vraag zegt waarom wij hem stellen', metReden === true);

    const drieKnoppen = await draai('[...document.querySelectorAll(".aa-kwal-keuze")].every(k => k.querySelectorAll("button").length === 3)');
    meld('elke vraag heeft ja, nee en weet ik niet', drieKnoppen === true);

    const overslaanZichtbaar = await draai('(() => { const b = document.querySelector("#kwal-overslaan"); if (!b) return false; const r = b.getBoundingClientRect(); return r.width > 40 && r.height > 20; })()');
    meld('de overslaanknop is even zichtbaar als verder', overslaanZichtbaar === true);

    await afdruk('kwalificatie');

    if (KWAL === 'overslaan') {
      await draai('document.querySelector("#kwal-overslaan").click(); true');
      meld('de stap is overgeslagen', true, 'geen kwalificatie meegestuurd');
    } else {
      /* Elke vraag op JA. Dat is de zwaarste kant: een antwoord mag een
         kans wel verrijken en nooit GEMETEN worden. */
      await draai('[...document.querySelectorAll(".aa-kwal-keuze")].forEach(k => k.querySelectorAll("button")[0].click()); true');
      const gekozen = await draai('document.querySelectorAll(\'.aa-kwal-keuze button[aria-pressed="true"]\').length');
      meld('de antwoorden zijn vastgelegd', gekozen === vragen, `${gekozen}/${vragen} op ja`);
      await afdruk('kwalificatie-beantwoord');
      await draai('document.querySelector("#kwal-verder").click(); true');
    }
    await wachtTot('!!document.querySelector(\'.aa-stap[data-stap="contact"].is-nu\')', 'de contactstap');
    await wacht(300);
  } else {
    meld('de kwalificatiestap is overgeslagen omdat er geen vragen zijn', true);
  }
  await afdruk('contactgegevens');

  await draai(`(() => {
    document.querySelector('#naam').value = 'Browsertest Aanvrager';
    document.querySelector('#email').value = ${JSON.stringify(EMAIL)};
    document.querySelector('#organisatie').value = 'Vibe Energy (test)';
    return true; })()`);
  meld('de contactgegevens zijn ingevuld', true);

  const honing = await draai('(() => { const h = document.querySelector(".aa-honing"); const r = h.getBoundingClientRect(); return r.width <= 2 && r.height <= 2; })()');
  meld('de honeypot is onzichtbaar voor een mens', honing === true, honing ? '1×1 px' : 'ZICHTBAAR');

  /* ══ DE REIS MAG OOK VÓÓR HET VERSTUREN STOPPEN ═══════════════════════════
     WAAROM DEZE VLAG ER IS. Tot hier doet de reis uitsluitend GET-verzoeken en
     een POST naar /adres: er wordt geen rapportage aangemaakt, geen e-mail
     verstuurd en geen lead bij het CRM geboekt. Vanaf de klik hieronder wél —
     en op de productiedienst staan MAIL_MODUS en CRM_MODUS op `live`, zonder
     dat er een verzoekveld bestaat om één aanvraag als test te merken.

     Zonder deze vlag was de reis dus alleen op een eigen opstelling te draaien,
     en juist de PRODUCTIEreis is wat §1 van de dertiende opdracht vraagt. Met
     `--zonder-verzenden` is de hele voorkant tegen de echte site te meten
     zonder één spoor achter te laten; de tweede helft draait daarna apart en
     met opzet. */
  /* ══ DE ATTRIBUTIE, GEMETEN VÓÓR HET VERSTUREN ════════════════════════════
     De pagina leest zes parameters uit de querystring en legt er twee van vast
     in haar eigen toestand: `herkomst_url` (de bronpagina) en `intentie` (het
     rapportagetype). Die twee reizen mee in het aanvraaglichaam en worden bij
     het CRM `landing_page`, `product` en `onderwerp`. Hier wordt gemeten dat
     de pagina ze heeft OPGEPIKT — zonder iets te versturen. */
  if (QUERY) {
    const attr = await draai('JSON.stringify((window.VIBE_AANVRAAG && window.VIBE_AANVRAAG.attributie) '
      + '? window.VIBE_AANVRAAG.attributie() : null)');
    let gelezen = null;
    try { gelezen = JSON.parse(attr); } catch { /* geen haak */ }
    const q = new URLSearchParams(QUERY.replace(/^\?/, ''));
    const verwachtVan = q.get('van') ? `/${q.get('van').replace(/^\/+/, '')}` : null;
    const verwachtIntentie = q.get('rapportagetype') || null;
    meld('de bronpagina uit de querystring is opgepikt',
      !verwachtVan || gelezen?.herkomst_url === verwachtVan,
      `herkomst_url=${JSON.stringify(gelezen?.herkomst_url)} (verwacht ${JSON.stringify(verwachtVan)})`);
    meld('de productintentie uit de querystring is opgepikt',
      !verwachtIntentie || gelezen?.intentie === verwachtIntentie,
      `intentie=${JSON.stringify(gelezen?.intentie)} (verwacht ${JSON.stringify(verwachtIntentie)})`);
  }

  const STOP_VOOR_VERZENDEN = heeft('zonder-verzenden');
  if (STOP_VOOR_VERZENDEN) {
    meld('GESTOPT VÓÓR HET VERSTUREN (--zonder-verzenden)', true,
      'tot hier is er niets aangemaakt: geen rapportage, geen e-mail, geen lead');
    await afdruk('klaar-om-te-versturen');
  }

  if (!STOP_VOOR_VERZENDEN) {
  await draai('document.querySelector("#verstuur").click(); true');
  await wachtTot('!!document.querySelector(\'.aa-stap[data-stap="klaar"].is-nu\')', 'de statusstap');
  meld('de aanvraag is verstuurd', true);
  await wacht(600);
  await afdruk('rapportage-bezig');

  await wachtTot(
    '!document.querySelector("#status-klaar").classList.contains("is-verborgen") || !document.querySelector("#status-leeg").classList.contains("is-verborgen")',
    'de rapportage', 180000
  );
  await wacht(500);

  const klaar = await draai('!document.querySelector("#status-klaar").classList.contains("is-verborgen")');
  if (!klaar) {
    const reden = await draai('(document.querySelector("#leeg-reden")||{}).textContent');
    meld('de rapportage is GEREED', false, `onvoldoende data: ${reden}`);
    await afdruk('rapportage-leeg');
    mislukt = true;
  } else {
    meld('de rapportage is GEREED', true);
    await afdruk('rapportage-klaar');

    const pdfHref = await draai('(document.querySelector("#open-pdf")||{}).getAttribute && document.querySelector("#open-pdf").getAttribute("href")');
    const ondertekend = typeof pdfHref === 'string' && /\/r\/[A-Za-z0-9_-]+\?t=\d+&s=/.test(pdfHref);
    meld('de PDF staat achter een ondertekende link', ondertekend, ondertekend ? pdfHref.slice(0, 48) + '…' : String(pdfHref));

    if (ondertekend) {
      /* ══ DE HREF KAN ABSOLUUT ZIJN, EN DAT IS SINDS 8 DECEMBER 2026 ZO ═════
         Hier stond `fetch(`${BASIS}${pdfHref}`)`, en dat gaat alleen goed
         zolang de API op dezelfde origin staat als de pagina. Onder variant 2
         van V9 staat de pagina op www en de uitgifteroute op de API-dienst;
         `aanvraag.js` zet daar de API-origin voor, dus is de href dan al
         volledig. BASIS er nog eens voor zetten gaf
         `https://www.vibeenergy.nl/https://vibe-website-api-...` — een reis
         die op de laatste stap strandt om een fout in het harnas. */
      const pdfUrl = /^https?:\/\//.test(pdfHref) ? pdfHref : `${BASIS}${pdfHref}`;
      const r = await fetch(pdfUrl);
      const ct = r.headers.get('content-type');
      const bytes = Buffer.from(await r.arrayBuffer());
      meld('de PDF is op te halen', r.status === 200 && ct === 'application/pdf' && bytes.subarray(0, 5).toString() === '%PDF-',
        `${r.status} · ${ct} · ${Math.round(bytes.length / 1024)} kB`);

      const zonder = await fetch(pdfUrl.split('?')[0]);
      meld('zonder handtekening geen PDF', zonder.status === 404, `HTTP ${zonder.status}`);
    }

    /* ══ TWEE EN NIET DRIE, EN DAT IS DE PAGINA EN NIET EEN GEBREK ═══════════
       Hier stond `vervolg >= 3`, en die reis is op 8 december 2026 op
       productie rood geworden met "2 stappen". Nagemeten in
       `aanvraag/index.html`: het blok `.aa-vervolg` draagt precies TWEE
       `<li>`, en de toelichting erboven legt uit waarom het twee zijn —
       "Doorsturen" plus een tweede punt dat de SOORT RAPPORTAGE volgt (een
       opname op locatie bij een pand, een collectieve analyse bij een gebied).
       De dynamische vervolglijst `#vervolg-lijst` hangt in een ÁNDER blok
       (`.aa-vervolgniveau`) en telt hier dus niet mee.

       De drempel was een gepind aantal dat niet bij de pagina paste. Wat er nu
       wordt gemeten is de eigenschap: er zijn er twee, en de tweede draagt
       werkelijk type-afhankelijke tekst — want een lege kop zou betekenen dat
       `zetVervolgtaal()` niet heeft gelopen, en dát is het defect dat deze
       stap hoort te vinden. */
    const vervolg = await draai('document.querySelectorAll(".aa-vervolg li").length');
    const stapKop = await draai('((document.querySelector("#vervolg-stap-kop")||{}).textContent||"").trim()');
    const stapTekst = await draai('((document.querySelector("#vervolg-stap")||{}).textContent||"").trim()');
    meld('de twee commerciële vervolgstappen staan er, en de tweede volgt de soort rapportage',
      vervolg === 2 && Boolean(stapKop) && Boolean(stapTekst),
      `${vervolg} stappen · kop=${JSON.stringify(String(stapKop).slice(0, 40))} · `
      + `tekst=${String(stapTekst).length} tekens`);
    await draai('document.querySelector(".aa-vervolg").scrollIntoView({block:"start"}); true');
    await wacht(400);
    await afdruk('vervolgstappen');
  }

  /* De testadapters: is er een mail en een lead vastgelegd? */
  try {
    if (!BEHEERKOP) {
      meld('de testadapters zijn uitleesbaar', true,
        'OVERGESLAGEN — geen beheersleutel. Geef --sleutel mee, of zet RAPPORT_BEHEER_SLEUTEL, '
        + 'of laat RAPPORT_OPSLAG wijzen naar de opslagmap van de server.');
      throw new Error('__overgeslagen');
    }
    const t = await (await fetch(`${BASIS}/api/intern/rapportage/testadapters`, { headers: BEHEERKOP })).json();
    const mail = (t.mail || []).find((m) => m.aan === EMAIL);
    meld('de mailadapter legde een bericht vast', Boolean(mail), mail ? mail.onderwerp : 'geen');
    /* DE LAATSTE RIJ IS NIET HETZELFDE ALS EEN BEVESTIGDE LEAD — de lezerskant
       van bevinding 19. Hier stond alleen `(t.crm || []).slice(-1)[0]`, en die
       rij werd daarna op zijn velden gekeurd zonder dat ooit is gemeten of de
       succesbepaling hem had goedgekeurd. `uitkomst.ok === true` is die meting;
       een rij zonder `uitkomst` is GEEN bevestigde lead, want afwezig is
       afwezig. En de afgekeurde pogingen worden erbij gemeld, zodat 'geen lead'
       niet hetzelfde leest als 'een lead die is afgekeurd'. */
    const bevestigd = (t.crm || []).filter((r) => r?.uitkomst?.ok === true);
    const lead = bevestigd.slice(-1)[0];
    const afgekeurd = Array.isArray(t.afgekeurd) ? t.afgekeurd : [];
    const metHerkomst = lead && Object.values(lead.velden || {}).every((v) => v.herkomst);
    meld('de CRM-adapter legde een lead vast met herkomst per veld', Boolean(metHerkomst),
      lead
        ? `${Object.keys(lead.velden).length} velden · ${(lead.signalen || []).length} signalen`
        : (afgekeurd.length
          ? `geen bevestigde lead; ${afgekeurd.length} poging(en) afgekeurd — ${afgekeurd.slice(-1)[0].waarom}`
          : 'geen bevestigde lead en geen afgekeurde poging'));
  } catch (e) {
    /* Een overgeslagen controle is GEEN mislukking, en zij is al gemeld. */
    if (e.message !== '__overgeslagen') meld('de testadapters zijn uitleesbaar', false, String(e.message));
  }
  } /* einde van !STOP_VOOR_VERZENDEN */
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
console.log(`REIS ${MOBIEL ? '[mobiel 390px]' : '[desktop 1440px]'} — ${stappen.length - gefaald.length}/${stappen.length} stappen geslaagd`);
console.log(`afdrukken: ${DOEL}`);
writeFileSync(join(DOEL, `reis${MOBIEL ? '-mobiel' : ''}.json`), JSON.stringify({ basis: BASIS, mobiel: MOBIEL, adres: ADRES, stappen }, null, 2));
process.exit(gefaald.length || mislukt ? 1 : 0);
