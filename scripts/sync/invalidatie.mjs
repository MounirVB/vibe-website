/* ============================================================================
   SYNC — CACHE-INVALIDATIE PER BRON: WAT MOET ER OPNIEUW?
   ----------------------------------------------------------------------------
   DATA-04 is al gebouwd. `scripts/rapport/actualisatie.mjs` doet het moeilijke
   deel: een inhoudshash die ophaaldata negeert, een index die per bron weet
   welke RAPPORTAGES hem gebruiken, en een short-circuit die bij gelijke inhoud
   geen enkele rapportage aanraakt. Daar wordt hier niets van nagebouwd; dit
   bestand roept het aan.

   WAT ER ONTBRAK, en waarom dat de helft van het antwoord is.
   Die module kent RAPPORTAGES. De acquisitie-engine levert daarnaast 431
   geïndexeerde PAGINA'S, en die worden door een keten van scripts gemaakt:

     data/bewijs/vestigingen.json
       → scripts/seo/bouw-routes.mjs      schrijft data/seo/routes.json
         → scripts/seo/genereer.mjs       schrijft de HTML en gegenereerd.json
           → scripts/seo/sitemap.mjs      schrijft de sitemaps
         → scripts/seo/classificeer.mjs   schrijft paginaclassificatie.json

   Die keten staat in de code — elk script noemt zijn invoer- en uitvoerpaden —
   en `herbouwketen()` leidt hem daaruit af. Een beheerder die een CBS-cijfer
   vervangt, krijgt dus niet "er moet iets opnieuw" maar de scripts in de
   volgorde waarin ze moeten draaien.

   WAT DIT BESTAND WEL EN NIET DRAAIT, EN DE GRENS DAARTUSSEN IS GEMETEN.
   Tot 5 december 2026 draaide het NIETS: de opdrachten waren tekst, en het
   gevolg was een gemeten functioneel defect — na een bronwijziging bleven de
   afgeleide bestanden op de oude gegevens staan tot een mens de keten draaide.
   `voerHerbouwUit()` hieronder voert ze uit, en `uitvoerbaarheid()` bepaalt per
   stap of dat mag. Die grens rust op DRIE EIGENSCHAPPEN VAN DE CODE van de
   stap zelf en op geen enkele namenlijst:

     1. elke schrijfplek in het script levert een BEPAALBAAR pad op. Een
        `writeFileSync(pad, …)` waarvan het doel pas tijdens de run wordt
        berekend, is niet te begrenzen; `genereer.mjs` schrijft zo honderden
        HTML-bestanden en ruimt er met `rmSync(p)` ook op.
     2. elk van die paden ligt onder een TOEGESTANE WORTEL. Standaard is dat
        `data/` — de afgeleide datasets. De webwortel valt daarbuiten: een
        pagina schrijven is publiceren, en §5 verbiedt massale SEO-publicatie
        zonder besluit. Dat is dezelfde grens die `lagen.mjs` al aanhoudt.
     3. de stap is STABIEL ONDER HERHALING. Een stap die iets heeft ververst,
        wordt één keer herhaald; schrijft hij dan andere bytes, dan is hij geen
        herbouw van een afgeleide maar een gebeurtenis — een klok, een teller —
        en stopt de keten. Deze proef vervangt een eerdere regel die een script
        weigerde dat zijn eigen uitvoer LEEST; die regel liet nul van de vijf
        ketenstappen over, want `bouw-routes.mjs` leest `routes.json` juist om
        de generatiedatum te bewaren wanneer de routeset gelijk is.

   EN DE KETEN STOPT PER PAD WAAR EEN STAP NIET DRAAIT. Een stap die wordt
   geweigerd of mislukt, laat zijn uitvoer onververst achter; een stap die DAT
   pad leest zou uit verouderde invoer bouwen en komt terug op NIET_GEDRAAID
   met de tegenhouder erbij. Een stap die er niet aan hangt, draait wel — de
   weigering van `genereer.mjs` mag `vrijgeven-r31.mjs` niet meesleuren.
   ========================================================================== */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import {
  nieuweIndex, voegRapportageToe, actualiseer, geraakteRapportages,
  sleutelsUitRapport, inhoudshash, isGewijzigd,
} from '../rapport/actualisatie.mjs';
import { BRONREGISTER, bronsleutels, bron as bronUit, GROND } from '../rapport/integratiebeheer.mjs';
import { bouwGraaf, isScript, uitvoerpaden } from './graaf.mjs';
import {
  lees, WORTEL, statementEinde, padbindingen, datapaden,
} from './codelezer.mjs';
import { leesDataset } from './datasetherkomst.mjs';
import { staatUitSchijf, actualiteitPerBron, ACTUALITEIT, peilmoment } from './actualiteit.mjs';

/* Alles wat deze laag kan aanraden, is een van deze drie. Een opdracht die
   hier niet onder valt, hoort niet in een plan. */
export const SOORT = {
  SCRIPT: 'SCRIPT',           // een script dat een dataset of pagina's herbouwt
  RAPPORTAGES: 'RAPPORTAGES', // rapportages die opnieuw moeten worden gebouwd
  MENS: 'MENS',               // een handeling die geen script kan doen
};

/* ====================================================== de herbouwketen */

/**
 * Van een gewijzigde dataset naar de scripts die daarop volgen, in draaiorde.
 *
 * De keten wordt met een breedte-eerst wandeling door de graaf gebouwd:
 * dataset → wie leest hem → wat schrijft die → wie leest DAT weer. Een script
 * komt pas in de lijst nadat alles waarvan het afhangt erin staat, zodat de
 * uitvoer in de gegeven volgorde kan.
 *
 * `scripts/seo/qa-*.mjs` en `audit.mjs` komen NIET in de keten terecht: zij
 * lezen de uitvoer om hem te keuren en schrijven geen dataset. Dat onderscheid
 * volgt uit de code (zij doen geen `writeFileSync` naar een datapad) en niet
 * uit een lijst namen hier.
 */
