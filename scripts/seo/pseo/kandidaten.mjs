/* ============================================================================
   PSEO — VAN ENTITEIT NAAR PAGINAKANDIDAAT
   ----------------------------------------------------------------------------
   Een kandidaat is een paginaobject met DEZELFDE VELDEN als een rij in
   `data/seo/paginaclassificatie.json`. Dat is geen toeval en geen kopie: het is
   de voorwaarde om de bestaande lagen te kunnen gebruiken zonder ze na te
   bouwen.

     · `scripts/seo/conversie.mjs` → `conversieVoor(paginaobject)` leest
       `url`, `rapportagetype`, `rapportagetype_entiteit`, `paginatype`,
       `vastgoedcontext`, `geografie`, `intentie_primair`, `product`,
       `doorverwijzing_naar` en `cta_secundair`. Een kandidaat die die velden
       draagt, krijgt zijn conversieweg van die module en niet van deze.
     · `scripts/seo/pseo/overlap.mjs` → `kannibalisatie(kandidaat)` leest
       `titel`, `h1`, `beschrijving`, `intentie_primair`, `rapportagetype` en
       `geografie`.

   HET RAPPORTAGETYPE WORDT NIET AFGELEID MAAR VERKLAARD.
   Eerst stond hier een regel die per familie het "best passende" type zocht:
   het AAN-staande type met de meeste of de minste modules. Dat levert een
   willekeurige uitkomst op — met de ene sorteerregel belooft een pagina over
   Blokstroom een `elektrificatieanalyse`, met de andere een
   `vastgoedenergieanalyse` — en een willekeurige belofte is geen belofte.
   Daarom declareert elke familie haar type hieronder MET DE REDEN, en controleert
   `besluit.mjs` of die keuze mag: staat de vlag aan, hoort het type bij dezelfde
   entiteit, en zijn de modules die het type belooft werkelijk GEREED geworden in
   de gemeten rapportage.

   DE BEDRIJVENTERREINFAMILIE DECLAREERT MET OPZET EEN TYPE WAARVAN DE VLAG UIT
   STAAT. Een pagina over bedrijventerreinen gaat over een bedrijventerrein, dus
   is `bedrijventerreinrapportage` het eerlijke type. Dat de vlag daarvan uit
   staat (G2 en G3 in data/seo/vlaggen.json: er is geen aanvraagveld om een
   terrein mee aan te duiden) is precies de reden dat die pagina's niet mogen
   komen. Er een type bij zoeken dat wél aan staat, zou de weigering omzeilen in
   plaats van hem te respecteren.

   DE TEKST IS FEITGESTUURD EN NIET EEN SJABLOON MET EEN NAAM ERIN.
   Dat is geen stijlkeuze. De kannibalisatiepoort meet de overlap van titel, h1,
   beschrijving en intentie tegen alle 448 bestaande pagina's met een drempel van
   0,30, gekalibreerd op de 337 gemeentepagina's die onderling 0,41 tot 0,58
   halen. Een sjabloon met alleen een naamwissel komt in die band en wordt dus
   geweigerd — door de eigen poort, zoals het hoort.
   ========================================================================== */
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { alleEntiteiten, FAMILIES } from './entiteiten.mjs';
import { routeGemeenteFamilie } from '../lib/paden.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..', '..');

/* ============================================================================
   HET GEDECLAREERDE RAPPORTAGETYPE PER FAMILIE
   ========================================================================== */
