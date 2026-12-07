/* ============================================================================
   PSEO — KALIBRATIE VAN DE OVERLAPDREMPEL
   ----------------------------------------------------------------------------
   Draaien:  node scripts/seo/pseo/kalibratie.mjs

   Dit script bedenkt geen drempel. Het meet er twee dingen voor:

   1 · REPRODUCEERT `overlap.mjs` HET CIJFER VAN POORT 11? Als de shingles hier
       anders worden gemaakt dan in `scripts/seo/audit.mjs`, dan staan er twee
       cijfers voor hetzelfde begrip in de repository en weet niemand welke de
       release tegenhoudt. Deze stap rekent de hoogste jaccard na over dezelfde
       verzameling (de INDEX-routes uit data/seo/routes.json, paren met minstens
       veertig shingles aan beide kanten) en legt het verschil naast poort 11.

   2 · WAAR LIGT DE BAND VAN DE WEERLEGDE AS? De 337 gemeentepagina's zijn de
       pagina's waarvan gemeten is dat zij samen 29 klikken opleverden. Per
       pagina wordt de HOOGSTE jaccard EN de HOOGSTE dekking met een andere
       gemeentepagina bepaald; de verdeling daarvan is de band waarbinnen een
       pagina aantoonbaar niets opbrengt. `PILOTDREMPEL` in overlap.mjs hoort
       daar aantoonbaar onder te liggen.

   3 · STAAT ELKE OPGESLAGEN BANDWAARDE NAAST ZIJN EIGEN METING? Stap 5 legt
       alle ZES bandwaarden van `PILOTDREMPEL` naast het getal dat hier zojuist
       is gemeten en noemt elke afwijking bij naam. Eerst werden er vijf
       nagerekend; `weerlegde_as_min_dekking` ontbrak en was dus vrij te
       verzinnen zonder dat iets rood werd.

   Het kost geen netwerk. Het leest 448 bestanden van schijf.
   ========================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

import {
  WORTEL, bestaandePaginas, classificatie, corpusShingles,
  shinglesVanHtml, shingles, jaccard, dekking, kernsignaal,
  POORT11, PILOTDREMPEL, KERNSIGNAAL_DREMPEL, KERNSIGNAAL_SHINGLELENGTE,
} from './overlap.mjs';

const ROUTESPAD = join(WORTEL, 'data', 'seo', 'routes.json');

function percentiel(gesorteerd, p) {
  if (!gesorteerd.length) return 0;
  const i = Math.min(gesorteerd.length - 1, Math.max(0, Math.round((gesorteerd.length - 1) * p)));
  return gesorteerd[i];
}

function mediaan(getallen) {
  const g = [...getallen].sort((a, b) => a - b);
  return percentiel(g, 0.5);
}

/* ---------------------------------------------------- 1 · poort 11 nameten */

function pariteitMetPoort11() {
  const reg = JSON.parse(readFileSync(ROUTESPAD, 'utf8'));
  const index = reg.routes.filter((r) => r.staat === 'INDEX');
  const sets = new Map();
  for (const r of index) {
    const pad = join(WORTEL, r.route === '' || r.route === 'index' ? 'index.html' : `${r.route}.html`);
    if (!existsSync(pad)) continue;
    sets.set(r.route, shinglesVanHtml(readFileSync(pad, 'utf8')));
  }
  const lijst = [...sets.entries()];
  let paren = 0;
  let hoogsteJ = 0;
  let paarJ = '';
  let hoogsteD = 0;
  for (let i = 0; i < lijst.length; i++) {
    for (let j = i + 1; j < lijst.length; j++) {
      const [ra, sa] = lijst[i];
      const [rb, sb] = lijst[j];
      if (sa.size < 40 || sb.size < 40) continue;
      paren += 1;
      const jc = jaccard(sa, sb);
      const dk = dekking(sa, sb);
      if (jc > hoogsteJ) { hoogsteJ = jc; paarJ = `${ra} ↔ ${rb}`; }
      if (dk > hoogsteD) hoogsteD = dk;
    }
  }
  return { routes: sets.size, paren, hoogsteJ, paarJ, hoogsteD };
}

