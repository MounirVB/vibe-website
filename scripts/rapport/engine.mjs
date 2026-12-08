/* ============================================================================
   REPORT ENGINE — SAMENSTELLING
   ----------------------------------------------------------------------------
   Van een aanvraag naar een rapportobject. Drie stappen, in deze volgorde:

     1. FEITEN VERZAMELEN  — de adapters uit bronnen.mjs. Dit is de enige stap
                             die het netwerk raakt.
     2. MOMENTOPNAME       — de feiten gaan als `feiten.json` naar schijf, met
                             een `dataversie` die de inhoud hasht. Een
                             historisch rapport is daaruit byte-identiek te
                             herbouwen (acceptatiecriterium A1.4), en `--uit`
                             doet dat zonder één netwerkaanroep.
     3. MODULES            — modules.mjs draait over de feiten. Geen enkele
                             module haalt zelf data op; dat houdt stap 3 puur
                             en dus reproduceerbaar.

   ONVOLDOENDE_DATA is een geldige einduitkomst. De minimumset is
   locatieprofiel + netbeheerder; valt een van die twee weg, dan is er geen
   rapport. Beter niets dan een rapport dat niets zegt.
   ========================================================================== */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as B from './bronnen.mjs';
import { MODULES, MODULESTATUS } from './modules.mjs';
import { gebied as cbsGebied } from './adapters/cbs-gebiedsindelingen.mjs';
/* De tweede grensbron. Zij bestaat omdat CBS Gebiedsindelingen geen
   woonplaatslaag heeft en de BAG er wél een; zie adapters/bag-woonplaats.mjs. */
import { woonplaatsgrens } from './adapters/bag-woonplaats.mjs';
import {
  naarStatcode, naarKaleGemeentecode, gemeenteUitStatcode, herkenCode, SOORTEN,
} from './gebieden/stelsels.mjs';
import {
  gebiedsstatusVoorPostcode, gebiedsstatusVoorGemeente,
  machineleesbareStand, congestiespreiding,
} from './capaciteit/index.mjs';
import { bestandenUitVoorraad } from './capaciteit/voorraad.mjs';
import { vulGebiedsaggregatie, FEITSLEUTEL as GEBIEDSAGGREGATIE } from './module-gebied.mjs';
/* HET TERREINBLAD. Zijn feitenstap staat hier om dezelfde reden als die van de
   gebiedsaggregatie: wat in `feiten` landt, landt in het rapportnummer. */
import { vulTerrein, FEITSLEUTEL as TERREINFEIT } from './module-terrein.mjs';
/* NAAD 2 van de gebiedsprofielenlaag: een vooraf berekend profiel in plaats
   van per rapportage tellen. Beide synchroon en zonder netwerk. */
import { maakGebied } from './gebieden/entiteiten.mjs';
import { lees as leesProfiel } from './gebiedsprofielen/opslag.mjs';
import { voorRapportage } from './gebiedsprofielen/profiel.mjs';
/* DE EP-ONLINE-ADAPTER. Hij doet zonder RVO-toestemming geen enkel verzoek: de
   licentiepoort staat vóór de opvraging. Zie adapters/ep-online.mjs. */
import { energielabel as epOnlineLabel } from './adapters/ep-online.mjs';
/* DE BRUG NAAR DE GEBIEDSKANSEN VAN BEDRIJVENTERREINEN. Beide synchroon en
   zonder netwerk; zie `terreinkansen()` hieronder. */
import {
  laadTerreinregister, terreinkansenVoorGemeente,
} from './bedrijventerreinen/index.mjs';
import { VASTGOEDTYPEN, AANVRAAGVELDEN } from './contracten.mjs';
import { witteLijst } from '../witte-lijst.mjs';
import { bepaalToerekening } from './toerekening.mjs';
import { verwerkPortefeuille } from './portefeuille.mjs';
import { schoonKwalificatie } from './kwalificatie.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..');

const hash = (x) => createHash('sha256').update(typeof x === 'string' ? x : JSON.stringify(x)).digest('hex');

/* DE DERTIEN VASTGOEDTYPEN KOMEN UIT HET CONTRACT, niet uit deze module.
   Hier stond een eigen lijst van vijf. Zolang de engine de enige plek was die
   typen kende, viel dat niet op; zodra toerekening.mjs, oplossingen.mjs en de
   aanvraagpagina uit `contracten.mjs` lezen, kent de ene helft van het systeem
   `logistiek` en de andere niet — en dan weigert de engine een type dat het
   formulier wél aanbiedt. Eén lijst, op één plek. */
export { VASTGOEDTYPEN };

/* Een pand- of verblijfsobjectrapportage gaat over één adres. Een gebieds- of
   portefeuillerapportage niet: daar is geen BAG-pand om een dak van te meten,
   en de modules die dat veronderstellen slaan wij over. */
const ADRESLOOS = new Set(['gebied', 'portefeuille']);
export const isAdresloos = (type) => ADRESLOOS.has(VASTGOEDTYPEN[type]?.entiteit);

/** De lokale bewijsbestanden, één keer gelezen en gehasht voor de dataversie. */
export function lokaleBronnen() {
  const paden = {
    gemeenten: 'data/geo/gemeenten.json',
    geoBron: 'data/geo/bron.json',
    netbeheerders: 'data/bewijs/netbeheerders.json',
    projGeo: 'data/bewijs/projecten-geo.json',
    vestigingen: 'data/bewijs/vestigingen.json',
    bedrijfstakken: 'data/bewijs/bedrijfstakken.json',
    bestuurlijk: 'data/geo/bestuurlijke-gebieden.json',
    projecten: 'scripts/projecten.json',
  };
  const uit = { _hashes: {} };
  for (const [k, p] of Object.entries(paden)) {
    const ruw = readFileSync(join(WORTEL, p), 'utf8');
    uit[k] = JSON.parse(ruw);
    uit._hashes[p] = hash(ruw).slice(0, 12);
  }
  return uit;
}

function gemeenteUit(bronnen, { gemeentecode, gemeente }) {
  const lijst = bronnen.gemeenten.gemeenten || bronnen.gemeenten;
  if (gemeentecode) {
    return lijst.find((g) => g.gemeentecode === String(gemeentecode).padStart(4, '0')) || null;
  }
  if (!gemeente) return null;
  const n = String(gemeente).toLowerCase().trim();
  return lijst.find((g) => g.naam.toLowerCase() === n)
    || lijst.find((g) => g.slug === n)
    || lijst.find((g) => (g.aliassen || []).some((a) => a.toLowerCase() === n))
    || null;
}

/**
 * De hellingshoek die bij dit dak hoort, uit de GEMETEN verhouding plat/schuin.
 *
 * Een plat dak draagt panelen in opgestelde rijen van circa 10 tot 15 graden;
 * 35 graden is de hoek van een schuin dak op het zuiden en levert per kWp het
 * meeste op. Wie 35 invult op een plat dak, rekent met het gunstigste geval dat
 * bestaat en noemt dat dan een indicatie.
 *
 * Bij onbekende dakgeometrie geven wij 35 terug, maar dan staat er in het
 * rapport ook geen opbrengst: zonder oppervlak is er niets om mee te
 * vermenigvuldigen.
 */
export function hellingVoorDak(dak) {
  const w = dak?.waarde;
  if (!w) return 35;
  const plat = w.opp_dak_plat_m2 || 0;
  const schuin = w.opp_dak_schuin_m2 || 0;
  const totaal = plat + schuin;
  if (totaal <= 0) return 35;
  const aandeelPlat = plat / totaal;
  if (aandeelPlat >= 0.6) return 12;   // overwegend plat: opgestelde rijen
  if (aandeelPlat <= 0.2) return 35;   // overwegend schuin
  return 20;                            // gemengd dak; tussen beide in
}

/* ============================================================================
   WAAR EEN GEBIEDSRAPPORTAGE OVER GAAT — EN DAT WAS ALTIJD DE HELE GEMEENTE
   ----------------------------------------------------------------------------
   `verzamelFeiten()` zette de gebiedsroute hard op gemeente, op twee plekken:
   `naarStatcode(gem.gemeentecode, { soort: 'gemeente' })` en
   `cbsGebied({ rubriek: 'gemeente', … })`. Een rapportage over een wijk of een
   buurt was daarmee onbereikbaar.

   EN BEIDE LAGEN ERONDER KONDEN HET AL. Gemeten in deze repository:

     gebieden/stelsels.mjs            `SOORTEN` draagt wijk (WK, 6 cijfers) en
                                      buurt (BU, 8 cijfers), met
                                      `gemeenteUitStatcode()` om de gemeente
                                      uit zo'n code te halen
     adapters/cbs-gebiedsindelingen   `RUBRIEKEN` draagt `wijk_gegeneraliseerd`
                                      en `buurt_gegeneraliseerd`

   Het ontbrekende stuk was dus geen bron en geen geometrie maar één parameter.
   §33 vraagt een voorbeeld op dit niveau; dat was geen ontbrekend voorbeeld
   maar een ontbrekende route.

   DE GEMEENTE BLIJFT NODIG, OOK BIJ EEN WIJK. De netbeheerder, de projecten,
   de vestigingen en de bedrijfstakken zijn alle op gemeentecode gesleuteld;
   zonder gemeente valt het halve rapport weg. Bij een wijk- of buurtcode komt
   die gemeente daarom UIT DE CODE — via `gemeenteUitStatcode()` en niet via
   een `slice()` hier. Dat laatste is letterlijk de stille fout waartegen die
   laag is gebouwd: `'WK020216'.slice(2, 6)` geeft '0202' en lijkt te werken
   tot er een code langskomt waar het niet voor opgaat.

   EEN OPGEGEVEN GEMEENTE WINT NIET van de gebiedscode. Zou dat wel zo zijn,
   dan ging de grens over de wijk en de netbeheerder over een andere gemeente,
   en dat verschil is in het document niet te zien.

   ──────────────── WOONPLAATS, EN DE GROND DIE NIET MEER KLOPTE ─────────────
   HIER STOND: "§33 noemt hem, `SOORTEN` kent hem niet, en deze engine gebruikt
   het woord uitsluitend als BAG-adresveld." Die zin was op 5 december 2026 op
   beide helften onjuist, en dat is NAGEMETEN en niet nagelezen:

     · `SOORTEN` in gebieden/stelsels.mjs DRAAGT woonplaats, met het stelsel
       BAG_WOONPLAATS, vier cijfers, ouder_soort 'gemeente' — erbij gekomen in
       de §14-ronde van diezelfde dag.
     · de GRENSBRON bestaat ook: `bag:woonplaats` op de PDOK BAG WFS levert
       een MultiSurface. Gemeten: GetCapabilities noemt die laag, de hele laag
       draagt 2.503 woonplaatsen — hetzelfde getal als de Locatieserver — en
       woonplaats 1500 (Velp) komt terug als MultiPolygon in EPSG:28992. Zie
       adapters/bag-woonplaats.mjs voor de volledige meting.

   WAT ER WERKELIJK ONTBRAK was dus geen laag en geen bron, maar de aanname in
   deze functie dat elke gebiedssoort zijn grens bij CBS Gebiedsindelingen
   haalt. Daarom zegt het onderwerp nu WELKE grensbron erbij hoort — zie
   `GRENSBRON` — in plaats van dat `verzamelFeiten()` er één aanneemt.

   EEN WOONPLAATS BRENGT ZIJN GEMEENTE NIET MEE, en dat is het enige echte
   verschil met een wijk. `bag:woonplaats` draagt geen gemeentecode
   (DescribeFeatureType zegt dat zelf) en uit de code is zij niet af te leiden:
   82 van de 2.503 woonplaatscodes zijn op vier tekens óók een geldige
   gemeentecode. Bij een wijk komt de gemeente dus UIT DE CODE en bij een
   woonplaats uit de AANVRAAG — en zonder gemeente weigert deze functie, want
   de netbeheerder, de projecten, de vestigingen en de bedrijfstakken zijn alle
   op gemeentecode gesleuteld.
   ========================================================================== */
