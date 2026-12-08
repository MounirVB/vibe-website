#!/usr/bin/env node
/* ============================================================================
   HAAL DE TERREINGRENZEN — DE DERDE ONTBREKENDE GEGEVENSLAAG
   ----------------------------------------------------------------------------
   Gebruik:  node scripts/seo/haal-terreingrenzen.mjs [--schrijf] [--max N]

   §3 van docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md noemt
   drie gegevenslagen die ontbraken, en deze is de eerste: "Geografische
   terreingrenzen". Zij stond in `data/bedrijventerreinen/ibis-kenmerken.json`
   met zoveel woorden als NIET OPGEVRAAGD, met de reden erbij — het attribuut
   `the_geom` bestaat in de bron en zou de laag groter maken.

   DE SCHATTING VAN 3 DECEMBER WAS DRIE KEER TE LAAG, en dat is nu gemeten.
   Daar stond: "Eén feature MET geometrie kost 1.871 B (gemeten met count=1),
   dus over 3.744 features minstens ongeveer 7,0 MB." Het werkelijke antwoord
   is 22.336.885 B — ruim 22 MB. De eerste feature (RIN 1, ENERGIEWEG, 5,21 ha)
   is een van de kleinste terreinen van het land, en één klein veelhoekje is
   geen maat voor 3.744. Dat is precies het soort extrapolatie dat §2 van de
   staande regels verbiedt, en het staat hier omdat de correctie leerzamer is
   dan de schatting.

   DE VEELHOEKEN ZELF WORDEN NIET OPGESLAGEN, EN DAT IS EEN KEUZE MET EEN GROND.
   22 MB JSON in de repository zou bij elke `git status` meelopen, bij elke
   ketenrun worden gelezen en bij elke build worden meegenomen, terwijl geen
   enkele pagina en geen enkele rapportage een veelhoek TEKENT: zij noemen
   oppervlakte, vorm en ligging. Dit script bewaart daarom de AFGELEIDE maten
   per terrein — een paar honderd kilobyte — en noemt in het bestand zelf hoe
   de veelhoek opnieuw op te halen is. Wie de geometrie later wél nodig heeft
   (een kaart, een insluiting van panden), haalt haar met dit script op.

   WAT ER WORDT AFGELEID, en elk getal is een berekening op de veelhoek en geen
   schatting:

     oppervlakte_m2      de som van de buitenringen minus de gaten, met de
                         schoenveterformule. De bron staat in EPSG:28992 (RD),
                         dus zijn de eenheden meters en is de uitkomst m²
                         zonder projectiecorrectie.
     omtrek_m            de lengte van alle buitenringen bij elkaar.
     aantal_vlakken      hoeveel losse vlakken de MultiPolygon draagt. Een
                         terrein in drie losse stukken is een gemeten feit over
                         zijn vorm en geen bijzonderheid om weg te laten.
     compactheid         4·pi·A / P², de isoperimetrische verhouding. 1,0 is
                         een cirkel; een lang lint langs een kanaal zakt naar
                         0,2. Dit onderscheidt een blokvormig terrein van een
                         strook, en dat is een eigenschap die een lezer op de
                         pagina ook ziet.
     bbox                de omhullende rechthoek in RD, als [xmin,ymin,xmax,ymax].
     zwaartepunt         het oppervlakgewogen zwaartepunt van de buitenringen,
                         in RD. Hiermee is een PDOK- of 3DBAG-bevraging rond
                         het terrein te doen zonder de veelhoek te bewaren.
     ha_kaart_vs_register het verschil tussen de kaartoppervlakte en `HA_BRUTO`
                         uit het register, in hectare. NIET om de bron te
                         verbeteren: beide getallen zijn van IBIS en ze meten
                         iets anders (de kaartgrens tegenover de administratieve
                         bruto-oppervlakte). Het verschil is zelf een gegeven.

   DE VIJF FEATURES ZONDER GEOMETRIE WORDEN GETELD EN NIET WEGGELATEN. Gemeten:
   3.739 van de 3.744 features dragen `the_geom`, vijf niet. Zonder die telling
   zou een lezer denken dat elk terrein een grens heeft.

   RECHTEN. `RECHTEN.ibis` is CC-0 1.0 met de voorwaarde "altijd met het peiljaar
   erbij"; dat peiljaar reist per terrein mee, net als in de kenmerkenlaag. Dit
   script voegt geen bron toe en vraagt dus geen nieuw licentiebesluit.
   ========================================================================== */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..');
