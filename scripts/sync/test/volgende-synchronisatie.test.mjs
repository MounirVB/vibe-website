/* ============================================================================
   TOETS — VOLGENDE GEPLANDE SYNCHRONISATIE (§42)
   ----------------------------------------------------------------------------
   DEZE GROOTHEID BESTOND NIET. Gemeten op 3 december 2026: het dichtstbijzijnde
   was `b.actualisatie.dagen` — een FREQUENTIE in dagen, geen moment — en
   `volgende_over_ms` uit `uitzonderingen()`, een aftelling die alleen bestaat
   voor bronnen die in de herkansingsladder staan. Een dashboard dat "volgende
   geplande synchronisatie" moet tonen, had niets om te lezen.

   WAT DEZE TOETS MOET TEGENHOUDEN, en dat zijn drie verschillende fouten:

   1. EEN AFWEZIGHEID DIE ALS WAARDE LEEST. Vijf van de zes gronden leveren
      GEEN moment, elk om een andere reden. Een implementatie die daar `0` of
      `nu` van maakt, belooft een synchronisatie die niet komt.

   2. EEN DUUR IN DE MOMENTOPNAME. `dashboardstaat.json` wordt per cyclus
      gehasht om een ongewijzigde laag niet te herberekenen. Een `over_ms` in
      de uitkomst maakt elke cyclus een nieuwe hash. De toets 'twee aanroepen
      met een ander nu geven dezelfde uitkomst' faalt op elke implementatie die
      de klok in het antwoord zet.

   3. EEN HERKANSING DIE ONDER DE FREQUENTIE VERDWIJNT. Staat een bron in de
      ladder, dan is dát het volgende moment en niet het frequentiemoment —
      anders meldt het dashboard volgende maand terwijl de scheduler over tien
      minuten gaat proberen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { volgendeGeplandeSynchronisatie, PLANGROND } from '../../rapport/actualisatie.mjs';
import { beginstaat, bronsleutels, bron, GROND } from '../../rapport/integratiebeheer.mjs';

const NU = Date.parse('2026-12-04T12:00:00Z');
const DAG = 24 * 60 * 60 * 1000;

/* Bronnen die het register ECHT kent, met hun ECHTE frequentie. Een verzonnen
   sleutel zou door `bron()` worden geweigerd en een verzonnen frequentie zou
   een getal meten dat de bron niet heeft. */
const MET_KLOK_30 = 'pvgis';
const MET_KLOK_365 = 'cbs';
/* ══ DE KLOKLOZE BRON WORDT GEKOZEN EN NIET GENOEMD ═══════════════════════════
   Hier stond `const ZONDER_KLOK = 'ibis'`. Op 8 december 2026 kreeg IBIS een
   klok — de bron voedt sinds die dag de terreinmodule uit een bestand in de
   repository en draagt een horizon van 365 dagen op GROND.GEMETEN_IN_REGISTER —
   en deze toets viel: zij kreeg een MOMENT (2027-11-29) waar zij `null`
   verwachtte. Dat is geen defect maar het verdwijnen van het voorbeeld.

   Het voorbeeld komt daarom uit het register zelf: de eerste bron met
   `actualisatie.grond === GEEN_KLOK` en zonder vaste status. Zo verschuift de
   toets mee wanneer een bron een klok krijgt, en wordt zij rood op het enige
   dat werkelijk een bevinding is: dat er GEEN klokloze bron meer over is om
   deze regel op te meten. */
const ZONDER_KLOK = (() => {
  const kandidaten = bronsleutels()
    .filter((s) => bron(s).actualisatie?.grond === GROND.GEEN_KLOK && !bron(s).vaste_status);
  if (!kandidaten.length) {
    throw new Error('geen enkele bron draagt GROND.GEEN_KLOK zonder vaste status; '
      + 'dan is deze regel van volgendeGeplandeSynchronisatie() niet meer te meten '
      + 'en hoort deze toets te worden herzien in plaats van verwijderd');
  }
  return kandidaten[0];
})();
const VAST_UIT = 'tennet';

function staatMet(velden = {}) {
  const s = beginstaat();
  for (const [k, v] of Object.entries(velden)) s[k] = { ...s[k], ...v };
  return s;
}

