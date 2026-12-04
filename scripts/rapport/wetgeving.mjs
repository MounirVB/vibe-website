/* ============================================================================
   WETGEVING EN VERPLICHTINGEN — WET-01
   ----------------------------------------------------------------------------
   Deze module beoordeelt per wettelijke verplichting uit
   `data/wetgeving/verplichtingen.json` of die een adres raakt, en geeft daar
   EEN VAN VIJF STATUSSEN bij:

     VASTGESTELD           alle toepassingscriteria zijn met GEMETEN gegevens
                           getoetst en voldaan, en er staat geen open punt meer
                           in het register
     MOGELIJK              sommige criteria voldaan, andere onbekend
     TOEKOMSTIG            de ingangsdatum ligt na de generatiedatum
     ONVOLDOENDE_GEGEVENS  de criteria zijn bekend, de gegevens ontbreken
     NIET_VAN_TOEPASSING   aantoonbaar niet van toepassing

   WAAROM DIT ZO STRENG IS. Dit is het enige blad in de rapportage waar een
   fout juridische gevolgen heeft. Een verzonnen drempel of een jaartal dat er
   net naast zit, is hier erger dan een leeg blad. Daarom:

     a. GEEN ENKELE UITKOMST WORDT VASTGESTELD OP EEN AANNAME. Een criterium
        telt alleen mee als het feit uit een bron komt met status GEMETEN en
        herkomst VASTGESTELD_FEIT. Een door de aanvrager ingevulde waarde kan
        tot MOGELIJK leiden, nooit tot VASTGESTELD.
     b. STAAT ER EEN OPEN PUNT IN `niet_vastgesteld`, DAN VALT VASTGESTELD AF.
        Het register noteert per verplichting welke wettelijke voorwaarden wij
        NIET in machineleesbare criteria hebben kunnen omzetten. Zolang daar
        iets staat, is de toepasselijkheid niet rond en zegt deze module
        MOGELIJK. Vandaag heeft elke verplichting in het register zo'n punt,
        dus komt er vandaag niets op VASTGESTELD. Dat is de juiste uitkomst,
        geen tekortkoming van de code.
     c. DE DATUMTOETS GAAT VOOR DE CRITERIA. Een verplichting die pas later
        ingaat, is TOEKOMSTIG — ook als elk criterium is voldaan.
     d. GEEN PRODUCTBELOFTE. `weigerComplianceClaim()` weigert expliciet te
        beweren dat een product van Vibe Energy naleving oplevert, en
        `scanVerbodenBeweringen()` vuurt op elke tekst die dat alsnog doet.

   AFBAKENING, EN DEZE KOP ZEI HIER IETS DAT NIET MEER KLOPTE. Er stond dat
   `modules.mjs` deze module niet aanroept en dat `wetgevingModule()` hieronder
   alvast de vorm levert. Gemeten: `modules.mjs:33` importeert
   `wetgevingModule` uit `module-wetgeving.mjs` en zet hem op regel 1151 onder
   de sleutel 'wetgeving' in MODULES. Het blad dat de klant leest, komt dus
   DAARUIT.

   DE `wetgevingModule()` ONDERAAN DIT BESTAND IS DE OUDE VORM. Hij draagt
   dezelfde naam en dezelfde sleutel als het echte blad, maar een andere vorm
   (eigen kpi, eigen voorbehoudstekst) en wordt door geen productiecode
   geïmporteerd; zijn enige aanroeper is `test/wetgeving.test.mjs`. Twee
   implementaties met één naam is de val waar deze repo al drie keer op is
   gestruikeld: de tweede erft geen verbetering en wordt de zwakste. Welke van
   de twee de engine werkelijk rendert, staat sinds deze ronde vastgepind in
   `test/module-wetgeving.test.mjs`.

   WAT ER NOG MOET GEBEUREN, en wat deze stroom niet mocht doen. De oude vorm
   hoort weg, en dat kan niet zonder de acht aanroepen in
   `test/wetgeving.test.mjs` mee te verhuizen — drie ervan (de kpi, de telling
   van één tabel per verplichting en de oplossingsblokken) bestaan in het echte
   blad niet en meten dus iets dat de klant nooit ziet. Dat bestand valt buiten
   het eigendom van deze stroom; de verwijdering staat als afhankelijkheid
   gemeld.

   SLUIT AAN OP `gebouwkenmerken` IN modules.mjs. Dat blad zegt over artikel
   3.87 Bbl: er geldt een minimumeis aan het energielabel voor kantoren, er
   zijn uitzonderingen, en of de eis op dit pand van toepassing is, is NIET
   vastgesteld. Deze module spreekt dat niet tegen — zij maakt het precies:
   welke vier criteria het zijn, welke daarvan wij kunnen meten (geen) en welke
   gegevens er nodig zijn.
   ========================================================================== */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STATUS, HERKOMST } from './bronnen.mjs';
import { MODULESTATUS } from './contracten.mjs';
import { OPLOSSINGEN } from './contracten.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..');
export const WETGEVINGSPAD = join(WORTEL, 'data', 'wetgeving', 'verplichtingen.json');

const NAAM = 'Wetgeving en verplichtingen';
const SLEUTEL = 'wetgeving';

/* ----------------------------------------------------------------- STATUSSEN */
export const VERPLICHTINGSTATUS = {
  VASTGESTELD: 'VASTGESTELD',
  MOGELIJK: 'MOGELIJK',
  TOEKOMSTIG: 'TOEKOMSTIG',
  ONVOLDOENDE_GEGEVENS: 'ONVOLDOENDE_GEGEVENS',
  NIET_VAN_TOEPASSING: 'NIET_VAN_TOEPASSING',
};

export const VERPLICHTINGSTATUSLABEL = {
  VASTGESTELD: 'Van toepassing',
  MOGELIJK: 'Mogelijk van toepassing',
  TOEKOMSTIG: 'Gaat later in',
  ONVOLDOENDE_GEGEVENS: 'Onvoldoende gegevens',
  NIET_VAN_TOEPASSING: 'Niet van toepassing',
};

/** De volgorde waarin verplichtingen op het blad verschijnen. */
export const STATUSVOLGORDE = [
  'VASTGESTELD', 'MOGELIJK', 'TOEKOMSTIG', 'ONVOLDOENDE_GEGEVENS', 'NIET_VAN_TOEPASSING',
];

/** De zes soorten die het register kent. Een zevende soort is een fout. */
export const SOORTEN = [
  'energiebesparing', 'energielabel', 'energie-audit', 'energiebeheer',
  'laadinfrastructuur', 'vastgoedverduurzaming',
];

/** De uitkomst van één criterium. */
export const CRITERIUMUITKOMST = {
  VOLDAAN: 'VOLDAAN',
  NIET_VOLDAAN: 'NIET_VOLDAAN',
  ONBEKEND: 'ONBEKEND',
};

