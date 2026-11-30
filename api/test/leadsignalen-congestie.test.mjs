/* ============================================================================
   TOETS — DE CONGESTIESIGNALEN IN DE LEAD
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAND BESTAAT. Gemeten op een volledige browserreis vanaf
   /netcongestie: de lead droeg zes signalen en geen enkele over congestie,
   terwijl dat de aanleiding van die aanvraag was. De verkoper zag wél dat de
   bezoeker via de congestiepagina binnenkwam (`herkomst_url`) maar niet wat de
   netbeheerder voor dat gebied meldt.

   `naarLead()` bouwt zijn signalen uit het RAPPORT en niet uit de feiten. Dat
   is met opzet: de lead mag niets dragen dat niet ook in het document staat.
   Het rapport droeg de stand echter alleen als PROZA in tabellen en
   voorbehouden. De netbeheerdermodule draagt daarom een machineleesbaar veld
   `congestie`, en deze toets bewaakt de naad ertussen.

   DRIE EISEN:
     · afname en teruglevering blijven apart — §13, en commercieel zijn het
       twee verschillende gesprekken;
     · "niet gemeten" draagt zijn EIGEN signaal en is niet het ontbreken van
       een signaal;
     · er komt geen cijfer in de lead; dat hoort in het document, met de
       bronvermelding en de meetdatum erbij.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { naarLead } from '../rapport/leadmapping.js';

const AANVRAAG = {
  vastgoedtype: 'bedrijfspand',
  rol: 'eigenaar',
  straat: 'Westblaak', huisnummer: '100', postcode: '3012KM', plaats: 'Rotterdam',
};
const CONTACT = { naam: 'Proef', email: 'proef@example.org' };

/** Een rapport met één netbeheerdermodule in de vorm die modules.mjs geeft. */
function rapportMet(congestie, status = 'GEREED') {
  return {
    status: 'GEREED',
    matchkwaliteit: 'A',
    modules: [{ naam: 'Netbeheerder', sleutel: 'netbeheerder', status, blokken: [], congestie }],
  };
}

function signalenVan(congestie, status = 'GEREED') {
  const lead = naarLead({
    rapport_id: 'proef', aanvraag: AANVRAAG, contact: CONTACT,
    rapport: rapportMet(congestie, status), correlatie: 'c1',
  });
  return lead.signalen || [];
}

const PER_RICHTING = (afname, terug) => ({
  vorm: 'PER_RICHTING',
  afname: { MIDDENSPANNING_RNB: afname, HOOGSPANNING_TENNET: 'TRANSPARANT' },
  teruglevering: { MIDDENSPANNING_RNB: terug, HOOGSPANNING_TENNET: 'TRANSPARANT' },
  beperkt_afname: afname === 'ROOD' || afname === 'ORANJE' || afname === 'GEEL',
  beperkt_teruglevering: terug === 'ROOD' || terug === 'ORANJE' || terug === 'GEEL',
  gebied: 'Proefgebied',
});

describe('de richting blijft gescheiden', () => {
  test('alleen afname beperkt geeft ALLEEN het afnamesignaal', () => {
    const s = signalenVan(PER_RICHTING('ROOD', 'TRANSPARANT'));
    assert.ok(s.includes('congestie_afname_beperkt'));
    assert.ok(!s.includes('congestie_teruglevering_beperkt'));
    assert.ok(!s.includes('congestie_geen_beperking'));
  });

  test('alleen teruglevering beperkt geeft ALLEEN het terugleversignaal', () => {
    const s = signalenVan(PER_RICHTING('TRANSPARANT', 'ROOD'));
    assert.ok(s.includes('congestie_teruglevering_beperkt'));
    assert.ok(!s.includes('congestie_afname_beperkt'));
  });

  test('beide beperkt geeft beide signalen', () => {
    const s = signalenVan(PER_RICHTING('ROOD', 'ORANJE'));
    assert.ok(s.includes('congestie_afname_beperkt'));
    assert.ok(s.includes('congestie_teruglevering_beperkt'));
  });

  test('geen beperking geeft één eigen signaal en geen van de twee andere', () => {
    const s = signalenVan(PER_RICHTING('TRANSPARANT', 'TRANSPARANT'));
    assert.ok(s.includes('congestie_geen_beperking'));
    assert.ok(!s.includes('congestie_afname_beperkt'));
    assert.ok(!s.includes('congestie_teruglevering_beperkt'));
    assert.ok(!s.includes('congestie_niet_vastgesteld'),
      'een gemeten uitkomst mag nooit ook als niet-vastgesteld meekomen');
  });
});

describe('niet gemeten is een eigen uitkomst', () => {
  test('een module op GEREED zonder stand geeft congestie_niet_vastgesteld', () => {
    const s = signalenVan(null, 'GEREED');
    assert.ok(s.includes('congestie_niet_vastgesteld'),
      'zonder dit signaal is "niet gekeken" niet te onderscheiden van "geen beperking"');
    assert.ok(!s.includes('congestie_geen_beperking'));
  });

  test('een module die NIET gereed is, geeft geen enkel congestiesignaal', () => {
    /* Dan is de hele module leeg en zou een signaal een bewering doen over
       iets wat niet in het document staat. */
    const s = signalenVan(null, 'LEEG');
    assert.deepEqual(s.filter((x) => x.startsWith('congestie')), []);
  });

  test('de gemeentevorm geeft het meerduidigheidssignaal en geen richting', () => {
    const s = signalenVan({ vorm: 'MEERDUIDIG', gebieden: 7, afname: null, teruglevering: null });
    assert.ok(s.includes('congestie_meerduidig_in_gebied'));
    assert.ok(!s.includes('congestie_afname_beperkt'));
    assert.ok(!s.includes('congestie_teruglevering_beperkt'));
    assert.ok(!s.includes('congestie_geen_beperking'));
  });
});

