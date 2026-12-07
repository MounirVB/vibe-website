/* ============================================================================
   REPORT ENGINE — DE TWAALF OPLOSSINGEN MET HUN RELEVANTIEBEPALING
   ----------------------------------------------------------------------------
   Eén functie van FEITEN naar twaalf beoordelingen:

     beoordeelOplossingen(feiten, ctx)
       -> [{ sleutel, naam, relevantie, waarom, onderbouwing[],
              watErNogNodigIs[], vibeDoetDit }]

   §7 van de opdracht: een oplossing wordt niet genoemd of verzwegen maar
   GECLASSIFICEERD, met de reden erbij. Dat onderscheid is het hele verschil
   tussen een adviesrapport en een folder, en het staat of valt bij `waarom`.

   DE REGEL DIE DIT BESTAND BIJ ELKAAR HOUDT. Een beoordeling AANTOONBAAR of
   POTENTIEEL moet kunnen wijzen naar een GEMETEN gegeven uit `feiten`, met zijn
   bron. Kan zij dat niet, dan is zij geen beoordeling maar een verkoopregel, en
   `keurBeoordeling()` zet haar om in een eerlijke ONVOLDOENDE. Die controle
   staat in de code en niet in een afspraak, want een afspraak hierover wordt
   precies op het moment vergeten dat er een rapport uit moet.

   DIT BESTAND DIMENSIONEERT NIETS. Geen kWh batterij, geen aantal laadpunten,
   geen kW vermogen, geen aantal panelen — ook niet "indicatief". De gegevens
   waarmee je dat zou doen (kwartierdata, aansluitwaarde, gecontracteerd
   transportvermogen) vraagt de engine met opzet niet; zie
   VERBODEN_AANVRAAGVELDEN in contracten.mjs. Een getal dat daar toch uit zou
   komen, is dus geen schatting maar een verzinsel. `bevatDimensionering()`
   leest de uitvoer van deze module terug en weigert zo'n getal vóór het een
   rapport in kan. Het enige dat deze module wél noemt zijn de gemeten
   gegevens zelf: m² dak, m² vloer, een aantal verblijfsobjecten, een
   gebruiksdoel, een netbeheerder.

   GEEN NETWERK, GEEN BESTANDEN. Net als modules.mjs werkt deze module
   uitsluitend op de feiten die de engine al heeft verzameld. Dat houdt stap 3
   van de engine puur en dus reproduceerbaar.
   ========================================================================== */
import {
  OPLOSSINGEN, RELEVANTIE, RELEVANTIELABEL, RELEVANTIEVOLGORDE,
  HERKOMSTKLASSE, MODULESTATUS,
} from './contracten.mjs';
import { STATUS } from './bronnen.mjs';

/* --------------------------------------------------------------- LEVERING
   Wat Vibe Energy AANTOONBAAR heeft geleverd, en wat aanbod is zonder
   referentie in deze repo. Het verschil hoort in het rapport, want een
   oplossing opvoeren met een referentie die er niet is, is hetzelfde als een
   project uit een andere provincie als lokale ervaring opvoeren — en dat is
   precies wat `projecten()` in bronnen.mjs weigert.

   GEMETEN op 30 november 2026 in `scripts/projecten.json` (16 projecten) en in
   `data/inhoud/oplossing` (4 pagina's):

     componenten met icoon `accu`      5 projecten
     componenten met icoon `laadpaal`  3 projecten
     componenten met icoon `hub`       5 projecten (sturing, EMS, capaciteitsregie)
     'noodstroom'                      1 project  (hazenweg-61, AKSA-aggregaat)
     'peak-shaving' / 'piekverbruik'   2 projecten letterlijk
     'collectief'                      4 wooncomplexen
     'carport'                         0 projecten   (wél aanbod: systeem-zonnepanelen.html
                                                      noemt "plat dak, schuin dak, carport of veld")
     'warmtepomp'                      0 projecten   (2 vermeldingen in data/inhoud/oplossing,
                                                      beide als VERBRUIKER die de piek verhoogt)
     'klimaat' / 'klimaatinstallatie'  0 projecten, 0 in data/inhoud/oplossing
                                                     (wel in data/inhoud/sector, ook daar als verbruiker)
     'energiehandel' / 'flexmarkt'     0 projecten   (wel een kennispagina
                                                      data/inhoud/kennis/energiehandel-en-flexibiliteit.json)

   De slugs hieronder zijn VOORBEELDEN uit dat register, geen volledige lijst.
   Een test leest `scripts/projecten.json` en faalt zodra een slug hier niet
   meer bestaat — anders zou een opgeruimd project een dode referentie in elk
   klantrapport achterlaten. */
export const LEVERING = {
  GELEVERD: 'GELEVERD',
  AANBOD_ZONDER_REFERENTIE: 'AANBOD_ZONDER_REFERENTIE',
};

const GEEN_REFERENTIE =
  'Vibe Energy biedt dit aan, maar in het eigen projectregister (scripts/projecten.json) en in de ' +
  'oplossingspagina’s (data/inhoud/oplossing) staat geen opgeleverd project waarin wij dit hebben ' +
  'geleverd. Wij voeren hier daarom geen referentie op.';

export const VIBE_LEVERING = {
  zon: {
    levering: LEVERING.GELEVERD,
    referenties: ['project-purmerend', 'project-schouwburgring', 'project-ratio-16'],
    waarom:
      'Opwek op een bestaand dak komt in vrijwel elk project in het eigen register voor: ' +
      'woningportefeuilles, wooncomplexen en bedrijfspanden.',
  },
  batterij: {
    levering: LEVERING.GELEVERD,
    referenties: ['project-hedin-alkmaar', 'project-hedin-amsterdam', 'project-dormio-medemblik'],
    waarom: 'Opslag staat in vijf opgeleverde projecten, in alle vijf samen met de sturing erop.',
  },
  laden: {
    levering: LEVERING.GELEVERD,
    referenties: ['project-ratio-16', 'project-hedin-amsterdam', 'project-hazenweg-61'],
    waarom: 'Laadinfrastructuur is in drie opgeleverde projecten aangelegd, in alle drie samen met opslag en sturing.',
  },
  ems: {
    levering: LEVERING.GELEVERD,
    referenties: ['project-ratio-16', 'project-dormio-medemblik', 'project-hazenweg-61'],
    waarom:
      'Vijf opgeleverde projecten dragen sturing die opwek, opslag en laden op elkaar afstemt; in één ' +
      'daarvan staat het eigen energiemanagementsysteem met naam in het register.',
  },
  carport: {
    levering: LEVERING.AANBOD_ZONDER_REFERENTIE,
    referenties: [],
    waarom:
      'De opstelling van een zonnedak — plat, schuin, carport of veld — is onderdeel van het aanbod, ' +
      'maar in het eigen projectregister staat geen opgeleverde carport. Wij voeren hier daarom geen referentie op.',
  },
  klimaat: {
    levering: LEVERING.AANBOD_ZONDER_REFERENTIE,
    referenties: [],
    waarom: GEEN_REFERENTIE,
  },
  warmtepomp: {
    levering: LEVERING.AANBOD_ZONDER_REFERENTIE,
    referenties: [],
    waarom:
      'Warmtepompen komen in de eigen oplossingspagina’s uitsluitend voor als verbruiker die de piek ' +
      'verhoogt, niet als iets wat wij hebben geleverd; in het projectregister staan ze niet. Wij voeren ' +
      'hier daarom geen referentie op.',
  },
  noodstroom: {
    levering: LEVERING.GELEVERD,
    referenties: ['project-hazenweg-61'],
    waarom:
      'Eén opgeleverd project draagt noodstroom: een kantoorpand waar een aggregaat samen met opslag, ' +
      'opwek en laden onder één energiemanagementsysteem is gebracht. Eén referentie is geen reeks, en ' +
      'dat staat er daarom bij.',
  },
  peakshaving: {
    levering: LEVERING.GELEVERD,
    referenties: ['project-dormio-medemblik', 'project-ratio-16'],
    waarom: 'Twee opgeleverde projecten noemen het afvlakken van de piek letterlijk als doel van de geplaatste opslag.',
  },
  flexibiliteit: {
    levering: LEVERING.AANBOD_ZONDER_REFERENTIE,
    referenties: [],
    waarom:
      'Over energiehandel en flexibiliteit is wel een kennispagina geschreven, maar in het eigen ' +
      'projectregister staat geen project waarin wij flexibiliteit hebben verhandeld. Wij voeren hier ' +
      'daarom geen referentie op.',
  },
  /* GECORRIGEERD tijdens het meten. Hier stonden drie projecten met de regel
     "het verbruik binnen de bestaande aansluiting gehouden in plaats van de
     aansluiting te verzwaren". Het derde (hazenweg-61) zegt dat niet: daar
     staat een nieuwe hoofdverdeler en geen uitspraak over de aansluitgrens.
     Twee projecten zeggen het letterlijk; die twee blijven staan. */
  aansluiting: {
    levering: LEVERING.GELEVERD,
    referenties: ['project-ratio-16', 'project-hedin-amsterdam'],
    waarom:
      'In twee opgeleverde projecten houdt de sturing het verbruik binnen de grens van de bestaande ' +
      'aansluiting; in beide staat dat zo in het register.',
  },
  collectief: {
    levering: LEVERING.GELEVERD,
    referenties: ['project-van-beethovenstraat', 'project-burchtstraat', 'project-ketsheuvel'],
    waarom: 'Vier wooncomplexen zijn collectief van eigen opwek voorzien: als één complex aangepakt in plaats van per woning.',
  },
};

