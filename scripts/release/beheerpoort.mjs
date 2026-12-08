#!/usr/bin/env node
/* ============================================================================
   DE UITROLPOORT VAN DE BEHEERSCHIL — V6
   ----------------------------------------------------------------------------
   Gebruik:  node scripts/release/beheerpoort.mjs [--stil] [--variant <naam>]

   WAT ER WERKELIJK ONTBRAK, EN WAT NIET.

   V6 in docs/RELEASE-VOORWAARDEN.md noemt drie wegen voor de beheerschil en
   laat de keuze bij de directie. Dat is juist: WELKE weg het wordt, is een
   hostingbesluit en blijft buiten deze repository. Maar de keuze zelf stond
   NERGENS vastgelegd — zij was alleen af te leiden uit de stand van twee
   lijsten in twee bestanden — en er was geen enkele controle die meet of de
   configuratie bij de gekozen weg KLOPT. Daarmee was elke uitrol een gok op
   twee lijsten die onafhankelijk van elkaar bewerkt kunnen worden.

   De keuze staat nu als DATA in docs/strategisch-dossier/beheervariant.json,
   met de huidige stand als vastgelegde waarde. Deze poort leest haar en legt
   haar op de werkelijke inrichting. Een wijziging van dat ene veld wordt
   daarmee onmiddellijk gemeten in plaats van bij de uitrol ontdekt.

   WAT ER IS GEMETEN, 4 december 2026, in deze werkboom

     · de schil draagt drie getrackte bestanden onder `beheer/`;
     · `beheer` staat in INTERNE_WORTELPADEN van scripts/publiek-artefact.mjs
       en `beheer` plus de maprecursie staan in de excludelijst van
       railpack.json; de statische dienst krijgt de schil dus niet mee;
     · 0 van de 865 bestanden in de publieke set liggen onder de schil;
     · 0 van de 49.085 verwijzingen die deze poort uit de 489 publieke
       tekstbestanden haalt, wijzen naar de wortel van de schil;
     · api/server.js draagt geen statische uitlevering en eindigt op een
       catch-all die 404 geeft (api/server.js:357), dus ook die dienst levert
       de schil niet uit;
     · de schil vraagt de sleutel IN DE BROWSER: beheer/beheer.js zet een
       `authorization`-kop op elke aanroep naar een pad onder /api/intern/.
       De grendel zit dus aan de API en niet voor de schil.

   DE DRIE WEGEN, EN WAT DEZE POORT ER PER WEG VAN EIST

   1. `intern-houden` — de vastgelegde stand. De schil hoort in beide interne
      lijsten te staan, buiten de publieke set te vallen en door geen enkele
      publieke pagina te worden aangewezen. Dit is de enige weg die groen kan
      worden zonder dat er iets bij een hostingpartij verandert.

   2. `publiek-maken` — de schil uit beide lijsten. Deze poort geeft die weg
      NOOIT groen, en dat is de kern van deze controle. De schil vraagt zijn
      sleutel in de browser; de grendel staat voor de GEGEVENS en niet voor de
      schil. Een statische uitlevering kan geen grendel dragen: de
      wortelconfiguratie draagt uitsluitend een provider en een uitsluitlijst,
      en geen enkel veld dat een sleutel of een controle aan de rand uitdrukt.
      Beide feiten worden hieronder op de DATA gemeten, niet aangenomen. Wie
      deze weg kiest, zet een beheerconsole op een voorspelbaar adres open; de
      veilige vorm daarvan is weg 3.

   3. `eigen-beschermde-dienst` — dan hoort er een bouwcontract voor die dienst
      te bestaan, in dezelfde vorm als het contract van de API-dienst
      (docs/strategisch-dossier/api-bouwcontract.md). Deze poort valideert dat
      contract met de LEZER van die poort — scripts/release/apibouwpoort.mjs —
      zodat er geen tweede contractvorm in deze repository ontstaat. Boven die
      vorm komt één eis die alleen hier geldt: het contract moet elk getrackt
      bestand van de schil insluiten, anders kan de dienst haar niet uitleveren.
      De schil blijft dan BUITEN het statische artefact, want een andere dienst
      levert haar uit.

   WAT DEZE POORT MET OPZET NIET DOET

     · railpack.json of scripts/publiek-artefact.mjs wijzigen of afkeuren. De
       samenhang tussen die twee is van scripts/publiek-artefact.mjs zelf; deze
       poort LEEST beide en beoordeelt alleen wat zij voor de gekozen weg
       betekenen. Een tweede poort op hetzelfde bestand wordt onvermijdelijk de
       zwakste van de twee.
     · beweren dat de schil op de draaiende host een bepaalde status geeft. Dat
       is een meting buiten deze repository; het contract noemt haar bij
       `niet_gemeten` en deze poort drukt die lijst af in plaats van haar weg te
       laten.
     · de keuze maken. Zij staat in de configuratie en wordt daar door een mens
       gezet.

   DE VAL DIE HIER HET GROOTST IS, EN HOE ZIJ IS VERMEDEN

   Een controle die het WOORD vindt in plaats van de datavorm. `beheer` is een
   gewoon Nederlands woord: een zoekactie op dat woord in de publieke pagina's
   levert 44 treffers op in lopende tekst ("van ontwerp tot beheer", "thermisch
   beheer"), en nul daarvan is een verwijzing. Deze poort haalt daarom
   VERWIJZINGEN uit de publieke bestanden — de waarden van koppel- en
   bronattributen, de argumenten van een stijlbron, de doelen van een
   netwerkaanroep en de adressen uit de sitemap — en vergelijkt het EERSTE
   padsegment daarvan met de naam van de schil. Om dezelfde reden worden de
   twee lijsten uit scripts/publiek-artefact.mjs uit de COMMENTAARVRIJE bron
   gelezen: in dat bestand staat de naam van de schil vijf keer in een
   toelichting en één keer als werkelijke lijstpost.
   ========================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { zonderCommentaar } from '../qa/statisch.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '..', '..');
export const CONFIGPAD = join(WORTEL, 'docs', 'strategisch-dossier', 'beheervariant.json');
export const ALLOWLISTPAD = 'scripts/publiek-artefact.mjs';
export const RAILPACKPAD = 'railpack.json';

/** De drie wegen van V6, als gesloten verzameling. */
export const VARIANTEN = ['intern-houden', 'publiek-maken', 'eigen-beschermde-dienst'];