export const FAMILIE_RAPPORTAGETYPE = Object.freeze({
  netbeheerder: {
    type: 'ems-verkenning',
    waarom: 'De module `netbeheerder` staat in de modulelijst van dit type, en de belofte '
      + 'ervan gaat over sturen BINNEN de bestaande aansluiting. Dat is precies waar de '
      + 'transportvormen van een netbeheerder over gaan. Een type dat een congestiestatus '
      + 'zou beloven bestaat niet: de vlag van netcongestieanalyse staat uit omdat het '
      + 'document die uitspraak weigert.',
  },
  transportvorm: {
    type: 'ems-verkenning',
    waarom: 'Zelfde grond als bij de netbeheerderfamilie: de module `netbeheerder` zit in '
      + 'dit type en de belofte blijft binnen de bestaande aansluiting.',
  },
  verplichting: {
    type: 'vastgoedenergieanalyse',
    waarom: 'De toepassingscriteria van deze verplichtingen hangen aan het GEBOUW — '
      + 'gebruiksdoel, oppervlakte, aantal parkeervakken, bouwjaar. De '
      + 'vastgoedenergieanalyse is het enige AAN-staande type dat het gebouw uit openbare '
      + 'registers beschrijft. Let op: de module `wetgeving` staat NIET in de modulelijst '
      + 'van dat type, dus de belofte is zwakker dan het onderwerp van de pagina. '
      + '`besluit.mjs` legt dat vast in `belofte_zwakker_dan_onderwerp` en de pagina zegt '
      + 'het ook.',
  },
  gemeente: {
    type: 'gebiedsrapportage',
    waarom: 'Het enige AAN-staande type met entiteit `gebied`, en het type dat de 337 '
      + 'bestaande gemeentepagina\'s ook al dragen.',
  },
  gemeente_product: {
    type: 'gebiedsrapportage',
    waarom: 'Zelfde type als de bestaande gemeentepagina. Dat is nu juist het punt: '
      + 'hetzelfde aanbod op hetzelfde gebied.',
  },
  bedrijventerrein: {
    type: 'bedrijventerreinrapportage',
    waarom: 'Het eerlijke type voor een pagina over een bedrijventerrein. De vlag staat '
      + 'uit en dat hoort deze kandidaat te blokkeren; een ander type erbij zoeken zou die '
      + 'weigering omzeilen.',
  },
  initiatief: {
    type: 'gebiedsrapportage',
    waarom: 'Een initiatief van een andere organisatie ligt in een gemeente; de rapportage '
      + 'die daarover gaat is de gebiedsrapportage.',
  },
  netbeheerder_gemeente: {
    type: 'gebiedsrapportage',
    waarom: 'Een pagina over de netbeheerder van één gemeente is naar aanbod een '
      + 'gebiedspagina.',
  },
  provincie: {
    type: 'gebiedsrapportage',
    waarom: 'Zoals de twaalf bestaande provinciepagina\'s.',
  },
  woonplaats: {
    type: 'gebiedsrapportage',
    waarom: 'Een woonplaats ligt in een gemeente en de cijfers komen uit het gebiedsprofiel van '
      + 'die gemeente. De gebiedsrapportage is dus het eerlijke type, met het voorbehoud dat de '
      + 'cijfers over de gemeente gaan en niet over de plaats — dat staat als grens op de pagina.',
  },
  vastgoedtype: {
    type: 'vastgoedenergieanalyse',
    waarom: 'Het enige AAN-staande type met entiteit `pand` dat het gebouw uit openbare registers '
      + 'beschrijft. Let op: dit type beschrijft ÉÉN pand en een vastgoedtype is een categorie; de '
      + 'belofte is dus niet zwakker maar van een ander niveau dan het onderwerp, en de pagina zegt '
      + 'dat ook.',
  },
  subsidieregeling: {
    type: 'subsidieverkenning',
    waarom: 'Het enige AAN-staande type waarvan de modulelijst de module `subsidies` draagt zonder '
      + 'daarnaast het dak of de gebouwkenmerken te beloven, en dat is precies het onderwerp van '
      + 'deze pagina. De belofte is hier NIET zwakker dan het onderwerp: `subsidies` is de '
      + 'subjectmodule van de familie en zij werd GEREED in de gemeten pandrapportage.',
  },
});

/* ============================================================================
   DE ROUTES
   ----------------------------------------------------------------------------
   Nieuwe wortels, behalve waar het punt juist is dat de route al bestaat.
   `gemeente` en `provincie` krijgen met opzet de BESTAANDE route: dan toont de
   kannibalisatiepoort zijn eerste regel (URL_BESTAAT) in plaats van dat wij op
   voorhand om het probleem heen bouwen. `gemeente_product` gebruikt
   `routeGemeenteFamilie()` uit `scripts/seo/lib/paden.mjs`, de bestaande
   routebouwer voor een familieslug onder een gemeente.
   ========================================================================== */

const slug = (s) => String(s)
  .toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '');

