/* ============================================================================
   VIBE ENERGY — HOSTCANONICALISATIE EN USER-AGENTMATRIX
   ----------------------------------------------------------------------------
   Waarom dit bestand bestaat.

   Gemeten op 29 november 2026 tegen de productiehost. De apex
   `vibeenergy.nl` (zonder www) wordt beantwoord door de OUDE hosting —
   `dig A vibeenergy.nl` geeft 213.249.67.37 = server027.mijndomeinhosting.nl,
   met nginx ervoor — terwijl `www` op Railway staat. Die oude host wijst
   bepaalde user-agents af in plaats van ze door te sturen:

     Chrome/131.0        -> 301   (tweedelige versie)
     Chrome/131.0.0.0    -> 403   (vierdelige versie: wat ECHTE Chrome stuurt)
     Chrome/120.0.0.0    -> 403
     Chrome/99.0.0.0     -> 301
     Firefox/118,120,122 -> 301
     Firefox/124…132     -> 400
     Firefox/135         -> 301
     Safari, iOS, Android, Googlebot, Bingbot -> 301

   Het is dus geen versiegrens maar een PATROONTREFFER op de UA-string.

   TOT 3 DECEMBER 2026 CONCLUDEERDE DIT SCRIPT HIERUIT: "legitiem verkeer wordt
   geweigerd", met vier bevindingen en EINDOORDEEL FAIL, en op die conclusie
   stond een blokkerende releasevoorwaarde (V8) en een bevinding in de
   eisenmatrix (SEC-05).

   DIE CONCLUSIE IS GEMETEN EN WEERLEGD. Een ECHTE Chrome — via het
   debugprotocol, op dezelfde machine, in dezelfde minuut — kreeg:

     omleiding  301  https://vibeenergy.nl/  →  https://www.vibeenergy.nl/  (server=nginx)
     document   200  https://www.vibeenergy.nl/                             (server=railway-hikari)

   De apex leidt een echte bezoeker dus gewoon om. Wat de 403 veroorzaakt is
   een botfilter bij de hoster dat afgaat op een VOLLEDIGE browser-UA die
   binnenkomt zonder bijbehorend TLS- en HTTP/2-profiel — oftewel op precies
   wat `fetch` met een meegegeven UA is. Volledige browserkoppen meesturen
   (`sec-ch-ua`, `Sec-Fetch-*`, `Accept-Language`) hielp niet; een onschuldige
   UA van 117 tekens kreeg wél 301. Het is geen lengtegrens en geen
   versiegrens: het filter herkent een vermomming.

   WAT EEN UA-MEETING WEL EN NIET KAN ZEGGEN:
     WEL  — hoe het botfilter van de hoster op een User-Agent reageert.
     NIET — wat een bezoeker in een echte browser krijgt.

   Daarom staat de matrix er nog — hij meet het filter, en een verandering
   daarin is het waard om te zien — maar hij bepaalt het EINDOORDEEL niet meer.
   Dat doet sectie 5, met een echte browser. Ontbreekt die browser, dan zegt
   deze poort dat de vraag NIET GEMETEN is; ze vult hem niet in met de
   UA-matrix, want dat was de fout.

   LET OP — een eerdere versie van dit onderzoek noemde dit "de apex geeft 400
   aan moderne Firefox" en meldde dat Chrome 301 kreeg. Dat was twee keer fout:
   de grens is geen versie, en de Chrome-meting gebruikte een tweedelige
   versiestring die geen echte browser verstuurt. Dit is de derde correctie op
   dezelfde meting, en de les erachter is elke keer dezelfde geweest: een
   bewering over wat een BEZOEKER krijgt, is alleen te doen met iets wat een
   bezoeker nabootst.

   Dit script WIJZIGT NIETS.

   Draaien:
     node scripts/seo/qa-host.mjs
     node scripts/seo/qa-host.mjs --host vibeenergy.nl --www www.vibeenergy.nl
     node scripts/seo/qa-host.mjs --staging        (alleen de www-host toetsen)
     node scripts/seo/qa-host.mjs --geen-browser   (sectie 5 overslaan)
   ========================================================================== */
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
const { vindBrowser } = await import(join(HIER, '..', 'rapport', 'pdf.mjs'));
const { meetMetEchteBrowser, meetMetMotor } = await import(join(HIER, 'lib', 'echte-browser.mjs'));
const { vindMotor, STAND } = await import(join(HIER, '..', 'browsertest', 'motoren.mjs'));

