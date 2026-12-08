/* ============================================================================
   TOETSEN — DE FAMILIE `subsidieregeling`, DE TWAALFDE
   ----------------------------------------------------------------------------
   Waarom zij bestaat staat in FAMILIES in entiteiten.mjs: het entiteitregister
   draagt rijen met BOUWEN of PROEF waarvoor deze engine geen familie had, en
   over zo'n rij kon de engine niets zeggen — ook niet dat zij mag. Drie van die
   rijen (EIA, SPRILA, Flex-e) hebben een gemeten bron in deze repository:
   data/subsidies/regelingen.json.

   WAT HIER WORDT GETOETST IS DE REGEL EN NIET DE TELLING. Geen enkele assertie
   hieronder legt vast hoeveel regelingen er zijn, hoeveel er doorkomen of welke
   dat zijn. Dat is met opzet: een achtste regeling in het register, of een rij
   die van UITSTELLEN naar BOUWEN gaat, hoort de uitkomst te veranderen zonder
   dat een toets daarvoor hoeft te worden bijgeschreven. Wat vast ligt:

     · elke regeling uit het register wordt óf een entiteit óf staat met een
       reden in de overslaanlijst — nooit stil weg;
     · de registerrij per regeling bestaat werkelijk in het entiteitregister;
     · P1_VRAAGBEWIJS laat precies de adviezen BOUWEN en PROEF door, en de
       andere drie uitkomsten weigert hij elk met hun eigen reden;
     · een VERLOPEN uitspraak levert géén pagina op. Dat is het
       acceptatiecriterium van SUB-01 ("een verstreken termijn mag niet als
       actueel gelden") en het wordt hier met een eigen register gemeten, want
       het echte register draagt vandaag geen verlopen regeling;
     · de bronrechten van de familie zijn gemeten en komen uit RECHTEN.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import {
  WORTEL, FAMILIES, SUBSIDIE_REGISTERRIJ, NIET_SAMENSTELBAAR_SUBSIDIE, ADVIES,
  subsidieregelingen, overgeslagenSubsidieregelingen, entiteitregister, adviesVoor,
} from '../entiteiten.mjs';
import { alleKandidaten } from '../kandidaten.mjs';
import { p1Vraagbewijs, beslisAlles, STATUS } from '../besluit.mjs';
import { RECHTENSLEUTELS_PER_FAMILIE, bronrechtenVan } from '../publicatiegereed.mjs';
import { laadRegelingen, REGELINGSTAND, beoordeelRegeling } from '../../../rapport/subsidieregelingen.mjs';

/* DE PEILDATUM STAAT VAST. Een toets die `new Date()` laat beslissen over een
   loketstand, verandert van kleur op 19 december zonder dat er code verandert —
   dan is zij een kalender en geen toets. */
const NU = '2026-12-05';

const REGISTER = laadRegelingen();
const ENTITEITEN = subsidieregelingen({ peildatum: NU });
const KANDIDATEN = alleKandidaten().filter((k) => k.familie === 'subsidieregeling');

/* ========================================================================== */

test('de familie bestaat, met een bron en een subjectmodule', () => {
  const f = FAMILIES.subsidieregeling;
  assert.ok(f, 'FAMILIES draagt geen subsidieregeling');
  assert.equal(f.bron, 'data/subsidies/regelingen.json');
  assert.equal(f.subjectmodule, 'subsidies');
  /* De registerrij hangt aan de REGELING en niet aan de familie; staat hij hier
     toch, dan krijgen alle regelingen hetzelfde advies. */
  assert.equal(f.registerrij, null);
});

test('elke regeling uit het register wordt een entiteit of staat met een reden in de overslaanlijst', () => {
  const overgeslagen = overgeslagenSubsidieregelingen({ peildatum: NU });
  const uitEntiteiten = new Set(ENTITEITEN.map((e) => e.registersleutel));
  const uitOvergeslagen = new Set(overgeslagen.map((o) => o.sleutel));
  for (const r of REGISTER.regelingen) {
    const erin = uitEntiteiten.has(r.sleutel);
    const over = uitOvergeslagen.has(r.sleutel);
    assert.ok(erin !== over,
      `${r.sleutel} staat ${erin && over ? 'in beide lijsten' : 'in geen van beide lijsten'}`);
  }
  /* TWEE REDENEN OM OVER TE SLAAN, EN ZIJ ZIJN NIET HETZELFDE SOORT BESLUIT.
     `NIET_SAMENSTELBAAR_SUBSIDIE` zegt: van deze regeling is geen pagina te
     maken, want haar uitspraak is verlopen. `GEEN_GEMETEN_INHOUD` zegt: de BRON
     draagt te weinig om een pagina te rechtvaardigen — geen loketstand, geen
     bedrag, geen budget. De vervolgstap is tegengesteld: de ene vraagt een
     nieuwe meting van het loket, de andere vraagt dat iemand de regelingstekst
     leest en het register vult.

     EEN REGELING DIE AL EEN PAGINA HEEFT, STAAT HIER NIET. Die krijgt de ROUTE
     van die pagina en wordt door P3_KANNIBALISATIE geweigerd met URL_BESTAAT —
     zichtbaar in het poortverslag in plaats van weg uit de telling. Gemeten op
     8 december 2026: zonder die routecorrectie zette de ketenrun
     /subsidies/sde naast het bestaande /subsidies/sde-plus-plus. */
  const REDENEN = new Set([NIET_SAMENSTELBAAR_SUBSIDIE, 'GEEN_GEMETEN_INHOUD']);
  for (const o of overgeslagen) {
    assert.ok(o.waarom, `${o.sleutel} is overgeslagen zonder reden`);
    assert.ok(REDENEN.has(o.reden), `${o.sleutel}: onbekende overslaanreden '${o.reden}'`);
  }
});

