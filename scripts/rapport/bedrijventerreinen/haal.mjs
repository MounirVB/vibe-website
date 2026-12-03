#!/usr/bin/env node
/* ============================================================================
   BEDRIJVENTERREINEN · DE KENMERKEN OPHALEN (ÉÉN VERZOEK, GEEN GEOMETRIE)
   ----------------------------------------------------------------------------
   §15 vraagt de maximaal haalbare bedrijventerreinendatabase met RECHTMATIG
   beschikbare gegevens. Dit script haalt de attribuutkant daarvan op.

   WAAROM DIT BESTAAD BESTAAT NAAST `scripts/seo/haal-bewijs.mjs`.
   Dat script haalt dezelfde laag op, maar vraagt ACHT attributen op:

     RIN_NUMMER, JAAR, PLAN_NAAM, GEM_CODES, HA_BRUTO, HA_NETTO,
     HA_TOTTUIT, WLOC_TYPE

   GEMETEN OP 3 DECEMBER 2026 met één `DescribeFeatureType`-verzoek: de laag
   draagt 56 attributen. Acht daarvan staan in `data/bewijs/bedrijventerreinen.
   json`; de 48 andere zijn nooit opgevraagd. Daaronder staan precies de velden
   die §15 bij naam noemt en die tot nu toe als ONTBREKEND golden:

     KERN_NAAM    de kern waarin het terrein ligt — §15 'Woonplaats'
     START_JAAR   het startjaar van het terrein   — §15 'Bouwjaren' (zie LET OP)
     PARK_MGT     parkmanagement ja/nee           — §15 'Collectieve kansen'
     VEROUDERD    veroudering ja/nee, met oorzaak — §15 'Collectieve kansen'
     HA_REVITAL … de hectares per herstructureringsvorm
     the_geom     de terreingrens                 — §15 'Geografische begrenzing'

   DIT SCRIPT HAALT `the_geom` NIET OP, EN DAT IS EEN KEUZE MET EEN GETAL.
   Gemeten met één `count=1`-verzoek op 3 december 2026: één feature MET
   geometrie kost 1.871 B (MultiPolygon, één ring van 10 punten, EPSG:28992).
   Over `numberMatched` = 3.744 features is dat een ONDERGRENS van ongeveer
   7,0 MB, en de eerste feature is met tien punten een van de eenvoudigste
   vormen in de laag. Een geometrieoogst is daarmee een beslissing over de
   repogrootte en niet een detail van deze werkstroom; zij staat in het
   importcontract in `bron.mjs` met deze meting erbij.

   GEEN BELASTINGTEST. Eén GetFeature-verzoek, read-only, zonder paging — de
   dienst geeft alle 3.744 features in één antwoord, zoals `haal-bewijs.mjs`
   al vaststelde. Draaien is niet nodig om de rest van deze laag te gebruiken:
   `index.mjs` werkt ook zonder dit bestand en zegt dan per veld waarom.

   Draaien: node scripts/rapport/bedrijventerreinen/haal.mjs
   ========================================================================== */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const hier = dirname(fileURLToPath(import.meta.url));
const wortel = resolve(hier, '..', '..', '..');

/** De attributen die §15 nodig heeft. Geen `the_geom` — zie de kop. */
export const GEVRAAGDE_ATTRIBUTEN = [
  /* identiteit en peiljaar */
  'RIN_NUMMER', 'JAAR', 'PLAN_NAAM', 'KERN_NAAM',
  /* gebiedskoppeling */
  'GEM_CODES', 'GEM_NAMEN', 'PROV_CODES', 'PROV_NAMEN', 'COROPCODES', 'COROPNAMEN',
  /* oppervlakte en uitgeefbaarheid */
  'HA_BRUTO', 'HA_NETTO', 'HA_UITGEG', 'HA_TOTTUIT', 'VOL',
  /* status en typologie */
  'STATUS', 'PLAN_FASE', 'WLOC_TYPE', 'MILIEUZONE', 'MAX_MILIEU', 'START_JAAR',
  /* beheer — het collectieve signaal */
  'TER_BEHEER', 'GEG_BEHEER', 'PARK_MGT',
  /* veroudering en herstructurering — het andere collectieve signaal */
  'VEROUDERD', 'OORZ_OUD', 'HA_BRTOUD', 'HA_FACELFT', 'HA_REVITAL', 'HA_ZREVIT',
  'HA_HERPROF', 'HA_TRANSF',
  /* ontsluiting */
  'EXT_BEREIK', 'SPOOR_ONTS', 'WATER_ONTS', 'PARKEER',
  /* de vrije tekst waarin de bron zelf zijn peildatum noemt */
  'OPMER_JAAR',
];

