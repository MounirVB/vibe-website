/* ============================================================================
   DE DATAVERSIE EN DE MOMENTOPNAME — TOETSEN BIJ BEVINDING 12
   ----------------------------------------------------------------------------
   WAT HIER FOUT WAS, en het waren twee dingen tegelijk.

   1. `dataversie()` hashte niet de FEITEN maar een eigen sleutellijst van
      negen namen. Alles wat daar niet in stond, telde niet mee: de
      congestiestand, de portefeuille, de congestiespreiding over die
      portefeuille, de gebiedsaggregatie, de gebiedsgrens en de provincie.
      GEMETEN op de oude code met de echte standen uit de brondata-export:
      'teruglevering knelt', 'afname knelt', 'beide knellen' en de
      FOUT-uitkomst kregen ALLE VIER hetzelfde nummer. Het blad
      Reproduceerbaarheid drukte intussen af dat dat nummer vastlegt welke
      versie van elke bron is gebruikt.

   2. De momentopname werd weggeschreven als `${dataversie}.json` met
      `writeFileSync` en ZONDER te kijken of daar al een ander document stond.
      Het ene overschreef dus het andere, stil.

   DAAROM TOETST DIT BESTAND TWEE DINGEN APART. Een dekkende hash maakt een
   botsing onwaarschijnlijker en niet onmogelijk; de tweede grendel overleeft
   de eerste reparatie dus niet automatisch.

   DE VAL DIE BIJ DEZE BEVINDING AL EEN KEER IS GEZET. Een hash die zijn eigen
   invoerlijst leest, meet niets. Daarom staat hier per veld één ASYMMETRISCH
   paar: twee feitenobjecten die in PRECIES ÉÉN pad verschillen, met
   `enigVerschil()` als zelfcontrole daarop. En daarom staat er daarnaast een
   STRUCTURELE toets die over de feitensleutels zelf loopt in plaats van over
   een lijst in deze toets — die kan niet meegroeien met een lijst in de code.

   EN HET VELD WORDT DIRECT OP HET FEITENOBJECT GEZET, nooit via de aanvraag.
   GEMETEN: wie de objectlijst via `_aanvraag.portefeuille_csv` varieert,
   verandert het nummer ook op de ONGEREPAREERDE code — de aanvraag zat al in
   de hash — en meet dus niets over de dekking van `feiten.portefeuille`.

   GEEN NETWERK EN GEEN VOORRAAD. De congestiestanden komen uit de gemeten
   fixtures van capaciteit/test/data (brondata-export van 30 november 2026) en
   de gemeente, de netbeheerder en de bronhashes uit de lokale registers. De
   toets schrijft uitsluitend in een eigen map onder `mkdtemp`.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/* Als NAAMRUIMTE, zodat deze toets ook te draaien is tegen een engine die
   `schrijfMomentopname()` nog niet exporteert — dan valt alleen de toets op die
   grendel om, en niet het hele bestand op een importfout. Dat is nodig om te
   kunnen aantonen dat elke toets hier op de OUDE code rood is en op de nieuwe
   groen. */
import * as E from '../engine.mjs';
import * as B from '../bronnen.mjs';

const { dataversie, lokaleBronnen, maakRapport } = E;
import {
  bestandenUitRijen, gebiedsstatusVoorPostcode, machineleesbareStand, congestiespreiding,
} from '../capaciteit/index.mjs';
import { alleRijen } from '../capaciteit/test/hulp.mjs';
import { verwerkPortefeuille } from '../portefeuille.mjs';

/* ------------------------------------------------------------------ gereedschap */

/** Een diepe kopie langs de JSON-weg — dezelfde weg als de momentopname. */
const kloon = (x) => JSON.parse(JSON.stringify(x));

/**
 * Alle paden waarop twee objecten verschillen.
 *
 * Dit is de ZELFCONTROLE op de asymmetrie. Een paar dat in twee velden
 * verschilt bewijst niet dat het ene veld meetelt, en precies die fout maskeert
 * deze bevinding wanneer de objectlijst via de aanvraag meereist.
 */
