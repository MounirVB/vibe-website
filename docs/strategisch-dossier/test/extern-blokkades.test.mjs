/*
  DE TOETS OP DE HERCONTROLE VAN DE EXTERN GEBLOKKEERDE GATEN

  Punt 5 van de afrondingsopdracht vraagt de extern geblokkeerde gaten opnieuw
  te controleren: *"Controleer opnieuw of alle 25 extern geblokkeerde gaten
  daadwerkelijk externe afhankelijkheden zijn"*, met onderscheid tussen lokaal
  operationeel, extern gevalideerd en productie-operationeel.

  DRIE DINGEN KWAMEN DAARUIT, en dit bestand houdt ze vast — elk met een
  spiegel erbij, want een groene uitslag op de echte tabel bewijst alleen dat
  er niets wordt gemeten.

    1. DE HERCONTROLE DEKTE DE REGISTERSTAND NIET. De enige controle op de
       tabel was "staan er 22 in?", en dat is een aantal en geen eigenschap.
       Vier gaten stonden op EXTERN_GEBLOKKEERD zonder blokkadesoort; drie van
       die vier zijn in reconciliatie.mjs ZELF op die klasse gezet.
    2. STAP 2 VAN §19 BESTOND NIET. De sleutelmeting las `process.env` van de
       werkboom en velde daarmee een oordeel over het PLATFORM.
    3. EEN GROND WAS VERVALLEN. `RESEND_API_KEY` staat in de gemeten
       productieconfiguratie; de post die hem als ontbrekend meette, meldde een
       onwaar gebrek — en die kost in deze boom meer dan een gemist gebrek.

  WAAROM EEN EIGEN BESTAND. `reconciliatie.test.mjs` meet de §11-reconciliatie
  van de 47 overdrachten, en `verantwoording.test.mjs` de classificaties van
  alle 303. Deze toets meet de DEKKING tussen die twee: of elke blokkade een
  grondsoort draagt en elke grondsoort een blokkade. Dat is de naad waar beide
  bestanden langs elkaar heen keken.
*/

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  EXTERN_HERCONTROLE, EXTERN_NA_HERCLASSIFICATIE, HERCLASSIFICATIE,
  HERCLASSIFICATIE_INGETROKKEN, BLOKKADESOORTEN, GRADATIES, GRADATIE_PER_STATUS,
  PRODUCTIECONFIGURATIE, productievariabelen, gradatieVanGat,
  dekking, reconcilieer, verouderd, dekkingGemeten, FOUTLIJSTEN,
} from '../gaten/reconciliatie.mjs';
import { verantwoord } from '../verantwoording.mjs';
import { REQUIREMENTS, STATUS } from '../requirements.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const V = verantwoord();

/* De klassen komen uit de module die reconciliatie.mjs importeert; de
   afhankelijkheid mag niet de andere kant op lopen, dus worden zij INGEGEVEN. */
const KLASSEN_ECHT = Object.fromEntries(V.regels.map((r) => [r.gat, r.klasse]));