export function routeVoor(e) {
  switch (e.familie) {
    case 'netbeheerder': return `netbeheerders/${slug(e.sleutel)}`;
    case 'transportvorm': return `transportvormen/${slug(e.sleutel)}`;
    case 'verplichting': return `verplichtingen/${slug(e.sleutel)}`;
    case 'gemeente': return `regios/${e.provincie_slug}/${e.sleutel}`;
    case 'gemeente_product':
      return routeGemeenteFamilie(e.provincie_slug, slug(e.sleutel.replace(/-[^-]+$/, '')), e.productsleutel);
    case 'bedrijventerrein': return `bedrijventerreinen/${slug(e.sleutel)}`;
    case 'initiatief': return `initiatieven/${slug(e.sleutel)}`;
    case 'netbeheerder_gemeente': return `netbeheerders/${slug(e.sleutel.split('-')[0])}/${slug(e.sleutel.split('-').slice(1).join('-'))}`;
    case 'provincie': return `regios/${e.sleutel}`;
    /* EEN EIGEN WORTEL EN NIET ONDER `regios/`. Een woonplaats onder de
       regio-wortel zetten zou de voorgenomen route laten botsen met de
       bestaande gemeenteroute zodra plaats en gemeente dezelfde naam dragen —
       en dat is bij 1 van de 12 resoluties het geval (`plaats_is_gemeente`).
       De kannibalisatiepoort hoort dat als een INHOUDELIJKE botsing te vinden,
       niet als een gelijke URL die al bestaat. */
    case 'woonplaats': return `plaatsen/${slug(e.sleutel)}`;
    case 'vastgoedtype': return `vastgoedtypen/${slug(e.sleutel)}`;
    /* ONDER DE BESTAANDE HUB EN NIET ERNAAST. `/subsidies` is een bestaande
       INDEX-route en blijft wat zij is; `subsidies/<afkorting>` is een kind
       eronder. Gemeten: het routeregister en de classificatie dragen onder dit
       pad niets anders dan `/subsidies` zelf, dus botst er geen URL en draait de
       kannibalisatiepoort zijn eerste regel hier niet. Een eigen wortel
       `regelingen/` zou dezelfde pagina's buiten hun hub zetten. */
    case 'subsidieregeling': return `subsidies/${slug(e.sleutel)}`;
    default: throw new Error(`geen routeregel voor familie '${e.familie}'`);
  }
}

/* ============================================================================
   DE TEKST
   ----------------------------------------------------------------------------
   Per familie een eigen opbouw, en binnen een familie gevuld met de feiten van
   de entiteit zelf. Geen enkele zin hieronder bevat een getal of een naam die
   niet uit een gemeten laag komt.
   ========================================================================== */

/**
 * Enkelvoud of meervoud, zodat er geen "1 transportvormen" op een pagina komt.
 * Klein, maar een pagina die niet kan tellen, leest als een pagina die niet
 * gemeten heeft.
 */
const tel = (n, enkel, meer) => `${n} ${n === 1 ? enkel : meer}`;

function tekstNetbeheerder(e) {
  const vormen = e.aantal_vormen_met_aanbod;
  const geb = e.aantal_gemeenten_eenduidig;
  const nietEenduidig = e.aantal_gemeenten_niet_eenduidig;

  /* GEEN NUL ALS FEIT PRESENTEREN. Coteq en Rendo hebben 0 gemeenten waarin
     zij de ENIGE gemeten netbeheerder zijn; zij delen hun gemeenten met een
     ander. "Coteq beheert het net in 0 gemeenten" is dan onwaar in de
     omgekeerde richting: hij beheert wel een net, maar nooit een hele gemeente
     alleen. Gemeten in data/bewijs/netbeheerders.json: coteq 0 eenduidig / 2
     niet-eenduidig, rendo 0 / 1, westland_infra 1 / 1. */
  let h1;
  if (e.soort === 'landelijk') {
    h1 = `${e.label} is de landelijke netbeheerder en niet de netbeheerder van uw gemeente`;
  } else if (geb > 0) {
    h1 = `${e.kortLabel} is in ${tel(geb, 'gemeente', 'gemeenten')} de enige gemeten netbeheerder. `
      + `Dit zijn de ${tel(vormen, 'vorm', 'vormen')} waarmee u binnen uw aansluiting kunt schuiven`;
  } else {
    h1 = `${e.kortLabel} deelt elke gemeente in zijn gebied met een andere netbeheerder, `
      + `en draagt ${tel(vormen, 'vorm', 'vormen')} waarmee u binnen uw aansluiting kunt schuiven`;
  }

  /* DE BESCHRIJVING IS OPGEBOUWD UIT DE EIGEN FEITEN EN NIET UIT EEN VASTE
     STAART. Met een vaste staart haalden de zeven netbeheerderpagina's onderling
     een kernsignaal-jaccard boven 0,30 en weigerde de kannibalisatiepoort er zes
     van de zeven — terecht, want dan zijn het zeven jassen om één tekst. Wat
     deze netbeheerder van de andere zes onderscheidt, zijn de PROVINCIES waar
     hij eenduidig is en de NAMEN van zijn vormen; die staan er nu in. */
  const provincieTekst = e.provincies?.length
    ? `in ${e.provincies.join(', ')}`
    : 'nergens als enige netbeheerder van een hele gemeente';
  const vormTekst = e.vormen_met_aanbod?.length
    ? e.vormen_met_aanbod.map((n) => n.replace(/\s+—\s+.*$/, '')).join(', ')
    : null;

  return {
    titel: geb > 0
      ? `${e.kortLabel}: ${tel(vormen, 'transportvorm', 'transportvormen')} in ${e.provincies.join(', ')} | Vibe Energy`
      : `${e.kortLabel}: ${tel(vormen, 'transportvorm', 'transportvormen')} en geen eigen gemeente | Vibe Energy`,
    h1,
    beschrijving: e.soort === 'landelijk'
      ? `${e.label} staat met opzet niet in ons gemeenteregister: de landelijke netbeheerder hoort `
        + 'nooit als de netbeheerder van een gemeente in een document.'
      : `${e.kortLabel} is eenduidig gemeten ${provincieTekst}`
        + `${nietEenduidig ? ` en deelt ${tel(nietEenduidig, 'gemeente', 'gemeenten')} met een ander` : ''}. `
        + `${vormTekst ? `Gemeten vormen met een status: ${vormTekst}.` : 'Er is geen vorm met een gemeten status.'}`,
    intentie_primair: `transportvormen bij ${e.kortLabel}`,
  };
}