/* ------------------------------------------------------------------ DREMPELS
   DIT ZIJN KEUZES VAN VIBE ENERGY EN GEEN METINGEN. Daarom staan ze hier bij
   elkaar, en daarom noemt de reden in het rapport de drempel erbij: een lezer
   moet kunnen zien dat de grens een keuze is.

   DAK_AANTOONBAAR_M2. Onder 100 m² dak blijft na de benuttingsaanname van 60 %
   uit modules.mjs circa 60 m² over. Dat is een kleine installatie, en
   'aantoonbaar relevant' zou dan meer beweren dan het dakoppervlak draagt.
   Boven de drempel AANTOONBAAR, eronder POTENTIEEL — nooit NIET, want een
   klein dak is een klein dak en geen afwezig dak. */
export const DREMPELS = {
  DAK_AANTOONBAAR_M2: 100,
};

/* --------------------------------------------------- de BAG-gebruiksdoelen
   De BAG kent elf gebruiksdoelen. Wij groeperen ze naar de VRAAG die erachter
   zit, niet naar de naam: bij een kantoor en een industriepand is dat personeel
   en mogelijk een wagenpark, bij een winkel of hotel zijn dat bezoekers die hun
   auto laten staan. Een verblijfsobject kan meer dan één gebruiksdoel dragen;
   `bag:verblijfsobject` levert dat als een lijst of als een reeks met komma's. */
const WERKFUNCTIES = ['kantoorfunctie', 'industriefunctie'];
const PUBLIEKSFUNCTIES = [
  'winkelfunctie', 'bijeenkomstfunctie', 'sportfunctie', 'logiesfunctie',
  'onderwijsfunctie', 'gezondheidszorgfunctie',
];
/* Een zorgfunctie is de enige gemeten AANWIJZING voor processen die uitval
   slecht verdragen die deze engine in handen heeft. Een industriefunctie zegt
   het niet: een koelhuis en een meubelmakerij dragen hetzelfde gebruiksdoel. */
const KRITIEKE_FUNCTIES = ['gezondheidszorgfunctie'];

export function gebruiksdoelen(ruw) {
  if (!ruw) return [];
  const delen = Array.isArray(ruw) ? ruw : String(ruw).split(/[,;|/]/);
  return delen.map((s) => String(s).toLowerCase().trim()).filter(Boolean);
}

/* ------------------------------------------------------------ DIMENSIONERING
   De terugleesregel. Elke eenheid waarmee je een installatie zou dimensioneren,
   en elk aantal vóór een component. Een telwoord hoort erbij: "vier laadpunten"
   is net zo goed een dimensionering als "4 laadpunten", en een patroon dat
   alleen cijfers kent, dekt de helft.

   WAT HIER MET OPZET NIET IN STAAT: m², een aantal verblijfsobjecten en een
   bouwjaar. Dat zijn GEMETEN gegevens uit de BAG en de 3DBAG, geen uitkomst van
   een dimensionering, en ze zijn juist de onderbouwing die deze module moet
   noemen. */
const EENHEDEN = 'kwh|kwp|kw|mwh|mw|kva|wp|ampère|ampere';
const COMPONENTEN =
  'laadpunt|laadpunten|laadpaal|laadpalen|laadplek|laadplekken|laadstation|laadstations|' +
  'paneel|panelen|zonnepaneel|zonnepanelen|omvormer|omvormers|accu|batterijen|aggregaat|aggregaten';
const TELWOORDEN = 'twee|drie|vier|vijf|zes|zeven|acht|negen|tien|elf|twaalf|twintig|dertig|veertig|vijftig|honderd';

const DIMENSIONERING = new RegExp(
  String.raw`\b\d[\d.,]*\s*(?:${EENHEDEN})\b` +
  '|' +
  String.raw`\b(?:\d[\d.,]*|${TELWOORDEN})\s+(?:${COMPONENTEN})\b`,
  'i'
);

/** Alle tekst van een beoordeling, zonder de slugs — die dragen cijfers zonder eenheid. */
function tekstenVan(b) {
  if (!b || typeof b !== 'object') return [];
  return [
    b.waarom,
    ...(b.watErNogNodigIs || []),
    ...(b.onderbouwing || []).flatMap((o) => [o?.wat, o?.waarde]),
    b.vibeDoetDit?.waarom,
  ].filter((s) => typeof s === 'string' && s.trim());
}

/**
 * Geeft het eerste fragment terug dat een dimensionering is, of null.
 * Bedoeld om de eigen uitvoer terug te lezen; tests gebruiken hem direct.
 */
export function bevatDimensionering(beoordelingOfTekst) {
  const stukken = typeof beoordelingOfTekst === 'string'
    ? [beoordelingOfTekst]
    : Array.isArray(beoordelingOfTekst)
      ? beoordelingOfTekst.flatMap(tekstenVan)
      : tekstenVan(beoordelingOfTekst);
  for (const s of stukken) {
    const m = DIMENSIONERING.exec(s);
    if (m) return m[0];
  }
  return null;
}

/* --------------------------------------------------------------- hulpstukken */

/** Eén gemeten gegeven met zijn bron. De onderbouwing bestaat ALLEEN hieruit. */
function feit(wat, waarde, omhulsel) {
  return {
    wat,
    waarde: waarde === null || waarde === undefined ? null : String(waarde),
    bron: omhulsel?.bron || null,
    bron_url: omhulsel?.bron_url || null,
    herkomst: omhulsel?.herkomst || HERKOMSTKLASSE.VASTGESTELD_FEIT,
    opgehaald: omhulsel?.opgehaald || null,
  };
}

/* Een reden uit een bron eindigt soms op een punt en soms niet
   (`RECHTEN.ep_online.licentie` wel, `netbeheerder().waarom` niet). Wie er zelf
   een punt achter zet, krijgt dan '... van RVO.. Dat het label' in een
   klantdocument. */
function zonderPunt(s) {
  return String(s || '').trim().replace(/\.$/, '');
}

function getal(n, decimalen = 0) {
  if (n === null || n === undefined) return null;
  return Number(n).toLocaleString('nl-NL', {
    minimumFractionDigits: decimalen, maximumFractionDigits: decimalen,
  });
}

/** De vorm die elke beoordelaar teruggeeft. `vibeDoetDit` komt uit de tabel. */
function oordeel(sleutel, naam, relevantie, waarom, { onderbouwing = [], nodig = [] } = {}) {
  return {
    sleutel,
    naam,
    relevantie,
    label: RELEVANTIELABEL[relevantie] || null,
    waarom,
    onderbouwing,
    watErNogNodigIs: nodig,
    vibeDoetDit: VIBE_LEVERING[sleutel] || {
      levering: LEVERING.AANBOD_ZONDER_REFERENTIE, referenties: [],
      waarom: GEEN_REFERENTIE,
    },
  };
}

