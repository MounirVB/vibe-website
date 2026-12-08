/* ============================================================================
   CONVERSIE-ENGINE — EEN PLEK WAAR DE CONVERSIEWEG VAN EEN PAGINA VANDAAN KOMT
   ----------------------------------------------------------------------------
   Deze module BOUWT niets aan de pagina's. Zij antwoordt op een vraag:

     conversieVoor('/regios/gelderland/arnhem')
       -> { aan, product, ctaTekst, ctaUrl, parameters, fallback, ... }

   Wie dat antwoord in HTML wil, geeft het aan `conversieBlokHtml()`. Een
   volgende stap sluit de paginageneratoren erop aan; dit bestand raakt geen
   enkele .html.

   WAAROM DIT BESTAAT. De conversieweg van 448 pagina's zat op drie plekken:
   het label in `scripts/seo/lib/conversiepropositie.mjs`, de opmaak in
   `scripts/seo/lib/sjabloon.mjs` en het gewenste type in
   `data/seo/paginaclassificatie.json`. Niets bond die drie aan de vraag of de
   belofte waargemaakt kan worden. Dat bindmiddel is `data/seo/vlaggen.json`.

   DE REGEL DIE ALLES BEPAALT. Een knop mag een rapportagetype alleen BIJ NAAM
   beloven wanneer zijn vlag aan staat. Staat de vlag uit, dan valt de knop
   terug op de bestaande adviesaanvraag en noemt hij dat type NIET — maar de
   oorspronkelijke bedoeling van de pagina reist wel mee in de parameters, zodat
   de lead niet armer wordt dan de pagina was.

   WAT DEZE MODULE NOOIT DOET
     - een rapportagetype noemen waarvan de vlag uit staat;
     - een bedrag, een rendement of een terugverdientijd noemen: er staat geen
       financiele module in MODULES, en PRIJSSTATUS verbiedt een getal zonder
       goedgekeurde prijs;
     - een congestiestatus op een OPENBARE pagina noemen: PER_GEBRUIKSVORM
       .SEO_PAGINA staat op GEWEIGERD in scripts/rapport/capaciteit/bron.mjs.
       Het klantrapport mag die status wél dragen, en draagt hem ook;
     - een parameter meesturen die geen AANVRAAGVELD is en niet in de
       attributielijst hieronder staat.

   TWEE REGELS DIE HIER STONDEN EN NIET MEER GELDEN, met de meting erbij:

     "een document op het moment zelf beloven: `_automatische_uitgifte.mag` is
      false en blijft dat tot iemand een geslaagde uitgifte heeft gemeten"
        Die meting is gedaan op 30 november 2026 en de vlag staat op true. POST
        /api/public/site/rapport gaf status GEREED met elf modules en een
        ondertekende link met 178.939 bytes PDF; dezelfde link zonder
        handtekening gaf 404. De belofte MAG dus, en `automatisch()` leest die
        vlag in plaats van een vaste waarde.

     "een congestiestatus noemen zolang de capaciteitskaart op
      WACHT_OP_LICENTIE staat"
        Die status bestaat niet meer; de directie heeft de kaart vrijgegeven.
        Wat blijft is de gebruiksvormgrens hierboven — openbaar niet, in het
        klantrapport wel. Dat is een ANDERE grond met een andere grens.

   De toetsen in `scripts/seo/test/conversie.test.mjs` dwingen elk van die vier
   af over alle 448 pagina's, en niet op een voorbeeld.
   ========================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { href } from './lib/paden.mjs';
/* `ic` en `esc` stonden hier voor `conversieBlokHtml()`, de tweede renderer van
   het conversieblok. Die is weg, en daarmee de laatste aanroep van beide — dus
   gaat de import mee. Een module die sjabloon.mjs importeert zonder er iets uit
   te gebruiken, suggereert dat zij HTML maakt; deze module geeft gegevens. */
import {
  PROPOSITIES, TERMIJN_HANDMATIG, BESTEMMING, PROPOSITIE_PER_RAPPORTAGETYPE,
} from './lib/conversiepropositie.mjs';
import { AANVRAAGVELDEN, VERBODEN_AANVRAAGVELDEN, VASTGOEDTYPEN } from '../rapport/contracten.mjs';
/* ONDER EEN ANDERE NAAM, en dat is geen smaak: dit bestand exporteert zelf al
   een `staatAan(rapportagetype)` die over een RAPPORTAGETYPE gaat. Twee
   functies met dezelfde naam in één bestand is hoe de helft van de code een
   andere vraag gaat stellen dan zij denkt. */
import { staatAan as centraalAan, weigering as centraleWeigering } from '../vlaggen.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..');

export const CLASSIFICATIEPAD = join(WORTEL, 'data', 'seo', 'paginaclassificatie.json');
export const VLAGGENPAD = join(WORTEL, 'data', 'seo', 'vlaggen.json');

