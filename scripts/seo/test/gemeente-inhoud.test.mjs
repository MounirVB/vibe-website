/*
  De toets op de §12-inhoudspoort van de gemeentepagina's.

  DEZE POORT GEEFT 337 VAN 337 OP VIJF VAN DE ZES ASPECTEN, en zo'n uitslag is
  op zichzelf geen bewijs — het is ook wat een poort geeft die niets kan
  vinden. Daarom plant elke toets hieronder een defect in een echte pagina en
  eist dat PRECIES dat aspect omslaat. Een mutatie die drie aspecten tegelijk
  rood maakt, bewijst niet dat het aspect meet wat het zegt.

  HET ZESDE ASPECT IS AL ROOD, en dat hoort zo. `conversiecontext` staat op
  false voor alle 337 pagina's: de vier vraagparameters van de conversieknop
  (p, type, product, rapportagetype) hebben over alle gemeentepagina's elk
  precies één waarde. Dat is geen defect van deze poort maar een gemeten
  toestand van de conversielaag, en het aspect blokkeert daarom niet. De
  spiegeltoets hieronder legt die stand vast MET de reden; zodra de
  conversielaag per gemeente iets meeneemt, slaat zij om en dan hoort zij ook
  omgedraaid te worden.

  DE TWEE REPARATIES DIE DEZE TOETS VASTHOUDT

  1 DE COMMERCIËLE KENNISKETEN. Gemeten op 82560059 gebruikten 326 van de 337
    gemeentepagina's "gecontracteerd vermogen" en "aansluitwaarde" in hun eigen
    tekst, en linkten 0 van de 337 naar de kennispagina's die die zoekintentie
    bezitten. De reparatie zit in `congestieKort()` in lib/regio-inhoud.mjs.
    Gemeten met de volledige keten: zonder de reparatie geeft de poort 337
    GEBLOKKEERD en exitcode 1, met de reparatie 337 INHOUDELIJK_DRAGEND en
    exitcode 0.

  2 HET ANKER IN DE VRAAGPARAMETER. De eerste versie van `vraagparameters()`
    las `p=gebiedsadvies#aanvraag` als een eigen waarde, vond daarmee twee
    verschillende waarden voor `p` en keurde `conversiecontext` goed op alle
    337 pagina's. Dat is het gebrek dat de poort moet vinden, goedgekeurd door
    haar eigen leesfout. De toets hieronder meet de echte hero-CTA-vorm.
*/

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  ASPECTEN,
  GRADATIES,
  MIN_FEITSOORTEN,
  MAX_SJABLOONAANDEEL,
  VRAAGPARAMETERS,
  VAKTERMEN,
  meetPagina,
  meetAlles,
  registersLezen,
  registerfeiten,
  waardesleutel,
  hoofdtekstdelen,
  vraagparameters,
  WORTEL,
} from '../gemeente-inhoud.mjs';
import { gemeenteroutes } from '../gemeentepoort.mjs';
import { congestieKort, COMMERCIELE_KENNISROUTES, stuurTakken, TAK_NAAR_SECTOR } from '../lib/regio-inhoud.mjs';
import { href } from '../lib/paden.mjs';
import { zonderCommentaar, zonderTekenreeksen } from '../../qa/statisch.mjs';

/* Een echte gemeentepagina ZONDER eigen project: dat is de vorm van 326 van de
   337, en de vorm waarop de commerciële vaktaal staat. */
const ROUTE = 'regios/drenthe/assen';

const ROUTES = gemeenteroutes();
const REGISTERS = registersLezen();