/**
 * Leest de feiten één keer uit, zodat twaalf beoordelaars niet twaalf keer
 * dezelfde `?.status === GEMETEN`-ketens hoeven te herhalen — daar ontstaat
 * anders het verschil waardoor twee oplossingen hetzelfde gegeven anders lezen.
 */
function leesFeiten(feiten, ctx) {
  const type = ctx?.vastgoedtype || feiten?._aanvraag?.vastgoedtype || null;
  const vbo = feiten.verblijfsobject?.status === STATUS.GEMETEN ? feiten.verblijfsobject : null;
  const pand = feiten.pand?.status === STATUS.GEMETEN ? feiten.pand : null;
  const dak = feiten.dak?.status === STATUS.GEMETEN ? feiten.dak : null;
  const nb = feiten.netbeheerder?.status === STATUS.GEMETEN ? feiten.netbeheerder : null;
  const vest = feiten.vestigingen?.status === STATUS.GEMETEN ? feiten.vestigingen : null;

  const doelen = gebruiksdoelen(vbo?.waarde?.gebruiksdoel ?? pand?.waarde?.gebruiksdoel);
  const aantalVbo = pand?.waarde?.aantal_verblijfsobjecten ?? null;

  /* DEZELFDE TOESCHRIJVINGSREGEL ALS `dakEnOpbrengst()` IN modules.mjs, en om
     dezelfde reden: bij een rapport over één appartement in een pand met meer
     verblijfsobjecten is het dak niet van die ene bewoner. Is het aantal
     onbekend, dan is "niet weten" bij een appartement een reden om te weigeren
     en niet om aan te nemen dat het dak van die bewoner is. Zou deze module er
     anders over denken dan de dakmodule, dan stond in hetzelfde rapport eerst
     "dit dak is van het hele gebouw" en daarna "zonnepanelen: aantoonbaar
     relevant". */
  const overEenAppartement = type === 'appartement';
  const dakVanDezeEntiteit = !(overEenAppartement && (aantalVbo === null || aantalVbo > 1));

  return {
    type,
    isGebied: type === 'gebied',
    vbo, pand, dak, nb, vest,
    doelen,
    aantalVbo,
    dakVanDezeEntiteit,
    dakOpp: dak ? dak.waarde.opp_dak_totaal_m2 : null,
    /* Het energielabel is in fase 1 GEWEIGERD op licentie, niet vergeten. De
       reden staat in `feiten._geweigerd` en reist mee in de beoordelingen die
       erop stuklopen (warmtepomp, klimaat). */
    labelWeigering: (feiten._geweigerd || []).find(
      (g) => /label/i.test(g.veld || '') || /ep-online/i.test(g.bron || '')
    ) || null,
    feiten,
  };
}

/* ====================================================================== ZON */
function beoordeelZon(c) {
  const S = 'zon';
  const N = naamVan(S);

  if (c.isGebied) {
    return oordeel(S, N, RELEVANTIE.ONVOLDOENDE,
      'Een gebiedsrapportage wijst geen pand aan, dus is er in deze rapportage geen dak gemeten. ' +
      'Over het dakpotentieel van een gebied kunnen wij pas iets zeggen zodra de panden bekend zijn ' +
      'waar het over gaat.',
      { nodig: ['een adres of een lijst panden binnen dit gebied, zodat het dak van elk pand uit het landelijke 3D-model kan worden gelezen'] });
  }

  if (!c.dakVanDezeEntiteit) {
    const onderbouwing = c.aantalVbo !== null
      ? [feit('Verblijfsobjecten in dit pand', getal(c.aantalVbo), c.pand)]
      : [];
    return oordeel(S, N, RELEVANTIE.NIET,
      (c.aantalVbo !== null
        ? `Dit pand bevat volgens de Basisregistratie ${getal(c.aantalVbo)} verblijfsobjecten. `
        : 'Wij hebben niet kunnen vaststellen hoeveel verblijfsobjecten dit pand bevat. ') +
      'Het dak hoort bij het gebouw en niet bij één woning of één eenheid, dus opwek op dit dak is ' +
      'geen besluit van deze gebruiker. Dat maakt zonnepanelen voor dit gebouw niet minder relevant — ' +
      'zie de beoordeling van collectieve energiesystemen.',
      { onderbouwing, nodig: ['een rapportage op complexniveau, aangevraagd door de vereniging van eigenaars of de verhuurder'] });
  }

  if (!c.dak) {
    const d = c.feiten.dak;
    return oordeel(S, N, RELEVANTIE.ONDERZOEKEN,
      'Er is voor dit pand geen dakgeometrie uit het landelijke 3D-model gekomen: ' +
      `${zonderPunt(d?.waarom) || 'de bron gaf geen uitkomst'}. Zonder gemeten oppervlak zeggen wij hier niets over ` +
      'opwek; een vuistregel per vierkante meter vloeroppervlak zou een getal opleveren dat alleen op ' +
      'zichzelf lijkt te berusten.',
      { nodig: ['een opname op locatie, of een recente luchtfoto met een maatvoering van het dakvlak'] });
  }

  const d = c.dak;
  if (d.waarde.kas) {
    return oordeel(S, N, RELEVANTIE.NIET,
      'Het landelijke 3D-model merkt dit pand aan als kas of warenhuis. Daarop leggen wij geen panelen, ' +
      'dus een beoordeling als relevant zou een oplossing suggereren die hier niet bestaat. Voor ' +
      'glastuinbouw gaat het gesprek over warmte, belichting en de teruglevercapaciteit van de aansluiting.',
      { onderbouwing: [feit('Kenmerk uit het 3D-model', 'kas of warenhuis', d)] });
  }
  if (d.waarde.glasdak) {
    return oordeel(S, N, RELEVANTIE.NIET,
      'Het landelijke 3D-model merkt dit dak aan als glasdak. Daarop leggen wij geen panelen. Een ' +
      'glasdak kan wel een ander gesprek openen: over koellast, zonwering en de piekvraag die daaruit volgt.',
      { onderbouwing: [feit('Kenmerk uit het 3D-model', 'glasdak', d)] });
  }
  if (d.waarde.doosdeksel) {
    /* `b3_extrusie = 'lod11_fallback'`: er is geen dakvlak gemodelleerd maar een
       deksel op het grondvlak gelegd. Het oppervlak dat de bron dan teruggeeft,
       is per definitie het grondvlak. Dat als gemeten dak gebruiken is precies
       de fout die `dakEnOpbrengst()` ook weigert. */
    return oordeel(S, N, RELEVANTIE.ONDERZOEKEN,
      'Het landelijke 3D-model heeft voor dit pand geen dakvlak kunnen afleiden en heeft in plaats ' +
      'daarvan het grondvlak als plat dak aangenomen. Een aangenomen dak is geen gemeten dak, dus ' +
      'nemen wij het oppervlak hier niet over. Een opname op locatie levert binnen een uur het echte antwoord.',
      { nodig: ['een opname op locatie van het dakvlak, de dakbedekking en de obstakels'] });
  }

  const opp = c.dakOpp;
  if (opp === null || !(opp > 0)) {
    return oordeel(S, N, RELEVANTIE.ONDERZOEKEN,
      'Het 3D-model kent dit pand wel, maar geeft er geen dakoppervlak bij. Wij vullen dat niet aan ' +
      'met een aanname over het grondvlak.',
      { nodig: ['een opname op locatie van het dakvlak'] });
  }

  const onderbouwing = [feit('Dakoppervlak uit het landelijke 3D-model', `${getal(opp, 1)} m²`, d)];
  if (d.waarde.opp_dak_plat_m2 != null && d.waarde.opp_dak_schuin_m2 != null) {
    onderbouwing.push(feit('Waarvan plat en schuin',
      `${getal(d.waarde.opp_dak_plat_m2, 1)} m² plat, ${getal(d.waarde.opp_dak_schuin_m2, 1)} m² schuin`, d));
  }
  const nodig = [
    'een opname op locatie: wat de dakconstructie draagt, welke obstakels erop staan, hoeveel schaduw er valt en wat de restlevensduur van de dakbedekking is',
    'een capaciteitstoets van uw netbeheerder, want het net moet de teruglevering aankunnen',
  ];

  /* DE BRON TWIJFELT ZELF. `b3_kwaliteitsindicator = false` of een
     nodata-fractie van 1 in het hoogtebestand betekent dat de reconstructie van
     dit pand van mindere kwaliteit is. Een oppervlak dat de bron zelf niet
     vertrouwt, draagt geen AANTOONBAAR — dat zou de lezer een zekerheid geven
     die de bron niet heeft. */
  if (d.waarde.kwaliteit_ok === false || d.waarde.nodata_hoogte) {
    return oordeel(S, N, RELEVANTIE.POTENTIEEL,
      `Het 3D-model geeft voor dit pand ${getal(opp, 1)} m² dak, maar markeert de reconstructie zelf als ` +
      'minder zeker: ' +
      (d.waarde.kwaliteit_ok === false
        ? 'de kwaliteitsindicator van de bron staat op onvoldoende. '
        : 'voor (een deel van) dit pand ontbrak hoogtemeting in het landelijke hoogtebestand. ') +
      'Het oppervlak kan daardoor afwijken van de werkelijkheid, en daarom noemen wij deze oplossing ' +
      'mogelijk relevant en niet aantoonbaar relevant.',
      { onderbouwing, nodig });
  }

  if (opp >= DREMPELS.DAK_AANTOONBAAR_M2) {
    return oordeel(S, N, RELEVANTIE.AANTOONBAAR,
      `Het landelijke 3D-model geeft voor dit pand ${getal(opp, 1)} m² dak. Dat is een gemeten ` +
      'oppervlak en daarmee de hardste aanwijzing die deze rapportage voor opwek op eigen dak heeft. ' +
      'Wat de dakconstructie draagt, welke obstakels erop staan en wat de aansluiting aankan, is hier ' +
      'NIET vastgesteld; die vier punten bepalen wat er werkelijk op kan.',
      { onderbouwing, nodig });
  }

  return oordeel(S, N, RELEVANTIE.POTENTIEEL,
    `Het landelijke 3D-model geeft voor dit pand ${getal(opp, 1)} m² dak. Dat is minder dan de ` +
    `${getal(DREMPELS.DAK_AANTOONBAAR_M2)} m² die wij aanhouden om opwek op eigen dak aantoonbaar ` +
    'relevant te noemen — die grens is een keuze van Vibe Energy en geen meting. Op een klein dak kan ' +
    'opwek nog steeds uitkomen, maar dan wegen de vaste kosten zwaarder en is de opname op locatie ' +
    'eerder beslissend dan het oppervlak.',
    { onderbouwing, nodig });
}

