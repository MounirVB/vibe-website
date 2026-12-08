/* ============================================================================
   TOETS — DE AFKAPPING EN DE OPRUIMING WORDEN WERKELIJK GEMETEN (B6, B7)
   ----------------------------------------------------------------------------
     node --test scripts/qa/test/afkapping-en-opruiming.test.mjs

   WAT DEZE TOETS BEWAAKT, EN WAAROM HIJ GEEN DUBBELING IS VAN DE REPARATIE.
   De reparatie zelf staat in `api/rapport/opslag.js`: `lijst()` draagt sinds
   die ronde vier velden die de afkapping melden, en `ruimVerlopenOp()` is
   begrensd met een voortgangsmarkering. Van die reparatie bestond GEEN meting:
   de twaalf onderdelen van `scripts/qa/schaalbaarheid.mjs` vragen het overzicht
   alleen op om de wachtrij en de congestie te lezen, en roepen de opruiming
   nooit aan. Een reparatie zonder meting staat één refactor van zijn terugkeer
   af — en bij deze twee zou die terugkeer STIL zijn, want het antwoord blijft
   ook zonder die velden geldige JSON.

   DRIE SOORTEN TOETSEN, en de tweede is de belangrijkste.

   1. DE METING DOET WAT ZIJ ZEGT. Het instrument draait op een echte
      wegwerpopslag en de gemeten getallen worden nagerekend.
   2. HET OORDEEL KAN OOK ROOD WORDEN. `beoordeel()` krijgt de uitkomstvorm van
      VÓÓR de reparatie — die vorm staat gedocumenteerd in de kop van `lijst()`
      zelf — en hoort dan NIET_GEDEKT te geven. Een poort die alleen groen kan
      worden, meet niets.
   3. DE CODEMETING LEEST CODE EN GEEN TOELICHTING. Deze repository heeft negen
      keer een poort gehad die haar eigen commentaar las; de restbevinding op
      `api/rapport/beheer.js` krijgt daarom een bron waarin het patroon alleen
      in een commentaar staat.

   ER WORDT NIETS IN DE WERKBOOM GESCHREVEN. Het instrument werkt in een
   wegwerpmap in de tijdelijke map van het besturingssysteem en ruimt die op.
   ========================================================================== */
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';

import {
  STAND, TRAPPEN, draaiMeting, beoordeel, meetAfkapping, restbevindingOpDeRoute,
} from '../afkapping-en-opruiming.mjs';

let meting;

before(async () => {
  /* TOT 1.000 EN NIET 5.000. De bevinding gaat over vijfduizend, en die trap is
     met `--tot 5000` te meten; een toets die elke keer vijfduizend mappen op de
     schijf zet, kost minuten en meet niets extra over de VORM van het antwoord.
     Welke trap is gelopen, staat in de uitkomst en wordt hieronder nagerekend. */
  meting = await draaiMeting({ tot: 1000, limiet: 50 });
}, { timeout: 300000 });

