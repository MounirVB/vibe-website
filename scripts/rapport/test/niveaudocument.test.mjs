/* ============================================================================
   DE DOCUMENTEN VAN NIVEAU 2, NIVEAU 3 EN DE OFFERTE — DRIE GATEN, ÉÉN TOETS
   ----------------------------------------------------------------------------
     G-1259d19d  er is geen rapportagedocument voor niveau 2 en niveau 3
     G-2a00ccd8  er wordt geen offertedocument gerenderd
     G-577352c5  de financiële buitendeur en de klantregel-witte-lijst hebben
                 geen productieaanroeper

   WAT HIER WORDT GEMETEN, EN OP EIGENSCHAP:

     · dat `renderHtml()` de drie documentsoorten rendert, elk met zijn EIGEN
       omslag en zijn EIGEN leadalinea — en dat er geen vijfde soort stil
       doorglijdt (een onbekende soort GOOIT);
     · dat de witte lijst van `maakKlantregel()` werkelijk tussen de uitkomst en
       het papier staat: een onbekend veld, een niet-goedgekeurde status en een
       bedrag zonder prijsversie komen niet in een document;
     · dat de drie documenten DRIE VERSCHILLENDE nummers dragen en hetzelfde
       document twee keer HETZELFDE nummer;
     · dat een offertedocument niet bestaat zonder goedgekeurde prijsversie, en
       niet wanneer de regels onder een ANDERE versie zijn geprijsd.

   WAT HIER NIET WORDT GEMETEN: een aantal bladen, een bedrag, een
   vindplaats. §8 geeft voor een businesscase en een offerte geen paginaband, en
   een gepind bladaantal zou de volgende verbetering in de bladvuller
   tegenhouden. Wat er wel staat is dat het aantal bladen GROTER DAN NUL is en
   dat elk blad een voetregel draagt.

   ALLE PRIJZEN, GOEDKEURDERS EN NAMEN IN DIT BESTAND ZIJN VERZONNEN. Zij staan
   in een testregister en zijn geen prijzen van Vibe Energy.

   AANTOONBAAR FALEND ZONDER DE REPARATIE, gemeten op 6 december 2026:
     `niveaudocument.mjs` weggehaald → alle 14 toetsen falen op de import.
     `soort` uit `renderHtml()` weggehaald (de oude `alsBijlage`-tweedeling
     terug) → 4 toetsen falen op de omslag en de leadalinea.
     De `klantregel`-tak uit `blokHtml()` weggehaald → 3 toetsen falen omdat het
     bedrag en de weigering niet meer in de HTML staan, en de twee
     witte-lijsttoetsen falen omdat er niets meer gooit.
   ========================================================================== */
import test from 'node:test';
import assert from 'node:assert/strict';

import { uitMomentopname, WORTEL } from '../engine.mjs';
import { businesscase } from '../businesscase.mjs';
import { renderHtml, meetHtml, DOCUMENTSOORT, sectiesVoor, documentsoortVan } from '../render.mjs';
import { laadPrijzen, valideerRegister } from '../financieel.mjs';
import { PRIJSSTATUS } from '../contracten.mjs';
import { naarOfferteregels } from '../offerte/contract.mjs';
import { niveau2Document, businesscaseDocument, offertedocument } from '../niveaudocument.mjs';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

/* ───────────────────────── het verzonnen testregister ───────────────────── */

const NEP_GOEDKEURDER = 'proefdirectie (SYNTHETISCH — geen besluit van Vibe Energy)';

/* De posten die een investering nodig heeft, met VERZONNEN waarden. */
const NEP_WAARDEN = Object.freeze({
  pv_investering_per_kwp: 1000,
  batterij_investering_per_kwh: 400,
  ems_investering_per_locatie: 12000,
  onderhoud_pv_per_kwp_per_jaar: 10,
  verzekering_deel_van_investering_per_jaar: 0.004,
  elektriciteitstarief_afname_per_kwh: 0.25,
  teruglevertarief_per_kwh: 0.05,
});

