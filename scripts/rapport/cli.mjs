#!/usr/bin/env node
/* ============================================================================
   REPORT ENGINE — OPDRACHTREGEL
   ----------------------------------------------------------------------------
   node scripts/rapport/cli.mjs --type bedrijfspand --adres "Utrechtseweg 310 Arnhem"
   node scripts/rapport/cli.mjs --type gebied --gemeente Arnhem
   node scripts/rapport/cli.mjs --type bedrijventerrein --gemeente Apeldoorn \
        --terrein "Molenenk 1979"
   node scripts/rapport/cli.mjs --voorbeelden            # de voorbeeldenset van §33
   node scripts/rapport/cli.mjs --niveauovergangen       # §33: één object op drie niveaus
   node scripts/rapport/cli.mjs --niveaudocumenten       # het DOCUMENT van niveau 2 en 3
   node scripts/rapport/cli.mjs --uit <momentopname.json>  # herbouw, zonder netwerk

   Vlaggen: --map <uit>  --geen-pdf  --zonder <module,module>  --synthetisch
            --intentie <sleutel>  --kwalificatie '{"netbeperking":true}'
   ========================================================================== */
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { maakRapport, uitMomentopname, bouwContext, WORTEL } from './engine.mjs';
import {
  renderHtml, meetHtml, heeftBijlage, bladplanVoor, BLADVULLER_BUDGET_MM, DOCUMENTSOORT,
} from './render.mjs';
/* DE DOCUMENTEN VAN NIVEAU 2 EN NIVEAU 3 — G-1259d19d. De samensteller staat in
   een eigen bestand omdat deze CLI geen domein hoort te kennen; wat hier staat
   is de aanroep en de poortenorde. */
import { businesscase } from './businesscase.mjs';
import { niveau2Document, businesscaseDocument } from './niveaudocument.mjs';
import { BLADVLAK_BUDGET_MM } from './bladkeuring.mjs';
import { bandhaalbaarheid } from './contracten.mjs';
import { meetSectiehoogtes } from './meet.mjs';
import { naarPdf, vindBrowser } from './pdf.mjs';
import { toets } from './taalpoorten.mjs';
import { toetsLicenties } from './licentiepoort.mjs';
import { toetsLek } from './financieel/lekpoort.mjs';
/* §33 slotregel — de drie rapportageniveaus. `stand()` is de laag die zegt
   welk niveau met de aangeleverde gegevens haalbaar is en welke vereiste door
   welke module wordt vervuld; zij wordt hier GEBRUIKT en niet nagebouwd. */
import { stand as niveaustand, NIVEAU, NIVEAULABEL } from './niveaus.mjs';
import { kansenVoorRapport } from './module-kansen.mjs';

const argv = process.argv.slice(2);
const vlag = (n, d = null) => {
  const i = argv.indexOf(`--${n}`);
  return i === -1 ? d : (argv[i + 1]?.startsWith('--') ? true : argv[i + 1] ?? true);
};
const heeft = (n) => argv.includes(`--${n}`);

/* De vier voorbeelden voor directiebeoordeling. Elk adres is een BESTAAND,
   openbaar adres: een verzonnen adres levert een leeg rapport op en bewijst
   dus niets over de keten. De aanvrager is synthetisch. */
/* ============================================================================
   DE VOORBEELDENSET
   ----------------------------------------------------------------------------
   Veertien rapportages die samen de BREEDTE van de motor laten zien: tien van
   de dertien vastgoedtypen, acht van de negen rollen, beide uitkomsten van de
   toeschrijvingsregel, en een weigering.

   ELK ADRES IS GEMETEN. Geen van deze adressen is bedacht; alle zeven
   adresvoorbeelden zijn opgezocht in de BAG en het GEBRUIKSDOEL dat daar staat
   bepaalt welk vastgoedtype erbij hoort. Een kantoorpand dat wij 'supermarkt'
   noemen omdat die rij nog leeg was, is een verzinsel in een document dat
   bedoeld is om de kwaliteit te beoordelen.

   DRIE TYPEN ONTBREKEN daarom: `industrie`, `logistiek` en `supermarkt`. Voor
   die drie is in deze ronde geen adres gevonden waarvan de BAG een
   industriefunctie of winkelfunctie-met-supermarkt meldt. De typen WERKEN —
   zij doorlopen dezelfde modules als de andere pandtypen — maar er is geen
   voorbeeld van, en dat is iets anders dan een voorbeeld dat niet klopt.

   `synthetisch: true` zet het stempel op het document dat het een voorbeeld is
   en niet aan een klant is uitgebracht.

   ────────────────── ZEVEN VOORBEELDEN ERBIJ, 5 DECEMBER 2026 ──────────────────
   DE DRIE ONTBREKENDE TYPEN HIERBOVEN BESTAAN NU WEL, en de drie §33-posten die
   helemaal geen voorbeeld hadden ook. Elk adres is in deze sessie in de BAG
   opgezocht; het GEBRUIKSDOEL dat daar staat, staat erbij. Wat de BAG niet
   zegt, wordt hier niet beweerd:

     industrie   Westervoortsedijk 73 Arnhem   industriefunctie, 1 vbo,
                                               7.317 m² dak, bouwjaar 2008
     logistiek   Vossenbeemd 101 Helmond       industriefunctie + kantoorfunctie,
                                               1 vbo, 7.194 m², bouwjaar 1999
     supermarkt  Nieuwe Aamsestraat 44a Elst   winkelfunctie, 2 vbo,
                                               2.053 m², bouwjaar 2006

   DE BAG KENT GEEN 'LOGISTIEKFUNCTIE' EN GEEN 'SUPERMARKTFUNCTIE', en dat is
   geen reden om ze te verzinnen maar wel een reden om op te schrijven wat er
   WEL is gemeten. Een loods van 7.194 m² met een kantoordeel op een
   bedrijventerrein is de vorm van een distributiecentrum; een winkelpand van
   2.053 m² uit 2006 met twee verblijfsobjecten op een winkelpark de vorm van
   een supermarkt. Het TYPE is in beide gevallen onze classificatie van het
   object en geen veld uit een register — en het vastgoedtype bepaalt hier
   alleen de omslag, de toerekeningsregel en de rolteksten, niet één getal.

   DE DRIE POSTEN DIE OP EEN BESTAANDE ROUTE ZIJN GEBOUWD:

     kleine gemeente            Rozendaal (GM0277), dezelfde gebiedsroute als
                                Arnhem maar de kleinste gemeente van Nederland
     woningcorporatie           corporatiebezit MET objectlijst. §33 sluit
                                weigeringen uit, en voorbeeld 03 is er een;
                                dit is het commerciële tegenstuk
     collectief energieproject  intentie 'collectieve-verkenning' op een
                                appartementencomplex
     netcongestieanalyse        intentie 'netcongestieanalyse' op een
                                industriepand

   DE TWEE INTENTIES BESTONDEN AL in `intentie.mjs` en hadden geen enkel
   voorbeeld. Zij veranderen de kernvraag van het document en de rangorde van de
   oplossingen; §33 vraagt precies die twee rapportagesoorten bij naam.

   ──────────────── DE VIJFTIENDE POST: WOONPLAATS, 5 DECEMBER 2026 ───────────
   HIER STOND: "`woonplaats` IS ER NIET BIJ … de BAG gebruikt het woord
   uitsluitend als adresveld. Een woonplaatsroute vraagt eerst een gebiedssoort
   met een grensbron." Die reden is weg omdat de LAAG er is: `GEBIEDSSOORTEN` in
   engine.mjs draagt woonplaats, `GRENSBRON_PER_SOORT` wijst hem naar
   `bag:woonplaats`, en adapters/bag-woonplaats.mjs haalt die grens op.

   VOORBEELD 25 IS DAAROM EEN ECHTE WOONPLAATSRAPPORTAGE EN GEEN GEMEENTE ONDER
   EEN ANDERE NAAM, en dat is gemeten en niet gesteld:

     gemeente Rheden (GM0275)    35.086 panden — uit het gebiedsprofiel
     woonplaats Velp (1500)      12.386 panden — binnen de BAG-woonplaatsgrens

   Hetzelfde document noemt `PDOK BAG WFS (bag:woonplaats)` als bron van die
   grens, naast `bag:pand` voor de telling. Een rapportage over Rheden zou drie
   keer zoveel panden tellen; het verschil is dus in het document te zien.

   DE GEMEENTE STAAT ER APART BIJ, EN DAT MOET. `bag:woonplaats` draagt geen
   gemeentecode, en uit een woonplaatscode is zij niet af te leiden — zie de
   toelichting bij `gebiedsonderwerp()`. Zonder `gemeente` weigert die functie,
   en dan zou dit voorbeeld een weigering zijn in plaats van post 3.
   ============================================================================ */