/* ------------------------------------------- 2 · de band van de weerlegde as */

/**
 * Per pagina in de groep de HOOGSTE overlap met een andere pagina in dezelfde
 * groep, op BEIDE maten.
 *
 * De dekkingsmaat stond hier eerst niet in, en daardoor was
 * `PILOTDREMPEL.weerlegde_as_min_dekking` het enige opgeslagen bandgetal zonder
 * grendel: je kon het vrij verzinnen zonder dat deze kalibratie of enige toets
 * rood werd. Zes bandwaarden en vijf grendels is vijf grendels.
 */
function bandVoor(groep) {
  const alle = corpusShingles();
  const hoogsten = [];
  const hoogstenDekking = [];
  let hoogstePaar = '';
  let hoogsteWaarde = 0;
  for (const a of groep) {
    const sa = alle.get(a.url);
    if (!sa || sa.size < 40) continue;
    let h = 0;
    let hd = 0;
    for (const b of groep) {
      if (b.url === a.url) continue;
      const sb = alle.get(b.url);
      if (!sb || sb.size < 40) continue;
      const jc = jaccard(sa, sb);
      const dk = dekking(sa, sb);
      if (jc > h) h = jc;
      if (dk > hd) hd = dk;
      if (jc > hoogsteWaarde) { hoogsteWaarde = jc; hoogstePaar = `${a.url} ↔ ${b.url}`; }
    }
    hoogsten.push(h);
    hoogstenDekking.push(hd);
  }
  const g = hoogsten.sort((x, y) => x - y);
  const d = hoogstenDekking.sort((x, y) => x - y);
  return {
    paginas: g.length,
    min: g[0] || 0,
    p05: percentiel(g, 0.05),
    p25: percentiel(g, 0.25),
    mediaan: mediaan(g),
    p75: percentiel(g, 0.75),
    p95: percentiel(g, 0.95),
    max: g[g.length - 1] || 0,
    min_dekking: d[0] || 0,
    max_dekking: d[d.length - 1] || 0,
    hoogstePaar,
  };
}

function bandVanDeWeerlegdeAs() {
  return bandVoor(bestaandePaginas().filter((p) => p.paginatype === 'gemeente'));
}

/**
 * Dezelfde maat, maar over de pagina's met een EIGEN onderwerp: alles behalve
 * gemeente, regio en de zestien doorverwijsstubs. Dit is wat pagina's op deze
 * site halen die legitiem van elkaar verschillen, en dus de bovengrens waar een
 * nieuwe pagina onder hoort te blijven.
 */
function bandVanEigenOnderwerp() {
  return bandVoor(bestaandePaginas().filter(
    (p) => !['gemeente', 'regio'].includes(p.paginatype) && !p.doorverwijzing_naar
  ));
}

/**
 * Dezelfde groep, maar GESPLITST in de pagina's die een eigen onderwerp hebben
 * en de ene sjabloonfamilie die deze site heeft: de zestien projectpagina's.
 *
 * Deze splitsing is de hele grond onder PILOTDREMPEL, dus hij hoort gemeten en
 * niet aangenomen. Als er ooit een tweede sjabloonfamilie bijkomt, valt die
 * hier op: dan staan er pagina's van een ander type boven de grens.
 */
