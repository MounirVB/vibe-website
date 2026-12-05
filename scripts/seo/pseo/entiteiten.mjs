/* ============================================================================
   PSEO — DE ENTITEITEN DIE DEZE REPOSITORY WERKELIJK DRAAGT
   ----------------------------------------------------------------------------
   Een entiteit-naar-pagina engine begint niet bij de vraag "welke pagina's
   kunnen wij maken" maar bij "welke dingen heeft deze repository gemeten".
   Deze module leest daarom alleen bestaande, gemeten lagen en voegt er niets
   aan toe:

     data/netbeheerders/transportvormen.json   39 transportvormen, 7 netbeheerders
     data/bewijs/netbeheerders.json            netbeheerder per gemeente, met
                                               zekerheidsklasse
     data/wetgeving/verplichtingen.json        13 verplichtingen met grondslag
     data/initiatieven/initiatieven.json       10 publicaties (machinaal afgeleid)
     data/bewijs/bedrijventerreinen.json       terreinen per gemeente (IBIS)
     data/geo/gemeenten.json, provincies.json  342 gemeenten, 12 provincies
     data/seo/paginaclassificatie.json         448 bestaande pagina's

   DE AFLEIDINGEN STAAN HIER NIET OPNIEUW. `netbeheerder-intelligence.mjs` kent
   de transportvormen, hun statussen en de verouderingsregel al; die module
   wordt geïmporteerd en niet nagebouwd. Hetzelfde geldt voor de vastgoedtypen
   uit `contracten.mjs` en de conversievlaggen uit `conversie.mjs`.

   WAT EEN ENTITEIT HIER IS
     { familie, sleutel, label, entiteit, subjectmodule, registerrij,
       geografie, product, feiten[], bronnen[], waarschuwingen[] }

   · `entiteit` is de RAPPORT-entiteit (pand, gebied, portefeuille,
     verblijfsobject) waarover de rapportagemotor iets kan zeggen. Niet te
     verwarren met de SEO-entiteit, die hier `familie` + `sleutel` heet.
   · `subjectmodule` is de modulesleutel uit `scripts/rapport/modules.mjs` die
     het ONDERWERP van deze pagina draagt. Dit veld is de reden dat een pagina
     geen rapportage mag beloven die over iets anders gaat: een pagina over een
     transportvorm hangt aan de module `netbeheerder`, een pagina over een
     verplichting aan `wetgeving`.
   · `registerrij` is de exacte naam van de rij in
     `scripts/seo/pseo/data/entiteitregister.json`. Staat er geen rij, dan is de
     ZOEKVRAAG voor deze entiteitsoort nooit gemeten, en dat is een reden om te
     weigeren — niet een reden om te gokken.

   DE FEITEN ZIJN KORT EN VAN ONS. Dit is een bewuste grens.
   `transportvormen.json` bewaart onder `voorwaarden` teksten die LETTERLIJK op
   de pagina van de netbeheerder staan; `_veldbetekenis` zegt dat met zoveel
   woorden. Die teksten komen hier niet in `feiten` en dus ook niet op een
   pagina: dat zou het overnemen van de tekst van een derde zijn. Wat wél
   meegaat is `benodigde_gegevens` — het register noemt dat veld expliciet
   "Afgeleid uit de gemeten voorwaarden, niet uit een aanname over het proces" —
   plus de status, de geografische soort, de tellingen en de bronverwijzing met
   haar meetgegevens. De verwijzing naar de bron blijft staan, zodat een lezer
   de voorwaarden bij de netbeheerder zelf leest.

   GEEN BEDRAGEN. `let_op`-regels met een geldbedrag vallen weg. Dit is geen
   prijsmodule en PRIJSSTATUS in `contracten.mjs` verbiedt een getal zonder
   goedgekeurde prijs; een indicatief bedrag van een derde op een Vibe-pagina
   leest als een Vibe-prijs.
   ========================================================================== */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  VORMSTATUS, laadRegister, laadBewijsregister, laadGemeenten,
  isVerouderd, verouderdWaarom, LANDELIJK_VOORBEHOUD,
} from '../../rapport/netbeheerder-intelligence.mjs';
import { lees as leesProfiel, STANDAARDMAP as PROFIELENMAP } from '../../rapport/gebiedsprofielen/opslag.mjs';
import { voorSeo } from '../../rapport/gebiedsprofielen/profiel.mjs';
import { VASTGOEDTYPEN } from '../../rapport/contracten.mjs';
/* HET INITIATIEVENREGISTER GAAT DOOR ZIJN EIGEN POORT. Zie `initiatieven()`
   hieronder: de rauwe `lees()`-helper omzeilde de acht poorten die
   `laadInitiatieven()` op elk initiatief legt. */
import { laadInitiatieven } from '../../rapport/initiatieven.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..', '..');
export const ENTITEITREGISTERPAD = join(HIER, 'data', 'entiteitregister.json');
export const GEBIEDSPROFIELENMAP = PROFIELENMAP;

const lees = (...p) => JSON.parse(readFileSync(join(WORTEL, ...p), 'utf8'));

/**
 * Enkelvoud of meervoud. Een pagina die "1 netbeheerder(s)" schrijft, leest als
 * een pagina die zijn eigen cijfer niet heeft bekeken.
 */
const tel = (n, enkel, meer) => `${n} ${n === 1 ? enkel : meer}`;

/* Een naam naar een URL-veilige sleutel. Dezelfde regel als `slug()` in
   kandidaten.mjs; die functie is daar niet geëxporteerd en de twee horen gelijk
   te blijven, dus houdt `test/entiteiten-nieuwe-families.test.mjs` vast dat zij
   op dezelfde invoer hetzelfde opleveren. */
