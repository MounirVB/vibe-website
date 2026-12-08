#!/usr/bin/env node
/* ============================================================================
   HAAL DE DAKVLAKKEN — 3DBAG, EN HET VERSCHIL TUSSEN DRIE OPPERVLAKKEN
   ----------------------------------------------------------------------------
   Gebruik:
     node scripts/seo/haal-dakvlakken.mjs --terrein <RIN>        één terrein, droog
     node scripts/seo/haal-dakvlakken.mjs [--max N] [--schrijf] [--hervat]

   §"Expliciet resterende werkzaamheden" van
   docs/strategisch-dossier/19-opdracht-hervatten-volledige-uitvoering.md vraagt
   twee dingen die hier samenkomen: de "volledige 3DBAG-dakanalyse" en de
   "verificatie van het onderscheid tussen BAG-pandoppervlakte, werkelijk
   dakoppervlak en geschikt PV-oppervlak".

   DRIE OPPERVLAKKEN DIE NIET HETZELFDE ZIJN, en tot deze laag droeg de
   repository er één:

     1 BAG-PANDOPPERVLAKTE — de voetafdruk van het pand op de kaart. Dat is wat
       `data/bedrijventerreinen/panden.json` meet, en het is wat de
       terreinpagina tot nu toe `dakvlak_m2_plat` noemde: het dakvlak van een
       PLAT dak, met die aanname er expliciet bij.
     2 WERKELIJK DAKOPPERVLAK — de som van de dakvlakken zoals de 3DBAG ze uit
       de AHN-puntenwolk meet: `b3_opp_dak_plat` plus `b3_opp_dak_schuin`. Een
       zadeldak van 20 bij 10 meter heeft meer dak dan grondvlak.
     3 GESCHIKT PV-OPPERVLAK — wat van dat dak werkelijk panelen kan dragen.
       Dat is GEEN veld in de 3DBAG en wordt hier dus niet als zodanig gemeten;
       zie de afbakening hieronder.

   WAT ER PER PAND WORDT GELEZEN, gemeten op 8 december 2026 op één bbox:
   `b3_opp_grond`, `b3_opp_dak_plat`, `b3_opp_dak_schuin`, `b3_dak_type`,
   `b3_is_glas_dak`, `b3_kas_warenhuis`, `b3_h_dak_50p`, `b3_h_maaiveld`,
   `b3_bouwlagen`, `b3_pw_bron`, `b3_pw_datum`, `b3_pw_onvoldoende` en de
   LoD0-geometrie (het grondvlak) voor de toewijzing.

   DE AFBAKENING VAN "PV-GESCHIKT", en zij is bewust een ONDERGRENS. Dit script
   telt als `pv_ondergrens_m2` het PLATTE dakdeel van panden die geen glasdak
   en geen kas zijn. Die keuze heeft drie gronden, elk gemeten of te lezen:
     · een plat dak heeft geen oriëntatieprobleem; een schuin dak wel, en de
       3DBAG draagt de oriëntatie van een dakvlak niet. Schuin dakoppervlak
       meetellen zou een noord-dak gelijkstellen aan een zuid-dak.
     · een glasdak of een kas draagt geen panelen, en dat staat per pand in de
       bron (`b3_is_glas_dak`, `b3_kas_warenhuis`).
     · wat er daarna nog afgaat — dakopbouwen, installaties, schaduw,
       constructieve draagkracht, en de afstand tot de rand — is per pand een
       eigen vraag en staat niet in enige open bron. Daarom heet dit veld een
       ONDERGRENS en geen potentieel.

   HET DAKTYPE EN DE DAKOPPERVLAKTEN SPREKEN ELKAAR SOMS TEGEN, en dat is
   gemeten en geen leesfout. Pand NL.IMBAG.Pand.0983100000027538 draagt
   `b3_dak_type: "slanted"` met `b3_opp_dak_schuin: 0` en
   `b3_opp_dak_plat: 17.668,87`. Het TYPE is een classificatie van de vorm; de
   OPPERVLAKTEN zijn de meting. Dit script rekent op de oppervlakten en bewaart
   de typeverdeling alleen als telling.

   DE TOEWIJZING IS DEZELFDE ALS BIJ DE BAG: een pand hoort bij het terrein
   waarin het ZWAARTEPUNT van zijn LoD0-grondvlak ligt. Dat grondvlak is in
   deze bron zelf te berekenen, en de proef erop is gedaan: voor het pand
   hierboven geeft de schoenveterformule over LoD0 17.654,9 m² en het attribuut
   `b3_opp_grond` 17.654,21 m² — 0,004 % verschil.

   DE GEVRAAGDE PAGINAGRENS IS 100 EN LEVERT 50 PANDEN; meer vragen helpt niet,
   want met `limit=1000` gaf de API ook 50. Eén blad van 50 kostte 382.278 B,
   dus ongeveer 7.646 B per pand — dat is de grond onder de kostenschatting in
   de uitvoeringslijst, en het is één meting en geen wet.

   RECHTEN. De 3DBAG staat onder CC BY 4.0 (TU Delft / 3DBAG-team) met
   bronvermelding; de laag draagt die credit en de versie van de bron. Open
   data, geen betaalde voorziening, geen licentiebesluit nodig.

   HERVATBAAR. `--hervat` leest het bestaande bestand en slaat elk terrein over
   dat er al in staat; elke `TUSSENSTAND_ELKE` terreinen wordt weggeschreven.
   ========================================================================== */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { wfsUrl as ibisUrl, vlakMaten } from './haal-terreingrenzen.mjs';