function enigVerschil(a, b, pad = '') {
  if (a === b) return [];
  const beide = a && b && typeof a === 'object' && typeof b === 'object'
    && Array.isArray(a) === Array.isArray(b);
  if (!beide) return JSON.stringify(a) === JSON.stringify(b) ? [] : [pad || '.'];
  const sleutels = [...new Set([...Object.keys(a), ...Object.keys(b)])];
  return sleutels.flatMap((k) => enigVerschil(a[k], b[k], pad ? `${pad}.${k}` : k));
}

/**
 * Twee feitenobjecten die ALLEEN binnen `verwachtPad` verschillen, met hun
 * nummers. Verschilt er iets buiten dat pad — en de aanvraag is het pad dat
 * hier alles maskeert — dan faalt de peiling op zichzelf in plaats van een
 * onterechte geslaagde dekking te melden.
 */
function paar(basis, zetter, verwachtPad) {
  const a = kloon(basis);
  const b = kloon(basis);
  zetter(b);
  const verschillen = enigVerschil(a, b);
  assert.ok(verschillen.length > 0,
    `dit paar verschilt nergens — dan meet het niets over '${verwachtPad}'`);
  const buiten = verschillen.filter((p) => p !== verwachtPad && !p.startsWith(`${verwachtPad}.`));
  assert.deepEqual(buiten, [],
    `dit paar verschilt ook buiten '${verwachtPad}': ${buiten.join(', ')}`);
  return { a, b, dvA: dataversie(a), dvB: dataversie(b) };
}

/* ------------------------------------------------------- de gemeten bouwstenen */

const KOP = 'referentie;straat;huisnummer;postcode;plaats;type;dakoppervlak;vloeroppervlak;bouwjaar;energielabel';
/* Twee regels uit `data/voorbeeld/portefeuille-voorbeeld.csv`. Dat bestand zegt
   in zijn eigen kop dat de gegevens verzonnen zijn en dat geen regel over een
   bestaand pand gaat; het staat er juist om deze module te tonen en te toetsen. */
const RIJ_A = 'VB-0001;Testkade;300;3048BC;Rotterdam;winkelcentrum;4138;1234;1962;C';
const RIJ_B = 'VB-0002;Proefstraat;106;3058EB;Rotterdam;kantoorpand;584;4146;1963;F';

let bestanden;
let standen;
let foutOmhulsel;
let basis;

before(async () => {
  const r = alleRijen();
  bestanden = bestandenUitRijen({ ...r, nu: r.jaren, bronversie: 'fixture-30-11-2026' });

  /* DRIE ECHTE UITKOMSTEN uit de gemeten fixtures, met hun gemeten standen:
       7471AA  Hof van Twente, GO - Goor — geel op beide RNB-richtingen
       7532CC  Enschede, ESDV — RNB rood bij afname, transparant bij teruglevering
       5151ZN  Heusden, WW — het omgekeerde
     Zie capaciteit/test/hulp.mjs voor waar die postcodes vandaan komen. */
  standen = {};
  for (const pc of ['7471AA', '7532CC', '5151ZN']) {
    standen[pc] = kloon(await gebiedsstatusVoorPostcode(pc, { bestanden }));
  }

  /* DE VIERDE UITKOMST IS FOUT, en die komt uit de ECHTE foutroute van
     `gebiedsstatusVoorPostcode()`: een bestandenset waarvan pc6 niet GEMETEN
     is. Dat is de staat waarin de rapportage belandt wanneer de voorraad er
     niet is, en hij is in dit onderwerp het verschil tussen een voorbehoud en
     een verkeerde investering. */
  foutOmhulsel = kloon(await gebiedsstatusVoorPostcode('7471AA', {
    bestanden: {
      pc6: {
        status: B.STATUS.ONBEKEND, waarde: null,
        waarom: 'er is nog geen capaciteitsvoorraad opgehaald',
      },
    },
  }));

  const bronnen = lokaleBronnen();
  const lijst = bronnen.gemeenten.gemeenten || bronnen.gemeenten;
  const gem = lijst.find((g) => g.gemeentecode === '0202');
  const formeel = bronnen.bestuurlijk.per_gemeente['0202'];

  /* Hetzelfde feitenobject dat `verzamelFeiten()` bouwt, met de velden die
     zonder netwerk te meten zijn. De aanvraag draagt GEEN objectlijst: de
     asymmetrische paren zetten hun veld direct op het feit. */
  basis = kloon({
    _aanvraag: { vastgoedtype: 'portefeuille', gemeentecode: '0202' },
    _kwalificatie: {},
    _intentie: null,
    gemeente: { ...gem, naam: formeel.naam, provincie: formeel.provincie },
    gemeenteNaamGelicentieerd: true,
    geoBron: {
      bron: bronnen.bestuurlijk.bron,
      endpoint: bronnen.bestuurlijk.bron_url,
      ophaaldatum: bronnen.bestuurlijk.ophaaldatum,
      credit: bronnen.bestuurlijk.credit,
    },
    netbeheerder: B.netbeheerder('0202', bronnen.netbeheerders),
    vestigingen: {
      status: B.STATUS.GEMETEN,
      waarde: { vestigingen: bronnen.vestigingen.per_gemeente['0202'] },
      bron: bronnen.vestigingen.bron,
      opgehaald: bronnen.vestigingen.bron_datum,
      herkomst: B.HERKOMST.VASTGESTELD_FEIT,
    },
    congestie: standen['7471AA'],
    portefeuille: verwerkPortefeuille([KOP, RIJ_A].join('\n')),
    portefeuille_congestie: {
      ...congestiespreiding([{ stand: machineleesbareStand(standen['7471AA']) }]),
      postcodes_opgevraagd: 1,
    },
    _geweigerd: [{ bron: 'EP-Online', reden: 'geen gebruiksrecht gemeten', veld: 'energielabel' }],
    _bronhashes: bronnen._hashes,
  });
});

