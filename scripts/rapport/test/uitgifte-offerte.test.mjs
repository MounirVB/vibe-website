/* ============================================================================
   G-2a00ccd8 — DE OFFERTE ALS DOCUMENT, EN DE UITGIFTE ERVAN
   ----------------------------------------------------------------------------
   Het gat: *"Hergebruik van de documentgeneratie: er wordt geen offertedocument
   gerenderd."* Het DOCUMENT staat in `niveaudocument.mjs · offertedocument()`
   en wordt in `test/niveaudocument.test.mjs` end-to-end gerenderd. Dit bestand
   toetst de andere helft: de UITGIFTE.

   TWEE EIGENSCHAPPEN, en beide zijn nieuw omdat er een tweede documentsoort is:

     1. DE SOORT ZIT IN DE HANDTEKENING. Een rapportagelink opent geen offerte
        en een offertelink geen rapportage, ook niet onder hetzelfde id.
     2. EEN OFFERTE GAAT NIET UIT ZONDER TWEE MENSEN. §3: "Behoud menselijke
        goedkeuring voor definitieve commerciële offertes."

   EN ÉÉN EIGENSCHAP DIE NIET MAG VERANDEREN: elke bestaande rapportagelink
   blijft geldig. De ondertekende tekst voor soort RAPPORT is letterlijk
   dezelfde als vóór deze wijziging — hier gemeten tegen een handtekening die in
   deze toets met de hand wordt nagerekend, en niet tegen de functie zelf.

   AANTOONBAAR FALEND ZONDER DE REPARATIE, gemeten op 6 december 2026 door
   `SOORTVOORVOEGSEL[OFFERTE]` tijdelijk op '' te zetten (de soort uit de
   handtekening halen) en daarna terug:
     reparatie aan   9 van 9 geslaagd
     reparatie uit   7 van 9 geslaagd, 2 gefaald op de kruislingse validatie
   ========================================================================== */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

import {
  DOCUMENTSOORT, REDEN, maakVerwijzing, toetsVerwijzing, meldingBij, goedkeuringCompleet,
} from '../uitgifte.mjs';

/* EEN VERZONNEN SLEUTEL, lang genoeg om de lengtecontrole te halen. Er staat
   geen sleutel in deze repository en die komt er ook niet. */
const OMGEVING = { RAPPORT_UITGIFTE_SLEUTEL: 'x'.repeat(48) };
const NU = Date.UTC(2026, 11, 6, 12, 0, 0);
const ID = 'proefrapport-id-voor-deze-toets';

const GOEDKEURING = {
  technisch: { door: 'proef techniek (SYNTHETISCH)' },
  financieel: { door: 'proef financiën (SYNTHETISCH)' },
};

test('een rapportagelink draagt exact de oude handtekening', () => {
  const v = maakVerwijzing(ID, { nu: NU, omgeving: OMGEVING });
  assert.ok(v.pad, v.waarom || '');
  /* DE VERWACHTING WORDT HIER NAGEREKEND en niet uit de module gehaald: een
     toets die zijn verwachting uit het meetobject haalt, meet niets. Dit is de
     tekst zoals zij vóór de documentsoort werd ondertekend. */
  const verwacht = createHmac('sha256', OMGEVING.RAPPORT_UITGIFTE_SLEUTEL)
    .update(`v1.${ID}.${v.vervalt}`).digest('base64url');
  assert.ok(v.pad.endsWith(`&s=${verwacht}`),
    'de handtekening van een rapportage is veranderd; elke link in een mailbox vervalt dan');
  assert.equal(v.soort, DOCUMENTSOORT.RAPPORT);
});

test('een offertelink draagt een ANDERE handtekening dan een rapportagelink', () => {
  const r = maakVerwijzing(ID, { nu: NU, omgeving: OMGEVING });
  const o = maakVerwijzing(ID, {
    nu: NU, omgeving: OMGEVING, soort: DOCUMENTSOORT.OFFERTE, goedkeuring: GOEDKEURING,
  });
  assert.ok(o.pad, o.waarom || '');
  assert.notEqual(o.pad, r.pad, 'hetzelfde id levert voor twee soorten dezelfde link');
  assert.equal(o.soort, DOCUMENTSOORT.OFFERTE);
});

