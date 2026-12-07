/* ============================================================================
   OPPORTUNITY INTELLIGENCE — toetsen
   ----------------------------------------------------------------------------
   De acceptatiecriteria uit paragraaf 5 tot en met 8 van de opdracht, als
   toetsen. Veel ervan zijn NEGATIEF: zij bewijzen dat iets NIET kan. Dat is
   hier belangrijker dan het omgekeerde, want de grootste schade van een
   kansenmatrix is een kans die er niet is.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  COMMERCIEEL, TECHNISCH, FINANCIEEL, BEWIJS, URGENTIE, COLLECTIEF,
  KLASSE, KLASSELABEL, KLASSEVOLGORDE, KLASSEUITLEG, datavolledigheid, kans,
} from '../kansen/assen.mjs';
import { verzamelSignalen, signaal, FAMILIE, KWALIFICATIEVELDEN, bewijskracht } from '../kansen/signalen.mjs';
import { REGELS, REGEL, keurRegels, DREMPEL, GEGEVEN, gegevenTekst } from '../kansen/regels.mjs';
import { kansenmatrix, sorteer, tel } from '../kansen/matrix.mjs';
import { STATUS } from '../bronnen.mjs';

/* --------------------------------------------------------------- bouwstenen */
const feit = (waarde, extra = {}) => ({ status: STATUS.GEMETEN, waarde, bron: 'toets', ...extra });

function feiten({ dak = 800, vbo = 1, bouwjaar = 1996, doel = 'kantoorfunctie',
  magToerekenen = true, kwalificatie = null, vestigingen = 2400 } = {}) {
  return {
    _aanvraag: { vastgoedtype: 'kantoorpand', rol: 'eigenaar' },
    _kwalificatie: kwalificatie,
    verblijfsobject: feit({ identificatie: 'x', gebruiksdoel: doel, oppervlakte_m2: 1741, bouwjaar }),
    pand: feit({ identificatie: 'p', bouwjaar, gebruiksdoel: doel, aantal_verblijfsobjecten: vbo }),
    dak: dak ? feit({ opp_dak_totaal_m2: dak, opp_dak_plat_m2: dak * 0.8, opp_dak_schuin_m2: dak * 0.2, hoogte_boven_maaiveld_m: 12 }) : null,
    netbeheerder: feit({ netbeheerder: 'Liander', zekerheid: 'EENDUIDIG', aandeel_grootste: 100 }),
    vestigingen: vestigingen ? feit({ vestigingen }) : null,
    congestie: { status: STATUS.GEWEIGERD, waarde: null },
    toerekening: { dak: { magToerekenen } },
    _geweigerd: [{ bron: 'EP-Online', reden: 'geen open licentie', veld: 'energielabel' }],
  };
}

