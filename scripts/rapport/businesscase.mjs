/* ============================================================================
   NIVEAU 3 — DE TECHNISCHE EN FINANCIËLE BUSINESSCASE
   ----------------------------------------------------------------------------
   §8 niveau 3 van de Final Completion-opdracht. Twintig onderwerpen, van
   PV-dimensionering tot gevoeligheidsanalyse, en één regel die alles bindt:

     "Gebruik uitsluitend goedgekeurde financiële parameters. Waar
      prijsconfiguratie ontbreekt, ondersteun berekeningen met expliciet
      ingevoerde projectprijzen of gemarkeerde testconfiguraties. Gebruik
      testprijzen nooit als publieke commerciële prijzen."

   ───────────────── WAT DEZE MODULE NIET DOET, EN DAT IS HET MEESTE ──────────
   Zij rekent GEEN GELD uit. Dat doet `financieel.mjs` al, met 1.277 regels
   prijsregister, goedkeuringsstatus per prijsversie, synthetische markering en
   een lekpoort F1–F6 die op 550 zones is gemeten. §7 van de opdracht is
   daarover expliciet: "Bouw geen parallelle componenten voor bestaande
   functionaliteit."

   Deze module doet het stuk dat ontbrak: van de GEGEVENS van niveau 2 naar de
   INVOER die `bereken()` verwacht. Dat is de technische dimensionering, en die
   bestond nergens — `bereken()` krijgt `{pv: {kwp, kwh_per_jaar}, batterij:
   {kwh}, laden: {...}, ems, verbruik: {eigengebruiksdeel}}` aangereikt, en wie
   dat moest uitrekenen was niet vastgelegd.

   ───────────────── DRIE REGELS VAN DE DIMENSIONERING ────────────────────────
   1. ELKE DIMENSIE NOEMT ZIJN GROND. Een kWp komt uit een dakoppervlak met een
      bezettingsfactor, of uit een door de klant opgegeven bestaand vermogen,
      of hij komt er niet. In de uitkomst staat welke van die drie het was.
      Een getal zonder grond is in dit document het duurste wat er is.

   2. EEN AANNAME IS EEN AANNAME. `AANNAMES` hieronder staat op één plek, met
      per waarde waar zij op rust. Zij zijn NIET gemeten aan dit object; zij
      zijn gangbare ontwerpwaarden, en dat staat erbij. Een lezer die een
      terugverdientijd ziet, hoort te kunnen zien welke aanname hem beweegt.

   3. GEEN DIMENSIE ZONDER GEGEVEN. Zonder kwartierdata is er geen piek, dus
      geen peak shaving en geen batterijdimensionering op vermogen. Dan staat
      er niet een schatting maar een WEIGERING met het gegeven dat ontbreekt —
      precies de brug terug naar niveau 2.

   ───────────────── DE SCENARIO'S EN DE GEVOELIGHEID ─────────────────────────
   §8 vraagt scenariovergelijkingen en gevoeligheidsanalyses. Beide zijn hier
   een HERHALING van dezelfde berekening met één verschoven ingang, en nooit
   een tweede rekenmodel. Dat is met opzet: twee modellen die hetzelfde zouden
   moeten uitrekenen, lopen uiteen zonder dat iemand het ziet.
   ========================================================================== */
import { bereken, vandaag } from './financieel.mjs';
import { HERKOMSTKLASSE, PRIJSSTATUS } from './contracten.mjs';
import { stand as niveaustand, NIVEAU, ALLE_GEGEVENS, ONTSLUIT } from './niveaus.mjs';
import { collectieveRekeninvoer } from './collectief.mjs';
/* HET FINANCIËLE OORDEEL KOMT UIT DE AS WAAR HET HOORT en wordt hier niet
   nagebouwd. `kansen/matrix.mjs` bezit de as `FINANCIEEL`; deze module bezit de
   getallen. Een tweede oordeelsfunctie hier zou binnen één wijziging uiteen
   lopen met de as die het rapport afdrukt. */
import { financieelOordeel } from './kansen/matrix.mjs';
/* DE PV-DIMENSIONERING REKENT NIET MEER ZELF. Zij had een eigen
   `bruikbaarDeel` en `kwpPerM2`, las het dakoppervlak uit de GEDRUKTE TEKST
   van blad 4 terug en rekende daar opnieuw mee. Gevolg, gemeten: de offerte
   prijsde Kerkstraat 1 Cuijk op 13,9 kWp waar blad 4 van hetzelfde rapport
   7,5 kWp afdrukte. Wie uit tekst herrekent, erft geen enkele grens van de
   bron: niet de halvering van het schuine deel, niet de afwaardering van het
   tweede dakschild, en niet de weigering van de toerekening. */
import {
  rekenZonOpTotaal, weergave, vermogenUit,
  AANNAMES as ZONAANNAMES, BEREKENINGSVERSIE, ZONSTATUS,
} from './zon/index.mjs';

/* ============================================================================
   DE AANNAMES
   ----------------------------------------------------------------------------
   Elke waarde met de grond waarop zij rust. Zij zijn GANGBARE ONTWERPWAARDEN
   en geen meting aan dit object; dat onderscheid reist mee in de uitkomst.

   DE ZONAANNAMES STAAN HIER NIET MEER. `bruikbaarDeel` en `kwpPerM2` stonden
   hier met de toelichting "gelijk aan de aanname van de managementsamenvatting"
   — waar, maar het was een DERDE exemplaar van dezelfde twee getallen, en de
   twee andere exemplaren hadden er nog twee rekenstappen bij die hier
   ontbraken. Zij komen nu uit `zon/kern.mjs` en worden hieronder als
   `ZONAANNAMES` aangehaald, zodat een lezer van deze aannamelijst ze nog
   steeds met hun grond kan zien.
   ========================================================================== */
export const AANNAMES = Object.freeze({
  eigengebruikZonderData: {
    waarde: 0.35,
    waarom: 'een gangbaar eigengebruiksdeel voor een bedrijfspand zonder opslag en zonder sturing. '
      + 'MET kwartierdata wordt dit gerekend in plaats van aangenomen',
  },
  batterijUrenPiek: {
    waarde: 2,
    waarom: 'twee uur op het afgetopte vermogen is de gangbare ontwerpkeuze voor peak shaving; '
      + 'met kwartierdata is de werkelijke piekduur te meten',
  },
  afbouwPiekDeel: {
    waarde: 0.20,
    waarom: 'hoeveel van de gemeten piek met opslag en sturing is af te toppen zonder het proces te raken',
  },
  levensduurJaar: {
    waarde: 15,
    waarom: 'de gangbare beschouwingsperiode voor een zonnestroominstallatie; de netto contante waarde rekent hiermee',
  },
  disconteringsvoet: {
    waarde: 0.06,
    waarom: 'een gangbare disconteringsvoet voor vastgoedgebonden investeringen; '
      + 'de gevoeligheidsanalyse varieert hem',
  },
});

/* ============================================================================
   DE RENDEMENTSPARAMETERS ZIJN CONFIGUREERBAAR — MET EEN NAAM EROP
   ----------------------------------------------------------------------------
   §55 van de opdracht: "Maak alle relevante financiële parameters
   configureerbaar", met Rendementsparameters er uitdrukkelijk bij.

   GEMETEN AANLEIDING. `AANNAMES.levensduurJaar` (15 jaar) en
   `AANNAMES.disconteringsvoet` (0,06) stonden als bevroren constanten in deze
   module, en de netto contante waarde beweegt volledig op die twee. Een
   accountmanager die met twintig jaar en 8 % wilde rekenen, moest de code
   wijzigen — en dan rekent elk ander project ook anders.

   WAAROM EEN AFWIJKING EEN NAAM MOET DRAGEN. §8 eist "uitsluitend goedgekeurde
   financiële parameters". Een vrij in te stellen disconteringsvoet zonder
   vastlegging is precies het tegenovergestelde: dan is van een uitgegeven
   businesscase niet na te gaan wie de uitkomst gunstiger heeft gezet. Daarom
   is `door` verplicht zodra er één waarde afwijkt, reist de naam mee in de
   grond van de parameter, en staat in de uitkomst WELKE waarden zijn
   verschoven. Dat is dezelfde grens die `projectregister()` op een prijs legt.

   GEEN WAARDE BUITEN ZIJN GRENS. Een disconteringsvoet van 0 maakt de
   annuïteitenfactor oneindig (deling door nul) en een levensduur van 400 jaar
   maakt elke investering rendabel. De grenzen staan hieronder met hun reden.
   ========================================================================== */
export const PARAMETERGRENZEN = Object.freeze({
  eigengebruikZonderData: Object.freeze({
    min: 0.01, max: 1, eenheid: 'deel van de opwek',
    waarom: 'een deel buiten 0–1 is geen deel',
  }),
  batterijUrenPiek: Object.freeze({
    min: 0.25, max: 12, eenheid: 'uur',
    waarom: 'minder dan een kwartier aftoppen is geen peak shaving, meer dan twaalf uur is een eilandbedrijf',
  }),
  afbouwPiekDeel: Object.freeze({
    min: 0.01, max: 0.9, eenheid: 'deel van de piek',
    waarom: 'meer dan 90 % van de piek aftoppen raakt het proces, en dat is geen rekenkeuze',
  }),
  levensduurJaar: Object.freeze({
    min: 1, max: 40, eenheid: 'jaar',
    waarom: 'een beschouwingsperiode langer dan veertig jaar maakt elke investering rendabel '
      + 'zonder dat er iets aan de installatie verandert',
  }),
  disconteringsvoet: Object.freeze({
    min: 0.005, max: 0.5, eenheid: 'deel per jaar',
    waarom: 'bij nul deelt de annuïteitenfactor door nul; boven 50 % is de contante waarde nagenoeg nul',
  }),
});

/**
 * De parameters waarmee deze businesscase rekent.
 *
 * Zonder opgaaf: `AANNAMES`, ongewijzigd. Met opgaaf: dezelfde vorm, met per
 * verschoven waarde de naam van wie hem heeft vastgesteld in de grond.
 */
export function rendementsparameters({ waarden = null, door = null, op = null } = {}) {
  const sleutels = waarden && typeof waarden === 'object' && !Array.isArray(waarden)
    ? Object.keys(waarden) : [];
  if (!waarden || Array.isArray(waarden) || typeof waarden !== 'object' || !sleutels.length) {
    return { ok: true, parameters: AANNAMES, vastgesteld_door: null, gewijzigd: [] };
  }
  if (!door || String(door).trim().length < 2) {
    return {
      ok: false,
      waarom: 'een afwijkende rendementsparameter hoort een naam te dragen: wie heeft hem '
        + 'vastgesteld? `door` is verplicht, net als bij een projectprijs',
    };
  }

  const fouten = [];
  const gewijzigd = [];
  const uit = {};
  for (const [sleutel, basis] of Object.entries(AANNAMES)) uit[sleutel] = basis;

  for (const sleutel of sleutels) {
    const grens = PARAMETERGRENZEN[sleutel];
    if (!grens) {
      /* EEN ONBEKENDE SLEUTEL IS EEN FOUT EN GEEN STILTE. Een genegeerde
         parameter leest als een afdwinging en is er geen: wie `rentevoet`
         meegeeft waar `disconteringsvoet` staat, hoort dat te horen in plaats
         van met de standaardwaarde verder te rekenen. */
      fouten.push(`'${sleutel}' is geen rendementsparameter; bekend zijn ${Object.keys(PARAMETERGRENZEN).join(', ')}`);
      continue;
    }
    const n = Number(waarden[sleutel]);
    if (!Number.isFinite(n)) {
      fouten.push(`'${sleutel}': '${waarden[sleutel]}' is geen getal`);
      continue;
    }
    if (n < grens.min || n > grens.max) {
      fouten.push(`'${sleutel}': ${n} valt buiten ${grens.min}–${grens.max} ${grens.eenheid} — ${grens.waarom}`);
      continue;
    }
    if (n === AANNAMES[sleutel].waarde) continue;
    uit[sleutel] = {
      waarde: n,
      waarom: `vastgesteld op ${n} ${grens.eenheid} door ${String(door).trim()}`
        + `${op ? ` op ${op}` : ''}, in plaats van de ontwerpwaarde ${AANNAMES[sleutel].waarde}`,
      vastgesteld_door: String(door).trim(),
      ontwerpwaarde: AANNAMES[sleutel].waarde,
    };
    gewijzigd.push(sleutel);
  }

  if (fouten.length) return { ok: false, waarom: fouten.join(' | '), fouten };
  return {
    ok: true,
    parameters: Object.freeze(uit),
    vastgesteld_door: gewijzigd.length ? String(door).trim() : null,
    gewijzigd,
  };
}

/* ============================================================================
   DE SCENARIO'S EN DE GEVOELIGHEIDSASSEN ZIJN CONFIGURATIE
   ----------------------------------------------------------------------------
   §55 noemt Scenario's en Gevoeligheidsanalyses in dezelfde lijst van
   configureerbare parameters. Zij stonden hier als drie vaste scenario's en
   twee vaste assen met in totaal zeven punten, alle zeven als literal in de
   code. Een gebruiker kon geen scenario toevoegen en geen as verschuiven
   zonder een codewijziging.

   WAT EEN SCENARIO IS, EN WAT HET NIET MAG ZIJN. Een scenario is DEZELFDE
   berekening met één verschoven ingang — nooit een tweede rekenmodel. Daarom
   is een scenario hier een BESCHRIJVING met een vast aantal toegestane assen,
   en geen functie uit een verzoek: een meegegeven functie zou willekeurige
   code in de rekenkern zijn.

   DE STANDAARD BLIJFT WAT HIJ WAS. Deze drie en deze zeven punten zijn de
   waarden waarmee de keten tot nu toe rekende; zonder opgaaf verandert er
   niets aan een uitkomst.
   ========================================================================== */
export const SCENARIO_ASSEN = Object.freeze({
  pv_deel: Object.freeze({ min: 0.05, max: 2, waarom: 'een deel van het gedimensioneerde zonvermogen' }),
  batterij: Object.freeze({ waarden: [true, false], waarom: 'met of zonder de gedimensioneerde batterij' }),
  ems: Object.freeze({ waarden: [true, false], waarom: 'met of zonder energiemanagementsysteem' }),
  eigengebruiksdeel: Object.freeze({ min: 0.01, max: 1, waarom: 'het deel van de opwek dat zelf wordt gebruikt' }),
});

/* ============================================================================
   WELKE SCENARIO-AS WELKE OPLOSSING ISOLEERT
   ----------------------------------------------------------------------------
   De kaart tussen `SCENARIO_ASSEN` hierboven en de oplossingssleutels van
   `ONTSLUIT`. Zij staat hier op ÉÉN plaats, zodat een as die bijkomt niet aan
   twee kanten hoeft te worden bijgeschreven.

   `pv_deel` en `eigengebruiksdeel` staan er NIET in, en dat is de hele reden
   dat dit een kaart is en geen afleiding uit de naam: die twee VERSCHUIVEN een
   ingang en zetten geen oplossing uit. Het verschil met een half dak is de
   helft van de zon, en dat is geen oordeel over zon.
   ========================================================================== */
export const OPLOSSING_PER_SCENARIOAS = Object.freeze({
  batterij: ONTSLUIT.BATTERIJ,
  ems: ONTSLUIT.EMS,
});

export const SCENARIOS_STANDAARD = Object.freeze([
  Object.freeze({ naam: 'zonder batterij', batterij: false }),
  Object.freeze({ naam: 'half dak', pv_deel: 0.5 }),
  Object.freeze({ naam: 'met EMS', ems: true }),
]);