const arg = (naam, standaard) => {
  const i = process.argv.indexOf(`--${naam}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : standaard;
};

const APEX = arg('host', 'vibeenergy.nl');
const WWW = arg('www', `www.${APEX}`);
const ALLEEN_WWW = process.argv.includes('--staging');
const TIMEOUT_MS = Number(arg('timeout', '12000'));

/* De matrix. Bewust ECHTE strings: een verzonnen of ingekorte UA meet de
   WAF-regel niet die echte bezoekers raakt. Dat was de fout in de eerste
   meting. */
const CLIENTS = [
  ['Chrome 131 (echt)', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'],
  ['Chrome 120 (echt)', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'],
  ['Firefox 124', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:124.0) Gecko/20100101 Firefox/124.0'],
  ['Firefox 130', 'Mozilla/5.0 (Windows NT 10.0; rv:130.0) Gecko/20100101 Firefox/130.0'],
  ['Firefox 135', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:135.0) Gecko/20100101 Firefox/135.0'],
  ['Safari 17', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Safari/605.1.15'],
  ['iOS Safari 17', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1'],
  ['Android Chrome', 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'],
  ['Googlebot', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'],
  ['Bingbot', 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)'],
];

/* Paden die het pad- en queryparameterbehoud toetsen. Een redirect die het
   pad laat vallen is net zo stuk als een 403, alleen stiller. */
const PADEN = ['/', '/netcongestie', '/regios/gelderland/arnhem', '/energieadvies?van=regios%2Fgelderland&p=gebiedsadvies'];

async function meet(url, ua) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, { method: 'GET', redirect: 'manual', headers: { 'User-Agent': ua }, signal: ac.signal });
    return { status: r.status, locatie: r.headers.get('location') || null };
  } catch (e) {
    return { status: 0, locatie: null, fout: e.name === 'AbortError' ? 'timeout' : String(e.message) };
  } finally {
    clearTimeout(t);
  }
}

const fouten = [];
const advies = [];
const rijen = [];
/* Wat het botfilter van de hoster doet. Apart van `fouten`, want een filter dat
   een vermomde client weigert is geen defect van deze release. */
const filtertreffers = [];
/* Wat deze poort NIET heeft kunnen meten, met de reden erbij. Een lege meting
   mag nooit als PASS of als FAIL uit dit script komen. */
const nietGemeten = [];

console.log('HOSTCANONICALISATIE — apex, www en de user-agentmatrix');
console.log('='.repeat(96));
console.log(`apex: ${APEX}   www: ${WWW}${ALLEEN_WWW ? '   (alleen www getoetst)' : ''}`);
console.log('');

/* ---------------------------------------------------- 1 · de UA-matrix op / */
if (!ALLEEN_WWW) {
  console.log('1 · Het botfilter van de apex per User-Agent (fetch, geen echte browser)');
  console.log('-'.repeat(96));
  for (const [naam, ua] of CLIENTS) {
    const r = await meet(`https://${APEX}/`, ua);
    const goed = r.status === 301 || r.status === 308;
    rijen.push({ laag: 'apex', client: naam, ...r, goed });
    console.log(`  ${naam.padEnd(20)} ${String(r.status).padEnd(5)} ${r.locatie || r.fout || ''}`);
    /* GEEN `fouten.push` — zie de kop van dit bestand. Deze regel meet dat het
       filter een vermomde client weigert, en dat is zijn werk. Of een echte
       bezoeker erdoor komt, meet sectie 5. */
    if (!goed) filtertreffers.push({ naam, status: r.status });
  }
  console.log('');
}

