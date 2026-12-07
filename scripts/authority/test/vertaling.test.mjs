/* ============================================================================
   AUTHORITY ENGINE — TESTS OP DE VERTAALLAAG EN DE DRIE GRENZEN
   ----------------------------------------------------------------------------
   Vrijwel elke test hieronder voert het VERKEERDE geval aan en eist dat het
   wordt afgekeurd. Een test die bewijst dat een goede vertaling doorkomt, zegt
   bijna niets: een poort die nooit afkeurt, is een doorgeefluik.

   DE BESLUITTEKSTEN IN DEZE SUITE ZIJN ECHT. `test/fixtures/besluittekst-*.html`
   zijn de html-manifestaties zoals repository.overheid.nl ze op 30 november
   2026 gaf. Er is geen zin bij geschreven. Dat is noodzakelijk en niet netjes:
   poort B5 toetst een citaat tegen die tekst, en tegen een zelfgeschreven
   "besluittekst" bewijst dat niets.

   ALLES DRAAIT OFFLINE. Er wordt in deze suite geen enkel netwerkverzoek
   gedaan.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { naarPlatteTekst } from '../oogst.mjs';
import { GEEN_ACTIE } from '../acm-besluiten.mjs';
import {
  RECHTSKRACHT, SOORT, VERTAALPOORTEN,
  bepaalSoort, bepaalRechtskracht, leesIngangsdatum, leesReactietermijn,
  nlDatumNaarIso, isIsoDatum, citatenIn, maakVertaling, toetsVertaling, toetsVertalingen,
} from '../vertaling.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const FIX = join(HIER, 'fixtures');
const tekstVan = (id) => naarPlatteTekst(readFileSync(join(FIX, `besluittekst-${id}.html`), 'utf8'));

/* De drie echte teksten. */
const T_ONTWERP_GROOT = tekstVan('stcrt-2026-35262');  // ontwerp, grote aansluiting, 1-1-2028
const T_ONTWERP_KLEIN = tekstVan('stcrt-2026-35263');  // ontwerp, kleine aansluiting, 1-1-2029
const T_REGELING = tekstVan('stcrt-2026-37487');       // regeling, dag na uitgifte
const T_ONTWERP_GEENDATUM = tekstVan('stcrt-2026-31135'); // ontwerp, geen ingangsdatum

const PEIL = '2026-11-30';

/* Een geldige basisvertaling op de ECHTE tekst van stcrt-2026-35262. Elk
   tekstveld draagt een citaat dat letterlijk in die tekst staat. */
const BASISITEM = {
  besluit: 'De ACM legde een ontwerpbesluit ter inzage dat "vanaf 1 januari 2028 tijdsafhankelijke '
    + 'transporttarieven voor elektriciteit voor aangeslotenen met een grote aansluiting" invoert.',
  voor_wie: 'Bedrijven met een grootverbruikaansluiting. De ACM noemt "aangeslotenen met een grote '
    + 'aansluiting op de distributiesystemen voor elektriciteit".',
  handeling: GEEN_ACTIE,
  bron: {
    kenmerk: 'ACM/UIT/1123313',
    datum: '2026-10-08',
    link: 'https://zoek.officielebekendmakingen.nl/stcrt-2026-35262.html',
  },
};
const BASIS = {
  sleutel: 'stcrt-2026-35262',
  item: BASISITEM,
  besluittekst: T_ONTWERP_GROOT,
  type: 'overige overheidsinformatie',
  titel: 'Terinzagelegging van een ontwerpbesluit tot wijziging van de codes elektriciteit, ACM',
  bron_url: 'https://repository.overheid.nl/frbr/officielepublicaties/stcrt/2026/stcrt-2026-35262/1/html/stcrt-2026-35262.html',
  opgehaald: '2026-11-30',
  publicatiedatum: '2026-10-08',
  peildatum: PEIL,
};

/** Bouwt een vertaling en eist dat de VORM klopt; de poorten komen apart. */
function vert(over = {}) {
  const u = maakVertaling({
    ...BASIS, ...over,
    item: { ...BASISITEM, ...(over.item || {}), bron: { ...BASISITEM.bron, ...(over.item?.bron || {}) } },
  });
  assert.ok(u.ok, u.waarom);
  return u.vertaling;
}
/** De context die poort A2 en B5 nodig hebben. */
const ctx = (tekst = T_ONTWERP_GROOT) => ({ besluittekst: tekst, peildatum: PEIL });
/** Welke codes vuurden. Houdt een test op ÉÉN poort gericht. */
const codes = (u) => [...new Set(u.bevindingen.map((b) => b.laag + b.code))].sort();