export function slugify(s) {
  return String(s)
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/* GEMETEN NAAD. `laadGemeenten()` in netbeheerder-intelligence.mjs geeft de
   LIJST terug en niet het bestandsobject: die functie doet zelf al
   `json.gemeenten || json`. Wie hier `laadGemeenten().gemeenten || []`
   schrijft, houdt een lege lijst over en dus een familie zonder kandidaten —
   en dat valt niet op, want een lege familie is geen fout. Deze functie
   gooit liever. */
function gemeentelijst() {
  const g = laadGemeenten();
  const lijst = Array.isArray(g) ? g : (g.gemeenten || []);
  if (!lijst.length) throw new Error('data/geo/gemeenten.json levert geen gemeenten');
  return lijst;
}

/* ============================================================================
   HET ENTITEITREGISTER — IS DE ZOEKVRAAG VOOR DEZE SOORT ÜBERHAUPT GEMETEN?
   ========================================================================== */

let _register = null;

export function entiteitregister(pad = ENTITEITREGISTERPAD) {
  if (!_register) _register = JSON.parse(readFileSync(pad, 'utf8'));
  return _register;
}

/** Alleen voor toetsen die een ander register willen laten lezen. */
export function herlaad() {
  _register = null;
}

export const ADVIES = Object.freeze({
  BOUWEN: 'BOUWEN',
  PROEF: 'PROEF',
  UITSTELLEN: 'UITSTELLEN',
  AFWIJZEN: 'AFWIJZEN',
  ONGEMETEN: 'ONGEMETEN',
});

/**
 * Het advies voor een registerrij.
 *
 * Een rij die niet bestaat levert ONGEMETEN op en NOOIT een standaardadvies.
 * Dat is de hele reden dat dit register er is: de geografische as is gebouwd
 * zonder dat de vraag ernaar was gemeten, en pas achteraf bleek dat 349
 * pagina's samen 29 klikken opleverden.
 */
export function adviesVoor(registerrij) {
  if (!registerrij) return { advies: ADVIES.ONGEMETEN, rij: null };
  const rij = entiteitregister().adviezen.find((a) => a.naam === registerrij);
  if (!rij) return { advies: ADVIES.ONGEMETEN, rij: null };
  return { advies: rij.advies, rij };
}

/* ============================================================================
   DE FAMILIES
   ----------------------------------------------------------------------------
   Negen soorten. Vier ervan staan er met opzet in terwijl het register ze
   AFWIJST of UITSTELT: een engine die alleen families kent die mogen, bewijst
   niet dat zijn poorten werken. De pilot moet kunnen laten zien dat een
   bedrijventerrein-kandidaat en een gemeente×product-kandidaat er niet
   doorkomen.
   ========================================================================== */

export const FAMILIES = Object.freeze({
  netbeheerder: {
    label: 'Netbeheerder als verzorgingsgebied',
    registerrij: 'Netbeheerder als verzorgingsgebied, zónder plaatsnaam (zelf toegevoegd)',
    entiteit: 'pand',
    subjectmodule: 'netbeheerder',
    bron: 'data/netbeheerders/transportvormen.json + data/bewijs/netbeheerders.json',
  },
  transportvorm: {
    label: 'Transportvorm of flexibiliteitsregeling',
    /* De registerrij hangt aan de FAMILIE van de vorm; zie
       TRANSPORTVORM_REGISTERRIJ. */
    registerrij: null,
    entiteit: 'pand',
    subjectmodule: 'netbeheerder',
    bron: 'data/netbeheerders/transportvormen.json',
  },
  verplichting: {
    label: 'Wettelijke verplichting',
    registerrij: null,
    entiteit: 'pand',
    subjectmodule: 'wetgeving',
    bron: 'data/wetgeving/verplichtingen.json',
  },
  gemeente: {
    label: 'Gemeente',
    registerrij: 'Gemeente',
    entiteit: 'gebied',
    subjectmodule: 'gebied',
    bron: 'data/geo/gemeenten.json',
  },
  gemeente_product: {
    label: 'Gemeente × product',
    /* Met opzet null: deze combinatie staat NIET in het entiteitregister. Er is
       dus geen meting die zegt dat er vraag naar is. */
    registerrij: null,
    entiteit: 'gebied',
    subjectmodule: 'gebied',
    bron: 'data/geo/gemeenten.json × de twaalf productsleutels uit classificeer.mjs',
  },
  bedrijventerrein: {
    label: 'Bedrijventerrein',
    registerrij: 'Bedrijventerrein (IBIS)',
    entiteit: 'gebied',
    subjectmodule: 'gebied',
    bron: 'data/bewijs/bedrijventerreinen.json',
  },
  initiatief: {
    label: 'Openbaar initiatief van een andere organisatie',
    registerrij: 'Elektriciteitsinfrastructuurprojecten (hoogspanningsstations, netuitbreidingen)',
    entiteit: 'gebied',
    subjectmodule: 'initiatieven',
    bron: 'data/initiatieven/initiatieven.json',
  },
  netbeheerder_gemeente: {
    label: 'Netbeheerder × gemeente',
    registerrij: 'Netbeheerder × gemeente',
    entiteit: 'gebied',
    subjectmodule: 'netbeheerder',
    bron: 'data/bewijs/netbeheerders.json',
  },
  provincie: {
    label: 'Provincie',
    registerrij: 'Provincie',
    entiteit: 'gebied',
    subjectmodule: 'gebied',
    bron: 'data/geo/provincies.json',
  },
  /* ------------------------------------------------------------------------
     FAMILIE 10 EN 11 · DE TWEE SOORTEN DIE §23 NOEMT EN DIE HIER ONTBRAKEN

     §23 vraagt landingspagina's voor zeven soorten: gemeenten, WOONPLAATSEN,
     bedrijventerreinen, netgebieden, lokale initiatieven, VASTGOEDTYPEN en
     lokale energieproblematiek. Van die zeven hadden woonplaats en
     vastgoedtype geen familie, en daarmee kon de engine over die twee niets
     zeggen — ook niet dat zij niet mogen. Een soort zonder familie is geen
     weigering maar een blinde vlek, en dat is het verschil dat deze twee
     dichten.

     BEIDE KOMEN ER MET DE REGISTERRIJ DIE ER WERKELIJK VOOR STAAT, en die
     rijen zijn niet positief. Dat is de uitkomst en niet een tekort:
       · woonplaats — het entiteitregister draagt GEEN rij voor een woonplaats
         of een plaatsnaam. `registerrij: null` geeft dus ADVIES.ONGEMETEN en
         P1 weigert met de reden dat de zoekvraag voor deze soort nooit is
         gemeten. Precies dat is er met de geografische as misgegaan.
       · vastgoedtype — het register draagt 'Energielabel per gebouwtype en
         EP-Online als databron' en zet die op UITSTELLEN. Dat is de rij die
         over een gebouwTYPE gaat; 'Commercieel vastgoedobject / adres (eigen
         projectobjecten)' staat op PROEF maar gaat over één OBJECT en niet
         over een type, en die rij hier gebruiken zou een gunstiger advies
         lenen van een andere entiteitsoort.
     ------------------------------------------------------------------------ */
  woonplaats: {
    label: 'Woonplaats',
    registerrij: null,
    entiteit: 'gebied',
    subjectmodule: 'gebied',
    bron: 'data/geo/plaatsresolutie.json',
  },
  vastgoedtype: {
    label: 'Vastgoedtype',
    registerrij: 'Energielabel per gebouwtype en EP-Online als databron',
    entiteit: 'pand',
    /* De modulesleutel uit scripts/rapport/modules.mjs die het GEBOUW draagt;
       `gebouw` bestaat daar niet, `gebouwkenmerken` wel. */
    subjectmodule: 'gebouwkenmerken',
    bron: 'VASTGOEDTYPEN uit scripts/rapport/contracten.mjs',
  },
});

/**
 * Van de familie van een transportvorm naar de rij in het entiteitregister.
 *
 * STRENG EN LETTERLIJK. `opslag` en `zonbalans` staan er niet in: het register
 * noemt geen enkele rij waarin een opslag- of terugleverregeling van een
 * netbeheerder als entiteitsoort is getoetst. Dan is de zoekvraag ernaar niet
 * gemeten, en dan weigert de poort. Dat is geen oordeel over die regelingen —
 * het is de weigering om opnieuw te bouwen zonder meting.
 */
export const TRANSPORTVORM_REGISTERRIJ = Object.freeze({
  ato: 'Non-firm ATO en flexibele transportcontracten per netbeheerder (zelfbedacht)',
  blokstroom: 'EIGEN KANDIDAAT B: contractvorm x netbeheerder (GTO, G-CBC, GDS, VVTR)',
  reststroom: 'EIGEN KANDIDAAT B: contractvorm x netbeheerder (GTO, G-CBC, GDS, VVTR)',
  gto: 'EIGEN KANDIDAAT B: contractvorm x netbeheerder (GTO, G-CBC, GDS, VVTR)',
  congestiemanagement: 'NIEUW: Netbeheerprocedure x netbeheerder (non-firm ATO, GTV, congestiemanagement, capaciteitsbeperkingscontract, verzwaring, traforuimte, bouwaansluiting)',
  cbc: 'NIEUW: Netbeheerprocedure x netbeheerder (non-firm ATO, GTV, congestiemanagement, capaciteitsbeperkingscontract, verzwaring, traforuimte, bouwaansluiting)',
  csc: 'NIEUW: Netbeheerprocedure x netbeheerder (non-firm ATO, GTV, congestiemanagement, capaciteitsbeperkingscontract, verzwaring, traforuimte, bouwaansluiting)',
  redispatch: 'NIEUW: Netbeheerprocedure x netbeheerder (non-firm ATO, GTV, congestiemanagement, capaciteitsbeperkingscontract, verzwaring, traforuimte, bouwaansluiting)',
  maatschappelijk_prioriteren: 'NIEUW: Netbeheerprocedure x netbeheerder (non-firm ATO, GTV, congestiemanagement, capaciteitsbeperkingscontract, verzwaring, traforuimte, bouwaansluiting)',
  opslag: null,
  zonbalans: null,
});

/**
 * Van de sleutel van een verplichting naar de rij in het entiteitregister.
 *
 * Even streng. Het register noemt `Laadpuntverplichting bestaande
 * niet-woongebouwen`; dat is NIET de laadpuntverplichting bij nieuwbouw en ook
 * niet die bij een ingrijpende renovatie. Het noemt `Energiebesparingsplicht en
 * informatieplicht`; dat is niet de onderzoeksplicht, die een derde,
 * afzonderlijke verplichting is. Het noemt `EED-auditplicht`; dat is niet de
 * eis van een energiebeheersysteem boven 85 TJ. Die vier staan hieronder dus op
 * null en hun kandidaten worden geweigerd met de reden dat hun zoekvraag niet
 * gemeten is.
 */
export const VERPLICHTING_REGISTERRIJ = Object.freeze({
  energiebesparingsplicht_activiteit: 'Energiebesparingsplicht en informatieplicht (deadline 1 december 2027)',
  energiebesparingsplicht_gebouw: 'Energiebesparingsplicht en informatieplicht (deadline 1 december 2027)',
  informatieplicht_energiebesparing: 'Energiebesparingsplicht en informatieplicht (deadline 1 december 2027)',
  onderzoeksplicht_energiebesparing: null,
  label_c_kantoor: 'Energielabel C voor kantoren',
  energielabel_bij_transactie: null,
  laadpunt_bestaand_gebouw: 'Laadpuntverplichting bestaande niet-woongebouwen (EPBD IV / Bbl)',
  laadpunten_nieuwbouw: null,
  laadpunten_ingrijpende_renovatie: null,
  eed_energie_audit: 'EED-auditplicht',
  energiebeheersysteem_herziene_eed: null,
  rapportage_werkgebonden_personenmobiliteit: null,
  co2_grenswaarde_werkgebonden_mobiliteit: null,
});

/* De twee statussen waarvan `netbeheerder-intelligence.mjs` zegt dat zij
   suggereren dat een klant er vandaag iets mee kan. Diezelfde twee, hier
   opnieuw opgeschreven omdat de set daar niet geëxporteerd is; de toets houdt
   vast dat het precies deze twee zijn. */
export const STATUS_DRAAGT_AANBOD = new Set([VORMSTATUS.BESCHIKBAAR, VORMSTATUS.VOORWAARDELIJK]);

/**
 * Een GENOEMD BEDRAG, en niet het woord euro.
 *
 * GEMETEN ONDERSCHEID. De eerste versie was `/(?:€|\beuro\b|\bEUR\b)/i` en die
 * wierp ook dit gegeven weg: "De prijs in euro per MWh die u vraagt" — een veld
 * dat de KLANT moet aanleveren, zonder enig bedrag erin. Daarmee verdween een
 * echt gegeven van de pagina om een reden die er niet was. Wat hier weg moet is
 * een bedrag dat WIJ noemen, bijvoorbeeld "indicatieve aanpassingskosten van
 * 1.500 euro" bij ZonBalans. Dus: een cijfer naast de munt, niet de munt alleen.
 */
export const GELDBEDRAG = /(?:€\s*\d|\d[\d.,]*\s*(?:euro|EUR)\b)/i;

/** `let_op`-regels zonder genoemd bedrag. Zie de kop. */
function schoneLetOp(lijst) {
  return (lijst || []).filter((r) => !GELDBEDRAG.test(String(r)));
}

/* ============================================================================
   FAMILIE 1 · NETBEHEERDER ALS VERZORGINGSGEBIED
   ========================================================================== */

export function netbeheerders() {
  const reg = laadRegister();
  const bewijs = laadBewijsregister();
  const gemeentenLijst = gemeentelijst();
  const uit = [];

  for (const nb of reg.netbeheerders || []) {
    /* Het werkgebied komt uit het BEWIJSREGISTER en niet uit een aanname. Alleen
       gemeenten waarvan de meting EENDUIDIG is tellen mee: bij OVERWEGEND of
       VERDEELD mag deze netbeheerder niet als DE netbeheerder van die gemeente
       worden genoemd — dat is de regel uit netbeheerder-intelligence.mjs en uit
       `_zekerheid_klassen` in het bewijsregister zelf. */
    const eenduidig = [];
    const overig = [];
    for (const [code, rij] of Object.entries(bewijs.per_gemeente || {})) {
      if (rij.netbeheerder !== nb.register_label) continue;
      (rij.zekerheid === 'EENDUIDIG' ? eenduidig : overig).push(code);
    }
    const provincies = new Set();
    for (const code of eenduidig) {
      const g = gemeentenLijst.find((x) => x.gemeentecode === code);
      if (g?.provincie) provincies.add(g.provincie);
    }

    const vormen = (reg.transportvormen || []).filter(
      (v) => Array.isArray(v.netbeheerders) && v.netbeheerders.includes(nb.sleutel)
    );
    const metAanbod = vormen.filter((v) => STATUS_DRAAGT_AANBOD.has(v.status));

    const feiten = [];
    if (eenduidig.length) {
      feiten.push(`${nb.naam} is in ${eenduidig.length} van de ${Object.keys(bewijs.per_gemeente || {}).length} gemeenten de enige gemeten netbeheerder voor elektriciteit`);
    }
    if (provincies.size) {
      feiten.push(`het eenduidige werkgebied van ${nb.register_label} ligt in ${tel(provincies.size, 'provincie', 'provincies')}: ${[...provincies].sort().join(', ')}`);
    }
    if (overig.length) {
      feiten.push(`in ${tel(overig.length, 'gemeente', 'gemeenten')} is ${nb.register_label} wel gemeten maar niet eenduidig; daar mag geen enkele netbeheerder als DE netbeheerder worden genoemd`);
    }
    if (metAanbod.length) {
      feiten.push(`voor ${nb.register_label} zijn ${metAanbod.length} transportvormen gemeten met de status BESCHIKBAAR of VOORWAARDELIJK: ${metAanbod.map((v) => v.naam).join('; ')}`);
    }
    /* DE BENODIGDE GEGEVENS PER VORM STAAN HIER MET OPZET NIET.
       Eerst stonden ze er wel, en dat leverde een gemeten defect op: de
       overzichtspagina van een netbeheerder werd dan de SOM van al haar
       vormpagina's en overlapte er dus met elke afzonderlijke vorm. De
       uniciteitspoort weigerde daardoor zes van de zeven netbeheerderpagina's —
       terecht, want een pagina die alleen herhaalt wat elders al staat, voegt
       niets toe. Wat deze pagina WEL draagt, zijn de aggregaten die op geen
       enkele vormpagina staan: het werkgebied, de verdeling over statussen en
       de soorten gebiedsbeperking. De vormpagina's dragen de details. */
    const perStatus = {};
    const perGeosoort = {};
    for (const v of vormen) {
      perStatus[v.status] = (perStatus[v.status] || 0) + 1;
      const gs = v.geografische_beschikbaarheid?.soort || 'ONBEKEND';
      perGeosoort[gs] = (perGeosoort[gs] || 0) + 1;
    }
    if (vormen.length) {
      feiten.push(`de ${vormen.length} gemeten vormen van ${nb.register_label} verdelen zich over de statussen ${Object.entries(perStatus).map(([s, n]) => `${s} (${n})`).join(', ')}`);
      feiten.push(`hun gebiedsbeperking is van de soort ${Object.entries(perGeosoort).map(([s, n]) => `${s} (${n})`).join(', ')}`);
      const verouderde = vormen.filter((v) => isVerouderd(v));
      if (verouderde.length) {
        feiten.push(`${verouderde.length} van die ${vormen.length} vormen is volgens onze eigen verouderingsregel niet actueel: ${verouderde.map((v) => v.sleutel).join(', ')}`);
      }
    }

    uit.push({
      familie: 'netbeheerder',
      sleutel: nb.sleutel,
      label: nb.naam,
      kortLabel: nb.register_label || nb.naam,
      entiteit: FAMILIES.netbeheerder.entiteit,
      subjectmodule: FAMILIES.netbeheerder.subjectmodule,
      registerrij: FAMILIES.netbeheerder.registerrij,
      geografie: { niveau: 'land', naam: 'Nederland', plaats: null },
      product: ['aansluiting'],
      soort: nb.soort,
      aantal_gemeenten_eenduidig: eenduidig.length,
      aantal_gemeenten_niet_eenduidig: overig.length,
      aantal_vormen: vormen.length,
      aantal_vormen_met_aanbod: metAanbod.length,
      /* De NAMEN en niet alleen de tellingen. Zij zijn het enige wat deze
         netbeheerder van de andere zes onderscheidt, en de kannibalisatiepoort
         meet precies dat onderscheid. */
      vormen_met_aanbod: metAanbod.map((v) => v.naam),
      provincies: [...provincies].sort(),
      feiten,
      bronnen: [
        ...(nb.informatiebronnen || []).map((b) => ({
          naam: `${nb.register_label} — ${b.wat}`,
          url: b.url,
          opgehaald: b.opgehaald,
          http_status: b.http_status,
        })),
        {
          naam: bewijs.bron_netbeheergebieden,
          url: bewijs.bron_netbeheergebieden_url,
          licentie: bewijs.licentie_netbeheergebieden,
          opgehaald: bewijs.bron_datum,
        },
      ],
      waarschuwingen: nb.soort === 'landelijk'
        ? [`${nb.naam} is de landelijke netbeheerder en staat met opzet niet in het gemeenteregister: TenneT hoort nooit als "de netbeheerder van deze gemeente" in een document.`]
        : [],
    });
  }
  return uit;
}

/* ============================================================================
   FAMILIE 2 · TRANSPORTVORM
   ========================================================================== */

export function transportvormen() {
  const reg = laadRegister();
  const perSleutel = new Map((reg.netbeheerders || []).map((n) => [n.sleutel, n]));
  const uit = [];

  for (const v of reg.transportvormen || []) {
    const landelijk = v.landelijk === true;
    const nbs = Array.isArray(v.netbeheerders) ? v.netbeheerders : [];
    const namen = nbs.map((s) => perSleutel.get(s)?.register_label || s);
    const verouderd = verouderdWaarom(v);

    const feiten = [];
    feiten.push(v.naam);
    for (const g of v.benodigde_gegevens || []) feiten.push(g);
    if (namen.length) {
      feiten.push(`gemeten bij ${tel(namen.length, 'netbeheerder', 'netbeheerders')}: ${namen.join(', ')}`);
    }
    if ((v.niet_gemeten_voor || []).length) {
      feiten.push(`niet onderzocht voor: ${v.niet_gemeten_voor.map((s) => perSleutel.get(s)?.register_label || s).join(', ')}`);
    }

    /* `let_op` GAAT NAAR DE GRENZEN EN NIET NAAR DE FEITEN. Het zijn
       voorbehouden bij de meting — "de Netcode is in deze ronde NIET gelezen",
       "het jaartal staat er niet bij" — en die horen onder "Wat hier niet
       staat". Zij tellen dus ook niet mee voor de feitendrempel van poort P2. */
    const waarschuwingen = [...schoneLetOp(v.let_op)];
    if (landelijk) waarschuwingen.push(LANDELIJK_VOORBEHOUD);
    if (!STATUS_DRAAGT_AANBOD.has(v.status)) {
      waarschuwingen.push(`De status van deze vorm is ${v.status}. ${reg._statusbetekenis?.[v.status] || ''}`.trim());
    }
    if (verouderd.length) {
      waarschuwingen.push(`Verouderd: ${verouderd.map((r) => r.waarom).join('; ')}`);
    }
    if (v.geografische_beschikbaarheid?.soort === 'ONBEKEND') {
      waarschuwingen.push('Waar deze vorm geldt, is niet gemeten.');
    }

    uit.push({
      familie: 'transportvorm',
      sleutel: v.sleutel,
      label: v.naam,
      kortLabel: v.naam,
      entiteit: FAMILIES.transportvorm.entiteit,
      subjectmodule: FAMILIES.transportvorm.subjectmodule,
      registerrij: TRANSPORTVORM_REGISTERRIJ[v.familie] ?? null,
      geografie: { niveau: 'land', naam: 'Nederland', plaats: null },
      product: ['aansluiting', ...(v.familie === 'opslag' ? ['batterij'] : []),
        ...(v.familie === 'zonbalans' ? ['zon'] : [])],
      vormfamilie: v.familie,
      status: v.status,
      statusbetekenis: reg._statusbetekenis?.[v.status] || null,
      landelijk,
      aanvraagbaar: v.aanvraagbaar,
      netbeheerders: namen,
      geosoort: v.geografische_beschikbaarheid?.soort || 'ONBEKEND',
      aantal_voorwaarden_gemeten: (v.voorwaarden || []).length,
      benodigde_gegevens: v.benodigde_gegevens || [],
      verouderd: isVerouderd(v),
      verouderd_redenen: verouderd,
      feiten,
      bronnen: v.bron?.url
        ? [{
          naam: `${namen.join(', ') || 'landelijk'} — bronpagina van deze vorm`,
          url: v.bron.url,
          opgehaald: v.bron.opgehaald,
          http_status: v.bron.http_status,
          datum_bron: v.bron.datum_bron || null,
        }]
        : [],
      waarschuwingen,
    });
  }
  return uit;
}

/* ============================================================================
   FAMILIE 3 · WETTELIJKE VERPLICHTING
   ========================================================================== */

export function verplichtingen() {
  const reg = lees('data', 'wetgeving', 'verplichtingen.json');
  const uit = [];

  for (const v of reg.verplichtingen || []) {
    const criteria = Object.entries(v.toepassingscriteria || {});
    const feiten = [];
    feiten.push(v.naam);
    if (v.grondslag?.regeling && v.grondslag?.artikel) {
      feiten.push(`${v.grondslag.regeling}${v.grondslag.afkorting ? ` (${v.grondslag.afkorting})` : ''}, ${v.grondslag.artikel}, toestand ${v.grondslag.toestand}`);
    }
    for (const [sleutel, waarde] of criteria) {
      const toel = v.criteria_toelichting?.[sleutel];
      feiten.push(`${sleutel} = ${JSON.stringify(waarde)}${toel ? ` — ${toel}` : ''}`);
    }
    if (v.criteria_logica?.waarom) feiten.push(v.criteria_logica.waarom);
    /* `niet_vastgesteld` GAAT NIET IN `feiten`. Eerst stond het er wel, en dan
       verscheen "Het aantal parkeervakken bij dit gebouw. Er is in fase 1 geen
       register waaruit wij dat meten." onder de kop "De gemeten feiten" — een
       punt dat uitdrukkelijk NIET is vastgesteld, gepresenteerd als meting. Het
       hoort bij de grenzen, en het telt dus ook niet mee voor de drempel van
       poort P2. Zie `waarschuwingen` hieronder. */

    uit.push({
      familie: 'verplichting',
      sleutel: v.sleutel,
      label: v.naam,
      kortLabel: v.naam,
      entiteit: FAMILIES.verplichting.entiteit,
      subjectmodule: FAMILIES.verplichting.subjectmodule,
      registerrij: VERPLICHTING_REGISTERRIJ[v.sleutel] ?? null,
      geografie: { niveau: 'land', naam: 'Nederland', plaats: null },
      product: [],
      soort: v.soort,
      korte_omschrijving: v.korte_omschrijving || null,
      aantal_criteria: criteria.length,
      criteriasleutels: criteria.map(([k]) => k),
      aantal_niet_vastgesteld: (v.niet_vastgesteld || []).length,
      feiten,
      bronnen: [
        v.grondslag?.leesbare_url
          ? {
            naam: `${v.grondslag.regeling} ${v.grondslag.artikel}`,
            url: v.grondslag.leesbare_url,
            opgehaald: v.grondslag.opgehaald,
            http_status: v.grondslag.http_status,
            /* Gemeten en eerlijk: het register zegt zelf dat deze leesbare url
               niet is aangeroepen. Dat hoort op de pagina te staan en niet
               weggelaten te worden. */
            url_gemeten: v.grondslag.leesbare_url_gemeten === true,
          }
          : null,
        ...(v.aanvullende_bronnen || []).map((b) => ({
          naam: b.naam, url: b.url, opgehaald: b.opgehaald, http_status: b.http_status,
        })),
      ].filter(Boolean),
      waarschuwingen: (v.niet_vastgesteld || []).length
        ? [
          `Deze pagina is geen compliancebeoordeling. ${v.niet_vastgesteld.length === 1 ? 'Dit punt is' : `Deze ${v.niet_vastgesteld.length} punten zijn`} NIET vastgesteld:`,
          ...v.niet_vastgesteld,
        ]
        : ['Deze pagina is geen compliancebeoordeling.'],
    });
  }
  return uit;
}

/* ============================================================================
   DE GEBIEDSPROFIELEN — DE LAAG DIE §23 EN §24 BIJ NAAM NOEMEN
   ----------------------------------------------------------------------------
   `data/gebiedsprofielen/` draagt per gemeente een vooraf berekend profiel.
   Gemeten op 3 december 2026 uit `index.json`: 342 profielen, alle van de soort
   `gemeente`, jaargang 2026, 0 onleesbaar, elk met 4 gevulde velden.

   DE PROJECTIE WORDT NIET HIER GEMAAKT. `voorSeo()` in
   scripts/rapport/gebiedsprofielen/profiel.mjs doet dat al, en zij draagt twee
   poorten die een eigen projectie hier zou missen: `publiek: true` in het
   veldenboek ÉN `publiek: true` in RECHTEN voor de bron van dat veld. EP-Online
   en de capaciteitskaart staan daar op false, en zo'n veld hoort nooit op een
   gegenereerde pagina. Deze module roept die functie dus aan en kijkt niet zelf
   in `profiel.velden`.

   `leesProfiel()` KRIJGT EEN PADARGUMENT MEE, en dat is de naad die
   eindrapport.md:503 beschrijft: een module die zijn bron zonder pad leest, kan
   een bronversie uit een andere opslag nooit bereiken. Daarom reist
   `profielenmap` van `alleEntiteiten()` tot hier.
   ========================================================================== */

/**
 * De SEO-projectie van het gebiedsprofiel van één gemeente, of de reden dat er
 * geen is.
 *
 * Een ontbrekend profiel is NOOIT een lege uitkomst die als nul leest: de
 * uitkomst draagt `ok: false` met de reden, en de familie zet die reden onder
 * "Wat hier niet staat".
 */
export function gebiedsprofielVoor(gemeentecode, { profielenmap = GEBIEDSPROFIELENMAP, jaargang = 2026 } = {}) {
  return gebiedsprofielVoorGebied({
    soort: 'gemeente', identificatie: `GM${gemeentecode}`, jaargang, profielenmap,
  });
}

/* ============================================================================
   HETZELFDE, VOOR ELKE SOORT — EN WAAROM DAT NODIG WERD
   ----------------------------------------------------------------------------
   `gebiedsprofielVoor()` was op de GEMEENTE vastgelegd, en dat was juist zolang
   de profielmap alleen gemeenten droeg. Gemeten op 5 december 2026 draagt zij
   drie soorten: 342 gemeenten, 12 provincies en 4 netgebieden. Een functie die
   `GM${code}` samenstelt, kan die twee nieuwe soorten niet bereiken.

   DE OUDE NAAM BLIJFT, want hij heeft aanroepers in dit bestand en in de
   toetsen; hij is nu een omhulsel van één regel om deze functie.
   ========================================================================== */
export function gebiedsprofielVoorGebied({
  soort, identificatie, jaargang = 2026, profielenmap = GEBIEDSPROFIELENMAP,
} = {}) {
  const gebied = { soort, identificatie, jaargang };
  let r;
  try {
    r = leesProfiel(gebied, { wortel: profielenmap });
  } catch (e) {
    return { ok: false, waarom: `het gebiedsprofiel is niet te lezen: ${e.message}`, velden: [] };
  }
  if (!r?.ok || !r.profiel) {
    return {
      ok: false,
      waarom: `voor ${soort} ${identificatie} staat geen profiel in ${profielenmap}`
        + `${r?.waarom ? `: ${r.waarom}` : ''}`,
      velden: [],
    };
  }
  const seo = voorSeo(r.profiel);
  if (!seo.ok) return { ok: false, waarom: seo.waarom, velden: [] };
  return {
    ok: true,
    pad: r.pad,
    gebied: seo.gebied,
    peildatum: seo.peildatum,
    dataversie: seo.dataversie,
    velden: seo.velden,
    geweerd: seo.geweerd,
    credits: seo.credits,
    /* DE SAMENSTELLING VAN EEN SAMENGESTELD PROFIEL REIST MEE. Een provincie-
       of netgebiedprofiel is een SOM over gemeenteprofielen; loopt die som niet
       over alle gemeenten die het gebied raken, dan zijn de getallen een
       ondergrens en moet de kandidaat dat als waarschuwing dragen. Zonder dit
       veld zou een netgebiedpagina een som over 66 gemeenten presenteren als
       het hele netgebied. */
    samenstelling: r.profiel.samenstelling || null,
  };
}

/* Een getal met zijn eenheid, in Nederlandse schrijfwijze. Een pagina die
   '119223 panden' schrijft, leest als een pagina die haar eigen cijfer niet
   heeft bekeken. */
const NL = new Intl.NumberFormat('nl-NL');
const cijfer = (v, eenheid) => (typeof v === 'number'
  ? `${NL.format(v)}${eenheid ? ` ${eenheid}` : ''}`
  : `${v}${eenheid ? ` ${eenheid}` : ''}`);

/**
 * De gemeten velden van een gebiedsprofiel als feiten, en zijn bronnen als
 * bronnen met een peildatum.
 *
 * DE PEILDATUM GAAT MEE ALS `opgehaald`. Zonder die datum weigert de
 * actualiteitspoort P8 de kandidaat met "de bron draagt geen ophaaldatum" — en
 * dat deed zij, gemeten op 3 december 2026, voor alle vier gemeentekandidaten.
 */
function profielFeitenEnBronnen(profiel) {
  const feiten = [];
  const bronnen = [];
  if (!profiel.ok) return { feiten, bronnen };
  for (const v of profiel.velden) {
    feiten.push(`${v.titel}: ${cijfer(v.waarde, v.eenheid)} — ${v.dekking}`);
  }
  const perBron = new Map();
  for (const v of profiel.velden) {
    if (!perBron.has(v.bron)) {
      perBron.set(v.bron, {
        credit: v.credit, peildatum: v.peildatum, url: v.bron_url || null, velden: [],
      });
    }
    perBron.get(v.bron).velden.push(v.sleutel);
  }
  for (const [naam, b] of perBron) {
    bronnen.push({
      naam: `${naam} — ${b.velden.join(', ')} uit het gebiedsprofiel`,
      /* DE URL KOMT UIT HET PROFIEL EN STOND HIER OP `null`, EN DAT WEIGERDE
         TWAALF KANDIDATEN. Poort P2_EIGEN_INHOUD eist dat ten minste één bron
         zowel een url als een ophaaldatum draagt; alle twaalf provincies
         vielen daarop om. De SEO-projectie draagt sinds 5 december 2026
         `bron_url`, afgeleid uit het gemeten ENDPOINT van de route in
         bronmeting.mjs — niet verzonnen, en `null` zodra dat endpoint een
         lokaal bestandspad is. */
      url: b.url || null,
      opgehaald: b.peildatum || profiel.peildatum,
      licentie: b.credit || null,
      gebiedsprofiel: profiel.dataversie,
    });
  }
  return { feiten, bronnen };
}

/* ============================================================================
   FAMILIE 4 TOT 9 · DE FAMILIES DIE ER STAAN OM GEWEIGERD TE WORDEN
   ----------------------------------------------------------------------------
   Elk met een deterministische steekproef, zodat de pilot elke keer dezelfde
   kandidaten oplevert. `maxPerFamilie` snijdt de lijst af; de volgorde is
   alfabetisch op sleutel en niet toevallig.
   ========================================================================== */

export function gemeenten({ max = 4, profielenmap = GEBIEDSPROFIELENMAP } = {}) {
  const lijst = gemeentelijst().slice().sort((a, b) => a.slug.localeCompare(b.slug));
  const bewijs = laadBewijsregister();
  const geo = lees('data', 'geo', 'gemeenten.json');
  return lijst.slice(0, max).map((g) => {
    const nb = bewijs.per_gemeente?.[g.gemeentecode];
    const feiten = [`gemeente ${g.naam}, gemeentecode ${g.gemeentecode}, provincie ${g.provincie}`];
    if (nb?.netbeheerder) feiten.push(`netbeheerder elektriciteit: ${nb.netbeheerder} (${nb.zekerheid})`);

    const profiel = gebiedsprofielVoor(g.gemeentecode, { profielenmap });
    const uitProfiel = profielFeitenEnBronnen(profiel);
    feiten.push(...uitProfiel.feiten);

    const waarschuwingen = [];
    if (!profiel.ok) waarschuwingen.push(`Geen gebiedsprofiel: ${profiel.waarom}`);
    for (const w of profiel.geweerd || []) {
      waarschuwingen.push(`Het veld ${w.veld} uit het gebiedsprofiel staat hier niet: ${w.waarom}`);
    }

    return {
      familie: 'gemeente',
      sleutel: g.slug,
      label: g.naam,
      kortLabel: g.naam,
      entiteit: FAMILIES.gemeente.entiteit,
      subjectmodule: FAMILIES.gemeente.subjectmodule,
      registerrij: FAMILIES.gemeente.registerrij,
      geografie: { niveau: 'gemeente', naam: g.naam, plaats: null },
      product: ['zon', 'batterij', 'laden', 'aansluiting'],
      gemeentecode: g.gemeentecode,
      provincie: g.provincie,
      provincie_slug: g.provincie_slug,
      gebiedsprofiel: profiel.ok
        ? { dataversie: profiel.dataversie, peildatum: profiel.peildatum, velden: profiel.velden.length }
        : null,
      feiten,
      /* DE BRON VAN HET GEMEENTEREGISTER DRAAGT ZIJN EIGEN OPHAALDATUM, en die
         stond hier eerder niet. `data/geo/gemeenten.json` noemt bovenaan `bron`
         en `ophaaldatum`; de familie gaf alleen de bestandsnaam door en gooide
         de datum weg. Gevolg, gemeten: poort P8 weigerde deze kandidaat met "de
         bron draagt geen ophaaldatum" terwijl de datum in het bestand stond. */
      bronnen: [
        { naam: geo.bron || 'data/geo/gemeenten.json', url: null, opgehaald: geo.ophaaldatum || null },
        ...uitProfiel.bronnen,
      ],
      waarschuwingen,
    };
  });
}

export function gemeenteProducten({ max = 4, profielenmap = GEBIEDSPROFIELENMAP } = {}) {
  /* Vier combinaties, elk met een andere gemeente en een ander product, zodat
     niet één gemeente de uitkomst bepaalt. */
  const producten = ['batterij', 'laden', 'zon', 'ems'];
  return gemeenten({ max, profielenmap }).map((g, i) => {
    const product = producten[i % producten.length];
    return {
      ...g,
      familie: 'gemeente_product',
      sleutel: `${g.sleutel}-${product}`,
      label: `${g.label} · ${product}`,
      kortLabel: `${g.label} · ${product}`,
      registerrij: FAMILIES.gemeente_product.registerrij,
      product: [product],
      productsleutel: product,
      feiten: [...g.feiten, `product ${product} in ${g.label}`],
    };
  }).slice(0, max);
}

export function bedrijventerreinen({ max = 3 } = {}) {
  const bron = lees('data', 'bewijs', 'bedrijventerreinen.json');
  const gem = gemeentelijst();
  const codes = Object.keys(bron.per_gemeente || {}).sort();
  const uit = [];
  for (const code of codes) {
    if (uit.length >= max) break;
    const rij = bron.per_gemeente[code];
    const g = gem.find((x) => x.gemeentecode === code);
    if (!g) continue;
    /* `per_gemeente[code]` IS de lijst terreinen en niet een object met een
       veld `terreinen`. Gemeten op data/bewijs/bedrijventerreinen.json:
       elke waarde is een array van {rin, naam, jaar, ha_bruto, ha_netto,
       ha_uitgeefbaar, type}. */
    const terreinen = Array.isArray(rij) ? rij : (Array.isArray(rij?.terreinen) ? rij.terreinen : []);
    const feiten = [`gemeente ${g.naam} heeft ${tel(terreinen.length, 'bedrijventerrein', 'bedrijventerreinen')} in IBIS`];
    for (const t of terreinen.slice(0, 5)) {
      feiten.push(typeof t === 'string'
        ? t
        : `${t.naam} (RIN ${t.rin}), ${t.ha_netto} ha netto, peiljaar ${t.jaar}`);
    }
    uit.push({
      familie: 'bedrijventerrein',
      sleutel: g.slug,
      label: `Bedrijventerreinen in ${g.naam}`,
      kortLabel: g.naam,
      entiteit: FAMILIES.bedrijventerrein.entiteit,
      subjectmodule: FAMILIES.bedrijventerrein.subjectmodule,
      registerrij: FAMILIES.bedrijventerrein.registerrij,
      geografie: { niveau: 'terrein', naam: g.naam, plaats: null },
      product: ['collectief', 'aansluiting'],
      gemeentecode: code,
      feiten,
      bronnen: [{ naam: bron.bron, url: bron.bron_url, licentie: bron.licentie, opgehaald: bron.bron_datum }],
      waarschuwingen: [],
    });
  }
  return uit;
}

/**
 * De SEO-projectie van het initiatievenregister.
 *
 * HIER STOND `lees('data', 'initiatieven', 'initiatieven.json')`, EN DAARMEE
 * LAS DE SEO-KANT HET REGISTER ZONDER ZIJN POORTEN. `laadInitiatieven()` in
 * scripts/rapport/initiatieven.mjs doet drie dingen die een rauwe JSON.parse
 * niet doet: hij eist een `versie` (zonder registerversie is een uitkomst niet
 * te verantwoorden), hij weigert een dubbele sleutel, en hij laat elk
 * initiatief langs `keurLijst()` — de acht poorten die onder meer een bron met
 * URL, ophaaldatum en HTTP-status afdwingen. De rapportagekant gebruikte die
 * poorten wel, de publicatiekant niet; de publicatiekant is juist de kant
 * waar een ongekeurd gegeven naar buiten gaat.
 *
 * EEN ONGELDIG REGISTER GOOIT NU, EN DAT IS DE BEDOELING. Een SEO-bouw die
 * doorloopt op een register dat zijn eigen poorten niet haalt, publiceert
 * gegevens waarvan niemand de herkomst heeft gecontroleerd. Liever een bouw
 * die stopt met de reden erbij.
 */
export function initiatieven({ max = 3 } = {}) {
  const bron = laadInitiatieven();
  return (bron.initiatieven || []).slice(0, max).map((i) => ({
    familie: 'initiatief',
    sleutel: i.sleutel,
    label: i.naam.length > 90 ? `${i.naam.slice(0, 90)}…` : i.naam,
    kortLabel: `${i.soort} in ${i.locatie?.gemeentenaam || 'onbekend gebied'}`,
    entiteit: FAMILIES.initiatief.entiteit,
    subjectmodule: FAMILIES.initiatief.subjectmodule,
    registerrij: FAMILIES.initiatief.registerrij,
    geografie: {
      niveau: 'gemeente',
      naam: i.locatie?.gemeentenaam || null,
      plaats: i.locatie?.plaats || null,
    },
    product: i.relevante_oplossingen || [],
    status: i.status,
    feiten: [
      i.naam,
      `soort ${i.soort}, status ${i.status}, publicatiedatum ${i.publicatiedatum}`,
    ],
    bronnen: [{
      naam: i.bron?.naam, url: i.bron?.url, opgehaald: i.bron?.opgehaald,
      http_status: i.bron?.http_status, licentie: bron.licentie,
    }],
    waarschuwingen: [
      bron._tier,
    ].filter(Boolean),
  }));
}

export function netbeheerderGemeenten({ max = 3 } = {}) {
  const bewijs = laadBewijsregister();
  const gem = gemeentelijst().slice().sort((a, b) => a.slug.localeCompare(b.slug));
  const uit = [];
  for (const g of gem) {
    if (uit.length >= max) break;
    const rij = bewijs.per_gemeente?.[g.gemeentecode];
    if (!rij?.netbeheerder) continue;
    uit.push({
      familie: 'netbeheerder_gemeente',
      sleutel: `${rij.netbeheerder.toLowerCase()}-${g.slug}`,
      label: `${rij.netbeheerder} in ${g.naam}`,
      kortLabel: `${rij.netbeheerder} · ${g.naam}`,
      entiteit: FAMILIES.netbeheerder_gemeente.entiteit,
      subjectmodule: FAMILIES.netbeheerder_gemeente.subjectmodule,
      registerrij: FAMILIES.netbeheerder_gemeente.registerrij,
      geografie: { niveau: 'gemeente', naam: g.naam, plaats: null },
      product: ['aansluiting'],
      feiten: [
        `${rij.netbeheerder} is in ${g.naam} de gemeten netbeheerder voor elektriciteit (${rij.zekerheid})`,
      ],
      bronnen: [{
        naam: bewijs.bron_netbeheergebieden, url: bewijs.bron_netbeheergebieden_url,
        licentie: bewijs.licentie_netbeheergebieden, opgehaald: bewijs.bron_datum,
      }],
      waarschuwingen: [],
    });
  }
  return uit;
}

export function provincies({ max = 2, profielenmap = GEBIEDSPROFIELENMAP } = {}) {
  const bron = lees('data', 'geo', 'provincies.json');
  const lijst = (bron.provincies || []).slice().sort((a, b) => a.slug.localeCompare(b.slug));
  return lijst.slice(0, max).map((p) => {
    /* ======================================================================
       HIER STOND DAT ER GEEN PROVINCIEPROFIEL BESTAAT, EN DAT IS VERJAARD
       ----------------------------------------------------------------------
       De vorige versie droeg een vaste waarschuwing met deze grond: "gemeten
       op 3 december 2026 draagt data/gebiedsprofielen/index.json 342 profielen
       en alle 342 zijn van de soort gemeente". Die meting was juist en is op
       5 december 2026 ONJUIST GEWORDEN: de index draagt nu 358 profielen,
       waarvan 12 van de soort `provincie`, gebouwd door
       scripts/rapport/gebiedsprofielen/samenstelling.mjs met
       `voegProfielenSamen()`.

       Een vaste waarschuwing die een gemeten stand vastlegt, wordt daarmee een
       ONWARE zin op de pagina — en zij weigerde deze familie op
       P2_EIGEN_INHOUD, want zonder profielfeiten draagt een provinciepagina
       alleen haar naam. Gemeten vóór deze wijziging: alle 12 provincies
       geweigerd op P2_EIGEN_INHOUD.

       DE WAARSCHUWING IS NU VOORWAARDELIJK en komt uit de UITKOMST: is er geen
       profiel, dan zegt zij dat met de reden die de leeslaag teruggeeft; is de
       som over de gemeenten niet volledig, dan zegt zij dat de getallen een
       ondergrens zijn. Dat laatste komt uit `samenstelling.waarschuwing` van
       het profiel zelf en wordt hier niet opnieuw bedacht.
       ====================================================================== */
    const profiel = gebiedsprofielVoorGebied({
      soort: 'provincie', identificatie: p.provinciecode, profielenmap,
    });
    const uitProfiel = profielFeitenEnBronnen(profiel);

    const waarschuwingen = [];
    if (!profiel.ok) {
      waarschuwingen.push(`Geen gebiedsprofiel voor deze provincie: ${profiel.waarom}`);
    }
    if (profiel.samenstelling?.waarschuwing) {
      waarschuwingen.push(profiel.samenstelling.waarschuwing);
    }
    /* DE BOUWJAARVERDELING IS NIET OPGETELD, en dat hoort op de pagina te
       staan: `voegProfielenSamen()` weigert een verdeling op te tellen omdat
       het verschil stil in de som schuift zodra één gemeente een restpost
       mist. Die reden komt uit het profiel en niet uit deze module. */
    for (const n of profiel.samenstelling?.niet_samengevoegd || []) {
      waarschuwingen.push(`Niet opgeteld over de gemeenten: ${n.veld} — ${n.waarom}`);
    }
    for (const w of profiel.geweerd || []) {
      waarschuwingen.push(`Het veld ${w.veld} uit het gebiedsprofiel staat hier niet: ${w.waarom}`);
    }

    return {
      familie: 'provincie',
      sleutel: p.slug,
      label: p.naam,
      kortLabel: p.naam,
      entiteit: FAMILIES.provincie.entiteit,
      subjectmodule: FAMILIES.provincie.subjectmodule,
      registerrij: FAMILIES.provincie.registerrij,
      geografie: { niveau: 'provincie', naam: p.naam, plaats: null },
      product: ['zon', 'batterij', 'laden', 'aansluiting'],
      provinciecode: p.provinciecode,
      gebiedsprofiel: profiel.ok
        ? {
          dataversie: profiel.dataversie,
          peildatum: profiel.peildatum,
          velden: profiel.velden.length,
          leden_meegeteld: profiel.samenstelling?.leden_meegeteld ?? null,
          leden_aangeboden: profiel.samenstelling?.leden_aangeboden ?? null,
        }
        : null,
      feiten: [
        `provincie ${p.naam}, provinciecode ${p.provinciecode}`,
        ...(profiel.samenstelling
          ? [`dit profiel is een som over ${profiel.samenstelling.leden_meegeteld} van de `
            + `${profiel.samenstelling.leden_aangeboden} gemeenteprofielen van deze provincie`]
          : []),
        ...uitProfiel.feiten,
      ],
      /* Zelfde correctie als bij de gemeentefamilie: het bestand draagt `bron` en
         `ophaaldatum` en die gingen verloren. */
      bronnen: [
        { naam: bron.bron || 'data/geo/provincies.json', url: null, opgehaald: bron.ophaaldatum || null },
        ...uitProfiel.bronnen,
      ],
      waarschuwingen,
    };
  });
}

/* ============================================================================
   FAMILIE 10 · WOONPLAATS
   ----------------------------------------------------------------------------
   `data/geo/plaatsresolutie.json` draagt de plaatsnamen uit
   scripts/projecten.json, opgelost naar de gemeente waarin zij liggen. Gemeten
   op 3 december 2026: 12 resoluties, bron PDOK Locatieserver v3_1, opgehaald
   2026-10-10.

   ALLEEN EEN OPGELOSTE PLAATS. Een rij met status anders dan OPGELOST draagt
   geen gemeentecode, en zonder gemeentecode is er geen gebied waarover iets te
   zeggen valt. Die rijen worden dus overgeslagen en niet met een lege
   gemeentenaam doorgelaten.

   DE PLAATS DIE ZELF EEN GEMEENTE IS, DRAAGT DAT ALS FEIT. Het register zegt
   het met `plaats_is_gemeente`, en dat verschil bepaalt of een pagina over de
   plaats iets anders kan zeggen dan de gemeentepagina — anders is het dezelfde
   pagina onder een tweede URL, en dat is precies wat de kannibalisatiepoort
   hoort te weigeren.
   ========================================================================== */

export function woonplaatsen({ max = 3, profielenmap = GEBIEDSPROFIELENMAP } = {}) {
  const bron = lees('data', 'geo', 'plaatsresolutie.json');
  const opgelost = (bron.resoluties || [])
    .filter((r) => r.status === 'OPGELOST' && r.gemeentecode)
    .slice()
    .sort((a, b) => String(a.plaats).localeCompare(String(b.plaats)));

  return opgelost.slice(0, max).map((r) => {
    const profiel = gebiedsprofielVoor(r.gemeentecode, { profielenmap });
    const uitProfiel = profielFeitenEnBronnen(profiel);
    const feiten = [
      `woonplaats ${r.plaats} ligt in de gemeente ${r.gemeentenaam} (gemeentecode ${r.gemeentecode}), provincie ${r.provincienaam}`,
      r.plaats_is_gemeente
        ? `${r.plaats} is zelf ook de naam van de gemeente`
        : `${r.plaats} is een woonplaats binnen een gemeente met een andere naam`,
      `het register vond deze plaats als ${r.treffer_type} met de treffer ${r.treffer}`,
      ...uitProfiel.feiten,
    ];
    const waarschuwingen = [
      'Deze cijfers gaan over de hele GEMEENTE en niet over de woonplaats: de gebiedsprofielen '
      + 'worden per gemeente berekend en er is geen profiel per woonplaats.',
    ];
    if (!profiel.ok) waarschuwingen.push(`Geen gebiedsprofiel: ${profiel.waarom}`);

    return {
      familie: 'woonplaats',
      sleutel: slugify(r.plaats),
      label: r.plaats,
      kortLabel: r.plaats,
      entiteit: FAMILIES.woonplaats.entiteit,
      subjectmodule: FAMILIES.woonplaats.subjectmodule,
      registerrij: FAMILIES.woonplaats.registerrij,
      geografie: { niveau: 'plaats', naam: r.gemeentenaam, plaats: r.plaats },
      product: ['zon', 'batterij', 'laden', 'aansluiting'],
      gemeentecode: r.gemeentecode,
      gemeentenaam: r.gemeentenaam,
      provincie: r.provincienaam,
      plaats_is_gemeente: r.plaats_is_gemeente === true,
      gebiedsprofiel: profiel.ok
        ? { dataversie: profiel.dataversie, peildatum: profiel.peildatum, velden: profiel.velden.length }
        : null,
      feiten,
      bronnen: [
        { naam: r.bron || bron.bron, url: r.bron_url || null, opgehaald: r.opgehaald || bron.ophaaldatum || null },
        ...uitProfiel.bronnen,
      ],
      waarschuwingen,
    };
  });
}

/* ============================================================================
   FAMILIE 11 · VASTGOEDTYPE
   ----------------------------------------------------------------------------
   `VASTGOEDTYPEN` in scripts/rapport/contracten.mjs is het contract van de
   rapportagemotor: per type het label, de rapport-entiteit en of het om
   collectief bezit gaat. Die tabel wordt hier gelezen en niet nagebouwd.

   DE FEITEN ZIJN DE CONTRACTEIGENSCHAPPEN EN GEEN BESCHRIJVING VAN HET TYPE.
   Een alinea over "wat een kantoorpand is" zou een tekst zijn die uit geen
   gemeten laag komt, en §23 verbiedt juist de generieke tekst met een naam
   erin. Wat hier staat is wat de motor van dit type weet: welke entiteit hij
   erbij hoort te gebruiken, of het type in de aanvraagreis bestaat, en of het
   collectief is.
   ========================================================================== */

export function vastgoedtypen({ max = 3 } = {}) {
  const sleutels = Object.keys(VASTGOEDTYPEN).slice().sort();
  const uit = [];
  for (const s of sleutels) {
    if (uit.length >= max) break;
    const t = VASTGOEDTYPEN[s];
    /* `gebied` en `portefeuille` zijn geen vastgoedTYPE maar een bereik; zij
       dragen entiteit `gebied` respectievelijk `portefeuille` en horen niet in
       een familie die over één pand gaat. */
    if (t.entiteit !== 'pand') continue;
    uit.push({
      familie: 'vastgoedtype',
      sleutel: s,
      label: t.label,
      kortLabel: t.label,
      entiteit: FAMILIES.vastgoedtype.entiteit,
      subjectmodule: FAMILIES.vastgoedtype.subjectmodule,
      registerrij: FAMILIES.vastgoedtype.registerrij,
      geografie: { niveau: 'land', naam: 'Nederland', plaats: null },
      product: ['zon', 'batterij', 'laden', 'aansluiting'],
      vastgoedtype: s,
      collectief: t.collectief === true,
      in_aanvraagreis: t.in_aanvraagreis !== false,
      feiten: [
        `het vastgoedtype ${t.label} hangt in de rapportagemotor aan de entiteit ${t.entiteit}`,
        t.collectief
          ? `${t.label} is in het contract als COLLECTIEF bezit gemerkt: meerdere eigenaren of gebruikers achter één aansluiting`
          : `${t.label} is in het contract niet als collectief bezit gemerkt`,
        t.in_aanvraagreis === false
          ? `${t.label} bestaat NIET als keuze in de aanvraagreis, dus kan een pagina dit type niet doorgeven`
          : `${t.label} bestaat als keuze in de aanvraagreis`,
      ],
      bronnen: [{
        naam: 'VASTGOEDTYPEN in scripts/rapport/contracten.mjs — eigen contract van de rapportagemotor',
        url: null,
        /* GEEN OPHAALDATUM, EN DAT IS GEEN NALATIGHEID. Dit is geen externe bron
           maar een tabel in deze repository; er is niets opgehaald. De
           actualiteitspoort weigert daar terecht op: een pagina die alleen op
           een interne tabel rust, heeft geen gemeten actualiteit. */
        opgehaald: null,
      }],
      waarschuwingen: [
        'Deze pagina draagt geen gegevens over een concreet pand. Het vastgoedtype is een '
        + 'contracteigenschap van de rapportagemotor en geen gemeten gebouw.',
      ],
    });
  }
  return uit;
}

/* ============================================================================
   ALLES BIJ ELKAAR
   ========================================================================== */

export const FAMILIEBOUWERS = Object.freeze({
  netbeheerder: () => netbeheerders(),
  transportvorm: () => transportvormen(),
  verplichting: () => verplichtingen(),
  gemeente: (o) => gemeenten(o),
  gemeente_product: (o) => gemeenteProducten(o),
  bedrijventerrein: (o) => bedrijventerreinen(o),
  initiatief: (o) => initiatieven(o),
  netbeheerder_gemeente: (o) => netbeheerderGemeenten(o),
  provincie: (o) => provincies(o),
  woonplaats: (o) => woonplaatsen(o),
  vastgoedtype: (o) => vastgoedtypen(o),
});

/**
 * Alle entiteiten, met hun advies uit het register erbij.
 *
 * @param {object} [opties]
 * @param {string[]} [opties.families] welke families; standaard alle elf.
 * @param {object} [opties.steekproef] per familie `{ max }`.
 * @param {string} [opties.profielenmap] de map met de gebiedsprofielen. DIT
 *        ARGUMENT IS DE NAAD UIT eindrapport.md:503: een module die zijn bron
 *        zonder pad leest, kan een bronversie uit een andere opslag nooit
 *        bereiken, en een toets kan er geen eigen profiel naast zetten.
 */
export function alleEntiteiten({
  families = Object.keys(FAMILIEBOUWERS),
  steekproef = {},
  profielenmap = GEBIEDSPROFIELENMAP,
} = {}) {
  const uit = [];
  for (const f of families) {
    const bouwer = FAMILIEBOUWERS[f];
    if (!bouwer) throw new Error(`onbekende familie '${f}'`);
    for (const e of bouwer({ profielenmap, ...(steekproef[f] || {}) })) {
      const { advies, rij } = adviesVoor(e.registerrij);
      uit.push({ ...e, advies, adviesrij: rij });
    }
  }
  return uit;
}
