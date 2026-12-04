/* ============================================================================
   TWEE GATEN IN DE ENGINE: GEEN PEILDATUM, EN EEN BLOKKADE ZONDER SOORT
   ----------------------------------------------------------------------------
   1 · DE PEILDATUM. `stelSamen()` bouwde de modulecontext met vastgoedtype,
   entiteit, collectief, rol, intentie en toerekening — en zonder DATUM. Elke
   module die iets over geldigheid moet weten, kan dat daarom niet: het
   subsidieblad toetst vandaag alleen `status === GOEDGEKEURD` en
   `zichtbaarheid === 'PUBLIEK'` en kijkt niet naar `geldig_van`/`geldig_tot`,
   want het hééft geen datum om tegen te leggen. Alle SPRILA-posten in
   `data/prijzen/prijsstaffels.json` staan op `geldig_tot: 2026-12-18`; vanaf 19
   december zou het blad diezelfde bedragen blijven tonen. §20 verbiedt dat
   letterlijk.

   DE DATUM MOET DIE VAN HET DOCUMENT ZIJN en niet die van de klok. Anders
   wordt een rapport dat uit zijn momentopname wordt HERBOUWD tegen de dag van
   de herbouw gelegd, en dan is het niet meer hetzelfde document — precies wat
   de reproduceerbaarheid belooft dat niet gebeurt.

   2 · DE BLOKKADE ZONDER SOORT. `ONVOLDOENDE_DATA` droeg uitsluitend een
   prozareden. Een afnemer kon "wij hebben uw adres niet eenduidig kunnen
   vaststellen" dus niet onderscheiden van "wij hebben uw objectlijst nodig"
   zonder op tekst te matchen. Dat verschil is commercieel het grootste dat er
   is: het eerste is een mislukking, het tweede is een vraag aan de klant.

   HET GEVAL DAT DIT AANWEES. `corporatiebezit` staat in de publieke
   keuzelijst, draagt entiteit `portefeuille` en vraagt dus een objectlijst —
   die de publieke aanvraagreis niet verzamelt. Elke publieke aanvraag van dat
   type eindigt daarmee op ONVOLDOENDE_DATA. Dat de reis die lijst niet kan
   verzamelen, staat buiten dit bestand; dat de uitkomst machineleesbaar zegt
   WAT er ontbreekt, staat erin.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  bouwContext, stelSamen, verzamelFeiten, lokaleBronnen, BLOKKADESOORT, VASTGOEDTYPEN,
} from '../engine.mjs';
import { AANVRAAGVELDEN } from '../contracten.mjs';

const KOP = 'straat,huisnummer,postcode,plaats,naam';
const RIJ = 'Utrechtseweg,300,6812AR,Arnhem,Pand A';

const basis = (over = {}) => ({
  _aanvraag: { vastgoedtype: 'bedrijfspand' },
  gemeente: { gemeentecode: '0202', naam: 'Arnhem', provincie: 'Gelderland' },
  geoBron: { bron: 'BZK Bestuurlijke Grenzen', endpoint: 'https://example.invalid', ophaaldatum: '2026-11-30' },
  netbeheerder: {
    status: 'GEMETEN', bron: 'Netbeheerderregister', herkomst: 'AFGELEID', opgehaald: '2026-10-10',
    waarde: { netbeheerder: 'Liander', zekerheid: 'EENDUIDIG', alternatieven: [] },
  },
  ...over,
});

/* ==========================================================================
   1 · DE PEILDATUM
   ========================================================================== */