function bandGesplitst() {
  const groep = bestaandePaginas().filter(
    (p) => !['gemeente', 'regio'].includes(p.paginatype) && !p.doorverwijzing_naar
  );
  const alle = corpusShingles();
  const rijen = [];
  for (const a of groep) {
    const sa = alle.get(a.url);
    if (!sa || sa.size < 40) continue;
    let hj = 0;
    let hd = 0;
    for (const b of groep) {
      if (b.url === a.url) continue;
      const sb = alle.get(b.url);
      if (!sb || sb.size < 40) continue;
      hj = Math.max(hj, jaccard(sa, sb));
      hd = Math.max(hd, dekking(sa, sb));
    }
    rijen.push({ url: a.url, type: a.paginatype, j: hj, d: hd });
  }
  const sjabloon = rijen.filter((r) => r.type === 'project');
  const eigen = rijen.filter((r) => r.type !== 'project');
  const max = (l, v) => (l.length ? Math.max(...l.map((x) => x[v])) : 0);
  const min = (l, v) => (l.length ? Math.min(...l.map((x) => x[v])) : 0);
  return {
    eigen_aantal: eigen.length,
    sjabloon_aantal: sjabloon.length,
    eigen_max_j: max(eigen, 'j'),
    eigen_max_d: max(eigen, 'd'),
    sjabloon_min_j: min(sjabloon, 'j'),
    sjabloon_min_d: min(sjabloon, 'd'),
    /* Welke pagina's zitten boven de grens die overlap.mjs vasthoudt, en zijn
       dat precies de projectpagina's? */
    boven_grens: rijen.filter((r) => r.j > PILOTDREMPEL.jaccard),
  };
}

/* ------------------------------------ 3 · de drempel voor het kernsignaal */

/**
 * Twee verdelingen naast elkaar:
 *
 *   EIGEN ONDERWERP   alle paren bestaande pagina's die NIET van het
 *                     paginatype gemeente of regio zijn. Dat zijn pagina's
 *                     waarvan de repository zelf vindt dat zij elk een eigen
 *                     onderwerp hebben: zestien sectoren, zeventien
 *                     kennispagina's, negen oplossingen, tien toepassingen.
 *                     De HOOGSTE waarde hier is de bovengrens van
 *                     'legitiem verschillend'.
 *
 *   ZELFDE ONDERWERP  alle paren gemeentepagina's. Poort 18 van audit.mjs
 *                     meldt daar een titelskelet-groep van 339 op 431: dat is
 *                     één onderwerp in 337 jassen. De LAAGSTE waarde hier is de
 *                     ondergrens van 'dit is hetzelfde'.
 *
 * `KERNSIGNAAL_DREMPEL` hoort tussen die twee te liggen. Ligt hij erboven, dan
 * glipt de geografische as erdoor; ligt hij eronder, dan weigert de poort
 * pagina's die legitiem van elkaar verschillen.
 */
function kernsignaalBanden() {
  const alle = bestaandePaginas();
  const sets = new Map();
  for (const p of alle) sets.set(p.url, shingles(kernsignaal(p), KERNSIGNAAL_SHINGLELENGTE));

  /* DE ZESTIEN DOORVERWIJSSTUBS VALLEN UIT DEZE KALIBRATIE. Zij zijn per
     definitie een kopie van hun bestemming — gemeten: /netcongestie-oplossen
     en /oplossing-netcongestie hebben een kernsignaal-jaccard van 1,0000, dus
     een identieke titel, h1 en beschrijving. Ze staan noindex en poort 12 van
     audit.mjs laat ze daarom ook buiten de titeluniciteit (431 unieke titels op
     431 INDEX-pagina's). Wie ze in deze kalibratie laat staan, meet de
     bovengrens van 'legitiem verschillend' op 1,0 en heeft daarna geen drempel
     meer. Zij blijven wel in het CORPUS waartegen een kandidaat wordt gemeten:
     een kandidaat die op een stub lijkt, hoort geweigerd te worden. */
  const eigen = alle.filter((p) => !['gemeente', 'regio'].includes(p.paginatype)
    && !p.doorverwijzing_naar);
  const zelfde = alle.filter((p) => p.paginatype === 'gemeente');

  /* De MAX per pagina en niet de verdeling over alle paren: een kandidaat wordt
     tegen het hele corpus gezet en de poort kijkt naar de HOOGSTE treffer. Dan
     is de juiste vergelijking wat een bestaande pagina haalt tegen haar naaste
     buur, niet wat zij haalt tegen een willekeurige andere pagina. */
  function verdeling(groep) {
    const maxima = [];
    for (const a of groep) {
      const sa = sets.get(a.url);
      if (!sa?.size) continue;
      let h = { j: 0, paar: '' };
      for (const b of groep) {
        if (b.url === a.url) continue;
        const sb = sets.get(b.url);
        if (!sb?.size) continue;
        const jc = jaccard(sa, sb);
        if (jc > h.j) h = { j: jc, paar: `${a.url} ↔ ${b.url}` };
      }
      maxima.push(h);
    }
    maxima.sort((x, y) => x.j - y.j);
    const op = (p) => maxima[Math.min(maxima.length - 1, Math.floor(maxima.length * p))]
      || { j: 0, paar: '' };
    return {
      paginas: maxima.length,
      min: maxima[0] || { j: 0, paar: '' },
      mediaan: op(0.5),
      p95: op(0.95),
      max: maxima[maxima.length - 1] || { j: 0, paar: '' },
    };
  }

  return { eigen: verdeling(eigen), zelfde: verdeling(zelfde), eigenAantal: eigen.length, zelfdeAantal: zelfde.length };
}