/* ===================================================== DE ECHTE TEKSTEN ZELF
   Deze vier tests zijn geen poorttest maar een meetbewijs: ze leggen vast wat
   er in de opgehaalde teksten stond. Verandert de fixture, dan vallen ze om, en
   dan hoort iemand te kijken of de bron is gewijzigd. */
describe('de opgehaalde besluitteksten dragen wat ik heb gemeten', () => {
  test('stcrt-2026-35262 noemt de grote aansluiting en 1 januari 2028', () => {
    assert.match(T_ONTWERP_GROOT, /aangeslotenen met een grote aansluiting/);
    assert.match(T_ONTWERP_GROOT, /vanaf 1 januari 2028/);
    /* HET KENMERK STAAT IN DE TEKST EN NIET IN DE TITEL. Dat is de meting die
       deze hele laag rechtvaardigt: de SRU-metadata geeft het kenmerk voor dit
       record niet, de tekst wel. */
    assert.match(T_ONTWERP_GROOT, /ACM\/UIT\/1123313/);
    assert.ok(!/ACM\/UIT/.test(BASIS.titel), 'de titel draagt geen kenmerk');
  });

  test('stcrt-2026-35263 heeft DEZELFDE titel maar een andere doelgroep', () => {
    /* Twee publicaties van 8 oktober 2026 met op de letter dezelfde titel. Op
       metadata niet te scheiden; op tekst wel. */
    assert.match(T_ONTWERP_KLEIN, /aangeslotenen met een kleine aansluiting/);
    assert.match(T_ONTWERP_KLEIN, /vanaf 1 januari 2029/);
  });

  test('stcrt-2026-37487 draagt de werkingsbepaling en terugwerkende kracht', () => {
    assert.match(T_REGELING, /treedt in werking met ingang van de dag na de datum van uitgifte/);
    assert.match(T_REGELING, /terug tot en met 22 april 2026/);
  });

  test('de besluitteksten dragen contactgegevens — daarom bestaat poort P3', () => {
    assert.match(T_ONTWERP_GROOT, /ACM-post@acm\.nl/);
    assert.match(T_ONTWERP_GROOT, /070-7222000/);
  });
});

/* ============================================================== SOORT EN DATUM */
describe('bepaalSoort() — ontwerp gaat voor alles', () => {
  test('leest de soort uit de echte teksten', () => {
    assert.equal(bepaalSoort({ besluittekst: T_ONTWERP_GROOT }), SOORT.ONTWERPBESLUIT);
    assert.equal(bepaalSoort({ besluittekst: T_REGELING }), SOORT.REGELING);
  });

  test('een tekst die BEIDE bevat is een ONTWERP en geen regeling', () => {
    /* De zwaarste lezing bij twijfel: zij levert de minste rechtskracht op. */
    assert.equal(
      bepaalSoort({ besluittekst: 'Deze regeling hoort bij het ontwerpbesluit dat ter inzage ligt.' }),
      SOORT.ONTWERPBESLUIT
    );
  });
});

