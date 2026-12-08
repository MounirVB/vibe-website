#!/usr/bin/env node
/* ============================================================================
   HAAL DE PANDEN PER BEDRIJVENTERREIN — DAKVLAK, BOUWJAAR EN GEBRUIKSMIX
   ----------------------------------------------------------------------------
   Gebruik:
     node scripts/seo/haal-panden.mjs [--schrijf] [--max N] [--hervat]
     node scripts/seo/haal-panden.mjs --terrein <RIN>        één terrein, droog

   §3 van docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md noemt
   twee gegevenslagen die hier samenkomen: "3DBAG-dakoppervlak per
   bedrijventerrein" en "Sectormix per bedrijventerrein". Beide zijn uit ÉÉN
   bron te meten die openbaar is en per pand antwoordt: de BAG-pandenlaag van
   PDOK.

   WAT ER PER PAND WORDT GELEZEN, gemeten op 8 december 2026 met één
   bbox-bevraging: `identificatie`, `bouwjaar`, `status`, `gebruiksdoel`,
   `oppervlakte_min`, `oppervlakte_max`, `aantal_verblijfsobjecten` en de
   voetafdruk als Polygon. Daaruit volgt per terrein:

     panden              hoeveel panden er binnen de terreingrens staan
     grondvlak_m2        de som van de voetafdrukken, met de schoenveterformule
     dakvlak_m2_plat     hetzelfde getal, als DAKVLAK gelezen
     bouwjaar            oudste, mediaan, nieuwste, en het aandeel vóór 1992
     gebruiksmix         hoeveel panden per gebruiksdoel
     verblijfsobjecten   de som, als maat voor het aantal bedrijfseenheden

   DAKVLAK IS HIER HET GRONDVLAK, EN DAT STAAT ER ZO BIJ. Een plat dak heeft
   dezelfde oppervlakte als het grondvlak; een schuin dak meer. Op een
   bedrijventerrein is het platte dak de regel en de hal met zadeldak de
   uitzondering, maar dat is een vuistregel en geen meting. Dit script noemt het
   getal daarom `dakvlak_m2_plat` en zegt in het bestand zelf wat de aanname is.
   De 3DBAG-laag draagt de werkelijke dakvorm per pand (`b3_dak_type`,
   `b3_opp_dak_schuin`, `b3_opp_dak_plat`); die laag erbij halen is een EIGEN
   stap met een eigen bevraging per pand, en staat als open onderdeel in
   data/uitvoering/uitvoeringslijst.json. Wat hier staat is gemeten; wat de
   schuine dakvlakken toevoegen, is dat nog niet.

   DE TOEWIJZING IS OP HET ZWAARTEPUNT VAN HET PAND, en dat is een keuze met een
   gevolg. Een bbox-bevraging levert ook panden die net buiten het terrein
   staan; een pand dat precies op de grens ligt, hoort bij het terrein waar zijn
   zwaartepunt ligt. Dat is reproduceerbaar en het voorkomt dubbeltellingen
   tussen twee naast elkaar liggende terreinen. Een pand dat over de grens heen
   ligt, telt dus met zijn HELE vlak mee bij één terrein; het alternatief —
   vlakken snijden — zou een nauwkeurigheid voorwenden die de grens zelf niet
   heeft.

   RECHTEN. De BAG is open data onder CC-0 1.0 (Kadaster/PDOK) met
   bronvermelding; de laag draagt die credit en de ophaaldatum per run. Er komt
   geen nieuwe betaalde voorziening aan te pas en er is geen licentiebesluit
   nodig; §2 van de elfde opdracht houdt juist die twee buiten de verleende
   toestemming, en deze stap raakt ze niet.

   DEZE RUN IS HERVATBAAR. Met `--hervat` leest hij het bestaande bestand en
   slaat elk terrein over dat er al in staat. Dat is §7 van de tiende opdracht:
   "Gebruik persistente checkpoints … zodat bij contextlimieten … exact vanaf de
   laatst bereikte stand hervat kan worden." Hij schrijft elke
   `TUSSENSTAND_ELKE` terreinen weg, dus een onderbreking kost hoogstens dat
   blok.
   ========================================================================== */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { wfsUrl as ibisUrl, vlakMaten } from './haal-terreingrenzen.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..');
