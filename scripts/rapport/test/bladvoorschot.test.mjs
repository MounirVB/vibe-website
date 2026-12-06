/* ============================================================================
   TOETS — HET VOORSCHOT OP HET EERSTE BLAD
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAAND BESTAAT, en het is het stilste defect van deze ronde.

   Het eerste blad van een rapportage draagt twee dingen die geen module zijn:
   de synthetische-voorbeeldbanner (26 mm) en de leadalinea (24 mm). `renderHtml`
   reserveert die 50 mm correct via de parameter `voorschot`, en de bladvuller
   zette hem in `gebruikt` — en gooide hem in de volgende regel weg:

       if (h <= BUDGET_MM && (!huidig.length || gebruikt + h <= BUDGET_MM))

   `!huidig.length` las als "het blad is leeg". Dat is het niet: er staat 50 mm
   op. De eerste module van het eerste blad werd dus altijd geplaatst, hoe hoog
   zij ook was.

   GEMETEN GEVOLG op voorbeeld 05 (Utrechtseweg 310 Arnhem). De samenvatting
   meet 223 mm, het budget is 239 en het voorschot 50: 50 + 223 = 273 mm op een
   blad dat 257 mm hoog is. De browser mat dat blad op 310,1 mm terwijl alle
   andere bladen op 296 mm staan. De PDF kreeg een pagina ZONDER voetregel en de
   bladnummering klopte niet meer. Zes van de veertien voorbeelden faalden zo.

   WAAROM HET ZO LANG ONZICHTBAAR BLEEF. Zolang de samenvatting onder de 189 mm
   bleef (239 − 50), liep het blad niet over en dekte de 18 mm speling van
   BUDGET_MM de rest. De marge was dus geen marge maar een toevalligheid. Pas
   toen er één kerncijfer bij kwam, kwam de som boven de 257 uit.

   DEZE TOETS MEET DE VULLER DIRECT en niet via een PDF. De PDF-poort ving het
   defect wel, maar pas nadat het document al was gemaakt, en alleen op de
   voorbeeldenset — een echte klantaanvraag met een iets vollere samenvatting
   zou hetzelfde document opleveren zonder dat iemand het zag.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { bladenVoor, BLADVULLER_BUDGET_MM } from '../render.mjs';

/** Een module met een gemeten hoogte en n blokken. */
function mod(sleutel, blokken = 2) {
  return {
    sleutel,
    naam: sleutel,
    blokken: Array.from({ length: blokken }, (_, i) => ({
      soort: 'voorbehoud', kop: `blok ${i}`, tekst: 'x'.repeat(200),
    })),
  };
}

/** De gemeten-tabel zoals `meetSectiehoogtes()` hem levert. */
function gemetenVan(sleutel, totaal, blokhoogtes) {
  const uit = { [sleutel]: totaal };
  blokhoogtes.forEach((h, i) => { uit[`${sleutel}#${i}`] = h; });
  return uit;
}

/* HET BUDGET KOMT UIT DE VULLER EN STAAT HIER NIET VASTGEPIND. Hier stond
   `const BUDGET = 239`. Die 239 was de bladhoogte minus een RESERVE, en die
   reserve is in deze repository een nagemeten grootheid: zodra zij op grond van
   een meting verschuift, viel deze toets om op precies de verbetering die zij
   moest bewaken — "de grens zit op BUDGET minus voorschot" werd gemeten tegen
   een grens die niet meer bestond. De EIGENSCHAP is dat de grens op het budget
   van de vuller min het voorschot ligt; het getal erachter is zijn zaak. */
const BUDGET = BLADVULLER_BUDGET_MM;
const VOORSCHOT = 50; // de banner (26) plus de leadalinea (24)