/* ------------------------------------------------- 2 · pad- en querybehoud */
if (!ALLEEN_WWW) {
  console.log('2 · Pad- en queryparameterbehoud op de apex (Googlebot, die er wel door komt)');
  console.log('-'.repeat(96));
  const ua = CLIENTS.find(([n]) => n === 'Googlebot')[1];
  for (const pad of PADEN) {
    const r = await meet(`https://${APEX}${pad}`, ua);
    const verwacht = `https://${WWW}${pad}`;
    const behouden = r.locatie === verwacht;
    console.log(`  ${pad.padEnd(52)} ${String(r.status).padEnd(5)} ${r.locatie || r.fout || ''}`);
    if (r.status !== 301 && r.status !== 308) {
      fouten.push(`apex${pad}: status ${r.status} in plaats van 301`);
    } else if (!behouden) {
      fouten.push(`apex${pad}: redirect gooit pad of query weg — kreeg '${r.locatie}', verwacht '${verwacht}'`);
    }
  }
  console.log('');
}

/* ------------------------------------------------------- 3 · de www-host */
console.log('3 · De www-host per client (verwacht: 200, voor ELKE client)');
console.log('-'.repeat(96));
for (const [naam, ua] of CLIENTS) {
  const r = await meet(`https://${WWW}/`, ua);
  const goed = r.status === 200;
  rijen.push({ laag: 'www', client: naam, ...r, goed });
  console.log(`  ${naam.padEnd(20)} ${String(r.status).padEnd(5)} ${r.locatie || r.fout || ''}`);
  if (!goed) fouten.push(`www geeft ${r.status} aan '${naam}' in plaats van 200`);
}
console.log('');

/* --------------------------------------------- 4 · geen ketens of loops */
console.log('4 · Redirectketen vanaf http op de apex (verwacht: maximaal 2 hops)');
console.log('-'.repeat(96));
if (!ALLEEN_WWW) {
  const ua = CLIENTS.find(([n]) => n === 'Googlebot')[1];
  let url = `http://${APEX}/`;
  const keten = [url];
  for (let i = 0; i < 6; i += 1) {
    const r = await meet(url, ua);
    if (r.status >= 300 && r.status < 400 && r.locatie) {
      if (keten.includes(r.locatie)) {
        fouten.push(`redirectloop: ${r.locatie} komt twee keer voor in de keten`);
        break;
      }
      keten.push(r.locatie);
      url = r.locatie;
      continue;
    }
    break;
  }
  console.log(`  ${keten.join('\n    -> ')}`);
  const hops = keten.length - 1;
  if (hops > 2) advies.push(`${hops} hops van http://${APEX}/ naar de eindbestemming; twee is het maximum dat geen signaal verliest`);
  console.log('');
}

/* ===================================== 5 · DE MEETING DIE HET OORDEEL DRAAGT
   Een echte browser op de apex. Dit is de enige sectie die kan zeggen wat een
   bezoeker krijgt, en daarom de enige waarvan het eindoordeel afhangt. */
const BROWSER = process.argv.includes('--geen-browser') ? null : vindBrowser();
/* De eindpagina die een BUREAUBLAD-browser op de apex krijgt. Sectie 6 legt de
   mobiele uitkomst hiertegen; `null` betekent NIET GEMETEN en nooit "gelijk". */