/* --------------------------------------------------------- GEEN PRODUCTBELOFTE
   Zes patronen die in GEEN ENKELE uitkomst en in GEEN ENKEL registerveld mogen
   staan. Dit is geen smaakkwestie: zulke formuleringen maken van een
   informatieblad een juridische toezegging die Vibe Energy niet kan doen.

   De patronen zijn met opzet ook op onze EIGEN teksten van toepassing. Wie een
   voorbehoud schrijft met 'u voldoet' erin, krijgt de poort rood. */
export const VERBODEN_BEWERINGEN = [
  {
    /* Beide woordvolgordes, en met ruimte voor een tussengeschoven voornaamwoord:
       'voldoet aan de wet', 'voldoet u aan de wet', 'aan de wettelijke eis wordt
       voldaan'. De eerste versie van dit patroon ving alleen de kortste vorm, en
       de toets eronder liep daar meteen door. */
    code: 'W1',
    patroon: /(voldo\w*[^.]{0,25}\bde\s+wet(?!tekst)|aan\s+de\s+wet(?!tekst)\w*[^.]{0,25}voldo\w*)/i,
    waarom: 'Zo\'n uitspraak doet het bevoegd gezag, niet een leverancier en niet een rapportage.',
  },
  {
    code: 'W2',
    patroon: /certificeer|gecertificeerd|certificering/i,
    waarom: 'Vibe Energy geeft geen keurmerk af en stelt er geen vast.',
  },
  {
    code: 'W3',
    patroon: /\bcompliant\b|\bcompliance\b/i,
    waarom: 'Een leenwoord dat een toezegging suggereert. In dit document staat wat een regeling eist, niet dat eraan is tegemoetgekomen.',
  },
  {
    code: 'W4',
    patroon: /garande\w*[^.]{0,60}\b(naleving|wetgeving|verplichting|wet|regelgeving|label)\b/i,
    waarom: 'Een garantie op naleving is precies de belofte die een product niet kan doen.',
  },
  {
    code: 'W5',
    patroon: /(wettelijk|juridisch)\s+(goedgekeurd|in\s+orde|waterdicht|gedekt)/i,
    waarom: 'Suggereert een goedkeuring die niemand heeft gegeven.',
  },
  {
    code: 'W6',
    patroon: /\b(u|uw\s+[a-zA-Z]+)\s+voldoet\b/i,
    waarom: 'Een uitspraak over de lezer zelf. Deze module toetst de toepasselijkheid van een eis, niet de naleving ervan.',
  },
];

/**
 * Loopt elke string in een willekeurige structuur langs en geeft elke
 * verboden bewering terug, met het pad waar hij staat.
 *
 * Bedoeld voor de poort: draai dit over het register EN over elke uitkomst.
 */
export function scanVerbodenBeweringen(iets, pad = '') {
  const bevindingen = [];
  const bezoek = (waarde, waar) => {
    if (typeof waarde === 'string') {
      for (const b of VERBODEN_BEWERINGEN) {
        const m = waarde.match(b.patroon);
        if (m) bevindingen.push({ code: b.code, pad: waar, tekst: m[0], waarom: b.waarom });
      }
      return;
    }
    if (Array.isArray(waarde)) {
      waarde.forEach((x, i) => bezoek(x, `${waar}[${i}]`));
      return;
    }
    if (waarde && typeof waarde === 'object') {
      for (const [k, v] of Object.entries(waarde)) bezoek(v, waar ? `${waar}.${k}` : k);
    }
  };
  bezoek(iets, pad);
  return bevindingen;
}

/**
 * Weigert de bewering dat een product of dienst van Vibe Energy naleving
 * oplevert, en zegt waarom.
 *
 * Deze functie bestaat omdat de vraag in een verkoopgesprek gegarandeerd valt:
 * "als wij dit plaatsen, zijn wij dan in orde?" Het antwoord is nee, en dat
 * antwoord hoort in de code te staan en niet in de goede bedoelingen van wie
 * het blad schrijft. Zij geeft dus GEEN uitzondering en GEEN voorwaardelijke
 * ja — er is geen parameter waarmee je er een bevestiging uit krijgt.
 */
export function weigerComplianceClaim(vraag = null, { oplossing = null } = {}) {
  return {
    toegestaan: false,
    status: 'GEWEIGERD',
    vraag: vraag || null,
    oplossing: oplossing || null,
    antwoord:
      'Nee. Een product of dienst van Vibe Energy levert op zichzelf geen naleving van een ' +
      'wettelijke verplichting op, en deze rapportage beweert dat nergens.',
    waarom: [
      'Of een eis een gebouw of een onderneming raakt, hangt af van gegevens die wij niet ' +
      'allemaal hebben: het werkelijke energiegebruik, het geregistreerde energielabel, de ' +
      'gebruiksindeling, de monumentstatus, het aantal parkeervakken en de concernstructuur.',
      'De beoordeling of een eis is nagekomen, doet het bevoegd gezag: de gemeente, de ' +
      'omgevingsdienst of de uitvoerende dienst van het Rijk. Een leverancier kan die rol niet ' +
      'overnemen en een rapportage al helemaal niet.',
      'Een maatregel kan wel BIJDRAGEN aan een eis en kan die eis zelfs ruimschoots dekken. ' +
      'Dat is iets anders dan een toezegging, en dit document houdt die twee gescheiden.',
    ],
    wat_wel:
      'Wat deze module levert, is per verplichting: welke criteria er zijn, welke daarvan met ' +
      'gemeten gegevens zijn getoetst, met welke waarde en uit welke bron, en welke gegevens ' +
      'er nog nodig zijn voordat de toepasselijkheid vaststaat.',
  };
}

/** De tekst die onder elke oplossingverwijzing op het blad hoort. */
export const GEEN_PRODUCTBELOFTE =
  'De hieronder genoemde oplossingen hebben met deze verplichting te maken; zij zijn er geen ' +
  'antwoord op. Of een eis een gebouw raakt en of eraan is tegemoetgekomen, beoordeelt het ' +
  'bevoegd gezag aan de hand van gegevens die in deze rapportage deels ontbreken.';

/* ------------------------------------------------------------------ REGISTER */

const geldigeOplossing = new Set(OPLOSSINGEN.map((o) => o.sleutel));

/**
 * Leest en valideert het verplichtingenregister.
 *
 * De validatie gebeurt bij het LADEN, net als bij het prijsregister: wie een
 * verplichting toevoegt zonder bron-URL of met een onbekende oplossingsleutel,
 * moet dat onmiddellijk horen en niet pas wanneer een klantrapport van de
 * persen komt.
 */
export function laadVerplichtingen(pad = WETGEVINGSPAD) {
  let ruw;
  try {
    ruw = readFileSync(pad, 'utf8');
  } catch (e) {
    throw new Error(`het verplichtingenregister is niet te lezen op ${pad}: ${e.message}`);
  }
  let reg;
  try {
    reg = JSON.parse(ruw);
  } catch (e) {
    throw new Error(`het verplichtingenregister op ${pad} is geen geldige JSON: ${e.message}`);
  }
  return valideerVerplichtingenregister(reg, pad);
}