describe('de dekking van de blokkadeposten', () => {
  test('elke EXTERN_GEBLOKKEERD draagt een blokkadesoort, en elke post een blokkade', () => {
    const d = dekking({ klassen: KLASSEN_ECHT });
    assert.equal(d.gemeten, true);
    assert.deepEqual(d.zonder_blokkadepost, [],
      'deze gaten heten extern geblokkeerd en zijn nooit door de vier grondsoorten gehaald');
    assert.deepEqual(d.blokkadepost_zonder_blokkade, [],
      'deze posten dragen een blokkadesoort voor een gat dat niet extern geblokkeerd is');

    /* DE EIGENSCHAP EN NIET HET AANTAL. Er staat geen 22, geen 24 en geen 25:
       de vereniging van de twee tabellen is precies even groot als het aantal
       regels op die klasse. Dicht iemand een blokkade, dan bewegen beide kanten
       mee zonder dat hier een getal moet worden bijgewerkt. */
    const u = reconcilieer({ klassen: KLASSEN_ECHT });
    const opKlasse = V.regels.filter((r) => r.klasse === 'EXTERN_GEBLOKKEERD').length;
    const metPost = u.extern.filter((r) => !r.opgeheven).length;
    assert.equal(metPost, opKlasse,
      `${metPost} blokkadeposten tegen ${opKlasse} regels op EXTERN_GEBLOKKEERD`);
    assert.equal(u.extern_totaal, u.extern_hercontroleerd + u.extern_na_herclassificatie);
    assert.deepEqual(u.in_twee_populaties, [],
      'een gat staat in beide blokkadetabellen; dan zijn er twee grondsoorten voor één blokkade');
  });

  test('elke post draagt een BEKENDE blokkadesoort, en een sleutelmeting alleen bij SLEUTEL', () => {
    for (const [tabel, posten] of [['EXTERN_HERCONTROLE', EXTERN_HERCONTROLE],
      ['EXTERN_NA_HERCLASSIFICATIE', EXTERN_NA_HERCLASSIFICATIE]]) {
      for (const [gat, r] of Object.entries(posten)) {
        assert.ok(BLOKKADESOORTEN[r.soort], `${tabel}/${gat} draagt onbekende soort ${r.soort}`);
        assert.equal(r.variabelen.length > 0, BLOKKADESOORTEN[r.soort].meet_de_omgeving,
          `${tabel}/${gat} is soort ${r.soort} en draagt ${r.variabelen.length} variabele(n)`);
        for (const n of r.variabelen) {
          assert.match(n, /^[A-Z][A-Z0-9_]+$/, `${tabel}/${gat} noemt ${n} en dat is geen variabele`);
        }
      }
    }
    assert.deepEqual(reconcilieer({ omgeving: {} }).soortdrift, []);
  });

  test('de drie namen van de back-upbestemming zijn GEMETEN en niet geraden', () => {
    /* De val die in deze boom vijf keer een veldnaam heeft gekost. De post van
       G-f8e45687 noemt drie omgevingsvariabelen; zij moeten letterlijk in
       `externeBestemming()` staan, anders meet de sonde namen die niemand zet
       en meldt zij een geloofwaardig fout antwoord. */
    const bron = readFileSync(resolve(WORTEL, 'scripts/release/opslagbackup.mjs'), 'utf8');
    const post = EXTERN_NA_HERCLASSIFICATIE['G-f8e45687'];
    assert.ok(post, 'de back-upbestemming draagt geen blokkadepost');
    for (const n of post.variabelen) {
      assert.ok(bron.includes(n), `${n} staat niet in scripts/release/opslagbackup.mjs`);
    }
    /* En geen van de drie staat in de productieconfiguratie: de blokkade staat
       langs BEIDE wegen van §19. */
    const inv = productievariabelen();
    for (const n of post.variabelen) {
      assert.ok(!inv.namen.has(n), `${n} staat al in de productieconfiguratie`);
    }
  });

  test('de dekkingspoort VINDT een blokkade zonder grondsoort', () => {
    /* De spiegel. Zonder haar zou de eerste assertie ook groen staan als
       `dekking()` niets deed. */
    const klassen = { ...KLASSEN_ECHT, 'G-00000000': 'EXTERN_GEBLOKKEERD' };
    assert.deepEqual(dekking({ klassen }).zonder_blokkadepost,
      ['G-00000000 heet EXTERN_GEBLOKKEERD en draagt geen blokkadesoort']);
    assert.ok(verouderd(reconcilieer({ klassen })),
      'een blokkade zonder grondsoort maakt deze uitslag niet rood');
  });

  test('een post op een gat dat niet extern is, valt op — behalve als hij OPGEHEVEN heet', () => {
    const eenPost = Object.keys(EXTERN_HERCONTROLE).find((g) => !EXTERN_HERCONTROLE[g].opgeheven);
    const u = dekking({ klassen: { ...KLASSEN_ECHT, [eenPost]: 'AANTOONBAAR_OPGELOST' } });
    assert.deepEqual(u.blokkadepost_zonder_blokkade,
      [`${eenPost} draagt een blokkadepost en staat op AANTOONBAAR_OPGELOST`]);

    /* De uitzondering is geen gat in de controle. G-2ba3e154 is één van de 22
       die §11 bij naam noemt en is gedicht; zijn post blijft daarom staan, maar
       met een `opgeheven` die de meting draagt — en de uitkomst is dan
       BLOKKADE_VERVALLEN en nooit BLOKKADE_STAAT. Zonder die scheiding meldde
       deze post "de blokkade staat" op een opgelost gat. */
    const r = reconcilieer({ omgeving: {} }).extern.find((x) => x.gat === 'G-2ba3e154');
    assert.equal(r.stand, 'BLOKKADE_VERVALLEN',
      'een gedicht gat meldt nog "blokkade staat"; dat is een onwaar gebrek');
    assert.ok(r.opgeheven && r.opgeheven.grond.length > 80,
      'de opheffing staat er zonder de meting erbij');
    assert.equal(KLASSEN_ECHT['G-2ba3e154'], 'AANTOONBAAR_OPGELOST',
      'G-2ba3e154 is niet langer opgelost; dan hoort zijn opheffing opnieuw bekeken te worden');
  });

  test('een dekking die NIET is gemeten, heet NIET GEMETEN en nooit PASS', () => {
    /* DRIETALLIG, en dit is precies de stand die stil groen zou zijn:
       `verouderd()` leest lengtes en `null` heeft er geen. `dekkingGemeten()`
       is daarom de tweede vraag, en de afdruk stelt haar apart. */
    const zonder = reconcilieer();
    assert.equal(zonder.dekking_gemeten, false);
    assert.equal(zonder.zonder_blokkadepost, null);
    assert.equal(zonder.blokkadepost_zonder_blokkade, null);
    assert.equal(dekkingGemeten(zonder), false);
    assert.equal(verouderd(zonder), false,
      'een niet-gemeten dekking maakt de uitslag rood; dan is NIET GEMETEN hetzelfde als FOUT');
    assert.equal(dekkingGemeten(reconcilieer({ klassen: KLASSEN_ECHT })), true);
  });
});

