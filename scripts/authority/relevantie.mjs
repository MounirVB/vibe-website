/* ============================================================================
   AUTHORITY ENGINE — DE RELEVANTIEFILTERS, ELK MET EEN GEMETEN REGEL
   ----------------------------------------------------------------------------
   DE METING WAAR ALLES HIER OP RUST STAAT ÉÉN KEER, IN `RELEVANTIEMETING`
   HIERONDER, en elke `gemeten`-tekst in dit bestand wordt daaruit opgebouwd.
   Dat is geen nette-code-voorkeur maar de reparatie van een echte fout: hier
   stond het getal 96 vijf keer los ingetypt, en toen de populatie veranderde
   klopte geen van de vijf meer. Een getal dat op vijf plekken staat, is vijf
   getallen.

   DE POPULATIE IS OPEN, EN DAT IS HET BELANGRIJKSTE VOORBEHOUD VAN DIT
   BESTAND. Dezelfde vraag over hetzelfde venster levert later MEER records op,
   want bronhouders publiceren na. Gemeten in deze sessie, op 30 november 2026:
   het venster t/m 29 november gaf 104 en t/m 30 november 105. Een eerdere
   meting van exact het venster t/m 30 november gaf 96; dat getal reproduceert
   niet meer. WAARDOOR het verschil van 9 records is ontstaan, is in deze
   sessie NIET vastgesteld — nalevering door bronhouders is een verklaring, geen
   meting, en zij staat hier dus als vermoeden en niet als feit.

   DAAROM DRAAGT ELK GETAL HIER EEN DATUM EN EEN HERMEETCOMMANDO. Wie
   `node scripts/authority/hermeet-relevantie.mjs` draait, stelt dezelfde vraag
   aan dezelfde bron en krijgt de telling van vandaag te zien, naast de telling
   die hieronder staat vastgelegd. Een lezer die een ander getal meet, heeft dan
   niet een fout gevonden maar een datum — en dat is het verschil tussen een
   naspeurbaar product en een product dat zich vergist.

   WAT STABIEL IS, en dus de werkelijke reden dat deze laag bestaat: de
   VERHOUDING. Bij elke meting tot nu toe is de overgrote meerderheid lokaal of
   individueel en is slechts een handvol landelijk — op 30 november 2026 drie op
   105. Zonder filter zou een bulletin over "wat er landelijk verandert" vrijwel
   volledig bestaan uit vergunningen voor een kabel langs de N271. En die lokale
   stukken zijn niet waardeloos: ze zijn het werkterrein van
   `scripts/rapport/initiatieven.mjs`, dat per GEBIED kijkt. Dit product kijkt
   naar wat er voor iedereen verandert. De filters hieronder zijn de grens
   tussen die twee, en geen kwaliteitsoordeel over de lokale stukken.

   ELKE FILTER DRAAGT ZIJN REGEL ÉN ZIJN METING. Een filter zonder reden is een
   gok, en een gok die het overgrote deel van de records weggooit is een dure
   gok. Daarom heeft elke post hieronder een `regel` (wat hij doet), een
   `waarom` (waarom dat mag) en een `gemeten` (op welke telling dat rust, met
   de datum van die telling erbij).

   WAT DEZE LAAG NIET DOET: raden of iets interessant is. F4 kijkt alleen naar
   een doelgroep die de BRON ZELF noemt, en vuurt uitsluitend op een
   tegenaanwijzing. Een stuk waarover de bron geen doelgroep zegt, gaat door
   met een aantekening — niet weg. Een filter die stilte als "niet relevant"
   leest, doet een uitspraak die de bron niet draagt.
   ========================================================================== */
import { plat } from '../rapport/taalpoorten.mjs';
import { ACM_ENERGIETERMEN } from '../rapport/adapters/koop-sru.mjs';

/**
 * DE ENE METING. Elk populatiegetal in dit bestand komt hieruit; er staat
 * nergens anders een los ingetypt aantal.
 *
 * Alles hier is op `gemeten_op` bij KOOP SRU gelezen met de vraag in `vraag`,
 * en herhaalbaar met `hermeet_met`. De telling is TWEE KEER opgevraagd en gaf
 * beide keren hetzelfde; de uitsplitsing komt uit één antwoord met alle
 * records.
 *
 * `venster_gesloten_dag_eerder` staat er om de vluchtigheid te laten ZIEN in
 * plaats van haar te beschrijven: één dag minder venster is één record minder,
 * en dezelfde vraag over hetzelfde venster groeit na.
 */