let apexEindBureaublad = null;
if (!ALLEEN_WWW) {
  console.log('5 · De apex met een ECHTE browser (de enige meting die over bezoekers gaat)');
  console.log('-'.repeat(96));
  if (!BROWSER) {
    const reden = process.argv.includes('--geen-browser')
      ? '--geen-browser meegegeven'
      : 'geen Chrome gevonden op deze machine';
    console.log(`  NIET GEMETEN — ${reden}`);
    console.log('  De UA-matrix hierboven vult dit NIET in: die meet het botfilter, niet een bezoeker.');
    nietGemeten.push(`de apex met een echte browser — ${reden}`);
  } else {
    console.log(`  browser: ${BROWSER}`);
    try {
      const uit = await meetMetEchteBrowser([`https://${APEX}/`, `https://${WWW}/`], {
        browser: BROWSER,
        hostpatroon: new RegExp(APEX.replace(/\./g, '\\.')),
      });
      for (const u of uit) {
        console.log(`  ${u.url}`);
        for (const h of u.hops) console.log(`     omleiding  ${h.status}  →  ${h.naar}   (server=${h.server})`);
        if (u.document) console.log(`     document   ${u.document.status}  ${u.document.url}   (server=${u.document.server})`);
        if (!u.hops.length && !u.document) console.log(`     GEEN antwoord${u.fout ? ` — ${u.fout}` : ''}`);
      }

      const apexUit = uit.find((u) => u.url === `https://${APEX}/`);
      const eind = apexUit?.document || null;
      if (!apexUit || (!apexUit.hops.length && !eind)) {
        /* Niets gezien is hier GEEN bewijs van een weigering. Een lege CDP-oogst
           is precies wat een verkeerd gekozen debugdoel oplevert, en die val is
           in dit onderzoek al een keer dichtgelopen. */
        nietGemeten.push(`de apex met een echte browser — de browser leverde geen enkel antwoord op (${apexUit?.fout || 'geen reden'})`);
        console.log('  NIET GEMETEN — nul antwoorden; dat is geen weigering maar een mislukte meting');
      } else if (eind && eind.status >= 400) {
        fouten.push(
          `de apex weigert een ECHTE browser: eindantwoord ${eind.status} op ${eind.url} — dit raakt bezoekers`
        );
      } else if (eind && eind.status === 200) {
        const naarWww = eind.url.includes(WWW);
        /* De eindpagina van het BUREAUBLAD wordt hier bewaard, zodat sectie 6
           hem tegen de mobiele uitkomst kan leggen. Zonder deze regel stond daar
           een vergelijking met een waarde die nergens werd gezet: een tak die
           nul keer treft en die een lezer laat denken dat er iets wordt
           vergeleken. */
        apexEindBureaublad = eind.url;
        console.log(`  OORDEEL: een echte bezoeker komt op de apex uit op ${eind.status}${naarWww ? ` bij ${WWW}` : ''}.`);
        if (!naarWww) {
          advies.push(`de apex geeft een echte browser 200 op ${eind.url} en leidt niet naar ${WWW} — twee hosts met dezelfde inhoud`);
        }
      } else {
        fouten.push(`de apex geeft een echte browser eindstatus ${eind?.status ?? 'geen'} in plaats van een 200 via ${WWW}`);
      }
    } catch (e) {
      nietGemeten.push(`de apex met een echte browser — ${e.message}`);
      console.log(`  NIET GEMETEN — ${e.message}`);
    }
  }
  console.log('');
}

/* ============================== 6 · MOBIEL, EN DE CANONICAL OP DE EINDPAGINA
   §21 vraagt reproduceerbare read-only controles over Chrome, Firefox, mobiel,
   www en non-www, omleidingen en canonicals. Secties 1 tot 5 dekken de
   UA-matrix, de twee hosts en de omleidingen met een ECHTE Chrome. Hier komen
   de twee die nog ontbraken.

   MOBIEL IS GEEN MEEGEGEVEN USER-AGENT. Dat is precies de meetfout die dit
   onderzoek drie keer de verkeerde kant op heeft gestuurd: een volledige
   browser-UA zonder bijbehorende TLS-vingerafdruk krijgt een ander antwoord dan
   een echte browser. Hier draait dezelfde echte Chrome, met
   `Emulation.setDeviceMetricsOverride` en een aanraakscherm — de verbinding
   blijft die van een browser en alleen het apparaat verandert.

   FIREFOX WORDT HIER ECHT GEMETEN ZODRA HIJ ER STAAT, en niet via een
   User-Agent. Dat onderscheid is het hele leerstuk van V8: de UA-matrix in
   sectie 2 vond 400 op Firefox 124 tot 132, en dat meet het BOTFILTER en niet
   een bezoeker.

   WAT DE TECHNISCHE GRENS WAS, en hoe die is weggenomen. Gemeten op 5 december
   2026 met Firefox 161.0.1, headless, met `--remote-debugging-port`:
   `/json/list` en `/json/version` geven HTTP 404. De CDP-ingangen waarop
   `lib/echte-browser.mjs` staat, bestaan in Firefox dus niet; Firefox spreekt
   daar uitsluitend WebDriver BiDi. Dat is een TWEEDE PROTOCOL en geen tweede
   pad, en het staat nu in `scripts/browsertest/firefox-bidi.mjs` — met de
   ingebouwde WebSocket van Node, zonder geckodriver, zonder puppeteer en
   zonder playwright.

   STAAT ER GEEN FIREFOX, dan blijft dit NIET GEMETEN met het pad erbij. Een
   afwezige motor is geen geslaagde meting, en `FIREFOX_PAD` is de uitweg:
   een Firefox die buiten `/Applications` is uitgepakt, wordt gebruikt zonder
   dat er iets aan deze machine verandert.
   ========================================================================== */