describe('wat er NIET in de lead komt', () => {
  test('geen enkel signaal is een cijfer of draagt er een', () => {
    const s = signalenVan(PER_RICHTING('ROOD', 'ROOD'));
    for (const x of s) {
      assert.equal(typeof x, 'string', 'een signaal is een sleutel en geen object met waarden');
      assert.ok(!/\d/.test(x), `signaal '${x}' draagt een cijfer`);
    }
  });

  test('en de leadvelden dragen geen congestiewaarde', () => {
    /* De velden zijn wat een verkoper leest als tekst. Een kleur of een MW
       hoort daar niet: §11 — een gebiedsstatus is geen uitspraak over de
       aansluiting, en zonder de meetdatum ernaast is een kleur misleidend. */
    const lead = naarLead({
      rapport_id: 'proef', aanvraag: AANVRAAG, contact: CONTACT,
      rapport: rapportMet(PER_RICHTING('ROOD', 'ROOD')), correlatie: 'c1',
    });
    const tekst = JSON.stringify(lead.velden || {});
    for (const w of ['ROOD', 'TRANSPARANT', 'MIDDENSPANNING_RNB', 'HOOGSPANNING_TENNET']) {
      assert.ok(!tekst.includes(w), `de leadvelden dragen '${w}'`);
    }
  });

  test('de signaallijst kent geen dubbele sleutels', () => {
    const s = signalenVan(PER_RICHTING('ROOD', 'ROOD'));
    assert.equal(new Set(s).size, s.length, `dubbel signaal in ${s.join(', ')}`);
  });
});

describe('de naad naar de netbeheerdermodule', () => {
  test('het veld heet `congestie` en zit op de MODULE, niet op het rapport', () => {
    /* Zou iemand dit veld naar het rapportniveau verplaatsen, dan leest
       `naarLead()` stil `undefined` en verdwijnen alle signalen zonder dat er
       iets rood wordt. Daarom meet deze toets de plaats en niet alleen de
       uitkomst. */
    const lead = naarLead({
      rapport_id: 'proef', aanvraag: AANVRAAG, contact: CONTACT,
      rapport: {
        status: 'GEREED', matchkwaliteit: 'A',
        /* de stand op het VERKEERDE niveau */
        congestie: PER_RICHTING('ROOD', 'ROOD'),
        modules: [{ sleutel: 'netbeheerder', status: 'GEREED', blokken: [] }],
      },
      correlatie: 'c1',
    });
    const s = lead.signalen || [];
    assert.ok(s.includes('congestie_niet_vastgesteld'),
      'een stand op rapportniveau hoort NIET te worden gelezen; de module is de bron');
    assert.ok(!s.includes('congestie_afname_beperkt'));
  });

  test('de echte module levert het veld werkelijk in deze vorm', async () => {
    /* De tegenproef op de fixtures hierboven: zonder deze toets kan de vorm
       in modules.mjs veranderen terwijl alle toetsen hierboven groen blijven. */
    const { MODULES } = await import('../../scripts/rapport/modules.mjs');
    const { STATUS } = await import('../../scripts/rapport/bronnen.mjs');
    const { bestandenUitRijen, gebiedsstatusVoorPostcode } = await import('../../scripts/rapport/capaciteit/index.mjs');
    const { alleRijen } = await import('../../scripts/rapport/capaciteit/test/hulp.mjs');

    const bestanden = bestandenUitRijen({ ...alleRijen(), bronversie: 'fixture-2026-11-30' });
    const congestie = await gebiedsstatusVoorPostcode('7532CC', { bestanden, nu: '2026-11-30' });
    const netbeheerder = {
      status: STATUS.GEMETEN, bron: 'EDSN',
      waarde: { zekerheid: 'EENDUIDIG', netbeheerder: 'Enexis' },
    };
    const blad = MODULES.find((m) => m.sleutel === 'netbeheerder').fn({ netbeheerder, congestie });

    assert.ok(blad.congestie, 'de module draagt geen congestieveld meer');
    assert.equal(blad.congestie.vorm, 'PER_RICHTING');
    assert.equal(typeof blad.congestie.beperkt_afname, 'boolean');
    assert.equal(typeof blad.congestie.beperkt_teruglevering, 'boolean');

    /* DE TWEE NETVLAKKEN BLIJVEN APART — §13. Gemeten over de fixture geeft
       7532CC bij teruglevering TRANSPARANT op het middenspanningsnet en ROOD
       op dat van TenneT. Een veld dat die twee samenvoegt, verliest welk net
       knelt, en dat bepaalt wie de klant moet bellen. */
    assert.equal(blad.congestie.teruglevering.MIDDENSPANNING_RNB, 'TRANSPARANT');
    assert.equal(blad.congestie.teruglevering.HOOGSPANNING_TENNET, 'ROOD');
    assert.notEqual(
      blad.congestie.teruglevering.MIDDENSPANNING_RNB,
      blad.congestie.teruglevering.HOOGSPANNING_TENNET,
    );

    /* En de lead die daaruit volgt, draagt het signaal. */
    const lead = naarLead({
      rapport_id: 'proef', aanvraag: AANVRAAG, contact: CONTACT,
      rapport: { status: 'GEREED', matchkwaliteit: 'A', modules: [blad] },
      correlatie: 'c1',
    });
    assert.ok((lead.signalen || []).includes('congestie_afname_beperkt'));
  });
});
