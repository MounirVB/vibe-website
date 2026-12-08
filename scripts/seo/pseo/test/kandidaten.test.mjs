/* ============================================================================
   TOETSEN — DE KANDIDATEN, DE ENTITEITEN EN DE PAGINA
   ----------------------------------------------------------------------------
   Drie soorten toetsen:
     1 · de entiteitlaag leest wat er werkelijk staat en verzint niets;
     2 · elke kandidaat is bruikbaar voor de bestaande lagen (conversie.mjs en
         overlap.mjs lezen hem als een paginaobject);
     3 · de gerenderde pagina kan niet voor een publiceerbare pagina doorgaan.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

import {
  WORTEL, FAMILIES, FAMILIEBOUWERS, ADVIES, alleEntiteiten, adviesVoor,
  entiteitregister, netbeheerders, transportvormen, verplichtingen,
  STATUS_DRAAGT_AANBOD, TRANSPORTVORM_REGISTERRIJ, VERPLICHTING_REGISTERRIJ, GELDBEDRAG,
} from '../entiteiten.mjs';

/* De vlag die bepaalt wat een conversietekst mag beloven. Rechtstreeks uit
   het register gelezen: zo volgt deze toets de vlag en niet andersom. */
const CONVERSIE_AUTOMATISCH = JSON.parse(
  readFileSync(join(WORTEL, 'data', 'seo', 'vlaggen.json'), 'utf8'),
)._automatische_uitgifte?.mag === true;
import {
  alleKandidaten, kandidaatVoor, routeVoor, FAMILIE_RAPPORTAGETYPE, bewijssterkte,
} from '../kandidaten.mjs';
import { paginaHtml, hoofdtekstVan } from '../pagina.mjs';
import { beslis, beslisAlles, STATUS, POORTEN } from '../besluit.mjs';
import {
  conversieVoor, vlagVoor, VERBODEN_BELOFTEN, noemtProduct, classificatie,
} from '../../conversie.mjs';
import { VORMSTATUS } from '../../../rapport/netbeheerder-intelligence.mjs';
import { MODULES } from '../../../rapport/modules.mjs';
import { scanSubsidiegaranties } from '../../../rapport/subsidieregelingen.mjs';

const KANDIDATEN = alleKandidaten();

/* ============================================================ 1 · ENTITEITEN */

test('het entiteitregister draagt 53 adviezen met een herkomst erbij', () => {
  const r = entiteitregister();
  assert.equal(r.adviezen.length, 53);
  assert.ok(r._herkomst.bestand && r._herkomst.head && r._herkomst.gelezen_op);
  assert.deepEqual(r._telling, { AFWIJZEN: 23, BOUWEN: 12, UITSTELLEN: 8, PROEF: 10 });
});

test('een registerrij die niet bestaat levert geen MEtING, ook niet met een besluit', () => {
  /* HIER STOND `advies === ADVIES.ONGEMETEN` EN DAT PINDE DE BESLISSING. §1 van
     docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md zegt: "Een
     ontbrekende registerrij is geen reden om een relevante categorie niet te
     onderzoeken of ontwikkelen." Een onbekende rij levert sindsdien BOUWEN op,
     en deze toets werd rood zonder dat er iets was verzwakt.

     De eigenschap die telt en die hier nu wordt gemeten, is scherper: een
     onbekende rij levert nooit een MEtING op. `rij` blijft null, want er is
     niets gemeten, en wijkt het advies af van ONGEMETEN dan ligt daar een
     vastgelegd besluit onder met opdracht en datum. Een lezer die stil een
     standaardadvies verzint — zonder besluit — valt hier nog steeds door. */
  for (const onbekend of ['deze rij bestaat niet', null, '']) {
    const uit = adviesVoor(onbekend);
    assert.equal(uit.rij, null, `'${onbekend}': er is een meting teruggegeven die niet bestaat`);
    if (uit.advies === ADVIES.ONGEMETEN) {
      assert.equal(uit.besluit, null);
      continue;
    }
    assert.ok(uit.besluit,
      `'${onbekend}': advies '${uit.advies}' zonder vastgelegd besluit is een verzonnen standaard`);
    assert.equal(uit.besluit.advies_wordt, uit.advies);
    assert.ok(uit.besluit.opdracht.startsWith('docs/'));
    assert.match(uit.besluit.datum, /^\d{4}-\d{2}-\d{2}$/);
  }
});

