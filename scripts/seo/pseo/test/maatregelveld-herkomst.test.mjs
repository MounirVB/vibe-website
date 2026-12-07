/* ============================================================================
   TOETSEN — HET MAATREGELVELD VAN DE TWEE REGISTERS DIE HET NIET HADDEN
   ----------------------------------------------------------------------------
   Controle 7 van §24 ('Interne links') hield op 5 december 2026 vier van de elf
   geschreven pagina's tegen. Twee van die vier vielen om op hetzelfde gebrek:
   /transportvormen/gto-liander haalde 5 links en /subsidies/eia 4, waar de
   ondergrens 6 is, omdat hun EIGEN register geen veld droeg dat een rij aan een
   maatregel koppelt. `data/wetgeving/verplichtingen.json` had dat veld al —
   `relevante_oplossingen`, in exact de twaalf `PRODUCTSLEUTELS` — en
   data/netbeheerders/transportvormen.json en data/subsidies/regelingen.json
   niet. Zij dragen het nu.

   DE HELE VRAAG IS: HOE WEET IEMAND DAT DIE MAATREGEL NIET VERZONNEN IS?
   Een gegokte maatregel is erger dan een ontbrekende, want hij stuurt een
   interne link de verkeerde kant op en §22 verbiedt juist een link die er
   alleen staat om aan een aantal te komen. Daarom dragen beide registers naast
   de lijst een `relevante_oplossingen_grond`, en toetsen de regels hieronder
   de HERKOMST en niet de uitkomst:

     A · elk citaat in de grond staat LETTERLIJK in de bewijsvelden van die rij;
     B · elke maatregel wordt gedekt door het productsignaal van
         scripts/seo/classificeer.mjs op die bewijsvelden;
     C · een niet-lege lijst draagt minstens één citaat;
     D · de maatregel bereikt werkelijk de linkbouwer via `kandidaat.product`.

   GEEN ENKELE ASSERTIE NOEMT EEN AANTAL, EEN SLEUTEL OF EEN ROUTE. Zou er
   morgen een transportvorm bij komen, een regeling verlopen of een bron een
   maatregel anders noemen, dan horen de getallen te bewegen en deze toetsen
   niet. Wat vastligt is de eigenschap: wat in de lijst staat, staat ook in de
   bron van diezelfde rij.

   DE DERDE ASYMMETRIE IS GEMETEN EN STAAT IN EEN EIGEN TOETS. De dertien rijen
   van het verplichtingenregister dragen GEEN grond, en hun maatregelen zijn
   met de productsignalen niet uit hun eigen criteriatekst terug te vinden: dat
   register koppelt een verplichting aan de maatregelen waarmee eraan te voldoen
   valt, en dat is een redactioneel oordeel over naleving in plaats van een
   citaat uit een bronpagina. Dat is geen gebrek dat deze ronde repareert — het
   register is hier geen bezit — maar het mag ook niet stil verdwijnen, want
   anders zou iemand denken dat regel A over alle drie de registers gaat.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  WORTEL, MAATREGELREGISTERS, brontekstVan, maatregelenVan, maatregelpostVan,
  transportvormen, subsidieregelingen,
} from '../entiteiten.mjs';
import { PRODUCTSLEUTELS, productsignaalVuurt } from '../../classificeer.mjs';

/* De twee registers die in deze ronde een maatregelveld MET grond hebben
   gekregen. De namen komen uit `MAATREGELREGISTERS` en niet uit een tweede
   lijst hier, zodat een register erbij ook hier opduikt. */
const MET_GROND = ['transportvorm', 'subsidieregeling'];

function rijenVan(naam) {
  const spec = MAATREGELREGISTERS[naam];
  assert.ok(spec, `${naam} staat niet in MAATREGELREGISTERS`);
  const j = JSON.parse(readFileSync(join(WORTEL, ...spec.pad), 'utf8'));
  const rijen = j[spec.lijst] || [];
  assert.ok(rijen.length > 0, `${naam}: het register is leeg; dan toetst dit niets`);
  return rijen.map((r) => ({
    sleutel: r.sleutel,
    rij: r,
    bron: brontekstVan(r, spec.bewijsvelden),
    ...maatregelpostVan(naam, j, r),
  }));
}