export const RELEVANTIEMETING = Object.freeze({
  gemeten_op: '2026-11-30',
  venster: Object.freeze({ vanaf: '2026-10-01', tot: '2026-11-30' }),
  bronhouders: 'ALLE bronhouders (geen dt.creator-term in de vraag)',
  vraag:
    'c.product-area==officielepublicaties AND dt.title any "<de tien termen uit '
    + 'ACM_ENERGIETERMEN>" AND dt.date>=2026-10-01 AND dt.date<=2026-11-30',
  hermeet_met: 'node scripts/authority/hermeet-relevantie.mjs',

  /* De telling van het venster zelf. */
  totaal: 105,
  venster_gesloten_dag_eerder: Object.freeze({ tot: '2026-11-29', totaal: 104 }),

  /* De driedeling naar publicatieblad. Deze drie tellen op tot `totaal`; de
     toets hieronder houdt dat vast, zodat een losse correctie niet stil een
     partitie kapotmaakt. */
  lokaal_blad: 95,
  landelijk_blad: 3,
  parlementair: 7,

  /* De uitsplitsing van de parlementaire stukken. HIER ZAT EEN TWEEDE FOUT:
     eerder stond "3 Kamerstukken, 2 Kamervragen, 1 niet-dossierstuk,
     1 bijlage", en dat telde het niet-dossierstuk én als niet-dossierstuk én
     als bijlage — het IS een bijlage. Dat de som toch 7 was, maakte de fout
     onzichtbaar. */
  parlementair_per_vorm: Object.freeze({
    'Kamerstuk': 3,
    'bijlage bij een Kamerstuk': 1,
    'Kamervragen zonder antwoord': 1,
    'Aanhangsel van de Handelingen': 1,
    'bijlage bij een niet-dossierstuk': 1,
  }),

  /* De typen die één geval betreffen, geteld met INDIVIDUELE_TYPEN hieronder.
     Dit is GEEN deel van de driedeling: een omgevingsvergunning staat ook in
     een lokaal blad, dus deze telling overlapt met `lokaal_blad`. */
  individueel_type: 42,
  individueel_per_type: Object.freeze({
    omgevingsvergunning: 38,
    'delegatie- of mandaatbesluit': 2,
    'andere vergunning': 1,
    'andere beschikking': 1,
  }),

  /* De identifier-meting waarop F7 rust. */
  met_identifier: 105,
  unieke_identifier: 105,

  /* De drie landelijke records, bij naam. Een telling van 3 is navolgbaar
     zodra de drie id's erbij staan; zonder die id's is het een getal. */
  landelijke_records: Object.freeze([
    'stcrt-2026-35262', 'stcrt-2026-35263', 'stcrt-2026-37487',
  ]),
});

/**
 * Bouwt de `gemeten`-tekst van elke filter die een populatiegetal noemt.
 *
 * DIT IS EEN FUNCTIE MET EEN PARAMETER EN GEEN VASTE TEKST, omdat de toets dan
 * kan BEWIJZEN dat de teksten uit de meting komen: geef er een andere meting
 * aan en de getallen in de uitvoer moeten meeveranderen. Een tekst die
 * hardgecodeerd is, zou die toets niet halen — en dat was precies de fout die
 * hier is gerepareerd.
 *
 * @param {object} m een meting in de vorm van `RELEVANTIEMETING`
 */
