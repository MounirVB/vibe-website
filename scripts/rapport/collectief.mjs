/* ============================================================================
   HET COLLECTIEVE ENERGIEPROJECT — EEN EIGEN ENTITEIT, EIGEN GEGEVENS,
   EIGEN ACCEPTATIECRITERIA
   ----------------------------------------------------------------------------
   §15 van de Final Activation-opdracht, en de vier regels die dit hele bestand
   bepalen:

     "Een collectief energieproject mag niet afhankelijk zijn van irrelevante
      gebouw- of dakmodules."
     "Gebruik passende aanvullende gegevens en acceptatiecriteria."
     "Ondersteun de overgang van gebiedsverkenning naar collectieve technische
      analyse en businesscase."
     "Verzin geen individuele aansluitgegevens of collectieve contractrechten."

   ──────────────────── HET GEMETEN DEFECT, 5 DECEMBER 2026 ────────────────────
   De collectieve reis liep dood op niveau 2 en kon niveau 3 NIET bereiken —
   niet door een ontbrekend gegeven, maar doordat de ene laag iets eiste dat de
   andere voor een collectief nooit kan leveren.

     `NIVEAUVEREISTEN[3]` (kwalificatie.mjs) eist `dakconstructie`.
     `VERVULT.dakconstructie` (niveaus.mjs) vervult hem UITSLUITEND uit
     `uit_module: 'dak'`.
     `MODULES` (modules.mjs) draagt bij de dakmodule
     `nietBijEntiteit: ['gebied', 'portefeuille']`.

   Een gebiedsrapportage heeft dus per constructie geen dakmodule, en daarmee
   was `dakconstructie` voor een collectief een vereiste zonder vervuller.
   GEMETEN met ALLE zeventien §8-gegevens aangeleverd:

     vastgoedtype 'gebied'     → hoogste_niveau 2, niveau 3 mist dakconstructie
     vastgoedtype 'industrie'  → hoogste_niveau 3, niets mist

   En het gevolg reist door de hele keten: `POST /niveaus/:id/businesscase`
   weigert met HTTP 409 ("dit dossier staat op niveau 2 … een businesscase
   vraagt niveau 3") en de offerteroute heeft daarna niets om over te dragen.
   Dat is precies wat §15 beschrijft: de reis bereikt het volledige commerciële
   vervolgtraject niet. Op 352 HTML-pagina's staat een conversieknop met
   `type=gebied`, plus /sectoren/bedrijventerreinen met `type=bedrijventerrein`;
   het defect zat dus niet in een hoek van de site.

   ──────────────────── WAAROM EEN EIGEN BESTAND ──────────────────────────────
   Omdat de reparatie geen uitzondering in een bestaande tabel is maar een
   TWEEDE ENTITEIT met eigen gegevens. Een `if (entiteit === 'gebied')` in
   `niveaus.mjs` zou het dakprobleem wegnemen en de rest van §15 niet raken: dan
   zou een collectief aan dezelfde zeventien individuele vragen moeten voldoen —
   "uw aansluiting", "uw jaarverbruik" — en dat is per §15 juist de verkeerde
   vraag aan een parkmanager van twintig bedrijven.

   ──────────────── DE GRENS, EN ZIJ IS HIER HET STRENGST ─────────────────────
   "Verzin geen individuele aansluitgegevens of collectieve contractrechten."

   Twee dingen volgen daaruit, en beide zijn in dit bestand afgedwongen:

     1. DE GEGEVENS ZIJN GEZAMENLIJK EN NOOIT INDIVIDUEEL. Er staat geen post
        die om de aansluitwaarde van één deelnemer vraagt. `deelnemers` vraagt
        WIE er meedoen en of een deelnemer een eigen aansluiting HEEFT — niet
        hoe groot die is. Dat laatste is het contract van die deelnemer met zijn
        netbeheerder en komt uit niveau 2 van dat pand, niet uit een opgave over
        het collectief.

     2. EEN CONTRACTRECHT IS DRIETALLIG EN WORDT NOOIT AANGENOMEN. Een
        groepstransportovereenkomst BESTAAT, bestaat NIET, of is NIET GEMETEN —
        en die derde waarde is niet hetzelfde als de tweede. Hetzelfde geldt
        voor de zeggenschap: twintig bedrijven op een terrein hebben niet
        automatisch één mandaat. Zolang dat niet is vastgesteld, reist het als
        VOORBEHOUD mee tot in de businesscase, met in beide gevallen een ANDERE
        tekst. Een businesscase die aanneemt dat de deelnemers één contract
        hebben, is een verzinsel; een businesscase die zwijgt over de vraag is
        dat ook.

   EEN VOORBEHOUD IS GEEN ONTBREKEND GEGEVEN. Dat onderscheid staat al in
   `niveaus.mjs` bij `dakconstructie` en geldt hier onveranderd: wat ontbreekt
   blokkeert, een voorbehoud reist mee. Wie dit omdraait krijgt óf een
   collectieve businesscase die nooit mag, óf een collectieve businesscase die
   doet alsof de contractrechten geregeld zijn.
   ========================================================================== */
import { VASTGOEDTYPEN, HERKOMSTKLASSE } from './contracten.mjs';