/* ====================================================================== §13
   Drie verschillende uitkomsten mogen nooit één versienummer dragen. */
describe('de dataversie dekt elke invoer die de uitkomst bepaalt', () => {
  test('de drie echte congestiestanden en de FOUT-uitkomst geven VIER nummers', () => {
    /* HET OORSPRONKELIJKE FAALSCENARIO. Gemeten op de oude code: één nummer
       voor alle vier. */
    const vier = ['7471AA', '7532CC', '5151ZN'].map((pc) => {
      const f = kloon(basis);
      f.congestie = standen[pc];
      return dataversie(f);
    });
    const fout = kloon(basis);
    fout.congestie = foutOmhulsel;
    vier.push(dataversie(fout));

    assert.equal(new Set(vier).size, 4,
      `vier verschillende uitkomsten leverden ${new Set(vier).size} nummer(s): ${vier.join(', ')}`);
  });

  test('een andere congestiestand verandert het nummer, met de aanvraag gelijk', () => {
    const p = paar(basis, (f) => { f.congestie = standen['7532CC']; }, 'congestie');
    assert.notEqual(p.dvA, p.dvB);
  });

  test('de bronversie van de capaciteitsvoorraad zit in het nummer', () => {
    /* DE TWEEDE HELFT VAN DE BEVINDING. `_bronhashes` dekt acht vaste paden
       onder data/ en scripts/; de capaciteitsvoorraad staat daar niet bij en
       wordt elders gelezen. Haar bronversie reist mee in het congestiefeit, en
       dus hoort een vernieuwde capaciteitskaart het nummer te veranderen. */
    const p = paar(basis, (f) => { f.congestie.waarde.bronversie = 'fixture-01-12-2026'; },
      'congestie.waarde.bronversie');
    assert.notEqual(p.dvA, p.dvB,
      'een vernieuwde capaciteitskaart hoort een nieuw rapportnummer te geven');
  });

  test('een portefeuille met één pand en met twee panden geven een ander nummer', () => {
    /* HET GEVAL UIT DE BEVINDING, maar langs de weg die werkelijk iets meet.
       Het veld wordt op het FEIT gezet en de aanvraag blijft gelijk; via
       `_aanvraag.portefeuille_csv` zou het nummer ook op de oude code
       veranderen — gemeten — en dan zegt de toets niets over de dekking van
       `feiten.portefeuille`. */
    const groter = verwerkPortefeuille([KOP, RIJ_A, RIJ_B].join('\n'));
    const p = paar(basis, (f) => { f.portefeuille = kloon(groter); }, 'portefeuille');
    assert.equal(p.a.portefeuille.panden.length, 1);
    assert.equal(p.b.portefeuille.panden.length, 2);
    assert.notEqual(p.dvA, p.dvB);
  });

  test('een andere congestiespreiding over de portefeuille verandert het nummer', () => {
    const stand = machineleesbareStand(standen['7471AA']);
    const drie = {
      ...congestiespreiding([
        { stand },
        { stand },
        { stand: null, waarom: 'dit pand draagt in uw bestand geen leesbare postcode' },
      ]),
      postcodes_opgevraagd: 1,
    };
    const p = paar(basis, (f) => { f.portefeuille_congestie = kloon(drie); }, 'portefeuille_congestie');
    assert.equal(p.a.portefeuille_congestie.totaal, 1);
    assert.equal(p.b.portefeuille_congestie.totaal, 3);
    assert.notEqual(p.dvA, p.dvB);
  });

  test('een andere gebiedsaggregatie verandert het nummer', () => {
    /* De twee getallen zijn de twee pandtellingen die in de engine zelf als
       GEMETEN staan opgeschreven: Arnhem 93.276 (engine.mjs, bij de
       gebiedsgrens) en Amersfoort 93.215 (bij de profielnaad). */
    const metTelling = (n) => ({
      status: B.STATUS.GEMETEN,
      waarde: {
        gebied: { soort: 'gemeente', statcode: 'GM0202', naam: 'Arnhem' },
        laag: 'bag:pand', peildatum: '2026-12-01', peiljaar: 2026, panden_totaal: n,
      },
      bron: 'PDOK BAG WFS (bag:pand)',
      herkomst: B.HERKOMST.VASTGESTELD_FEIT,
    });
    const a = kloon(basis);
    a.gebiedsaggregatie = metTelling(93276);
    const p = paar(a, (f) => { f.gebiedsaggregatie.waarde.panden_totaal = 93215; },
      'gebiedsaggregatie.waarde.panden_totaal');
    assert.notEqual(p.dvA, p.dvB);
  });

  test('een andere gebiedsgrens verandert het nummer', () => {
    /* Dezelfde gemeente, een andere jaargang van de CBS-indeling. Beide
       jaarcodes bestaan bij de bron — engine.mjs schrijft op dat GM0202 met
       jaarcode 2025 én 2024 een antwoord geeft. Een andere grens betekent
       andere panden, en dus elk getal in de gebiedsmodule anders. */
    const a = kloon(basis);
    a.gebiedsgrens = {
      status: B.STATUS.GEMETEN,
      waarde: { statcode: 'GM0202', naam: 'Arnhem', jaarcode: 2026 },
      bron: 'CBS Gebiedsindelingen (PDOK OGC API Features)',
      bron_url: null,
      opgehaald: null,
    };
    const p = paar(a, (f) => { f.gebiedsgrens.waarde.jaarcode = 2025; }, 'gebiedsgrens.waarde.jaarcode');
    assert.notEqual(p.dvA, p.dvB);
  });

  test('een andere provincie verandert het nummer', () => {
    /* De provincie staat in de ondertitel van een gebiedsrapportage. Dit is een
       PEILING op één veld: 'Utrecht' is een naam die het register werkelijk
       geeft, maar de combinatie met Arnhem is hier met opzet onmogelijk — dat
       is wat een asymmetrische peiling doet. */
    const p = paar(basis, (f) => { f.gemeente.provincie = 'Utrecht'; }, 'gemeente.provincie');
    assert.notEqual(p.dvA, p.dvB);
  });

  test('STRUCTUREEL · elke sleutel van het feitenobject telt mee', () => {
    /* DIT IS DE TOETS DIE DE OORZAAK RAAKT. Hij loopt over de sleutels van het
       FEITENOBJECT en niet over een lijst in deze toets; een hash met een eigen
       sleutellijst kan hem niet halen, en een feit dat er later bijkomt wordt
       automatisch meegenomen.

       De peiling is het WEGVALLEN van het feit. Dat is een stand die echt
       voorkomt: bij een adresloze rapportage ontbreken adres, pand en dak, en
       de gebiedsaggregatie bestaat alleen bij een gebied. Een afwezig feit is
       een andere uitkomst dan een aanwezig feit.

       `_generatiedatum` staat hier met opzet buiten: de generatiedatum is geen
       bron en staat als eigen veld op het rapport. */
    const buiten = new Set(['_generatiedatum']);
    const sleutels = Object.keys(basis).filter((k) => !buiten.has(k));
    assert.ok(sleutels.length >= 12, `het feitenobject draagt maar ${sleutels.length} sleutels`);
    for (const k of ['congestie', 'portefeuille', 'portefeuille_congestie', '_bronhashes', 'gemeente']) {
      assert.ok(sleutels.includes(k), `${k} zit niet in deze peiling`);
    }

    const ongedekt = [];
    for (const k of sleutels) {
      assert.notEqual(basis[k], undefined,
        `${k} is undefined; een peiling op zo'n sleutel kan niet falen en meet niets`);
      const zonder = kloon(basis);
      delete zonder[k];
      if (dataversie(zonder) === dataversie(basis)) ongedekt.push(k);
    }
    assert.deepEqual(ongedekt, [],
      `deze feiten tellen NIET mee in de dataversie: ${ongedekt.join(', ')}`);
  });
});