/* ============================================================================
   DE PARAMETERS
   ----------------------------------------------------------------------------
   Drie soorten, en alleen deze drie.

   1 · AANVRAAGVELDEN. Een parameter die zo heet als een veld in
       `AANVRAAGVELDEN` draagt dat veld. Niets te vertalen.

   2 · ALIASSEN. Drie parameters heten anders dan hun veld omdat de
       AANVRAAGREIS ze onder die naam leest. Gemeten in aanvraag/aanvraag.js:
       hij leest `van`, `intentie`, `type`, `rol` en `gebied` uit de
       querystring, en zet `van` door naar het veld `herkomst_url`, `type` naar
       een voorstel voor `vastgoedtype` en `gebied` naar `gemeente`. Een alias
       MOET een AANVRAAGVELD als doel hebben; de toets dwingt dat af. Zo komt er
       geen derde spelling van hetzelfde veld bij.

   3 · ATTRIBUTIE. Parameters die geen aanvraagveld zijn en dat ook nooit worden.
       Zij zeggen van welke pagina de bezoeker kwam en wat die pagina wilde.
       Geen enkele pagina LEEST ze; zij komen in het CRM terecht omdat
       energieadvies.html `page_url: location.href` meestuurt — de volledige URL
       met querystring. Dat is de gemeten route, niet een aanname.

   GEEN BEZOEKERSGEGEVENS. Elke waarde hieronder komt uit de classificatie van
   de PAGINA: een paginatype, een productsleutel, een gemeentenaam, de intentie
   van de pagina. Nooit iets wat een bezoeker heeft ingetypt. `vibe/chrome.js`
   knipt om diezelfde reden de querystring weg voordat hij iets naar de meetlaag
   duwt, en laat daar alleen `van`, `p` en de drie utm-parameters staan.
   ========================================================================== */

/** Parameternaam -> het AANVRAAGVELD dat hij draagt. */
export const PARAMETERALIASSEN = {
  van: 'herkomst_url',
  type: 'vastgoedtype',
  gebied: 'gemeente',
};

/**
 * Parameters die geen aanvraagveld zijn. Elke regel noemt wie hem leest; staat
 * daar `niemand`, dan reist hij uitsluitend mee in `page_url`.
 */
export const ATTRIBUTIEPARAMETERS = {
  p: 'de propositiesleutel. Gelezen door energieadvies.html, dat er zijn kop en zijn belofte op zet. De aanvraagreis leest hem niet meer.',
  paginatype: 'het paginatype uit de classificatie. Gelezen door niemand.',
  product: 'de eerste productsleutel van de pagina. Gelezen door niemand.',
  /* "Gelezen door niemand" stond hier, en dat is sinds deze ronde onwaar.
     `aanvraag/aanvraag.js` leest hem en maakt er de ZOEKINTENTIE van — niet
     uit `intentie=`, want dat veld draagt vrije tekst die de rapportagemotor
     niet kent. Dat is met opzet zo gebouwd, maar het betekent dat deze
     parameter GEDRAG raakt en niet alleen attributie.

     DE GEVOLGTREKKING DIE DAARBIJ HOORT. Deze parameter draagt het type dat de
     PAGINA wil, OOK wanneer de vlag ervan uit staat — zo bewaart de terugval
     de oorspronkelijke bedoeling. Gemeten: 16 pagina's dragen
     `rapportagetype=netcongestieanalyse` terwijl die vlag op aan: false staat.
     De propositie valt daar correct terug (`p=pandadvies`), dus de BELOFTE op
     de pagina is in orde; wat meereist is de vraag van de bezoeker, en die
     ordent alleen de kansen. Een uitgeschakelde vlag kan hierlangs dus geen
     rapportagetype laten uitgeven — `intentieVan()` kiest geen type, hij
     sorteert. Zie de naadtoets in test/conversie.test.mjs. */
  rapportagetype:
    'het rapportagetype dat de PAGINA wil — ook, en vooral, wanneer de vlag ervan uit staat. '
    + 'Dit is hoe de terugval de oorspronkelijke bedoeling bewaart. Gelezen door '
    + 'aanvraag/aanvraag.js, die er de zoekintentie van maakt.',
};

/**
 * De lengte waarop een waarde wordt afgekapt, en waarom precies daar.
 *
 * `intentie` gaat op 60, en de GROND die hier stond is vervallen: er stond
 * "omdat aanvraag/aanvraag.js hem daar zelf afkapt", en die pagina leest
 * `intentie` niet meer — zij leest `rapportagetype`. De grens zelf blijft
 * staan, nu op haar eigen grond: dit veld is vrije tekst uit de classificatie
 * en hoort een URL niet te laten groeien. Gemeten over de 393 uitgegeven
 * links: de langste GEDECODEERDE waarde is exact 60 tekens, dus de grens
 * bijt werkelijk. Gecodeerd loopt diezelfde waarde op tot 74 tekens — wie op
 * de URL meet in plaats van op de waarde, leest een overschrijding die er
 * niet is.
 *
 * `rapportagetype` staat er met opzet NIET in, en dat is een meting en geen
 * vergetelheid: aanvraag.js kapt hem af op 60, en de langste sleutel in het
 * vlaggenregister is `bedrijventerreinrapportage` met 26 tekens. Een grens
 * hier zou vandaag nooit bijten. Zou een toekomstige sleutel over de 60 gaan,
 * dan luidt de parameter in de aanvraag anders dan in de URL; de naadtoets in
 * test/conversie.test.mjs meet daarom de langste sleutel tegen die 60.
 */