/**
 * Het echte register met VERZONNEN prijzen op status GOEDGEKEURD en een
 * VERZONNEN goedkeuring op de wortel.
 *
 * GOEDGEKEURD en niet SYNTHETISCH, en dat is het verschil waarop de keten
 * omslaat: `maakKlantregel()` laat een SYNTHETISCHE status alleen door met
 * `testcontext: true`, en de productieweg van `niveaudocument.mjs` zet die vlag
 * met opzet nergens. Een testregister met synthetische posten meet dus de
 * WEIGERING; dit register meet het DOCUMENT.
 */
function proefregister({ versie = 'proefregister-met-goedkeuring', over = {} } = {}) {
  const echt = laadPrijzen();
  const posten = echt.posten.map((p) => (p.sleutel in NEP_WAARDEN
    ? {
      ...p,
      status: PRIJSSTATUS.GOEDGEKEURD,
      versie: 'proefprijzen-1',
      geldig_van: '2026-01-01',
      geldig_tot: null,
      waarde: NEP_WAARDEN[p.sleutel],
      goedgekeurd_door: NEP_GOEDKEURDER,
    }
    : p));
  return valideerRegister({
    ...echt,
    versie,
    posten,
    goedkeuring: {
      goedgekeurd_door: NEP_GOEDKEURDER,
      vastgesteld_op: '2026-01-01',
      geldig_tot: null,
      ...over,
    },
  }, 'proefregister');
}

/* ───────────────────────── het basisrapport en de gegevens ───────────────── */

/* SYNTHETISCHE KLANTGEGEVENS. §33 staat dat voor niveau 2 en 3 uitdrukkelijk
   toe, mits expliciet gemarkeerd. */
const AANGELEVERD = Object.freeze({
  aansluiting: 'grootverbruik_tot_1750kVA',
  transportvermogen_kw: 1250,
  jaarverbruik_kwh: 1850000,
  teruglevering_kwh: 0,
  bestaande_zonnepanelen: 0,
  ems_aanwezig: false,
  energiefacturen: { naam: 'SYNTHETISCH-jaarnota-2026.pdf', soort: 'application/pdf', bytes: 240000 },
  kwartierdata: {
    naam: 'SYNTHETISCH-kwartierdata-2026.csv', soort: 'text/csv', bytes: 1200000, regels: 35040,
  },
  klimaatinstallaties: [{ soort: 'luchtbehandeling', bouwjaar: 2008, vermogen_kw: 180 }],
  elektrificatieplannen: [{ wat: 'elektrische heftrucks', jaar: 2028, extra_vermogen_kw: 150 }],
});

const OP = '2026-12-06';

/**
 * Een basisrapport uit een BESTAANDE momentopname, en niet een verzonnen
 * rapportobject. Een handgebouwd rapport bewijst niets over de keten: het
 * draagt precies de velden die de toets zelf heeft bedacht.
 *
 * GEEN VINDPLAATS GEPIND. De eerste momentopname met een dak die op GEREED
 * staat, is goed genoeg — welke dat is, mag veranderen.
 */
function basisrapport() {
  const map = join(WORTEL, 'uitvoer', 'voorbeelden-na', 'momentopnamen');
  for (const naam of readdirSync(map).filter((n) => n.endsWith('.json')).sort()) {
    let r;
    try { ({ rapport: r } = uitMomentopname(join(map, naam))); } catch { continue; }
    if (r?.status !== 'GEREED') continue;
    /* Een businesscase vraagt een dak dat aan deze entiteit toehoort. */
    const bc = businesscase({ rapport: r, gegevens: AANGELEVERD, op: OP });
    if (bc.ok && bc.dimensies?.pv?.ok) return { rapport: r, bc };
  }
  return { rapport: null, bc: null };
}

const { rapport: BASIS, bc: BC } = basisrapport();