function tekstTransportvorm(e) {
  const nb = e.netbeheerders.join(' en ') || 'alle netbeheerders';
  const gegevens = e.benodigde_gegevens.length;
  const geoTekst = {
    LANDELIJK: 'in heel Nederland',
    VERZORGINGSGEBIED: 'in het hele verzorgingsgebied',
    PROVINCIES: 'in een deel van de provincies',
    PROVINCIES_EN_GEMEENTEN: 'alleen in bepaalde provincies en gemeenten',
    GEMEENTEN: 'alleen in bepaalde gemeenten',
    PER_STATION: 'per elektriciteitsstation',
    PILOTDEELNEMERS: 'alleen voor deelnemers aan de pilot',
    ALLEEN_CONGESTIEGEBIED: 'alleen waar de netbeheerder transportschaarste heeft afgekondigd',
    GEEN: 'zonder gebiedsbeperking',
    ONBEKEND: 'wij hebben niet gemeten waar dit geldt',
  }[e.geosoort] || 'wij hebben niet gemeten waar dit geldt';

  /* Zelfde regel als bij de netbeheerderfamilie: de beschrijving somt de EIGEN
     benodigde gegevens op. Die verschillen per vorm sterk — een EAN-nummer en
     een wachtlijstpositie bij de een, een pyranometer en een controller bij de
     ander — en zijn dus het onderscheid dat de poort moet kunnen zien. */
  const eigen = e.benodigde_gegevens.slice(0, 3).map((g) => g.replace(/\.$/, ''));

  return {
    titel: `${e.label}: status ${e.status}, ${geoTekst} | Vibe Energy`,
    h1: gegevens
      ? `${e.label}: ${geoTekst}, en ${tel(gegevens, 'gegeven', 'gegevens')} die u eerst nodig hebt`
      : `${e.label}: ${geoTekst}, en waarom wij er vandaag niets over kunnen zeggen`,
    beschrijving: gegevens
      ? `Status ${e.status}, ${geoTekst}, gemeten bij ${nb} op `
        + `${e.bronnen[0]?.opgehaald || 'onbekende datum'}. Nodig voordat iemand hier iets over kan `
        + `zeggen: ${eigen.join('; ')}${gegevens > eigen.length ? `, en ${gegevens - eigen.length} meer` : ''}.`
      : `Status ${e.status}. Bij ${nb} is voor deze vorm geen enkele voorwaarde gemeten, dus staat er `
        + 'hier geen lijst met benodigde gegevens. Wat er wel staat, en wat dat niet betekent.',
    intentie_primair: `${e.vormfamilie} bij ${nb}`,
  };
}

function tekstVerplichting(e) {
  const crit = e.criteriasleutels;
  const open = e.aantal_niet_vastgesteld;
  return {
    titel: `${e.label}: ${tel(crit.length, 'criterium', 'criteria')} uit de regeling zelf | Vibe Energy`,
    h1: `${e.label} — waar de grens volgens ${e.bronnen[0]?.naam || 'de regeling'} precies ligt`,
    /* De CRITERIASLEUTELS staan in de beschrijving, want die verschillen per
       verplichting: `oppervlakte_kantoorfuncties_min_m2` bij label C,
       `aantal_parkeerplaatsen_min` bij de laadpuntverplichting,
       `energieverbruik_min_kwh` bij de energiebesparingsplicht. Zonder die
       sleutels lijken dertien verplichtingenpagina's op elkaar. */
    beschrijving: `Uit de regeling: ${e.korte_omschrijving ? e.korte_omschrijving.replace(/\s+/g, ' ') : 'geen korte omschrijving vastgelegd'} `
      + `${crit.length ? `De grenzen die de regeling noemt: ${crit.join(', ')}.` : 'De regeling noemt geen getalsmatige grens.'} `
      + `${tel(open, 'punt', 'punten')} konden wij niet vaststellen.`,
    intentie_primair: `wanneer geldt ${e.label.toLowerCase()}`,
  };
}