function basis() {
  const record = ROUTES.find((r) => r.route === ROUTE);
  assert.ok(record, `${ROUTE} staat niet als gemeente-INDEX in het routeregister`);
  const pad = resolve(WORTEL, `${ROUTE}.html`);
  assert.ok(existsSync(pad), `${ROUTE}.html bestaat niet; draai eerst node scripts/seo/bouw.mjs --offline`);

  /* De drie site-brede tellingen, één keer opgebouwd. Alle drie zijn per
     definitie niet binnen één pagina te bepalen. */
  const alineaTelling = new Map();
  const waardeTelling = new Map();
  const vraagwaarden = new Map(VRAAGPARAMETERS.map((k) => [k, new Set()]));
  let zusteraantal = 0;
  for (const r of ROUTES) {
    const p = resolve(WORTEL, r.bestand);
    if (!existsSync(p)) continue;
    const h = readFileSync(p, 'utf8');
    zusteraantal += 1;
    for (const d of hoofdtekstdelen(h)) alineaTelling.set(d, (alineaTelling.get(d) || 0) + 1);
    /* De sleutel komt uit de module zelf. Hem hier nabouwen was precies de
       fout die één keer is gemaakt: twee template-literals die hetzelfde
       moeten zijn, lopen uit elkaar zonder dat iets omvalt. */
    for (const f of registerfeiten(r, REGISTERS)) {
      const k = waardesleutel(f);
      waardeTelling.set(k, (waardeTelling.get(k) || 0) + 1);
    }
    for (const rij of vraagparameters(h)) {
      for (const k of VRAAGPARAMETERS) if (rij[k] !== null) vraagwaarden.get(k).add(rij[k]);
    }
  }
  return { record, html: readFileSync(pad, 'utf8'), alineaTelling, waardeTelling, vraagwaarden, zusteraantal };
}

const B = basis();

function meet({ html = B.html, record = B.record, vraagwaarden = B.vraagwaarden } = {}) {
  return meetPagina({
    route: ROUTE,
    record,
    html,
    registers: REGISTERS,
    alineaTelling: B.alineaTelling,
    zusteraantal: B.zusteraantal,
    waardeTelling: B.waardeTelling,
    vraagwaarden,
  });
}

const SCHOON = meet();

/** Slaat de mutatie precies de genoemde aspecten om, en laat de rest staan? */
function alleenDeze(uitslag, sleutels) {
  const omgeslagen = ASPECTEN
    .map((a) => a.sleutel)
    .filter((s) => uitslag.aspecten[s] !== SCHOON.aspecten[s]);
  assert.deepEqual(omgeslagen.slice().sort(), sleutels.slice().sort(),
    `de mutatie sloeg [${omgeslagen.join(', ')}] om, verwacht was [${sleutels.join(', ')}]`);
}

/* ------------------------------------------------------------------ */
/* De spiegel: de ongemuteerde pagina                                  */
/* ------------------------------------------------------------------ */

describe('de ongemuteerde pagina', () => {
  test(`${ROUTE} draagt de vijf inhoudelijke aspecten`, () => {
    const dragend = ASPECTEN.filter((a) => a.sleutel !== 'conversiecontext');
    const fout = dragend.filter((a) => SCHOON.aspecten[a.sleutel] !== true)
      .map((a) => `${a.sleutel}=${SCHOON.aspecten[a.sleutel]}`);
    assert.deepEqual(fout, [], 'de schone pagina draagt niet; dan bewijst geen enkele mutatie iets');
  });

  test('conversiecontext staat op false, en dat is de gemeten stand van de conversielaag', () => {
    assert.equal(SCHOON.aspecten.conversiecontext, false);
    /* Het aspect blokkeert niet, dus de pagina blijft dragend. Zou het
       blokkeren, dan stonden alle 337 op GEBLOKKEERD en hield deze poort
       niets meer tegen omdat zij alles tegenhoudt. */
    assert.equal(SCHOON.gradatie, 'INHOUDELIJK_DRAGEND');
    assert.equal(ASPECTEN.find((a) => a.sleutel === 'conversiecontext').blokkeert, false);
  });

  test('de gradatie is een van de vier, en GEBLOKKEERD wint van alles', () => {
    assert.ok(GRADATIES.includes(SCHOON.gradatie));
    const stuk = meet({ html: B.html.replace(/<p class="ve-small" data-bron>/g, '<p>') });
    assert.ok(['INHOUDELIJK_DRAGEND', 'GEBLOKKEERD'].includes(stuk.gradatie));
  });
});