/* ============================================================================
   WELKE AANVRAGEN COLLECTIEF ZIJN
   ----------------------------------------------------------------------------
   DE ENTITEIT EN NIET DE VLAG `collectief`. `VASTGOEDTYPEN` draagt beide, en
   zij betekenen verschillende dingen:

     `collectief: true`  er zijn meerdere belanghebbenden. Een VvE, een
                         appartementencomplex en een winkelcentrum dragen hem
                         ook — en die hebben allemaal WEL één gebouw met één
                         dak, dus voor hen draait de dakmodule en is de
                         bestaande vereiste de juiste.
     `entiteit: 'gebied'` het rapport gaat over een GEBIED en niet over een
                         gebouw. Precies deze entiteit sluit `modules.mjs` uit
                         van de dak- en gebouwmodules.

   Deze laag kiest daarom de ENTITEIT. Zou zij `collectief` kiezen, dan zou een
   VvE haar dakvereiste verliezen terwijl die bij een VvE juist de kern is —
   het dak van het complex IS de collectieve voorziening.

   PORTEFEUILLE DRAAGT DEZELFDE UITSLUITING EN VALT HIER BUITEN, met opzet. Een
   vastgoedportefeuille is geen collectief energieproject: de panden hebben één
   eigenaar en elk een eigen dak. Zij heeft hetzelfde gemeten probleem — ook een
   portefeuille bereikt niveau 3 niet — maar dat is de vastgoedportefeuille-
   ingang van §13 en niet §15. Het is gemeten en gemeld, niet hier stil
   meegerepareerd: een reparatie die buiten haar eigen grond stapt, is niet te
   beoordelen door wie haar overneemt.
   ========================================================================== */
export const COLLECTIEVE_ENTITEIT = 'gebied';

/** De entiteit van een vastgoedtype, of `null` bij een onbekend type. */
export function entiteitVan(vastgoedtype) {
  if (!vastgoedtype) return null;
  return VASTGOEDTYPEN[vastgoedtype]?.entiteit ?? null;
}

/**
 * Is dit een collectief energieproject in de zin van §15?
 *
 * DRIETALLIG. `null` betekent NIET GEMETEN: er is geen vastgoedtype
 * meegegeven, of het is er een die niet in het register staat. Dat is iets
 * anders dan `false`, en het verschil doet ertoe: `stand()` in `niveaus.mjs`
 * houdt bij `null` de BESTAANDE individuele vereisten aan en zet niets om.
 */
export function isCollectief(vastgoedtype) {
  if (!vastgoedtype || !Object.hasOwn(VASTGOEDTYPEN, vastgoedtype)) return null;
  return entiteitVan(vastgoedtype) === COLLECTIEVE_ENTITEIT;
}

/**
 * Het vastgoedtype van een rapportobject, uit BEIDE vormen die in deze
 * boom bestaan.
 *
 * GEMETEN, en het is de reden dat deze functie er is: `stelSamen()` in
 * `engine.mjs` zet `vastgoedtype` op het TOPNIVEAU van het rapportobject en
 * draagt geen `aanvraag`. De terugvalvorm van `rapportUit(meta)` in
 * `api/rapport/intern-niveaus.js` draagt juist WEL `aanvraag` en geen
 * `vastgoedtype` op het topniveau. Wie één van de twee aanneemt, leest bij de
 * helft van de aanroepers `undefined` — en dan valt deze hele laag stil terug
 * op de individuele vereisten zonder dat iemand het merkt.
 */
export function vastgoedtypeUit(rapport) {
  if (!rapport || typeof rapport !== 'object') return null;
  const direct = rapport.vastgoedtype;
  if (typeof direct === 'string' && direct) return direct;
  const uitAanvraag = rapport.aanvraag?.vastgoedtype;
  if (typeof uitAanvraag === 'string' && uitAanvraag) return uitAanvraag;
  return null;
}

/* ============================================================================
   DE COLLECTIEVE GEGEVENS
   ----------------------------------------------------------------------------
   §15 somt zeven onderwerpen op. Elk onderwerp dat een GEGEVEN nodig heeft,
   heeft hier een post; de onderwerpen die geen opgave vragen maar een uitkomst
   zijn (de businesscase zelf) staan er niet.

     bedrijventerreinen             → `deelnemers`, `terreinnaam` reist al mee
                                       uit de aanvraagreis
     energy hubs                    → `deelnemers` + `gezamenlijke_piek_kw`
     collectieve energievoorzieningen → `collectieve_opwek_kwp`,
                                       `collectieve_batterij_kwh`
     groepstransportovereenkomsten  → `groepstransportovereenkomst`
     collectieve batterijopslag     → `collectieve_batterij_kwh`
     collectieve laadinfrastructuur → `collectieve_laadinfrastructuur`
     gezamenlijke EMS-sturing       → `gezamenlijke_ems_sturing`

   DE VORM IS DIE VAN `niveaus.mjs` EN NIET EEN TWEEDE VORM. Dezelfde velden
   (`sleutel`, `label`, `vorm`, `waarom`, `ontsluit`), dezelfde `VORM`-waarden,
   dezelfde validatie. Een tweede gegevensvorm zou een tweede validatielaag
   vragen, en die loopt uiteen.

   `vereist_voor` STAAT HIER NIET MET DE HAND. Hij wordt onderaan dit bestand
   AFGELEID uit `COLLECTIEVE_NIVEAUVEREISTEN` en `COLLECTIEF_VERVULT`: een
   gegeven is vereist voor niveau n precies wanneer het een vereiste van niveau
   n vervult. Dat is geen nettigheid maar een reparatie van iets wat ik zelf
   fout had: in mijn eerste versie stond `vereist_voor` er met de hand bij, en
   VIJF van de tien posten weken af van de vervulkaart drie regels verderop —
   `collectieve_opwek_kwp` stond op niveau 3 terwijl hij ook
   `collectieve_installaties` van niveau 2 vervult. Dat is dezelfde soort
   uiteenlopende dubbele lijst als het gat dat §15 beschrijft, dus hoort hij
   één bron te hebben.

   `ontsluit` GEBRUIKT DEZELFDE SLEUTELS als `ONTSLUIT` in `niveaus.mjs`. Zij
   staan hier als tekenreeks en niet als import, omdat een importcyclus tussen
   deze twee bestanden anders onvermijdelijk is: `niveaus.mjs` leest DIT
   bestand. De toets `collectief.test.mjs` legt beide lijsten tegen elkaar, dus
   een sleutel die hier verschrijft, valt om.
   ========================================================================== */