/* `bedrijventerrein` op 120 EN NIET OP 80: dat is de `maxlength` van het
   invoerveld in aanvraag/index.html en de afkapgrens in aanvraag/aanvraag.js.
   Een grens die hier strakker staat dan daar, levert een naam die de
   terreinmodule niet meer in het register terugvindt — en dan krijgt de
   bezoeker een kandidatenlijst voor een terrein dat de pagina exact kende.
   Gemeten over de 3.646 registernamen: de langste is 52 tekens
   ("HARINGHAVEN EN VISSERSHAVEN E.O. (NIET KADEGEBONDEN)"), dus deze grens
   bijt vandaag nergens — en op 80 zou zij dat ook niet doen. Zij staat op 120
   omdat dat de grens IS die het veld eronder stelt, en niet omdat de langste
   naam erom vraagt. */
export const MAXLENGTE = { intentie: 60, campagne: 60, gebied: 80, bedrijventerrein: 120 };

/** Elke parameternaam die deze engine mag uitgeven. */
export function toegestaneParameters() {
  return new Set([
    ...AANVRAAGVELDEN,
    ...Object.keys(PARAMETERALIASSEN),
    ...Object.keys(ATTRIBUTIEPARAMETERS),
  ]);
}

/* DE BESTEMMING IS VERZET, EN DE METING STAAT IN vlaggen.json.

   Tot 30 november 2026 was dit `/energieadvies#aanvraag`, met als grond dat
   automatische uitgifte niet was aangetoond. Het veld `wat_het_omzet` noemde
   zijn eigen voorwaarde: "een gemeten, geslaagde uitgifte via
   /api/public/site/rapport op de host die de site gebruikt". Die meting is
   gedaan — POST, status GEREED met elf modules, een ondertekende link met
   178.939 bytes PDF, en 404 zonder handtekening.

   DAT DIT ERTOE DOET, bleek bij de eerste browserreis vanaf een bestaande
   pagina: `/energieadvies` draagt een eigen brochureformulier zonder
   adresmatching en zonder rapportage. De 393 zojuist aangesloten pagina's
   wezen daar naartoe, en daarmee brak de keten uit §62 bij de eerste stap —
   terwijl elke knop wél netjes zijn context meedroeg. */
/* DE WAARDE STAAT NIET MEER HIER. Zij woont in lib/conversiepropositie.mjs,
   samen met de proposities die haar gebruiken, en wordt hier alleen
   doorgegeven zodat bestaande invoeren blijven werken.

   WAAROM: dit bestand had `aanvraag/` en de lib had `energieadvies`. Twee
   plekken, twee waarden, en de classificatie las de verkeerde — 423 records
   met een gewenste CTA naar een brochureformulier. De route stond hier ook
   mét sluitende streep, wat niets uitmaakte omdat `href()` die strooft, maar
   het verschil was niet te zien zonder beide bestanden te lezen. */
export { BESTEMMING };

/* Of de bezoeker het document op het moment zelf krijgt. Leest de vlag en
   staat niet los vast: wie de vlag terugzet, zet ook de teksten terug.

   EEN FUNCTIE EN GEEN CONSTANTE. Een const op moduleniveau wordt bij het
   laden uitgevoerd, en `vlaggen()` leest dan een variabele die een paar
   regels verderop pas wordt gedeclareerd — ReferenceError, de hele module
   laadt niet. Lui lezen is hier geen optimalisatie maar een voorwaarde. */
function automatisch() {
  return vlaggen()?._automatische_uitgifte?.mag === true;
}

/* ------------------------------------------------------------------- inlezen */

let _classificatie = null;
let _index = null;
let _vlaggen = null;

export function classificatie() {
  if (!_classificatie) _classificatie = JSON.parse(readFileSync(CLASSIFICATIEPAD, 'utf8'));
  return _classificatie;
}

export function vlaggen() {
  if (!_vlaggen) _vlaggen = JSON.parse(readFileSync(VLAGGENPAD, 'utf8'));
  return _vlaggen;
}

/** Alleen voor toetsen die een ander bestand willen laten lezen. */
export function herlaad() {
  _classificatie = null;
  _index = null;
  _vlaggen = null;
}

function index() {
  if (!_index) {
    _index = new Map();
    for (const p of classificatie().paginas) _index.set(p.url, p);
  }
  return _index;
}