const ENDPOINT = 'https://www.warmteatlas.nl/geoserver/WarmteAtlas/wfs';
const VRAAG =
  '?service=WFS&version=2.0.0&request=GetFeature'
  + '&typeNames=WarmteAtlas:IBISbedrijventerreinen&outputFormat=application/json'
  + `&propertyName=${GEVRAAGDE_ATTRIBUTEN.join(',')}`;

const UA = 'vibe-report-engine/0.1 (bedrijventerreinen; read-only; één verzoek)';
const TIMEOUT_MS = Number(process.env.IBIS_TIMEOUT_MS || 120000);

const tekst = (v) => {
  const s = String(v ?? '').trim();
  return s === '' ? null : s;
};
const getal = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
/* `JA`/`NEE`/`X` is de vorm van de ja-nee-velden in deze laag. `X` is in deze
   bron 'niet van toepassing of niet ingevuld' en wordt dus NIET als `false`
   gelezen: een leeg veld is geen ontkenning. */
const janee = (v) => {
  const s = tekst(v);
  if (s === null) return null;
  const k = s.toUpperCase();
  if (k === 'JA') return true;
  if (k === 'NEE') return false;
  return null;
};

/** Zet één WFS-feature om in de registervorm. Alleen gemeten velden. */
export function uitFeature(p) {
  return {
    /* GEEN `PK_UID`. Hij staat wél in de 56 attributen van de laag, maar hij is
       een interne tabelsleutel van de GeoServer-uitgave en geen identificatie
       van het terrein: de identiteit is RIN_NUMMER, en die is gemeten uniek
       over alle 3.646 terreinen in het register. Een tweede sleutel ernaast
       levert een tweede waarheid op zodra de uitgave wordt vernieuwd. */
    rin: tekst(p.RIN_NUMMER),
    naam: tekst(p.PLAN_NAAM),
    kern_naam: tekst(p.KERN_NAAM),
    jaar: getal(p.JAAR),
    gem_codes: tekst(p.GEM_CODES),
    gem_namen: tekst(p.GEM_NAMEN),
    prov_codes: tekst(p.PROV_CODES),
    prov_namen: tekst(p.PROV_NAMEN),
    coropcodes: tekst(p.COROPCODES),
    coropnamen: tekst(p.COROPNAMEN),
    ha_bruto: getal(p.HA_BRUTO),
    ha_netto: getal(p.HA_NETTO),
    ha_uitgegeven: getal(p.HA_UITGEG),
    ha_uitgeefbaar: getal(p.HA_TOTTUIT),
    vol: janee(p.VOL),
    status: tekst(p.STATUS),
    plan_fase: tekst(p.PLAN_FASE),
    type: tekst(p.WLOC_TYPE),
    milieuzone: janee(p.MILIEUZONE),
    max_milieucategorie: tekst(p.MAX_MILIEU),
    start_jaar: getal(p.START_JAAR),
    terreinbeheer: tekst(p.TER_BEHEER),
    gegevensbeheer: tekst(p.GEG_BEHEER),
    parkmanagement: janee(p.PARK_MGT),
    verouderd: janee(p.VEROUDERD),
    oorzaak_veroudering: tekst(p.OORZ_OUD),
    ha_bruto_verouderd: getal(p.HA_BRTOUD),
    ha_facelift: getal(p.HA_FACELFT),
    ha_revitalisering: getal(p.HA_REVITAL),
    ha_zware_revitalisering: getal(p.HA_ZREVIT),
    ha_herprofilering: getal(p.HA_HERPROF),
    ha_transformatie: getal(p.HA_TRANSF),
    externe_bereikbaarheid: tekst(p.EXT_BEREIK),
    spoorontsluiting: tekst(p.SPOOR_ONTS),
    waterontsluiting: tekst(p.WATER_ONTS),
    parkeren: tekst(p.PARKEER),
    opmerking_jaar: tekst(p.OPMER_JAAR),
  };
}