export const PANDENPAD = join(WORTEL, 'data', 'bedrijventerreinen', 'panden.json');
export const KENMERKENPAD = join(WORTEL, 'data', 'bedrijventerreinen', 'ibis-kenmerken.json');

export const BAG_WFS = 'https://service.pdok.nl/lv/bag/wfs/v2_0';
export const BAG_TYPE = 'bag:pand';
export const BAG_CRS = 'urn:ogc:def:crs:EPSG::28992';
export const BLADGROOTTE = 1000;
export const TUSSENSTAND_ELKE = 100;

/* GELIJKTIJDIGHEID 4 EN NIET MEER. PDOK stelt geen harde grens die hier is
   gemeten, en dan hoort de keuze aan de voorzichtige kant te liggen: vier
   gelijktijdige bevragingen is sneller dan één en blijft ver onder wat een
   browser op één host doet. */
export const GELIJKTIJDIG = 4;

export function bagUrl(bbox, { start = 0, aantal = BLADGROOTTE } = {}) {
  const p = new URLSearchParams({
    service: 'WFS',
    version: '2.0.0',
    request: 'GetFeature',
    typeNames: BAG_TYPE,
    outputFormat: 'application/json',
    srsName: 'EPSG:28992',
    count: String(aantal),
    startIndex: String(start),
    bbox: `${bbox.join(',')},${BAG_CRS}`,
  });
  return `${BAG_WFS}?${p.toString()}`;
}

/* ------------------------------------------------------------- meetkunde */

/** Ligt het punt in de veelhoek? Stralenmethode, inclusief gaten. */
export function inVlak(punt, vlakken) {
  const [px, py] = punt;
  let binnen = false;
  for (const vlak of vlakken) {
    for (let r = 0; r < vlak.length; r++) {
      const ring = vlak[r];
      let inRing = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if (((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi) + xi)) {
          inRing = !inRing;
        }
      }
      /* De EERSTE ring is de buitenrand, de rest zijn gaten. In een gat liggen
         betekent buiten het vlak liggen. */
      if (r === 0) {
        if (inRing) binnen = true;
      } else if (inRing) {
        binnen = false;
      }
    }
    if (binnen) return true;
  }
  return binnen;
}

/** Het zwaartepunt en het oppervlak van één pandvoetafdruk. */
export function pandMaten(geometrie) {
  const maten = vlakMaten(geometrie);
  if (!maten || !maten.zwaartepunt) return null;
  return {
    oppervlak_m2: maten.oppervlakte_m2_ruw ?? maten.oppervlakte_m2,
    punt: [maten.zwaartepunt.x, maten.zwaartepunt.y],
  };
}

/* ------------------------------------------------------------- de aggregatie */

const mediaan = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  return s.length % 2 ? s[(s.length - 1) / 2] : Math.round((s[s.length / 2 - 1] + s[s.length / 2]) / 2);
};