export const GEVOELIGHEID_STANDAARD = Object.freeze({
  eigengebruiksdeel: Object.freeze([0.2, 0.35, 0.5, 0.7]),
  disconteringsvoet: Object.freeze([0.03, 0.06, 0.09]),
});

/** Keurt een scenariolijst en levert hem terug, of weigert met de reden. */
export function keurScenarios(lijst) {
  if (lijst === null || lijst === undefined) return { ok: true, scenarios: SCENARIOS_STANDAARD };
  if (!Array.isArray(lijst)) return { ok: false, waarom: 'scenarios hoort een lijst te zijn' };
  if (!lijst.length) {
    /* EEN LEGE LIJST IS EEN KEUZE EN GEEN ONTBREKENDE OPGAAF. Wie uitdrukkelijk
       geen scenario wil, krijgt er geen — en dat is iets anders dan niets
       opgeven, want dan komt de standaard. */
    return { ok: true, scenarios: [] };
  }
  const fouten = [];
  for (const [i, s] of lijst.entries()) {
    if (!s || typeof s !== 'object' || Array.isArray(s)) { fouten.push(`scenario ${i + 1} is geen beschrijving`); continue; }
    if (!s.naam || String(s.naam).trim().length < 2) { fouten.push(`scenario ${i + 1} draagt geen naam`); continue; }
    const assen = Object.keys(s).filter((k) => k !== 'naam');
    if (!assen.length) { fouten.push(`scenario '${s.naam}' verschuift niets en is dus geen scenario`); continue; }
    for (const as of assen) {
      const regel = SCENARIO_ASSEN[as];
      if (!regel) {
        fouten.push(`scenario '${s.naam}': '${as}' is geen scenario-as; bekend zijn ${Object.keys(SCENARIO_ASSEN).join(', ')}`);
        continue;
      }
      if (regel.waarden) {
        if (!regel.waarden.includes(s[as])) fouten.push(`scenario '${s.naam}': '${as}' neemt ${regel.waarden.join(' of ')}`);
        continue;
      }
      const n = Number(s[as]);
      if (!Number.isFinite(n) || n < regel.min || n > regel.max) {
        fouten.push(`scenario '${s.naam}': '${as}' = '${s[as]}' valt buiten ${regel.min}–${regel.max}`);
      }
    }
  }
  if (fouten.length) return { ok: false, waarom: fouten.join(' | '), fouten };
  return { ok: true, scenarios: lijst };
}

/** Van een scenariobeschrijving naar de verschoven invoer van de rekenkern. */
export function scenarioinvoer(invoer, beschrijving) {
  const i = JSON.parse(JSON.stringify(invoer));
  if (Object.hasOwn(beschrijving, 'batterij') && beschrijving.batterij === false) delete i.batterij;
  if (Object.hasOwn(beschrijving, 'ems')) i.ems = beschrijving.ems === true;
  if (Object.hasOwn(beschrijving, 'pv_deel') && i.pv) {
    const deel = Number(beschrijving.pv_deel);
    i.pv = {
      ...i.pv,
      kwp: Number((i.pv.kwp * deel).toFixed(1)),
      ...(i.pv.kwh_per_jaar ? { kwh_per_jaar: Math.round(i.pv.kwh_per_jaar * deel) } : {}),
    };
  }
  if (Object.hasOwn(beschrijving, 'eigengebruiksdeel')) {
    i.verbruik = { ...(i.verbruik || {}), eigengebruiksdeel: Number(beschrijving.eigengebruiksdeel) };
  }
  return i;
}

/** Keurt de gevoeligheidsassen. Een onbekende as is een fout, geen stilte. */
export function keurGevoeligheid(assen) {
  if (assen === null || assen === undefined) return { ok: true, assen: GEVOELIGHEID_STANDAARD };
  if (typeof assen !== 'object' || Array.isArray(assen)) return { ok: false, waarom: 'gevoeligheid hoort een verzameling assen te zijn' };
  const fouten = [];
  for (const [as, punten] of Object.entries(assen)) {
    if (!Object.hasOwn(GEVOELIGHEID_STANDAARD, as)) {
      fouten.push(`'${as}' is geen gevoeligheidsas; bekend zijn ${Object.keys(GEVOELIGHEID_STANDAARD).join(', ')}`);
      continue;
    }
    if (!Array.isArray(punten) || !punten.length) { fouten.push(`as '${as}' draagt geen punten`); continue; }
    const grens = as === 'disconteringsvoet' ? PARAMETERGRENZEN.disconteringsvoet : PARAMETERGRENZEN.eigengebruikZonderData;
    for (const p of punten) {
      const n = Number(p);
      if (!Number.isFinite(n) || n < grens.min || n > grens.max) {
        fouten.push(`as '${as}': '${p}' valt buiten ${grens.min}–${grens.max}`);
      }
    }
  }
  if (fouten.length) return { ok: false, waarom: fouten.join(' | '), fouten };
  return { ok: true, assen: { ...GEVOELIGHEID_STANDAARD, ...assen } };
}

/* ============================================================================
   DE DIMENSIONERING
   ----------------------------------------------------------------------------
   Per oplossing: een maat, de grond waarop zij rust, en wat er ontbreekt
   wanneer zij niet te bepalen is.
   ========================================================================== */

const getal = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);

/* ============================================================================
   DE ZONUITKOMST UIT DE NIVEAU-1 RAPPORTAGE
   ----------------------------------------------------------------------------
   DRIE DINGEN DIE HIER EERDER MISGINGEN, en alle drie zijn gemeten.

   1. ZIJ LAS GEDRUKTE TEKST. `dakUit()` zocht met een regex op het LABEL
      'dakoppervlak' en parseerde de opgemaakte waarde terug naar een getal.
      Daarmee vond zij uitsluitend het TOTALE oppervlak — niet het door blad 4
      berekende vermogen, niet de bandbreedte en niet de oriëntatieafwaardering.

   2. EEN WEERGAVEKEUZE SCHAKELDE DE HELE KETEN UIT. De dakmodule drukt de
      regel 'Dakoppervlak totaal' niet af bij één dakdeel — een juiste keuze,
      want dan is 'totaal' een herhaling van de regel erboven. Gevolg: drie van
      de negen uitgeleverde voorbeelden weigerden met "geen leesbaar
      dakoppervlak" terwijl het dak 758,6 respectievelijk 234,2 m² was en beide
      bladen er een vermogen op afdrukten.

   3. DE WEIGERING VAN DE TOEREKENING REISDE NIET MEE. Die staat in de feiten en
      niet in de kenmerkregels; op een pand met vier woningen gaf dat 23,9 kWp
      en drie offerteregels onder een rapport dat de opbrengst uitdrukkelijk
      weigerde.

   Zij LEEST nu het machineleesbare veld `zon` van de dakmodule. Alleen als dat
   veld ontbreekt — een handmatig samengestelde rapportage, of een rapport van
   vóór deze berekeningsversie — valt zij terug op het oppervlak uit de tekst,
   en dan gaat dat oppervlak alsnog door DEZELFDE kern. Er wordt dus nergens
   meer met een eigen factor gerekend.
   ========================================================================== */
function zonUit(rapport, opbrengstPerKwp) {
  /* ==========================================================================
     DRIE SOORTEN RAPPORTAGE, DRIE ANTWOORDEN — G-45e6ee0e
     --------------------------------------------------------------------------
     EEN PAND heeft een dakmodule; die draagt het veld `zon` en daar komt het
     vermogen vandaan.

     EEN GEBIED heeft er geen, met opzet, en krijgt hieronder een WEIGERING met
     de juiste reden: de daken zijn die van derden en zijn nergens gemeten.

     EEN PORTEFEUILLE zat tot 6 december 2026 in die tweede categorie, en dat
     was fout. Het gat zegt het zelf: *"bij entiteit portefeuille draaien de
     gebouw- en dakmodule niet, dus er is geen dakoppervlak, geen
     PV-dimensionering en geen businesscase."* Maar een portefeuille HEEFT een
     dakoppervlak — de eigenaar heeft het zelf aangeleverd, per pand, in zijn
     objectlijst. Dat is precies het verschil met een gebied: daar is niets
     gemeten, hier heeft de aanvrager het opgegeven.

     WAT ER NIET IS GEBEURD: de dakmodule alsnog bij entiteit portefeuille laten
     draaien. Die module meet het dak van ÉÉN pand uit de 3DBAG, en een
     portefeuille heeft geen één pand. Haar uitsluiting in `modules.mjs` is dus
     juist en blijft staan; wat ontbrak was niet die module maar deze tak.

     DE PORTEFEUILLEMODULE DRAAGT HETZELFDE VELD `zon`, opgeteld met
     `somPotentieel()` — elk pand één keer, de panden zonder dakoppervlak apart,
     en met dezelfde rekenkern en dezelfde versie als de pandroute.
     ====================================================================== */
  const m = (rapport?.modules || []).find((x) => x.sleutel === 'dak')
    || (rapport?.modules || []).find((x) => x.sleutel === 'portefeuille' && x.zon);
  if (!m || m.status !== 'GEREED') {
    /* ========================================================================
       DE WEIGERING VAN EEN COLLECTIEF NOEMT DE JUISTE REDEN — FA §15
       ------------------------------------------------------------------------
       EEN GEBIEDSRAPPORTAGE HEEFT GEEN DAKMODULE, met opzet: `MODULES` sluit
       hem uit voor `entiteit: 'gebied'`. De melding "de dakmodule van uw eerste
       rapportage is niet gereed" leest dan als een STORING in een rapportage
       die niets mankeert — en een parkmanager gaat op zoek naar een module die
       er nooit hoorde te zijn.

       EN DE WEIGERING ZELF BLIJFT STAAN. §15 zegt dat een collectief niet van
       een irrelevante dakmodule mag AFHANGEN, niet dat er dan een dakoppervlak
       verzonnen mag worden. De daken op een bedrijventerrein zijn die van de
       DEELNEMERS; hun oppervlak staat per pand in de 3DBAG en niet in een
       gebiedsopgave. Een collectieve kWp-maat uit een gebiedstelling zou een
       bovengrens zijn die niemand heeft gemeten.
       ====================================================================== */
    const collectieveAanvraag = Boolean(
      (rapport?.modules || []).some((x) => x?.sleutel === 'gebied'),
    );
    return {
      ok: false,
      waarom: m?.zon?.waarom
        || (collectieveAanvraag
          ? 'deze rapportage gaat over een GEBIED en heeft daarom geen dakmodule — die hoort bij één '
            + 'pand. De daken binnen dit gebied zijn die van de afzonderlijke deelnemers; hun '
            + 'oppervlak staat per pand in de 3DBAG en is hier niet opgegeven. Een collectieve '
            + 'zonmaat uit een gebiedstelling zou een bovengrens zijn die niemand heeft gemeten. '
            + 'Voor collectieve opwek hoort per deelnemend pand een eigen dakmeting te worden gedaan.'
          : 'de dakmodule van uw eerste rapportage is niet gereed; zonder dakoppervlak is er geen bovengrens voor zonnestroom'),
      /* De ontbrekende post heet bij een collectief anders, en dat reist door
         tot in `nietOpgenomen()` van de offerte. */
      ontbreekt_collectief: collectieveAanvraag,
    };
  }

  if (m.zon) {
    if (m.zon.status !== ZONSTATUS.GEREED && m.zon.status !== ZONSTATUS.GEEN_OPBRENGST) {
      return { ok: false, waarom: m.zon.waarom, zon: m.zon };
    }
    return {
      ok: true,
      zon: m.zon,
      /* DE HERKOMST IN WOORDEN KOMT VAN DE LAAG DIE HEM KENT. Bij een pand is
         dat de rekenkern van de dakmodule; bij een portefeuille het bestand van
         de aanvrager, en dan zou "de rekenkern van uw eerste rapportage" een
         meting suggereren die er niet is. `waarom_vorm` is het veld waarin
         `rekenZonOpTotaal()` die herkomst meegeeft. */
      uit: m.zon.waarom_vorm || 'de rekenkern van uw eerste rapportage',
    };
  }

  /* DE TERUGVAL, en zij is uitdrukkelijk geen tweede berekening. Zonder
     machineleesbaar veld is alleen het totale oppervlak te vinden; de
     splitsing plat/schuin is dan onbekend en de kern markeert dat zelf als
     `ALLEEN_TOTAAL`. Wat hier NIET gebeurt, is zelf een bezettingsfactor of
     een moduledichtheid kiezen. */
  for (const b of m.blokken || []) {
    for (const r of b.regels || []) {
      if (/dakoppervlak/i.test(String(r.label || ''))) {
        const n = Number(String(r.waarde || '').replace(/[^0-9,.]/g, '').replace(/\./g, '').replace(',', '.'));
        if (Number.isFinite(n) && n > 0) {
          return {
            ok: true,
            zon: rekenZonOpTotaal({ totaal_m2: n, kwh_per_kwp_per_jaar: opbrengstPerKwp }),
            uit: `de dakmodule, regel '${r.label}' — deze rapportage draagt nog geen rekenkernveld, `
              + 'dus de verdeling tussen plat en schuin dakvlak is hier onbekend',
          };
        }
      }
    }
  }
  return {
    ok: false,
    waarom: 'de dakmodule draagt geen rekenkernveld en geen leesbaar dakoppervlak',
  };
}

/** PV-dimensionering: hoeveel kWp past er, en wat levert dat op. */
export function dimensioneerPv({ rapport, gegevens, opbrengstPerKwp = null }) {
  const dak = zonUit(rapport, opbrengstPerKwp);
  const bestaand = getal(gegevens.bestaande_zonnepanelen?.waarde);

  if (!dak.ok) {
    return {
      ok: false, oplossing: 'zon', waarom: dak.waarom,
      ontbreekt: [dak.ontbreekt_collectief
        ? 'een dakmeting per deelnemend pand; een gebiedsrapportage draagt geen dakoppervlak'
        : 'dakoppervlak uit niveau 1'],
      berekeningsversie: BEREKENINGSVERSIE,
    };
  }
  const zon = dak.zon;
  /* HET GETAL IS DE ONDERGRENS, hetzelfde getal dat op blad 1 en blad 4 staat.
     Een offerte op de bovengrens is een offerte op het gunstigste geval dat de
     bron toestaat, en dat is precies wat deze keten niet hoort te doen. */
  const kwpTotaal = weergave.kwpGetal(vermogenUit(zon));
  const kwpNieuw = bestaand === null
    ? kwpTotaal
    : Math.max(0, Number((kwpTotaal - bestaand).toFixed(1)));

  const uit = {
    ok: true, oplossing: 'zon',
    kwp_totaal: kwpTotaal,
    kwp_bestaand: bestaand,
    kwp_nieuw: kwpNieuw,
    kwp_bovengrens: weergave.kwpGetal(zon.kwp_boven),
    bandbreedte: zon.bandbreedte,
    /* DE VERSIE REIST MEE TOT IN DE OFFERTEREGEL. Zonder dit veld is van een
       uitgegeven offerte niet na te gaan onder welke rekenversie haar vermogen
       is bepaald; `grep` naar een versieveld gaf in de hele repository nul
       treffers. */
    berekeningsversie: zon.berekeningsversie,
    grond: [
      `${Math.round(zon.totaal_m2)} m² dakoppervlak uit ${dak.uit}`,
      `${Math.round(ZONAANNAMES.bruikbaarDeel.waarde * 100)} % bruikbaar — ${ZONAANNAMES.bruikbaarDeel.waarom}`,
      `${ZONAANNAMES.kwpPerM2.waarde} kWp/m² — ${ZONAANNAMES.kwpPerM2.waarom}`,
      `rekenversie ${zon.berekeningsversie}, dezelfde als op blad 1 en blad 4 van uw rapportage`,
    ],
    herkomst: HERKOMSTKLASSE.BEREKEND,
  };
  if (zon.bandbreedte) {
    uit.grond.push(
      `de ondergrens van de bandbreedte: ${ZONAANNAMES.oostWestFactor.waarom.split('.')[0]}. `
      + `De bovengrens is ${weergave.kwp(zon.kwp_boven)}`,
    );
  }
  if (bestaand !== null) {
    uit.grond.push(`${bestaand} kWp ligt er al, door u opgegeven`);
  } else {
    uit.voorbehoud = 'Hoeveel vermogen er al op dit dak ligt, staat in geen openbaar register. '
      + 'Deze maat gaat uit van een leeg dak; geef het bestaande vermogen op om hem te verfijnen.';
  }
  /* DE OPBRENGST PER kWp KOMT UIT DE KERN ALS DIE HAAR HEEFT. De meegegeven
     `opbrengstPerKwp` is zelf uit de gedrukte rekenstap geparseerd; zolang
     beide bestaan, gaat het veld voor. */
  const perKwp = zon.kwh_per_kwp_per_jaar ?? (opbrengstPerKwp || null);
  if (perKwp) {
    uit.kwh_per_jaar = Math.round(kwpNieuw * perKwp);
    uit.grond.push(`${perKwp} kWh per kWp per jaar uit het opbrengstmodel van uw eerste rapportage`);
  } else {
    uit.ontbreekt = ['jaaropbrengst per kWp uit niveau 1'];
  }
  return uit;
}