export const KENMERKENPAD = join(WORTEL, 'data', 'bedrijventerreinen', 'ibis-kenmerken.json');
export const GRENZENPAD = join(WORTEL, 'data', 'bedrijventerreinen', 'terreingrenzen.json');

/* DEZELFDE WFS ALS DE KENMERKENLAAG, met `the_geom` erbij en de attributen
   eraf die daar al staan. `JAAR` en `GEM_CODES` blijven mee omdat zij de
   sleutel en het peiljaar dragen; `HA_BRUTO` blijft mee voor de vergelijking
   tussen kaart en register. */
export const WFS = 'https://www.warmteatlas.nl/geoserver/WarmteAtlas/wfs';
export const TYPENAAM = 'WarmteAtlas:IBISbedrijventerreinen';
export const EIGENSCHAPPEN = 'RIN_NUMMER,JAAR,GEM_CODES,HA_BRUTO,the_geom';
export const CRS = 'EPSG:28992';

export function wfsUrl({ max = null } = {}) {
  const p = new URLSearchParams({
    service: 'WFS',
    version: '2.0.0',
    request: 'GetFeature',
    typeNames: TYPENAAM,
    outputFormat: 'application/json',
    propertyName: EIGENSCHAPPEN,
  });
  if (max) p.set('count', String(max));
  return `${WFS}?${p.toString()}`;
}

/* ---------------------------------------------------------------- de rekenkant */

/**
 * De oppervlakte van één ring met de schoenveterformule, in vierkante meter.
 *
 * TEKENGEVOELIG EN DAT IS HET PUNT: de uitkomst is positief voor een ring
 * tegen de klok in en negatief voor een ring met de klok mee. GeoJSON zet een
 * buitenring tegen de klok in en een gat met de klok mee, maar niet elke
 * schrijver houdt zich daaraan — daarom neemt `vlakMaten()` hieronder de
 * EERSTE ring als buitenrand en de rest als gat, zoals GeoJSON het voorschrijft,
 * en gebruikt het de absolute waarde. Zou deze functie de absolute waarde
 * teruggeven, dan was een gat niet van een vlak te onderscheiden.
 */
export function ringOppervlak(ring) {
  let som = 0;
  for (let i = 0, n = ring.length - 1; i < n; i++) {
    som += (ring[i][0] * ring[i + 1][1]) - (ring[i + 1][0] * ring[i][1]);
  }
  return som / 2;
}

export function ringLengte(ring) {
  let som = 0;
  for (let i = 0, n = ring.length - 1; i < n; i++) {
    som += Math.hypot(ring[i + 1][0] - ring[i][0], ring[i + 1][1] - ring[i][1]);
  }
  return som;
}

/** Het zwaartepunt van één ring, met zijn oppervlak als gewicht. */
export function ringZwaartepunt(ring) {
  const a = ringOppervlak(ring);
  if (!a) return null;
  let x = 0;
  let y = 0;
  for (let i = 0, n = ring.length - 1; i < n; i++) {
    const kruis = (ring[i][0] * ring[i + 1][1]) - (ring[i + 1][0] * ring[i][1]);
    x += (ring[i][0] + ring[i + 1][0]) * kruis;
    y += (ring[i][1] + ring[i + 1][1]) * kruis;
  }
  return { x: x / (6 * a), y: y / (6 * a), gewicht: Math.abs(a) };
}

/**
 * De maten van één MultiPolygon.
 *
 * `oppervlakte_m2` en `omtrek_m` zijn afgerond voor de pagina;
 * `oppervlakte_m2_ruw` en `omtrek_m_ruw` zijn de onafgeronde waarden, en die
 * horen in elke AFLEIDING te worden gebruikt. Zie het blok onderaan deze
 * functie.
 *
 * @returns {{oppervlakte_m2: number, omtrek_m: number,
 *            oppervlakte_m2_ruw: number, omtrek_m_ruw: number,
 *            aantal_vlakken: number, gaten: number, bbox: number[],
 *            zwaartepunt: {x: number, y: number}|null}|null}
 */