test('elke registerrij die een familie noemt, bestaat werkelijk in het register', () => {
  const namen = new Set(entiteitregister().adviezen.map((a) => a.naam));
  for (const [familie, f] of Object.entries(FAMILIES)) {
    if (!f.registerrij) continue;
    assert.ok(namen.has(f.registerrij), `familie ${familie} noemt een rij die niet bestaat`);
  }
  for (const [vf, rij] of Object.entries(TRANSPORTVORM_REGISTERRIJ)) {
    if (rij) assert.ok(namen.has(rij), `transportvormfamilie ${vf} noemt een rij die niet bestaat`);
  }
  for (const [v, rij] of Object.entries(VERPLICHTING_REGISTERRIJ)) {
    if (rij) assert.ok(namen.has(rij), `verplichting ${v} noemt een rij die niet bestaat`);
  }
});

test('elke familie heeft een bouwer, en elke bouwer een familie', () => {
  assert.deepEqual(Object.keys(FAMILIES).sort(), Object.keys(FAMILIEBOUWERS).sort());
});

test('de statussen die een aanbod dragen zijn precies de twee van netbeheerder-intelligence', () => {
  assert.deepEqual(
    [...STATUS_DRAAGT_AANBOD].sort(),
    [VORMSTATUS.BESCHIKBAAR, VORMSTATUS.VOORWAARDELIJK].sort()
  );
});

test('de netbeheerderlaag herhaalt de benodigde gegevens van haar vormen NIET', () => {
  /* Anders is de overzichtspagina de som van haar vormpagina's. Gemeten defect:
     daarmee weigerde de uniciteitspoort zes van de zeven netbeheerders. */
  const vormen = transportvormen();
  const gegevens = new Set(vormen.flatMap((v) => v.benodigde_gegevens || []));
  for (const nb of netbeheerders()) {
    for (const f of nb.feiten) {
      assert.equal(gegevens.has(f), false,
        `${nb.sleutel} herhaalt het gegeven "${f}" van een vormpagina`);
    }
  }
});

/* ============================================================================
   HET BEDRAGENVERBOD GELDT NIET MEER OVERAL — EN DAT IS ÉÉN FAMILIE EN GEEN
   VRIJSTELLING
   ----------------------------------------------------------------------------
   Deze toets stond op "geen enkel feit of waarschuwing noemt een BEDRAG", over
   ALLE families. De grond staat in de kop van entiteiten.mjs en gaat over een
   `let_op`-regel van een netbeheerder: "een indicatief bedrag van een derde op
   een Vibe-pagina leest als een Vibe-prijs", met `PRIJSSTATUS` in
   contracten.mjs als bron. Dat contract gaat over een FINANCIËLE UITKOMST van
   onze eigen rekenlaag ("zonder goedgekeurde prijs is `toonbaar` false"), en
   een subsidiebedrag uit een gepubliceerde regeling is dat niet.

   DRIE GEMETEN REDENEN WAAROM DE SUBSIDIEFAMILIE ERBUITEN VALT, en geen ervan
   is 'anders past de implementatie niet':
     1 · `RECHTEN.rvo_subsidies` in scripts/rapport/bronnen.mjs scopeert het
         gebruiksrecht UITDRUKKELIJK op de bedragen: "Overgenomen zijn de
         BEDRAGEN uit een gepubliceerde subsidieregeling, niet de paginatekst."
     2 · scripts/rapport/module-subsidies.mjs drukt diezelfde bedragen al af in
         het klantrapport, met een eigen datumpoort die ze bij een VERLOPEN
         regeling weglaat. Een pagina die ze weglaat zou strenger zijn dan het
         rapport over dezelfde bron.
     3 · er is een eigen poort voor de belofte die hier werkelijk verboden is:
         `scanSubsidiegaranties()` met zes patronen op 'u krijgt', 'recht op',
         'gegarandeerd'. Die draait in `subsidieregelingen()` over elke
         samengestelde entiteit en gooit.

   DE UITZONDERING IS SMALLER DAN EEN UITZONDERING EN STRENGER DAN DE OUDE REGEL:
   voor elke andere familie geldt het verbod onverkort — een `let_op` met een
   bedrag maakt deze toets nog steeds rood — en voor de subsidiefamilie moet elk
   bedrag dat op de pagina staat HERLEIDBAAR zijn tot een `bedragen`- of
   `budget`-waarde van het regelingenregister. Een verzonnen bedrag haalt het
   dus niet, en een bedrag uit een andere bron ook niet.
   ========================================================================== */