/**
 * De PIEK, en of hij gemeten of aangenomen is.
 *
 * DIT IS DE SCHEIDSLIJN VAN NIVEAU 3. Met kwartierdata is de piek een MEETBAAR
 * gegeven en zijn peak shaving en batterijdimensionering een berekening. Zonder
 * kwartierdata is er geen piek, en dan is de eerlijke uitkomst een weigering
 * met het ontbrekende gegeven erbij — niet een schatting die als berekening
 * leest.
 */
export function piek({ gegevens, analyse = null }) {
  const kd = gegevens.kwartierdata;
  const tv = getal(gegevens.transportvermogen_kw?.waarde);

  /* ==========================================================================
     DE DERDE GRONDSLAG — DE OPGEGEVEN GEZAMENLIJKE PIEK (FA §15)
     --------------------------------------------------------------------------
     EEN COLLECTIEF HEEFT ZIJN GELIJKTIJDIGE PIEK VAAK WÉL EN ZIJN
     KWARTIERBESTAND NIET. Hij staat in de portaal van de netbeheerder of in de
     maandfactuur van de collectieve aansluiting, en een parkmanager kan hem
     opgeven. Zonder deze tak leverde `gezamenlijke_piek_kw` niets op: dan reist
     het enige getal dat een energy hub kan leveren, de keten in en komt er
     nergens uit — en dan is niveau 3 bereikbaar maar leeg.

     DIT IS GEEN SCHATTING VAN ONS, en dat is precies waarom hij mag. De
     doctrine van deze functie verbiedt een piek die WIJ uit een jaarverbruik
     afleiden; een opgave van de aanvrager is zijn gegeven. Het verschil staat
     in de herkomst (DOOR_GEBRUIKER_VERSTREKT en niet AFGELEID), in
     `grondslag`, en in een voorbehoud dat zegt wat een kwartierbestand hier wél
     zou toevoegen: de GELIJKTIJDIGHEID over het jaar.

     EEN GEMETEN PIEK GAAT VOOR, en dat is een RANGORDE en niet een voorwaarde.
     De eerste versie van deze tak stond achter `if (!kd …)`, en toen viel zij
     om op precies het geval waarvoor zij bestaat: een collectief dat ZOWEL de
     gezamenlijke piek opgaf ALS een kwartierbestand aanleverde waarvan de
     verwerkingsstap nog niet had gedraaid, kreeg de weigering 'de piek is er
     nog niet uit gelezen' — met een bruikbaar getal in dezelfde opgave. Daarom
     staat zij nu NA de gemeten tak en VÓÓR beide weigeringen.

     DE INDIVIDUELE TAK VERANDERT NIET. `gezamenlijke_piek_kw` bestaat alleen in
     de collectieve gegevensset; voor een pandaanvraag is `gezamenlijk` altijd
     `null` en blijven beide weigeringen woordelijk staan.
     ======================================================================== */
  const gezamenlijk = getal(gegevens.gezamenlijke_piek_kw?.waarde);
  const collTv = tv ?? getal(gegevens.collectief_transportvermogen_kw?.waarde);
  const gemetenPiek = kd ? getal(analyse?.piek_kw) : null;
  if (gemetenPiek === null && gezamenlijk !== null) {
    return {
      ok: true,
      piek_kw: gezamenlijk,
      transportvermogen_kw: collTv,
      boven_contract_kw: collTv === null ? null : Number((gezamenlijk - collTv).toFixed(1)),
      grondslag: 'OPGEGEVEN_GEZAMENLIJKE_PIEK',
      grond: [
        `${gezamenlijk} kW gezamenlijke piek, door u opgegeven voor dit collectief`,
        collTv === null
          ? 'gecontracteerd transportvermogen van de collectieve aansluiting niet opgegeven'
          : `${collTv} kW gecontracteerd op de collectieve aansluiting, door u opgegeven`,
      ],
      voorbehoud: 'Deze piek is een OPGAVE en geen meting uit een kwartierbestand. Wat een bestand '
        + 'van het collectieve meetpunt hieraan toevoegt, is de gelijktijdigheid over het jaar: hoe '
        + 'vaak de deelnemers samen pieken en hoe lang. Die duur bepaalt de opslagmaat, en daarmee '
        + 'kan deze maat veranderen.'
        + (kd ? ' Er IS een kwartierbestand aangeleverd; de verwerkingsstap die er een piek uit '
          + 'leest, heeft nog niet gedraaid. Zodra dat gebeurt, gaat de meting voor op deze opgave.' : ''),
      herkomst: HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT,
    };
  }

  if (!kd) {
    return {
      ok: false,
      waarom: gegevens.deelnemers
        ? 'zonder kwartierdata van het collectieve meetpunt en zonder opgegeven gezamenlijke piek is '
          + 'het piekvermogen van dit collectief niet vast te stellen. Een gezamenlijke piek uit de '
          + 'som van de aansluitingen van de deelnemers afleiden zou de gelijktijdigheid verzinnen, '
          + 'en dat is juist het getal waar een collectief op rust.'
        : 'zonder kwartierdata is uw piekvermogen niet vast te stellen. Een piek schatten uit een '
          + 'jaarverbruik kan alleen met een profiel uit een ander pand, en dat is precies de soort '
          + 'aanname die deze rapportage nergens maakt.',
      ontbreekt: gegevens.deelnemers
        ? ['kwartierdata van het collectieve meetpunt of de opgegeven gezamenlijke piek']
        : ['kwartierdata'],
      transportvermogen_kw: collTv,
    };
  }
  /* DE PIEK KOMT UIT DE ANALYSE EN NIET UIT DE GEGEVENS, en dat onderscheid
     is door de validator afgedwongen.
                                                                     ·
     GEMETEN: een eerste versie gaf de piek mee als `gegevens.gemeten_piek_kw`,
     en `valideer()` weigerde hem met "'gemeten_piek_kw' is geen bekend gegeven
     van niveau 2". Dat is de juiste weigering: de zeventien posten van §8 zijn
     wat de KLANT aanlevert, en een piek is wat WIJ uit zijn bestand lezen.
                                                                     ·
     Daarom een eigen ingang `analyse`. Zij draagt de uitkomst van de
     verwerkingsstap die het kwartierbestand inleest — een stap die met opzet
     niet in niveaus.mjs staat, want een module die een door een gebruiker
     aangeleverd bestand parseert is een aanvalsoppervlak en hoort op één
     plek. Het verschil reist mee in de herkomst: AFGELEID uit het bestand van
     de klant, en nooit VASTGESTELD_FEIT. */
  const gemeten = gemetenPiek;
  if (gemeten === null) {
    return {
      ok: false,
      waarom: 'er is kwartierdata aangeleverd maar de piek is er nog niet uit gelezen. Dat is een '
        + 'verwerkingsstap en geen ontbrekend gegeven van de klant.',
      ontbreekt: ['analyse van de aangeleverde kwartierdata'],
      transportvermogen_kw: tv,
      kwartierdata: kd.waarde,
      deeljaar: kd.deeljaar || false,
    };
  }
  return {
    ok: true,
    piek_kw: gemeten,
    transportvermogen_kw: tv,
    boven_contract_kw: tv === null ? null : Number((gemeten - tv).toFixed(1)),
    grond: [
      `${gemeten} kW gelezen uit uw kwartierdata (${kd.waarde?.naam || 'aangeleverd bestand'})`,
      tv === null ? 'gecontracteerd transportvermogen niet opgegeven' : `${tv} kW gecontracteerd, door u opgegeven`,
    ],
    voorbehoud: kd.deeljaar
      ? 'De aangeleverde reeks is geen volledig jaar; de piek van het ontbrekende deel is niet gemeten.'
      : undefined,
    /* AFGELEID en niet DOOR_GEBRUIKER_VERSTREKT: het bestand is van de klant,
       de piek is onze lezing ervan. Dat verschil bepaalt of een lezer het
       getal aan ons of aan zichzelf mag toerekenen. */
    herkomst: HERKOMSTKLASSE.AFGELEID,
  };
}

/**
 * Batterijdimensionering, uit de piek of uit de terugleverklem.
 *
 * `parameters` is standaard `AANNAMES`; een aanroeper die met vastgestelde
 * rendementsparameters rekent, geeft de uitkomst van
 * `rendementsparameters()` mee. Zonder opgaaf verandert er niets.
 */
export function dimensioneerBatterij({ gegevens, piekuitkomst, pvuitkomst, parameters = AANNAMES }) {
  const bestaand = getal(gegevens.bestaande_batterij_kwh?.waarde);

  if (piekuitkomst.ok) {
    const afTeToppen = piekuitkomst.piek_kw * parameters.afbouwPiekDeel.waarde;
    const kwh = afTeToppen * parameters.batterijUrenPiek.waarde;
    return {
      ok: true, oplossing: 'batterij',
      kw: Number(afTeToppen.toFixed(1)),
      kwh: Number(kwh.toFixed(1)),
      kwh_bestaand: bestaand,
      grondslag: 'PIEKAFTOPPING',
      grond: [
        `${piekuitkomst.piek_kw} kW gemeten piek`,
        `${Math.round(parameters.afbouwPiekDeel.waarde * 100)} % af te toppen — ${parameters.afbouwPiekDeel.waarom}`,
        `${parameters.batterijUrenPiek.waarde} uur op dat vermogen — ${parameters.batterijUrenPiek.waarom}`,
      ],
      herkomst: HERKOMSTKLASSE.BEREKEND,
    };
  }

  /* GEEN PIEK, MAAR MISSCHIEN WEL EEN TERUGLEVERPROBLEEM. Wie meer teruglevert
     dan hij zelf gebruikt, heeft een opslagvraag die niets met de piek te
     maken heeft. Dat is een tweede, zelfstandige grondslag. */
  const terug = getal(gegevens.teruglevering_kwh?.waarde);
  if (terug !== null && terug > 0 && pvuitkomst?.ok) {
    const perDag = terug / 365;
    return {
      ok: true, oplossing: 'batterij',
      kwh: Number((perDag * 0.5).toFixed(1)),
      kwh_bestaand: bestaand,
      grondslag: 'TERUGLEVERING',
      grond: [
        `${Math.round(terug)} kWh teruglevering per jaar, door u opgegeven`,
        `${Math.round(perDag)} kWh per dag gemiddeld, waarvan de helft als opslagmaat`,
      ],
      voorbehoud: 'Deze maat rust op een JAARtotaal en niet op een profiel. Met kwartierdata is de '
        + 'werkelijke terugleverpiek te meten, en dan verandert deze maat.',
      herkomst: HERKOMSTKLASSE.AFGELEID,
    };
  }

  return {
    ok: false, oplossing: 'batterij',
    waarom: 'zonder gemeten piek en zonder terugleverhoeveelheid is er geen grondslag om een batterij op te dimensioneren',
    ontbreekt: piekuitkomst.ontbreekt || ['kwartierdata of jaarlijkse teruglevering'],
  };
}

/** Peak shaving: kan het, en wat scheelt het aan vermogen. */
export function dimensioneerPeakshaving({ piekuitkomst, batterij }) {
  if (!piekuitkomst.ok) {
    return {
      ok: false, oplossing: 'peakshaving',
      waarom: piekuitkomst.waarom,
      ontbreekt: piekuitkomst.ontbreekt,
    };
  }
  if (!batterij.ok || batterij.grondslag !== 'PIEKAFTOPPING') {
    return {
      ok: false, oplossing: 'peakshaving',
      waarom: 'peak shaving vraagt een batterij die op de PIEK is gedimensioneerd',
      ontbreekt: batterij.ontbreekt || [],
    };
  }
  const nieuw = piekuitkomst.piek_kw - batterij.kw;
  return {
    ok: true, oplossing: 'peakshaving',
    piek_nu_kw: piekuitkomst.piek_kw,
    piek_na_kw: Number(nieuw.toFixed(1)),
    vermogensbesparing_kw: batterij.kw,
    onder_contract: piekuitkomst.transportvermogen_kw === null
      ? null : nieuw <= piekuitkomst.transportvermogen_kw,
    grond: [
      `${piekuitkomst.piek_kw} kW gemeten piek`,
      `${batterij.kw} kW af te toppen met ${batterij.kwh} kWh opslag`,
    ],
    herkomst: HERKOMSTKLASSE.BEREKEND,
  };
}

/* ============================================================================
   LAADPLEINONTWERP — DE OPLOSSING DIE STIL WEGVIEL
   ----------------------------------------------------------------------------
   GEMETEN GEDRAG VAN DE VORIGE VERSIE, 3 december 2026. Bij een dossier MÉT
   laadinfrastructuur zette deze module `invoer.laden = {bestaand: 1}`. De
   rekenkern leest daar niets uit: `telAcStations()` (financieel.mjs:671-677)
   kijkt uitsluitend naar `ac_11kw_enkel`, `ac_11kw_duo`, `ac_43kw_enkel` en
   `ac_43kw_duo`, en de DC-tak leest `laden.dc`. Gevolg, nagemeten met beide
   laadstationprijzen in het register:

     invoer.laden = {bestaand: 1}  →  0 laadstappen in de investeringsindicatie
                                   →  geen offerteregel voor laden
                                   →  geen vermelding in `niet_opgenomen`

   Drie keer stil. En stil is hier het ergste van de drie: een offerte zonder
   laadregel leest als 'laden hoort niet bij dit project', terwijl de klant het
   gegeven juist had aangeleverd.

   WAT DEZE DIMENSIE DOET, EN WAT ZIJ WEIGERT. Zij levert de invoervorm die de
   rekenkern kent zodra er een LAADPLAN is: het aantal stations per soort en de
   DC-stations met hun vermogen. Zij VERZINT dat plan niet. Een laadplein
   ontwerpen uit 'er staan twee palen' en 'er rijden zes bestelbussen' zou een
   aantal stations opleveren dat niemand heeft vastgesteld — en dat is precies
   wat deze laag nergens doet. Zonder plan staat er dus een weigering met het
   ontbrekende gegeven, en die weigering komt via `nietOpgenomen()` in de
   offerte terecht.

   DE VIER SOORTEN ZIJN GEMETEN EN NIET BEDACHT: zij komen uit de vier
   AC-posten van het prijsregister, waar een duopaal ÉÉN station met twee
   laadpunten is.
   ========================================================================== */
