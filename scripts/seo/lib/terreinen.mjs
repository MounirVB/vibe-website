/* ============================================================================
   DE SEO-BRUG NAAR HET TERREINREGISTER
   ----------------------------------------------------------------------------
   WAAROM DEZE MODULE BESTAAT, en waarom zij zo dun is.

   `scripts/rapport/bedrijventerreinen/index.mjs` leest het IBIS-register met
   37 attributen per terrein, verrijkt een rij tot een veertienveldenprofiel
   met per veld een stand, en kent vijf KANSREGELS die een terreinattribuut aan
   een Vibe-oplossing koppelen. Dat is alles wat §3 van de negende opdracht van
   een terreinpagina vraagt — en het stond er al.

   GEMETEN OP 7 DECEMBER 2026: `scripts/seo/` importeerde die module NUL keer.
   `ibis-kenmerken.json` komt in de hele SEO-laag niet voor. De SEO-kant las
   het DUNNE bestand `data/bewijs/bedrijventerreinen.json` met zeven velden, en
   gebruikte daarvan vijf. Zevenendertig attributen lagen klaar en vijf werden
   gebruikt.

   Deze module is die ontbrekende import, en niets meer. Zij rekent geen kans
   uit, bedenkt geen veld en schrijft geen tekst: dat doet de rapportlaag al.
   Zij doet drie dingen die de SEO-laag nodig heeft en de rapportlaag niet:

     1 EEN STABIELE ROUTE PER TERREIN. De rapportlaag kent een RIN; een URL
       kent die niet. `routeVoorTerrein()` maakt er een pad van en lost de
       botsingen op die werkelijk voorkomen.
     2 EEN PUBLICATIEOORDEEL. §3 zegt: "Ontbrekende niet-essentiële gegevens
       mogen niet automatisch leiden tot afwijzing wanneer de resterende inhoud
       voldoende unieke waarde biedt." Dat vraagt een maat voor "voldoende",
       en die staat hier met haar gemeten grond.
     3 DE FEITEN IN SEO-VORM. De renderer wil per terrein een lijst van
       gemeten uitspraken met hun veldnaam erbij, niet een profielobject.

   WAT HIER MET OPZET NIET GEBEURT: een getal invullen dat het register niet
   draagt. Een ontbrekend veld blijft ontbrekend en wordt op de pagina ook zo
   benoemd. §4 van de opdracht: "Verzin geen gegevens."
   ========================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  laadTerreinregister, terreinenVoorGemeente, verrijk, KANSREGELS,
} from '../../rapport/bedrijventerreinen/index.mjs';
/* DE DAKLAAG WOONT IN EEN EIGEN MODULE naast deze; zie de kop daarvan voor
   waarom zij niet bij laadGrenzen() en laadPanden() hieronder staat. */
import { laadDakvlakken } from './dakvlakken.mjs';

export const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/* ----------------------------------------------------------------- SLEUTELS
   `slugify` staat ook in pseo/entiteiten.mjs. Die module trekt het hele
   netbeheerder-, subsidie- en initiatievenregister mee bij het laden, en de
   routebouwer heeft daar niets aan nodig. Dezelfde regel, bewust herhaald, met
   een toets die de twee naast elkaar legt — zo is er geen import die een
   generator aan een rapportagemodule knoopt om zeven regels tekstbewerking. */