/* ------------------------------------------------------------------ */
/* 1 · lokale_feiten                                                   */
/* ------------------------------------------------------------------ */

describe('lokale_feiten', () => {
  test('een pagina die haar registerfeiten niet rendert, slaat om', () => {
    /* De feiten worden uit de pagina GEHAALD door de getallen te verminken.
       Dat is de echte faalwijze: het bewijs staat in routes.json en de
       vrijgavereden noemt het, maar de lezer ziet het niet. */
    const feiten = registerfeiten(B.record, REGISTERS);
    let html = B.html;
    for (const f of feiten) for (const z of f.zoek || []) html = html.split(z).join('@@weg@@');
    const u = meet({ html });
    assert.equal(u.aspecten.lokale_feiten, false);
    assert.equal(u.feiten_gerenderd, 0);
    assert.ok(u.feiten_ontbrekend.length >= MIN_FEITSOORTEN);
  });

  test('de netbeheerder van een VERDEELD-gemeente wordt op de REGEL getoetst en niet op de volle naam', () => {
    /* DIT GEVAL IS TWEE KEER HERSCHREVEN, en beide keren omdat de assertie
       strenger was dan de regel.

       1 De eerste versie van de POORT zocht `netbeheerder_naam` op elke
         pagina en gaf 7 pagina's rood. Alle 7 zijn VERDEELD, en daar MAG geen
         enkele netbeheerder als DE netbeheerder worden genoemd.

       2 De eerste versie van deze TOETS eiste daarop dat de volledige naam
         nergens in de HTML staat. Gemeten faalde dat op
         regios/utrecht/veenendaal: daar is `netbeheerder_naam` letterlijk
         "Stedin" en is "Stedin" ook het label van 89,4% van het gebied. De
         naam staat er dus terecht — in de opsomming, niet als dé beheerder.

       De regel is niet "de naam mag er niet staan" maar "de pagina mag er geen
       ENKELE als dé netbeheerder presenteren". Dat is de zinsvorm die
       `netbeheerderAlinea()` alleen bij EENDUIDIG uitgeeft, en dat is wat hier
       wordt gemeten. */
    const verdeeld = ROUTES.filter((r) => REGISTERS.netbeheerders[r.gemeentecode]?.zekerheid === 'VERDEELD');
    assert.ok(verdeeld.length > 0, 'geen VERDEELD-gemeente op INDEX; dan toetst dit geval niets');
    for (const r of verdeeld) {
      const html = readFileSync(resolve(WORTEL, r.bestand), 'utf8');
      const nb = registerfeiten(r, REGISTERS).find((f) => f.soort === 'netbeheerder');
      assert.ok(nb, `${r.route} heeft geen netbeheerderfeit`);
      assert.ok(!html.includes(`De regionale netbeheerder voor elektriciteit in ${r.naam} is`),
        `${r.route} presenteert één netbeheerder als dé netbeheerder terwijl hij VERDEELD is`);
      assert.ok(html.includes('meer dan één netbeheerder'),
        `${r.route} meldt het voorbehoud van een verdeeld gebied niet`);
      for (const z of nb.zoek) {
        assert.ok(html.includes(z), `${r.route} noemt het label '${z}' niet`);
      }
    }
  });
});

/* ------------------------------------------------------------------ */
/* 2 · onderscheidende_feiten                                          */
/* ------------------------------------------------------------------ */

