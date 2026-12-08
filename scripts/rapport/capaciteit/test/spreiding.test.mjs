/* ============================================================================
   TOETS — DE CONGESTIESPREIDING OVER EEN LIJST PANDEN
   ----------------------------------------------------------------------------
   WAAROM DEZE LAAG BESTAAT. De voorrangstabel van een portefeuillerapportage
   rangschikt op dak, label, vloeroppervlak, bouwjaar en adressen: vijf
   eigenschappen van het GEBOUW, en geen van de vijf zegt of er transport voor
   is. Gemeten op de voorbeeldportefeuille van Rotterdam (121 panden) staan 55
   panden in een gebied waar de afname knelt en nul in een gebied waar zij
   ruimte heeft. Zonder dit blok rangschikt het rapport het grootste dak
   bovenaan en zwijgt het over de vraag of dat dak mag leveren.

   WAT DEZE TOETS AFDWINGT:
     1 · DE NOEMER KLOPT ALTIJD. beperkt + ruimte + niet_vastgesteld is per
         richting gelijk aan het totaal. Een pand mag nergens wegvallen.
     2 · §13 — de richtingen blijven apart, en de netvlakken ook.
     3 · §11 — het voorbehoud reist mee IN de uitkomst. Niet in de opmaak, want
         dan kan een tweede afnemer hem vergeten.
     4 · NIET VASTGESTELD IS EEN EIGEN BAK, met zijn reden. Een pand zonder
         postcode is niet "geen beperking".
     5 · GEEN STILLE AFKAPPING. `gebieden` is de volledige lijst; afkappen doet
         de aanroeper, zichtbaar.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { congestiespreiding } from '../index.mjs';

/** Een machineleesbare stand zoals `machineleesbareStand()` hem levert. */
const stand = ({ aRnb = 'TRANSPARANT', aTn = 'TRANSPARANT', tRnb = 'TRANSPARANT', tTn = 'TRANSPARANT', gebied = 'Proefgebied' } = {}) => {
  const knelt = (k) => k === 'ROOD' || k === 'ORANJE' || k === 'GEEL';
  const afname = { MIDDENSPANNING_RNB: aRnb, HOOGSPANNING_TENNET: aTn };
  const teruglevering = { MIDDENSPANNING_RNB: tRnb, HOOGSPANNING_TENNET: tTn };
  return {
    vorm: 'PER_RICHTING', afname, teruglevering,
    beperkt_afname: knelt(aRnb) || knelt(aTn),
    beperkt_teruglevering: knelt(tRnb) || knelt(tTn),
    gebied, vernieuwd_op: '2026-08-01',
  };
};

describe('de telling', () => {
  test('de noemer klopt per richting, en een pand valt nooit weg', () => {
    const uit = congestiespreiding([
      { stand: stand({ aRnb: 'ROOD' }) },
      { stand: stand({ tRnb: 'ROOD' }) },
      { stand: stand() },
      { stand: null, waarom: 'geen postcode' },
      { stand: { vorm: 'MEERDUIDIG', gebieden: 7 } },
    ]);
    assert.equal(uit.totaal, 5);
    for (const r of ['AFNAME', 'TERUGLEVERING']) {
      const k = uit.per_richting[r];
      assert.equal(k.beperkt + k.ruimte + k.niet_vastgesteld, 5,
        `${r}: de drie bakken tellen niet op tot het totaal`);
    }
    for (const r of ['AFNAME', 'TERUGLEVERING']) {
      for (const nv of ['MIDDENSPANNING_RNB', 'HOOGSPANNING_TENNET']) {
        const k = uit.per_netvlak[r][nv];
        assert.equal(k.beperkt + k.ruimte + k.niet_vastgesteld, 5, `${r}/${nv}`);
      }
    }
  });

  test('de twee richtingen worden niet samengevoegd — §13', () => {
    const uit = congestiespreiding([
      { stand: stand({ aRnb: 'ROOD' }) },
      { stand: stand({ aRnb: 'ROOD' }) },
      { stand: stand({ tRnb: 'ROOD' }) },
    ]);
    assert.equal(uit.per_richting.AFNAME.beperkt, 2);
    assert.equal(uit.per_richting.TERUGLEVERING.beperkt, 1);
    assert.notEqual(uit.per_richting.AFNAME.beperkt, uit.per_richting.TERUGLEVERING.beperkt,
      'als deze twee gelijk worden, is de richting onderweg verloren');
  });

  test('en de twee netvlakken ook niet', () => {
    /* Eén pand waar de regionale netbeheerder ruimte heeft en TenneT niet.
       Op richtingniveau is dat "beperkt"; op netvlakniveau blijft zichtbaar
       WELK net knelt, en dat bepaalt wie de klant moet bellen. */
    const uit = congestiespreiding([{ stand: stand({ aRnb: 'TRANSPARANT', aTn: 'ROOD' }) }]);
    assert.equal(uit.per_richting.AFNAME.beperkt, 1);
    assert.equal(uit.per_netvlak.AFNAME.MIDDENSPANNING_RNB.ruimte, 1);
    assert.equal(uit.per_netvlak.AFNAME.HOOGSPANNING_TENNET.beperkt, 1);
  });

  test('ORANJE en GEEL knellen ook, TRANSPARANT niet', () => {
    for (const kleur of ['ROOD', 'ORANJE', 'GEEL']) {
      const uit = congestiespreiding([{ stand: stand({ aRnb: kleur }) }]);
      assert.equal(uit.per_richting.AFNAME.beperkt, 1, `${kleur} hoort te knellen`);
    }
    const vrij = congestiespreiding([{ stand: stand() }]);
    assert.equal(vrij.per_richting.AFNAME.beperkt, 0);
    assert.equal(vrij.per_richting.AFNAME.ruimte, 1);
  });
});