/** De gebiedssoorten waarover een rapportage kan gaan, van groot naar klein. */
export const GEBIEDSSOORTEN = Object.freeze(['gemeente', 'wijk', 'buurt', 'woonplaats']);

/* ============================================================================
   WELKE BRON DE GRENS VAN WELKE SOORT LEVERT
   ----------------------------------------------------------------------------
   DIT IS GEEN TABEL VOOR DE NETHEID. Zolang `verzamelFeiten()` één bron
   aannam, kon er geen gebiedssoort bij waarvan de grens ergens anders staat —
   en dat was precies de reden dat §33-post 3 open bleef staan terwijl zowel de
   soort als de bron er al waren.

   `rubriek` is de sleutel bij CBS Gebiedsindelingen en is `null` voor een
   soort die daar niet bestaat. De CBS-dienst geeft 63 collecties en geen
   daarvan is een woonplaatslaag (gemeten in gebieden/stelsels.mjs, punt 6);
   dat is geen tekort van die dienst maar de reden dat de BAG hier de bron is.
   ========================================================================== */
export const GRENSBRON = {
  CBS_GEBIEDSINDELINGEN: 'CBS_GEBIEDSINDELINGEN',
  BAG_WOONPLAATS: 'BAG_WOONPLAATS',
};

/** Per gebiedssoort: welke grensbron, en onder welke rubriek daar. */
export const GRENSBRON_PER_SOORT = Object.freeze({
  gemeente: Object.freeze({ bron: GRENSBRON.CBS_GEBIEDSINDELINGEN, rubriek: 'gemeente' }),
  wijk: Object.freeze({ bron: GRENSBRON.CBS_GEBIEDSINDELINGEN, rubriek: 'wijk' }),
  buurt: Object.freeze({ bron: GRENSBRON.CBS_GEBIEDSINDELINGEN, rubriek: 'buurt' }),
  woonplaats: Object.freeze({ bron: GRENSBRON.BAG_WOONPLAATS, rubriek: null }),
});

/**
 * Het ONDERWERP van een gebiedsrapportage: welke soort, welke statcode, welke
 * rubriek bij de bron, en in welke gemeente het ligt.
 *
 * Raakt geen netwerk. Dat is met opzet: de weigeringen die deze keuze moet
 * geven zijn daarmee zonder één extern verzoek te meten, en de opvraging zelf
 * is elders al getoetst.
 *
 * @param {object} aanvraag   met optioneel `gebiedsoort` en `gebiedscode`
 * @param {object|null} gemeente  de gemeente uit het register, of null
 * @returns {{ok: boolean, soort: string|null, rubriek: string|null,
 *            statcode: string|null, code: string|null, grensbron: string|null,
 *            gemeentecode: string|null, naam: string|null, waarom: string|null}}
 */
export function gebiedsonderwerp(aanvraag = {}, gemeente = null) {
  const weiger = (waarom) => ({
    ok: false, soort: null, rubriek: null, statcode: null, code: null, grensbron: null,
    gemeentecode: null, naam: null, waarom,
  });

  const ruweSoort = typeof aanvraag?.gebiedsoort === 'string' ? aanvraag.gebiedsoort.trim().toLowerCase() : '';

  /* ---- geen soort opgegeven: de bestaande gemeenteroute, ongewijzigd ---- */
  if (!ruweSoort) {
    if (!gemeente?.gemeentecode) {
      return weiger('er is geen gemeente vastgesteld, dus er is geen gebied om een grens van op te halen');
    }
    const vertaald = naarStatcode(gemeente.gemeentecode, { soort: 'gemeente' });
    if (!vertaald.ok) {
      return weiger(`de gemeentecode is niet om te zetten naar een CBS-statcode: ${vertaald.waarom}`);
    }
    return {
      ok: true, soort: 'gemeente', rubriek: 'gemeente', statcode: vertaald.statcode,
      code: vertaald.statcode, grensbron: GRENSBRON.CBS_GEBIEDSINDELINGEN,
      gemeentecode: gemeente.gemeentecode, naam: gemeente.naam || vertaald.statcode, waarom: null,
    };
  }

  /* ---- een soort opgegeven ---- */
  if (!GEBIEDSSOORTEN.includes(ruweSoort)) {
    /* `SOORTEN[ruweSoort]` wordt hier NIET als waarheidswaarde gebruikt: een
       geërfde sleutel zoals 'constructor' geeft op een objectliteraal een
       functie, en die is waarheidswaar. De lijst beslist. */
    const bestaat = Object.hasOwn(SOORTEN, ruweSoort);
    return weiger(
      `'${ruweSoort}' is geen gebiedssoort waarover deze rapportage kan gaan; dat zijn `
      + `${GEBIEDSSOORTEN.join(', ')}`
      + (bestaat
        ? `. '${ruweSoort}' bestaat wel als gebiedssoort, maar er is geen rapportage voor`
        : ''),
    );
  }

  const code = typeof aanvraag?.gebiedscode === 'string' ? aanvraag.gebiedscode.trim() : '';
  if (ruweSoort === 'gemeente' && !code) {
    /* Soort 'gemeente' zonder code mag terugvallen op de gemeente uit de
       aanvraag: dat is dezelfde rapportage als zonder soort. */
    return gebiedsonderwerp({}, gemeente);
  }
  if (!code) {
    return weiger(`soort '${ruweSoort}' is opgegeven zonder gebiedscode; zonder code is er geen gebied`);
  }

  /* ==========================================================================
     DE WOONPLAATSROUTE — EEN ANDERE GRENSBRON EN EEN ANDERE GEMEENTEKETEN
     --------------------------------------------------------------------------
     Zij staat VÓÓR `naarStatcode()`, en dat is geen volgorde maar een eis:
     `naarStatcode('1500', {soort:'woonplaats'})` weigert terecht, want CBS
     Gebiedsindelingen kent deze soort niet. Een woonplaats wordt gesleuteld met
     BAG_WOONPLAATS, en de grens komt van `bag:woonplaats`.

     DE GEMEENTE KOMT HIER UIT DE AANVRAAG EN NERGENS ANDERS, en dat is het
     omgekeerde van de wijkroute hieronder. Gemeten in gebieden/stelsels.mjs:
     82 van de 2.503 woonplaatscodes zijn op vier tekens óók een geldige
     gemeentecode, dus uit '1690' is geen gemeente te lezen. Zonder gemeente
     weigeren wij — niet omdat de grens dan ontbreekt (die komt uit de BAG) maar
     omdat de netbeheerder, de projecten, de vestigingen en de bedrijfstakken
     alle op gemeentecode zijn gesleuteld en het halve rapport dan leeg blijft.
     ====================================================================== */
  if (ruweSoort === 'woonplaats') {
    const h = herkenCode(code, { soort: 'woonplaats' });
    if (!h.ok) return weiger(`'${code}' is geen woonplaatscode: ${h.waarom}`);
    if (!gemeente?.gemeentecode) {
      return weiger(
        `woonplaats '${h.code}' brengt geen gemeente mee: \`bag:woonplaats\` draagt geen `
        + 'gemeentecode (gemeten met DescribeFeatureType) en uit de code is zij niet af te leiden '
        + '— 82 van de 2.503 woonplaatscodes zijn op vier tekens óók een geldige gemeentecode. '
        + 'Geef de gemeente mee in de aanvraag; zonder haar blijven de netbeheerder, de '
        + 'projecten, de vestigingen en de bedrijfstakken leeg',
      );
    }
    const kaalWp = naarKaleGemeentecode(gemeente.gemeentecode);
    if (!kaalWp.ok) {
      return weiger(`de gemeentecode van deze aanvraag is niet te lezen: ${kaalWp.waarom}`);
    }
    return {
      ok: true,
      soort: 'woonplaats',
      /* GEEN RUBRIEK, want er is geen CBS-collectie voor deze soort. Een
         rubriek invullen zou `cbsGebied()` een collectienaam geven die daar
         niet bestaat, en dan is de grens leeg in plaats van anders. */
      rubriek: null,
      /* EN GEEN STATCODE. Een woonplaats heeft er geen; '1500' is een
         BAG-woonplaatscode. Hem als statcode doorgeven zou hem verderop in het
         CBS-stelsel laten lezen, en daar is '1500' niets. */
      statcode: null,
      code: h.code,
      grensbron: GRENSBRON.BAG_WOONPLAATS,
      gemeentecode: kaalWp.gemeentecode,
      /* GEEN NAAM UIT DE CODE — net als bij een wijk. De naam komt van
         `bag:woonplaats` zelf, in het veld `woonplaats`. */
      naam: null,
      waarom: null,
    };
  }

  const vertaald = naarStatcode(code, { soort: ruweSoort });
  if (!vertaald.ok) return weiger(`'${code}' is geen ${ruweSoort}code: ${vertaald.waarom}`);
  if (vertaald.soort !== ruweSoort) {
    return weiger(
      `'${code}' hoort bij een ${vertaald.soort} en niet bij een ${ruweSoort}; een grens van de `
      + 'verkeerde soort onder de kop van deze rapportage is erger dan geen grens',
    );
  }

  /* De gemeente waarin dit gebied ligt. Bij soort gemeente is dat het gebied
     zelf; bij een wijk of buurt komt zij uit de code. */
  const uitCode = ruweSoort === 'gemeente'
    ? { ok: true, statcode: vertaald.statcode }
    : gemeenteUitStatcode(vertaald.statcode);
  if (!uitCode.ok) return weiger(`de gemeente van '${code}' is niet vast te stellen: ${uitCode.waarom}`);
  const kaal = naarKaleGemeentecode(uitCode.statcode);
  if (!kaal.ok) return weiger(`de gemeentecode van '${code}' is niet te lezen: ${kaal.waarom}`);

  return {
    ok: true,
    soort: ruweSoort,
    rubriek: GRENSBRON_PER_SOORT[ruweSoort].rubriek,
    statcode: vertaald.statcode,
    code: vertaald.statcode,
    grensbron: GRENSBRON_PER_SOORT[ruweSoort].bron,
    gemeentecode: kaal.gemeentecode,
    /* GEEN NAAM UIT DE CODE. De naam van een wijk of buurt komt van de bron
       (`cbsGebied()` geeft hem terug); hem hier afleiden zou een naam
       verzinnen. Bij soort gemeente staat hij al in het register. */
    naam: ruweSoort === 'gemeente' ? (gemeente?.naam || vertaald.statcode) : null,
    waarom: null,
  };
}

/* ---------------------------------------------------------- stap 1: feiten */
/**
 * Normaliseert het vastgoedtype, of geeft null bij een onbekende waarde.
 *
 * GEMETEN FOUT. Hier stond `VASTGOEDTYPEN[x] ? x : 'bedrijfspand'`. Daardoor
 * werd `--type Appartement` — met een hoofdletter — stil een BEDRIJFSPAND, en
 * dat is precies het type dat het dak wél toeschrijft. Op een echt adres gaf
 * dat een rapport waarin het dak van een complex van 69 woningen aan één
 * appartement van 60 m² werd toegerekend: 140,6 kWp, 133.008 kWh per jaar.
 *
 * Een typefout in één veld mag nooit de weigering uitschakelen die het hele
 * acceptatiecriterium A1.7 draagt. Onbekend is voortaan een FOUT.
 */
export function normaliseerType(t) {
  if (t === undefined || t === null || t === '') return 'bedrijfspand';
  const sleutel = String(t).toLowerCase().trim();
  return VASTGOEDTYPEN[sleutel] ? sleutel : null;
}

/**
 * Mag er voor deze aanvraag een opbrengst worden opgevraagd?
 *
 * Eén regel, en toch een eigen functie met een eigen naam. Reden: zolang zij
 * inline in `verzamelFeiten()` stond, was zij alleen te toetsen met een echte
 * BAG-aanroep, en dus in de praktijk niet. De mutatieproef brak haar
 * (`const weigert = false`) en de hele suite bleef groen — terwijl dit
 * acceptatiecriterium A1.7 is, de regel die voorkomt dat het dak van een
 * complex van 69 woningen aan één appartement van 60 m2 wordt toegerekend.
 *
 * De toerekening zelf zit in `toerekening.mjs` en is daar uitvoerig getoetst.
 * Wat hier getoetst moet worden is de AANSLUITING: dat de engine haar
 * uitkomst ook werkelijk volgt.
 */