if (!ALLEEN_WWW) {
  console.log('6 · Mobiel met een ECHTE browser, en de canonical op de eindpagina');
  console.log('-'.repeat(96));

  /* Firefox eerst, zodat de lezer de grens van deze sectie kent voordat hij de
     mobiele uitslag leest. */
  const gecko = vindMotor('gecko', { env: process.env, bestaat: (p) => existsSync(p) });
  if (gecko.stand !== STAND.AANWEZIG) {
    console.log(`  Firefox: NIET GEMETEN — ${gecko.waarom}`);
    console.log(`           gezocht op: ${gecko.gekeken.length} pad(en)`);
    console.log('           De Firefox-KOPPEN in sectie 2 vullen dit niet in: die meten het botfilter.');
    nietGemeten.push(`een echte Firefox op de apex — ${gecko.waarom}; de UA-matrix meet koppen `
      + 'en geen bezoeker');
  } else {
    console.log(`  Firefox: ${gecko.pad}`);
    console.log(`           protocol ${gecko.protocol} (gevonden via ${gecko.bron})`);
    try {
      const ff = await meetMetMotor([`https://${APEX}/`, `https://${WWW}/`], {
        motor: 'gecko',
        browser: gecko.pad,
        hostpatroon: new RegExp(APEX.replace(/\./g, '\\.')),
      });
      /* DE ZELFVERKLARING IS DE VOORWAARDE. Zonder `browserName` uit
         `session.new` weet deze sectie niet wie er heeft gemeten, en dan is de
         uitslag voor §21 niets waard — ook niet als er een antwoord is. */
      if (!ff.motor?.is_echte_geckometing) {
        nietGemeten.push('een echte Firefox op de apex — de browser noemde zich niet als firefox '
          + `in zijn eigen protocol (${ff.motor?.waarom || 'geen reden'}); een User-Agent telt hier niet`);
        console.log(`           NIET GEMETEN — ${ff.motor?.waarom || 'geen zelfverklaring'}`);
      } else {
        console.log(`           zelfverklaring: ${ff.motor.bron} → ${ff.motor.browser_naam_uit_protocol} ${ff.motor.versie || ''}`);
        for (const u of ff.uitkomsten) {
          console.log(`  ${u.url}`);
          for (const h of u.hops) console.log(`     omleiding  ${h.status}  →  ${h.naar}   (server=${h.server})`);
          if (u.document) console.log(`     document   ${u.document.status}  ${u.document.url}   (server=${u.document.server})`);
          if (!u.hops.length && !u.document) console.log(`     GEEN antwoord${u.fout ? ` — ${u.fout}` : ''}`);
        }
        const apexFf = ff.uitkomsten.find((u) => u.url === `https://${APEX}/`);
        const eindFf = apexFf?.document || null;
        if (!apexFf || (!apexFf.hops.length && !eindFf)) {
          /* Nul antwoorden is een MISLUKTE METING en geen weigering — dezelfde
             val als in sectie 5, en die is daar al een keer dichtgelopen. */
          nietGemeten.push(`de apex met een echte Firefox — nul antwoorden (${apexFf?.fout || 'geen reden'})`);
          console.log('           NIET GEMETEN — nul antwoorden; dat is geen weigering maar een mislukte meting');
        } else if (eindFf && eindFf.status >= 400) {
          fouten.push(`de apex weigert een echte FIREFOX: eindantwoord ${eindFf.status} op ${eindFf.url} `
            + '— Chrome en Firefox krijgen dus niet hetzelfde');
        } else if (eindFf && eindFf.status === 200) {
          console.log(`  OORDEEL: een bezoeker in een echte Firefox komt op de apex uit op ${eindFf.status} bij ${eindFf.url}.`);
          /* DE VERGELIJKING MET SECTIE 5 is wat deze meting toevoegt: twee
             MOTOREN die op een andere eindpagina uitkomen, is een verborgen
             tweede site en geen detail. `apexEindBureaublad` is `null` als
             sectie 5 niets mat, en dan wordt er niets vergeleken. */
          if (apexEindBureaublad && apexEindBureaublad !== eindFf.url) {
            fouten.push(`Chrome en Firefox komen op de apex op een ANDERE eindpagina uit: `
              + `${apexEindBureaublad} tegenover ${eindFf.url}`);
          }
        } else {
          fouten.push(`de apex geeft een echte Firefox eindstatus ${eindFf?.status ?? 'geen'} in plaats van een 200`);
        }
      }
    } catch (e) {
      nietGemeten.push(`een echte Firefox op de apex — ${e.message}`);
      console.log(`           NIET GEMETEN — ${e.message}`);
    }
  }
  console.log('');

  if (!BROWSER) {
    console.log('  mobiel: NIET GEMETEN — geen Chrome gevonden');
    nietGemeten.push('de apex met een mobiel profiel — geen Chrome gevonden op deze machine');
  } else {
    try {
      const { MOBIEL } = await import(join(HIER, 'lib', 'echte-browser.mjs'));
      console.log(`  mobiel profiel: ${MOBIEL.naam} — ${MOBIEL.breedte}x${MOBIEL.hoogte}, ratio ${MOBIEL.pixelratio}, aanraakscherm`);
      const uitM = await meetMetEchteBrowser([`https://${APEX}/`, `https://${WWW}/`], {
        browser: BROWSER,
        hostpatroon: new RegExp(APEX.replace(/\./g, '\\.')),
        profiel: MOBIEL,
      });
      for (const u of uitM) {
        console.log(`  ${u.url}`);
        for (const h of u.hops) console.log(`     omleiding  ${h.status}  →  ${h.naar}   (server=${h.server})`);
        if (u.document) console.log(`     document   ${u.document.status}  ${u.document.url}   (server=${u.document.server})`);
        if (!u.hops.length && !u.document) console.log(`     GEEN antwoord${u.fout ? ` — ${u.fout}` : ''}`);
      }

      const apexM = uitM.find((u) => u.url === `https://${APEX}/`);
      const eindM = apexM?.document || null;
      if (!apexM || (!apexM.hops.length && !eindM)) {
        /* Nul antwoorden is een MISLUKTE METING en geen weigering — dezelfde val
           als in sectie 5, en zij is daar al een keer dichtgelopen. */
        nietGemeten.push(`de apex met een mobiel profiel — nul antwoorden (${apexM?.fout || 'geen reden'})`);
        console.log('  NIET GEMETEN — nul antwoorden; dat is geen weigering maar een mislukte meting');
      } else if (eindM && eindM.status >= 400) {
        fouten.push(`de apex weigert een MOBIELE echte browser: eindantwoord ${eindM.status} op ${eindM.url}`);
      } else if (eindM && eindM.status === 200) {
        console.log(`  OORDEEL: een mobiele bezoeker komt op de apex uit op ${eindM.status} bij ${eindM.url}.`);
        /* DE VERGELIJKING MET SECTIE 5 is wat deze meting toevoegt. Zouden
           bureaublad en mobiel op een ANDERE eindpagina uitkomen, dan is dat een
           verborgen tweede site — en geen enkele andere poort hier zou dat zien. */
        const eindD = apexEindBureaublad;
        if (eindD && eindD !== eindM.url) {
          fouten.push(`bureaublad en mobiel komen op een ANDERE eindpagina uit: ${eindD} tegenover ${eindM.url}`);
        }
      } else {
        fouten.push(`de apex geeft een mobiele browser eindstatus ${eindM?.status ?? 'geen'} in plaats van een 200`);
      }

      /* DE CANONICAL op de eindpagina, read-only opgehaald. Een canonical die
         naar een ANDERE host wijst dan de pagina waarop hij staat, haalt de
         indexatie weg bij de host die wel antwoordt. */
      const wwwDoc = uitM.find((u) => u.url === `https://${WWW}/`)?.document || null;
      if (wwwDoc && wwwDoc.status === 200) {
        const r = await fetch(wwwDoc.url, { redirect: 'follow' }).catch(() => null);
        const html = r && r.ok ? await r.text() : null;
        const canon = html ? (html.match(/<link[^>]+rel="canonical"[^>]+href="([^"]+)"/i) || [])[1] : null;
        if (!canon) {
          nietGemeten.push(`de canonical van https://${WWW}/ — niet gevonden in het antwoord`);
          console.log(`  canonical: NIET GEMETEN — geen canonical in het antwoord van https://${WWW}/`);
        } else {
          console.log(`  canonical: ${canon}`);
          if (!canon.includes(WWW)) {
            fouten.push(`de canonical van https://${WWW}/ wijst naar ${canon} en niet naar ${WWW}`);
          }
        }
      }
    } catch (e) {
      nietGemeten.push(`de apex met een mobiel profiel — ${e.message}`);
      console.log(`  NIET GEMETEN — ${e.message}`);
    }
  }
  console.log('');
}

