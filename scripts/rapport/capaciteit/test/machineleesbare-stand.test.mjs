/* ============================================================================
   TOETS — `machineleesbareStand()` HOUDT DE TWEE RICHTINGEN EN DE TWEE
   NETVLAKKEN GESCHEIDEN
   ----------------------------------------------------------------------------
   DEZE TOETS BESTAAT OMDAT EEN MUTATIEPROEF HEM AFDWONG, en dat is het eerlijke
   verhaal: op 3 december 2026 zijn er twee mutaties geplaatst op de functie die
   §13 afdwingt, en beide OVERLEEFDEN.

     M63-01  de terugleverstand wordt die van de afname → de toetsen bleven groen
     M63-02  de twee netvlakken worden onder één sleutel geplat → groen

   `machineleesbareStand()` is de plek waar §13 wordt afgedwongen — twee
   richtingen (afname, teruglevering) × twee netvlakken (MIDDENSPANNING_RNB,
   HOOGSPANNING_TENNET), nooit samengevoegd — en er was GEEN ENKELE toets die
   hem met een echte invoer aanriep. De naadtoets ernaast meet of de laag wordt
   AANGEROEPEN; de spreidingstoets rekent op zijn uitkomst. Geen van beide meet
   wat hij teruggeeft.

   WAAROM DIE SCHEIDING ERTOE DOET, en niet alleen op papier:

     · bij een AFNAMEbeperking kun je niet uitbreiden; bij een
       TERUGLEVERbeperking kun je je opwek niet kwijt. Twee verschillende
       gesprekken met de netbeheerder, en een verkoper die op één vlag filtert,
       belt de helft verkeerd.
     · MIDDENSPANNING_RNB is de regionale netbeheerder, HOOGSPANNING_TENNET de
       landelijke. Twee verschillende partijen, twee verschillende aanvragen.
       Een gebied kan bij de één rood staan en bij de ander groen.

   EN NOG ÉÉN GRENS, uit §11: dit is een GEBIEDSstand. Dat een pand in een
   gebied staat waar de netbeheerder een beperking meldt, zegt niet dat die
   aansluiting niets meer kan. Deze functie geeft daarom geen capaciteit in kW
   en geen uitspraak over één aansluiting — en een toets hieronder pint dat.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { machineleesbareStand } from '../index.mjs';
import { STATUS } from '../../bronnen.mjs';

/* Een omhulsel in de vorm die de postcoderoute levert. De kleuren zijn met
   OPZET asymmetrisch: afname rood op het regionale net en groen op het
   landelijke, teruglevering overal groen. Een mutatie die twee dingen
   samenvoegt, valt alleen op bij een asymmetrische invoer — dat is in dit
   project eerder gemeten op de congestiefixtures, waar geen enkele postcode op
   booleanniveau asymmetrisch was. */
const omhulsel = ({ afname, teruglevering }) => ({
  status: STATUS.GEMETEN,
  waarde: {
    per_richting: {
      AFNAME: {
        netvlakken: [
          { netvlak: 'MIDDENSPANNING_RNB', status: { kleur: afname[0] }, gebied_naam: 'Arnhem Noord', vernieuwd_op: '2026-11-01' },
          { netvlak: 'HOOGSPANNING_TENNET', status: { kleur: afname[1] } },
        ],
      },
      TERUGLEVERING: {
        netvlakken: [
          { netvlak: 'MIDDENSPANNING_RNB', status: { kleur: teruglevering[0] } },
          { netvlak: 'HOOGSPANNING_TENNET', status: { kleur: teruglevering[1] } },
        ],
      },
    },
  },
});