export function telPanden(panden) {
  const bouwjaren = panden.map((p) => p.bouwjaar).filter((v) => Number.isFinite(v) && v > 1000);
  const mix = {};
  for (const p of panden) {
    for (const doel of String(p.gebruiksdoel || 'onbekend').split(',').map((s) => s.trim()).filter(Boolean)) {
      mix[doel] = (mix[doel] || 0) + 1;
    }
  }
  const grondvlak = panden.reduce((s, p) => s + (p.oppervlak_m2 || 0), 0);
  const vbo = panden.reduce((s, p) => s + (Number.isFinite(p.aantal_verblijfsobjecten) ? p.aantal_verblijfsobjecten : 0), 0);
  const inGebruik = panden.filter((p) => /in gebruik/i.test(String(p.status || ''))).length;

  return {
    panden: panden.length,
    panden_in_gebruik: inGebruik,
    grondvlak_m2: Math.round(grondvlak),
    dakvlak_m2_plat: Math.round(grondvlak),
    grondvlak_mediaan_m2: mediaan(panden.map((p) => Math.round(p.oppervlak_m2 || 0))),
    grondvlak_grootste_m2: panden.length ? Math.round(Math.max(...panden.map((p) => p.oppervlak_m2 || 0))) : null,
    verblijfsobjecten: vbo,
    bouwjaar_oudste: bouwjaren.length ? Math.min(...bouwjaren) : null,
    bouwjaar_mediaan: mediaan(bouwjaren),
    bouwjaar_nieuwste: bouwjaren.length ? Math.max(...bouwjaren) : null,
    /* 1992 IS DE EERSTE LANDELIJKE ISOLATIE-EIS IN HET BOUWBESLUIT, en daarmee
       de scheidslijn die een energieplan werkelijk gebruikt: een hal van vóór
       die eis heeft bijna altijd een onverzekerde dakconstructie en een
       hogere warmtevraag. Het getal is dus geen willekeurige grens maar de
       grens die het Bouwbesluit zelf legde. */
    panden_voor_1992: bouwjaren.filter((j) => j < 1992).length,
    gebruiksmix: Object.fromEntries(Object.entries(mix).sort((a, b) => b[1] - a[1])),
  };
}

/* ------------------------------------------------------------------ ophalen */

async function haalBlad(url, { pogingen = 3 } = {}) {
  let laatste = null;
  for (let p = 0; p < pogingen; p++) {
    try {
      const a = await fetch(url);
      if (a.ok) return await a.json();
      laatste = `HTTP ${a.status}`;
    } catch (e) {
      laatste = e.message;
    }
    await new Promise((r) => setTimeout(r, 400 * (p + 1)));
  }
  throw new Error(`BAG-bevraging mislukt na ${pogingen} pogingen: ${laatste}`);
}

/** Alle panden met hun zwaartepunt binnen deze terreingrens. */
export async function pandenVoorTerrein(terrein) {
  const vlakken = terrein.vlakken;
  const binnen = [];
  let start = 0;
  let bladen = 0;

  for (;;) {
    const blad = await haalBlad(bagUrl(terrein.bbox, { start }));
    const features = blad.features || [];
    bladen += 1;
    for (const f of features) {
      if (!f.geometry) continue;
      const maten = pandMaten(f.geometry);
      if (!maten) continue;
      if (!inVlak(maten.punt, vlakken)) continue;
      binnen.push({
        identificatie: f.properties?.identificatie || null,
        bouwjaar: f.properties?.bouwjaar ?? null,
        status: f.properties?.status || null,
        gebruiksdoel: f.properties?.gebruiksdoel || null,
        aantal_verblijfsobjecten: f.properties?.aantal_verblijfsobjecten ?? null,
        oppervlak_m2: maten.oppervlak_m2,
      });
    }
    if (features.length < BLADGROOTTE) break;
    start += BLADGROOTTE;
    /* EEN HARDE BOVENGRENS TEGEN EEN EINDELOZE LUS. Twintig bladen is 20.000
       panden in één bbox; dat haalt geen enkel bedrijventerrein, en zou het
       wel zo zijn dan hoort dat te worden gemeld in plaats van stil afgekapt. */
    if (bladen >= 20) {
      return { panden: binnen, bladen, afgekapt: true };
    }
  }
  return { panden: binnen, bladen, afgekapt: false };
}

/* ---------------------------------------------------------------- de cli */