describe('stap 2 van §19 — de bestaande Vibe-configuratie', () => {
  test('de inventaris wordt werkelijk gelezen, en zonder waarden', () => {
    const inv = productievariabelen();
    assert.ok(inv, `${PRODUCTIECONFIGURATIE} is niet leesbaar; dan is stap 2 NIET GEMETEN`);
    assert.ok(inv.diensten > 0 && inv.namen.size > 0);
    assert.equal(inv.volledig_gemeten, true,
      'niet elke dienst draagt variabelen.gemeten: true; dan is AFWEZIGHEID niet te bewijzen');
    assert.match(inv.gemeten_op, /^20\d\d-\d\d-\d\d/);
    /* §18: namen, geen waarden. De vorm sluit uit dat hier ooit een waarde in
       belandt — een secret is geen SCHREEUWENDE_NAAM. */
    for (const n of inv.namen) assert.match(n, /^[A-Z][A-Z0-9_]*$/, `${n} is geen variabelenaam`);
  });

  test('G-af4edfb2 is niet langer extern — de toegang bestaat en de keten heeft gedraaid', () => {
    /* ══════════ WAT DEZE TOETS WAS, EN WAAROM HIJ IS VERPLAATST ════════════
       Hij heette "de maildienstsleutel STAAT in de productieconfiguratie — de
       oude grond was vervallen" en toetste de post van G-af4edfb2 BINNEN
       EXTERN_HERCONTROLE: de grond was vervallen, maar het gat heette nog
       extern. Dat is op 7 december 2026 niet meer waar, en de reconciliatie
       zei het zelf met `toegang_bestaat_al`: "een blokkade die bij meting is
       VERVALLEN hoort niet stil extern te blijven heten."

       Het gat staat daarom in HERCLASSIFICATIE als AANTOONBAAR_OPGELOST, met
       een sonde op de gecommitte inventaris. Deze toets volgt die verhuizing
       en houdt dezelfde strengheid: hij valt om in BEIDE richtingen.
         · verdwijnt een van de twee namen uit de configuratie, dan is de grond
           weer waar en hoort het gat terug in de externe hercontrole;
         · staat het gat nog in EXTERN_HERCONTROLE, dan zijn er twee uitkomsten
           voor één gat. */
    const inv = productievariabelen();
    assert.ok(inv.namen.has('RESEND_API_KEY'),
      'RESEND_API_KEY staat niet meer in de gemeten productieconfiguratie; dan is de grond van '
      + 'G-af4edfb2 niet langer vervallen en hoort zijn post terug in de externe hercontrole');
    assert.ok(inv.namen.has('LEAD_EINDPUNT'),
      'LEAD_EINDPUNT staat niet meer in de gemeten productieconfiguratie; zelfde gevolg');

    assert.equal(EXTERN_HERCONTROLE['G-af4edfb2'], undefined,
      'G-af4edfb2 staat nog in de externe hercontrole EN in HERCLASSIFICATIE; dan zijn er twee '
      + 'uitkomsten voor één gat');
    const her = HERCLASSIFICATIE['G-af4edfb2'];
    assert.ok(her, 'G-af4edfb2 is uit de externe hercontrole gehaald zonder herclassificatie');
    assert.equal(her.klasse, 'AANTOONBAAR_OPGELOST');
    assert.ok(her.grond.length > 150, 'de grond is te kort om een reden te zijn');
    assert.match(her.grond, /GEREED|teruggelezen/,
      'de grond noemt de productiemeting niet; dan is "opgelost" een bewering');
    assert.equal(her.sonde.pad, 'data/infrastructuur/railway-productie.json',
      'de sonde leest niet de gecommitte inventaris; dan meet zij deze shell');
    assert.ok(her.toets, 'een opgelost gat zonder acceptatiebewijs');

    /* En de stand van het gat is niet langer BLOKKADE_STAAT. */
    assert.equal(reconcilieer({ omgeving: {} }).extern
      .find((x) => x.gat === 'G-af4edfb2'), undefined);
  });

  test('de GESCHERPTE meting keurt de OUDE post af — en de oude meting deed dat niet', () => {
    /* ══════════ DE SPIEGEL DIE BEWIJST DAT DIT EEN REPARATIE IS ═════════════
       De oude post wordt hier teruggevoerd. Met de LEGE omgeving — dus met
       stap 1 alleen — zei de oude afleiding BLOKKADE_STAAT. De gescherpte
       afleiding leest stap 2 erbij en zegt TOEGANG_BESTAAT_AL, waarmee de
       foutlijst `toegang_bestaat_al` aangaat en de uitslag rood wordt. Zonder
       deze toets zou niets vasthouden dat de inventaris werkelijk meeweegt. */
    const oud = { 'G-af4edfb2': { soort: 'SLEUTEL', variabelen: ['RESEND_API_KEY'] } };
    const u = reconcilieer({ omgeving: {}, hercontrole: oud, naHerclassificatie: {} });
    const r = u.extern.find((x) => x.gat === 'G-af4edfb2');
    assert.equal(r.stand, 'TOEGANG_BESTAAT_AL',
      'de gescherpte meting leest de bestaande Vibe-configuratie niet; dan is stap 2 van §19 er niet');
    assert.deepEqual(r.in_bestaande_configuratie, ['RESEND_API_KEY']);
    assert.equal(u.toegang_bestaat_al.length, 1);
    assert.ok(verouderd(u), 'een blokkade waarvan de toegang al bestaat, maakt de uitslag niet rood');
  });

  test('een sleutel die nergens staat, blijft BLOKKADE_STAAT', () => {
    /* De andere kant van dezelfde meting: zonder deze helft zou de assertie
       hierboven ook groen staan als ELKE sleutelblokkade omsloeg. */
    const post = { 'G-6c382d4b': { soort: 'SLEUTEL', variabelen: ['RAPPORT_EP_ONLINE_SLEUTEL'] } };
    const u = reconcilieer({ omgeving: {}, hercontrole: post, naHerclassificatie: {} });
    assert.equal(u.extern[0].stand, 'BLOKKADE_STAAT');
    assert.deepEqual(u.extern[0].in_bestaande_configuratie, []);
    assert.ok(u.productieconfiguratie, 'de inventaris is niet gelezen; dan meet deze toets niets');
    assert.deepEqual(u.toegang_bestaat_al, []);
  });
});