export function weigertOpbrengst(toerekening) {
  /* Geen toerekening is geen toestemming. Een ontbrekend object mag nooit
     als 'dan maar wel' gelezen worden. */
  if (!toerekening || !toerekening.dak) return true;
  return !toerekening.dak.magToerekenen;
}

/* DE CONGESTIESTATUS UIT DE VOORRAAD. Apart omdat `verzamelFeiten()` al lang
   is en omdat de keuze tussen postcode en gemeente één regel verdient die
   leesbaar blijft.

   BEIDE AANROEPEN ZIJN ASYNCHROON. Zonder `await` is `feiten.congestie` een
   Promise die als `{}` leest met `status: undefined`, en dan valt elke module
   terug op haar lege staat zonder dat er ergens een fout zichtbaar is. */
async function vulCongestie(feiten, gem, bestanden) {
  const pc = feiten.verblijfsobject?.waarde?.postcode
    || feiten.adres?.waarde?.postcode
    || null;
  feiten.congestie = pc
    ? await gebiedsstatusVoorPostcode(pc, { bestanden })
    : await gebiedsstatusVoorGemeente(gem.gemeentecode, { bestanden });
}

/* ============================================================================
   DE CONGESTIESPREIDING OVER EEN PORTEFEUILLE
   ----------------------------------------------------------------------------
   WAAROM DIT ER IS. Een eigenaar met veertig panden heeft niets aan "in dit
   gebied knelt de teruglevering": hij wil weten hoeveel van zijn veertig in
   zo'n gebied staan, en in welke richting. Dat getal bepaalt zijn volgorde, en
   het is commercieel de sterkste reden voor opslag en voor een collectieve
   oplossing.

   ÉÉN OPVRAGING PER UNIEKE POSTCODE. Gemeten: een portefeuillebestand van
   veertig panden draagt vaak een handvol postcodes — bedrijfspanden van één
   eigenaar staan zelden verspreid. De opvraging gaat naar de LOKALE voorraad
   (nul netwerkverzoeken, §20) maar zij kost wel tijd per aanroep, dus wordt
   per postcode één keer gekeken en daarna hergebruikt.

   EEN PAND ZONDER POSTCODE IS EEN EIGEN UITKOMST en geen beperking en geen
   ruimte. Het portefeuillebestand komt van de klant; een ontbrekende of
   onleesbare postcode is daar een normaal verschijnsel, en de telling moet dat
   laten zien in plaats van het pand weg te laten — anders klopt de noemer niet.
   ========================================================================== */
async function vulPortefeuilleCongestie(feiten, bestanden) {
  const p = feiten.portefeuille;
  const panden = Array.isArray(p?.panden) ? p.panden : [];
  if (!panden.length) return;

  const perPostcode = new Map();
  const rijen = [];
  for (const pand of panden) {
    const pc = pand?.adres?.postcode || null;
    if (!pc) {
      rijen.push({ stand: null, waarom: 'dit pand draagt in uw bestand geen leesbare postcode' });
      continue;
    }
    if (!perPostcode.has(pc)) {
      try {
        perPostcode.set(pc, machineleesbareStand(await gebiedsstatusVoorPostcode(pc, { bestanden })));
      } catch (e) {
        perPostcode.set(pc, null);
        rijen.push({ stand: null, waarom: `de gebiedsstand voor ${pc} is niet te lezen: ${e.message}` });
        continue;
      }
    }
    const stand = perPostcode.get(pc);
    rijen.push(stand
      ? { stand }
      : { stand: null, waarom: `postcode ${pc} staat niet in de capaciteitsvoorraad` });
  }

  feiten.portefeuille_congestie = {
    ...congestiespreiding(rijen),
    postcodes_opgevraagd: perPostcode.size,
  };
}

/* ============================================================================
   HET TERREINFEIT — DE BRUG TUSSEN DE TWEE KANSENREGISTERS (G-87978fa9)
   ----------------------------------------------------------------------------
   WAAROM DIT HIER STAAT. De gebiedskansen van bedrijventerreinen
   (`KANSREGELS` in bedrijventerreinen/index.mjs) en de objectkansen (`REGELS`
   in kansen/regels.mjs) waren twee registers over hetzelfde onderwerp die
   elkaar niet kenden. De objectregel `collectief` noemt `parkmanagement` als
   benodigd gegeven en de objectkant stond op "dit gegeven hebben wij nooit",
   terwijl het gemeten op schijf staat: IBIS-attribuut PARK_MGT.

   HET LANDT IN `feiten` EN NIET ALLEEN IN DE CONTEXT, om dezelfde reden als de
   niveau-2-gegevens hierboven: `dataversie()` hasht de feitensleutels, dus een
   vernieuwd terreinregister hoort een ander rapportnummer te geven.

   DRIE UITKOMSTEN, EN DE DERDE IS DE REDEN DAT DEZE FUNCTIE BESTAAT:

     GEMETEN   een gebiedsrapportage over een GEMEENTE: het register is op
               gemeentecode gesleuteld, dus de vraag past bij de sleutel.
     ONBEKEND  een gebiedsrapportage over een wijk, buurt of woonplaats. Het
               register kent geen wijkcode en er is geen terreingrens om mee af
               te snijden, dus de gemeentelijke terreinen zijn NIET de
               terreinen van die wijk. Een gemeentegetal onder een wijkkop is
               precies de fout die de bedrijvendichtheid heeft gekost.
     ONBEKEND  geen register, of het register op zijn terugval — dan dragen de
               rijen de attributen van de kansregels niet.

   BIJ EEN OBJECTRAPPORTAGE WORDT DEZE FUNCTIE NIET AANGEROEPEN. Zonder
   terreingrens is niet te zeggen op welk terrein een adres ligt; zie
   `WACHT_OP_DE_TERREINGRENS`. Een terreinfeit bij een pand zou een
   gebiedsuitspraak over dat pand doen, en §28 verbiedt dat met zoveel woorden.
   ========================================================================== */
export const TERREINKANSEN = 'bedrijventerreinkansen';

function terreinkansen(feiten, gem) {
  const soort = feiten.gebiedsonderwerp?.soort || null;
  const bron = 'IBIS Bedrijventerreinen (Interprovinciaal Overleg)';
  if (!gem?.gemeentecode) {
    return {
      status: B.STATUS.ONBEKEND, waarde: null, bron,
      waarom: 'er is geen gemeentecode, en het terreinregister is op gemeentecode gesleuteld',
    };
  }
  /* `null` hoort hier bij GEMETEN: een gebiedsrapportage waarvan het onderwerp
     niet is vastgesteld, is eerder al geblokkeerd; staat er geen onderwerp maar
     wél een gemeente, dan is de gemeente het onderwerp. */
  if (soort !== null && soort !== 'gemeente') {
    return {
      status: B.STATUS.ONBEKEND, waarde: null, bron,
      waarom:
        `deze rapportage gaat over ${soort} ${feiten.gebiedsonderwerp?.code || ''}`.trim()
        + ', en het terreinregister is op gemeentecode gesleuteld. Welke terreinen binnen deze '
        + 'grens liggen, is pas te zeggen met de terreingrens, en die ontbreekt — zie '
        + 'WACHT_OP_DE_TERREINGRENS in bedrijventerreinen/index.mjs.',
      wat_dit_niet_betekent:
        'dit is GEEN uitspraak dat er in dit gebied geen bedrijventerrein ligt. Er is niets gemeten.',
    };
  }
  let register;
  try {
    register = laadTerreinregister();
  } catch (e) {
    return {
      status: B.STATUS.FOUT, waarde: null, bron,
      waarom: `het terreinregister is niet te lezen: ${e.message}`,
    };
  }
  /* ══ DE TWEE NIEUWE LAGEN WORDEN HIER GELEZEN EN MEEGEGEVEN ══════════════
     §3 van docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md vraagt
     de terreingrenzen en het dakoppervlak per terrein te integreren in de
     rapportagegenerator. `terreinkansenVoorGemeente()` telt ze op over de
     terreinen van deze gemeente; lezen gebeurt HIER, want die module leest zelf
     geen bestanden.

     ONTBREKEN ZIJ, DAN VALT HET VELD WEG EN GEEN RAPPORTAGE OM. Een ketenrun op
     een werkboom zonder deze lagen levert dezelfde rapportage als voorheen,
     zonder `dakvlak` en zonder `terreingrenzen`. Dat is met opzet: een
     rapportage die stilvalt omdat een AANVULLENDE laag mist, is erger dan een
     rapportage zonder die laag. */
  const laagjes = (() => {
    const lees = (naam) => {
      try {
        const pad = join(WORTEL, 'data', 'bedrijventerreinen', naam);
        if (!existsSync(pad)) return null;
        const laag = JSON.parse(readFileSync(pad, 'utf8'));
        const perRin = new Map();
        for (const lijst of Object.values(laag.per_gemeente || {})) {
          for (const rij of lijst) perRin.set(String(rij.rin), rij);
        }
        return perRin.size ? perRin : null;
      } catch {
        return null;
      }
    };
    return { grenzen: lees('terreingrenzen.json'), panden: lees('panden.json') };
  })();

  const uit = terreinkansenVoorGemeente(gem.gemeentecode, {
    register, gemeentenaam: gem.naam || null,
    grenzen: laagjes.grenzen, panden: laagjes.panden,
  });
  if (!uit.ok) {
    return { status: B.STATUS.ONBEKEND, waarde: null, bron, waarom: uit.waarom };
  }
  return {
    status: B.STATUS.GEMETEN,
    waarde: uit,
    bron: uit.bron || bron,
    bron_url: uit.bron_url || null,
    opgehaald: uit.bron_datum || null,
    herkomst: B.HERKOMST.VASTGESTELD_FEIT,
  };
}