/**
 * De lezers van het API-bouwcontract, of null.
 *
 * Eén contractvorm in deze repository, niet twee: de vorm van een
 * dienstcontract wordt met de lezer van scripts/release/apibouwpoort.mjs
 * getoetst. Die module wordt LAAT geladen en de mislukking is niet fataal —
 * twee poorten in dezelfde map horen niet samen om te vallen wanneer er aan
 * één van de twee wordt gewerkt. Wat er dan niet is gemeten, wordt gemeld en
 * nooit als PASS afgedrukt.
 */
export async function lezers() {
  try {
    return await import('./apibouwpoort.mjs');
  } catch (e) {
    return { fout: e.code || e.message };
  }
}

/** Bestandssoorten in de publieke set waar een verwijzing in kan staan. */
const TEKSTSOORTEN = /\.(html|css|js|xml|txt|svg)$/i;

const standaardLees = (pad) => readFileSync(pad, 'utf8');

/* ============================================================================
   1 · DE VASTGELEGDE KEUZE LEZEN — ALS DATA
   ----------------------------------------------------------------------------
   ONTBREKEND, LEEG EN ONBEKEND ZIJN DRIE UITKOMSTEN en worden alle drie apart
   gemeld. Een afwezig veld dat als lege waarde leest, is de verwisseling die
   in deze repository een hele toetsing ongemeten liet.
   ========================================================================== */

export function leesVariant(pad = CONFIGPAD, lees = standaardLees, dubbeleSleutels = null) {
  const fouten = [];
  if (!existsSync(pad)) {
    return { config: null, fouten: [`de vastgelegde keuze ONTBREEKT: ${relative(WORTEL, pad)}`] };
  }
  let ruw;
  try { ruw = lees(pad); } catch (e) { return { config: null, fouten: [`${relative(WORTEL, pad)} is niet te lezen: ${e.code || e.message}`] }; }

  if (typeof dubbeleSleutels === 'function') {
    const dubbel = dubbeleSleutels(ruw);
    if (dubbel.length) {
      fouten.push(`dubbele sleutel(s) in de vastgelegde keuze: ${[...new Set(dubbel)].join(', ')} — de laatste zou stil winnen`);
    }
  }

  let config;
  try { config = JSON.parse(ruw); } catch (e) { return { config: null, fouten: [...fouten, `${relative(WORTEL, pad)} parseert niet: ${e.message}`] }; }

  const eisen = [['schil', 'tekst'], ['variant', 'tekst'], ['vastgelegd_op', 'tekst'], ['grond', 'tekst'], ['niet_gemeten', 'lijst']];
  for (const [naam, soort] of eisen) {
    if (!(naam in config)) { fouten.push(`veld '${naam}' ONTBREEKT in de vastgelegde keuze`); continue; }
    const w = config[naam];
    if (soort === 'tekst') {
      if (typeof w !== 'string') fouten.push(`veld '${naam}' is geen tekenreeks maar ${w === null ? 'null' : typeof w}`);
      else if (!w.trim()) fouten.push(`veld '${naam}' is LEEG`);
    } else if (!Array.isArray(w)) {
      fouten.push(`veld '${naam}' is geen lijst maar ${w === null ? 'null' : typeof w}`);
    }
  }

  if (typeof config.variant === 'string' && config.variant.trim() && !VARIANTEN.includes(config.variant)) {
    fouten.push(`'${config.variant}' is geen van de drie wegen van V6 (${VARIANTEN.join(', ')})`);
  }
  if (typeof config.vastgelegd_op === 'string' && config.vastgelegd_op.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(config.vastgelegd_op)) {
    fouten.push(`veld 'vastgelegd_op' is geen datum in de vorm jjjj-mm-dd: '${config.vastgelegd_op}'`);
  }
  if (typeof config.schil === 'string' && (config.schil.includes('/') || config.schil.startsWith('.'))) {
    fouten.push(`veld 'schil' hoort één wortelpad te zijn, niet '${config.schil}'`);
  }

  return { config, fouten };
}