export const LAADSOORTEN = Object.freeze(['ac_11kw_enkel', 'ac_11kw_duo', 'ac_43kw_enkel', 'ac_43kw_duo']);

export function dimensioneerLaden({ gegevens, laadplan = null }) {
  const bestaand = Array.isArray(gegevens.laadinfrastructuur?.waarde)
    ? gegevens.laadinfrastructuur.waarde : null;
  const wagenpark = Array.isArray(gegevens.wagenpark?.waarde) ? gegevens.wagenpark.waarde : null;
  const aanleiding = [
    bestaand?.length ? `${bestaand.length} bestaande laadvoorziening(en), door u opgegeven` : null,
    wagenpark?.length ? `${wagenpark.length} regel(s) wagenpark, door u opgegeven` : null,
  ].filter(Boolean);

  if (!laadplan && !aanleiding.length) {
    /* NIET VAN TOEPASSING IS GEEN GAT. Er is geen laadvraag opgegeven en geen
       plan; dan is dit onderwerp niet weggelaten maar niet aan de orde. Het
       verschil tussen 'niet van toepassing' en 'ontbreekt' bepaalt of iemand
       er iets mee moet. */
    return {
      ok: false, oplossing: 'laden', niet_van_toepassing: true,
      waarom: 'er is geen laadinfrastructuur, geen wagenpark en geen laadplan opgegeven, dus er is '
        + 'geen laadvraag om te dimensioneren',
    };
  }

  if (!laadplan) {
    return {
      ok: false, oplossing: 'laden',
      waarom: 'er is een laadvraag opgegeven maar geen laadplan. Hoeveel stations van welk soort er '
        + 'komen, is een ONTWERPkeuze; die uit het aantal bestaande palen of de omvang van het '
        + 'wagenpark afleiden zou een aantal opleveren dat niemand heeft vastgesteld.',
      ontbreekt: [`een laadplan met het aantal stations per soort (${LAADSOORTEN.join(', ')}) `
        + 'en de DC-stations met hun vermogen per station'],
      aanleiding,
      bestaand: bestaand?.length || 0,
    };
  }

  if (typeof laadplan !== 'object' || Array.isArray(laadplan)) {
    return { ok: false, oplossing: 'laden', waarom: 'het laadplan is geen beschrijving', ontbreekt: ['een laadplan'] };
  }

  const fouten = [];
  const plan = {};
  let stations = 0;
  for (const [sleutel, waarde] of Object.entries(laadplan)) {
    if (sleutel === 'dc') continue;
    if (!LAADSOORTEN.includes(sleutel)) {
      fouten.push(`'${sleutel}' is geen laadstationsoort; bekend zijn ${LAADSOORTEN.join(', ')}`);
      continue;
    }
    const n = Number(waarde);
    if (!Number.isInteger(n) || n < 0) { fouten.push(`'${sleutel}': '${waarde}' is geen aantal stations`); continue; }
    if (n === 0) continue;
    plan[sleutel] = n;
    stations += n;
  }
  const dc = [];
  if (Object.hasOwn(laadplan, 'dc')) {
    if (!Array.isArray(laadplan.dc)) {
      fouten.push('dc hoort een lijst stations te zijn, elk met vermogen_kw');
    } else {
      for (const [i, d] of laadplan.dc.entries()) {
        const vermogen = Number(d?.vermogen_kw);
        const n = d?.aantal === undefined ? 1 : Number(d.aantal);
        if (!Number.isFinite(vermogen) || vermogen <= 0) { fouten.push(`DC-station ${i + 1} draagt geen vermogen_kw`); continue; }
        if (!Number.isInteger(n) || n < 1) { fouten.push(`DC-station ${i + 1}: '${d?.aantal}' is geen aantal`); continue; }
        dc.push({ vermogen_kw: vermogen, aantal: n });
        stations += n;
      }
    }
  }
  if (fouten.length) {
    return { ok: false, oplossing: 'laden', waarom: fouten.join(' | '), fouten, ontbreekt: ['een geldig laadplan'] };
  }
  if (!stations) {
    return {
      ok: false, oplossing: 'laden',
      waarom: 'het laadplan noemt nul stations; dan is er niets te dimensioneren',
      ontbreekt: ['ten minste één station in het laadplan'],
    };
  }

  return {
    ok: true, oplossing: 'laden',
    stations,
    ac: plan,
    dc,
    bestaand: bestaand?.length || 0,
    grond: [
      ...aanleiding,
      `${stations} station(s) uit het laadplan van de technische review`,
      ...(dc.length ? [`${dc.length} DC-opstelling(en), vermogen per station: ${dc.map((d) => `${d.vermogen_kw} kW`).join(', ')}`] : []),
    ],
    voorbehoud: 'Een laadplan is een ONTWERP en geen meting. Of de aansluiting het gelijktijdige '
      + 'laadvermogen toestaat, bepaalt de netberekening en niet deze dimensionering.',
    herkomst: HERKOMSTKLASSE.AFGELEID,
  };
}

/* ============================================================================
   DYNAMISCHE LOAD BALANCING — HET ONDERWERP ZONDER ENKEL PAD
   ----------------------------------------------------------------------------
   §8 niveau 3 noemt "Dynamische load balancing" als eigen onderwerp. GEMETEN op
   5 december 2026: in `businesscase.mjs` en `financieel.mjs` samen kwam het
   woord nergens voor behalve in de melding van `onderwerpdekking()` die zei dat
   het er niet was, en die melding stond op ONTBREEKT zodra er een laadplan was.
   Negen van de twintig onderwerpen droegen geen waardering; dit was er een van.

   WAT HIER WEL KAN WORDEN GEREKEND, EN WAT NIET. De DIMENSIONERING vraagt geen
   prijs en geen nieuwe bron: het gelijktijdige laadvermogen volgt uit het
   laadplan, de gemeten piek uit de kwartierdata en het gecontracteerde
   transportvermogen uit de opgaaf van de klant. Die drie staan alle drie al in
   deze module. Wat er boven het contract uitkomt, IS het vermogen dat gestuurd
   moet worden — en dat is het antwoord op de vraag die een klant met een
   laadplein als eerste stelt: past dit op mijn aansluiting?

   DE WAARDERING kan hier NIET en dat staat erbij in plaats van weggelaten. Er
   is geen post voor laadsturing in het prijsregister en er is geen vastgestelde
   vergoeding voor vermeden verzwaring; een bedrag zou dus verzonnen zijn. Het
   onderwerp komt daarmee op GEDIMENSIONEERD met de benodigde post, langs
   dezelfde weg als `OPLOSSINGEN_ZONDER_REKENPAD` hieronder.

   HET VERMOGEN PER STATIONSOORT WORDT UIT DE SLEUTEL GELEZEN en staat hier niet
   als tabel. `ac_43kw_duo` is twee laadpunten van 43 kW op één station, dus
   86 kW. Een tabel met vier getallen zou bij een vijfde soort — `ac_22kw_enkel`
   bestaat in de markt — stil achterlopen en dan rekent deze functie met een
   vermogen dat niemand heeft bijgewerkt. De sleutel IS de specificatie.
   ========================================================================== */
/** Het aansluitvermogen van één station van deze soort, uit de soortnaam. */
export function stationsvermogenKw(soort) {
  const m = /^ac_(\d+)kw_(enkel|duo)$/.exec(String(soort || ''));
  if (!m) return null;
  return Number(m[1]) * (m[2] === 'duo' ? 2 : 1);
}

export const POST_LAADSTURING = 'laadsturing_investering_per_locatie';

export function dimensioneerLaadbalancering({ ladenuitkomst, piekuitkomst, gegevens = {} }) {
  if (!ladenuitkomst?.ok) {
    /* GEEN LAADPLAN IS GEEN GAT IN DIT ONDERWERP. Zonder plan is er geen
       laadvermogen om te verdelen; de reden waarom er geen plan is, staat al in
       `dimensies.laden` en hoort hier niet een tweede keer. */
    return ladenuitkomst?.niet_van_toepassing
      ? {
        ok: false, oplossing: 'laadbalancering', niet_van_toepassing: true,
        waarom: 'er is geen laadvraag en geen laadplan, dus er is geen laadvermogen om te verdelen',
      }
      : {
        ok: false, oplossing: 'laadbalancering',
        waarom: 'zonder laadplan is er geen gelijktijdig laadvermogen om tegen de aansluiting te '
          + 'leggen; wat er aan stations komt, is een ontwerpkeuze',
        ontbreekt: ladenuitkomst?.ontbreekt || ['een laadplan'],
      };
  }

  /* Het gelijktijdige vermogen van het PLAN: elk station op zijn volle
     aansluitvermogen. Dat is met opzet de bovengrens — load balancing bestaat
     juist omdat die bovengrens niet gelijktijdig hoeft te worden geleverd. */
  const onbekendeSoorten = [];
  let planKw = 0;
  for (const [soort, n] of Object.entries(ladenuitkomst.ac || {})) {
    const kw = stationsvermogenKw(soort);
    if (kw === null) { onbekendeSoorten.push(soort); continue; }
    planKw += kw * n;
  }
  for (const d of ladenuitkomst.dc || []) planKw += d.vermogen_kw * d.aantal;
  if (onbekendeSoorten.length) {
    /* EEN SOORT WAARVAN HET VERMOGEN NIET UIT DE SLEUTEL TE LEZEN IS, MAG NIET
       STIL OP NUL. Dan is het gelijktijdige vermogen te laag en leest 'dit past
       op uw aansluiting' terwijl dat niet is gemeten. */
    return {
      ok: false, oplossing: 'laadbalancering',
      waarom: `van ${onbekendeSoorten.join(', ')} is het aansluitvermogen niet uit de soortnaam te `
        + 'lezen, dus is het gelijktijdige laadvermogen niet vast te stellen',
      ontbreekt: [`het aansluitvermogen per station van ${onbekendeSoorten.join(', ')}`],
    };
  }

  /* Wat er al staat, telt mee in de gelijktijdigheid: de aansluiting draagt
     bestaande én nieuwe laadpunten. Een regel zonder vermogen_kw telt hier NIET
     als nul mee maar wordt gemeld. */
  const bestaandeRegels = Array.isArray(gegevens.laadinfrastructuur?.waarde)
    ? gegevens.laadinfrastructuur.waarde : [];
  let bestaandKw = 0;
  let bestaandZonderVermogen = 0;
  for (const r of bestaandeRegels) {
    const kw = Number(r?.vermogen_kw);
    const n = Number.isInteger(Number(r?.aantal)) && Number(r.aantal) > 0 ? Number(r.aantal) : 1;
    if (!Number.isFinite(kw) || kw <= 0) { bestaandZonderVermogen += 1; continue; }
    bestaandKw += kw * n;
  }

  const laadvermogenKw = Number((planKw + bestaandKw).toFixed(1));
  const tv = piekuitkomst?.ok ? piekuitkomst.transportvermogen_kw : null;
  const piekKw = piekuitkomst?.ok ? piekuitkomst.piek_kw : null;

  const grond = [
    `${planKw} kW gelijktijdig uit het laadplan (${ladenuitkomst.stations} station(s) op vol vermogen)`,
    ...(bestaandKw ? [`${bestaandKw} kW uit de bestaande laadvoorzieningen, door u opgegeven`] : []),
    ...(piekKw === null ? [] : [`${piekKw} kW gemeten piek van het pand`]),
    ...(tv === null ? [] : [`${tv} kW gecontracteerd transportvermogen, door u opgegeven`]),
  ];
  const voorbehoud = 'Vol vermogen per station is een BOVENGRENS en geen voorspelling. Hoeveel er '
    + 'werkelijk gelijktijdig wordt geladen, hangt af van het laadgedrag; dat is precies wat '
    + 'dynamische sturing afvlakt. Of de aansluiting het toestaat, bepaalt de netberekening.'
    + (bestaandZonderVermogen
      ? ` ${bestaandZonderVermogen} opgegeven laadvoorziening(en) dragen geen vermogen_kw en zitten `
        + 'dus NIET in het gelijktijdige vermogen hierboven.'
      : '');

  /* DRIETALLIG. Zonder gecontracteerd transportvermogen is er geen grens om
     tegen te leggen, en dan is het te sturen vermogen NIET GEMETEN — niet nul.
     Nul zou lezen als 'er hoeft niets gestuurd te worden'. */
  if (tv === null) {
    return {
      ok: true, oplossing: 'laadbalancering',
      laadvermogen_kw: laadvermogenKw,
      bestaand_kw: bestaandKw,
      plan_kw: planKw,
      piek_kw: piekKw,
      transportvermogen_kw: null,
      te_sturen_kw: null,
      past_op_aansluiting: null,
      waarom_geen_grens: 'zonder gecontracteerd transportvermogen is er geen grens waartegen het '
        + 'gelijktijdige laadvermogen te leggen is; hoeveel er gestuurd moet worden is daarmee NIET '
        + 'GEMETEN en niet nul',
      benodigde_post: `een post \`${POST_LAADSTURING}\` in het prijsregister, voor de waardering van `
        + 'de sturing zelf',
      grond, voorbehoud,
      herkomst: HERKOMSTKLASSE.BEREKEND,
    };
  }

  /* De gelijktijdige belasting van de aansluiting is de piek van het pand PLUS
     het laadvermogen. Is de piek niet gemeten, dan is dit het laadvermogen
     alleen — en dan is de uitkomst een ONDERgrens, wat erbij staat. */
  const samenKw = Number(((piekKw || 0) + laadvermogenKw).toFixed(1));
  const teSturen = Number(Math.max(0, samenKw - tv).toFixed(1));
  return {
    ok: true, oplossing: 'laadbalancering',
    laadvermogen_kw: laadvermogenKw,
    bestaand_kw: bestaandKw,
    plan_kw: planKw,
    piek_kw: piekKw,
    transportvermogen_kw: tv,
    gelijktijdig_kw: samenKw,
    te_sturen_kw: teSturen,
    past_op_aansluiting: teSturen === 0,
    ondergrens: piekKw === null,
    benodigde_post: `een post \`${POST_LAADSTURING}\` in het prijsregister, voor de waardering van `
      + 'de sturing zelf',
    grond: [
      ...grond,
      `${samenKw} kW gelijktijdig tegen ${tv} kW contract${piekKw === null ? ' (zonder gemeten piek: een ONDERGRENS)' : ''}`,
      teSturen === 0
        ? 'het plan blijft binnen het contract; dynamische sturing is dan een beheersmaatregel en geen voorwaarde'
        : `${teSturen} kW moet dynamisch worden gestuurd, anders past dit laadplan niet op deze aansluiting`,
    ],
    voorbehoud,
    herkomst: HERKOMSTKLASSE.BEREKEND,
  };
}