test('een rapportagehandtekening opent geen offerte, en omgekeerd', () => {
  const r = maakVerwijzing(ID, { nu: NU, omgeving: OMGEVING });
  const o = maakVerwijzing(ID, {
    nu: NU, omgeving: OMGEVING, soort: DOCUMENTSOORT.OFFERTE, goedkeuring: GOEDKEURING,
  });
  const sig = (pad) => new URL(`https://x${pad}`).searchParams.get('s');

  /* ELKE LINK VALIDEERT OP ZIJN EIGEN SOORT … */
  assert.equal(toetsVerwijzing({ rapportId: ID, t: r.vervalt, s: sig(r.pad) },
    { nu: NU, omgeving: OMGEVING }).ok, true);
  assert.equal(toetsVerwijzing({ rapportId: ID, t: o.vervalt, s: sig(o.pad) },
    { nu: NU, omgeving: OMGEVING, soort: DOCUMENTSOORT.OFFERTE }).ok, true);

  /* … EN OP DE ANDERE NIET. Dit is het gat dat zonder de soort in de
     handtekening zou bestaan: wie de rapportagelink heeft, heeft dan ook de
     offerte van hetzelfde dossier. */
  assert.equal(toetsVerwijzing({ rapportId: ID, t: r.vervalt, s: sig(r.pad) },
    { nu: NU, omgeving: OMGEVING, soort: DOCUMENTSOORT.OFFERTE }).ok, false);
  assert.equal(toetsVerwijzing({ rapportId: ID, t: o.vervalt, s: sig(o.pad) },
    { nu: NU, omgeving: OMGEVING }).ok, false);
});

test('een offerte zonder de twee goedkeuringen wordt niet uitgegeven', () => {
  const zonder = maakVerwijzing(ID, {
    nu: NU, omgeving: OMGEVING, soort: DOCUMENTSOORT.OFFERTE,
  });
  assert.equal(zonder.fout, REDEN.GEEN_GOEDKEURING);
  assert.match(zonder.waarom, /technisch ONTBREEKT/);

  /* EEN HALVE GOEDKEURING IS GEEN GOEDKEURING. */
  const half = maakVerwijzing(ID, {
    nu: NU,
    omgeving: OMGEVING,
    soort: DOCUMENTSOORT.OFFERTE,
    goedkeuring: { technisch: { door: 'proef techniek (SYNTHETISCH)' } },
  });
  assert.equal(half.fout, REDEN.GEEN_GOEDKEURING);
  assert.match(half.waarom, /financieel ONTBREEKT/);
});

test('een naam en niet een vinkje', () => {
  assert.equal(goedkeuringCompleet(GOEDKEURING), true);
  assert.equal(goedkeuringCompleet({ technisch: { door: true }, financieel: { door: true } }), false);
  assert.equal(goedkeuringCompleet({ technisch: { door: ' ' }, financieel: { door: 'x y' } }), false);
  assert.equal(goedkeuringCompleet(null), false);
});

test('een rapportage heeft GEEN goedkeuring nodig', () => {
  /* DE POORT GELDT UITSLUITEND VOOR EEN OFFERTE. Zou zij ook voor een
     rapportage gelden, dan kon de hele niveau-1-keten niets meer uitgeven. */
  const v = maakVerwijzing(ID, { nu: NU, omgeving: OMGEVING });
  assert.ok(v.pad);
  assert.equal(v.fout, undefined);
});

test('een onbekende documentsoort levert geen link en geen geldige toets', () => {
  assert.throws(
    () => maakVerwijzing(ID, { nu: NU, omgeving: OMGEVING, soort: 'FACTUUR' }),
    /geen documentsoort/,
  );
  const uit = toetsVerwijzing({ rapportId: ID, t: 1, s: 'x' },
    { nu: NU, omgeving: OMGEVING, soort: 'FACTUUR' });
  assert.equal(uit.ok, false);
  assert.equal(uit.reden, REDEN.ONGELDIG);
});

test('een niet vrijgegeven offerte krijgt een eigen melding en status', () => {
  const m = meldingBij(REDEN.GEEN_GOEDKEURING);
  /* 409 EN GEEN 404: er is wél een document, het mag alleen nog niet uit. */
  assert.equal(m.status, 409);
  assert.match(m.kop, /nog niet vrijgegeven/);
  /* EN DE TEKST VERRAADT NIETS over het bedrag of de klant. */
  assert.equal(/€|bedrag|prijs/i.test(m.tekst), false);
});

test('een verlopen offertelink verloopt, en meldt dat als verlopen', () => {
  const o = maakVerwijzing(ID, {
    nu: NU, omgeving: OMGEVING, soort: DOCUMENTSOORT.OFFERTE,
    goedkeuring: GOEDKEURING, geldigSeconden: 60,
  });
  const sig = new URL(`https://x${o.pad}`).searchParams.get('s');
  const laat = NU + 120_000;
  const uit = toetsVerwijzing({ rapportId: ID, t: o.vervalt, s: sig },
    { nu: laat, omgeving: OMGEVING, soort: DOCUMENTSOORT.OFFERTE });
  assert.equal(uit.ok, false);
  assert.equal(uit.reden, REDEN.VERLOPEN);
});
