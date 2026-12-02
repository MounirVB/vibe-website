/* ============================================================================
   TOETS — CONGESTIE ALS COMMERCIEEL SIGNAAL
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAND BESTAAT, en de reden is een meting die groen bleef.

   De kansenlaag kende één congestiesignaal: `congestie_geweigerd`, dat afgaat
   bij `status === GEWEIGERD`. Sinds de Capaciteitskaart is vrijgegeven komt
   die status er niet meer uit, dus dat signaal vuurde nooit meer — en er was
   GEEN signaal voor een gemeten status. De matrix kon congestie dus niet
   gebruiken.

   Toen die signalen erbij kwamen en de urgentie-as erop ging rusten, bleef de
   volledige suite van 2.708 toetsen groen. Dat is zelf de bevinding: dit pad
   was ongetoetst, en een wijziging die niets rood maakt, is een wijziging die
   niemand terugdraait als zij fout is.

   DRIE EISEN UIT DE OPDRACHT WORDEN HIER AFGEDWONGEN:
     §13  afname en teruglevering worden nooit samengevoegd;
     §11  een gebiedsstatus wordt nooit een uitspraak over de aansluiting;
     §18  congestie werkt door in batterij, EMS, peak shaving, laden,
          flexibiliteit en collectieve oplossingen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { STATUS } from '../../bronnen.mjs';
import { BEWIJS } from '../assen.mjs';
import { verzamelSignalen } from '../signalen.mjs';
import { REGELS, CONGESTIERICHTING } from '../regels.mjs';
import { kansenmatrix } from '../matrix.mjs';

const BRON = 'Capaciteitskaart elektriciteitsnet, Netbeheer Nederland';

/** Een congestiefeit in de vorm die de postcoderoute werkelijk teruggeeft. */
function congestie({ afname, teruglevering }) {
  const vlak = (kleur) => ({
    netvlak: 'MIDDENSPANNING_RNB',
    status: { soort: 'GEMETEN', kleur, legenda: `legenda ${kleur}` },
    gebied_naam: 'Proefgebied',
    vernieuwd_op: '2026-10-30',
  });
  return {
    status: STATUS.GEMETEN,
    bron: BRON,
    waarde: {
      per_richting: {
        AFNAME: { netvlakken: [vlak(afname)] },
        TERUGLEVERING: { netvlakken: [vlak(teruglevering)] },
      },
    },
  };
}

/** Het minimum aan feiten waarmee de signaalverzamelaar draait. */
function feitenMet(cong) {
  return {
    _aanvraag: { vastgoedtype: 'bedrijfspand', rol: 'eigenaar' },
    _kwalificatie: {},
    _intentie: null,
    congestie: cong,
  };
}

function sleutels(feiten) {
  const sig = verzamelSignalen(feiten);
  const lijst = Array.isArray(sig) ? sig : [...sig.values()];
  return lijst.map((s) => s.sleutel);
}