/* ------------------------------------------------------------------- hoofd */

const p11 = pariteitMetPoort11();
const band = bandVanDeWeerlegdeAs();
const cl = classificatie();

console.log('PSEO — KALIBRATIE VAN DE OVERLAPDREMPEL');
console.log('='.repeat(78));
console.log(`corpus: ${bestaandePaginas().length} pagina's uit de classificatie `
  + `(${cl.samenvatting.aantal_paginas} geteld in de samenvatting)`);
console.log('');
console.log('1 · PARITEIT MET POORT 11 VAN scripts/seo/audit.mjs');
console.log(`   hier       ${p11.routes} INDEX-routes · ${p11.paren} paren · hoogste jaccard `
  + `${p11.hoogsteJ.toFixed(4)} · hoogste dekking ${(p11.hoogsteD * 100).toFixed(1)}%`);
console.log(`   poort 11   ${POORT11.gemeten_paren} paren · hoogste jaccard `
  + `${POORT11.gemeten_hoogste_jaccard} · hoogste dekking `
  + `${(POORT11.gemeten_hoogste_dekking * 100).toFixed(1)}%`);
console.log(`   hoogste paar hier: ${p11.paarJ}`);
const parenGelijk = p11.paren === POORT11.gemeten_paren;
const jGelijk = Math.abs(p11.hoogsteJ - POORT11.gemeten_hoogste_jaccard) < 0.0001;
console.log(`   PARITEIT = ${parenGelijk && jGelijk ? 'PASS' : 'FAIL'}`
  + `${parenGelijk ? '' : ' (ander aantal paren)'}${jGelijk ? '' : ' (andere hoogste jaccard)'}`);
console.log('');
const eigenBand = bandVanEigenOnderwerp();
console.log('2 · DE TWEE BANDEN VAN DE INHOUDSOVERLAP (vijfwoordreeksen over <main>)');
console.log(`   per pagina de HOOGSTE jaccard met een andere pagina in dezelfde groep`);
console.log(`   WEERLEGDE AS   ${band.paginas} gemeentepagina's · min ${band.min.toFixed(4)} · `
  + `p05 ${band.p05.toFixed(4)} · mediaan ${band.mediaan.toFixed(4)} · max ${band.max.toFixed(4)}`);
console.log(`                  dekking: laagste ${band.min_dekking.toFixed(4)} · `
  + `hoogste ${band.max_dekking.toFixed(4)}`);
console.log(`   EIGEN ONDERWERP ${eigenBand.paginas} pagina's · min ${eigenBand.min.toFixed(4)} · `
  + `mediaan ${eigenBand.mediaan.toFixed(4)} · p95 ${eigenBand.p95.toFixed(4)} · `
  + `max ${eigenBand.max.toFixed(4)}`);