/* ================================================================ BATTERIJ */
function beoordeelBatterij(c, eerder) {
  const S = 'batterij';
  const N = naamVan(S);

  /* DIT IS DE KERN VAN DE HELE MODULE. Een batterij dimensioneer je op een
     verbruiksprofiel: wanneer de piek valt, hoe lang hij duurt, hoeveel er
     tegelijk aan staat. Die gegevens vraagt deze engine met opzet NIET — zie
     VERBODEN_AANVRAAGVELDEN. Dus is de eerlijke uitkomst altijd ONDERZOEKEN
     met de weg erbij, en nooit een capaciteit. Elke kWh die hier zou staan,
     zou uit niets volgen. */
  const onderbouwing = [];
  const zon = eerder.zon;
  let extra = '';
  if (zon && (zon.relevantie === RELEVANTIE.AANTOONBAAR || zon.relevantie === RELEVANTIE.POTENTIEEL)) {
    onderbouwing.push(...zon.onderbouwing.filter((o) => /dakoppervlak/i.test(o.wat)));
    extra =
      ' Wat de vraag hier wél levend maakt: op dit pand is dakoppervlak gemeten. Zodra er eigen opwek ' +
      'is, ontstaat er een overschot op momenten dat er weinig verbruik is, en dat is precies waar ' +
      'opslag over gaat.';
  }

  return oordeel(S, N, RELEVANTIE.ONDERZOEKEN,
    'Een batterij volgt uit uw verbruik in de tijd en niet uit uw gebouw. Deze rapportage is met opzet ' +
    'opgesteld zonder uw verbruiksgegevens, zodat u niets hoeft aan te leveren voordat u iets ' +
    'terugkrijgt — maar daarmee ontbreekt ook alles waarop een batterij gedimensioneerd wordt. Wij ' +
    'noemen hier daarom geen capaciteit en geen vermogen. Een batterij zonder kwartierdata ' +
    'dimensioneren is precies wat deze rapportage niet doet.' + extra,
    {
      onderbouwing,
      nodig: [
        'kwartierdata van uw aansluiting over een vol jaar, op te vragen bij uw netbeheerder of uw leverancier',
        'een recente jaarnota met de gecontracteerde waarden die daarop staan',
        'welke verbruikers in het pand tegelijk aanslaan, en op welke momenten van de dag',
      ],
    });
}

/* =================================================================== LADEN */
function beoordeelLaden(c) {
  const S = 'laden';
  const N = naamVan(S);

  if (c.isGebied) {
    return oordeel(S, N, RELEVANTIE.ONVOLDOENDE,
      'Een gebiedsrapportage wijst geen gebruiker aan, en laadbehoefte hangt aan wie er komt en met ' +
      'wat. Over een gebied als geheel zeggen wij daar niets over.',
      { nodig: ['per locatie het gebruiksdoel en, als dat er is, het wagenpark'] });
  }

  /* GEEN GEMETEN GEBRUIKSDOEL IS GEEN AANWIJZING. Het vastgoedtype uit de
     aanvraag is door de aanvrager zélf gekozen en zegt niets over wie er werkt
     of komt; dat als grond gebruiken zou elke aanvraag "kantoorpand" tot een
     laadplein maken. */
  if (!c.doelen.length) {
    return oordeel(S, N, RELEVANTIE.ONVOLDOENDE,
      'Het gebruiksdoel van dit object is niet uit de Basisregistratie gekomen, en zonder dat weten wij ' +
      'niet wie hier werkt, woont of komt. Laadbehoefte leiden wij niet af uit het type dat in de ' +
      'aanvraag is aangevinkt.',
      { nodig: ['een bevestigd adres, zodat het gebruiksdoel uit de Basisregistratie gelezen kan worden', 'het aantal voertuigen dat hier dagelijks staat en hoe lang'] });
  }

  const nodig = [
    'het wagenpark: hoeveel voertuigen, van wie, en hoe lang ze hier staan',
    'het aantal parkeerplaatsen op eigen terrein en wie daarover beschikt',
    'kwartierdata van de aansluiting, want laden en het bestaande verbruik tellen bij elkaar op',
  ];
  const onderbouwing = [feit('Gebruiksdoel volgens de Basisregistratie', c.doelen.join(', '), c.vbo || c.pand)];
  if (c.vbo?.waarde?.oppervlakte_m2 != null) {
    onderbouwing.push(feit('Oppervlakte volgens de Basisregistratie', `${getal(c.vbo.waarde.oppervlakte_m2)} m²`, c.vbo));
  }

  const werk = c.doelen.some((d) => WERKFUNCTIES.includes(d));
  const publiek = c.doelen.some((d) => PUBLIEKSFUNCTIES.includes(d));
  if (werk || publiek) {
    return oordeel(S, N, RELEVANTIE.POTENTIEEL,
      `Dit object heeft in de Basisregistratie ${c.doelen.join(' en ')}. ` +
      (werk
        ? 'Bij zo’n functie staan er doorgaans auto’s van personeel, en soms een eigen wagenpark, ' +
          'een werkdag lang stil. '
        : 'Bij zo’n functie staan er auto’s van bezoekers of gasten langer dan een laadsessie stil. ') +
      'Dat maakt laden plausibel, maar niet vastgesteld: hoeveel voertuigen hier staan en van wie ze ' +
      'zijn, staat in geen enkel register dat wij gebruiken. Wij noemen daarom geen aantal laadpunten.',
      { onderbouwing, nodig });
  }

  if (c.doelen.includes('woonfunctie')) {
    return oordeel(S, N, RELEVANTIE.ONDERZOEKEN,
      'Dit object heeft in de Basisregistratie een woonfunctie. Laden bij een woning of een wooncomplex ' +
      'hangt aan de parkeervoorziening: eigen oprit, een collectief terrein of alleen de openbare weg. ' +
      'Waar hier geparkeerd wordt, staat niet in de Basisregistratie en niet in het 3D-model; wij ' +
      'hebben dat gegeven dus niet.',
      { onderbouwing, nodig: ['of er op eigen terrein geparkeerd wordt, en hoeveel plaatsen dat zijn', 'wie over dat terrein beschikt: de eigenaar, de vereniging van eigenaars of de gemeente'] });
  }

  return oordeel(S, N, RELEVANTIE.ONDERZOEKEN,
    `Dit object heeft in de Basisregistratie ${c.doelen.join(' en ')}. Daaruit volgt niet of hier ` +
    'voertuigen staan en hoe lang. Wij maken van een gebruiksdoel geen laadbehoefte zonder dat te weten.',
    { onderbouwing, nodig });
}