describe('de vier signalen volgen de gemeten richting', () => {
  test('afname ROOD en teruglevering TRANSPARANT geeft ALLEEN het afnamesignaal', () => {
    const s = sleutels(feitenMet(congestie({ afname: 'ROOD', teruglevering: 'TRANSPARANT' })));
    assert.ok(s.includes('congestie_afname_beperkt'));
    assert.ok(!s.includes('congestie_teruglevering_beperkt'));
    assert.ok(!s.includes('congestie_beide_richtingen'),
      'met één beperkte richting mag het gecombineerde signaal niet afgaan — §13');
    assert.ok(!s.includes('congestie_geen_beperking'));
  });

  test('en omgekeerd: teruglevering ROOD geeft ALLEEN het terugleversignaal', () => {
    const s = sleutels(feitenMet(congestie({ afname: 'TRANSPARANT', teruglevering: 'ROOD' })));
    assert.ok(s.includes('congestie_teruglevering_beperkt'));
    assert.ok(!s.includes('congestie_afname_beperkt'));
  });

  test('beide beperkt geeft drie signalen, niet één samengevoegde', () => {
    const s = sleutels(feitenMet(congestie({ afname: 'ROOD', teruglevering: 'ORANJE' })));
    assert.ok(s.includes('congestie_afname_beperkt'));
    assert.ok(s.includes('congestie_teruglevering_beperkt'));
    assert.ok(s.includes('congestie_beide_richtingen'));
  });

  test('geen beperking is een EIGEN signaal en niet het ontbreken ervan', () => {
    /* Zonder dit signaal is "gemeten, geen beperking" niet te onderscheiden
       van "niet gekeken", en dan kan de urgentie-as het verschil niet maken. */
    const s = sleutels(feitenMet(congestie({ afname: 'TRANSPARANT', teruglevering: 'TRANSPARANT' })));
    assert.ok(s.includes('congestie_geen_beperking'));
    assert.ok(!s.includes('congestie_niet_vastgesteld'),
      'een gemeten uitkomst mag nooit ook als niet-vastgesteld meekomen');
  });

  test('ONBEKEND geeft congestie_niet_vastgesteld met herkomst GEEN', () => {
    const sig = verzamelSignalen(feitenMet({ status: STATUS.ONBEKEND, waarde: null, bron: BRON }));
    const lijst = Array.isArray(sig) ? sig : [...sig.values()];
    const s = lijst.find((x) => x.sleutel === 'congestie_niet_vastgesteld');
    assert.ok(s, 'een onbekende stand hoort een signaal te geven en niet stil te verdwijnen');
    assert.equal(s.herkomst, BEWIJS.GEEN);
    assert.match(s.tekst, /GEEN uitspraak/, 'de tekst moet zeggen dat dit geen "geen congestie" is');
  });

  test('de gemeentevorm geeft het meerduidigheidssignaal en geen status', () => {
    const sig = verzamelSignalen(feitenMet({
      status: STATUS.GEMETEN, bron: BRON,
      waarde: { gebieden: [{ naam: 'a' }, { naam: 'b' }, { naam: 'c' }], zekerheid: 'MEERDUIDIG' },
    }));
    const lijst = Array.isArray(sig) ? sig : [...sig.values()];
    const s = lijst.map((x) => x.sleutel);
    assert.ok(s.includes('congestie_meerduidig_in_gebied'));
    assert.ok(!s.includes('congestie_afname_beperkt'), 'de gemeentevorm mag nooit een richting claimen');
    assert.ok(!s.includes('congestie_geen_beperking'));
  });
});

describe('§11 — geen signaal doet een uitspraak over de aansluiting', () => {
  test('elke congestietekst spreekt over het GEBIED', () => {
    const vormen = [
      congestie({ afname: 'ROOD', teruglevering: 'ROOD' }),
      congestie({ afname: 'TRANSPARANT', teruglevering: 'TRANSPARANT' }),
      { status: STATUS.ONBEKEND, waarde: null, bron: BRON },
    ];
    const VERBODEN = [/\buw aansluiting\b/i, /\buw contract\b/i, /\bu kunt niet\b/i];
    for (const v of vormen) {
      const sig = verzamelSignalen(feitenMet(v));
      const lijst = Array.isArray(sig) ? sig : [...sig.values()];
      for (const s of lijst.filter((x) => x.sleutel.startsWith('congestie'))) {
        for (const p of VERBODEN) {
          assert.ok(!p.test(s.tekst),
            `${s.sleutel}: de tekst doet een uitspraak over de aansluiting — "${s.tekst}"`);
        }
      }
    }
  });

  test('en geen enkele signaaltekst draagt een MW-getal uit de bron', () => {
    /* Een getal hoort in het document, waar de bronvermelding en de meetdatum
       erbij staan. In een signaaltekst reist het zonder context mee. */
    const sig = verzamelSignalen(feitenMet(congestie({ afname: 'ROOD', teruglevering: 'ROOD' })));
    const lijst = Array.isArray(sig) ? sig : [...sig.values()];
    for (const s of lijst.filter((x) => x.sleutel.startsWith('congestie'))) {
      assert.ok(!/\d+(,\d+)?\s*(MW|MVA|kW)\b/i.test(s.tekst), `${s.sleutel}: draagt een vermogensgetal`);
    }
  });
});

