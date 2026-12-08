/* ============================================================================
   TOETS — DE NAMETING VAN DE TERUGMELDKETEN
   ----------------------------------------------------------------------------
   node --test docs/strategisch-dossier/test/nameting.test.mjs

   WAT HIER WORDT VASTGEHOUDEN, in deze orde:

     1. DE CONTROLES VINDEN IETS. Elke foutlijst wordt op een VERZONNEN regel
        aangezet. Een poort die alleen op de echte tabel groen staat, bewijst
        niet dat hij iets meet — dat is twaalf keer de oorzaak geweest.
     2. ELKE SONDE DRAAIT en geeft een uitspraak, geen `undefined`.
     3. DE ANKERLAAG MEET EEN KOPPELING en geen omgeving: een bestaand pad, een
        afwezig pad en een dubbelzinnige basisnaam geven drie verschillende
        uitkomsten.
     4. DE NAMETING GAAT VOOR OP DE RONDE. Voor elk gat dat bij nameting open
        bleek, wordt hier gemeten dat zijn cluster in ronde 1 of 2 is gesloten —
        dus dat de afleiding hem ZONDER deze module als AANTOONBAAR_OPGELOST
        zou opschrijven — en dat `verantwoording.mjs` hem nu als open belegt.
     5. DE ECHTE TABEL IS NIET VEROUDERD.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  NAMETING, UITKOMSTEN, SONDESOORTEN_EXTRA, ZONDER_ANKER, FOUTLIJSTEN,
  nameet, verouderd, ankers, losPadOp, ketenclusters, draaiEigenSonde,
} from '../gaten/nameting.mjs';
import { CLUSTERS, REGISTER, boekhouding } from '../gaten/herkomst.mjs';
import { UIT_DE_TERUGMELDKETEN } from '../gaten/reconciliatie.mjs';
import { verantwoord, KLASSEN, PAKKETTEN } from '../verantwoording.mjs';
import { REQUIREMENTS } from '../requirements.mjs';

const U = nameet();
const V = verantwoord();

/* ========================================================================== */
describe('de nameting staat en is niet verouderd', () => {
  test('elke regel draagt een bestaand gat, een bekende uitkomst en een bekende klasse', () => {
    const ids = new Set(REGISTER.gaten.map((g) => g.id));
    for (const [gat, r] of Object.entries(NAMETING)) {
      assert.ok(ids.has(gat), `${gat} staat niet in register.json`);
      assert.ok(UITKOMSTEN[r.uitkomst], `${gat} draagt uitkomst ${r.uitkomst}`);
      assert.ok(KLASSEN[r.klasse], `${gat} draagt klasse ${r.klasse}`);
      assert.ok(r.grond && r.grond.length > 80, `${gat} draagt een grond van ${r.grond?.length} tekens`);
    }
  });

  test('elke sonde DRAAIT en geeft een uitspraak — geen onbekende soort', () => {
    for (const [gat, r] of Object.entries(NAMETING)) {
      assert.ok(r.sonde, `${gat} draagt geen sonde; dan is dit proza`);
      const uit = draaiEigenSonde(r.sonde);
      assert.notEqual(uit, undefined, `${gat} draagt sondesoort ${r.sonde.soort}, en die kent deze module niet`);
      assert.equal(uit, true,
        `de sonde van ${gat} geeft ${uit}. Bij \`false\` is de uitkomst ${r.uitkomst} niet meer de `
        + 'gemeten stand en hoort deze regel opnieuw te worden gewogen; bij `null` is er niets gemeten');
    }
  });

  test('een open regel is bij een BESTAAND pakket belegd, en niet bij dit pakket', () => {
    for (const [gat, r] of Object.entries(NAMETING)) {
      if (r.klasse !== 'BELEGD_BIJ_ANDER_PAKKET') continue;
      assert.ok(PAKKETTEN.includes(r.pakket), `${gat} is belegd bij '${r.pakket}' en dat pakket bestaat niet`);
      assert.notEqual(r.pakket, 'gaten-303',
        `${gat} is bij dit pakket zelf belegd; dan hoort hij ZELF_UITVOERBAAR_OPEN te zijn of gebouwd`);
    }
  });

  test('de echte nameting is NIET verouderd', () => {
    assert.ok(!verouderd(U), `EINDOORDEEL NAMETING = VEROUDERD: ${
      FOUTLIJSTEN.map((k) => `${k}=${(U[k] ?? []).length}`).join(' ')}`);
  });

  test('de telling sluit: nagemeten + niet nagemeten dekt de terugmeldclusters', () => {
    const uitRonde12 = U.rijen.filter((r) => r.gemeten_keten === 'RONDE1_2').length;
    assert.equal(uitRonde12 + U.niet_nagemeten, U.ketenclusters,
      `${uitRonde12} nagemeten uit ronde 1/2 plus ${U.niet_nagemeten} niet nagemeten is niet `
      + `${U.ketenclusters}`);
    assert.equal(U.ketenclusters, new Set([
      ...boekhouding().indexen.ronde1, ...boekhouding().indexen.ronde2,
    ]).size);
  });
});