/** De drietallige keuzewaarde: niet gemeten is een eigen antwoord. */
export const ONBEKEND = 'onbekend';

const COLLECTIEVE_GEGEVENS_RUW = [
  {
    sleutel: 'deelnemers',
    label: 'De deelnemers van dit collectief',
    vorm: 'LIJST',
    /* GEEN AANSLUITWAARDE PER DEELNEMER. §15: "Verzin geen individuele
       aansluitgegevens." `eigen_aansluiting` is een ja/nee over het BESTAAN van
       een aansluiting — dat weet een parkmanager — en niet haar capaciteit, want
       die staat in het contract van die deelnemer met zijn netbeheerder. Een
       veld `aansluiting_kva` hier zou precies de opgave zijn waarvan §15 zegt
       dat zij niet verzonnen mag worden, en een parkmanager zou hem invullen
       met een schatting. */
    velden: ['naam', 'soort', 'eigen_aansluiting', 'doet_mee'],
    waarom: 'een collectieve voorziening wordt gedimensioneerd op de deelnemers die er werkelijk '
      + 'aan meedoen; zonder die opgave is elke maat een aanname over het aantal partijen',
    ontsluit: ['collectief', 'batterij', 'laden', 'ems', 'flexibiliteit'],
  },
  {
    sleutel: 'gezamenlijk_verbruik_kwh',
    label: 'Gezamenlijk jaarverbruik van het collectief',
    vorm: 'GETAL', eenheid: 'kWh/jaar', bandbreedte: [5000, 500000000],
    waarom: 'het gezamenlijke verbruik bepaalt hoeveel van een collectieve opwek binnen het gebied '
      + 'zelf wordt gebruikt, en dus de hele businesscase van een gedeelde voorziening',
    ontsluit: ['zon', 'batterij', 'ems', 'collectief'],
  },
  {
    sleutel: 'gezamenlijke_piek_kw',
    label: 'Gezamenlijke piekbelasting',
    vorm: 'GETAL', eenheid: 'kW', bandbreedte: [10, 200000],
    /* DIT IS DE GEZAMENLIJKE PIEK EN NIET DE SOM VAN DE CONTRACTEN. Het verschil
       is de gelijktijdigheid, en dat is juist de hele reden dat een energy hub
       iets oplevert: twintig bedrijven pieken niet op hetzelfde moment. Een som
       van twintig contractwaarden zou de winst van het collectief wegrekenen. */
    waarom: 'de GELIJKTIJDIGE piek van het gebied is wat de netbeheerder ziet, en het verschil met '
      + 'de som van de afzonderlijke contracten is precies de ruimte die een collectief vrijspeelt',
    ontsluit: ['peakshaving', 'batterij', 'ems', 'flexibiliteit', 'collectief'],
  },
  {
    sleutel: 'collectief_transportvermogen_kw',
    label: 'Gecontracteerd transportvermogen van de collectieve aansluiting',
    vorm: 'GETAL', eenheid: 'kW', bandbreedte: [10, 200000],
    waarom: 'een collectieve voorziening achter één aansluiting heeft één contractgrens; zonder dat '
      + 'getal is collectieve peak shaving niet te dimensioneren',
    ontsluit: ['peakshaving', 'batterij', 'ems', 'aansluiting', 'collectief'],
  },
  {
    sleutel: 'groepstransportovereenkomst',
    label: 'Groepstransportovereenkomst',
    vorm: 'KEUZE',
    /* VIER WAARDEN EN NIET TWEE. 'in_aanvraag' is een eigen stand: de
       netbeheerder heeft het verzoek, er is nog geen recht. En `onbekend` is
       geen beleefde vorm van 'nee' — zie `collectieveVoorbehouden()`, waar de
       twee een verschillende tekst krijgen. */
    keuzes: ['bestaat', 'in_aanvraag', 'niet_aanwezig', ONBEKEND],
    waarom: 'een groepstransportovereenkomst is het recht om vermogen tussen de deelnemers te '
      + 'verdelen; zonder dat recht is een gezamenlijke sturing een voornemen en geen voorziening',
    ontsluit: ['collectief', 'flexibiliteit', 'peakshaving'],
    /* GEEN VEREISTE, EN DAT IS EEN BESLUIT MET EEN GROND. §15 verbiedt het
       VERZINNEN van een collectief contractrecht, niet het rekenen zonder. Zou
       deze post een vereiste zijn, dan kon een collectief dat de aanvraag nog
       moet doen geen businesscase krijgen — en dat is precies het stuk waarmee
       het die aanvraag onderbouwt. Hij reist daarom als VOORBEHOUD mee. */
  },
  {
    sleutel: 'collectieve_zeggenschap',
    label: 'Wie beslist namens het collectief',
    vorm: 'KEUZE',
    keuzes: ['parkmanagement_met_mandaat', 'cooperatie', 'vereniging', 'losse_partijen_zonder_mandaat', ONBEKEND],
    waarom: 'een collectieve investering vraagt één partij die hem kan aangaan; zonder mandaat is '
      + 'een gezamenlijk besluit een intentie van iedereen afzonderlijk',
    ontsluit: ['collectief'],
    /* Zelfde grond als hierboven: een voorbehoud en geen blokkade. */
  },
  {
    sleutel: 'collectieve_opwek_kwp',
    label: 'Bestaande collectieve opwek',
    vorm: 'GETAL', eenheid: 'kWp', bandbreedte: [0, 500000],
    waarom: 'wat er binnen het gebied al wordt opgewekt, verandert wat er nog bij kan en of de '
      + 'collectieve aansluiting al vol zit',
    ontsluit: ['zon', 'batterij', 'carport', 'collectief'],
  },
  {
    sleutel: 'collectieve_batterij_kwh',
    label: 'Bestaande collectieve batterijopslag',
    vorm: 'GETAL', eenheid: 'kWh', bandbreedte: [0, 1000000],
    waarom: 'bestaande gedeelde opslag verandert de dimensionering en soms de hele aanleiding',
    ontsluit: ['batterij', 'ems', 'peakshaving', 'collectief'],
  },
  {
    sleutel: 'collectieve_laadinfrastructuur',
    label: 'Collectieve laadinfrastructuur',
    vorm: 'LIJST',
    velden: ['soort', 'aantal', 'vermogen_kw', 'gedeeld_met'],
    waarom: 'gedeelde laadpunten bepalen de gezamenlijke piek en of load balancing over de '
      + 'deelnemers al nodig is',
    ontsluit: ['laden', 'peakshaving', 'ems', 'collectief'],
  },
  {
    sleutel: 'gezamenlijke_ems_sturing',
    label: 'Gezamenlijke EMS-sturing',
    vorm: 'KEUZE',
    keuzes: ['aanwezig', 'in_aanbouw', 'niet_aanwezig', ONBEKEND],
    waarom: 'een bestaande gezamenlijke sturing verandert de investering van een systeem naar een '
      + 'uitbreiding, en bepaalt of de deelnemers al op elkaar kunnen reageren',
    ontsluit: ['ems', 'flexibiliteit', 'collectief'],
  },
];