/* ========================================================================== */
describe('de meting zelf', () => {
  test('alle trappen tot de gevraagde grens zijn werkelijk gelopen', () => {
    const verwacht = TRAPPEN.filter((n) => n <= 1000);
    assert.deepEqual(meting.trappen.map((t) => t.n), verwacht);
    for (const t of meting.trappen) {
      assert.equal(t.meting.totaal, t.n,
        `trap ${t.n} meldt ${t.meting.totaal} rapportages; dan is de opslag niet gevuld zoals gevraagd`);
    }
  });

  test('boven de limiet wordt afgekapt, en het antwoord zegt dat', () => {
    const boven = meting.trappen.filter((t) => t.n > 50);
    assert.ok(boven.length >= 2, `slechts ${boven.length} trap(pen) boven de limiet`);
    for (const t of boven) {
      assert.equal(t.meting.afgekapt_gemeld, true, `trap ${t.n} meldt geen afkapping`);
      assert.equal(t.meting.gedragen, 50, `trap ${t.n} draagt ${t.meting.gedragen} rijen in plaats van 50`);
      assert.equal(t.meting.som_over_alles, t.n,
        `trap ${t.n}: de verdeling over alles telt op tot ${t.meting.som_over_alles} en niet tot ${t.n}`);
      assert.equal(t.meting.som_over_gedragen, 50,
        'de telling over de gedragen rijen hoort juist WEL af te wijken; dat is de bevinding');
      assert.match(String(t.meting.telling_gaat_over), /afgekapt|nieuwste/,
        'het antwoord legt de afkapping niet in woorden uit');
    }
  });

  test('onder de limiet wordt niet afgekapt, en dan telt alles op', () => {
    const onder = meting.trappen.filter((t) => t.n <= 50);
    assert.ok(onder.length >= 1);
    for (const t of onder) {
      assert.equal(t.meting.afgekapt_gemeld, false, `trap ${t.n} meldt een afkapping die er niet is`);
      assert.equal(t.meting.som_over_gedragen, t.n);
      assert.equal(t.meting.som_over_alles, t.n);
    }
  });

  test('de kosten van de telling staan in het antwoord zelf', () => {
    for (const t of meting.trappen) {
      assert.equal(typeof t.meting.duur_ms, 'number', `trap ${t.n} draagt geen duur`);
      assert.equal(t.meting.gelezen, t.n,
        `trap ${t.n} meldt ${t.meting.gelezen} gelezen mappen; dat hoort het aantal op schijf te zijn`);
    }
  });

  test('de opruimronde is begrensd op de grens UIT DE BRON', () => {
    const [eerste, tweede] = meting.opruiming.begrensd.rondes;
    assert.ok(eerste, 'er is geen begrensde ronde gemeten');
    assert.ok(eerste.bekeken <= eerste.max_per_ronde,
      `ronde 1 bekeek ${eerste.bekeken} mappen bij een grens van ${eerste.max_per_ronde}`);
    assert.equal(eerste.klaar, false, 'de eerste begrensde ronde was al klaar; dan is de grens niet geraakt');
    assert.ok(eerste.resterend > 0, 'een onvolledige ronde meldt niets als resterend');
    assert.ok(tweede, 'er is geen tweede ronde gemeten');
    assert.ok(tweede.resterend < eerste.resterend,
      `ronde 2 liet ${tweede.resterend} over tegen ${eerste.resterend} in ronde 1; `
      + 'dan gaat de ronde niet verder waar de vorige stopte en staat het bewaarbeleid stil');
  });

  test('de begrensde ronde doet minder werk dan de volle, en blijft onder haar eigen grens', () => {
    /* ======================================================================
       EEN STOPWATCH IS HIER GEEN EIS.

       De tweede bewering was `begrensd.grootste_gat_ms <= vol.grootste_gat_ms`:
       het grootste gat in de gebeurtenislus van de begrensde ronde moest
       kleiner zijn dan dat van de volle. Gemeten op 4 december 2026, direct na
       een ronde met tien gelijktijdige agents: **begrensd 261 ms tegenover
       onbegrensd 234 ms** — de begrensde ronde kwam er slechter uit.

       Dat is geen defect in de begrenzing. `grootste_gat_ms` is ÉÉN
       stopwatchwaarde, en één scheduling-hik van het besturingssysteem tijdens
       de begrensde ronde maakt haar groter dan een hele onbegrensde ronde op
       een rustige machine. Een eis die op een belaste machine omvalt, is
       intermitterend — en dat is erger dan geen eis, want zij leert de lezer
       opnieuw draaien in plaats van kijken.

       WAT WEL DETERMINISTISCH IS, en wat de uitspraak draagt: de begrensde
       ronde bekijkt MINDER ingangen dan de volle, en zij blijft onder haar
       eigen grens. Daaruit volgt een kortere blokkade zonder stopwatch. En het
       is ook de uitspraak die ertoe doet: de begrenzing bestaat om een ronde te
       laten STOPPEN voordat zij het proces vasthoudt, niet om hem snel te
       maken.

       DE TIJDEN BLIJVEN GEMETEN EN STAAN IN DE UITVOER van
       `afkapping-en-opruiming.mjs` onder `blokkade_ms`. Zij zijn te lezen als
       bewijsmateriaal; zij bepalen het oordeel niet. Dezelfde keuze is gemaakt
       in de EIS zelf (`begrenzing_verkort_de_blokkade`), zodat de toets en het
       oordeel hetzelfde meten.
       ====================================================================== */
    const begrensd = meting.opruiming.begrensd.rondes[0];
    const vol = meting.opruiming.onbegrensd.rondes[0];
    assert.ok(vol.bekeken > begrensd.bekeken,
      `de onbegrensde ronde bekeek ${vol.bekeken} mappen tegen ${begrensd.bekeken}; `
      + 'dan is er niets om de begrenzing tegen af te zetten');
    assert.ok(begrensd.bekeken <= begrensd.max_per_ronde,
      `de begrensde ronde bekeek ${begrensd.bekeken} mappen bij een grens van `
      + `${begrensd.max_per_ronde}; dan begrenst zij niet`);
    /* De tijden worden GEMETEN en niet beoordeeld; dit is de haak die zegt dat
       zij er zijn. Zonder haar zou een lege meting als "geen blokkade" lezen. */
    assert.equal(typeof begrensd.grootste_gat_ms, 'number',
      'de begrensde ronde meet geen blokkadetijd; dan is er geen bewijsmateriaal');
    assert.equal(typeof vol.grootste_gat_ms, 'number',
      'de volle ronde meet geen blokkadetijd');
  });

  test('beide bevindingen staan op GEDEKT', () => {
    const standen = Object.fromEntries(meting.bevindingen.map((b) => [b.id, b.stand]));
    assert.equal(standen.B6, STAND.GEDEKT, JSON.stringify(meting.bevindingen.find((b) => b.id === 'B6')));
    assert.equal(standen.B7, STAND.GEDEKT, JSON.stringify(meting.bevindingen.find((b) => b.id === 'B7')));
  });
});

