#!/usr/bin/env node
/* ============================================================================
   BLADBEELD — een afbeelding van elke bladzijde, en een basislijn eroverheen
   ----------------------------------------------------------------------------
   Gebruik:
     node scripts/rapport/bladbeeld.mjs
     node scripts/rapport/bladbeeld.mjs --map uitvoer/voorbeelden-ronde3
     node scripts/rapport/bladbeeld.mjs --poort      # verandering = exitcode 1

   WAAROM DIT BESTAAT. `bladkeuring.mjs:17-20` zegt het zelf: "Dit vervangt het
   kijken niet." Dat klopt, en het blijft kloppen — smaak, toon en een tabel die
   inhoudelijk niets zegt, daar heeft geen meting een oordeel over. Maar zonder
   een AFBEELDING van elke bladzijde kan die mens helemaal niet kijken: hij zou
   zesentwintig PDF's één voor één moeten openen en doorscrollen. Een
   onafhankelijke review mat op 3 december 2026 dat er van geen enkel
   rapportageblad een visueel artefact bestond; de 25 schermafdrukken in dit
   project zijn websitepagina's.

   Dit script maakt dat artefact. Het KIJKEN blijft menselijk werk; het
   AANLEVEREN van het materiaal is zuiver lokaal werk, en dat is wat hier staat.

   DRIE DINGEN, EN NIET MEER:
     1. per bladzijde een PNG, met een naam die tussen twee rondes gelijk blijft;
     2. een index die per rapportagetype door de bladen loopt, met bladnummer
        en rapportagetitel erbij;
     3. een VINGERAFDRUK per blad, zodat een volgende ronde kan zeggen WELKE
        bladen zijn veranderd in plaats van alleen DAT er iets anders is.

   DE BLADTELLING KOMT UIT DEZELFDE PDF ALS DE BLADKEURING. Dit script telt
   niet zelf; het vergelijkt het aantal gerasterde bladen met wat
   `keurPdf()` uit `bladkeuring.mjs` op hetzelfde bestand meet. Wijken die
   twee af, dan is dat een FOUT en geen afrondingskwestie — dan leest de ene
   laag een ander document dan de andere.

   WAAROM POPPLER EN GEEN TWEEDE BROWSERKETEN. De bladindeling bestaat alleen
   IN de PDF: de renderer kent secties, de browser kent een scrollhoogte, en
   pas `--print-to-pdf` hakt dat in bladen. Een schermafdruk van de HTML is dus
   geen schermafdruk van een BLAD. `pdftoppm` komt uit hetzelfde poppler-pakket
   als de `pdftotext` waar `bladkeuring.mjs` al op draait, dus dit voegt geen
   afhankelijkheid toe — en het rastert gegarandeerd dezelfde bladen als de
   keuring telt. `vindBrowser()` uit `pdf.mjs` wordt wél gebruikt, maar voor
   wat hij werkelijk weet: WELKE browser de PDF's heeft gezet. Dat hoort in de
   basislijn, want een andere Chrome geeft een andere PDF.

   WAT DE VINGERAFDRUK WEL EN NIET KAN ONDERSCHEIDEN — lees dit vóór je een
   rode uitslag gelooft. De drie getallen hieronder zijn op 3 december 2026
   gemeten op de gebiedsrapportage Arnhem (10 bladen, 3.520 vlakken) en op de
   corporatierapportage Nijmegen (1 blad), met poppler 26.08.0:

     WEL  — dat er inkt is bijgekomen, weggevallen of opgeschoven. GEMETEN:
            één woord uit een alinea halen en opnieuw afdrukken verschoof één
            vlak met 9 van 255; zes woorden uit een alinea van de bedrijfspand-
            rapportage halen verschoof drie vlakken met maximaal 7. Dat is de
            orde van grootte waar de speling van 3 op is gezet. Een blad erbij
            of eraf ziet hij sowieso, want dan verandert de bladtelling.
     WEL  — herhaalbaar op dezelfde machine. GEMETEN: dezelfde PDF twee keer
            rasteren geeft 0 van 255 verschil op elk van de 3.520 vlakken.
     NIET — WAT er is veranderd. Het raster is 16 bij 22 vlakken van ongeveer
            13 bij 13 mm; verder dan 'rechtsonder' komt de aanwijzing niet, en
            welk cijfer er staat weet alleen de TEKSTcontrole van
            `bladkeuring.mjs`. De twee lagen vullen elkaar aan.
     NIET — of een verschil uit de INHOUD komt of uit de RASTERAAR, en dit is
            de harde grens. GEMETEN: dezelfde PDF op 37 in plaats van 36 dpi
            rasteren verschoof 37 vlakken met maximaal 13 van 255 — MEER dan de
            verwijderde alinea hierboven. Een andere poppler, een andere
            lettertypeversie of een andere Chrome doet hetzelfde soort ding.
            Die twee zijn dus niet uit elkaar te houden door de speling te
            verruimen: elke speling die een andere rasteraar verdraagt, laat
            ook een verdwenen regel door.

            Daarom lost dit script het aan de andere kant op. De basislijn
            draagt zijn eigen omgeving mee, en de vergelijking WEIGERT een
            oordeel zodra die omgeving afwijkt: de uitslag is dan
            NIET_VERGELIJKBAAR en niet VERANDERD. Een basislijn die op elke
            machine rood wordt, is geen basislijn maar een alarm dat na één
            keer wordt uitgezet.
     NIET — kleur. Het raster is grijswaarde. Een blauwe kop die rood wordt,
            blijft onzichtbaar voor de vingerafdruk — maar niet voor de mens
            die de PNG bekijkt, en dat is het hele punt van dit script.
   ========================================================================== */
import { execFileSync, spawnSync } from 'node:child_process';
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync,
  statSync, writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