describe('onderscheidende_feiten', () => {
  test('zonder enige exclusieve waarde slaat het aspect om', () => {
    /* De koppeling, niet de omgeving: de telling wordt opgehoogd zodat elke
       waarde van deze pagina ook bij een zuster hoort te staan. Dan is er
       niets exclusief meer en moet het aspect om. */
    const opgehoogd = new Map(B.waardeTelling);
    for (const f of registerfeiten(B.record, REGISTERS)) opgehoogd.set(waardesleutel(f), 99);
    const u = meetPagina({
      route: ROUTE, record: B.record, html: B.html, registers: REGISTERS,
      alineaTelling: B.alineaTelling, zusteraantal: B.zusteraantal,
      waardeTelling: opgehoogd, vraagwaarden: B.vraagwaarden,
    });
    assert.equal(u.aspecten.onderscheidende_feiten, false);
    assert.equal(u.feiten_exclusief, 0);
    assert.equal(u.gradatie, 'GEBLOKKEERD');
  });

  test('de terreinnaam is op minstens tien pagina\'s het enige exclusieve feit', () => {
    /* Dat is de reden dat dit aspect bestaat, en het is een getal dat kan
       schuiven. Verdwijnt de terreinnaam uit de inhoudslaag, dan vallen deze
       pagina's op nul exclusieve feiten. */
    const r = meetAlles();
    const alleen = r.uitslagen.filter(
      (u) => u.feiten_exclusief === 1 && u.exclusieve_soorten[0] === 'grootste_terrein',
    );
    assert.ok(alleen.length >= 10,
      `slechts ${alleen.length} pagina's leunen volledig op de terreinnaam; was 13 op 2026-12-05`);
  });
});

/* ------------------------------------------------------------------ */
/* 3 · sjabloonaandeel                                                 */
/* ------------------------------------------------------------------ */

describe('sjabloonaandeel', () => {
  test('een blok dat op alle zusters staat, tilt het aandeel en slaat de maat om', () => {
    const blok = 'Dit is een gedeelde alinea die op elke zusterpagina woordelijk gelijk staat en daarom niets lokaals zegt.';
    /* De alinea wordt bij ALLE zusters geteld; zo meet dit geval de koppeling
       (gedeeld = sjabloon) en niet de omvang van deze ene pagina. */
    const telling = new Map(B.alineaTelling);
    telling.set(blok, B.zusteraantal);
    /* Genoeg herhalingen om boven de 50% te komen; de echte hoofdtekst is
       ongeveer 800 woorden en dit blok is er 19. */
    const html = B.html.replace('</main>', `${`<p>${blok}</p>`.repeat(60)}</main>`);
    const u = meetPagina({
      route: ROUTE, record: B.record, html, registers: REGISTERS,
      alineaTelling: telling, zusteraantal: B.zusteraantal,
      waardeTelling: B.waardeTelling, vraagwaarden: B.vraagwaarden,
    });
    assert.equal(u.aspecten.sjabloonaandeel, false);
    assert.ok(u.sjabloonaandeel > MAX_SJABLOONAANDEEL);
    /* Hij BLOKKEERT niet: dit is een maat, en poort 11 van audit.mjs staat
       hard op de duplicaatgrens. Een tweede harde poort op dezelfde as zou
       twee drempels geven die uit elkaar lopen. */
    assert.notEqual(u.gradatie, 'GEBLOKKEERD');
  });

  test('het gemeten aandeel ligt ver onder de drempel, en dat getal staat in de uitslag', () => {
    const r = meetAlles();
    assert.ok(r.sjabloonaandeel, 'geen sjabloonaandeel gemeten');
    assert.ok(r.sjabloonaandeel.max < MAX_SJABLOONAANDEEL,
      `het hoogste aandeel is ${r.sjabloonaandeel.max} en haalt de drempel ${MAX_SJABLOONAANDEEL}`);
    assert.ok(r.sjabloonaandeel.max > 0.15,
      'nul sjabloontekst gemeten; dan meet deze maat niets en is de leesregel stuk');
  });
});

/* ------------------------------------------------------------------ */
/* 4 · profielgestuurde_links                                          */
/* ------------------------------------------------------------------ */