/* ========================================================================== */
describe('de controles vinden iets — op verzonnen regels', () => {
  /* De controles van deze module werken op de echte tabel; om te bewijzen dat
     zij iets vinden, worden hier de GEVALLEN nagebootst die zij horen te
     vangen. Dat kan niet door `nameet()` te voeden — die leest de vaste tabel —
     dus toetst dit blok de drie regels waarop de controles rusten. */

  test('een sonde met een onbekende soort geeft `undefined` en niet stil `null`', () => {
    assert.equal(draaiEigenSonde({ soort: 'DEZE_BESTAAT_NIET', pad: 'x' }), undefined);
  });

  test('een sonde die niet kan draaien geeft NIET GEMETEN en geen onwaar', () => {
    /* Een ontbrekend requirement-id is niet hetzelfde als een requirement
       zonder review: het eerste is NIET GEMETEN. */
    assert.equal(draaiEigenSonde({ soort: 'REQUIREMENT_ZONDER_REVIEW', ids: ['BESTAAT-99'] }), null);
  });

  test('REQUIREMENT_ZONDER_REVIEW meet de matrix en niet zijn eigen tekst', () => {
    const metReview = REQUIREMENTS.filter((r) => r.review).map((r) => r.id);
    const zonder = REQUIREMENTS.filter((r) => !r.review).map((r) => r.id);
    assert.ok(metReview.length > 0 && zonder.length > 0,
      'deze toets meet niets als alle requirements dezelfde kant op staan');
    assert.equal(SONDESOORTEN_EXTRA.REQUIREMENT_ZONDER_REVIEW({ ids: [zonder[0]] }), true);
    assert.equal(SONDESOORTEN_EXTRA.REQUIREMENT_ZONDER_REVIEW({ ids: [metReview[0]] }), false);
    assert.equal(
      SONDESOORTEN_EXTRA.REQUIREMENT_ZONDER_REVIEW({ ids: [zonder[0], metReview[0]] }), false,
      'één requirement MET reviewbewijs maakt de claim "geen van hen draagt er een" onwaar',
    );
  });

  test('REQUIREMENT_NOEMT_NIET leest de drie velden van één requirement', () => {
    /* Hij hoort WAAR te zijn op iets wat het requirement niet aanwijst, ONWAAR
       op iets wat het wél aanwijst, en NIET GEMETEN op een onbekend id. Zonder
       dat tweede geval zou hij altijd waar zijn en niets meten. */
    const f = SONDESOORTEN_EXTRA.REQUIREMENT_NOEMT_NIET;
    assert.equal(f({ id: 'PROD-04', patroon: 'dit-bestand-bestaat-niet-999' }), true);
    assert.equal(f({ id: 'PROD-04', patroon: 'herstelproef' }), false,
      'PROD-04 noemt herstelproef.mjs in zijn implementatieveld; dan hoort deze sonde onwaar te zijn');
    assert.equal(f({ id: 'BESTAAT-99', patroon: 'x' }), null);
  });

  test('CODE_STRIKT laat een naam in een TEKENREEKS niet als code lezen', () => {
    /* De val uit de kop van nameting.mjs, als geval. `publicatiekalender` staat
       in `proces.mjs` uitsluitend in een label en in `materialen.mjs` als
       uitgevoerde functie; alleen de tweede is een werkende laag. */
    assert.equal(draaiEigenSonde({
      soort: 'CODE', pad: 'scripts/authority/pr/proces.mjs', patroon: 'publicatiekalender',
    }), true, 'het label staat er, met commentaar eruit');
    assert.equal(draaiEigenSonde({
      soort: 'CODE_STRIKT', pad: 'scripts/authority/pr/proces.mjs', patroon: 'publicatiekalender',
    }), false, 'met tekenreeksen eruit blijft er in dat bestand geen code over die de naam draagt');
    assert.equal(draaiEigenSonde({
      soort: 'CODE_STRIKT', pad: 'scripts/authority/pr/materialen.mjs', patroon: 'export function publicatiekalender',
    }), true);
  });

  test('een sonde op een bestand dat niet bestaat is ONWAAR en niet NIET GEMETEN', () => {
    /* Met opzet: een regel die naar een verdwenen bestand wijst, hoort op te
       vallen. `null` zou hem stil laten passeren. */
    assert.equal(draaiEigenSonde({ soort: 'CODE', pad: 'bestaat/echt/niet.mjs', patroon: 'x' }), false);
    assert.equal(draaiEigenSonde({ soort: 'AFWEZIG_IN_CODE', pad: 'bestaat/echt/niet.mjs', patroon: 'x' }), false);
  });
});

