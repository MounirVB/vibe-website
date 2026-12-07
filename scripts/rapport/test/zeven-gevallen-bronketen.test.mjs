/* ============================================================================
   DE ZEVEN GEVALLEN VAN §10, OP DE HELE BRONKETEN — TESTS
   ----------------------------------------------------------------------------
   WAT HIER WORDT VASTGEPIND, en waarom het een eigen bestand is.

   `REDEN` in `scripts/seo/lib/adresmatch.mjs` draagt zeven bronuitkomsten die
   §10 uit elkaar wil houden. De kop van dat bestand zegt er letterlijk bij dat
   "de bronadapter, de route en de voorkant dezelfde zeven gevallen uit elkaar
   moeten kunnen houden".

   GEMETEN VÓÓR DEZE RONDE, op de adapters in `../bronnen.mjs`:

     adres()            draagt `reden` op elke uitgang          — volledig
     verblijfsobject()  draagt op GEEN ENKELE uitgang `reden`
     pand()             idem
     dak()              idem
     opbrengst()        idem

   Het gevolg zat één laag hoger en was geen schoonheidsfout.
   `api/rapport/adres.js` doet bij de bevestigstap

       fout.reden = v.reden || REDEN.BRON_ONBEREIKBAAR;

   en `v` is de uitkomst van `verblijfsobject()`. Zonder `reden` valt daar dus
   ELKE bronuitslag op geval 4 — "de bron antwoordde dat hij niet kan leveren".
   Een uitgebleven antwoord (geval 7), een ontbrekende sleutel of een
   verdwenen endpoint (geval 5) en een vraag die wij zelf verkeerd stelden
   (geval 6) lezen dan alle drie als een storing bij de bron. Dat is precies de
   samenval die `REDEN` opheft.

   DRIE DINGEN DIE DEZE TOETSEN NIET DOEN:
     · zij raken het netwerk niet. `_zetHaalVoorTests()` zet één vervanger en
       `haal()` geeft die rechtstreeks terug, dus ook de herhaalpoging van
       `haalEcht()` komt er niet aan te pas;
     · zij schrijven niets in de werkboom;
     · zij leggen de VERTALING niet opnieuw vast. Welke HTTP-stand welk geval
       is, staat in `redenVanBronuitslag()` en wordt daar getoetst. Hier wordt
       alleen gemeten DAT elke adapter die vertaling gebruikt in plaats van
       zijn uitgang stil zonder code te laten.
   ========================================================================== */
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  _zetHaalVoorTests, verblijfsobject, pand, dak, opbrengst, STATUS,
} from '../bronnen.mjs';
import { REDEN } from '../../seo/lib/adresmatch.mjs';
import { bevestig } from '../../../api/rapport/adres.js';

afterEach(() => _zetHaalVoorTests(null));

/** Eén vast antwoord voor elke opvraging. */
function antwoord(a) {
  _zetHaalVoorTests(async () => a);
}

const VBO = '0202010000123456';
const PAND = '0202100000123456';
const PUNT = 'POINT(5.9 51.98)';

/* De vier adapters die een adres tot een rapportgetal maken, met een aanroep
   die werkelijk tot een opvraging leidt. Een aanroep zonder identificatie komt
   niet bij de bron en hoort hier dus niet in. */
const ADAPTERS = [
  ['verblijfsobject', () => verblijfsobject(VBO)],
  ['pand', () => pand(PAND)],
  ['dak', () => dak(PAND)],
  ['opbrengst', () => opbrengst({ coordinaat: PUNT })],
];