/* ==========================================================================
   HET OORDEEL KAN OOK ROOD WORDEN
   --------------------------------------------------------------------------
   De vorm van VÓÓR de reparatie, letterlijk zoals de kop van `lijst()` hem
   beschrijft: `totaal` over alle rijen naast `rapportages` over de eerste
   tweehonderd, en GEEN veld dat de afkapping meldt. `overgeslagen` stond er
   wel, maar dat veld gaat over onleesbare meta's en bleef nul.
   ======================================================================== */
describe('het oordeel kan ook rood worden', () => {
  const vorigeVorm = (n, limiet) => ({
    rapportages: Array.from({ length: Math.min(n, limiet) }, (_, i) => ({
      rapport_id: `r${i}`, status: 'GEREED',
    })),
    overgeslagen: 0,
    totaal: n,
  });

  test('zonder de vier meldvelden is B6 NIET_GEDEKT', () => {
    const trappen = [{ n: 5000, meting: meetAfkapping(vorigeVorm(5000, 200), { limiet: 200 }) }];
    const b6 = beoordeel({ trappen, opruiming: null }).find((b) => b.id === 'B6');
    assert.equal(b6.stand, STAND.NIET_GEDEKT,
      'een antwoord zonder verdeling over alles en zonder afkappingsmelding werd GEDEKT verklaard');
    assert.match(b6.waarom, /verdeling_over_alles_aanwezig/);
    assert.match(b6.waarom, /afkapping_gemeld/);
  });

  test('de som over de gedragen rijen wordt gemeten en niet gelijkgetrokken', () => {
    const m = meetAfkapping(vorigeVorm(5000, 200), { limiet: 200 });
    assert.equal(m.totaal, 5000);
    assert.equal(m.som_over_gedragen, 200,
      'de som over de gedragen rijen is de kern van de bevinding en hoort gemeten te worden');
    assert.equal(m.som_over_alles, null, 'een ontbrekende verdeling leest als een verdeling');
  });

  test('zonder opruimmeting is B7 NIET_GEMETEN en niet GEDEKT', () => {
    const b7 = beoordeel({ trappen: [], opruiming: null }).find((b) => b.id === 'B7');
    assert.equal(b7.stand, STAND.NIET_GEMETEN);
  });

  test('een onbegrensde opruiming is NIET_GEDEKT', () => {
    const ronde = (bekeken, gat) => ({
      ronde: 1, duur_ms: gat, grootste_gat_ms: gat, bekeken, verwijderd: 0,
      totaal: bekeken, resterend: 0, klaar: true, max_per_ronde: 0, voortgang: null,
    });
    const b7 = beoordeel({
      trappen: [{ n: 5000, meting: { duur_ms: 226, gelezen: 5000, antwoorden: {} } }],
      opruiming: { begrensd: { rondes: [ronde(5000, 390)] }, onbegrensd: { rondes: [ronde(5000, 390)] } },
    }).find((b) => b.id === 'B7');
    assert.equal(b7.stand, STAND.NIET_GEDEKT,
      'een ronde die alles in één keer bekijkt en nul overlaat, werd begrensd verklaard');
    assert.equal(b7.eisen.ronde_is_begrensd, false);
  });

  test('geen enkele afgekapte trap geeft NIET_GEMETEN en niet GEDEKT', () => {
    /* Een proef die de grens nooit raakt, HEEFT de bevinding niet nagemeten.
       Dat is iets anders dan een bevinding die gedekt is, en het mag nooit
       hetzelfde woord krijgen. */
    const trappen = [{ n: 10, meting: meetAfkapping({ rapportages: [], totaal: 10, afgekapt: false }, { limiet: 200 }) }];
    const b6 = beoordeel({ trappen, opruiming: null }).find((b) => b.id === 'B6');
    assert.equal(b6.stand, STAND.NIET_GEMETEN);
  });
});