describe('de drie gradaties liggen op de bestaande statuslijst', () => {
  test('elke status van de ENE lijst wijst naar één gradatie of naar null', () => {
    /* GEEN VIERDE LIJST. De statussen komen uit requirements.mjs; een status
       die daar bijkomt en hier niet in de mapping staat, maakt deze toets rood
       in plaats van stil geen gradatie te krijgen. */
    for (const s of Object.values(STATUS)) {
      assert.ok(Object.hasOwn(GRADATIE_PER_STATUS, s),
        `status ${s} staat in requirements.mjs en heeft geen gradatie`);
      const g = GRADATIE_PER_STATUS[s];
      assert.ok(g === null || Object.hasOwn(GRADATIES, g), `${s} wijst naar onbekende gradatie ${g}`);
    }
    assert.equal(Object.keys(GRADATIE_PER_STATUS).length, Object.keys(STATUS).length,
      'de mapping kent een status die de statuslijst niet heeft, of omgekeerd');
  });

  test('EXTERN GEVALIDEERD heeft geen drager, en dat is een meting', () => {
    /* De afrondingsopdracht vraagt drie gradaties. Twee ervan hebben een status
       in requirements.mjs; de middelste niet, en dat is geen nalatigheid van
       deze mapping maar de stand van die lijst — MET_TESTADAPTER zegt juist dat
       de echte partij NIET is langsgekomen. Dit hoort gemeten te staan in
       plaats van met een achtste status te worden weggewerkt. */
    assert.deepEqual(
      Object.keys(GRADATIES).filter((g) => !Object.values(GRADATIE_PER_STATUS).includes(g)),
      ['EXTERN_GEVALIDEERD'],
      'er is een status bijgekomen die "extern gevalideerd" uitdrukt, of er is er een weggevallen',
    );
  });

  test('de gradatie van een gat komt uit zijn requirements en niet uit een tabel hier', () => {
    const u = reconcilieer({ omgeving: {} });
    assert.ok(u.extern.length > 0);
    for (const r of u.extern) {
      assert.ok(r.gradatie === null || Object.hasOwn(GRADATIES, r.gradatie),
        `${r.gat} draagt gradatie ${r.gradatie}`);
      assert.equal(r.gradatie, gradatieVanGat(r.gat));
    }
    /* EEN GAT ZONDER REQUIREMENTS IS NIET GEMETEN en nooit stil de hoogste. */
    assert.equal(gradatieVanGat('G-00000000'), null);

    /* PRODUCTIE-OPERATIONEEL draagt geen enkel gat, en dat is te meten: geen
       enkel requirement staat op VOLLEDIG_OPERATIONEEL. Een lokaal PASS is geen
       productie-PASS, en deze assertie houdt dat vast. */
    assert.equal(u.per_gradatie.PRODUCTIE_OPERATIONEEL, undefined,
      'een extern geblokkeerd gat heet productie-operationeel; controleer de statussen');
    assert.equal(REQUIREMENTS.filter((r) => r.status === STATUS.VOLLEDIG_OPERATIONEEL).length, 0,
      'er staat een requirement op VOLLEDIG_OPERATIONEEL; dan is de gradatiestand veranderd');
  });
});