test('er is een basisrapport en een bruikbare businesscase om op te bouwen', () => {
  assert.ok(BASIS, 'er is een momentopname met status GEREED en een toerekenbaar dak');
  assert.equal(BC.ok, true, BC?.waarom || '');
  assert.ok(BC.niveau >= 2, `de aangeleverde gegevens brengen het dossier op niveau ${BC.niveau}`);
});

/* ──────────────────────────────── de omslag ──────────────────────────────── */

test('elke documentsoort heeft zijn eigen omslag en zijn eigen leadalinea', () => {
  const d2 = niveau2Document(BASIS, BC);
  const d3 = businesscaseDocument(BASIS, BC, { op: OP });
  assert.equal(d2.ok, true, d2.waarom || '');
  assert.equal(d3.ok, true, d3.waarom || '');

  const h1 = renderHtml(BASIS, { font: false });
  const h2 = renderHtml(d2, { font: false, soort: DOCUMENTSOORT.NIVEAU2 });
  const h3 = renderHtml(d3, { font: false, soort: DOCUMENTSOORT.BUSINESSCASE });

  /* DE VLAG OP DE OMSLAG. `class="vlag"` is het element dat zegt wat voor
     document dit is; drie soorten mogen daar niet hetzelfde zeggen. */
  const vlag = (h) => (h.match(/class="vlag">([^<]*)</) || [])[1];
  assert.notEqual(vlag(h2), vlag(h1));
  assert.notEqual(vlag(h3), vlag(h2));
  assert.match(vlag(h3), /businesscase/i);

  /* DE LEADALINEA. Niveau 1 belooft "zonder dat u gegevens hoefde aan te
     leveren"; voor niveau 2 en 3 is dat het tegenovergestelde van waar. */
  assert.match(h1, /zonder dat u verbruiksgegevens hoefde aan te leveren/);
  assert.equal(/zonder dat u verbruiksgegevens hoefde aan te leveren/.test(h2), false);
  assert.equal(/zonder dat u verbruiksgegevens hoefde aan te leveren/.test(h3), false);
  assert.match(h2, /gegevens die u zelf hebt aangeleverd/);
});

test('een onbekende documentsoort gooit in plaats van stil terug te vallen', () => {
  assert.throws(() => documentsoortVan({ soort: 'FACTUUR' }), /geen documentsoort/);
  /* En de twee oude wegen blijven precies doen wat zij deden. */
  assert.equal(documentsoortVan({}), DOCUMENTSOORT.RAPPORT);
  assert.equal(documentsoortVan({ bijlage: true }), DOCUMENTSOORT.BIJLAGE);
});

test('de bijlagevlag blijft werken naast de nieuwe soort', () => {
  const oud = renderHtml(BASIS, { font: false, bijlage: true });
  const nieuw = renderHtml(BASIS, { font: false, soort: DOCUMENTSOORT.BIJLAGE });
  assert.equal(oud, nieuw, 'bijlage:true en soort:BIJLAGE leveren hetzelfde document');
  assert.deepEqual(
    sectiesVoor(BASIS, { bijlage: true }).map((s) => s.sleutel),
    sectiesVoor(BASIS, { soort: DOCUMENTSOORT.BIJLAGE }).map((s) => s.sleutel),
  );
});

/* ─────────────────────────── niveau 2 en niveau 3 ────────────────────────── */

test('het niveau-2-document draagt de aangeleverde gegevens en geen bedrag', () => {
  const d2 = niveau2Document(BASIS, BC);
  const h = renderHtml(d2, { metTelling: true, font: false, soort: DOCUMENTSOORT.NIVEAU2 });
  assert.ok(h.bladen > 0);
  /* ELK BLAD DRAAGT EEN VOETREGEL. Een blad zonder voet is een overgelopen blad. */
  assert.equal((h.html.match(/class="voet"/g) || []).length, h.bladen);
  assert.match(h.html, /Wat u heeft aangeleverd/);
  /* GEEN BEDRAGEN: niveau 2 gaat er niet over, en dat staat er ook. */
  assert.equal(d2.modules.some((m) => (m.blokken || []).some((b) => b.soort === 'klantregel')), false);
  assert.match(h.html, /Waarom hier geen bedragen staan/);
});