/* ============================================================================
   DE COLLECTIEVE ACCEPTATIECRITERIA — §15 "passende acceptatiecriteria"
   ----------------------------------------------------------------------------
   Dezelfde VORM als `NIVEAUVEREISTEN` in `kwalificatie.mjs`: per niveau een
   lijst namen, en `COLLECTIEF_VERVULT` zegt welk gegeven elke naam vervult.

   HOE DE NAMEN ZICH TOT DE INDIVIDUELE VERHOUDEN, post voor post:

     individueel niveau 2            collectief niveau 2
     ────────────────────            ───────────────────
     jaarnota                    →   collectief_profiel     het gezamenlijke
                                                            verbruik of de
                                                            kwartierdata van
                                                            het meetpunt
     kwartierdata                →   collectieve_piek       de GELIJKTIJDIGE
                                                            piek van het gebied
     transportvermogen           →   collectieve_piek /     de contractgrens van
                                     collectief_transport   de collectieve
                                                            aansluiting
     installaties                →   collectieve_installaties
                                                            gedeelde opslag,
                                                            laadpunten of EMS
     (bestond niet)              →   deelnemersopgave       WIE er meedoen

     individueel niveau 3            collectief niveau 3
     ────────────────────            ───────────────────
     dakconstructie              →   deelnemersopgave       VERVALT. Dit is de
                                                            reparatie: het dak
                                                            is de bovengrens van
                                                            één pand, de
                                                            deelnemerslijst is
                                                            de bovengrens van
                                                            een collectief.
     bestaande_opwek             →   collectieve_opwek      wat er binnen het
                                                            gebied al staat

   `deelnemersopgave` IS DE TEGENHANGER VAN `dakconstructie` EN GEEN VERVANGING
   OM DE TELLING GELIJK TE HOUDEN. Bij een pand is de vraag "hoeveel kan er
   fysiek bij, en wie gaat daarover" beantwoord door het dak en zijn eigenaar.
   Bij een collectief is dezelfde vraag beantwoord door de deelnemers: hoeveel
   partijen, met welke behoefte, en doen zij mee. Zonder die opgave is elke
   collectieve maat een aanname over het aantal partijen — en dat is de
   collectieve variant van rekenen zonder dakoppervlak.
   ========================================================================== */