describe('de richtingstabel en de urgentie-as', () => {
  test('CONGESTIERICHTING dekt precies de twaalf regels', () => {
    const inRegels = REGELS.map((r) => r.sleutel).sort();
    const inTabel = Object.keys(CONGESTIERICHTING).sort();
    assert.deepEqual(inTabel, inRegels,
      'een oplossing zonder richting krijgt stil geen congestie-urgentie, en een richting zonder '
      + 'oplossing is dode regelgeving');
  });

  test('elke richting is AFNAME, TERUGLEVERING of leeg — nooit iets anders', () => {
    for (const [sleutel, lijst] of Object.entries(CONGESTIERICHTING)) {
      assert.ok(Array.isArray(lijst), `${sleutel}: geen lijst`);
      for (const r of lijst) {
        assert.ok(r === 'AFNAME' || r === 'TERUGLEVERING', `${sleutel}: '${r}' is geen richting`);
      }
      assert.equal(new Set(lijst).size, lijst.length, `${sleutel}: dubbele richting`);
    }
  });

  test('een afnamebeperking raakt alleen de oplossingen die afname raken', () => {
    /* DIT IS DE TOETS DIE DE EERSTE VERSIE HAD AFGEKEURD. Die liet het
       congestieblok voor alle twaalf regels gelden en gaf twaalf keer
       KNELPUNT, ook voor een carport en een noodstroomvoorziening. */
    const uit = kansenmatrix(
      feitenMet(congestie({ afname: 'ROOD', teruglevering: 'TRANSPARANT' })),
      {},
    );
    const per = new Map(uit.kansen.map((k) => [k.sleutel, k]));

    for (const [sleutel, richtingen] of Object.entries(CONGESTIERICHTING)) {
      const k = per.get(sleutel);
      if (!k) continue;
      if (richtingen.includes('AFNAME')) {
        assert.equal(k.urgentie, 'KNELPUNT',
          `${sleutel} raakt AFNAME en afname is beperkt, maar urgentie is ${k.urgentie}`);
        assert.match(String(k.urgentieReden || ''), /afname/i,
          `${sleutel}: de reden noemt de richting niet`);
      } else if (richtingen.length === 0) {
        assert.notEqual(k.urgentie, 'KNELPUNT',
          `${sleutel} raakt geen enkele richting en hoort geen congestie-urgentie te krijgen`);
      }
    }
  });

  test('en bij GEEN beperking valt de urgentie op GEEN, niet op ONBEKEND', () => {
    /* Het verschil tussen "gemeten en er is ruimte" en "niet gekeken". Zou
       dit ONBEKEND worden, dan leest een gebied zonder knelpunt als een
       gebied waar wij niets weten. */
    const uit = kansenmatrix(
      feitenMet(congestie({ afname: 'TRANSPARANT', teruglevering: 'TRANSPARANT' })),
      {},
    );
    for (const k of uit.kansen) {
      assert.notEqual(k.urgentie, 'ONBEKEND',
        `${k.sleutel}: urgentie ONBEKEND terwijl de congestiestand GEMETEN is`);
    }
  });

  test('een eigen melding van de bezoeker gaat VOOR de gebiedsstatus', () => {
    /* §11 opnieuw, nu in de rangorde: wie zegt er nu tegenaan te lopen, heeft
       een probleem vandaag. Dat mag niet door een gebiedsgegeven worden
       overschreven — en ook niet door een gebied ZONDER beperking worden
       weggepoetst. */
    const feiten = feitenMet(congestie({ afname: 'TRANSPARANT', teruglevering: 'TRANSPARANT' }));
    feiten._kwalificatie = { netbeperking: true };
    const uit = kansenmatrix(feiten, {});
    const batterij = uit.kansen.find((k) => k.sleutel === 'batterij');
    assert.ok(batterij, 'batterij hoort in de matrix te staan');
    assert.equal(batterij.urgentie, 'KNELPUNT');
    assert.match(String(batterij.urgentieReden || ''), /u loopt nu al/i,
      'de eigen melding hoort de reden te leveren, niet de gebiedsstatus');
  });
});