/* ========================================================================== */
describe('de acht assen staan los van elkaar', () => {
  test('elke as is een eigen enumeratie, en geen van hen is een getal', () => {
    for (const as of [COMMERCIEEL, TECHNISCH, FINANCIEEL, BEWIJS, URGENTIE, COLLECTIEF, KLASSE]) {
      for (const v of Object.values(as)) {
        assert.equal(typeof v, 'string', `${v} is geen tekstwaarde; een as met getallen nodigt uit tot optellen`);
      }
    }
  });

  test('een kans draagt GEEN samengestelde score', () => {
    /* §5: "Gebruik geen enkele samengestelde score die deze verschillen
       onzichtbaar maakt." Deze toets valt om zodra iemand een veld toevoegt
       dat op een totaalscore lijkt. */
    const k = kansenmatrix(feiten(), { vastgoedtype: 'kantoorpand' }).kansen[0];
    for (const verboden of ['score', 'totaal', 'punten', 'gewicht', 'rating', 'waardering', 'index']) {
      assert.equal(k[verboden], undefined, `een kans draagt een veld '${verboden}'`);
    }
  });

  test('een oplossing kan commercieel AANGETOOND zijn met technische haalbaarheid ONBEKEND', () => {
    /* Dit is de kern van de opdracht: die twee assen waren eerder
       samengeperst, en daardoor verdween elke kans waarvan de techniek nog
       niet vaststond. */
    const m = kansenmatrix(feiten({ kwalificatie: { netbeperking: true } }), { vastgoedtype: 'kantoorpand' });
    const batterij = m.kansen.find((k) => k.sleutel === 'batterij');
    assert.equal(batterij.commercieel, COMMERCIEEL.AANGETOOND);
    assert.equal(batterij.technisch, TECHNISCH.ONBEKEND);
    assert.equal(batterij.klasse, KLASSE.CONCREET);
  });

  test('de financiele as onderscheidt GEEN_PRIJS van GEEN_VERBRUIK', () => {
    /* De eerste blokkade lost de directie op, de tweede een jaarnota. Dat
       verschil mag niet in één 'onbekend' verdwijnen.

       DEZE TOETS MAT TOT 4 DECEMBER 2026 MAAR ÉÉN KANT. Zij heette 'de
       financiele as onderscheidt GEEN_PRIJS van GEEN_VERBRUIK' en beweerde
       uitsluitend dat elke kans GEEN_VERBRUIK meldt — de GEEN_PRIJS-tak was
       via `kansenmatrix()` niet eens bereikbaar, want `signalen.mjs` maakte
       geen signaal `jaarverbruik` of `kwartierdata`. Een toets die de holle
       toestand vastpint, gaat niet rood als de as dood is. Nu wordt het
       VERSCHIL gemeten: dezelfde feiten, één keer zonder en één keer met een
       aangeleverd verbruik. De uitvoerige dekking staat in
       `scripts/rapport/kansen/test/niveau2-naad.test.mjs`. */
    const zonder = kansenmatrix(feiten(), { vastgoedtype: 'kantoorpand' });
    for (const k of zonder.kansen) {
      assert.equal(k.financieel, FINANCIEEL.GEEN_VERBRUIK,
        `${k.sleutel} meldt ${k.financieel} terwijl er geen verbruik bekend is`);
    }
    const met = kansenmatrix(feiten(), {
      vastgoedtype: 'kantoorpand',
      niveau2: { jaarverbruik_kwh: 450000 },
    });
    for (const k of met.kansen) {
      assert.equal(k.financieel, FINANCIEEL.GEEN_PRIJS,
        `${k.sleutel} meldt ${k.financieel} terwijl het verbruik bekend is en de prijs niet; `
        + 'dan ligt de blokkade bij Vibe Energy en niet bij de klant');
    }
  });

  test('urgentie zonder reden kan niet bestaan', () => {
    assert.throws(() => kans({
      sleutel: 't', naam: 'T',
      commercieel: COMMERCIEEL.PLAUSIBEL, technisch: TECHNISCH.ONBEKEND,
      financieel: FINANCIEEL.ONBEKEND, bewijs: BEWIJS.AFGELEID,
      urgentie: URGENTIE.KNELPUNT, urgentieReden: null,
      collectief: COLLECTIEF.ALLEEN, klasse: KLASSE.KANSRIJK, waarom: 'iets',
    }), /urgentie/);
  });

  test('een kans zonder reden kan niet bestaan', () => {
    assert.throws(() => kans({
      sleutel: 't', naam: 'T',
      commercieel: COMMERCIEEL.GEEN, technisch: TECHNISCH.ONBEKEND,
      financieel: FINANCIEEL.ONBEKEND, bewijs: BEWIJS.GEEN,
      urgentie: URGENTIE.GEEN, collectief: COLLECTIEF.ALLEEN,
      klasse: KLASSE.ONVOLDOENDE, waarom: '',
    }), /reden/);
  });

  test('een kans is bevroren: een module kan geen as bijwerken', () => {
    const k = kansenmatrix(feiten(), { vastgoedtype: 'kantoorpand' }).kansen[0];
    assert.throws(() => { k.klasse = KLASSE.CONCREET; }, TypeError);
  });

  test('datavolledigheid is een breuk en geen percentage', () => {
    const d = datavolledigheid(1, 3);
    assert.equal(d.heeft, 1);
    assert.equal(d.nodig, 3);
    assert.equal(d.volledig, false);
    assert.equal(d.percentage, undefined, 'een percentage nodigt uit tot middelen over ongelijke noemers');
  });
});