/* ========================================================================== */
describe('de twee RICHTINGEN blijven gescheiden — §13', () => {
  test('afname ROOD en teruglevering GROEN leveren twee VERSCHILLENDE standen op', () => {
    /* DIT IS DE HAAK DIE M63-01 VANGT. Zou de terugleverstand uit de
       afnamestand worden afgeleid, dan zijn deze twee gelijk — en dan leest
       een rapportage voor beide richtingen dezelfde beperking. */
    const s = machineleesbareStand(omhulsel({ afname: ['ROOD', 'GROEN'], teruglevering: ['GROEN', 'GROEN'] }));
    assert.equal(s.vorm, 'PER_RICHTING');
    assert.equal(s.beperkt_afname, true);
    assert.equal(s.beperkt_teruglevering, false);
    assert.notEqual(s.beperkt_afname, s.beperkt_teruglevering,
      'afname en teruglevering geven dezelfde stand bij een ASYMMETRISCHE invoer. Dan is de ene '
      + 'uit de andere afgeleid, en §13 verbiedt dat: het zijn twee verschillende gesprekken met '
      + 'de netbeheerder.');
  });

  test('en omgekeerd: teruglevering beperkt terwijl afname ruimte heeft', () => {
    /* De omgekeerde asymmetrie, want een afleiding kan ook de andere kant op
       staan. Dit is de gangbare situatie in Nederland: ruimte om te kopen,
       geen ruimte om te leveren. */
    const s = machineleesbareStand(omhulsel({ afname: ['GROEN', 'GROEN'], teruglevering: ['ROOD', 'GROEN'] }));
    assert.equal(s.beperkt_afname, false);
    assert.equal(s.beperkt_teruglevering, true);
  });

  test('de twee richtingen dragen elk hun EIGEN netvlakkaart', () => {
    const s = machineleesbareStand(omhulsel({ afname: ['ROOD', 'ORANJE'], teruglevering: ['GROEN', 'GEEL'] }));
    assert.deepEqual(s.afname, { MIDDENSPANNING_RNB: 'ROOD', HOOGSPANNING_TENNET: 'ORANJE' });
    assert.deepEqual(s.teruglevering, { MIDDENSPANNING_RNB: 'GROEN', HOOGSPANNING_TENNET: 'GEEL' });
    assert.notDeepEqual(s.afname, s.teruglevering);
  });
});

/* ========================================================================== */
describe('de twee NETVLAKKEN blijven gescheiden — §13', () => {
  test('elk netvlak staat onder zijn EIGEN sleutel', () => {
    /* DIT IS DE HAAK DIE M63-02 VANGT. Zou het netvlak worden weggegooid en
       elke stand onder één sleutel komen, dan is niet meer te zien of de
       beperking bij de REGIONALE netbeheerder of bij TenneT zit — twee
       verschillende partijen en twee verschillende aanvragen. */
    const s = machineleesbareStand(omhulsel({ afname: ['ROOD', 'GROEN'], teruglevering: ['GROEN', 'ROOD'] }));
    for (const richting of ['afname', 'teruglevering']) {
      assert.deepEqual(Object.keys(s[richting]).sort(), ['HOOGSPANNING_TENNET', 'MIDDENSPANNING_RNB'],
        `'${richting}' draagt niet precies de twee netvlakken als sleutel. §13 verbiedt het samenvoegen `
        + 'van het regionale en het landelijke netvlak: het zijn twee verschillende partijen.');
    }
  });

  test('een beperking op ÉÉN netvlak maakt de richting beperkt, en het andere netvlak blijft zichtbaar', () => {
    /* De samenvatting mag vereenvoudigen, de onderliggende kaart niet. Een
       verkoper die wil weten BIJ WIE hij moet aankloppen, heeft het netvlak
       nodig. */
    const s = machineleesbareStand(omhulsel({ afname: ['GROEN', 'ROOD'], teruglevering: ['GROEN', 'GROEN'] }));
    assert.equal(s.beperkt_afname, true, 'een rood landelijk netvlak maakt de afname niet beperkt');
    assert.equal(s.afname.MIDDENSPANNING_RNB, 'GROEN',
      'het groene regionale netvlak is niet meer zichtbaar; dan is de kaart geplat');
    assert.equal(s.afname.HOOGSPANNING_TENNET, 'ROOD');
  });

  test('de ZWAARSTE kleur wordt niet over de netvlakken genomen', () => {
    /* GEMETEN VAL, en zij staat al in `bedrijventerreinen/test/index.test.mjs`
       beschreven: een eerste versie van deze functie nam de zwaarste kleur over
       BEIDE netvlakken. Dan verdwijnt het onderscheid in één getal. */
    const s = machineleesbareStand(omhulsel({ afname: ['ROOD', 'GROEN'], teruglevering: ['GROEN', 'GROEN'] }));
    const kleuren = Object.values(s.afname);
    assert.ok(kleuren.includes('ROOD') && kleuren.includes('GROEN'),
      `beide kleuren horen bewaard te blijven; gevonden: ${JSON.stringify(s.afname)}`);
  });
});