test('het businesscasedocument draagt de dimensionering en de financiële uitkomst', () => {
  const d3 = businesscaseDocument(BASIS, BC, { op: OP });
  const h = renderHtml(d3, { metTelling: true, font: false, soort: DOCUMENTSOORT.BUSINESSCASE });
  assert.ok(h.bladen > 0);
  assert.equal((h.html.match(/class="voet"/g) || []).length, h.bladen);
  assert.match(h.html, /Technische dimensionering/);
  /* DE BLOKSOORT IS ER, en hij is de reden dat dit document bestaat. */
  const klantregels = d3.modules.flatMap((m) => (m.blokken || []))
    .filter((b) => b.soort === 'klantregel');
  assert.ok(klantregels.length > 0, 'de businesscase draagt klantregelblokken');
  /* De meetpas moet dezelfde secties zien als de renderpas. */
  const meet = meetHtml(d3, { soort: DOCUMENTSOORT.BUSINESSCASE });
  for (const s of sectiesVoor(d3, { soort: DOCUMENTSOORT.BUSINESSCASE })) {
    assert.ok(meet.includes(`data-sectie="${s.sleutel}"`), `${s.sleutel} staat in het meetdocument`);
  }
});

test('zonder vastgestelde prijslijst staat er geen bedrag maar wel een reden', () => {
  /* HET ECHTE REGISTER, zoals het op schijf staat: geen `goedkeuring` op de
     wortel. Dat is de stand van vandaag en de uitkomst hoort eerlijk te zijn. */
  const d3 = businesscaseDocument(BASIS, BC, { op: OP });
  const html = renderHtml(d3, { font: false, soort: DOCUMENTSOORT.BUSINESSCASE });
  assert.equal(d3.financieel_klant.goedkeuring.bruikbaar, false);
  assert.match(html, /Waarom er geen bedragen in dit document staan/);
  /* DE PRIJSVERSIE STAAT ER, OOK BIJ EEN WEIGERING. Anders is niet te zien
     welke lijst niet toereikend was. */
  assert.ok(html.includes(d3.financieel_klant.prijsversie));
  /* En de technische dimensionering is er WEL — die rust niet op een prijs. */
  assert.match(html, /kWp/);
});

test('met een vastgestelde prijslijst draagt hetzelfde document de bedragen', () => {
  const reg = proefregister();
  const d3 = businesscaseDocument(BASIS, BC, { op: OP, register: reg });
  assert.equal(d3.financieel_klant.goedkeuring.bruikbaar, true);
  assert.equal(d3.financieel_klant.investeringsindicatie.toonbaar, true);
  const html = renderHtml(d3, { font: false, soort: DOCUMENTSOORT.BUSINESSCASE, register: reg });
  /* HET BEDRAG STAAT ER, met de prijsversie en de goedkeurder IN DE TEKST —
     regel F5 van de lekpoort en naad 4 van financieel/index.mjs. */
  assert.ok(html.includes(d3.financieel_klant.prijsversie));
  assert.ok(html.includes(NEP_GOEDKEURDER));
  assert.match(html, /Berekend met prijsversie/);
  /* DE UITSPLITSING PER ONDERWERP. Zij kwam op 6 december op de witte lijst
     omdat deze renderer de eerste productieaanroeper van die lijst is; staat
     zij er niet, dan is een investering één getal zonder antwoord. */
  const inv = d3.financieel_klant.investeringsindicatie;
  if (inv.per_onderwerp) {
    for (const onderwerp of Object.keys(inv.per_onderwerp)) {
      assert.ok(html.includes(onderwerp), `${onderwerp} staat in het document`);
    }
  }
});