/* Een citaat is een stuk tussen dubbele aanhalingstekens dat lang genoeg is om
   een zin te heten. De ondergrens houdt losse woorden als `"ja"` buiten de
   regel; een citaat van acht tekens is al niet per ongeluk gelijk. */
const citaten = (grond) => [...String(grond || '').matchAll(/"([^"]{8,})"/g)].map((m) => m[1]);

/* ========================================================================== */

test('beide registers dragen het maatregelveld op elke rij, met een grond', () => {
  for (const naam of MET_GROND) {
    for (const r of rijenVan(naam)) {
      assert.equal(r.aanwezig, true,
        `${naam}/${r.sleutel} draagt geen maatregellijst — zie MAATREGELREGISTERS.${naam}`);
      assert.equal(typeof r.grond, 'string',
        `${naam}/${r.sleutel} draagt geen grond bij zijn maatregellijst`);
      assert.ok(r.grond.trim().length > 20,
        `${naam}/${r.sleutel}: de grond zegt te weinig om een reden te heten`);
    }
  }
});

test('elke maatregel is een productsleutel van de classificatie en geen eigen woord', () => {
  /* Een waarde buiten het vocabulaire zou in `OPLOSSINGSROUTE_PER_PRODUCT`
     worden opgezocht, daar niets vinden en geen link opleveren — een stille
     nul. Zie `maatregelenVan()`. */
  for (const naam of MET_GROND) {
    for (const r of rijenVan(naam)) {
      assert.deepEqual(r.onbekend, [],
        `${naam}/${r.sleutel} noemt een maatregel die geen productsleutel is`);
      for (const p of r.product) {
        assert.ok(PRODUCTSLEUTELS.includes(p), `${naam}/${r.sleutel}: ${p}`);
      }
    }
  }
});

test('elk citaat in de grond staat letterlijk in de bewijsvelden van diezelfde rij', () => {
  /* REGEL A, EN DIT IS DE GRENDEL VAN §22. Een grond die een zin aanhaalt die
     niet in de rij staat, is een reden die ergens anders vandaan komt — en dan
     is de maatregel niet uit DEZE bron vastgesteld. Deze toets heeft tijdens
     het schrijven van het register twee echte fouten gevonden: een citaat met
     'wooncooperatie' terwijl de bron 'wooncoöperatie' zegt, en een citaat uit
     `doelgroep.grond` (meetverantwoording) in plaats van uit `doelgroep.tekst`
     (brontekst). */
  let getoetst = 0;
  for (const naam of MET_GROND) {
    for (const r of rijenVan(naam)) {
      for (const c of citaten(r.grond)) {
        assert.ok(r.bron.includes(c),
          `${naam}/${r.sleutel}: het citaat ${JSON.stringify(c)} staat niet in de bewijsvelden `
          + 'van deze rij');
        getoetst += 1;
      }
    }
  }
  assert.ok(getoetst > 0, 'geen enkele grond draagt een citaat; dan toetst deze regel niets');
});

test('een rij met een maatregel draagt minstens één citaat uit zijn eigen bron', () => {
  /* REGEL C. Zonder deze regel zou een maatregel met een vrij geformuleerde
     reden erdoor komen, en dan toetst regel A niets meer. */
  let metMaatregel = 0;
  for (const naam of MET_GROND) {
    for (const r of rijenVan(naam)) {
      if (!r.product.length) continue;
      metMaatregel += 1;
      assert.ok(citaten(r.grond).length > 0,
        `${naam}/${r.sleutel} noemt ${JSON.stringify(r.product)} zonder één citaat uit zijn bron`);
    }
  }
  assert.ok(metMaatregel > 0,
    'geen enkele rij draagt een maatregel; dan meet dit de toevoeging niet');
});