export async function verzamelFeiten(aanvraag, bronnen = lokaleBronnen()) {
  const type = normaliseerType(aanvraag.vastgoedtype);
  if (type === null) {
    return {
      _aanvraag: { ...aanvraag },
      _blokkade: `'${aanvraag.vastgoedtype}' is geen bekend vastgoedtype. Bekend zijn: ` +
        `${Object.keys(VASTGOEDTYPEN).join(', ')}.`,
      _blokkade_soort: BLOKKADESOORT.ONBEKEND_TYPE,
    };
  }
  const feiten = { _aanvraag: { ...aanvraag, vastgoedtype: type } };

  /* DE OPTIONELE KWALIFICATIE, opgeschoond. Zij komt uit een publiek
     formulier, dus een onbekende sleutel of een niet-booleanwaarde mag nooit
     als signaal in de kansenmatrix belanden. `schoonKwalificatie()` weigert
     bovendien hard op een verboden veld: wie jaarverbruik hierin probeert te
     smokkelen, moet dat merken in plaats van stil genegeerd te worden. */
  const kw = schoonKwalificatie(aanvraag.kwalificatie);
  if (!kw.ok) {
    feiten._blokkade = kw.waarom;
    feiten._blokkade_soort = BLOKKADESOORT.KWALIFICATIE_ONGELDIG;
    return feiten;
  }
  feiten._kwalificatie = kw.kwalificatie;
  feiten._intentie = typeof aanvraag.intentie === 'string' ? aanvraag.intentie : null;

  /* 1a · adres, tenzij de rapportage geen adres heeft */
  if (!isAdresloos(type)) {
    feiten.adres = await B.adres(aanvraag);
  }

  /* 1b · gemeente. Uit de adrestreffer als die er is, anders uit de aanvraag. */
  const code = feiten.adres?.status === B.STATUS.GEMETEN
    ? feiten.adres.waarde.gemeentecode
    : null;
  /* EEN WIJK- OF BUURTCODE BRENGT ZIJN EIGEN GEMEENTE MEE, en die gaat vóór
     wat de aanvraag als gemeente noemt. Zou het andersom zijn, dan ging de
     grens over de wijk en de netbeheerder over een andere gemeente. De
     afleiding zelf staat in `gebiedsonderwerp()`; hier wordt zij alleen
     gebruikt om de gemeente op te zoeken. Een onbruikbare combinatie wordt
     hier NIET afgewezen — dat gebeurt bij stap 1c-ter, met de volledige reden
     erbij — maar valt dan terug op de gemeente uit de aanvraag.

     EEN WOONPLAATSCODE BRENGT GEEN GEMEENTE MEE, en dan is deze vooruitblik
     met opzet leeg: `gebiedsonderwerp(aanvraag, null)` weigert voor een
     woonplaats zonder gemeente, en de regel hieronder valt dus terug op de
     gemeente uit de aanvraag. Dat is daar de JUISTE bron — zie de toelichting
     bij de woonplaatsroute — en niet een stille terugval. */
  const vooruitGebied = gebiedsonderwerp(aanvraag, null);
  const gem = gemeenteUit(bronnen, {
    gemeentecode: (vooruitGebied.ok ? vooruitGebied.gemeentecode : null) || code || aanvraag.gemeentecode,
    gemeente: aanvraag.gemeente,
  });
  /* DE GETOONDE NAAM KOMT UIT EEN BRON MET EEN LICENTIE. Het register
     `data/geo/gemeenten.json` is bij de Locatieserver opgehaald en die draagt
     geen licentieverklaring; zijn velden mogen dus niet in een klantdocument.
     `bestuurlijke-gebieden.json` levert dezelfde gemeente onder CC BY 4.0 —
     gemeten: 340 van 342 namen en 342 van 342 provincienamen gelijk. Waar ze
     verschillen nemen wij de formele naam, want dat is de naam waarvan wij het
     gebruiksrecht kunnen aantonen. */
  const formeel = gem ? bronnen.bestuurlijk?.per_gemeente?.[gem.gemeentecode] : null;
  feiten.gemeente = gem ? { ...gem, naam: formeel?.naam || gem.naam, provincie: formeel?.provincie || gem.provincie } : gem;
  feiten.gemeenteNaamGelicentieerd = Boolean(formeel);
  feiten.geoBron = formeel
    ? { bron: bronnen.bestuurlijk.bron, endpoint: bronnen.bestuurlijk.bron_url, ophaaldatum: bronnen.bestuurlijk.ophaaldatum, credit: bronnen.bestuurlijk.credit }
    : bronnen.geoBron;

  if (!gem) {
    feiten._blokkade = code || aanvraag.gemeente || aanvraag.gemeentecode
      ? 'de gemeente uit de aanvraag staat niet in het gemeenteregister'
      : 'er is geen gemeente vastgesteld en geen gemeente opgegeven';
    feiten._blokkade_soort = BLOKKADESOORT.GEEN_GEMEENTE;
    return feiten;
  }

  /* 1c · verblijfsobject, pand en dak. De keten is adres → VBO → pand → dak:
     de Locatieserver kent de pand-identificatie niet, `bag:verblijfsobject`
     wel, en die geeft bovendien de oppervlakte en het gebruiksdoel. */
  if (!isAdresloos(type)) {
    feiten.verblijfsobject = await B.verblijfsobject(
      feiten.adres?.waarde?.vbo_id || aanvraag.vbo_id || null
    );
    const pandId = feiten.verblijfsobject?.waarde?.pand_id || aanvraag.pand_id || null;
    feiten.pand = await B.pand(pandId);
    feiten.dak = await B.dak(pandId);
    const coord = feiten.adres?.waarde?.coordinaat
      || (gem.centroide ? `POINT(${gem.centroide.lon} ${gem.centroide.lat})` : null);

    /* DE HELLINGSHOEK VOLGT UIT HET GEMETEN DAK, niet uit een standaardwaarde.
       Hier stond 35° — de gunstigste hoek die er is — ook voor een dak dat voor
       82 % plat bleek. Op een plat dak liggen panelen in opgestelde rijen van
       circa 10 tot 15 graden, niet op 35. Het verschil is geen detail: het
       eindgetal was daarmee de bovengrens van de bovengrens, op een pagina die
       juist eerlijk belooft te zijn over haar aannames. */
    const pv = { ...(aanvraag.pv || {}) };
    if (pv.hoek === undefined) pv.hoek = hellingVoorDak(feiten.dak);
    /* Bij een appartement in een complex vragen wij de opbrengst niet eens op:
       de module weigert hem toch, en een niet-gedane aanroep kan niet lekken.
       Dezelfde regel als in `dakEnOpbrengst()`: bij een onbekend aantal
       verblijfsobjecten weigeren wij voor een appartement óók. */
    const vooruit = bepaalToerekening({
      pand: feiten.pand, verblijfsobject: feiten.verblijfsobject,
      adres: feiten.adres, vastgoedtype: type, rol: aanvraag.rol,
    });
    const weigert = weigertOpbrengst(vooruit);
    feiten.opbrengst = weigert
      ? { status: B.STATUS.GEWEIGERD, waarde: null, waarom: `niet opgevraagd: ${vooruit.dak.waarom}` }
      : await B.opbrengst({ coordinaat: coord, ...pv });

    /* HET ENERGIELABEL — §52, EN DE AANROEP DOET ZONDER TOESTEMMING NIETS.
       Tot deze ronde stond er geen adapter (G-13e0d5a5) en droeg het rapport
       uitsluitend een voorbehoudblok. `energielabel()` zet de licentiepoort
       VÓÓR de opvraging: `RECHTEN.ep_online.klantrapport` staat op false, dus
       een klantrapport krijgt GEWEIGERD met de licentiegrond en er gaat geen
       enkel verzoek naar RVO. Staat de toestemming er ooit, dan is de sleutel
       het enige dat nog ontbreekt, en die staat als `RAPPORT_EP_ONLINE_SLEUTEL`
       in het activeringsregister.

       HET VELD BESTAAT DUS OOK IN DE GEWEIGERDE STAND, en dat is met opzet: het
       voorbehoudblok in modules.mjs kan nu de GEMETEN grond lezen in plaats van
       hem te herhalen, en `dataversie()` dekt het veld mee zodra het een waarde
       draagt. */
    feiten.energielabel = await epOnlineLabel({
      vbo_id: feiten.verblijfsobject?.waarde?.identificatie || aanvraag.vbo_id || null,
      pand_id: pandId,
      peildatum: aanvraag.generatiedatum || null,
    });
  }

  /* 1c-bis · de objectlijst, bij een portefeuillerapportage.
     Deze stap raakt het netwerk niet: de lijst komt van de aanvrager. Zonder
     lijst is er geen portefeuille, en dan is de rapportage een
     gemeenterapportage met een andere omslag — zie ADR en de module. */
  if (VASTGOEDTYPEN[type].entiteit === 'portefeuille') {
    /* DE ENGINE LEEST GEEN BESTANDEN OP AANWIJZING VAN EEN AANVRAAG.
       Hier stond `readFileSync(aanvraag.portefeuille_bestand)`. Via de CLI is
       dat ongevaarlijk, maar de aanvraag komt STRAKS VAN BUITEN: dezelfde
       functie bedient `POST /api/public/site/rapportage`, en dan is dat veld
       een willekeurige bestandslezing op de server — /etc/passwd, een
       .env, de inhoud van een andere klantmap.

       Wie een bestand wil aanleveren, levert de INHOUD aan. De CLI leest zelf
       van schijf en geeft tekst door; de API accepteert alleen tekst. Daarmee
       bestaat het pad-veld niet meer en kan het ook niet terugsluipen. */
    const csv = typeof aanvraag.portefeuille_csv === 'string' ? aanvraag.portefeuille_csv : null;
    if (!csv) {
      feiten._blokkade =
        `een rapportage over ${VASTGOEDTYPEN[type].label.toLowerCase()} vraagt een objectlijst, en die is er niet. ` +
        'Zonder lijst zou dit document over de gemeente gaan en niet over uw bezit';
      /* DIT IS EEN VRAAG EN GEEN MISLUKKING, en dat stond alleen in de zin
         hierboven. Gemeten: elke publieke aanvraag van het type
         `corporatiebezit` eindigt op ONVOLDOENDE_DATA — de keuzelijst van de
         aanvraagreis biedt het type aan, de aanvraagreis verzamelt geen
         objectlijst, en de afnemer kreeg dezelfde uitgang als een adres dat
         niet bestaat. Het verschil is commercieel het grootste dat er is: dit
         is een lead met één duidelijke volgende stap.

         `vraagt` noemt het VELD en niet een zin, zodat een afnemer weet wat
         hij moet opvragen zonder op tekst te matchen. Het veld staat in
         `AANVRAAGVELDEN` en is TEKST en nooit een pad — zie
         `VERBODEN_AANVRAAGVELDEN` in contracten.mjs. */
      feiten._blokkade_soort = BLOKKADESOORT.OBJECTLIJST_ONTBREEKT;
      feiten._blokkade_vraagt = ['portefeuille_csv'];
      return feiten;
    }
    feiten.portefeuille = verwerkPortefeuille(csv, {
      bestandsnaam: aanvraag.portefeuille_naam || undefined,
    });
  }

  /* 1c-ter · de gebiedsaggregatie, bij een gebiedsrapportage.
     DRIE DINGEN DIE HIER MISGAAN ALS JE ZE NIET AFDWINGT.

     1. DE AGGREGATIE VRAAGT EEN GEOMETRIE. `bag:pand` draagt geen
        gemeentecode — gemeten met DescribeFeatureType — dus zonder polygoon
        is er niets te tellen. WELKE bron die polygoon levert, zegt het
        onderwerp zelf (`grensbron`) en niet deze plek: voor gemeente, wijk en
        buurt is dat CBS Gebiedsindelingen, voor een woonplaats de BAG-laag
        `bag:woonplaats`. Hier stond één vaste aanroep, en dát was de reden dat
        §33-post 3 open bleef terwijl zowel de soort als de bron al bestonden.
     2. DE JAARCODE IS NIET VRIJBLIJVEND. Gemeten: `GM0202` met jaarcode 2025
        én 2024 komt terug als 'opgeheven of gewijzigd', omdat die jaargangen
        een einddatum dragen. Alleen de lopende jaargang levert een bruikbare
        grens. Wij vragen hem daarom expliciet op het huidige jaar en laten de
        adapter zijn eigen standaard niet bepalen.
     3. EEN MISLUKTE GRENS IS GEEN MISLUKTE RAPPORTAGE. Zonder polygoon blijft
        de module leeg met de reden erin; de andere elf modules staan er nog.

     Deze stap raakt het netwerk twee keer en draait alleen bij een gebied. */
  if (VASTGOEDTYPEN[type].entiteit === 'gebied' && gem.gemeentecode) {
    try {
      /* GEMETEN NAADFOUT: de engine draagt de gemeentecode zoals de PDOK
         Locatieserver hem levert — vier cijfers, '0202'. CBS Gebiedsindelingen
         kent alleen de statcode 'GM0202', en antwoordde dus letterlijk
         "'0202' staat niet in de 342 gemeente-gebieden van jaarcode 2026".

         De eerste reparatie was een regexp ter plekke: /^\d{4}$/ dan 'GM'
         ervoor. Die werkt voor een gemeente en is fout voor al het andere —
         een wijkcode 'WK020216' zou er ongemoeid doorheen gaan en een code
         van drie cijfers zou stil een voorloopnul missen. `naarStatcode()`
         uit gebieden/stelsels.mjs kent de vijf stelsels die deze repo
         werkelijk gebruikt en WEIGERT wat er niet in past, met de reden. */
      /* EN DE SOORT KOMT NU UIT DE AANVRAAG. Hier stond tweemaal 'gemeente'
         hard ingevuld; `gebiedsonderwerp()` kiest de soort, de statcode en de
         rubriek, en weigert met de reden wanneer de combinatie niet kan. Zie
         de toelichting daar. */
      const onderwerp = gebiedsonderwerp(aanvraag, gem);
      if (!onderwerp.ok) {
        feiten[GEBIEDSAGGREGATIE] = {
          status: B.STATUS.FOUT, waarde: null,
          waarom: `het gebied van deze rapportage is niet vast te stellen: ${onderwerp.waarom}`,
        };
        return feiten;
      }
      const statcode = onderwerp.statcode;
      feiten.gebiedsonderwerp = {
        soort: onderwerp.soort, statcode, rubriek: onderwerp.rubriek,
        /* DE CODE EN DE BRON REIZEN MEE. Zonder `code` is een woonplaats
           verderop niet te noemen — zij heeft geen statcode — en zonder
           `grensbron` kan een lezer van de momentopname niet zien welke bron
           bepaalde WELKE panden zijn geteld. */
        code: onderwerp.code, grensbron: onderwerp.grensbron,
      };

      /* DE GRENSSTAP VOLGT HET ONDERWERP. Eén aanroep per bron, en geen
         terugval van de ene naar de andere: zou `bag:woonplaats` falen en de
         CBS-route alsnog draaien, dan stond er een GEMEENTEgrens onder de kop
         van een woonplaats — en dat verschil is in het document niet te zien. */
      const grens = onderwerp.grensbron === GRENSBRON.BAG_WOONPLAATS
        ? await woonplaatsgrens({ code: onderwerp.code })
        : await cbsGebied({
          rubriek: onderwerp.rubriek,
          statcode,
          jaarcode: new Date().getFullYear(),
          metGeometrie: true,
        });
      const polygoon = grens?.waarde?.geometrie || null;
      if (polygoon) {
        /* ==================================================================
           EERST HET VOORAF BEREKENDE PROFIEL, dan pas zelf tellen
           ------------------------------------------------------------------
           NAAD 2 uit gebiedsprofielen/index.mjs, en de plek is met opzet HIER
           en niet hoger. Een ronde lang stond in die beschrijving dat het
           inhaakpunt boven de grensstap hoorde, met de belofte "NUL externe
           verzoeken". Dat klopte niet: `cbsGebied()` is dan al gedaan.

           WAT DEZE NAAD WERKELIJK SPAART, gemeten met het harnas van die laag:
             de telling voor Arnhem   8 verzoeken en 89,2 s
             de grensstap             2 verzoeken (collections + items)
           Het profiel vervangt de TELLING en niet de grens. Naar nul kan pas
           wanneer een profiel de grens zelf meebrengt, en dat draagt het niet:
           gemeten op het Arnhemprofiel staan er twee bronnen in, 'PDOK BAG WFS
           (bag:pand)' en 'CBS (tabel 85005NED)', en geen grensbron. Wie de
           grensstap overslaat en het feit alsnog vult, verzint een bron —
           CC BY 4.0 verplicht tot naamsvermelding.

           `lees()` en `voorRapportage()` zijn synchroon en raken geen netwerk.
           Geen profiel: de bestaande weg, ongewijzigd. */
        /* DE SOORT KOMT UIT HET ONDERWERP en niet uit een vaste waarde. Hier
           stond 'gemeente'; met een wijkstatcode zou dat een entiteit van de
           verkeerde soort opleveren, en dan leest deze naad een profiel op een
           sleutel die niet bij dit gebied hoort. Voor een wijk of buurt
           bestaat er vandaag geen vooraf berekend profiel, en dan valt deze
           tak terug op zelf tellen binnen de polygoon — de bestaande weg. */
        /* DE IDENTIFICATIE IS `code` EN NIET `statcode`, en dat verschil begint
           bij de woonplaats: zij heeft geen statcode, en `maakGebied()` zou op
           `null` weigeren met "een woonplaats zonder identificatie is geen
           entiteit". Voor gemeente, wijk en buurt zijn de twee velden dezelfde
           waarde, dus dit verandert daar niets.
           EN DE JAARGANG ALLEEN WAAR ZIJ BESTAAT. CBS Gebiedsindelingen
           publiceert jaargangen; de BAG niet. Een woonplaats een CBS-jaargang
           meegeven zou een jaartal in de sleutel zetten dat bij de bron niet
           bestaat. */
        const ent = maakGebied({
          soort: onderwerp.soort,
          identificatie: onderwerp.code,
          naam: (onderwerp.soort === 'gemeente' ? gem.naam : grens?.waarde?.naam) || onderwerp.code,
          jaargang: onderwerp.grensbron === GRENSBRON.CBS_GEBIEDSINDELINGEN
            ? new Date().getFullYear()
            : null,
        });
        const uitProfiel = ent.ok
          ? leesProfiel(ent.gebied)
          : { ok: false, waarom: ent.waarom };

        /* EEN PROFIEL DAT ER LIGT IS NIET HETZELFDE ALS EEN BRUIKBAAR PROFIEL,
           en dat verschil was een regressie van mijzelf.

           GEMETEN. De landelijke bouw schreef 342 profielen, waarvan 261
           ZONDER pandtelling: de telroute liep bij twee gemeenten in een
           tijdslimiet (188 s en 178 s) en daarna faalde zij in hetzelfde
           proces instant — 3 ms, zonder netwerkverzoek. In een VERS proces
           werkt dezelfde gemeente wel (Amersfoort: 93.215 panden in 82 s), dus
           het was procesinterne toestand en geen bronprobleem.

           `voorRapportage()` is daar eerlijk over en geeft ONBEKEND met de
           reden "dit profiel draagt geen pandtelling". Maar deze naad nam dat
           feit over en sloeg de telling OVER. Gevolg: voor die 261 gemeenten
           zou de gebiedsrapportage leeg worden, waar zij vóór deze naad nog
           telde. Een versnelling die het antwoord weghaalt, is geen
           versnelling.

           De voorwaarde is dus niet "er ligt een profiel" maar "het profiel
           levert een GEMETEN feit". Anders de bestaande weg. */
        const profielfeit = uitProfiel.ok ? voorRapportage(uitProfiel.profiel) : null;
        if (profielfeit && profielfeit.status === B.STATUS.GEMETEN) {
          feiten[GEBIEDSAGGREGATIE] = profielfeit;
        } else {
          await vulGebiedsaggregatie(feiten, { polygoon });
        }
        /* DE GRENS IS EEN BRON EN GEEN HULPMIDDEL. Elk getal in de
           gebiedsmodule gaat over de panden BINNEN deze polygoon; een andere
           grens levert andere getallen. CBS Gebiedsindelingen staat onder
           CC BY 4.0 — gemeten bij de dienst zelf — en die licentie verplicht
           tot naamsvermelding.

           GEMETEN GAT: de gebiedsrapportage Arnhem noemde zeven bronnen en
           deze stond er niet bij, terwijl hij bepaalde WELKE 93.276 panden
           zijn geteld. De module leest dit veld en zet hem in zijn bronnen. */
        feiten.gebiedsgrens = {
          status: B.STATUS.GEMETEN,
          waarde: {
            statcode, naam: grens?.waarde?.naam || null,
            /* EEN BAG-WOONPLAATS HEEFT GEEN JAARGANG, en `null` hoort hier dan
               ook te staan: dat betekent NIET GEMETEN en niet "jaargang nul".
               De module zet de jaargang alleen in de voet als zij er is. */
            jaarcode: grens?.waarde?.jaarcode || null,
            /* De identificatie waarop deze grens is opgehaald, in het stelsel
               van de bron die hem leverde. Bij een woonplaats is dat de
               BAG-woonplaatscode en is `statcode` null. */
            code: onderwerp.code,
            grensbron: onderwerp.grensbron,
          },
          bron: grens?.bron || 'CBS Gebiedsindelingen (PDOK OGC API Features)',
          bron_url: grens?.bron_url || null,
          opgehaald: grens?.opgehaald || null,
        };
      } else {
        feiten[GEBIEDSAGGREGATIE] = {
          status: B.STATUS.ONBEKEND, waarde: null,
          bron: grens?.bron || 'CBS Gebiedsindelingen',
          /* 'de gemeentegrens' stond hier, en dat was onjuist zodra de
             rapportage over een wijk, een buurt of een woonplaats gaat: de
             lezer kreeg een reden over een gebied dat hij niet had gevraagd. */
          waarom: `de grens van ${onderwerp.soort} ${onderwerp.code} is niet opgehaald: `
            + `${grens?.waarom || 'onbekende reden'}`,
        };
      }
    } catch (e) {
      feiten[GEBIEDSAGGREGATIE] = {
        status: B.STATUS.FOUT, waarde: null,
        waarom: `de gebiedsaggregatie is niet uitgevoerd: ${e.message}`,
      };
    }
  }

  /* 1c-quater · de bedrijventerreinen van deze gemeente, met hun collectieve
     kansen. Zie `terreinkansen()` hieronder voor de grens die hier geldt. */
  if (VASTGOEDTYPEN[type].entiteit === 'gebied') {
    feiten[TERREINKANSEN] = terreinkansen(feiten, gem);
  }

  /* 1c-quinquies · HET TERREIN ZELF, en alleen bij het vastgoedtype dat erover
     gaat.
     --------------------------------------------------------------------------
     Dit is de feitenstap van `module-terrein.mjs`. Hij staat HIER en niet in
     die module, om dezelfde reden als bij de gebiedsaggregatie: wat in
     `feiten` komt, komt in `dataversie()` en dus in het rapportnummer. Een
     laag die een module zelf inleest, verandert dat nummer NIET — en dan zou
     een rapportage met een nieuwe dakmeting hetzelfde nummer houden als een
     met de oude.

     DE VOORWAARDE IS HET TYPE EN NIET DE ENTITEIT. `VASTGOEDTYPEN` geeft
     `gebied` en `bedrijventerrein` beide entiteit `gebied`; zou dit op de
     entiteit hangen, dan zou een gewone gebiedsrapportage de terreinlaag ook
     meekrijgen en zou haar rapportnummer veranderen zonder dat er iets in het
     document staat. */
  if (type === 'bedrijventerrein') {
    try {
      await vulTerrein(feiten);
    } catch (e) {
      /* EEN MISLUKTE TERREINLAAG LAAT GEEN RAPPORTAGE OMVALLEN, en de module
         zegt dan zelf dat zij leeg is met deze reden erbij. */
      feiten[TERREINFEIT] = { ok: false, waarom: `de terreinlaag is niet gelezen: ${e.message}` };
    }
  }

  /* 1d · lokale bronnen */
  feiten.netbeheerder = B.netbeheerder(gem.gemeentecode, bronnen.netbeheerders);
  feiten.projecten = B.projecten(
    gem.gemeentecode, gem.provincie, bronnen.projGeo.per_gemeente,
    bronnen.projecten.projecten || bronnen.projecten,
    bronnen.gemeenten.gemeenten || bronnen.gemeenten
  );
  /* DE CONGESTIESTATUS KOMT UIT DE CAPACITEITSKAART, en niet meer uit een
     weigering. `B.capaciteitskaart()` gaf tot deze ronde altijd GEWEIGERD op
     licentiegrond; die grond is weg sinds de directie de kaart vrijgaf en de
     rechten per gebruiksvorm bij de bron zijn gemeten.

     DE SLEUTEL IS DE POSTCODE, niet de gemeente. De bron levert haar
     congestiegebieden per postcode-6, en één gemeente kan over meerdere
     voedingsgebieden met verschillende statussen lopen. Op gemeenteniveau
     samenvatten zou precies de fout maken die §16 verbiedt.

     Is er geen postcode — bij een gebiedsrapportage over een hele gemeente —
     dan valt hij terug op de gemeenteroute, die een LIJST gebieden teruggeeft
     en er geen kiest. */
  try {
    /* DE RAPPORTAGE HAALT NOOIT ZELF OP. Zij leest de voorraad die de
       scheduler bijhoudt — zie capaciteit/voorraad.mjs voor waarom.

       Is er geen voorraad, dan is de congestiestatus ONBEKEND MET DE REDEN,
       en niet "geen congestie". Dat onderscheid is in dit onderwerp het
       verschil tussen een voorbehoud en een verkeerde investering. */
    const bestanden = bestandenUitVoorraad();
    if (!bestanden) {
      feiten.congestie = {
        status: B.STATUS.ONBEKEND, waarde: null,
        bron: 'Capaciteitskaart elektriciteitsnet, Netbeheer Nederland',
        waarom:
          'er is nog geen capaciteitsvoorraad opgehaald. Draai '
          + '`node scripts/sync/cli.mjs capaciteit-vernieuwen`; de rapportage haalt '
          + 'met opzet niet zelf op, want dat zou per rapportage zes bestanden bij '
          + 'de bron opvragen.',
        wat_dit_niet_betekent:
          'dit is GEEN uitspraak dat er in dit gebied geen congestie is. Er is niets gemeten.',
      };
    } else {
      await vulCongestie(feiten, gem, bestanden);
      /* En bij een portefeuillerapportage de spreiding over de hele lijst. Dit
         staat ACHTER `vulCongestie`, want de portefeuille is op dit punt al
         gelezen (stap 1c-bis) en de spreiding gebruikt dezelfde voorraad. */
      await vulPortefeuilleCongestie(feiten, bestanden);
    }
  } catch (e) {
    /* Een onbereikbare of verouderde bron is een UITKOMST en geen storing van
       de rapportage: de andere modules staan er nog. */
    feiten.congestie = {
      status: B.STATUS.FOUT, waarde: null,
      bron: 'Capaciteitskaart elektriciteitsnet, Netbeheer Nederland',
      waarom: `de capaciteitskaart is niet te lezen: ${e.message}`,
    };
  }

  const v = bronnen.vestigingen.per_gemeente?.[gem.gemeentecode];
  feiten.vestigingen = typeof v === 'number'
    ? { status: B.STATUS.GEMETEN, waarde: { vestigingen: v }, bron: bronnen.vestigingen.bron, bron_url: bronnen.vestigingen.bron_url, opgehaald: bronnen.vestigingen.bron_datum, herkomst: B.HERKOMST.VASTGESTELD_FEIT }
    : { status: B.STATUS.ONBEKEND, waarde: null, waarom: 'geen CBS-waarde voor deze gemeente', bron: bronnen.vestigingen.bron };
  const bt = bronnen.bedrijfstakken.per_gemeente?.[gem.gemeentecode];
  feiten.bedrijfstakken = bt
    ? { status: B.STATUS.GEMETEN, waarde: { ...bt, periode: bronnen.bedrijfstakken.periode }, bron: bronnen.bedrijfstakken.bron, bron_url: bronnen.bedrijfstakken.bron_url, opgehaald: bronnen.bedrijfstakken.bron_datum, herkomst: B.HERKOMST.VASTGESTELD_FEIT }
    : { status: B.STATUS.ONBEKEND, waarde: null, waarom: 'geen CBS-waarde voor deze gemeente' };

  /* 1e · bronnen die wij NIET gebruiken, met de reden. Dit is geen restpost:
     het colofon toont ze, zodat een lezer ziet wat ontbreekt en waarom. */
  /* Uitsluitend bronnen die wij NIET MOGEN gebruiken, met de reden waarom niet.
     IBIS stond hier met zijn eigen CC-0-licentie als reden — er stond dus
     letterlijk "wij hebben dit weggelaten omdat het vrij te gebruiken is".
     Een lezer die dat doorheeft, vertrouwt de hele tabel niet meer. Een bron
     die mag maar nog niet in een module zit, is geen weigering maar
     openstaand werk, en dat hoort niet op een klantblad. */
  feiten._geweigerd = [
    { bron: 'Capaciteitskaart Netbeheer Nederland', reden: B.RECHTEN.capaciteitskaart.licentie, veld: 'congestiestatus' },
    { bron: 'EP-Online', reden: B.RECHTEN.ep_online.licentie, veld: 'energielabel' },
  ];
  feiten._bronhashes = bronnen._hashes;
  return feiten;
}

