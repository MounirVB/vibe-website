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

   DE GEVRAAGDE PAGINAGRENS IS 50, en meer vragen helpt niet: met `limit=100`
   en met `limit=1000` gaf de API beide 50 features. Wat zij WERKELIJK per blad
   teruggeeft wisselt (50, 25, 13, 7 of 0); zie het blok hieronder. Eén blad van
   50 kostte 382.278 B, dus ongeveer 7.646 B per pand — dat is de grond onder de
   kostenschatting in de uitvoeringslijst, en het is één meting en geen wet.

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
/* GEMETEN HARDE GRENS: met limit=100 en met limit=1000 geeft de API 50. */
export const BLADGROOTTE = 50;
export const TUSSENSTAND_ELKE = 50;
/* DRIE EN NIET VIER. Deze API levert 7.646 B per pand — ruim het dubbele van
   de BAG — en zij is een publieke dienst van de TU Delft. Drie gelijktijdige
   verzoeken is sneller dan één en blijft bescheiden. */
export const GELIJKTIJDIG = 3;
export const BRON = '3DBAG (TU Delft)';
export const LICENTIE = 'CC BY 4.0';

/* ══ DEZE API IS WISSELVALLIG, EN DAT IS DE ENIGE ECHTE MEETVAL ═════════════
   IK HEB HIER EERST DRIE VALLEN OPGESCHREVEN DIE GEEN VAN DRIE BESTONDEN, en
   die vergissing hoort hier te staan omdat zij leerzamer is dan de conclusie.

   Wat ik meende te meten, elk op ÉÉN poging:
     1 "een decimale bbox geeft nul features"
     2 "de paginagrootte is 50 en daarna 25"
     3 "een geëncodeerde komma geeft nul features"

   Wat er werkelijk aan de hand is, gemeten met zes pogingen per variant en met
   dezelfde URL op verschillende momenten:

     dezelfde URL, drie momenten   50 features · 0 features · 25 features
     geheel / decimaal / %2C       zes pogingen elk: 0 0 0 0 0 0 (alle drie)
     een halfuur later, geheel     25 features
     een ander vierkant            7 van 14, en Amsterdam 25 van 5.531

   Elke respons geeft HTTP 200, een plausibele `numberMatched` en soms een LEGE
   featurelijst. De bbox-notatie en de encodering doen er niets toe; de server
   kort in of geeft niets terug, op zijn eigen moment. Mijn drie "vallen" waren
   dus één verschijnsel, drie keer op één poging gemeten — precies de fout die
   deze repository elders bestrijdt.

   WAT DAT BETEKENT VOOR DEZE LAAG, en het is de hele reden dat zij zo is
   gebouwd:

     · EEN LEEG BLAD IS GEEN EINDE. De lus herhaalt het tot `LEEG_HERHAAL` keer
       met een pauze ertussen, en stopt pas als `offset >= numberMatched` of
       als een leeg blad zich blijft herhalen.
     · HET AANTAL PER BLAD IS NIET VAST. De lus schuift op met het WERKELIJK
       ontvangen aantal en nooit met de gevraagde limiet.
     · ONVOLLEDIG IS EEN EIGEN UITKOMST. Komt de lus niet aan `numberMatched`,
       dan draagt de rij `volledig: false` met beide getallen erin. Een som over
       een halve bbox is geen som; hij hoort als onvolledig te worden gelezen.
     · DE BAG-TELLING REIST MEE als tweede, onafhankelijke bron over dezelfde
       panden (`bag_panden`, `verschil_panden`). Zonder die vergelijking is een
       stille nul van deze API niet van een terrein zonder panden te
       onderscheiden.

   De bbox wordt nog wel naar BUITEN afgerond naar hele meters. Niet omdat
   decimalen een probleem zijn — dat is weerlegd — maar omdat een hele bbox
   leesbaar is in een logregel en niets afsnijdt. */
export function heleBbox(bbox) {
  return [Math.floor(bbox[0]), Math.floor(bbox[1]), Math.ceil(bbox[2]), Math.ceil(bbox[3])];
}

export function apiUrl(bbox, { offset = 0, limit = BLADGROOTTE } = {}) {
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
   als einde leest. Drie, omdat de lege respons in de meting niet aanhield:
   dezelfde URL gaf even later weer features. */
export const LEEG_HERHAAL = 3;

export async function dakvlakkenVoorTerrein(terrein) {
  const binnen = [];
  let offset = 0;
  let bladen = 0;
  let gezien = 0;
  let verwacht = null;
  let legeOpRij = 0;

  for (;;) {
    const blad = await haalBlad(apiUrl(terrein.bbox, { offset }));
    const features = blad.features || [];
    bladen += 1;
    if (Number.isFinite(blad.numberMatched)) verwacht = blad.numberMatched;

    if (!features.length) {
      /* EEN LEEG BLAD IS GEEN EINDE; zie het blok over de wisselvalligheid. */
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
      gezien += 1;
      if (!inVlak(g.punt, terrein.vlakken)) continue;
      binnen.push(g);
    }

    offset += features.length;
    if (verwacht !== null && offset >= verwacht) break;

    /* EEN BOVENGRENS TEGEN EEN EINDELOZE LUS: 400 bladen is bij deze
       bladgroottes ruim 10.000 panden in één bbox. Wordt hij geraakt, dan
       hoort dat te worden GEMELD en niet stil afgekapt. */
    if (bladen >= 400) {
      return { panden: binnen, bladen, gezien, verwacht, gelezen: offset, afgekapt: true };
    }
  }
  return { panden: binnen, bladen, gezien, verwacht, gelezen: offset, afgekapt: false };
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
      terreinen_onvolledig: alle.filter((r) => r.volledig === false).length,
      onvolledig_waarom: 'de 3DBAG-API geeft op dezelfde bevraging soms een lege featurelijst met '
        + 'HTTP 200; een terrein waarvan de paginering niet aan numberMatched kwam, draagt '
        + '`volledig: false` met beide getallen erin. Draai het script opnieuw met --hervat nadat '
        + 'die rijen zijn verwijderd om ze opnieuw te proberen.',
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
          panden, bladen, gezien, verwacht, gelezen, afgekapt,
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
             binnengehaald. Lopen die twee uiteen, dan is de paginering niet
             afgelopen en is de som een ONDERSCHATTING; `volledig` zegt dat met
             zoveel woorden in plaats van het weg te rekenen. */
          api_verwacht: verwacht,
          api_gelezen: gelezen,
          volledig: verwacht === null ? null : gelezen >= verwacht,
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
