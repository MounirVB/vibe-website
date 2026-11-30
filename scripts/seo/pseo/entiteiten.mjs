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

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..', '..');
export const ENTITEITREGISTERPAD = join(HIER, 'data', 'entiteitregister.json');

const lees = (...p) => JSON.parse(readFileSync(join(WORTEL, ...p), 'utf8'));

/**
 * Enkelvoud of meervoud. Een pagina die "1 netbeheerder(s)" schrijft, leest als
 * een pagina die zijn eigen cijfer niet heeft bekeken.
 */
const tel = (n, enkel, meer) => `${n} ${n === 1 ? enkel : meer}`;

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
   FAMILIE 4 TOT 9 · DE FAMILIES DIE ER STAAN OM GEWEIGERD TE WORDEN
   ----------------------------------------------------------------------------
   Elk met een deterministische steekproef, zodat de pilot elke keer dezelfde
   kandidaten oplevert. `maxPerFamilie` snijdt de lijst af; de volgorde is
   alfabetisch op sleutel en niet toevallig.
   ========================================================================== */

export function gemeenten({ max = 4 } = {}) {
  const lijst = gemeentelijst().slice().sort((a, b) => a.slug.localeCompare(b.slug));
  const bewijs = laadBewijsregister();
  return lijst.slice(0, max).map((g) => {
    const nb = bewijs.per_gemeente?.[g.gemeentecode];
    const feiten = [`gemeente ${g.naam}, gemeentecode ${g.gemeentecode}, provincie ${g.provincie}`];
    if (nb?.netbeheerder) feiten.push(`netbeheerder elektriciteit: ${nb.netbeheerder} (${nb.zekerheid})`);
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
      feiten,
      bronnen: [{ naam: 'data/geo/gemeenten.json', url: null }],
      waarschuwingen: [],
    };
  });
}

export function gemeenteProducten({ max = 4 } = {}) {
  /* Vier combinaties, elk met een andere gemeente en een ander product, zodat
     niet één gemeente de uitkomst bepaalt. */
  const producten = ['batterij', 'laden', 'zon', 'ems'];
  return gemeenten({ max }).map((g, i) => {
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

export function initiatieven({ max = 3 } = {}) {
  const bron = lees('data', 'initiatieven', 'initiatieven.json');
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

export function provincies({ max = 2 } = {}) {
  const bron = lees('data', 'geo', 'provincies.json');
  const lijst = (bron.provincies || []).slice().sort((a, b) => a.slug.localeCompare(b.slug));
  return lijst.slice(0, max).map((p) => ({
    familie: 'provincie',
    sleutel: p.slug,
    label: p.naam,
    kortLabel: p.naam,
    entiteit: FAMILIES.provincie.entiteit,
    subjectmodule: FAMILIES.provincie.subjectmodule,
    registerrij: FAMILIES.provincie.registerrij,
    geografie: { niveau: 'provincie', naam: p.naam, plaats: null },
    product: ['zon', 'batterij', 'laden', 'aansluiting'],
    feiten: [`provincie ${p.naam}`],
    bronnen: [{ naam: 'data/geo/provincies.json', url: null }],
    waarschuwingen: [],
  }));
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
});

/**
 * Alle entiteiten, met hun advies uit het register erbij.
 *
 * @param {object} [opties]
 * @param {string[]} [opties.families] welke families; standaard alle negen.
 * @param {object} [opties.steekproef] per familie `{ max }`.
 */
export function alleEntiteiten({ families = Object.keys(FAMILIEBOUWERS), steekproef = {} } = {}) {
  const uit = [];
  for (const f of families) {
    const bouwer = FAMILIEBOUWERS[f];
    if (!bouwer) throw new Error(`onbekende familie '${f}'`);
    for (const e of bouwer(steekproef[f] || {})) {
      const { advies, rij } = adviesVoor(e.registerrij);
      uit.push({ ...e, advies, adviesrij: rij });
    }
  }
  return uit;
}