/* ========================================================================== */
describe('de signalen dragen hun herkomst', () => {
  test('een GEMETEN signaal zonder bron bestaat niet', () => {
    assert.throws(() => signaal({
      sleutel: 'x', familie: FAMILIE.VASTGOED, waarde: 1, tekst: 'iets',
      herkomst: BEWIJS.GEMETEN,
    }), /bron/);
  });

  test('een signaal zonder leesbare tekst bestaat niet', () => {
    assert.throws(() => signaal({
      sleutel: 'x', familie: FAMILIE.VASTGOED, waarde: 1, tekst: '',
      herkomst: BEWIJS.AFGELEID,
    }), /tekst/);
  });

  test('een sectorhypothese is zwakker dan een meting en verliest bij een botsing', () => {
    assert.ok(bewijskracht(BEWIJS.GEMETEN) > bewijskracht(BEWIJS.SECTORHYPOTHESE));
    assert.ok(bewijskracht(BEWIJS.AANGELEVERD) > bewijskracht(BEWIJS.AFGELEID));
  });

  test('alleen een EXPLICIET antwoord op een kwalificatievraag levert een signaal', () => {
    /* Overgeslagen is iets anders dan 'nee'. Een overgeslagen vraag die als
       'nee' telt, sluit oplossingen uit die niemand heeft uitgesloten. */
    const zonder = verzamelSignalen(feiten({ kwalificatie: { netbeperking: undefined } }), {});
    assert.equal(zonder.has('netbeperking'), false);
    const metNee = verzamelSignalen(feiten({ kwalificatie: { netbeperking: false } }), {});
    assert.equal(metNee.get('netbeperking').waarde, false);
  });

  test('elk kwalificatieveld heeft een leesbare betekenis', () => {
    for (const [veld, betekenis] of Object.entries(KWALIFICATIEVELDEN)) {
      assert.ok(betekenis.length > 10, `${veld} heeft geen bruikbare betekenis`);
    }
  });

  test('het daksignaal volgt de toerekening', () => {
    const mag = verzamelSignalen(feiten({ magToerekenen: true }), {});
    assert.ok(mag.has('dakoppervlak'));
    assert.equal(mag.has('dakoppervlak_gebouw'), false);

    const magNiet = verzamelSignalen(feiten({ magToerekenen: false }), {});
    assert.equal(magNiet.has('dakoppervlak'), false, 'het dak wordt toegerekend terwijl dat niet mag');
    assert.ok(magNiet.has('dakoppervlak_gebouw'));
  });

  test('een geweigerde bron levert een signaal en geen stilte', () => {
    const s = verzamelSignalen(feiten(), {});
    assert.ok(s.has('energielabel_geweigerd'));
    assert.ok(s.has('congestie_geweigerd'));
    assert.equal(s.get('energielabel_geweigerd').herkomst, BEWIJS.GEEN);
  });

  test('er wordt geen enkel signaal uit een gemiddelde verzonnen', () => {
    /* Een pand zonder dakmeting mag geen dakoppervlak krijgen. */
    const s = verzamelSignalen(feiten({ dak: null }), {});
    assert.equal(s.has('dakoppervlak'), false);
    assert.equal(s.has('dakvorm'), false);
  });
});