/* ========================================================================== */
describe('de drempel: welke kleuren gelden als beperkt', () => {
  /* De drempel staat als LITERAL. Zou hij verschuiven — bijvoorbeeld GEEL niet
     meer meetellen — dan verandert de uitspraak in elke rapportage, en dat
     hoort een besluit te zijn en geen bijvangst. */
  const BEPERKEND = ['ROOD', 'ORANJE', 'GEEL'];
  const RUIMTE = ['GROEN'];

  for (const kleur of BEPERKEND) {
    test(`${kleur} geldt als beperkt`, () => {
      const s = machineleesbareStand(omhulsel({ afname: [kleur, 'GROEN'], teruglevering: ['GROEN', 'GROEN'] }));
      assert.equal(s.beperkt_afname, true, `${kleur} wordt niet als beperking gelezen`);
    });
  }

  for (const kleur of RUIMTE) {
    test(`${kleur} geldt als ruimte`, () => {
      const s = machineleesbareStand(omhulsel({ afname: [kleur, kleur], teruglevering: [kleur, kleur] }));
      assert.equal(s.beperkt_afname, false);
      assert.equal(s.beperkt_teruglevering, false);
    });
  }
});

/* ========================================================================== */
describe('de grenzen van deze functie', () => {
  test('een niet-gemeten omhulsel geeft NULL en geen lege stand', () => {
    /* Niet gemeten is niet hetzelfde als geen beperking. Een lege stand zou als
       'geen beperking' worden gelezen. */
    for (const status of [STATUS.ONBEKEND, STATUS.GEWEIGERD, STATUS.FOUT]) {
      assert.equal(machineleesbareStand({ status, waarde: null }), null,
        `status ${status} levert een stand op; dan leest 'niet gemeten' als 'geen beperking'`);
    }
    assert.equal(machineleesbareStand(null), null);
    assert.equal(machineleesbareStand(undefined), null);
  });

  test('de GEMEENTEvorm is MEERDUIDIG en draagt met opzet geen richting', () => {
    /* §10 verbiedt het automatisch aanwijzen van één gebied. Een gemeente valt
       onder meer dan één voedingsgebied; een stand kiezen zou een keuze maken
       die niemand heeft gemaakt. */
    const s = machineleesbareStand({
      status: STATUS.GEMETEN,
      waarde: { gebieden: [{ naam: 'a' }, { naam: 'b' }, { naam: 'c' }] },
    });
    assert.equal(s.vorm, 'MEERDUIDIG');
    assert.equal(s.gebieden, 3);
    assert.equal(s.afname, null, 'de gemeentevorm draagt een afnamestand; dan is er een gebied gekozen');
    assert.equal(s.teruglevering, null);
  });

  test('er komt GEEN capaciteit in kW uit en geen uitspraak over één aansluiting — §11', () => {
    /* De zwaarste inhoudelijke grens van deze laag. Een gebiedsstand mag nooit
       een individuele aansluitcapaciteit worden; dat is precies wat §11
       verbiedt, en het is met een toets te meten: geen enkel veld in de
       uitkomst draagt een vermogen. */
    const s = machineleesbareStand(omhulsel({ afname: ['ROOD', 'GROEN'], teruglevering: ['GROEN', 'GROEN'] }));
    const tekst = JSON.stringify(s);
    for (const verboden of ['kw', 'kva', 'ampere', 'aansluitwaarde', 'capaciteit_kw', 'beschikbaar_kw']) {
      assert.ok(!new RegExp(`"[^"]*${verboden}[^"]*"\\s*:`, 'i').test(tekst),
        `de stand draagt een veld met '${verboden}'. Een GEBIEDSstand mag nooit een uitspraak over `
        + 'de capaciteit van één aansluiting worden (§11).');
    }
    /* Wat er WEL in hoort: het gebied en de datum, zodat de lezer weet waar en
       wanneer dit is gemeten. */
    assert.equal(s.gebied, 'Arnhem Noord');
    assert.equal(s.vernieuwd_op, '2026-11-01');
  });

  test('een netvlak zonder naam wordt overgeslagen en niet onder een lege sleutel gezet', () => {
    const s = machineleesbareStand({
      status: STATUS.GEMETEN,
      waarde: {
        per_richting: {
          AFNAME: { netvlakken: [{ status: { kleur: 'ROOD' } }, { netvlak: 'MIDDENSPANNING_RNB', status: { kleur: 'GROEN' } }] },
          TERUGLEVERING: { netvlakken: [] },
        },
      },
    });
    assert.deepEqual(Object.keys(s.afname), ['MIDDENSPANNING_RNB']);
    assert.ok(!Object.hasOwn(s.afname, 'undefined'), "er staat een sleutel 'undefined' in de kaart");
    /* EEN RICHTING ZONDER ENKEL NETVLAK IS NIET 'GEEN BEPERKING' maar NIET
       VASTGESTELD. Een boolean false zou als 'er is ruimte' worden gelezen. */
    assert.equal(s.beperkt_teruglevering, null,
      "een richting zonder netvlakken geeft false in plaats van null; dan leest 'niet vastgesteld' "
      + "als 'er is ruimte'");
  });
});