import { inVlak } from './haal-panden.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..');
export const DAKVLAKKENPAD = join(WORTEL, 'data', 'bedrijventerreinen', 'dakvlakken.json');
export const KENMERKENPAD = join(WORTEL, 'data', 'bedrijventerreinen', 'ibis-kenmerken.json');
export const PANDENPAD = join(WORTEL, 'data', 'bedrijventerreinen', 'panden.json');

export const API = 'https://api.3dbag.nl/collections/pand/items';
/* HONDERD VRAGEN OM VIJFTIG TE KRIJGEN. De respons draagt ongeveer de helft
   van de gevraagde limiet (25 bij 50, 50 bij 100, 50 bij 1000); vijftig panden
   per verzoek is daarmee het maximum dat deze API in één keer afstaat. */
export const BLADGROOTTE = 100;
export const TUSSENSTAND_ELKE = 50;
/* DRIE EN NIET VIER. Deze API levert 7.646 B per pand — ruim het dubbele van
   de BAG — en zij is een publieke dienst van de TU Delft. Drie gelijktijdige
   verzoeken is sneller dan één en blijft bescheiden. */
export const GELIJKTIJDIG = 3;
export const BRON = '3DBAG (TU Delft)';
export const LICENTIE = 'CC BY 4.0';

/* ══ DRIE DINGEN AAN DEZE API, EN ALLE DRIE ZIJN GEMETEN ══════════════════
   IK HEB HIER TWEE KEER EERDER EEN VERKEERDE VERKLARING OPGESCHREVEN, en die
   twee blijven staan omdat ze samen de enige reden zijn dat deze laag nu doet
   wat ze doet.

   EERST schreef ik drie "meetvallen" op — een decimale bbox, een vaste
   paginagrootte, een geëncodeerde komma — elk op ÉÉN poging gemeten. Geen van
   drie bestond.

   DAARNA schreef ik dat de API wisselvallig was: "dezelfde URL geeft 50, dan
   0, dan 25 features". Ook dat is weerlegd. De URL's wáren niet dezelfde; ze
   verschilden in de ene parameter die alles bepaalt.

   WAT ER WERKELIJK IS, gemeten op 8 december 2026, twee pogingen per variant
   en op twee onafhankelijke vierkanten (233000,581000,233500,581500 en
   120000,487000,120400,487400):

     1 `offset=0` GEEFT EEN LEGE FEATURELIJST, en dat is deterministisch.

           zonder offset      HTTP 200 · numberMatched 877 · features 25
           offset=0           HTTP 200 · numberMatched 877 · features  0
           offset=25          HTTP 200 · numberMatched 877 · features 25

       Twee van twee pogingen, identiek op beide vierkanten. De `next`-link die
       de API zelf meegeeft, begint op `offset=26` — deze offset is ÉÉNBASIG.
       Nul valt buiten het bereik en levert niets. Elke eerdere "stille nul"
       van deze laag was het eerste blad van een terrein, dus offset 0.

     2 DE `next`-LINK VAN DE API SLAAT DE HELFT OVER. Zij schuift op met de
       GEVRAAGDE limiet terwijl de respons ongeveer de helft daarvan teruggeeft:

           limit=25   numberReturned 13    next offset=26
           limit=50   numberReturned 25    next offset=51
           limit=100  numberReturned 50    next offset=101

       Wie die link volgt, leest blad na blad maar mist telkens de helft: negen
       bladen, 438 van 877. Daarom volgt deze laag `next` NIET en schuift zij
       zelf op met het WERKELIJK ontvangen aantal.

     3 `numberMatched` IS GEEN PANDENTELLING. Met eigen offsets eindigt de
       wandeling netjes op een leeg blad, en levert 438 UNIEKE panden bij
       `numberMatched: 877` — bijna exact de helft. De offset heeft een
       korreligheid van twee rijen per pand, dus elk blad overlapt voor de
       helft met het vorige. De onafhankelijke controle:

           BAG via PDOK, zelfde vierkant      442 panden
           3DBAG, uniek na de wandeling       438 panden

       Twee bronnen die onafhankelijk hetzelfde zeggen; de vier panden verschil
       zijn panden zonder geldige 3D-reconstructie. 877 zegt niets over panden.

   WAT DAT BETEKENT VOOR DEZE LAAG:

     · DE OFFSET BEGINT OP 1 en schuift op met het ontvangen aantal.
     · ELK BLAD WORDT ONTDUBBELD op de CityObject-sleutel. Zonder die stap is
       elk oppervlak ongeveer twee keer te groot — de valkuil die het verst
       draagt, want zo'n som ziet er volkomen plausibel uit.
     · EEN LEEG BLAD IS HET EINDE, en niet langer een verdacht teken. Eén
       herhaling blijft staan voor een netwerkhapering, niet voor de API.
     · VOLLEDIGHEID WORDT AAN DE BAG GETOETST en niet aan `numberMatched`:
       `verschil_panden` tegen `bag_panden` is de enige controle die iets zegt.

   De bbox wordt naar BUITEN afgerond naar hele meters. Niet omdat decimalen
   een probleem zijn — dat is weerlegd — maar omdat een hele bbox leesbaar is
   in een logregel en niets afsnijdt. */