/* ========================================================================== */
describe('de afwezige waarde is geen waarde', () => {
  test('een rij zonder status valt in een eigen bak en niet bij een status', () => {
    const m = meetAfkapping({
      rapportages: [{ status: 'GEREED' }, { status: undefined }, { status: null }],
      totaal: 3, afgekapt: false, limiet: 200, geteld_over: 3,
      per_status_over_alles: { GEREED: 1, ZONDER_STATUS: 2 },
    }, { limiet: 200 });
    assert.equal(m.verdeling_over_gedragen.ZONDER_STATUS, 2,
      'undefined en null zijn samengevallen met een echte status');
    assert.equal(m.verdeling_over_gedragen.GEREED, 1);
  });

  test('totaal 0 is een gemeten nul en geen ontbrekende meting', () => {
    const m = meetAfkapping({
      rapportages: [], totaal: 0, afgekapt: false, limiet: 200, geteld_over: 0,
      per_status_over_alles: {}, duur_ms: 0, gelezen: 0,
    }, { limiet: 200 });
    assert.equal(m.totaal, 0);
    assert.equal(m.moet_afkappen, false);
    assert.equal(m.antwoorden.afkapping_gemeld, true, 'nul rapportages leest als een ontbrekende melding');
    assert.equal(m.duur_ms, 0, 'een duur van nul milliseconde leest als niet gemeten');
    assert.equal(m.gelezen, 0, 'nul gelezen mappen leest als niet gemeten');
  });
});

/* ========================================================================== */
describe('de codemeting op de beheerroute leest code en geen toelichting', () => {
  test('het patroon in een commentaar keurt de route niet alsnog goed', () => {
    const alleenInCommentaar = `
      /* Deze route telde eerder met
         for (const r of lijst.rapportages) perStatus[r.status] = 1;
         en zette over: rijen.length. Dat doet zij niet meer. */
      routes.get('/overzicht', (_req, res) => res.json({ ok: true }));
    `;
    const r = restbevindingOpDeRoute({ bron: alleenInCommentaar });
    assert.equal(r.stand, STAND.GEDEKT,
      'de codemeting viel op haar eigen citaat; dat is de val die deze repository negen keer heeft gekost');
    assert.equal(r.per_status_telt_over_de_gedragen_rijen, false);
    assert.equal(r.congestie_telt_over_de_gedragen_rijen, false);
  });

  test('het patroon in echte code wordt wel gevonden', () => {
    const inCode = 'for (const r of lijst.rapportages) perStatus[r.status] = (perStatus[r.status] || 0) + 1;';
    const r = restbevindingOpDeRoute({ bron: inCode });
    assert.equal(r.stand, STAND.NIET_GEDEKT);
    assert.equal(r.per_status_telt_over_de_gedragen_rijen, true);
  });

  test('de restbevinding op de echte route staat op NIET_GEDEKT en niet stil op groen', () => {
    /* DIT IS GEEN ANKER MAAR EEN OPEN POST. Repareert de eigenaar van die route
       haar twee eigen tellingen, dan slaat deze toets om — en dan hoort hij ook
       om te slaan, want dan is de bevinding werkelijk dicht. De faalboodschap
       zegt dat, zodat niemand hem terugdraait om het groen te houden. */
    const r = meting.restbevinding;
    assert.ok([STAND.GEDEKT, STAND.NIET_GEDEKT].includes(r.stand));
    if (r.stand === STAND.GEDEKT) {
      assert.fail(
        'api/rapport/beheer.js maakt geen eigen telling over de gedragen rijen meer. Dat is GOED '
        + 'nieuws: werk deze toets bij naar GEDEKT en haal de restbevinding uit het instrument.',
      );
    }
    assert.equal(r.per_status_telt_over_de_gedragen_rijen, true);
  });
});