const DATUM = /^\d{4}-\d{2}-\d{2}$/;

/** Gooit bij de eerste fout, met het pad naar het veld erbij. */
export function valideerVerplichtingenregister(reg, waar = 'het verplichtingenregister') {
  const fout = (m) => { throw new Error(`${waar}: ${m}`); };

  if (!reg || typeof reg !== 'object' || Array.isArray(reg)) fout('is geen object');
  if (!reg.versie) fout('mist een versie');
  if (!DATUM.test(String(reg.opgesteld || ''))) fout('mist een datum in `opgesteld` (JJJJ-MM-DD)');
  if (!reg.criteriavocabulaire || typeof reg.criteriavocabulaire !== 'object') {
    fout('mist `criteriavocabulaire`');
  }
  for (const [sleutel, def] of Object.entries(reg.criteriavocabulaire)) {
    if (!def?.feit) fout(`criterium '${sleutel}' mist het veld \`feit\``);
    if (!VERGELIJKINGEN[def.vergelijking]) {
      fout(`criterium '${sleutel}' heeft onbekende vergelijking '${def.vergelijking}'`);
    }
  }
  if (!Array.isArray(reg.verplichtingen) || !reg.verplichtingen.length) {
    fout('mist `verplichtingen` of de lijst is leeg');
  }

  const gezien = new Set();
  for (const v of reg.verplichtingen) {
    const bij = `verplichting '${v?.sleutel || '(zonder sleutel)'}'`;
    if (!v?.sleutel) fout('een verplichting zonder sleutel');
    if (gezien.has(v.sleutel)) fout(`${bij} komt twee keer voor`);
    gezien.add(v.sleutel);
    if (!v.naam) fout(`${bij} mist een naam`);
    if (!v.korte_omschrijving) fout(`${bij} mist een korte_omschrijving`);
    if (!SOORTEN.includes(v.soort)) fout(`${bij} heeft onbekende soort '${v.soort}'`);

    const g = v.grondslag;
    if (!g || typeof g !== 'object') fout(`${bij} mist een grondslag`);
    if (!g.regeling) fout(`${bij}: de grondslag mist de regeling`);
    if (!g.artikel) fout(`${bij}: de grondslag mist het artikel`);
    if (!/^https:\/\//.test(String(g.url || ''))) {
      fout(`${bij}: de grondslag mist een https-URL — een verplichting zonder vindplaats hoort hier niet`);
    }
    if (!DATUM.test(String(g.opgehaald || ''))) {
      fout(`${bij}: de grondslag mist een ophaaldatum (JJJJ-MM-DD)`);
    }
    if (!Number.isInteger(g.http_status)) {
      fout(`${bij}: de grondslag mist een gemeten http_status`);
    }

    if (!v.toepassingscriteria || typeof v.toepassingscriteria !== 'object') {
      fout(`${bij} mist \`toepassingscriteria\` (een leeg object mag, een ontbrekend veld niet)`);
    }
    for (const sleutel of Object.keys(v.toepassingscriteria)) {
      if (!reg.criteriavocabulaire[sleutel]) {
        fout(`${bij} gebruikt criterium '${sleutel}' dat niet in het criteriavocabulaire staat`);
      }
    }
    if (!Array.isArray(v.niet_vastgesteld)) fout(`${bij} mist \`niet_vastgesteld\` als lijst`);
    if (v.ingangsdatum !== null && !DATUM.test(String(v.ingangsdatum))) {
      fout(`${bij}: ingangsdatum is geen datum en geen null`);
    }
    if (v.einddatum !== null && !DATUM.test(String(v.einddatum))) {
      fout(`${bij}: einddatum is geen datum en geen null`);
    }
    if (!Array.isArray(v.relevante_oplossingen)) fout(`${bij} mist \`relevante_oplossingen\``);
    for (const s of v.relevante_oplossingen) {
      if (!geldigeOplossing.has(s)) {
        fout(`${bij} verwijst naar oplossing '${s}' die niet in OPLOSSINGEN staat`);
      }
    }
    if (!Array.isArray(v.benodigde_gegevens) || !v.benodigde_gegevens.length) {
      fout(`${bij} mist \`benodigde_gegevens\``);
    }
    const of = v.criteria_logica?.of;
    if (of !== undefined) {
      if (!Array.isArray(of)) fout(`${bij}: criteria_logica.of is geen lijst`);
      for (const groep of of) {
        if (!Array.isArray(groep)) fout(`${bij}: criteria_logica.of bevat een groep die geen lijst is`);
        for (const s of groep) {
          if (!(s in v.toepassingscriteria)) {
            fout(`${bij}: criteria_logica.of noemt '${s}', maar dat criterium staat niet in toepassingscriteria`);
          }
        }
      }
    }
  }

  const beweringen = scanVerbodenBeweringen(reg, 'register');
  if (beweringen.length) {
    fout(`bevat een verboden bewering: ${beweringen[0].code} op ${beweringen[0].pad} ("${beweringen[0].tekst}")`);
  }
  return reg;
}

/* -------------------------------------------------------------------- FEITEN
   De brug tussen de feiten van de rapportengine en het criteriavocabulaire van
   het register. Elke feitlezer geeft dezelfde vorm terug en zegt eerlijk dat
   hij niets heeft als er niets is.

   WAT HIER NIET STAAT, IS GEEN GEBREK MAAR HET ONTWERP. Het jaarverbruik, de
   aansluitwaarde en de meterstand staan in VERBODEN_AANVRAAGVELDEN: de
   aanvraagpagina vraagt ze niet, want de belofte is dat de lezer iets krijgt
   voordat hij iets aanlevert. Gevolg: elke drempel op energiegebruik blijft
   ONBEKEND, en dat is precies wat het blad moet zeggen. */

function onbekend(waarom) {
  return { waarde: null, gemeten: false, waarom, bron: null, bron_url: null, opgehaald: null, herkomst: null };
}

function gemetenUit(waarde, bron) {
  return {
    waarde,
    gemeten: bron?.status === STATUS.GEMETEN && (bron?.herkomst || HERKOMST.VASTGESTELD_FEIT) === HERKOMST.VASTGESTELD_FEIT,
    waarom: null,
    bron: bron?.bron || null,
    bron_url: bron?.bron_url || null,
    opgehaald: bron?.opgehaald || null,
    herkomst: bron?.herkomst || HERKOMST.VASTGESTELD_FEIT,
  };
}