export function vlakMaten(geometrie) {
  if (!geometrie) return null;
  const vlakken = geometrie.type === 'Polygon' ? [geometrie.coordinates] : geometrie.coordinates;
  if (!Array.isArray(vlakken) || !vlakken.length) return null;

  let oppervlak = 0;
  let omtrek = 0;
  let gaten = 0;
  let xmin = Infinity;
  let ymin = Infinity;
  let xmax = -Infinity;
  let ymax = -Infinity;
  const zwaartepunten = [];

  for (const vlak of vlakken) {
    for (let r = 0; r < vlak.length; r++) {
      const ring = vlak[r];
      if (!Array.isArray(ring) || ring.length < 4) continue;
      const a = Math.abs(ringOppervlak(ring));
      if (r === 0) {
        oppervlak += a;
        omtrek += ringLengte(ring);
        const z = ringZwaartepunt(ring);
        if (z) zwaartepunten.push(z);
        for (const [x, y] of ring) {
          if (x < xmin) xmin = x;
          if (y < ymin) ymin = y;
          if (x > xmax) xmax = x;
          if (y > ymax) ymax = y;
        }
      } else {
        /* EEN GAT GAAT ERAF EN WORDT GETELD. Een terrein met een uitgesneden
           woonkern meet minder dan zijn buitenrand, en dat verschil hoort niet
           stil te verdwijnen. */
        oppervlak -= a;
        gaten += 1;
      }
    }
  }

  const totaalGewicht = zwaartepunten.reduce((s, z) => s + z.gewicht, 0);
  const zwaartepunt = totaalGewicht
    ? {
      x: Number((zwaartepunten.reduce((s, z) => s + (z.x * z.gewicht), 0) / totaalGewicht).toFixed(1)),
      y: Number((zwaartepunten.reduce((s, z) => s + (z.y * z.gewicht), 0) / totaalGewicht).toFixed(1)),
    }
    : null;

  /* DE ONAFGERONDE WAARDEN REIZEN MEE, en dat is met een onmogelijke uitkomst
     gevonden. De compactheid 4·pi·A/P² kan voor een veelhoek nooit boven 1,0
     komen — dat is de isoperimetrische ongelijkheid, en 1,0 hoort bij een
     perfecte cirkel. De eerste versie rekende haar uit de AFGERONDE oppervlakte
     en omtrek, en dan tilt een halve meter afronding op de omtrek de breuk net
     over de 1. Gemeten op 8 december 2026: vier terreinen kwamen uit op 1,0002
     tot 1,0026, alle vier bijna-rond met 65 tot 129 hoekpunten. Niet de
     meetkunde was fout maar de volgorde: eerst afronden, dan afleiden.

     Afronden is prima voor wat op de pagina komt; een AFGELEID getal hoort uit
     de ruwe waarden te komen. Daarom staan ze er beide. */
  return {
    oppervlakte_m2: Math.round(oppervlak),
    omtrek_m: Math.round(omtrek),
    oppervlakte_m2_ruw: oppervlak,
    omtrek_m_ruw: omtrek,
    aantal_vlakken: vlakken.length,
    gaten,
    bbox: [xmin, ymin, xmax, ymax].map((v) => Number(v.toFixed(1))),
    zwaartepunt,
  };
}

/**
 * 4·pi·A / P² — 1,0 is een cirkel, een lint zakt naar ongeveer 0,2.
 *
 * GEEF HIER DE ONAFGERONDE MATEN MEE. Met afgeronde waarden komt de uitkomst
 * voor een bijna-ronde veelhoek boven 1,0 uit, en dat is meetkundig onmogelijk;
 * zie het blok in `vlakMaten()`. Deze functie gooit niet bij een uitkomst boven
 * 1 — zij geeft hem terug zoals hij is gemeten, en de toets in
 * test/terreingrenzen.test.mjs is de plek die hem afkeurt.
 */
export function compactheid(oppervlakte_m2, omtrek_m) {
  if (!omtrek_m) return null;
  return Number(((4 * Math.PI * oppervlakte_m2) / (omtrek_m * omtrek_m)).toFixed(4));
}

/* ------------------------------------------------------------------ de laag */

/** De RIN-nummers die het register kent, met hun gemeentecode en ha_bruto. */
export function registerRins(pad = KENMERKENPAD) {
  const k = JSON.parse(readFileSync(pad, 'utf8'));
  const uit = new Map();
  for (const [gemeentecode, lijst] of Object.entries(k.per_gemeente || {})) {
    for (const t of lijst) uit.set(String(t.rin), { gemeentecode, ha_bruto: t.ha_bruto, naam: t.naam, jaar: t.jaar });
  }
  return { rins: uit, bron_datum: k.bron_datum };
}