/* ========================================================================== */
describe('de productregels', () => {
  test('elke regel noemt minstens een signaal en een vervolggegeven', () => {
    const k = keurRegels();
    assert.deepEqual(k.bevindingen, []);
    assert.equal(k.ok, true);
  });

  test('er is een regel voor elke oplossing uit het contract', async () => {
    const { OPLOSSINGEN } = await import('../contracten.mjs');
    for (const o of OPLOSSINGEN) {
      assert.ok(REGEL.has(o.sleutel), `geen regel voor '${o.sleutel}'`);
    }
    assert.equal(REGELS.length, OPLOSSINGEN.length);
  });

  test('elk vervolggegeven is een SLEUTEL uit GEGEVEN en geen vrije tekst', () => {
    /* Vrije tekst groepeert niet: twee regels die hetzelfde gegeven nodig
       hebben, schreven het net anders op en kwamen als losse regels in het
       rapport. Dat kostte commercieel het sterkste blok: "met één jaarnota
       beoordelen wij vier oplossingen tegelijk". */
    for (const r of REGELS) {
      for (const g of r.nodig) {
        assert.ok(GEGEVEN[g], `${r.sleutel} vraagt '${g}' en dat staat niet in GEGEVEN`);
        assert.ok(!g.includes(' '), `${r.sleutel} vraagt '${g}'; dat is een zin en geen sleutel`);
      }
    }
  });

  test('gegevenTekst weigert een onbekende sleutel', () => {
    assert.throws(() => gegevenTekst('bestaat_niet'), /GEGEVEN/);
  });

  test('oplossingen die hetzelfde gegeven nodig hebben, groeperen', () => {
    /* Batterijopslag en peak shaving wachten allebei op kwartierdata. */
    const metKwartier = REGELS.filter((r) => r.nodig.includes('kwartierdata'));
    assert.ok(metKwartier.length >= 2, 'de groepering is niet te toetsen met minder dan twee regels');
  });

  test('elke drempel draagt een getal en geen tekst', () => {
    for (const [naam, waarde] of Object.entries(DREMPEL)) {
      assert.equal(typeof waarde, 'number', `${naam} is geen getal`);
      assert.ok(waarde > 0, `${naam} is niet positief`);
    }
  });
});