describe('wat er niet is vastgesteld', () => {
  test('een pand zonder stand is niet "geen beperking"', () => {
    const uit = congestiespreiding([{ stand: null, waarom: 'dit pand draagt geen postcode' }]);
    assert.equal(uit.per_richting.AFNAME.ruimte, 0,
      '"niet gemeten" als ruimte tellen is de duurste fout in dit onderwerp');
    assert.equal(uit.per_richting.AFNAME.niet_vastgesteld, 1);
    assert.deepEqual(uit.niet_vastgesteld, [{ waarom: 'dit pand draagt geen postcode', panden: 1 }]);
  });

  test('de redenen worden geteld en niet alleen opgesomd', () => {
    const uit = congestiespreiding([
      { stand: null, waarom: 'geen postcode' },
      { stand: null, waarom: 'geen postcode' },
      { stand: null, waarom: 'postcode staat niet in de voorraad' },
    ]);
    assert.deepEqual(uit.niet_vastgesteld, [
      { waarom: 'geen postcode', panden: 2 },
      { waarom: 'postcode staat niet in de voorraad', panden: 1 },
    ], 'de talrijkste reden hoort vooraan te staan');
  });

  test('de meerduidige gemeenteroute krijgt zijn eigen reden en een eigen teller', () => {
    const uit = congestiespreiding([
      { stand: { vorm: 'MEERDUIDIG', gebieden: 7 } },
      { stand: { vorm: 'MEERDUIDIG', gebieden: 3 } },
    ]);
    assert.equal(uit.meerduidig, 2);
    assert.equal(uit.gemeten, 0, 'meerduidig is niet gemeten; er is met opzet geen gebied gekozen');
    assert.match(uit.niet_vastgesteld[0].waarom, /meerdere congestiegebieden/);
  });

  test('een lege lijst is ONBEKEND met een reden en geen nullen', () => {
    const uit = congestiespreiding([]);
    assert.equal(uit.status, 'ONBEKEND');
    assert.match(uit.waarom, /geen panden/);
    assert.equal(uit.per_richting, undefined,
      'een tabel met nullen zou als bevinding lezen');
  });
});

describe('de gebieden en het voorbehoud', () => {
  test('de gebieden staan aflopend en de lijst is volledig', () => {
    const rijen = [
      ...Array.from({ length: 3 }, () => ({ stand: stand({ gebied: 'Zuidwijk' }) })),
      ...Array.from({ length: 5 }, () => ({ stand: stand({ gebied: 'Centrum' }) })),
      { stand: stand({ gebied: 'Hoofdweg' }) },
    ];
    const uit = congestiespreiding(rijen);
    assert.deepEqual(uit.gebieden, [
      { naam: 'Centrum', panden: 5 },
      { naam: 'Zuidwijk', panden: 3 },
      { naam: 'Hoofdweg', panden: 1 },
    ]);
  });

  test('het voorbehoud van §11 zit IN de uitkomst', () => {
    /* Niet in de opmaak. Zodra een tweede afnemer deze spreiding gebruikt — het
       dashboard, een collectieve verkenning — moet het voorbehoud meekomen
       zonder dat die afnemer het opnieuw hoeft op te schrijven. */
    const uit = congestiespreiding([{ stand: stand({ aRnb: 'ROOD' }) }]);
    assert.match(uit.voorbehoud, /telling over GEBIEDEN en niet over aansluitingen/);
    assert.match(uit.voorbehoud, /in een gebied zonder melding kan een afzonderlijke aansluiting toch vol zitten/);
    assert.match(uit.voorbehoud, /twee verschillende gesprekken/);
  });

  test('de bron staat erbij zodra er iets is gemeten', () => {
    const uit = congestiespreiding([{ stand: stand() }]);
    assert.match(uit.bron, /Capaciteitskaart/,
      'zonder bronnaam komt deze uitkomst langs licentiepoort L1 zonder voorwaardetoets');
  });

  test('er komt geen vermogen en geen wachtrij in de uitkomst', () => {
    /* De spreiding telt panden. Zodra zij MW of een wachtrijpositie zou
       dragen, wordt zij een uitspraak over aansluitingen — §11. */
    const tekst = JSON.stringify(congestiespreiding([{ stand: stand({ aRnb: 'ROOD' }) }]));
    for (const woord of ['wachtrij_mw', 'aanwezig_mw', 'benodigd_mw', 'unieke_verzoeken']) {
      assert.ok(!tekst.includes(woord), `de spreiding draagt '${woord}'`);
    }
  });
});