export const BEDRAGEN_TOEGESTAAN_IN = Object.freeze(['subsidieregeling']);

test('geen enkel feit of waarschuwing noemt een BEDRAG, behalve in de subsidiefamilie', () => {
  for (const e of alleEntiteiten()) {
    if (BEDRAGEN_TOEGESTAAN_IN.includes(e.familie)) continue;
    for (const f of [...e.feiten, ...e.waarschuwingen]) {
      assert.equal(GELDBEDRAG.test(f), false, `${e.familie}/${e.sleutel}: bedrag in "${f}"`);
    }
  }
});

test('elk bedrag op een subsidiepagina komt uit het regelingenregister', () => {
  const reg = JSON.parse(readFileSync(join(WORTEL, 'data', 'subsidies', 'regelingen.json'), 'utf8'));
  /* Elk getal dat het register per regeling draagt, in de vorm waarin het op de
     pagina terechtkomt. Zonder opmaak vergelijken zou '300000' naast '300.000'
     zetten en dan toetst deze regel niets. */
  const nl = (n) => new Intl.NumberFormat('nl-NL').format(n);
  const toegestaan = new Map();
  for (const r of reg.regelingen || []) {
    const set = new Set();
    for (const b of r.bedragen || []) set.add(nl(b.waarde));
    for (const v of [r.budget?.totaal, r.budget?.nog_beschikbaar]) {
      if (v !== null && v !== undefined) set.add(nl(v));
    }
    /* De toelichtingen van het register noemen hun eigen bedragen in proza, en
       die teksten gaan onveranderd mee. Hun getallen horen dus ook toegestaan
       te zijn — maar alleen de getallen die in DIE tekst staan. */
    for (const t of [r.budget?.toelichting, ...(r.bedragen || []).map((b) => b.toelichting)]) {
      for (const m of String(t || '').matchAll(/\d[\d.,]*/g)) set.add(m[0]);
    }
    toegestaan.set(r.sleutel, set);
  }

  const bedragen = alleEntiteiten({ families: ['subsidieregeling'] })
    .flatMap((e) => [...e.feiten, ...e.waarschuwingen]
      .filter((f) => GELDBEDRAG.test(f))
      .map((f) => ({ e, f })));
  assert.ok(bedragen.length > 0, 'de subsidiefamilie draagt geen enkel bedrag; dan toetst dit niets');

  for (const { e, f } of bedragen) {
    const set = toegestaan.get(e.registersleutel);
    assert.ok(set, `${e.sleutel} hoort bij geen regeling in het register`);
    for (const m of String(f).matchAll(/(\d[\d.,]*)\s*(?:euro|EUR)\b|€\s*(\d[\d.,]*)/gi)) {
      const getalInZin = (m[1] || m[2]).replace(/[.,]+$/, '');
      assert.ok(set.has(getalInZin),
        `${e.sleutel}: het bedrag ${getalInZin} in "${f}" staat niet in het regelingenregister`);
    }
  }
});

