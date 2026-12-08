/* ============================================================================
   TOETSEN — DE PUBLICATIEBATCH EN HET PLAFOND VAN HET ENTITEITREGISTER
   ----------------------------------------------------------------------------
   §24 vraagt "ontwikkel concrete eerste publicatiebatches" en "maak iedere batch
   lokaal volledig publicatiegereed". Dat eerste bestond niet: `pilot.mjs`
   leverde één ongedeelde stapel, en over een stapel is de tweede vraag niet te
   beantwoorden. `batches.mjs` maakt de batch tot de eenheid waarop het
   entiteitregister zijn advies al geeft — de REGISTERRIJ.

   GEEN ENKELE ASSERTIE HIERONDER PINT EEN AANTAL. Niet het aantal batches, niet
   het aantal pagina's, niet welke rij waar staat. Dat is hier geen stijlregel
   maar de les van deze week: een toets die een aantal vastpint, houdt de
   reparatie tegen die hij moest bewaken. Een familie erbij hoort het aantal
   batches te verhogen en de lijst zonder familie te verkorten; precies dat is
   op 5 december 2026 gebeurd.

   WAT ER DAN WEL VASTLIGT, zijn vier regels die niet mogen verschuiven:
     1 · elke goedgekeurde pagina zit in precies één batch;
     2 · een batch heet PUBLICATIEGEREED dan en slechts dan als ELK lid alle
         twaalf controles van §24 haalt — geen gedeeltelijke vrijgave;
     3 · een PROEF-rij levert hoogstens één pagina, want zo staat het in het
         register ("bouw er precies een en meet"), en een tweede gooit;
     4 · `gepubliceerd` is nul, en dat staat als veld in de uitkomst in plaats
         van dat een lezer het uit de afwezigheid van iets moet opmaken.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  beoordeelBatches, plafondVoor, BATCHSTAND_NAAM,
  ZONDER_REGISTERRIJ,
} from '../batches.mjs';
import { registerplafond, rijenZonderFamilie, ADVIES, entiteitregister } from '../entiteiten.mjs';
import { alleKandidaten } from '../kandidaten.mjs';
import { beslisAlles, STATUS } from '../besluit.mjs';
import {
  CONTROLES_24, controleerBatch, interneLinksVoor,
} from '../publicatiegereed.mjs';
import { paginaHtml } from '../pagina.mjs';

const NU = '2026-12-05';

/* De goedgekeurde kandidaten, gerenderd zoals `pilot.mjs --publicatiegereed`
   ze neerzet. Eén keer, want de rendering kost een seconde per pagina. */
let _batch = null;
function batch() {
  if (_batch) return _batch;
  const besluiten = beslisAlles(alleKandidaten(), { nu: NU });
  const rijen = [];
  for (const b of besluiten) {
    if (b.besluit.status !== STATUS.WACHT_OP_VRIJGAVE
      && b.besluit.status !== STATUS.GEPUBLICEERD) continue;
    const links = interneLinksVoor(b.kandidaat);
    rijen.push({
      kandidaat: b.kandidaat,
      besluit: b.besluit,
      html: paginaHtml(b.kandidaat, b.besluit, b.besluit.conversie, {
        publicatiegereed: true, interneLinks: links,
      }),
    });
  }
  const controle = controleerBatch(rijen, { publicatiegereed: true });
  _batch = { rijen, controle, uitslag: beoordeelBatches(rijen, controle) };
  return _batch;
}

/* ============================================================ DE BATCHES */

test('elke goedgekeurde pagina zit in precies één batch', () => {
  const { rijen, uitslag } = batch();
  assert.ok(rijen.length > 0, 'er is geen enkele goedgekeurde pagina; dan toetst dit niets');
  const uitBatches = uitslag.batches.flatMap((b) => b.leden.map((l) => l.url));
  assert.equal(uitBatches.length, new Set(uitBatches).size, 'een pagina zit in twee batches');
  assert.deepEqual(uitBatches.slice().sort(), rijen.map((r) => r.kandidaat.url).sort());
  assert.equal(uitslag.paginas_totaal, rijen.length);
});