export function heleBbox(bbox) {
  return [Math.floor(bbox[0]), Math.floor(bbox[1]), Math.ceil(bbox[2]), Math.ceil(bbox[3])];
}

/* DE EERSTE OFFSET IS 1 EN NIET 0; zie punt 1 in het blok hierboven. */
export const EERSTE_OFFSET = 1;

export function apiUrl(bbox, { offset = EERSTE_OFFSET, limit = BLADGROOTTE } = {}) {
  if (!Number.isInteger(offset) || offset < EERSTE_OFFSET) {
    throw new Error(`offset ${offset} is onbruikbaar: deze API is eenbasig en geeft op `
      + 'offset 0 een lege featurelijst met HTTP 200');
  }
  /* MET DE HAND SAMENGESTELD EN NIET MET URLSearchParams; zie meetval 3. De
     waarden zijn gehele getallen uit `heleBbox()` en twee tellers, dus er is
     niets te ontsnappen dat een komma zou kunnen bevatten. */
  return `${API}?bbox=${heleBbox(bbox).join(',')}&limit=${Number(limit)}&offset=${Number(offset)}`;
}

/* ---------------------------------------------------------------- de meting */

/**
 * Het grondvlak van één CityJSON-feature in RD, uit de LoD0-MultiSurface.
 *
 * DE TRANSFORM STAAT OP RESPONSENIVEAU en niet per feature: `vertices` zijn
 * gehele getallen die met `scale` en `translate` naar RD gaan. Wie die stap
 * overslaat, rekent met getallen in de orde van een miljoen en krijgt een
 * oppervlak dat er plausibel uitziet en duizend keer te groot is.
 */