describe('§18 — congestie werkt door in de zes genoemde oplossingen', () => {
  test('batterij, ems, peakshaving, laden, flexibiliteit en collectief noemen congestie als grond', () => {
    const GENOEMD = ['batterij', 'ems', 'peakshaving', 'laden', 'flexibiliteit', 'collectief'];
    for (const sleutel of GENOEMD) {
      const regel = REGELS.find((r) => r.sleutel === sleutel);
      assert.ok(regel, `${sleutel} hoort te bestaan`);
      const gronden = [...(regel.aantoont || []), ...(regel.wijstAan || [])];
      const metCongestie = gronden.filter((g) => String(g.signaal).startsWith('congestie_'))
        .filter((g) => g.signaal !== 'congestie_geweigerd');
      assert.ok(metCongestie.length > 0,
        `${sleutel} noemt geen GEMETEN congestiesignaal als grond; §18 vraagt dat wel`);
      for (const g of metCongestie) {
        assert.equal(typeof g.waarom, 'function', `${sleutel}: grond zonder reden`);
        const tekst = g.waarom({ waarde: 'ROOD' });
        assert.ok(tekst.length > 40, `${sleutel}: de reden is te kort om iets uit te leggen`);
      }
    }
  });

  test('en de matrix laat die zes bij een beperking ook werkelijk zien', () => {
    const uit = kansenmatrix(
      feitenMet(congestie({ afname: 'ROOD', teruglevering: 'ROOD' })),
      {},
    );
    const per = new Map(uit.kansen.map((k) => [k.sleutel, k]));
    for (const sleutel of ['batterij', 'ems', 'peakshaving', 'laden', 'flexibiliteit', 'collectief']) {
      const k = per.get(sleutel);
      assert.ok(k, `${sleutel} ontbreekt in de matrix`);
      assert.equal(k.urgentie, 'KNELPUNT', `${sleutel}: urgentie is ${k.urgentie} bij beide richtingen beperkt`);
    }
  });
});

/* ============================================================================
   EEN ONAFHANKELIJKE MEETLAT VOOR DE RICHTINGSTABEL
   ----------------------------------------------------------------------------
   GEVONDEN MET EEN MUTATIETOETS en onafhankelijk nagerekend als een echt gat.

   De mutatie "maakte de tabel DRY": één gedeelde constante
   `const BEIDE = ['AFNAME','TERUGLEVERING']` voor alle twaalf oplossingen, in
   plaats van twaalf eigen lijsten. Dat is precies de opruiming die een mens
   doet die ziet dat vijf regels hetzelfde zijn — en daarbij verdwijnen de
   onderscheidingen die de hele tabel bestaansrecht geven.

   GEEN ENKELE POORT VING HEM, en de reden is leerzaam: de toetsen hierboven
   laten de module over ZICHZELF itereren. `CONGESTIERICHTING dekt precies de
   twaalf regels` blijft groen als elke regel beide richtingen krijgt, en
   `een afnamebeperking raakt alleen de oplossingen die afname raken` leest de
   verwachting UIT dezelfde tabel die zij toetst. Een toets die zijn meetlat
   uit het meetobject haalt, meet niets.

   DAAROM STAAT DE VERWACHTING HIER ALS LITERAL. Zij is geen kopie maar een
   TWEEDE lezing, met de grond per oplossing in de kop van regels.mjs.
   Verandert de tabel met goede redenen, dan hoort deze literal mee te
   veranderen — en dat is het moment waarop iemand de grond opnieuw opschrijft.
   ========================================================================== */