export const VOORBEELDEN = [
  /* ---- gebied en portefeuille: geen adres, wel een gemeente ---- */
  {
    bestand: '01-gebiedsrapportage-arnhem',
    aanvraag: { vastgoedtype: 'gebied', gemeente: 'Arnhem', rol: 'gemeente', synthetisch: true },
  },
  {
    bestand: '02-bedrijventerrein-arnhem',
    aanvraag: { vastgoedtype: 'bedrijventerrein', gemeente: 'Arnhem', rol: 'parkmanager', synthetisch: true },
  },
  {
    /* ZONDER objectlijst — met opzet. Een corporatierapportage zonder bezit
       is een gemeenterapportage met een andere omslag, en de motor hoort dat
       te weigeren in plaats van tien bladen te vullen. */
    bestand: '03-corporatiebezit-nijmegen-WEIGERT-zonder-objectlijst',
    aanvraag: { vastgoedtype: 'corporatiebezit', gemeente: 'Nijmegen', rol: 'corporatie', synthetisch: true },
  },
  {
    /* MET objectlijst. De 124 regels in dat bestand zijn VERZONNEN en staan op
       straatnamen die in Rotterdam niet bestaan — anders zou 'Proefstraat 188,
       4.135 m² dak' te lezen zijn als een meting aan een bestaand pand. Er
       zitten met opzet een dubbele regel en twee onbruikbare regels in, zodat
       het blad 'Wat wij van uw bestand hebben gemaakt' iets te melden heeft. */
    bestand: '04-portefeuille-rotterdam-MET-objectlijst',
    aanvraag: {
      vastgoedtype: 'portefeuille', gemeente: 'Rotterdam', rol: 'ontwikkelaar', synthetisch: true,
      portefeuille_csv: readFileSync(join(WORTEL, 'data/voorbeeld/portefeuille-voorbeeld.csv'), 'utf8'),
      portefeuille_naam: 'portefeuille-voorbeeld.csv',
    },
  },

  /* ---- kantoor: één pand, en hetzelfde type in een andere rol ---- */
  {
    /* BAG: kantoorfunctie, 1 verblijfsobject. Het dak is van dit pand. */
    bestand: '05-kantoorpand-utrechtseweg-310-arnhem',
    aanvraag: { vastgoedtype: 'kantoorpand', straat: 'Utrechtseweg', huisnummer: 310, plaats: 'Arnhem', rol: 'eigenaar', synthetisch: true },
  },
  {
    /* BAG: kantoorfunctie, 1 verblijfsobject. Zelfde type, andere rol: een
       beheerder beslist niet over het dak en krijgt andere vervolgstappen. */
    bestand: '06-kantoorpand-westblaak-180-rotterdam-beheerder',
    aanvraag: { vastgoedtype: 'kantoorpand', straat: 'Westblaak', huisnummer: 180, plaats: 'Rotterdam', rol: 'beheerder', synthetisch: true },
  },
  {
    /* BAG: kantoorfunctie, 14 verblijfsobjecten — een verzamelgebouw. */
    bestand: '07-kantoorpand-vijzelstraat-68-amsterdam',
    aanvraag: { vastgoedtype: 'kantoorpand', straat: 'Vijzelstraat', huisnummer: 68, plaats: 'Amsterdam', rol: 'ondernemer', synthetisch: true },
  },

  /* ---- de toeschrijvingsregel: zelfde adres, andere vraag, ander antwoord ----
     Van Beethovenstraat 4A-20 is één pand met 30 verblijfsobjecten. Als
     rapportage over één appartement WEIGERT de dakmodule; als rapportage over
     het complex rekent zij het dak toe aan het hele gebouw. Dit paar is het
     bewijs van acceptatiecriterium A1.7 in documentvorm. */
  {
    bestand: '08-individueel-appartement-nijmegen-WEIGERT-dak',
    aanvraag: { vastgoedtype: 'appartement', straat: 'Van Beethovenstraat', huisnummer: '4A-20', postcode: '6521EN', plaats: 'Nijmegen', rol: 'bewoner', synthetisch: true },
  },
  {
    bestand: '09-appartementencomplex-nijmegen',
    aanvraag: { vastgoedtype: 'complex', straat: 'Van Beethovenstraat', huisnummer: '4A-20', postcode: '6521EN', plaats: 'Nijmegen', rol: 'vve_bestuurder', synthetisch: true },
  },
  {
    /* BAG: woonfunctie, 4 verblijfsobjecten. Een kleiner pand, dezelfde regel —
       de weigering hangt niet aan een grens van dertig. */
    bestand: '10-appartement-havenstraat-1-hilversum-WEIGERT-dak',
    aanvraag: { vastgoedtype: 'appartement', straat: 'Havenstraat', huisnummer: 1, plaats: 'Hilversum', rol: 'bewoner', synthetisch: true },
  },
  {
    bestand: '11-vve-van-beethovenstraat-nijmegen',
    aanvraag: { vastgoedtype: 'vve', straat: 'Van Beethovenstraat', huisnummer: '4A-20', postcode: '6521EN', plaats: 'Nijmegen', rol: 'vve_bestuurder', synthetisch: true },
  },

  /* ---- winkel en bijeenkomst ---- */
  {
    /* BAG: winkelfunctie, 8 verblijfsobjecten — meerdere units onder één dak. */
    bestand: '12-winkelcentrum-nieuwe-binnenweg-100-rotterdam',
    aanvraag: { vastgoedtype: 'winkelcentrum', straat: 'Nieuwe Binnenweg', huisnummer: 100, plaats: 'Rotterdam', rol: 'beheerder', synthetisch: true },
  },
  {
    /* BAG: bijeenkomstfunctie, 1 verblijfsobject. */
    bestand: '13-bedrijfspand-kerkstraat-1-cuijk',
    aanvraag: { vastgoedtype: 'bedrijfspand', straat: 'Kerkstraat', huisnummer: 1, plaats: 'Cuijk', rol: 'ondernemer', synthetisch: true },
  },

  /* ---- de weigering. Een voorbeeldenset die alleen geslaagde rapporten toont,
     verzwijgt de helft van wat de motor doet. ONVOLDOENDE_DATA is een geldige
     einduitkomst en hoort er met evenveel recht in. */
  {
    bestand: '14-WEIGERING-onbekende-gemeente',
    aanvraag: { vastgoedtype: 'bedrijfspand', gemeente: 'Middenmeer-aan-de-Vliet', rol: 'ondernemer', synthetisch: true },
  },

  /* ---- de zeven van 5 december 2026; zie de toelichting boven deze lijst ----
     DE NUMMERING LOOPT DOOR EN BEGINT NIET OPNIEUW. De bestandsnamen 01-14
     staan in reviews, in een manifest met SHA-256 per bestand en in de
     basislijn van het bladbeeld; ze hernummeren zou elk van die verwijzingen
     stilzwijgend naar een ander document laten wijzen. */
  {
    /* §33 nr 2 — de kleinste gemeente van Nederland, dezelfde route als 01. */
    bestand: '15-gebiedsrapportage-rozendaal-KLEINE-GEMEENTE',
    aanvraag: { vastgoedtype: 'gebied', gemeente: 'Rozendaal', rol: 'gemeente', synthetisch: true },
  },
  {
    /* §33 nr 6 — BAG: industriefunctie, 1 verblijfsobject, 7.317 m² dak.
       Industriepark Kleefse Waard. */
    bestand: '16-industrie-westervoortsedijk-73-arnhem',
    aanvraag: { vastgoedtype: 'industrie', straat: 'Westervoortsedijk', huisnummer: 73, plaats: 'Arnhem', rol: 'ondernemer', synthetisch: true },
  },
  {
    /* §33 nr 7 — BAG: industriefunctie + kantoorfunctie, 1 verblijfsobject,
       7.194 m² dak, bouwjaar 1999. De BAG kent geen logistiekfunctie; zie de
       toelichting boven deze lijst. */
    bestand: '17-logistiek-vossenbeemd-101-helmond',
    aanvraag: { vastgoedtype: 'logistiek', straat: 'Vossenbeemd', huisnummer: 101, plaats: 'Helmond', rol: 'eigenaar', synthetisch: true },
  },
  {
    /* §33 nr 8 — BAG: winkelfunctie, 2 verblijfsobjecten, 2.053 m² dak,
       bouwjaar 2006, op een winkelpark. */
    bestand: '18-supermarkt-nieuwe-aamsestraat-44a-elst',
    aanvraag: { vastgoedtype: 'supermarkt', straat: 'Nieuwe Aamsestraat', huisnummer: '44a', postcode: '6662NJ', plaats: 'Elst', rol: 'ondernemer', synthetisch: true },
  },
  {
    /* §33 nr 12 — corporatiebezit MET objectlijst. §33 sluit weigeringen
       uitdrukkelijk uit als dekking, en voorbeeld 03 is er een; dit is het
       commerciële tegenstuk op dezelfde route. De 90 regels in dat bestand
       zijn VERZONNEN en staan op straatnamen die in Nijmegen niet bestaan. */
    bestand: '19-corporatiebezit-nijmegen-MET-objectlijst',
    aanvraag: {
      vastgoedtype: 'corporatiebezit', gemeente: 'Nijmegen', rol: 'corporatie', synthetisch: true,
      portefeuille_csv: readFileSync(join(WORTEL, 'data/voorbeeld/corporatiebezit-voorbeeld.csv'), 'utf8'),
      portefeuille_naam: 'corporatiebezit-voorbeeld.csv',
    },
  },
  {
    /* §33 nr 14 — de intentie 'collectieve-verkenning' uit intentie.mjs. Zij
       zet `collectief` als kernoplossing vooraan en verandert daarmee de
       kernvraag van het document. Hetzelfde pand als 09, met een andere vraag:
       dat is het bewijs dat de intentie werkelijk doorwerkt. */
    bestand: '20-collectief-energieproject-van-beethovenstraat-nijmegen',
    aanvraag: {
      vastgoedtype: 'complex', straat: 'Van Beethovenstraat', huisnummer: '4A-20',
      postcode: '6521EN', plaats: 'Nijmegen', rol: 'vve_bestuurder',
      intentie: 'collectieve-verkenning', synthetisch: true,
    },
  },
  {
    /* §33 nr 15 — de intentie 'netcongestieanalyse'. Hetzelfde pand als 16,
       met een andere vraag: `aansluiting` en `peakshaving` als kern. */
    bestand: '21-netcongestieanalyse-westervoortsedijk-73-arnhem',
    aanvraag: {
      vastgoedtype: 'industrie', straat: 'Westervoortsedijk', huisnummer: 73, plaats: 'Arnhem',
      rol: 'ondernemer', intentie: 'netcongestieanalyse', synthetisch: true,
    },
  },

  /* ---- de vijftiende §33-post, 5 december 2026 ----
     22 tot en met 24 zijn de drie niveaudocumenten van `NIVEAUOVERGANGEN`;
     deze set loopt daarom door op 25. Zie de toelichting boven deze lijst. */
  {
    /* §33 nr 3 — de WOONPLAATS, op de route die `GRENSBRON_PER_SOORT` naar
       `bag:woonplaats` wijst.

       WAAROM VELP EN NIET ARNHEM. Woonplaats 1296 is Arnhem en ligt in gemeente
       Arnhem; een rapportage daarover zou náást voorbeeld 01 niets nieuws laten
       zien. Velp (1500) ligt in gemeente Rheden en is één van de vijf
       woonplaatsen daar — precies het geval waarvoor §33 deze post vraagt.

       EN DE CODE IS DE SLEUTEL, NIET DE NAAM. Gemeten op de Locatieserver
       bestaat de woonplaatsnaam 'Velp' twee keer: 1500 in Rheden en 3198 in
       Land van Cuijk. Een voorbeeld op de naam zou dus niet eens eenduidig
       zijn, en dat is de reden dat de grenslaag uitsluitend een code aanneemt. */
    bestand: '25-woonplaats-velp-rheden',
    aanvraag: {
      vastgoedtype: 'gebied', gebiedsoort: 'woonplaats', gebiedscode: '1500',
      /* DE GEMEENTE KOMT UIT DE AANVRAAG. `bag:woonplaats` draagt geen
         gemeentecode; zonder dit veld weigert `gebiedsonderwerp()` met de
         reden, en blijven de netbeheerder, de projecten, de vestigingen en de
         bedrijfstakken leeg. */
      gemeente: 'Rheden', rol: 'gemeente', synthetisch: true,
    },
  },
];