test('geen enkele subsidiepagina doet een toezegging over een subsidie', () => {
  /* DE POORT VAN HET REGISTER, OVER DE UITKOMST. `subsidieregelingen()` gooit
     hier al op, dus deze toets is de spiegel: zij zegt dat die worp niet stil
     is weggehaald. Zij draait op de kandidaten en dus op de tekst die de
     tekstbouwer eraan toevoegt, en niet alleen op de entiteit. */
  for (const k of KANDIDATEN.filter((x) => x.familie === 'subsidieregeling')) {
    const bevindingen = scanSubsidiegaranties({
      titel: k.titel, h1: k.h1, beschrijving: k.beschrijving,
      feiten: k.feiten, waarschuwingen: k.waarschuwingen,
    }, k.url);
    assert.deepEqual(bevindingen, [], `${k.url} doet een toezegging: ${JSON.stringify(bevindingen)}`);
  }
});

test('de bedragenfilter wist de MUNT niet waar er geen bedrag staat', () => {
  /* "De prijs in euro per MWh die u vraagt" is een gegeven dat de KLANT
     aanlevert en geen bedrag dat wij noemen. Een filter dat dat weggooit,
     verliest een echt gegeven. */
  assert.equal(GELDBEDRAG.test('De prijs in euro per MWh die u vraagt'), false);
  assert.equal(GELDBEDRAG.test('indicatieve aanpassingskosten van 1.500 euro'), true);
  assert.equal(GELDBEDRAG.test('€ 4.500 voor een controller'), true);
  const vorm = transportvormen().find((v) => v.sleutel === 'congestieverzachter');
  assert.ok(
    vorm.feiten.some((f) => f.includes('De prijs in euro per MWh die u vraagt')),
    'dat gegeven hoort op de pagina te staan'
  );
});

test('een let_op-regel met een genoemd bedrag komt niet op de pagina', () => {
  const zonbalans = transportvormen().find((v) => v.sleutel === 'zonbalans_enexis');
  const bron = JSON.parse(readFileSync(join(WORTEL, 'data', 'netbeheerders', 'transportvormen.json'), 'utf8'))
    .transportvormen.find((v) => v.sleutel === 'zonbalans_enexis');
  const metBedrag = (bron.let_op || []).filter((r) => GELDBEDRAG.test(r));
  assert.ok(metBedrag.length >= 1, 'de bron draagt geen bedrag meer; deze toets meet dan niets');
  for (const r of metBedrag) {
    assert.equal(zonbalans.waarschuwingen.includes(r), false, `het bedrag "${r}" staat er alsnog`);
  }
});

test('de niet-vastgestelde punten van een verplichting staan bij de GRENZEN en niet bij de feiten', () => {
  const reg = JSON.parse(readFileSync(join(WORTEL, 'data', 'wetgeving', 'verplichtingen.json'), 'utf8'));
  for (const v of verplichtingen()) {
    const bron = reg.verplichtingen.find((x) => x.sleutel === v.sleutel);
    for (const n of bron.niet_vastgesteld || []) {
      assert.equal(v.feiten.includes(n), false,
        `${v.sleutel}: een niet-vastgesteld punt staat onder de gemeten feiten`);
      assert.ok(v.waarschuwingen.includes(n), `${v.sleutel}: het punt staat nergens`);
    }
  }
});

test('elke verouderde transportvorm draagt dat als waarschuwing', () => {
  for (const v of transportvormen()) {
    if (!v.verouderd) continue;
    assert.ok(
      v.waarschuwingen.some((w) => w.startsWith('Verouderd:')),
      `${v.sleutel} is verouderd maar zegt het niet`
    );
  }
});

test('elke landelijke vorm draagt het voorbehoud dat landelijk geen lokale beschikbaarheid is', () => {
  for (const v of transportvormen()) {
    if (!v.landelijk) continue;
    assert.ok(
      v.waarschuwingen.some((w) => w.includes('Landelijk is GEEN lokale beschikbaarheid')),
      `${v.sleutel} is landelijk maar draagt het voorbehoud niet`
    );
  }
});

/* ============================================================ 2 · KANDIDATEN */