/* ------------------------------------------------- stap 2: dataversie + opslag */

/* ============================================================================
   DE VELDEN DIE MET DE KLOK MEELOPEN EN NIET MET DE INHOUD
   ----------------------------------------------------------------------------
   Dit is de ENIGE uitzonderingslijst die het versienummer kent, en zij is een
   WEIGERLIJST en geen toelatingslijst. Dat verschil is de hele reparatie; zie
   de uitleg bij `dataversie()`.

   ZIJ GELDT ALLEEN IN DE BRONOMHULSELS, en met opzet NIET in `_aanvraag`. De
   aanvraag draagt geen ophaalmoment en geen veroudering; zou een aanvraagveld
   ooit zo heten, dan moest het niet stil buiten het nummer vallen — dat is
   precies het soort stille uitzondering dat deze bevinding heeft gekost.

   `opgehaald`   het MOMENT van ophalen en niet de inhoud van de bron. Dit
                 onderscheid is ouder dan deze reparatie en er hangt een toets
                 aan: een rapport van morgen met dezelfde inhoud hoort hetzelfde
                 nummer te dragen.
   `veroudering` volledig afgeleid uit de klok en uit `VERNIEUWD_OP` in
                 capaciteit/bron.mjs — een constante in de code, geen gegeven uit
                 een bron. GEMETEN: `veroudering.tennet.dagen` liep van 45 naar
                 133 zonder dat er één bron veranderde; in de hash zou elk
                 rapport dus elke dag een ander nummer krijgen. Wat de BRON over
                 vernieuwing zegt, staat als `vernieuwd_op` in de stand zelf, en
                 de netbeheerders staan in `waarde.gebieden`; die velden tellen
                 wel mee.
   ========================================================================== */