test('elke maatregel wordt gedekt door het productsignaal op de eigen bewijsvelden', () => {
  /* REGEL B. Hier komt het vocabulaire van de classificatie en het vocabulaire
     van het register bij elkaar: een maatregel mag alleen in de lijst staan als
     het signaal waarmee de classificatie bepaalt óf een pagina dat product
     raakt, op de brontekst van deze rij vuurt. Eén tabel, twee lezers.

     DE REGEL IS EENRICHTINGSVERKEER, en dat is een gemeten keuze. Vuurt een
     signaal, dan HOEFT de maatregel er niet te staan: bij ZonBalans vuurt
     `batterij` op een voorwaarde die de batterij juist UITSLUIT, en bij de
     SDE++ vuurt `klimaat` op het woord Klimaattransitie in de regelingsnaam.
     Beide staan met die reden niet in de lijst. Wat verboden is, is de andere
     kant op: een maatregel zonder enig spoor in de eigen bron. */
  for (const naam of MET_GROND) {
    for (const r of rijenVan(naam)) {
      for (const p of r.product) {
        assert.ok(productsignaalVuurt(p, r.bron),
          `${naam}/${r.sleutel}: de maatregel '${p}' heeft geen spoor in de bewijsvelden van `
          + 'deze rij — het productsignaal van de classificatie vuurt er niet op');
      }
    }
  }
});

test('een rij zonder bewijsvelden kan geen maatregel dragen', () => {
  for (const naam of MET_GROND) {
    for (const r of rijenVan(naam)) {
      if (r.bron.trim().length) continue;
      assert.deepEqual(r.product, [],
        `${naam}/${r.sleutel} draagt een maatregel terwijl er geen gemeten brontekst is`);
    }
  }
});

/* ========================================================================== */

test('de maatregel van het register bereikt het product van de entiteit', () => {
  /* REGEL D, EN DIT IS DE MUTATIEPROEF. Zonder de vereniging in
     `transportvormen()` en zonder `maatregelenVan(r)` in de
     subsidieregelingfamilie is dit rood voor elke rij die een maatregel noemt —
     precies het gebrek dat deze ronde repareerde: het veld bestond straks wel,
     maar `interneLinksVoor()` las het niet.

     DE VERWACHTING KOMT UIT HET BESTAND. Er staat hier geen lijst sleutels en
     geen aantal; per entiteit wordt de eigen registerrij opgezocht. */
  const paren = [
    ['transportvorm', transportvormen(), 'sleutel'],
    ['subsidieregeling', subsidieregelingen(), 'registersleutel'],
  ];
  let gedekt = 0;
  for (const [naam, entiteiten, sleutelveld] of paren) {
    const perSleutel = new Map(rijenVan(naam).map((r) => [r.sleutel, r]));
    assert.ok(entiteiten.length > 0, `${naam}: geen entiteiten; dan toetst dit niets`);
    for (const e of entiteiten) {
      const r = perSleutel.get(e[sleutelveld]);
      assert.ok(r, `${naam}/${e[sleutelveld]} hoort bij geen registerrij`);
      for (const p of r.product) {
        assert.ok((e.product || []).includes(p),
          `${naam}/${r.sleutel}: het register noemt '${p}' maar de entiteit draagt `
          + `${JSON.stringify(e.product)}`);
        gedekt += 1;
      }
    }
  }
  assert.ok(gedekt > 0, 'geen enkele maatregel is doorgegeven; dan meet dit de reparatie niet');
});

/* ========================================================================== */

test('het verplichtingenregister draagt GEEN grond, en dat is gemeten en geen aanname', () => {
  /* De reden staat in de kop van dit bestand. Deze toets bestaat zodat de
     asymmetrie niet stil kan omklappen: zou daar wél een grond komen, dan hoort
     dat register in `MET_GROND` en gelden regel A tot C ook daar. */
  const spec = MAATREGELREGISTERS.verplichting;
  const j = JSON.parse(readFileSync(join(WORTEL, ...spec.pad), 'utf8'));
  const rijen = j[spec.lijst] || [];
  assert.ok(rijen.length > 0, 'het verplichtingenregister is leeg');
  for (const v of rijen) {
    assert.equal(maatregelpostVan('verplichting', j, v).grond, undefined,
      `${v.sleutel} draagt nu wél een grond; zet 'verplichting' in MET_GROND en toets hem mee`);
  }
  /* En het veld zelf staat er wel, in hetzelfde vocabulaire. Dat is wat de
     twee andere registers hebben nagevolgd. */
  let metMaatregel = 0;
  for (const v of rijen) {
    assert.deepEqual(maatregelenVan(v).onbekend, [], `${v.sleutel} noemt een onbekende maatregel`);
    if (maatregelenVan(v).product.length) metMaatregel += 1;
  }
  assert.ok(metMaatregel > 0, 'geen enkele verplichting noemt een maatregel');
});