import { keurPdf as keurBladen } from './bladkeuring.mjs';
import { vindBrowser } from './pdf.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..');

/* De map waar `cli.mjs --voorbeelden` in de vorige ronden naartoe schreef. Hij
   staat in .gitignore met het commando erbij dat hem opnieuw maakt. */
export const STANDAARD_PDFMAP = join(WORTEL, 'uitvoer', 'voorbeelden-ronde3');
export const STANDAARD_UITMAP = join(WORTEL, 'uitvoer', 'bladbeeld');

/* DE RESOLUTIE VAN DE AFBEELDING. Gemeten op de gebiedsrapportage Arnhem:
   100 dpi geeft 827 bij 1169 pixels en ongeveer 100 kB per blad — leesbaar tot
   op de voetregel, en 26 documenten samen ruim 30 MB. Dat is precies de reden
   dat de uitvoermap genegeerd wordt: regenereerbaar, en te groot om in de
   geschiedenis te zetten. */
export const DPI_BEELD = 100;

/* DE RESOLUTIE VAN DE VINGERAFDRUK is met opzet veel lager, en dat is geen
   zuinigheid maar de kern van de zaak. Op 36 dpi is een A4 298 bij 421 pixels;
   elk rastervlak is dan ongeveer 19 bij 19 pixels, en het gemiddelde over
   ~360 pixels is ongevoelig voor de randverzachting waarin twee poppler-
   versies van elkaar verschillen. Op volle resolutie zou elke machine een
   andere vingerafdruk geven. */
export const DPI_VINGERAFDRUK = 36;

/* HET RASTER. 16 kolommen bij 22 rijen over A4 (210×297 mm) geeft vlakken van
   13,1 bij 13,5 mm: bijna vierkant, en grof genoeg om een verschuiving van een
   tekstregel te zien zonder op elke letter af te gaan.

   SPELING. Het gemiddelde grijs per vlak staat op 0–255.

   DRIE IS GEMETEN EN NIET GEKOZEN. De eerste opzet hield zes aan, omdat dat
   een veilig getal leek. Daarna is de echte ruis gemeten: dezelfde PDF twee
   keer rasteren met dezelfde poppler geeft 0 verschil op elk van de 3.520
   vlakken — de rasteraar is deterministisch, en er is dus geen ruis om op te
   vangen. Aan de andere kant: zes woorden uit een alinea halen en de PDF
   opnieuw zetten gaf een grootste vlakverschil van 7. Met speling 6 was dat
   één punt van onopgemerkt blijven. Drie houdt nog altijd drie keer de
   gemeten ruis over, en halveert wat ongezien voorbij kan komen.

   GROTER MAKEN HELPT NIET tegen een ANDERE rasteraar — zie de kop: die
   verschuift tot 13, méér dan een verwijderde alinea. Dat probleem is niet met
   speling op te lossen maar met `omgevingSleutel()`. */
export const RASTER = { kolommen: 16, rijen: 22, speling: 3 };

/* ==========================================================================
   PGM LEZEN — grijswaarden zonder bibliotheek
   --------------------------------------------------------------------------
   `pdftoppm -gray` schrijft binair PGM (P5): een kop van drie getallen in
   ASCII, dan de pixels als bytes. Dat is in twintig regels te lezen; een
   beeldbibliotheek zou een afhankelijkheid toevoegen aan een keten die
   uitdrukkelijk zonder wil draaien (zie de kop van `meet.mjs`).
   ========================================================================== */

/**
 * Leest een binaire PGM (P5) en geeft breedte, hoogte en de pixelbytes.
 * Gooit bij alles wat geen P5 is — een stille terugval zou een vingerafdruk
 * over onzin opleveren, en dat is erger dan geen vingerafdruk.
 */
export function leesPgm(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (buf.length < 2 || buf[0] !== 0x50 || buf[1] !== 0x35) {
    throw new Error('dit is geen binaire PGM (P5)');
  }
  let i = 2;
  const getallen = [];
  /* Een PGM-kop mag commentaarregels dragen die met '#' beginnen; poppler
     schrijft ze niet, maar een lezer die erop stukloopt is alsnog kapot. */
  while (getallen.length < 3) {
    while (i < buf.length && /\s/.test(String.fromCharCode(buf[i]))) i += 1;
    if (buf[i] === 0x23) {
      while (i < buf.length && buf[i] !== 0x0a) i += 1;
      continue;
    }
    let cijfers = '';
    while (i < buf.length && buf[i] >= 0x30 && buf[i] <= 0x39) {
      cijfers += String.fromCharCode(buf[i]);
      i += 1;
    }
    if (!cijfers) throw new Error('de PGM-kop is onleesbaar');
    getallen.push(Number(cijfers));
  }
  const [breedte, hoogte, maxwaarde] = getallen;
  if (maxwaarde !== 255) throw new Error(`PGM met maxwaarde ${maxwaarde}; alleen 255 wordt gelezen`);
  /* Precies één witruimteteken scheidt de kop van de pixels. */
  i += 1;
  const pixels = buf.subarray(i, i + breedte * hoogte);
  if (pixels.length !== breedte * hoogte) {
    throw new Error(`de PGM draagt ${pixels.length} pixels, de kop belooft ${breedte * hoogte}`);
  }
  return { breedte, hoogte, pixels };
}

/* ==========================================================================
   DE VINGERAFDRUK
   ========================================================================== */

/**
 * Het gemiddelde grijs per rastervlak, als bytes 0–255.
 * De vlakgrenzen lopen evenredig mee met de beeldmaat, zodat een raster op
 * 36 dpi en een raster op 72 dpi dezelfde vlakken beschrijven.
 */