/* ============================================================ PEAK SHAVING */
function beoordeelPeakshaving(c) {
  const S = 'peakshaving';
  const N = naamVan(S);

  /* Peak shaving richt zich op ÉÉN getal: de hoogste kwartierpiek tegenover het
     gecontracteerde transportvermogen. Beide staan op de jaarnota en in geen
     enkele bron die deze rapportage gebruikt, en `aansluitwaarde` en
     `contractvermogen` staan bovendien in VERBODEN_AANVRAAGVELDEN. Zonder die
     twee is elke uitspraak over de hoogte van de piek een gok. */
  return oordeel(S, N, RELEVANTIE.ONDERZOEKEN,
    'Peak shaving verlaagt niet uw verbruik maar uw hoogste kwartierpiek, en de winst zit in het ' +
    'verschil tussen die piek en wat u aan transportvermogen afneemt. Geen van beide getallen zit in ' +
    'deze rapportage: ze staan op uw jaarnota en in uw meetdata, en die vragen wij hier niet op. Wij ' +
    'noemen daarom geen vermogen en geen besparing.',
    {
      nodig: [
        'kwartierdata over een vol jaar, zodat de hoogste piek en de duur ervan zichtbaar worden',
        'de aansluitwaarde of het gecontracteerde transportvermogen van uw jaarnota',
        'de tariefstructuur die uw netbeheerder op deze aansluiting rekent',
      ],
    });
}

/* ===================================================================== EMS */
function beoordeelEms(c, eerder) {
  const S = 'ems';
  const N = naamVan(S);
  const zon = eerder.zon;
  const zonInBeeld = zon
    && (zon.relevantie === RELEVANTIE.AANTOONBAAR || zon.relevantie === RELEVANTIE.POTENTIEEL);

  /* EEN EMS STUURT WAT ER IS. Zonder een vastgestelde installatie en zonder
     verbruiksprofiel is er niets om te sturen, en dan is "energiemanagement:
     aantoonbaar relevant" een productnaam en geen beoordeling. */
  if (!zonInBeeld) {
    return oordeel(S, N, RELEVANTIE.ONVOLDOENDE,
      'Een energiemanagementsysteem stemt opwek, opslag, laden en verbruik op elkaar en op de grens van ' +
      'de aansluiting af. In deze rapportage is geen van die onderdelen vastgesteld, dus is er ook niets ' +
      'om te sturen. Deze oplossing komt in beeld zodra ten minste twee van de andere oplossingen een ' +
      'onderbouwde relevantie hebben.',
      { nodig: ['een vastgesteld dakoppervlak of een vastgestelde installatie', 'kwartierdata van de aansluiting'] });
  }

  const onderbouwing = zon.onderbouwing.filter((o) => /dakoppervlak/i.test(o.wat));
  if (c.nb) {
    onderbouwing.push(feit('Netbeheerder van deze gemeente', c.nb.waarde.netbeheerder, c.nb));
  }
  return oordeel(S, N, RELEVANTIE.POTENTIEEL,
    'Op dit pand is dakoppervlak gemeten, dus er kan eigen opwek komen. Zodra opwek, laden of opslag ' +
    'naast elkaar bestaan, bepaalt de sturing ertussen wat er van de aansluiting wordt gevraagd en ' +
    'hoeveel van de eigen stroom op de locatie blijft. Of sturing hier nodig is en hoeveel zij oplevert, ' +
    'hangt af van wat er werkelijk komt te staan; dat is hier niet vastgesteld.',
    {
      onderbouwing,
      nodig: [
        'welke onderdelen er daadwerkelijk komen: opwek, opslag, laden of een combinatie',
        'kwartierdata van de aansluiting, zodat de sturing op een echt profiel wordt ingeregeld',
      ],
    });
}

/* ================================================================= CARPORT */
function beoordeelCarport(c) {
  const S = 'carport';
  const N = naamVan(S);

  if (!c.dakVanDezeEntiteit) {
    return oordeel(S, N, RELEVANTIE.NIET,
      'Een solar carport staat op het terrein van het gebouw, en dat terrein hoort bij de vereniging van ' +
      'eigenaars of de verhuurder en niet bij één eenheid. Voor deze gebruiker is dit dus geen besluit. ' +
      'Op complexniveau kan de vraag wel spelen.',
      { nodig: ['een rapportage op complexniveau, aangevraagd door de vereniging van eigenaars of de verhuurder'] });
  }

  /* PARKEERPLAATSEN STAAN IN GEEN VAN ONZE BRONNEN. Niet in de BAG — die kent
     panden en verblijfsobjecten, geen vakken — en niet in het 3D-model, dat
     alleen gebouwen reconstrueert. Een carport "indicatief" noemen op grond van
     een gebruiksdoel zou een terrein veronderstellen dat wij nooit hebben
     gezien. */
  return oordeel(S, N, RELEVANTIE.ONDERZOEKEN,
    'Een solar carport vraagt parkeerplaatsen op eigen terrein, een vrije overspanning erboven en een ' +
    'kabeltracé naar de meterkast. Hoeveel parkeerplaatsen hier liggen en wie erover beschikt, staat ' +
    'niet in de Basisregistratie en niet in het landelijke 3D-model: die gegevens hebben wij niet. Wij ' +
    'noemen daarom geen oppervlak en geen opstelling.',
    {
      nodig: [
        'het aantal parkeerplaatsen op eigen terrein en de maatvoering ervan',
        'wie eigenaar is van het terrein en of overkapping er is toegestaan',
        'of er een bestemmingsplan of omgevingsvergunning in de weg staat',
      ],
    });
}

/* ================================================================= KLIMAAT */
function beoordeelKlimaat(c) {
  const S = 'klimaat';
  const N = naamVan(S);

  /* WAT ER NU HANGT, WEET GEEN ENKEL REGISTER DAT WIJ MOGEN GEBRUIKEN. Het
     bouwjaar staat wel in de BAG, maar van een bouwjaar naar de staat van een
     klimaatinstallatie is een gevolgtrekking en geen meting: een pand uit 1974
     kan vorig jaar een nieuwe installatie hebben gekregen. Het register dat er
     wel iets over zegt — het energielabel met zijn maatregelenlijst — is op
     licentie geweigerd. */
  const bouwjaar = c.pand?.waarde?.bouwjaar ?? c.vbo?.waarde?.bouwjaar ?? null;
  const onderbouwing = [];
  if (bouwjaar != null) onderbouwing.push(feit('Bouwjaar volgens de Basisregistratie', String(bouwjaar), c.pand || c.vbo));

  return oordeel(S, N, RELEVANTIE.ONVOLDOENDE,
    'Geen van de bronnen in deze rapportage zegt iets over de klimaatinstallatie van dit gebouw: niet ' +
    'wat er hangt, niet uit welk jaar, en niet hoe het wordt geregeld. ' +
    (bouwjaar != null
      ? `Het bouwjaar ${bouwjaar} staat wel in de Basisregistratie, maar daaruit volgt niet welke ` +
        'installatie er nu staat — die kan vorig jaar zijn vervangen. '
      : '') +
    (c.labelWeigering
      ? 'Het landelijke labelregister, dat er wel iets over zou zeggen, is in deze rapportage niet ' +
        `verwerkt: ${zonderPunt(c.labelWeigering.reden)}. `
      : '') +
    'Wij laten deze oplossing daarom open in plaats van haar met een aanname over het bouwjaar te vullen.',
    {
      onderbouwing,
      nodig: [
        'welke koeling en verwarming er nu in het pand staat, en uit welk jaar',
        'het energielabel of een recent energieadvies, door u aangeleverd',
        'de bedrijfstijden: wanneer staat de installatie aan en op welke momenten pieken koeling en verwarming samen',
      ],
    });
}