/** Splitst een BAG-gebruiksdoel in losse termen. De BAG levert er soms meer. */
function doelen(ruw) {
  return String(ruw || '')
    .split(/[,;/]|\sen\s/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export const FEITLEZERS = {
  /* HET GEBRUIKSDOEL KOMT UIT DE BAG, NIET UIT HET AANVRAAGFORMULIER. Wie
     'bedrijfspand' aanvinkt voor een pand met kantoorfunctie, heeft juist daar
     een vraag te pakken — dezelfde keuze als in `gebouwkenmerken`. Het
     aangevinkte vastgoedtype kan daarom tot MOGELIJK leiden, nooit tot
     VASTGESTELD, en de uitkomst draagt dat ook zichtbaar. */
  gebruiksdoel_bag(feiten, ctx) {
    const p = feiten?.pand;
    const v = feiten?.verblijfsobject;
    if (p?.status === STATUS.GEMETEN && p.waarde?.gebruiksdoel) return gemetenUit(p.waarde.gebruiksdoel, p);
    if (v?.status === STATUS.GEMETEN && v.waarde?.gebruiksdoel) return gemetenUit(v.waarde.gebruiksdoel, v);
    if (ctx?.vastgoedtype === 'kantoorpand') {
      return {
        ...onbekend(
          'de BAG heeft voor dit adres geen gebruiksdoel geleverd. De aanvrager koos het type ' +
          'kantoorpand; dat is een opgave en geen meting, en daarmee toetsen wij geen ' +
          'wettelijke eis.'),
        aangeleverd: 'kantoorpand',
      };
    }
    return onbekend('de BAG heeft voor dit adres geen gebruiksdoel geleverd');
  },

  /* DE OPPERVLAKTE VAN EEN GEBOUW IS NIET DIE VAN EEN VERBLIJFSOBJECT. Bij
     meer dan één verblijfsobject in het pand is de gebruiksoppervlakte van het
     GEBOUW uit de BAG niet af te leiden; dan blijft dit onbekend. Dat is
     dezelfde toerekeningsregel als bij het dak. */
  gebruiksoppervlakte_m2(feiten) {
    const p = feiten?.pand;
    const v = feiten?.verblijfsobject;
    const aantal = p?.status === STATUS.GEMETEN ? p.waarde?.aantal_verblijfsobjecten : null;
    if (v?.status === STATUS.GEMETEN && v.waarde?.oppervlakte_m2 != null && aantal === 1) {
      return gemetenUit(v.waarde.oppervlakte_m2, v);
    }
    if (v?.status === STATUS.GEMETEN && v.waarde?.oppervlakte_m2 != null) {
      return onbekend(
        `de BAG geeft ${v.waarde.oppervlakte_m2} m² voor dit verblijfsobject, maar het pand telt ` +
        `${aantal ?? 'meer dan één'} verblijfsobjecten. De gebruiksoppervlakte van het GEBOUW ` +
        'volgt daar niet uit.');
    }
    return onbekend('de BAG heeft voor dit adres geen oppervlakte geleverd');
  },

  bouwjaar(feiten) {
    const p = feiten?.pand;
    if (p?.status === STATUS.GEMETEN && p.waarde?.bouwjaar != null) return gemetenUit(p.waarde.bouwjaar, p);
    return onbekend('de BAG heeft voor dit adres geen bouwjaar geleverd');
  },

  /* DE REST HEEFT GEEN BRON, EN DAT STAAT HIER MET REDEN. Een lege lezer die
     stilletjes null teruggeeft, maakt van een ontbrekende bron een onzichtbaar
     gat. Deze lezers zeggen WAAROM zij niets hebben, en die reden komt in de
     uitkomst terecht. */
  jaarverbruik_elektriciteit_kwh: () => onbekend(
    'het jaarverbruik wordt in de aanvraag niet gevraagd — het staat in VERBODEN_AANVRAAGVELDEN. ' +
    'U vindt het op uw jaarnota of in het klantportaal van uw leverancier.'),
  jaarverbruik_aardgasequivalent_m3: () => onbekend(
    'het gasverbruik wordt in de aanvraag niet gevraagd. U vindt het op uw jaarnota.'),
  energiegebruik_onderneming_tj: () => onbekend(
    'het energiegebruik van de onderneming op concernniveau is geen gebouwgegeven en komt uit ' +
    'geen enkel register dat wij lezen.'),
  gebruiksoppervlakte_kantoorfuncties_m2: () => onbekend(
    'de BAG kent het begrip gebruiksoppervlakte aan kantoorfuncties niet. Dit volgt uit de ' +
    'gebruiksindeling van het gebouw, niet uit een registratie.'),
  aandeel_kantoorfuncties_pct: () => onbekend(
    'het aandeel kantoorfuncties in de totale gebruiksoppervlakte komt uit geen register.'),
  monument: () => onbekend(
    'de monumentstatus is in fase 1 niet opgehaald. Gemeentelijke en provinciale aanwijzingen ' +
    'staan niet in één landelijk register dat wij lezen.'),
  aantal_parkeervakken: () => onbekend(
    'het aantal parkeervakken bij dit gebouw is niet gemeten. Er is in fase 1 geen bron voor ' +
    'parkeercapaciteit per bouwwerkperceel.'),
  aantal_werknemers: () => onbekend(
    'het aantal werknemers is geen gebouwgegeven en wordt in de aanvraag niet gevraagd.'),
  fte: () => onbekend('het aantal fte op concernniveau wordt in de aanvraag niet gevraagd.'),
  jaaromzet_eur: () => onbekend('de jaaromzet wordt in de aanvraag niet gevraagd.'),
  balanstotaal_eur: () => onbekend('het balanstotaal wordt in de aanvraag niet gevraagd.'),
  gebeurtenis: () => onbekend(
    'of er verkoop, verhuur, oplevering, nieuwbouw of een ingrijpende renovatie aan de orde is, ' +
    'weet alleen u. Het is geen gebouwkenmerk en staat in geen register.'),
  mobiliteitsvoorziening_beschikbaar: () => onbekend(
    'of de organisatie een mobiliteitsvoorziening beschikbaar stelt, wordt in de aanvraag niet ' +
    'gevraagd.'),
};

/**
 * Leest één feit. Een feit waarvoor geen lezer bestaat, is ONBEKEND met die
 * reden erbij — nooit een stille null en nooit een aanname.
 */
export function leesFeit(feitsleutel, feiten, ctx = {}) {
  const lezer = FEITLEZERS[feitsleutel];
  if (!lezer) {
    return onbekend(
      `er is geen feitlezer voor '${feitsleutel}'. Zolang die ontbreekt, toetsen wij dit ` +
      'criterium niet in plaats van het te veronderstellen.');
  }
  return lezer(feiten, ctx);
}

/* ------------------------------------------------------------- VERGELIJKINGEN
   Elke vergelijking werkt UITSLUITEND op een gemeten waarde. Is de waarde niet
   gemeten, dan komt de uitkomst niet aan een vergelijking toe: ONBEKEND. */
export const VERGELIJKINGEN = {
  minimaal: (waarde, eis) => Number(waarde) >= Number(eis),
  maximaal: (waarde, eis) => Number(waarde) <= Number(eis),
  voor: (waarde, eis) => Number(waarde) < Number(eis),
  gelijk: (waarde, eis) => waarde === eis,
  een_van: (waarde, eis) => {
    const lijst = (Array.isArray(eis) ? eis : [eis]).map((x) => String(x).toLowerCase());
    return doelen(waarde).some((d) => lijst.includes(d));
  },
  geen_van: (waarde, eis) => {
    const lijst = (Array.isArray(eis) ? eis : [eis]).map((x) => String(x).toLowerCase());
    return !doelen(waarde).some((d) => lijst.includes(d));
  },
};

export const VERGELIJKINGSTEKST = {
  minimaal: (eis) => `ten minste ${eis}`,
  maximaal: (eis) => `ten hoogste ${eis}`,
  voor: (eis) => `voor ${eis}`,
  gelijk: (eis) => `gelijk aan ${JSON.stringify(eis)}`,
  een_van: (eis) => `een van: ${[].concat(eis).join(', ')}`,
  geen_van: (eis) => `geen van: ${[].concat(eis).join(', ')}`,
};

function toetsEenCriterium(sleutel, eis, def, verplichting, feiten, ctx) {
  const feit = leesFeit(def.feit, feiten, ctx);
  const regel = {
    criterium: sleutel,
    feit: def.feit,
    vergelijking: def.vergelijking,
    eis,
    eis_tekst: (VERGELIJKINGSTEKST[def.vergelijking] || ((x) => String(x)))(eis),
    waarde: feit.waarde,
    gemeten: Boolean(feit.gemeten),
    bron: feit.bron,
    bron_url: feit.bron_url,
    opgehaald: feit.opgehaald,
    herkomst: feit.herkomst,
    toelichting: verplichting.criteria_toelichting?.[sleutel] || def.omschrijving || null,
    uitkomst: CRITERIUMUITKOMST.ONBEKEND,
    waarom: feit.waarom,
  };
  if (!feit.gemeten || feit.waarde === null || feit.waarde === undefined) {
    /* GEEN GEMETEN WAARDE, GEEN VERGELIJKING. Ook niet wanneer de waarde er
       wel is maar uit de aanvraag komt: die mag een eis niet afvinken. */
    regel.waarom = feit.waarom
      || 'er is wel een waarde, maar die is niet gemeten en telt daarom niet mee voor een eis';
    return regel;
  }
  const vgl = VERGELIJKINGEN[def.vergelijking];
  if (!vgl) {
    regel.waarom = `onbekende vergelijking '${def.vergelijking}'`;
    return regel;
  }
  regel.uitkomst = vgl(feit.waarde, eis) ? CRITERIUMUITKOMST.VOLDAAN : CRITERIUMUITKOMST.NIET_VOLDAAN;
  regel.waarom = null;
  return regel;
}

/* ---------------------------------------------------------------- UITSPRAAK */

/** Vouwt de criteria samen volgens `criteria_logica.of`. */
function weegCriteria(getoetst, logica) {
  const per = new Map(getoetst.map((g) => [g.criterium, g]));
  const groepen = (logica?.of || []).filter((g) => Array.isArray(g) && g.length);
  const inGroep = new Set(groepen.flat());
  const verplicht = getoetst.filter((g) => !inGroep.has(g.criterium));

  if (verplicht.some((g) => g.uitkomst === CRITERIUMUITKOMST.NIET_VOLDAAN)) {
    return { uitspraak: 'NIET', dragers: verplicht.filter((g) => g.uitkomst === CRITERIUMUITKOMST.NIET_VOLDAAN) };
  }

  let groepsuitkomst = null;
  if (groepen.length) {
    const beoordeeld = groepen.map((groep) => {
      const leden = groep.map((s) => per.get(s)).filter(Boolean);
      if (!leden.length) return CRITERIUMUITKOMST.ONBEKEND;
      if (leden.every((l) => l.uitkomst === CRITERIUMUITKOMST.VOLDAAN)) return CRITERIUMUITKOMST.VOLDAAN;
      if (leden.some((l) => l.uitkomst === CRITERIUMUITKOMST.NIET_VOLDAAN)) return CRITERIUMUITKOMST.NIET_VOLDAAN;
      return CRITERIUMUITKOMST.ONBEKEND;
    });
    if (beoordeeld.includes(CRITERIUMUITKOMST.VOLDAAN)) groepsuitkomst = CRITERIUMUITKOMST.VOLDAAN;
    else if (beoordeeld.every((b) => b === CRITERIUMUITKOMST.NIET_VOLDAAN)) groepsuitkomst = CRITERIUMUITKOMST.NIET_VOLDAAN;
    else groepsuitkomst = CRITERIUMUITKOMST.ONBEKEND;

    if (groepsuitkomst === CRITERIUMUITKOMST.NIET_VOLDAAN) {
      return { uitspraak: 'NIET', dragers: getoetst.filter((g) => inGroep.has(g.criterium) && g.uitkomst === CRITERIUMUITKOMST.NIET_VOLDAAN) };
    }
  }

  const stemmen = [
    ...verplicht.map((g) => g.uitkomst),
    ...(groepsuitkomst ? [groepsuitkomst] : []),
  ];
  if (!stemmen.length) return { uitspraak: 'GEEN_CRITERIA', dragers: [] };
  if (stemmen.every((u) => u === CRITERIUMUITKOMST.VOLDAAN)) return { uitspraak: 'ALLES', dragers: getoetst };
  if (stemmen.some((u) => u === CRITERIUMUITKOMST.VOLDAAN)) return { uitspraak: 'DEELS', dragers: getoetst };
  return { uitspraak: 'NIETS', dragers: getoetst };
}

function vandaag() {
  return new Date().toISOString().slice(0, 10);
}

/* ==========================================================================
   DE HOUDBAARHEID VAN DE METING — §20 regel 653 en 669
   --------------------------------------------------------------------------
   §20 eist actualiteitscontrole en verbiedt verouderde deadlines als actueel
   te presenteren. Er was er geen. `integratiebeheer.mjs` zet dit register op
   GEEN_KLOK, er hangt geen schedulertaak aan, en de validatie keek uitsluitend
   naar de VORM van de datum: `2026-11-30` werd goedgekeurd op het feit dat het
   een datum is, niet op het feit dat hij nog iets betekent.

   WAT HIER WEL EN NIET GEBEURT. Deze functie VERGELIJKT `reg.opgesteld` met de
   generatiedatum en geeft een stand terug. Zij gooit niet en zij houdt het blad
   niet tegen: een register van vijf maanden oud is nog altijd beter dan geen
   register, en een uitzondering zou de hele rapportage laten omvallen op een
   dag die niemand heeft gekozen. De PLICHT die eruit volgt, ligt bij de lezende
   laag: zeg hoe oud de meting is. `module-wetgeving.mjs` en de
   wetgevingsmonitor doen dat.

   DE TWEEDE HELFT STAAT ELDERS. `scripts/authority/hercontrole-wetgeving.mjs`
   vraagt bij de BWB-zoekdienst of er sinds onze meting een nieuwere toestand
   is vastgesteld. Dat vraagt een netwerkverzoek; deze functie niet, en daarom
   draagt elke rapportage haar wel.

   DE TWEE GRENZEN ZIJN EEN KEUZE, EN DAT HOORT ERBIJ TE STAAN. Zij volgen niet
   uit de wet; de wet kent geen houdbaarheidsdatum voor ONZE meting. Wat wel
   gemeten is: de twee regelingen in dit register kregen in 2026 een nieuwe
   toestand op 2026-09-24 (Bbl) en 2026-11-20 (Bal) — 57 dagen ertussen. Een
   horizon van 90 dagen ligt dus ruim boven dat gemeten wijzigingsritme, en 180
   dagen is ruim het dubbele. Wie de grenzen wil verleggen, verlegt ze hier en
   nergens anders. */
export const HOUDBAARHEID = Object.freeze({
  waarschuwing_dagen: 90,
  verlopen_dagen: 180,
  grond:
    'Gekozen horizon, geen wettelijke termijn. Gemeten wijzigingsritme van de twee regelingen in '
    + 'dit register in 2026: 57 dagen tussen twee nieuwe toestanden.',
});

export const ACTUALITEIT = Object.freeze({
  ACTUEEL: 'ACTUEEL',
  VEROUDEREND: 'VEROUDEREND',
  VEROUDERD: 'VEROUDERD',
  NIET_VASTGESTELD: 'NIET_VASTGESTELD',
});

export const ACTUALITEITLABEL = Object.freeze({
  ACTUEEL: 'De meting is actueel',
  VEROUDEREND: 'De meting wordt oud',
  VEROUDERD: 'De meting is verouderd',
  NIET_VASTGESTELD: 'De ouderdom van de meting is niet vast te stellen',
});

/** Hele dagen tussen twee JJJJ-MM-DD-datums, of null als er iets niet klopt. */
export function dagenTussen(vanaf, tot) {
  if (!DATUM.test(String(vanaf || '')) || !DATUM.test(String(tot || ''))) return null;
  const a = Date.parse(`${vanaf}T00:00:00Z`);
  const b = Date.parse(`${tot}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}

/**
 * Hoe oud de meting van het register is op een peildatum.
 *
 * ONDERSCHEIDT VIER DINGEN EN NIET TWEE. Een register zonder bruikbare
 * `opgesteld` is NIET_VASTGESTELD en niet "actueel"; een datum in de TOEKOMST
 * is dat ook, want dan is er iets mis met de klok of met het register en niet
 * met de houdbaarheid. Dat verschil is precies waar een `|| 0` of een
 * `dagen > 90` het fout doet.
 *
 * @param {object} reg        het verplichtingenregister
 * @param {string} peildatum  JJJJ-MM-DD
 */
export function actualiteitVan(reg, peildatum = vandaag(), grenzen = HOUDBAARHEID) {
  const opgesteld = reg?.opgesteld || null;
  const dagen = dagenTussen(opgesteld, peildatum);
  if (dagen === null) {
    return {
      stand: ACTUALITEIT.NIET_VASTGESTELD,
      label: ACTUALITEITLABEL.NIET_VASTGESTELD,
      opgesteld, peildatum, dagen_oud: null, grenzen,
      waarom: opgesteld
        ? `het register draagt '${opgesteld}' in \`opgesteld\`, en dat is geen datum in de vorm JJJJ-MM-DD.`
        : 'het register draagt geen `opgesteld`, dus de ouderdom van de meting is niet te berekenen.',
    };
  }
  if (dagen < 0) {
    return {
      stand: ACTUALITEIT.NIET_VASTGESTELD,
      label: ACTUALITEITLABEL.NIET_VASTGESTELD,
      opgesteld, peildatum, dagen_oud: dagen, grenzen,
      waarom:
        `de meetdatum ${opgesteld} ligt NA de peildatum ${peildatum}. Dat is geen jonge meting maar `
        + 'een tegenstrijdigheid tussen de klok en het register.',
    };
  }
  if (dagen >= grenzen.verlopen_dagen) {
    return {
      stand: ACTUALITEIT.VEROUDERD,
      label: ACTUALITEITLABEL.VEROUDERD,
      opgesteld, peildatum, dagen_oud: dagen, grenzen,
      waarom:
        `de wetteksten in dit register zijn ${dagen} dagen geleden opgehaald (${opgesteld}), en dat is `
        + `meer dan de gekozen grens van ${grenzen.verlopen_dagen} dagen. Een datum of drempel hieronder `
        + 'kan sindsdien zijn gewijzigd; lees dit blad als een wegwijzer naar de bron en niet als de '
        + 'stand van vandaag.',
    };
  }
  if (dagen >= grenzen.waarschuwing_dagen) {
    return {
      stand: ACTUALITEIT.VEROUDEREND,
      label: ACTUALITEITLABEL.VEROUDEREND,
      opgesteld, peildatum, dagen_oud: dagen, grenzen,
      waarom:
        `de wetteksten in dit register zijn ${dagen} dagen geleden opgehaald (${opgesteld}). Dat is `
        + `binnen de gekozen grens van ${grenzen.verlopen_dagen} dagen, maar boven de `
        + `${grenzen.waarschuwing_dagen} dagen waarna wij de ouderdom erbij zetten.`,
    };
  }
  return {
    stand: ACTUALITEIT.ACTUEEL,
    label: ACTUALITEITLABEL.ACTUEEL,
    opgesteld, peildatum, dagen_oud: dagen, grenzen,
    waarom: `de wetteksten zijn ${dagen} dagen geleden opgehaald (${opgesteld}).`,
  };
}

function kiesGeneratiedatum(feiten, ctx) {
  const d = ctx?.generatiedatum || feiten?._generatiedatum || null;
  return DATUM.test(String(d || '')) ? String(d) : vandaag();
}

/**
 * Beoordeelt elke verplichting uit het register tegen de feiten.
 *
 * @param {object} feiten   het feitenobject van de rapportengine
 * @param {object} [ctx]    { vastgoedtype, rol, entiteit, generatiedatum }
 * @param {object} [opties] { register } om een eigen register door te geven
 * @returns {{generatiedatum: string, versie: string, uitkomsten: object[], aantallen: object}}
 */
export function beoordeelVerplichtingen(feiten, ctx = {}, opties = {}) {
  const reg = opties.register || laadVerplichtingen(opties.pad);
  const generatiedatum = kiesGeneratiedatum(feiten, ctx);
  const vocab = reg.criteriavocabulaire;

  const uitkomsten = reg.verplichtingen.map((v) => {
    const getoetst = Object.entries(v.toepassingscriteria || {}).map(([sleutel, eis]) =>
      toetsEenCriterium(sleutel, eis, vocab[sleutel], v, feiten, ctx));
    const nogNodig = [...(v.benodigde_gegevens || [])];
    const open = getoetst
      .filter((g) => g.uitkomst === CRITERIUMUITKOMST.ONBEKEND)
      .map((g) => ({ criterium: g.criterium, waarom: g.waarom }));

    const basis = {
      sleutel: v.sleutel,
      naam: v.naam,
      soort: v.soort,
      korte_omschrijving: v.korte_omschrijving,
      grondslag: v.grondslag,
      aanvullende_bronnen: v.aanvullende_bronnen || [],
      ingangsdatum: v.ingangsdatum ?? null,
      ingangsdatum_grondslag: v.ingangsdatum_grondslag || null,
      einddatum: v.einddatum ?? null,
      termijn: v.termijn || null,
      eerstvolgende_datum: v.eerstvolgende_datum || null,
      gevolg_bij_niet_voldoen: v.gevolg_bij_niet_voldoen ?? null,
      gevolg_niet_gemeten: v.gevolg_niet_gemeten || null,
      relevante_oplossingen: [...(v.relevante_oplossingen || [])],
      niet_vastgesteld: [...(v.niet_vastgesteld || [])],
      getoetst,
      open_criteria: open,
      nog_nodig: nogNodig,
      generatiedatum,
      geen_productbelofte: GEEN_PRODUCTBELOFTE,
    };

    /* 1. GEEN INGANGSDATUM, GEEN UITSPRAAK OVER DE TIJD. Een regeling waarvan
          wij de ingangsdatum niet hebben gemeten, mag niet als geldend én niet
          als toekomstig worden gepresenteerd. */
    if (!basis.ingangsdatum) {
      return {
        ...basis,
        status: VERPLICHTINGSTATUS.ONVOLDOENDE_GEGEVENS,
        waarom:
          'De ingangsdatum van deze verplichting is niet vastgesteld. Zolang die ontbreekt, ' +
          'zeggen wij niet dat zij geldt en ook niet dat zij nog moet ingaan.',
      };
    }

    /* 2. VERVALLEN. */
    if (basis.einddatum && basis.einddatum < generatiedatum) {
      return {
        ...basis,
        status: VERPLICHTINGSTATUS.NIET_VAN_TOEPASSING,
        waarom: `Deze verplichting is vervallen op ${basis.einddatum}, voor de datum van dit document (${generatiedatum}).`,
      };
    }

    /* 3. DE DATUMTOETS GAAT VOOR DE CRITERIA. Ook met alle criteria voldaan is
          een verplichting die later ingaat TOEKOMSTIG en niet VASTGESTELD. */
    if (basis.ingangsdatum > generatiedatum) {
      return {
        ...basis,
        status: VERPLICHTINGSTATUS.TOEKOMSTIG,
        waarom:
          `Deze verplichting gaat in op ${basis.ingangsdatum} en dat is na de datum van dit ` +
          `document (${generatiedatum}). Wat hieronder over de criteria staat, is daarom een ` +
          'vooruitblik en geen uitspraak over vandaag.',
      };
    }

    const { uitspraak, dragers } = weegCriteria(getoetst, v.criteria_logica);

    if (uitspraak === 'NIET') {
      const uitleg = dragers
        .map((g) => `${g.criterium}: gemeten ${JSON.stringify(g.waarde)}, vereist ${g.eis_tekst}`)
        .join('; ');
      return {
        ...basis,
        status: VERPLICHTINGSTATUS.NIET_VAN_TOEPASSING,
        waarom: `Aantoonbaar niet van toepassing op grond van gemeten gegevens — ${uitleg}.`,
      };
    }

    if (uitspraak === 'GEEN_CRITERIA') {
      return {
        ...basis,
        status: VERPLICHTINGSTATUS.ONVOLDOENDE_GEGEVENS,
        waarom:
          'Voor deze verplichting staan in het register geen machineleesbare ' +
          'toepassingscriteria. Zonder criteria toetsen wij niets; een uitspraak zou een ' +
          'aanname zijn.',
      };
    }

    if (uitspraak === 'NIETS') {
      return {
        ...basis,
        status: VERPLICHTINGSTATUS.ONVOLDOENDE_GEGEVENS,
        waarom:
          'De criteria van deze verplichting zijn bekend, maar wij hebben geen van de ' +
          'benodigde gegevens gemeten. Wat er nodig is, staat hieronder.',
      };
    }

    if (uitspraak === 'DEELS') {
      return {
        ...basis,
        status: VERPLICHTINGSTATUS.MOGELIJK,
        waarom:
          'Een deel van de criteria is met gemeten gegevens voldaan, een ander deel is ' +
          'onbekend. Daarmee staat de toepasselijkheid niet vast.',
      };
    }

    /* 4. ALLES VOLDAAN — en dan nog twee grendels.

          a. Elk dragend criterium moet een GEMETEN herkomst hebben. Dat volgt
             al uit de vergelijking, maar deze controle staat er een tweede keer
             omdat een latere feitlezer die `gemeten` verkeerd zet, anders
             ongemerkt een VASTGESTELD oplevert.
          b. Staat er een open punt in `niet_vastgesteld`, dan is de
             toepasselijkheid niet rond. Dat zijn de wettelijke voorwaarden die
             wij NIET in criteria hebben kunnen omzetten; wie die wegdenkt,
             beweert meer dan hij heeft gemeten. */
    const nietGemeten = getoetst.filter((g) =>
      g.uitkomst === CRITERIUMUITKOMST.VOLDAAN
      && (!g.gemeten || g.herkomst !== HERKOMST.VASTGESTELD_FEIT || !g.bron));
    if (nietGemeten.length) {
      return {
        ...basis,
        status: VERPLICHTINGSTATUS.MOGELIJK,
        waarom:
          'Alle criteria zijn voldaan, maar niet elk criterium is op een gemeten feit met een ' +
          `bron getoetst (${nietGemeten.map((g) => g.criterium).join(', ')}). Daarmee blijft het ` +
          'bij mogelijk van toepassing.',
      };
    }
    if (basis.niet_vastgesteld.length) {
      return {
        ...basis,
        status: VERPLICHTINGSTATUS.MOGELIJK,
        waarom:
          'Alle criteria die wij machineleesbaar hebben, zijn met gemeten gegevens voldaan. ' +
          `Er staan nog ${basis.niet_vastgesteld.length} punten open die wij niet in criteria ` +
          'hebben kunnen omzetten — onder andere wettelijke uitzonderingen. Zolang die open ' +
          'staan, is de toepasselijkheid niet rond.',
      };
    }

    return {
      ...basis,
      status: VERPLICHTINGSTATUS.VASTGESTELD,
      waarom:
        'Alle toepassingscriteria zijn met gemeten gegevens getoetst en voldaan, en er staat ' +
        'geen open punt meer in het register. Dit zegt dat de eis dit object raakt — niet of ' +
        'eraan is tegemoetgekomen; dat beoordeelt het bevoegd gezag.',
    };
  });

  const aantallen = {};
  for (const s of STATUSVOLGORDE) aantallen[s] = uitkomsten.filter((u) => u.status === s).length;

  return {
    generatiedatum,
    versie: reg.versie,
    uitkomsten,
    aantallen,
    /* DE ACTUALITEIT REIST MEE MET DE BEOORDELING. Zou de lezende laag hem
       zelf moeten ophalen, dan is "vergeten" de standaardtoestand — en dat was
       precies de situatie: niemand vergeleek `opgesteld` met de
       generatiedatum. */
    actualiteit: actualiteitVan(reg, generatiedatum),
  };
}

/* ------------------------------------------------------------------- MODULE */

/** Sorteert op statusvolgorde en daarbinnen op naam. */
function opVolgorde(a, b) {
  const v = STATUSVOLGORDE.indexOf(a.status) - STATUSVOLGORDE.indexOf(b.status);
  return v !== 0 ? v : a.naam.localeCompare(b.naam, 'nl');
}

function bronregels(u) {
  const regels = [{
    label: u.grondslag.regeling,
    waarde: u.grondslag.artikel,
    herkomst: HERKOMST.VASTGESTELD_FEIT,
    bron: u.grondslag.toestand ? `${u.grondslag.regeling}, toestand ${u.grondslag.toestand}` : u.grondslag.regeling,
    bron_url: u.grondslag.url,
    opgehaald: u.grondslag.opgehaald,
  }];
  return regels;
}

/**
 * DE OUDE VORM VAN HET BLAD. Niet wat de klant leest — zie de kop van dit
 * bestand. `modules.mjs` rendert `wetgevingModule` uit `module-wetgeving.mjs`;
 * deze functie wordt uitsluitend nog door `test/wetgeving.test.mjs` aangeroepen
 * en hoort te verdwijnen zodra die toetsen zijn verhuisd.
 *
 * Eén blad met per verplichting de status, de criteria en wat er nog nodig is.
 */
export function wetgevingModule(feiten, ctx = {}, opties = {}) {
  if (!feiten || feiten._blokkade) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom: 'Er is geen rapportage opgesteld, dus er is ook geen verplichting bij te zoeken.',
    };
  }

  let beoordeling;
  try {
    beoordeling = beoordeelVerplichtingen(feiten, ctx, opties);
  } catch (e) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom: `Het verplichtingenregister is niet bruikbaar: ${e.message}`,
    };
  }

  const blokken = [{
    soort: 'voorbehoud',
    kop: 'Wat dit blad is, en wat het niet is',
    tekst:
      'Hieronder staat per wettelijke verplichting welke voorwaarden zij stelt, welke daarvan ' +
      'wij met gemeten gegevens hebben kunnen toetsen en welke gegevens er nog nodig zijn. ' +
      'Een status zegt of een eis dit object RAAKT. Of eraan is tegemoetgekomen, beoordeelt het ' +
      'bevoegd gezag — de gemeente, de omgevingsdienst of een uitvoerende dienst van het Rijk. ' +
      `Elke grondslag hieronder is op ${beoordeling.uitkomsten[0]?.grondslag?.opgehaald || 'de datum in het register'} ` +
      'bij de officiële bron opgehaald, met de URL en de HTTP-status erbij.',
  }];

  for (const u of [...beoordeling.uitkomsten].sort(opVolgorde)) {
    const regels = [
      {
        label: 'Status', waarde: VERPLICHTINGSTATUSLABEL[u.status],
        herkomst: HERKOMST.AFGELEID, bron: 'beoordeling in deze rapportage', bron_url: null, opgehaald: null,
      },
      ...bronregels(u),
      {
        label: 'Ingangsdatum', waarde: u.ingangsdatum || 'niet vastgesteld',
        herkomst: HERKOMST.VASTGESTELD_FEIT,
        bron: u.ingangsdatum_grondslag || u.grondslag.regeling,
        bron_url: u.grondslag.url, opgehaald: u.grondslag.opgehaald,
      },
    ];
    if (u.termijn) {
      regels.push({
        label: 'Termijn', waarde: u.termijn, herkomst: HERKOMST.VASTGESTELD_FEIT,
        bron: u.grondslag.regeling, bron_url: u.grondslag.url, opgehaald: u.grondslag.opgehaald,
      });
    }
    blokken.push({ soort: 'kenmerken', kop: u.naam, regels });
    blokken.push({ soort: 'voorbehoud', kop: `${u.naam} — hoe wij hieraan komen`, tekst: `${u.korte_omschrijving}\n\n${u.waarom}` });

    if (u.getoetst.length) {
      blokken.push({
        soort: 'tabel',
        kop: `${u.naam} — de criteria`,
        kolommen: ['Criterium', 'Wat de regeling eist', 'Wat wij hebben gemeten', 'Uitkomst'],
        rijen: u.getoetst.map((g) => [
          g.criterium,
          g.eis_tekst,
          g.gemeten && g.waarde !== null ? `${g.waarde}${g.bron ? ` (${g.bron})` : ''}` : (g.waarom || 'niet gemeten'),
          g.uitkomst,
        ]),
      });
    }
    if (u.niet_vastgesteld.length) {
      blokken.push({
        soort: 'voorbehoud',
        kop: `${u.naam} — wat wij niet hebben vastgesteld`,
        tekst: u.niet_vastgesteld.map((t) => `· ${t}`).join('\n'),
      });
    }
    if (u.nog_nodig.length) {
      blokken.push({
        soort: 'stappen',
        kop: `${u.naam} — wat wij van u nodig hebben`,
        stappen: u.nog_nodig.map((t) => ({
          wie: 'u',
          wat: t,
          waarom: `Zonder dit gegeven blijft ${u.naam.toLowerCase()} op '${VERPLICHTINGSTATUSLABEL[u.status].toLowerCase()}' staan.`,
        })),
      });
    }
    if (u.relevante_oplossingen.length) {
      blokken.push({
        soort: 'voorbehoud',
        kop: `${u.naam} — oplossingen die hiermee te maken hebben`,
        tekst: `${u.relevante_oplossingen.map((s) => OPLOSSINGEN.find((o) => o.sleutel === s)?.naam || s).join(', ')}.\n\n${GEEN_PRODUCTBELOFTE}`,
      });
    }
  }

  const bronnen = [...new Set(beoordeling.uitkomsten.map((u) =>
    u.grondslag.toestand ? `${u.grondslag.regeling}, toestand ${u.grondslag.toestand}` : u.grondslag.regeling))];

  return {
    naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.GEREED, blokken, bronnen,
    kpi: {
      label: 'Verplichtingen die dit object mogelijk raken',
      waarde: beoordeling.aantallen.VASTGESTELD + beoordeling.aantallen.MOGELIJK,
      eenheid: `van ${beoordeling.uitkomsten.length}`,
    },
  };
}
