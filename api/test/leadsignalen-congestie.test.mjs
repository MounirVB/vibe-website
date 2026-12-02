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

/* ============================================================================
   DE RICHTING, EN NIET ALLEEN DE VORM
   ----------------------------------------------------------------------------
   GEVONDEN MET EEN MUTATIETOETS. De mutatie draaide in `modules.mjs` de twee
   richtingen om:
     const afname = kleurVan('TERUGLEVERING');
     const teruglevering = kleurVan('AFNAME');
   Twee regels verwisseld — precies de fout die bij kopiëren ontstaat.

   WAT DE TOETS HIERBOVEN WEL EN NIET VANGT. Hij meet 7532CC en pint daar
   teruglevering op TRANSPARANT (RNB) en ROOD (TenneT). Omdat afname daar op
   het middenspanningsnet ROOD is, valt een verwisseling op dat ene netvlak op.
   MAAR: de toets pint alleen de terugleverkant, en de SIGNALEN in de lead
   blijven bij een verwisseling identiek. Hieronder staat gemeten waarom.

   GEMETEN OVER DE HELE FIXTURE (30 november 2026, vier gebieden met naam):
     7532CC  afname RNB ROOD        / TenneT ROOD ; terug RNB TRANSPARANT / TenneT ROOD
     5151ZN  afname RNB TRANSPARANT / TenneT ROOD ; terug RNB ROOD        / TenneT ROOD
     6441CV  afname RNB TRANSPARANT / TenneT ROOD ; terug RNB TRANSPARANT / TenneT ROOD
     7601AA  afname RNB ROOD        / TenneT GEEL ; terug RNB ROOD        / TenneT ROOD
   In ALLE vier staat TenneT in minstens één richting op ROOD of GEEL, en dus
   zijn `beperkt_afname` en `beperkt_teruglevering` er alle acht keer béide
   waar. Die twee booleans vatten de netvlakken samen — met reden, want één
   knellend netvlak beperkt de klant — maar daardoor kan géén gemeten postcode
   uit deze fixture een verwisseling van de twee RICHTINGEN aantonen via de
   signalen. Het onderscheid zit op NETVLAKNIVEAU, en daar hoort het dus ook
   gemeten te worden.

   DAAROM TWEE HAKEN:
     1 · de twee gespiegelde postcodes samen, volledig uitgeschreven, zodat een
         verwisseling aan BEIDE kanten omvalt;
     2 · één GECONSTRUEERDE stand — geen brongegeven — waarin alleen afname
         knelt, zodat ook de booleans en de leadsignalen onderscheidend zijn.
   ========================================================================== */