/* ============================================================== WARMTEPOMP */
function beoordeelWarmtepomp(c) {
  const S = 'warmtepomp';
  const N = naamVan(S);

  /* HET ENERGIELABEL IS GEWEIGERD, NIET VERGETEN. Dat het label hier ontbreekt,
     zegt niets over de hoogte ervan — regel 1 van het datacontract in
     bronnen.mjs. En het tweede gegeven dat een warmtepomp draagt, het
     gasverbruik, vraagt deze engine met opzet niet op. */
  return oordeel(S, N, RELEVANTIE.ONVOLDOENDE,
    'Een warmtepomp beoordeel je op twee dingen die hier geen van beide bekend zijn: wat het gebouw nu ' +
    'aan warmte vraagt, en bij welke temperatuur die warmte wordt afgegeven. Het energielabel, dat ' +
    'daar een eerste beeld van geeft, is in deze rapportage niet opgenomen' +
    (c.labelWeigering
      ? ` — ${zonderPunt(c.labelWeigering.reden)}`
      : ' omdat wij het landelijke labelregister nog niet mogen verwerken') +
    '. Dat het label hier ontbreekt, zegt niets over de hoogte ervan. Het gasverbruik vragen wij niet ' +
    'op. Wij zeggen daarom niets over vermogen, opbrengst of terugverdientijd.',
    {
      nodig: [
        'het energielabel van dit gebouw, dat u zelf kosteloos kunt opzoeken in EP-Online',
        'het gasverbruik over een vol jaar',
        'wat er nu aan verwarming staat, en wanneer het is geplaatst',
        'het afgiftesysteem: radiatoren, convectoren of vloerverwarming, en bij welke aanvoertemperatuur het werkt',
      ],
    });
}

/* ============================================================== NOODSTROOM */
function beoordeelNoodstroom(c) {
  const S = 'noodstroom';
  const N = naamVan(S);

  const kritiek = c.doelen.filter((d) => KRITIEKE_FUNCTIES.includes(d));
  if (kritiek.length) {
    return oordeel(S, N, RELEVANTIE.POTENTIEEL,
      `Dit object heeft in de Basisregistratie ${kritiek.join(' en ')}. Dat is de enige aanwijzing voor ` +
      'processen die uitval slecht verdragen die deze rapportage kan vinden, en het is een aanwijzing en ' +
      'geen vaststelling: welke groepen hier kritisch zijn en hoe lang ze moeten doorlopen, staat in ' +
      'geen register.',
      {
        onderbouwing: [feit('Gebruiksdoel volgens de Basisregistratie', kritiek.join(', '), c.vbo || c.pand)],
        nodig: [
          'welke groepen niet mogen uitvallen, en hoe lang ze moeten doorlopen',
          'wat er nu als voorziening tegen uitval staat',
        ],
      });
  }

  /* NIET, MET DE NUANCE DIE ERBIJ HOORT. Geen van onze bronnen beschrijft
     processen: de BAG kent gebruiksdoelen, het 3D-model kent vormen. Dat wij
     geen aanwijzing vinden, is dus een uitspraak over ONZE BRONNEN en niet over
     dit bedrijf. Die nuance in `waarom` zetten is het verschil tussen een
     eerlijke lege staat en een afwijzing. */
  return oordeel(S, N, RELEVANTIE.NIET,
    'Wij vinden in deze rapportage geen aanwijzing voor processen die niet mogen uitvallen, en nemen ' +
    'noodstroom daarom niet op. Let op wat dat is en niet is: onze bronnen beschrijven gebouwen, geen ' +
    'bedrijfsprocessen. Dat wij geen aanwijzing vinden, betekent niet dat de behoefte er niet is — wie ' +
    'een proces heeft dat uitval niet verdraagt, weet dat zelf beter dan welk register ook. Eén bericht ' +
    'erover verandert deze beoordeling.',
    {
      nodig: ['laat ons weten of er processen zijn die niet mogen uitvallen; dan hoort noodstroom hier wel thuis'],
    });
}

/* =========================================================== FLEXIBILITEIT */
function beoordeelFlexibiliteit(c, eerder) {
  const S = 'flexibiliteit';
  const N = naamVan(S);

  /* Flexibiliteit verkopen veronderstelt REGELBAAR VERMOGEN: een batterij, een
     laadplein of een proces dat mag wachten. Geen van die drie is hier
     vastgesteld — batterij en laden staan zelf op ONDERZOEKEN of ONVOLDOENDE —
     en bovendien hangt markttoegang aan contracten die buiten een
     gebouwrapportage vallen. Een opbrengst noemen zou een markt veronderstellen
     waar wij geen positie in hebben vastgesteld. */
  const afhankelijk = ['batterij', 'laden']
    .map((k) => eerder[k])
    .filter(Boolean)
    .map((b) => `${b.naam.toLowerCase()} staat op '${RELEVANTIELABEL[b.relevantie].toLowerCase()}'`);

  return oordeel(S, N, RELEVANTIE.ONVOLDOENDE,
    'Flexibiliteit en energiehandel beginnen bij regelbaar vermogen: iets dat op commando kan wachten, ' +
    'laden of ontladen. Dat is hier niet vastgesteld' +
    (afhankelijk.length ? ` — ${afhankelijk.join(' en ')}` : '') +
    '. Daarbij hangt deelname aan een markt aan uw leveringscontract en aan wie uw balansverantwoordelijke ' +
    'is, en dat zijn geen gebouwgegevens. Wij noemen hier daarom geen opbrengst en geen markt.',
    {
      nodig: [
        'een vastgesteld regelbaar vermogen — zie de beoordeling van batterijopslag en laadinfrastructuur',
        'uw leveringscontract en de naam van uw balansverantwoordelijke',
        'kwartierdata over een vol jaar, want zonder profiel is er geen flexibiliteit te waarderen',
      ],
    });
}

/* ============================================================== AANSLUITING */
function beoordeelAansluiting(c) {
  const S = 'aansluiting';
  const N = naamVan(S);

  if (!c.nb) {
    return oordeel(S, N, RELEVANTIE.ONVOLDOENDE,
      'Wij hebben voor deze locatie geen netbeheerder kunnen vaststellen' +
      (c.feiten.netbeheerder?.waarom ? `: ${zonderPunt(c.feiten.netbeheerder.waarom)}` : '') +
      '. Zonder de beheerder is er ook geen weg naar een capaciteitstoets, en dat is de enige manier om ' +
      'te weten wat er op deze aansluiting mogelijk is.',
      { nodig: ['een bevestigd adres of de gemeente, zodat de netbeheerder bepaald kan worden', 'uw EAN-code, die op uw energierekening staat'] });
  }

  const w = c.nb.waarde;
  const onderbouwing = [feit('Netbeheerder van deze gemeente', w.netbeheerder, c.nb)];
  const congestieGeweigerd = c.feiten.congestie?.status === STATUS.GEWEIGERD;

  /* NIET POTENTIEEL EN NIET AANTOONBAAR. Wij kennen de beheerder, maar de twee
     getallen waar deze oplossing om draait — de aansluitwaarde en het
     gecontracteerde transportvermogen — staan in VERBODEN_AANVRAAGVELDEN, en de
     landelijke congestiekaart is op licentie geweigerd. Er is dus een duidelijke
     VOLGENDE STAP en geen vastgestelde relevantie. Precies waar ONDERZOEKEN
     voor is. */
  return oordeel(S, N, RELEVANTIE.ONDERZOEKEN,
    `De netbeheerder van deze gemeente is ${w.netbeheerder}` +
    (w.zekerheid && w.zekerheid !== 'EENDUIDIG'
      ? ', en deze gemeente wordt door meer dan één netbeheerder bediend; welke van hen uw aansluiting ' +
        'beheert, hangt af van uw adres'
      : '') +
    '. Wat er op deze locatie aan transportvermogen beschikbaar is, staat in geen bron die wij mogen ' +
    'gebruiken: ' +
    (congestieGeweigerd
      ? 'de landelijke congestiekaart is op licentie niet verwerkt, '
      : '') +
    'en uw aansluitwaarde vragen wij met opzet niet op. Alleen een capaciteitstoets van uw netbeheerder ' +
    'op uw EAN geeft daar antwoord op. Dat een gebied als congestiegebied is aangewezen, betekent ' +
    'overigens niet dat er op een bestaande aansluiting geen ruimte is; dat wordt vaak verkeerd gelezen.',
    {
      onderbouwing,
      nodig: [
        'een capaciteitstoets van uw netbeheerder op uw EAN — wij stellen de aanvraag op',
        'de aansluitwaarde en het gecontracteerde transportvermogen van uw jaarnota',
        'kwartierdata over een vol jaar, zodat zichtbaar wordt hoeveel van de bestaande ruimte u werkelijk gebruikt',
      ],
    });
}