/* ============================================================================
   DE VIER OPLOSSINGEN ZONDER REKENPAD — EXPLICIET IN PLAATS VAN STIL
   ----------------------------------------------------------------------------
   §8 niveau 3 noemt twintig onderwerpen. Vier daarvan hebben in de hele
   rekenlaag geen pad: gemeten met een zoekopdracht over `businesscase.mjs` en
   `financieel.mjs` geven klimaat, carport, flexibiliteit en collectief elk NUL
   treffers, terwijl `contracten.mjs` ze alle vier als Vibe-oplossing kent en
   `ONTSLUIT` in `niveaus.mjs` er vier van de elf sleutels voor heeft.

   WAT HIER WEL GEBEURT, EN WAT UITDRUKKELIJK NIET. Er komt GEEN rekenmodel
   voor een solar carport of een warmtepomp: zonder vastgestelde prijspost zou
   elke uitkomst een verzonnen bedrag zijn, en §8 staat er precies één regel
   over: uitsluitend goedgekeurde financiële parameters. Wat hier wel gebeurt,
   is dat een oplossing waarvoor de KLANT gegevens heeft aangeleverd niet meer
   stil verdwijnt: zij staat in de uitkomst met de reden en met de post die
   ervoor nodig is, en komt daarmee via `nietOpgenomen()` ook in de offerte.

   DE AANLEIDING KOMT UIT `ONTSLUIT` EN NIET UIT EEN EIGEN LIJST. Elk gegeven
   van §8 noemt zelf welke oplossingen het ontsluit; die kaart staat in
   `niveaus.mjs`. Een tweede lijst hier zou binnen één wijziging uiteenlopen.
   ========================================================================== */
export const OPLOSSINGEN_ZONDER_REKENPAD = Object.freeze({
  [ONTSLUIT.KLIMAAT]: Object.freeze({
    onderwerp: 'Klimaatoplossingen',
    nodig: 'een prijspost voor warmte- en koudeoplossingen (warmtepomp per kW thermisch, '
      + 'luchtbehandeling per m³/uur) in het prijsregister',
  }),
  [ONTSLUIT.CARPORT]: Object.freeze({
    onderwerp: 'Solar carports',
    nodig: 'een prijspost voor een solar carport (per parkeerplaats of per kWp inclusief '
      + 'draagconstructie) in het prijsregister',
  }),
  [ONTSLUIT.FLEX]: Object.freeze({
    onderwerp: 'Flexibiliteit',
    nodig: 'een vastgestelde waardering van flexibiliteit (vergoeding per kW per jaar of per '
      + 'afgeroepen uur) en de voorwaarde waaronder zij wordt uitgekeerd',
  }),
  [ONTSLUIT.COLLECTIEF]: Object.freeze({
    onderwerp: 'Collectieve energievoorzieningen',
    nodig: 'een gegeven dat deze oplossing ontsluit — geen van de zeventien gegevens van §8 '
      + 'noemt collectief — en een verdeelsleutel over de deelnemers',
  }),
});

/**
 * Per oplossing zonder rekenpad: is zij aan de orde, en wat is er nodig.
 *
 * @param {Set<string>} ontsloten  de oplossingen die de aangeleverde gegevens
 *        ontsluiten, uit `ONTSLUIT` van niveaus.mjs
 */
export function dimensioneerZonderRekenpad({ ontsloten }) {
  const uit = {};
  for (const [sleutel, wat] of Object.entries(OPLOSSINGEN_ZONDER_REKENPAD)) {
    const aandeOrde = ontsloten.has(sleutel);
    uit[sleutel] = aandeOrde
      ? {
        ok: false, oplossing: sleutel, onderwerp: wat.onderwerp,
        waarom: `${wat.onderwerp} is met uw gegevens aan de orde, maar de rekenlaag heeft er geen `
          + 'pad voor: er is geen dimensionering en geen vastgestelde prijs. Daarom staat hier geen '
          + 'bedrag en ook geen nul.',
        ontbreekt: [wat.nodig],
      }
      : {
        ok: false, oplossing: sleutel, onderwerp: wat.onderwerp, niet_van_toepassing: true,
        waarom: `${wat.onderwerp} is met de aangeleverde gegevens niet aan de orde`,
      };
  }
  return uit;
}

/* ============================================================================
   HET EIGENGEBRUIKSDEEL
   ----------------------------------------------------------------------------
   `bereken()` neemt `verbruik.eigengebruiksdeel` als fractie tussen 0 en 1.
   Met kwartierdata is dat te RÉKENEN; zonder is het een aanname. Het verschil
   staat in de uitkomst, want het verschuift de hele terugverdientijd.
   ========================================================================== */
export function eigengebruik({ gegevens, pvuitkomst, parameters = AANNAMES }) {
  const verbruik = getal(gegevens.jaarverbruik_kwh?.waarde);
  const opwek = pvuitkomst?.kwh_per_jaar || null;

  if (verbruik === null || !opwek) {
    return {
      deel: parameters.eigengebruikZonderData.waarde,
      gemeten: false,
      waarom: parameters.eigengebruikZonderData.waarom,
      ontbreekt: [verbruik === null ? 'jaarverbruik' : null, !opwek ? 'jaaropbrengst' : null].filter(Boolean),
    };
  }
  /* EEN BOVENGRENS UIT TWEE JAARTOTALEN, en niets meer. Wie 100 MWh verbruikt
     en 80 MWh opwekt, kan hoogstens 80 MWh zelf gebruiken — maar alleen als
     opwek en verbruik op hetzelfde moment vallen, en dat doen zij niet. Daarom
     heet dit een bovengrens en wordt zij met de aanname gecombineerd. */
  const bovengrens = Math.min(1, verbruik / opwek);
  const deel = Math.min(bovengrens, parameters.eigengebruikZonderData.waarde);
  return {
    deel: Number(deel.toFixed(3)),
    gemeten: false,
    bovengrens_uit_jaartotalen: Number(bovengrens.toFixed(3)),
    /* DE DUIZENDSCHEIDING, EN ZIJ IS GEMETEN EN NIET ESTHETISCH. Deze tekst
       stond tot 6 december 2026 in geen enkel document: niveau 3 leverde JSON.
       Zodra `niveaudocument.mjs` haar op een blad zette, vond
       `bladkeuring.mjs` haar met bevinding `getal_zonder_scheiding` — "1850000
       kWh" op blad 3 en 4. In een Nederlands klantdocument is dat geen getal
       maar een reeks cijfers. `toLocaleString('nl-NL')` is dezelfde omzetting
       die de rest van de rapportage gebruikt. */
    waarom: `uw jaarverbruik (${Math.round(verbruik).toLocaleString('nl-NL')} kWh) tegen de opwek `
      + `(${Math.round(opwek).toLocaleString('nl-NL')} kWh) geeft een `
      + `bovengrens van ${Math.round(bovengrens * 100)} %; zonder kwartierdata rekenen wij met de `
      + `lagere van die bovengrens en de ontwerpaanname van ${Math.round(parameters.eigengebruikZonderData.waarde * 100)} %`,
    voorbehoud: 'Twee jaartotalen zeggen niets over gelijktijdigheid. Met kwartierdata wordt dit '
      + 'gerekend in plaats van aangenomen.',
  };
}

/* ============================================================================
   FINANCIERING — DE ONTBREKENDE REKENLAAG, MET EEN VERPLICHTE RENTEVOET
   ----------------------------------------------------------------------------
   §8 niveau 3 (Financiering) en §55 noemen haar beide. GEMETEN: geen van de 32
   posten van `data/prijzen/prijsstaffels.json` gaat over financiering, en
   `financieel.mjs` stelt in zijn eigen kop vast dat de module geen rente kent
   ("Geen rente, geen inflatie, geen degradatie" in de grondslag van de
   terugverdientijd). Er was dus geen rekenpad: een klant die vraagt "wat kost
   dit per jaar als ik het financier" kreeg geen antwoord.

   WAT HIER STAAT, IS DE REKENLAAG EN NIET HET TARIEF. De rentevoet is een
   commerciële voorwaarde: een bank, een lease-maatschappij of de directie
   stelt hem vast. Deze functie VERZINT hem daarom niet en kent geen
   standaardwaarde — zonder opgegeven voorwaarden staat er een weigering met
   wat er nodig is. Zodra de voorwaarden er zijn, rekent zij met de
   annuïteitenformule die ook onder de netto contante waarde ligt, en reist de
   naam van wie de voorwaarden vaststelde mee.

   WAT ZIJ NIET MEENEEMT, en dat staat erbij in plaats van weggelaten: geen
   fiscale aftrekbaarheid van de rente, geen restwaarde, geen afsluitkosten en
   geen inflatie. Elk van die vier verschuift de uitkomst.
   ========================================================================== */
export const FINANCIERINGSVORMEN = Object.freeze(['annuiteit', 'lease']);

export function financiering({ investering = null, besparing = null, voorwaarden = null } = {}) {
  if (!voorwaarden || typeof voorwaarden !== 'object' || Array.isArray(voorwaarden)) {
    return {
      toonbaar: false,
      waarom: 'er zijn geen financieringsvoorwaarden opgegeven. Een rentevoet aannemen zou een '
        + 'jaarlast opleveren die niemand heeft vastgesteld.',
      ontbreekt: ['een rentevoet (deel per jaar), een looptijd in jaren en de naam van wie die '
        + 'voorwaarden heeft vastgesteld'],
      benodigde_post: 'een post `financiering_rentevoet_per_jaar` in het prijsregister, of de '
        + 'voorwaarden van de financier van dit project',
    };
  }

  const rentevoet = Number(voorwaarden.rentevoet);
  const looptijd = Number(voorwaarden.looptijd_jaar);
  const vorm = String(voorwaarden.vorm || FINANCIERINGSVORMEN[0]);
  const door = String(voorwaarden.door || '').trim();
  const fouten = [];
  if (!Number.isFinite(rentevoet) || rentevoet < 0 || rentevoet > 0.5) {
    fouten.push(`'${voorwaarden.rentevoet}' is geen bruikbare rentevoet (deel per jaar, 0–0,5)`);
  }
  if (!Number.isFinite(looptijd) || looptijd < 1 || looptijd > 30) {
    fouten.push(`'${voorwaarden.looptijd_jaar}' is geen bruikbare looptijd in jaren (1–30)`);
  }
  if (!FINANCIERINGSVORMEN.includes(vorm)) {
    fouten.push(`'${vorm}' is geen bekende vorm; bekend zijn ${FINANCIERINGSVORMEN.join(' en ')}`);
  }
  if (door.length < 2) {
    fouten.push('de voorwaarden horen een naam te dragen: wie heeft ze vastgesteld? `door` is verplicht');
  }
  if (fouten.length) return { toonbaar: false, waarom: fouten.join(' | '), fouten };

  if (!investering?.toonbaar || typeof investering.bedrag !== 'number') {
    return {
      toonbaar: false,
      waarom: `een financieringslast vraagt een investeringsbedrag; ${investering?.waarom || 'dat is hier niet vastgesteld'}`,
    };
  }

  /* DE ANNUÏTEIT, uitgeschreven in plaats van als formule, zodat een lezer hem
     kan narekenen. Bij een rentevoet van nul is de jaarlast simpelweg de
     investering gedeeld door de looptijd; de formule deelt daar door nul. */
  const i = rentevoet;
  const n = looptijd;
  const jaarlast = i === 0
    ? investering.bedrag / n
    : (investering.bedrag * i) / (1 - (1 + i) ** -n);
  const totaal = jaarlast * n;
  const rentelast = totaal - investering.bedrag;

  const dekking = besparing?.toonbaar && typeof besparing.bedrag === 'number'
    ? {
      besparing_per_jaar: besparing.bedrag,
      saldo_per_jaar: Math.round(besparing.bedrag - jaarlast),
      sluitend: besparing.bedrag >= jaarlast,
    }
    : { besparing_per_jaar: null, saldo_per_jaar: null, sluitend: null, waarom: besparing?.waarom || 'er is geen jaarlijkse besparing vastgesteld' };

  return {
    toonbaar: true,
    vorm,
    bedrag: Math.round(jaarlast),
    eenheid: 'euro per jaar',
    looptijd_jaar: n,
    rentevoet: i,
    totale_last: Math.round(totaal),
    rentelast_totaal: Math.round(rentelast),
    dekking,
    vastgesteld_door: door,
    herkomst: HERKOMSTKLASSE.BEREKEND,
    stappen: [
      { wat: 'Te financieren investering', waarde: investering.bedrag, eenheid: 'euro' },
      { wat: 'Rentevoet', waarde: i, eenheid: 'deel per jaar', bron: `vastgesteld door ${door}` },
      { wat: 'Looptijd', waarde: n, eenheid: 'jaar', bron: `vastgesteld door ${door}` },
      { wat: 'Jaarlast', waarde: Math.round(jaarlast), eenheid: 'euro per jaar', nadruk: true },
      { wat: 'Totale last over de looptijd', waarde: Math.round(totaal), eenheid: 'euro' },
      { wat: 'Waarvan rente', waarde: Math.round(rentelast), eenheid: 'euro' },
    ],
    grondslag: `Een ${vorm} van ${n} jaar bij ${(i * 100).toFixed(2)} % per jaar, vastgesteld door `
      + `${door}. ZONDER fiscale aftrekbaarheid van de rente, zonder afsluitkosten, zonder `
      + 'restwaarde en zonder inflatie. Elk van die vier verschuift de uitkomst.',
  };
}

/* ============================================================================
   DE WAARDERING VAN DE VERMOGENSBESPARING
   ----------------------------------------------------------------------------
   HET GAT, GEMETEN. Over alle 32 posten van `data/prijzen/prijsstaffels.json`
   (gemeten 3 december 2026) is er GEEN post die een kW gecontracteerd
   transportvermogen een prijs geeft. De fysieke besparing stond er dus wel —
   62 kW bij het kantoorpand van de toetsketen — en het bedrag nooit. Gevolg:
   de batterij kost geld en brengt in dit model niets op, waardoor het scenario
   'zonder batterij' gunstiger leest dan de werkelijkheid.

   WAAROM DE WAARDERING NIET UIT HET REGISTER KOMT. Twee redenen, en de eerste
   is de belangrijkste:

     1. de post bestaat daar niet, en `projectregister()` vult uitsluitend een
        BESTAANDE post — "een projectprijs vult een BESTAANDE post en voegt er
        geen toe". Een post toevoegen aan het register is een besluit van de
        directie en een wijziging buiten deze module;
     2. §8 schrijft voor dat geval zelf de route voor: "Waar prijsconfiguratie
        ontbreekt, ondersteun berekeningen met expliciet ingevoerde
        projectprijzen of gemarkeerde testconfiguraties."

   DAT IS WAT DEZE FUNCTIE DOET. Zij neemt een EXPLICIET opgegeven
   netbeheertarief aan, met de naam van wie het heeft vastgesteld en de BRON
   waar het uit komt — het tariefblad van de netbeheerder is openbaar. Zonder
   die twee komt er geen bedrag. En het bedrag draagt zijn markering, zodat
   niemand het voor een prijs van Vibe Energy aanziet.
   ========================================================================== */
export const POST_VERMOGENSBESPARING = 'netbeheerkosten_per_kw_per_jaar';

export const MARKERING_NETBEHEERTARIEF =
  'NETBEHEERTARIEF — dit bedrag rust op een voor dit project opgegeven tarief per kW uit het '
  + 'tariefblad van de netbeheerder, vastgelegd met naam, datum en bron. Het is geen prijs van '
  + 'Vibe Energy en geldt niet voor een andere locatie.';