describe('leesIngangsdatum() — de werkingsbepaling gaat voor een losse datum', () => {
  test('leest 1 januari 2028 uit de VANAF-vorm', () => {
    const u = leesIngangsdatum(T_ONTWERP_GROOT, { publicatiedatum: '2026-10-08' });
    assert.equal(u.datum, '2028-01-01');
    assert.equal(u.vorm, 'VANAF');
    assert.match(u.citaat, /tijdsafhankelijke transporttarieven/);
  });

  test('leidt de dag na de uitgifte af en houdt terugwerkende kracht APART', () => {
    /* DE FOUT DIE DEZE TEST VANGT. De tekst noemt 22 april 2026 als datum
       waartot de regeling terugwerkt. Wie de eerste datum uit de tekst als
       ingangsdatum pakt, laat een regeling van oktober in april beginnen. */
    const u = leesIngangsdatum(T_REGELING, { publicatiedatum: '2026-10-22' });
    assert.equal(u.datum, '2026-10-23');
    assert.equal(u.vorm, 'DAG_NA_UITGIFTE');
    assert.equal(u.terugwerkend, '2026-04-22');
  });

  test('geeft NULL bij de dag-na-uitgifte zonder publicatiedatum, en gokt niet', () => {
    const u = leesIngangsdatum(T_REGELING, {});
    assert.equal(u.datum, null);
    assert.match(u.waarom, /publicatiedatum is niet meegegeven/);
  });

  test('geeft NIET_GEVONDEN wanneer de tekst geen ingangsvorm draagt', () => {
    const u = leesIngangsdatum(T_ONTWERP_GEENDATUM, { publicatiedatum: '2026-09-04' });
    assert.equal(u.datum, null);
    assert.equal(u.vorm, 'NIET_GEVONDEN');
  });

  test('STOPT bij twee verschillende data in dezelfde vorm in plaats van te kiezen', () => {
    const u = leesIngangsdatum('Dit geldt vanaf 1 januari 2028. Elders staat: vanaf 1 maart 2029.');
    assert.equal(u.datum, null);
    assert.match(u.waarom, /meer dan één ingangsdatum/);
  });

  test('een niet-bestaande datum levert geen stille ISO-datum op', () => {
    assert.equal(nlDatumNaarIso(31, 'februari', 2028), null);
    assert.equal(nlDatumNaarIso(1, 'smurf', 2028), null);
    assert.equal(nlDatumNaarIso(1, 'januari', 2028), '2028-01-01');
    assert.equal(isIsoDatum('2026-02-30'), false);
  });

  test('leest de zienswijzetermijn en weet dat hij verstreken is', () => {
    const r = leesReactietermijn(T_ONTWERP_GROOT, { peildatum: PEIL });
    assert.equal(r.laatste_dag, '2026-11-18');
    assert.equal(r.verstreken, true);
    const nog = leesReactietermijn(T_ONTWERP_GROOT, { peildatum: '2026-11-01' });
    assert.equal(nog.verstreken, false);
  });
});

/* ============================================= GRENS 3 · TOEKOMST ≠ GELDEND */
describe('een datum in de toekomst levert NOOIT "geldt nu"', () => {
  test('bepaalRechtskracht geeft AANGEKONDIGD bij een datum na de peildatum', () => {
    const r = bepaalRechtskracht({ soort: SOORT.REGELING, ingangsdatum: '2028-01-01', peildatum: PEIL });
    assert.equal(r.soort, RECHTSKRACHT.AANGEKONDIGD);
    assert.notEqual(r.soort, RECHTSKRACHT.GELDT_NU);
    assert.match(r.waarom, /geldt nog niet/);
  });

  test('een ONTWERP is nooit geldend, ook niet als zijn datum al verstreken is', () => {
    /* De belangrijkste van deze groep. Een ontwerp met een datum in het
       verleden zou bij een naïeve datumtoets GELDT_NU worden, en dan staat er
       "dit geldt" bij iets waarover niemand heeft besloten. */
    const r = bepaalRechtskracht({ soort: SOORT.ONTWERPBESLUIT, ingangsdatum: '2020-01-01', peildatum: PEIL });
    assert.equal(r.soort, RECHTSKRACHT.ONTWERP);
  });

  test('geen ingangsdatum geeft ONBEKEND en niet GELDT_NU', () => {
    const r = bepaalRechtskracht({ soort: SOORT.REGELING, ingangsdatum: null, peildatum: PEIL });
    assert.equal(r.soort, RECHTSKRACHT.ONBEKEND);
  });

  test('B2 keurt een handmatig op GELDT_NU gezette toekomstige wijziging af', () => {
    /* Niemand zet dit met de hand — maar een latere aanroeper die het model
       zelf samenstelt wel. De poort moet daar vallen en niet op de aanname dat
       bepaalRechtskracht altijd is gebruikt. */
    const v = vert();
    v.rechtskracht = {
      soort: RECHTSKRACHT.GELDT_NU, label: 'Geldt nu',
      ingangsdatum: '2028-01-01', peildatum: PEIL, waarom: 'met de hand gezet',
    };
    const u = toetsVertaling(v, ctx());
    assert.equal(u.ok, false);
    assert.ok(codes(u).includes('BB2'), JSON.stringify(codes(u)));
    assert.match(u.bevindingen.find((b) => b.code === 'B2').waarom, /ligt na 2026-11-30/);
  });

  test('B2 keurt "geldt nu"-TAAL af bij een aangekondigde of ontwerpwijziging', () => {
    const u = toetsVertaling(
      vert({ item: { besluit: 'Dit tarief is nu van kracht volgens "aangeslotenen met een grote aansluiting op de distributiesystemen voor elektriciteit".' } }),
      ctx()
    );
    assert.equal(u.ok, false);
    assert.ok(codes(u).includes('BB2'));
    assert.match(u.bevindingen.find((b) => b.code === 'B2').waarom, /zegt dat het nu geldt/);
  });

  test('B2 laat "geldt vanaf <datum>" WEL door — dat is de juiste formulering', () => {
    const u = toetsVertaling(
      vert({ item: { besluit: 'Dit geldt vanaf 1 januari 2028 voor "aangeslotenen met een grote aansluiting op de distributiesystemen voor elektriciteit".' } }),
      ctx()
    );
    assert.ok(!codes(u).includes('BB2'), JSON.stringify(u.bevindingen));
  });

  test('B2 vuurt niet bij een regeling die echt geldt', () => {
    const v = maakVertaling({
      sleutel: 'stcrt-2026-37487',
      item: {
        besluit: 'De regeling betreft "de ophoging van de subsidieplafonds van de EKOO Elektriciteit en EKOO Industrie".',
        voor_wie: 'Ondernemingen met "projecten die niet of nog niet in grootschalige consortia kunnen worden opgepakt".',
        handeling: GEEN_ACTIE,
        bron: { kenmerk: 'stcrt-2026-37487', datum: '2026-10-22', link: 'https://zoek.officielebekendmakingen.nl/stcrt-2026-37487.html' },
      },
      besluittekst: T_REGELING,
      type: 'algemeen verbindend voorschrift (ministeriële regeling)',
      bron_url: 'https://repository.overheid.nl/frbr/officielepublicaties/stcrt/2026/stcrt-2026-37487/1/html/stcrt-2026-37487.html',
      opgehaald: '2026-11-30', publicatiedatum: '2026-10-22', peildatum: PEIL,
    });
    assert.ok(v.ok, v.waarom);
    assert.equal(v.vertaling.rechtskracht.soort, RECHTSKRACHT.GELDT_NU);
    const u = toetsVertaling(v.vertaling, { besluittekst: T_REGELING, peildatum: PEIL });
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });
});