function tekstGemeente(e) {
  return {
    titel: `Zakelijke energie in ${e.label} | Vibe Energy`,
    h1: `Energie-infrastructuur voor bedrijven in ${e.label}`,
    beschrijving: `De netbeheerder in ${e.label}, de officiële cijfers over bedrijventerreinen en `
      + `vestigingen, en de projecten van Vibe Energy in deze gemeente.`,
    intentie_primair: `zakelijke energie-infrastructuur in ${e.label}`,
  };
}

function tekstGemeenteProduct(e) {
  const p = e.productsleutel;
  return {
    titel: `${p} voor bedrijven in ${e.label.split(' · ')[0]} | Vibe Energy`,
    h1: `${p} voor bedrijven in ${e.label.split(' · ')[0]}`,
    beschrijving: `Wat ${p} betekent voor bedrijven in ${e.label.split(' · ')[0]}, met de netbeheerder `
      + `hier en de cijfers over deze gemeente.`,
    intentie_primair: `${p} in ${e.label.split(' · ')[0]}`,
  };
}

function tekstBedrijventerrein(e) {
  return {
    titel: `${e.label} volgens IBIS | Vibe Energy`,
    h1: `${e.label}: de terreinen, hun netto oppervlak en het peiljaar`,
    beschrijving: `Uit IBIS: welke bedrijventerreinen er in ${e.kortLabel} liggen, hoeveel hectare `
      + `netto elk terrein heeft en uit welk peiljaar dat cijfer komt.`,
    intentie_primair: `bedrijventerreinen in ${e.kortLabel}`,
  };
}

function tekstInitiatief(e) {
  return {
    titel: `${e.kortLabel}: wat er in de officiële publicatie staat | Vibe Energy`,
    h1: `${e.kortLabel} — de publicatie, de datum en wat er niet in staat`,
    beschrijving: `Een officiële bekendmaking over een ${e.status.toLowerCase().replace(/_/g, ' ')} `
      + `initiatief in ${e.geografie.naam || 'onbekend gebied'}. Machinaal afgeleid uit het `
      + `KOOP-repository; door geen mens tegen de publicatie zelf gelezen.`,
    intentie_primair: `${e.kortLabel}`,
  };
}

function tekstNetbeheerderGemeente(e) {
  return {
    titel: `${e.label} | Vibe Energy`,
    h1: `${e.label}`,
    beschrijving: `Welke netbeheerder het elektriciteitsnet in ${e.geografie.naam} beheert, en met `
      + `welke zekerheid wij dat hebben gemeten.`,
    intentie_primair: `netbeheerder in ${e.geografie.naam}`,
  };
}

function tekstProvincie(e) {
  return {
    titel: `Zakelijke energie in ${e.label} | Vibe Energy`,
    h1: `Energie-infrastructuur voor bedrijven in ${e.label}`,
    beschrijving: `Gerealiseerde batterijopslag, zonnedaken en laadinfrastructuur in ${e.label}, met `
      + `de netbeheerders en de cijfers over bedrijventerreinen.`,
    intentie_primair: `zakelijke energie-infrastructuur in ${e.label}`,
  };
}

function tekstWoonplaats(e) {
  /* WAT DEZE PAGINA VAN DE GEMEENTEPAGINA ONDERSCHEIDT, staat in de
     beschrijving: de relatie plaats→gemeente en de vraag of die twee namen
     samenvallen. Zonder dat onderscheid is een plaatspagina dezelfde pagina
     onder een tweede URL en weigert de kannibalisatiepoort hem — terecht. */
  const zelfde = e.plaats_is_gemeente;
  return {
    titel: zelfde
      ? `${e.label}: de plaats en de gemeente dragen dezelfde naam | Vibe Energy`
      : `${e.label} ligt in de gemeente ${e.gemeentenaam} | Vibe Energy`,
    h1: zelfde
      ? `${e.label}: waarom de cijfers over de gemeente ${e.gemeentenaam} gaan en niet over de plaats`
      : `${e.label} valt onder de gemeente ${e.gemeentenaam}, en de cijfers hieronder gaan over die gemeente`,
    beschrijving: `${e.label} is opgelost naar gemeentecode ${e.gemeentecode} in ${e.provincie}. `
      + `${zelfde
        ? 'Plaats en gemeente dragen hier dezelfde naam, en dat is precies waarom er geen tweede pagina over hoort te bestaan.'
        : `De naam van de gemeente is ${e.gemeentenaam} en wijkt dus af van de plaatsnaam.`} `
      + 'Er is geen gebiedsprofiel per woonplaats; de getallen zijn per gemeente berekend.',
    intentie_primair: `zakelijke energie in ${e.label}`,
  };
}