/* ========================================================================== */
describe('de afleiding naar de zes klassen', () => {
  test('een sectorhypothese kan NOOIT een concrete kans dragen', () => {
    /* §7: "Een sectorclassificatie bewijst geen individuele energiebehoefte."
       Een kantoorfunctie levert `wagenpark_waarschijnlijk`; laden mag daarop
       hooguit KANSRIJK worden. */
    const m = kansenmatrix(feiten({ dak: null }), { vastgoedtype: 'kantoorpand' });
    const laden = m.kansen.find((k) => k.sleutel === 'laden');
    assert.notEqual(laden.klasse, KLASSE.CONCREET);
    assert.equal(laden.bewijs, BEWIJS.SECTORHYPOTHESE);
  });

  test('een uitsluiting wint van elk signaal dat ervoor pleit', () => {
    const m = kansenmatrix(
      feiten({ dak: 4000, kwalificatie: { heeft_zonnepanelen: true, meer_eigen_opwek: true } }),
      { vastgoedtype: 'kantoorpand' },
    );
    const zon = m.kansen.find((k) => k.sleutel === 'zon');
    assert.equal(zon.klasse, KLASSE.NIET_RELEVANT);
    assert.ok(zon.uitsluitingen.length > 0);
    assert.match(zon.waarom, /al zonnepanelen/);
  });

  test('een niet-toerekenbaar dak sluit zonnepanelen uit voor DIT object', () => {
    const m = kansenmatrix(feiten({ dak: 4000, vbo: 30, magToerekenen: false }), { vastgoedtype: 'appartement' });
    const zon = m.kansen.find((k) => k.sleutel === 'zon');
    assert.equal(zon.klasse, KLASSE.NIET_RELEVANT);
    assert.match(zon.waarom, /gebouw/);
  });

  test('bij een collectief vastgoedtype wordt een kans COLLECTIEF en niet CONCREET', () => {
    const m = kansenmatrix(feiten({ kwalificatie: { netbeperking: true } }), { vastgoedtype: 'vve' });
    /* het vastgoedtype komt uit de aanvraag; zet hem daar ook */
    const f = feiten({ kwalificatie: { netbeperking: true } });
    f._aanvraag.vastgoedtype = 'vve';
    const m2 = kansenmatrix(f, { vastgoedtype: 'vve' });
    const batterij = m2.kansen.find((k) => k.sleutel === 'batterij');
    assert.equal(batterij.klasse, KLASSE.COLLECTIEF);
    assert.equal(batterij.collectief, COLLECTIEF.GEBIED);
  });

  test('de gemeentelijke bedrijvendichtheid maakt een pand NIET collectief', () => {
    /* GEMETEN FOUT: het CBS-signaal telt vestigingen in de hele gemeente en
       bestaat dus altijd. Toen de regels erop leunden, kreeg elk vrijstaand
       kantoorpand 'collectief te onderzoeken' bij laden en batterij. */
    const f = feiten({ vestigingen: 50000, vbo: 1 });
    const m = kansenmatrix(f, { vastgoedtype: 'kantoorpand' });
    for (const sleutel of ['laden', 'batterij', 'flexibiliteit', 'zon']) {
      const k = m.kansen.find((x) => x.sleutel === sleutel);
      assert.notEqual(k.collectief, COLLECTIEF.GEBIED,
        `${sleutel} heet collectief op grond van de gemeente`);
    }
  });

  test('AFHANKELIJK zegt WELK gegeven de doorslag geeft', () => {
    const m = kansenmatrix(feiten({ dak: null }), { vastgoedtype: 'kantoorpand' });
    const afhankelijk = m.kansen.filter((k) => k.klasse === KLASSE.AFHANKELIJK);
    assert.ok(afhankelijk.length > 0);
    for (const k of afhankelijk) {
      assert.ok(k.vervolggegevens.length > 0, `${k.sleutel} is afhankelijk maar noemt geen gegeven`);
      /* `vervolggegevens` draagt SLEUTELS; de reden draagt de leesbare tekst.
         Dat onderscheid is er met opzet: op de sleutel groepeert het
         wachtblok, de tekst leest de klant. */
      const tekst = gegevenTekst(k.vervolggegevens[0]);
      assert.ok(k.waarom.includes(tekst.slice(0, 24)),
        `${k.sleutel} noemt het beslissende gegeven niet in de reden`);
    }
  });

  test('ONVOLDOENDE blijft bestaan voor wanneer er werkelijk niets is', () => {
    const leeg = {
      _aanvraag: { vastgoedtype: null },
      _geweigerd: [],
    };
    const m = kansenmatrix(leeg, {});
    assert.ok(m.kansen.every((k) => k.klasse === KLASSE.ONVOLDOENDE),
      'met nul signalen hoort alles op ONVOLDOENDE te staan');
  });

  test('alle zes de klassen hebben een label en een uitleg', () => {
    for (const k of Object.values(KLASSE)) {
      assert.ok(KLASSELABEL[k], `${k} heeft geen label`);
      assert.ok(KLASSEUITLEG[k]?.length > 40, `${k} heeft geen bruikbare uitleg`);
      assert.ok(KLASSEVOLGORDE.includes(k), `${k} staat niet in de volgorde`);
    }
    assert.equal(KLASSEVOLGORDE.length, Object.keys(KLASSE).length);
  });

  test('de sortering zet concrete kansen bovenaan en niet-relevant onderaan', () => {
    const m = kansenmatrix(feiten({ kwalificatie: { netbeperking: true, heeft_zonnepanelen: true } }), { vastgoedtype: 'kantoorpand' });
    const eerste = m.kansen[0];
    const laatste = m.kansen[m.kansen.length - 1];
    assert.ok([KLASSE.CONCREET, KLASSE.KANSRIJK].includes(eerste.klasse));
    assert.equal(laatste.klasse, KLASSE.NIET_RELEVANT);
  });

  test('de telling klopt met het aantal kansen', () => {
    const m = kansenmatrix(feiten(), { vastgoedtype: 'kantoorpand' });
    const som = Object.values(m.telling.perKlasse).reduce((a, b) => a + b, 0);
    assert.equal(som, m.kansen.length);
    assert.equal(m.telling.totaal, REGELS.length);
  });

  test('zonder feitenobject is het een programmeerfout en geen lege uitkomst', () => {
    assert.throws(() => kansenmatrix(null, {}), /feitenobject/);
  });
});