/* ============================================================================
   DE DEKKING VAN §33 — WELK VOORBEELD DEKT WELKE POST, EN WAT NIET
   ----------------------------------------------------------------------------
   WAAROM DEZE TABEL BESTAAT. Het requirementsregister schreef "Vier van de
   vijftien gevraagde typen ontbreken"; een onafhankelijke review mat acht.
   Beide getallen kwamen uit een telling met de hand. Een lezer die "vier"
   leest, plant één sprint voor werk dat twee keer zo groot is.

   DE TABEL IS MACHINELEESBAAR en de poort staat in test/paragraaf33.test.mjs:
   elke post uit `PARAGRAAF33` moet hier staan, elke genoemde bestandsnaam moet
   in `VOORBEELDEN` voorkomen, en een post zonder voorbeeld moet een `reden`
   dragen. Daarmee kan de telling niet meer uit elkaar lopen met de set.

   EEN WEIGERING DEKT NIETS. §33: "Weigeringsrapportages zijn aanvullende
   negatieve tests en tellen niet mee als vervanging voor commerciële
   voorbeeldrapportages." 03 en 14 staan daarom bij geen enkele post.
   ========================================================================== */
export const PARAGRAAF33_DEKKING = Object.freeze({
  grote_gemeente: Object.freeze({ door: ['01-gebiedsrapportage-arnhem'] }),
  kleine_gemeente: Object.freeze({ door: ['15-gebiedsrapportage-rozendaal-KLEINE-GEMEENTE'] }),
  /* GEDEKT SINDS 5 DECEMBER 2026. Deze post droeg als enige van de vijftien een
     `reden`, en die reden noemde een ontbrekende laag. De laag is er nu —
     `GRENSBRON_PER_SOORT.woonplaats` → `bag:woonplaats` — en het voorbeeld is
     gegenereerd: GEREED, 12.386 panden binnen de grens van Velp tegen 35.086 in
     de hele gemeente Rheden. */
  woonplaats: Object.freeze({ door: ['25-woonplaats-velp-rheden'] }),
  bedrijventerrein: Object.freeze({ door: ['02-bedrijventerrein-arnhem'] }),
  kantoorpand: Object.freeze({
    door: [
      '05-kantoorpand-utrechtseweg-310-arnhem',
      '06-kantoorpand-westblaak-180-rotterdam-beheerder',
      '07-kantoorpand-vijzelstraat-68-amsterdam',
    ],
  }),
  industriebedrijf: Object.freeze({ door: ['16-industrie-westervoortsedijk-73-arnhem'] }),
  logistiek_centrum: Object.freeze({ door: ['17-logistiek-vossenbeemd-101-helmond'] }),
  supermarkt: Object.freeze({ door: ['18-supermarkt-nieuwe-aamsestraat-44a-elst'] }),
  individueel_appartement: Object.freeze({
    door: [
      '08-individueel-appartement-nijmegen-WEIGERT-dak',
      '10-appartement-havenstraat-1-hilversum-WEIGERT-dak',
    ],
  }),
  appartementencomplex: Object.freeze({ door: ['09-appartementencomplex-nijmegen'] }),
  vve: Object.freeze({ door: ['11-vve-van-beethovenstraat-nijmegen'] }),
  woningcorporatie: Object.freeze({ door: ['19-corporatiebezit-nijmegen-MET-objectlijst'] }),
  vastgoedportefeuille: Object.freeze({ door: ['04-portefeuille-rotterdam-MET-objectlijst'] }),
  collectief_energieproject: Object.freeze({
    door: ['20-collectief-energieproject-van-beethovenstraat-nijmegen'],
  }),
  netcongestieanalyse: Object.freeze({
    door: ['21-netcongestieanalyse-westervoortsedijk-73-arnhem'],
  }),
});

/* ============================================================================
   DE OVERGANG TUSSEN DE DRIE RAPPORTAGENIVEAUS — §33, SLOTREGEL
   ----------------------------------------------------------------------------
   §33 vraagt: "Genereer tevens representatieve voorbeelden van de overgang
   tussen de drie rapportageniveaus." GEMETEN op 5 december 2026, vóór deze
   ronde: `find uitvoer -iname "*niveau*"` leverde één markdownbestand en twee
   bronbestanden op, en nul documenten. Er bestond geen enkel voorbeeld van een
   niveauovergang.

   EN DE OORZAAK WAS GEEN ONTBREKEND VOORBEELD MAAR EEN ONTBREKENDE AANSLUITING.
   `kansen/niveau2.mjs` leest `ctx?.niveau2 ?? feiten?._niveau2`; gemeten met een
   zoekopdracht over scripts en api werd geen van die twee velden ooit gezet.
   Een rapportage op niveau 2 was daarmee niet te maken — niet omdat de laag
   ontbrak, maar omdat niemand haar vulde. `stelSamen()` neemt het nu aan via
   zijn opties; zie de toelichting daar waarom het in `feiten` moet landen en
   niet in de context.

   DRIE DOCUMENTEN OVER ÉÉN OBJECT, en dat is wat een overgang zichtbaar maakt:
   hetzelfde adres, dezelfde openbare bronnen, en per stap één pakket
   aangeleverde gegevens erbij. GEMETEN VERSCHIL tussen niveau 1 en 2 op Peak
   shaving, hetzelfde adres:

     niveau 1   financieel GEEN_VERBRUIK   gegevens "0 van de 2 benodigde"
     niveau 2   financieel GEEN_PRIJS      gegevens "2 van de 2 benodigde"

   en de drie documenten dragen drie verschillende dataversies, want de
   aangeleverde gegevens horen bij de identiteit van het rapport.

   DE GEGEVENS ZIJN SYNTHETISCH EN ZIJN ZO GEMARKEERD. §33 staat dat
   uitdrukkelijk toe: "Gebruik expliciet gemarkeerde synthetische aanvullende
   klantgegevens voor niveau 2 en niveau 3." Elk document draagt bovendien de
   voorbeeldbanner van `synthetisch: true`, en elk niveau-2-gegeven krijgt in
   de keten `HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT` — het is het gegeven van
   de klant en niet onze meting.

   WAT NIVEAU 3 WEL EN NIET IS. `stand()` komt met deze gegevens op
   `hoogste_niveau: 3`: de vereiste `dakconstructie` wordt vervuld door de
   dakmodule van niveau 1, met het voorbehoud dat een constructieve keuring een
   opname op locatie vraagt. Wat er NIET is, is een module die een businesscase
   RENDERT: `financieel/lekpoort.mjs` schrijft dat zelf op — "op het moment van
   deze meting rendert geen enkele module een businesscase". Het niveau-3-
   document verschilt daarom van het niveau-2-document in zijn gegevensas en
   zijn dataversie, en niet in een extra blad met bedragen. Dat is eerlijk
   opgeschreven in plaats van opgevuld.
   ========================================================================== */