/* ================================================================ rapport */
const bots = rijen.filter((r) => r.laag === 'apex' && /bot/i.test(r.client));
const mensen = rijen.filter((r) => r.laag === 'apex' && !/bot/i.test(r.client));

if (filtertreffers.length) {
  console.log('!! WAT HET BOTFILTER DOET (geen bevinding — zie de kop van dit bestand)');
  console.log(
    `   ${filtertreffers.length} van de ${mensen.length + bots.length} meegegeven User-Agents worden geweigerd ` +
      `(${filtertreffers.map((m) => `${m.naam}: ${m.status}`).join(', ')}).`
  );
  console.log('   Het zijn de VOLLEDIGE browser-UA\'s; curl en de bots komen er met 301 door. Het filter');
  console.log('   herkent dus een vermomming, en dat is zijn werk. Wat een echte browser krijgt: sectie 5.');
  console.log('');
}

console.log('='.repeat(96));
for (const f of fouten) console.log(`  · ${f}`);
for (const a of advies) console.log(`  [advies] ${a}`);
for (const n of nietGemeten) console.log(`  [NIET GEMETEN] ${n}`);
console.log('');
const oordeel = fouten.length ? `FAIL (${fouten.length} bevindingen)`
  : nietGemeten.length ? `PASS op het gemeten deel — ${nietGemeten.length} vraag niet gemeten`
    : 'PASS';