export function vlakkenVan(beeld, raster = RASTER) {
  const { kolommen, rijen } = raster;
  const uit = new Uint8Array(kolommen * rijen);
  for (let r = 0; r < rijen; r += 1) {
    const y0 = Math.floor((r * beeld.hoogte) / rijen);
    const y1 = Math.max(y0 + 1, Math.floor(((r + 1) * beeld.hoogte) / rijen));
    for (let k = 0; k < kolommen; k += 1) {
      const x0 = Math.floor((k * beeld.breedte) / kolommen);
      const x1 = Math.max(x0 + 1, Math.floor(((k + 1) * beeld.breedte) / kolommen));
      let som = 0;
      let n = 0;
      for (let y = y0; y < y1; y += 1) {
        const rij = y * beeld.breedte;
        for (let x = x0; x < x1; x += 1) { som += beeld.pixels[rij + x]; n += 1; }
      }
      uit[r * kolommen + k] = Math.round(som / n);
    }
  }
  return uit;
}

/** De vlakken als hexadecimale tekst: twee tekens per vlak, compact en leesbaar. */
export function naarHex(vlakken) {
  return Buffer.from(vlakken).toString('hex');
}

/** De omgekeerde weg. */
export function uitHex(hex) {
  return new Uint8Array(Buffer.from(String(hex), 'hex'));
}

/** Een kort kenmerk over de vlakken: genoeg om 'gelijk?' in één blik te zien. */
export function kenmerkVan(hex) {
  return createHash('sha256').update(String(hex)).digest('hex').slice(0, 16);
}

/**
 * Welke vlakken zijn méér dan de speling veranderd?
 *
 * DE VERGELIJKING LOOPT OVER DE WAARDEN EN NIET OVER HET KENMERK, en dat is
 * met opzet: een hash over gekwantiseerde waarden slaat om zodra een vlak
 * toevallig op een kwantisatiegrens ligt, en dan is de basislijn rood door
 * afronding. Met een speling op de waarde zelf gebeurt dat niet.
 */
export function veranderdeVlakken(hexOud, hexNieuw, speling = RASTER.speling) {
  const a = uitHex(hexOud);
  const b = uitHex(hexNieuw);
  if (a.length !== b.length) {
    throw new Error(`rasters van ongelijke maat: ${a.length} tegen ${b.length} vlakken`);
  }
  const indexen = [];
  let grootste = 0;
  for (let i = 0; i < a.length; i += 1) {
    const verschil = Math.abs(a[i] - b[i]);
    if (verschil > grootste) grootste = verschil;
    if (verschil > speling) indexen.push(i);
  }
  return { indexen, grootste };
}

const BANDEN_HORIZONTAAL = ['links', 'midden', 'rechts'];
const BANDEN_VERTICAAL = ['boven', 'midden', 'onder'];

/** Waar op het blad liggen die vlakken? Negen gebieden, in gewone woorden. */
export function benoemVlakken(indexen, raster = RASTER) {
  const namen = new Set();
  for (const i of indexen) {
    const k = i % raster.kolommen;
    const r = Math.floor(i / raster.kolommen);
    const h = BANDEN_HORIZONTAAL[Math.min(2, Math.floor((k * 3) / raster.kolommen))];
    const v = BANDEN_VERTICAAL[Math.min(2, Math.floor((r * 3) / raster.rijen))];
    namen.add(h === 'midden' && v === 'midden' ? 'midden' : `${h}${v}`);
  }
  return [...namen].sort();
}

/* ==========================================================================
   NAMEN DIE TUSSEN TWEE RONDEN GELIJK BLIJVEN
   ========================================================================== */

/**
 * `blad-07.png` — altijd met voorloopnullen, altijd even breed binnen één
 * document, zodat een alfabetische lijst ook de bladvolgorde is.
 *
 * `pdftoppm` doet dit zelf ook, maar met een breedte die van het aantal
 * bladen afhangt: negen bladen geeft `-1` tot `-9`, tien bladen `-01` tot
 * `-10`. Eén blad erbij hernoemt dan elk bestand van het document en dan is
 * geen enkele naam meer tussen twee ronden te vergelijken. Vandaar een eigen,
 * vaste breedte van minstens twee cijfers.
 */
export function bladnaam(nummer, totaal, extensie = 'png') {
  const breedte = Math.max(2, String(Math.max(1, totaal)).length);
  return `blad-${String(nummer).padStart(breedte, '0')}.${extensie}`;
}

/** Een mapnaam die niet uit zijn eigen map kan ontsnappen. */
export function veiligeMapnaam(naam) {
  const schoon = String(naam || 'document')
    .replace(/[^\w.-]+/g, '-')
    .replace(/\.{2,}/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 120);
  return schoon || 'document';
}

/* ==========================================================================
   DE OMGEVING — waartegen een basislijn wél en niet te vergelijken is
   ========================================================================== */

/* `pdftoppm -v` SCHRIJFT NAAR STDERR EN STOPT MET EXITCODE 99. Met
   `execFileSync` gooit dat, en met alleen stdout lezen blijft de uitkomst leeg
   — gemeten: de eerste versie van dit script meldde daarop "pdftoppm is niet
   beschikbaar" terwijl hij gewoon in /opt/homebrew/bin stond. Dus
   `spawnSync`, en beide stromen lezen. */
function versieVan(uitvoerbaar, vlaggen) {
  const r = spawnSync(uitvoerbaar, vlaggen, { encoding: 'utf8', timeout: 10000 });
  if (r.error) return null;
  const regel = `${r.stdout || ''}${r.stderr || ''}`.split('\n').map((s) => s.trim()).find(Boolean);
  return regel || null;
}