export function bouwLaag(features, { pad = KENMERKENPAD } = {}) {
  const { rins, bron_datum } = registerRins(pad);
  const perGemeente = {};
  const telling = {
    features_ontvangen: features.length,
    zonder_geometrie: 0,
    zonder_rin: 0,
    buiten_register: 0,
    opgenomen: 0,
    onmeetbaar: 0,
  };

  for (const f of features) {
    const rin = f.properties?.RIN_NUMMER ? String(f.properties.RIN_NUMMER) : null;
    if (!rin) { telling.zonder_rin += 1; continue; }
    if (!f.geometry) { telling.zonder_geometrie += 1; continue; }
    const uitRegister = rins.get(rin);
    if (!uitRegister) { telling.buiten_register += 1; continue; }

    const maten = vlakMaten(f.geometry);
    if (!maten || !maten.oppervlakte_m2) { telling.onmeetbaar += 1; continue; }

    const ha = maten.oppervlakte_m2 / 10000;
    const haRegister = typeof uitRegister.ha_bruto === 'number' ? uitRegister.ha_bruto : null;
    const rij = {
      rin,
      jaar: f.properties.JAAR ?? uitRegister.jaar ?? null,
      oppervlakte_m2: maten.oppervlakte_m2,
      oppervlakte_ha: Number(ha.toFixed(2)),
      omtrek_m: maten.omtrek_m,
      aantal_vlakken: maten.aantal_vlakken,
      gaten: maten.gaten,
      compactheid: compactheid(maten.oppervlakte_m2_ruw, maten.omtrek_m_ruw),
      bbox_rd: maten.bbox,
      zwaartepunt_rd: maten.zwaartepunt,
      ha_register: haRegister,
      ha_kaart_vs_register: haRegister === null ? null : Number((ha - haRegister).toFixed(2)),
    };
    (perGemeente[uitRegister.gemeentecode] ||= []).push(rij);
    telling.opgenomen += 1;
  }

  for (const lijst of Object.values(perGemeente)) {
    lijst.sort((a, b) => String(a.rin).localeCompare(String(b.rin)));
  }

  return { perGemeente, telling, bron_datum };
}

export function laagBestand({ perGemeente, telling, bron_datum }, { bytes = null, gemeten_op = null } = {}) {
  const alle = Object.values(perGemeente).flat();
  const opp = alle.map((r) => r.oppervlakte_ha).sort((a, b) => a - b);
  const comp = alle.map((r) => r.compactheid).filter((v) => v !== null).sort((a, b) => a - b);
  const mediaan = (a) => (a.length === 0 ? null
    : (a.length % 2 ? a[(a.length - 1) / 2] : Number(((a[a.length / 2 - 1] + a[a.length / 2]) / 2).toFixed(4))));

  return {
    _toelichting: 'De AFGELEIDE maten van de terreingrens per bedrijventerrein. De veelhoeken zelf '
      + 'staan hier NIET in; zie de kop van scripts/seo/haal-terreingrenzen.mjs voor de reden en '
      + 'voor hoe zij opnieuw zijn op te halen.',
    bron: 'IBIS Bedrijventerreinen, Interprovinciaal Overleg',
    kanaal: 'WarmteAtlas WFS (GeoServer)',
    bron_url: wfsUrl(),
    bron_datum: gemeten_op || new Date().toISOString().slice(0, 10),
    kenmerkenlaag_bron_datum: bron_datum,
    licentie: 'CC-0 1.0',
    credit: 'IBIS Bedrijventerreinen, Interprovinciaal Overleg',
    voorwaarde: 'altijd met het peiljaar erbij; dat peiljaar staat per terrein in `jaar`',
    crs: CRS,
    crs_waarom: 'de bron levert EPSG:28992 (RD New). Dat is een metrisch stelsel, dus zijn de '
      + 'oppervlakten in m² en de lengtes in meter, zonder projectiecorrectie. Er is GEEN '
      + 'omrekening naar WGS84 gedaan: die vraagt een transformatie en elke benadering daarvan zou '
      + 'een getal opleveren dat niet is gemeten.',
    antwoord_bytes: bytes,
    antwoord_bytes_waarom: bytes
      ? 'gemeten bij het ophalen. De schatting in ibis-kenmerken.json (ongeveer 7,0 MB, '
        + 'geëxtrapoleerd uit één feature van 1.871 B) was drie keer te laag.'
      : 'niet gemeten in deze run',
    afgeleid_hoe: {
      oppervlakte_m2: 'schoenveterformule over de buitenringen, minus de gaten',
      omtrek_m: 'de lengte van alle buitenringen bij elkaar',
      compactheid: '4·pi·A / P² — 1,0 is een cirkel, een lint zakt naar ongeveer 0,2',
      zwaartepunt_rd: 'oppervlakgewogen zwaartepunt van de buitenringen, in RD',
      ha_kaart_vs_register: 'oppervlakte_ha minus HA_BRUTO uit dezelfde bron. Beide zijn van IBIS '
        + 'en meten iets anders: de kaartgrens tegenover de administratieve bruto-oppervlakte.',
    },
    ...telling,
    gemeenten_met_grens: Object.keys(perGemeente).length,
    oppervlakte_ha_laagste: opp[0] ?? null,
    oppervlakte_ha_mediaan: mediaan(opp),
    oppervlakte_ha_hoogste: opp[opp.length - 1] ?? null,
    compactheid_laagste: comp[0] ?? null,
    compactheid_mediaan: mediaan(comp),
    compactheid_hoogste: comp[comp.length - 1] ?? null,
    per_gemeente: perGemeente,
  };
}