export const NIVEAUOVERGANGEN = Object.freeze({
  /* Hetzelfde adres als voorbeeld 16: BAG industriefunctie, 7.317 m² dak. Een
     groot industriepand is het geval waar een verdieping het meeste verschil
     maakt — er is verbruik, er is dak en er is een grootverbruikaansluiting. */
  aanvraag: Object.freeze({
    vastgoedtype: 'industrie', straat: 'Westervoortsedijk', huisnummer: 73, plaats: 'Arnhem',
    rol: 'ondernemer', synthetisch: true,
  }),
  stappen: Object.freeze([
    Object.freeze({
      niveau: 1,
      bestand: '22-niveauovergang-1-eerste-energieanalyse',
      /* NIVEAU 1 VRAAGT NIETS. `NIVEAUVEREISTEN[1]` is een lege lijst: de
         eerste analyse komt volledig uit openbare registers. */
      niveau2: null,
      wat: 'uitsluitend openbare registers; de aanvrager levert niets aan',
    }),
    Object.freeze({
      niveau: 2,
      bestand: '23-niveauovergang-2-individuele-verdieping',
      /* PRECIES DE VIER VEREISTEN VAN `NIVEAUVEREISTEN[2]` — jaarnota,
         kwartierdata, transportvermogen en installaties — en niets meer. Een
         pakket dat ook de niveau-3-gegevens al meeneemt, laat de overgang
         niet zien. */
      niveau2: Object.freeze({
        aansluiting: 'grootverbruik_tot_1750kVA',
        transportvermogen_kw: 1250,
        energiefacturen: Object.freeze({
          naam: 'SYNTHETISCH-jaarnota-2026.pdf', soort: 'application/pdf', bytes: 240000,
        }),
        kwartierdata: Object.freeze({
          naam: 'SYNTHETISCH-kwartierdata-2026.csv', soort: 'text/csv', bytes: 1200000,
          regels: 35040,
        }),
        klimaatinstallaties: Object.freeze([
          Object.freeze({ soort: 'luchtbehandeling', bouwjaar: 2008, vermogen_kw: 180 }),
        ]),
      }),
      wat: 'jaarnota, kwartierdata, transportvermogen en installaties — de vier vereisten van '
        + 'NIVEAUVEREISTEN[2]',
    }),
    Object.freeze({
      niveau: 3,
      bestand: '24-niveauovergang-3-businesscase',
      /* DE VIER VEREISTEN VAN `NIVEAUVEREISTEN[3]`: kwartierdata en
         transportvermogen staan er al, `bestaande_opwek` komt hier bij, en
         `dakconstructie` wordt vervuld door de dakmodule van niveau 1 — met
         het voorbehoud dat `stand()` erbij levert. */
      niveau2: Object.freeze({
        aansluiting: 'grootverbruik_tot_1750kVA',
        transportvermogen_kw: 1250,
        jaarverbruik_kwh: 1850000,
        teruglevering_kwh: 0,
        bestaande_zonnepanelen: 0,
        ems_aanwezig: false,
        energiefacturen: Object.freeze({
          naam: 'SYNTHETISCH-jaarnota-2026.pdf', soort: 'application/pdf', bytes: 240000,
        }),
        kwartierdata: Object.freeze({
          naam: 'SYNTHETISCH-kwartierdata-2026.csv', soort: 'text/csv', bytes: 1200000,
          regels: 35040,
        }),
        klimaatinstallaties: Object.freeze([
          Object.freeze({ soort: 'luchtbehandeling', bouwjaar: 2008, vermogen_kw: 180 }),
        ]),
        elektrificatieplannen: Object.freeze([
          Object.freeze({ wat: 'elektrische heftrucks', jaar: 2028, extra_vermogen_kw: 150 }),
        ]),
      }),
      wat: 'daarbij jaarverbruik, teruglevering, bestaande opwek en elektrificatieplannen; '
        + 'dakconstructie komt uit de dakmodule van niveau 1',
    }),
  ]),
});

/** De tekst van een gerenderd document, zonder stijl en zonder markup. */
function platteTekstUit(html) {
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ');
}

/**
 * Een bestandsnaam die niet uit zijn map kan ontsnappen.
 * `--naam "../../ontsnapt"` schreef buiten de doelmap; zodra de naam uit een
 * aanvraag komt is dat een willekeurige bestandsschrijving.
 */
export function veiligeNaam(n) {
  const schoon = String(n || 'rapport')
    .replace(/[^\w.-]+/g, '-')
    .replace(/\.{2,}/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 120);
  return schoon || 'rapport';
}