test('de richtingstabel klopt met een onafhankelijk opgeschreven verwachting', () => {
  const VERWACHT = {
    /* beide richtingen: maken ruimte of sturen aan beide kanten */
    batterij: ['AFNAME', 'TERUGLEVERING'],
    ems: ['AFNAME', 'TERUGLEVERING'],
    aansluiting: ['AFNAME', 'TERUGLEVERING'],
    collectief: ['AFNAME', 'TERUGLEVERING'],
    flexibiliteit: ['AFNAME', 'TERUGLEVERING'],
    /* alleen afname: vragen vermogen of vlakken de vraagpiek af */
    peakshaving: ['AFNAME'],
    laden: ['AFNAME'],
    warmtepomp: ['AFNAME'],
    klimaat: ['AFNAME'],
    /* alleen teruglevering: geven vermogen terug */
    zon: ['TERUGLEVERING'],
    carport: ['TERUGLEVERING'],
    /* geen van beide: verandert de belasting in normaal bedrijf niet */
    noodstroom: [],
  };

  assert.deepEqual(
    Object.keys(CONGESTIERICHTING).sort(),
    Object.keys(VERWACHT).sort(),
    'de tabel kent andere oplossingen dan deze verwachting; werk beide bij',
  );
  for (const [sleutel, verwacht] of Object.entries(VERWACHT)) {
    assert.deepEqual([...(CONGESTIERICHTING[sleutel] || [])].sort(), [...verwacht].sort(),
      `${sleutel}: de tabel zegt [${(CONGESTIERICHTING[sleutel] || []).join(', ')}] en deze toets `
      + `verwacht [${verwacht.join(', ')}]. Is de tabel met een goede reden veranderd, werk dan `
      + 'OOK de grond in de kop van regels.mjs bij.');
  }

  /* DE VERDELING ZELF IS HET SIGNAAL. Zou iemand de tabel "DRY maken" met één
     gedeelde constante, dan zijn alle twaalf gelijk — en dan rangschikt de
     urgentie-as niets meer. Deze drie tellingen vallen dan om. */
  const lijsten = Object.values(CONGESTIERICHTING);
  assert.equal(lijsten.filter((l) => l.length === 2).length, 5, 'er horen VIJF oplossingen beide richtingen te raken');
  assert.equal(lijsten.filter((l) => l.length === 1).length, 6, 'er horen ZES oplossingen één richting te raken');
  assert.equal(lijsten.filter((l) => l.length === 0).length, 1, 'er hoort ÉÉN oplossing geen richting te raken');
});

test('en een asymmetrische stand rangschikt werkelijk verschillend', () => {
  /* De gedragskant van de toets hierboven, en zij is nodig: de tabel kan
     kloppen terwijl de matrix haar niet gebruikt. Met afname beperkt en
     teruglevering vrij MOETEN de uitkomsten verschillen — anders is de
     richting niet aangekomen. */
  const uit = kansenmatrix(
    feitenMet(congestie({ afname: 'ROOD', teruglevering: 'TRANSPARANT' })),
    {},
  );
  const per = new Map(uit.kansen.map((k) => [k.sleutel, k.urgentie]));

  assert.equal(per.get('peakshaving'), 'KNELPUNT', 'peakshaving raakt afname en afname is beperkt');
  assert.equal(per.get('zon'), 'GEEN', 'zon raakt alleen teruglevering en die is vrij');
  assert.equal(per.get('carport'), 'GEEN', 'carport raakt alleen teruglevering en die is vrij');
  assert.notEqual(per.get('peakshaving'), per.get('zon'),
    'met één beperkte richting MOETEN deze twee verschillen; zijn zij gelijk, dan is de '
    + 'richting onderweg verloren of zijn alle oplossingen aan beide richtingen gehangen');

  /* En omgekeerd, zodat een verwisseling van de twee richtingen opvalt. Met
     ALLEEN teruglevering beperkt hoort het beeld precies te kantelen. */
  const omgekeerd = kansenmatrix(
    feitenMet(congestie({ afname: 'TRANSPARANT', teruglevering: 'ROOD' })),
    {},
  );
  const perOm = new Map(omgekeerd.kansen.map((k) => [k.sleutel, k.urgentie]));
  assert.equal(perOm.get('zon'), 'KNELPUNT', 'nu knelt teruglevering, dus zon wel');
  assert.equal(perOm.get('peakshaving'), 'GEEN', 'en afname is vrij, dus peakshaving niet');
});