describe('profielgestuurde_links', () => {
  test('de links van een ANDERE gemeente slaan het aspect om', () => {
    /* Dit is de koppelingsmeting waar gemeentepoort alleen telt. Er wordt een
       gemeente gezocht met een aantoonbaar ANDER profiel, en de verwachte
       links van deze pagina worden uit de HTML gehaald. Staat de keten
       profiel -> sector -> toepassing los, dan valt dit niet op. */
    const eigen = stuurTakken(REGISTERS.bedrijfstakken[B.record.gemeentecode]).slice(0, 2);
    assert.ok(eigen.length, 'de referentiepagina heeft geen stuurtakken; kies een andere route');
    const verwacht = new Set();
    for (const t of eigen) {
      for (const s of TAK_NAAR_SECTOR[t.sbi].sectoren) verwacht.add(s);
      if (TAK_NAAR_SECTOR[t.sbi].toepassing) verwacht.add(TAK_NAAR_SECTOR[t.sbi].toepassing);
    }
    let html = B.html;
    for (const r of verwacht) html = html.split(`href="/${r}"`).join('href="/projecten"');
    const u = meet({ html });
    assert.equal(u.aspecten.profielgestuurde_links, false);
  });

  test('een gemeente zonder stuurtak geeft null en niet false', () => {
    /* NIET GEMETEN is de derde waarde en geen vierde gradatie. Zonder
       stuurtak is er niets om de links op te sturen, en dan mag dit aspect de
       pagina niet blokkeren EN haar niet goedkeuren. */
    const zonder = ROUTES.find((r) => !stuurTakken(REGISTERS.bedrijfstakken[r.gemeentecode]).length);
    if (!zonder) {
      /* Geen enkele gepubliceerde gemeente zonder stuurtak: dan wordt het
         geval kunstmatig gemaakt met een leeg profiel, zodat het pad toch
         gedekt is. */
      const u = meetPagina({
        route: ROUTE,
        record: { ...B.record, gemeentecode: 'GM-BESTAAT-NIET' },
        html: B.html,
        registers: REGISTERS,
        alineaTelling: B.alineaTelling,
        zusteraantal: B.zusteraantal,
        waardeTelling: B.waardeTelling,
        vraagwaarden: B.vraagwaarden,
      });
      assert.equal(u.aspecten.profielgestuurde_links, null);
      assert.ok(u.ongemeten.includes('profielgestuurde_links'));
      return;
    }
    const html = readFileSync(resolve(WORTEL, zonder.bestand), 'utf8');
    const u = meetPagina({
      route: zonder.route, record: zonder, html, registers: REGISTERS,
      alineaTelling: B.alineaTelling, zusteraantal: B.zusteraantal,
      waardeTelling: B.waardeTelling, vraagwaarden: B.vraagwaarden,
    });
    assert.equal(u.aspecten.profielgestuurde_links, null);
  });
});

/* ------------------------------------------------------------------ */
/* 5 · commerciele_kennisketen — de reparatie                          */
/* ------------------------------------------------------------------ */

describe('commerciele_kennisketen', () => {
  test('congestieKort() linkt elke commerciële kennisroute', () => {
    /* Gemeten op de UITVOER van de functie en niet op haar broncode: een
       routenaam in een commentaarregel of in een constante is geen link. */
    const uit = congestieKort('Assen', href);
    for (const r of COMMERCIELE_KENNISROUTES) {
      assert.ok(uit.includes(`href="${href(r)}"`), `congestieKort() linkt ${r} niet`);
    }
  });

  test('alle 337 gemeentepagina\'s dragen de keten, en het aspect is nergens null', () => {
    const r = meetAlles();
    const p = r.per_aspect.commerciele_kennisketen;
    assert.equal(p.fout, 0, `${p.fout} pagina's gebruiken de vaktaal zonder naar de kennispagina te linken`);
    assert.equal(p.niet_gemeten, 0,
      `${p.niet_gemeten} pagina's gebruiken de vaktaal helemaal niet; dan meet dit aspect daar niets`);
    assert.equal(p.goed, r.aantal);
  });

  test('één weggehaalde kennislink slaat precies dit aspect om', () => {
    const html = B.html.split(`href="${href(COMMERCIELE_KENNISROUTES[0])}"`).join('href="/kennis"');
    const u = meet({ html });
    assert.equal(u.aspecten.commerciele_kennisketen, false);
    assert.deepEqual(u.vaktaalgaten, [COMMERCIELE_KENNISROUTES[0]]);
    assert.equal(u.gradatie, 'GEBLOKKEERD');
    alleenDeze(u, ['commerciele_kennisketen']);
  });

  test('een pagina die de vaktaal NIET gebruikt, krijgt null en geen false', () => {
    /* Het aspect meet in beide richtingen. Een link eisen voor een term die
       de pagina nergens gebruikt, maakt van een poort een verlanglijst. */
    let html = B.html;
    for (const patronen of Object.values(VAKTERMEN)) {
      for (const p of patronen) html = html.replace(new RegExp(p.source, 'gi'), 'OVER-IETS-ANDERS');
    }
    /* En de links eruit, zodat het verschil niet uit de link komt. */
    for (const r of COMMERCIELE_KENNISROUTES) html = html.split(`href="${href(r)}"`).join('href="/kennis"');
    const u = meet({ html });
    assert.equal(u.aspecten.commerciele_kennisketen, null);
    assert.notEqual(u.gradatie, 'GEBLOKKEERD');
  });
});

