/* ============================================================================
   TOETS — WAT HET INITIATIEVENREGISTER DRAAGT EN HET BLAD NIET LAS
   ----------------------------------------------------------------------------
     node --test scripts/rapport/test/module-initiatieven-afleiding.test.mjs

   TWEE GEMETEN GATEN, beide in `scripts/rapport/module-initiatieven.mjs`.

   1 `mogelijke_dubbelingen` WERD BEREKEND EN WEGGEGOOID.
     `initiatievenVoor()` levert het veld mee en zegt in zijn eigen
     voorbehoud: "Twee publicaties kunnen hetzelfde initiatief betreffen — zie
     `mogelijke_dubbelingen` voordat u ze telt." De module las het niet.
     Gemeten op Twenterand (gemeentecode 1700): twee bekendmakingen, ÉÉN
     verdachte groep (gmb-2025-468361 en gmb-2024-436255, beide energy-hub in
     hetzelfde gebied), en het blad zette er twee rijen neer zonder één woord
     erover. "Twee energy hubs in uw gemeente" is dan een getal dat mogelijk
     één project twee keer telt, en niemand merkt het omdat elke rij apart
     juist is.

   2 `relevante_oplossingen`, `potentiele_doelgroep` EN
     `mogelijke_vervolgstap` BEREIKTEN GEEN KLANTDOCUMENT. De drie staan per
     initiatief in het register, worden bij het laden gekeurd op bestaande
     oplossingsleutels, en werden door geen enkel blok gerenderd. Daarmee was
     de hele vertaalslag van 'er is een publicatie' naar 'en dit kunt u
     ermee' onzichtbaar.

   WAT DEZE BUNDEL METHODISCH DOET. Zij meet op het ECHTE register en op een
   gebied waar de verdenking werkelijk voorkomt, en zij meet het verschil
   tussen MET en ZONDER: een gebied zonder verdenking mag geen
   dubbelingenblok krijgen, en een initiatief zonder afgeleide velden geen rij
   met drie streepjes. Een toets die alleen de gevulde toestand meet, zou bij
   een leeg register even groen staan als bij het defect.

   DE GRENS VAN REGEL 2 UIT DE KOP VAN DE MODULE WORDT OOK GEMETEN: Vibe
   Energy hoort niet in dezelfde zin als een openbaar initiatief, en de drie
   kolommen zijn een AFLEIDING en geen uitspraak van de bekendmakende
   organisatie.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { initiatievenModule } from '../module-initiatieven.mjs';
import { initiatievenVoor, laadInitiatieven } from '../initiatieven.mjs';
import { MODULESTATUS } from '../contracten.mjs';

/** Het gebied waar de verdenking werkelijk voorkomt — gemeten, niet gekozen. */
const TWENTERAND = { gemeentecode: '1700', naam: 'Twenterand', provincie: 'Overijssel' };

const feiten = (gemeente) => ({
  _aanvraag: { vastgoedtype: 'kantoorpand', rol: 'eigenaar' },
  gemeente,
});

const blok = (m, patroon) => m.blokken.find((b) => patroon.test(String(b.kop || '')));
const bijlageblok = (m, patroon) => (m.bijlage?.blokken || [])
  .find((b) => patroon.test(String(b.kop || '')));

/* ========================================================================== */
describe('de verdenking van een dubbeling bereikt het blad', () => {
  test('de aanname onder deze bundel klopt: Twenterand draagt één verdachte groep', () => {
    /* ZONDER DEZE REGEL MEET DE BUNDEL NIETS. Verdwijnt de verdenking uit het
       register, dan gaat deze toets rood in plaats van dat de volgende stil
       groen staat op een leeg veld. */
    const uit = initiatievenVoor({ gemeentecode: TWENTERAND.gemeentecode, provincie: TWENTERAND.provincie });
    assert.equal(uit.waarde.treffers.length, 2, 'Twenterand hoort twee bekendmakingen te dragen');
    assert.equal(uit.waarde.mogelijke_dubbelingen.length, 1,
      `${uit.waarde.mogelijke_dubbelingen.length} verdachte groepen; gemeten was er één`);
    assert.equal(uit.waarde.mogelijke_dubbelingen[0].publicaties.length, 2);
  });

  test('het blad draagt een eigen blok met de verdenking', () => {
    const m = initiatievenModule(feiten(TWENTERAND), {});
    assert.equal(m.status, MODULESTATUS.GEREED, m.waarom || '');
    const b = blok(m, /tellen/i);
    assert.ok(b, 'er staat geen blok over het tellen; dan telt een lezer twee rijen als twee projecten');
    assert.equal(b.soort, 'voorbehoud');
    assert.match(b.tekst, /HETZELFDE initiatief/,
      'het blok zegt niet dat het om hetzelfde initiatief KAN gaan');
    assert.match(b.tekst, /aantal PUBLICATIES/,
      'het blok zegt niet dat het getal publicaties telt en geen projecten');
  });

  test('het blok noemt de publicatiekenmerken van de verdachte groep', () => {
    const m = initiatievenModule(feiten(TWENTERAND), {});
    const uit = initiatievenVoor({ gemeentecode: TWENTERAND.gemeentecode, provincie: TWENTERAND.provincie });
    const b = blok(m, /tellen/i);
    for (const kenmerk of uit.waarde.mogelijke_dubbelingen[0].publicaties) {
      assert.ok(b.tekst.includes(kenmerk),
        `het kenmerk ${kenmerk} staat niet in het blok; dan is de verdenking niet na te trekken`);
    }
  });

  test('het blok noemt het een VERDENKING en geen vaststelling', () => {
    const m = initiatievenModule(feiten(TWENTERAND), {});
    const b = blok(m, /tellen/i);
    assert.match(b.tekst, /verdenking en geen vaststelling/i,
      'gelijke gemeente plus gelijke soort betekent niet hetzelfde project; dat hoort erbij te staan');
  });

  test('ZONDER verdenking komt er geen blok — de koppeling meet niet zichzelf', () => {
    /* VALKUIL: een blok dat er altijd staat, meet zijn eigen aanwezigheid.
       Dit gebied draagt geen verdachte groep. */
    const uit = initiatievenVoor({ gemeentecode: '0202', provincie: 'Gelderland' });
    const m = initiatievenModule(feiten({ gemeentecode: '0202', naam: 'Arnhem', provincie: 'Gelderland' }), {});
    if (uit.waarde?.mogelijke_dubbelingen?.length) {
      /* Draagt dit gebied ooit wél een verdenking, dan hoort het blok er te
         staan — dan meet deze toets dat, in plaats van stil af te haken. */
      assert.ok(blok(m, /tellen/i), 'Arnhem draagt nu een verdenking en het blok ontbreekt');
      return;
    }
    assert.equal(blok(m, /tellen/i), undefined,
      'er staat een dubbelingenblok terwijl er geen verdachte groep is');
  });
});