console.log(`     hoogste paar: ${eigenBand.hoogstePaar}`);
console.log(`   de band tussen beide: [${eigenBand.p95.toFixed(4)} … ${band.min.toFixed(4)}] · `
  + `midden ${((eigenBand.p95 + band.min) / 2).toFixed(4)}`);
console.log('');
const ks = kernsignaalBanden();
console.log('3 · DE DREMPEL VOOR HET KERNSIGNAAL (titel · h1 · beschrijving · intentie)');
console.log(`   per pagina de HOOGSTE jaccard met een andere pagina in dezelfde groep`);
console.log(`   EIGEN ONDERWERP  ${ks.eigenAantal} pagina's (zonder de doorverwijsstubs) · `
  + `min ${ks.eigen.min.j.toFixed(4)} · mediaan ${ks.eigen.mediaan.j.toFixed(4)} · `
  + `p95 ${ks.eigen.p95.j.toFixed(4)} · max ${ks.eigen.max.j.toFixed(4)}`);
console.log(`     hoogste paar: ${ks.eigen.max.paar}`);
console.log(`   ZELFDE ONDERWERP ${ks.zelfdeAantal} gemeentepagina's · `
  + `min ${ks.zelfde.min.j.toFixed(4)} · mediaan ${ks.zelfde.mediaan.j.toFixed(4)} · `
  + `max ${ks.zelfde.max.j.toFixed(4)}`);
console.log(`     laagste paar: ${ks.zelfde.min.paar}`);
const ksGoed = KERNSIGNAAL_DREMPEL > ks.eigen.p95.j && KERNSIGNAAL_DREMPEL < ks.zelfde.min.j;
console.log(`   drempel ${KERNSIGNAAL_DREMPEL} ligt ${ksGoed ? 'TUSSEN' : 'NIET tussen'} `
  + `p95 van eigen onderwerp (${ks.eigen.p95.j.toFixed(4)}) en het laagste paar van `
  + `zelfde onderwerp (${ks.zelfde.min.j.toFixed(4)})`);
console.log(`   KERNSIGNAALDREMPEL = ${ksGoed ? 'PASS' : 'FAIL — kies een drempel in die band'}`);
console.log('');
const gs = bandGesplitst();
console.log('4 · DE LEGE BAND TUSSEN EIGEN ONDERWERP EN SJABLOONFAMILIE');
console.log(`   EIGEN ONDERWERP     ${gs.eigen_aantal} pagina's · hoogste jaccard `
  + `${gs.eigen_max_j.toFixed(4)} · hoogste dekking ${gs.eigen_max_d.toFixed(4)}`);
console.log(`   SJABLOONFAMILIE     ${gs.sjabloon_aantal} projectpagina's · laagste jaccard `
  + `${gs.sjabloon_min_j.toFixed(4)} · laagste dekking ${gs.sjabloon_min_d.toFixed(4)}`);
console.log(`   lege band jaccard   [${gs.eigen_max_j.toFixed(4)} … ${gs.sjabloon_min_j.toFixed(4)}] `
  + `· midden ${((gs.eigen_max_j + gs.sjabloon_min_j) / 2).toFixed(4)}`);
console.log(`   lege band dekking   [${gs.eigen_max_d.toFixed(4)} … ${gs.sjabloon_min_d.toFixed(4)}] `
  + `· midden ${((gs.eigen_max_d + gs.sjabloon_min_d) / 2).toFixed(4)}`);
const alleenProject = gs.boven_grens.every((r) => r.type === 'project')
  && gs.boven_grens.length === gs.sjabloon_aantal;
console.log(`   boven de grens ${PILOTDREMPEL.jaccard}: ${gs.boven_grens.length} pagina's, `
  + `typen ${[...new Set(gs.boven_grens.map((r) => r.type))].join(', ') || 'geen'}`);