function tekstVastgoedtype(e) {
  return {
    titel: `${e.label}: wat de rapportagemotor van dit type weet | Vibe Energy`,
    h1: `${e.label} — de entiteit, de aanvraagreis en de grens van wat hierover te zeggen valt`,
    beschrijving: `${e.label} hangt in het contract van de rapportagemotor aan de entiteit `
      + `${e.entiteit}, is ${e.collectief ? 'wel' : 'niet'} als collectief bezit gemerkt en `
      + `${e.in_aanvraagreis ? 'bestaat' : 'bestaat NIET'} als keuze in de aanvraagreis. Deze `
      + 'pagina draagt geen gegevens over een concreet pand.',
    intentie_primair: `${e.label.toLowerCase()} verduurzamen`,
  };
}

/* DE TEKST VAN EEN SUBSIDIEREGELING KOMT UIT HAAR EIGEN GEMETEN WAARDEN EN
   HEEFT GEEN VASTE STAART. Dat is dezelfde les als bij de netbeheerderfamilie,
   en zij is hier opnieuw GEMETEN: met een vaste kop en een vaste
   toezeggingsalinea deelden /subsidies/flex-e en /subsidies/eia 143 van hun
   vijfwoordreeksen en haalden zij onderling jaccard 0,2273 bij een drempel van
   0,16. P6_UNICITEIT weigerde EIA en SPRILA dus op TEKST VAN MIJ en niet op hun
   onderwerp. Wat deze drie werkelijk onderscheidt, zijn het eerste gemeten
   bedrag, het openstellingsvenster en de budgetstand — en die staan hier nu in.

   DE BELOFTE BLIJFT BUITEN DE ZIN. Geen 'u krijgt', geen 'recht op', geen
   'gegarandeerd': `scanSubsidiegaranties()` draait in entiteiten.mjs over de
   samengestelde entiteit en gooit bij het eerste van zijn zes patronen. Deze
   tekst zegt wat de REGELING doet en wat wij ervan hebben gemeten. */
function tekstSubsidieregeling(e) {
  const open = e.aantal_niet_gemeten;
  const standKort = {
    ACTUEEL_OPEN: 'het loket staat open',
    ACTUEEL_GESLOTEN: 'het loket is gesloten',
    NOG_NIET_OPEN: 'het loket gaat later open',
    NIET_TE_BEOORDELEN: 'de loketstand is niet vastgesteld',
  }[e.regelingstand] || 'de loketstand is niet vastgesteld';

  /* Het venster, de budgetstand en het eerste bedrag — elk alleen als het
     gemeten is. Een ontbrekende waarde levert geen zin op in plaats van een
     zin met 'onbekend' erin: die zin zou op elke regeling zonder die waarde
     woordelijk gelijk zijn en dus juist overlap toevoegen. */
  const venster = e.loket_van && e.loket_tot
    ? `van ${e.loket_van} tot ${e.loket_tot}`
    : (e.loket_tot ? `tot ${e.loket_tot}` : null);
  const budget = e.budget_totaal !== null
    ? `budget ${new Intl.NumberFormat('nl-NL').format(e.budget_totaal)} euro`
      + (e.budget_nog_beschikbaar !== null
        ? `, nog beschikbaar ${new Intl.NumberFormat('nl-NL').format(e.budget_nog_beschikbaar)} euro`
        : '')
      + (e.budget_stand_per ? ` (${e.budget_stand_per})` : '')
    : null;
  const bedrag = e.bedrag_eerste ? e.bedrag_eerste.waarde : null;

  const kenmerk = [bedrag, venster, budget].filter(Boolean);

  return {
    titel: `${e.kortLabel}: ${kenmerk.length ? kenmerk.join(' · ') : standKort} | Vibe Energy`,
    h1: bedrag
      ? `${e.label}: ${e.bedrag_eerste.wat.toLowerCase()} is ${bedrag}`
      : (budget
        ? `${e.label}: ${budget}, en geen bedrag per eenheid in de gelezen bron`
        : `${e.label}: ${standKort}, en geen bedrag in de gelezen bron`),
    beschrijving: `${e.korte_omschrijving ? e.korte_omschrijving.replace(/\s+/g, ' ') : 'Geen korte omschrijving vastgelegd.'} `
      + `${kenmerk.length ? `Gemeten: ${kenmerk.join('; ')}. ` : ''}`
      + `Bestuurslaag ${e.bestuurslaag}, ${standKort}. `
      + `${tel(open, 'punt', 'punten')} ${open === 1 ? 'staat' : 'staan'} als niet gemeten op deze pagina.`,
    intentie_primair: `${e.kortLabel} aanvragen voorwaarden`,
  };
}

