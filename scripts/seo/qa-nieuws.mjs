/* ============================================================================
   VIBE ENERGY — QA VAN HET NIEUWSKANAAL
   ----------------------------------------------------------------------------
   Het nieuwskanaal wordt opgeleverd met NUL gepubliceerde artikelen. Dat is
   geen half werk maar het contract: alleen een mens zet een artikel op
   GOEDGEKEURD, en er is in deze release niets goedgekeurd.

   Dat levert een bewijsprobleem op. Een kanaal zonder artikelen ziet er in de
   poort identiek uit aan een kanaal dat niet werkt. Dit script lost dat op:
   het zet een FIXTURE neer, draait de ECHTE keten, meet de uitkomst, en ruimt
   de fixture daarna weer op.

   DE FIXTURE IS GEEN INHOUD.
   De tekst is zichtbaar een testbericht en de bron heet ook zo. Er wordt hier
   geen marktfeit beweerd en er komt niets van in een commit: de laatste fase
   controleert dat de werkboom na opruimen weer gelijk is aan de staat
   waarin hij begon. Faalt dat, dan faalt dit script.

   Draaien: node scripts/seo/qa-nieuws.mjs
   ============================================================================ */
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const hier = dirname(fileURLToPath(import.meta.url));
const wortel = resolve(hier, '..', '..');

const NIEUWSMAP = resolve(wortel, 'data', 'inhoud', 'nieuws');
const FIXTURE = resolve(NIEUWSMAP, 'qa-fixture-testbericht.json');
const FIXTURE_ROUTE = 'nieuws/qa-fixture-testbericht';

/* De fixture leent het onderwerp van een pagina die echt op INDEX staat. */
const EIGENAAR = 'netcongestie';

/* De TWEEDE fixture. Met één bericht is de gevulde hub niet volledig te meten:
   het uitgelichte bericht verschijnt pas vanaf twee berichten (anders zou de
   pagina hetzelfde bericht twee keer tonen) en de onderwerpenbalk pas vanaf
   twee onderwerpen. Deze fixture leent daarom een ANDER onderwerp en draagt een
   latere datum, zodat hij het uitgelichte bericht wordt. */
const FIXTURE2 = resolve(NIEUWSMAP, 'qa-fixture-tweede-bericht.json');
const FIXTURE2_ROUTE = 'nieuws/qa-fixture-tweede-bericht';
const EIGENAAR2 = 'systeem-energieopslag';

let geslaagd = 0;
const mislukt = [];

/* Alle URL's uit de sitemap, of die nu uit één urlset komt of uit een
   sitemapindex met deelbestanden. */