/* ──────────────────────── de witte lijst als poort ───────────────────────── */

function metEenKlantregel(regel) {
  return {
    status: 'GEREED',
    titel: 'Proefdocument',
    ondertitel: 'uitsluitend voor deze toets',
    typelabel: 'Proef',
    gemeente: { naam: 'Arnhem' },
    generatiedatum: OP,
    dataversie: 'dv2-proefdocument',
    bronnen: [],
    modules: [{
      naam: 'Financieel',
      sleutel: 'proef',
      status: 'GEREED',
      kern: true,
      bronnen: [],
      blokken: [{ soort: 'klantregel', kop: 'Investering', regel }],
    }],
  };
}

test('een veld dat niet op de witte lijst staat, komt niet in een document', () => {
  const reg = proefregister();
  const doc = metEenKlantregel({
    toonbaar: false,
    status: PRIJSSTATUS.ONTBREEKT,
    prijsversie: 'proefprijzen-1',
    waarom: 'er is geen vastgestelde prijs',
    /* EEN VELD DAT NIEMAND HEEFT BEDACHT. De zwarte lijst van de lekpoort kent
       het niet; de witte lijst laat het niet door. */
    marge_deel: 0.23,
  });
  assert.throws(
    () => renderHtml(doc, { font: false, soort: DOCUMENTSOORT.BUSINESSCASE, register: reg }),
    /witte lijst/,
  );
});

test('een bedrag zonder goedgekeurde status komt niet in een document', () => {
  const reg = proefregister();
  const doc = metEenKlantregel({
    toonbaar: true,
    status: PRIJSSTATUS.CONCEPT,
    prijsversie: 'proefprijzen-1',
    eenheid: 'euro',
    bedrag: 123456,
    goedkeuring: {
      versie: 'proefprijzen-1', staat: 'CONCEPT', bruikbaar: false, waarom: 'concept',
      goedgekeurd_door: NEP_GOEDKEURDER, vastgesteld_op: '2026-01-01', geldig_tot: null,
    },
  });
  assert.throws(
    () => renderHtml(doc, { font: false, soort: DOCUMENTSOORT.BUSINESSCASE, register: reg }),
    /mag geen bedrag naar een klantdocument laten/,
  );
});

test('een bedrag zonder prijsversie komt niet in een document', () => {
  const reg = proefregister();
  const doc = metEenKlantregel({ toonbaar: false, waarom: 'geen prijs vastgesteld' });
  assert.throws(
    () => renderHtml(doc, { font: false, soort: DOCUMENTSOORT.BUSINESSCASE, register: reg }),
    /'prijsversie' ontbreekt/,
  );
});

/* ─────────────────────────────── de offerte ──────────────────────────────── */

function overdrachtOp(bc) {
  return naarOfferteregels(bc, {
    deal: 'PROEFDEAL-NIVEAUDOC',
    door: 'proefoperator (SYNTHETISCH)',
    goedkeuring: {
      technisch: { door: 'proef techniek (SYNTHETISCH)', op: OP },
      financieel: { door: 'proef financiën (SYNTHETISCH)', op: OP },
    },
    catalogus: {
      zonnestroom: { product_code: 'PROEF-PV', extern_product_id: null },
      batterijopslag: { product_code: 'PROEF-BAT', extern_product_id: null },
      energiemanagement: { product_code: 'PROEF-EMS', extern_product_id: null },
      laadinfrastructuur: { product_code: 'PROEF-LAAD', extern_product_id: null },
    },
  });
}