/* ========================================================================== */
describe('de ankerlaag meet een koppeling, niet een omgeving', () => {
  test('drie soorten pad geven drie uitkomsten', () => {
    /* EEN GEVOLGD BESTAAND BESTAND, en met opzet niet nameting.mjs zelf: de
       ankerlaag leest `git ls-files`, dus een bestand dat nog niet is
       toegevoegd bestaat voor haar niet. Dat is dezelfde grens die in deze
       branch al eens is opgeschreven — een sondepad moet een GEVOLGD bestand
       zijn, anders breekt het in een verse boom. */
    const bestaand = losPadOp('docs/strategisch-dossier/gaten/herkomst.mjs');
    assert.equal(bestaand.ok, true, 'een gevolgd pad wordt niet herkend');

    const weg = losPadOp('scripts/dit/bestaat/echt/niet.mjs');
    assert.equal(weg.ok, false);
    assert.match(weg.waarom, /bestaat niet in deze boom/);

    /* DE BASISNAAMROUTE WEIGERT EEN NAAM DIE TWEE BESTANDEN AANWIJST. Zonder
       die weigering zou de ankerlaag een gok als meting laten lezen. */
    const dubbel = losPadOp('render.mjs');
    assert.equal(dubbel.ok, false);
    assert.match(dubbel.waarom, /wijst \d+ bestanden aan/);
  });

  test('een pad dat alleen met zijn STAART wordt genoemd, wordt opgelost', () => {
    const u = losPadOp('gaten/herkomst.mjs');
    assert.equal(u.ok, true);
    assert.equal(u.pad, 'docs/strategisch-dossier/gaten/herkomst.mjs');
  });

  test('elke terugmeldcluster heeft een drietallige ankerstand', () => {
    const rijen = ankers();
    assert.equal(rijen.length, ketenclusters().length);
    for (const r of rijen) {
      assert.ok([true, false, null].includes(r.stand), `${r.gat} draagt stand ${r.stand}`);
      if (r.stand === null) {
        assert.equal(r.aanwezig.length, 0);
      }
      if (r.stand === true) assert.ok(r.aanwezig.length > 0);
    }
  });

  test('de verklaarde ankerloze clusters zijn precies de gemeten ankerloze', () => {
    const gemeten = ankers().filter((a) => a.stand === false).map((a) => a.gat).sort();
    assert.deepEqual(gemeten, Object.keys(ZONDER_ANKER).sort(),
      'de lijst met redenen loopt uit de pas met de meting. Verdwijnt er een bestand uit de boom, '
      + 'dan komt er een cluster bij en hoort hier een reden te worden opgeschreven');
    for (const [gat, reden] of Object.entries(ZONDER_ANKER)) {
      assert.ok(reden.length > 25, `${gat} draagt geen leesbare reden`);
    }
  });

  test('de drie standen tellen op tot alle terugmeldclusters', () => {
    const { na_te_meten: a, niet_na_te_meten: b, geen_anker: c } = U.ankers;
    assert.equal(a + b + c, U.ketenclusters);
    assert.ok(c > 0, 'geen enkel cluster zonder anker: dan meet deze laag haar derde uitkomst nooit');
  });
});