describe('het voorschot telt mee bij de EERSTE module', () => {
  test('een module die naast het voorschot niet past, komt niet ongebroken op blad 1', () => {
    /* 223 mm naast 50 mm voorschot is 273 op een blad van 257. Dit is de
       gemeten stand van voorbeeld 05. */
    const m = mod('samenvatting', 4);
    const gemeten = gemetenVan('samenvatting', 223, [48, 58, 53, 53]);
    const bladen = bladenVoor([m], VOORSCHOT, gemeten);

    const opBlad1 = bladen[0] || [];
    const eerste = opBlad1.find((x) => x.module.sleutel === 'samenvatting');
    assert.ok(eerste, 'de samenvatting hoort wel op blad 1 te BEGINNEN');
    assert.ok(Array.isArray(eerste.blokken),
      'zij hoort GESPLITST te zijn: `blokken: null` betekent "in haar geheel", en dan is '
      + `${VOORSCHOT} + 223 = ${VOORSCHOT + 223} mm op een blad van 257 mm — precies het defect`);
    assert.ok(eerste.blokken.length < 4,
      'een "splitsing" die alle vier de blokken op blad 1 laat, is geen splitsing');

    /* En wat er op blad 1 staat, past naast het voorschot. `blokken` draagt
       de BLOKKEN zelf en geen indexen, dus de hoogte komt via hun plaats in
       de oorspronkelijke modulelijst. */
    const hoogteOpBlad1 = eerste.blokken.reduce(
      (n, b) => n + (gemeten[`samenvatting#${m.blokken.indexOf(b)}`] || 0), 0);
    assert.ok(VOORSCHOT + hoogteOpBlad1 <= BUDGET,
      `blad 1 draagt ${VOORSCHOT} + ${hoogteOpBlad1} = ${VOORSCHOT + hoogteOpBlad1} mm en het budget is ${BUDGET}`);
  });

  test('zonder voorschot past dezelfde module wél in haar geheel', () => {
    /* De tegenproef, en zij is nodig: een vuller die ALLES splitst is net zo
       fout. 223 ≤ 239, dus op een leeg blad blijft de module bij elkaar. */
    const m = mod('samenvatting', 4);
    const gemeten = gemetenVan('samenvatting', 223, [48, 58, 53, 53]);
    const bladen = bladenVoor([m], 0, gemeten);
    assert.equal(bladen[0][0].blokken, null,
      'op een werkelijk leeg blad hoort de module in haar geheel te blijven');
  });

  test('een module die ook naast het voorschot past, blijft bij elkaar', () => {
    /* 150 + 50 = 200 ≤ 239. Deze haak bewaakt dat de correctie niet te hard
       is toegeslagen: hij zou de vuller kunnen laten splitsen waar dat niet
       nodig is, en dan wordt elk document een blad langer. */
    const m = mod('samenvatting', 3);
    const gemeten = gemetenVan('samenvatting', 150, [50, 50, 50]);
    const bladen = bladenVoor([m], VOORSCHOT, gemeten);
    assert.equal(bladen[0][0].blokken, null);
  });

  test('de grens zit precies op BUDGET minus voorschot', () => {
    const grens = BUDGET - VOORSCHOT; // geen getal: wat de vuller er zelf van maakt
    const past = bladenVoor([mod('a', 3)], VOORSCHOT, gemetenVan('a', grens, [63, 63, 63]));
    assert.equal(past[0][0].blokken, null, `${grens} mm hoort er precies naast te passen`);

    const net = bladenVoor([mod('b', 3)], VOORSCHOT, gemetenVan('b', grens + 1, [63, 63, 64]));
    assert.ok(Array.isArray(net[0][0].blokken),
      `${grens + 1} mm hoort niet meer te passen; één millimeter te veel is nog steeds te veel`);
  });
});

describe('wat de correctie NIET mag doen', () => {
  test('zij voegt geen leeg eerste blad toe', () => {
    /* De oude `nieuwBlad()` zette met een lege `huidig` alleen `gebruikt` op
       nul — waarmee het voorschot een tweede keer verdween. Een versie die in
       plaats daarvan een LEEG blad wegduwt, is net zo fout: dan opent het
       document met een blad waar alleen de leadalinea op staat. */
    const bladen = bladenVoor([mod('samenvatting', 4)], VOORSCHOT,
      gemetenVan('samenvatting', 223, [48, 58, 53, 53]));
    assert.ok((bladen[0] || []).length > 0, 'blad 1 is leeg');
  });

  test('een module met ÉÉN blok die niet past, loopt niet in stilte over', () => {
    /* Een enkel blok kan niet gesplitst worden. Dan is overlopen
       onvermijdelijk — maar het moet dan wel zichtbaar zijn dat de module op
       blad 1 begint, zodat de PDF-poort het verschil tussen bladen en
       pagina's meldt in plaats van dat de vuller stil iets anders doet. */
    const m = { sleutel: 'eenblok', naam: 'eenblok', blokken: [{ soort: 'voorbehoud', tekst: 'x'.repeat(4000) }] };
    const bladen = bladenVoor([m], VOORSCHOT, gemetenVan('eenblok', 230, [230]));
    assert.ok(bladen.length >= 1);
    const alles = bladen.flat().map((x) => x.module.sleutel);
    assert.ok(alles.includes('eenblok'), 'de module mag niet verdwijnen');
  });

  test('de volgende modules merken niets van het voorschot', () => {
    /* Het voorschot hoort bij blad 1 en gaat niet mee naar blad 2. Zou
       `gebruikt` blijven staan, dan zou elk volgend blad 50 mm kwijt zijn. */
    const a = mod('a', 1);
    const b = mod('b', 1);
    const gemeten = { ...gemetenVan('a', 200, [200]), ...gemetenVan('b', 230, [230]) };
    const bladen = bladenVoor([a, b], VOORSCHOT, gemeten);
    /* b van 230 mm hoort op een eigen, LEEG blad te passen (230 ≤ 239). */
    const bladMetB = bladen.find((g) => g.some((x) => x.module.sleutel === 'b'));
    assert.ok(bladMetB, 'b staat nergens');
    const bOpBlad = bladMetB.find((x) => x.module.sleutel === 'b');
    assert.equal(bOpBlad.blokken, null,
      'b hoort op een leeg blad in haar geheel te passen; is zij gesplitst, dan reist het '
      + 'voorschot mee naar blad 2 en raakt elk blad 50 mm kwijt');
  });
});