test('de offerte wordt als document gerenderd, met beide goedkeuringen op het blad', () => {
  const reg = proefregister();
  const bc = businesscase({ rapport: BASIS, gegevens: AANGELEVERD, op: OP, register: reg });
  const ov = overdrachtOp(bc);
  assert.equal(ov.ok, true, ov.waarom || '');

  const doc = offertedocument(BASIS, ov, bc, { op: OP, register: reg });
  assert.equal(doc.ok, true, doc.waarom || '');
  const h = renderHtml(doc, { metTelling: true, font: false, soort: DOCUMENTSOORT.OFFERTE, register: reg });
  assert.ok(h.bladen > 0);
  assert.equal((h.html.match(/class="voet"/g) || []).length, h.bladen);
  assert.match(h.html, /class="vlag">Offerte</);
  /* §3: menselijke goedkeuring. Beide namen staan op het blad en niet alleen in
     een databasekolom. */
  assert.ok(h.html.includes('proef techniek (SYNTHETISCH)'));
  assert.ok(h.html.includes('proef financi'));
  /* F5: het bedrag draagt zijn prijsversie IN HET DOCUMENT. */
  assert.ok(h.html.includes(ov.herkomst.prijsversie));
  /* En wat er NIET in zit, staat erin met de reden. */
  assert.match(h.html, /Niet opgenomen, met de reden/);
});

test('zonder vastgestelde prijsversie bestaat er geen offertedocument', () => {
  /* Het ECHTE register: geen goedkeuring op de wortel. De overdracht komt dan
     van de motorroute; dit document mag dan niet bestaan. */
  const reg = proefregister();
  const bc = businesscase({ rapport: BASIS, gegevens: AANGELEVERD, op: OP, register: reg });
  const ov = overdrachtOp(bc);
  const doc = offertedocument(BASIS, ov, bc, { op: OP });
  assert.equal(doc.ok, false);
  assert.match(doc.waarom, /geen offertedocument/);
});

test('een offerte onder een andere prijsversie dan de goedgekeurde wordt geweigerd', () => {
  const regA = proefregister({ versie: 'proefregister-A' });
  const regB = proefregister({ versie: 'proefregister-B' });
  const bc = businesscase({ rapport: BASIS, gegevens: AANGELEVERD, op: OP, register: regA });
  const ov = overdrachtOp(bc);
  assert.equal(ov.ok, true, ov.waarom || '');
  /* Dezelfde regels, maar goedgekeurd onder een ANDERE versie. */
  const doc = offertedocument(BASIS, ov, bc, { op: OP, register: regB });
  assert.equal(doc.ok, false);
  assert.match(doc.waarom, /proefregister-A/);
  assert.match(doc.waarom, /proefregister-B/);
});

/* ───────────────────────── het documentnummer ────────────────────────────── */

test('drie documenten over hetzelfde object dragen drie verschillende nummers', () => {
  const reg = proefregister();
  const bc = businesscase({ rapport: BASIS, gegevens: AANGELEVERD, op: OP, register: reg });
  const ov = overdrachtOp(bc);
  const nummers = [
    BASIS.dataversie,
    niveau2Document(BASIS, bc).dataversie,
    businesscaseDocument(BASIS, bc, { op: OP, register: reg }).dataversie,
    offertedocument(BASIS, ov, bc, { op: OP, register: reg }).dataversie,
  ];
  assert.equal(new Set(nummers).size, nummers.length, 'elk document heeft zijn eigen nummer');
  for (const n of nummers) assert.match(n, /^dv2-[0-9a-f]{16}$/);
});

test('hetzelfde document twee keer gemaakt draagt hetzelfde nummer', () => {
  const reg = proefregister();
  const a = businesscaseDocument(BASIS, BC, { op: OP, register: reg });
  const b = businesscaseDocument(BASIS, BC, { op: OP, register: reg });
  assert.equal(a.dataversie, b.dataversie);
  /* En een ANDERE prijsversie geeft een ander nummer: het nummer is de belofte
     dat twee documenten te onderscheiden zijn. */
  const c = businesscaseDocument(BASIS, BC, { op: OP, register: proefregister({ versie: 'proef-X' }) });
  assert.notEqual(a.dataversie, c.dataversie);
});