async function een(aanvraag, bestandRuw, map, opties, niveau2 = null) {
  const bestand = veiligeNaam(bestandRuw);
  const zonder = String(vlag('zonder', '') || '').split(',').map((s) => s.trim()).filter(Boolean);
  const { rapport, feiten, bewaarMomentopname } = await maakRapport(aanvraag, {
    uit: zonder, momentopnameMap: join(map, 'momentopnamen'), niveau2,
  });

  /* TWEE PASSEN. Eerst laat de browser de werkelijke hoogte van elke sectie
     meten, daarna pakt de opmaak met die getallen. Zonder browser valt hij
     terug op de schatting — met een PDF-poort die alsnog meldt als dat misgaat. */
  let gemeten = null;
  if (!opties.geenPdf) {
    try { gemeten = await meetSectiehoogtes(meetHtml(rapport)); }
    catch (e) { process.stderr.write(`(meting mislukt, schatting gebruikt: ${e.message}) `); }
  }

  bewaarMomentopname(gemeten);
  const { html, bladen } = renderHtml(rapport, { metTelling: true, gemeten });
  mkdirSync(map, { recursive: true });
  const htmlPad = join(map, `${bestand}.html`);

  /* DE LEKPOORT DRAAIT VÓÓR HET SCHRIJVEN, en dat is het hele punt.

     De taalpoort en de licentiepoort draaien hieronder NA het wegschrijven, en
     voor die twee is dat onschuldig: zij rapporteren over een document dat
     mag bestaan. Voor een LEKPOORT is die volgorde fataal — zodra een intern
     bedrag op schijf staat, is het lek onomkeerbaar, en een melding achteraf
     verandert daar niets aan.

     De poort bestond al in scripts/rapport/financieel/lekpoort.mjs en werd
     door GEEN ENKELE aanroeper gebruikt; de koptekst van financieel/index.mjs
     beschreef de naad tot op de ankers. Een poort die niemand aanroept, is
     geen poort. Dit is de aansluiting. */
  const json = JSON.stringify(rapport, null, 2);
  const lek = toetsLek({ rapport, html, json, naam: bestand });
  const lekUitslag = (lek.bevindingen || []).length
    ? `FAIL — ${lek.bevindingen.length} bevinding(en)`
    : `PASS (${lek.getoetst?.zones ?? 0} zones)`;
  if ((lek.bevindingen || []).length) {
    /* Niets wegschrijven. Ook de bijlage en de JSON niet: die dragen dezelfde
       rekenopbouw, en een bijlage wordt juist minder vaak gelezen. */
    return {
      bestand, status: 'GEWEIGERD_LEKPOORT',
      lekbevindingen: lek.bevindingen,
      fout: `de lekpoort vond ${lek.bevindingen.length} bevinding(en); er is niets weggeschreven`,
    };
  }
  writeFileSync(htmlPad, html);

  /* DE TECHNISCHE BIJLAGE, als er modules zijn die er een hebben. Een apart
     document en niet een hoofdstuk: §28 vraagt dat hij afzonderlijk
     beschikbaar kan zijn, en een inkoper die alleen de onderbouwing wil,
     hoeft dan niet het hele kernrapport door te sturen. */
  let bijlagePad = null;
  let bijlageBladen = 0;
  if (heeftBijlage(rapport)) {
    /* Een EIGEN meting voor de bijlage: haar sectiesleutels komen in de
       meting van het kernrapport niet voor. */
    let gemetenBijlage = null;
    if (!opties.geenMeting && vindBrowser()) {
      try { gemetenBijlage = await meetSectiehoogtes(meetHtml(rapport, { bijlage: true })); }
      catch { gemetenBijlage = null; }
    }
    const b = renderHtml(rapport, { metTelling: true, gemeten: gemetenBijlage, bijlage: true });
    bijlagePad = join(map, `${bestand}-bijlage.html`);
    bijlageBladen = b.bladen;
    /* NAAD 2: een EIGEN aanroep en niet meeliften op de uitslag van het
       kernrapport. De bijlage draagt juist de rekenopbouw en wordt minder
       vaak gelezen — precies het document waarin een lek lang onopgemerkt
       blijft. */
    const lekBijlage = toetsLek({ rapport, html: b.html, naam: `${bestand}-bijlage` });
    if ((lekBijlage.bevindingen || []).length) {
      return {
        bestand, status: 'GEWEIGERD_LEKPOORT',
        lekbevindingen: lekBijlage.bevindingen,
        fout: `de lekpoort vond ${lekBijlage.bevindingen.length} bevinding(en) in de bijlage`,
      };
    }
    writeFileSync(bijlagePad, b.html);
  }
  writeFileSync(join(map, `${bestand}.json`), json);

  /* De taalpoort toetst nu OOK de tekst die alleen in de renderer bestaat:
     de inleiding, de verantwoordingsbladen en de drie grenzen. Die ontbraken,
     en een mutatie die daar een verkoopzin neerzette bleef groen. */
  const t = toets(rapport, [platteTekstUit(html)]);
  const lic = toetsLicenties(rapport, html);

  /* ==========================================================================
     §30 · DE LENGTE TEGEN DE BAND, MET DE MAAT VAN DE VULLER ZELF
     --------------------------------------------------------------------------
     `keur-bladen.mjs` doet deze meting ook, maar met de inhoudshoogte die uit
     de PDF te lezen is: van de bovenmarge tot het laagste woord boven de
     voetband, per blad opgeteld. Die maat telt het wit TUSSEN de blokken mee en
     het wit ONDER het laatste blok niet, en zij loopt dus beide kanten op.
     GEMETEN op de voorbeeldenset van 5 december 2026, filler-maat min PDF-maat
     over de zestien documenten met een band: van −51 tot +46 mm. Op deze set
     geven beide maten alle zestien hetzelfde oordeel, maar de marge is klein —
     voorbeeld 02 staat op 1.926/239 = 8,06 bladen — en een verschil van tien
     millimeter kan `minimumVuller` een blad laten verschuiven.

     HIER IS DIE PDF-MAAT NIET NODIG. Op dit punt staat de browsermeting klaar
     waarmee de bladvuller zelf heeft gerekend, en dat is dezelfde tabel waarop
     hij zijn indeling baseert. `budgetMm` blijft het fysieke TEKSTVLAK — de
     vraag "past dit fysiek in de band" verandert niet — en `vullerBudgetMm`
     zegt erbij of DEZE vuller die band kan halen.

     Zonder browsermeting draagt `plan.inhoudMm` null, en dan zegt
     `bandhaalbaarheid()` NIET_GEMETEN in plaats van een oordeel op een
     schatting. */
  /* EEN WEIGERING HEEFT GEEN BLADPLAN. `renderHtml()` levert daar één blad met
     een uitleg en geen modules; `sectiesVoor()` erop toepassen zou over een
     leeg rapportobject lopen. Een weigering telt in §30 ook niet mee — zie
     `VOORBEELDEN` en §33. */
  const plan = rapport.status === 'ONVOLDOENDE_DATA'
    ? null : bladplanVoor(rapport, { gemeten });
  const band = plan && bandhaalbaarheid(aanvraag.vastgoedtype, {
    inhoudMm: plan.inhoudMm,
    budgetMm: BLADVLAK_BUDGET_MM,
    bladen: plan.bladen,
    vullerBudgetMm: BLADVULLER_BUDGET_MM,
  });

  const r = {
    bestand, type: aanvraag.vastgoedtype, status: rapport.status,
    bladplan: plan && {
      bladen: plan.bladen, inhoudMm: plan.inhoudMm, witMm: plan.witMm,
      splitsprijsMm: plan.splitsprijsMm, verspildMm: plan.verspildMm,
      budgetMm: plan.budgetMm,
    },
    band: band && {
      oordeel: band.oordeel, grens: band.grens, minimum: band.minimum,
      minimumVuller: band.minimumVuller, teVerplaatsenMm: band.teVerplaatsenMm,
      waarom: band.waarom,
    },
    licentiepoort: lic.ok ? `PASS (${lic.bronnen.length} bronnen)` : `FAIL — ${lic.bevindingen.length} bevinding(en)`,
    licentiebevindingen: lic.bevindingen,
    lekpoort: lekUitslag,
    lekbevindingen: lek.bevindingen || [],
    dataversie: rapport.dataversie,
    modules: (rapport.modules || []).map((m) => `${m.sleutel}=${m.status}`),
    taalpoorten: t.ok ? `PASS (${t.getoetst} tekstdelen)` : `FAIL — ${t.bevindingen.map((b) => b.code).join(', ')}`,
    bevindingen: t.bevindingen,
    html: htmlPad, feiten,
    /* HET RAPPORTOBJECT REIST MEE voor het niveauoverzicht hieronder:
       `stand()` leest welke MODULES gereed zijn, want `dakconstructie` wordt
       door de dakmodule vervuld en niet door een aangeleverd gegeven. Zonder
       het rapport zou dat overzicht niveau 3 onhaalbaar noemen op een document
       waarin het dak wél is gemeten. */
    rapportObject: rapport,
    /* DE GEGEVENSAS VAN DE KANSENMATRIX, als gemeten gevolg van aanleveren.
       Dit is geen tweede matrix: `kansenVoorRapport()` is dezelfde ingang die
       het kansenblad en blad 1 gebruiken. */
    gegevensas: (() => {
      /* DE CONTEXT KOMT UIT `bouwContext()` EN WORDT HIER NIET NAGEBOUWD. Mijn
         eerste versie zette de velden met de hand uit het rapportobject; dat
         object draagt `typelabel` en niet `entiteit`, dus `ctx.entiteit` werd
         null en de matrix kwam op "0 van 12" bij alle drie de niveaus — een
         meting die niets meet. Dit is dezelfde fout als een tweede
         modulevolgorde naast het contract. */
      const { kansen } = kansenVoorRapport(feiten, bouwContext(feiten, {
        generatiedatum: rapport.generatiedatum,
      }));
      /* HET VELD HEET `data` EN NIET `gegevens`, en dat is gemeten: mijn
         eerste versie las `k.gegevens?.volledig` en kwam op nul bij alle drie
         de niveaus — een getal dat er geloofwaardig uitzag en niets meette.
         De gegevensas staat in `k.data` (`{heeft, van, volledig, tekst}`). */
      return {
        totaal: kansen.length,
        volledig: kansen.filter((k) => k.data?.volledig === true).length,
        gegevens: kansen.reduce((n, k) => n + (k.data?.heeft || 0), 0),
        benodigd: kansen.reduce((n, k) => n + (k.vervolggegevens || []).length, 0),
      };
    })(),
  };

  if (!opties.geenPdf) {
    const pdfPad = join(map, `${bestand}.pdf`);
    const { meting, bevindingen } = await naarPdf(resolve(htmlPad), resolve(pdfPad), { verwachteBladen: bladen });
    r.pdf = pdfPad;
    r.pdfmeting = meting;
    r.pdfbevindingen = bevindingen;
    r.bladen = bladen;

    if (bijlagePad) {
      const bPdf = join(map, `${bestand}-bijlage.pdf`);
      const b = await naarPdf(resolve(bijlagePad), resolve(bPdf), { verwachteBladen: bijlageBladen });
      r.bijlagePdf = bPdf;
      r.bijlagemeting = b.meting;
      /* De bijlage doorloopt DEZELFDE PDF-keuring als het kernrapport. Een
         bijlage die overloopt is net zo kapot; hij wordt alleen minder vaak
         gelezen, en dat is precies waarom een poort hem moet bewaken. */
      r.pdfbevindingen = [...r.pdfbevindingen, ...b.bevindingen.map((x) => `bijlage: ${x}`)];
      r.bijlageBladen = bijlageBladen;
    }
  }
  return r;
}

/* ============================================================================
   DE DOCUMENTEN VAN NIVEAU 2 EN NIVEAU 3 — DEZELFDE POORTEN, DEZELFDE ORDE
   ----------------------------------------------------------------------------
   `een()` hierboven maakt een rapport uit een AANVRAAG. Deze functie legt een
   AL SAMENGESTELD document vast: een niveau-2-, niveau-3- of offertedocument uit
   `niveaudocument.mjs`. De rest is identiek en met opzet identiek:

     1. de browsermeting (twee passen, zoals het kernrapport);
     2. `toetsLek()` VÓÓR de eerste wegschrijving — NAAD 1, en voor een
        businesscase geldt die naad zwaarder dan voor een rapportage, want hier
        gaan bedragen de deur uit;
     3. schrijven;
     4. de taalpoort en de licentiepoort erna;
     5. de PDF met zijn bladpoort.

   WAAROM DIT EEN TWEEDE FUNCTIE IS EN GEEN PARAMETER OP `een()`. Die functie
   draagt de drie ankers die `financieel/test/naden.test.mjs` op NAAD 1 pint
   (`writeFileSync(htmlPad, html)`, de bijlage, en de JSON-regel) en meet hun
   ONDERLINGE ORDE met `indexOf` — de eerste treffer. Een herschikking van
   `een()` om er een document in te kunnen schuiven, verplaatst die ankers en
   laat een poort vallen op een refactor in plaats van op een lek. De
   variabelenamen hieronder zijn daarom bewust ANDERS (`docHtmlPad`, `docLek`),
   zodat de ankers van NAAD 1 naar één plaats blijven wijzen.

   GEEN BANDMETING. §8 geeft paginadoelen voor zes RAPPORTAGEsoorten en noemt
   een businesscase of een offerte niet; `bandhaalbaarheid()` wordt hier dus niet
   aangeroepen. Het BLADPLAN wel — dat is een meting en geen streefwaarde.
   ========================================================================== */