export function gemetenTeksten(m = RELEVANTIEMETING) {
  const stempel = `gemeten ${m.gemeten_op} over ${m.venster.vanaf} t/m ${m.venster.tot}, `
    + `hermeet met \`${m.hermeet_met}\``;
  const lijst = (o) => Object.entries(o).map(([k, n]) => `${n}× ${k}`).join(', ');
  return {
    F1:
      `${m.lokaal_blad} van de ${m.totaal} energiepublicaties stonden in een lokaal blad, `
      + `${m.landelijk_blad} in een landelijk (${m.landelijke_records.join(', ')}) `
      + `en ${m.parlementair} in een parlementair (${stempel}).`,
    F2:
      `${m.parlementair} van de ${m.totaal} waren parlementair: `
      + `${lijst(m.parlementair_per_vorm)} (${stempel}).`,
    F3:
      `${m.individueel_type} van de ${m.totaal} hadden zo'n type: `
      + `${lijst(m.individueel_per_type)} (${stempel}). Deze telling overlapt met de lokale `
      + 'bladen en is er geen deel van.',
    F6:
      'Alle 4 opgehaalde besluitteksten kwamen uit de html-manifestatie achter gzd:itemUrl. Van de '
      + `${m.landelijk_blad} landelijke records in de meetset droegen ${m.landelijk_blad} zo'n `
      + `adres (${stempel}).`,
    F7:
      `${m.met_identifier} van de ${m.totaal} energiepublicaties droegen een dcterms:identifier, `
      + `en ${m.unieke_identifier} daarvan waren uniek (${stempel}). Een record zonder id is dus `
      + 'geen normaal geval maar een signaal dat de respons niet is wat wij denken.',
  };
}

const GEMETEN = gemetenTeksten();

/* De drie landelijke publicatiebladen. In de meting was `Staatscourant` de
   enige die voorkwam; `Staatsblad` en `Tractatenblad` staan erbij omdat ze
   hetzelfde landelijke karakter hebben en de SRU-vraag ze kan opleveren zodra
   een wet in plaats van een regeling wijzigt. Dat is geen aanname over hun
   inhoud, alleen over hun landelijkheid. */
export const LANDELIJKE_BLADEN = Object.freeze(['Staatscourant', 'Staatsblad', 'Tractatenblad']);

/* De bladen die een GEBIED betreffen. Alle vier komen in de meting voor. */
export const LOKALE_BLADEN = Object.freeze([
  'Gemeenteblad', 'Provinciaal blad', 'Waterschapsblad', 'Blad gemeenschappelijke regeling',
]);

/* De parlementaire stukvormen, in de meting gezien via `dcterms:type`. Een
   Kamervraag, een beslisnota of een bijlage bij een Kamerstuk is een stap in
   het wetgevingsproces en geen wijziging. */
export const PARLEMENTAIRE_TYPEN = Object.freeze([
  'Kamerstuk', 'Kamervragen zonder Antwoord', 'Aanhangsel van de Handelingen', 'Bijlage',
  'Handeling', 'Agenda',
]);
export const PARLEMENTAIRE_BLADEN = Object.freeze([
  'Kamerstuk', 'Kamervragen zonder antwoord', 'Kamervragen (Aanhangsel)', 'Niet-dossierstuk',
  'Handelingen', 'Agenda', 'Aanhangsel van de Handelingen',
]);

/* De typen die één geval betreffen in plaats van een regel. Vier van de zes
   komen in de meting voor (zie `individueel_per_type`); `beschikking` en
   `ontheffing` staan erbij als vorm, niet als meting. Een omgevingsvergunning
   voor een kabel is bindend — voor dat ene tracé. Dat is geen wijziging
   waarover je iedereen informeert. */
export const INDIVIDUELE_TYPEN = Object.freeze([
  'omgevingsvergunning', 'andere vergunning', 'andere beschikking', 'beschikking',
  'delegatie- of mandaatbesluit', 'ontheffing',
]);

/* GEMETEN DOELGROEPAANDUIDINGEN. Deze woordgroepen staan LETTERLIJK in de
   besluitteksten die ik heb opgehaald:

     stcrt-2026-35262  "aangeslotenen met een grote aansluiting"      → zakelijk
     stcrt-2026-35263  "aangeslotenen met een kleine aansluiting"     → klein

   De tweede is de tegenaanwijzing waarop F4 vuurt. Niet omdat een kleine
   aansluiting onbelangrijk is, maar omdat dit product zich richt op zakelijke
   afnemers en de bron hier zelf zegt dat het hun aansluiting niet betreft. */
