#!/usr/bin/env node
/* ============================================================================
   MUTATIEPROEF — vangen de toetsen de fouten die ertoe doen?
   ----------------------------------------------------------------------------
   node scripts/mutatieproef.mjs [--groep kritiek] [--alleen K01,B02]
                                 [--toon-overlevers] [--kopie]

   EEN GROENE TOETSENSUITE BEWIJST NIETS over wat zij niet toetst. Deze proef
   draait het om: zij BREEKT de code met opzet en kijkt of de suite rood
   wordt. Blijft hij groen, dan is die regel code niet gedekt — hoeveel
   toetsen er ook omheen staan.

   DE MUTATIES ZIJN MET DE HAND GEKOZEN, niet automatisch gegenereerd. Een
   generator maakt duizenden mutaties waarvan de meeste niets betekenen (een
   logregel, een foutmelding) en de uitkomst is een percentage waar niemand
   iets mee kan. Hier staat per mutatie WAT er kapot gaat en WAAROM dat erg
   is. Dertig mutaties die elk een belofte van het product raken, zeggen meer
   dan drieduizend willekeurige.

   DE KRITIEKE GROEP MOET OP 100 % STAAN. Dat zijn de regels waarop het
   product zijn geloofwaardigheid bouwt: geen dak toerekenen dat niet van u
   is, geen bron zonder gebruiksrecht, geen link zonder handtekening, geen
   verbruiksgegeven vragen. Een overlever daar is geen statistiek maar een
   gat.

   HOE HET WERKT, EN WAAROM IN EEN KOPIE.
   Elke mutatie is een letterlijke tekstvervanging in een bronbestand. Dat
   gebeurt NIET in de werkboom maar in een wegwerpkopie van de repository.

   De eerste versie muteerde wél in de werkboom, met try/finally en
   signaalafhandelaars om terug te zetten. Dat was niet genoeg: de proef duurt
   langer dan tien minuten, werd door een harde time-out gedood, en SIGKILL is
   niet af te vangen. Gevolg, twee keer gemeten: de mutatie `if (false)` bleef
   in api/rapport/aanvraag.js staan — de honeypot stond uit en de hele
   toetsensuite was rood zonder dat zichtbaar was waarom.

   Een gereedschap dat de broncode kan slopen wanneer het zelf wordt
   afgebroken, hoort niet aan de broncode te komen. In een kopie kan een
   afbreking hooguit een map in /tmp achterlaten.
   ========================================================================== */
import {
  readFileSync, writeFileSync, mkdtempSync, rmSync, cpSync, existsSync, symlinkSync,
  readdirSync, mkdirSync,
} from 'node:fs';
import { AANVULLENDE_MUTATIES, AANVULLENDE_BUNDELS } from './qa/mutatie-aanvullingen.mjs';
/* DE ACHTTIEN KLASSEN VAN §63. De bestaande set dekte er drie;
   `mutatie-klassen-63.mjs` draagt de mutaties van de klassen die daarna zijn
   gedekt en noemt met evenveel nadruk de klassen die nog ONGEDEKT zijn, met de
   reden. Die laatste lijst wordt onderaan afgedrukt: §63 eist dat iedere
   overgeslagen of niet-detecteerbare mutatie AFZONDERLIJK wordt gerapporteerd,
   en dat geldt ook voor een klasse waarvoor nog geen mutatie bestaat. Zonder
   die lijst leest '16 van de 18' als een percentage zonder noemer. Hier staat
   geen aantal: `KLASSEN_63_ONGEDEKT` is de noemer en wordt uitgerekend. */