async function legDocumentVast(doc, bestandRuw, map, opties, soort, { register = null } = {}) {
  const bestand = veiligeNaam(bestandRuw);

  let gemeten = null;
  if (!opties.geenPdf) {
    try { gemeten = await meetSectiehoogtes(meetHtml(doc, { soort, register })); }
    catch (e) { process.stderr.write(`(meting mislukt, schatting gebruikt: ${e.message}) `); }
  }

  const uit = renderHtml(doc, { metTelling: true, gemeten, soort, register });
  mkdirSync(map, { recursive: true });
  const docHtmlPad = join(map, `${bestand}.html`);

  /* NAAD 1, hier opnieuw: de lekpoort VÓÓR de eerste schrijfactie. */
  const docJson = JSON.stringify(doc, null, 2);
  const docLek = toetsLek({ rapport: doc, html: uit.html, json: docJson, naam: bestand });
  if ((docLek.bevindingen || []).length) {
    return {
      bestand, status: 'GEWEIGERD_LEKPOORT',
      lekbevindingen: docLek.bevindingen,
      fout: `de lekpoort vond ${docLek.bevindingen.length} bevinding(en); er is niets weggeschreven`,
    };
  }
  writeFileSync(docHtmlPad, uit.html);
  writeFileSync(join(map, `${bestand}.json`), docJson);

  const t = toets(doc, [platteTekstUit(uit.html)]);
  const lic = toetsLicenties(doc, uit.html);
  const plan = bladplanVoor(doc, { gemeten, soort });

  const r = {
    bestand,
    type: doc.vastgoedtype || null,
    documentsoort: soort,
    status: doc.status,
    bladplan: {
      bladen: plan.bladen, inhoudMm: plan.inhoudMm, witMm: plan.witMm,
      splitsprijsMm: plan.splitsprijsMm, verspildMm: plan.verspildMm, budgetMm: plan.budgetMm,
    },
    /* GEEN BAND: §8 noemt voor deze documentsoorten geen paginadoel. `null` is
       hier NIET GEMETEN en nooit "gehaald". */
    band: null,
    licentiepoort: lic.ok ? `PASS (${lic.bronnen.length} bronnen)` : `FAIL — ${lic.bevindingen.length} bevinding(en)`,
    licentiebevindingen: lic.bevindingen,
    lekpoort: (docLek.bevindingen || []).length
      ? `FAIL — ${docLek.bevindingen.length} bevinding(en)`
      : `PASS (${docLek.getoetst?.zones ?? 0} zones)`,
    lekbevindingen: docLek.bevindingen || [],
    dataversie: doc.dataversie,
    modules: (doc.modules || []).map((m) => `${m.sleutel}=${m.status}`),
    taalpoorten: t.ok ? `PASS (${t.getoetst} tekstdelen)` : `FAIL — ${t.bevindingen.map((b) => b.code).join(', ')}`,
    bevindingen: t.bevindingen,
    html: docHtmlPad,
    prijsstaat: doc.financieel_klant?.goedkeuring?.staat || null,
  };

  if (!opties.geenPdf) {
    const pdfPad = join(map, `${bestand}.pdf`);
    const { meting, bevindingen } = await naarPdf(resolve(docHtmlPad), resolve(pdfPad), { verwachteBladen: uit.bladen });
    r.pdf = pdfPad;
    r.pdfmeting = meting;
    r.pdfbevindingen = bevindingen;
    r.bladen = uit.bladen;
  }
  return r;
}