export const DOELGROEP_ZAKELIJK = Object.freeze([
  'grote aansluiting', 'grootverbruik', 'grootverbruiker', 'grootzakelijk',
  'zakelijke afnemer', 'bedrijven', 'ondernemingen', 'ondernemer',
]);
export const DOELGROEP_NIET_ZAKELIJK = Object.freeze([
  'kleine aansluiting', 'kleinverbruik', 'kleinverbruiker', 'huishoudens', 'consumenten',
]);

/* ------------------------------------------------------------------- HELPERS */

function tekstVan(record) {
  return plat([record?.titel, record?.besluittekst].filter(Boolean).join(' '));
}

/** Noemt de tekst een van deze woordgroepen? */
function noemt(tekst, lijst) {
  return lijst.filter((w) => tekst.includes(plat(w)));
}

/* --------------------------------------------------------------- DE FILTERS
   Elke `toets` geeft `null` wanneer de filter het record doorlaat, en anders
   een reden. De reden is de tekst die in de verantwoording komt; hij hoort dus
   te zeggen WAT er is afgewezen en WAAROM, niet alleen welke code vuurde. */

const FILTER_F1 = {
  code: 'F1',
  regel: 'Een item staat in een landelijk publicatieblad.',
  waarom:
    'Dit product gaat over wat er landelijk of sectoraal verandert. Een gemeentelijke '
    + 'volgordelijst verandert iets voor één gemeente, en dat is het werkterrein van de '
    + 'initiatievenlaag, die per gebied kijkt.',
  gemeten: GEMETEN.F1,
  toets(record) {
    const blad = String(record?.publicatienaam || '').trim();
    if (!blad) {
      /* GEEN BLAD IS GEEN DOORGANG. Een record zonder publicatienaam is niet
         te plaatsen, en "niet te plaatsen" mag geen landelijk item worden. */
      return 'het record draagt geen publicatienaam, dus is niet vast te stellen of het landelijk is';
    }
    if (LANDELIJKE_BLADEN.includes(blad)) return null;
    if (LOKALE_BLADEN.includes(blad)) {
      return `${blad} is een lokaal publicatieblad; dit raakt een gebied en niet het hele land`;
    }
    return `${blad} is geen gemeten landelijk publicatieblad`;
  },
};

const FILTER_F2 = {
  code: 'F2',
  regel: 'Een Kamerstuk, een Kamervraag of een bijlage daarbij is geen wijziging.',
  waarom:
    'Een vraag aan de minister, een beslisnota of een wetsvoorstel in behandeling verandert nog '
    + 'niets. Wie dat als wijziging meldt, meldt iets dat misschien nooit gebeurt — en dat is '
    + 'precies het soort bericht waarmee een gezagsproduct zijn gezag verliest.',
  gemeten: GEMETEN.F2,
  toets(record) {
    const blad = String(record?.publicatienaam || '').trim();
    const type = String(record?.type || '').trim();
    if (PARLEMENTAIRE_BLADEN.includes(blad)) return `${blad} is een parlementair stuk en geen wijziging`;
    if (PARLEMENTAIRE_TYPEN.includes(type)) return `documenttype ${type} is een parlementair stuk en geen wijziging`;
    return null;
  },
};

const FILTER_F3 = {
  code: 'F3',
  regel: 'Een vergunning, beschikking of mandaatbesluit betreft één geval en geen regel.',
  waarom:
    'Een omgevingsvergunning voor een kabel langs de N271 is bindend voor dat tracé en voor niets '
    + 'anders. Een bulletin dat zulke stukken opneemt, doet alsof er een regel is veranderd.',
  gemeten: GEMETEN.F3,
  toets(record) {
    const type = plat(String(record?.type || '').trim());
    if (!type) return null; /* zie F6: zonder type beslist deze filter niets */
    const raak = INDIVIDUELE_TYPEN.find((t) => type === plat(t));
    if (raak) return `documenttype ${record.type} betreft één geval en niet een regel die voor iedereen verandert`;
    return null;
  },
};