import { KLASSEN_63, KLASSEN_63_BUNDELS, KLASSEN_63_ONGEDEKT } from './qa/mutatie-klassen-63.mjs';
import { spawnSync, execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { argv, exit } from 'node:process';

const HIER = dirname(fileURLToPath(import.meta.url));
const ECHT = join(HIER, '..');

/* DE WEGWERPKOPIE. `git archive` zou netter zijn maar neemt alleen gevolgde
   bestanden mee; dan mist de kopie node_modules en draait er niets. Daarom
   een kopie van wat de toetsen nodig hebben, met node_modules als SYMLINK —
   kopiëren daarvan kost minuten en levert niets op. */
const KOPIEER = [
  'scripts', 'api', 'data', 'aanvraag', 'beheer', 'vibe', 'package.json',
  /* `docs` EN `railpack.json` HOREN ERIN SINDS 5 DECEMBER 2026, en de reden is
     de §63-klasse PUBLICATIEPOORTEN. `scripts/publiek-artefact.mjs` is zelf een
     poort: hij leest `railpack.json` en vergelijkt de excludelijst daar met de
     allowlist in zijn eigen bron. Zonder dat bestand meldt hij "railpack.json
     ontbreekt" en is hij rood vóór er iets gemuteerd is.
     `scripts/release/test/beheerpoort.test.mjs` leest daarbij de VASTGELEGDE
     keuze uit `docs/strategisch-dossier/beheervariant.json` en het bouwcontract
     ernaast; zonder `docs` valt die bundel om op zijn eigen voorwaarde.
     Gemeten omvang: docs 4,1 MB in 103 bestanden. */
  'docs', 'railpack.json',
];

/* DE PAGINALAAG HOORT ER OOK IN, en dat is op 4 december 2026 gebleken.
   Twee §63-mutatieklassen leunen op SEO-bundels — `cta-nulmeting.test.mjs` en
   `integratie-duurzaamheid.test.mjs` — en die lezen de GEGENEREERDE HTML van de
   site, niet alleen een register in `data/`. Zonder deze mappen was de kopie
   zonder pagina's, waren beide bundels daar rood, en weigerde de hele proef te
   draaien met "de suite is al rood voordat er iets gemuteerd is".

   Die weigering is juist — een mutatieproef op een rode suite meet niets, want
   elke mutatie lijkt dan gevangen. Maar de oorzaak lag in de kopie en niet in de
   code: dezelfde bundels zijn in de werkboom groen.

   Gemeten omvang: 448 HTML-bestanden, samen 12 MB. Dat is een seconde kopiëren.
   De 45 MB aan afbeeldingen in `assets/` blijft er bewust buiten: geen enkele
   toets leest een PNG, en een mutatieproef die tientallen megabytes beeld
   verplaatst wordt niet meer gedraaid. */
const KOPIEER_PAGINAS = ['regios', 'kennis', 'sectoren', 'toepassingen'];
const KOPPEL = ['api/node_modules', 'node_modules'];

let WORTEL = ECHT;
let werkmap = null;
let indexspiegel = { ok: false, waarom: 'nog niet gemaakt' };

function maakKopie() {
  werkmap = mkdtempSync(join(tmpdir(), 'vibe-mutatie-'));
  const doel = join(werkmap, 'repo');
  for (const naam of [...KOPIEER, ...KOPIEER_PAGINAS]) {
    const van = join(ECHT, naam);
    if (!existsSync(van)) continue;
    cpSync(van, join(doel, naam), {
      recursive: true,
      filter: (bron) => !bron.includes('node_modules'),
    });
  }
  /* De wortelpagina's apart: zij liggen los naast de mappen hierboven, en een
     `cpSync` van de hele wortel zou .git, uitvoer/ en assets/ meenemen. */
  for (const naam of readdirSync(ECHT)) {
    if (!naam.endsWith('.html')) continue;
    cpSync(join(ECHT, naam), join(doel, naam));
  }
  /* En de drie losse artefacten die de SEO-bundels lezen. */
  for (const naam of ['robots.txt', 'sitemap.xml', 'sitemap-regios.xml', 'sitemap-nationaal.xml']) {
    const van = join(ECHT, naam);
    if (existsSync(van)) cpSync(van, join(doel, naam));
  }
  for (const naam of KOPPEL) {
    const van = join(ECHT, naam);
    if (!existsSync(van)) continue;
    try { symlinkSync(van, join(doel, naam), 'dir'); } catch { /* bestaat al */ }
  }
  indexspiegel = spiegelGitIndex(doel);
  return doel;
}

/* ============================================================================
   DE GIT-INDEXSPIEGEL — WAAROM DE KOPIE EEN EIGEN GIT-INDEX KRIJGT
   ----------------------------------------------------------------------------
   `scripts/publiek-artefact.mjs` bepaalt de publieke set uit `git ls-files`:
   de GEVOLGDE boom, niet de bestanden op schijf. In een wegwerpkopie zonder
   git-index geeft dat commando "not a git repository", de poort stopt met
   exit 1 en elke bundel die haar aanroept is rood vóór er iets gemuteerd is.
   Dat was de vastgelegde grond waarom de §63-klasse PUBLICATIEPOORTEN ongedekt
   bleef.

   WAT HIER WEL EN NIET WORDT GESPIEGELD, want dat verschil is het hele punt:

     · de PADEN komen uit `git ls-files` van de echte boom — dezelfde vraag die
       de poort stelt;
     · er wordt alleen een pad in de index gezet dat OOK IN DE KOPIE BESTAAT.
       Zou de hele lijst erin gaan, dan zou de poort controle 6 ("elk publiek
       pad is een bestaand gewoon bestand") op de 336 niet gekopieerde
       afbeeldingen laten falen, en dan meet zij de kopie in plaats van de code;
     · de MAPPENVORM wordt wél volledig gespiegeld, als lege mappen. De poort
       vraagt met `statSync(...).isDirectory()` of een intern wortelpad een map
       is, en bouwt daar `<map>/**` van. Zonder `uitvoer/`, `intelligence/` en
       `.github/` zou die excludelijst korter zijn dan die in `railpack.json`
       en viel controle 4 om op de kopie;
     · de INHOUD van de blobs wordt niet gespiegeld: elk pad krijgt dezelfde
       lege blob. `git ls-files` leest alleen namen uit de index. Een poort die
       bestandsinhoud VIA git zou opvragen (`git show`, `git cat-file`) meet
       hier dus niets — die bestaat vandaag niet, en als zij er komt hoort dat
       hier te worden opgelost en niet stil te worden aangenomen.

   Een kopie zonder deze spiegel mat iets anders dan de echte boom. Dat is
   precies de valkuil die dit bestand elders bestrijdt: een poort die zijn eigen
   omgeving meet in plaats van de code.
   ========================================================================== */
function spiegelGitIndex(doel) {
  let getrackt;
  try {
    getrackt = execFileSync('git', ['-C', ECHT, 'ls-files', '-z'], {
      encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
    }).split('\0').filter(Boolean);
  } catch (e) {
    return { ok: false, waarom: `git ls-files in de echte boom faalde: ${e.message.split('\n')[0]}` };
  }

  /* De mappenvorm eerst: elke map waarin een gevolgd bestand ligt, bestaat ook
     in de kopie — ook wanneer de inhoud niet is meegekomen. */
  for (const pad of getrackt) {
    const map = dirname(pad);
    if (map && map !== '.') {
      try { mkdirSync(join(doel, map), { recursive: true }); } catch { /* bestaat al */ }
    }
  }

  const aanwezig = getrackt.filter((p) => existsSync(join(doel, p)));
  try {
    execFileSync('git', ['-C', doel, 'init', '-q'], { encoding: 'utf8' });
    const leeg = execFileSync('git', ['-C', doel, 'hash-object', '-w', '--stdin'], {
      input: '', encoding: 'utf8',
    }).trim();
    const regels = aanwezig.map((p) => `100644 ${leeg}\t${p}`).join('\0');
    execFileSync('git', ['-C', doel, 'update-index', '-z', '--index-info'], {
      input: `${regels}\0`, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
    });
  } catch (e) {
    return { ok: false, waarom: `de index van de kopie is niet te vullen: ${e.message.split('\n')[0]}` };
  }
  return { ok: true, getrackt: getrackt.length, gespiegeld: aanwezig.length };
}

function ruimKopieOp() {
  if (!werkmap) return;
  try { rmSync(werkmap, { recursive: true, force: true }); } catch { /* laat staan */ }
  werkmap = null;
}

const vlag = (n, d) => {
  const i = argv.indexOf(`--${n}`);
  return i === -1 ? d : argv[i + 1];
};
const heeft = (n) => argv.includes(`--${n}`);

/* De toetsenbundels. Een mutatie draait alleen de bundel die hem hoort te
   vangen; de hele suite draaien kost dertig keer zoveel tijd en voegt niets
   toe — wat elders faalt, hoort daar een eigen mutatie te hebben. */
/* Hoe lang één toetsenbundel mag duren onder een mutatie.
   Normaal is dat onder de minuut. Tien minuten — de eerste waarde — betekent
   dat één hangende mutatie de hele proef tien minuten stillegt, en dat is
   gebeurd. Drie minuten is ruim drie keer de normale duur en snel genoeg om
   een hanger als hanger te herkennen. */
const BUNDEL_TIJDSLIMIET_MS = 180000;

const BUNDELS = {
  ...AANVULLENDE_BUNDELS,
  ...KLASSEN_63_BUNDELS,
  rapport: 'scripts/rapport/test/rapport.test.mjs',
  uitgifte: 'scripts/rapport/test/uitgifte.test.mjs',
  licentiepoort: 'scripts/rapport/test/licentiepoort.test.mjs',
  keten: 'api/test/rapportketen.test.mjs',
  beheer: 'api/test/beheer.test.mjs',
  toerekening: 'scripts/rapport/test/toerekening.test.mjs',
  financieel: 'scripts/rapport/test/financieel.test.mjs',
  oplossingen: 'scripts/rapport/test/oplossingen.test.mjs',
  portefeuille: 'scripts/rapport/test/portefeuille.test.mjs',
  integratie: 'scripts/rapport/test/integratiebeheer.test.mjs',
};

/* ==========================================================================
   DE MUTATIES
   groep 'kritiek' = een belofte aan de klant of een wettelijke grens.
   groep 'belangrijk' = een regel die het product bruikbaar houdt.
   ========================================================================== */
const MUTATIES = [
  /* ---- A1.7 · het dak is niet van iedereen -------------------------- */
  {
    id: 'K01', groep: 'kritiek', bundels: ['rapport', 'toerekening'],
    waarom: 'de engine volgt de toerekening niet: het dak van een complex gaat naar een appartement',
    bestand: 'scripts/rapport/engine.mjs',
    van: '  return !toerekening.dak.magToerekenen;',
    naar: '  return false;',
  },
  {
    id: 'K01b', groep: 'kritiek', bundels: ['rapport'],
    waarom: 'een ontbrekende toerekening wordt gelezen als toestemming',
    bestand: 'scripts/rapport/engine.mjs',
    van: '  if (!toerekening || !toerekening.dak) return true;',
    naar: '  if (!toerekening || !toerekening.dak) return false;',
  },
  {
    id: 'K02', groep: 'kritiek', bundels: ['toerekening'],
    waarom: 'een onbekende rol telt als iemand die over het dak beschikt',
    bestand: 'scripts/rapport/toerekening.mjs',
    van: "const beschiktOverDak = !!rolInfo?.beslist_over?.includes('dak');",
    naar: 'const beschiktOverDak = true;',
  },

  /* ---- A1.1 · wij vragen geen verbruiksgegevens ---------------------- */
  {
    id: 'K03', groep: 'kritiek', bundels: ['keten'],
    waarom: 'de aanvraagroute accepteert jaarverbruik, kwartierdata en EAN',
    bestand: 'scripts/rapport/contracten.mjs',
    van: "  'jaarverbruik', 'aansluitwaarde', 'kwartierdata', 'ean', 'verbruik',",
    naar: "  'nooit_voorkomend_veld_xyz',",
  },
  {
    id: 'K04', groep: 'kritiek', bundels: ['keten', 'rapport'],
    waarom: 'een aanvraag mag een willekeurig bestand van de server laten lezen',
    bestand: 'scripts/rapport/contracten.mjs',
    van: "  'portefeuille_bestand', 'bestandspad', 'pad', 'bestand',",
    naar: "  'nooit_voorkomend_veld_abc',",
  },
  {
    id: 'K05', groep: 'kritiek', bundels: ['rapport'],
    waarom: 'de engine leest alsnog een bestand op aanwijzing van een aanvraag',
    bestand: 'scripts/rapport/engine.mjs',
    van: "    const csv = typeof aanvraag.portefeuille_csv === 'string' ? aanvraag.portefeuille_csv : null;",
    naar: "    const csv = typeof aanvraag.portefeuille_csv === 'string' ? aanvraag.portefeuille_csv : (aanvraag.portefeuille_bestand ? readFileSync(aanvraag.portefeuille_bestand, 'utf8') : null);",
  },

  /* ---- A1.9 · de uitgifte -------------------------------------------- */
  {
    id: 'K06', groep: 'kritiek', bundels: ['keten', 'uitgifte'],
    waarom: 'een geknoeide handtekening wordt geaccepteerd',
    bestand: 'scripts/rapport/uitgifte.mjs',
    van: '  if (a.length !== b.length || !timingSafeEqual(a, b)) {',
    naar: '  if (false) {',
  },
  {
    id: 'K07', groep: 'kritiek', bundels: ['keten', 'uitgifte'],
    waarom: 'een verlopen verwijzing blijft werken',
    bestand: 'scripts/rapport/uitgifte.mjs',
    van: '  if (Math.floor(nu / 1000) > vervalt) return { ok: false, reden: REDEN.VERLOPEN };',
    naar: '  if (false) return { ok: false, reden: REDEN.VERLOPEN };',
  },

  /* ---- de honeypot en de tempogrens ---------------------------------- */
  {
    id: 'K08', groep: 'kritiek', bundels: ['keten'],
    waarom: 'een bot die het verborgen veld invult, krijgt een echte rapportage',
    bestand: 'api/rapport/aanvraag.js',
    van: "  if (typeof body.website === 'string' && body.website.trim() !== '') {",
    naar: '  if (false) {',
  },
  {
    /* ───── K09 IS OP 4 DECEMBER 2026 HERSCHREVEN, en niet verzwakt ─────────
       Hij muteerde een regel in `api/rapport/aanvraag.js` die daar niet meer
       staat: de leesfunctie voor een tempogrens is naar
       `api/rapport/omgeving.js::grensUitOmgeving()` verhuisd en draagt daar nu
       ook een plafond. De proef meldde hem als ONGELDIG — "de te muteren tekst
       staat er niet meer" — en dat is de juiste melding, want een mutatie die
       niet landt bewijst niets. Als overlever tellen zou nog erger zijn: dan
       leest een VERHUIZING als een gat in de toetsen.

       De EIGENSCHAP is dezelfde gebleven: een onleesbare waarde in de omgeving
       mag de begrenzer niet uitzetten. `if (false)` laat `NaN` en negatieve
       getallen door de controle heen, en dan komt er een grens uit die geen
       grens is. */
    id: 'K09', groep: 'kritiek', bundels: ['keten'],
    waarom: 'een onleesbare tempogrens in de omgeving zet de begrenzer uit',
    bestand: 'api/rapport/omgeving.js',
    van: '  if (!Number.isFinite(n) || n <= 0) {',
    naar: '  if (false) {',
  },

  /* ---- de identiteit van een rapportage ------------------------------ */
  {
    /* ───── K10 IS OP 4 DECEMBER 2026 HERSCHREVEN, en niet verzwakt ─────────
       Hij muteerde de TOELATINGSLIJST van negen feitnamen in `dataversie()`.
       Die lijst bestaat niet meer, en dat is geen verlies maar de reparatie die
       K10 beschreef: de hash leest nu de feiten zelf. De kop van die functie
       legt uit wat de lijst kostte — vier verschillende congestie-uitkomsten
       kregen hetzelfde nummer omdat `congestie` er niet in stond, terwijl het
       blad 'Reproduceerbaarheid' afdrukte dat dat nummer vastlegt welke versie
       van elke bron is gebruikt.

       De eigenschap blijft: twee rapportages met verschillende inhoud mogen
       niet hetzelfde nummer krijgen. De mutatie knipt nu de lus af na het
       EERSTE feit — `kern` draagt dan alleen de alfabetisch eerste sleutel, en
       alles wat daarna verschilt valt uit de hash. Dat is dezelfde fout in zijn
       scherpste vorm, en zij landt op code die er werkelijk staat. */
    id: 'K10', groep: 'kritiek', bundels: ['rapport'],
    waarom: 'twee rapportages met verschillende inhoud krijgen dezelfde dataversie',
    bestand: 'scripts/rapport/engine.mjs',
    van: '    if (BUITEN_DE_VERSIE.has(k)) continue;',
    naar: '    if (BUITEN_DE_VERSIE.has(k) || kern.length >= 1) continue;',
  },
  {
    id: 'K11', groep: 'kritiek', bundels: ['rapport'],
    waarom: 'een onbekend vastgoedtype wordt stil een bedrijfspand',
    bestand: 'scripts/rapport/engine.mjs',
    van: '  return VASTGOEDTYPEN[sleutel] ? sleutel : null;',
    naar: "  return VASTGOEDTYPEN[sleutel] ? sleutel : 'bedrijfspand';",
  },
  {
    id: 'K12', groep: 'kritiek', bundels: ['rapport'],
    waarom: 'een rapportage zonder minimumset wordt toch uitgebracht',
    bestand: 'scripts/rapport/engine.mjs',
    van: '  if (ontbreekt.length) {',
    naar: '  if (false) {',
  },

  /* ---- de licentiepoort ---------------------------------------------- */
  {
    id: 'K13', groep: 'kritiek', bundels: ['rapport', 'licentiepoort'],
    waarom: 'een bron zonder vastgelegd gebruiksrecht komt in een klantdocument',
    bestand: 'scripts/rapport/licentiepoort.mjs',
    van: '    if (!sleutel) {',
    naar: '    if (false) {',
  },
  {
    id: 'K14', groep: 'kritiek', bundels: ['rapport', 'licentiepoort'],
    waarom: 'een bron op klantrapport:false komt alsnog in een klantdocument',
    bestand: 'scripts/rapport/licentiepoort.mjs',
    van: '    if (!r.klantrapport) {',
    naar: '    if (false) {',
  },
  {
    id: 'K15', groep: 'kritiek', bundels: ['rapport', 'licentiepoort'],
    waarom: 'een verplichte creditregel mag uit het document verdwijnen',
    bestand: 'scripts/rapport/licentiepoort.mjs',
    van: '      if (!tekst.includes(kern)) {',
    naar: '      if (false) {',
  },

  /* ---- de prijzen ----------------------------------------------------- */
  {
    id: 'K16', groep: 'kritiek', bundels: ['financieel'],
    waarom: 'een prijs buiten zijn geldigheidsvenster wordt toch gebruikt',
    bestand: 'scripts/rapport/financieel.mjs',
    van: '  if (post.geldig_tot && op > post.geldig_tot) {',
    naar: '  if (false) {',
  },
  {
    id: 'K22', groep: 'kritiek', bundels: ['financieel'],
    waarom: 'een post die GOEDGEKEURD heet zonder goedkeurder gaat toch live',
    bestand: 'scripts/rapport/financieel.mjs',
    van: '  if (post.status === PRIJSSTATUS.GOEDGEKEURD\n      && (typeof post.goedgekeurd_door !== \'string\' || !post.goedgekeurd_door.trim())) {',
    naar: '  if (false) {',
  },
  {
    /* ───── OVERGESLAGEN WAS DE VERKEERDE CATEGORIE, en §15 heeft er een betere.
       Deze mutatie hernoemt een GEËXPORTEERDE functie, en dat breekt de import
       van elke afnemer. De bundel faalt dan op een modulefout en niet op het
       defect: de mutatie leest als "gevangen" terwijl het beschreven gedrag zich
       nooit heeft voorgedaan. Dat is NIET UITVOERBAAR, en als `overslaan: true`
       verdween die nuance in een regel onderaan.

       Zij is bovendien EQUIVALENT aan Q02, en dat is de scherpere uitspraak. Q02
       zet `if (intern.includes(sleutel))` in dezelfde lekpoort op `false` en
       draagt als grond: "de lekpoort volgt het prijsregister niet meer; een
       interne post met een onschuldige naam komt in een publiek artefact". Dat
       IS de eigenschap die K23 beschrijft, en Q02 is in deze ronde gevangen.

       Een equivalente mutatie herschrijven tot een derde variant van hetzelfde
       levert geen dekking op; haar als equivalent melden wel. */
    id: 'K23', groep: 'kritiek', bundels: ['financieel'],
    waarom: 'een INTERNE prijs komt in een publieke uitkomst terecht',
    bestand: 'scripts/rapport/financieel.mjs',
    van: 'export function controleerLek(object, {',
    naar: 'export function controleerLek_uit(object, {',
    overslaan: true,
    equivalent_aan: 'Q02',
    niet_uitvoerbaar: 'het hernoemen van een geexporteerde functie breekt de import; de bundel '
      + 'faalt dan op een modulefout en niet op het defect',
  },

  /* ---- de beheerpoort -------------------------------------------------- */
  {
    id: 'K17', groep: 'kritiek', bundels: ['beheer'],
    waarom: 'het beheerscherm staat open zonder sleutel',
    bestand: 'api/rapport/beheer.js',
    van: '    if (!sleutel) {',
    naar: '    if (false) {',
  },
  {
    id: 'K18', groep: 'kritiek', bundels: ['beheer'],
    waarom: 'een te korte beheersleutel wordt geaccepteerd',
    bestand: 'api/rapport/beheer.js',
    van: "  if (typeof s !== 'string' || s.length < MINIMALE_SLEUTEL) return null;",
    naar: "  if (typeof s !== 'string') return null;",
  },
  {
    id: 'K19', groep: 'kritiek', bundels: ['beheer'],
    waarom: 'sleutels worden in niet-constante tijd vergeleken',
    bestand: 'api/rapport/beheer.js',
    van: '  return timingSafeEqual(a, b);',
    naar: '  return gegeven === verwacht;',
  },

  /* ---- de opslag en de bewaartermijn ----------------------------------- */
  {
    id: 'K20', groep: 'kritiek', bundels: ['keten'],
    waarom: 'een rapportage-identificatie kan een pad worden',
    bestand: 'api/rapport/opslag.js',
    van: '/^[A-Za-z0-9_-]{16,64}$/',
    naar: '/.*/',
  },
  {
    id: 'K21', groep: 'kritiek', bundels: ['keten'],
    waarom: 'contactgegevens blijven in de opslag staan',
    bestand: 'api/rapport/opslag.js',
    van: '  const uit = {};\n  for (const k of toegestaan) if (a[k] !== undefined && a[k] !== null && a[k] !== \'\') uit[k] = a[k];\n  return uit;',
    naar: '  return { ...a };',
  },

  /* ---- de taalpoorten --------------------------------------------------- */
  {
    /* Zelfde geval als K23: het hernoemen van `toets` breekt de import van elke
       afnemer. En zelfde oplossing: deze mutatie is EQUIVALENT aan Q01, die
       `if (vrijgewaard(…)) continue;` in deze poort op een kale `continue` zet
       en als grond draagt: "elke treffer wordt vrijgewaard; alle vier de
       taalpoorten laten een verboden gevolgtrekking door". Dat is de
       eigenschap van B01, en Q01 is gevangen. */
    id: 'B01', groep: 'belangrijk', bundels: ['rapport'],
    waarom: 'een verboden gevolgtrekking komt in een klantdocument',
    bestand: 'scripts/rapport/taalpoorten.mjs',
    van: 'export function toets(',
    naar: 'export function toets_uit(',
    herstelNodig: 'export function toets(',
    overslaan: true,
    equivalent_aan: 'Q01',
    niet_uitvoerbaar: 'het hernoemen van een geexporteerde functie breekt de import; de bundel '
      + 'faalt dan op een modulefout en niet op het defect',
  },

  /* ---- de wachtrij ------------------------------------------------------ */
  {
    id: 'B02', groep: 'belangrijk', bundels: ['keten'],
    waarom: 'de wachtrij accepteert onbeperkt werk',
    bestand: 'api/rapport/wachtrij.js',
    van: '    if (this.rij.length >= this.grenzen.rijlengte) {',
    naar: '    if (false) {',
  },
  {
    id: 'B03', groep: 'belangrijk', bundels: ['keten'],
    waarom: 'de wachtrij draait onbeperkt veel taken tegelijk',
    bestand: 'api/rapport/wachtrij.js',
    van: '    while (this.bezig < this.grenzen.gelijktijdig && this.rij.length) {',
    naar: '    while (this.rij.length) {',
  },

  /* ---- de leadregel ------------------------------------------------------ */
  {
    /* ───── B04 IS OP 4 DECEMBER 2026 HERSCHREVEN, en niet verzwakt ─────────
       Hij muteerde `if (!body.leadId)` — een WAARHEIDStoets, en juist het gat
       dat bevinding B-10 beschreef: een leadId `0` is een geldige numerieke
       sleutel en viel daar weg als "afwezig". De reparatie verving die regel
       door `leesLeadId()`, een VORMtoets. De oude mutatie landde dus niet meer.

       De eigenschap is dezelfde: een HTTP 200 zonder bruikbare leadId mag niet
       als vastgelegde lead tellen. De mutatie laat `leesLeadId()` nu altijd
       slagen, zodat ook `undefined` en een leeg object een lead opleveren. */
    id: 'B04', groep: 'belangrijk', bundels: ['keten'],
    waarom: 'een HTTP 200 zonder leadId telt als een vastgelegde lead',
    bestand: 'api/adapters/crm.js',
    van: 'export function leesLeadId(ruw) {',
    naar: "export function leesLeadId(ruw) {\n  return { ok: true, leadId: 'altijd-goed' };",
  },
  {
    id: 'B05', groep: 'belangrijk', bundels: ['keten'],
    waarom: 'een antwoord met ok:false telt als geslaagd',
    bestand: 'api/adapters/crm.js',
    van: '  if (body.ok !== true)',
    naar: '  if (false)',
  },

  /* ---- de adresbevestiging ------------------------------------------------ */
  {
    id: 'B06', groep: 'belangrijk', bundels: ['keten'],
    waarom: 'de server kiest zelf een adres bij meerdere treffers',
    bestand: 'api/rapport/adres.js',
    van: '  if (bezwaren.length)',
    naar: '  if (false)',
  },

  /* ---- de bladvulling ----------------------------------------------------- */
  {
    id: 'B07', groep: 'belangrijk', bundels: ['rapport'],
    waarom: 'een blad loopt over en de PDF krijgt een pagina zonder voetregel',
    bestand: 'scripts/rapport/render.mjs',
    van: '      if (gebruikt + deelH + bh > BUDGET_MM) {',
    naar: '      if (false) {',
  },
  {
    id: 'B08', groep: 'belangrijk', bundels: ['rapport'],
    waarom: 'een lijstblok wordt nooit gesplitst en loopt dus over',
    bestand: 'scripts/rapport/render.mjs',
    /* HET ANKER VERLIEP. De variabele heette `ruimteMm` en heet sinds de
       tabelmargeronde `ruimte`. Een mutatie waarvan het anker niet meer op
       de code past, is DOOD: hij muteert niets en telt in de uitslag als
       overlever, waarmee hij de aandacht naar een toetsgat stuurt dat er
       niet is. Gemeten: de oude tekst komt 0 keer voor, de nieuwe 1 keer.

       EN HIJ VERLIEP OPNIEUW, op 6 december 2026. De wacht is dezelfde — past
       er na de vaste delen geen enkel item, dan heeft splitsen geen zin — maar
       haar teruggave loopt sinds RPT-02 via `heel()`, zodat een ongesplitst
       blok zijn gemeten itemhoogtes en zijn vaste prijs meeneemt.

       LET OP BIJ DE VOLGENDE KEER: `scripts/qa/mutatie-rekenkern.test.mjs`
       weegt de ankers van `AANVULLENDE_MUTATIES` en NIET die van deze lijst,
       terwijl regel 594 hieronder bij een dubbele id juist DEZE laat draaien.
       De ankerwacht stond groen terwijl dit anker nul treffers had; alleen een
       echte ronde (`--alleen B08`) liet het zien. */
    van: '  if (vast + (itemH[0] || 0) > ruimte) return heel(vast);',
    naar: '  return heel(vast);',
  },

  /* ---- de integratiestaat --------------------------------------------------- */
  {
    id: 'B09', groep: 'belangrijk', bundels: ['beheer'],
    waarom: 'een bron zonder adapter en zonder bestand heet toch actief',
    bestand: 'scripts/rapport/integratiebeheer.mjs',
    van: '  if (!b.adapter && !b.levert_uit_bestand) return INTEGRATIESTATUS.NIET_GECONFIGUREERD;',
    naar: '  if (false) return INTEGRATIESTATUS.NIET_GECONFIGUREERD;',
  },
  {
    id: 'B10', groep: 'belangrijk', bundels: ['portefeuille'],
    waarom: 'een totaal over een kwart van de panden leest als een totaal over het geheel',
    bestand: 'scripts/rapport/portefeuille.mjs',
    van: '  if (dekking < DEKKINGSDREMPEL) {',
    naar: '  if (false) {',
  },
];

/* ========================================================================== */
const GROEP = vlag('groep', null);
/* DE AANVULLENDE MUTATIES VAN QA-05. Zij dichten gaten die de bestaande set
   niet raakte en staan in een eigen bestand, zodat de set hier leesbaar
   blijft. Een mutatie met een bestaand id wint NIET van het origineel —
   anders zou een aanvulling stil een bestaande mutatie kunnen verzachten. */
const AANGEVULD = [
  ...MUTATIES,
  ...AANVULLENDE_MUTATIES.filter((a) => !MUTATIES.some((m) => m.id === a.id)),
  ...KLASSEN_63.filter((a) => !MUTATIES.some((m) => m.id === a.id)),
];

/* ----------------------------------------------------------------- --alleen
   EEN GERICHTE RONDE, met de ids als lijst: `--alleen K01,B02`.

   De volle ronde duurt uren, en dat is de reden dat een nieuwe mutatie
   vroeger met de hand in de werkboom werd geplaatst om hem één keer te zien
   doodgaan — precies de vorm die de kop van dit bestand verbiedt, want een
   afgebroken proef laat die mutatie dan in de bron staan.

   De selectie werkt op het ID en niet op een bundel of een bestand: een
   onbekend id is een STILLE lege ronde en wordt daarom hieronder geweigerd. */
const ALLEEN = (vlag('alleen', null) || '').split(',').map((s) => s.trim()).filter(Boolean);
/* `--alleen` ZONDER WAARDE IS GEEN VOLLE RONDE. Zonder deze weigering zou een
   vergeten lijst stil alles draaien en uren later een uitslag geven op iets
   anders dan gevraagd. */
if (heeft('alleen') && !ALLEEN.length) {
  console.error('--alleen staat er zonder id. Geef de ids als lijst: --alleen K01,B02');
  exit(2);
}
const onbekend = ALLEEN.filter((id) => !AANGEVULD.some((m) => m.id === id));
if (onbekend.length) {
  console.error(`--alleen noemt ${onbekend.length} onbekend(e) id(s): ${onbekend.join(', ')}`);
  console.error('Een gerichte ronde op een id dat niet bestaat, is een lege ronde die als groen leest.');
  exit(2);
}

const teDraaien = AANGEVULD.filter((m) => !m.overslaan
  && (!GROEP || m.groep === GROEP)
  && (!ALLEEN.length || ALLEEN.includes(m.id)));

function draaiBundels(namen) {
  const paden = namen.map((n) => BUNDELS[n]).filter(Boolean);
  const uit = spawnSync(process.execPath, ['--test', ...paden], {
    cwd: WORTEL, encoding: 'utf8', timeout: BUNDEL_TIJDSLIMIET_MS,
  });
  /* EEN TIJDSLIMIET IS GEEN GROEN. Gemeten: een mutatie liet een bundel
     hangen in plaats van falen — de code wachtte op iets wat nooit kwam.
     `spawnSync` geeft dan status null, en `status === 0` is daarop false, dus
     de mutatie telt terecht als gevangen. Dit staat er zodat niemand de
     vergelijking "verbetert" naar `status !== 0`, want dan zou een hangende
     bundel als overlever lezen. */
  return uit.status === 0;
}

console.log(`MUTATIEPROEF — ${teDraaien.length} mutaties${GROEP ? ` (groep ${GROEP})` : ''}`
  + `${ALLEEN.length ? ` (alleen ${ALLEEN.join(', ')})` : ''}\n`);

/* Eerst: is de suite groen ZONDER mutatie? Zonder die controle meet de hele
   proef niets — elke mutatie lijkt dan gevangen. */
const bundelsInGebruik = [...new Set(teDraaien.flatMap((m) => m.bundels))];
process.stdout.write('een wegwerpkopie maken … ');
WORTEL = maakKopie();
console.log(werkmap);
console.log(indexspiegel.ok
  ? `  git-indexspiegel: ${indexspiegel.gespiegeld} van ${indexspiegel.getrackt} gevolgde paden`
  + ' staan in de index van de kopie (de rest is niet gekopieerd — zie de toelichting)'
  : `  git-indexspiegel NIET GEMAAKT: ${indexspiegel.waarom}`);
if (!indexspiegel.ok) {
  console.log('  Elke bundel die `git ls-files` in de kopie nodig heeft (de publicatiepoort) meet');
  console.log('  hierdoor NIETS. Dat hoort hieronder als een rode vooraf-meting op te vallen.');
}

/* `--kopie` MAAKT ALLEEN DE KOPIE EN LAAT HAAR STAAN.
   Zonder deze vlag is een rode vooraf-meting niet na te lopen: de kopie wordt
   bij afloop opgeruimd, en dan is de enige informatie "de suite is al rood".
   Dat is precies de toestand waarin de publicatiepoortklasse maanden ongedekt
   bleef. Opruimen is dan aan de lezer: rm -rf ${TMPDIR}vibe-mutatie-* */
if (heeft('kopie')) {
  console.log('\nDe kopie blijft staan. Draai een bundel erin met:');
  console.log(`  cd ${WORTEL} && node --test <bundelpad>`);
  exit(0);
}

process.stdout.write('vooraf: de toetsen zonder mutatie … ');
if (!draaiBundels(bundelsInGebruik)) {
  console.log('ROOD');
  console.log('\nDe suite is al rood voordat er iets gemuteerd is. Een mutatieproef op een');
  console.log('rode suite meet niets: elke mutatie lijkt gevangen. Eerst de suite groen.');
  if (!indexspiegel.ok) {
    console.log('LET OP: de git-indexspiegel is hierboven NIET gemaakt. Begin daar; de bundels die');
    console.log('de publieke set bij de bron opvragen, kunnen zonder die index niets meten.');
  }
  exit(2);
}
console.log('groen\n');



const overlevers = [];
const gevangen = [];

/* De kopie opruimen bij elke afloop die wij kunnen zien.
   GEMETEN BEPERKING: een signaal komt pas aan NADAT de lopende `spawnSync`
   terug is. Die blokkeert de lus, en een toetsenbundel duurt tot een minuut.
   Een SIGTERM laat de proef dus niet direct stoppen maar aan het eind van de
   huidige mutatie; een SIGKILL laat de kopie in /tmp staan.

   Dat is aanvaardbaar en het staat hier zodat niemand zich erover verbaast.
   De broncode blijft onder alle omstandigheden onaangeraakt, en dat is het
   enige wat werkelijk moet. Wie de kopie kwijt wil:
     rm -rf ${TMPDIR}vibe-mutatie-* */
for (const signaal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signaal, () => { ruimKopieOp(); process.exit(130); });
}
process.on('exit', ruimKopieOp);
const overgeslagen = MUTATIES.filter((m) => m.overslaan);