export function leesLaag(pad = GRENZENPAD) {
  if (!existsSync(pad)) return null;
  return JSON.parse(readFileSync(pad, 'utf8'));
}

/** De grens van één terrein, op RIN. */
export function grensVoor(rin, pad = GRENZENPAD) {
  const laag = leesLaag(pad);
  if (!laag) return null;
  for (const lijst of Object.values(laag.per_gemeente || {})) {
    const rij = lijst.find((r) => String(r.rin) === String(rin));
    if (rij) return rij;
  }
  return null;
}

/* ------------------------------------------------------------------- de cli */

const isCli = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isCli) {
  const argv = process.argv.slice(2);
  const schrijf = argv.includes('--schrijf');
  const maxArg = argv.indexOf('--max');
  const max = maxArg >= 0 ? Number(argv[maxArg + 1]) : null;

  const url = wfsUrl({ max });
  const t0 = Date.now();
  const antwoord = await fetch(url);
  if (!antwoord.ok) {
    console.error(`WFS gaf HTTP ${antwoord.status} — niets geschreven`);
    process.exit(1);
  }
  const tekst = await antwoord.text();
  const bytes = Buffer.byteLength(tekst);
  const json = JSON.parse(tekst);
  const duur = ((Date.now() - t0) / 1000).toFixed(2);

  const laag = bouwLaag(json.features || []);
  const bestand = laagBestand(laag, { bytes, gemeten_op: process.env.ROUTES_DATUM || null });

  console.log('='.repeat(92));
  console.log('TERREINGRENZEN — AFGELEIDE MATEN PER BEDRIJVENTERREIN');
  console.log('='.repeat(92));
  console.log(`  HTTP 200 · ${bytes.toLocaleString('nl-NL')} B · ${duur} s`);
  for (const [k, v] of Object.entries(laag.telling)) console.log(`  ${k.padEnd(24)} ${v}`);
  console.log(`  ${'gemeenten_met_grens'.padEnd(24)} ${bestand.gemeenten_met_grens}`);
  console.log(`  oppervlakte ha  laagste ${bestand.oppervlakte_ha_laagste} · mediaan `
    + `${bestand.oppervlakte_ha_mediaan} · hoogste ${bestand.oppervlakte_ha_hoogste}`);
  console.log(`  compactheid     laagste ${bestand.compactheid_laagste} · mediaan `
    + `${bestand.compactheid_mediaan} · hoogste ${bestand.compactheid_hoogste}`);
  if (bestand.compactheid_hoogste > 1) {
    console.error('\n  FOUT: een compactheid boven 1,0 is meetkundig onmogelijk. Zie het blok in '
      + 'vlakMaten() over afronden vóór afleiden.');
    process.exitCode = 1;
  }

  if (schrijf) {
    writeFileSync(GRENZENPAD, `${JSON.stringify(bestand, null, 2)}\n`);
    console.log(`\n  GESCHREVEN: ${GRENZENPAD}`);
  } else {
    console.log(`\n  DROOGLOOP — niets geschreven: ${GRENZENPAD}`);
  }
}