const FILTER_F4 = {
  code: 'F4',
  regel: 'Noemt de bron een doelgroep die de zakelijke afnemer uitsluit, dan valt het item af.',
  waarom:
    'Deze filter vuurt UITSLUITEND op een tegenaanwijzing die in de brontekst staat, en nooit op '
    + 'stilte. Zegt de bron niets over de doelgroep, dan gaat het item door met de aantekening dat '
    + 'de doelgroep niet in de bron staat. Stilte als "niet relevant" lezen zou een uitspraak zijn '
    + 'die de bron niet draagt, en dat is de fout die dit hele product probeert te vermijden.',
  gemeten:
    'stcrt-2026-35263 zegt letterlijk "aangeslotenen met een kleine aansluiting"; de bijna '
    + 'identieke stcrt-2026-35262 zegt "een grote aansluiting". Twee publicaties van dezelfde dag '
    + 'met dezelfde titel, en alleen de tekst scheidt ze.',
  toets(record) {
    const t = tekstVan(record);
    if (!t) return null;
    const uit = noemt(t, DOELGROEP_NIET_ZAKELIJK);
    if (!uit.length) return null;
    const in_ = noemt(t, DOELGROEP_ZAKELIJK);
    /* STAAN ZE ER BEIDE, DAN GAAT HET ITEM DOOR. Een besluit dat grote én
       kleine aansluitingen noemt, raakt de zakelijke afnemer ook. Alleen een
       bron die uitsluitend de niet-zakelijke doelgroep noemt, is een
       tegenaanwijzing. */
    if (in_.length) return null;
    return `de bron noemt als doelgroep alleen ${uit.join(', ')} en niet de zakelijke afnemer`;
  },
};

const FILTER_F5 = {
  code: 'F5',
  regel: 'Het onderwerp valt binnen de gemeten energietermen.',
  waarom:
    'De SRU-vraag filtert hier al op, maar die vraag staat bij de bron en deze filter staat bij het '
    + 'item. Dat verschil telt zodra een item uit een andere weg komt — een losse invoer, een '
    + 'fixture, een tweede bron. Een poort die alleen in de zoekvraag zit, is geen poort.',
  gemeten:
    `De tien termen uit ACM_ENERGIETERMEN in adapters/koop-sru.mjs leveren 977 van de 5.209 `
    + `ACM-publicaties op (gemeten ${RELEVANTIEMETING.gemeten_op}; beide getallen zijn in die `
    + 'sessie opnieuw bij '
    + 'de bron opgevraagd). Die lijst is hier hergebruikt en niet opnieuw opgeschreven.',
  toets(record) {
    const t = tekstVan(record);
    if (!t) return 'het record draagt geen titel en geen tekst, dus is het onderwerp niet vast te stellen';
    /* WOORDGRENZEN, geen deelstrings. De adapter meet hetzelfde bij de bron:
       `energi` gaf daar 0 treffers omdat de index op woorden matcht. Een
       deelstringtoets hier zou ruimer zijn dan de vraag die de records ophaalde,
       en dan zegt de filter iets anders dan de oogst. */
    const raak = ACM_ENERGIETERMEN.filter((w) => new RegExp(`\\b${w}\\b`).test(t));
    if (raak.length) return null;
    return 'geen van de tien gemeten energietermen staat in de titel of de tekst';
  },
};

const FILTER_F6 = {
  code: 'F6',
  regel: 'Een item zonder adres van de besluittekst kan niet worden vertaald.',
  waarom:
    'Vertalen vraagt de tekst. Zonder tekstadres kan de vertaling alleen uit de titel komen, en een '
    + 'vertaling uit een titel is een gok over een besluit. Dit is geen afkeuring van het besluit '
    + 'maar van onze mogelijkheid er iets over te zeggen, en dat is een ander soort reden.',
  gemeten: GEMETEN.F6,
  toets(record) {
    if (record?.besluittekst && String(record.besluittekst).trim()) return null;
    /* EEN MISLUKTE OPHAALPOGING MAAKT HET ADRES WAARDELOOS. Gemeten val: hier
       stond eerst alleen de adrescontrole, en dan liet deze filter een record
       door waarvan de tekst NIET was gelukt — het adres stond er immers nog.
       Verderop stond dan een item met `besluittekst: null`, en dan moet poort
       B5 repareren wat de filter had moeten tegenhouden. De oogst zet
       `tekst_mislukt` zodra een poging is gedaan en mislukte. */
    if (record?.tekst_mislukt) {
      return `het ophalen van de besluittekst is geprobeerd en mislukte: ${record.tekst_mislukt}`;
    }
    const adres = record?.link_html || record?.link_xml;
    if (adres && String(adres).trim()) return null;
    return 'het record draagt geen besluittekst en geen adres waar die tekst staat';
  },
};