console.log(`   SCHEIDING ZUIVER = ${alleenProject ? 'PASS' : 'FAIL — er staat een ander paginatype boven de grens'}`);
console.log('');
console.log('5 · WAT overlap.mjs NU VASTHOUDT');
console.log(`   eigen_onderwerp_max_jaccard ${PILOTDREMPEL.eigen_onderwerp_max_jaccard}  (gemeten ${gs.eigen_max_j.toFixed(4)})`);
console.log(`   sjabloonfamilie_min_jaccard ${PILOTDREMPEL.sjabloonfamilie_min_jaccard}  (gemeten ${gs.sjabloon_min_j.toFixed(4)})`);
console.log(`   weerlegde_as_min_jaccard    ${PILOTDREMPEL.weerlegde_as_min_jaccard}  (gemeten ${band.min.toFixed(4)})`);
console.log(`   eigen_onderwerp_max_dekking ${PILOTDREMPEL.eigen_onderwerp_max_dekking}  (gemeten ${gs.eigen_max_d.toFixed(4)})`);
console.log(`   sjabloonfamilie_min_dekking ${PILOTDREMPEL.sjabloonfamilie_min_dekking}  (gemeten ${gs.sjabloon_min_d.toFixed(4)})`);
console.log(`   weerlegde_as_min_dekking    ${PILOTDREMPEL.weerlegde_as_min_dekking}  (gemeten ${band.min_dekking.toFixed(4)})`);
console.log(`   jaccard                     ${PILOTDREMPEL.jaccard}  = midden van de lege band`);
console.log(`   dekking                     ${PILOTDREMPEL.dekking}  = midden van de lege dekkingsband `
  + `(poort 11 houdt ${POORT11.dekking} aan voor pagina's die al bestaan)`);
/* ALLE ZES BANDWAARDEN, niet vijf. Elk getal dat in PILOTDREMPEL staat hoort
   hier naast zijn meting te liggen; een opgeslagen getal zonder grendel is geen
   meting maar een bewering. */
const bandparen = [
  ['eigen_onderwerp_max_jaccard', PILOTDREMPEL.eigen_onderwerp_max_jaccard, gs.eigen_max_j],
  ['sjabloonfamilie_min_jaccard', PILOTDREMPEL.sjabloonfamilie_min_jaccard, gs.sjabloon_min_j],
  ['weerlegde_as_min_jaccard', PILOTDREMPEL.weerlegde_as_min_jaccard, band.min],
  ['eigen_onderwerp_max_dekking', PILOTDREMPEL.eigen_onderwerp_max_dekking, gs.eigen_max_d],
  ['sjabloonfamilie_min_dekking', PILOTDREMPEL.sjabloonfamilie_min_dekking, gs.sjabloon_min_d],
  ['weerlegde_as_min_dekking', PILOTDREMPEL.weerlegde_as_min_dekking, band.min_dekking],
];
const afwijkend = bandparen.filter(([, opgeslagen, gemeten]) => Math.abs(opgeslagen - gemeten) >= 0.001);
for (const [naam, opgeslagen, gemeten] of afwijkend) {
  console.log(`   AFWIJKING ${naam}: opgeslagen ${opgeslagen}, gemeten ${gemeten.toFixed(4)}`);
}
const bandKlopt = afwijkend.length === 0 && alleenProject;
console.log(`   ${bandparen.length} bandwaarden nagerekend, ${afwijkend.length} afwijkend`);
console.log(`   BAND VASTGELEGD = ${bandKlopt ? 'PASS' : 'FAIL — werk overlap.mjs bij met de gemeten band'}`);
console.log('');
const alles = parenGelijk && jGelijk && bandKlopt && ksGoed;
console.log(`EINDOORDEEL KALIBRATIE = ${alles ? 'PASS' : 'FAIL'}`);
process.exit(alles ? 0 : 1);