describe('de richting is onderscheidend, niet alleen de vorm', () => {
  /** De gemeten stand, door de echte keten, met de echte netbeheerdermodule. */
  async function gemeten(postcode) {
    const { MODULES } = await import('../../scripts/rapport/modules.mjs');
    const { STATUS } = await import('../../scripts/rapport/bronnen.mjs');
    const { bestandenUitRijen, gebiedsstatusVoorPostcode } = await import('../../scripts/rapport/capaciteit/index.mjs');
    const { alleRijen } = await import('../../scripts/rapport/capaciteit/test/hulp.mjs');

    const bestanden = bestandenUitRijen({ ...alleRijen(), bronversie: 'fixture-2026-11-30' });
    const congestie = await gebiedsstatusVoorPostcode(postcode, { bestanden, nu: '2026-11-30' });
    const netbeheerder = {
      status: STATUS.GEMETEN, bron: 'EDSN',
      waarde: { zekerheid: 'EENDUIDIG', netbeheerder: 'Enexis' },
    };
    const blad = MODULES.find((m) => m.sleutel === 'netbeheerder').fn({ netbeheerder, congestie });
    return { congestie, blad };
  }

  test('twee gespiegelde gebieden pinnen beide richtingen op beide netvlakken', async () => {
    /* 7532CC en 5151ZN zijn elkaars spiegelbeeld op het middenspanningsnet;
       dat staat zo in de kop van capaciteit/test/hulp.mjs en is hier opnieuw
       gemeten. Samen laten zij een verwisseling niet door: wat aan de ene kant
       klopt, klopt dan aan de andere kant niet. */
    const enschede = (await gemeten('7532CC')).blad.congestie;
    const heusden = (await gemeten('5151ZN')).blad.congestie;

    assert.equal(enschede.afname.MIDDENSPANNING_RNB, 'ROOD', '7532CC: afname knelt op het RNB-net');
    assert.equal(enschede.teruglevering.MIDDENSPANNING_RNB, 'TRANSPARANT', '7532CC: teruglevering knelt daar NIET');
    assert.equal(heusden.afname.MIDDENSPANNING_RNB, 'TRANSPARANT', '5151ZN: afname knelt daar NIET');
    assert.equal(heusden.teruglevering.MIDDENSPANNING_RNB, 'ROOD', '5151ZN: teruglevering knelt wel');

    /* DIT IS DE ASSERTIE DIE EEN VERWISSELING VINDT. De twee gebieden staan
       op het middenspanningsnet precies omgekeerd; worden de richtingen in
       modules.mjs omgedraaid, dan staan deze vier waarden gespiegeld en vallen
       de vier regels hierboven alle vier om. */
    assert.notEqual(enschede.afname.MIDDENSPANNING_RNB, enschede.teruglevering.MIDDENSPANNING_RNB);
    assert.equal(enschede.afname.MIDDENSPANNING_RNB, heusden.teruglevering.MIDDENSPANNING_RNB,
      'de twee gebieden horen elkaars spiegelbeeld te zijn; zijn zij dat niet, dan is of de '
      + 'fixture veranderd of de richting onderweg verwisseld');
    assert.equal(enschede.teruglevering.MIDDENSPANNING_RNB, heusden.afname.MIDDENSPANNING_RNB);
  });

  test('de booleans vatten de netvlakken samen, en dat is in deze fixture altijd zo', async () => {
    /* Deze toets legt de MEETUITKOMST vast die hierboven in de kop staat, en
       daarmee de reden waarom de haak erboven op netvlakniveau meet. Verandert
       de fixture, of gaat `beperkt_*` ooit over één netvlak, dan hoort iemand
       deze toets tegen te komen en de kop bij te werken. */
    for (const pc of ['7532CC', '5151ZN', '6441CV', '7601AA']) {
      const c = (await gemeten(pc)).blad.congestie;
      assert.equal(c.beperkt_afname, true, `${pc}: afname hoort beperkt te zijn`);
      assert.equal(c.beperkt_teruglevering, true, `${pc}: teruglevering hoort beperkt te zijn`);
      assert.ok(
        c.afname.HOOGSPANNING_TENNET !== 'TRANSPARANT' || c.teruglevering.HOOGSPANNING_TENNET !== 'TRANSPARANT',
        `${pc}: de kop beweert dat TenneT hier in minstens één richting knelt`,
      );
    }
  });

  test('een stand waarin ALLEEN afname knelt, levert ook ALLEEN dat signaal', async () => {
    /* EEN GECONSTRUEERDE STAND, EN DAT STAAT HIER MET OPZET. Geen enkele
       gemeten postcode in de fixture is op boolean-niveau asymmetrisch (zie de
       toets hierboven), dus zou deze haak zonder constructie niet bestaan. De
       stand van 7532CC wordt gelezen en daarna wordt ÉÉN kleur gezet: TenneT
       bij teruglevering van ROOD naar TRANSPARANT. Dat is een proefstand en
       geen brongegeven; hij komt nergens in een rapport of een lead terecht. */
    const { MODULES } = await import('../../scripts/rapport/modules.mjs');
    const { STATUS } = await import('../../scripts/rapport/bronnen.mjs');
    const { congestie } = await gemeten('7532CC');

    const proef = JSON.parse(JSON.stringify(congestie));
    const vlak = proef.waarde.per_richting.TERUGLEVERING.netvlakken
      .find((n) => n.netvlak === 'HOOGSPANNING_TENNET');
    assert.ok(vlak, 'de gemeten stand hoort een TenneT-netvlak te hebben');
    assert.equal(vlak.status.kleur, 'ROOD', 'de proef gaat ervan uit dat deze kleur ROOD was');
    vlak.status = {
      ...vlak.status, kleur: 'TRANSPARANT', code: 0, congestie: false,
      wachtrij_volgens_legenda: false, legenda: 'Transportcapaciteit beschikbaar zonder wachtrij',
    };

    const netbeheerder = {
      status: STATUS.GEMETEN, bron: 'EDSN',
      waarde: { zekerheid: 'EENDUIDIG', netbeheerder: 'Enexis' },
    };
    const blad = MODULES.find((m) => m.sleutel === 'netbeheerder').fn({ netbeheerder, congestie: proef });
    const c = blad.congestie;

    assert.equal(c.beperkt_afname, true, 'afname knelt in deze proefstand op beide netvlakken');
    assert.equal(c.beperkt_teruglevering, false, 'teruglevering knelt nergens meer');
    assert.notEqual(c.beperkt_afname, c.beperkt_teruglevering,
      'bij een asymmetrische stand MOETEN de twee booleans verschillen; zijn zij gelijk, dan '
      + 'voegt iets onderweg de twee richtingen samen — §13');

    const lead = naarLead({
      rapport_id: 'proef', aanvraag: AANVRAAG, contact: CONTACT,
      rapport: { status: 'GEREED', matchkwaliteit: 'A', modules: [blad] },
      correlatie: 'c1',
    });
    const s = lead.signalen || [];
    assert.ok(s.includes('congestie_afname_beperkt'), 'de lead hoort het afnamesignaal te dragen');
    assert.ok(!s.includes('congestie_teruglevering_beperkt'),
      'en NIET het terugleversignaal; staat die er wel, dan zijn de richtingen verwisseld of samengevoegd');
    assert.ok(!s.includes('congestie_geen_beperking'));
  });
});