test('elke registerrij die een regeling noemt, bestaat werkelijk in het entiteitregister', () => {
  const namen = new Set(entiteitregister().adviezen.map((a) => a.naam));
  for (const [sleutel, rij] of Object.entries(SUBSIDIE_REGISTERRIJ)) {
    if (!rij) continue;
    assert.ok(namen.has(rij), `regeling ${sleutel} noemt een rij die niet bestaat: ${rij}`);
  }
});

test('de sleutels van de tabel zijn precies de sleutels van het register', () => {
  /* EEN REGELING DIE NIET IN DE TABEL STAAT KRIJGT `undefined` EN DUS ONGEMETEN,
     en dat leest als 'wij hebben de zoekvraag niet gemeten' terwijl de
     werkelijkheid 'iemand vergat een regel' is. Die twee zijn niet hetzelfde en
     daarom hoort de tabel compleet te zijn — met een expliciete `null` waar er
     werkelijk geen rij is. */
  assert.deepEqual(
    Object.keys(SUBSIDIE_REGISTERRIJ).sort(),
    REGISTER.regelingen.map((r) => r.sleutel).sort()
  );
});

/* ========================================================================== */

test('P1 laat precies BOUWEN en PROEF door, en weigert de andere drie elk met hun eigen reden', () => {
  /* DE REGEL EN NIET DE UITKOMST PER REGELING. Wat het register adviseert mag
     morgen anders zijn; wat niet mag veranderen is dat alleen een positief
     advies passeert. De weigeringsredenen worden apart getoetst omdat een
     AFWIJZEN-weigering en een ONGEMETEN-weigering een tegengestelde
     vervolgstap vragen: de een zegt 'niet bouwen', de ander 'eerst meten'. */
  assert.ok(KANDIDATEN.length > 0, 'er zijn geen subsidiekandidaten; dan toetst dit niets');
  for (const k of KANDIDATEN) {
    const p1 = p1Vraagbewijs(k);
    const positief = k.advies === ADVIES.BOUWEN || k.advies === ADVIES.PROEF;
    assert.equal(p1.ok, positief, `${k.url} (${k.advies}): P1 zegt ${p1.ok} — ${p1.waarom}`);

    /* `meting` DRAAGT DE METING EN NIET HET GELDENDE ADVIES. Hier stond
       `p1.meting.advies === k.advies`, en dat was waar zolang advies en meting
       hetzelfde ding waren. Sinds 8 december 2026 is `advies` wat er GELDT en
       de meting wat er is GEMETEN — voor deze familie is dat ONGEMETEN, want
       'subsidieregeling' heeft geen rij in het entiteitregister. Zou de poort
       hier BOUWEN rapporteren onder de sleutel `meting`, dan stond er een
       meting in het verslag die niemand heeft gedaan. */
    const meting = adviesVoor(k.registerrij).rij;
    const gemeten = meting ? meting.advies : ADVIES.ONGEMETEN;
    assert.equal(p1.meting.advies, gemeten,
      `${k.url}: P1 rapporteert '${p1.meting.advies}' als meting, gemeten is '${gemeten}'`);
    if (gemeten !== k.advies) {
      assert.ok(p1.besluit,
        `${k.url}: het geldende advies '${k.advies}' wijkt af van de meting '${gemeten}' zonder `
        + 'dat P1 een besluit noemt. Dan is de afwijking onnaspeurbaar.');
      assert.equal(p1.besluit.advies, k.advies);
      assert.ok(p1.besluit.opdracht.startsWith('docs/'));
    }
    if (positief) continue;
    const verwacht = {
      [ADVIES.AFWIJZEN]: /wijst de soort .* AF/,
      [ADVIES.UITSTELLEN]: /op UITSTELLEN/,
      [ADVIES.ONGEMETEN]: /geen rij in het entiteitregister/,
    }[k.advies];
    assert.ok(verwacht, `${k.url}: onbekend advies ${k.advies}`);
    assert.match(p1.waarom, verwacht, `${k.url} (${k.advies}): ${p1.waarom}`);
  }
});