/* ========================================================================== */
describe('DE NAMETING GAAT VOOR OP DE AFLEIDING UIT DE RONDES', () => {
  /* ==========================================================================
     DIT IS HET GEVAL DAT DE MODULE RECHTVAARDIGT. Voor elk gat dat bij nameting
     nog open bleek, geldt: zijn cluster is in ronde 1 of ronde 2 gesloten, dus
     ZONDER deze module schrijft `verantwoord()` hem op als AANTOONBAAR_OPGELOST
     met de integratiecommit van die ronde als enige bewijs. Met deze module
     staat hij open en bij een pakket belegd.

     Beide helften worden hier gemeten: de ronde-stand uit `herkomst.mjs` en de
     uitkomst uit `verantwoording.mjs`.
     ======================================================================== */
  const boek = boekhouding();
  const inRonde12 = new Set([
    ...boek.indexen.ronde1.map((i) => CLUSTERS[i].leden[0]),
    ...boek.indexen.ronde2.map((i) => CLUSTERS[i].leden[0]),
  ]);

  test('de gaten die de nameting WEERSPREEKT, zouden zonder haar als gesloten gelden', () => {
    /* ───────── DEZE ASSERTIE IS DRIE KEER VERSCHOVEN, EN ELKE KEER OMDAT ZIJ
       DE REPARATIE TEGENHIELD DIE ZIJ MOEST BEWAKEN ─────────
       Eerst stond er `open.length >= 7` — een AANTAL, dat onwaar werd zodra één
       van de zeven werd gedicht. Daarna `klasse === 'BELEGD_BIJ_ANDER_PAKKET'`
       — een KLASSENAAM, die §11 op dezelfde dag afschafte. Daarna
       `open.length > 0` over de uitkomst GAT_STAAT_NOG — een UITKOMSTNAAM, en
       die werd onwaar op 6 december 2026 toen het laatste gat met die naam werd
       gedicht: G-daef74dd, de hero-CTA die op 369 pagina's niet was aangesloten.
       De eis was op dat moment letterlijk "er moet nog iets openstaan", en dat
       is geen eigenschap van deze module maar van de stand van het werk.

       WAT DEZE TOETS WERKELIJK WIL WETEN is dat de nameting de terugmeldketen
       WEERSPREEKT: dat zij clusters anders beoordeelt dan de keten, die ze als
       gesloten zou opschrijven met niets anders dan een integratiecommit. Dat
       weerspreken is in de module zelf vastgelegd — `UITKOMSTEN[x]
       .weerspreekt_de_keten` — en het geldt voor BEIDE tegenspraken:
       GAT_STAAT_NOG ("de keten rekende dit af en het gebrek staat nog") en
       GEDICHT_IN_DIT_PAKKET ("de keten rekende dit af, het stond nog, en het is
       hier gebouwd"). De tweede is het STERKERE bewijs van nut: daar is het
       gebrek niet alleen gevonden maar ook weggewerkt.

       De eis vuurt dus zodra de nameting niets meer weerspreekt — dan is zij
       een lijst en geen nameting — en niet zodra iemand het laatste gat dicht.
       De AANTALLEN staan in de uitvoer, waar zij mogen veranderen.

     TWEE PAKKETTEN KWAMEN HIER ONAFHANKELIJK UIT, in dezelfde ronde en elk
     in hun eigen werkboom. Dat staat erbij omdat het iets zegt over het
     defect en niet over de pakketten: wie de keten van welke kant ook
     narekent, komt op dezelfde regel uit. */
    const weerspreekt = Object.entries(NAMETING)
      .filter(([, r]) => UITKOMSTEN[r.uitkomst]?.weerspreekt_de_keten === true);
    assert.ok(weerspreekt.length > 0,
      'geen enkele regel weerspreekt de terugmeldketen; dan toetst de lus hieronder niets en is '
      + 'deze module een lijst in plaats van een nameting.');
    const open = weerspreekt.filter(([, r]) => r.uitkomst === 'GAT_STAAT_NOG');
    console.log(`      ${weerspreekt.length} van de ${Object.keys(NAMETING).length} nagemeten gaten `
      + `weerspreken de keten; ${open.length} daarvan staan nog open`);
    let uitDeRondes = 0;
    for (const [gat, r] of weerspreekt) {
      const rij = V.regels.find((x) => x.gat === gat);
      assert.ok(rij, `${gat} staat niet in de verantwoording`);
      assert.equal(rij.grondsoort, 'CODEMETING',
        `${gat} draagt grondsoort ${rij.grondsoort}; een nameting IS een codemeting`);
      assert.equal(rij.sonde_uitslag, true,
        `de sonde van ${gat} bevestigt zijn eigen uitkomst niet`);
      if (r.uitkomst === 'GAT_STAAT_NOG') {
        /* ───────── DEZE ASSERTIE EISTE DE KLASSENAAM EN MEET NU DE STAND ─────
           Hier stond `assert.equal(rij.klasse, 'BELEGD_BIJ_ANDER_PAKKET')`. Dat
           was de klasse die deze gaten op 5 december droegen, maar niet wat deze
           toets wil weten: §11 heeft die stand op diezelfde dag afgeschaft — zij
           is geen eindstatus — en toen was de assertie rood op een regel die
           precies even open stond als ervoor.

           WAT HIJ WIL WETEN is dat de nameting deze gaten OPEN houdt waar de
           terugmeldketen ze als gesloten zou opschrijven. Die eigenschap is waar
           onder elke open klasse en zij vuurt zodra zo'n gat op een gesloten
           stand belandt — ook op een nieuwe open klasse die later bijkomt. */
        assert.ok(KLASSEN[rij.klasse].open,
          `${gat} staat op ${rij.klasse} en wordt niet als open geteld, terwijl de nameting zegt dat `
          + 'het gebrek er nog is');
        assert.notEqual(rij.klasse, 'AANTOONBAAR_OPGELOST',
          `${gat} staat op opgelost — precies de uitkomst die zonder deze nameting uit de `
          + 'terugmeldketen zou rollen');
        /* HET PAKKET BLIJFT LEESBAAR, ook nadat §11 de overdracht ophief: het
           staat dan in `voormalig_pakket`. Zonder die gelijkheid is niet meer te
           zien waar de nameting het gat had belegd. Dit geldt voor een gat dat
           nog BELEGD is; een gedicht gat is nergens meer belegd. */
        assert.equal(rij.pakket ?? rij.voormalig_pakket, r.pakket,
          `${gat} is zijn pakketherkomst kwijt`);
      } else {
        /* GEDICHT, EN DAN HOORT ER EEN TOETS ONDER TE STAAN EN GEEN RONDE. Een
           gat dat de keten als gesloten afboekte en dat hier is GEBOUWD, is het
           sterkste bewijs dat deze module nut heeft — maar alleen als het bewijs
           een draaiende toets is en niet de integratiecommit van die ronde. */
        assert.equal(rij.klasse, 'AANTOONBAAR_OPGELOST',
          `${gat} is in een pakket gebouwd en staat op ${rij.klasse}`);
        assert.ok(rij.toets,
          `${gat} heet gebouwd zonder een toets te noemen; dan rust de uitkomst op proza`);
        assert.equal(rij.commit ?? null, null,
          `${gat} is in een pakket gebouwd en draagt tóch een ronde-commit als bewijs`);
      }
      if (inRonde12.has(gat)) uitDeRondes += 1;
    }
    /* ───────── OOK HIER: DE EIGENSCHAP, NIET HET AANTAL ─────────────────────
       Hier stond `uitDeRondes >= 6`. Dat was de stand van 5 december 2026, en
       hij werd onjuist door het dichten van G-99a36e74 — een van die zes. De
       ondergrens hield dus dezelfde reparatie tegen als de assertie hierboven,
       en op dezelfde manier: door een momentopname als eis te dragen.

       WAAROM DEZE MODULE BESTAAT is dat zij de terugmeldketen WEERSPREEKT: zij
       houdt gaten open die de keten als gesloten zou opschrijven. Die
       eigenschap is waar zolang er MINSTENS ÉÉN zo'n gat is; bij nul is de
       nameting een lijst zonder werking en hoort dat te worden gemeld. Het
       EN WAT DE TOETS WERKELIJK WIL WETEN, scherper gezegd: dat de nameting
       NUT heeft — dat zij minstens een cluster openhoudt dat de terugmeldketen
       als gesloten zou opschrijven. Die eigenschap is waar bij zeven en bij
       een, en zij vuurt zodra de nameting niets meer weerspreekt; dan hoort
       iemand te kijken of de keten eindelijk gelijk heeft of of er een regel
       stil van uitkomst is gewisseld.

     TWEE PAKKETTEN KWAMEN HIER ONAFHANKELIJK UIT, in dezelfde ronde en elk
     in hun eigen werkboom. Dat staat erbij omdat het iets zegt over het
     defect en niet over de pakketten: wie de keten van welke kant ook
     narekent, komt op dezelfde regel uit.
       aandeel staat in de uitvoer, waar het mag veranderen. */
    assert.ok(uitDeRondes > 0,
      `geen van de ${weerspreekt.length} weersproken gaten komt uit ronde 1 of 2. Dan weerspreekt `
      + 'deze module de terugmeldketen nergens meer, en is zij geen nameting maar een lijst.');
    console.log(`      ${uitDeRondes} van die ${weerspreekt.length} zouden zonder deze nameting uit `
      + 'de terugmeldketen als GESLOTEN rollen');
  });

  test('het gat dat in dit pakket is gebouwd, staat met een TOETS en niet met een commit', () => {
    const rij = V.regels.find((x) => x.gat === 'G-87cb2fd4');
    assert.ok(rij);
    assert.equal(rij.klasse, 'AANTOONBAAR_OPGELOST');
    assert.equal(rij.grondsoort, 'CODEMETING');
    assert.equal(rij.toets, 'api/test/wachtrijherstel.test.mjs');
    assert.equal(rij.sonde_uitslag, true, 'de sonde bevestigt de reparatie van queueherstel niet');
    assert.ok(inRonde12.has('G-87cb2fd4'),
      'G-87cb2fd4 kwam niet uit ronde 1 of 2; dan is hij niet door de terugmeldketen gesloten en '
      + 'is deze toets geen bewijs voor het nut van de nameting');
  });

  test('de vijf bevestigde gaten houden hun klasse, met een codemeting eronder', () => {
    const eens = Object.entries(NAMETING).filter(([, r]) => r.uitkomst === 'GAT_IS_GEDICHT');
    assert.equal(eens.length, 5);
    for (const [gat] of eens) {
      const rij = V.regels.find((x) => x.gat === gat);
      assert.equal(rij.klasse, 'AANTOONBAAR_OPGELOST', `${gat} staat op ${rij.klasse}`);
      assert.equal(rij.grondsoort, 'CODEMETING',
        `${gat} rust nog op de terugmeldketen; dan heeft de nameting hem niets gegeven`);
    }
  });

  test('de verantwoording telt dezelfde namingen als deze module', () => {
    assert.equal(V.nagemeten, Object.keys(NAMETING).length);
    for (const [k, n] of Object.entries(U.per_uitkomst)) {
      assert.equal(V.per_nameting[k], n, `de uitkomst ${k} loopt uit de pas: ${V.per_nameting[k]} tegen ${n}`);
    }
  });

  test('elke regel die de TERUGMELDKETEN verliet, staat op een lijst met een reden', () => {
    /* DIT IS DE BOEKHOUDING VAN DE TERUGMELDKETEN. 209 is de stand van vóór de
       nameting en dat getal BEWEEGT NIET: het is een feit over het verleden en
       geen huidige meting. Wat ervan af gaat, moet verantwoord zijn.

       ───────── DEZE TOETS TELDE ALLEEN DE NAMETING, EN WERD ROOD ────────────
       Hier stond `TERUGMELDKETEN + NAMETING.length === 209`, met in de
       toelichting "loopt dat uiteen, dan heeft een regel stil van grondsoort
       gewisseld". Op 5 december 2026 liep het uiteen zonder dat er iets stil
       gebeurde: de §11-reconciliatie haalde VIJF regels uit die keten — twee
       door ze op een meting te herclassificeren, drie door ze de sonde te
       geven die zij nooit hadden. Alle vijf een verbetering, en de toets ving
       ze als defect.

       WAT HIJ NU MEET is de volledige afboeking: de keten plus ALLE regels die
       haar met een reden hebben verlaten, is nog steeds 209. Een regel die
       zonder op zo'n lijst te staan van grondsoort wisselt, laat de som niet
       uitkomen — en dat is wat deze toets wil weten. */
    const verlaten = [...new Set([...Object.keys(NAMETING), ...UIT_DE_TERUGMELDKETEN])];
    assert.equal(V.per_grondsoort.TERUGMELDKETEN + verlaten.length, 209,
      `${V.per_grondsoort.TERUGMELDKETEN} regels rusten nog op de terugmeldketen en ${verlaten.length} `
      + 'hebben haar met een reden verlaten; samen horen dat de 209 van vóór de nameting te zijn. '
      + 'Komt dat niet uit, dan is een regel van grondsoort gewisseld zonder op de nameting of op '
      + 'UIT_DE_TERUGMELDKETEN te staan.');

    /* En elke verlater draagt werkelijk een meting; zonder deze helft zou de
       som ook uitkomen door een naam op de lijst te zetten. */
    for (const gat of verlaten) {
      const rij = V.regels.find((x) => x.gat === gat);
      assert.ok(rij, `${gat} staat op een verlaterslijst en niet in de verantwoording`);
      assert.notEqual(rij.grondsoort, 'TERUGMELDKETEN',
        `${gat} staat op een verlaterslijst en rust nog op de terugmeldketen`);
      assert.ok(rij.sonde || rij.commit || rij.dubbel_met,
        `${gat} heeft de terugmeldketen verlaten zonder sonde, commit of verwijzing`);
    }
  });
});