const TEKSTBOUWERS = {
  netbeheerder: tekstNetbeheerder,
  transportvorm: tekstTransportvorm,
  verplichting: tekstVerplichting,
  gemeente: tekstGemeente,
  gemeente_product: tekstGemeenteProduct,
  bedrijventerrein: tekstBedrijventerrein,
  initiatief: tekstInitiatief,
  netbeheerder_gemeente: tekstNetbeheerderGemeente,
  provincie: tekstProvincie,
  woonplaats: tekstWoonplaats,
  vastgoedtype: tekstVastgoedtype,
  subsidieregeling: tekstSubsidieregeling,
};

/* ============================================================================
   DE BLOKKEN — DE INHOUD VAN DE PAGINA
   ----------------------------------------------------------------------------
   Vier blokken, in deze volgorde. Blok 2 is de pagina; de andere drie zijn de
   verantwoording. Een blok zonder inhoud valt weg in plaats van leeg te staan.
   ========================================================================== */
export function blokkenVoor(e, tekst) {
  const blokken = [];

  blokken.push({
    sleutel: 'wat',
    kop: 'Wat hier staat',
    alineas: [tekst.beschrijving],
  });

  if (e.feiten.length) {
    blokken.push({
      sleutel: 'feiten',
      kop: 'De gemeten feiten',
      /* De feiten zoals de entiteitlaag ze aanlevert: kort, afgeleid, en met
         een bron eronder. Geen overgenomen volzinnen van een derde — zie de
         kop van entiteiten.mjs. */
      lijst: e.feiten,
    });
  }

  if (e.waarschuwingen.length) {
    blokken.push({
      sleutel: 'grenzen',
      kop: 'Wat hier niet staat',
      lijst: e.waarschuwingen,
    });
  }

  if (e.bronnen.length) {
    blokken.push({
      sleutel: 'bronnen',
      kop: 'Bronnen',
      bronnen: e.bronnen,
    });
  }

  return blokken;
}

/* ============================================================================
   DE KANDIDAAT
   ========================================================================== */