export const COLLECTIEVE_NIVEAUVEREISTEN = Object.freeze({
  1: Object.freeze([]),
  2: Object.freeze(['collectief_profiel', 'collectieve_piek', 'collectieve_installaties', 'deelnemersopgave']),
  3: Object.freeze(['collectieve_piek', 'collectief_transport', 'collectieve_opwek', 'deelnemersopgave']),
});

/** Welk collectief gegeven elke collectieve vereiste vervult. */
export const COLLECTIEF_VERVULT = Object.freeze({
  collectief_profiel: Object.freeze({ gegevens: Object.freeze(['gezamenlijk_verbruik_kwh', 'kwartierdata']) }),
  collectieve_piek: Object.freeze({ gegevens: Object.freeze(['gezamenlijke_piek_kw', 'collectief_transportvermogen_kw']) }),
  collectief_transport: Object.freeze({ gegevens: Object.freeze(['collectief_transportvermogen_kw']) }),
  collectieve_installaties: Object.freeze({
    gegevens: Object.freeze([
      'collectieve_batterij_kwh', 'collectieve_laadinfrastructuur', 'gezamenlijke_ems_sturing',
      'collectieve_opwek_kwp',
    ]),
  }),
  collectieve_opwek: Object.freeze({ gegevens: Object.freeze(['collectieve_opwek_kwp']) }),
  deelnemersopgave: Object.freeze({ gegevens: Object.freeze(['deelnemers']) }),
});

/* ============================================================================
   DE AFBEELDING VAN VEREISTE NAAR AANLEVERSLEUTEL — ÉÉN PLEK
   ----------------------------------------------------------------------------
   GEMETEN NAAD, 6 december 2026, en zij kostte de demonstratie zes weigeringen.
   De vereistentabel hierboven noemt GROEPEN; de schrijfroutes nemen VELDEN aan.
   Gemeten over beide lijsten: van de zes groepen die
   `COLLECTIEVE_NIVEAUVEREISTEN` noemt, is er GEEN ENKELE óók een
   aanleversleutel. Wie de vereistentabel leest om te weten wat hij moet
   aanleveren, stuurt dus namen die de route weigert — en het antwoord noemde
   alleen dat de naam onbekend is, met de hele sleutellijst erachter. Dat is een
   weigering zonder wegwijzer: de lezer krijgt te horen dat hij het verkeerde
   woord gebruikt, niet welk woord het juiste is.

     groep (vereistentabel)   veld (de route)
     ──────────────────────   ───────────────
     deelnemersopgave     →   deelnemers
     collectieve_piek     →   gezamenlijke_piek_kw / collectief_transportvermogen_kw
     collectief_transport →   collectief_transportvermogen_kw
     collectieve_opwek    →   collectieve_opwek_kwp

   DIE TABEL STAAT HIER NIET TWEE KEER. Zij IS `COLLECTIEF_VERVULT`, en de
   functies hieronder lezen uitsluitend die ene kaart. Een tweede lijst met
   dezelfde bedoeling en andere namen is precies het defect dat §15 beschrijft;
   een afbeelding die op twee plekken staat, is dat opnieuw.

   DRIETALLIG IN HAAR ANTWOORD. `null` betekent 'dit is GEEN vereiste uit de
   collectieve tabel' en nooit 'deze vereiste heeft geen vervuller'. Dat
   verschil is hier het hele punt: een aanroeper die `null` als 'geen vervuller'
   leest, zou van elke tikfout een vereiste zonder vervuller maken.
   ========================================================================== */

/** Elke naam die de collectieve vereistentabel noemt, afgeleid uit die tabel. */
export const COLLECTIEVE_VEREISTEN = Object.freeze([
  ...new Set(Object.values(COLLECTIEVE_NIVEAUVEREISTEN).flat()),
]);

/**
 * De aanleversleutels die deze collectieve VEREISTE vervullen.
 *
 * @returns {string[]|null} de sleutels, of `null` wanneer `naam` geen vereiste
 *   uit de collectieve tabel is.
 */
export function sleutelsVoorVereiste(naam) {
  if (typeof naam !== 'string' || !naam) return null;
  if (!Object.hasOwn(COLLECTIEF_VERVULT, naam)) return null;
  return [...(COLLECTIEF_VERVULT[naam].gegevens || [])];
}

/**
 * Welke collectieve vereisten GEEN enkele vervuller hebben.
 *
 * DE EIGENSCHAP EN NIET HET AANTAL. Een lege uitkomst betekent dat elke
 * vereiste uit de tabel met een aanleversleutel te vervullen is; staat er een
 * naam in, dan is dat een vereiste die niemand ooit kan aanleveren — de vorm
 * van het defect waarmee `dakconstructie` niveau 3 onbereikbaar maakte.
 */
export function vereistenZonderVervuller() {
  return COLLECTIEVE_VEREISTEN.filter((naam) => !(sleutelsVoorVereiste(naam) || []).length);
}