test('de batch is de registerrij, en elk lid draagt die rij werkelijk', () => {
  /* ÉÉN BATCH KAN SINDS 8 DECEMBER 2026 GEEN REGISTERRIJ ZIJN, en zij draagt
     dan de naam van die toestand plus de opdracht waarop zij bestaat. §1 van
     docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md: "Een
     ontbrekende registerrij is geen reden om een relevante categorie niet te
     onderzoeken of ontwikkelen." De eis blijft dat elke batchnaam ERGENS op
     berust: óf een rij in het register, óf een vastgelegd opdrachtdocument.
     Een batch met een naam die nergens op berust, valt hier nog steeds door. */
  const { uitslag } = batch();
  const namen = new Set(entiteitregister().adviezen.map((a) => a.naam));
  for (const b of uitslag.batches) {
    if (b.registerrij === ZONDER_REGISTERRIJ) {
      assert.ok(b.besluit && b.besluit.startsWith('docs/'),
        'de batch zonder registerrij noemt geen vastgelegd opdrachtdocument');
    } else {
      assert.ok(namen.has(b.registerrij), `de batch '${b.registerrij}' bestaat niet in het register`);
    }
    for (const l of b.leden) {
      const k = batch().rijen.find((r) => r.kandidaat.url === l.url).kandidaat;
      assert.equal(k.registerrij || ZONDER_REGISTERRIJ, b.registerrij,
        `${l.url} zit in de verkeerde batch`);
      assert.equal(k.advies, b.advies, `${l.url} draagt een ander advies dan zijn batch`);
    }
  }
});

test('PUBLICATIEGEREED betekent dat ELK lid alle twaalf controles haalt', () => {
  const { uitslag, controle } = batch();
  const perUrl = new Map(controle.per_kandidaat.map((k) => [k.url, k]));
  for (const b of uitslag.batches) {
    const allemaal = b.leden.every((l) => perUrl.get(l.url).publicatiegereed === true);
    assert.equal(b.stand === BATCHSTAND_NAAM.PUBLICATIEGEREED, allemaal,
      `${b.registerrij}: stand ${b.stand} terwijl ${allemaal ? 'alles' : 'niet alles'} slaagt`);
    /* En de reden noemt de controle die tegenhoudt, niet alleen een aantal: die
       twee vragen een verschillende vervolgstap. */
    if (b.stand === BATCHSTAND_NAAM.PUBLICATIEGEREED) continue;
    for (const l of b.leden.filter((x) => !x.publicatiegereed)) {
      assert.ok(l.tegengehouden_door.length > 0,
        `${l.url} is niet publicatiegereed maar noemt geen controle`);
      for (const t of l.tegengehouden_door) {
        assert.ok(CONTROLES_24.some((c) => c.sleutel === t.sleutel),
          `${l.url} noemt een controle die niet in §24 staat: ${t.sleutel}`);
        assert.ok(t.waarom, `${l.url} noemt controle ${t.sleutel} zonder reden`);
      }
    }
  }
});

test('een PROEF-batch draagt hoogstens één pagina', () => {
  const { uitslag } = batch();
  for (const b of uitslag.batches) {
    assert.equal(b.plafond, plafondVoor(b.advies), `${b.registerrij}: verkeerd plafond`);
    if (b.plafond === null) continue;
    assert.ok(b.pagina_aantal <= b.plafond,
      `${b.registerrij} staat op ${b.advies} en draagt ${b.pagina_aantal} pagina's`);
  }
  assert.equal(plafondVoor(ADVIES.PROEF), 1);
  assert.equal(plafondVoor(ADVIES.BOUWEN), null);
});