test('het advies van een kandidaat is het advies van zijn registerrij', () => {
  for (const k of KANDIDATEN) {
    assert.equal(k.advies, adviesVoor(k.registerrij).advies, k.url);
  }
});

/* ========================================================================== */

test('een VERLOPEN uitspraak levert geen pagina op, maar een reden', () => {
  /* HET ACCEPTATIECRITERIUM VAN SUB-01, MET EEN EIGEN REGISTER GEMETEN. Het
     echte register draagt op de peildatum geen verlopen regeling, dus zou een
     toets op de echte bron deze tak nooit raken en altijd groen zijn — een
     poort die niets meet. Dit register is een KOPIE van het echte met één
     verandering: het eerste loket heet OPEN terwijl zijn sluitingsdatum ver
     vóór de peildatum ligt. Dat is precies het geval dat `beoordeelRegeling()`
     VERLOPEN noemt. */
  const map = mkdtempSync(join(tmpdir(), 'pseo-subsidie-'));
  const pad = join(map, 'regelingen.json');
  const ruw = JSON.parse(readFileSync(join(WORTEL, 'data', 'subsidies', 'regelingen.json'), 'utf8'));
  const slachtoffer = ruw.regelingen[0];
  slachtoffer.loket.stand = 'OPEN';
  slachtoffer.loket.open_van = '2020-01-01';
  slachtoffer.loket.open_tot = '2020-12-31';
  slachtoffer.erkend_verlopen = null;
  writeFileSync(pad, `${JSON.stringify(ruw, null, 2)}\n`);

  /* Eerst de meting zelf: het oordeel moet werkelijk VERLOPEN zijn, anders
     toetst de rest hieronder een andere tak dan hij denkt. */
  assert.equal(beoordeelRegeling(slachtoffer, NU).stand, REGELINGSTAND.VERLOPEN);

  const entiteiten = subsidieregelingen({ peildatum: NU, registerpad: pad });
  const over = overgeslagenSubsidieregelingen({ peildatum: NU, registerpad: pad });
  assert.equal(entiteiten.some((e) => e.registersleutel === slachtoffer.sleutel), false,
    `${slachtoffer.sleutel} is verlopen en levert tóch een entiteit op`);
  const reden = over.find((o) => o.sleutel === slachtoffer.sleutel);
  assert.ok(reden, `${slachtoffer.sleutel} is verlopen en staat niet in de overslaanlijst`);
  assert.equal(reden.reden, NIET_SAMENSTELBAAR_SUBSIDIE);
  assert.match(reden.waarom, /sluitingsdatum/);
  /* En de andere regelingen zijn er nog: één verlopen loket haalt de hele
     familie niet onderuit. */
  assert.ok(entiteiten.length > 0, 'één verlopen regeling heeft de hele familie leeggemaakt');
});

/* ========================================================================== */

test('de bronrechten van de familie zijn gemeten en komen uit RECHTEN', () => {
  const sleutels = RECHTENSLEUTELS_PER_FAMILIE.subsidieregeling;
  assert.ok(sleutels && sleutels.length, 'de familie noemt geen enkele bronsleutel');
  for (const k of KANDIDATEN) {
    const r = bronrechtenVan(k);
    assert.equal(r.ok, true, `${k.url}: geen gemeten rechtspositie — ${r.waarom}`);
    for (const post of r.posten) {
      assert.ok(post.licentie, `${k.url}: post ${post.sleutel} draagt geen licentieregel`);
    }
  }
});

test('elke subsidiekandidaat draagt ten minste één bron met url en ophaaldatum', () => {
  /* P2_EIGEN_INHOUD eist dat. Deze toets meet het bij de BRON en niet bij de
     poort, zodat een kandidaat die de poort ooit op een andere manier haalt niet
     stil zonder naspeurbare bron kan eindigen. */
  for (const k of KANDIDATEN) {
    const naspeurbaar = (k.bronnen || []).filter((b) => b.url && b.opgehaald);
    assert.ok(naspeurbaar.length >= 1, `${k.url}: geen bron met zowel url als ophaaldatum`);
    for (const b of naspeurbaar) assert.match(b.url, /^https?:\/\//, `${k.url}: '${b.url}'`);
  }
});

test('geen enkele subsidiekandidaat bereikt GEPUBLICEERD', () => {
  /* "Publiceer niet zelfstandig". De stand GEPUBLICEERD vraagt een regel in
     data/seo/publicatiebesluit.json en een INDEX-regel in routes.json, en deze
     engine schrijft geen van beide. */
  for (const { kandidaat, besluit } of beslisAlles(KANDIDATEN, { nu: NU })) {
    assert.notEqual(besluit.status, STATUS.GEPUBLICEERD, kandidaat.url);
  }
});