/* =========================================== GRENS 1 · GEEN PRODUCT, GEEN ADVIES */
describe('een vertaling die een product als oplossing noemt, wordt tegengehouden', () => {
  test('B4 keurt een batterij-als-oplossing af', () => {
    /* DE TEST UIT DE OPDRACHT. Deze zin is feitelijk niet onwaar en juist
       daarom gevaarlijk: hij staat tussen twee juiste regels en draagt zelfs
       een geldig citaat. Als deze doorkomt, is het bulletin een advertentie. */
    const u = toetsVertaling(
      vert({ item: {
        handeling: 'Overweeg batterijopslag om de nieuwe "vanaf 1 januari 2028 tijdsafhankelijke '
          + 'transporttarieven voor elektriciteit voor aangeslotenen met een grote aansluiting" op te vangen.',
      } }),
      ctx()
    );
    assert.equal(u.ok, false);
    assert.ok(codes(u).includes('BB4'), JSON.stringify(codes(u)));
    const b = u.bevindingen.find((x) => x.code === 'B4');
    assert.match(b.waarom, /batterij/);
    assert.match(b.waarom, /draagt geen aanbod/);
  });

  test('B4 keurt elke vorm van "dit is de oplossing" af', () => {
    for (const zin of [
      'Energiemanagement is hiervoor de oplossing, zie "aangeslotenen met een grote aansluiting op de distributiesystemen voor elektriciteit".',
      'Wij adviseren peakshaving bij "aangeslotenen met een grote aansluiting op de distributiesystemen voor elektriciteit".',
      'Plaats een laadplein en profiteer van "aangeslotenen met een grote aansluiting op de distributiesystemen voor elektriciteit".',
    ]) {
      const u = toetsVertaling(vert({ item: { handeling: zin } }), ctx());
      assert.ok(codes(u).includes('BB4'), `deze zin hoort te vallen: ${zin}`);
    }
  });

  test('B4 keurt de MERKNAAM af, ook zonder aanbeveling erbij', () => {
    const u = toetsVertaling(
      vert({ item: { besluit: 'Vibe Energy las "aangeslotenen met een grote aansluiting op de distributiesystemen voor elektriciteit" in het ontwerp.' } }),
      ctx()
    );
    assert.ok(codes(u).includes('BB4'));
    assert.match(u.bevindingen.find((b) => b.code === 'B4').waarom, /de naam Vibe/);
  });

  test('B4 matcht WOORDEN en geen deelstrings', () => {
    /* `laden` is de oplossingsleutel voor laadinfrastructuur en staat als
       deelstring in `geladen`, `beladen` en `overladen` — alle drie gewone
       woorden in een tekst over elektriciteit. Een deelstringtoets zou hier
       vuren en een juiste vertaling afkeuren. */
    const u = toetsVertaling(
      vert({ item: { handeling: 'Overweeg dat een zwaarder beladen net de "vanaf 1 januari 2028 '
        + 'tijdsafhankelijke transporttarieven voor elektriciteit voor aangeslotenen met een grote '
        + 'aansluiting" eerder laat knellen.' } }),
      ctx()
    );
    const b4 = u.bevindingen.filter((b) => b.code === 'B4');
    assert.ok(!b4.some((b) => /\bladen\b/.test(b.waarom)), JSON.stringify(b4));
  });

  test('B4 laat het woord "aansluiting" WEL door — de bron gebruikt het zelf', () => {
    /* ANDERS ZOU DEZE POORT ELKE JUISTE VERTALING VAN DIT BESLUIT AFKEUREN.
       `aansluiting` is een oplossingsleutel in contracten.mjs én het woord
       waarmee de ACM zijn doelgroep aanduidt. Daarom toetst B4 de combinatie
       met aanbevelingstaal en niet het losse woord. */
    const u = toetsVertaling(vert(), ctx());
    assert.ok(!codes(u).includes('BB4'), JSON.stringify(u.bevindingen));
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });

  test('de nalevingspoort is de BESTAANDE uit wetgeving.mjs — W1 tot en met W6', () => {
    /* Er staat hier geen tweede nalevingspoort. Deze test bewijst dat de
       bestaande wordt aangeroepen: de bevinding draagt laag W en een W-code. */
    const u = toetsVertaling(
      vert({ item: { voor_wie: 'Met deze wijziging voldoet u aan de wet; zie "aangeslotenen met een grote aansluiting op de distributiesystemen voor elektriciteit".' } }),
      ctx()
    );
    assert.equal(u.ok, false);
    const w = u.bevindingen.filter((b) => b.laag === 'W');
    assert.ok(w.length, JSON.stringify(u.bevindingen));
    assert.ok(w.some((x) => /^W[1-6]$/.test(x.code)), JSON.stringify(w));
  });

  test('ook "gecertificeerd" en "compliant" vallen op de bestaande poort', () => {
    for (const zin of [
      'Dit maakt de installatie gecertificeerd volgens "aangeslotenen met een grote aansluiting op de distributiesystemen voor elektriciteit".',
      'Daarmee bent u compliant, zie "aangeslotenen met een grote aansluiting op de distributiesystemen voor elektriciteit".',
    ]) {
      const u = toetsVertaling(vert({ item: { voor_wie: zin } }), ctx());
      assert.ok(u.bevindingen.some((b) => b.laag === 'W'), `hoort op een W-poort te vallen: ${zin}`);
    }
  });
});