export function grondvlakVan(feature, transform) {
  const gebouw = Object.values(feature.CityObjects || {}).find((c) => c.type === 'Building');
  if (!gebouw) return null;
  const geo = (gebouw.geometry || []).find((g) => String(g.lod) === '0');
  if (!geo || !Array.isArray(geo.boundaries)) return null;

  const naarRd = (i) => [
    (feature.vertices[i][0] * transform.scale[0]) + transform.translate[0],
    (feature.vertices[i][1] * transform.scale[1]) + transform.translate[1],
  ];
  const vlakken = [];
  for (const vlak of geo.boundaries) {
    const ringen = [];
    for (const ring of vlak) {
      if (!Array.isArray(ring) || ring.length < 3) continue;
      const punten = ring.map(naarRd);
      punten.push(punten[0]);
      ringen.push(punten);
    }
    if (ringen.length) vlakken.push(ringen);
  }
  if (!vlakken.length) return null;
  const maten = vlakMaten({ type: 'MultiPolygon', coordinates: vlakken });
  if (!maten || !maten.zwaartepunt) return null;
  return {
    vlakken,
    oppervlak_m2: maten.oppervlakte_m2_ruw,
    punt: [maten.zwaartepunt.x, maten.zwaartepunt.y],
    attributen: gebouw.attributes || {},
    id: Object.keys(feature.CityObjects || {})[0] || null,
  };
}

const mediaan = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  return s.length % 2 ? s[(s.length - 1) / 2]
    : Number(((s[s.length / 2 - 1] + s[s.length / 2]) / 2).toFixed(2));
};
const som = (a) => a.reduce((n, v) => n + v, 0);

/**
 * De samenvatting per terrein.
 *
 * ELK VELD IS EEN SOM OF EEN TELLING VAN GEMETEN WAARDEN. Een pand waarvan de
 * 3DBAG zegt dat de puntenwolk onvoldoende was (`b3_pw_onvoldoende`), telt mee
 * in `panden` maar wordt apart geteld, zodat een lezer ziet hoeveel van de som
 * op een zwakke meting rust.
 */
export function telDakvlakken(panden) {
  const plat = panden.map((p) => Number(p.attributen.b3_opp_dak_plat) || 0);
  const schuin = panden.map((p) => Number(p.attributen.b3_opp_dak_schuin) || 0);
  const grond = panden.map((p) => Number(p.attributen.b3_opp_grond) || 0);
  const types = {};
  for (const p of panden) {
    const t = p.attributen.b3_dak_type || 'onbekend';
    types[t] = (types[t] || 0) + 1;
  }
  const glas = panden.filter((p) => p.attributen.b3_is_glas_dak === true);
  const kas = panden.filter((p) => p.attributen.b3_kas_warenhuis === true);
  const zwak = panden.filter((p) => p.attributen.b3_pw_onvoldoende === true);
  const hoogtes = panden
    .map((p) => (Number(p.attributen.b3_h_dak_50p) || 0) - (Number(p.attributen.b3_h_maaiveld) || 0))
    .filter((h) => h > 0 && h < 200);

  /* DE ONDERGRENS: plat dakdeel van panden zonder glasdak en zonder kas. Zie
     de afbakening in de kop; dit is met opzet geen potentieel. */
  const geschikt = panden.filter(
    (p) => p.attributen.b3_is_glas_dak !== true && p.attributen.b3_kas_warenhuis !== true
  );
  const pvOndergrens = som(geschikt.map((p) => Number(p.attributen.b3_opp_dak_plat) || 0));

  const bronnen = {};
  for (const p of panden) {
    const b = p.attributen.b3_pw_bron || 'onbekend';
    bronnen[b] = (bronnen[b] || 0) + 1;
  }
  const jaren = panden.map((p) => Number(p.attributen.b3_pw_datum)).filter((v) => v > 1900);

  return {
    panden: panden.length,
    opp_grond_m2: Math.round(som(grond)),
    dak_plat_m2: Math.round(som(plat)),
    dak_schuin_m2: Math.round(som(schuin)),
    dak_totaal_m2: Math.round(som(plat) + som(schuin)),
    /* HET VERSCHIL TUSSEN DAK EN GROND, als verhouding. 1,0 betekent: even
       veel dak als grondvlak, dus plat. Hoger betekent schuine delen. */
    dak_over_grond: som(grond) ? Number(((som(plat) + som(schuin)) / som(grond)).toFixed(4)) : null,
    pv_ondergrens_m2: Math.round(pvOndergrens),
    panden_met_glasdak: glas.length,
    glasdak_m2: Math.round(som(glas.map((p) => (Number(p.attributen.b3_opp_dak_plat) || 0)
      + (Number(p.attributen.b3_opp_dak_schuin) || 0)))),
    panden_kas_warenhuis: kas.length,
    kas_m2: Math.round(som(kas.map((p) => (Number(p.attributen.b3_opp_dak_plat) || 0)
      + (Number(p.attributen.b3_opp_dak_schuin) || 0)))),
    panden_zwakke_puntenwolk: zwak.length,
    hoogte_mediaan_m: mediaan(hoogtes),
    hoogte_hoogste_m: hoogtes.length ? Number(Math.max(...hoogtes).toFixed(2)) : null,
    daktypen: Object.fromEntries(Object.entries(types).sort((a, b) => b[1] - a[1])),
    puntenwolk_bron: Object.fromEntries(Object.entries(bronnen).sort((a, b) => b[1] - a[1])),
    puntenwolk_jaar_nieuwste: jaren.length ? Math.max(...jaren) : null,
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
    await new Promise((r) => setTimeout(r, 600 * (p + 1)));
  }
  throw new Error(`3DBAG-bevraging mislukt na ${pogingen} pogingen: ${laatste}`);
}