function alleSitemapUrls() {
  const uit = new Set();
  const top = readFileSync(resolve(wortel, 'sitemap.xml'), 'utf8');
  const locs = (s) => [...s.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  if (!/<sitemapindex\b/.test(top)) {
    for (const l of locs(top)) uit.add(l);
    return uit;
  }
  for (const d of locs(top)) {
    const naam = d.replace(/^https?:\/\/[^/]+\//, '');
    const p = resolve(wortel, naam);
    if (!existsSync(p)) continue;
    for (const l of locs(readFileSync(p, 'utf8'))) uit.add(l);
  }
  return uit;
}

function toets(naam, voorwaarde, toelichting = '') {
  if (voorwaarde) {
    geslaagd += 1;
    console.log(`  PASS  ${naam}`);
  } else {
    mislukt.push(naam + (toelichting ? ` — ${toelichting}` : ''));
    console.log(`  FAIL  ${naam}${toelichting ? ` — ${toelichting}` : ''}`);
  }
}

function draai(script, stil = true, argumenten = []) {
  try {
    const uit = execFileSync('node', [resolve(hier, script), ...argumenten], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    if (!stil) process.stdout.write(uit);
    return { ok: true, uit };
  } catch (e) {
    return { ok: false, uit: (e.stdout || '') + (e.stderr || '') };
  }
}

/* ════════════════════════════════════════════════════════════════════════════
   DE CONVERSIEPAS HOORT BIJ ELKE KETEN DIE PAGINA'S HERSCHRIJFT
   ----------------------------------------------------------------------------
   DIT WAS HET DEFECT DAT HIER DAGEN ROOD STOND, en het is géén verschil tussen
   macOS en Linux — dat was mijn eigen verklaring en zij was onjuist. Gemeten op
   8 december 2026, op macOS én in CI: na de opruimketen van FASE C stonden 418
   pagina's lokaal en ~1.800 in CI gewijzigd, elk met één regel verschil — de
   knop viel terug op `data-cta-origineel` ("/contact", "Laat uw pieken
   doorrekenen") in plaats van de aangesloten conversielink.

   DE OORZAAK IS EEN ONVOLLEDIGE KETEN EN GEEN ONREPRODUCEERBARE GENERATOR. De
   kop van dit bestand zegt "draait de ECHTE keten", en dat was niet waar:
   `scripts/seo/bouw.mjs` heeft tien stappen en dit harnas draaide er vier —
   bouw-routes, genereer, herstel-bestaand en sitemap. `genereer.mjs` schrijft
   elke pagina opnieuw en kent de conversiepas niet, dus verdween die pas bij
   elke draai. De reproduceerbaarheidsstap ervóór was wél groen: die draait
   `bouw.mjs --offline` en dus alle tien. Twee stappen in dezelfde CI-job, twee
   verschillende ketens, en alleen de kortere liet een spoor achter.

   DRIE STAPPEN, EN IK HEB ZE ÉÉN VOOR ÉÉN MOETEN METEN:

     1 `integreer-conversie --schrijf` alleen        → 418 werden 2
       Over bleven kennis/klimaatinstallatie-en-koellast (`product=klimaat` werd
       `product=ems`) en subsidies/sde-plus-plus (`product=` kwam erbij als
       `product=zon`).
     2 met `classificeer --stil` ervóór              → 2 werden 0
       In bouw.mjs is `classificeer` stap 8 en `integreer-conversie` stap 9:
       de eerste LEEST de pagina's inclusief hun knoptekst, de tweede schrijft
       de knop uit die lezing. Zonder de eerste leest de tweede een
       classificatie van vóór de hergeneratie.
     3 met `classificeer --stil` erná                → het REGISTER klopt ook
       Die derde staat in bouw.mjs met een eigen toelichting ("legt de nieuwe
       knoppen vast in cta_actueel") en ontbrak hier een uur lang. Gevolg,
       gemeten: scripts/qa/test/negen-ingangen.test.mjs meldde "Klimaat heeft
       geen zelfstandige ingang … 0 met een contextspecifieke conversieknop",
       terwijl /klimaat-en-koeling op schijf wél de aangesloten knop droeg. De
       pagina was in orde, het register liep één pas achter.
   ══════════════════════════════════════════════════════════════════════════ */
function draaiConversiepas() {
  const k1 = draai('classificeer.mjs', true, ['--stil']);
  if (!k1.ok) return k1;
  const i = draai('integreer-conversie.mjs', true, ['--schrijf']);
  if (!i.ok) return i;
  /* De probleemkiezer staat in bouw.mjs tussen de integratie en de tweede
     classificatie. `genereer.mjs` kent hem niet, dus zonder deze stap haalde
     de opruimketen hem van 2.270 pagina's weg (15 december 2026, gemeten:
     2.270 bestanden, alleen het kiezerblok verdwenen). */
  const k = draai('plaats-kiezer.mjs', true);
  if (!k.ok) return k;
  return draai('classificeer.mjs', true, ['--stil']);
}

function registerVan(route) {
  const reg = JSON.parse(readFileSync(resolve(wortel, 'data', 'seo', 'routes.json'), 'utf8'));
  return reg.routes.find((r) => r.route === route) || null;
}

/* Het redactionele besluit, elke keer vers van schijf. Sinds Release 3.3
   bepaalt de sleutel 'nieuws' of de LEGE hub op INDEX mag; deze QA eist geen
   vaste uitkomst maar toetst dat register en besluit met elkaar kloppen. Zo
   blijft het script geldig als de vrijgave later wordt ingetrokken. */
function besluitNu() {
  const p = resolve(wortel, 'data', 'seo', 'publicatiebesluit.json');
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : { vrijgegeven: {} };
}

/** De werkboomstaat van de gegenereerde uitvoer, zodat opruimen te meten is. */
/* ════════════════════════════════════════════════════════════════════════════
   DE STAAT IS EEN LIJST MÉT INHOUD, EN DAT WAS DE BLINDE VLEK
   ----------------------------------------------------------------------------
   Hier stond alleen de porcelain-LIJST. Die noemt per bestand één letter en een
   pad, dus kon dit harnas een INHOUDSwijziging in een bestand dat al gewijzigd
   was niet zien — en precies dat is er op 8 december 2026 gebeurd. Mijn eigen
   reparatie van de opruimketen was één stap te kort: `data/seo/paginaclassificatie.json`
   stond al op " M" en bleef dat, terwijl de inhoud een pas achterliep. De poort
   meldde PASS en een andere poort (negen-ingangen) viel er een laag verderop op.

   Nu hangt er een inhoudsvingerafdruk aan elk pad: `git status` voor de LIJST,
   en `git diff` per pad voor de INHOUD. Dat is één extra git-aanroep per
   gewijzigd bestand; op een schone boom zijn dat er nul.

   WAAROM `scripts/seo/` ERUIT BLIJFT: wie met een eigen wijziging in de
   generatoren meet, hoort die niet als spoor van dit harnas te zien. De
   UITVOER van die generatoren valt er wel onder, en dat is wat gemeten moet
   worden. */
function werkboomstaat() {
  const regels = execFileSync('git', ['status', '--porcelain'], { cwd: wortel, encoding: 'utf8' })
    .split('\n')
    .filter((r) => r.trim() && !r.includes('scripts/seo/'))
    .sort();
  const uit = [];
  for (const r of regels) {
    const pad = r.slice(3).trim();
    let vinger = 'geen-diff';
    try {
      const diff = execFileSync('git', ['diff', '--no-color', '--', pad], { cwd: wortel, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
      vinger = createHash('sha256').update(diff).digest('hex').slice(0, 16);
    } catch { vinger = 'diff-mislukt'; }
    uit.push(`${r}  ${vinger}`);
  }
  return uit.join('\n');
}

/* ------------------------------------------------------------- de fixture */
function fixture() {
  return {
    _waarschuwing:
      'QA-FIXTURE. Geen redactionele inhoud, geen marktbewering. Wordt door scripts/seo/qa-nieuws.mjs neergezet en weer verwijderd.',
    route: FIXTURE_ROUTE,
    type: 'nieuws',
    titel: 'QA-testbericht van het nieuwskanaal | Vibe',
    beschrijving:
      'Testbericht waarmee de publicatieketen van het nieuwskanaal wordt gemeten. Dit bericht bevat geen marktfeit en hoort niet live te staan.',
    og_titel: 'QA-testbericht van het nieuwskanaal',
    h1: 'QA-testbericht van het nieuwskanaal',
    kruimel_label: 'QA-testbericht',
    lead:
      'Dit is een testbericht. Het staat hier om te meten of de keten van registerrecord naar ' +
      'gepubliceerde pagina, sitemapregel en structured data werkt zoals het contract voorschrijft. ' +
      'Er wordt in dit bericht niets over de markt beweerd.',
    gepubliceerd: '2026-10-10',
    gewijzigd: '2026-10-10',
    redactionele_staat: 'GOEDGEKEURD',
    goedgekeurd_door: 'QA-harnas',
    goedgekeurd_op: '2026-10-10',
    onderwerp_eigenaar: EIGENAAR,
    oplossing_links: ['systeem-energieopslag'],
    kennis_links: ['kennis/netcongestie-uitgelegd'],
    regio_links: [],
    bronnen: [
      {
        naam: 'QA-fixturebron — niet voor publicatie',
        url: 'https://www.acm.nl/',
        datum: '2026-10-10',
        soort: 'TOEZICHTHOUDER',
      },
    ],
    claims: [],
    direct_antwoord: {
      vraag: 'Waar dient dit testbericht voor?',
      antwoord:
        'Dit testbericht meet of het nieuwskanaal van Vibe Energy een goedgekeurd registerrecord ' +
        'omzet naar een gepubliceerde pagina met een zelfverwijzende canonical, een zichtbare ' +
        'publicatiedatum, een zichtbare bronnenlijst met peildatum en een NewsArticle in de ' +
        'structured data. Het bericht bevat zelf geen feit over de energiemarkt.',
      voorbehoud: 'Dit bericht zegt niets over netcongestie, tarieven of regelgeving.',
    },
    secties: [
      {
        soort: 'tekst',
        kop: 'Wat deze fixture meet',
        alineas: [
          'De keten loopt van een registerrecord onder data/inhoud/nieuws naar een pagina die de generator van het SEO-fundament maakt. De sitemap komt uit het routeregister en niet uit de bestandenlijst.',
          'De toestandsmachine laat een artikel alleen door als een mens het heeft goedgekeurd, met naam en datum, en als er minstens een dragende bron onder staat.',
        ],
      },
      {
        soort: 'tekst',
        kop: 'Wat deze fixture niet meet',
        variant: 've-sec--paper ve-sec--line-y',
        alineas: [
          'De fixture zegt niets over de kwaliteit van een echt bericht. Of een onderwerp een eigen pagina verdient is een redactioneel besluit en geen uitkomst van een poort.',
        ],
      },
      {
        soort: 'tekst',
        kop: 'Opruimen',
        alineas: [
          'Na de meting verwijdert het QA-script deze fixture en draait de keten opnieuw, zodat de werkboom weer gelijk is aan de staat van voor de meting.',
        ],
      },
    ],
  };
}

/* De tweede fixture: ander onderwerp, latere datum. Verder identiek van vorm,
   zodat hij dezelfde twaalf voorwaarden van weigerNieuws() haalt. */
function fixture2() {
  const b = fixture();
  return {
    ...b,
    route: FIXTURE2_ROUTE,
    titel: 'Tweede QA-testbericht van het nieuwskanaal | Vibe',
    og_titel: 'Tweede QA-testbericht van het nieuwskanaal',
    h1: 'Tweede QA-testbericht van het nieuwskanaal',
    kruimel_label: 'Tweede QA-testbericht',
    beschrijving:
      'Tweede testbericht waarmee het uitgelichte bericht en de categorie-indeling van de nieuwshub worden gemeten. Geen marktbewering.',
    gepubliceerd: '2026-10-12',
    gewijzigd: '2026-10-12',
    onderwerp_eigenaar: EIGENAAR2,
    direct_antwoord: {
      vraag: 'Waar dient dit tweede testbericht voor?',
      antwoord:
        'Dit bericht bestaat alleen om te meten of de hub met meer dan een bericht het nieuwste ' +
        'bericht uitlicht en de onderwerpen als categorie-indeling toont. Het bevat geen feit over ' +
        'de energiemarkt.',
      voorbehoud: 'Dit bericht zegt niets over netcongestie, tarieven of regelgeving.',
    },
  };
}

function zetFixture(j, pad = FIXTURE) {
  mkdirSync(NIEUWSMAP, { recursive: true });
  writeFileSync(pad, JSON.stringify(j, null, 2) + '\n');
}

function ruimFixtureOp() {
  for (const p of [FIXTURE, FIXTURE2]) if (existsSync(p)) rmSync(p);
  if (existsSync(NIEUWSMAP) && readdirSync(NIEUWSMAP).length === 0) rmSync(NIEUWSMAP, { recursive: true });
}

/* ---------------------------------------------------------- DE GROOTBOEKEN
   Het opruimen van de fixture was niet genoeg, en dat is gemeten.

   De fixture zet de nieuwshub op INDEX. Daardoor krijgt elke pagina
   `/nieuws` in de noscript-navigatie, dus verandert de inhoudshash van alle
   430 pagina's. lib/vingerafdruk.mjs geeft een pagina met een veranderde
   hash de bouwdatum van vandaag en SCHRIJFT die hash plus datum weg in
   data/seo/vingerafdrukken.json — een gecommit bronbestand, geen cache.
   Hetzelfde geldt voor `_gegenereerd` in routes.json, want de routeset
   verandert met twee routes mee.

   Na het opruimen staat de navigatie weer goed en komt de hash terug op de
   gecommitte waarde — maar die wijkt nu af van wat in het grootboek staat.
   Dus luidt het oordeel opnieuw "gewijzigd" en krijgt alles opnieuw de datum
   van vandaag. Gevolg: 356 bestanden vuil met uitsluitend een datumverschil
   (`dateModified` en `lastmod`), zonder dat één letter inhoud verschilt.

   Op de commitdag zelf is dat onzichtbaar, omdat de bouwdatum dan gelijk is
   aan de gecommitte datum. Op elke dag DAARNA faalde FASE C — ook op main,
   zonder dat er iets aan de release mankeerde.

   Daarom zet dit harnas de grootboeken die het zelf aanraakt terug. We
   bewaren de INHOUD zoals die bij het begin van de meting was, niet de staat
   uit HEAD: wie met ongecommitte wijzigingen meet, hoort die ook weer terug
   te krijgen.

   LET OP DE TWEE MOMENTEN. Ze zijn niet uitwisselbaar, ook dat is gemeten.

   · vingerafdrukken.json en routes.json zijn INVOER voor de bouw. Ze moeten
     terug VÓÓR de keten draait, anders leidt genereer.mjs de datums opnieuw
     uit het vervuilde grootboek af.
   · gegenereerd.json is het OPRUIMMANIFEST ("administratie van de vorige
     generatorrun, nodig om een bestand op te ruimen zodra zijn route
     verdwijnt"). Dat moet tijdens de keten juist LEVEND blijven: het is de
     enige plek waar staat dat nieuws.html en nieuws/<fixture>.html zijn
     gegenereerd. Zet je het te vroeg terug, dan weet genereer.mjs niet meer
     dat het die twee moet verwijderen en blijven ze als weesbestanden staan.
     Het gaat dus pas terug NA de keten; het bevat alleen administratie en
     een datum, geen invoer. */
const GROOTBOEKEN_INVOER = ['vingerafdrukken.json', 'routes.json'].map((n) =>
  resolve(wortel, 'data', 'seo', n)
);
const GROOTBOEK_MANIFEST = [resolve(wortel, 'data', 'seo', 'gegenereerd.json')];

function leesGrootboeken(paden) {
  return paden.map((p) => ({ pad: p, inhoud: existsSync(p) ? readFileSync(p, 'utf8') : null }));
}

function herstelGrootboeken(opname) {
  for (const { pad, inhoud } of opname) {
    if (inhoud === null) {
      if (existsSync(pad)) rmSync(pad);
    } else if (!existsSync(pad) || readFileSync(pad, 'utf8') !== inhoud) {
      writeFileSync(pad, inhoud);
    }
  }
}

/* ========================================================================= */
const invoerVoor = leesGrootboeken(GROOTBOEKEN_INVOER);
const manifestVoor = leesGrootboeken(GROOTBOEK_MANIFEST);
const staatVoor = werkboomstaat();
console.log('\nVIBE ENERGY — QA NIEUWSKANAAL');
console.log('='.repeat(72));

try {
  /* ---------------------------------------------------------------- FASE A
     De toestandsmachine. Elke variant hieronder MOET geweigerd worden. Dit is
     de kern van het contract: een artikel promoveert zichzelf niet. */
  console.log('\nFASE A — de toestandsmachine weigert wat niet goedgekeurd is');

  const weigeringen = [
    ['CONCEPT blijft PENDING', { redactionele_staat: 'CONCEPT' }],
    ['TER_REDACTIE blijft PENDING', { redactionele_staat: 'TER_REDACTIE' }],
    ['INGETROKKEN blijft PENDING', { redactionele_staat: 'INGETROKKEN' }],
    ['goedkeuring zonder naam wordt geweigerd', { goedgekeurd_door: '' }],
    ['goedkeuring zonder datum wordt geweigerd', { goedgekeurd_op: '' }],
    ['artikel zonder publicatiedatum wordt geweigerd', { gepubliceerd: '' }],
    ['artikel zonder bron wordt geweigerd', { bronnen: [] }],
    [
      'alleen een marktpartij als bron is niet genoeg',
      { bronnen: [{ naam: 'QA-fixturebron', url: 'https://example.invalid/', datum: '2026-10-10', soort: 'MARKTPARTIJ' }] },
    ],
    [
      'bron zonder raadpleegdatum wordt geweigerd',
      { bronnen: [{ naam: 'QA-fixturebron', url: 'https://www.acm.nl/', datum: '', soort: 'TOEZICHTHOUDER' }] },
    ],
    ['claim zonder bron-URL wordt geweigerd', { claims: [{ tekst: '1 kW', bron: 'x', bron_datum: '2026-10-10' }] }],
    ['onbekende onderwerp-eigenaar wordt geweigerd', { onderwerp_eigenaar: 'bestaat-niet-als-route' }],
    ['onbekende regiocode wordt geweigerd', { regio_links: ['GM9999'] }],
    /* Sinds Release 3.3 is 'nieuws' zelf INDEX (de vrijgegeven lege hub), dus
       die route kan hier niet langer als PENDING voorbeeld dienen. Een
       provincie×familie-route is permanent PENDING op zoekintentiegronden en
       is daarmee het stabiele voorbeeld. */
    ['oplossing_link naar een PENDING-route wordt geweigerd', { oplossing_links: ['regios/drenthe/ems'] }],
  ];

  for (const [naam, patch] of weigeringen) {
    zetFixture({ ...fixture(), ...patch });
    const r = draai('bouw-routes.mjs');
    const rec = registerVan(FIXTURE_ROUTE);
    toets(
      naam,
      r.ok && rec && rec.staat === 'PENDING',
      rec ? `staat=${rec.staat} reden=${String(rec.reden).slice(0, 90)}` : 'route niet in register'
    );
  }

  /* De hub zonder goedgekeurd artikel. Tot Release 3.3 moest hij PENDING
     blijven; sindsdien mag hij op INDEX staan met een LEGE STAAT, maar alleen
     met een expliciete vrijgave in publicatiebesluit.json. De toets volgt die
     vrijgave in plaats van een vaste uitkomst te eisen — zo blijft hij geldig
     of de vrijgave er nu wel of niet is, en betrapt hij een hub die op INDEX
     komt zonder grond. */
  const hubLeeg = registerVan('nieuws');
  const vrijgave = Boolean(besluitNu().vrijgegeven?.nieuws);
  const verwacht = vrijgave ? 'INDEX' : 'PENDING';
  toets(
    vrijgave
      ? 'hub staat op INDEX zonder artikel omdat de lege staat is vrijgegeven'
      : 'hub blijft PENDING zonder goedgekeurd artikel en zonder vrijgave',
    hubLeeg && hubLeeg.staat === verwacht,
    `${hubLeeg?.staat} (vrijgave: ${vrijgave ? 'ja' : 'nee'})`
  );

  /* En de lege staat moet dan ook echt een pagina zijn, geen restant. */
  if (vrijgave) {
    const r = draai('genereer.mjs');
    toets('genereer draait met een lege nieuwshub', r.ok, r.ok ? '' : r.uit.slice(-300));
    const leegHtml = existsSync(resolve(wortel, 'nieuws.html'))
      ? readFileSync(resolve(wortel, 'nieuws.html'), 'utf8')
      : '';
    toets('lege hub is geschreven', !!leegHtml);
    /* De redactienorm stond tot 6 november 2026 ALS TEKST op deze pagina en
       werd hier op het anker id="redactienorm" getoetst. Die norm is interne
       werking en is verhuisd naar intelligence/docs/REDACTIENORM.md. De toets
       is meeverhuisd, niet geschrapt: hij eist nu dat de norm daar compleet
       staat, dat de publieke pagina de interne werking NIET toont, en dat de
       publieke onderwerpenindeling er wel is. Zie
       data/seo/nieuws-architectuur.json, _correctie_op_dit_contract_4. */
    const normPad = resolve(wortel, 'intelligence', 'docs', 'REDACTIENORM.md');
    const normTekst = existsSync(normPad) ? readFileSync(normPad, 'utf8') : '';
    toets('de redactienorm staat intern', !!normTekst, normPad);
    for (const v of ['VRIJGAVE_DOOR_EEN_MENS', 'DRAGENDE_BRON', 'PEILDATUM_PER_CIJFER', 'GELEEND_ONDERWERP']) {
      toets(`interne redactienorm draagt ${v}`, new RegExp(`VOORWAARDE:\\s*${v}\\b`).test(normTekst));
    }
    const leegMain = /<main\b[^>]*>([\s\S]*)<\/main>/i.exec(leegHtml)?.[1] || '';
    for (const zin of ['redactioneel vrijgegeven', 'redactionele staat', 'proces dat zichzelf publiceert',
      'niet automatisch gevuld', 'publicatiebesluit']) {
      toets(`lege hub toont de interne werking niet: '${zin}'`, !leegMain.toLowerCase().includes(zin));
    }
    toets('lege hub draagt de publieke onderwerpenindeling', /id="onderwerpen"/.test(leegHtml));
    toets('lege hub toont geen berichtdatum', !/data-nieuws-datum/.test(leegHtml));
    /* De description mag geen lijst beloven die er niet is. Eerder stond hier
       letterlijk 'nog geen berichten'; dat is de interne toestand in het
       zoekresultaat. 'Binnenkort' zegt hetzelfde tegen een lezer. */
    toets('lege hub belooft geen berichten in de description',
      /<meta name="description" content="[^"]*([Bb]innenkort|[Nn]og geen berichten)/.test(leegHtml));
    toets('lege hub is zelfverwijzend canoniek',
      /<link rel="canonical" href="https:\/\/www\.vibeenergy\.nl\/nieuws"/.test(leegHtml));
    toets('lege hub is indexeerbaar', !/noindex/.test(leegHtml));
    toets('lege hub heeft een conversiepad', /href="\/contact"/.test(leegHtml));
    toets('lege hub linkt naar minstens twee andere pagina\'s',
      new Set([...leegHtml.matchAll(/href="\/([a-z0-9-]+)"/g)].map((m) => m[1]).filter((p) => p !== 'nieuws')).size >= 2);
  }

  /* ---------------------------------------------------------------- FASE B
     De geldige fixture gaat door de hele keten. */
  console.log('\nFASE B — een goedgekeurd artikel wordt volledig gepubliceerd');

  zetFixture(fixture());
  const a = draai('bouw-routes.mjs');
  toets('bouw-routes draait', a.ok, a.ok ? '' : a.uit.slice(0, 200));

  const rec = registerVan(FIXTURE_ROUTE);
  toets('artikel staat op INDEX', rec && rec.staat === 'INDEX', rec ? `${rec.staat}: ${rec.reden}` : 'niet gevonden');
  toets('register noemt de goedkeurder', !!rec && /QA-harnas/.test(rec.reden || ''), rec?.reden);

  const hub = registerVan('nieuws');
  toets('hub staat op INDEX', hub && hub.staat === 'INDEX', hub ? `${hub.staat}: ${hub.reden}` : 'niet gevonden');

  const g = draai('genereer.mjs');
  toets('genereer draait', g.ok, g.ok ? '' : g.uit.slice(-400));

  const h = draai('herstel-bestaand.mjs');
  toets('herstel-bestaand draait', h.ok, h.ok ? '' : h.uit.slice(-300));

  const c = draaiConversiepas();
  toets('conversiepas draait', c.ok, c.ok ? '' : c.uit.slice(-300));

  const s = draai('sitemap.mjs');
  toets('sitemap draait', s.ok, s.ok ? '' : s.uit.slice(-300));

  const artikelPad = resolve(wortel, `${FIXTURE_ROUTE}.html`);
  const hubPad = resolve(wortel, 'nieuws.html');
  toets('artikelbestand bestaat', existsSync(artikelPad), artikelPad);
  toets('hubbestand bestaat', existsSync(hubPad), hubPad);

  const html = existsSync(artikelPad) ? readFileSync(artikelPad, 'utf8') : '';
  const hubHtml = existsSync(hubPad) ? readFileSync(hubPad, 'utf8') : '';

  toets(
    'canonical is zelfverwijzend',
    html.includes(`<link rel="canonical" href="https://www.vibeenergy.nl/${FIXTURE_ROUTE}">`),
    'canonical mag nooit naar de onderwerp-eigenaar wijzen'
  );
  toets('pagina staat op index, follow', /<meta name="robots" content="index, follow">/.test(html));
  toets('NewsArticle in de JSON-LD', /"@type":"NewsArticle"/.test(html));
  toets('datePublished in de JSON-LD', /"datePublished":"2026-10-10"/.test(html));
  toets('citation met de bron-URL', /"citation"/.test(html) && html.includes('https://www.acm.nl/'));
  toets('isBasedOn verwijst naar de onderwerp-eigenaar', html.includes(`"isBasedOn":"https://www.vibeenergy.nl/${EIGENAAR}"`));
  toets('zichtbare publicatiedatum', /data-nieuws-datum/.test(html) && />Gepubliceerd op 2026-10-10</.test(html));
  toets('zichtbare bronnensectie met peildatum', /id="bronnen"/.test(html) && /geraadpleegd op 2026-10-10/.test(html));
  toets('link naar de onderwerp-eigenaar', html.includes(`href="/${EIGENAAR}"`));
  toets('link naar de verwante kennispagina', html.includes('href="/kennis/netcongestie-uitgelegd"'));
  toets('kruimelpad via Nieuws', /href="\/nieuws"/.test(html) && /aria-current="page"/.test(html));
  toets('conversie naar contact', html.includes('href="/contact"'));

  toets('hub linkt naar het artikel', hubHtml.includes(`href="/${FIXTURE_ROUTE}"`));
  toets('hub groepeert op onderwerp', hubHtml.includes(`id="onderwerp-${EIGENAAR}"`));

  /* Wat de bezoeker van een bericht ziet op de hub: de huiskaart met beeldvlak
     (.ve-proj), de samenvatting en een leesbare datum. Zonder deze toetsen kan
     de kaart stilletjes terugvallen op een kale link zonder dat iets rood wordt. */
  toets('hub toont het bericht als kaart in de huisvorm', /class="ve-proj"/.test(hubHtml));
  toets('hub toont de samenvatting van het bericht', hubHtml.includes('Testbericht waarmee de publicatieketen'));
  toets(
    'hub toont een leesbare publicatiedatum',
    /<time datetime="2026-10-10">10 oktober 2026<\/time>/.test(hubHtml)
  );
  toets('hub licht met een enkel bericht niets uit', !/id="uitgelicht"/.test(hubHtml));

  /* Sinds Release 3.1 is sitemap.xml een sitemapINDEX en staan de URL's in
     deelbestanden. Deze toets keek alleen in sitemap.xml en vond daar nog
     twee <loc>-regels die naar de deelbestanden wijzen — en meldde terecht
     dat het artikel ontbrak. Lees de hele set, niet alleen de index. */
  const sitemapUrls = alleSitemapUrls();
  toets('artikel in de sitemap', sitemapUrls.has(`https://www.vibeenergy.nl/${FIXTURE_ROUTE}`));
  toets('hub in de sitemap', sitemapUrls.has('https://www.vibeenergy.nl/nieuws'));

  /* De navigatie: nu de hub INDEX is, hoort /nieuws in de noscript-navigatie
     van zowel een gegenereerde als een bestaande pagina te staan. */
  const regioHtml = readFileSync(resolve(wortel, 'regios.html'), 'utf8');
  const indexHtml = readFileSync(resolve(wortel, 'index.html'), 'utf8');
  toets('gegenereerde pagina heeft /nieuws in de navigatie', /<noscript[\s\S]*?href="\/nieuws"[\s\S]*?<\/noscript>/.test(regioHtml));
  toets('bestaande pagina heeft /nieuws in de navigatie', /<noscript[\s\S]*?href="\/nieuws"[\s\S]*?<\/noscript>/.test(indexHtml));

  /* De poort moet dit alles goedkeuren. Tot Release 3.3 hoorde poort 16 hier
     te KLAGEN dat vibe/chrome.js de zichtbare navigatielink miste — dat was
     het openstaande opleverpunt. Die link is bij de activering van de lege hub
     gezet, dus de toets is omgedraaid: hij eist nu dat de bevinding WEG is én
     dat de link er echt staat. Niet geschrapt, want de eis zelf blijft: het
     kanaal mag niet live staan zonder dat een bezoeker het kan vinden. */
  const p = draai('audit.mjs');
  const poort16 = /16 Nieuwskanaal\s+(PASS|FAIL)\s+(.*)/.exec(p.uit);
  toets('poort 16 meet het artikel', !!poort16 && /1 gepubliceerd artikel/.test(poort16[2]), poort16 ? poort16[2] : 'poort 16 niet gevonden');
  const chromeJs = readFileSync(resolve(wortel, 'vibe', 'chrome.js'), 'utf8');
  toets(
    'vibe/chrome.js draagt de zichtbare /nieuws-link',
    /href="\/nieuws"|'\/nieuws'/.test(chromeJs),
    'zonder deze link kan het kanaal live staan zonder dat een bezoeker het kan vinden'
  );
  toets(
    'poort 16 klaagt niet meer over de ontbrekende navigatielink',
    !/chrome\.js heeft geen \/nieuws-link/.test(p.uit),
    'de bevinding hoort te verdwijnen zodra de link er staat'
  );

  /* --------------------------------------------------------------- FASE B2
     Met twee berichten hoort de hub het NIEUWSTE bericht uit te lichten en de
     onderwerpen als categorie-indeling te tonen. Met één bericht is dat niet
     te meten: het uitgelichte blok verschijnt pas vanaf twee berichten, want
     anders zou de pagina hetzelfde bericht twee keer tonen. */
  console.log('\nFASE B2 — met twee berichten licht de hub het nieuwste uit');

  zetFixture(fixture2(), FIXTURE2);
  const b2 = draai('bouw-routes.mjs');
  toets('bouw-routes draait met twee berichten', b2.ok, b2.ok ? '' : b2.uit.slice(0, 200));
  const rec2 = registerVan(FIXTURE2_ROUTE);
  toets(
    'tweede artikel staat op INDEX',
    rec2 && rec2.staat === 'INDEX',
    rec2 ? `${rec2.staat}: ${rec2.reden}` : 'niet gevonden'
  );

  const g2 = draai('genereer.mjs');
  toets('genereer draait met twee berichten', g2.ok, g2.ok ? '' : g2.uit.slice(-400));

  const c2 = draaiConversiepas();
  toets('conversiepas draait met twee berichten', c2.ok, c2.ok ? '' : c2.uit.slice(-300));

  const hub2 = existsSync(hubPad) ? readFileSync(hubPad, 'utf8') : '';
  toets('hub licht een bericht uit', /id="uitgelicht"/.test(hub2));
  toets(
    'het uitgelichte bericht is het nieuwste',
    /id="uitgelicht"[\s\S]*?href="\/nieuws\/qa-fixture-tweede-bericht"/.test(hub2)
  );
  toets(
    'hub toont beide onderwerpen als categorie',
    hub2.includes(`id="onderwerp-${EIGENAAR}"`) && hub2.includes(`id="onderwerp-${EIGENAAR2}"`)
  );
  toets('hub draagt de onderwerpenbalk', /class="nw-chips"/.test(hub2));
  toets('de onderwerpenbalk telt de berichten per onderwerp', /nw-chip"[^>]*>[^<]*\(1\)</.test(hub2));
  toets(
    'hub linkt naar beide berichten',
    hub2.includes(`href="/${FIXTURE_ROUTE}"`) && hub2.includes(`href="/${FIXTURE2_ROUTE}"`)
  );

  const p2 = draai('audit.mjs');
  const poort16b = /16 Nieuwskanaal\s+(PASS|FAIL)\s+(.*)/.exec(p2.uit);
  toets(
    'poort 16 blijft groen met twee berichten',
    !!poort16b && poort16b[1] === 'PASS',
    poort16b ? poort16b[2] : 'poort 16 niet gevonden'
  );

  /* ---------------------------------------------------------------- FASE C */
  console.log('\nFASE C — opruimen laat geen spoor achter');
} finally {
  ruimFixtureOp();
  /* De invoergrootboeken terug VÓÓR de keten: genereer.mjs leidt de
     wijzigingsdatum van elke pagina uit vingerafdrukken.json af, dus een
     herstel ná de bouw zou de datums op schijf laten staan. */
  herstelGrootboeken(invoerVoor);
  const r1 = draai('bouw-routes.mjs');
  const r2 = draai('genereer.mjs');
  const r3 = draai('herstel-bestaand.mjs');
  /* DE CONVERSIEPAS HOORT HIER, en zonder haar liet dit harnas 418 pagina's
     lokaal en ~1.800 in CI gewijzigd achter — zie het blok bij
     `draaiConversiepas()`. Zij staat NA herstel-bestaand en VÓÓR sitemap,
     dezelfde plek als in de tien stappen van bouw.mjs: zij leest de
     classificatie en schrijft op de knoppen van pagina's die er dan al staan. */
  const rc = draaiConversiepas();
  const r4 = draai('sitemap.mjs');
  /* Het manifest pas NU terug: de keten hierboven had het nog nodig om de
     twee fixturepagina's als wees te herkennen en te verwijderen. */
  herstelGrootboeken(manifestVoor);
  const alleOk = r1.ok && r2.ok && r3.ok && rc.ok && r4.ok;
  toets('keten draait na opruimen', alleOk, alleOk ? '' : [r1, r2, r3, rc, r4].filter((x) => !x.ok).map((x) => x.uit.slice(-200)).join(' | '));
  toets('artikelbestand is opgeruimd', !existsSync(resolve(wortel, `${FIXTURE_ROUTE}.html`)));
  /* Sinds Release 3.3 hoort nieuws.html NA het opruimen te BESTAAN — als lege
     staat — zolang de vrijgave in publicatiebesluit.json staat. Is er geen
     vrijgave, dan hoort het bestand juist weg te zijn. De toets volgt het
     besluit in plaats van een vaste uitkomst. */
  const vrijgaveNa = Boolean(besluitNu().vrijgegeven?.nieuws);
  const hubBestaatNa = existsSync(resolve(wortel, 'nieuws.html'));
  toets(
    vrijgaveNa
      ? 'hubbestand staat er weer als lege staat'
      : 'hubbestand is opgeruimd',
    hubBestaatNa === vrijgaveNa,
    `bestand ${hubBestaatNa ? 'aanwezig' : 'weg'}, vrijgave ${vrijgaveNa ? 'ja' : 'nee'}`
  );
  if (vrijgaveNa && hubBestaatNa) {
    const na = readFileSync(resolve(wortel, 'nieuws.html'), 'utf8');
    toets('de teruggezette hub is weer de lege staat', /id="onderwerpen"/.test(na));
    toets('de teruggezette hub noemt de fixture niet', !/qa-fixture/i.test(na));
  }
  const staatNa = werkboomstaat();
  toets('werkboom is weer als voor de meting', staatNa === staatVoor, staatNa === staatVoor ? '' : `voor:\n${staatVoor}\nna:\n${staatNa}`);
}

console.log('');
console.log('-'.repeat(72));
console.log(`geslaagd: ${geslaagd}   mislukt: ${mislukt.length}`);
if (mislukt.length) {
  for (const m of mislukt) console.log(`  FAIL ${m}`);
  console.log('EINDOORDEEL QA NIEUWSKANAAL = FAIL');
  process.exit(1);
}
console.log('EINDOORDEEL QA NIEUWSKANAAL = PASS');