/* ======================================= GRENS 2 · GEEN BEWERING ZONDER BRON */
describe('een item zonder bron-URL komt er niet in', () => {
  test('B1 keurt een vertaling zonder bron-URL af', () => {
    /* DE TEST UIT DE OPDRACHT. */
    const v = vert();
    v.bron_ophaal.url = null;
    const u = toetsVertaling(v, ctx());
    assert.equal(u.ok, false);
    assert.ok(codes(u).includes('BB1'));
    assert.match(u.bevindingen.find((b) => b.code === 'B1').waarom, /geen bron-URL/);
  });

  test('A1 keurt een item af waarvan het BESLUIT geen link draagt', () => {
    /* De tweede helft van dezelfde eis: B1 gaat over de tekst waaruit is
       vertaald, A1 over de publicatie waarnaar het item verwijst. Beide moeten
       er zijn; één van de twee is niet genoeg. */
    const u = toetsVertaling(vert({ item: { bron: { link: null } } }), ctx());
    assert.equal(u.ok, false);
    assert.ok(codes(u).includes('AA1'));
  });

  test('B1 keurt een bron-URL op een niet-CC0-host af', () => {
    const v = vert();
    v.bron_ophaal.url = 'https://www.acm.nl/nl/publicaties/besluit-x';
    const u = toetsVertaling(v, ctx());
    assert.ok(codes(u).includes('BB1'));
    assert.match(u.bevindingen.find((b) => b.code === 'B1').waarom, /geen CC0-bronhost/);
  });

  test('B1 keurt een ontbrekende of onmogelijke ophaaldatum af', () => {
    const geen = vert(); geen.bron_ophaal.opgehaald = null;
    assert.match(toetsVertaling(geen, ctx()).bevindingen.find((b) => b.code === 'B1').waarom, /geen datum waarop/);

    const later = vert(); later.bron_ophaal.opgehaald = '2030-01-01';
    assert.match(toetsVertaling(later, ctx()).bevindingen.find((b) => b.code === 'B1').waarom, /na de peildatum/);

    const krom = vert(); krom.bron_ophaal.opgehaald = '30 november 2026';
    assert.match(toetsVertaling(krom, ctx()).bevindingen.find((b) => b.code === 'B1').waarom, /JJJJ-MM-DD/);
  });

  test('B1 keurt een vertaling af die uit (bijna) geen tekst is gemaakt', () => {
    const v = vert({ besluittekst: 'kort' });
    assert.match(toetsVertaling(v, { besluittekst: 'kort', peildatum: PEIL }).bevindingen.find((b) => b.code === 'B1').waarom, /te kort om uit te vertalen/);
  });

  test('B5 keurt een veld ZONDER citaat af, ook als het waar is', () => {
    const u = toetsVertaling(
      vert({ item: { besluit: 'De ACM voert vanaf 2028 tijdsafhankelijke transporttarieven in voor grootverbruikers.' } }),
      ctx()
    );
    assert.equal(u.ok, false);
    assert.ok(codes(u).includes('BB5'));
    assert.match(u.bevindingen.find((b) => b.code === 'B5').waarom, /geen letterlijk citaat/);
  });

  test('B5 keurt een VERZONNEN citaat af dat niet in de tekst staat', () => {
    /* Het ernstigste geval: het ziet uit als een aanhaling en is er geen. */
    const u = toetsVertaling(
      vert({ item: { besluit: 'Het ontwerp zegt "vanaf 1 januari 2027 tijdsafhankelijke transporttarieven voor elke aansluiting".' } }),
      ctx()
    );
    assert.equal(u.ok, false);
    assert.match(u.bevindingen.find((b) => b.code === 'B5').waarom, /staat niet in de besluittekst/);
  });

  test('B5 keurt een citaat uit een ANDER besluit af', () => {
    /* Een echt citaat, maar uit stcrt-2026-35263 in plaats van -35262. Beide
       bestaan, en in beide teksten staat bijna hetzelfde. Dit is precies de
       verwisseling die gebeurt bij twee publicaties met dezelfde titel. */
    const u = toetsVertaling(
      vert({ item: { besluit: 'Het ontwerp gaat over "aangeslotenen met een kleine aansluiting op de distributiesystemen voor elektriciteit".' } }),
      ctx(T_ONTWERP_GROOT)
    );
    assert.equal(u.ok, false);
    assert.match(u.bevindingen.find((b) => b.code === 'B5').waarom, /staat niet in de besluittekst/);
  });

  test('B5 keurt ELK veld af zonder besluittekst om tegen te toetsen', () => {
    const u = toetsVertaling(vert(), { peildatum: PEIL });
    assert.equal(u.ok, false);
    assert.ok(codes(u).includes('BB5'));
    assert.match(u.bevindingen.find((b) => b.code === 'B5').waarom, /geen besluittekst om/);
  });

  test('B5 stelt GEEN citaat-eis aan de vaste GEEN_ACTIE-zin', () => {
    /* `handeling` is hier letterlijk GEEN_ACTIE en draagt dus geen citaat;
       als B5 dat veld wél zou toetsen, viel deze vertaling om. */
    const v = vert();
    assert.equal(v.item.handeling, GEEN_ACTIE);
    assert.equal(citatenIn(v.item.handeling).length, 0);
    assert.equal(toetsVertaling(v, ctx()).ok, true);
  });

  test('een te kort citaat bewijst geen herkomst', () => {
    const u = toetsVertaling(vert({ item: { besluit: 'Het ontwerp noemt "de ACM" als besluitnemer.' } }), ctx());
    assert.ok(codes(u).includes('BB5'));
    assert.match(u.bevindingen.find((b) => b.code === 'B5').waarom, /korter dan 25/);
  });

  test('citatenIn leest de aanhalingsvormen die in de brontaal voorkomen', () => {
    assert.deepEqual(citatenIn('Hij zei "een lang genoeg fragment hier" en verder niets.'), ['een lang genoeg fragment hier']);
    assert.deepEqual(citatenIn('Geen aanhaling.'), []);
  });
});