export function waardeerVermogensbesparing({ kw, tarief = null, op = null }) {
  const geen = (waarom) => ({
    bedrag: null,
    waarom_geen_bedrag: waarom,
    benodigde_post: `een post \`${POST_VERMOGENSBESPARING}\` (euro per kW per jaar) in het `
      + 'prijsregister, of het tarief van de netbeheerder van deze locatie als expliciete opgaaf '
      + '(`netbeheertarief: {euro_per_kw_per_jaar, door, bron}`)',
  });

  if (!tarief || typeof tarief !== 'object' || Array.isArray(tarief)) {
    return geen(
      'Het prijsregister kent geen prijs per kW gecontracteerd transportvermogen, en er is ook geen '
      + 'tarief opgegeven. Daardoor telt deze besparing niet mee in de terugverdientijd, en leest een '
      + 'batterij in dit model ongunstiger dan zij is.',
    );
  }
  const per = Number(tarief.euro_per_kw_per_jaar);
  const door = String(tarief.door || '').trim();
  const bron = String(tarief.bron || '').trim();
  if (!Number.isFinite(per) || per <= 0 || per > 1000) {
    return geen(`'${tarief.euro_per_kw_per_jaar}' is geen bruikbaar tarief per kW per jaar (0–1000 euro), `
      + 'dus er staat hier geen prijs per kW en geen bedrag.');
  }
  if (door.length < 2 || bron.length < 2) {
    /* EEN BEDRAG ZONDER NAAM EN ZONDER BRON IS NIET TE VERANTWOORDEN als een
       klant ernaar vraagt, en ook niet in te trekken als het fout blijkt. Dat
       is dezelfde grens die `projectregister()` op een prijs legt. */
    return geen('Er is een tarief opgegeven zonder naam of zonder bron. Een prijs per kW zonder de '
      + 'naam van wie hem vaststelde en zonder het tariefblad waar hij uit komt, is geen vastgestelde '
      + 'parameter — en dan staat hier geen bedrag.');
  }

  const bedrag = Math.round(kw * per);
  return {
    bedrag,
    eenheid: 'euro per jaar',
    tarief_per_kw_per_jaar: per,
    markering: MARKERING_NETBEHEERTARIEF,
    vastgesteld_door: door,
    bron,
    stappen: [
      { wat: 'Vermogensbesparing', waarde: kw, eenheid: 'kW' },
      { wat: 'Netbeheerkosten per kW per jaar', waarde: per, eenheid: 'euro', bron: `${bron} — opgegeven door ${door}` },
      { wat: 'Besparing per jaar', waarde: bedrag, eenheid: 'euro', nadruk: true },
    ],
    grondslag: `${kw} kW minder gecontracteerd transportvermogen bij ${per} euro per kW per jaar, `
      + `uit ${bron}, opgegeven door ${door}${op ? ` op ${op}` : ''}. Dit tarief staat NIET in het `
      + 'prijsregister van Vibe Energy.',
  };
}

/* ============================================================================
   DE TWINTIG ONDERWERPEN VAN §8 NIVEAU 3 — DE DEKKING WORDT GEMETEN
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAAT. Twee onafhankelijke lezers van de opdracht kwamen op
   een ANDER getal voor hetzelfde: "tien van de twintig onderwerpen hebben geen
   dimensionering of waardering" tegenover "negen van de twintig". Een
   tegenspraak wordt niet opgelost door het gunstigste getal te kiezen; zij
   wordt gemeten. Daarvoor moet de uitkomst zelf kunnen zeggen welk onderwerp
   er wel en niet in staat.

   DE STATUS WORDT AFGELEID EN NERGENS OPGESCHREVEN. Elk onderwerp hieronder
   draagt een `lees(uit)` die in de WERKELIJKE uitkomst kijkt. Een tabel met
   een vastgelegde status zou precies de val zijn die dit register al negen keer
   heeft gekost: een toelichting die iets anders belooft dan de code doet.

   DE VIER STATUSSEN ZIJN NIET HETZELFDE, en dat onderscheid is de kern:

     GEWAARDEERD         er staat een bedrag in euro's
     GEDIMENSIONEERD     er staat een maat, maar geen bedrag
     ONTBREEKT           er is een aanleiding en er staat niets — met wat er nodig is
     NIET_VAN_TOEPASSING er is geen aanleiding; dit is geen gat

   Een nul is een waarde, een onbekende is dat niet. `ONTBREEKT` en
   `NIET_VAN_TOEPASSING` door elkaar halen is hoe een gat uit een telling
   verdwijnt.
   ========================================================================== */
export const ONDERWERPSTATUS = Object.freeze({
  GEWAARDEERD: 'GEWAARDEERD',
  GEDIMENSIONEERD: 'GEDIMENSIONEERD',
  ONTBREEKT: 'ONTBREEKT',
  NIET_VAN_TOEPASSING: 'NIET_VAN_TOEPASSING',
});

/* De twintig onderwerpen, in de volgorde van §8 niveau 3 van de opdracht. */
export const ONDERWERPEN_NIVEAU3 = Object.freeze([
  'PV-dimensionering', 'Batterijdimensionering', 'Peak shaving', 'EMS-functionaliteit',
  'Laadpleinontwerp', 'Dynamische load balancing', 'Klimaatoplossingen', 'Solar carports',
  'Flexibiliteit', 'Collectieve energievoorzieningen', 'Investeringskosten',
  'Operationele kosten', 'Energiebesparing', 'Vermogensbesparing', 'Subsidies',
  'Financiering', 'Terugverdientijd', 'Netto contante waarde', 'Scenariovergelijkingen',
  'Gevoeligheidsanalyses',
]);

const S = ONDERWERPSTATUS;

/** Een uitkomst van de rekenkern: bedrag ⇒ GEWAARDEERD, anders ONTBREEKT. */
function uitBedrag(blok, wat) {
  if (blok?.toonbaar && typeof blok.bedrag === 'number') {
    return { status: S.GEWAARDEERD, bewijs: `${wat}: ${blok.bedrag} ${blok.eenheid || 'euro'}` };
  }
  return { status: S.ONTBREEKT, waarom: blok?.waarom || `${wat} is niet vastgesteld`, ontbreekt: blok?.nodig || [] };
}

/** Een dimensie: ok ⇒ GEDIMENSIONEERD, niet van toepassing ⇒ dat, anders ONTBREEKT. */
function uitDimensie(dim, maat) {
  if (dim?.ok) return { status: S.GEDIMENSIONEERD, bewijs: maat(dim) };
  if (dim?.niet_van_toepassing) return { status: S.NIET_VAN_TOEPASSING, waarom: dim.waarom };
  return { status: S.ONTBREEKT, waarom: dim?.waarom || 'niet gedimensioneerd', ontbreekt: dim?.ontbreekt || [] };
}

/* ============================================================================
   DIMENSIE PLUS BEDRAG — WAAROM DEZE TWEEDE LEZING NODIG WAS
   ----------------------------------------------------------------------------
   §8 vraagt per onderwerp dimensionering ÉN waardering, en `uitDimensie()`
   hierboven kan alleen het eerste zien: zij kijkt in `uit.dimensies`, en daar
   staat geen geld. Het bedrag stond in `uit.financieel.investeringsindicatie`,
   maar uitsluitend als TOTAAL over alle installatiedelen — dus kon geen enkel
   installatieonderwerp GEWAARDEERD worden terwijl zijn bedrag een regel eerder
   was uitgerekend. Gemeten op 5 december 2026: vier van de negen onderwerpen
   zonder waardering waren PV, batterij, Laadpleinontwerp en EMS.

   `investeringsindicatie()` draagt sinds dezelfde dag `per_onderwerp` — de
   bedragen die zij al had, onder de onderwerpnaam van §8. Deze lezing voegt ze
   samen: een maat uit de dimensie, een bedrag uit de investering.

   DRIETALLIG IN DE PRAKTIJK. Is er een maat en geen bedrag, dan blijft de stand
   GEDIMENSIONEERD met de reden waarom de investering niet toonbaar is. Een
   bedrag van nul wordt niet als waardering gelezen: `per_onderwerp` bevat een
   deel pas als er werkelijk een bedrag voor is geboekt.
   ========================================================================== */
function uitDimensieMetBedrag(dim, maat, onderwerp, investering) {
  const basis = uitDimensie(dim, maat);
  if (basis.status !== S.GEDIMENSIONEERD) return basis;
  const bedrag = investering?.toonbaar ? investering.per_onderwerp?.[onderwerp] : null;
  if (typeof bedrag !== 'number') {
    return {
      ...basis,
      waarom: investering?.toonbaar
        ? `er is een dimensionering en geen bedrag voor dit onderdeel in de investeringsindicatie`
        : (investering?.waarom || 'er is geen investeringsindicatie'),
      ontbreekt: investering?.ontbrekende_posten || basis.ontbreekt || [],
    };
  }
  return { status: S.GEWAARDEERD, bewijs: `${basis.bewijs}, ${bedrag} euro investering` };
}

/**
 * De dekking van de twintig onderwerpen, GEMETEN aan een uitkomst.
 *
 * @param {object} uit  de uitkomst van `businesscase()`
 */
export function onderwerpdekking(uit) {
  const d = uit.dimensies || {};
  const f = uit.financieel || {};
  const inv = f.investeringsindicatie;
  const lees = {
    'PV-dimensionering': () => uitDimensieMetBedrag(d.pv, (x) => `${x.kwp_nieuw} kWp nieuw vermogen`, 'PV-dimensionering', inv),
    Batterijdimensionering: () => uitDimensieMetBedrag(d.batterij, (x) => `${x.kwh} kWh opslag`, 'Batterijdimensionering', inv),
    /* PEAK SHAVING WORDT GEWAARDEERD DOOR DE VERMOGENSBESPARING, en dat is geen
       tweede berekening: `uit.vermogensbesparing` rekent precies de kW die deze
       dimensie aftopt tegen het netbeheertarief. Die twee stonden los van
       elkaar in de uitkomst, waardoor Peak shaving als onwaardeerbaar las
       terwijl het bedrag ernaast stond. */
    'Peak shaving': () => {
      const basis = uitDimensie(d.peakshaving, (x) => `${x.vermogensbesparing_kw} kW af te toppen`);
      if (basis.status !== S.GEDIMENSIONEERD) return basis;
      const v = uit.vermogensbesparing;
      if (!v?.toonbaar || typeof v.bedrag !== 'number') {
        return {
          ...basis,
          waarom: v?.waarom_geen_bedrag || v?.waarom || 'de afgetopte kW zijn niet gewaardeerd',
          ontbreekt: v?.benodigde_post ? [v.benodigde_post] : (v?.ontbreekt || []),
        };
      }
      return { status: S.GEWAARDEERD, bewijs: `${basis.bewijs}, ${v.bedrag} euro per jaar minder netbeheerkosten` };
    },
    /* EMS IS GEEN DIMENSIE MAAR EEN JA/NEE, en dat is precies de bevinding:
       de laag weet of er een EMS komt en wat het kost, maar niet WAT het doet.
       Een investering zonder functionele dimensionering is hier dus
       GEDIMENSIONEERD en niet GEWAARDEERD — ook al staat het bedrag in de
       investeringsindicatie. */
    /* EMS: DE FUNCTIONELE DIMENSIONERING ONTBREEKT NOG, EN HET BEDRAG NIET MEER.
       Het EMS kost geld per locatie en dat bedrag staat sinds 5 december onder
       zijn eigen onderwerp in de investeringsindicatie. Wat er nog niet is, is
       WELKE sturing het overneemt — en dat blijft hier staan, want zonder die
       dimensionering telt het effect nergens mee in de besparing. */
    'EMS-functionaliteit': () => {
      if (uit.invoer?.ems !== true) {
        return { status: S.NIET_VAN_TOEPASSING, waarom: 'er is al een energiemanagementsysteem, of er is niets over opgegeven' };
      }
      const bedrag = inv?.toonbaar ? inv.per_onderwerp?.['EMS-functionaliteit'] : null;
      const nogNodig = ['een functionele dimensionering van het EMS (welke sturing, op welk vermogen, met welk effect)'];
      if (typeof bedrag !== 'number') {
        return {
          status: S.GEDIMENSIONEERD,
          bewijs: 'opgenomen als investering per locatie',
          waarom: 'de laag kent het EMS als ja/nee. Er staat geen bedrag voor dit onderdeel in de '
            + `investeringsindicatie: ${inv?.waarom || 'die is niet toonbaar'}`,
          ontbreekt: nogNodig,
        };
      }
      return {
        status: S.GEWAARDEERD,
        bewijs: `energiemanagement per locatie, ${bedrag} euro investering`,
        waarom: 'het bedrag staat erin; WELKE functies het EMS overneemt — piekaftopping, '
          + 'laadsturing, flexibiliteit — is niet gedimensioneerd en telt dus ook niet mee in de '
          + 'besparing.',
        ontbreekt: nogNodig,
      };
    },
    Laadpleinontwerp: () => uitDimensieMetBedrag(d.laden, (x) => `${x.stations} station(s)`, 'Laadpleinontwerp', inv),
    /* LOAD BALANCING IS GEDIMENSIONEERD EN NIET GEWAARDEERD, en dat verschil is
       het hele punt: het gelijktijdige laadvermogen tegen de aansluiting is te
       RÉKENEN uit gegevens die er al zijn, de sturing zelf heeft geen prijspost.
       Zie `dimensioneerLaadbalancering()`. */
    'Dynamische load balancing': () => {
      const basis = uitDimensie(d.laadbalancering, (x) => (x.te_sturen_kw === null
        ? `${x.laadvermogen_kw} kW gelijktijdig laadvermogen, zonder contractgrens om tegen te leggen`
        : `${x.laadvermogen_kw} kW gelijktijdig laadvermogen, ${x.te_sturen_kw} kW te sturen`));
      if (basis.status !== S.GEDIMENSIONEERD) return basis;
      return {
        ...basis,
        waarom: 'de sturing zelf heeft geen prijspost, dus staat hier een maat en geen bedrag',
        ontbreekt: [d.laadbalancering.benodigde_post],
      };
    },
    Klimaatoplossingen: () => uitDimensie(d.klimaat, () => 'gedimensioneerd'),
    'Solar carports': () => uitDimensie(d.carport, () => 'gedimensioneerd'),
    Flexibiliteit: () => uitDimensie(d.flexibiliteit, () => 'gedimensioneerd'),
    'Collectieve energievoorzieningen': () => uitDimensie(d.collectief, () => 'gedimensioneerd'),
    Investeringskosten: () => uitBedrag(f.investeringsindicatie, 'investering'),
    'Operationele kosten': () => uitBedrag(f.exploitatiekosten, 'exploitatiekosten'),
    Energiebesparing: () => uitBedrag(f.besparing, 'besparing per jaar'),
    Vermogensbesparing: () => {
      const v = uit.vermogensbesparing;
      if (!v?.toonbaar) return { status: S.ONTBREEKT, waarom: v?.waarom || 'niet vastgesteld', ontbreekt: v?.ontbreekt || [] };
      if (typeof v.bedrag === 'number') {
        return { status: S.GEWAARDEERD, bewijs: `${v.kw} kW à ${v.bedrag} euro per jaar` };
      }
      return {
        status: S.GEDIMENSIONEERD, bewijs: `${v.kw} kW`,
        waarom: v.waarom_geen_bedrag,
        ontbreekt: [v.benodigde_post],
      };
    },
    Subsidies: () => uitBedrag(f.subsidiebedrag, 'subsidie'),
    Financiering: () => {
      const g = uit.financiering;
      if (g?.toonbaar) return { status: S.GEWAARDEERD, bewijs: `${g.bedrag} ${g.eenheid}` };
      return { status: S.ONTBREEKT, waarom: g?.waarom || 'geen financieringslaag', ontbreekt: g?.ontbreekt || [] };
    },
    Terugverdientijd: () => uitBedrag(f.terugverdientijd, 'terugverdientijd'),
    'Netto contante waarde': () => uitBedrag(uit.netto_contante_waarde, 'netto contante waarde'),
    Scenariovergelijkingen: () => {
      const n = (uit.scenarios || []).filter((s) => s.toonbaar).length;
      return n
        ? { status: S.GEWAARDEERD, bewijs: `${n} doorgerekend scenario('s)` }
        : { status: S.ONTBREEKT, waarom: 'geen enkel scenario leverde een uitkomst', ontbreekt: ['een doorrekenbare businesscase'] };
    },
    Gevoeligheidsanalyses: () => {
      const n = (uit.gevoeligheid || []).filter((g) => g.toonbaar).length;
      return n
        ? { status: S.GEWAARDEERD, bewijs: `${n} gevoeligheidspunt(en)` }
        : { status: S.ONTBREEKT, waarom: 'geen enkel gevoeligheidspunt leverde een uitkomst', ontbreekt: ['een doorrekenbare businesscase'] };
    },
  };

  const regels = ONDERWERPEN_NIVEAU3.map((onderwerp) => ({
    onderwerp,
    ...lees[onderwerp](),
  }));
  const telling = {};
  for (const s of Object.values(S)) telling[s] = regels.filter((r) => r.status === s).length;
  return {
    van: ONDERWERPEN_NIVEAU3.length,
    regels,
    telling,
    /* HET GETAL WAAR DE TEGENSPRAAK OVER GING: hoeveel onderwerpen leveren GEEN
       dimensionering en GEEN waardering. Een onderwerp dat niet aan de orde is,
       telt daar niet in mee; een onderwerp dat is gedimensioneerd maar niet
       gewaardeerd, telt wel — want §8 vraagt beide. */
    zonder_waardering: regels.filter((r) => r.status !== S.GEWAARDEERD && r.status !== S.NIET_VAN_TOEPASSING)
      .map((r) => r.onderwerp),
  };
}