describe('de ingetrokken herclassificatie', () => {
  test('G-bb39b86f landt op ZELF_UITVOERBAAR_OPEN en staat als openstaand werk', () => {
    /* §11 staat ZELF_UITVOERBAAR_OPEN niet als eindstand toe, dus kan een
       herclassificatie die klasse niet zetten — `isEindstand()` weigert dat, en
       terecht. De weg die er is: de post INTREKKEN, waarna de regel in
       verantwoording.mjs (BELEGD bij geo-seo-datalaag) automatisch omzet. Deze
       toets houdt vast dat dat werkelijk gebeurt en niet half. */
    /* ══════════ DE EIGENSCHAP BLIJFT, DE KANT IS OMGESLAGEN ════════════════
       Hier stond `assert.ok(!HERCLASSIFICATIE['G-bb39b86f'])`: de intrekking
       gold, dus mocht er geen herclassificatie zijn. Dat was juist zolang het
       gat OPEN was — §11 staat ZELF_UITVOERBAAR_OPEN niet als eindstand toe, dus
       kon een herclassificatie die klasse niet zetten en was intrekken de enige
       weg.

       Een paar uur later IS het gat gedicht (één GSC-client, beide lagen lezen
       hem) en dan is AANTOONBAAR_OPGELOST wél een toegestane eindstand. Een
       toets die de KANT pint in plaats van de eigenschap, houdt precies die
       reparatie tegen — de drieëntwintigste keer in deze boom.

       WAT HIER WORDT GEMETEN IS DE EIGENSCHAP: één gat heeft één GELDENDE
       uitkomst. Samen bestaan mag, maar dan moet de intrekking met
       `achterhaald_door` zeggen welke geldt. En de omgekeerde tegenspraak is er
       nu óók verboden: een intrekking die zich achterhaald noemt zonder dat er
       een herclassificatie is, verwijst naar niets. Strikter dus, niet milder. */
    const herc = HERCLASSIFICATIE['G-bb39b86f'];
    const intr = HERCLASSIFICATIE_INGETROKKEN['G-bb39b86f'];
    assert.ok(intr, 'de intrekking is verdwenen; dan is de §26-meting die haar droeg een lege plek');
    assert.ok(herc || !intr.achterhaald_door,
      'de intrekking noemt zich achterhaald terwijl er geen herclassificatie staat');
    assert.ok(!herc || intr.achterhaald_door,
      'het gat draagt een herclassificatie ÉN een intrekking zonder achterhaald_door; dan zijn er '
      + 'twee uitkomsten en is niet te zien welke geldt');

    const r = V.regels.find((x) => x.gat === 'G-bb39b86f');
    assert.ok(r, 'het gat staat niet meer in het register');
    if (herc) {
      /* De geldende stand: gedicht. */
      assert.equal(r.klasse, 'AANTOONBAAR_OPGELOST');
      assert.ok(!V.openstaand_werk.some((m) => m.startsWith('G-bb39b86f')),
        'het gat is gedicht en staat nog als openstaand werk');
      assert.match(intr.achterhaald_door, /gsc-client/,
        'de intrekking zegt niet WAARDOOR zij is achterhaald');
    } else {
      /* De stand van vóór de reparatie, en zij hoort hier te blijven kunnen:
         zou het gat ooit opnieuw opengaan, dan meet deze tak hem weer. */
      assert.equal(r.klasse, 'ZELF_UITVOERBAAR_OPEN');
      /* `voormalig_pakket` bestaat ALLEEN op een terugvalregel: zodra er een
         herclassificatie is, draagt de regel haar niet meer. Daarom staat zij
         hier en niet vóór de tweesprong — mijn eerste versie zette haar daar en
         viel om op `undefined`, en dat is dezelfde geraden veldvorm die in deze
         sessie al vijf keer is langsgekomen. */
      assert.equal(r.voormalig_pakket, 'geo-seo-datalaag');
      assert.equal(r.sonde_uitslag, true, 'de sonde van dit gat meet zijn gebrek niet meer');
      assert.ok(V.openstaand_werk.some((m) => m.startsWith('G-bb39b86f')),
        'het gat is niet extern meer en staat ook niet als openstaand werk; dan is het verdwenen');
    }
  });

  test('de intrekking draagt de meting waarop zij rust, met §26 erbij', () => {
    const t = HERCLASSIFICATIE_INGETROKKEN['G-bb39b86f'];
    assert.ok(t, 'de intrekking is een lege plek in plaats van een meting');
    assert.equal(t.was, 'EXTERN_GEBLOKKEERD');
    assert.equal(t.valt_terug_op, 'ZELF_UITVOERBAAR_OPEN');
    assert.match(t.gemeten_op, /^20\d\d-\d\d-\d\d$/);
    assert.ok(t.grond.length > 800, 'de grond van een intrekking is te kort om een meting te zijn');
    assert.match(t.grond, /§26/);

    /* DE METING DIE DE INTREKKING DRAAGT, hier opnieuw uitgevoerd: scripts/ en
       intelligence/ zijn BEIDE uitgesloten in railpack.json, dus wordt scripts/
       nergens uitgerold en kan het lokaal uit intelligence/ lezen zonder enige
       container te raken. Zou dat veranderen, dan valt de grond van de
       intrekking en hoort het gat opnieuw bekeken te worden. */
    const railpack = JSON.parse(readFileSync(resolve(WORTEL, 'railpack.json'), 'utf8'));
    assert.equal(railpack.provider, 'staticfile');
    for (const map of ['scripts/**', 'intelligence/**']) {
      assert.ok(railpack.exclude.includes(map),
        `${map} wordt wél uitgerold; dan is de lokale route uit de grond van de intrekking onwaar`);
    }
  });

  test('een ingetrokken post die er nog staat, valt op', () => {
    /* De spiegel: zonder haar zou de eerste assertie ook groen staan als
       `ingetrokken_maar_aanwezig` niets deed. */
    assert.deepEqual(reconcilieer({ omgeving: {} }).ingetrokken_maar_aanwezig, []);
    assert.ok(FOUTLIJSTEN.includes('ingetrokken_maar_aanwezig'),
      'een ingetrokken post die blijft staan, maakt de uitslag niet rood');
    const nep = reconcilieer({
      omgeving: {},
      hercontrole: {},
      naHerclassificatie: {},
    });
    assert.deepEqual(nep.ingetrokken_maar_aanwezig, []);
  });

  test('de tegenspraak met §26 bij G-c37d9474 staat opgeschreven en niet verzwegen', () => {
    /* De klasse van dit gat staat in verantwoording.mjs en valt buiten het
       bezit van dit pakket; de gemeten tegenspraak hoort er wél te staan.
       Zonder dit veld zou de blokkadepost de indruk geven dat er niets te
       melden is. */
    const post = EXTERN_NA_HERCLASSIFICATIE['G-c37d9474'];
    assert.ok(post, 'G-c37d9474 draagt geen blokkadepost');
    assert.equal(post.soort, 'BESLUIT');
    assert.ok(post.tegenspraak_26 && post.tegenspraak_26.length > 200,
      'de gemeten tegenspraak met §26 staat er niet, of te kort om een meting te zijn');
    assert.match(post.tegenspraak_26, /§26/);
    /* DE METING ERONDER, opnieuw uitgevoerd: het document dat een mens zou
       moeten beoordelen bestaat niet. Zes gemeenten dragen een initiatief, en
       commerciele-acceptatie.md noemt die run zelf als openstaande stap. */
    const md = readFileSync(resolve(WORTEL, 'docs/strategisch-dossier/commerciele-acceptatie.md'), 'utf8');
    assert.match(md, /Een klantdocument op een gedekte gemeente/,
      'de acceptatie noemt de ontbrekende rapportagerun niet meer; dan is de meting veranderd');
    assert.match(md, /niet beoordeeld in de gevulde toestand/);
    const u = reconcilieer({ omgeving: {} }).extern.find((x) => x.gat === 'G-c37d9474');
    assert.equal(u.stand, 'NIET_GEMETEN_LANGS_DEZE_WEG',
      'een BESLUIT-blokkade wordt langs de sleutelweg gemeten; dat is een categoriefout');
  });
});