test('twee pagina\'s op één PROEF-rij gooit, in plaats van stil door te laten', () => {
  /* DE TAK DIE DE ECHTE DATA NIET RAAKT, MET EEN EIGEN INVOER GEMETEN. P1
     bewaakt dezelfde regel al via `proefPlekken`, dus levert de echte run nooit
     twee leden op. Een poort die alleen groen kan zijn, meet niets — daarom
     gaat hier een verzonnen paar door de functie. */
  const mk = (url) => ({
    kandidaat: { url, familie: 'test', bestand: 'x.html', registerrij: 'Provincie', advies: ADVIES.PROEF },
    besluit: {},
  });
  const rijen = [mk('/a'), mk('/b')];
  const controle = {
    per_kandidaat: rijen.map((r) => ({
      url: r.kandidaat.url,
      publicatiegereed: true,
      controles: Object.fromEntries(CONTROLES_24.map((c) => [c.sleutel, { ok: true, waarom: 'test' }])),
    })),
  };
  assert.throws(() => beoordeelBatches(rijen, controle), /mag 1 pagina\('s\) dragen/);
  /* En met één lid gaat hij er wél door. */
  assert.equal(beoordeelBatches([rijen[0]], {
    per_kandidaat: [controle.per_kandidaat[0]],
  }).batch_aantal, 1);
});

test('een kandidaat zonder registerrij of zonder uitslag gooit', () => {
  /* Twee stille nullen die anders als lege batch of als geslaagde batch zouden
     lezen: een goedgekeurde kandidaat zonder registerrij hoort door P1 geweigerd
     te zijn, en een lid zonder §24-uitslag betekent dat de controlelijst en de
     batchlijst uiteenlopen. */
  const zonderRij = [{ kandidaat: { url: '/x', familie: 'test', registerrij: null }, besluit: {} }];
  assert.throws(() => beoordeelBatches(zonderRij, { per_kandidaat: [] }), /zonder registerrij/);

  const zonderUitslag = [{
    kandidaat: { url: '/y', familie: 'test', registerrij: 'Provincie', advies: ADVIES.PROEF },
    besluit: {},
  }];
  assert.throws(() => beoordeelBatches(zonderUitslag, { per_kandidaat: [] }), /geen §24-uitslag/);
});

test('geen enkele batch is gepubliceerd, en de uitkomst zegt wat vrijgave vraagt', () => {
  const { uitslag } = batch();
  assert.equal(uitslag.gepubliceerd, 0);
  assert.match(uitslag.vrijgave_vraagt, /publicatiebesluit\.json/);
  assert.match(uitslag.vrijgave_vraagt, /routes\.json/);
  assert.equal(uitslag.paginas_in_gerede_batches <= uitslag.paginas_totaal, true);
  assert.equal(uitslag.batches_publicatiegereed <= uitslag.batch_aantal, true);
});

/* ======================================================= HET PLAFOND */

test('elke positieve registerrij staat in precies één van de twee lijsten', () => {
  const p = registerplafond();
  const rijen = entiteitregister().adviezen;
  assert.equal(p.rijen_totaal, rijen.length);
  const positief = rijen.filter((r) => r.advies === ADVIES.BOUWEN || r.advies === ADVIES.PROEF);
  assert.equal(p.positief_totaal, positief.length);
  assert.equal(p.met_familie.length + p.zonder_familie.length, positief.length);
  const namen = [...p.met_familie, ...p.zonder_familie].map((r) => r.naam);
  assert.equal(namen.length, new Set(namen).size, 'een rij staat in beide lijsten');
  assert.deepEqual(namen.slice().sort(), positief.map((r) => r.naam).sort());
  assert.equal(p.bouwrijen + p.proefrijen, p.positief_totaal);
});

test('geen enkele familie noemt een registerrij die het register niet draagt', () => {
  /* EEN TIKFOUT IN EEN SLEUTELTABEL LEVERT ADVIES.ONGEMETEN OP EN GEEN FOUT, en
     ONGEMETEN leest als 'de zoekvraag is nooit gemeten'. Die twee zijn niet
     hetzelfde en daarom hoort deze lijst leeg te zijn. */
  assert.deepEqual(registerplafond().genoemd_maar_niet_in_register, []);
});

test('de lijst zonder familie draagt per rij zijn advies en zijn klasse', () => {
  /* De lijst is er om de VOLGENDE post zichtbaar te maken, en een naam alleen
     brengt niemand tot actie: het advies zegt of er één of meer pagina's mogen,
     de klasse zegt waar de rij in het register thuishoort. */
  const p = registerplafond();
  for (const r of p.zonder_familie) {
    assert.ok(r.naam, 'een rij zonder naam');
    assert.ok(r.advies === ADVIES.BOUWEN || r.advies === ADVIES.PROEF, `${r.naam}: ${r.advies}`);
    assert.ok(r.klasse, `${r.naam} draagt geen klasse`);
  }
  assert.deepEqual(rijenZonderFamilie(), p.zonder_familie.map((r) => r.naam));
});

test('elke batch die bestaat, hoort bij een rij die een familie heeft', () => {
  /* DE TWEE METINGEN MOETEN HETZELFDE ZEGGEN. Een batch over een rij die in
     `zonder_familie` staat zou betekenen dat het plafond zijn eigen engine niet
     kent — en dan is de lijst zonder familie niet te vertrouwen als werklijst. */
  const zonder = new Set(rijenZonderFamilie());
  for (const b of batch().uitslag.batches) {
    assert.equal(zonder.has(b.registerrij), false,
      `de batch '${b.registerrij}' bestaat, maar het plafond noemt die rij als zonder familie`);
  }
});