/* =============================================================== COLLECTIEF */
function beoordeelCollectief(c) {
  const S = 'collectief';
  const N = naamVan(S);

  if (c.isGebied) {
    if (c.vest) {
      return oordeel(S, N, RELEVANTIE.POTENTIEEL,
        `In deze gemeente staan ${getal(c.vest.waarde.vestigingen)} vestigingen. Waar bedrijven naast ` +
        'elkaar liggen, kan een gezamenlijk systeem uitkomen wat alleen niet lukt: één aansluiting, één ' +
        'batterij of één laadplein over meer gebruikers. Of dat hier opgaat, hangt af van wie er naast ' +
        'wie ligt en van wie wil; dat is op gemeenteniveau niet vastgesteld.',
        {
          onderbouwing: [feit('Vestigingen in deze gemeente', getal(c.vest.waarde.vestigingen), c.vest)],
          nodig: ['de afbakening van het gebied of het bedrijventerrein waar het over gaat', 'welke eigenaren of gebruikers willen meedoen'],
        });
    }
    return oordeel(S, N, RELEVANTIE.ONVOLDOENDE,
      'Voor deze gemeente hebben wij geen bedrijvigheidscijfer, en zonder een afbakening van het gebied ' +
      'weten wij ook niet wie er naast wie ligt. Een collectief systeem veronderstelt deelnemers, en die ' +
      'zijn hier niet vastgesteld.',
      { nodig: ['de afbakening van het gebied of het bedrijventerrein', 'welke eigenaren of gebruikers willen meedoen'] });
  }

  if (c.aantalVbo === null) {
    return oordeel(S, N, RELEVANTIE.ONVOLDOENDE,
      'Wij hebben niet kunnen vaststellen hoeveel verblijfsobjecten dit pand bevat' +
      (c.feiten.pand?.waarom ? `: ${zonderPunt(c.feiten.pand.waarom)}` : '') +
      '. Of hier meer gebruikers achter één dak en één aansluiting zitten, is daarmee onbekend, en dat ' +
      'is precies de vraag waar deze oplossing op staat.',
      { nodig: ['een bevestigd adres, zodat het pand en het aantal verblijfsobjecten uit de Basisregistratie gelezen kunnen worden'] });
  }

  if (c.aantalVbo > 1) {
    return oordeel(S, N, RELEVANTIE.AANTOONBAAR,
      `Dit pand bevat volgens de Basisregistratie ${getal(c.aantalVbo)} verblijfsobjecten. Het dak, de ` +
      'aansluiting en de meterkast horen dan bij het gebouw en niet bij één gebruiker, dus elke ingreep ' +
      'is hier per definitie een gezamenlijke. Dat is een gemeten gegeven en geen aanname: het staat in ' +
      'de Basisregistratie. Wie beslist — een vereniging van eigenaars, een verhuurder of een ' +
      'eigenaarsgroep — is hier niet vastgesteld, en dat traject duurt doorgaans langer dan de techniek.',
      {
        onderbouwing: [feit('Verblijfsobjecten in dit pand', getal(c.aantalVbo), c.pand)],
        nodig: [
          'wie over het dak en de aansluiting beschikt: de vereniging van eigenaars, de verhuurder of de eigenaren samen',
          'hoe het besluit valt, en wanneer de vergadering is',
        ],
      });
  }

  return oordeel(S, N, RELEVANTIE.ONDERZOEKEN,
    'Dit pand bevat volgens de Basisregistratie één verblijfsobject, dus binnen dit gebouw is er niemand ' +
    'om een systeem mee te delen. Buiten het gebouw kan het anders zijn: wie er naast u ligt, wat die ' +
    'verbruikt en of daar belangstelling is, staat in geen bron die deze rapportage gebruikt.',
    {
      onderbouwing: [feit('Verblijfsobjecten in dit pand', getal(c.aantalVbo), c.pand)],
      nodig: [
        'of de panden om u heen dezelfde eigenaar of dezelfde beheerder hebben',
        'of er een parkmanagement of een ondernemersvereniging is die dit kan oppakken',
      ],
    });
}

/* ------------------------------------------------------- de twaalf op een rij
   De volgorde hieronder is de REKENvolgorde en niet de rapportagevolgorde: zon
   komt eerst omdat batterij en EMS naar zijn uitkomst kijken. De uitvoer wordt
   daarna teruggelegd in de volgorde van OPLOSSINGEN, zodat de volgorde van het
   rapport niet van deze afhankelijkheden afhangt. */
const BEOORDELAARS = [
  ['zon', beoordeelZon],
  ['laden', beoordeelLaden],
  ['batterij', beoordeelBatterij],
  ['peakshaving', beoordeelPeakshaving],
  ['ems', beoordeelEms],
  ['carport', beoordeelCarport],
  ['klimaat', beoordeelKlimaat],
  ['warmtepomp', beoordeelWarmtepomp],
  ['noodstroom', beoordeelNoodstroom],
  ['flexibiliteit', beoordeelFlexibiliteit],
  ['aansluiting', beoordeelAansluiting],
  ['collectief', beoordeelCollectief],
];

function naamVan(sleutel) {
  const o = OPLOSSINGEN.find((x) => x.sleutel === sleutel);
  if (!o) throw new Error(`'${sleutel}' staat niet in OPLOSSINGEN van contracten.mjs`);
  return o.naam;
}

/* ------------------------------------------------------------------- KEURING
   Fail closed. Deze module kan twaalf oordelen produceren en één ervan kan door
   een latere wijziging ontsporen; dan mag dat ene oordeel het rapport niet in.
   Er is met opzet geen uitzondering voor "het is maar een proefrapport". */
export function keurBeoordeling(b) {
  if (!b || typeof b !== 'object') return ['er is geen beoordeling'];
  const bezwaren = [];
  if (!RELEVANTIE[b.relevantie]) bezwaren.push(`'${b.relevantie}' is geen relevantieklasse uit contracten.mjs`);
  if (!b.waarom || !String(b.waarom).trim()) {
    bezwaren.push('een beoordeling zonder reden is een folderregel en geen advies');
  }
  const gemeten = (b.onderbouwing || []).filter((o) => o && o.bron && o.herkomst && o.waarde);
  if ((b.relevantie === RELEVANTIE.AANTOONBAAR || b.relevantie === RELEVANTIE.POTENTIEEL) && !gemeten.length) {
    bezwaren.push('aantoonbaar of mogelijk relevant zonder één gemeten gegeven met bron');
  }
  if ((b.relevantie === RELEVANTIE.ONDERZOEKEN || b.relevantie === RELEVANTIE.ONVOLDOENDE)
    && !(b.watErNogNodigIs || []).length) {
    bezwaren.push('te onderzoeken of onvoldoende informatie, zonder te zeggen wat er dan nodig is');
  }
  /* Het fragment zelf komt NIET in het bezwaar. De weigering neemt de tekst van
     het bezwaar over in het rapport, en dan zou het verboden getal via de
     weigering alsnog op papier staan. */
  if (bevatDimensionering(b)) {
    bezwaren.push('er staat een dimensionering in de tekst: een eenheid of een aantal bij een component');
  }
  return bezwaren;
}