/* ============================================= ONTWERP IS GEEN BESLUIT (B3) */
describe('B3 — een ontwerp wordt nooit als genomen besluit opgeschreven', () => {
  test('keurt "heeft besloten" af bij een ontwerpbesluit', () => {
    const u = toetsVertaling(
      vert({ item: { besluit: 'De ACM heeft besloten tot "vanaf 1 januari 2028 tijdsafhankelijke transporttarieven voor elektriciteit voor aangeslotenen met een grote aansluiting".' } }),
      ctx()
    );
    assert.equal(u.ok, false);
    assert.ok(codes(u).includes('BB3'));
    assert.match(u.bevindingen.find((b) => b.code === 'B3').waarom, /als genomen besluit/);
  });

  test('laat "heeft het ontwerpbesluit vastgesteld" door — dat is waar', () => {
    const u = toetsVertaling(
      vert({ item: { besluit: 'De ACM heeft het ontwerpbesluit vastgesteld dat "vanaf 1 januari 2028 tijdsafhankelijke transporttarieven voor elektriciteit voor aangeslotenen met een grote aansluiting" invoert.' } }),
      ctx()
    );
    assert.ok(!codes(u).includes('BB3'), JSON.stringify(u.bevindingen));
  });

  test('een voorbehoud in een ANDERE zin dekt de bewering niet', () => {
    /* Dezelfde gemeten fout als bij de vrijwaring in taalpoorten.mjs: een
       voorbehoud dat een hele alinea ver keek, liet elke zin ernaast door. */
    const u = toetsVertaling(
      vert({ item: { besluit: 'Dit is een ontwerp. De ACM heeft besloten tot "vanaf 1 januari 2028 tijdsafhankelijke transporttarieven voor elektriciteit voor aangeslotenen met een grote aansluiting".' } }),
      ctx()
    );
    assert.ok(codes(u).includes('BB3'), JSON.stringify(u.bevindingen));
  });

  test('vuurt NIET bij een echte regeling', () => {
    const v = vert({ besluittekst: T_REGELING, type: 'algemeen verbindend voorschrift (ministeriële regeling)' });
    const u = toetsVertaling(
      { ...v, soort: SOORT.REGELING, item: { ...v.item, besluit: 'De minister heeft besloten tot "de ophoging van de subsidieplafonds van de EKOO Elektriciteit en EKOO Industrie".' } },
      { besluittekst: T_REGELING, peildatum: PEIL }
    );
    assert.ok(!codes(u).includes('BB3'), JSON.stringify(u.bevindingen));
  });
});