async function hoofd() {
  const map = resolve(String(vlag('map', join(WORTEL, 'uitvoer', 'rapporten'))));
  const opties = { geenPdf: heeft('geen-pdf') };

  if (!opties.geenPdf && !vindBrowser()) {
    console.error('Geen browser gevonden voor de PDF-stap. Draai met --geen-pdf of zet CHROME_PAD.');
    process.exit(2);
  }

  if (heeft('uit')) {
    const { rapport, gemeten } = uitMomentopname(resolve(String(vlag('uit'))));
    const html = renderHtml(rapport, { gemeten });
    mkdirSync(map, { recursive: true });
    const p = join(map, `herbouw-${rapport.dataversie}.html`);
    writeFileSync(p, html);
    console.log(`herbouwd uit momentopname · dataversie ${rapport.dataversie} · ${p}`);
    return;
  }

  /* ==========================================================================
     `--niveaudocumenten` — HET DOCUMENT VAN NIVEAU 2 EN NIVEAU 3
     --------------------------------------------------------------------------
     G-1259d19d: er was geen rapportagedocument voor niveau 2 en niveau 3.
     `--niveauovergangen` hierboven maakt drie NIVEAU-1-rapportages over één
     object met per stap een groter gegevenspakket — dat is de OVERGANG. Wat
     ontbrak is het document dat bij niveau 2 en 3 zelf hoort: de individuele
     energieanalyse en de businesscase.

     DEZELFDE GEGEVENS, DEZELFDE AANVRAAG. Deze route gebruikt het pakket van
     stap 3 uit `NIVEAUOVERGANGEN` en bouwt daar `businesscase()` op; de twee
     documenten komen uit `niveaudocument.mjs` en gaan door `legDocumentVast()`,
     dat dezelfde poorten in dezelfde orde draait als een kernrapport.

     WAT ER MET HET ECHTE PRIJSREGISTER UITKOMT, en dat is geen tekortkoming
     maar de regel van §3: het register draagt geen `goedkeuring` op de wortel,
     dus levert `rekenMetGoedkeuring()` weigeringen en staat er in de
     businesscase GEEN bedrag — met de reden en de prijsversie erbij. De
     technische dimensionering staat er volledig in. Zodra de directie de
     prijslijst vaststelt, draagt hetzelfde document de bedragen.

     GEEN OFFERTEDOCUMENT LANGS DEZE WEG. Een offerte vraagt een CRM-deal en
     twee menselijke goedkeuringen met naam; die verzinnen om een voorbeeld te
     kunnen maken zou precies het verzinsel zijn dat §3 verbiedt.
     `offertedocument()` is er en wordt in
     `scripts/rapport/test/niveaudocument.test.mjs` end-to-end gerenderd met
     uitdrukkelijk SYNTHETISCHE namen en prijzen.
     ====================================================================== */
  if (heeft('niveaudocumenten')) {
    const stap = NIVEAUOVERGANGEN.stappen[NIVEAUOVERGANGEN.stappen.length - 1];
    const { rapport } = await maakRapport(NIVEAUOVERGANGEN.aanvraag, {
      momentopnameMap: join(map, 'momentopnamen'), niveau2: stap.niveau2,
    });
    if (rapport.status !== 'GEREED') {
      console.error(`het basisrapport kwam niet GEREED: ${rapport.waarom}`);
      process.exit(2);
    }
    const bc = businesscase({ rapport, gegevens: stap.niveau2, op: rapport.generatiedatum });
    if (!bc.ok) {
      console.error(`er is geen bruikbare businesscase: ${bc.waarom}`);
      process.exit(2);
    }

    /* ======================================================================
       EIGEN NAMEN, EN DAT IS GEEN SMAAK MAAR EEN GEMETEN NOODZAAK
       ----------------------------------------------------------------------
       `scripts/rapport/test/lekpoortnaad.test.mjs` en
       `financieel/test/naden.test.mjs` zoeken de exitcodefilter van de
       voorbeeldenlus met een EERSTE-TREFFER-patroon op haar brontekst. Een
       tweede lus hierboven met dezelfde variabelenamen neemt dat anker over,
       en dan meet de poort de verkeerde filter. Gemeten op 6 december 2026:
       beide toetsen vielen daar twee keer op om.

       DE TWEEDE KEER WAS DEZE TOELICHTING ZELF. Nadat de namen waren
       veranderd, viel de toets opnieuw om — op een regel met het anker
       VOLUIT IN DIT COMMENTAAR. Dat is de val die in deze repository op
       `zonderCommentaar()` staat, maar dan van de andere kant: niet een poort
       die zijn eigen beschrijving leest, maar een beschrijving die iemand
       anders zijn poort laat mislezen. Het anker staat hier daarom niet meer
       letterlijk.

       De namen hieronder zijn eigen; de poortlogica is dezelfde.
       ================================================================== */
    const documentuitslagen = [];
    for (const [maker, naam, soort] of [
      [niveau2Document, '26-niveau2-individuele-energieanalyse', DOCUMENTSOORT.NIVEAU2],
      [businesscaseDocument, '27-niveau3-businesscase', DOCUMENTSOORT.BUSINESSCASE],
    ]) {
      process.stderr.write(`· ${naam} … `);
      const doc = maker(rapport, bc, { op: rapport.generatiedatum });
      if (!doc.ok) {
        console.error(`\n${naam}: ${doc.waarom}`);
        process.exit(2);
      }
      documentuitslagen.push(await legDocumentVast(doc, naam, map, opties, soort));
      process.stderr.write('klaar\n');
    }

    console.log('');
    console.log('NIVEAUDOCUMENTEN — niveau 2 en niveau 3 over één object');
    for (const u of documentuitslagen) {
      console.log(`  ${u.bestand}`);
      /* EEN GEWEIGERD DOCUMENT HEEFT GEEN BLADPLAN. Die uitslag draagt `fout`
         en `lekbevindingen` en verder niets — hem als een geslaagde uitslag
         afdrukken levert een leesfout op een echte weigering. */
      if (u.fout) {
        console.log(`      ${u.status}: ${u.fout}`);
        for (const b of (u.lekbevindingen || []).slice(0, 6)) {
          console.log(`      ${b.code} op ${b.waar}: ${String(b.waarom || b.wat || '').slice(0, 160)}`);
        }
        continue;
      }
      console.log(`      documentsoort ${u.documentsoort} · ${u.bladen ?? u.bladplan.bladen} bladen · nummer ${u.dataversie}`);
      console.log(`      taalpoorten ${u.taalpoorten} · licentiepoort ${u.licentiepoort} · lekpoort ${u.lekpoort}`);
      console.log(`      prijsstaat ${u.prijsstaat ?? 'NIET VAN TOEPASSING (niveau 2 draagt geen bedrag)'}`);
      if ((u.pdfbevindingen || []).length) {
        for (const b of u.pdfbevindingen) console.log(`      PDF: ${b}`);
      }
    }
    const stukDocumenten = documentuitslagen.filter((u) => u.status !== 'GEREED'
      || u.status === 'GEWEIGERD_LEKPOORT'
      || (u.bevindingen || []).length || (u.licentiebevindingen || []).length
      || (u.lekbevindingen || []).length || (u.pdfbevindingen || []).length);
    console.log('');
    console.log(`EINDOORDEEL = ${stukDocumenten.length ? 'FAIL' : 'PASS'}  (${documentuitslagen.length} documenten, ${stukDocumenten.length} met bevindingen)`);
    process.exit(stukDocumenten.length ? 1 : 0);
  }

  /* ==========================================================================
     DE DRIE NIVEAUDOCUMENTEN OVER ÉÉN OBJECT — §33, SLOTREGEL
     --------------------------------------------------------------------------
     Zie de toelichting bij `NIVEAUOVERGANGEN`. Hier staan alleen de drie
     aanroepen en het overzicht; de gegevens staan daar, bij elkaar, zodat een
     lezer de drie pakketten naast elkaar ziet.
     ====================================================================== */
  const taken = heeft('niveauovergangen')
    ? NIVEAUOVERGANGEN.stappen.map((s) => ({
      bestand: s.bestand, aanvraag: NIVEAUOVERGANGEN.aanvraag, niveau2: s.niveau2, stap: s,
    }))
    : heeft('voorbeelden')
    ? VOORBEELDEN
    : [{
        bestand: String(vlag('naam', 'rapport')),
        aanvraag: {
          vastgoedtype: String(vlag('type', 'bedrijfspand')),
          /* De ROL stuurt de toerekening (wie beschikt over het dak) en de
             vervolgstappen. Hij ontbrak hier, en dus kon via de CLI geen
             rapport gemaakt worden zoals de aanvraagpagina het aanlevert —
             twee ingangen naar dezelfde motor met een ander aanbod. */
          rol: vlag('rol') || undefined,
          doelstelling: vlag('doelstelling') || undefined,
          /* De INHOUD van de objectlijst, niet het pad. De engine leest geen
             bestanden op aanwijzing van een aanvraag — zie de toelichting in
             `verzamelFeiten()`. Hier, in een opdracht die de gebruiker zelf
             intypt, is lezen van schijf wél op zijn plaats. */
          portefeuille_csv: vlag('portefeuille')
            ? readFileSync(resolve(String(vlag('portefeuille'))), 'utf8') : undefined,
          portefeuille_naam: vlag('portefeuille') ? basename(String(vlag('portefeuille'))) : undefined,
          gemeente: vlag('gemeente') || undefined,
          /* WAAROVER DE GEBIEDSRAPPORTAGE GAAT. Deze twee velden staan sinds de
             wijk- en buurtronde in `AANVRAAGVELDEN` en waren via de CLI niet te
             zetten: elke opdrachtregelrapportage ging dus over een hele
             gemeente, ook nadat `gebiedsonderwerp()` er een soort bij kon
             nemen. Een route die alleen via `--voorbeelden` bereikbaar is, is
             met de hand niet na te meten — en voor de woonplaats was dat de
             enige manier om één document te maken in plaats van tweeëntwintig. */
          gebiedsoort: vlag('gebiedsoort') || undefined,
          gebiedscode: vlag('gebiedscode') ? String(vlag('gebiedscode')) : undefined,
          plaats: vlag('plaats') || undefined,
          /* ══ `--terrein` — WELK BEDRIJVENTERREIN ═══════════════════════════
             GEMETEN GAT, 8 december 2026. `bedrijventerrein` staat sinds
             6 december in AANVRAAGVELDEN, api/rapport/aanvraag.js neemt het
             over bij precies dit vastgoedtype en leadmapping.js zet het in de
             lead met een eigen signaal — maar via deze CLI was het niet te
             zetten. Gevolg: `--type bedrijventerrein --gemeente Arnhem` kon
             alleen ZONDER terrein, en dat is precies de aanvraag waarvan de
             terreinmodule zegt "deze gemeente heeft vijftien
             bedrijventerreinen en de aanvraag noemt er geen".

             Daarmee was de vraag of een terreinrapportage werkelijk van een
             gebiedsrapportage verschilt, met de hand niet na te meten — en
             een route die alleen via de API bereikbaar is, is geen route die
             iemand kan toetsen. */
          bedrijventerrein: vlag('terrein') || undefined,
          straat: vlag('straat') || undefined,
          huisnummer: vlag('huisnummer') || undefined,
          postcode: vlag('postcode') || undefined,
          synthetisch: heeft('synthetisch'),
          /* ZOEKINTENTIE EN KWALIFICATIE, zoals de aanvraagpagina ze meestuurt.
             Zonder deze twee kon via de CLI geen rapportage worden gemaakt die
             gelijk is aan wat een bezoeker krijgt, en dus ook geen vergelijking
             van hetzelfde pand onder een andere intentie of met andere
             antwoorden. `schoonKwalificatie()` in de engine weigert hier
             evengoed een verboden veld — de CLI is geen achterdeur. */
          intentie: vlag('intentie') || undefined,
          kwalificatie: vlag('kwalificatie')
            ? JSON.parse(String(vlag('kwalificatie')))
            : undefined,
          ...(vlag('adres') ? ontleedAdres(String(vlag('adres'))) : {}),
        },
      }];

  const uitslagen = [];
  for (const t of taken) {
    process.stderr.write(`· ${t.bestand} … `);
    try {
      const r = await een(t.aanvraag, t.bestand, map, opties, t.niveau2 || null);
      if (t.stap) r.stap = t.stap;
      uitslagen.push(r);
      process.stderr.write(`${r.status} · ${r.taalpoorten}${r.pdf ? ` · PDF ${(r.pdfmeting.bytes / 1024).toFixed(0)} kB, ${r.pdfmeting.paginas} pagina's` : ''}\n`);
    } catch (e) {
      uitslagen.push({ bestand: t.bestand, status: 'FOUT', fout: String(e.message) });
      process.stderr.write(`FOUT — ${e.message}\n`);
    }
  }

  console.log('');
  console.log('RAPPORT-ENGINE — UITSLAG');
  for (const u of uitslagen) {
    console.log(`\n### ${u.bestand}`);
    console.log(`  status      ${u.status}${u.fout ? ` — ${u.fout}` : ''}`);
    if (u.dataversie) console.log(`  dataversie  ${u.dataversie}`);
    if (u.modules) console.log(`  modules     ${u.modules.join('  ')}`);
    if (u.taalpoorten) console.log(`  taalpoorten ${u.taalpoorten}`);
    /* §30, met de maat van de vuller zelf. `verspild` is wit PLUS de prijs van
       het splitsen; dat is de post die over bladen beslist, en zij is met opzet
       niet samengevat tot "wit". */
    if (u.bladplan && u.band) {
      const g = u.band.grens;
      console.log(
        `  §30-lengte  ${u.bladplan.bladen} inhoudsbladen`
        + `${g ? ` · band ${g.min}-${g.max}` : ' · geen band in §30'}`
        + ` · inhoud ${u.bladplan.inhoudMm == null ? 'NIET GEMETEN' : `${Math.round(u.bladplan.inhoudMm)} mm`}`
        + ` · verspild ${u.bladplan.verspildMm == null ? 'NIET GEMETEN' : `${Math.round(u.bladplan.verspildMm)} mm`}`
        + ` (wit ${Math.round(u.bladplan.witMm)} + splitsprijs ${u.bladplan.splitsprijsMm == null ? '?' : Math.round(u.bladplan.splitsprijsMm)})`
        + ` · ${u.band.oordeel}`,
      );
      if (u.band.teVerplaatsenMm > 0) {
        console.log(`              ${u.band.teVerplaatsenMm} mm hoort naar de technische bijlage — ${u.band.waarom}`);
      }
    }
    if (u.licentiepoort) console.log(`  licenties   ${u.licentiepoort}`);
    /* De lekpoort hoort naast de andere twee te staan. Een poort die alleen
       bij een treffer iets zegt, is voor een lezer niet te onderscheiden van
       een poort die helemaal niet draait — en dat was deze tot vandaag. */
    if (u.lekpoort) console.log(`  lekpoort    ${u.lekpoort}`);
    for (const b of (u.lekbevindingen || []).slice(0, 5)) {
      console.log(`    ${b.code}  ${b.zone || ''}  ${b.waarom}`);
    }
    for (const b of u.licentiebevindingen || []) console.log(`              ${b.code} ${b.bron}: ${b.waarom}`);
    for (const b of u.bevindingen || []) console.log(`              ${b.code} in ${b.pad}: …${b.fragment}…`);
    if (u.pdfmeting) {
      const m = u.pdfmeting;
      console.log(`  pdf         ${m.paginas} pagina's · ${m.mediabox ? `${m.mediabox.breedte.toFixed(1)}×${m.mediabox.hoogte.toFixed(1)} pt` : 'geen mediabox'} · fonts ${m.fontTypes.join(', ') || 'geen'}`);
      if (u.bijlagemeting) {
        console.log(`  bijlage     ${u.bijlagemeting.paginas} pagina's · ${(u.bijlagemeting.bytes / 1024).toFixed(0)} kB`);
      }
      console.log(`  pdfkeuring  ${u.pdfbevindingen.length === 0 ? 'PASS' : 'FAIL'}`);
      for (const b of u.pdfbevindingen) console.log(`              · ${b}`);
    }
  }
  /* ==========================================================================
     HET OVERZICHT VAN DE OVERGANG — wat erbij kwam, en wat dat veranderde
     --------------------------------------------------------------------------
     DRIE DOCUMENTEN NAAST ELKAAR ZIJN NOG GEEN OVERGANG. Wat een lezer moet
     kunnen zien is: welk pakket gegevens is er bijgekomen, welke vereisten van
     `NIVEAUVEREISTEN` dat vervulde, welk niveau daarmee haalbaar werd, en wat
     het aan de rapportage veranderde. Die laatste kolom is het antwoord op
     "wat levert aanleveren mij op", en zij komt uit de GEGEVENSAS van de
     kansenmatrix — geen telling van velden maar een gemeten gevolg.

     DE VOORBEHOUDEN STAAN ERBIJ. `stand()` levert bij een vereiste die uit een
     MODULE wordt vervuld het voorbehoud mee; voor `dakconstructie` is dat "of
     de constructie het gewicht draagt, is op afstand niet vast te stellen".
     Een niveau dat op een voorbehoud rust, hoort dat voorbehoud te noemen.
     ====================================================================== */
  const stappen = uitslagen.filter((u) => u.stap);
  if (stappen.length) {
    console.log('');
    console.log('§33 · DE OVERGANG TUSSEN DE DRIE RAPPORTAGENIVEAUS');
    console.log(`  object: ${[NIVEAUOVERGANGEN.aanvraag.straat, NIVEAUOVERGANGEN.aanvraag.huisnummer,
      NIVEAUOVERGANGEN.aanvraag.plaats].join(' ')} · type ${NIVEAUOVERGANGEN.aanvraag.vastgoedtype}`);
    for (const u of stappen) {
      const s = niveaustand({
        aangeleverd: u.stap.niveau2 || {},
        rapport: u.rapportObject || null,
        doelniveau: NIVEAU.BUSINESSCASE,
      });
      const drie = s.haalbaar.find((h) => h.niveau === NIVEAU.BUSINESSCASE);
      console.log('');
      console.log(`  NIVEAU ${u.stap.niveau} — ${NIVEAULABEL[u.stap.niveau]}`);
      console.log(`    document        ${u.bestand}  (${u.bladen || '-'} bladen, ${u.dataversie})`);
      console.log(`    aangeleverd     ${u.stap.wat}`);
      console.log(`    vervulde eisen  ${s.vervulde_vereisten.join(', ') || 'geen'}`);
      console.log(`    haalbaar t/m    niveau ${s.hoogste_niveau} — ${s.hoogste_label}`);
      if (!drie?.ok) console.log(`    voor niveau 3   ontbreekt nog: ${(drie?.mist || []).join(', ')}`);
      for (const v of s.voorbehouden || []) {
        console.log(`    voorbehoud      ${v.vereiste} komt uit de module '${v.uit_module}': ${v.voorbehoud}`);
      }
      /* DE GEMETEN GEVOLGEN IN DE RAPPORTAGE ZELF. Per oplossing de stand van
         de gegevensas; dat is wat er verandert door aan te leveren. */
      if (u.gegevensas) {
        const g = u.gegevensas;
        console.log(
          `    gegevensas      ${g.volledig} van ${g.totaal} oplossingen hebben al hun benodigde `
          + `gegevens; ${g.gegevens} van ${g.benodigd} benodigde gegevens zijn er`,
        );
      }
    }
    console.log('');
    console.log('  WAT NIVEAU 3 HIER NIET IS: geen enkele module rendert een businesscase');
    console.log('  (zie scripts/rapport/financieel/lekpoort.mjs). Het derde document verschilt in');
    console.log('  zijn gegevensas en zijn dataversie, niet in een blad met bedragen.');
  }

  /* `lekbevindingen` hoort hier ook in — zonder die term drukt de CLI de
     bevindingen af en geeft hij exitcode 0, en dan is het geen poort maar een
     opmerking. De naadbeschrijving in financieel/index.mjs noemt dit
     uitdrukkelijk als de stap die wordt vergeten. */
  const stuk = uitslagen.filter((u) => u.status === 'FOUT' || u.status === 'GEWEIGERD_LEKPOORT' || (u.bevindingen || []).length || (u.pdfbevindingen || []).length || (u.licentiebevindingen || []).length || (u.lekbevindingen || []).length);
  console.log(`\nEINDOORDEEL = ${stuk.length === 0 ? 'PASS' : `FAIL (${stuk.length} van ${uitslagen.length})`}`);
  process.exit(stuk.length === 0 ? 0 : 1);
}

/**
 * "Utrechtseweg 310 Arnhem" → {straat, huisnummer, plaats}
 *
 * TWEE GEMETEN FOUTEN IN DE VORIGE VERSIE, beide met echte adressen gevonden:
 *
 * 1. De toevoeging werd uit de CIJFERS van het huisnummer gehaald:
 *    `"170".match(/\d+(.+)$/)` geeft toevoeging `"0"`. Elk meercijferig
 *    huisnummer kreeg zo een verzonnen toevoeging, die vervolgens meeging in
 *    de zoekvraag naar de geocoder ("Esdoorn 118 8 Naaldwijk") en dus bepaalde
 *    wélke treffer bovenaan kwam. Een toevoeging is een LETTER of staat achter
 *    een streep; cijfers binnen het huisnummer zijn het huisnummer.
 *
 * 2. De straatnaam werd LUI gematcht. Bij "Plein 1944 12 Nijmegen" leverde dat
 *    straat "Plein", huisnummer 1944 en plaats "12 Nijmegen" — en daarmee een
 *    rapport over een ander gebouw. Gulzig matchen lost dat op: de regex neemt
 *    zoveel mogelijk voor de straatnaam en laat het LAATSTE getal het
 *    huisnummer zijn. Dat is ook juist voor "Utrechtseweg 310 Arnhem", want
 *    daar valt niets meer te nemen.
 */
export function ontleedAdres(s) {
  let rest = String(s).trim();
  if (!rest) return {};

  /* Stap 1 — de postcode eruit. Doe je dat niet eerst, dan leest de
     huisnummerregex de vier cijfers van de postcode als huisnummer:
     "Teststraat 12, 1234AB Amsterdam" werd straat "Teststraat 12," met
     huisnummer 1234. */
  let postcode;
  rest = rest.replace(/\b(\d{4})\s?([A-Za-z]{2})\b/, (heel, cijfers, letters) => {
    postcode = `${cijfers}${letters.toUpperCase()}`;
    return ' ';
  }).replace(/\s*,\s*/g, ' ').replace(/\s+/g, ' ').trim();

  /* Stap 2 — GULZIG naar de straatnaam, zodat het LAATSTE getal het
     huisnummer wordt. Lui matchen gaf bij "Plein 1944 12 Nijmegen" straat
     "Plein" en huisnummer 1944, en dus een rapport over een ander gebouw.

     De huisletter zit VAST aan het nummer en mag niet gevolgd worden door nog
     een letter — anders eet hij de eerste letter van de plaatsnaam
     ("Arnhem" → toevoeging "A", plaats "rnhem"). */
  const g = rest.match(/^(.+)\s+(\d+)([A-Za-z](?![A-Za-z]))?(?:\s*[-/]\s*([A-Za-z0-9]+))?(?:\s+(.*))?$/);
  if (!g) return { plaats: rest || undefined, postcode };

  const toevoeging = [g[3] || '', g[4] || ''].filter(Boolean).join('-') || undefined;
  return {
    straat: g[1].trim(),
    huisnummer: g[2],
    toevoeging,
    postcode,
    plaats: g[5]?.trim() || undefined,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  hoofd().catch((e) => { console.error(e); process.exit(1); });
}