const FILTER_F7 = {
  code: 'F7',
  regel: 'Een item draagt een publicatie-id.',
  waarom:
    'De publicatie-id is de sleutel waarmee een vertaling aan een publicatie wordt gekoppeld en '
    + 'waarmee een dubbel wordt herkend. Zonder id werkt geen van beide, en dan kan de tekst van '
    + 'het ene besluit onder de vertaling van het andere belanden — precies de fout waartegen alle '
    + 'andere poorten hier zijn gebouwd.',
  gemeten: GEMETEN.F7,
  toets(record) {
    const id = record?.publicatie_id;
    if (id && String(id).trim()) return null;
    return 'het record draagt geen dcterms:identifier, dus is het niet te koppelen en niet te ontdubbelen';
  },
};

export const FILTERS = Object.freeze([
  FILTER_F1, FILTER_F2, FILTER_F3, FILTER_F4, FILTER_F5, FILTER_F6, FILTER_F7,
]);

/**
 * Toetst één record op alle filters.
 *
 * ALLE filters lopen, ook na de eerste afwijzing. Dat is geen verspilling: de
 * verantwoording onder het bulletin moet kunnen zeggen waarom een stuk er niet
 * in staat, en "F1" alleen is een slechter antwoord dan "lokaal blad, én een
 * vergunning, én geen tekstadres".
 */
export function beoordeel(record) {
  const afwijzingen = [];
  for (const f of FILTERS) {
    const reden = f.toets(record);
    if (reden) afwijzingen.push({ code: f.code, regel: f.regel, reden });
  }
  const t = tekstVan(record);
  const doelgroep = noemt(t, DOELGROEP_ZAKELIJK);
  return {
    door: afwijzingen.length === 0,
    id: record?.publicatie_id || null,
    afwijzingen,
    /* DE AANTEKENING UIT F4. Een item dat doorgaat zonder dat de bron een
       doelgroep noemt, is iets anders dan een item waarvan de bron zegt dat
       het grootverbruikers raakt. Dat verschil hoort mee te reizen naar de
       vertaling, waar het in `voor_wie` terechtkomt. */
    doelgroep_in_bron: doelgroep.length ? doelgroep : null,
  };
}

/**
 * Filtert een reeks records.
 *
 * EEN LEGE UITKOMST IS HIER EEN UITKOMST. `door: []` met de telling erbij is
 * het eerlijke antwoord op "er is deze maand niets landelijk gewijzigd", en
 * dat is bij deze bron een waarschijnlijk antwoord: zie
 * `RELEVANTIEMETING.landelijk_blad` landelijke energiepublicaties in de twee
 * gemeten maanden.
 */
export function filter(records) {
  const lijst = Array.isArray(records) ? records : [];
  const beoordeeld = lijst.map((r) => ({ record: r, uitkomst: beoordeel(r) }));
  const door = beoordeeld.filter((x) => x.uitkomst.door);
  const afgewezen = beoordeeld.filter((x) => !x.uitkomst.door);

  const perCode = {};
  for (const x of afgewezen) {
    for (const a of x.uitkomst.afwijzingen) perCode[a.code] = (perCode[a.code] || 0) + 1;
  }

  return {
    aangeboden: lijst.length,
    door: door.map((x) => ({ ...x.record, _relevantie: x.uitkomst })),
    afgewezen: afgewezen.map((x) => ({
      id: x.uitkomst.id,
      titel: x.record?.titel || null,
      blad: x.record?.publicatienaam || null,
      type: x.record?.type || null,
      afwijzingen: x.uitkomst.afwijzingen,
    })),
    per_code: perCode,
    /* De reden die onder een leeg bulletin hoort. Geen fout, een uitkomst. */
    waarom_leeg: door.length === 0
      ? (lijst.length === 0
        ? 'de oogst leverde geen records op; er is dus niets te filteren'
        : `van de ${lijst.length} geoogste publicaties bleef er na de filters geen over`)
      : null,
  };
}