const KLOKVELDEN = new Set(['opgehaald', 'veroudering']);

/* En de feitensleutels die geen BRON zijn. De generatiedatum staat als eigen
   veld op het rapport en komt bij een herbouw uit de momentopname; zij hoort
   niet in de versie van de gegevens. */
const BUITEN_DE_VERSIE = new Set(['_generatiedatum']);

/**
 * Een stabiele, JSON-gelijkwaardige vorm van een waarde, voor de hash.
 *
 * DRIE EISEN, en alle drie zijn gemeten vallen:
 *
 *   1. DE SLEUTELVOLGORDE MAG HET NUMMER NIET BEPALEN. Objecten worden
 *      gesorteerde sleutel/waarde-paren.
 *   2. EEN OBJECT EN EEN LIJST MOGEN NIET OP ELKAAR LIJKEN. Daarom draagt
 *      elk van de twee zijn eigen omhulsel; zonder dat zou `{a: 1}` dezelfde
 *      vorm krijgen als de lijst `[['a', 1]]`.
 *   3. DE VORM MOET DE WEG OVER JSON OVERLEVEN. Het feitenobject gaat via
 *      JSON naar de momentopname en komt daar via JSON weer uit; `uitMomentopname()`
 *      hasht dus een object dat die weg heeft gemaakt. Alles wat JSON laat
 *      vallen — undefined, functies, symbolen — laat deze vorm ook vallen, en
 *      NaN en Infinity worden net als in JSON `null`. Een nummer dat die weg
 *      niet overleeft, zou bij een herbouw niet meer bij de bestandsnaam passen.
 *
 * @param {*} x
 * @param {boolean} [negeerKlok] of `KLOKVELDEN` in deze tak wegvalt. Staat uit
 *   voor de aanvraag; zie de uitleg bij `KLOKVELDEN`.
 */
function stabiel(x, negeerKlok = true) {
  if (Array.isArray(x)) {
    return { lijst: x.map((v) => stabiel(v === undefined ? null : v, negeerKlok)) };
  }
  if (x && typeof x === 'object') {
    if (typeof x.toJSON === 'function') return stabiel(x.toJSON(), negeerKlok);
    const paren = [];
    for (const k of Object.keys(x).sort()) {
      if (negeerKlok && KLOKVELDEN.has(k)) continue;
      const v = x[k];
      if (v === undefined || typeof v === 'function' || typeof v === 'symbol') continue;
      paren.push([k, stabiel(v, negeerKlok)]);
    }
    return { object: paren };
  }
  if (typeof x === 'number' && !Number.isFinite(x)) return null;
  if (typeof x === 'function' || typeof x === 'symbol') return null;
  return x;
}

export function dataversie(feiten) {
  /* ==========================================================================
     DE HASH LEEST DE FEITEN, EN NIET EEN EIGEN LIJST VAN FEITEN.
     --------------------------------------------------------------------------
     HIER STOND EEN TOELATINGSLIJST van negen namen. Elk feit dat daar niet in
     stond, telde niet mee — en dan meet de hash niet de gegevens maar zijn
     eigen lijst. GEMETEN met de echte standen uit de brondata-export: de
     uitkomsten 'teruglevering knelt', 'afname knelt', 'beide knellen' en de
     FOUT-uitkomst kregen ALLE VIER hetzelfde nummer, omdat `congestie` niet in
     die lijst stond. Hetzelfde gold voor `portefeuille`,
     `portefeuille_congestie`, `gebiedsaggregatie`, `gebiedsgrens` en de
     provincie, en voor de bronversie van de capaciteitsvoorraad — die staat
     niet in `_bronhashes` en reist alleen mee in het congestiefeit.

     Het blad 'Reproduceerbaarheid' drukte intussen af dat dat nummer vastlegt
     welke versie van elke bron is gebruikt. Een onjuiste bewering in een
     klantdocument is erger dan een ontbrekende.

     (Een ronde eerder was dezelfde fout al een keer met de HAND gerepareerd:
     toen ontbraken `verblijfsobject` en `netbeheerder`, en kreeg een rapport
     over een ander adres met een tienvoudige oppervlakte hetzelfde nummer. Een
     lijst aanvullen lost dat per geval op; de lijst omdraaien lost het op.)

     DUS: alles in het feitenobject telt mee, en alleen `KLOKVELDEN` en
     `BUITEN_DE_VERSIE` vallen eraf. Een feit dat er later bijkomt is daarmee
     automatisch gedekt.
     ====================================================================== */
  const kern = [];
  for (const k of Object.keys(feiten || {}).sort()) {
    if (BUITEN_DE_VERSIE.has(k)) continue;
    const v = feiten[k];
    if (v === undefined || typeof v === 'function' || typeof v === 'symbol') continue;
    if (k === '_uitgeschakeld') {
      /* De uitgeschakelde modules horen bij de IDENTITEIT van het rapport, maar
         zij zijn een VERZAMELING en geen rij: dezelfde selectie in een andere
         orde is hetzelfde document. */
      kern.push([k, stabiel([...(v || [])].sort())]);
    } else {
      kern.push([k, stabiel(v, k !== '_aanvraag')]);
    }
  }
  /* HET PREFIX IS VERHOOGD van `dv1-` naar `dv2-`. Elke bestaande dataversie
     verandert door deze reparatie, en daarmee elke momentopnamenaam. Met een
     eigen prefix lopen oude en nieuwe nummers niet door elkaar en is een
     `dv1-`-bestand herkenbaar oud. */
  return `dv2-${hash({ feiten: kern }).slice(0, 16)}`;
}

/* ============================================================================
   WAAROM EEN RAPPORT NIET DOORKOMT — EN DAT STOND ALLEEN IN PROZA
   ----------------------------------------------------------------------------
   `ONVOLDOENDE_DATA` droeg uitsluitend `waarom`, een zin voor een mens. Een
   afnemer kon daarmee niet onderscheiden tussen:

     "wij hebben dit adres niet eenduidig kunnen vaststellen"  een mislukking
     "een rapportage over corporatiebezit vraagt een objectlijst"  een VRAAG

   Commercieel is dat het grootste verschil dat er is: het tweede is een lead
   met een duidelijke volgende stap en werd behandeld als een fout. Wie het
   onderscheid wil, moest op tekst matchen — en dan verandert een nette
   herformulering stil het gedrag van een afnemer.

   DIT IS HETZELFDE SOORT GAT als het machineleesbare `zon`-veld op de
   dakmodule: de weigering stond in de TEKST en nergens anders, en wie de tekst
   niet las, rekende verder.

   DE LIJST IS EEN WITTE LIJST. Een soort die er niet in staat, komt niet in de
   uitkomst; `null` is dan het eerlijke antwoord. Een terugval op een van de
   vijf zou een afnemer een onderscheid geven dat niet is gemeten.
   ========================================================================== */