export function herbouwketen(gewijzigdeDatasets, { graaf = null, maxRondes = 8 } = {}) {
  const g = graaf || bouwGraaf();
  const stappen = [];
  const overgeslagen = [];
  const bibliotheken = [];
  const gezien = new Set();
  let vers = new Set(gewijzigdeDatasets);
  let ronde = 0;

  while (vers.size && ronde < maxRondes) {
    ronde += 1;
    const volgende = new Set();
    /* Welke scripts lezen iets uit `vers`? */
    const kandidaten = new Map();
    for (const [pad, info] of g.datasets) {
      if (!vers.has(pad)) continue;
      for (const script of info.gelezen_door) {
        if (!kandidaten.has(script)) kandidaten.set(script, new Set());
        kandidaten.get(script).add(pad);
      }
    }
    for (const [script, omdat] of [...kandidaten].sort((a, b) => a[0].localeCompare(b[0]))) {
      const schrijft = [...g.datasets.values()]
        .filter((d) => d.geschreven_door.includes(script))
        .map((d) => d.dataset);
      /* Ook de uitvoer die GEEN dataset is telt mee voor de vraag of dit een
         stap of een keuring is: `sitemap.mjs` schrijft sitemap.xml. */
      const overigeUitvoer = uitvoerpaden(script).filter((p) => !schrijft.includes(p));
      if (gezien.has(script)) {
        /* Een script dat al in de keten staat maar nu om een nieuwe reden
           terugkomt, hoeft niet twee keer te draaien. Wel de reden
           bijschrijven, zodat een lezer ziet waarom hij erin staat. */
        const bestaand = stappen.find((s) => s.script === script);
        if (bestaand) bestaand.omdat = [...new Set([...bestaand.omdat, ...omdat])];
        continue;
      }
      gezien.add(script);

      /* EEN BIBLIOTHEEK IS GEEN STAP. `engine.mjs` leest vier datasets, maar
         `node scripts/rapport/engine.mjs` doet niets: het bestand wordt
         geïmporteerd. Zulke bestanden horen in `bibliotheken`, zodat een
         lezer ziet dat zij meeveranderen zonder dat er iets te draaien valt. */
      if (!isScript(script)) {
        bibliotheken.push({ bestand: script, omdat: [...omdat] });
        continue;
      }

      /* EEN OPHAALSCRIPT HOORT NIET IN DE BENEDENSTROOM.
         `haal-netbeheerder.mjs` leest `data/geo/gemeenten.json` om zijn
         afgeleide te maken, dus hij komt in de wandeling terecht zodra het
         gemeenteregister verandert. Hem dan opnieuw laten draaien betekent een
         ronde verzoeken naar een externe dienst, en dat is iets anders dan het
         herbouwen van een afgeleide. Herkenbaar in de code: een ophaalscript
         doet `fetch(`. Hij staat wél in `overgeslagen`, met de reden — zodat
         een beheerder zelf kan besluiten hem mee te nemen. */
      if ((schrijft.length || overigeUitvoer.length) && isOphaalscript(script)) {
        overgeslagen.push({
          script,
          opdracht: `node ${script}`,
          omdat: [...omdat],
          schrijft,
          waarom: 'dit script haalt bij een externe bron op (het bevat een fetch-aanroep). '
            + 'Opnieuw ophalen is een verversing van die bron en geen herbouw van deze keten; '
            + 'neem hem alleen mee als u die bron werkelijk wilt verversen.',
        });
        continue;
      }

      stappen.push({
        soort: SOORT.SCRIPT,
        ronde,
        script,
        opdracht: `node ${script}`,
        omdat: [...omdat],
        schrijft,
        overige_uitvoer: overigeUitvoer,
        /* Een script zonder enige uitvoer is een LEZER en geen stap in de
           keten: een keuring of een rapportje. Dat staat erbij in plaats van
           hem weg te laten, want een beheerder wil weten dat hij bestaat. */
        is_keuring: schrijft.length === 0 && overigeUitvoer.length === 0,
      });
      for (const pad of schrijft) volgende.add(pad);
    }
    vers = volgende;
  }

  return {
    stappen: stappen.filter((s) => !s.is_keuring),
    keuringen: stappen.filter((s) => s.is_keuring),
    overgeslagen,
    bibliotheken,
    rondes: ronde,
    afgekapt: vers.size > 0,
  };
}

/**
 * Doet dit script een netwerkaanroep?
 *
 * Gemeten over de hele SEO-keten: de vier `haal-*.mjs`-scripts en
 * `haal-bestuurlijke-gebieden.mjs` bevatten `fetch(`; `bouw-routes.mjs`,
 * `genereer.mjs`, `classificeer.mjs`, `sitemap.mjs` en `vrijgeven-r31.mjs`
 * niet. Dat is dus geen naamconventie maar een eigenschap van de code, en hij
 * blijft kloppen als iemand een script omdoopt.
 */