/* ====================================================================== A1.4
   En wat het nummer juist NIET mag veranderen, want anders is geen twee
   rapporten ooit dezelfde versie. */
describe('de dataversie verandert NIET door de klok of door de sleutelvolgorde', () => {
  test('dezelfde feiten geven hetzelfde nummer', () => {
    assert.equal(dataversie(kloon(basis)), dataversie(kloon(basis)));
  });

  test('een nieuwe ophaaldatum verandert het nummer niet', () => {
    const b = kloon(basis);
    b.congestie.opgehaald = '2027-01-01';
    b.netbeheerder.opgehaald = '2027-01-01';
    b.vestigingen.opgehaald = '2027-01-01';
    assert.equal(dataversie(kloon(basis)), dataversie(b),
      'een rapport van morgen met dezelfde inhoud hoort hetzelfde nummer te dragen');
  });

  test('een opgelopen veroudering verandert het nummer niet', () => {
    /* GEMETEN: `waarde.veroudering.tennet.dagen` liep van 45 naar 133 zonder
       dat er één bron veranderde. Die waarde volgt uit de klok en uit
       VERNIEUWD_OP in capaciteit/bron.mjs — een constante in de code. Stond zij
       in de hash, dan kreeg elk rapport elke dag een ander nummer. Wat de BRON
       zegt over vernieuwing staat als `vernieuwd_op` in de stand zelf, en dat
       veld telt wel mee. */
    const b = kloon(basis);
    const v = b.congestie.waarde.veroudering;
    assert.ok(Object.keys(v).length > 0, 'zonder veroudering meet deze toets niets');
    for (const s of Object.keys(v)) {
      if (v[s].dagen !== null) v[s].dagen += 88;
      v[s].verouderd = true;
      v[s].waarom = 'de netbeheerder heeft deze gegevens 133 dagen niet vernieuwd';
    }
    assert.equal(dataversie(kloon(basis)), dataversie(b));
  });

  test('de weigerlijst geldt NIET in de aanvraag', () => {
    /* EEN GRENDEL OP DE UITZONDERING ZELF. `opgehaald` en `veroudering` vallen
       weg omdat zij in een BRONOMHULSEL met de klok meelopen. In de aanvraag
       betekenen die namen niets — `AANVRAAGVELDEN` in contracten.mjs kent ze
       niet — en juist daarom mag de uitzondering daar niet gelden: een veld dat
       stil buiten het nummer valt, is precies het gat dat deze bevinding heeft
       gekost. */
    const p = paar(basis, (f) => { f._aanvraag.opgehaald = 'een aanvraagveld dat toevallig zo heet'; },
      '_aanvraag.opgehaald');
    assert.notEqual(p.dvA, p.dvB);
  });

  test('een andere sleutelvolgorde verandert het nummer niet', () => {
    const omgekeerd = {};
    for (const k of Object.keys(basis).reverse()) omgekeerd[k] = basis[k];
    assert.deepEqual(Object.keys(omgekeerd).reverse(), Object.keys(basis));
    assert.equal(dataversie(kloon(basis)), dataversie(omgekeerd));
  });

  test('de weg over JSON verandert het nummer niet', () => {
    /* `uitMomentopname()` hasht een feitenobject dat door JSON is geweest. Was
       het nummer daar niet tegen bestand, dan zou een herbouw een ander nummer
       opleveren dan de naam van het bestand waaruit hij komt. */
    assert.equal(dataversie(basis), dataversie(JSON.parse(JSON.stringify(basis))));
  });

  test('het nummer draagt het prefix dv2-', () => {
    /* Verhoogd van dv1- naar dv2- omdat elke bestaande dataversie door deze
       reparatie verandert. Een dv1-naam is daarmee herkenbaar oud. */
    assert.match(dataversie(basis), /^dv2-[0-9a-f]{16}$/);
  });
});