describe('de modulecontext draagt een peildatum', () => {
  test('de context draagt de velden die zij al droeg, ONGEWIJZIGD', () => {
    /* §5: geen bestaande functionaliteit weghalen. Deze toets staat vóór de
       nieuwe eis, zodat een reparatie die de context verbouwt hier omvalt. */
    const ctx = bouwContext(basis(), { generatiedatum: '2026-12-04' });
    for (const veld of ['vastgoedtype', 'entiteit', 'collectief', 'rol', 'intentie', 'toerekening']) {
      assert.ok(Object.hasOwn(ctx, veld), `de context draagt geen '${veld}' meer`);
    }
    assert.equal(ctx.vastgoedtype, 'bedrijfspand');
    assert.equal(ctx.entiteit, 'pand');
    assert.equal(ctx.collectief, false);
  });

  test('de peildatum is de generatiedatum van het document', () => {
    const ctx = bouwContext(basis(), { generatiedatum: '2026-12-04' });
    assert.equal(ctx.peildatum, '2026-12-04');
  });

  test('bij een herbouw komt zij UIT de momentopname en niet uit de klok', () => {
    /* Zonder deze regel zou hetzelfde rapportnummer morgen een ander oordeel
       over dezelfde subsidiepost geven. */
    const ctx = bouwContext(basis({ _generatiedatum: '2026-11-29' }), {});
    assert.equal(ctx.peildatum, '2026-11-29');
  });

  test('een meegegeven datum wint van de datum in de momentopname', () => {
    const ctx = bouwContext(basis({ _generatiedatum: '2026-11-29' }), { generatiedatum: '2026-12-20' });
    assert.equal(ctx.peildatum, '2026-12-20');
  });

  test('zonder datum is het vandaag, en nooit null of undefined', () => {
    /* Een ontbrekende peildatum die als waarde leest, is de val waar dit
       hele onderwerp op rust: `null > geldig_tot` is false, en dan is elke
       verlopen post weer geldig. */
    const ctx = bouwContext(basis(), {});
    assert.match(ctx.peildatum, /^\d{4}-\d{2}-\d{2}$/);
  });

  test('de peildatum in de context is DEZELFDE als de generatiedatum op het rapport', () => {
    /* De koppeling, en niet twee losse metingen. Liepen die twee uiteen, dan
       beoordeelt het document zijn eigen inhoud tegen een andere dag dan hij
       op de omslag draagt. */
    for (const datum of ['2026-12-04', '2026-11-29', '2027-01-01']) {
      const f = basis();
      const r = stelSamen(f, { generatiedatum: datum });
      assert.equal(r.generatiedatum, datum);
      assert.equal(bouwContext(f, { generatiedatum: datum }).peildatum, r.generatiedatum);
    }
  });
});

/* ==========================================================================
   2 · DE SOORT VAN EEN BLOKKADE
   ========================================================================== */
describe('elke ONVOLDOENDE_DATA zegt machineleesbaar WAAROM', () => {
  test('de soortenlijst is een witte lijst en draagt de vijf gevallen', () => {
    assert.equal(BLOKKADESOORT.constructor, undefined, 'BLOKKADESOORT is geen witte lijst');
    for (const s of ['ONBEKEND_TYPE', 'KWALIFICATIE_ONGELDIG', 'GEEN_GEMEENTE',
      'OBJECTLIJST_ONTBREEKT', 'MINIMUMSET_INCOMPLEET']) {
      assert.equal(BLOKKADESOORT[s], s, `BLOKKADESOORT.${s}`);
    }
  });

  /* DE ENGINE ZET DE SOORT, EN DEZE TOETS ZET HEM NIET ZELF. Hier stond een
     feitenobject met `_blokkade_soort` MET DE HAND ingevuld. Dat meet of
     `stelSamen()` een veld doorgeeft, en niet of de engine het ooit vult —
     en gemeten op 4 december 2026 vulde `verzamelFeiten()` het bij deze
     blokkade NIET. De toets stond groen op een soort die in productie nooit
     voorkwam. Daarom draait zij nu over `verzamelFeiten()`.

     GEEN NETWERK: de weigering valt in stap 1c-bis, vóór elke opvraging. Een
     portefeuillerapportage is adresloos, dus er is ook geen adres op te
     halen. */
  test('een ontbrekende objectlijst draagt OBJECTLIJST_ONTBREEKT, uit de engine zelf', async () => {
    for (const type of ['corporatiebezit', 'portefeuille']) {
      const feiten = await verzamelFeiten({ vastgoedtype: type, gemeente: 'Arnhem' }, lokaleBronnen());
      assert.ok(feiten._blokkade, `${type}: de engine blokkeert niet zonder objectlijst`);
      const r = stelSamen(feiten);
      assert.equal(r.status, 'ONVOLDOENDE_DATA', type);
      assert.equal(r.blokkade.soort, BLOKKADESOORT.OBJECTLIJST_ONTBREEKT,
        `${type}: de uitgang zegt niet machineleesbaar dat hij een VRAAG is`);
      assert.ok(r.blokkade.waarom.includes('objectlijst'), r.blokkade.waarom);
      /* En de prozareden blijft staan waar zij stond. Een afnemer die vandaag
         `waarom` leest, mag niet omvallen. */
      assert.equal(r.waarom, r.blokkade.waarom);
      /* HET GEVRAAGDE VELD, EN NIET EEN ZIN. Hierop kan een aanvraagreis
         bouwen zonder op tekst te matchen. */
      assert.deepEqual(r.blokkade.vraagt, ['portefeuille_csv'], type);
    }
  });

  test('het gevraagde veld bestaat ook werkelijk in AANVRAAGVELDEN', () => {
    /* Een veldnaam die niet in het contract staat, is voor een afnemer niet in
       te vullen; die zou een vraag stellen die nergens aankomt. */
    for (const v of ['portefeuille_csv']) assert.ok(AANVRAAGVELDEN.includes(v), v);
  });

  test('een verzonnen gevraagd veld komt NIET in de uitkomst', () => {
    const r = stelSamen(basis({
      _blokkade: 'x',
      _blokkade_soort: 'OBJECTLIJST_ONTBREEKT',
      _blokkade_vraagt: ['portefeuille_csv', 'bestaat_niet', '', null, 42],
    }));
    assert.deepEqual(r.blokkade.vraagt, ['portefeuille_csv']);
  });

  test('een blokkade die niets te vragen heeft, draagt een LEGE lijst en geen null', async () => {
    /* Een onbekend vastgoedtype vraagt niets: die aanvraag is gewoon fout.
       Leeg en gevuld zijn daarmee twee verschillende antwoorden; `null` zou
       een derde geval zijn dat niets betekent.

       OVER `verzamelFeiten()` EN NIET OVER EEN FEITENOBJECT MET DE HAND.
       Gemeten: `stelSamen({_aanvraag:{vastgoedtype:'bestaat-niet'}})` zonder
       `_blokkade` werpt op `VASTGOEDTYPEN[type].label` — en dat is geen
       productieweg, want `verzamelFeiten()` zet daar altijd eerst de blokkade.
       Een toets die die weg nabouwt, meet een object dat de motor nooit
       maakt. */
    const feiten = await verzamelFeiten({ vastgoedtype: 'bestaat-niet' }, lokaleBronnen());
    const r = stelSamen(feiten);
    assert.equal(r.status, 'ONVOLDOENDE_DATA');
    assert.equal(r.blokkade.soort, BLOKKADESOORT.ONBEKEND_TYPE);
    assert.deepEqual(r.blokkade.vraagt, []);
  });

  test('een onvolledige minimumset draagt MINIMUMSET_INCOMPLEET', () => {
    const zonder = basis();
    delete zonder.netbeheerder;
    const r = stelSamen(zonder);
    assert.equal(r.status, 'ONVOLDOENDE_DATA');
    assert.equal(r.blokkade.soort, BLOKKADESOORT.MINIMUMSET_INCOMPLEET);
    assert.match(r.blokkade.waarom, /minimumset/);
  });

  test('een blokkade ZONDER soort krijgt geen verzonnen soort', () => {
    /* Een terugval op een van de vijf zou een afnemer een onderscheid geven
       dat er niet is. `null` is hier het eerlijke antwoord. */
    const r = stelSamen(basis({ _blokkade: 'iets wat deze lijst niet kent' }));
    assert.equal(r.status, 'ONVOLDOENDE_DATA');
    assert.equal(r.blokkade.soort, null);
    assert.equal(r.blokkade.waarom, 'iets wat deze lijst niet kent');
  });

  test('een onbekende soort wordt geweigerd en niet doorgelaten', () => {
    const r = stelSamen(basis({ _blokkade: 'x', _blokkade_soort: 'VERZONNEN' }));
    assert.equal(r.blokkade.soort, null,
      'een soort die niet in BLOKKADESOORT staat, hoort niet in de uitkomst te komen');
  });

  test('een GEREED rapport draagt GEEN blokkade', () => {
    const r = stelSamen(basis());
    assert.equal(r.status, 'GEREED');
    assert.equal(r.blokkade ?? null, null);
  });
});