export function slugify(s) {
  return String(s)
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const WORTELPAD = 'bedrijventerreinen';

/* DE BOTSING IS GEMETEN EN NIET AANGENOMEN. Over de 3.646 terreinen botst de
   naamslug drie keer binnen één gemeente:
     gemeente 1966  industrieterrein  RIN 176 tegen RIN 4
     gemeente 1978  lekdijk           RIN 170104 tegen RIN 170590
     gemeente 0715  langeweg          RIN 29201535 tegen RIN 2828
   Drie van 3.646. Die drie krijgen hun RIN achter de slug; de overige 3.643
   houden een schone naam. Een RIN voor ALLE terreinen zou 3.643 leesbare URL's
   bederven om drie uitzonderingen heen, en een slug zonder tiebreaker zou drie
   pagina's stil laten overschrijven — poort 1 zou dat als
   'INDEX zonder bestand' melden en de oorzaak niet noemen. */
export function routeVoorTerrein(rij, { gemeenteslug, botst = false }) {
  const naam = slugify(rij.naam);
  const staart = botst ? `${naam}-${rij.rin}` : naam;
  return `${WORTELPAD}/${gemeenteslug}/${staart}`;
}

/* ------------------------------------------------------- HET PUBLICATIEOORDEEL
   §3 verbiedt een afwijzing op een ontbrekend NIET-ESSENTIEEL gegeven en eist
   tegelijk "voldoende unieke waarde". Dat zijn twee eisen die alleen samen
   werken wanneer je opschrijft WELKE velden essentieel zijn, en dat is hier
   gedaan op de stand van het register en niet op een wens.

   DRIE ESSENTIELE VELDEN, elk met zijn gemeten grond:

     naam       zonder naam is er geen pagina-onderwerp. Gemeten: 3.646 van
                3.646 rijen dragen PLAN_NAAM.
     gemeente   zonder gemeente is er geen plaats, geen kruimelpad en geen
                interne link naar de gemeentepagina. Gemeten: de 88 rijen
                zonder gemeentesleutel zijn bij de import al overgeslagen, dus
                alle 3.646 in het register dragen hem.
     peiljaar   de licentievoorwaarde van IBIS is letterlijk "altijd met het
                peiljaar erbij". Een terrein zonder peiljaar mag dus niet
                gepubliceerd worden — niet omdat de pagina dan dun is, maar
                omdat het recht het niet toelaat. Gemeten: 311 rijen op 2022,
                3.335 op 2024, nul zonder.

   EN EEN ONDERGRENS AAN ONDERSCHEIDENDE FEITEN. Een pagina die van haar
   terrein alleen de naam en de gemeente weet, is een plaatsnaam in een
   sjabloon — precies wat §4 verbiedt. De maat is het aantal FEITELIJKE
   attributen boven de drie essentiële, en de grens staat op de stand die
   gemeten is in plaats van gekozen: zie `ONDERGRENS_EIGEN_FEITEN` hieronder. */
export const ESSENTIEEL = Object.freeze(['naam', 'gemeente', 'peiljaar']);

/* `X` EN `Y` ZIJN GEEN WAARDEN MAAR PLAATSHOUDERS, en dat is de belangrijkste
   correctie in deze module. IBIS vult een categorisch veld dat niet van
   toepassing of niet bekend is met de letter `X` (en bij
   `oorzaak_veroudering` ook met `Y`). Gemeten over de 3.646 rijen:

     oorzaak_veroudering    X 2.130 · Y 487
     externe_bereikbaarheid X 1.514
     parkeren               X 1.401
     max_milieucategorie    X 204
     type                   X 248
     spoorontsluiting       X 72 · waterontsluiting X 95

   EEN EERSTE VERSIE VAN DEZE MODULE TELDE DIE LETTERS ALS FEIT. Gevolg,
   gemeten: alle 3.646 terreinen haalden elke ondergrens tot en met 11, en de
   verdeling leek min 15 / mediaan 20 / max 22. Een poort die alles doorlaat
   meet niets — en die poort zou de hele publicatie hebben goedgekeurd op een
   kolom vol `X`. Hij telt ze nu niet.

   EEN NUL TELT WEL. `ha_uitgeefbaar: 0` komt 3.098 keer voor en is een echt
   antwoord: er is geen uitgeefbare grond meer. Dat is juist commercieel
   relevant — een vol terrein groeit niet meer de breedte in. Hetzelfde voor
   `verouderd: false` en `parkmanagement: false`: een gemeten nee. */
const PLAATSHOUDERS = Object.freeze(new Set(['X', 'Y', '']));

const echtGevuld = (v) => {
  if (v === null || v === undefined) return false;
  if (typeof v === 'number') return !Number.isNaN(v);
  if (typeof v === 'boolean') return true;
  return !PLAATSHOUDERS.has(String(v).trim());
};

/* DE ONDERSCHEIDENDE VELDEN ZIJN GEMETEN EN NIET GEKOZEN.
   De vraag is niet welk veld gevuld is, maar welk veld een terrein
   onderscheidt van zijn BUREN — want dat is precies wat de overlappoort
   vergelijkt. Gemeten op 7 december 2026 over de 324 gemeenten met meer dan
   één terrein: in hoeveel van die gemeenten draagt het veld meer dan één
   waarde?

     ha_bruto            324/324      max_milieucategorie 257/324
     ha_netto            324/324      start_jaar          252/324
     ha_uitgegeven       300/324      kern_naam           230/324
     ha_uitgeefbaar      208/324      vol                 229/324
     verouderd           199/324      milieuzone          189/324
     waterontsluiting    186/324      parkmanagement      161/324
     externe_bereikb.    125/324      parkeren            122/324
     oorzaak_veroudering 105/324      plan_fase           102/324
     type                 93/324      spoorontsluiting     92/324
     opmerking_jaar       34/324

   EN DRIE VELDEN DIE VRIJWEL NIETS ONDERSCHEIDEN, dus hier niet meetellen:

     terreinbeheer        19/324      gegevensbeheer       13/324
     status                5/324

   Die drie zijn administratieve attributen van de PROVINCIE of de gemeente —
   wie het register bijhoudt, wie het terrein beheert, of de rij geaccordeerd
   is. Zij staan op bijna elke rij en zijn binnen een gemeente bijna altijd
   gelijk. Ze meetellen zou een pagina drie punten geven voor informatie die
   haar van haar buurpagina niet onderscheidt, en dat is precies de illusie
   waar §4 van de opdracht tegen is. Ze mogen wel op de pagina staan; ze tellen
   alleen niet mee in het publicatieoordeel. */
export const ONDERSCHEIDENDE_VELDEN = Object.freeze([
  'ha_bruto', 'ha_netto', 'ha_uitgegeven', 'ha_uitgeefbaar',
  'plan_fase', 'type', 'max_milieucategorie', 'milieuzone',
  'start_jaar', 'parkmanagement', 'verouderd', 'oorzaak_veroudering',
  'externe_bereikbaarheid', 'spoorontsluiting', 'waterontsluiting', 'parkeren',
  'kern_naam', 'vol', 'opmerking_jaar',
]);

/* ONDERGRENS 11, EN HET GETAL IS EEN MEtING.
   Gemeten op 7 december 2026 over alle 3.646 rijen met `telOnderscheidend()`,
   mét de plaatshouders eruit en zonder de drie administratieve velden:

     minimum 7 · 10e percentiel 12 · mediaan 16 · 90e percentiel 18 · maximum 19

   En de uitkomst per grens, over dezelfde 3.646:

     grens  7 → 3.646     grens 10 → 3.562
     grens  8 → 3.638     grens 11 → 3.498   (95,9 %)
     grens  9 → 3.628     grens 16 → de mediaan, dus ongeveer de helft

   De grens staat op 11 — tussen het 10e percentiel en de mediaan. Dat is de
   stand waarbij een pagina naast haar naam, gemeente en peiljaar minstens elf
   eigen uitspraken over dít terrein draagt, en dat is genoeg voor meer dan één
   alinea die nergens anders staat. Hij staat NIET op de mediaan: dan zou de
   helft van een register wegvallen dat de directie juist als uitgangspunt
   aanwijst. Hij staat ook niet op het minimum of op 7: dan laat de poort alle
   3.646 door en meet hij niets, en dat is de fout die hierboven al één keer is
   gemaakt.

   148 terreinen vallen hierop af. Dat is de prijs, en hij staat in het
   verslag; §11 van de opdracht vraagt het aantal afgekeurde pagina's met
   concrete redenen.

   DE TERREINGRENS TELT HIER MET OPZET NIET MEE, en dat is een keuze tegen het
   gemak in. Sinds 8 december 2026 draagt elk terrein ook vier gemeten waarden
   uit zijn grens — oppervlakte, omtrek, aantal losse vlakken en compactheid.
   Die aan `ONDERSCHEIDENDE_VELDEN` toevoegen zou elk terrein vier punten
   hoger zetten, en dan zou deze grens van 11 plots 95,9 % naar bijna 100 %
   doorlaten zonder dat er één terrein inhoudelijk rijker is geworden. De
   verdeling en de grens horen bij elkaar; wie de ene verschuift, moet de
   andere opnieuw afleiden met dezelfde regel (tussen het 10e percentiel en de
   mediaan). Dat is hier niet gedaan.

   WAAR DE GRENS WEL WERKT: in de TEKST. De vormsecties in
   genereer-terreinen.mjs zetten per terrein eigen regels op de pagina, en die
   verlagen de overlap die `kies-terreinen.mjs` meet. Dat is de weg waarlangs
   méér terreinen publiceerbaar worden — meer eigen tekst, niet een lagere
   drempel. §10 van de elfde opdracht: "Geen verlaging van kwaliteitscriteria."

   DIT IS GEEN VRIJE KNOP. `test/terreinen.test.mjs` rekent de verdeling bij
   elke run opnieuw na en wordt rood zodra zij verschuift, zodat een latere
   lezer ziet dat de grens aan de data hangt en niet aan een voorkeur. Verlagen
   mag alleen met een nieuwe meting erbij; §5 van de opdracht zegt "Behoud de
   kwaliteitscriteria". */
export const ONDERGRENS_EIGEN_FEITEN = 11;

/** Het aantal onderscheidende velden dat deze rij werkelijk draagt. */
export function telOnderscheidend(rij) {
  return ONDERSCHEIDENDE_VELDEN.filter((v) => echtGevuld(rij[v])).length;
}

/** Welke onderscheidende velden deze rij draagt, voor de renderer. */
export function onderscheidendeVelden(rij) {
  return ONDERSCHEIDENDE_VELDEN.filter((v) => echtGevuld(rij[v]));
}

/**
 * Mag dit terrein een eigen pagina krijgen?
 *
 * Levert `{ok, waarom, eigen_feiten, mist}`. `waarom` is ALTIJD gevuld, ook bij
 * ok — een register waarin alleen de afwijzingen een reden hebben, laat de
 * toelatingen onverantwoord.
 */
export function beoordeelTerrein(rij) {
  const mist = [];
  if (!echtGevuld(rij.naam)) mist.push('naam');
  if (!echtGevuld(rij.gem_namen) && !echtGevuld(rij.gem_codes)) mist.push('gemeente');
  if (!echtGevuld(rij.jaar)) mist.push('peiljaar');

  const eigen = telOnderscheidend(rij);

  if (mist.length) {
    return {
      ok: false,
      waarom: `essentiële velden ontbreken: ${mist.join(', ')}`
        + (mist.includes('peiljaar')
          ? '. Het peiljaar is geen inhoudelijke eis maar een LICENTIEvoorwaarde van IBIS '
            + '("altijd met het peiljaar erbij"), dus zonder peiljaar mag deze rij niet gepubliceerd'
          : ''),
      eigen_feiten: eigen,
      mist,
    };
  }
  if (eigen < ONDERGRENS_EIGEN_FEITEN) {
    return {
      ok: false,
      waarom: `${eigen} onderscheidende velden gevuld, ondergrens ${ONDERGRENS_EIGEN_FEITEN}. `
        + 'De essentiële velden staan er wel; wat ontbreekt is eigen inhoud over dit terrein, en '
        + 'dan wordt de pagina een plaatsnaam in een sjabloon',
      eigen_feiten: eigen,
      mist: [],
    };
  }
  return {
    ok: true,
    waarom: `${eigen} onderscheidende velden gevuld boven de drie essentiële; ondergrens `
      + `${ONDERGRENS_EIGEN_FEITEN}`,
    eigen_feiten: eigen,
    mist: [],
  };
}

/* --------------------------------------------------------------- DE KANSEN
   `KANSREGELS` in de rapportlaag koppelt een terreinattribuut aan Vibe-
   oplossingen en draagt per regel `berust_op`: de velden waaruit de kans
   volgt. Dat laatste is de reden dat deze kansen op een publieke pagina mogen:
   elke kans is te herleiden tot een attribuut uit de bron, en er wordt niets
   voorspeld. */
export function kansenVoorTerrein(rij) {
  const uit = [];
  for (const regel of KANSREGELS) {
    if (!regel.geldt(rij)) continue;
    uit.push({
      sleutel: regel.sleutel,
      wat: regel.wat,
      oplossingen: [...regel.oplossingen],
      berust_op: regel.berust_op(rij),
    });
  }
  return uit;
}

/* ------------------------------------------------------- DE VOLLEDIGE LIJST
   Eén functie die de SEO-laag alles geeft wat zij per terrein nodig heeft, in
   een deterministische volgorde: gemeentecode, dan RIN. Deterministisch omdat
   de routebouwer en de generator dezelfde lijst twee keer lopen, en een
   afwijkende volgorde daar een route zonder bestand van maakt. */
/* ============================================================================
   DE TERREINGRENS — EEN TWEEDE LAAG OVER DEZELFDE TERREINEN
   ----------------------------------------------------------------------------
   §3 van docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md vraagt de
   geografische terreingrenzen te ontsluiten en in de inhoud te integreren.
   `scripts/seo/haal-terreingrenzen.mjs` doet het ophalen en bewaart de
   AFGELEIDE maten per RIN in `data/bedrijventerreinen/terreingrenzen.json`:
   oppervlakte, omtrek, aantal losse vlakken, gaten, compactheid, omhullende
   rechthoek en zwaartepunt, alle in RD.

   WAT DIE LAAG TOEVOEGT DAT HET REGISTER NIET HEEFT: de VORM. Het register
   noemt hectares; de kaart zegt of die hectares in één blok liggen of in vijf
   losse stukken, en of het terrein compact is of een lint langs een kanaal.
   Dat is per terrein verschillend en het is niet uit een andere kolom af te
   leiden.

   DE LAAG MAG ONTBREKEN. Gemeten op 8 december 2026: 3.641 van de 3.646
   terreinen in het register hebben een grens; vijf features in de bron dragen
   geen `the_geom`. Een terrein zonder grens krijgt `grens: null` en zijn pagina
   laat de vormsectie weg — niet een lege sectie met streepjes. */
let _grenzen = null;

export function laadGrenzen(pad = null) {
  if (_grenzen && !pad) return _grenzen;
  const bestand = pad || join(WORTEL, 'data', 'bedrijventerreinen', 'terreingrenzen.json');
  if (!existsSync(bestand)) {
    const leeg = { ok: false, waarom: `${bestand} staat er niet`, perRin: new Map(), laag: null };
    if (!pad) _grenzen = leeg;
    return leeg;
  }
  const laag = JSON.parse(readFileSync(bestand, 'utf8'));
  const perRin = new Map();
  for (const lijst of Object.values(laag.per_gemeente || {})) {
    for (const rij of lijst) perRin.set(String(rij.rin), rij);
  }
  const uit = { ok: true, waarom: null, perRin, laag };
  if (!pad) _grenzen = uit;
  return uit;
}

/** Alleen voor toetsen die een eigen grenslaag willen laten lezen. */
export function herlaadGrenzen() {
  _grenzen = null;
}

/* ============================================================================
   DE PANDEN OP HET TERREIN — DE DERDE LAAG VAN §3
   ----------------------------------------------------------------------------
   `scripts/seo/haal-panden.mjs` meet per terrein welke BAG-panden binnen de
   grens staan en vat ze samen: aantal, grondvlak, dakvlak (plat gelezen),
   bouwjaren, gebruiksmix en verblijfsobjecten. Dat dekt twee van de drie lagen
   die §3 van docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md
   noemt — het dakoppervlak en de sectormix — en het doet dat met een bron die
   per pand antwoordt in plaats van met een toerekening.

   DE BEBOUWINGSGRAAD IS NU EEN MEtING EN GEEN AANNAME, en dat is de
   belangrijkste verschuiving. `scripts/rapport/bedrijventerreinen/velden.mjs`
   heeft een grendel die een kWp-getal op terreinniveau weigert, met als grond:
   "een kWp-getal op terreinniveau ontstaat uit hectares × bebouwingsgraad ×
   M2_PER_KWP, en die bebouwingsgraad is niet gemeten." Die grond is voor het
   middelste deel vervallen: grondvlak ÷ terreinoppervlak is nu per terrein
   gemeten.

   DE GRENDEL BLIJFT TOCH STAAN, en met opzet. `M2_PER_KWP = 5` in
   module-gebied.mjs noemt zichzelf met zoveel woorden "een AANNAME over de maat
   van een module, geen meting". Een kWp-getal zou dus nog steeds op een aanname
   rusten, en een paginagetal dat een aanname verbergt is precies wat §10
   verbiedt. De terreinpagina noemt daarom het GEMETEN dakvlak en de GEMETEN
   bebouwingsgraad, en laat de omrekening naar kWp waar zij hoort: in de
   rapportage, met de aanname erbij. */
let _panden = null;

export function laadPanden(pad = null) {
  if (_panden && !pad) return _panden;
  const bestand = pad || join(WORTEL, 'data', 'bedrijventerreinen', 'panden.json');
  if (!existsSync(bestand)) {
    const leeg = { ok: false, waarom: `${bestand} staat er niet`, perRin: new Map(), laag: null };
    if (!pad) _panden = leeg;
    return leeg;
  }
  const laag = JSON.parse(readFileSync(bestand, 'utf8'));
  const perRin = new Map();
  for (const lijst of Object.values(laag.per_gemeente || {})) {
    for (const rij of lijst) perRin.set(String(rij.rin), rij);
  }
  const uit = { ok: true, waarom: null, perRin, laag };
  if (!pad) _panden = uit;
  return uit;
}

/** Alleen voor toetsen die een eigen pandenlaag willen laten lezen. */
export function herlaadPanden() {
  _panden = null;
}

/**
 * De bebouwingsgraad: welk deel van het terrein is bebouwd?
 *
 * GEMETEN EN NIET AANGENOMEN: het grondvlak van de panden binnen de grens,
 * gedeeld door de oppervlakte van die grens. Geeft null zodra een van de twee
 * ontbreekt — een deling op een ontbrekende noemer is geen nul maar geen
 * antwoord.
 */
export function bebouwingsgraad(panden, grens) {
  if (!panden || !grens) return null;
  if (!grens.oppervlakte_m2 || !Number.isFinite(panden.grondvlak_m2)) return null;
  return Number((panden.grondvlak_m2 / grens.oppervlakte_m2).toFixed(4));
}

/* DE VORM IN WOORDEN, EN DE GRENZEN ZIJN GEMETEN. De compactheid 4·pi·A/P²
   loopt over deze 3.641 terreinen van 0,017 tot 1,0 met mediaan 0,523 (gemeten
   8 december 2026). De twee grenzen hieronder zijn het eerste en het derde
   kwartiel van die verdeling, zodat elk woord ongeveer een kwart van de
   terreinen beschrijft en het middelste deel 'gewoon' heet. Zij staan hier als
   getal mét hun herkomst, want een woord als 'langgerekt' zonder grens is een
   mening. */
export const VORMGRENZEN = Object.freeze({
  langgerekt_onder: 0.3785,
  compact_boven: 0.64,
  gemeten_op: '2026-12-08',
  gemeten_hoe: 'het eerste en derde kwartiel van de compactheid over de 3.641 terreinen met een '
    + 'grens: min 0,017 · q1 0,3785 · mediaan 0,523 · q3 0,64 · max 1,0. Daarmee heet 910 keer '
    + 'langgerekt, 1.821 keer gewoon van vorm en 910 keer compact.',
  /* HIER STOND EERST 0,39 EN DAT WAS EEN GOK. Ik schreef het kwartiel op vóór
     ik het had gemeten; de meting gaf 0,3785. Het verschil is klein en precies
     daarom gevaarlijk — een afgerond getal dat op een meting lijkt, is niet van
     een meting te onderscheiden. Beide grenzen zijn nu nagerekend op de laag
     zelf. */
});

export function vormWoord(compactheid) {
  if (compactheid === null || compactheid === undefined) return null;
  if (compactheid < VORMGRENZEN.langgerekt_onder) return 'langgerekt';
  if (compactheid > VORMGRENZEN.compact_boven) return 'compact';
  return 'gewoon van vorm';
}

export function alleTerreinen({ register = null, gemeenten } = {}) {
  if (!Array.isArray(gemeenten) || !gemeenten.length) {
    throw new Error('alleTerreinen() heeft de gemeentelijst nodig voor slug en provincie');
  }
  const reg = register || laadTerreinregister();
  if (!reg.ok) throw new Error(`het terreinregister is niet leesbaar: ${reg.waarom || 'geen reden'}`);
  const grenzen = laadGrenzen();
  const panden = laadPanden();
  /* DE DAKLAAG KOMT UIT EEN EIGEN MODULE, en de reden staat in de kop daarvan:
     zij draagt een DEKKING die per terrein verschilt en bij elk getal genoemd
     moet worden. Een ontbrekende laag is geen fout — dan draagt elk terrein
     `dak: null` en laat zijn pagina het dakblok weg. */
  const dakvlakken = laadDakvlakken();

  const perCode = new Map(gemeenten.map((g) => [g.gemeentecode, g]));
  const uit = [];

  for (const g of [...gemeenten].sort((a, b) => a.gemeentecode.localeCompare(b.gemeentecode))) {
    const rijen = terreinenVoorGemeente(g.gemeentecode, { register: reg });
    if (!rijen || !rijen.length) continue;

    /* De botsingen binnen DEZE gemeente, vooraf geteld. Een tiebreaker die pas
       bij de tweede treffer wordt aangezet, geeft de eerste een schone slug en
       de tweede een RIN — en dan hangt de URL van de leesvolgorde af. */
    const perSlug = new Map();
    for (const r of rijen) {
      const s = slugify(r.naam);
      perSlug.set(s, (perSlug.get(s) || 0) + 1);
    }

    for (const rij of [...rijen].sort((a, b) => String(a.rin).localeCompare(String(b.rin)))) {
      const botst = (perSlug.get(slugify(rij.naam)) || 0) > 1;
      const oordeel = beoordeelTerrein(rij);
      uit.push({
        rin: String(rij.rin),
        naam: rij.naam,
        rij,
        gemeente: g,
        provincie: perCode.get(g.gemeentecode) ? g.provincie : null,
        route: routeVoorTerrein(rij, { gemeenteslug: g.slug, botst }),
        botst,
        oordeel,
        kansen: kansenVoorTerrein(rij),
        peiljaar: rij.jaar,
        grens: grenzen.perRin.get(String(rij.rin)) || null,
        panden: panden.perRin.get(String(rij.rin)) || null,
        dak: dakvlakken.perRin.get(String(rij.rin)) || null,
      });
    }
  }
  return uit;
}

/* De bronverwijzing die elke terreinpagina MOET dragen. De licentie is CC-0,
   maar CC-0 van dit registerrecord komt met twee plichten die in
   `RECHTEN.ibis` staan: de credit en het peiljaar. Die staan hier als één
   object zodat geen enkele aanroeper ze los kan vergeten. */
export function bronVoorTerreinen(register = null) {
  const reg = register || laadTerreinregister();
  return {
    naam: reg.bron,
    url: reg.bron_url,
    datum: reg.bron_datum,
    licentie: reg.licentie,
    credit: reg.credit,
    voorwaarde: reg.voorwaarde,
  };
}

export { laadTerreinregister, verrijk };