/* ========================================================= VORM EN SAMENHANG */
describe('maakVertaling() — de vorm van acm-besluiten.mjs blijft gelden', () => {
  test('WEIGERT een vijfde veld in het item', () => {
    const u = maakVertaling({ ...BASIS, item: { ...BASISITEM, relevantie: 'hoog' } });
    assert.equal(u.ok, false);
    assert.match(u.waarom, /vier velden en geen vijfde/);
  });

  test('WEIGERT een vertaling zonder sleutel', () => {
    const u = maakVertaling({ ...BASIS, sleutel: '  ' });
    assert.equal(u.ok, false);
    assert.match(u.waarom, /zonder sleutel/);
  });

  test('de rechtskracht staat NAAST het item en niet erin', () => {
    const v = vert();
    assert.deepEqual(Object.keys(v.item).sort(), ['besluit', 'bron', 'handeling', 'voor_wie']);
    assert.ok(v.rechtskracht.soort);
  });

  test('er zijn precies vijf B-poorten, B1 tot en met B5', () => {
    assert.deepEqual(VERTAALPOORTEN.map((p) => p.code), ['B1', 'B2', 'B3', 'B4', 'B5']);
  });

  test('een bevinding zegt uit WELKE laag hij komt', () => {
    const u = toetsVertaling(
      vert({ item: { besluit: 'Netbeheerders moeten dit doorvoeren.', bron: { kenmerk: null } } }),
      ctx()
    );
    const lagen = [...new Set(u.bevindingen.map((b) => b.laag))].sort();
    assert.deepEqual(lagen, ['A', 'B']);
  });
});