/**
 * Wat de pixels bepaalt, en wat alleen context is.
 *
 * `rasteraar` + `dpi` + `raster` bepalen de vingerafdruk van een GEGEVEN PDF.
 * Die drie vormen samen de sleutel waarop twee basislijnen vergelijkbaar zijn.
 * De `browser` staat erbij omdat hij bepaalt hoe de PDF ZELF eruitziet — maar
 * hij is geen deel van de sleutel: wie een oude PDF opnieuw rastert, krijgt
 * dezelfde pixels, ook met een nieuwere Chrome op de machine.
 */
export function omgeving() {
  const browser = vindBrowser();
  return {
    rasteraar: versieVan('pdftoppm', ['-v']) || 'pdftoppm — versie niet gemeten',
    dpi: { beeld: DPI_BEELD, vingerafdruk: DPI_VINGERAFDRUK },
    raster: { ...RASTER },
    browser: browser ? (versieVan(browser, ['--version']) || basename(browser)) : null,
    platform: `${process.platform}-${process.arch}`,
  };
}

/** De sleutel waarop twee basislijnen vergelijkbaar zijn. */
export function omgevingSleutel(o) {
  return [
    o?.rasteraar ?? '?',
    `dpi${o?.dpi?.vingerafdruk ?? '?'}`,
    `${o?.raster?.kolommen ?? '?'}x${o?.raster?.rijen ?? '?'}`,
  ].join(' | ');
}

/* ==========================================================================
   HET DOCUMENT BESCHRIJVEN
   ========================================================================== */

/**
 * Titel, type en status bij een PDF, uit de JSON die `cli.mjs` ernaast zet.
 *
 * Ontbreekt die JSON, dan staat er wat er te meten valt en niets meer: de
 * bestandsnaam. Een titel verzinnen uit een bestandsnaam zou in de index als
 * meting worden gelezen.
 */
export function beschrijfDocument(pdfPad) {
  const bestand = basename(pdfPad, '.pdf');
  const isBijlage = bestand.endsWith('-bijlage');
  const kern = isBijlage ? bestand.slice(0, -'-bijlage'.length) : bestand;
  const jsonPad = join(dirname(pdfPad), `${kern}.json`);

  const beschrijving = {
    bestand, kern, isBijlage, pdfPad,
    titel: null, ondertitel: null, typelabel: null, vastgoedtype: null,
    status: null, dataversie: null, jsonAanwezig: false,
  };
  if (!existsSync(jsonPad)) return beschrijving;

  try {
    const j = JSON.parse(readFileSync(jsonPad, 'utf8'));
    beschrijving.jsonAanwezig = true;
    beschrijving.titel = j.titel ?? null;
    beschrijving.ondertitel = j.ondertitel ?? null;
    beschrijving.typelabel = j.typelabel ?? null;
    beschrijving.vastgoedtype = j.vastgoedtype ?? null;
    beschrijving.status = j.status ?? null;
    beschrijving.dataversie = j.dataversie ?? null;
  } catch (e) {
    beschrijving.leesfout = e.message;
  }
  return beschrijving;
}

/**
 * Het rapportagetype waaronder dit document in de index komt te staan.
 *
 * ZONDER `typelabel` KRIJGT DE GROEP ZIJN HERKOMST IN DE NAAM. Een rapportage
 * die weigert draagt geen typelabel — gemeten op de twee weigeringen in de
 * voorbeeldenset — en dan valt de groep terug op `vastgoedtype`. Die waarde is
 * kleingeschreven, en zo stonden er in de index twee koppen 'Bedrijfspand' en
 * 'bedrijfspand' naast elkaar die er als hetzelfde type uitzagen. De herkomst
 * erbij zetten is eerlijker dan de hoofdletter rechtzetten: het verschil zit
 * niet in de spelling maar in wat de JSON wél draagt. */
export function typegroep(b) {
  if (b.typelabel) return b.typelabel;
  if (b.vastgoedtype) return `${b.vastgoedtype} — geen typelabel in de JSON`;
  return '(type niet in de JSON)';
}

/** De titel zoals hij op een bladbijschrift komt te staan. */
export function toonTitel(b) {
  if (b.titel) return b.titel;
  if (b.status) return `(geen titel — status ${b.status})`;
  return `(geen JSON naast ${b.bestand}.pdf)`;
}

/* ==========================================================================
   RASTEREN
   ========================================================================== */

function pdftoppm(argumenten) {
  return execFileSync('pdftoppm', argumenten, {
    stdio: ['ignore', 'pipe', 'pipe'], timeout: 180000, maxBuffer: 1024 * 1024 * 8,
  });
}

/** De bestanden die pdftoppm wegschreef, op bladnummer gesorteerd. */
function gerasterd(map, voorvoegsel, extensie) {
  return readdirSync(map)
    .filter((n) => n.startsWith(`${voorvoegsel}-`) && n.endsWith(`.${extensie}`))
    .map((n) => ({ naam: n, nummer: Number(n.slice(voorvoegsel.length + 1, -(extensie.length + 1))) }))
    .filter((x) => Number.isFinite(x.nummer))
    .sort((a, b) => a.nummer - b.nummer);
}

/**
 * Rastert één PDF: een PNG per blad in `doelmap`, plus de vingerafdruk.
 *
 * @returns {{bladen: Array, gerasterd: number}}
 */