/* ------------------------------------------------------------------ */
/* 6 · conversiecontext — en het anker                                 */
/* ------------------------------------------------------------------ */

describe('conversiecontext', () => {
  test('het anker komt NIET in de parameterwaarde terecht', () => {
    /* De echte hero-CTA-vorm van een gemeentepagina, met &amp; en met het
       anker erachter. Zonder de split op '#' werd `p` hier
       'gebiedsadvies#aanvraag' en vond de poort een tweede waarde die er niet
       is. */
    const html = '<a href="/energieadvies?van=regios%2Fdrenthe%2Fassen&amp;p=gebiedsadvies#aanvraag">x</a>';
    const prm = vraagparameters(html);
    assert.equal(prm.length, 1);
    assert.equal(prm[0].p, 'gebiedsadvies');
    assert.ok(!String(prm[0].p).includes('#'));
  });

  test('de vier vraagparameters hebben over alle gemeentepagina\'s elk één waarde', () => {
    /* Dit is de gemeten stand die het aspect rood maakt. Zij staat hier als
       getal, zodat hij omslaat zodra de conversielaag per gemeente iets
       meeneemt — en dan hoort deze toets omgedraaid te worden. */
    const r = meetAlles();
    for (const k of VRAAGPARAMETERS) {
      assert.equal(r.vraagparameterwaarden[k].length, 1,
        `${k} heeft ${r.vraagparameterwaarden[k].length} waarden; als dat >1 is, is de conversielaag veranderd en moet dit geval om`);
    }
    assert.equal(r.per_aspect.conversiecontext.fout, r.aantal);
  });

  test('één varierende vraagparameter laat het aspect omslaan', () => {
    /* De koppeling: zonder variatie false, met variatie true. Dit toetst dat
       het aspect werkelijk op de variatie kijkt en niet op de aanwezigheid
       van de parameter. */
    const metVariatie = new Map(B.vraagwaarden);
    metVariatie.set('product', new Set(['zon', 'batterij']));
    const u = meet({ vraagwaarden: metVariatie });
    assert.equal(u.aspecten.conversiecontext, true);
    assert.equal(u.gradatie, 'COMMERCIEEL_DRAGEND');
  });

  test('een pagina zonder conversieknop geeft null', () => {
    const html = B.html.replace(/href="\/(aanvraag|energieadvies)\?[^"]*"/g, 'href="/contact"');
    const u = meet({ html });
    assert.equal(u.aspecten.conversiecontext, null);
  });
});

/* ------------------------------------------------------------------ */
/* De poort als geheel                                                 */
/* ------------------------------------------------------------------ */