describe('het moment zelf', () => {
  test('het moment is de laatste geslaagde synchronisatie plus de eigen frequentie', () => {
    const u = volgendeGeplandeSynchronisatie(
      staatMet({ [MET_KLOK_30]: { laatste_ok: NU - 10 * DAG } }),
      { nu: NU, omgeving: {} },
    );
    const r = u.per_bron[MET_KLOK_30];
    assert.equal(r.grond, PLANGROND.FREQUENTIE);
    assert.equal(r.moment, new Date(NU - 10 * DAG + bron(MET_KLOK_30).actualisatie.dagen * DAG).toISOString());
  });

  test('een moment dat al verstreken is, blijft een MOMENT en wordt geen nul', () => {
    const u = volgendeGeplandeSynchronisatie(
      staatMet({ [MET_KLOK_365]: { laatste_ok: NU - 400 * DAG } }),
      { nu: NU, omgeving: {} },
    );
    const r = u.per_bron[MET_KLOK_365];
    assert.equal(r.grond, PLANGROND.FREQUENTIE);
    assert.ok(Date.parse(r.moment) < NU, 'dit moment ligt in het verleden; dat is de eerlijke uitkomst');
    assert.notEqual(r.moment, null, 'een verstreken moment mag niet als "geen moment" lezen');
  });

  test('TWEE AANROEPEN MET EEN ANDER nu GEVEN DEZELFDE UITKOMST', () => {
    const staat = staatMet({ [MET_KLOK_30]: { laatste_ok: NU - 10 * DAG } });
    const a = volgendeGeplandeSynchronisatie(staat, { nu: NU, omgeving: {} });
    const b = volgendeGeplandeSynchronisatie(staat, { nu: NU + 7 * 1000, omgeving: {} });
    assert.deepEqual(a, b,
      'een veld dat met de klok meebeweegt, maakt dashboardstaat.json elke cyclus een nieuwe hash — '
      + 'precies de val die afgeleide.mjs met zijn vluchtige velden voorkomt');
    assert.equal(JSON.stringify(a).includes('over_ms'), false, 'er mag geen duur in de uitkomst staan');
  });
});

describe('de vijf gronden zonder moment zijn vijf verschillende redenen', () => {
  test('NOOIT_GESYNCHRONISEERD is geen nul en geen "nu"', () => {
    const u = volgendeGeplandeSynchronisatie(staatMet(), { nu: NU, omgeving: {} });
    const r = u.per_bron[MET_KLOK_30];
    assert.equal(r.grond, PLANGROND.NOOIT_GESYNCHRONISEERD);
    assert.equal(r.moment, null);
    assert.match(r.waarom, /geen vorig moment/);
  });

  test('GEEN_KLOK is iets anders dan nooit gesynchroniseerd', () => {
    const u = volgendeGeplandeSynchronisatie(
      staatMet({ [ZONDER_KLOK]: { laatste_ok: NU - 5 * DAG } }),
      { nu: NU, omgeving: {} },
    );
    /* Een bron zonder adapter laat de statusregel eerder vuren dan de
       klokregel; dat is de gedocumenteerde orde. Wat hier wordt vastgelegd is
       dat hij GEEN moment krijgt en WEL een reden. */
    const r = u.per_bron[ZONDER_KLOK];
    assert.equal(r.moment, null);
    assert.ok([PLANGROND.GEEN_KLOK, PLANGROND.NIET_VAN_TOEPASSING].includes(r.grond));
    assert.ok(r.waarom, 'zonder reden is een afwezigheid niet te beoordelen');
  });

  test('een bron met een vaste status UITGESCHAKELD krijgt NIET_VAN_TOEPASSING', () => {
    const u = volgendeGeplandeSynchronisatie(staatMet(), { nu: NU, omgeving: {} });
    assert.equal(u.per_bron[VAST_UIT].grond, PLANGROND.NIET_VAN_TOEPASSING);
    assert.match(u.per_bron[VAST_UIT].waarom, /UITGESCHAKELD/);
  });

  test('een door een beheerder UITgezette bron gaat vóór alle andere redenen', () => {
    const u = volgendeGeplandeSynchronisatie(
      staatMet({ [MET_KLOK_30]: { laatste_ok: NU - 10 * DAG, uit: true, uit_waarom: 'bewust uitgezet voor de proef' } }),
      { nu: NU, omgeving: {} },
    );
    const r = u.per_bron[MET_KLOK_30];
    assert.equal(r.grond, PLANGROND.NIET_VAN_TOEPASSING);
    assert.equal(r.moment, null, 'een uitgezette bron krijgt geen frequentiemoment');
    assert.equal(r.waarom, 'bewust uitgezet voor de proef');
  });

  test('OPGEGEVEN draagt het aantal pogingen en geen moment', () => {
    const ladder = {
      rij: [],
      opgegeven: [{
        bron: MET_KLOK_30, waarom: 'HTTP 401', soort: 'PERMANENT', pogingen: 3,
        opgegeven_waarom: 'een permanente fout wordt niet opnieuw geprobeerd',
      }],
    };
    const u = volgendeGeplandeSynchronisatie(
      staatMet({ [MET_KLOK_30]: { laatste_ok: NU - 10 * DAG } }), { ladder, nu: NU, omgeving: {} },
    );
    const r = u.per_bron[MET_KLOK_30];
    assert.equal(r.grond, PLANGROND.OPGEGEVEN);
    assert.equal(r.moment, null);
    assert.equal(r.poging, 3);
  });

  test('een laddervermelding ZONDER geldig volgend tijdstip krijgt zijn eigen grond', () => {
    for (const kapot of [null, undefined, 'morgen', NaN]) {
      const ladder = { rij: [{ bron: MET_KLOK_30, poging: 2, waarom: 'HTTP 503', volgende: kapot }], opgegeven: [] };
      const u = volgendeGeplandeSynchronisatie(staatMet(), { ladder, nu: NU, omgeving: {} });
      const r = u.per_bron[MET_KLOK_30];
      assert.equal(r.grond, PLANGROND.HERKANSING_ZONDER_MOMENT, `volgende=${String(kapot)} hoort geen moment te geven`);
      assert.equal(r.moment, null);
    }
  });
});