/* Hoe vaak een LEEG blad op dezelfde offset wordt herhaald voordat de lus hem
   als einde leest. TWEE, en de reden is veranderd: een leeg blad is sinds de
   offset eenbasig is het normale einde van de wandeling. De ene herhaling
   staat er nog voor een netwerkhapering, niet meer voor de API zelf. */
export const LEEG_HERHAAL = 2;

export async function dakvlakkenVoorTerrein(terrein) {
  const binnen = [];
  /* ONTDUBBELEN OP DE CityObject-SLEUTEL. Elk blad overlapt voor de helft met
     het vorige; zie punt 3 in het blok bovenaan. Zonder deze verzameling is
     elk oppervlak hieronder ongeveer twee keer te groot. */
  const gezienIds = new Set();
  let offset = EERSTE_OFFSET;
  let bladen = 0;
  let gezien = 0;
  let dubbel = 0;
  let verwacht = null;
  let legeOpRij = 0;

  for (;;) {
    const blad = await haalBlad(apiUrl(terrein.bbox, { offset }));
    const features = blad.features || [];
    bladen += 1;
    if (Number.isFinite(blad.numberMatched)) verwacht = blad.numberMatched;

    if (!features.length) {
      legeOpRij += 1;
      if (legeOpRij >= LEEG_HERHAAL) break;
      await new Promise((r) => setTimeout(r, 800 * legeOpRij));
      continue;
    }
    legeOpRij = 0;

    const transform = blad.metadata?.transform;
    if (!transform) {
      throw new Error('een blad met features draagt geen transform; zonder scale en translate '
        + 'zijn de vertices niet naar RD te brengen');
    }
    for (const f of features) {
      const g = grondvlakVan(f, transform);
      if (!g) continue;
      if (g.id && gezienIds.has(g.id)) { dubbel += 1; continue; }
      if (g.id) gezienIds.add(g.id);
      gezien += 1;
      if (!inVlak(g.punt, terrein.vlakken)) continue;
      binnen.push(g);
    }

    /* OPSCHUIVEN MET HET ONTVANGEN AANTAL en niet met de limiet, en de eigen
       `next`-link van de API negeren; zie punt 2 in het blok bovenaan. */
    offset += features.length;

    /* EEN BOVENGRENS TEGEN EEN EINDELOZE LUS: 400 bladen is bij deze
       bladgroottes ruim 10.000 panden in één bbox. Wordt hij geraakt, dan
       hoort dat te worden GEMELD en niet stil afgekapt. */
    if (bladen >= 400) {
      return {
        panden: binnen, bladen, gezien, dubbel, verwacht, gelezen: offset, afgekapt: true,
      };
    }
  }
  return {
    panden: binnen, bladen, gezien, dubbel, verwacht, gelezen: offset, afgekapt: false,
  };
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

  console.log('IBIS-grenzen ophalen...');
  const antwoord = await fetch(ibisUrl());
  if (!antwoord.ok) {
    console.error(`IBIS WFS gaf HTTP ${antwoord.status} — niets gedaan`);
    process.exit(1);
  }
  const ibis = await antwoord.json();
  const kenmerken = JSON.parse(readFileSync(KENMERKENPAD, 'utf8'));
  const bagPanden = existsSync(PANDENPAD) ? JSON.parse(readFileSync(PANDENPAD, 'utf8')) : null;
  const bagPerRin = new Map();
  for (const lijst of Object.values(bagPanden?.per_gemeente || {})) {
    for (const r of lijst) bagPerRin.set(String(r.rin), r);
  }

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

  const bestaand = (hervat && existsSync(DAKVLAKKENPAD))
    ? JSON.parse(readFileSync(DAKVLAKKENPAD, 'utf8')) : null;
  const uitslag = new Map();
  if (bestaand) {
    for (const lijst of Object.values(bestaand.per_gemeente || {})) {
      for (const rij of lijst) uitslag.set(String(rij.rin), rij);
    }
    console.log(`  HERVAT: ${uitslag.size} terreinen staan al in ${DAKVLAKKENPAD}`);
  }

  let teDoen = terreinen.filter((t) => !uitslag.has(t.rin));
  if (eenTerrein) teDoen = terreinen.filter((t) => t.rin === String(eenTerrein));
  if (max) teDoen = teDoen.slice(0, max);
  console.log(`  te doen: ${teDoen.length}`);

  const schrijfTussenstand = () => {
    const perGemeente = {};
    for (const rij of uitslag.values()) (perGemeente[rij.gemeentecode] ||= []).push(rij);
    for (const lijst of Object.values(perGemeente)) {
      lijst.sort((a, b) => String(a.rin).localeCompare(String(b.rin)));
    }
    const alle = [...uitslag.values()];
    const bestand = {
      _toelichting: 'Per bedrijventerrein het WERKELIJKE dakoppervlak uit de 3DBAG, naast het '
        + 'grondvlak en een ONDERGRENS voor PV-geschikt oppervlak. Zie de kop van '
        + 'scripts/seo/haal-dakvlakken.mjs voor wat die drie wel en niet zeggen.',
      bron: BRON,
      bron_url: API,
      grens_bron: 'IBIS Bedrijventerreinen, Interprovinciaal Overleg (WarmteAtlas WFS)',
      bron_datum: process.env.ROUTES_DATUM || new Date().toISOString().slice(0, 10),
      licentie: LICENTIE,
      credit: '3DBAG, TU Delft (CC BY 4.0) en IBIS Bedrijventerreinen, Interprovinciaal Overleg',
      toewijzing: 'een pand hoort bij het terrein waarin het zwaartepunt van zijn LoD0-grondvlak '
        + 'ligt; vlakken worden niet gesneden',
      drie_oppervlakken: {
        bag_pandoppervlakte: 'de voetafdruk uit data/bedrijventerreinen/panden.json — wat de '
          + 'terreinpagina `dakvlak_m2_plat` noemt, met de aanname van een plat dak erbij',
        werkelijk_dakoppervlak: 'dak_totaal_m2 = b3_opp_dak_plat + b3_opp_dak_schuin, uit de '
          + 'AHN-puntenwolk gemeten',
        pv_ondergrens: 'pv_ondergrens_m2 = het PLATTE dakdeel van panden zonder glasdak en zonder '
          + 'kas. GEEN potentieel: oriëntatie van schuine vlakken, dakopbouwen, schaduw en '
          + 'draagkracht staan in geen open bron en gaan er dus nog af.',
      },
      terreinen_totaal: alle.length,
      terreinen_met_panden: alle.filter((r) => r.panden > 0).length,
      /* ══ DE DEKKING VAN DEZE BRON IS RUIMTELIJK ONGELIJK, EN DAT IS GEMETEN ══
         DIT IS HET BELANGRIJKSTE VELD VAN DIT BESTAND. Wie `dak_totaal_m2`
         optelt zonder het te lezen, publiceert een landelijke som die een
         systematische ONDERSCHATTING is van onbekende grootte.

         De 3DBAG bevat alleen panden met een geslaagde 3D-reconstructie uit de
         AHN-puntenwolk. Hoeveel dat scheelt, verschilt per gebied — gemeten op
         8 december 2026, 3DBAG-uniek tegen `bag:pand` van PDOK op exact
         dezelfde bbox:

           233000,581000,233500,581500          BAG 442 · 3DBAG 438 ·  99 %
           Bedrijvenpark A37 (rin 120032)       BAG 365 · 3DBAG 141 ·  39 %
             zuidwestkwadrant                   BAG  75 · 3DBAG  63 ·  84 %
             zuidoostkwadrant                   BAG  90 · 3DBAG  63 ·  70 %
             noordwestkwadrant                  BAG  85 · 3DBAG   7 ·   8 %
             noordoostkwadrant                  BAG 121 · 3DBAG  11 ·   9 %

         HET IS GEEN BEVRAGINGSFOUT, en dat is apart nagetrokken. Het
         noordoostkwadrant is nog twee niveaus verder opgedeeld: vier subvakken
         leveren samen precies dezelfde 11 panden als het kwadrant in één keer.
         Ook de vier kwadranten samen leveren precies de 141 van de hele bbox.
         Opdelen haalt er dus niets bij — de panden zijn er in de bron niet.
         Een nieuw bedrijvenpark is grotendeels na de AHN-opname gebouwd, en dat
         is de waarschijnlijke verklaring; zij is hier niet bewezen.

         WAT DIT VELD BETEKENT VOOR PUBLICATIE. Per terrein is `dekking_bag`
         het eerlijke voorbehoud; een landelijke som van `dak_totaal_m2` hoort
         alleen te worden gepubliceerd MET de landelijke dekking erbij, en nooit
         als vervanging van de BAG-voetafdruk. De gepubliceerde analyse op
         /kennis/dakvlak-op-bedrijventerreinen rust daarom op de BAG en niet
         hierop. */
      dekking_bag: (() => {
        const metBag = alle.filter((r) => r.bag_panden > 0);
        if (!metBag.length) return null;
        const p = som(metBag.map((r) => r.panden));
        const b = som(metBag.map((r) => r.bag_panden));
        const per = metBag.map((r) => r.panden / r.bag_panden).sort((x, y) => x - y);
        return {
          terreinen_vergeleken: metBag.length,
          panden_3dbag: p,
          panden_bag: b,
          dekking_gewogen: Number((p / b).toFixed(4)),
          dekking_mediaan: Number(mediaan(per).toFixed(4)),
          dekking_p10: Number(per[Math.floor(per.length * 0.1)].toFixed(4)),
          dekking_p90: Number(per[Math.floor(per.length * 0.9)].toFixed(4)),
          terreinen_onder_90_procent: metBag.filter((r) => r.panden < r.bag_panden * 0.9).length,
          terreinen_onder_50_procent: metBag.filter((r) => r.panden < r.bag_panden * 0.5).length,
        };
      })(),
      terreinen_onder_de_bag: alle.filter(
        (r) => r.bag_panden > 0 && r.panden < r.bag_panden * 0.9
      ).length,
      terreinen_zonder_bagvergelijking: alle.filter((r) => r.bag_panden === null).length,
      panden_totaal: som(alle.map((r) => r.panden)),
      dak_totaal_m2: som(alle.map((r) => r.dak_totaal_m2)),
      dak_schuin_m2: som(alle.map((r) => r.dak_schuin_m2)),
      pv_ondergrens_m2: som(alle.map((r) => r.pv_ondergrens_m2)),
      panden_met_glasdak: som(alle.map((r) => r.panden_met_glasdak)),
      panden_kas_warenhuis: som(alle.map((r) => r.panden_kas_warenhuis)),
      panden_zwakke_puntenwolk: som(alle.map((r) => r.panden_zwakke_puntenwolk)),
      afgekapt: alle.filter((r) => r.afgekapt).map((r) => r.rin),
      per_gemeente: perGemeente,
    };
    writeFileSync(DAKVLAKKENPAD, `${JSON.stringify(bestand, null, 2)}\n`);
    return bestand;
  };

  let gedaan = 0;
  let fouten = 0;
  const t0 = Date.now();

  for (let i = 0; i < teDoen.length; i += GELIJKTIJDIG) {
    const groep = teDoen.slice(i, i + GELIJKTIJDIG);
    const uit = await Promise.all(groep.map(async (t) => {
      try {
        const {
          panden, bladen, gezien, dubbel, verwacht, gelezen, afgekapt,
        } = await dakvlakkenVoorTerrein(t);
        const bag = bagPerRin.get(t.rin);
        const telling = telDakvlakken(panden);
        return {
          rin: t.rin,
          gemeentecode: t.gemeentecode,
          naam: t.naam,
          jaar: t.jaar,
          bladen,
          in_bbox: gezien,
          /* WAT DE API ZELF ALS OMVANG OPGAF, naast wat er werkelijk is
             binnengehaald en hoeveel features een herhaling waren.
             `api_verwacht` is GEEN pandentelling — hij is ongeveer het dubbele
             — en staat hier alleen zodat die verhouding naspeurbaar blijft.
             Volledigheid wordt verderop aan de BAG getoetst en niet hieraan. */
          api_verwacht: verwacht,
          api_gelezen: gelezen,
          api_dubbel: dubbel,
          afgekapt,
          ...telling,
          /* DE VERIFICATIE TEGEN DE BAG, per terrein. Twee onafhankelijke
             bronnen over dezelfde panden: verschilt het aantal, dan is dat een
             gemeten uitkomst (de 3DBAG kent alleen panden met een bruikbare
             puntenwolk) en geen fout om weg te poetsen. */
          bag_panden: bag ? bag.panden : null,
          bag_grondvlak_m2: bag ? bag.grondvlak_m2 : null,
          verschil_panden: bag ? telling.panden - bag.panden : null,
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
      const s = Math.max(Math.round((Date.now() - t0) / 1000), 1);
      console.log(`  ${gedaan}/${teDoen.length} · ${s} s · ${(gedaan / s).toFixed(2)}/s · `
        + `${fouten} fout(en)${schrijf ? ' · tussenstand geschreven' : ''}`);
      if (schrijf) schrijfTussenstand();
    }
  }

  const bestand = schrijf ? schrijfTussenstand() : null;
  const alle = [...uitslag.values()];
  const getal = (v) => new Intl.NumberFormat('nl-NL').format(v);
  console.log('='.repeat(92));
  console.log(`  terreinen                ${alle.length}`);
  console.log(`  panden (3DBAG)           ${getal(som(alle.map((r) => r.panden)))}`);
  console.log(`  grondvlak                ${getal(Math.round(som(alle.map((r) => r.opp_grond_m2)) / 10000))} ha`);
  console.log(`  dak plat                 ${getal(Math.round(som(alle.map((r) => r.dak_plat_m2)) / 10000))} ha`);
  console.log(`  dak schuin               ${getal(Math.round(som(alle.map((r) => r.dak_schuin_m2)) / 10000))} ha`);
  console.log(`  dak totaal               ${getal(Math.round(som(alle.map((r) => r.dak_totaal_m2)) / 10000))} ha`);
  console.log(`  PV-ondergrens            ${getal(Math.round(som(alle.map((r) => r.pv_ondergrens_m2)) / 10000))} ha`);
  console.log(`  glasdak / kas            ${som(alle.map((r) => r.panden_met_glasdak))} / ${som(alle.map((r) => r.panden_kas_warenhuis))} panden`);
  console.log(`  zwakke puntenwolk        ${som(alle.map((r) => r.panden_zwakke_puntenwolk))} panden`);
  console.log(`  fouten                   ${fouten}`);
  if (eenTerrein) console.log(JSON.stringify(alle.find((r) => r.rin === String(eenTerrein)), null, 2));
  console.log(bestand ? `\n  GESCHREVEN: ${DAKVLAKKENPAD}` : `\n  DROOGLOOP — niets geschreven: ${DAKVLAKKENPAD}`);
}