/* ========================================================================== */
describe('de drie afgeleide velden bereiken het klantdocument', () => {
  test('de aanname onder deze bundel klopt: het register draagt de drie velden', () => {
    const reg = laadInitiatieven();
    const met = reg.initiatieven.filter(
      (i) => i.potentiele_doelgroep || i.mogelijke_vervolgstap || (i.relevante_oplossingen || []).length,
    );
    assert.ok(met.length >= 1,
      'geen enkel initiatief draagt een van de drie velden; dan meet deze bundel niets');
  });

  test('de bijlage draagt een tabel met de drie velden', () => {
    const m = initiatievenModule(feiten(TWENTERAND), {});
    const t = bijlageblok(m, /afleiding/i);
    assert.ok(t, 'de bijlage draagt geen tabel met de afgeleide velden');
    assert.deepEqual(t.kolommen, [
      'Initiatief', 'Soort', 'Voor wie dit kan gelden', 'Mogelijke vervolgstap',
      'Oplossingen die dit raakt',
    ]);
    assert.ok(t.rijen.length >= 1, 'de tabel staat er zonder rijen');
  });

  test('de waarden in de tabel komen LETTERLIJK uit het register', () => {
    const m = initiatievenModule(feiten(TWENTERAND), {});
    const uit = initiatievenVoor({ gemeentecode: TWENTERAND.gemeentecode, provincie: TWENTERAND.provincie });
    const t = bijlageblok(m, /afleiding/i);
    const eerste = uit.waarde.treffers[0].initiatief;
    const rij = t.rijen.find((r) => r[2] === eerste.potentiele_doelgroep);
    assert.ok(rij, `de doelgroep '${eerste.potentiele_doelgroep}' staat niet in de tabel`);
    assert.equal(rij[3], eerste.mogelijke_vervolgstap);
    for (const s of eerste.relevante_oplossingen) {
      assert.ok(rij[4].includes(String(s).replace(/-/g, ' ')),
        `de oplossing '${s}' staat niet in de kolom: ${rij[4]}`);
    }
  });

  test('de voet zegt dat het een AFLEIDING is en geen uitspraak van de bron', () => {
    const m = initiatievenModule(feiten(TWENTERAND), {});
    const t = bijlageblok(m, /afleiding/i);
    assert.match(t.voet, /AFLEIDING VAN VIBE ENERGY/,
      'de voet zegt niet van wie deze kolommen zijn');
    assert.match(t.voet, /geen uitspraak van de organisatie/i,
      'de voet onderscheidt onze afleiding niet van de bekendmaking');
    assert.match(t.voet, /zeggen niet dat u in aanmerking komt/i,
      'de voet laat de kolom als een toezegging lezen');
  });

  test('een initiatief ZONDER de drie velden krijgt geen rij met streepjes', () => {
    /* VALKUIL: een afwezige waarde die als waarde leest. Drie streepjes op een
       rij is geen informatie maar ruis, en het suggereert dat er is gekeken
       en niets gevonden. */
    const m = initiatievenModule(feiten(TWENTERAND), {});
    const t = bijlageblok(m, /afleiding/i);
    for (const rij of t.rijen) {
      assert.ok(rij.slice(2).some((c) => c && c !== '—'),
        `een rij zonder enige afgeleide waarde: ${JSON.stringify(rij)}`);
    }
  });

  test('de tabel noemt Vibe Energy niet in dezelfde cel als een initiatief', () => {
    /* Regel 2 in de kop van de module: Vibe Energy is nergens bij betrokken
       tenzij het in het eigen projectregister staat. De voet mag de naam
       dragen — die is van ons — maar een CEL over een openbaar initiatief
       niet. */
    const m = initiatievenModule(feiten(TWENTERAND), {});
    const t = bijlageblok(m, /afleiding/i);
    for (const rij of t.rijen) {
      for (const cel of rij) {
        assert.ok(!/vibe/i.test(String(cel)),
          `'Vibe' staat in een cel over een openbaar initiatief: ${cel}`);
      }
    }
  });

  test('zonder gevonden initiatief is er geen bijlage om in te lezen', () => {
    /* Een gebied zonder treffers hoort LEEG te zijn met een reden, en niet
       een lege afleidingstabel te dragen. */
    const m = initiatievenModule(feiten({ gemeentecode: '9999', naam: 'Nergens', provincie: 'Nergens' }), {});
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.ok(m.waarom.length > 40, 'een lege module zonder reden');
    assert.equal(m.bijlage, undefined);
  });
});
