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
import { naarStatcode } from './gebieden/stelsels.mjs';
import {
  gebiedsstatusVoorPostcode, gebiedsstatusVoorGemeente,
  machineleesbareStand, congestiespreiding,
} from './capaciteit/index.mjs';
import { bestandenUitVoorraad } from './capaciteit/voorraad.mjs';
import { vulGebiedsaggregatie, FEITSLEUTEL as GEBIEDSAGGREGATIE } from './module-gebied.mjs';
/* NAAD 2 van de gebiedsprofielenlaag: een vooraf berekend profiel in plaats
   van per rapportage tellen. Beide synchroon en zonder netwerk. */
import { maakGebied } from './gebieden/entiteiten.mjs';
import { lees as leesProfiel } from './gebiedsprofielen/opslag.mjs';
import { voorRapportage } from './gebiedsprofielen/profiel.mjs';
import { VASTGOEDTYPEN } from './contracten.mjs';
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

export async function verzamelFeiten(aanvraag, bronnen = lokaleBronnen()) {
  const type = normaliseerType(aanvraag.vastgoedtype);
  if (type === null) {
    return {
      _aanvraag: { ...aanvraag },
      _blokkade: `'${aanvraag.vastgoedtype}' is geen bekend vastgoedtype. Bekend zijn: ` +
        `${Object.keys(VASTGOEDTYPEN).join(', ')}.`,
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
  const gem = gemeenteUit(bronnen, { gemeentecode: code || aanvraag.gemeentecode, gemeente: aanvraag.gemeente });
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
        is er niets te tellen. Die polygoon komt van CBS Gebiedsindelingen.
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
      const vertaald = naarStatcode(gem.gemeentecode, { soort: 'gemeente' });
      if (!vertaald.ok) {
        feiten[GEBIEDSAGGREGATIE] = {
          status: B.STATUS.FOUT, waarde: null,
          waarom: `de gemeentecode is niet om te zetten naar een CBS-statcode: ${vertaald.waarom}`,
        };
        return feiten;
      }
      const statcode = vertaald.statcode;

      const grens = await cbsGebied({
        rubriek: 'gemeente',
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
        const ent = maakGebied({
          soort: 'gemeente',
          identificatie: statcode,
          naam: gem.naam || statcode,
          jaargang: new Date().getFullYear(),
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
            jaarcode: grens?.waarde?.jaarcode || null,
          },
          bron: grens?.bron || 'CBS Gebiedsindelingen (PDOK OGC API Features)',
          bron_url: grens?.bron_url || null,
          opgehaald: grens?.opgehaald || null,
        };
      } else {
        feiten[GEBIEDSAGGREGATIE] = {
          status: B.STATUS.ONBEKEND, waarde: null,
          bron: grens?.bron || 'CBS Gebiedsindelingen',
          waarom: `de gemeentegrens is niet opgehaald: ${grens?.waarom || 'onbekende reden'}`,
        };
      }
    } catch (e) {
      feiten[GEBIEDSAGGREGATIE] = {
        status: B.STATUS.FOUT, waarde: null,
        waarom: `de gebiedsaggregatie is niet uitgevoerd: ${e.message}`,
      };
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
export function dataversie(feiten) {
  /* De hash mag NIET over het hele feitenobject: `opgehaald` verandert elke
     dag en dan is geen twee rapporten ooit dezelfde versie. De versie dekt de
     inhoud van de bronnen, niet het moment van ophalen. */
  /* GEMETEN FOUT. Deze lijst dekte `verblijfsobject` en `netbeheerder` niet.
     Gevolg: een rapport over een ANDER adres met een TIENVOUDIGE oppervlakte
     en een ANDERE netbeheerder kreeg dezelfde dataversie — terwijl het
     verblijfsobject juist de bron is van de adresregel, de oppervlakte en het
     gebruiksdoel. Ook de uitgezette modules telden niet mee, dus twee
     documenten met verschillende inhoud deelden één versienummer.

     Het blad 'Reproduceerbaarheid' drukte intussen af dat hetzelfde nummer
     hetzelfde document oplevert. Een onjuiste bewering in een klantdocument
     is erger dan een ontbrekende. */
  const kern = {
    lokaal: feiten._bronhashes,
    aanvraag: { ...feiten._aanvraag },
    uit: [...(feiten._uitgeschakeld || [])].sort(),
    extern: ['adres', 'verblijfsobject', 'pand', 'dak', 'opbrengst', 'netbeheerder', 'projecten', 'vestigingen', 'bedrijfstakken']
      .map((k) => {
        const f = feiten[k];
        return f ? { k, status: f.status, waarde: f.waarde } : { k, status: 'AFWEZIG' };
      }),
    gemeente: feiten.gemeente ? { code: feiten.gemeente.gemeentecode, naam: feiten.gemeente.naam } : null,
  };
  return `dv1-${hash(kern).slice(0, 16)}`;
}

/* ------------------------------------------------------- stap 3: samenstellen */
export function stelSamen(feiten, { uit = [], generatiedatum } = {}) {
  /* De uitgeschakelde modules horen bij de IDENTITEIT van het rapport: twee
     documenten met dezelfde bronnen maar een andere moduleselectie zijn niet
     hetzelfde document. */
  feiten._uitgeschakeld = uit;
  const type = normaliseerType(feiten._aanvraag?.vastgoedtype);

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

  const ctx = {
    vastgoedtype: type,
    entiteit: type ? VASTGOEDTYPEN[type].entiteit : null,
    collectief: type ? VASTGOEDTYPEN[type].collectief : null,
    rol: feiten._aanvraag?.rol || null,
    intentie: feiten._intentie || null,
    toerekening: feiten.toerekening,
  };

  if (feiten._blokkade) {
    return {
      status: 'ONVOLDOENDE_DATA', waarom: feiten._blokkade,
      vastgoedtype: type || null, modules: [], dataversie: dataversie(feiten),
      generatiedatum: generatiedatum || feiten._generatiedatum || new Date().toISOString().slice(0, 10),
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
    /* De KERNVLAG reist mee met de module. De renderer moet hem kunnen lezen
       zonder de modulelijst te kennen, en het rapportobject gaat straks naar
       het CRM — daar is dezelfde scheiding bruikbaar. */
    modules.push({ ...m.fn(feiten, ctx), kern: m.kern !== false });
  }

  /* De minimumset. Een uitgeschakelde of lege minimummodule maakt het rapport
     ONVOLDOENDE_DATA — niet een rapport met een gat erin. */
  const ontbreekt = MODULES
    .filter((m) => m.minimumset)
    .map((m) => modules.find((x) => x.sleutel === m.sleutel))
    .filter((x) => !x || x.status !== MODULESTATUS.GEREED);

  if (ontbreekt.length) {
    return {
      status: 'ONVOLDOENDE_DATA',
      waarom: `de minimumset is niet compleet: ${ontbreekt.map((x) => `${x.sleutel} is ${x.status.toLowerCase()}`).join(' en ')}`,
      vastgoedtype: type, modules, dataversie: dataversie(feiten),
      generatiedatum: generatiedatum || feiten._generatiedatum || new Date().toISOString().slice(0, 10),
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

function titelVoor(feiten, type) {
  if (type === 'gebied') return `Energie-inzicht ${feiten.gemeente.naam}`;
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
  if (type === 'gebied') return `Gebiedsrapportage · gemeente ${g.naam}, provincie ${g.provincie}`;
  /* Postcode en woonplaats uit de BAG, niet uit de Locatieserver. */
  const v = feiten.verblijfsobject?.waarde;
  return `${L} · ${v?.postcode ? `${v.postcode} ` : ''}${v?.woonplaats || g.naam}`;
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
      mkdirSync(opties.momentopnameMap, { recursive: true });
      const pad = join(opties.momentopnameMap, `${rapport.dataversie}.json`);
      writeFileSync(pad, JSON.stringify({
        feiten: { ...feiten, _generatiedatum: rapport.generatiedatum },
        aanvraag, gemeten: gemeten || null, generatiedatum: rapport.generatiedatum,
      }, null, 2));
      return pad;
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