export const BLOKKADESOORT = witteLijst({
  ONBEKEND_TYPE: 'ONBEKEND_TYPE',                 // het vastgoedtype bestaat niet
  KWALIFICATIE_ONGELDIG: 'KWALIFICATIE_ONGELDIG', // het kwalificatieobject is afgewezen
  GEEN_GEMEENTE: 'GEEN_GEMEENTE',                 // geen gemeente vastgesteld of opgegeven
  OBJECTLIJST_ONTBREEKT: 'OBJECTLIJST_ONTBREEKT', // een portefeuille zonder objectlijst
  MINIMUMSET_INCOMPLEET: 'MINIMUMSET_INCOMPLEET', // locatieprofiel of netbeheerder niet GEREED
});

/**
 * De soort van een blokkade, of `null` als zij niet in de lijst staat.
 *
 * `vraagt` is de lijst AANVRAAGVELDEN die deze rapportage nog nodig heeft. Hij
 * is leeg wanneer er niets te vragen valt — een onbekend vastgoedtype vraagt
 * niets, die aanvraag is gewoon fout. Een leeg veld en een gevuld veld zijn
 * daarmee twee verschillende antwoorden, en dat was precies het onderscheid
 * dat ontbrak: een lead met een volgende stap tegenover een mislukking.
 *
 * ALLEEN VELDEN DIE OOK ECHT BESTAAN. Een veldnaam die niet in
 * `AANVRAAGVELDEN` staat, is voor een afnemer niet in te vullen; die zou een
 * vraag stellen die nergens aankomt. Wat er niet in staat valt eruit, en dan
 * is `vraagt` leeg — niet stil gevuld met een naam die niemand kent.
 */
const blokkade = (soort, waarom, vraagt = []) => ({
  soort: (typeof soort === 'string' && BLOKKADESOORT[soort]) || null,
  vraagt: (Array.isArray(vraagt) ? vraagt : [])
    .filter((v) => typeof v === 'string' && AANVRAAGVELDEN.includes(v)),
  waarom,
});

/**
 * De datum waartegen dit document zijn eigen inhoud beoordeelt.
 *
 * ÉÉN PLEK, en dat is de hele reparatie: deze uitdrukking stond drie keer in
 * `stelSamen()` en kon dus drie keer uiteenlopen. Zij komt uit de
 * MOMENTOPNAME wanneer die er is, want anders wordt een herbouwd rapport
 * tegen de dag van de herbouw gelegd en is het niet meer hetzelfde document.
 */
function datumVan(feiten, generatiedatum) {
  return generatiedatum || feiten?._generatiedatum || new Date().toISOString().slice(0, 10);
}

/* ============================================================================
   DE MODULECONTEXT — ZONDER DATUM KAN GEEN MODULE OVER GELDIGHEID BESLISSEN
   ----------------------------------------------------------------------------
   `ctx` droeg vastgoedtype, entiteit, collectief, rol, intentie en
   toerekening, en geen DATUM. Gevolg, gemeten: het subsidieblad toetst alleen
   `status === GOEDGEKEURD` en `zichtbaarheid === 'PUBLIEK'` en kijkt niet naar
   `geldig_van`/`geldig_tot` — het hééft geen datum om tegen te leggen. Alle
   zestien SPRILA-posten in `data/prijzen/prijsstaffels.json` staan op
   `geldig_tot: 2026-12-18`; vanaf 19 december 2026 blijft het blad diezelfde
   bedragen tonen. §20 verbiedt dat met zoveel woorden.

   DE DATUMGRENDEL BESTAAT AL, maar alleen in de rekenkern
   (`financieel.mjs`, status VERLOPEN). Deze context is wat de MODULEkant nodig
   had om hem te kunnen gebruiken.

   STAAT APART OM MEETBAAR TE ZIJN. Zolang deze opbouw binnen `stelSamen()`
   stond, was zij alleen te toetsen door een volledige rapportage te maken en
   daarna aan een module te vragen wat zij had gezien. Dezelfde reden als bij
   `weigertOpbrengst()` hierboven.
   ========================================================================== */
/**
 * @param {object} feiten
 * @param {{generatiedatum?: string}} [opties]
 * @returns {object} de context die elke module meekrijgt
 */
export function bouwContext(feiten, { generatiedatum } = {}) {
  const type = normaliseerType(feiten?._aanvraag?.vastgoedtype);
  return {
    vastgoedtype: type,
    entiteit: type ? VASTGOEDTYPEN[type].entiteit : null,
    collectief: type ? VASTGOEDTYPEN[type].collectief : null,
    rol: feiten?._aanvraag?.rol || null,
    intentie: feiten?._intentie || null,
    toerekening: feiten?.toerekening,
    /* DE DATUM VAN HET DOCUMENT en niet van de klok. Nooit null: een
       ontbrekende peildatum die als waarde leest, is precies de val waar dit
       onderwerp op rust — `null > geldig_tot` is false, en dan is elke
       verlopen post weer geldig. */
    peildatum: datumVan(feiten, generatiedatum),
  };
}

/* ------------------------------------------------------- stap 3: samenstellen */
export function stelSamen(feiten, { uit = [], generatiedatum, niveau2 = null } = {}) {
  /* De uitgeschakelde modules horen bij de IDENTITEIT van het rapport: twee
     documenten met dezelfde bronnen maar een andere moduleselectie zijn niet
     hetzelfde document. */
  feiten._uitgeschakeld = uit;

  /* ==========================================================================
     DE AANGELEVERDE GEGEVENS VAN NIVEAU 2 — DE AANSLUITING DIE ONTBRAK
     --------------------------------------------------------------------------
     `kansen/niveau2.mjs` leest `ctx?.niveau2 ?? feiten?._niveau2` en bouwt
     daaruit signalen voor de kansenmatrix. GEMETEN op 5 december 2026 met een
     zoekopdracht over scripts en api: géén van die twee velden werd ergens
     gezet. Een hele as van de matrix — de gegevens die de klant zelf
     aanlevert — stond daarmee leeg, en §33 vraagt juist voorbeelden van de
     OVERGANG tussen de drie rapportageniveaus.

     HET LANDT IN `feiten` EN NIET ALLEEN IN `ctx`, en dat is geen keuze maar
     een eis van de dataversie: `dataversieVan()` hasht de feitensleutels. Zou
     dit gegeven alleen in de context staan, dan droegen de niveau-1- en de
     niveau-2-rapportage over hetzelfde adres HETZELFDE rapportnummer terwijl
     ze verschillende documenten zijn — en dat nummer is precies de belofte
     "dit document is later met dezelfde uitkomsten te reproduceren".

     VIA DE OPTIES EN NIET VIA DE AANVRAAG. Een aanvraag komt van een publiek
     formulier; opties komen van de aanroeper. `niveau2signalen()` valideert
     elke waarde apart met `valideerNiveau2()` en laat een ongeldige vorm
     vallen, dus er komt langs deze weg geen onbeoordeelde waarde in de matrix.
     ====================================================================== */
  if (niveau2 && typeof niveau2 === 'object' && !Array.isArray(niveau2)) {
    feiten._niveau2 = niveau2;
  }
  const type = normaliseerType(feiten._aanvraag?.vastgoedtype);
  const datum = datumVan(feiten, generatiedatum);

  /* DE TOEREKENING WORDT HIER BEREKEND EN NIET IN `verzamelFeiten`.
     Zij leidt zich volledig af uit feiten die al zijn opgehaald — pand,
     verblijfsobject, adres, type, rol — en raakt het netwerk niet. Door haar
     in stap 3 te zetten krijgt ook een rapport dat uit een momentopname wordt
     HERBOUWD dezelfde toerekening, zonder dat oude momentopnames opnieuw
     opgehaald hoeven te worden. */
  feiten.toerekening = bepaalToerekening({
    pand: feiten.pand, verblijfsobject: feiten.verblijfsobject, adres: feiten.adres,
    vastgoedtype: type, rol: feiten._aanvraag?.rol,
  });

  /* De context komt uit `bouwContext()` en wordt hier niet een tweede keer
     opgebouwd: dan zou de peildatum op één van de twee plekken kunnen
     ontbreken. */
  const ctx = bouwContext(feiten, { generatiedatum: datum });

  if (feiten._blokkade) {
    return {
      status: 'ONVOLDOENDE_DATA', waarom: feiten._blokkade,
      blokkade: blokkade(feiten._blokkade_soort, feiten._blokkade, feiten._blokkade_vraagt),
      vastgoedtype: type || null, modules: [], dataversie: dataversie(feiten),
      generatiedatum: datum,
    };
  }

  const modules = [];
  for (const m of MODULES) {
    if (uit.includes(m.sleutel)) {
      modules.push({ naam: m.sleutel, sleutel: m.sleutel, status: MODULESTATUS.GEWEIGERD, blokken: [], bronnen: [], waarom: 'uitgeschakeld in deze aanvraag', kern: m.kern !== false });
      continue;
    }
    if ((m.nietBij || []).includes(type)) continue;
    if ((m.nietBijEntiteit || []).includes(ctx.entiteit)) continue;
    if (m.alleenBijEntiteit && !m.alleenBijEntiteit.includes(ctx.entiteit)) continue;
    /* ══ `alleenBij` — DE VIERDE FILTER, EN HIJ ONTBRAK OM ÉÉN REDEN ═════════
       GEMETEN OP 8 DECEMBER 2026: `--type gebied --gemeente Arnhem` en
       `--type bedrijventerrein --gemeente Arnhem` gaven een IDENTIEKE
       modulelijst — samenvatting, locatieprofiel, gebied, kansen, subsidies,
       infrastructuur, wetgeving, initiatieven, netbeheerder, praktijkcases,
       vervolgstappen. Elf namen, twee keer hetzelfde document met een andere
       omslag.

       DE OORZAAK ZAT HIER EN NIET IN DE MODULES. `VASTGOEDTYPEN` in
       contracten.mjs geeft `gebied` en `bedrijventerrein` beide
       `entiteit: 'gebied'`, en deze lus filterde uitsluitend op ENTITEIT. Er
       was een `nietBij` per TYPE (en die wordt door nul modules gebruikt),
       maar geen `alleenBij`: een module die ALLEEN bij één vastgoedtype hoort,
       was niet uit te drukken. Daarmee was de vlag
       `bedrijventerreinrapportage` in data/seo/vlaggen.json terecht UIT op
       G5_BELOFTE — "een rapportage die zich bedrijventerreinrapportage noemt
       maar een gebiedsrapportage met een andere omslag is, belooft een
       afbakening die er niet is".

       `alleenBij` is de symmetrische tegenhanger van `alleenBijEntiteit` die
       er al stond. Hij voegt geen nieuw begrip toe: het vastgoedtype staat al
       in `type` en wordt al door `nietBij` gelezen. §3 van de dertiende
       opdracht vraagt het type bedrijventerrein werkelijk onderscheidend te
       maken, en zonder deze regel kan geen enkele module dat zijn. */
    if (m.alleenBij && !m.alleenBij.includes(type)) continue;
    /* De KERNVLAG reist mee met de module. De renderer moet hem kunnen lezen
       zonder de modulelijst te kennen, en het rapportobject gaat straks naar
       het CRM — daar is dezelfde scheiding bruikbaar. */
    /* `na` IS EEN NABEWERKING OP DE UITKOMST, en de engine kent hem generiek.
       Hij bestaat omdat een WIKKEL om `fn` de brongraaf breekt: die leidt het
       bestand van een module af uit `fn.name` en de importregels van
       modules.mjs, en een wikkel staat in geen importregel. Gemeten gevolg van
       de eerste versie, met scripts/sync/test/graaf.test.mjs: "de kansenmodule
       leest 0 feiten". Zie de toelichting bij `metKansenmatrix()` in
       modules.mjs; de domeinkennis staat dáár en niet hier. */
    const rauw = m.fn(feiten, ctx);
    modules.push({ ...(m.na ? m.na(rauw, ctx) : rauw), kern: m.kern !== false });
  }

  /* De minimumset. Een uitgeschakelde of lege minimummodule maakt het rapport
     ONVOLDOENDE_DATA — niet een rapport met een gat erin. */
  const ontbreekt = MODULES
    .filter((m) => m.minimumset)
    .map((m) => modules.find((x) => x.sleutel === m.sleutel))
    .filter((x) => !x || x.status !== MODULESTATUS.GEREED);

  if (ontbreekt.length) {
    const waarom = 'de minimumset is niet compleet: '
      + ontbreekt.map((x) => `${x.sleutel} is ${x.status.toLowerCase()}`).join(' en ');
    return {
      status: 'ONVOLDOENDE_DATA',
      waarom,
      blokkade: blokkade(BLOKKADESOORT.MINIMUMSET_INCOMPLEET, waarom),
      vastgoedtype: type, modules, dataversie: dataversie(feiten),
      generatiedatum: datum,
    };
  }

  const bronnen = [...new Set(modules.flatMap((m) => m.bronnen))];
  return {
    status: 'GEREED',
    vastgoedtype: type,
    typelabel: VASTGOEDTYPEN[type].label,
    titel: titelVoor(feiten, type),
    ondertitel: ondertitelVoor(feiten, type),
    /* Alleen de drie velden die het rapport toont. Het volledige
       gemeenteobject draagt ook slug, aliassen en centroïde uit het
       Locatieserver-register — plumbing van de engine, geen inhoud van een
       klantdocument, en het gaat straks als JSON naar het CRM. */
    gemeente: {
      gemeentecode: feiten.gemeente.gemeentecode,
      naam: feiten.gemeente.naam,
      provincie: feiten.gemeente.provincie,
    },
    /* Het rapportOBJECT draagt dezelfde grens als het document: geen
       Locatieserver-velden. De architectuurregel was alleen in de renderer
       gehandhaafd, waardoor `weergavenaam` en `coordinaat` wél in het JSON
       naast de PDF stonden — en dat JSON gaat straks naar het CRM. */
    adres: feiten.verblijfsobject?.status === B.STATUS.GEMETEN
      ? {
        adresregel: feiten.verblijfsobject.waarde.adresregel,
        postcode: feiten.verblijfsobject.waarde.postcode,
        woonplaats: feiten.verblijfsobject.waarde.woonplaats,
        vbo_id: feiten.verblijfsobject.waarde.identificatie,
        /* HUISNUMMER EN TOEVOEGING KOMEN ER PER 7 DECEMBER BIJ, en blijven
           binnen dezelfde grens: ook zij komen uit bag:verblijfsobject en niet
           uit de Locatieserver. Zij staan hier omdat de CRM-leadroute ze als
           planbaar adresveld bewaart; zonder huisnummer leest de notitie van
           de opvolger als 'Adres: 6812AR' en kan de planner geen afspraak op
           een pand zetten. Zie `huisnummerUitBag()` in bronnen.mjs. */
        huisnummer: feiten.verblijfsobject.waarde.huisnummer ?? null,
        toevoeging: feiten.verblijfsobject.waarde.toevoeging ?? null,
      }
      : null,
    pand_id: feiten.verblijfsobject?.waarde?.pand_id || null,
    matchkwaliteit: feiten.adres?.matchkwaliteit || null,
    modules,
    bronnen,
    geweigerd: feiten._geweigerd || [],
    dataversie: dataversie(feiten),
    generatiedatum: generatiedatum || feiten._generatiedatum || new Date().toISOString().slice(0, 10),
    synthetisch: Boolean(feiten._aanvraag.synthetisch),
  };
}