describe('toetsVertalingen() — een reeks', () => {
  test('zegt WELKE vertaling is afgekeurd', () => {
    const goed = vert();
    const fout = vert({ sleutel: 'stcrt-2026-99999', item: { besluit: 'Geen citaat hier.' } });
    const u = toetsVertalingen([goed, fout], {
      [goed.sleutel]: ctx(), 'stcrt-2026-99999': ctx(),
    });
    assert.equal(u.ok, false);
    assert.equal(u.getoetst, 2);
    assert.equal(u.afgekeurd, 1);
    assert.equal(u.per.find((p) => !p.ok).sleutel, 'stcrt-2026-99999');
  });

  test('vangt een DUBBELE sleutel — twee keer hetzelfde besluit in één bulletin', () => {
    const a = vert();
    const u = toetsVertalingen([a, vert()], { [a.sleutel]: ctx() });
    assert.equal(u.ok, false);
    assert.ok(u.per.some((p) => p.bevindingen.some((b) => b.code === 'B0')));
  });

  test('een LEGE reeks is ok en geen fout', () => {
    /* Een maand zonder landelijke wijziging is een uitkomst. */
    const u = toetsVertalingen([]);
    assert.equal(u.ok, true);
    assert.equal(u.getoetst, 0);
  });
});

/* =============================================== DE NAAD NAAR acm-besluiten.mjs
   EEN NAADBESCHRIJVING MET REGELNUMMERS VEROUDERT, en een verouderde
   aanwijzing kost de volgende lezer meer tijd dan geen aanwijzing. De
   opleveringstekst van deze laag zei dat `citatenIn()` uit acm-besluiten.mjs
   moest worden geëxporteerd; de functie staat en wordt geëxporteerd HIER, in
   vertaling.mjs, en in acm-besluiten.mjs staat alleen een kopie van het
   patroon. Deze twee toetsen houden vast wat daarvan waar is, zodat de naad
   niet opnieuw op prozageheugen hoeft te rusten. */
describe('de naad met acm-besluiten.mjs — gemeten en niet beschreven', () => {
  const BRON = readFileSync(join(HIER, '..', 'acm-besluiten.mjs'), 'utf8');

  test('citatenIn staat hier, is geëxporteerd en werkt', () => {
    /* Niet te reconstrueren uit een naadtekst: dat de functie bestaat is te
       zien aan het feit dat deze suite hem importeert en aanroept. */
    assert.equal(typeof citatenIn, 'function');
    assert.deepEqual(citatenIn('Hij zei "een lang genoeg fragment" en zweeg.'), ['een lang genoeg fragment']);
    /* En acm-besluiten.mjs exporteert hem NIET — de richting van de naad. */
    assert.ok(!/export\s+(function|const)\s+citatenIn\b/.test(BRON),
      'acm-besluiten.mjs exporteert citatenIn nu wel; werk de naadtekst in vertaling.mjs bij');
  });

  test('zolang de kopie bestaat, is zij LETTERLIJK gelijk aan de onze', () => {
    /* DIT IS DE ECHTE RISICOTOETS, en hij blijft geldig NA de integratie: dan
       is er geen tweede patroon meer en slaat hij over. Twee poorten die
       hetzelfde horen te doen en stil uit elkaar lopen, is het gevaar dat de
       aantekening boven CITAATPATROON beschrijft. */
    const kopie = BRON.match(/^const CITAATPATROON = (.+);$/m);
    if (!kopie) return; /* geïntegreerd: er valt niets meer te laten lopen */
    const onze = readFileSync(join(HIER, '..', 'vertaling.mjs'), 'utf8')
      .match(/^const CITAATPATROON = (.+);$/m);
    assert.ok(onze, 'vertaling.mjs draagt geen CITAATPATROON meer');
    assert.equal(kopie[1], onze[1], 'de twee citaatpatronen zijn uit elkaar gelopen');
  });
});