for (const m of teDraaien) {
  const pad = join(WORTEL, m.bestand);
  let origineel;
  try {
    origineel = readFileSync(pad, 'utf8');
  } catch {
    /* Een mutatie die naar een bestand wijst dat niet bestaat, is zelf stuk.
       Dat telt als overlever: hij meet niets, en dat moet opvallen in plaats
       van de hele proef te laten omvallen. */
    console.log(`  ?     ${m.id}  ${m.bestand}: dit bestand bestaat niet`);
    overlevers.push({ ...m, reden: 'het te muteren bestand bestaat niet' });
    continue;
  }
  const voorkomens = origineel.split(m.van).length - 1;

  if (voorkomens === 0) {
    console.log(`  ?     ${m.id}  ${m.bestand}: de te muteren tekst staat er niet meer`);
    overlevers.push({ ...m, reden: 'de mutatie paste niet meer op de code' });
    continue;
  }
  if (voorkomens > 1 && !m.alleenEerste) {
    console.log(`  ?     ${m.id}  ${m.bestand}: de tekst komt ${voorkomens}x voor; mutatie te vaag`);
    overlevers.push({ ...m, reden: `de mutatie past op ${voorkomens} plekken` });
    continue;
  }

  const gemuteerd = m.alleenEerste
    ? origineel.replace(m.van, m.naar)
    : origineel.split(m.van).join(m.naar);

  try {
    writeFileSync(pad, gemuteerd);
    const groen = draaiBundels(m.bundels);
    if (groen) {
      overlevers.push({ ...m, reden: 'de toetsen bleven groen' });
      console.log(`  LEEFT ${m.id}  ${m.waarom}`);
    } else {
      gevangen.push(m);
      console.log(`  dood  ${m.id}  ${m.waarom}`);
    }
  } finally {
    /* Ook in een kopie netjes terugzetten: anders stapelen mutaties zich op
       en meet de tiende proef het effect van negen eerdere. */
    writeFileSync(pad, origineel);
  }
}