function geweigerdOordeel(sleutel, naam, bezwaren) {
  return {
    sleutel,
    naam,
    relevantie: RELEVANTIE.ONVOLDOENDE,
    label: RELEVANTIELABEL.ONVOLDOENDE,
    waarom:
      'Deze beoordeling is intern geweigerd voordat zij in dit rapport kon komen: ' +
      `${bezwaren.join('; ')}. Liever geen oordeel dan een oordeel dat wij niet kunnen onderbouwen.`,
    onderbouwing: [],
    watErNogNodigIs: ['een beoordeling door een adviseur van Vibe Energy'],
    vibeDoetDit: VIBE_LEVERING[sleutel] || {
      levering: LEVERING.AANBOD_ZONDER_REFERENTIE, referenties: [], waarom: GEEN_REFERENTIE,
    },
  };
}

/* ========================================================================
   DE INGANG
   ====================================================================== */
/**
 * Beoordeelt de twaalf oplossingen tegen de feiten van één rapportage.
 *
 * @param {object} feiten  de feitenverzameling van engine.mjs
 * @param {object} [ctx]   { vastgoedtype, entiteit } zoals `stelSamen()` hem maakt
 * @returns {Array} twaalf beoordelingen, in de volgorde van OPLOSSINGEN
 */
export function beoordeelOplossingen(feiten, ctx = {}) {
  /* Een ontbrekend feitenobject is een programmeerfout van de aanroeper en geen
     lege staat. Twaalf keer ONVOLDOENDE teruggeven zou eruitzien als een
     eerlijke uitkomst, en dan staat er een compleet rapport dat niets zegt
     zonder dat iemand merkt dat de engine niets heeft meegegeven. */
  if (!feiten || typeof feiten !== 'object') {
    throw new TypeError('beoordeelOplossingen() kreeg geen feitenobject; zonder feiten is er niets te beoordelen');
  }

  /* Een blokkade (onbekend vastgoedtype, geen gemeente) betekent dat de engine
     geen rapport maakt. De oplossingen dragen die reden dan letterlijk, zodat
     een los aangeroepen beoordeling niet toch twaalf oordelen verzint. */
  if (feiten._blokkade) {
    return OPLOSSINGEN.map((o) => oordeel(o.sleutel, o.naam, RELEVANTIE.ONVOLDOENDE,
      `Er is voor deze aanvraag geen rapportage opgesteld: ${zonderPunt(feiten._blokkade)}. Zonder ` +
      'vastgestelde locatie is geen van de twaalf oplossingen te beoordelen.',
      { nodig: ['een aanvraag met een vastgesteld vastgoedtype en een vastgestelde locatie'] }));
  }

  const c = leesFeiten(feiten, ctx);
  const gedaan = {};
  for (const [sleutel, fn] of BEOORDELAARS) {
    const b = fn(c, gedaan);
    const bezwaren = keurBeoordeling(b);
    gedaan[sleutel] = bezwaren.length ? geweigerdOordeel(sleutel, naamVan(sleutel), bezwaren) : b;
  }
  return OPLOSSINGEN.map((o) => gedaan[o.sleutel]);
}

/** Rapportagevolgorde: het aantoonbare eerst, het niet-toepasselijke laatst. */
export function sorteerOpRelevantie(beoordelingen) {
  return [...beoordelingen].sort((a, b) => {
    const va = RELEVANTIEVOLGORDE.indexOf(a.relevantie);
    const vb = RELEVANTIEVOLGORDE.indexOf(b.relevantie);
    if (va !== vb) return va - vb;
    /* Binnen dezelfde klasse de volgorde van OPLOSSINGEN aanhouden, zodat twee
       rapporten met dezelfde uitkomsten dezelfde pagina opleveren. */
    return OPLOSSINGEN.findIndex((o) => o.sleutel === a.sleutel)
      - OPLOSSINGEN.findIndex((o) => o.sleutel === b.sleutel);
  });
}

/* ------------------------------------------------------- de rapportagemodule
   De module-vorm uit contracten.mjs, zodat de integratie dit als `oplossingen`
   in MODULEVOLGORDE kan registreren.

   DE BLOKSOORTEN ZIJN MET OPZET `tabel`, `voorbehoud` EN `stappen`. BLOKSOORTEN
   kent ook `oplossing`, maar render.mjs heeft daar (gemeten op 30 november
   2026) geen tak voor en laat een onbekende soort stil vallen. Een module die
   een leeg blad oplevert is erger dan een module die er niet is, dus gebruiken
   wij de drie soorten die de renderer vandaag al kent. */
export function oplossingenModule(feiten, ctx = {}) {
  const NAAM = 'De twaalf oplossingen en hun relevantie';
  if (!feiten || typeof feiten !== 'object' || feiten._blokkade) {
    return {
      naam: NAAM, sleutel: 'oplossingen', status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom: feiten?._blokkade
        ? `Er is voor deze aanvraag geen rapportage opgesteld: ${zonderPunt(feiten._blokkade)}.`
        : 'Er zijn geen feiten aangeleverd om de oplossingen tegen te beoordelen.',
    };
  }

  const alle = sorteerOpRelevantie(beoordeelOplossingen(feiten, ctx));

  const blokken = [{
    soort: 'tabel',
    kop: 'Twaalf oplossingen, elk met een beoordeling',
    kolommen: ['Oplossing', 'Beoordeling', 'Waarom deze beoordeling'],
    rijen: alle.map((b) => [b.naam, RELEVANTIELABEL[b.relevantie], b.waarom]),
    voet:
      'De vijf beoordelingen betekenen: aantoonbaar relevant — de gemeten gegevens wijzen het uit; ' +
      'mogelijk relevant — plausibel, maar niet vastgesteld; nader te onderzoeken — kan relevant zijn ' +
      'en vraagt een meting; niet van toepassing — aantoonbaar niet aan de orde; onvoldoende ' +
      'informatie — wij weten het niet en zeggen dat. Elke beoordeling noemt het gegeven waarop zij ' +
      'rust, met de bron erbij.',
  }];

  blokken.push({
    soort: 'voorbehoud',
    kop: 'Wat hier met opzet niet staat',
    tekst:
      'In deze rapportage staat bij geen enkele oplossing een capaciteit, een vermogen of een aantal. ' +
      'Dat is geen voorzichtigheid maar een gevolg: die getallen volgen uit uw verbruik in de tijd, en ' +
      'die gegevens hebben wij niet opgevraagd — u hoeft niets aan te leveren voordat u iets ' +
      'terugkrijgt. Zodra er kwartierdata en een jaarnota zijn, worden dit doorgerekende voorstellen in ' +
      'plaats van beoordelingen.',
  });

  const open = alle.filter(
    (b) => b.relevantie === RELEVANTIE.ONDERZOEKEN || b.relevantie === RELEVANTIE.ONVOLDOENDE
  );
  if (open.length) {
    blokken.push({
      soort: 'stappen',
      kop: 'Wat er nodig is om een beoordeling verder te brengen',
      stappen: open.map((b) => ({
        wie: 'u',
        wat: b.watErNogNodigIs[0],
        waarom: `Hiermee komt ${b.naam.toLowerCase()} van '${RELEVANTIELABEL[b.relevantie].toLowerCase()}' naar een onderbouwde beoordeling.`,
      })),
    });
  }

  /* Alleen bronnen die in DIT rapport een WAARDE aan een beoordeling hebben
     geleverd. Een verantwoording die bronnen opvoert die niets hebben
     bijgedragen, is onwaar in de andere richting — dezelfde regel als in
     `locatieprofiel()`. */
  const bronnen = [...new Set(alle.flatMap((b) => b.onderbouwing.map((o) => o.bron)).filter(Boolean))];

  return { naam: NAAM, sleutel: 'oplossingen', status: MODULESTATUS.GEREED, blokken, bronnen };
}