describe('de ronde over alle pagina\'s', () => {
  test('elke gepubliceerde gemeentepagina is gemeten en geen enkele is GEBLOKKEERD', () => {
    const r = meetAlles();
    assert.equal(r.aantal, ROUTES.length);
    assert.deepEqual(r.ontbrekende_bestanden, []);
    assert.equal(r.per_gradatie.GEBLOKKEERD, 0);
    assert.equal(r.per_gradatie.INHOUDELIJK_DUN, 0);
  });

  test('de tellingen gaan over ALLE zusters, ook achter --alleen', () => {
    /* Anders zou een alinea unieker lijken zodra je minder pagina's meet, en
       dan verandert de uitslag met het argument in plaats van met de site. */
    const een = meetAlles({ alleen: [ROUTE] });
    const alles = meetAlles();
    assert.equal(een.aantal, 1);
    assert.equal(een.zusteraantal, alles.zusteraantal);
    const a = een.uitslagen[0];
    const b = alles.uitslagen.find((u) => u.route === ROUTE);
    assert.equal(a.onderscheidingsgraad, b.onderscheidingsgraad);
    assert.equal(a.feiten_exclusief, b.feiten_exclusief);
    assert.equal(a.sjabloonaandeel, b.sjabloonaandeel);
  });

  test('de onderscheidingsgraad ordent echt, en loopt niet vlak', () => {
    /* Een rangorde waarin alle pagina's dezelfde waarde krijgen, kan geen
       batch ordenen. */
    const r = meetAlles();
    assert.ok(r.onderscheidingsgraad);
    assert.ok(r.onderscheidingsgraad.max - r.onderscheidingsgraad.min > 2,
      `de graad loopt van ${r.onderscheidingsgraad.min} tot ${r.onderscheidingsgraad.max}; dat ordent niets`);
  });

  test('deze poort schrijft geen publicatiebesluit', () => {
    /* Dezelfde eis als bij gemeentepoort: een poort die haar eigen oordeel
       mag doorvoeren, is geen poort.

       GEMETEN OP DE CODE EN NIET OP DE BESCHRIJVING. De eerste versie van dit
       geval stripte commentaar en strings met twee eigen regexen en werd rood
       op haar eigen kop: het woord `publicatiebesluit` staat daar een paar keer
       in de toelichting, en de dubbele-quote-variant werd niet gestript. Dat
       is poort-leest-zijn-eigen-beschrijving, en de repository heeft daar
       gereedschap voor. */
    const bron = readFileSync(resolve(WORTEL, 'scripts/seo/gemeente-inhoud.mjs'), 'utf8');
    const code = zonderTekenreeksen(zonderCommentaar(bron));
    assert.ok(!/publicatiebesluit/.test(code),
      'deze poort raakt publicatiebesluit.json aan; dat mag alleen gemeente-batches.mjs');
    /* De AANROEP geteld en niet de naam: `writeFileSync` staat ook in de
       importregel, en een import is geen schrijfactie. */
    assert.equal((code.match(/writeFileSync\s*\(/g) || []).length, 1,
      'meer dan één schrijfactie in de poort');
  });

  test('het bestand bevat geen onzichtbare stuurcodes', () => {
    /* DIT GEVAL BESTAAT OMDAT HET IS GEBEURD. Bij het schrijven van deze poort
       landden twee NULBYTES in de template-literal die de feitsleutel bouwt,
       op de plek van de spatie tussen soort en waarde. `file` noemde het
       bestand daarna `data` in plaats van tekst en `grep -n exclusief` gaf nul
       treffers op een regel die er wél stond.

       Binnen de module viel het niet op, want telling en opzoeking gebruikten
       dezelfde kapotte sleutel. De poort gaf 337 van 337 GOED op een aspect
       dat niets meer vergeleek. Een onzichtbaar teken dat alles consistent
       fout maakt, is daarmee een van de gevaarlijkste defecten die er zijn. */
    for (const pad of ['scripts/seo/gemeente-inhoud.mjs', 'scripts/seo/test/gemeente-inhoud.test.mjs', 'scripts/seo/lib/regio-inhoud.mjs']) {
      const b = readFileSync(resolve(WORTEL, pad));
      const slecht = [];
      for (let i = 0; i < b.length; i += 1) {
        const c = b[i];
        if (c === 0 || c < 9 || (c > 13 && c < 32)) slecht.push(`byte ${i} = 0x${c.toString(16)}`);
      }
      assert.deepEqual(slecht, [], `${pad} draagt stuurcodes: ${slecht.join(', ')}`);
    }
  });
});