/* ------------------------------------------------------------------ uitslag */
const perGroep = {};
for (const m of teDraaien) {
  perGroep[m.groep] = perGroep[m.groep] || { n: 0, dood: 0 };
  perGroep[m.groep].n += 1;
  if (gevangen.includes(m)) perGroep[m.groep].dood += 1;
}

console.log('\nUITSLAG');
for (const [groep, t] of Object.entries(perGroep)) {
  const pct = ((t.dood / t.n) * 100).toFixed(0);
  console.log(`  ${groep.padEnd(12)} ${t.dood}/${t.n}  ${pct} %`);
}
const totaal = ((gevangen.length / teDraaien.length) * 100).toFixed(0);
console.log(`  ${'TOTAAL'.padEnd(12)} ${gevangen.length}/${teDraaien.length}  ${totaal} %`);
if (overgeslagen.length) {
  /* §15 vraagt onderscheid tussen gevangen, overleefd, ONGELDIG, EQUIVALENT,
     NIET UITVOERBAAR en overgeslagen. "Overgeslagen" is de minst zeggende van
     die zes, en voor deze twee ook de verkeerde: zij zijn niet uitvoerbaar in
     hun huidige vorm ÉN equivalent aan een mutatie die wél is gedraaid. Beide
     feiten staan hier, want het eerste zegt waarom zij niet meedraait en het
     tweede waarom dat geen gat is. */
  console.log(`\n  ${overgeslagen.length} mutatie(s) draaiden niet mee:`);
  for (const m of overgeslagen) {
    const eq = m.equivalent_aan ? ` — EQUIVALENT AAN ${m.equivalent_aan}` : '';
    const nu = m.niet_uitvoerbaar ? ' — NIET UITVOERBAAR' : '';
    console.log(`    ${m.id}${nu}${eq}`);
    console.log(`      eigenschap: ${m.waarom}`);
    if (m.niet_uitvoerbaar) console.log(`      waarom niet: ${m.niet_uitvoerbaar}`);
    if (m.equivalent_aan) {
      const buur = AANGEVULD.find((x) => x.id === m.equivalent_aan);
      console.log(`      ${m.equivalent_aan} meet dezelfde eigenschap: ${buur ? buur.waarom : '(niet gevonden)'}`);
    }
  }
  /* Een equivalentie die naar een mutatie wijst die NIET in deze ronde zat, is
     geen dekking maar een belofte. Dan hoort dat te blijken. */
  const losseEquivalenties = overgeslagen
    .filter((m) => m.equivalent_aan && !teDraaien.some((x) => x.id === m.equivalent_aan))
    .map((m) => `${m.id} → ${m.equivalent_aan}`);
  if (losseEquivalenties.length) {
    console.log(`\n  LET OP: ${losseEquivalenties.length} equivalentie(s) wijzen naar een mutatie die`);
    console.log(`  niet in deze ronde is gedraaid: ${losseEquivalenties.join(', ')}`);
    console.log('  Een equivalentie naar iets wat niet is gemeten, is geen dekking.');
  }
}