/* De naam van het gebied waarover deze rapportage gaat. Bij een gemeente is
   dat de gemeente; bij een wijk, buurt of woonplaats de naam die de BRON gaf.
   Hem uit de code afleiden zou een naam verzinnen, en zonder naam van de bron
   blijft de IDENTIFICATIE staan — die is wél gemeten.

   `o.code` EN NIET `o.statcode`, en dat is geen nettigheid: een woonplaats
   heeft geen statcode, en met `o.statcode` stond er bij een naamloze
   woonplaats "Energie-inzicht null" in de <h1> en de <title>. Voor gemeente,
   wijk en buurt dragen beide velden dezelfde waarde. `o.code` kan bij een
   oudere momentopname ontbreken; dan valt hij terug op `statcode`, want een
   herbouw uit een bestand van gisteren mag niet stil een lege kop krijgen. */
function gebiedsnaam(feiten) {
  const o = feiten.gebiedsonderwerp;
  if (!o || o.soort === 'gemeente') return feiten.gemeente?.naam || null;
  return feiten.gebiedsgrens?.waarde?.naam || o.code || o.statcode;
}

function titelVoor(feiten, type) {
  if (type === 'gebied') return `Energie-inzicht ${gebiedsnaam(feiten) || feiten.gemeente.naam}`;
  /* De titel komt uit de BAG, dan uit wat de aanvrager zelf opgaf, en anders
     uit de gemeente. NOOIT uit de `weergavenaam` van de Locatieserver — die
     terugval stond er wel, en dan belandt een veld van een bron zonder
     licentie in de <h1> en de <title> van het document. */
  const v = feiten.verblijfsobject?.waarde;
  if (v?.adresregel) {
    const links = String(v.adresregel).split(',')[0].trim();
    if (links) return links;
  }
  const inv = feiten._aanvraag || {};
  const ingetypt = [inv.straat, inv.huisnummer].filter(Boolean).join(' ').trim();
  if (ingetypt) return ingetypt;
  return `Energie-inzicht ${feiten.gemeente.naam}`;
}

function ondertitelVoor(feiten, type) {
  const g = feiten.gemeente;
  const L = VASTGOEDTYPEN[type].label;
  if (type === 'gebied') {
    /* BIJ EEN WIJK OF BUURT MAG HIER NIET 'gemeente X' STAAN. Dan belooft de
       ondertitel een rapportage over de hele gemeente terwijl de grens, de
       pandtelling en de kerncijfers over één wijk gaan. De gemeente blijft
       erbij staan — zij is de context en de sleutel van de netbeheerder — maar
       het ONDERWERP staat vooraan. */
    const o = feiten.gebiedsonderwerp;
    if (o && o.soort !== 'gemeente') {
      return `Gebiedsrapportage · ${o.soort} ${gebiedsnaam(feiten)}, gemeente ${g.naam}, `
        + `provincie ${g.provincie}`;
    }
    return `Gebiedsrapportage · gemeente ${g.naam}, provincie ${g.provincie}`;
  }
  /* Postcode en woonplaats uit de BAG, niet uit de Locatieserver. */
  const v = feiten.verblijfsobject?.waarde;
  return `${L} · ${v?.postcode ? `${v.postcode} ` : ''}${v?.woonplaats || g.naam}`;
}

/**
 * Een momentopname wegschrijven, en NOOIT een andere stil overschrijven.
 *
 * HET DEFECT DAT HIER ZAT. De naam van het bestand is het rapportnummer, en
 * `writeFileSync()` stond er zonder één controle. Lag er al een momentopname
 * onder dat nummer met ANDERE inhoud, dan verdween zij — geen fout, geen
 * waarschuwing. GEMETEN: een eerste momentopname van 54.088 bytes was na de
 * tweede ronde weg, en `uitMomentopname()` gaf voor het overgebleven bestand
 * hetzelfde rapportnummer terug.
 *
 * DIT IS EEN TWEEDE GRENDEL NAAST DE DEKKENDE DATAVERSIE en geen vervanging
 * ervan: met een dekkende hash is een botsing ONWAARSCHIJNLIJKER en niet
 * onmogelijk, en het geval dat nu stil gegevens wiste — een vernieuwde bron
 * onder hetzelfde nummer — is precies het geval dat niet mag bestaan.
 *
 * DRIE UITKOMSTEN, en het verschil tussen de tweede en de derde is het punt:
 *   · er ligt niets         → schrijven;
 *   · er ligt HETZELFDE     → niets doen en het bestaande bestand laten staan.
 *                             Dezelfde uitgifte twee keer is geen fout;
 *   · er ligt iets ANDERS   → hard falen, met het pad en beide inhoudshashes.
 *
 * Deze functie staat APART van `maakRapport()` zodat zij toetsbaar is zonder
 * een volledige rapportage, en `bewaarMomentopname()` roept haar aan — één
 * implementatie, niet twee.
 */
export function schrijfMomentopname({
  map, dataversie: nummer, feiten, aanvraag, gemeten = null, generatiedatum,
}) {
  mkdirSync(map, { recursive: true });
  const pad = join(map, `${nummer}.json`);
  const inhoud = JSON.stringify({
    feiten: { ...feiten, _generatiedatum: generatiedatum },
    aanvraag, gemeten: gemeten || null, generatiedatum,
  }, null, 2);

  if (existsSync(pad)) {
    const bestaand = readFileSync(pad, 'utf8');
    if (bestaand === inhoud) return pad;
    throw new Error(
      `de momentopname ${pad} bestaat al met ANDERE inhoud `
      + `(bestaand ${hash(bestaand).slice(0, 16)}, nieuw ${hash(inhoud).slice(0, 16)}). `
      + 'Twee verschillende documenten onder één rapportnummer: het ene zou het andere '
      + 'overschrijven, en dan is het rapport dat bij dat nummer hoort niet meer te herbouwen. '
      + 'Moet de oude momentopname werkelijk vervangen worden, verplaats of verwijder haar dan '
      + 'eerst zelf.',
    );
  }
  writeFileSync(pad, inhoud);
  return pad;
}

/* --------------------------------------------------------------- de volle gang */
export async function maakRapport(aanvraag, opties = {}) {
  const bronnen = lokaleBronnen();
  const feiten = await verzamelFeiten(aanvraag, bronnen);
  const rapport = stelSamen(feiten, opties);
  return {
    rapport, feiten,
    /* De momentopname wordt pas weggeschreven NADAT de hoogtes gemeten zijn;
       de aanroeper doet dat met `bewaarMomentopname()`. */
    bewaarMomentopname(gemeten) {
      if (!opties.momentopnameMap) return null;
      /* Het schrijven ZELF staat in `schrijfMomentopname()`, met de grendel
         tegen een stille overschrijving erin. Hier staat geen tweede
         implementatie: dan zou de grendel ontbreken op precies de route die
         de CLI gebruikt. */
      return schrijfMomentopname({
        map: opties.momentopnameMap,
        dataversie: rapport.dataversie,
        feiten,
        aanvraag,
        gemeten,
        generatiedatum: rapport.generatiedatum,
      });
    },
  };
}

/**
 * A1.4 — een historisch rapport herbouwen uit zijn momentopname, zonder netwerk.
 *
 * De momentopname draagt ook de door de browser GEMETEN sectiehoogtes. Zonder
 * die zou de herbouw terugvallen op de schatting, en dan hangt het van de
 * toevallige overeenkomst tussen schatting en meting af of het document
 * byte-identiek wordt. Reproduceerbaarheid mag niet van toeval afhangen.
 */
export function uitMomentopname(pad, opties = {}) {
  let ruw;
  try {
    ruw = readFileSync(pad, 'utf8');
  } catch (e) {
    throw new Error(`de momentopname ${pad} is niet te lezen: ${e.code || e.message}`);
  }
  let inhoud;
  try {
    inhoud = JSON.parse(ruw);
  } catch {
    throw new Error(`de momentopname ${pad} is geen geldige JSON`);
  }
  const { feiten, gemeten, generatiedatum } = inhoud || {};
  if (!feiten || !feiten._aanvraag) {
    throw new Error(`de momentopname ${pad} draagt geen feiten; dit is geen momentopname van deze engine`);
  }
  /* De generatiedatum komt UIT de momentopname en niet uit de klok. Anders
     levert dezelfde dataversie morgen een ander document op, en dat is precies
     wat het rapport zelf belooft dat niet gebeurt. */
  return {
    rapport: stelSamen(feiten, { ...opties, generatiedatum: generatiedatum || feiten._generatiedatum }),
    gemeten: gemeten || null,
  };
}

export { existsSync };