test('er zijn minstens dertig kandidaten, uit minstens vijf families', () => {
  assert.ok(KANDIDATEN.length >= 30, `maar ${KANDIDATEN.length}`);
  assert.ok(new Set(KANDIDATEN.map((k) => k.familie)).size >= 5);
});

test('elke kandidaat draagt de velden die conversie.mjs en overlap.mjs lezen', () => {
  for (const k of KANDIDATEN) {
    for (const veld of [
      'url', 'titel', 'h1', 'beschrijving', 'intentie_primair', 'paginatype',
      'product', 'geografie', 'rapportagetype', 'rapportagetype_entiteit',
      'subjectmodule', 'feiten', 'bronnen', 'waarschuwingen', 'blokken',
    ]) {
      assert.ok(k[veld] !== undefined, `${k.url} mist ${veld}`);
    }
    assert.equal(k.doorverwijzing_naar, null, `${k.url} is geen doorverwijsstub`);
    assert.equal(k.indexeerbaar, false, `${k.url} staat op indexeerbaar`);
    assert.match(k.robots, /noindex/, `${k.url} staat niet op noindex`);
  }
});

test('elke url is uniek, extensieloos en zonder afsluitende schuine streep', () => {
  const gezien = new Set();
  for (const k of KANDIDATEN) {
    assert.equal(gezien.has(k.url), false, `${k.url} komt twee keer voor`);
    gezien.add(k.url);
    assert.match(k.url, /^\/[a-z0-9/-]+$/, `${k.url} is geen schone route`);
    assert.equal(k.url.endsWith('/'), false);
    assert.equal(k.url.endsWith('.html'), false);
  }
});

test('de nieuwe wortels botsen niet met een bestaand bestand in de werkboom', () => {
  const nieuweWortels = ['netbeheerders', 'transportvormen', 'verplichtingen', 'bedrijventerreinen', 'initiatieven'];
  for (const w of nieuweWortels) {
    assert.equal(existsSync(join(WORTEL, `${w}.html`)), false, `${w}.html bestaat al`);
    assert.equal(existsSync(join(WORTEL, w, 'index.html')), false, `${w}/index.html bestaat al`);
  }
});

test('de families gemeente en provincie gebruiken MET OPZET de bestaande route', () => {
  /* Zo toont de kannibalisatiepoort zijn eerste regel in plaats van dat wij er
     op voorhand omheen bouwen. */
  const urls = new Set(classificatie().paginas.map((p) => p.url));
  for (const k of KANDIDATEN.filter((x) => ['gemeente', 'provincie'].includes(x.familie))) {
    assert.ok(urls.has(k.url), `${k.url} zou een bestaande pagina moeten zijn`);
  }
});

test('elke familie declareert een rapportagetype dat in vlaggen.json bestaat', () => {
  for (const [familie, decl] of Object.entries(FAMILIE_RAPPORTAGETYPE)) {
    assert.ok(decl.type, `${familie} declareert geen type`);
    assert.ok(decl.waarom && decl.waarom.length > 40, `${familie} geeft geen reden`);
    assert.ok(vlagVoor(decl.type), `${familie} declareert '${decl.type}' en die vlag bestaat niet`);
  }
});

test('de bedrijventerreinfamilie declareert het type dat bij haar onderwerp hoort', () => {
  /* ══ DEZE TOETS PINDE EEN VLAGSTAND, EN ZIJ ZEI DAT ZELF ══════════════════
     Zij heette "declareert MET OPZET een type waarvan de vlag uit staat" en
     eiste `vlagVoor(decl.type).aan === false`, met als foutmelding "de vlag
     staat weer aan; dan is deze familie geen weigeringsgeval meer". Dat is
     precies wat er op 8 december 2026 gebeurde: de terreinmodule levert een
     eigen hoofdstuk, de vlag ging aan, en de toets viel — niet op een fout
     maar op het verdwijnen van de toestand die zij als voorbeeld nam.

     WAT HIER WERKELIJK TE TOETSEN VALT is de DECLARATIE: deze familie gaat
     over één bedrijventerrein, dus hoort zij het terreintype te noemen en geen
     ander. De vlagstand zelf wordt door conversie.test.mjs en door P5 in
     besluit.mjs gemeten, met tegenproeven aan beide kanten; hij hoort niet
     óók hier vastgelegd te worden. */
  const decl = FAMILIE_RAPPORTAGETYPE.bedrijventerrein;
  assert.equal(decl.type, 'bedrijventerreinrapportage');
  assert.ok(vlagVoor(decl.type), 'de vlag van dit type bestaat niet in vlaggen.json');
  assert.ok(decl.waarom && decl.waarom.length > 40, 'de declaratie draagt geen reden');
});