if (overlevers.length && (heeft('toon-overlevers') || true)) {
  console.log('\nOVERLEVERS — hier is geen toets die dit vangt');
  for (const m of overlevers) {
    console.log(`  ${m.id} [${m.groep}] ${m.bestand}`);
    console.log(`     gevolg : ${m.waarom}`);
    console.log(`     reden  : ${m.reden}`);
  }
}

/* ============================================================================
   DE ACHTTIEN KLASSEN VAN §63 — OOK DE ONGEDEKTE
   ----------------------------------------------------------------------------
   §63: *"Rapporteer iedere overgeslagen, vervangen of niet-detecteerbare
   mutatie afzonderlijk."* Dat geldt ook voor een KLASSE waarvoor nog geen
   mutatie bestaat. Zonder deze lijst leest '11 van de 18' als een percentage
   zonder noemer, en dat is precies het soort cijfer waar dit project zich van
   onderscheidt.
   ========================================================================== */
const GEDEKT_63 = 18 - KLASSEN_63_ONGEDEKT.length;
console.log(`\nDE ACHTTIEN KLASSEN VAN §63 — ${GEDEKT_63} gedekt, ${KLASSEN_63_ONGEDEKT.length} nog niet`);
console.log(`  ${KLASSEN_63.length} mutatie(s) uit mutatie-klassen-63.mjs draaiden mee in deze ronde.`);
for (const k of KLASSEN_63_ONGEDEKT) {
  console.log(`\n  NIET GEDEKT  ${k.klasse}`);
  for (const regel of k.waarom.match(/.{1,86}(\s|$)/g) || [k.waarom]) {
    console.log(`     ${regel.trim()}`);
  }
}

const kritiek = perGroep.kritiek;
const kritiekVolledig = !kritiek || kritiek.dood === kritiek.n;
console.log(`\nEIS: de groep 'kritiek' staat op 100 % — ${kritiekVolledig ? 'PASS' : 'FAIL'}`);
console.log(`EIS: de achttien klassen van §63 — ${GEDEKT_63}/18 gedekt (dit blokkeert NIET; `
  + 'een ongedekte klasse is een openstaande taak en geen falende toets)');
console.log(`EINDOORDEEL = ${kritiekVolledig ? 'PASS' : 'FAIL'}`);
exit(kritiekVolledig ? 0 : 1);