describe('de herkansing gaat voor de frequentie', () => {
  test('een bron in de ladder krijgt het laddermoment en niet het frequentiemoment', () => {
    const ladder = { rij: [{ bron: MET_KLOK_365, poging: 2, waarom: 'HTTP 503', volgende: NU + 10 * 60 * 1000 }], opgegeven: [] };
    const u = volgendeGeplandeSynchronisatie(
      staatMet({ [MET_KLOK_365]: { laatste_ok: NU - DAG } }), { ladder, nu: NU, omgeving: {} },
    );
    const r = u.per_bron[MET_KLOK_365];
    assert.equal(r.grond, PLANGROND.HERKANSING);
    assert.equal(r.moment, new Date(NU + 10 * 60 * 1000).toISOString());
    assert.equal(r.poging, 2);
  });

  test('zonder ladder wordt de frequentie gebruikt en gaat er geen herkansing verloren', () => {
    const staat = staatMet({ [MET_KLOK_365]: { laatste_ok: NU - DAG } });
    const zonder = volgendeGeplandeSynchronisatie(staat, { nu: NU, omgeving: {} });
    assert.equal(zonder.per_bron[MET_KLOK_365].grond, PLANGROND.FREQUENTIE);
  });
});

describe('de samenvatting', () => {
  test('eerstvolgende is de vroegste van de bronnen MET een moment', () => {
    const ladder = { rij: [{ bron: MET_KLOK_30, poging: 1, waarom: 'HTTP 503', volgende: NU + 60 * 1000 }], opgegeven: [] };
    const u = volgendeGeplandeSynchronisatie(
      staatMet({ [MET_KLOK_365]: { laatste_ok: NU } }), { ladder, nu: NU, omgeving: {} },
    );
    assert.equal(u.eerstvolgende.bron, MET_KLOK_30);
    assert.equal(u.eerstvolgende.grond, PLANGROND.HERKANSING);
    assert.equal(u.eerstvolgende_waarom, null);
  });

  test('geen enkele bron met een moment geeft NULL met een reden, geen datum van nu', () => {
    const u = volgendeGeplandeSynchronisatie(staatMet(), { nu: NU, omgeving: {} });
    assert.equal(u.eerstvolgende, null);
    assert.match(u.eerstvolgende_waarom, /geen enkele bron/);
    assert.equal(u.met_moment, 0);
  });

  test('elke bron uit het register komt precies één keer terug, en de tellingen sluiten', () => {
    const u = volgendeGeplandeSynchronisatie(
      staatMet({ [MET_KLOK_30]: { laatste_ok: NU - DAG } }), { nu: NU, omgeving: {} },
    );
    assert.deepEqual(Object.keys(u.per_bron).sort(), [...bronsleutels()].sort());
    const zonder = Object.values(u.zonder_moment).reduce((a, b) => a + b, 0);
    assert.equal(u.met_moment + zonder, bronsleutels().length,
      'een bron die in geen van beide tellingen valt, verdwijnt stil van het dashboard');
  });
});