export function kandidaatVoor(e) {
  const bouwer = TEKSTBOUWERS[e.familie];
  if (!bouwer) throw new Error(`geen tekstbouwer voor familie '${e.familie}'`);
  const tekst = bouwer(e);
  const route = routeVoor(e);
  const decl = FAMILIE_RAPPORTAGETYPE[e.familie];
  if (!decl) throw new Error(`familie '${e.familie}' declareert geen rapportagetype`);

  return {
    /* ---- identiteit ---- */
    familie: e.familie,
    entiteitsleutel: e.sleutel,
    route,
    url: `/${route}`,
    /* Het bestand waar de pilot hem neerzet. BUITEN de repository; zie de kop
       van pilot.mjs voor de gemeten reden. */
    bestand: `${route.replace(/\//g, '--')}.html`,

    /* ---- de velden die de classificatie ook heeft ---- */
    titel: tekst.titel,
    h1: tekst.h1,
    beschrijving: tekst.beschrijving,
    intentie_primair: tekst.intentie_primair,
    intentie_secundair: [],
    paginatype: 'kennis',
    product: e.product || [],
    geografie: e.geografie,
    /* DE VASTGOEDTYPEFAMILIE DRAAGT HAAR TYPE WEL. `parametersVoor()` in
       conversie.mjs zet `type=` alleen wanneer het type in VASTGOEDTYPEN staat
       ÉN in de aanvraagreis bestaat; voor de andere families blijft dit null,
       zoals het was. */
    vastgoedcontext: e.vastgoedtype ?? null,
    vastgoedcontext_entiteit: e.entiteit,
    rapportagetype: decl.type,
    rapportagetype_waarom: decl.waarom,
    rapportagetype_entiteit: e.entiteit,
    doorverwijzing_naar: null,
    cta_secundair: null,
    /* Een kandidaat is per definitie nog niet indexeerbaar: zolang er geen
       mens heeft vrijgegeven, staat hij op noindex. Zie STATUS in besluit.mjs. */
    indexeerbaar: false,
    robots: 'noindex, nofollow',

    /* ---- de velden die de POORTEN en de interne links nodig hebben ----
       DEZE VELDEN STAAN HIER EXPLICIET EN NIET ALS `...e`. Een blinde spread
       zou het contract van de kop breken — een kandidaat draagt DEZELFDE velden
       als een rij in de classificatie — en zou bovendien elk veld van de
       entiteit op de kandidaat zetten, ook de velden die een poort niet mag
       zien.

       GEMETEN GEVOLG VAN HET ONTBREKEN: `interneLinksVoor()` leest
       `gemeentecode` en `provincie_slug` om de gemeente- en provinciepagina van
       hetzelfde gebied te vinden, en die twee velden bestonden op de kandidaat
       niet. De gemeentefamilie kreeg daardoor geen link naar haar eigen
       provincie, en de toets op het gebiedsprofiel vond `gebiedsprofiel`
       undefined terwijl de entiteit het wél droeg. */
    gemeentecode: e.gemeentecode ?? null,
    gemeentenaam: e.gemeentenaam ?? null,
    provincie: e.provincie ?? null,
    provincie_slug: e.provincie_slug ?? null,
    gebiedsprofiel: e.gebiedsprofiel ?? null,
    plaats_is_gemeente: e.plaats_is_gemeente ?? null,
    collectief: e.collectief ?? null,
    in_aanvraagreis: e.in_aanvraagreis ?? null,

    /* ---- het onderwerp, voor de poorten ---- */
    subjectmodule: e.subjectmodule,
    registerrij: e.registerrij,
    advies: e.advies,

    /* DE METING EN HET BESLUIT REIZEN MEE, ANDERS BEREIKT HET BESLUIT DE POORT
       NOOIT. `alleEntiteiten()` hangt `adviesrij` (de oorspronkelijke meting)
       en `adviesbesluit` (de herkomst van een afwijking) aan elke entiteit, en
       P1 leest ze om meting en besluit APART te rapporteren. Deze kopieerlaag
       liet ze vallen, en dat was met een toets te vinden: een subsidieregeling
       zonder registerrij werd geweigerd met "er is geen meting die zegt dat er
       vraag naar is" terwijl §1 van de elfde opdracht die weigering juist
       opheft. Het besluit stond vast, de poort kon het alleen niet zien. */
    adviesrij: e.adviesrij ?? null,
    adviesbesluit: e.adviesbesluit ?? null,
    feiten: e.feiten,
    bronnen: e.bronnen,
    waarschuwingen: e.waarschuwingen,
    blokken: blokkenVoor(e, tekst),
  };
}

/**
 * De sterkte van het bewijs achter een entiteit: eerst het aantal eigen feiten,
 * dan het aantal bronnen.
 *
 * WAAROM DIT ER MOET ZIJN. Bij onderlinge kannibalisatie claimt de EERSTE
 * kandidaat de plek. Stond de lijst alfabetisch, dan was de uitkomst gemeten
 * zo: /netbeheerders/coteq ging door — één transportvorm, geen enkele gemeente
 * waarin Coteq de enige netbeheerder is — en /netbeheerders/liander,
 * /netbeheerders/enexis en /netbeheerders/stedin werden geweigerd omdat zij
 * later in het alfabet staan. Dat is geen afweging maar een toevalligheid van
 * de letter C.
 *
 * Met deze ordening claimt de best onderbouwde kandidaat de plek. Gelijke
 * sterkte wordt alfabetisch gebroken, zodat dezelfde invoer dezelfde uitkomst
 * blijft geven.
 */
export function bewijssterkte(e) {
  return (e.feiten?.length || 0) * 100 + (e.bronnen?.length || 0);
}

/**
 * Alle kandidaten, in een vaste volgorde: op familie zoals FAMILIES ze noemt,
 * binnen een familie op bewijssterkte aflopend, en bij gelijke sterkte op
 * entiteitsleutel.
 */
export function alleKandidaten(opties = {}) {
  const orde = Object.keys(FAMILIES);
  return alleEntiteiten(opties)
    .slice()
    .sort((a, b) => (orde.indexOf(a.familie) - orde.indexOf(b.familie))
      || (bewijssterkte(b) - bewijssterkte(a))
      || a.sleutel.localeCompare(b.sleutel))
    .map(kandidaatVoor);
}