test('elke subjectmodule is een bestaande modulesleutel uit modules.mjs', () => {
  const sleutels = new Set(MODULES.map((m) => m.sleutel));
  for (const k of KANDIDATEN) {
    assert.ok(sleutels.has(k.subjectmodule), `${k.url}: '${k.subjectmodule}' is geen module`);
  }
});

test('de ordening zet de best onderbouwde kandidaat van een familie vooraan', () => {
  const perFamilie = new Map();
  for (const k of KANDIDATEN) {
    if (!perFamilie.has(k.familie)) perFamilie.set(k.familie, []);
    perFamilie.get(k.familie).push(k);
  }
  const sterkte = new Map(alleEntiteiten().map((e) => [`${e.familie}/${e.sleutel}`, bewijssterkte(e)]));
  for (const [familie, lijst] of perFamilie) {
    for (let i = 1; i < lijst.length; i++) {
      const a = sterkte.get(`${familie}/${lijst[i - 1].entiteitsleutel}`);
      const b = sterkte.get(`${familie}/${lijst[i].entiteitsleutel}`);
      assert.ok(a >= b, `${familie}: ${lijst[i].entiteitsleutel} staat voor een sterkere kandidaat`);
    }
  }
});

test('routeVoor gooit op een onbekende familie in plaats van iets te verzinnen', () => {
  assert.throws(() => routeVoor({ familie: 'bestaat-niet', sleutel: 'x' }), /geen routeregel/);
});

test('kandidaatVoor gooit op een entiteit zonder tekstbouwer', () => {
  assert.throws(() => kandidaatVoor({ familie: 'bestaat-niet', sleutel: 'x' }), /geen tekstbouwer/);
});

test('geen enkele titel of kop draagt een enkelvoud-meervoudfout als "1 vormen"', () => {
  for (const k of KANDIDATEN) {
    for (const t of [k.titel, k.h1, k.beschrijving]) {
      assert.equal(/\b1 (?:vormen|gemeenten|gegevens|criteria|punten|voorwaarden|transportvormen)\b/.test(t),
        false, `${k.url}: "${t}"`);
    }
  }
});

test('geen enkele kop draagt een nul die iets onwaars beweert', () => {
  for (const k of KANDIDATEN) {
    assert.equal(/\bin 0 gemeenten\b/.test(k.h1), false, `${k.url}: "${k.h1}"`);
  }
});

/* =============================================================== 3 · PAGINA */

const DOORGEKOMEN = beslisAlles(KANDIDATEN)
  .filter((b) => b.besluit.status === STATUS.WACHT_OP_VRIJGAVE);

test('er komt minstens één pagina door, zodat er iets te toetsen valt', () => {
  assert.ok(DOORGEKOMEN.length > 0);
});

test('geen gerenderde pagina draagt een canonical, GTM of Clarity', () => {
  for (const b of DOORGEKOMEN) {
    const html = paginaHtml(b.kandidaat, b.besluit, b.besluit.conversie);
    assert.equal(/rel="canonical"/.test(html), false, `${b.kandidaat.url} draagt een canonical`);
    assert.equal(/googletagmanager|GTM-|clarity/i.test(html), false, `${b.kandidaat.url} draagt analytics`);
    assert.equal(/www\.vibeenergy\.nl/.test(html), false, `${b.kandidaat.url} verwijst naar de live host`);
  }
});