/* ==========================================================================
   3 · HET GEVAL `corporatiebezit`, van begin tot eind
   --------------------------------------------------------------------------
   De keten die het gatenregister beschreef, nu meetbaar in één plaats: het
   type staat in de publieke keuzelijst, draagt entiteit `portefeuille` en
   vraagt dus een lijst. Dat is geen bug in het type maar een naad tussen de
   reis en de engine; wat de engine kan doen is de naad BENOEMEN.
   ========================================================================== */
describe('corporatiebezit vraagt een objectlijst, en zegt dat nu ook zo', () => {
  test('het type bestaat, is publiek aanvraagbaar en draagt entiteit portefeuille', () => {
    const t = VASTGOEDTYPEN.corporatiebezit;
    assert.ok(t, 'corporatiebezit is geen vastgoedtype');
    assert.equal(t.entiteit, 'portefeuille');
    assert.notEqual(t.in_aanvraagreis, false,
      'corporatiebezit staat in de keuzelijsten van aanvraag.js; die vlag hoort dat te volgen');
  });

  test('portefeuille draagt dezelfde eis maar is NIET publiek aanvraagbaar', () => {
    assert.equal(VASTGOEDTYPEN.portefeuille.entiteit, 'portefeuille');
    assert.equal(VASTGOEDTYPEN.portefeuille.in_aanvraagreis, false);
  });

  test('met een objectlijst komt corporatiebezit wél door de engine', () => {
    /* Zonder deze helft zou de toets ook slagen op een engine die
       corporatiebezit altijd weigert. */
    const f = basis({
      _aanvraag: { vastgoedtype: 'corporatiebezit', portefeuille_csv: [KOP, RIJ].join('\n') },
    });
    const r = stelSamen(f);
    assert.equal(r.status, 'GEREED', r.waarom || '');
    assert.equal(r.blokkade ?? null, null);
  });
});