export function rasterDocument(pdfPad, doelmap, { dpiBeeld = DPI_BEELD, dpiVinger = DPI_VINGERAFDRUK, raster = RASTER } = {}) {
  mkdirSync(doelmap, { recursive: true });
  const werkmap = mkdtempSync(join(tmpdir(), 'vibe-bladbeeld-'));
  try {
    pdftoppm(['-png', '-r', String(dpiBeeld), pdfPad, join(werkmap, 'b')]);
    pdftoppm(['-gray', '-r', String(dpiVinger), pdfPad, join(werkmap, 'g')]);

    const beelden = gerasterd(werkmap, 'b', 'png');
    const grijzen = gerasterd(werkmap, 'g', 'pgm');
    if (beelden.length !== grijzen.length) {
      throw new Error(`${beelden.length} afbeeldingen tegen ${grijzen.length} grijsrasters`);
    }

    const totaal = beelden.length;
    const bladen = [];
    /* Oude bladen van een vorige ronde die nu niet meer bestaan, moeten weg:
       anders toont de map een blad 11 dat het document niet meer heeft. Alleen
       bestanden met de eigen naamvorm, in een map die dit script zelf heeft
       aangemaakt. */
    const blijft = new Set();

    for (let i = 0; i < totaal; i += 1) {
      const nummer = i + 1;
      const naam = bladnaam(nummer, totaal);
      blijft.add(naam);
      const doel = join(doelmap, naam);
      writeFileSync(doel, readFileSync(join(werkmap, beelden[i].naam)));

      const beeld = leesPgm(readFileSync(join(werkmap, grijzen[i].naam)));
      const vlakken = vlakkenVan(beeld, raster);
      const hex = naarHex(vlakken);
      let som = 0;
      for (const v of vlakken) som += v;
      bladen.push({
        nummer,
        bestand: naam,
        bytes: statSync(doel).size,
        breedte: beeld.breedte,
        hoogte: beeld.hoogte,
        vlakken: hex,
        kenmerk: kenmerkVan(hex),
        gemiddeldGrijs: Math.round(som / vlakken.length),
      });
    }

    for (const n of readdirSync(doelmap)) {
      if (/^blad-\d+\.png$/.test(n) && !blijft.has(n)) rmSync(join(doelmap, n), { force: true });
    }
    return { bladen };
  } finally {
    try { rmSync(werkmap, { recursive: true, force: true }); } catch { /* laat staan */ }
  }
}

/* ==========================================================================
   DE BASISLIJN
   ========================================================================== */

/**
 * Vergelijkt twee basislijnen.
 *
 * Vier uitkomsten, en het verschil tussen de laatste twee doet het werk:
 *   GEEN_BASISLIJN     er was niets om tegen te houden; dit is ronde één
 *   NIET_VERGELIJKBAAR de rasteraar of het raster is anders — geen oordeel
 *   GELIJK             elk blad binnen de speling
 *   VERANDERD          deze bladen zijn anders, en deze gebieden erop
 */
export function vergelijkBasislijn(oud, nieuw, speling = RASTER.speling) {
  if (!oud || !oud.documenten) {
    return { oordeel: 'GEEN_BASISLIJN', waarom: 'er staat nog geen basislijn naast de afbeeldingen', bladen: [] };
  }
  const sleutelOud = omgevingSleutel(oud.omgeving);
  const sleutelNieuw = omgevingSleutel(nieuw.omgeving);
  if (sleutelOud !== sleutelNieuw) {
    return {
      oordeel: 'NIET_VERGELIJKBAAR',
      waarom: `de basislijn is gemaakt met '${sleutelOud}' en deze ronde met '${sleutelNieuw}'. `
        + 'Dezelfde inhoud geeft dan andere pixels; een verschil zou niets over het rapport zeggen.',
      bladen: [],
    };
  }

  const vanOud = new Map(oud.documenten.map((d) => [d.bestand, d]));
  const vanNieuw = new Map(nieuw.documenten.map((d) => [d.bestand, d]));
  const veranderd = [];
  const bijgekomen = [];
  const verdwenen = [];

  for (const [naam, d] of vanNieuw) {
    const o = vanOud.get(naam);
    if (!o) { bijgekomen.push({ bestand: naam, bladen: d.bladen.length, soort: 'document' }); continue; }
    if (o.bladen.length !== d.bladen.length) {
      veranderd.push({
        bestand: naam, blad: null, soort: 'bladtelling',
        wat: `${o.bladen.length} bladen in de basislijn, ${d.bladen.length} nu`,
      });
    }
    const oudePerNummer = new Map(o.bladen.map((b) => [b.nummer, b]));
    for (const b of d.bladen) {
      const ob = oudePerNummer.get(b.nummer);
      if (!ob) { bijgekomen.push({ bestand: naam, blad: b.nummer, soort: 'blad' }); continue; }
      const { indexen, grootste } = veranderdeVlakken(ob.vlakken, b.vlakken, speling);
      if (indexen.length) {
        veranderd.push({
          bestand: naam, blad: b.nummer, soort: 'beeld',
          vlakken: indexen.length, grootsteVerschil: grootste,
          gebieden: benoemVlakken(indexen, nieuw.omgeving?.raster || RASTER),
          wat: `${indexen.length} van de ${uitHex(b.vlakken).length} vlakken wijken af `
            + `(grootste verschil ${grootste} van 255)`,
        });
      }
    }
    for (const ob of o.bladen) {
      if (!d.bladen.some((b) => b.nummer === ob.nummer)) {
        verdwenen.push({ bestand: naam, blad: ob.nummer, soort: 'blad' });
      }
    }
  }
  for (const [naam, o] of vanOud) {
    if (!vanNieuw.has(naam)) verdwenen.push({ bestand: naam, bladen: o.bladen.length, soort: 'document' });
  }

  const iets = veranderd.length || bijgekomen.length || verdwenen.length;
  return {
    oordeel: iets ? 'VERANDERD' : 'GELIJK',
    waarom: iets ? null : 'elk blad valt binnen de speling van de basislijn',
    bladen: veranderd, bijgekomen, verdwenen,
  };
}

/* ==========================================================================
   DE INDEX
   ========================================================================== */