describe('§10 · elke bronuitslag draagt zijn eigen geval, op elke adapter', () => {
  /* De vier bronuitslagen die `redenVanBronuitslag()` onderscheidt, met de
     HTTP-stand die hen oplevert. Elke stand is een stand die een echte dienst
     werkelijk geeft: 0 = er kwam geen antwoord (abort of transportfout, zo
     levert `haalEcht()` hem op), 401 = geen sleutel of geen recht, 503 = de
     dienst kan niet leveren, 400 = onze vraag wordt niet geaccepteerd. */
  const GEVALLEN = [
    ['geval 7 · er kwam geen antwoord', { ok: false, status: 0, fout: 'timeout' },
      REDEN.BRON_TIJDELIJK_ONBEREIKBAAR],
    ['geval 7 · de dienst wees ons af op tempo', { ok: false, status: 429 },
      REDEN.BRON_TIJDELIJK_ONBEREIKBAAR],
    ['geval 5 · geen sleutel of geen recht', { ok: false, status: 401 },
      REDEN.BRON_NIET_GECONFIGUREERD],
    ['geval 4 · de dienst kan niet leveren', { ok: false, status: 503 },
      REDEN.BRON_ONBEREIKBAAR],
    ['geval 6 · wij stelden een vraag die de bron niet accepteert', { ok: false, status: 400 },
      REDEN.INTERNE_FOUT],
  ];

  for (const [naam, uitslag, verwacht] of GEVALLEN) {
    for (const [adapter, aanroep] of ADAPTERS) {
      test(`${adapter}: ${naam}`, async () => {
        antwoord(uitslag);
        const r = await aanroep();
        assert.equal(r.status, STATUS.FOUT,
          `${adapter} hoort een bronuitslag als FOUT te melden en niet als een uitspraak`);
        assert.equal(r.reden, verwacht,
          `${adapter} geeft reden ${JSON.stringify(r.reden)} in plaats van ${verwacht}. `
          + 'Zonder eigen code valt deze uitslag bij de aanroeper op BRON_ONBEREIKBAAR, '
          + 'en dan lezen vier verschillende oorzaken als één storing.');
      });
    }
  }
});

describe('§10 · geval 1 — de bron antwoordde en had niets bruikbaars', () => {
  test('verblijfsobject: een leeg featuresveld is GEEN_RESULTAAT en geen storing', async () => {
    antwoord({ ok: true, status: 200, ct: 'application/json', body: { features: [] } });
    const r = await verblijfsobject(VBO);
    assert.equal(r.status, STATUS.ONBEKEND);
    assert.equal(r.reden, REDEN.GEEN_RESULTAAT,
      'een register dat niets heeft, is geval 1 en niet een onbekende zonder code');
  });

  test('pand: idem', async () => {
    antwoord({ ok: true, status: 200, ct: 'application/json', body: { features: [] } });
    const r = await pand(PAND);
    assert.equal(r.status, STATUS.ONBEKEND);
    assert.equal(r.reden, REDEN.GEEN_RESULTAAT);
  });

  test('dak: een 404 op dit ene pand is GEEN_RESULTAAT en niet geval 5', async () => {
    /* DIT IS DE UITZONDERING OP `redenVanBronuitslag()`, en zij is bewust.
       Die functie leest een 404 als een verdwenen endpoint — dat is waar voor
       een VAST endpoint. Hier staat de identificatie IN het pad, dus een 404
       zegt: dit pand zit niet in deze collectieversie. De bestaande code
       onderscheidt dat al op `status`; deze toets pint vast dat de code die
       erbij hoort geval 1 is en niet geval 5. */
    antwoord({ ok: false, status: 404 });
    const r = await dak(PAND);
    assert.equal(r.status, STATUS.ONBEKEND);
    assert.equal(r.reden, REDEN.GEEN_RESULTAAT);
    assert.match(r.waarom, /collectie/i);
  });

  test('dak: zonder attributen is het ook geval 1', async () => {
    antwoord({ ok: true, status: 200, ct: 'application/json', body: { feature: { CityObjects: {} } } });
    const r = await dak(PAND);
    assert.equal(r.status, STATUS.ONBEKEND);
    assert.equal(r.reden, REDEN.GEEN_RESULTAAT);
  });

  test('opbrengst: een geldig antwoord zonder E_y is geval 1 en geen bronstoring', async () => {
    /* HET VERSCHIL DOET ERTOE. Hier stond één tak voor `!r.ok || geen E_y`, en
       daarmee werd een dienst die netjes antwoordde als onbereikbaar gemeld. */
    antwoord({ ok: true, status: 200, ct: 'application/json', body: { outputs: {} } });
    const r = await opbrengst({ coordinaat: PUNT });
    assert.equal(r.status, STATUS.FOUT);
    assert.equal(r.reden, REDEN.GEEN_RESULTAAT);
  });
});

