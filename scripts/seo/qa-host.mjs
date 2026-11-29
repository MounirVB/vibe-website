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

   Het is dus geen versiegrens maar een PATROONTREFFER op de UA-string, en
   vermoedelijk een verouderde WAF- of blocklistregel. Twee gevolgen:

   1 · Vrijwel elke echte Chrome-bezoeker die `vibeenergy.nl` zonder www
       intypt of via een oude link binnenkomt, krijgt 403. Echte Chrome stuurt
       altijd een vierdelige versie.
   2 · Googlebot en Bingbot komen er WEL door met 301. Er is dus geen
       SEO-signaal en geen enkel SEO-instrument ziet dit. Juist daarom stond
       het in geen enkele audit: de non-www-host draagt 136 van de 472
       gemeten klikken, en dat verkeer verdwijnt stil.

   LET OP — een eerdere versie van dit onderzoek noemde dit "de apex geeft 400
   aan moderne Firefox" en meldde dat Chrome 301 kreeg. Dat was twee keer fout:
   de grens is geen versie, en de Chrome-meting gebruikte een tweedelige
   versiestring die geen echte browser verstuurt. De werkelijke impact is
   grofweg alle Chrome-bezoekers, niet een deel van de Firefox-bezoekers.

   Dit script WIJZIGT NIETS. Het meet, en het is bedoeld om te blijven draaien
   nadat het herstel is doorgevoerd — als regressietest.

   Draaien:
     node scripts/seo/qa-host.mjs
     node scripts/seo/qa-host.mjs --host vibeenergy.nl --www www.vibeenergy.nl
     node scripts/seo/qa-host.mjs --staging  (alleen de www-host toetsen)
   ========================================================================== */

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

console.log('HOSTCANONICALISATIE — apex, www en de user-agentmatrix');
console.log('='.repeat(96));
console.log(`apex: ${APEX}   www: ${WWW}${ALLEEN_WWW ? '   (alleen www getoetst)' : ''}`);
console.log('');

/* ---------------------------------------------------- 1 · de UA-matrix op / */
if (!ALLEEN_WWW) {
  console.log('1 · De apex per client (verwacht: 301 naar www, voor ELKE client)');
  console.log('-'.repeat(96));
  for (const [naam, ua] of CLIENTS) {
    const r = await meet(`https://${APEX}/`, ua);
    const goed = r.status === 301 || r.status === 308;
    rijen.push({ laag: 'apex', client: naam, ...r, goed });
    console.log(`  ${naam.padEnd(20)} ${String(r.status).padEnd(5)} ${r.locatie || r.fout || ''}`);
    if (!goed) {
      fouten.push(
        `apex geeft ${r.status} aan '${naam}' in plaats van een 301 naar https://${WWW}/ — legitiem verkeer wordt geweigerd`
      );
    }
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

/* ================================================================ rapport */
const bots = rijen.filter((r) => r.laag === 'apex' && /bot/i.test(r.client));
const mensen = rijen.filter((r) => r.laag === 'apex' && !/bot/i.test(r.client));
const botsGoed = bots.length > 0 && bots.every((r) => r.goed);
const mensenStuk = mensen.filter((r) => !r.goed);

if (botsGoed && mensenStuk.length) {
  console.log('!! DE SCHERPSTE BEVINDING');
  console.log(
    `   De zoekmachines komen er WEL door (${bots.map((b) => b.client).join(', ')}: 301) en ` +
      `${mensenStuk.length} van de ${mensen.length} echte clients NIET ` +
      `(${mensenStuk.map((m) => `${m.client}: ${m.status}`).join(', ')}).`
  );
  console.log('   Daarom ziet geen enkel SEO-instrument dit, en verdwijnt het verkeer stil.');
  console.log('');
}

console.log('='.repeat(96));
for (const f of fouten) console.log(`  · ${f}`);
for (const a of advies) console.log(`  [advies] ${a}`);
console.log('');
console.log(`EINDOORDEEL HOST = ${fouten.length === 0 ? 'PASS' : `FAIL (${fouten.length} bevindingen)`}`);

/* Exitcode 0 bij falen is hier MET OPZET, en dat is de enige poort in deze
   repo waar dat zo is. De oorzaak ligt buiten de repo: de apex wordt door een
   externe hostingomgeving beantwoord en dit script kan die niet wijzigen. Een
   rode exitcode zou de keten van elke release blokkeren op iets wat de release
   niet veroorzaakt en niet kan repareren. De bevinding staat in de uitvoer en
   hoort in het uitrolplan, niet in de buildstatus.

   Draai hem met --streng zodra het herstel is doorgevoerd; dan is een
   terugval wél een regressie van deze repo. */
const STRENG = process.argv.includes('--streng');
process.exit(STRENG && fouten.length ? 1 : 0);