/* ========================================================================== */
describe('de kwalificatie verrijkt zonder te verplichten', () => {
  test('zonder enig antwoord blijft de matrix werken', () => {
    const m = kansenmatrix(feiten({ kwalificatie: null }), { vastgoedtype: 'kantoorpand' });
    assert.equal(m.kansen.length, REGELS.length);
  });

  test('elk antwoord verschuift aantoonbaar iets', () => {
    const zonder = kansenmatrix(feiten(), { vastgoedtype: 'kantoorpand' }).telling.perKlasse;
    const met = kansenmatrix(
      feiten({ kwalificatie: { netbeperking: true, elektrificatie_wagenpark: true } }),
      { vastgoedtype: 'kantoorpand' },
    ).telling.perKlasse;
    assert.notDeepEqual(zonder, met, 'antwoorden op de kwalificatie veranderen niets aan de uitkomst');
    assert.ok((met.CONCREET || 0) > (zonder.CONCREET || 0));
  });

  test('een NEE-antwoord kan een oplossing uitsluiten', () => {
    const m = kansenmatrix(feiten({ kwalificatie: { continuiteit_belangrijk: false } }), { vastgoedtype: 'kantoorpand' });
    const nood = m.kansen.find((k) => k.sleutel === 'noodstroom');
    assert.equal(nood.klasse, KLASSE.NIET_RELEVANT);
  });
});

/* ============================================================================
   HET URGENTIEBLOK HERHAALT ZICHZELF NIET
   ----------------------------------------------------------------------------
   GEZIEN OP BLAD 6 VAN EEN PRODUCTIERAPPORTAGE, 7 december 2026, bij de
   visuele controle die §1 van de activeringsopdracht voorschrijft. Het blok
   "Waarom dit niet kan wachten" droeg vier zinnen die alle vier begonnen met
   "de netbeheerder meldt in dit gebied een beperking op…". Een `new Set` ving
   ze niet: zij zijn niet identiek, want het gebied heeft één congestiestand
   maar elke kansregel benoemt hem met een eigen staart.

   WAT HIER WORDT GETOETST IS DE EIGENSCHAP en niet de zin: een reden die als
   TEKST in een andere voorkomt, hoort te verdwijnen. Geen enkele toets
   hieronder noemt een Nederlandse formulering uit de regelmodules — die zou
   verouderen zodra iemand een reden herschrijft, en dat is in deze boom de
   meest voorkomende oorzaak van een toets die de reparatie tegenhoudt.
   ========================================================================== */
describe('de urgentieredenen worden ontdubbeld', () => {
  test('een reden die in een andere staat, verdwijnt — en de langste blijft', async () => {
    const { ontdubbelRedenen } = await import('../module-kansen.mjs');
    const kort = 'er is een beperking';
    const lang = `${kort}; en daarom vraagt dit een andere route`;
    const uit = ontdubbelRedenen([kort, lang]);
    assert.deepEqual(uit, [lang],
      'de korte variant blijft staan naast de lange die hem letterlijk bevat; dan herhaalt het '
      + 'urgentieblok zichzelf');
  });

  test('en de spiegel: twee redenen die niets delen, blijven allebei', () => {
    /* Zonder dit geval zou een ontdubbeling die ALLES weggooit ook groen staan,
       en dan verdwijnt een echte tweede reden uit het document. */
    const uit = ontdubbelRedenenHulp(['de afname knelt', 'de teruglevering knelt']);
    assert.equal(uit.length, 2);
  });

  test('de volgorde is lang naar kort, zodat de informatieve variant vooropstaat', () => {
    const uit = ontdubbelRedenenHulp(['kort hier', 'een duidelijk langere reden hier']);
    assert.equal(uit[0], 'een duidelijk langere reden hier');
  });

  test('leeg, null en dubbel leveren geen lege zin op', () => {
    /* Drietallig in de praktijk: `urgentieReden` mag null zijn — de fixture in
       dit bestand draagt dat geval zelf — en een null die als zin in het
       document belandt, is een lege bewering. */
    assert.deepEqual(ontdubbelRedenenHulp([]), []);
    assert.deepEqual(ontdubbelRedenenHulp([null, undefined]), []);
    assert.deepEqual(ontdubbelRedenenHulp(['a', 'a']), ['a']);
  });
});

/** Dezelfde functie, één keer geladen voor de synchrone toetsen hierboven. */
const { ontdubbelRedenen: ontdubbelRedenenHulp } = await import('../module-kansen.mjs');