describe('§10 · en de bevestigroute geeft het geval dóór in plaats van het te platten', () => {
  /* HIER ZAT HET GEVOLG, en daarom staat deze toets erbij. `api/rapport/adres.js`
     doet `fout.reden = v.reden || REDEN.BRON_ONBEREIKBAAR`. Zolang
     `verblijfsobject()` geen `reden` droeg, viel elke bronuitslag van de
     bevestigstap op geval 4 — ook een uitgebleven antwoord en een ontbrekend
     recht. Deze toets meet de uitkomst aan het EIND van de keten, want daar
     leest een bezoeker haar.

     DE VRAAG MOET LANGS DE VOORCONTROLES KOMEN. `bevestig()` weigert eerst een
     vraag zonder plaats of straat (geval VRAAG_ONTBREEKT); die weigering komt
     vóór de opvraging en zou deze meting onzichtbaar maken. */
  const vraag = { vbo_id: VBO, straat: 'Utrechtseweg', huisnummer: '310', plaats: 'Arnhem' };

  const DOORGEEF = [
    ['er kwam geen antwoord', { ok: false, status: 0, fout: 'timeout' }, REDEN.BRON_TIJDELIJK_ONBEREIKBAAR],
    ['geen sleutel of geen recht', { ok: false, status: 401 }, REDEN.BRON_NIET_GECONFIGUREERD],
    ['onze eigen vraag werd geweigerd', { ok: false, status: 400 }, REDEN.INTERNE_FOUT],
    ['de dienst kan niet leveren', { ok: false, status: 503 }, REDEN.BRON_ONBEREIKBAAR],
  ];

  for (const [naam, uitslag, verwacht] of DOORGEEF) {
    test(`bevestig(): ${naam} → ${verwacht}`, async () => {
      antwoord(uitslag);
      await assert.rejects(
        () => bevestig(vraag),
        (e) => {
          assert.equal(e.code, 'BRON_ONBEREIKBAAR',
            'de HTTP-klasse blijft gelijk: geen van de vier is een uitspraak over het adres');
          assert.equal(e.reden, verwacht,
            `de bevestigroute meldt ${JSON.stringify(e.reden)} in plaats van ${verwacht}`);
          return true;
        },
      );
    });
  }

  test('bevestig(): een onbekend verblijfsobject blijft geval 1 en geen storing', async () => {
    antwoord({ ok: true, status: 200, ct: 'application/json', body: { features: [] } });
    const r = await bevestig(vraag);
    assert.equal(r.reden, REDEN.GEEN_RESULTAAT);
  });
});

describe('§10 · een uitgang zonder opvraging draagt GEEN bronreden', () => {
  /* WAAROM DIT EEN EIGEN TOETS IS EN GEEN VERGETEN GEVAL. Wordt een adapter
     zonder identificatie aangeroepen, dan is er niets gevraagd en dus geen
     bronuitslag. Een code als GEEN_RESULTAAT zou daar een uitspraak van de
     bron suggereren die de bron niet heeft gedaan; de reden van de vorige
     ketenstap is dan de enige die ergens op rust. Deze toets houdt die
     uitgangen expliciet LEEG, zodat niemand ze later "voor de volledigheid"
     vult. */
  const ZONDER = [
    ['verblijfsobject', () => verblijfsobject(null)],
    ['pand', () => pand(null)],
    ['dak', () => dak(null)],
    ['opbrengst', () => opbrengst({ coordinaat: null })],
  ];
  for (const [naam, aanroep] of ZONDER) {
    test(`${naam} zonder identificatie: ONBEKEND zonder reden`, async () => {
      let gevraagd = 0;
      _zetHaalVoorTests(async () => { gevraagd += 1; return { ok: false, status: 0 }; });
      const r = await aanroep();
      assert.equal(gevraagd, 0, `${naam} deed een opvraging zonder identificatie`);
      assert.equal(r.status, STATUS.ONBEKEND);
      assert.equal(r.reden, undefined,
        'een uitgang zonder opvraging hoort geen bronreden te dragen');
    });
  }
});