/** '/regios/x' en 'regios/x' en 'regios/x.html' leiden alle naar dezelfde pagina. */
export function normaliseerUrl(u) {
  let r = String(u).trim();
  r = r.replace(/[?#].*$/, '');
  r = r.replace(/\.html$/, '');
  r = r.replace(/^\/+/, '').replace(/\/+$/, '');
  /* `index` is de wortel. Dezelfde regel als in lib/paden.mjs, zodat een route
     daar en hier hetzelfde betekent. */
  if (r === '' || r === 'index') return '/';
  return `/${r}`;
}

/**
 * De waarde van `van=`: de route zonder schuine streep ervoor, zoals het blok
 * op de regiopagina's hem vandaag draagt (`van=regios%2Fgelderland%2Farnhem`).
 * De homepage heet daar `index` en niet een lege tekst — een lege parameter
 * valt uit de querystring weg en dan is de herkomst van de homepage weg.
 */
export function routeVan(url) {
  const r = normaliseerUrl(url);
  return r === '/' ? 'index' : r.replace(/^\//, '');
}

export function pagina(url) {
  return index().get(normaliseerUrl(url)) || null;
}

/* ------------------------------------------------------------------ waarheid */

/* ============================================================================
   DE VLAG `rapportageproducten` — §57, ONDERDEEL TWEE
   ----------------------------------------------------------------------------
   DEZE VLAG STAAT VÓÓR data/seo/vlaggen.json EN VERVANGT HET NIET. Dat bestand
   is het BELEID per rapportagetype — veertien besluiten met per besluit een
   gemeten reden, en `scripts/seo/test/conversie.test.mjs` toetst elke reden
   opnieuw tegen de laag waar zij uit komt. Daar een tweede waarheid naast
   zetten zou de zwakste van de twee worden; dat is in deze repository al drie
   keer gebeurd.

   WAT DE CENTRALE VLAG DAARAAN TOEVOEGT, is wat §57 vraagt en dat bestand niet
   kan geven: ÉÉN schakelaar voor het hele onderdeel. Met `VLAG_RAPPORTAGE-
   PRODUCTEN=uit` komt elke vlag uit dat bestand terug met `aan: false` — de
   veertien besluiten blijven staan, maar geen enkel type wordt bij naam
   belooft.

   EN DE TERUGVAL IS AL GEBOUWD. Een uitgeschakelde typevlag valt langs
   `terugvalSleutel()` terug op de bestaande adviespropositie, met het gewenste
   type bewaard in de parameter `rapportagetype`. Deze vlag hergebruikt dat
   pad en bouwt er geen tweede: `aan: false` is een stand die deze module al
   veertien keer per run verwerkt.
   ========================================================================== */

/** De vlag van een rapportagetype, of null wanneer het type niet bestaat. */
export function vlagVoor(rapportagetype) {
  if (!rapportagetype) return null;
  const vlag = vlaggen().vlaggen[rapportagetype] || null;
  if (!vlag) return null;
  if (centraalAan('rapportageproducten')) return vlag;
  return {
    ...vlag,
    aan: false,
    reden: `${centraleWeigering('rapportageproducten')} Het besluit in data/seo/vlaggen.json blijft `
      + `staan en luidt: ${vlag.reden}`,
    /* HET BESLUIT UIT HET BESTAND BLIJFT LEESBAAR NAAST DE VLAG. Zonder dit
       veld zou een lezer niet kunnen onderscheiden of dit type uit staat
       vanwege het centrale onderdeel of vanwege zijn eigen poorten — en dat
       zijn twee verschillende mededelingen met twee verschillende acties. */
    aan_volgens_beleid: vlag.aan === true,
    uit_door_centrale_vlag: true,
  };
}

export function staatAan(rapportagetype) {
  return vlagVoor(rapportagetype)?.aan === true;
}

/**
 * Mag deze pagina een conversieweg hebben?
 *
 * Drie keer nee, en elke keer om een andere reden die in de classificatie
 * staat. Een doorverwijsstub hoort niet te converteren maar door te verwijzen;
 * een juridische pagina hoort te informeren; en een pagina zonder
 * rapportagetype heeft niets om aan te vragen — de classificatie zegt dat zelf
 * in `cta_gewenst_grond`: "zonder rapportagetype is er geen aanvraag om te
 * doen; een knop zou een product beloven dat deze pagina niet heeft".
 */
export function geenConversieweg(p) {
  if (!p) return 'deze url staat niet in de paginaclassificatie';
  if (p.doorverwijzing_naar) return `doorverwijsstub naar ${p.doorverwijzing_naar}`;
  if (p.paginatype === 'juridisch') return 'juridische pagina';
  if (!p.rapportagetype) return p.cta_gewenst_grond || 'geen rapportagetype, dus geen aanvraag om te doen';
  return null;
}

/* ---------------------------------------------------------------- terugval */

/** Welke bestaande propositie hoort bij de entiteit van dit rapportagetype? */
export function terugvalSleutel(p, vlag) {
  const tabel = vlaggen()._terugvalproposities;
  /* De vlag noemt zijn eigen terugval; dat is beleid en gaat voor. */
  if (vlag?.fallback && PROPOSITIES[vlag.fallback]) return vlag.fallback;
  const entiteit = p?.rapportagetype_entiteit || p?.vastgoedcontext_entiteit;
  const uit = tabel[entiteit] || tabel.overig;
  return PROPOSITIES[uit] ? uit : 'oplossing';
}

/* -------------------------------------------------------------- parameters */

function kort(s, n) {
  const t = String(s).trim().replace(/\s+/g, ' ');
  return t.length <= n ? t : t.slice(0, n).trimEnd();
}

/**
 * De parameters die met de knop meegaan.
 *
 * `rapportagetype` draagt ALTIJD het type dat de pagina wil, ook wanneer de
 * vlag uit staat. Dat is de kern van de terugval: de knop belooft minder, de
 * lead weet nog precies waar hij vandaan komt.
 */
export function parametersVoor(p, { propositie, rapportagetype, campagne = null } = {}) {
  const prm = {};

  /* 1 · de herkomst. `van` is de naam die beide pagina's lezen; aan de andere
         kant landt hij in het AANVRAAGVELD `herkomst_url`. */
  prm.van = routeVan(p.url);
  prm.p = PROPOSITIES[propositie].propositie;

  /* 2 · aliassen naar een AANVRAAGVELD, alleen wanneer de waarde dat veld ook
         werkelijk kan vullen */
  /* GEEN TYPE DAT DE AANVRAAGREIS NIET KENT. Hier stond alleen de controle op
     VASTGOEDTYPEN, en dat is het contract van de RAPPORTAGEMOTOR — niet van de
     reis. `portefeuille` staat wél in dat contract en niet in de keuzelijsten
     van aanvraag/aanvraag.js, en draagt daarom `in_aanvraagreis: false`.

     Gemeten gevolg zonder deze regel: /toepassingen/meerdere-locaties gaf
     `type=portefeuille` mee, de reis kende het type niet, het voorstel
     verdween stil, en het formulier hield het uit het adres gemeten
     `bedrijfspand`. Een voorstel dat niet kan worden overgenomen, is geen
     voorstel maar ruis — en het laat de lezer denken dat zijn keuze is
     doorgegeven. */
  if (p.vastgoedcontext
      && Object.hasOwn(VASTGOEDTYPEN, p.vastgoedcontext)
      && VASTGOEDTYPEN[p.vastgoedcontext].in_aanvraagreis !== false) {
    prm.type = p.vastgoedcontext;
  }
  /* Een provincie is geen gemeente en `land` is al helemaal niets. Alleen op
     niveau gemeente en plaats is `geografie.naam` een gemeentenaam — zo staat
     het in de legenda van de classificatie. */
  const geo = p.geografie || {};
  if (geo.naam && (geo.niveau === 'gemeente' || geo.niveau === 'plaats')) {
    prm.gebied = kort(geo.naam, MAXLENGTE.gebied);
  }
  /* HET TERREIN NAAST DE GEMEENTE, EN NIET IN PLAATS ERVAN. §3 van de
     dertiende opdracht: "Gebruik de exacte terreinidentificatie vanuit de
     landingspagina en niet uitsluitend de gemeentenaam" en "De bezoeker mag
     niet opnieuw hoeven invoeren wat de landingspagina al weet."

     De parameter heet zoals het AANVRAAGVELD heet, dus staat hij in categorie
     1 en heeft hij geen alias nodig: `bedrijventerrein` zit in AANVRAAGVELDEN.
     `aanvraag/aanvraag.js` leest hem en vult er het terreinveld mee voor, met
     een hint erbij dat de waarde van de verwijzende pagina komt.

     ALLEEN BIJ HET TYPE DAT HEM KAN GEBRUIKEN. `toonTerreinveld()` maakt het
     veld leeg zodra het gekozen vastgoedtype iets anders is; een terreinnaam
     op een pandreis is dus geen voorvulling maar ruis in `page_url`. De
     voorwaarde staat op `prm.type` en niet op `p.vastgoedcontext`, want dat is
     precies het veld dat hierboven is gekeurd op `in_aanvraagreis`. */
  if (geo.terrein && prm.type === 'bedrijventerrein') {
    prm.bedrijventerrein = kort(geo.terrein, MAXLENGTE.bedrijventerrein);
  }

  /* 3 · twee AANVRAAGVELDEN onder hun eigen naam */
  if (p.intentie_primair) prm.intentie = kort(p.intentie_primair, MAXLENGTE.intentie);
  if (campagne) prm.campagne = kort(campagne, MAXLENGTE.campagne);

  /* 4 · attributie */
  prm.paginatype = p.paginatype;
  if (p.product?.length) prm.product = p.product[0];
  if (rapportagetype) prm.rapportagetype = rapportagetype;

  return prm;
}

/** Een querystring. Scheidt met `&`; de HTML-kant maakt daar `&amp;` van. */
export function querystring(prm) {
  const paren = Object.entries(prm).filter(([, v]) => v !== undefined && v !== null && v !== '');
  if (!paren.length) return '';
  return `?${paren.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&')}`;
}

/* -------------------------------------------------------------------- koppen */

function gebiedsnaam(p) {
  const geo = p.geografie || {};
  if (!geo.naam) return null;
  if (geo.niveau === 'gemeente' || geo.niveau === 'provincie') return geo.naam;
  if (geo.niveau === 'plaats') return geo.plaats || geo.naam;
  return null;
}

function kopVoor(p, { aan, entiteit }) {
  const naam = gebiedsnaam(p);
  const overGebied = entiteit === 'gebied';
  /* OP EEN TERREINPAGINA NOEMT DE KOP HET TERREIN, en niet de gemeente
     eromheen. `gebiedsnaam()` blijft met opzet de GEMEENTE geven: die naam
     gaat in `gebied=` en moet een gemeente zijn die de motor kan opzoeken.
     Alleen de KOP mag fijner zijn dan de parameter, want hij is tekst voor een
     lezer en geen sleutel. Zonder deze regel stond er "Een rapportage over
     Emmen" boven een knop die "Vraag de rapportage over dit bedrijventerrein
     aan" heet — twee onderwerpen in één blok. */
  const terrein = p.geografie?.terrein || null;
  if (aan && terrein && p.rapportagetype === 'bedrijventerreinrapportage') {
    return `Een rapportage over ${terrein}`;
  }
  if (aan) {
    if (overGebied) return naam ? `Een rapportage over ${naam}` : 'Een rapportage over dit gebied';
    return 'Een rapportage over uw pand';
  }
  if (overGebied) return naam ? `Een energieadvies voor ${naam}` : 'Een energieadvies voor dit gebied';
  if (entiteit === 'pand' || entiteit === 'verblijfsobject') return 'Een energieadvies voor uw pand';
  return 'Een energieadvies voor uw situatie';
}

/* ================================================================= ANTWOORD */

/**
 * De conversieweg van een pagina.
 *
 * @param {string|object} urlOfPagina  een url ('/regios/gelderland/arnhem'),
 *        of een paginaobject uit de classificatie.
 * @param {object} [opties]
 * @param {string} [opties.kop]        eigen kop; de generator van een pagina
 *        heeft vaak een betere dan deze module kan bedenken.
 * @param {string} [opties.campagne]   de campagneattributie, als tekst. Dit is
 *        het AANVRAAGVELD `campagne`. Vibe Energy heeft in deze repository geen
 *        campagneregister, dus de waarde komt van de aanroeper — een
 *        advertentielink, een nieuwsbrief. Hij wordt nooit verzonnen.
 * @returns {object|null} null wanneer deze pagina geen conversieweg hoort te
 *        hebben. De reden staat dan in `geenConversieweg(pagina)`.
 */
export function conversieVoor(urlOfPagina, opties = {}) {
  const p = typeof urlOfPagina === 'string' ? pagina(urlOfPagina) : urlOfPagina;
  if (geenConversieweg(p)) return null;
  /* DE VLAG `conversieflow` — §57, ONDERDEEL EEN, OP DE TWEEDE WEG.
     `null` is hier geen nieuwe uitkomst maar de bestaande: `geenConversieweg()`
     levert hem al voor een doorverwijsstub, een juridische pagina en een pagina
     zonder rapportagetype, en elke aanroeper kan hem. `conversieOverzicht()`
     slaat hem over en `conversieBlokHtml(null)` geeft een lege tekenreeks. Met
     deze vlag uit draagt geen enkele pagina een conversieblok. */
  if (!centraalAan('conversieflow')) return null;

  const gewenst = p.rapportagetype;
  const vlag = vlagVoor(gewenst);
  const aan = vlag?.aan === true;

  const terugval = aan ? null : terugvalSleutel(p, vlag);
  const propositie = aan ? null : terugval;
  const prop = aan ? null : PROPOSITIES[terugval];

  /* De propositiesleutel die in de parameter `p` komt.

     BIJ EEN ACTIEVE VLAG DE PROPOSITIE VAN HET TYPE, en dat was hier fout.
     Er stond: "bij een actieve vlag bestaat er geen propositie voor dat type
     in conversiepropositie.mjs, dus dragen wij de propositie van de
     ENTITEIT". Dat laatste klopte als gedrag maar de grond was onjuist — de
     tabel PROPOSITIE_PER_RAPPORTAGETYPE bestond wél, alleen stond zij in
     classificeer.mjs en kende deze module haar niet.

     GEMETEN GEVOLG. `netcongestieanalyse` heeft entiteit `pand`, dus gaf de
     entiteitsroute `p=pandadvies` met lead_type `contact`. De propositie
     `netcongestie` bestaat, draagt haar eigen label EN lead_type
     `netcongestie` — een soort die het platform voor merk vibe accepteert.
     Een aanvraag voor een netcongestieanalyse kwam daardoor als een gewone
     contactlead binnen, zonder dat iets rood werd.

     De entiteitsroute blijft de TERUGVAL: voor een type zonder eigen
     propositie, en voor elke uitgeschakelde vlag. */
  const propositieVanType = aan ? PROPOSITIE_PER_RAPPORTAGETYPE[gewenst] : null;
  const propositieSleutel = propositie
    || (propositieVanType && PROPOSITIES[propositieVanType] ? propositieVanType : null)
    || terugvalSleutel(p, vlag);

  const parameters = parametersVoor(p, {
    propositie: propositieSleutel,
    rapportagetype: gewenst,
    campagne: opties.campagne || null,
  });

  /* DE BELOFTE VOLGT DE GEMETEN WERKELIJKHEID.
     Zolang `_automatische_uitgifte.mag` false was, beloofde elke tekst
     menselijke opvolging binnen een termijn — want dat was wat er gebeurde.
     Sinds de uitgifte is gemeten (zie de vlag), krijgt de bezoeker het
     document op het moment zelf, en dan is "u hoort binnen twee werkdagen
     van ons" onjuist én te bescheiden. Een belofte die niet klopt, klopt ook
     niet als zij te laag is. */
  const staart = automatisch()
    ? ' Een aanvraag kost een minuut; u krijgt de rapportage direct, achter een persoonlijke link.'
    : ` Een aanvraag kost een minuut; u hoort ${TERMIJN_HANDMATIG} van ons.`;
  const ctaTekst = aan ? vlag.cta_label : prop.label;
  const tekst = (aan ? vlag.belofte : prop.belofte) + staart;

  const ctaRoute = BESTEMMING.route;
  const ctaUrl = `${href(ctaRoute)}${querystring(parameters)}${BESTEMMING.anker}`;

  return {
    aan,
    product: aan ? gewenst : terugval,
    rapportagetype: gewenst,
    entiteit: p.rapportagetype_entiteit || null,
    kop: opties.kop || kopVoor(p, { aan, entiteit: p.rapportagetype_entiteit }),
    tekst,
    ctaTekst,
    ctaRoute,
    ctaUrl,
    parameters,
    /* Een handmatig opgevolgde aanvraag mag nooit als automatisch rapport
       worden gepresenteerd. Deze vlag staat in het antwoord zodat niemand hem
       hoeft op te zoeken. */
    automatisch: automatisch(),
    secundair: p.cta_secundair
      ? { href: p.cta_secundair.href, label: p.cta_secundair.label }
      : null,
    fallback: aan ? null : {
      propositie: terugval,
      naar: ctaRoute,
      van_rapportagetype: gewenst,
      reden: vlag ? vlag.reden : `${gewenst} heeft geen vlag in data/seo/vlaggen.json`,
      bewaard_in_parameters: ['rapportagetype', 'paginatype', 'product', 'intentie']
        .filter((k) => Object.hasOwn(parameters, k)),
    },
  };
}

/** Elke pagina met een conversieweg, in de volgorde van de classificatie. */
export function conversieOverzicht(opties = {}) {
  const uit = [];
  for (const p of classificatie().paginas) {
    const c = conversieVoor(p, opties);
    if (c) uit.push({ url: p.url, ...c });
  }
  return uit;
}

/* ===================================================================== HTML
   HIER STOND EEN TWEEDE RENDERER VAN HET CONVERSIEBLOK, EN DIE IS WEG
   ----------------------------------------------------------------------------
   `conversieBlokHtml()` bouwde `<section class="ve-sec ve-sec--xl">` met
   `.ve-slot--dark`, `.ve-h2`, `.ve-lead` en de twee knoppen — dezelfde opmaak
   die `conversie()` in scripts/seo/lib/sjabloon.mjs bouwt. Zijn eigen kop zei
   waarom dat niet kon: "Afwijken zou een tweede opmaak voor hetzelfde blok
   opleveren, en vibe.css draagt er maar een."

   GEMETEN WIE HEM GEBRUIKTE: niemand. Een grep over scripts/, api/, aanvraag/
   en intelligence/ gaf alleen deze definitie en drie aanroepen in zijn eigen
   toetsbestand. Alle generatoren — genereer.mjs, genereer-nationaal.mjs,
   genereer-nieuws.mjs — gaan via `conversie()` uit sjabloon.mjs; dát is de
   functie die de 400 pagina's op schijf heeft geschreven.

   DAT MAAKTE DE TOETSEN ERONDER SCHADELIJK EN NIET NUTTIG. Twee toetsen
   beweerden "het blok draagt de klassen die vibe.css werkelijk heeft" en "het
   blok lekt geen HTML uit een tekst", en zij bewezen dat over code die niets
   uitlevert. De renderer die het wél doet, droeg die twee uitspraken niet. Een
   groene toets over een onbereikbare functie is precies de valse zekerheid die
   duurder is dan een gemiste bevinding.

   DE TOETSEN ZIJN VERHUISD en staan nu op `conversie()` uit sjabloon.mjs, met
   het escape-contract van die functie erbij — zie test/conversie.test.mjs.
   ========================================================================== */

/* ================================================================== POORTEN
   Hulpstukken die de toetsen gebruiken. Zij staan hier en niet in het
   toetsbestand omdat een volgende stap ze ook nodig heeft: wie het blok op een
   pagina zet, hoort eerst te kunnen vragen of de knop ergens op uitkomt.
   ========================================================================== */

/** Bestaat de pagina waar deze route naar wijst, als bestand in de repository? */
export function routeBestaat(route) {
  const r = String(route).replace(/^\/+|\/+$/g, '');
  const kandidaten = r === '' || r === 'index'
    ? ['index.html']
    : [`${r}.html`, join(r, 'index.html')];
  return kandidaten.some((k) => existsSync(join(WORTEL, k)));
}

/**
 * Woorden die een rapportagetype bij name noemen. Een vlag die uit staat mag
 * geen van deze woorden in zijn knoptekst of belofte hebben staan.
 *
 * De lijst is per type met de hand gezet en niet uit de sleutel gegenereerd:
 * 'zonpotentieel' zou anders alleen op zichzelf matchen, terwijl de misleidende
 * variant 'zonpotentieelrapportage' of 'potentieel van uw dak' heet.
 */
export const PRODUCTWOORDEN = {
  netcongestieanalyse: ['netcongestieanalyse', 'netcongestie-analyse', 'congestieanalyse', 'congestiestatus', 'congestie'],
  bedrijventerreinrapportage: ['bedrijventerreinrapportage', 'bedrijventerrein'],
  portefeuillescan: ['portefeuillescan', 'portefeuillerapportage', 'portefeuille'],
  appartementenrapportage: ['appartementenrapportage', 'appartementenscan'],
  gebiedsrapportage: ['gebiedsrapportage'],
  vastgoedenergieanalyse: ['vastgoedenergieanalyse'],
  'vve-analyse': ['vve-analyse'],
  zonpotentieel: ['zonpotentieel', 'zonpotentieelrapportage'],
  laadpleinanalyse: ['laadpleinanalyse'],
  batterijverkenning: ['batterijverkenning'],
  'ems-verkenning': ['ems-verkenning', 'emsverkenning'],
  subsidieverkenning: ['subsidieverkenning'],
  elektrificatieanalyse: ['elektrificatieanalyse'],
  'collectieve-verkenning': ['collectieve verkenning', 'collectieve-verkenning'],
};

/** Noemt deze tekst dit rapportagetype? */
export function noemtProduct(tekst, rapportagetype) {
  const woorden = PRODUCTWOORDEN[rapportagetype] || [rapportagetype];
  const t = String(tekst).toLowerCase();
  return woorden.some((w) => t.includes(w.toLowerCase()));
}

/**
 * Beloftes die niemand hier mag doen, met de gemeten reden erbij. Dit is geen
 * stijllijst: elke regel verwijst naar een laag die het getal of de uitspraak
 * vandaag niet kan leveren.
 */
export const VERBODEN_BELOFTEN = [
  { woord: 'energiescan', waarom: 'er bestaat geen energiescan, niet als product en niet als formulier — dat was de gemeten reden dat conversiepropositie.mjs is gemaakt' },
  { woord: 'terugverdientijd', waarom: 'er staat geen financiele module in MODULES en PRIJSSTATUS verbiedt een getal zonder goedgekeurde prijs' },
  { woord: 'terugverdien', waarom: 'zie terugverdientijd' },
  { woord: 'rendement', waarom: 'zie terugverdientijd' },
  { woord: 'businesscase', waarom: 'zie terugverdientijd' },
  /* DE UITKOMST BLIJFT, DE GROND IS ANDERS. Hier stond "capaciteitskaart
     staat op WACHT_OP_LICENTIE; de netbeheerdermodule zet er een voorbehoud in
     plaats van een status". Die status bestaat niet meer en het document
     draagt de status wél — gemeten voor Westblaak 100 Rotterdam: vier rijen
     met kleur, gebiedsnaam en meetdatum.

     De juiste grond is de GEBRUIKSVORM. PER_GEBRUIKSVORM.SEO_PAGINA in
     scripts/rapport/capaciteit/bron.mjs staat op GEWEIGERD: de bron geeft
     geen licentieverklaring voor openbaar hergebruik, alleen een disclaimer,
     en robots.txt zet Content-Signal use=reference. Een OPENBARE pagina mag
     dus geen status uit deze bron dragen.

     Dat verbiedt het woord in een knoptekst en een paginabelofte, en niet de
     DIENST: `netcongestieanalyse` mag wel op de knop staan, want dat is een
     dienstnaam en geen gegeven. Zie het onderscheid A/C in de kop van
     bron.mjs. */
  { woord: 'congestiestatus', waarom: 'PER_GEBRUIKSVORM.SEO_PAGINA staat op GEWEIGERD: geen brongegevens op een openbare pagina. Het KLANTRAPPORT draagt de status wel, en de knop mag de dienst bij naam noemen' },
  /* DEZE DRIE WAREN VERBODEN OMDAT DE UITGIFTE NIET WAS GEMETEN, en zijn dat
     niet meer sinds zij wél is gemeten. Zij staan hier met hun voorwaarde,
     zodat het terugzetten van de vlag ze vanzelf weer verbiedt. */
  ...(automatisch() ? [] : [
    { woord: 'automatisch', waarom: '_automatische_uitgifte.mag is false: er is geen gemeten uitgifte zonder mens' },
    { woord: 'binnen enkele seconden', waarom: 'zie automatisch' },
    { woord: 'meteen in uw mailbox', waarom: 'zie automatisch' },
  ]),
  { woord: 'kwartierdata', waarom: 'die vraag hoort bij de commerciele verdieping en niet bij de eerste conversiedrempel' },
  { woord: 'aansluitwaarde', waarom: 'zie kwartierdata' },
  { woord: 'jaarverbruik', waarom: 'zie kwartierdata' },
];

/** Alle verboden velden, voor de toets op de parameters. */
export const VERBODEN_PARAMETERS = VERBODEN_AANVRAAGVELDEN;