export function isOphaalscript(relpad) {
  const { code } = lees(relpad);
  return /\bfetch\s*\(/.test(code);
}

/* ============================================================================
   DE UITVOERENDE KANT — EEN STAP WERKELIJK LATEN DRAAIEN
   ----------------------------------------------------------------------------
   Zie de kop van dit bestand voor de drie eigenschappen waarop de grens rust.
   Hieronder staan ze als code, en elke stand draagt zijn eigen reden.
   ========================================================================== */

/** Waar een herbouwstap mag schrijven. `data/` is de afgeleide-datalaag. */
export const TOEGESTANE_WORTELS = Object.freeze(['data/']);

/** De uitkomst van één stap. Een zevende stand bestaat niet. */
export const STAPSTAND = {
  VERVERST: 'VERVERST',           // gedraaid, en de uitvoer is veranderd
  ONGEWIJZIGD: 'ONGEWIJZIGD',     // gedraaid, en de uitvoer is byte-identiek
  GEWEIGERD: 'GEWEIGERD',         // de grens liet hem niet door
  MISLUKT: 'MISLUKT',             // gedraaid en fout, of zonder uitvoer
  NIET_GEDRAAID: 'NIET_GEDRAAID', // stroomafwaarts van een stap die niet draaide
  DROOG: 'DROOG',                 // beoordeeld, niet gedraaid (droogloop)
};

const SCHRIJFAANROEP = /\b(writeFileSync|appendFileSync|rmSync|unlinkSync|renameSync|cpSync)\s*\(/g;
const LEESAANROEP = /\b(readFileSync|existsSync|readdirSync)\s*\(/g;

/**
 * De paden die in één aanroepregio bepaalbaar zijn.
 *
 * Dezelfde twee wegen als `graaf.mjs::schrijfpaden()`: letterlijke segmenten en
 * de constantentabel van het bestand. Een regio zonder enig bepaalbaar pad komt
 * terug als lege lijst, en dát is het signaal dat de schrijfplek onbegrensd is.
 */
function padenInRegio(stuk, bindingen) {
  const uit = new Set();
  for (const p of datapaden(stuk)) uit.add(p);
  /* Ook de uitvoer die GEEN dataset is telt mee: `sitemap.xml`, `robots.txt`. */
  for (const m of stuk.matchAll(/['"]([A-Za-z0-9/._-]+\.(?:json|csv|xml|txt|html))['"]/g)) {
    if (!m[1].includes('/') && /\.(json|csv)$/.test(m[1])) continue;
    uit.add(m[1]);
  }
  for (const [naam, pad] of bindingen) {
    if (!new RegExp(`\\b${naam}\\b`).test(stuk)) continue;
    if (/\.(json|csv)$/.test(pad)) { uit.add(pad); continue; }
    for (const b of stuk.matchAll(new RegExp(`\\b${naam}\\s*,\\s*['"]([^'"]+\\.(?:json|csv|xml|txt))['"]`, 'g'))) {
      uit.add(`${pad}/${b[1]}`);
    }
  }
  return [...uit];
}

/** Elke plek waar een script schrijft of verwijdert, met de bepaalbare doelen. */
export function schrijfplekken(relpad) {
  const { code, skelet } = lees(relpad);
  const bindingen = padbindingen(relpad);
  const plekken = [];
  for (const m of code.matchAll(SCHRIJFAANROEP)) {
    const vanaf = m.index + m[0].length;
    const stuk = code.slice(vanaf, statementEinde(skelet, vanaf));
    plekken.push({ aanroep: m[1], doelen: padenInRegio(stuk, bindingen) });
  }
  return {
    plekken,
    doelen: [...new Set(plekken.flatMap((p) => p.doelen))].sort(),
    onbepaald: plekken.filter((p) => p.doelen.length === 0).length,
  };
}

/** Elk pad dat een script LEEST, voor zover bepaalbaar. */
export function leespaden(relpad) {
  const { code, skelet } = lees(relpad);
  const bindingen = padbindingen(relpad);
  const uit = new Set();
  for (const m of code.matchAll(LEESAANROEP)) {
    const vanaf = m.index + m[0].length;
    const stuk = code.slice(vanaf, statementEinde(skelet, vanaf));
    for (const p of padenInRegio(stuk, bindingen)) uit.add(p);
  }
  return [...uit].sort();
}

const onderWortel = (pad, wortels) => wortels.some((w) => pad.startsWith(w));

/**
 * Mag deze stap draaien, en zo niet: waarom niet?
 *
 * Alle drie de gronden komen uit de CODE van de stap. Er is met opzet geen
 * lijst met scriptnamen: een script dat wordt omgedoopt of herschreven hoort
 * opnieuw gemeten te worden en niet opnieuw vertrouwd.
 */
export function uitvoerbaarheid(relpad, { toegestaneWortels = TOEGESTANE_WORTELS } = {}) {
  if (!existsSync(join(WORTEL, relpad))) {
    return { uitvoerbaar: false, doelen: [], waarom: `${relpad} bestaat niet in deze boom` };
  }
  if (!isScript(relpad)) {
    return {
      uitvoerbaar: false, doelen: [],
      waarom: `${relpad} wordt door een ander bestand geïmporteerd en is dus een bibliotheek; `
        + '`node <bestand>` doet daar niets',
    };
  }
  const s = schrijfplekken(relpad);
  if (!s.doelen.length) {
    return {
      uitvoerbaar: false, doelen: [], onbepaald: s.onbepaald,
      waarom: 'uit de code van dit script is geen enkel uitvoerpad te bepalen; dan is ook niet te '
        + 'meten of de stap iets heeft verbouwd',
    };
  }
  if (s.onbepaald > 0) {
    return {
      uitvoerbaar: false, doelen: s.doelen, onbepaald: s.onbepaald,
      waarom: `${s.onbepaald} van de ${s.plekken.length} schrijfplekken in dit script heeft een doel `
        + 'dat pas tijdens de run wordt berekend. Wat zo\'n stap aanraakt is vooraf niet te '
        + 'begrenzen; het uitvoeren ervan is een besluit van een mens.',
    };
  }
  const buiten = s.doelen.filter((p) => !onderWortel(p, toegestaneWortels));
  if (buiten.length) {
    return {
      uitvoerbaar: false, doelen: s.doelen, onbepaald: 0, buiten,
      waarom: `dit script schrijft buiten de toegestane wortels (${toegestaneWortels.join(', ')}): `
        + `${buiten.join(', ')}. Een bestand in de webwortel is een PUBLICATIE en geen afgeleide `
        + 'dataset; §5 houdt die stap bij een mens.',
    };
  }
  /* EEN SCRIPT DAT ZIJN EIGEN UITVOER LEEST IS HIER GEEN WEIGERING, en die
     grens is op de code nagemeten in plaats van aangenomen. `bouw-routes.mjs`
     leest `routes.json` om de GENERATIEDATUM te bewaren wanneer de routeset
     gelijk is; dat is juist een idempotentievoorziening. Een weigering op deze
     grond liet nul van de vijf ketenstappen over — een uitvoerende laag die
     niets uitvoert. Wat er werkelijk tegen beschermt is de STABILITEITSPROEF
     in `voerHerbouwUit()`: een stap die bij herhaling andere bytes schrijft,
     stopt de keten. Dat die lezing bestaat, staat hier wel in de uitkomst. */
  return {
    uitvoerbaar: true, doelen: s.doelen, onbepaald: 0, waarom: null,
    leest_eigen_uitvoer: leespaden(relpad).filter((p) => s.doelen.includes(p)),
  };
}

/** De sha256 van elk doel, of `null` waar het bestand niet bestaat. */
function momentopname(doelen, wortel) {
  const uit = {};
  for (const p of doelen) {
    const vol = join(wortel, p);
    uit[p] = existsSync(vol)
      ? createHash('sha256').update(readFileSync(vol)).digest('hex').slice(0, 16)
      : null;
  }
  return uit;
}

/* ============================================================================
   DE VERLIESPROEF — EEN HERBOUW MAG NIETS WEGNEMEN DAT ZIJ NIET ZELF MAAKTE
   ----------------------------------------------------------------------------
   DIT IS GEMETEN EN NIET BEDACHT, en het is de reden dat deze proef bestaat.
   De eerste echte run van de keten van `cbs` liet `vrijgeven-r31.mjs` draaien.
   Exitcode 0, en bij herhaling byte-identiek — dus geslaagd volgens elke proef
   die er toen was. Wat hij deed: de sleutel `vrijgegeven.nieuws` uit
   `data/seo/publicatiebesluit.json` VERWIJDEREN. Dat bestand zegt bij die
   sleutel zelf: "deze sleutel verwijderen zet /nieuws terug op PENDING en dus
   op 404 — de hub komt nooit vanzelf op INDEX." Een scheduler die de keten
   onbewaakt draait, haalt dus een pagina offline.

   WAT DE PROEF MEET: elke OBJECTSLEUTEL die vóór de run in het bestand stond
   en erna niet meer, plus elke lijst die korter is geworden. Verdwijnt er iets,
   dan worden de oude bytes TERUGGEZET en stopt de keten met de sleutels erbij.
   Niet alleen gemeld: een melding na een onomkeerbare verwijdering komt te laat.

   WAT ZIJ MET OPZET NIET MEET: de volgorde of de inhoud van lijstelementen. Een
   herbouw die een lijst anders sorteert zou anders als verlies lezen, en dan
   zou de proef de keten tegenhouden die zij moet bewaken.
   ========================================================================== */

function sleutelpaden(waarde, pad = '', sleutels = new Set(), lijsten = new Map()) {
  if (Array.isArray(waarde)) {
    lijsten.set(pad, waarde.length);
    return { sleutels, lijsten };
  }
  if (waarde && typeof waarde === 'object') {
    for (const [k, v] of Object.entries(waarde)) {
      const p = pad ? `${pad}.${k}` : k;
      sleutels.add(p);
      sleutelpaden(v, p, sleutels, lijsten);
    }
  }
  return { sleutels, lijsten };
}

/** Wat is er tussen deze twee JSON-standen VERDWENEN? */
export function verlies(voor, na) {
  const a = sleutelpaden(voor);
  const b = sleutelpaden(na);
  const weg = [...a.sleutels].filter((p) => !b.sleutels.has(p));
  const gekrompen = [...a.lijsten].filter(([p, n]) => (b.lijsten.get(p) ?? 0) < n)
    .map(([p, n]) => `${p || '(wortel)'}: ${n} → ${b.lijsten.get(p) ?? 0}`);
  return { sleutels_weg: weg, lijsten_gekrompen: gekrompen, verloren: weg.length + gekrompen.length };
}

/** De JSON van een doel, of `null` als het geen leesbare JSON is. */
function jsonVan(pad, wortel) {
  const vol = join(wortel, pad);
  if (!existsSync(vol) || !/\.json$/.test(pad)) return null;
  try { return JSON.parse(readFileSync(vol, 'utf8')); } catch { return null; }
}

/**
 * DE HERBOUWKETEN WERKELIJK DRAAIEN.
 *
 * `uitvoeren: false` is de standaard en levert een DROOGLOOP: elke stap wordt
 * wél beoordeeld en de uitvoer wél gehasht, maar er start geen proces. Zo kan
 * een aanroeper die alleen wil weten wat er zou gebeuren, dat meten zonder
 * bijwerking — en kan een meetharnas dezelfde functie gebruiken als de
 * productieweg.
 *
 * Per stap wordt de uitvoer VOOR en NA gehasht. Dat is het verschil tussen
 * "het commando gaf exitcode 0" en "het afgeleide bestand is bijgewerkt": een
 * stap die meldt dat hij klaar is en niets heeft geschreven, komt hier op
 * MISLUKT terug en niet op gereed.
 */
export function voerHerbouwUit(stappen, {
  wortel = WORTEL,
  toegestaneWortels = TOEGESTANE_WORTELS,
  tijdslimietMs = 180000,
  uitvoeren = false,
  /* DE STABILITEITSPROEF, en zij staat standaard AAN. Een stap die iets heeft
     ververst, wordt één keer herhaald; schrijft hij dan andere bytes, dan is
     hij geen herbouw van een afgeleide maar een gebeurtenis — een klok, een
     teller, een besluit — en stopt de keten. Dit is wat de plaats van het
     uitvoerpad niet kan zien. Uitzetten kan, en dan staat in de uitkomst dat
     de proef niet is gedaan. */
  stabiliteitsproef = true,
  /* DE BEOORDELING IS INJECTEERBAAR, en dat is nodig om het GEDRAG van deze
     functie te kunnen meten. `uitvoerbaarheid()` leest de code van een stap uit
     de repositoriewortel; een toets die een eigen keten in een wegwerpmap zet,
     kan die lezing niet gebruiken. Dezelfde opzet als `_zetHaalVoorTests()` in
     de gebiedsprofielenlaag. De standaard is de echte beoordeling, en die
     wordt afzonderlijk op de echte ketenscripts gemeten. */
  beoordeel = uitvoerbaarheid,
  haak = null,
} = {}) {
  const regels = [];
  /* ONVERVERST: pad → de stap die hem had moeten bijwerken en dat niet deed.
     Dit is wat de keten stroomafwaarts stopt, en het is PER PAD en niet per
     keten. `vrijgeven-r31.mjs` hangt niet aan de uitvoer van `genereer.mjs`;
     die ene weigering mag hem dus niet meesleuren. Zonder dit onderscheid
     stopte de hele keten bij de eerste weigering en bleven twee stappen
     onnodig op NIET_GEDRAAID staan — gemeten op het plan van
     `pdok_locatieserver`. */
  const onververst = new Map();
  const draai = (script) => spawnSync(process.execPath, [script], {
    cwd: wortel, timeout: tijdslimietMs, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, SYNC_HERBOUW: '1' },
  });
  const laatStaan = (stap, script) => {
    for (const p of [...(stap?.schrijft || []), ...(stap?.overige_uitvoer || [])]) onververst.set(p, script);
  };
  for (const stap of stappen || []) {
    const script = stap?.script || null;
    const basis = { script, opdracht: stap?.opdracht || (script ? `node ${script}` : null), ronde: stap?.ronde ?? null };
    const stale = (stap?.omdat || []).filter((p) => onververst.has(p));
    if (stale.length) {
      regels.push({
        ...basis, stand: STAPSTAND.NIET_GEDRAAID, doelen: [], ververst: [],
        geblokkeerd_door: [...new Set(stale.map((p) => onververst.get(p)))],
        waarom: `deze stap leest ${stale.join(', ')}, en die is niet ververst door `
          + `${[...new Set(stale.map((p) => onververst.get(p)))].join(', ')}; uit verouderde invoer `
          + 'bouwen zou de afgeleide stil verkeerd maken',
      });
      laatStaan(stap, script);
      continue;
    }
    const b = beoordeel(script, { toegestaneWortels });
    if (!b.uitvoerbaar) {
      regels.push({ ...basis, stand: STAPSTAND.GEWEIGERD, doelen: b.doelen, ververst: [], waarom: b.waarom });
      laatStaan(stap, script);
      continue;
    }
    const voor = momentopname(b.doelen, wortel);
    /* DE BYTES VAN VÓÓR DE RUN, en niet alleen hun hash: de verliesproef moet
       ze kunnen TERUGZETTEN. Een melding na een onomkeerbare verwijdering komt
       te laat, en dat is precies wat hier één keer is gebeurd. */
    const voorBytes = new Map(b.doelen
      .filter((p) => existsSync(join(wortel, p)))
      .map((p) => [p, readFileSync(join(wortel, p))]));
    const voorJson = new Map(b.doelen.map((p) => [p, jsonVan(p, wortel)]));
    if (!uitvoeren) {
      regels.push({
        ...basis, stand: STAPSTAND.DROOG, doelen: b.doelen, ververst: [], hashes_voor: voor,
        waarom: 'droogloop: deze stap mag draaien en is niet gedraaid omdat de aanroeper '
          + '`uitvoeren` niet heeft gezet',
      });
      continue;
    }
    const begin = Date.now();
    const r = draai(script);
    const duur_ms = Date.now() - begin;
    const na = momentopname(b.doelen, wortel);
    const ontbreekt = b.doelen.filter((p) => na[p] === null);
    if (r.error || r.status !== 0) {
      regels.push({
        ...basis, stand: STAPSTAND.MISLUKT, doelen: b.doelen, ververst: [], duur_ms,
        exitcode: r.status ?? null, signaal: r.signal || null,
        waarom: r.error
          ? `${r.error.code === 'ETIMEDOUT' ? `tijdslimiet van ${tijdslimietMs} ms verstreken` : String(r.error.message || r.error)}`
          : `exitcode ${r.status}${r.signal ? ` (signaal ${r.signal})` : ''}: ${staart(r.stderr)}`,
      });
      laatStaan(stap, script);
      continue;
    }
    if (ontbreekt.length) {
      regels.push({
        ...basis, stand: STAPSTAND.MISLUKT, doelen: b.doelen, ververst: [], duur_ms, exitcode: 0,
        waarom: `de stap eindigde op 0 maar ${ontbreekt.join(', ')} bestaat niet; een stap die zijn `
          + 'eigen uitvoer niet achterlaat, is niet geslaagd',
      });
      laatStaan(stap, script);
      continue;
    }
    const ververst = b.doelen.filter((p) => voor[p] !== na[p]);
    /* ---- de verliesproef, vóór de stabiliteitsproef ---- */
    const verliezen = [];
    for (const p of ververst) {
      const oud = voorJson.get(p);
      if (oud === null) continue;
      const v = verlies(oud, jsonVan(p, wortel));
      if (v.verloren) verliezen.push({ pad: p, ...v });
    }
    if (verliezen.length) {
      /* TERUGZETTEN, en de keten stopt hier. */
      const teruggezet = [];
      for (const { pad } of verliezen) {
        const bytes = voorBytes.get(pad);
        if (!bytes) continue;
        writeFileSync(join(wortel, pad), bytes);
        teruggezet.push(pad);
      }
      regels.push({
        ...basis, stand: STAPSTAND.MISLUKT, doelen: b.doelen, ververst: [], duur_ms, exitcode: 0,
        verlies: verliezen.map((v) => ({
          pad: v.pad,
          sleutels_weg: v.sleutels_weg.slice(0, 20),
          sleutels_weg_totaal: v.sleutels_weg.length,
          lijsten_gekrompen: v.lijsten_gekrompen.slice(0, 20),
        })),
        teruggezet,
        waarom: `deze stap nam gegevens weg die er al stonden: ${verliezen
          .map((v) => `${v.pad} (${v.verloren}, waaronder ${v.sleutels_weg.slice(0, 3).join(', ') || v.lijsten_gekrompen[0]})`)
          .join('; ')}. De oude bytes zijn TERUGGEZET en de keten stopt hier; een herbouw mag niets `
          + 'wegnemen dat zij niet zelf heeft gemaakt.',
      });
      laatStaan(stap, script);
      continue;
    }
    /* ---- de stabiliteitsproef, alleen op een stap die iets ververste ---- */
    let herhaling = null;
    if (ververst.length && stabiliteitsproef) {
      const tweede = draai(script);
      const na2 = momentopname(b.doelen, wortel);
      const afwijkend = b.doelen.filter((p) => na[p] !== na2[p]);
      herhaling = { exitcode: tweede.status ?? null, afwijkend };
      if (tweede.error || tweede.status !== 0 || afwijkend.length) {
        regels.push({
          ...basis, stand: STAPSTAND.MISLUKT, doelen: b.doelen, ververst, duur_ms, exitcode: 0,
          herhaling,
          waarom: afwijkend.length
            ? `niet stabiel onder herhaling: ${afwijkend.join(', ')} kreeg bij de tweede run andere `
              + 'bytes. Een stap die bij elke run iets anders schrijft, is geen herbouw van een '
              + 'afgeleide maar een gebeurtenis; de keten stopt hier.'
            : `de herhaling van deze stap mislukte (exitcode ${tweede.status}): ${staart(tweede.stderr)}`,
        });
        laatStaan(stap, script);
        continue;
      }
    }
    regels.push({
      ...basis,
      stand: ververst.length ? STAPSTAND.VERVERST : STAPSTAND.ONGEWIJZIGD,
      doelen: b.doelen, ververst, duur_ms, exitcode: 0,
      hashes_voor: voor, hashes_na: na,
      leest_eigen_uitvoer: b.leest_eigen_uitvoer || [],
      herhaling,
      waarom: ververst.length ? null
        : 'de stap is gedraaid en zijn uitvoer is byte-identiek: de afgeleide was al actueel',
    });
  }
  if (haak) for (const regel of regels) haak(regel);

  const tel = (stand) => regels.filter((r) => r.stand === stand).length;
  const mislukt = tel(STAPSTAND.MISLUKT);
  return {
    uitvoeren,
    stabiliteitsproef,
    toegestane_wortels: [...toegestaneWortels],
    stappen: regels,
    gedraaid: tel(STAPSTAND.VERVERST) + tel(STAPSTAND.ONGEWIJZIGD),
    ververst: [...new Set(regels.flatMap((r) => r.ververst || []))].sort(),
    ongewijzigd: tel(STAPSTAND.ONGEWIJZIGD),
    geweigerd: tel(STAPSTAND.GEWEIGERD),
    mislukt,
    niet_gedraaid: tel(STAPSTAND.NIET_GEDRAAID),
    droog: tel(STAPSTAND.DROOG),
    ok: mislukt === 0,
    /* DE STAPPEN DIE EEN AFGELEIDE ONVERVERST LIETEN, bij naam, met het pad.
       Zonder dit veld leest een keten die na twee stappen ophoudt als een
       keten van twee stappen. */
    tegengehouden_door: [...new Set(onververst.values())].filter(Boolean),
    onververst: Object.fromEntries(onververst),
  };
}

/** De laatste regels van een foutstroom, kort genoeg voor een journaalregel. */
function staart(tekst, max = 400) {
  const t = String(tekst || '').trim();
  return t.length > max ? `…${t.slice(-max)}` : (t || 'geen foutuitvoer');
}

/* ================================================== het plan voor één bron */

/**
 * Wat moet er opnieuw als deze bron verandert?
 *
 * `nieuweWaarde` is optioneel. Mét waarde wordt de inhoudshash vergeleken en
 * kan het antwoord "niets" zijn — dat is de short-circuit van
 * `actualisatie.mjs` en de reden dat verversen hier goedkoop is. Zónder waarde
 * is dit het plan VOOR HET GEVAL de bron wijzigt, en dan staat er in
 * `gewijzigd: null` dat er niets is vergeleken.
 *
 * `index` en `staat` zijn de bestaande structuren uit `actualisatie.mjs`. Geeft
 * de aanroeper ze niet mee, dan is het rapportagedeel van het plan leeg met de
 * reden erbij — niet "nul rapportages geraakt", want dat is een bewering over
 * een voorraad die wij niet hebben gezien.
 */
export function invalidatieplan(bronsleutel, {
  nieuweWaarde = undefined, index = null, staat = null, graaf = null, nu = peilmoment(),
} = {}) {
  const b = bronUit(bronsleutel);              // weigert een onbekende bron
  const g = graaf || bouwGraaf();
  const info = g.bronnen.get(bronsleutel);
  const eigenDatasets = info ? info.datasets : [];

  /* ---- 1 · is er werkelijk iets gewijzigd? ---- */
  let gewijzigd = null;
  let hash = null;
  let vorige = null;
  if (nieuweWaarde !== undefined) {
    const vorigeStaat = staat || staatUitSchijf({ nu }).staat;
    vorige = vorigeStaat?.[bronsleutel]?.dataversie || null;
    const uitkomst = isGewijzigd(vorige, nieuweWaarde);
    gewijzigd = uitkomst.gewijzigd;
    hash = uitkomst.hash;
  }

  /* ---- 2 · de rapportages, via de bestaande index ---- */
  let rapportages = null;
  if (index) {
    rapportages = nieuweWaarde !== undefined && staat
      ? actualiseer(index, staat, bronsleutel, nieuweWaarde, { nu })
      : geraakteRapportages(index, bronsleutel);
  }

  /* ---- 3 · de datasets en pagina's, via de graaf ---- */
  /* DE TERUGVAL DRAAGT DE VOLLE VORM VAN `herbouwketen()`, en dat was tot
     5 december 2026 niet zo: `overgeslagen` en `bibliotheken` ontbraken.
     Zolang elke taak in het taakregister een eigen gecommit register had, werd
     die tak nooit bereikt. Zodra een bron ZONDER eigen dataset een taak kreeg
     (G-f8af5d27: de capaciteitswerkkopie en de drie contractproeven), kwam
     `plan.overgeslagen` als `undefined` bij `verwerkBron()` aan en gooide
     `plan.overgeslagen.map()` — gemeten: drie van de veertien taken mislukten
     met "Cannot read properties of undefined (reading 'map')" en het
     cyclusoordeel werd FAIL met drie dode letters. Een terugval die een VELD
     minder heeft dan de echte uitkomst, is geen terugval maar een tweede vorm. */
  const keten = eigenDatasets.length
    ? herbouwketen(eigenDatasets, { graaf: g })
    : {
      stappen: [], keuringen: [], overgeslagen: [], bibliotheken: [], rondes: 0, afgekapt: false,
    };

  /* STAP NUL: wie HAALT deze dataset op? Dat is het script dat hem schrijft,
     en het moet vóór de herbouw draaien. Zonder deze stap begint het plan bij
     het hergenereren van pagina's uit de data die net verouderd bleek. */
  const producenten = [...new Set(eigenDatasets.flatMap(
    (p) => g.datasets.get(p)?.geschreven_door || []
  ))].map((script) => ({
    soort: SOORT.SCRIPT,
    ronde: 0,
    script,
    opdracht: `node ${script}`,
    omdat: eigenDatasets.filter((p) => (g.datasets.get(p)?.geschreven_door || []).includes(script)),
    schrijft: eigenDatasets.filter((p) => (g.datasets.get(p)?.geschreven_door || []).includes(script)),
    is_keuring: false,
  }));

  /* ---- 4 · het handwerk ---- */
  const mensenwerk = [];
  if (!info || (!info.adapters.length && !eigenDatasets.length)) {
    mensenwerk.push({
      soort: SOORT.MENS,
      wat: `${bronsleutel} heeft geen adapter en geen gecommit bestand; er is niets te herbouwen. `
        + 'Aansluiten is ontwikkelwerk en geen verversing.',
    });
  }
  if (b.secretnaam) {
    mensenwerk.push({
      soort: SOORT.MENS,
      wat: `deze bron leest de sleutel \`${b.secretnaam}\` uit de omgeving. Zonder die sleutel `
        + 'levert verversen niets op.',
    });
  }
  if (b.actualisatie?.grond === GROND.GEEN_KLOK) {
    mensenwerk.push({
      soort: SOORT.MENS,
      wat: 'het register geeft deze bron geen actualisatiefrequentie (GEEN_KLOK). Hij verloopt dus '
        + 'nooit automatisch; wanneer hij opnieuw gemeten moet worden, is een besluit.',
    });
  }

  return {
    bron: bronsleutel,
    naam: b.naam,
    gewijzigd,
    hash,
    vorige_hash: vorige,
    /* NIETS DOEN IS EEN GELDIGE UITKOMST, en de meest voorkomende. Bij een
       gelijke inhoudshash wordt de klok verzet en verandert er geen enkel
       document. */
    conclusie: gewijzigd === false
      ? 'de inhoud is gelijk: de bron is opnieuw bevestigd en er hoeft NIETS opnieuw'
      : gewijzigd === null
        ? 'er is geen nieuwe waarde meegegeven; dit is het plan VOOR HET GEVAL deze bron wijzigt'
        : 'de inhoud is gewijzigd; de stappen hieronder moeten in deze volgorde',
    datasets: eigenDatasets,
    modules: info ? info.modules.map((m) => m.module) : [],
    /* De ophaalstap (ronde 0) staat vooraan; daarna de herbouw in
       ketenvolgorde. Bij een gelijke inhoudshash is de lijst leeg. */
    stappen: gewijzigd === false ? [] : [...producenten, ...keten.stappen.filter((s2) => !producenten.some((p2) => p2.script === s2.script))],
    keuringen: keten.keuringen,
    overgeslagen: keten.overgeslagen,
    bibliotheken: keten.bibliotheken || [],
    rapportages: rapportages
      ? {
        geraakt: rapportages.ids?.length ?? 0,
        bezocht: rapportages.bezocht ?? 0,
        voorraad: rapportages.voorraad ?? 0,
        ids: (rapportages.ids || []).slice(0, 25),
      }
      : {
        geraakt: null,
        waarom: 'er is geen rapportage-index meegegeven. Hoeveel rapportages deze bron gebruiken, '
          + 'is daarmee NIET GEMETEN — geef een index uit actualisatie.mjs mee om dat te bepalen.',
      },
    mensenwerk,
    /* Wat deze laag NIET doet, in het plan zelf. Zo kan niemand de uitkomst
       lezen als "het is al gebeurd". */
    uitgevoerd: false,
    uitvoering: 'NIET UITGEVOERD DOOR DEZE FUNCTIE. `invalidatieplan()` is de PLANNER en blijft '
      + 'puur: hij start geen proces. Het uitvoeren gebeurt in `voerHerbouwUit(plan.stappen)`, die '
      + 'per stap meet of hij mag draaien en of zijn uitvoer werkelijk is bijgewerkt; de scheduler '
      + 'roept hem aan en legt de uitkomst in het journaal.',
  };
}

/* ====================================================== de volle ronde */

/**
 * Een index vullen uit gerenderde rapportobjecten.
 *
 * Dit is de brug die in de praktijk ontbreekt: `actualisatie.mjs` kan precies
 * uitrekenen welke rapportages een bron gebruiken, maar iemand moet de
 * rapportages eerst aanmelden. `sleutelsUitRapport()` doet de omzetting van
 * leesbare bronnamen naar registersleutels; wat die functie niet kent, komt
 * hier terug in `onbekend` en wordt NIET weggelaten — een bron die in geen
 * index staat, invalideert nooit en toont straks maanden een oud getal.
 */
export function indexUitRapporten(rapporten) {
  const index = nieuweIndex();
  const onbekend = [];
  for (const { id, rapport } of rapporten) {
    const s = sleutelsUitRapport(rapport);
    if (s.onbekend.length) onbekend.push({ id, bronnen: s.onbekend });
    voegRapportageToe(index, id, {
      modules: s.modules,
      bronnen: s.bronnen,
      dataversie: s.dataversie,
    });
  }
  return { index, onbekend };
}

/**
 * HET DRAAIBOEK — wat er zou moeten draaien, en hoe vaak.
 *
 * Dit is met opzet een BESCHRIJVING en geen planning. Er wordt niets
 * ingeschreven in een cron, geen proces gestart en geen timer gezet; de
 * uitvoering is een beslissing van de hoofdsessie en de directie.
 *
 * De frequenties komen uit `BRONREGISTER[x].actualisatie`, met de GROND erbij:
 * `GEMETEN_IN_REGISTER` betekent dat de bron zelf zegt hoe vaak hij verandert,
 * `BELEID` dat wij de horizon hebben gekozen, en `GEEN_KLOK` dat er geen
 * frequentie is. Dat onderscheid hoort in het draaiboek, want alleen het
 * eerste is een feit.
 */
export function draaiboek({ nu = peilmoment(), graaf = null } = {}) {
  const g = graaf || bouwGraaf();
  const actualiteit = actualiteitPerBron({ nu, graaf: g });
  const perBron = new Map(actualiteit.rijen.map((r) => [r.bron, r]));

  const regels = [];
  for (const sleutel of bronsleutels()) {
    const b = BRONREGISTER[sleutel];
    const r = perBron.get(sleutel);
    const info = g.bronnen.get(sleutel);
    const plan = invalidatieplan(sleutel, { graaf: g, nu });

    regels.push({
      bron: sleutel,
      naam: b.naam,
      frequentie_dagen: b.actualisatie?.dagen ?? null,
      grond: b.actualisatie?.grond ?? GROND.GEEN_KLOK,
      /* Een frequentie zonder grond is een getal waar niemand op kan sturen;
         een BELEID-frequentie mag een beheerder veranderen, een
         GEMETEN_IN_REGISTER-frequentie niet zonder nieuwe meting. */
      mag_beheerder_wijzigen: b.actualisatie?.grond === GROND.BELEID,
      laatste_meting: r?.meetdatum ?? null,
      oordeel: r?.oordeel ?? null,
      nu_aan_de_orde: r?.oordeel === ACTUALITEIT.VEROUDERD || r?.oordeel === ACTUALITEIT.GEEN_MEETDATUM,
      gevolg_van_wegvallen: b.gevolg,
      modules: info ? info.modules.map((m) => m.module) : [],
      ophalen: b.adapter || (info && info.adapters.length)
        ? `de adapter(s) ${(info?.adapters || []).map((a) => `${a.functie}()`).join(', ') || b.adapter} aanroepen en de uitkomst door actualiseer() halen`
        : plan.stappen.filter((s2) => s2.ronde === 0).map((s2) => s2.opdracht).join(' ; ')
          || 'geen adapter en geen haalscript: deze bron wordt met de hand ververst',
      daarna: plan.stappen.map((s) => s.opdracht),
      keuringen: plan.keuringen.map((s) => s.opdracht),
    });
  }

  const nuAan = regels.filter((r) => r.nu_aan_de_orde);
  return {
    peildatum: new Date(nu).toISOString().slice(0, 10),
    /* De zwaarste gevolgen bovenaan. Wie dit van boven naar beneden afwerkt,
       repareert eerst de bron die een rapport laat omvallen. */
    nu_aan_de_orde: nuAan.sort((a, b) => zwaarte(b.gevolg_van_wegvallen) - zwaarte(a.gevolg_van_wegvallen)),
    regels,
    uitvoering: 'NIET GEPLAND EN NIET GESTART. Dit draaiboek beschrijft wat er zou moeten draaien. '
      + 'Er is geen cron, geen daemon en geen watcher aangemaakt; dat is een beslissing van de '
      + 'directie en de hoofdsessie.',
    waarschuwingen: actualiteit.waarschuwingen,
  };
}

const ZWAARTE = ['RAPPORT_VALT_OM', 'POORT_VALT_OM', 'MODULE_LEEG', 'DEGRADEERT', 'GEEN'];
const zwaarte = (g) => ZWAARTE.length - ZWAARTE.indexOf(g);

/** De inhoudshash van een dataset op schijf, voor een vergelijking met de staat. */
export function datasethash(relpad) {
  const json = leesDataset(relpad);
  if (json === null) return null;
  return inhoudshash(json);
}