/* ============================================================================
   DE BUSINESSCASE
   ========================================================================== */
export function businesscase({
  rapport = null,
  gegevens: ruw = {},
  analyse = null,
  kwalificatie = null,
  opbrengstPerKwp = null,
  op = vandaag(),
  register = null,
  testcontext = false,
  /* ==========================================================================
     DE CONFIGURATIE — §55, 'maak alle relevante financiële parameters
     configureerbaar'.
     --------------------------------------------------------------------------
     Alle vijf zijn OPTIONEEL en zonder opgaaf verandert er niets aan een
     uitkomst. Elk van de vijf heeft zijn eigen grens, en een onbekende sleutel
     is een FOUT: een genegeerde parameter leest als een afdwinging en is er
     geen.

     `bedrijfsgrootte` IS GEEN OPTIE MAAR EEN GAT DAT ZIJ DICHT. Gemeten op 3
     december 2026: `subsidiebedrag()` (financieel.mjs:923-928) weigert zonder
     bedrijfsgrootte, de SPRILA-posten staan wél op GOEDGEKEURD, en het woord
     `bedrijfsgrootte` kwam in de hele keten buiten `financieel.mjs` en zijn
     eigen toetsen NERGENS voor. Er was dus geen enkele weg waarlangs een
     subsidiebedrag in een businesscase kon komen — terwijl §8 Subsidies als
     een van de twintig onderwerpen noemt en de prijzen er al stonden.
     ======================================================================== */
  parameters = null,
  parameters_door = null,
  scenarios: scenariosOpgaaf = null,
  gevoeligheid: gevoeligheidOpgaaf = null,
  bedrijfsgrootte = null,
  laadplan = null,
  financieringsvoorwaarden = null,
  netbeheertarief = null,
} = {}) {
  /* EERST DE POORT VAN NIVEAU 2. Een businesscase op onvoldoende gegevens is
     geen businesscase; de weigering noemt wat er ontbreekt en is daarmee de
     brug terug. */
  const ns = niveaustand({ aangeleverd: ruw, rapport, kwalificatie, doelniveau: NIVEAU.BUSINESSCASE });
  if (ns.fouten.length) {
    return { ok: false, waarom: 'een of meer aangeleverde gegevens zijn onbruikbaar', fouten: ns.fouten, niveaustand: ns };
  }
  /* ==========================================================================
     DE COLLECTIEVE INVOER GAAT DOOR DEZELFDE REKENKERN — FA §15
     --------------------------------------------------------------------------
     `collectieveRekeninvoer()` legt de naamkaart neer en rekent zelf niets uit;
     zie de toelichting daar. Hij draait ALLEEN bij een collectieve entiteit, en
     `ns.collectief` is drietallig: bij `null` (geen leesbaar vastgoedtype) en
     `false` gaat er niets om, en dan is deze regel een no-op.

     WAAROM HIER EN NIET IN `niveaus.mjs`. De stand moet de gegevens houden
     zoals de aanvrager ze gaf — `geldig.gezamenlijk_verbruik_kwh` en niet
     `geldig.jaarverbruik_kwh` — want dat is wat de vraaglijst, de voortgang en
     het beheerscherm tonen. De omzetting hoort dus bij de REKENstap en niet bij
     de standbepaling; anders ziet een parkmanager in zijn dossier een veld
     terug dat hij nooit heeft ingevuld.
     ======================================================================== */
  const rekeninvoer = ns.collectief === true
    ? collectieveRekeninvoer(ns.geldig)
    : { gegevens: ns.geldig, omgezet: [], botsingen: [] };
  const gegevens = rekeninvoer.gegevens;

  /* DE CONFIGURATIE WORDT EERST GEKEURD. Een businesscase die met een
     afgewezen parameter doorrekent, levert een getal onder een voorwaarde die
     niemand heeft vastgesteld. */
  const par = rendementsparameters({ waarden: parameters, door: parameters_door, op });
  if (!par.ok) {
    return { ok: false, waarom: `de rendementsparameters zijn niet aanvaard: ${par.waarom}`, fouten: par.fouten || null };
  }
  const sc = keurScenarios(scenariosOpgaaf);
  if (!sc.ok) return { ok: false, waarom: `de scenario's zijn niet aanvaard: ${sc.waarom}`, fouten: sc.fouten || null };
  const gv = keurGevoeligheid(gevoeligheidOpgaaf);
  if (!gv.ok) return { ok: false, waarom: `de gevoeligheidsassen zijn niet aanvaard: ${gv.waarom}`, fouten: gv.fouten || null };
  if (bedrijfsgrootte !== null && bedrijfsgrootte !== undefined
      && bedrijfsgrootte !== 'mkb' && bedrijfsgrootte !== 'grootbedrijf') {
    return {
      ok: false,
      waarom: `'${bedrijfsgrootte}' is geen bedrijfsgrootte; de SPRILA-staffel kent mkb en `
        + 'grootbedrijf, en het bedrag per laadstation verschilt tussen die twee',
    };
  }
  const parameterwaarden = par.parameters;

  const pv = dimensioneerPv({ rapport, gegevens, opbrengstPerKwp });
  const pk = piek({ gegevens, analyse });
  const bat = dimensioneerBatterij({
    gegevens, piekuitkomst: pk, pvuitkomst: pv, parameters: parameterwaarden,
  });
  const peak = dimensioneerPeakshaving({ piekuitkomst: pk, batterij: bat });
  const eg = eigengebruik({ gegevens, pvuitkomst: pv, parameters: parameterwaarden });
  const laden = dimensioneerLaden({ gegevens, laadplan });
  const laadbalancering = dimensioneerLaadbalancering({ ladenuitkomst: laden, piekuitkomst: pk, gegevens });

  /* WELKE OPLOSSINGEN DE AANGELEVERDE GEGEVENS ONTSLUITEN. De kaart staat in
     `niveaus.mjs`: elk gegeven van §8 noemt zelf wat het ontsluit. Zo bepaalt
     niet deze module maar het gegevensmodel of een oplossing aan de orde is.

     `ALLE_GEGEVENS` EN NIET `GEGEVENS`, sinds FA §15. Stond hier de lijst van
     zeventien, dan ontsloot GEEN ENKEL collectief gegeven iets: `deelnemers`,
     `gezamenlijke_piek_kw` en `collectieve_batterij_kwh` staan daar niet in, en
     dan zou `dimensioneerZonderRekenpad()` bij een volledig ingevuld collectief
     dossier melden dat klimaat, carport, flexibiliteit én collectief alle vier
     'niet aan de orde' zijn — terwijl de aanvrager juist de collectieve
     gegevens had aangeleverd. De individuele posten blijven in de lijst staan,
     dus voor een pandaanvraag verandert er niets. */
  const bekend = new Set([...Object.keys(gegevens), ...Object.keys(ns.voorkennis?.bekend || {})]);
  const ontsloten = new Set(
    ALLE_GEGEVENS.filter((g) => bekend.has(g.sleutel)).flatMap((g) => g.ontsluit || []),
  );
  const zonderPad = dimensioneerZonderRekenpad({ ontsloten });

  const dimensies = {
    pv, piek: pk, batterij: bat, peakshaving: peak, eigengebruik: eg, laden, laadbalancering,
    klimaat: zonderPad[ONTSLUIT.KLIMAAT],
    carport: zonderPad[ONTSLUIT.CARPORT],
    flexibiliteit: zonderPad[ONTSLUIT.FLEX],
    collectief: zonderPad[ONTSLUIT.COLLECTIEF],
  };

  /* DE INVOER VOOR DE BESTAANDE REKENKERN. Alleen wat werkelijk is
     gedimensioneerd gaat mee; een maat die niet te bepalen was, komt niet als
     nul mee, want nul is een getal en 'onbekend' is dat niet. */
  const invoer = {};
  if (pv.ok && pv.kwp_nieuw > 0) {
    invoer.pv = { kwp: pv.kwp_nieuw };
    if (pv.kwh_per_jaar) invoer.pv.kwh_per_jaar = pv.kwh_per_jaar;
  }
  if (bat.ok && bat.kwh > 0) invoer.batterij = { kwh: bat.kwh };
  if (gegevens.ems_aanwezig?.waarde === false) invoer.ems = true;
  if (laden.ok || gegevens.laadinfrastructuur?.waarde?.length) {
    /* De vorm die `bereken()` verwacht: AC-posten per sleutel en DC als lijst.
       Een laadpunt dat al staat, is geen investering; alleen een UITBREIDING
       hoort in de businesscase. Daarom gaat de bestaande infrastructuur hier
       niet als investering mee en wel als grond voor de dimensionering.

       EN NU KOMT HET PLAN ER WEL IN. `{bestaand: n}` alleen leverde nul
       laadstappen op: de rekenkern leest `ac_11kw_*`, `ac_43kw_*` en `dc`, en
       niet `bestaand`. Zonder laadplan blijft het hierbij — met de weigering
       van `dimensioneerLaden()` in `dimensies.laden` als zichtbare reden. */
    invoer.laden = {
      bestaand: gegevens.laadinfrastructuur?.waarde?.length || 0,
      ...(laden.ok ? laden.ac : {}),
      ...(laden.ok && laden.dc.length ? { dc: laden.dc } : {}),
    };
  }
  if (eg.deel !== null) invoer.verbruik = { eigengebruiksdeel: eg.deel };
  /* DE BEDRIJFSGROOTTE, en zonder haar is er geen subsidiebedrag. Een
     onbruikbare waarde is hierboven al geweigerd; stil weglaten zou betekenen
     dat een typefout als 'geen subsidie' aankomt, en dat is commercieel het
     duurste foute antwoord dat deze laag kan geven. */
  if (bedrijfsgrootte) invoer.bedrijfsgrootte = bedrijfsgrootte;

  const financieel = Object.keys(invoer).length
    ? bereken(invoer, { op, register, testcontext })
    : { toonbaar: false, status: PRIJSSTATUS.ONTBREEKT, waarom: 'er is geen enkele oplossing gedimensioneerd, dus er is niets om te berekenen' };

  /* ---- scenario's: dezelfde berekening met één verschoven ingang ---- */
  const scenarios = [];
  if (financieel.toonbaar && invoer.pv) {
    for (const beschrijving of sc.scenarios) {
      const naam = beschrijving.naam;
      const i2 = scenarioinvoer(invoer, beschrijving);
      try {
        const r = bereken(i2, { op, register, testcontext });
        /* HET VELD HEET `bedrag` EN NIET `jaren`, en dat is gemeten: een eerste
           versie las `r.terugverdientijd?.jaren` en kreeg bij elk scenario
           `null`, terwijl de rekenkern 21,8 / 16,0 / 12,7 / 9,9 jaar opleverde.
           De uitkomstvorm van de kern is overal dezelfde — `{toonbaar, bedrag,
           eenheid, stappen, grondslag}` — en een scenario dat stil `null`
           afdrukt, leest als "niet te berekenen" terwijl het getal er was. */
        scenarios.push({
          naam, toonbaar: r.toonbaar, status: r.status,
          terugverdientijd_jaar: r.terugverdientijd?.toonbaar ? r.terugverdientijd.bedrag : null,
          investering: r.investeringsindicatie?.toonbaar ? r.investeringsindicatie.bedrag : null,
          besparing_per_jaar: r.besparing?.toonbaar ? r.besparing.bedrag : null,
          waarom: r.terugverdientijd?.toonbaar ? null : (r.terugverdientijd?.waarom || r.waarom || null),
        });
      } catch (e) {
        scenarios.push({ naam, toonbaar: false, waarom: e.message });
      }
    }
  }

  /* ---- gevoeligheid: één aanname per keer verschoven ---- */
  const gevoeligheid = [];
  if (financieel.toonbaar && invoer.verbruik) {
    for (const deel of gv.assen.eigengebruiksdeel) {
      try {
        const r = bereken({ ...invoer, verbruik: { eigengebruiksdeel: deel } }, { op, register, testcontext });
        gevoeligheid.push({
          aanname: 'eigengebruiksdeel', waarde: deel,
          terugverdientijd_jaar: r.terugverdientijd?.toonbaar ? r.terugverdientijd.bedrag : null,
          besparing_per_jaar: r.besparing?.toonbaar ? r.besparing.bedrag : null,
          toonbaar: r.toonbaar,
        });
      } catch (e) {
        gevoeligheid.push({ aanname: 'eigengebruiksdeel', waarde: deel, toonbaar: false, waarom: e.message });
      }
    }
  }

  /* ============================================================================
     DE NETTO CONTANTE WAARDE
     ----------------------------------------------------------------------------
     §8 vraagt haar expliciet, en de rekenkern levert haar met opzet NIET. Dat
     staat daar letterlijk in de grondslag van de terugverdientijd: "Geen
     rente, geen inflatie, geen degradatie, geen fiscale regelingen en geen
     restwaarde — dit is een terugverdientijd, geen netto contante waarde."

     Zij hoort dus hier, en zij rust op TWEE PARAMETERS die de kern niet maakt:
     de beschouwingsperiode en de disconteringsvoet. Beide komen uit
     `rendementsparameters()` — standaard de ontwerpwaarden uit `AANNAMES`, en
     anders de vastgestelde waarden met de naam van wie ze vaststelde. Beide
     reizen mee in de uitkomst, want een netto contante waarde zonder
     disconteringsvoet is een getal zonder betekenis.

     WAT ZIJ NIET MEENEEMT, en dat staat erbij in plaats van weggelaten: geen
     degradatie van de installatie, geen prijsstijging van elektriciteit, geen
     restwaarde en geen fiscale regelingen. Elk van die vier verschuift de
     uitkomst, en drie ervan zouden hem gunstiger maken. Een NCW die de
     gunstige aannames wél meeneemt en de ongunstige niet, is een
     verkoopargument en geen berekening.
     ========================================================================== */
  const ncw = (() => {
    const inv = financieel.investeringsindicatie;
    const besp = financieel.besparing;
    if (!financieel.toonbaar || !inv?.toonbaar || !besp?.toonbaar) {
      return {
        toonbaar: false,
        waarom: 'een netto contante waarde vraagt een investering EN een jaarlijkse besparing; '
          + (inv?.waarom || besp?.waarom || 'die zijn hier niet beide vastgesteld'),
      };
    }
    const n = parameterwaarden.levensduurJaar.waarde;
    const i = parameterwaarden.disconteringsvoet.waarde;
    /* De contante waarde van een gelijke jaarlijkse stroom: de
       annuïteitenfactor. Uitgeschreven in plaats van als formule, zodat een
       lezer hem kan narekenen. */
    const factor = (1 - (1 + i) ** -n) / i;
    const contant = besp.bedrag * factor;
    return {
      toonbaar: true,
      bedrag: Math.round(contant - inv.bedrag),
      eenheid: 'euro',
      stappen: [
        { wat: 'Investering', waarde: inv.bedrag, eenheid: 'euro' },
        { wat: 'Besparing per jaar', waarde: besp.bedrag, eenheid: 'euro' },
        { wat: `Beschouwingsperiode`, waarde: n, eenheid: 'jaar', bron: parameterwaarden.levensduurJaar.waarom },
        { wat: 'Disconteringsvoet', waarde: i, eenheid: 'deel per jaar', bron: parameterwaarden.disconteringsvoet.waarom },
        { wat: 'Annuïteitenfactor', waarde: Number(factor.toFixed(3)), bron: `(1 − (1 + ${i})^−${n}) ÷ ${i}` },
        { wat: 'Netto contante waarde', waarde: Math.round(contant - inv.bedrag), eenheid: 'euro', nadruk: true },
      ],
      prijsversie: financieel.prijsversie,
      herkomst: HERKOMSTKLASSE.BEREKEND,
      grondslag: `De contante waarde van ${n} jaar besparing bij ${Math.round(i * 100)} % disconteringsvoet, `
        + 'minus de investering. ZONDER degradatie van de installatie, zonder prijsstijging van '
        + 'elektriciteit, zonder restwaarde en zonder fiscale regelingen. Drie van die vier zouden '
        + 'de uitkomst gunstiger maken; zij staan er niet in omdat zij niet zijn vastgesteld.',
    };
  })();

  /* En de gevoeligheid van de NCW voor de disconteringsvoet zelf, want dat is
     de aanname waar zij het hardst op reageert. */
  if (ncw.toonbaar) {
    for (const i of gv.assen.disconteringsvoet) {
      const n = parameterwaarden.levensduurJaar.waarde;
      const factor = (1 - (1 + i) ** -n) / i;
      gevoeligheid.push({
        aanname: 'disconteringsvoet', waarde: i,
        netto_contante_waarde: Math.round(financieel.besparing.bedrag * factor - financieel.investeringsindicatie.bedrag),
        toonbaar: true,
      });
    }
  }

  /* ============================================================================
     DE VERMOGENSBESPARING — DE FYSIEKE MAAT STAAT ER ALTIJD, HET BEDRAG ALLEEN
     ALS HET REGISTER HET DRAAGT
     ----------------------------------------------------------------------------
     §8 noemt "Vermogensbesparing" als een van de twintig onderwerpen van een
     businesscase. De dimensionering levert hem: bij het kantoorpand van
     Utrechtseweg 310 tipt de batterij 62 kW van de piek af, en dat brengt de
     piek van 310 kW terug tot 248 kW — onder het gecontracteerde vermogen van
     250 kW.

     WAT HET IN EURO'S SCHEELT, VRAAGT EEN TARIEF DAT IEMAND VASTSTELT.
     Gemeten over alle 32 posten van `data/prijzen/prijsstaffels.json` op 3
     december 2026: er is GEEN post die een kW gecontracteerd transportvermogen
     een prijs geeft. `waardeerVermogensbesparing()` neemt daarom een
     EXPLICIET opgegeven netbeheertarief aan — met naam en bron, en met een
     eigen markering — precies de route die §8 voorschrijft waar
     prijsconfiguratie ontbreekt. Zonder opgaaf blijft het bedrag null.

     DAARDOOR LEEST DE UITKOMST VANDAAG SCHEEF, en dat is zichtbaar in de
     scenario's: zonder batterij daalt de terugverdientijd, omdat de batterij
     geld kost en in dit model niets opbrengt. De batterij verdient zich terug
     op de netbeheerkosten die zij uitspaart, en precies dat bedrag kent het
     register niet.

     EEN TARIEF VERZINNEN GEBEURT HIER NIET. Dat zou de batterij rendabel maken
     met een getal dat niemand heeft vastgesteld. Wat er wél staat is de
     FYSIEKE besparing, met de vermelding dat de waardering ontbreekt en welke
     post daarvoor nodig is. */
  const vermogensbesparing = (() => {
    if (!peak.ok) {
      return { toonbaar: false, waarom: peak.waarom, ontbreekt: peak.ontbreekt || [] };
    }
    const waardering = waardeerVermogensbesparing({
      kw: peak.vermogensbesparing_kw, tarief: netbeheertarief, op,
    });
    return {
      toonbaar: true,
      kw: peak.vermogensbesparing_kw,
      piek_nu_kw: peak.piek_nu_kw,
      piek_na_kw: peak.piek_na_kw,
      onder_contract: peak.onder_contract,
      /* `bedrag` is null zolang het register geen tarief draagt — met de reden
         en met de post die ervoor nodig is. Null en nul zijn hier niet
         hetzelfde: nul zou betekenen dat het niets oplevert. */
      ...waardering,
      herkomst: HERKOMSTKLASSE.BEREKEND,
    };
  })();

  /* ---- financiering: §8 en §55 noemen haar beide, en zij ontbrak ---- */
  const financieringsuitkomst = financiering({
    investering: financieel.investeringsindicatie,
    besparing: financieel.besparing,
    voorwaarden: financieringsvoorwaarden,
  });

  /* ============================================================================
     HET FINANCIËLE OORDEEL — OVER HET PAKKET, EN MARGINAAL PER OPLOSSING
     ----------------------------------------------------------------------------
     GEMETEN GAT: de vier echte uitkomsten van de financiële as
     (`FINANCIEEL.RENDABEL`, `WAARSCHIJNLIJK`, `MARGINAAL`, `NIET_RENDABEL`)
     werden nergens in de repository toegekend. `financieelOordeel()` in
     `kansen/matrix.mjs` kent ze toe; hier staan de twee aanroepen die haar een
     PRODUCTIEaanroeper geven.

     TWEE OORDELEN EN NIET ÉÉN, omdat het twee verschillende vragen zijn:

       het PAKKET   de terugverdientijd en de netto contante waarde van alles
                    samen. Dat is wat de rekenkern oplevert, en dus het enige
                    oordeel dat zonder meer te geven is.
       MARGINAAL    wat ÉÉN oplossing toevoegt. Een scenario dat precies één
                    oplossing uitzet, levert dat verschil: ΔInvestering gedeeld
                    door ΔBesparing is de terugverdientijd van dat ene deel. Dat
                    is de vraag die een klant werkelijk stelt — "is die batterij
                    het waard?" — en zij is te rekenen zonder nieuwe aanname.

     WAT HIER NIET GEBEURT: een pakketoordeel aan een afzonderlijke oplossing
     hangen. Dat zou de batterij rendabel noemen omdat de zonnepanelen dat zijn.
     Een oplossing waarvoor geen scenario haar isoleert, krijgt dus GEEN eigen
     oordeel — en dat is `null`, niet een mildere stand.

     DE AS-SLEUTELS KOMEN UIT `SCENARIO_ASSEN` en de oplossingssleutels uit
     `ONTSLUIT`; de kaart tussen die twee staat hieronder op één plaats. Een
     scenario dat MEER dan één as verschuift, isoleert niets en levert geen
     oordeel: dan is het verschil niet aan één oplossing toe te schrijven.
     ======================================================================== */
  const financieelOordeelPakket = financieelOordeel({
    terugverdientijdJaar: financieel.terugverdientijd?.toonbaar ? financieel.terugverdientijd.bedrag : null,
    nettoContanteWaarde: ncw.toonbaar ? ncw.bedrag : null,
    levensduurJaar: parameterwaarden.levensduurJaar.waarde,
  });

  const financieelPerOplossing = (() => {
    const uitkomsten = {};
    const basisInv = financieel.investeringsindicatie?.toonbaar ? financieel.investeringsindicatie.bedrag : null;
    const basisBesp = financieel.besparing?.toonbaar ? financieel.besparing.bedrag : null;
    if (basisInv === null || basisBesp === null) return uitkomsten;
    for (const beschrijving of sc.scenarios) {
      const assen = Object.keys(beschrijving).filter((k) => k !== 'naam');
      if (assen.length !== 1) continue;
      const as = assen[0];
      const oplossing = OPLOSSING_PER_SCENARIOAS[as];
      /* UITSLUITEN EN NIET VERSCHUIVEN. `pv_deel: 0.5` zet de zon niet uit maar
         halveert haar; het verschil is dan de helft van de zon en niet de zon.
         Alleen een as die de oplossing op `false` zet, isoleert haar. */
      if (!oplossing || beschrijving[as] !== false) continue;
      const s = scenarios.find((x) => x.naam === beschrijving.naam);
      if (!s?.toonbaar || typeof s.investering !== 'number' || typeof s.besparing_per_jaar !== 'number') continue;
      const dInv = basisInv - s.investering;
      const dBesp = basisBesp - s.besparing_per_jaar;
      if (!(dInv > 0)) continue;
      if (!(dBesp > 0)) {
        /* GEEN BESPARINGSVERSCHIL IS GEEN TERUGVERDIENTIJD, en ook geen nul. Dit
           is precies de stand van de batterij zolang de netbeheerkosten per kW
           niet zijn vastgesteld: zij kost geld en brengt in dit model niets op.
           NIET_RENDABEL zou dan een uitspraak zijn over het register en niet
           over de oplossing. */
        uitkomsten[oplossing] = {
          status: null,
          marginale_investering: Math.round(dInv),
          marginale_besparing_per_jaar: Math.round(dBesp),
          waarom: `het verschil met het scenario '${beschrijving.naam}' is ${Math.round(dInv)} euro `
            + 'investering en geen meetbare besparing. Dan is er geen terugverdientijd te rekenen, en '
            + 'is dit geen oordeel over de oplossing maar over wat er aan waardering ontbreekt',
        };
        continue;
      }
      const tvt = Number((dInv / dBesp).toFixed(1));
      const factor = (1 - (1 + parameterwaarden.disconteringsvoet.waarde)
        ** -parameterwaarden.levensduurJaar.waarde) / parameterwaarden.disconteringsvoet.waarde;
      const oordeel = financieelOordeel({
        terugverdientijdJaar: tvt,
        nettoContanteWaarde: Math.round(dBesp * factor - dInv),
        levensduurJaar: parameterwaarden.levensduurJaar.waarde,
      });
      uitkomsten[oplossing] = {
        ...(oordeel || { status: null, waarom: 'het marginale verschil levert geen oordeel op' }),
        uit_scenario: beschrijving.naam,
        marginale_investering: Math.round(dInv),
        marginale_besparing_per_jaar: Math.round(dBesp),
        terugverdientijd_jaar: tvt,
        herkomst: HERKOMSTKLASSE.BEREKEND,
      };
    }
    return uitkomsten;
  })();

  const ontbreekt = [...new Set([
    ...(pv.ontbreekt || []), ...(pk.ontbreekt || []), ...(bat.ontbreekt || []),
    ...(peak.ontbreekt || []), ...(eg.ontbreekt || []),
  ])];

  const uit = {
    ok: true,
    niveau: ns.hoogste_niveau,
    niveaulabel: ns.hoogste_label,
    dimensies,
    invoer,
    financieel,
    netto_contante_waarde: ncw,
    vermogensbesparing,
    financiering: financieringsuitkomst,
    /* DE VIER UITKOMSTEN VAN DE FINANCIËLE AS, toegekend. `pakket` is het
       oordeel over alles samen, `per_oplossing` het marginale oordeel voor elke
       oplossing die een scenario isoleert. Beide zijn drietallig: `null` is
       NIET GEMETEN en geen mild oordeel. */
    financieel_oordeel: {
      pakket: financieelOordeelPakket,
      per_oplossing: financieelPerOplossing,
    },
    scenarios,
    gevoeligheid,
    /* DE PARAMETERS WAARMEE IS GEREKEND, en niet de ontwerpwaarden. Stond hier
       `AANNAMES`, dan zou een uitkomst met een vastgestelde disconteringsvoet
       van 8 % de ontwerpwaarde 6 % afdrukken — een uitkomst die zijn eigen
       grondslag tegenspreekt. */
    aannames: parameterwaarden,
    parameterafwijkingen: {
      gewijzigd: par.gewijzigd,
      vastgesteld_door: par.vastgesteld_door,
    },
    /* DE CONFIGURATIE DIE IS GEBRUIKT, zodat een uitkomst navraagbaar is: welke
       scenario's en welke gevoeligheidsassen rekenden mee. */
    configuratie: {
      scenarios: sc.scenarios,
      gevoeligheid: gv.assen,
      standaard: scenariosOpgaaf === null && gevoeligheidOpgaaf === null && !par.gewijzigd.length,
    },
    /* ======================================================================
       DE VOORBEHOUDEN DIE UIT DE NIVEAUSTAND KOMEN
       ----------------------------------------------------------------------
       Niet elke vereiste van niveau 3 wordt door de aanvrager aangeleverd.
       `dakconstructie` komt uit de DAKMODULE van de eerste rapportage: die
       meet het oppervlak, niet de draagkracht. Zo'n vereiste reist met zijn
       grens mee, en die grens hoort in de uitkomst te staan en niet alleen in
       de laag waar hij is vastgesteld.

       HET VERSCHIL MET `ontbreekt`: wat ontbreekt, blokkeert; een voorbehoud
       reist mee. Een businesscase die zijn voorbehouden laat vallen, is
       stiller dan de rapportage waarop hij rust — en dat is precies het
       omgekeerde van wat deze architectuur belooft.
       ==================================================================== */
    voorbehouden: ns.voorbehouden || [],
    /* ======================================================================
       DE COLLECTIEVE HERKOMST VAN DE REKENINVOER — FA §15
       ----------------------------------------------------------------------
       Welke collectieve opgave welke rekensleutel heeft gevuld, en welke
       collectieve opgave NIET is gebruikt omdat er al een individuele stond.
       Zonder dit veld is van een collectieve businesscase niet na te gaan dat
       het jaarverbruik waarmee is gerekend het GEZAMENLIJKE verbruik was en
       niet dat van één deelnemer — en dat is precies het onderscheid waar §15
       over gaat.
       ==================================================================== */
    collectief: ns.collectief === true
      ? { omgezet: rekeninvoer.omgezet, botsingen: rekeninvoer.botsingen }
      : null,
    ontbreekt,
    /* DE BRUG TERUG. Wat er nog nodig is om deze businesscase te verbeteren,
       met het gevolg erbij. Dit is dezelfde lijst die niveau 2 toont. */
    nog_nodig: ns.nog_nodig,
    ontsluit_nog: ns.ontsluit_nog,
    niveaustand: ns,
  };

  /* ==========================================================================
     DE DEKKING VAN DE TWINTIG ONDERWERPEN, ALS LAATSTE STAP
     --------------------------------------------------------------------------
     Zij wordt aan de VOLLEDIGE uitkomst gemeten en kan dus niet eerder. Zo
     staat er in elke businesscase welk onderwerp van §8 niveau 3 een
     dimensionering, een bedrag of niets opleverde — met wat er nodig is. Een
     onderwerp dat ontbreekt, verdwijnt daarmee niet meer stil uit de uitkomst,
     en dat was precies het gat: een lezer kon het verschil tussen 'hoort hier
     niet' en 'ontbreekt' niet zien.
     ======================================================================== */
  uit.onderwerpen = onderwerpdekking(uit);
  return uit;
}