/**
 * Het antwoordstuk voor een aangeleverde sleutel die in werkelijkheid een
 * VEREISTENAAM is.
 *
 * ÉÉN TEKST VOOR ALLE SCHRIJFROUTES. De publieke route (`POST /r/:id/gegeven`)
 * en de interne route (`POST /niveaus/:id/gegeven`) weigeren beide op dezelfde
 * sleutelverzameling; zouden zij hier elk hun eigen wegwijzer formuleren, dan
 * staat dezelfde afbeelding opnieuw op twee plekken.
 *
 * @returns {{vereiste: string, lever_in_plaats_daarvan: string[], waarom: string}|null}
 *   `null` wanneer de sleutel geen vereistenaam is — dan blijft de bestaande
 *   weigering onveranderd staan.
 */
export function vereistenaamAlsSleutel(naam) {
  const sleutels = sleutelsVoorVereiste(naam);
  if (!sleutels || !sleutels.length) return null;
  return {
    vereiste: naam,
    lever_in_plaats_daarvan: sleutels,
    waarom: `'${naam}' is een VEREISTE uit de collectieve vereistentabel en geen gegeven dat u `
      + `aanlevert; die vereiste wordt vervuld door ${sleutels.join(' of ')}`,
  };
}

/* ============================================================================
   `vereist_voor`, AFGELEID EN NIET OPGESCHREVEN
   ----------------------------------------------------------------------------
   Een gegeven is VEREIST voor niveau n precies wanneer het een vereiste van
   niveau n vervult. Eén bron, dus geen tweede lijst die kan uiteenlopen — en
   uiteenlopen was hier geen hypothese: zie de toelichting boven
   `COLLECTIEVE_GEGEVENS_RUW`.

   WAT ER NIETS VERVULT, IS AANVULLEND EN GEEN VEREISTE. Dat geldt met opzet
   voor `groepstransportovereenkomst` en `collectieve_zeggenschap`: §15 verbiedt
   het VERZINNEN van een collectief contractrecht, niet het rekenen zonder.
   Zouden zij een vereiste zijn, dan kon een collectief dat de aanvraag nog moet
   doen geen businesscase krijgen — en dat is juist het stuk waarmee het die
   aanvraag onderbouwt. Zij reizen als VOORBEHOUD mee.
   ========================================================================== */
export function collectiefVereistVoor(sleutel) {
  const uit = [];
  for (const [niveau, lijst] of Object.entries(COLLECTIEVE_NIVEAUVEREISTEN)) {
    const vervult = lijst.some((v) => (COLLECTIEF_VERVULT[v]?.gegevens || []).includes(sleutel));
    if (vervult) uit.push(Number(niveau));
  }
  return uit.sort((a, b) => a - b);
}

export const COLLECTIEVE_GEGEVENS = COLLECTIEVE_GEGEVENS_RUW.map((g) => Object.freeze({
  ...g, vereist_voor: Object.freeze(collectiefVereistVoor(g.sleutel)),
}));

/* ============================================================================
   DE NIVEAULABELS VAN EEN COLLECTIEF
   ----------------------------------------------------------------------------
   §15: "Ondersteun de overgang van gebiedsverkenning naar collectieve
   technische analyse en businesscase." Dat zijn de drie namen, en zij staan
   letterlijk in de opdracht.

   DIT IS GEEN ETIKET. `NIVEAULABEL[2]` is 'Individuele verdieping', en dat
   woord stond tot deze reparatie in het antwoord van de publieke vervolgflow
   en in het beheerscherm van een parkmanager van een bedrijventerrein. Een
   collectief dossier dat zichzelf 'individueel' noemt, vertelt de verkoper en
   de klant hetzelfde onjuiste verhaal.
   ========================================================================== */
export const COLLECTIEVE_NIVEAULABEL = Object.freeze({
  1: 'Gebiedsverkenning',
  2: 'Collectieve technische analyse',
  3: 'Collectieve technische en financiële businesscase',
});

/* ============================================================================
   DE VOORBEHOUDEN DIE EEN COLLECTIEF ALTIJD DRAAGT
   ----------------------------------------------------------------------------
   §15: "Verzin geen individuele aansluitgegevens of collectieve
   contractrechten."

   DRIETALLIG, EN DE DERDE WAARDE HEEFT EEN EIGEN TEKST. Dat is geen nuance maar
   het verschil tussen twee commercieel tegengestelde gesprekken:

     'bestaat'      er is een recht. Geen voorbehoud.
     'niet_aanwezig' er is GEEN recht, en dat is een vastgestelde stand. Het
                    voorbehoud zegt dat de verdeling nog moet worden
                    aangevraagd — een concrete vervolgstap.
     'in_aanvraag'  het verzoek ligt er. Het voorbehoud zegt dat het recht nog
                    niet geldt, en noemt de aanvraag.
     onbekend of
     niet opgegeven NIET GEMETEN. Het voorbehoud zegt dat niet is vastgesteld
                    of het recht bestaat — en NOOIT dat het er niet is. "Ik kon
                    het niet lezen" is geen bewijs dat het er niet is.

   DE UITKOMST GAAT NAAR `stand().voorbehouden` EN DAARMEE NAAR
   `businesscase().voorbehouden`. Die doorvoer bestond al voor `dakconstructie`
   en wordt hier niet nagebouwd.
   ========================================================================== */