test('elke gerenderde pagina staat op noindex, nofollow en zegt dat zij niet gepubliceerd is', () => {
  for (const b of DOORGEKOMEN) {
    const html = paginaHtml(b.kandidaat, b.besluit, b.besluit.conversie);
    assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
    assert.match(html, /LOKALE PILOT — NIET GEPUBLICEERD/);
  }
});

test('elke gerenderde pagina draagt alle poorten met hun uitslag', () => {
  for (const b of DOORGEKOMEN) {
    const html = paginaHtml(b.kandidaat, b.besluit, b.besluit.conversie);
    for (const p of b.besluit.poorten) {
      assert.ok(html.includes(p.poort), `${b.kandidaat.url} noemt ${p.poort} niet`);
    }
  }
});

test('geen enkele pagina doet een belofte die conversie.mjs verbiedt', () => {
  for (const b of DOORGEKOMEN) {
    const conv = b.besluit.conversie;
    assert.ok(conv, `${b.kandidaat.url} heeft geen conversieweg maar kwam er wel door`);
    const tekst = `${conv.kop} ${conv.tekst} ${conv.ctaTekst}`.toLowerCase();
    for (const v of VERBODEN_BELOFTEN) {
      assert.equal(tekst.includes(v.woord.toLowerCase()), false,
        `${b.kandidaat.url}: de conversietekst zegt "${v.woord}" — ${v.waarom}`);
    }
  }
});

test('geen enkele pagina noemt een rapportagetype waarvan de vlag uit staat', () => {
  const uit = Object.entries(JSON.parse(
    readFileSync(join(WORTEL, 'data', 'seo', 'vlaggen.json'), 'utf8')
  ).vlaggen).filter(([, v]) => v.aan !== true).map(([k]) => k);
  /* ══ DE DREMPEL WAS EEN GETAL, EN ELKE REPARATIE DUWDE HAAR OMLAAG ════════
     Hier stond `uit.length >= 3`, en eerder `>= 4`. Beide keren was dat getal
     de stand van dát moment: 30 november 2026 ging `netcongestieanalyse` aan
     (4 → 3), 8 december 2026 `bedrijventerreinrapportage` (3 → 2). Een
     drempel die bij elke aangezette vlag opnieuw moet worden verlaagd, meet
     de kalender en niet de dekking — en in de tussentijd is zij rood op werk
     dat juist is gedaan.

     WAT DE DREMPEL MOEST VOORKOMEN is dat deze lus STIL leegloopt wanneer
     alle vlaggen aan staan. Dat is nu rechtstreeks gemeten: er wordt geteld
     hoeveel (pagina × uitstaand type)-paren werkelijk langs `noemtProduct()`
     zijn gegaan, en nul paren is een bevinding met die reden erbij in plaats
     van een groene toets die niets deed.

     DE UITSTAANDE VLAGGEN WORDEN GELEZEN EN NIET OPGESOMD, want een lijst
     hier zou dezelfde fout zijn in een andere vorm. Gemeten op 8 december
     2026 stonden er twee uit: portefeuillescan en appartementenrapportage. */
  let paren = 0;
  for (const b of DOORGEKOMEN) {
    const conv = b.besluit.conversie;
    const tekst = `${conv.kop} ${conv.tekst} ${conv.ctaTekst}`;
    for (const type of uit) {
      paren += 1;
      assert.equal(noemtProduct(tekst, type), false,
        `${b.kandidaat.url}: de conversietekst noemt '${type}' terwijl die vlag uit staat`);
    }
  }
  assert.ok(paren > 0,
    `deze lus heeft nul paren gekeurd (${DOORGEKOMEN.length} doorgekomen pagina's × ${uit.length} `
    + 'uitstaande vlaggen). Staan alle vlaggen aan, dan is er niets te verbieden en hoort deze '
    + 'toets te worden herzien in plaats van stil groen te blijven');
});