/* ============================================================================
   DE TWEEDE GRENDEL — een momentopname overschrijft nooit stil een andere
   ========================================================================== */
describe('de momentopname', () => {
  let map;
  before(() => { map = mkdtempSync(join(tmpdir(), 'vibe-momentopname-')); });
  after(() => { rmSync(map, { recursive: true, force: true }); });

  const schrijf = (dv, feiten) => E.schrijfMomentopname({
    map, dataversie: dv, feiten, aanvraag: feiten._aanvraag, gemeten: null,
    generatiedatum: '2026-12-01',
  });

  test('tweemaal dezelfde inhoud is geen fout en levert één bestand', () => {
    const dv = 'dv2-0000000000000001';
    const f = { _aanvraag: { vastgoedtype: 'portefeuille' }, congestie: standen['7471AA'] };
    const p1 = schrijf(dv, f);
    const eerste = readFileSync(p1, 'utf8');
    const p2 = schrijf(dv, f);
    assert.equal(p2, p1);
    assert.equal(readFileSync(p2, 'utf8'), eerste);
    assert.equal(readdirSync(map).filter((n) => n.startsWith(dv)).length, 1);
  });

  test('hetzelfde nummer met ANDERE inhoud wordt geweigerd en overschrijft niets', () => {
    /* HET OORSPRONKELIJKE FAALSCENARIO, teruggebracht tot zijn kern: één
       nummer, twee documenten. Gemeten op de oude code: geen fout, geen
       waarschuwing, één bestand met de tweede inhoud — de eerste momentopname
       van 54.088 bytes was weg. */
    const dv = 'dv2-0000000000000002';
    const eerste = { _aanvraag: { vastgoedtype: 'portefeuille' }, congestie: standen['7471AA'] };
    const tweede = { _aanvraag: { vastgoedtype: 'portefeuille' }, congestie: standen['5151ZN'] };
    const pad = schrijf(dv, eerste);
    const voor = readFileSync(pad, 'utf8');

    assert.throws(() => schrijf(dv, tweede), (e) => {
      assert.match(e.message, /bestaat al/);
      assert.ok(e.message.includes(pad), 'de fout noemt het pad niet');
      return true;
    });
    assert.equal(readFileSync(pad, 'utf8'), voor,
      'de eerste momentopname is overschreven; dat is precies wat niet mag');
    assert.equal(readdirSync(map).filter((n) => n.startsWith(dv)).length, 1);
  });

  test('de sluitroute van maakRapport() loopt over dezelfde grendel', async () => {
    /* Niet een tweede implementatie ernaast: `bewaarMomentopname()` uit
       `maakRapport()` moet dezelfde functie aanroepen, anders is de grendel er
       op de route die de CLI gebruikt niet.

       Deze aanvraag raakt het netwerk niet en leest de capaciteitsvoorraad
       niet: een onbekend vastgoedtype blokkeert in `verzamelFeiten()` vóór de
       eerste adapter. */
    return (async () => {
      const eigen = mkdtempSync(join(tmpdir(), 'vibe-sluitroute-'));
      try {
        const r = await maakRapport({ vastgoedtype: 'ditbestaatniet' }, { momentopnameMap: eigen });
        assert.equal(r.rapport.status, 'ONVOLDOENDE_DATA');
        const pad = r.bewaarMomentopname(null);
        assert.ok(pad.endsWith(`${r.rapport.dataversie}.json`));
        /* Tweemaal dezelfde uitgifte: geen fout. */
        assert.equal(r.bewaarMomentopname(null), pad);
        /* En nu staat er iets anders op dat pad. */
        writeFileSync(pad, '{"feiten":{"_aanvraag":{}},"aanvraag":{},"gemeten":null}');
        assert.throws(() => r.bewaarMomentopname(null), /bestaat al/);
        assert.equal(readFileSync(pad, 'utf8'), '{"feiten":{"_aanvraag":{}},"aanvraag":{},"gemeten":null}');
      } finally {
        rmSync(eigen, { recursive: true, force: true });
      }
    })();
  });
});