async function haal() {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(ENDPOINT + VRAAG, {
      headers: { 'User-Agent': UA, accept: 'application/json' },
      signal: ac.signal,
    });
    if (!r.ok) throw new Error(`IBIS WFS: HTTP ${r.status}`);
    const buf = Buffer.from(await r.arrayBuffer());
    return { d: JSON.parse(buf.toString('utf8')), bytes: buf.length };
  } finally {
    clearTimeout(t);
  }
}

async function hoofd() {
  const geo = JSON.parse(readFileSync(resolve(wortel, 'data', 'geo', 'gemeenten.json'), 'utf8'));
  const register = new Map(geo.gemeenten.map((g) => [g.gemeentecode, g]));

  const { d, bytes } = await haal();
  const perGemeente = {};
  let zonderSleutel = 0;
  let buitenRegister = 0;
  let zonderRin = 0;
  const peiljaren = {};
  const rins = new Set();

  for (const f of d.features || []) {
    const t = uitFeature(f.properties || {});
    if (!t.rin) { zonderRin += 1; continue; }
    /* DEZELFDE SLEUTELREGEL ALS `haal-bewijs.mjs`, met opzet letterlijk
       gelijk: GM0000 is geen gemeente en 88 features dragen hem. Wie hier een
       andere regel kiest, krijgt twee registers die elkaar niet dekken. */
    const ruw = t.gem_codes || '';
    const code = ruw.replace(/^GM/, '');
    if (!ruw || ruw === 'GM0000' || code === '0000') { zonderSleutel += 1; continue; }
    if (!register.has(code)) { buitenRegister += 1; continue; }
    rins.add(t.rin);
    peiljaren[t.jaar] = (peiljaren[t.jaar] || 0) + 1;
    (perGemeente[code] ||= []).push(t);
  }

  /* Dezelfde sortering als het bestaande register: het grootste terrein eerst,
     met `||` zodat een netto van 0 op bruto terugvalt. Die val is in
     `haal-bewijs.mjs` gemeten en wordt hier niet opnieuw gemaakt. */
  for (const code of Object.keys(perGemeente)) {
    perGemeente[code].sort((a, b) => (b.ha_netto || b.ha_bruto || 0) - (a.ha_netto || a.ha_bruto || 0));
  }

  const uit = {
    _toelichting:
      'Kenmerken per bedrijventerrein uit IBIS, opgehaald met één WFS-verzoek. Dit bestand is de '
      + 'ATTRIBUUTkant van §15 en draagt GEEN geometrie: zie scripts/rapport/bedrijventerreinen/'
      + 'bron.mjs voor het importcontract en de gemeten omvang van een geometrieoogst. '
      + 'data/bewijs/bedrijventerreinen.json blijft bestaan en blijft de bron van de SEO- en '
      + 'Authority-laag; dit bestand vervangt hem niet maar vult hem aan met 28 attributen die '
      + 'daar nooit zijn opgevraagd.',
    /* DE BRONNAAM IS DIE VAN DE BRONHOUDER, NIET DIE VAN DE HOSTER, en dat is
       geen smaakkwestie maar een gemeten licentiekwestie.

       `data/bewijs/bedrijventerreinen.json` noemt als bron "IBIS
       Bedrijventerreinen via WFS op warmteatlas.nl (GeoServer, aanbieder RVO)".
       Gemeten op 3 december 2026 met `sleutelVoor()` uit licentiepoort.mjs:
       die naam levert `rvo_subsidies` op — de SUBSIDIEbron — omdat het
       RVO-patroon in BRONSLEUTEL vóór het IBIS-patroon staat. Een
       bedrijventerreinenbestand krijgt dan de rechten van een subsidiepagina
       (`publiek: false`) in plaats van de CC-0 van IBIS (`publiek: true`).

       `scripts/sync/datasetherkomst.mjs` meldt die botsing met opzet in plaats
       van haar stil op te lossen. Dit bestand lost haar aan de ANDERE kant op:
       het draagt de naam van de bronhouder, en die is gemeten `ibis`. De
       hoster verdwijnt niet — hij staat in `kanaal` en in `bron_url`. */
    bron: 'IBIS Bedrijventerreinen (Interprovinciaal Overleg)',
    kanaal: 'WFS op warmteatlas.nl (GeoServer, gehost door RVO)',
    bron_url: ENDPOINT + VRAAG,
    bron_datum: process.env.BEWIJS_OPHAALDATUM || new Date().toISOString().slice(0, 10),
    licentie:
      'CC-0 1.0 volgens het registerrecord ibis-bedrijventerreinen op data.overheid.nl '
      + '(authority: Interprovinciaal Overleg). Het WFS-endpoint zelf draagt geen '
      + 'licentieverklaring. Zie RECHTEN.ibis in scripts/rapport/bronnen.mjs.',
    credit: 'IBIS Bedrijventerreinen, Interprovinciaal Overleg',
    voorwaarde: 'altijd met het peiljaar erbij; de laag mengt peiljaren',
    scope: 'BEDRIJVENTERREIN',
    stabiele_sleutel: "CBS-gemeentecode (GEM_CODES zonder 'GM')",
    identificatie_per_terrein: 'RIN_NUMMER (IBIS_RIN, zie scripts/rapport/gebieden/stelsels.mjs)',
    geometrie: null,
    geometrie_waarom:
      'niet opgevraagd. Het attribuut heet `the_geom` en is in de bron aanwezig '
      + '(gemeten met DescribeFeatureType op 3 december 2026: gml:MultiSurfacePropertyType, '
      + 'EPSG:28992). Eén feature MET geometrie kost 1.871 B (gemeten met count=1), dus over '
      + '3.744 features minstens ongeveer 7,0 MB.',
    attributen_in_de_bron: 56,
    attributen_opgevraagd: GEVRAAGDE_ATTRIBUTEN.length,
    antwoord_bytes: bytes,
    features_in_bron: d.numberMatched ?? (d.features || []).length,
    features_ontvangen: (d.features || []).length,
    overgeslagen_zonder_rin: zonderRin,
    overgeslagen_zonder_gemeentesleutel: zonderSleutel,
    overgeslagen_buiten_register: buitenRegister,
    terreinen_in_register: rins.size,
    gemeenten_met_terrein: Object.keys(perGemeente).length,
    peiljaren,
    per_gemeente: perGemeente,
  };

  const map = resolve(wortel, 'data', 'bedrijventerreinen');
  mkdirSync(map, { recursive: true });
  const pad = resolve(map, 'ibis-kenmerken.json');
  writeFileSync(pad, `${JSON.stringify(uit, null, 1)}\n`, 'utf8');

  console.log(`IBIS-kenmerken → ${pad}`);
  console.log(`  antwoord            ${bytes} B voor ${uit.features_ontvangen} features`);
  console.log(`  attributen          ${uit.attributen_opgevraagd} van ${uit.attributen_in_de_bron}`);
  console.log(`  terreinen           ${uit.terreinen_in_register} in ${uit.gemeenten_met_terrein} gemeenten`);
  console.log(`  overgeslagen        ${zonderRin} zonder RIN, ${zonderSleutel} zonder gemeentesleutel, ${buitenRegister} buiten register`);
  console.log(`  peiljaren           ${JSON.stringify(peiljaren)}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  hoofd().catch((e) => { console.error(e.message); process.exit(1); });
}