test('de belofte op elke pilotpagina volgt de gemeten uitgifte', () => {
  /* OMGEKEERD OP 30 NOVEMBER 2026. Deze toets eiste dat elke pilotpagina
     handmatige opvolging beloofde — terecht zolang er geen gemeten uitgifte
     was. Die is er nu, en dan is "binnen twee werkdagen" onjuist.

     De toets leest de vlag en eist dat de tekst daarbij past, welke kant de
     vlag ook op staat. Zo blijft hij betekenis houden als iemand de uitgifte
     weer uitzet. */
  const mag = CONVERSIE_AUTOMATISCH;
  for (const b of DOORGEKOMEN) {
    assert.equal(b.besluit.conversie.automatisch, mag,
      `${b.kandidaat.url}: automatisch wijkt af van de vlag`);
    if (mag) {
      assert.match(b.besluit.conversie.tekst, /direct/);
      assert.ok(!/binnen twee werkdagen/.test(b.besluit.conversie.tekst),
        `${b.kandidaat.url}: belooft nog handmatige opvolging`);
    } else {
      assert.match(b.besluit.conversie.tekst, /binnen twee werkdagen/);
    }
  }
});

test('de hoofdtekst van een pagina draagt de eigen feiten en niet alleen de opmaak', () => {
  for (const b of DOORGEKOMEN) {
    const tekst = hoofdtekstVan(b.kandidaat, b.besluit.conversie);
    const treffers = b.kandidaat.feiten.filter((f) => tekst.includes(f)).length;
    assert.ok(treffers >= 3, `${b.kandidaat.url}: maar ${treffers} feiten in de tekst`);
  }
});

test('conversieVoor geeft voor elke doorgekomen kandidaat een knop met zijn eigen herkomst mee', () => {
  for (const b of DOORGEKOMEN) {
    const c = conversieVoor(b.kandidaat);
    assert.ok(c, `${b.kandidaat.url}: geen conversieweg`);
    assert.equal(c.aan, true);
    assert.equal(c.parameters.van, b.kandidaat.url.replace(/^\//, ''));
    assert.equal(c.parameters.rapportagetype, b.kandidaat.rapportagetype);
  }
});

test('elke doorgekomen kandidaat draagt minstens één bron met url en ophaaldatum', () => {
  for (const b of DOORGEKOMEN) {
    const goed = b.kandidaat.bronnen.filter((x) => x.url && x.opgehaald);
    assert.ok(goed.length >= 1, `${b.kandidaat.url}: geen naspeurbare bron`);
  }
});

test('een kandidaat van een familie die het register AFWIJST komt nooit door', () => {
  for (const b of beslisAlles(KANDIDATEN)) {
    if (b.kandidaat.advies !== ADVIES.AFWIJZEN) continue;
    assert.notEqual(b.besluit.status, STATUS.WACHT_OP_VRIJGAVE, `${b.kandidaat.url} kwam door`);
    assert.notEqual(b.besluit.status, STATUS.GEPUBLICEERD);
  }
});

test('geen enkele gemeente- of gemeente×productkandidaat komt door', () => {
  /* De geografische as is gemeten en weerlegd. Een engine die hem opnieuw
     opbouwt, is kapot. */
  for (const b of beslisAlles(KANDIDATEN)) {
    if (!['gemeente', 'gemeente_product', 'provincie', 'netbeheerder_gemeente'].includes(b.kandidaat.familie)) continue;
    assert.notEqual(b.besluit.status, STATUS.WACHT_OP_VRIJGAVE,
      `${b.kandidaat.url} kwam door: ${b.besluit.reden}`);
  }
});

test('beslis() op een kandidaat met een kapot veld weigert in plaats van te crashen', () => {
  const b = beslis({ ...KANDIDATEN[0], feiten: null, bronnen: null, blokken: null });
  assert.ok(b.status.startsWith('GEWEIGERD'));
  assert.equal(b.poorten.length, POORTEN.length);
  for (const p of b.poorten) assert.ok(p.waarom.length > 5);
});