console.log(`EINDOORDEEL HOST = ${oordeel}`);

/* Exitcode 0 bij falen is hier MET OPZET, en dat is de enige poort in deze
   repo waar dat zo is. De oorzaak ligt buiten de repo: de apex wordt door een
   externe hostingomgeving beantwoord en dit script kan die niet wijzigen. Een
   rode exitcode zou de keten van elke release blokkeren op iets wat de release
   niet veroorzaakt en niet kan repareren.

   TOT 3 DECEMBER 2026 WAS DIT DE SCHADEBEPERKING VAN EEN VERKEERDE CONCLUSIE.
   De vier bevindingen die deze uitzondering nodig maakten ("legitiem verkeer
   wordt geweigerd") zijn gemeten en weerlegd: ze kwamen uit de UA-matrix, en
   die matrix meet het botfilter en geen bezoeker. Ze staan nu onder
   `filtertreffers` en niet meer onder `fouten`.

   De uitzondering blijft staan, om een andere reden: wat hier nog FAIL kan
   worden gaat over een EXTERNE host, en die blijft buiten het bereik van deze
   repo. Een NIET GEMETEN telt om dezelfde grond niet als falen — maar hij
   verdwijnt ook niet: hij staat in de uitvoer en in het eindoordeel.

   Met --streng is een bevinding wél hard. Dat is de stand voor wie deze poort
   draait nadat de hosting is overgezet. */
const STRENG = process.argv.includes('--streng');
process.exit(STRENG && fouten.length ? 1 : 0);