/** De tri-state achter een collectieve keuzewaarde. `null` = NIET GEMETEN. */
export function drietalligeKeuze(waarde, { bevestigend, ontkennend }) {
  if (waarde === undefined || waarde === null || waarde === '' || waarde === ONBEKEND) return null;
  if (bevestigend.includes(waarde)) return true;
  if (ontkennend.includes(waarde)) return false;
  return null;
}

/**
 * De voorbehouden van een collectief dossier.
 *
 * @param {object} geldig  de gevalideerde gegevens, zoals `stand()` ze maakt:
 *                         per sleutel een object met `waarde`
 * @returns {Array} voorbehouden met `vereiste`, `stand` en `voorbehoud`
 */
export function collectieveVoorbehouden(geldig = {}) {
  const uit = [];
  const waardeVan = (s) => {
    const v = geldig?.[s];
    if (v === undefined || v === null) return undefined;
    return typeof v === 'object' && Object.hasOwn(v, 'waarde') ? v.waarde : v;
  };

  /* ---------------------------------------- het collectieve contractrecht */
  const gtv = waardeVan('groepstransportovereenkomst');
  const gtvStand = drietalligeKeuze(gtv, {
    bevestigend: ['bestaat'], ontkennend: ['niet_aanwezig'],
  });
  if (gtvStand !== true) {
    uit.push({
      vereiste: 'groepstransportovereenkomst',
      stand: gtvStand,
      voorbehoud: gtvStand === false
        ? 'Er is geen groepstransportovereenkomst. De deelnemers mogen vermogen vandaag dus niet '
          + 'onderling verdelen; deze uitkomst gaat uit van een verdeling die nog bij de '
          + 'netbeheerder moet worden aangevraagd. Die aanvraag is een eigen traject met een eigen '
          + 'doorlooptijd en is geen onderdeel van deze maatvoering.'
        : gtv === 'in_aanvraag'
          ? 'Een groepstransportovereenkomst is aangevraagd en geldt nog niet. Zolang zij niet is '
            + 'toegekend, is de onderlinge verdeling van vermogen een voornemen; de uitkomst '
            + 'hieronder rust op de toekenning en niet op een bestaand recht.'
          : 'Of er een groepstransportovereenkomst bestaat, is NIET VASTGESTELD. Wij nemen niet aan '
            + 'dat de deelnemers vermogen onderling mogen verdelen en ook niet dat zij dat niet '
            + 'mogen. Dit recht is op te vragen bij de netbeheerder en is de eerste vraag van het '
            + 'vervolggesprek.',
    });
  }

  /* ------------------------------------------------ de collectieve zeggenschap */
  const zeg = waardeVan('collectieve_zeggenschap');
  const zegStand = drietalligeKeuze(zeg, {
    bevestigend: ['parkmanagement_met_mandaat', 'cooperatie', 'vereniging'],
    ontkennend: ['losse_partijen_zonder_mandaat'],
  });
  if (zegStand !== true) {
    uit.push({
      vereiste: 'collectieve_zeggenschap',
      stand: zegStand,
      voorbehoud: zegStand === false
        ? 'De deelnemers zijn losse partijen zonder gezamenlijk mandaat. Er is dus geen partij die '
          + 'een collectieve investering kan aangaan; deze uitkomst is een onderbouwing om dat '
          + 'mandaat te organiseren en geen voorstel dat vandaag kan worden ondertekend.'
        : 'Wie namens het collectief mag besluiten, is NIET VASTGESTELD. Wij nemen niet aan dat de '
          + 'deelnemers één contract of één mandaat hebben. Deze uitkomst is de onderbouwing voor '
          + 'het gesprek daarover en niet een voorstel aan één ondertekenaar.',
    });
  }

  /* ------------------------------------- de individuele aansluitingen, nooit verzonnen */
  const deelnemers = waardeVan('deelnemers');
  if (Array.isArray(deelnemers) && deelnemers.length) {
    const zonder = deelnemers.filter((d) => d?.eigen_aansluiting === undefined
      || d?.eigen_aansluiting === null || d?.eigen_aansluiting === ONBEKEND).length;
    uit.push({
      vereiste: 'individuele_aansluitgegevens',
      stand: null,
      voorbehoud: `Deze uitkomst rust op de GEZAMENLIJKE maten van ${deelnemers.length} opgegeven `
        + 'deelnemer(s). De aansluitcapaciteit van een afzonderlijke deelnemer staat in zijn eigen '
        + 'contract met de netbeheerder en is hier niet opgegeven'
        + (zonder ? ` (bij ${zonder} deelnemer(s) is zelfs niet opgegeven of er een eigen aansluiting is)` : '')
        + '. Wij leiden die capaciteit niet af uit het gebiedsbeeld: een gebiedsstand is geen '
        + 'aansluitingsgegeven. Een maat per deelnemer vraagt een eigen analyse per pand.',
      herkomst: HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT,
    });
  }

  return uit;
}

/* ============================================================================
   DE VEREISTEN VOOR DEZE AANVRAAG
   ----------------------------------------------------------------------------
   Eén ingang, en zij is DRIETALLIG in haar antwoord op "is dit collectief":

     true   de collectieve vereisten
     false  de individuele vereisten, onveranderd
     null   NIET GEMETEN → de individuele vereisten, onveranderd

   Die laatste regel is met opzet: een onbekend of ontbrekend vastgoedtype mag
   nooit stil een ANDER product opleveren. Wie geen type meegeeft, krijgt de
   keten die er altijd was.
   ========================================================================== */