export function ontsnap(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * De index: per rapportagetype de documenten, per document elk blad.
 *
 * DEZE PAGINA HOORT IN EEN GENEGEERDE MAP EN NERGENS ANDERS. Zij toont de
 * titel van elke rapportage, en die titel IS bij een pandrapportage het adres
 * van het pand. In de werkboom zou dat een persoonsgegeven in de geschiedenis
 * zetten; zie de toelichting bij `.rapporten/` in .gitignore.
 */
export function maakIndexHtml({ documenten, omgeving: omg, vergelijking, gemaaktOp, pdfmap }) {
  const groepen = new Map();
  for (const d of documenten) {
    const g = typegroep(d);
    if (!groepen.has(g)) groepen.set(g, []);
    groepen.get(g).push(d);
  }

  const veranderdeBladen = new Set(
    (vergelijking?.bladen || []).filter((b) => b.blad).map((b) => `${b.bestand}#${b.blad}`),
  );

  const totaalBladen = documenten.reduce((s, d) => s + d.bladen.length, 0);

  const kop = `<header>
  <h1>Bladbeeld — elke bladzijde van elke voorbeeldrapportage</h1>
  <p class="lei">Gemaakt op ${ontsnap(gemaaktOp)} uit <code>${ontsnap(pdfmap)}</code>.
  ${documenten.length} documenten, ${totaalBladen} bladen.</p>
  <p class="lei">De meting wijst aan WAT het bekijken waard is; deze pagina maakt het bekijken
  mogelijk. Wat een meting niet kan beoordelen — smaak, toon, een tabel die inhoudelijk niets
  zegt — staat hieronder op ware grootte.</p>
  <table class="omgeving">
    <tr><th>rasteraar</th><td>${ontsnap(omg.rasteraar)}</td></tr>
    <tr><th>browser die de PDF's zette</th><td>${ontsnap(omg.browser || 'niet gevonden op deze machine')}</td></tr>
    <tr><th>resolutie</th><td>${omg.dpi.beeld} dpi beeld · ${omg.dpi.vingerafdruk} dpi vingerafdruk</td></tr>
    <tr><th>raster</th><td>${omg.raster.kolommen} × ${omg.raster.rijen} vlakken, speling ${omg.raster.speling} van 255</td></tr>
  </table>
</header>`;

  const oordeel = vergelijking?.oordeel || 'GEEN_BASISLIJN';
  const stukjes = [];
  stukjes.push(`<section class="basislijn ${oordeel === 'VERANDERD' ? 'rood' : oordeel === 'GELIJK' ? 'groen' : 'grijs'}">
  <h2>Basislijn — ${ontsnap(oordeel)}</h2>
  ${vergelijking?.waarom ? `<p>${ontsnap(vergelijking.waarom)}</p>` : ''}`);
  if (vergelijking?.bladen?.length) {
    stukjes.push('<ul>');
    for (const b of vergelijking.bladen.slice(0, 60)) {
      stukjes.push(`<li><strong>${ontsnap(b.bestand)}</strong>${b.blad ? ` blad ${b.blad}` : ''} — `
        + `${ontsnap(b.wat)}${b.gebieden?.length ? ` · ${ontsnap(b.gebieden.join(', '))}` : ''}</li>`);
    }
    if (vergelijking.bladen.length > 60) {
      stukjes.push(`<li>… en nog ${vergelijking.bladen.length - 60}</li>`);
    }
    stukjes.push('</ul>');
  }
  stukjes.push(`<p class="klein">Deze vingerafdruk ziet DAT er inkt is verschoven en in welk
  negende van het blad, niet WAT er staat — welk cijfer er is veranderd weet alleen de
  tekstcontrole van de bladkeuring. Gemeten: dezelfde PDF twee keer rasteren geeft 0 verschil,
  zes woorden uit een alinea halen 7 van 255, maar dezelfde PDF op 37 in plaats van 36 dpi
  rasteren 13 van 255. Een inhoudsverschil is dus niet van een rasteraarverschil te
  onderscheiden; daarom vergelijkt deze pagina alleen binnen dezelfde omgeving en zegt zij anders
  NIET_VERGELIJKBAAR.</p></section>`);

  for (const [groep, lijst] of [...groepen.entries()].sort((a, b) => a[0].localeCompare(b[0], 'nl'))) {
    const bladenInGroep = lijst.reduce((s, d) => s + d.bladen.length, 0);
    stukjes.push(`<section class="groep"><h2>${ontsnap(groep)} <span class="telling">${lijst.length} document(en) · ${bladenInGroep} bladen</span></h2>`);
    for (const d of lijst.sort((a, b) => a.bestand.localeCompare(b.bestand, 'nl'))) {
      stukjes.push(`<article>
  <h3>${ontsnap(d.bestand)}${d.isBijlage ? ' <span class="merk">bijlage</span>' : ''}</h3>
  <p class="titel">${ontsnap(toonTitel(d))}</p>
  ${d.ondertitel ? `<p class="lei">${ontsnap(d.ondertitel)}</p>` : ''}
  <p class="klein">${d.bladen.length} bladen · status ${ontsnap(d.status || 'niet in de JSON')}
  · dataversie ${ontsnap(d.dataversie || 'onbekend')}
  · bladkeuring telt ${d.bladkeuringTelling === null ? 'niet gemeten' : d.bladkeuringTelling}
  ${d.tellingKlopt === false ? '<strong class="fout">— TELLING WIJKT AF</strong>' : ''}</p>
  <div class="bladen">`);
      for (const b of d.bladen) {
        const anders = veranderdeBladen.has(`${d.bestand}#${b.nummer}`);
        const pad = `bladen/${encodeURIComponent(d.map)}/${encodeURIComponent(b.bestand)}`;
        stukjes.push(`<figure class="${anders ? 'anders' : ''}">
      <a href="${pad}" target="_blank" rel="noopener"><img src="${pad}" loading="lazy" alt="blad ${b.nummer} van ${ontsnap(d.bestand)}"></a>
      <figcaption>blad ${b.nummer} van ${d.bladen.length}${anders ? ' · <strong>veranderd</strong>' : ''}
        <span class="klein">${ontsnap(toonTitel(d))}</span></figcaption>
    </figure>`);
      }
      stukjes.push('  </div></article>');
    }
    stukjes.push('</section>');
  }

  return `<!doctype html>
<html lang="nl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Bladbeeld — voorbeeldrapportages</title>
<style>
  :root { color-scheme: light dark; }
  body { font: 15px/1.5 -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
         margin: 0 auto; max-width: 1180px; padding: 24px; }
  h1 { font-size: 24px; margin: 0 0 8px; }
  h2 { font-size: 19px; margin: 32px 0 8px; }
  h3 { font-size: 15px; margin: 20px 0 2px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .lei, .klein { color: #6b7280; }
  .klein { font-size: 12px; }
  .titel { font-weight: 600; margin: 2px 0; }
  .merk { background: #e5e7eb; color: #374151; border-radius: 4px; padding: 1px 6px; font-size: 11px; }
  .telling { font-weight: 400; font-size: 13px; color: #6b7280; }
  table.omgeving { border-collapse: collapse; font-size: 13px; margin-top: 12px; }
  table.omgeving th { text-align: left; padding: 2px 14px 2px 0; font-weight: 600; vertical-align: top; }
  section.basislijn { border-left: 4px solid #9ca3af; padding: 2px 0 2px 14px; margin: 24px 0; }
  section.basislijn.rood { border-color: #dc2626; }
  section.basislijn.groen { border-color: #16a34a; }
  .fout { color: #dc2626; }
  .bladen { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 14px; margin-top: 10px; }
  figure { margin: 0; }
  figure img { width: 100%; height: auto; border: 1px solid #d1d5db; background: #fff; display: block; }
  figure.anders img { border: 3px solid #dc2626; }
  figcaption { font-size: 12px; margin-top: 4px; }
  figcaption .klein { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  article { border-top: 1px solid #e5e7eb; padding-top: 8px; }
  @media (prefers-color-scheme: dark) {
    body { background: #0b0f17; color: #e5e7eb; }
    .lei, .klein, .telling { color: #9ca3af; }
    article { border-color: #1f2937; }
    .merk { background: #1f2937; color: #d1d5db; }
  }
</style></head>
<body>
${kop}
${stukjes.join('\n')}
</body></html>
`;
}

/* ==========================================================================
   DE RONDE
   ========================================================================== */

/**
 * Rastert elke PDF in `pdfmap`, schrijft de index en de basislijn.
 *
 * @returns {{documenten, basislijn, vergelijking, bevindingen}}
 */
export function maakBladbeelden({
  pdfmap = STANDAARD_PDFMAP,
  uitmap = STANDAARD_UITMAP,
  met = null,
  schrijfBasislijn = true,
  melden = () => {},
} = {}) {
  const map = resolve(pdfmap);
  if (!existsSync(map) || !statSync(map).isDirectory()) {
    throw new Error(`'${map}' is geen map. Maak de voorbeelden eerst:\n`
      + '  node scripts/rapport/cli.mjs --voorbeelden --map uitvoer/voorbeelden-ronde3');
  }
  let paden = readdirSync(map).filter((n) => n.endsWith('.pdf')).sort().map((n) => join(map, n));
  if (met) paden = paden.filter((p) => basename(p).includes(met));
  if (!paden.length) throw new Error(`geen PDF's in ${map}${met ? ` die '${met}' bevatten` : ''}`);

  const uit = resolve(uitmap);
  mkdirSync(join(uit, 'bladen'), { recursive: true });

  const basislijnPad = join(uit, 'basislijn.json');
  let vorige = null;
  if (existsSync(basislijnPad)) {
    try { vorige = JSON.parse(readFileSync(basislijnPad, 'utf8')); }
    catch (e) { melden(`(de bestaande basislijn is onleesbaar: ${e.message})`); }
  }

  const omg = omgeving();
  const documenten = [];
  const bevindingen = [];

  for (const pdfPad of paden) {
    const b = beschrijfDocument(pdfPad);
    const mapnaam = veiligeMapnaam(b.bestand);
    const doelmap = join(uit, 'bladen', mapnaam);
    melden(`· ${b.bestand} … `);

    const { bladen } = rasterDocument(pdfPad, doelmap, {
      dpiBeeld: DPI_BEELD, dpiVinger: DPI_VINGERAFDRUK, raster: RASTER,
    });

    /* DE TELLING TEGEN DE BLADKEURING. Niet een eigen telling erbij, maar
       precies het getal dat `bladkeuring.mjs` op hetzelfde bestand meet. */
    let bladkeuringTelling = null;
    let tellingKlopt = null;
    try {
      bladkeuringTelling = keurBladen(pdfPad).bladen;
      tellingKlopt = bladkeuringTelling === bladen.length;
      if (!tellingKlopt) {
        bevindingen.push(`${b.bestand}: de bladkeuring telt ${bladkeuringTelling} bladen, `
          + `de rasteraar ${bladen.length}. Dit zijn twee lezingen van hetzelfde bestand.`);
      }
    } catch (e) {
      bevindingen.push(`${b.bestand}: de bladkeuring kon niet tellen (${e.message})`);
    }

    documenten.push({ ...b, map: mapnaam, bladen, bladkeuringTelling, tellingKlopt });
    melden(`${bladen.length} bladen\n`);
  }

  /* DE BASISLIJN WORDT GEVOLGD, DE AFBEELDINGEN NIET — en daarom mag er geen
     adres en geen absoluut pad in.

     GEMETEN OP 4 DECEMBER 2026: de eerste versie zette `pdfmap` als absoluut
     pad in dit bestand en gaf elk document zijn `titel` mee. Die titel IS bij
     een pandrapportage het adres: 'Havenstraat 7B-1', 'van Beethovenstraat
     4A-20'. Een `git add -A` van een andere sessie nam het bestand mee, en
     daarmee stond het in de geschiedenis — waar een bewaartermijn niet geldt.
     Zie de toelichting bij `.rapporten/` in .gitignore, waar dit al een keer
     is gebeurd.

     Dus: het pad relatief aan de repowortel, en geen titel. De titel staat in
     de index, en die staat in de genegeerde map waar hij hoort. De basislijn
     heeft hem niet nodig: zij vergelijkt op bestandsnaam. */
  const basislijn = {
    gemaaktOp: new Date().toISOString(),
    pdfmap: map.startsWith(WORTEL) ? map.slice(WORTEL.length).replace(/^\/+/, '') : '(buiten de werkboom)',
    omgeving: omg,
    documenten: documenten.map((d) => ({
      bestand: d.bestand,
      dataversie: d.dataversie,
      bladen: d.bladen.map((x) => ({
        nummer: x.nummer, bestand: x.bestand, kenmerk: x.kenmerk,
        gemiddeldGrijs: x.gemiddeldGrijs, vlakken: x.vlakken,
      })),
    })),
  };

  const vergelijking = vergelijkBasislijn(vorige, basislijn, RASTER.speling);

  const html = maakIndexHtml({
    documenten, omgeving: omg, vergelijking,
    gemaaktOp: basislijn.gemaaktOp, pdfmap: map,
  });
  writeFileSync(join(uit, 'index.html'), html);
  if (schrijfBasislijn) writeFileSync(basislijnPad, JSON.stringify(basislijn, null, 1));

  return { documenten, basislijn, vergelijking, bevindingen, uitmap: uit, indexPad: join(uit, 'index.html') };
}

/* ==========================================================================
   OPDRACHTREGEL
   ========================================================================== */
async function hoofd() {
  const argv = process.argv.slice(2);
  const vlag = (n, d = null) => {
    const i = argv.indexOf(`--${n}`);
    return i === -1 ? d : (argv[i + 1]?.startsWith('--') ? true : argv[i + 1] ?? d);
  };
  const heeft = (n) => argv.includes(`--${n}`);

  if (!versieVan('pdftoppm', ['-v'])) {
    console.error('pdftoppm (poppler) is niet beschikbaar. Zonder rasteraar is er geen bladbeeld;\n'
      + 'dit is dezelfde afhankelijkheid als de pdftotext waar bladkeuring.mjs op draait.');
    process.exit(2);
  }

  let uitslag;
  try {
    uitslag = maakBladbeelden({
      pdfmap: String(vlag('map', STANDAARD_PDFMAP)),
      uitmap: String(vlag('uit', STANDAARD_UITMAP)),
      met: typeof vlag('met') === 'string' ? String(vlag('met')) : null,
      schrijfBasislijn: !heeft('geen-basislijn'),
      melden: (s) => process.stderr.write(s),
    });
  } catch (e) {
    console.error(e.message);
    process.exit(2);
  }

  const totaal = uitslag.documenten.reduce((s, d) => s + d.bladen.length, 0);
  const bytes = uitslag.documenten.reduce((s, d) => s + d.bladen.reduce((t, b) => t + b.bytes, 0), 0);

  console.log('');
  console.log(`BLADBEELD — ${uitslag.documenten.length} documenten, ${totaal} bladen, `
    + `${(bytes / 1024 / 1024).toFixed(1)} MB`);
  for (const d of uitslag.documenten) {
    const merk = d.tellingKlopt === false ? '✗' : d.tellingKlopt === null ? '?' : '✓';
    console.log(`  ${merk} ${d.bestand.padEnd(60)} ${String(d.bladen.length).padStart(3)} bladen`
      + `  (bladkeuring: ${d.bladkeuringTelling ?? 'niet gemeten'})`);
  }

  const v = uitslag.vergelijking;
  console.log('');
  console.log(`BASISLIJN = ${v.oordeel}${v.waarom ? ` — ${v.waarom}` : ''}`);
  for (const b of (v.bladen || []).slice(0, 25)) {
    console.log(`  ${b.bestand}${b.blad ? ` blad ${b.blad}` : ''} · ${b.wat}`
      + `${b.gebieden?.length ? ` · ${b.gebieden.join(', ')}` : ''}`);
  }
  if ((v.bladen || []).length > 25) console.log(`  … en nog ${v.bladen.length - 25}`);
  for (const b of v.bijgekomen || []) console.log(`  BIJGEKOMEN  ${b.bestand}${b.blad ? ` blad ${b.blad}` : ''}`);
  for (const b of v.verdwenen || []) console.log(`  VERDWENEN   ${b.bestand}${b.blad ? ` blad ${b.blad}` : ''}`);

  console.log('');
  console.log(`index: ${uitslag.indexPad}`);
  for (const b of uitslag.bevindingen) console.log(`BEVINDING  ${b}`);

  /* DE POORT. Een afwijkende bladtelling is altijd rood: dan leest de keuring
     een ander document dan de rasteraar. Een VERANDERD blad is alleen rood met
     `--poort`, want een verandering is niet per se een fout — de eerste ronde
     heeft bovendien nog geen basislijn om tegen te houden. */
  const rood = uitslag.bevindingen.length > 0
    || (heeft('poort') && ['VERANDERD', 'NIET_VERGELIJKBAAR'].includes(v.oordeel));
  console.log(`EINDOORDEEL = ${rood ? 'FAIL' : 'PASS'}`);
  process.exit(rood ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  hoofd().catch((e) => { console.error(e); process.exit(1); });
}