/* ============================================================================
   2 · DE TWEE LIJSTEN UIT DE ALLOWLIST — UIT DE BRON, COMMENTAARVRIJ
   ----------------------------------------------------------------------------
   `null` betekent: de declaratie staat er niet. Een lege lijst betekent: zij
   staat er en is leeg. Die twee mogen hier nooit hetzelfde antwoord geven.
   ========================================================================== */

export function lijstUitBron(code, naam) {
  const kop = new RegExp(`(?:export\\s+)?const\\s+${naam}\\s*=\\s*\\[`).exec(code);
  if (!kop) return null;
  let i = kop.index + kop[0].length;
  const begin = i;
  let diepte = 1;
  while (i < code.length && diepte > 0) {
    const c = code[i];
    if (c === '[') diepte += 1;
    else if (c === ']') diepte -= 1;
    else if (c === '"' || c === "'" || c === '`') {
      i += 1;
      while (i < code.length && code[i] !== c) { if (code[i] === '\\') i += 1; i += 1; }
    }
    i += 1;
  }
  if (diepte !== 0) return null;
  return [...code.slice(begin, i - 1).matchAll(/['"`]([^'"`]*)['"`]/g)].map((m) => m[1]);
}

export function allowlistLijsten({ wortel = WORTEL, lees = standaardLees } = {}) {
  const pad = join(wortel, ALLOWLISTPAD);
  if (!existsSync(pad)) return { publiek: null, intern: null, waarom: `${ALLOWLISTPAD} bestaat niet` };
  let code;
  try { code = zonderCommentaar(lees(pad)); } catch (e) { return { publiek: null, intern: null, waarom: `${ALLOWLISTPAD} is niet te lezen: ${e.code || e.message}` }; }
  return {
    publiek: lijstUitBron(code, 'PUBLIEKE_MAPPEN'),
    intern: lijstUitBron(code, 'INTERNE_WORTELPADEN'),
    waarom: null,
  };
}

/* ============================================================================
   3 · DE STATISCHE CONFIGURATIE — EN DE VRAAG OF ZIJ EEN GRENDEL KAN DRAGEN
   ========================================================================== */

/** Een veldnaam of waarde die een controle aan de rand uitdrukt. */
const GRENDELVORM = /(auth|sleutel|secret|token|wachtwoord|password|htpasswd|basic|grendel)/i;

export function statischeConfiguratie({ wortel = WORTEL, lees = standaardLees } = {}) {
  const pad = join(wortel, RAILPACKPAD);
  if (!existsSync(pad)) return { aanwezig: false, waarom: `${RAILPACKPAD} bestaat niet` };
  let rp;
  try { rp = JSON.parse(lees(pad)); } catch (e) { return { aanwezig: false, waarom: `${RAILPACKPAD} parseert niet: ${e.message}` }; }
  const sleutels = Object.keys(rp);
  /* Niet "staat er een grendelveld in de lijst die ik verwacht", maar: draagt
     ENIGE sleutel of ENIGE tekstwaarde van deze configuratie een vorm die een
     controle aan de rand uitdrukt. */
  const grendelvelden = [];
  const loop = (waarde, pad2) => {
    if (typeof waarde === 'string') { if (GRENDELVORM.test(waarde)) grendelvelden.push(`${pad2} = ${waarde}`); return; }
    if (Array.isArray(waarde)) { waarde.forEach((w, i) => loop(w, `${pad2}[${i}]`)); return; }
    if (waarde && typeof waarde === 'object') {
      for (const [k, v] of Object.entries(waarde)) {
        if (GRENDELVORM.test(k)) grendelvelden.push(`${pad2}${pad2 ? '.' : ''}${k}`);
        loop(v, `${pad2}${pad2 ? '.' : ''}${k}`);
      }
    }
  };
  loop(rp, '');
  return {
    aanwezig: true,
    provider: rp.provider,
    sleutels,
    exclude: Array.isArray(rp.exclude) ? rp.exclude.map(String) : null,
    grendelvelden,
    waarom: null,
  };
}

/** Dekt de excludelijst dit wortelpad, en dekt zij ook de map eronder? */
export function excludeDekking(exclude, schil) {
  const lijst = Array.isArray(exclude) ? exclude : [];
  return {
    pad: lijst.includes(schil),
    recursief: lijst.some((e) => e === `${schil}/**` || e === `${schil}/*` || e === `${schil}/`),
  };
}

/* ============================================================================
   4 · DE PUBLIEKE SET — BIJ DE BRON OPGEVRAAGD, NIET NAGEBOUWD
   ----------------------------------------------------------------------------
   scripts/publiek-artefact.mjs bepaalt wat publiek is. Die module is NIET te
   importeren: zij draait haar poort op het hoogste niveau en roept
   `process.exit` aan, dus een import zou deze poort beëindigen. Daarom wordt
   zij als subproces om haar eigen lijst gevraagd. Het alternatief — de
   publiekregel hier nabouwen — zou een tweede waarheid opleveren die stil uit
   de pas kan lopen.
   ========================================================================== */

export function publiekeSet({ wortel = WORTEL } = {}) {
  const uit = execFileSync(process.execPath, [join(wortel, ALLOWLISTPAD), '--lijst'], {
    cwd: wortel, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
  });
  return uit.split('\n').map((r) => r.trim()).filter(Boolean);
}

export function getrackteBestanden({ wortel = WORTEL, pad }) {
  const uit = execFileSync('git', ['-C', wortel, 'ls-files', '-z', '--', pad], {
    encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
  });
  return uit.split('\0').filter(Boolean);
}

/* ============================================================================
   5 · VERWIJZINGEN NAAR DE SCHIL — OP DE DATAVORM, NIET OP HET WOORD
   ----------------------------------------------------------------------------
   De vijf vormen waarin een publiek bestand naar een pad kan wijzen. Een
   losstaand woord in lopende tekst is geen van die vijf, en dat is precies het
   verschil dat deze controle moet maken.
   ========================================================================== */

const VERWIJSVORMEN = [
  /(?:href|src|action|srcset|poster|content|data-[a-z-]+)\s*=\s*"([^"]*)"/gi,
  /(?:href|src|action|srcset|poster|content|data-[a-z-]+)\s*=\s*'([^']*)'/gi,
  /url\(\s*['"]?([^)'"]+)/gi,
  /(?:fetch|open|import)\(\s*[`'"]([^`'"]+)/g,
  /<loc>\s*([^<\s]+)\s*<\/loc>/gi,
];

/** Het eerste padsegment van een verwijzing, of null als zij geen pad draagt. */
export function eersteSegment(verwijzing) {
  let waarde = String(verwijzing).trim();
  if (!waarde || waarde.startsWith('#') || /^(data|mailto|tel|javascript):/i.test(waarde)) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(waarde)) {
    try { waarde = new URL(waarde).pathname; } catch { return null; }
  } else if (waarde.startsWith('//')) {
    try { waarde = new URL(`https:${waarde}`).pathname; } catch { return null; }
  }
  waarde = waarde.split('?')[0].split('#')[0].replace(/^\.\//, '');
  const segmenten = waarde.replace(/^\/+/, '').split('/').filter((s) => s && s !== '.');
  return segmenten.length ? segmenten[0] : null;
}

export function verwijzingenNaarSchil({ wortel = WORTEL, schil, publiek, lees = standaardLees } = {}) {
  const treffers = [];
  let bestanden = 0;
  let totaal = 0;
  for (const rel of publiek) {
    if (!TEKSTSOORTEN.test(rel)) continue;
    /* Een bestand ONDER de schil verwijst naar zijn eigen buren; dat is geen
       verwijzing van buiten en zegt niets over de keuze. */
    if (rel === schil || rel.startsWith(`${schil}/`)) continue;
    let inhoud;
    try { inhoud = lees(join(wortel, rel)); } catch { continue; }
    bestanden += 1;
    for (const vorm of VERWIJSVORMEN) {
      for (const m of inhoud.matchAll(vorm)) {
        totaal += 1;
        if (eersteSegment(m[1]) === schil) treffers.push({ in: rel, verwijzing: m[1].trim() });
      }
    }
  }
  return { treffers, bestanden, totaal };
}

/* ============================================================================
   6 · WAAR DE GRENDEL STAAT — GEMETEN AAN DE SCHIL ZELF
   ----------------------------------------------------------------------------
   De vraag is niet of ER een grendel is, maar WAARVOOR hij staat. Een schil
   die zijn sleutel in de browser uitvraagt en meestuurt, is door een statische
   uitlevering niet te beschermen: het bestand dat om de sleutel vraagt, wordt
   dan zelf aan iedereen gegeven.
   ========================================================================== */

export function grendelMeting({ wortel = WORTEL, schil, lees = standaardLees } = {}) {
  let bestanden = [];
  try { bestanden = getrackteBestanden({ wortel, pad: schil }); } catch { bestanden = []; }
  const scripts = bestanden.filter((p) => /\.(js|mjs)$/i.test(p));
  let kop = null;
  const doelen = new Set();
  for (const rel of scripts) {
    let code;
    try { code = zonderCommentaar(lees(join(wortel, rel))); } catch { continue; }
    if (!kop && /\bauthorization\s*:/i.test(code)) kop = rel;
    for (const m of code.matchAll(/(?:fetch|open)\(\s*[`'"]([^`'"]+)/g)) {
      if (m[1].startsWith('/api/')) doelen.add(m[1].replace(/\$\{[^}]*\}/g, ''));
    }
  }
  return {
    bestanden: bestanden.length,
    scripts: scripts.length,
    sleutelkop: kop,
    apidoelen: [...doelen].sort(),
  };
}

/* ============================================================================
   7 · DE POORT
   ========================================================================== */

export async function controleer({
  wortel = WORTEL,
  configpad = CONFIGPAD,
  lees = standaardLees,
  variant: overschrijving,
  publiekeLijst = publiekeSet,
  stil = false,
} = {}) {
  const fouten = [];
  const meldingen = [];
  const zeg = (s) => { if (!stil) console.log(s); };
  const uitslag = (goed, tekst) => zeg(`  ${goed ? 'PASS' : 'FAIL'}  ${tekst}`);

  zeg('');
  zeg('BEHEERSCHIL — DE GEKOZEN UITROLVARIANT');
  zeg('='.repeat(92));
  zeg('');

  /* ---- 7.0 de lezers van de API-bouwpoort, voor de contractvorm ----
     Eén contractvorm in deze repository, niet twee. Mislukt het laden, dan
     wordt dat gemeld en worden de twee controles die ervan afhangen als niet
     gemeten afgedrukt — nooit als PASS. */
  let apipoort = await lezers();
  if (apipoort.fout) {
    meldingen.push(`NIET GEMETEN: de lezer van het API-bouwcontract is niet te laden (${apipoort.fout}); de dubbelesleutelcontrole en de contractvorm blijven ongemeten`);
    apipoort = null;
  }

  /* ---- 7.1 de vastgelegde keuze ---- */
  const { config, fouten: configfouten } = leesVariant(configpad, lees, apipoort?.dubbeleJsonSleutels ?? null);
  fouten.push(...configfouten);
  for (const f of configfouten) zeg(`  FAIL  keuze: ${f}`);
  if (!config) {
    zeg('');
    zeg('  UITSLAG  FAIL — zonder vastgelegde keuze is er geen variant om op de inrichting te leggen.');
    zeg('');
    return { fouten, meldingen, variant: null, config: null };
  }
  if (!configfouten.length) zeg('  PASS  de vastgelegde keuze leest en draagt alle velden');

  const schil = typeof config.schil === 'string' && config.schil.trim() ? config.schil.trim() : null;
  let variant = typeof config.variant === 'string' ? config.variant : null;
  if (overschrijving) {
    if (!VARIANTEN.includes(overschrijving)) {
      fouten.push(`--variant '${overschrijving}' is geen van de drie wegen van V6 (${VARIANTEN.join(', ')})`);
      zeg(`  FAIL  de opgegeven variant bestaat niet: ${overschrijving}`);
      zeg('');
      return { fouten, meldingen, variant: null, config };
    }
    variant = overschrijving;
    meldingen.push(`de variant is op de opdrachtregel OVERSCHREVEN naar '${variant}'; vastgelegd staat '${config.variant}'`);
  }
  zeg(`  variant      ${variant}${overschrijving ? '  (overschreven)' : `  (vastgelegd op ${config.vastgelegd_op})`}`);
  zeg(`  schil        ${schil ?? '(ontbreekt)'}`);

  if (!schil || !variant) {
    zeg('');
    zeg('  UITSLAG  FAIL — zonder schil of zonder geldige variant valt er niets te meten.');
    zeg('');
    return { fouten, meldingen, variant, config };
  }

  /* ---- 7.2 de schil bestaat en draagt getrackt materiaal ---- */
  let schilbestanden = [];
  try {
    schilbestanden = getrackteBestanden({ wortel, pad: schil });
  } catch (e) {
    fouten.push(`de getrackte bestanden van '${schil}' zijn niet op te vragen: ${e.message}`);
  }
  if (!schilbestanden.length) {
    fouten.push(`'${schil}' draagt NUL getrackte bestanden; er is geen schil om uit te rollen`);
    uitslag(false, `'${schil}' draagt getrackt materiaal`);
  } else {
    uitslag(true, `'${schil}' draagt getrackt materiaal (${schilbestanden.length} bestanden)`);
  }

  /* ---- 7.3 de twee lijsten van de allowlist ---- */
  const lijsten = allowlistLijsten({ wortel, lees });
  if (lijsten.waarom) {
    fouten.push(`de allowlist is niet te lezen: ${lijsten.waarom}`);
    uitslag(false, 'de twee lijsten van de allowlist zijn te lezen');
  }
  if (lijsten.intern === null && !lijsten.waarom) {
    fouten.push(`de declaratie INTERNE_WORTELPADEN ONTBREEKT in ${ALLOWLISTPAD}`);
    uitslag(false, 'INTERNE_WORTELPADEN staat in de allowlist');
  }
  if (lijsten.publiek === null && !lijsten.waarom) {
    fouten.push(`de declaratie PUBLIEKE_MAPPEN ONTBREEKT in ${ALLOWLISTPAD}`);
    uitslag(false, 'PUBLIEKE_MAPPEN staat in de allowlist');
  }
  const inIntern = Array.isArray(lijsten.intern) ? lijsten.intern.includes(schil) : null;
  const inPubliek = Array.isArray(lijsten.publiek) ? lijsten.publiek.includes(schil) : null;
  if (inIntern !== null && inPubliek !== null) {
    zeg(`  allowlist    '${schil}' ${inIntern ? 'STAAT' : 'staat niet'} in INTERNE_WORTELPADEN (${lijsten.intern.length} posten), ${inPubliek ? 'STAAT' : 'staat niet'} in PUBLIEKE_MAPPEN (${lijsten.publiek.length} posten)`);
    if (inIntern && inPubliek) {
      fouten.push(`'${schil}' staat in BEIDE lijsten van de allowlist; welke wint, hangt dan van de leesorde af`);
      uitslag(false, 'de schil staat in precies één van de twee lijsten');
    }
  }

  /* ---- 7.4 de statische configuratie ---- */
  const stat = statischeConfiguratie({ wortel, lees });
  if (!stat.aanwezig) {
    fouten.push(`de statische configuratie is niet te lezen: ${stat.waarom}`);
    uitslag(false, 'de statische configuratie is te lezen');
  }
  const dekking = excludeDekking(stat.exclude, schil);
  if (stat.aanwezig) {
    if (stat.exclude === null) {
      fouten.push(`${RAILPACKPAD} draagt geen lijst 'exclude'`);
      uitslag(false, `${RAILPACKPAD} draagt een uitsluitlijst`);
    } else {
      zeg(`  uitsluiting  provider '${stat.provider}', ${stat.exclude.length} posten; '${schil}' ${dekking.pad ? 'staat erin' : 'staat er NIET in'}, de maprecursie ${dekking.recursief ? 'staat erin' : 'staat er NIET in'}`);
    }
  }

  /* ---- 7.5 de publieke set, bij de bron opgevraagd ---- */
  let publiek = null;
  try {
    publiek = publiekeLijst({ wortel });
  } catch (e) {
    fouten.push(`de publieke set is niet op te vragen bij ${ALLOWLISTPAD}: ${(e.message || '').split('\n')[0]}`);
    uitslag(false, 'de publieke set is op te vragen');
  }
  const inArtefact = publiek ? publiek.filter((p) => p === schil || p.startsWith(`${schil}/`)) : null;
  if (publiek) {
    zeg(`  artefact     ${publiek.length} publieke bestanden, waarvan ${inArtefact.length} onder '${schil}'`);
  }

  /* ---- 7.6 verwijzingen naar de schil ---- */
  let verwijzingen = null;
  if (publiek) {
    verwijzingen = verwijzingenNaarSchil({ wortel, schil, publiek, lees });
    zeg(`  verwijzingen ${verwijzingen.totaal} uit ${verwijzingen.bestanden} publieke tekstbestanden; ${verwijzingen.treffers.length} wijzen naar '${schil}'`);
    for (const t of verwijzingen.treffers.slice(0, 10)) zeg(`      ${t.in}  ->  ${t.verwijzing}`);
  }

  /* ---- 7.7 waar de grendel staat ---- */
  const grendel = grendelMeting({ wortel, schil, lees });
  if (grendel.sleutelkop) {
    zeg(`  grendel      de schil vraagt de sleutel in de browser (${grendel.sleutelkop}) en stuurt hem naar ${grendel.apidoelen.length || 0} pad(en) onder /api/`);
  } else {
    zeg(`  grendel      in de ${grendel.scripts} script(s) van de schil is GEEN sleutelkop gemeten`);
  }

  /* ========================================================================
     7.8 HET OORDEEL PER WEG
     ====================================================================== */
  zeg('');
  zeg(`  DE EISEN VAN '${variant}'`);

  if (variant === 'intern-houden') {
    const eis = (goed, tekst, grond) => { if (!goed) fouten.push(grond); uitslag(goed, tekst); };
    if (inIntern !== null) eis(inIntern === true, `'${schil}' staat in INTERNE_WORTELPADEN`, `'${schil}' hoort bij deze keuze in INTERNE_WORTELPADEN te staan en doet dat niet`);
    if (inPubliek !== null) eis(inPubliek === false, `'${schil}' staat niet in PUBLIEKE_MAPPEN`, `'${schil}' staat in PUBLIEKE_MAPPEN terwijl de keuze 'intern-houden' is`);
    if (stat.exclude !== null) {
      eis(dekking.pad, `'${schil}' staat in de uitsluitlijst`, `'${schil}' staat niet in de uitsluitlijst van ${RAILPACKPAD}; het pad zou in de bouwcontext belanden`);
      eis(dekking.recursief, `de maprecursie van '${schil}' staat in de uitsluitlijst`, `de maprecursie van '${schil}' staat niet in de uitsluitlijst van ${RAILPACKPAD}; de bestanden eronder zouden worden geserveerd`);
    }
    if (inArtefact !== null) eis(inArtefact.length === 0, `geen enkel bestand onder '${schil}' zit in de publieke set`, `${inArtefact.length} bestand(en) onder '${schil}' zitten in de publieke set: ${inArtefact.slice(0, 5).join(' ')}`);
    if (verwijzingen) eis(verwijzingen.treffers.length === 0, `geen publieke verwijzing naar '${schil}'`, `${verwijzingen.treffers.length} publieke verwijzing(en) naar '${schil}': ${verwijzingen.treffers.slice(0, 5).map((t) => `${t.in} -> ${t.verwijzing}`).join(' | ')}`);
    meldingen.push(`onder deze keuze geeft de schil na een uitrol geen inhoud; dat is de bedoelde uitkomst en niet een gat`);
    if (grendel.sleutelkop) {
      meldingen.push(`de grendel staat voor de GEGEVENS (${grendel.sleutelkop} stuurt een sleutelkop mee) en niet voor de schil; bij deze keuze maakt dat niet uit, want de schil wordt niet uitgeleverd`);
    }
  } else if (variant === 'publiek-maken') {
    /* DEZE WEG WORDT NOOIT GROEN. De tegenstrijdigheid wordt op drie gemeten
       feiten vastgesteld en niet op een aanname. */
    if (inPubliek !== null) uitslag(inPubliek === true, `'${schil}' staat in PUBLIEKE_MAPPEN`);
    if (inIntern !== null) uitslag(inIntern === false, `'${schil}' staat niet in INTERNE_WORTELPADEN`);
    if (stat.exclude !== null) uitslag(!dekking.pad && !dekking.recursief, `'${schil}' staat niet in de uitsluitlijst`);
    if (inIntern === true || dekking.pad || dekking.recursief) {
      fouten.push(`de keuze is 'publiek-maken', maar '${schil}' staat nog in ${[inIntern === true ? 'INTERNE_WORTELPADEN' : null, dekking.pad || dekking.recursief ? `de uitsluitlijst van ${RAILPACKPAD}` : null].filter(Boolean).join(' en ')}; de configuratie loopt dus uit de pas met de keuze`);
    }

    const feiten = [];
    if (grendel.sleutelkop) {
      feiten.push(`de schil vraagt zijn sleutel in de browser uit (${grendel.sleutelkop}) en stuurt hem mee naar ${grendel.apidoelen.join(', ') || 'een pad onder /api/'}`);
    } else {
      feiten.push(`in de ${grendel.scripts} script(s) van de schil is geen sleutelkop te meten, dus dat de schil om een sleutel vraagt is hier NIET vastgesteld`);
    }
    if (stat.aanwezig) {
      feiten.push(`de statische configuratie draagt de sleutels [${stat.sleutels.join(', ')}] met provider '${stat.provider}' en ${stat.grendelvelden.length} veld(en) die een controle aan de rand uitdrukken`);
    }
    fouten.push(
      `TEGENSTRIJDIGHEID — 'publiek-maken' kan niet veilig: ${feiten.join('; ')}. `
      + 'Een statisch uitgeleverd bestand kan de grendel die ervoor hoort te hangen niet dragen: het bestand dat om de sleutel vraagt, '
      + `wordt dan zelf aan iedere bezoeker gegeven, op een voorspelbaar adres. De veilige vorm van deze keuze is 'eigen-beschermde-dienst'.`,
    );
    uitslag(false, 'er hangt een grendel vóór de schil');
    if (verwijzingen) {
      meldingen.push(`${verwijzingen.treffers.length} publieke verwijzing(en) naar '${schil}'; onder deze keuze is dat geen fout maar wel een gemeten uitkomst`);
    }
  } else if (variant === 'eigen-beschermde-dienst') {
    const eis = (goed, tekst, grond) => { if (!goed) fouten.push(grond); uitslag(goed, tekst); };
    /* De dienst levert de schil uit, dus het statische artefact hoort haar nog
       steeds NIET te dragen. */
    if (inIntern !== null) eis(inIntern === true, `'${schil}' blijft in INTERNE_WORTELPADEN`, `'${schil}' hoort buiten het statische artefact te blijven zolang een eigen dienst haar uitlevert, en staat niet in INTERNE_WORTELPADEN`);
    if (stat.exclude !== null) eis(dekking.pad && dekking.recursief, `'${schil}' blijft in de uitsluitlijst van de statische dienst`, `'${schil}' hoort in de uitsluitlijst van ${RAILPACKPAD} te blijven; twee diensten die hetzelfde pad uitleveren, is één dienst te veel`);
    if (inArtefact !== null) eis(inArtefact.length === 0, `geen enkel bestand onder '${schil}' zit in de publieke set`, `${inArtefact.length} bestand(en) onder '${schil}' zitten in de publieke set van de statische dienst`);
    if (verwijzingen) eis(verwijzingen.treffers.length === 0, `geen publieke verwijzing naar '${schil}' op de statische site`, `${verwijzingen.treffers.length} publieke verwijzing(en) naar '${schil}' op de statische site; die geven daar geen inhoud, want een andere dienst levert de schil uit`);

    const contractpad = config.bouwcontract;
    if (!('bouwcontract' in config)) {
      fouten.push("veld 'bouwcontract' ONTBREEKT in de vastgelegde keuze; bij deze weg hoort een bouwcontract voor de beschermde dienst");
      uitslag(false, 'de keuze noemt een bouwcontract voor de dienst');
    } else if (typeof contractpad !== 'string' || !contractpad.trim()) {
      fouten.push(`veld 'bouwcontract' is ${typeof contractpad === 'string' ? 'LEEG' : `geen tekenreeks maar ${contractpad === null ? 'null' : typeof contractpad}`}`);
      uitslag(false, 'de keuze noemt een bouwcontract voor de dienst');
    } else if (contractpad.startsWith('/') || contractpad.split('/').includes('..')) {
      fouten.push(`veld 'bouwcontract' is geen wortelrelatief pad: '${contractpad}'`);
      uitslag(false, 'het bouwcontract staat op een wortelrelatief pad');
    } else {
      const abs = join(wortel, contractpad);
      uitslag(true, `de keuze noemt een bouwcontract: ${contractpad}`);
      if (!apipoort) {
        meldingen.push(`NIET GEMETEN: de vorm van ${contractpad} — de lezer van het API-bouwcontract was niet te laden`);
      } else {
        const { contract, fouten: cf } = apipoort.leesContract(abs, lees);
        for (const f of cf) zeg(`  FAIL  bouwcontract: ${f}`);
        fouten.push(...cf.map((f) => `bouwcontract ${contractpad}: ${f}`));
        if (!cf.length) uitslag(true, `${contractpad} leest in dezelfde vorm als het API-bouwcontract`);
        /* De eis die alleen hier geldt: de dienst moet de schil kunnen
           uitleveren, dus elk getrackt bestand van de schil moet door de
           insluitlijst van haar contract worden gedekt. */
        if (contract && Array.isArray(contract.insluiten)) {
          const ongedekt = schilbestanden.filter((p) => !apipoort.dekt(contract.insluiten, p));
          if (ongedekt.length) {
            fouten.push(`${ongedekt.length} bestand(en) van de schil vallen buiten de insluitlijst van ${contractpad}: ${ongedekt.slice(0, 5).join(' ')}`);
            for (const p of ongedekt.slice(0, 10)) zeg(`  ONGEDEKT  ${p}  <- voeg toe aan 'insluiten' van het dienstcontract`);
            uitslag(false, 'het dienstcontract sluit elk bestand van de schil in');
          } else if (schilbestanden.length) {
            uitslag(true, `het dienstcontract sluit elk van de ${schilbestanden.length} bestanden van de schil in`);
          }
        }
      }
    }
    meldingen.push('de grendel aan de rand van die dienst is een instelling bij de hostingpartij en is hier NIET gemeten');
  }

  /* ---- 7.9 wat de keuze zelf niet gemeten noemt ---- */
  for (const n of Array.isArray(config.niet_gemeten) ? config.niet_gemeten : []) {
    meldingen.push(`NIET GEMETEN volgens de vastgelegde keuze: ${n}`);
  }

  zeg('');
  for (const m of meldingen) zeg(`  MELDING  ${m}`);
  zeg('');
  zeg(`  UITSLAG  ${fouten.length ? `FAIL — ${fouten.length} bevinding(en)` : 'PASS'}`);
  for (const f of fouten) zeg(`           · ${f}`);
  zeg('');

  return { fouten, meldingen, variant, config, stand: { inIntern, inPubliek, dekking, inArtefact, verwijzingen, grendel, stat } };
}

/* Alleen als script: de poort draait en zet de exitcode. */
if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const argv = process.argv.slice(2);
  const i = argv.indexOf('--variant');
  const r = await controleer({
    stil: argv.includes('--stil'),
    variant: i === -1 ? undefined : argv[i + 1],
  });
  process.exit(r.fouten.length ? 1 : 0);
}