export function collectieveVereisten(niveau) {
  const n = Number(niveau);
  return Object.hasOwn(COLLECTIEVE_NIVEAUVEREISTEN, n) ? [...COLLECTIEVE_NIVEAUVEREISTEN[n]] : null;
}

/* ============================================================================
   DE BRUG NAAR DE BESTAANDE REKENKERN — GEEN TWEEDE REKENKERN
   ----------------------------------------------------------------------------
   §1 van de Final Activation-opdracht: "Geen nieuwe componenten wanneer
   bestaande componenten kunnen worden hergebruikt." §3: "Voorkom dubbele
   prijsconfiguraties en dubbele rekenkernen."

   DE REKENLAAG VAN `businesscase.mjs` LEEST INDIVIDUELE SLEUTELS —
   `jaarverbruik_kwh`, `transportvermogen_kw`, `bestaande_batterij_kwh`,
   `laadinfrastructuur`, `ems_aanwezig`, `bestaande_zonnepanelen`. Een collectief
   levert dezelfde grootheden onder een andere naam, en de SOM is dezelfde soort
   getal: kWh per jaar blijft kWh per jaar. Deze functie legt die naamkaart
   neer, zodat `piek()`, `dimensioneerBatterij()`, `dimensioneerPeakshaving()`,
   `eigengebruik()` en `dimensioneerLaden()` onveranderd blijven.

   EEN TWEEDE REKENKERN VOOR COLLECTIEVEN ZOU DE DUURSTE VORM VAN DEZE
   REPARATIE ZIJN. Dan zouden twee ketens dezelfde terugverdientijd uitrekenen,
   en zou een correctie in de ene keten de andere stil achterlaten.

   WAT ZIJ NIET DOET, en dat is de hele grens van §15:

     · ZIJ VULT ALLEEN LEGE PLEKKEN. Staat er al een individuele opgave, dan
       blijft die staan: die heeft iemand met opzet gegeven. De collectieve
       waarde komt dan NIET eroverheen, en de botsing staat in `botsingen` zodat
       zij zichtbaar is in plaats van weggerekend.
     · ZIJ LEIDT GEEN INDIVIDUELE AANSLUITING AF. Er is geen regel die een
       gezamenlijk getal door het aantal deelnemers deelt. Dat zou een
       aansluitwaarde per deelnemer VERZINNEN, en §15 verbiedt dat letterlijk.
     · ZIJ MAAKT VAN 'onbekend' GEEN 'nee'. `gezamenlijke_ems_sturing` op
       `in_aanbouw` of `onbekend` levert GEEN `ems_aanwezig`, want dat veld is
       tweetallig en zou een niet-gemeten stand als vastgesteld doorgeven.
       Alleen 'aanwezig' en 'niet_aanwezig' worden omgezet.
   ========================================================================== */

/** De naamkaart. Links het collectieve gegeven, rechts de sleutel die de
    bestaande rekenkern leest. */
export const REKENKAART = Object.freeze({
  gezamenlijk_verbruik_kwh: 'jaarverbruik_kwh',
  collectief_transportvermogen_kw: 'transportvermogen_kw',
  collectieve_opwek_kwp: 'bestaande_zonnepanelen',
  collectieve_batterij_kwh: 'bestaande_batterij_kwh',
  collectieve_laadinfrastructuur: 'laadinfrastructuur',
});

/**
 * De collectieve gegevens in de vorm die de bestaande rekenkern leest.
 *
 * @param {object} geldig  de gevalideerde gegevens uit `stand()`
 * @returns {{gegevens: object, omgezet: Array, botsingen: Array}}
 */
export function collectieveRekeninvoer(geldig = {}) {
  const gegevens = { ...geldig };
  const omgezet = [];
  const botsingen = [];

  const leeg = (s) => gegevens[s] === undefined || gegevens[s] === null;

  for (const [van, naar] of Object.entries(REKENKAART)) {
    if (leeg(van)) continue;
    if (!leeg(naar)) { botsingen.push({ van, naar }); continue; }
    gegevens[naar] = gegevens[van];
    omgezet.push({ van, naar });
  }

  /* DE EMS-STAND, EN ALLEEN DE TWEE VASTGESTELDE WAARDEN. `ems_aanwezig` is
     JA_NEE; 'in_aanbouw' en 'onbekend' hebben daar geen vorm, en een van de
     twee als `false` doorgeven zou betekenen dat de businesscase een heel EMS
     als nieuwe investering opvoert terwijl er misschien al een staat. */
  const ems = geldig.gezamenlijke_ems_sturing;
  const emsWaarde = ems && typeof ems === 'object' && Object.hasOwn(ems, 'waarde') ? ems.waarde : ems;
  if (leeg('ems_aanwezig') && (emsWaarde === 'aanwezig' || emsWaarde === 'niet_aanwezig')) {
    gegevens.ems_aanwezig = {
      ok: true, waarde: emsWaarde === 'aanwezig',
      herkomst: HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT,
    };
    omgezet.push({ van: 'gezamenlijke_ems_sturing', naar: 'ems_aanwezig' });
  }

  return { gegevens, omgezet, botsingen };
}