const isCli = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isCli) {
  const argv = process.argv.slice(2);
  const vlag = (n) => { const i = argv.indexOf(`--${n}`); return i === -1 ? null : argv[i + 1]; };
  const schrijf = argv.includes('--schrijf');
  const hervat = argv.includes('--hervat');
  const max = vlag('max') ? Number(vlag('max')) : null;
  const eenTerrein = vlag('terrein');

  /* De terreingrenzen komen RECHTSTREEKS uit de WFS en niet uit het afgeleide
     bestand: voor de toewijzing is de veelhoek zelf nodig, en die wordt met
     opzet niet opgeslagen. Zie de kop van haal-terreingrenzen.mjs. */
  console.log('IBIS-grenzen ophalen...');
  const antwoord = await fetch(ibisUrl());
  if (!antwoord.ok) {
    console.error(`IBIS WFS gaf HTTP ${antwoord.status} — niets gedaan`);
    process.exit(1);
  }
  const ibis = await antwoord.json();

  const kenmerken = JSON.parse(readFileSync(KENMERKENPAD, 'utf8'));
  const perRin = new Map();
  for (const [gemeentecode, lijst] of Object.entries(kenmerken.per_gemeente || {})) {
    for (const t of lijst) perRin.set(String(t.rin), { gemeentecode, naam: t.naam, jaar: t.jaar });
  }

  const terreinen = [];
  for (const f of ibis.features || []) {
    const rin = f.properties?.RIN_NUMMER ? String(f.properties.RIN_NUMMER) : null;
    if (!rin || !f.geometry) continue;
    const uitRegister = perRin.get(rin);
    if (!uitRegister) continue;
    const maten = vlakMaten(f.geometry);
    if (!maten) continue;
    terreinen.push({
      rin,
      gemeentecode: uitRegister.gemeentecode,
      naam: uitRegister.naam,
      jaar: uitRegister.jaar,
      bbox: maten.bbox,
      vlakken: f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates,
    });
  }
  terreinen.sort((a, b) => String(a.rin).localeCompare(String(b.rin)));
  console.log(`  ${terreinen.length} terreinen met een grens die in het register staan`);

  const bestaand = (hervat && existsSync(PANDENPAD)) ? JSON.parse(readFileSync(PANDENPAD, 'utf8')) : null;
  const uitslag = new Map();
  if (bestaand) {
    for (const lijst of Object.values(bestaand.per_gemeente || {})) {
      for (const rij of lijst) uitslag.set(String(rij.rin), rij);
    }
    console.log(`  HERVAT: ${uitslag.size} terreinen staan al in ${PANDENPAD}`);
  }

  let teDoen = terreinen.filter((t) => !uitslag.has(t.rin));
  if (eenTerrein) teDoen = terreinen.filter((t) => t.rin === String(eenTerrein));
  if (max) teDoen = teDoen.slice(0, max);
  console.log(`  te doen: ${teDoen.length}`);

  const schrijfTussenstand = () => {
    const perGemeente = {};
    for (const rij of uitslag.values()) (perGemeente[rij.gemeentecode] ||= []).push(rij);
    for (const lijst of Object.values(perGemeente)) lijst.sort((a, b) => String(a.rin).localeCompare(String(b.rin)));
    const alle = [...uitslag.values()];
    const bestand = {
      _toelichting: 'Per bedrijventerrein de BAG-panden binnen de terreingrens, samengevat. Zie de '
        + 'kop van scripts/seo/haal-panden.mjs voor de toewijzingsregel en voor wat `dakvlak_m2_plat` '
        + 'wel en niet zegt.',
      bron: 'Basisregistratie Adressen en Gebouwen (BAG) via PDOK',
      bron_url: bagUrl([0, 0, 1, 1]).replace(/bbox=[^&]*/, 'bbox=<per terrein>'),
      grens_bron: 'IBIS Bedrijventerreinen, Interprovinciaal Overleg (WarmteAtlas WFS)',
      bron_datum: process.env.ROUTES_DATUM || new Date().toISOString().slice(0, 10),
      licentie: 'CC-0 1.0 (BAG via PDOK) en CC-0 1.0 (IBIS)',
      credit: 'Kadaster/PDOK (BAG) en IBIS Bedrijventerreinen, Interprovinciaal Overleg',
      toewijzing: 'een pand hoort bij het terrein waarin zijn zwaartepunt ligt; vlakken worden niet '
        + 'gesneden',
      dakvlak_waarom: 'dakvlak_m2_plat is de som van de pandvoetafdrukken en geldt dus voor een PLAT '
        + 'dak. De werkelijke dakvorm per pand staat in 3DBAG en is nog niet opgehaald; zie '
        + 'data/uitvoering/uitvoeringslijst.json.',
      terreinen_met_panden: alle.filter((r) => r.panden > 0).length,
      terreinen_zonder_panden: alle.filter((r) => r.panden === 0).length,
      terreinen_totaal: alle.length,
      panden_totaal: alle.reduce((s, r) => s + r.panden, 0),
      dakvlak_m2_totaal: alle.reduce((s, r) => s + r.dakvlak_m2_plat, 0),
      afgekapt: alle.filter((r) => r.afgekapt).map((r) => r.rin),
      per_gemeente: perGemeente,
    };
    writeFileSync(PANDENPAD, `${JSON.stringify(bestand, null, 2)}\n`);
    return bestand;
  };

  let gedaan = 0;
  let fouten = 0;
  const t0 = Date.now();

  for (let i = 0; i < teDoen.length; i += GELIJKTIJDIG) {
    const groep = teDoen.slice(i, i + GELIJKTIJDIG);
    const uit = await Promise.all(groep.map(async (t) => {
      try {
        const { panden, bladen, afgekapt } = await pandenVoorTerrein(t);
        return {
          rin: t.rin,
          gemeentecode: t.gemeentecode,
          naam: t.naam,
          jaar: t.jaar,
          bladen,
          afgekapt,
          ...telPanden(panden),
        };
      } catch (e) {
        return { rin: t.rin, fout: e.message };
      }
    }));
    for (const rij of uit) {
      if (rij.fout) { fouten += 1; console.error(`  RIN ${rij.rin}: ${rij.fout}`); continue; }
      uitslag.set(rij.rin, rij);
    }
    gedaan += groep.length;
    if (gedaan % TUSSENSTAND_ELKE < GELIJKTIJDIG) {
      const s = ((Date.now() - t0) / 1000).toFixed(0);
      const tempo = gedaan / Math.max(Number(s), 1);
      console.log(`  ${gedaan}/${teDoen.length} · ${s} s · ${tempo.toFixed(1)}/s · `
        + `${fouten} fout(en)${schrijf ? ' · tussenstand geschreven' : ''}`);
      if (schrijf) schrijfTussenstand();
    }
  }

  const bestand = schrijf ? schrijfTussenstand() : null;
  const alle = [...uitslag.values()];
  console.log('='.repeat(92));
  console.log(`  terreinen met panden    ${alle.filter((r) => r.panden > 0).length}`);
  console.log(`  terreinen zonder panden ${alle.filter((r) => r.panden === 0).length}`);
  console.log(`  panden totaal           ${alle.reduce((s, r) => s + r.panden, 0).toLocaleString('nl-NL')}`);
  console.log(`  dakvlak totaal          ${Math.round(alle.reduce((s, r) => s + r.dakvlak_m2_plat, 0) / 10000).toLocaleString('nl-NL')} ha`);
  console.log(`  fouten                  ${fouten}`);
  if (eenTerrein) console.log(JSON.stringify(alle.find((r) => r.rin === String(eenTerrein)), null, 2));
  console.log(bestand ? `\n  GESCHREVEN: ${PANDENPAD}` : `\n  DROOGLOOP — niets geschreven: ${PANDENPAD}`);
}
