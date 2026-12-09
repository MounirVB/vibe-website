/* ============================================================================
   MODULE — HET BEDRIJVENTERREIN ZELF
   ----------------------------------------------------------------------------
   WAAROM DEZE MODULE BESTAAT, EN WAT ER ZONDER HAAR MIS WAS.

   Gemeten op 8 december 2026 met de rapportage-CLI: `--type gebied --gemeente
   Arnhem` en `--type bedrijventerrein --gemeente Arnhem` gaven een IDENTIEKE
   modulelijst — samenvatting, locatieprofiel, gebied, kansen, subsidies,
   infrastructuur, wetgeving, initiatieven, netbeheerder, praktijkcases,
   vervolgstappen. Elf namen, twee keer hetzelfde document met een andere
   omslag.

   DE OORZAAK ZAT IN DE ENGINE EN NIET IN DE MODULES. `VASTGOEDTYPEN` in
   contracten.mjs geeft `gebied` en `bedrijventerrein` beide `entiteit:
   'gebied'`, en de moduleselectie filterde uitsluitend op ENTITEIT. Daarmee
   stond de vlag `bedrijventerreinrapportage` in data/seo/vlaggen.json terecht
   UIT op G5_BELOFTE: *"een rapportage die zich bedrijventerreinrapportage
   noemt maar een gebiedsrapportage met een andere omslag is, belooft een
   afbakening die er niet is."*

   Deze module is die afbakening. Zij draait via de nieuwe filter `alleenBij`
   uitsluitend bij het vastgoedtype `bedrijventerrein`.

   ══ WAT ZIJ WEL ZEGT, EN OP WELKE DEKKING ═══════════════════════════════════

   Vier gemeten lagen, en elk met zijn eigen bereik. De getallen hieronder zijn
   zelf geteld op 8 december 2026 en staan hier omdat een lezer moet weten
   waarover deze module kan spreken:

     ibis-kenmerken.json    3.646 van 3.646 terreinen · 338 gemeenten
     terreingrenzen.json    3.641 van 3.646 (5 dragen in de bron geen geometrie)
     panden.json            3.641 records, 3.586 met panden > 0, 55 met een
                            GEMETEN nul (grens bestaat, geen pand erin)
     dakvlakken.json        op dit moment onvolledig; de ronde loopt nog, en de
                            bron zelf is ongelijk gevuld (de 3DBAG bevat alleen
                            panden met een geslaagde 3D-reconstructie)

   ══ EN WAT ZIJ MET OPZET NIET ZEGT — HET LAATSTE BLOK ═══════════════════════

   Dit is de helft die een rapportage onderscheidend maakt zonder te liegen.
   §3 van de dertiende opdracht noemt twintig gegevens; voor negen daarvan is
   er op TERREINniveau geen bron, en dat is per gegeven gemeten:

     bedrijfssectoren      CBS 81575NED is GEMEENTELIJK en het KvK-handels-
                           register mag niet; er is geen rechtmatige bron op
                           terreinniveau
     netbeheerder          data/bewijs/netbeheerders.json draagt scope
                           "NETBEHEERDERGEBIED, toegerekend aan GEMEENTELIJK"
     netcongestie          de capaciteitskaart is per PC6 gesleuteld en geen van
                           de 56 IBIS-attributen is een postcode, dus er is geen
                           sleutel om op te koppelen. Daarbij staat
                           PER_GEBRUIKSVORM.SEO_PAGINA op GEWEIGERD
     energie-infrastructuur  de enige infrastructuurvelden in IBIS gaan over
                           VERVOER (externe_bereikbaarheid, spoorontsluiting,
                           waterontsluiting), niet over energie
     lokale initiatieven   0 van de 10 initiatieven dragen `locatie.terrein`
     energy hubs           er is geen register
     batterij, zon, laden  er is geen bron die zegt wat er al STAAT; CBS 85005NED
                           kent de gemeente en niet het terrein
     EMS                   een opnamegegeven, geen registergegeven
     klimaatoplossingen    geen van de KANSREGELS noemt klimaat of warmtepomp

   EEN BLOK DAT DIT OPSOMT IS MEER WAARD DAN EEN BLOK DAT HET VERZINT. Een
   lezer die wil weten of hier congestie is, hoort te lezen dat dat op
   terreinniveau niet te zeggen is en waar het wél staat — niet een getal van
   de gemeente met de naam van zijn terrein erboven.
   ========================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { MODULESTATUS, HERKOMSTKLASSE } from './contracten.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '..', '..');

export const NAAM = 'Dit bedrijventerrein';
export const SLEUTEL = 'terrein';

/** De sleutel waaronder de terreinlaag in de feiten komt. */
export const FEITSLEUTEL = 'terrein';

/* De vier bronnen met hun credit. Eén plek, zodat `bronnen` en de creditregel
   niet uit elkaar kunnen lopen. */
export const BRON = Object.freeze({
  ibis: 'IBIS Bedrijventerreinen, Interprovinciaal Overleg',
  grens: 'IBIS Bedrijventerreinen (terreingrens), Interprovinciaal Overleg',
  bag: 'Basisregistratie Adressen en Gebouwen (BAG), Kadaster',
  drieD: '3DBAG door tudelft3d en 3DGI',
});

const getal = (n) => (typeof n === 'number' && Number.isFinite(n)
  ? n.toLocaleString('nl-NL', { maximumFractionDigits: 0 }) : null);
const isGetal = (n) => typeof n === 'number' && Number.isFinite(n);
const ha = (m2) => (isGetal(m2) ? `${(m2 / 10000).toLocaleString('nl-NL', { maximumFractionDigits: 1 })} ha` : null);

function leeg(waarom) {
  return { naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [], waarom };
}

/**
 * Alle rijen van een laag, op RIN.
 *
 * DE GEMEENTECODE KOMT UIT DE SLEUTEL EN NIET UIT DE RIJ, en dat is een
 * gemeten val. `ibis-kenmerken.json` is `per_gemeente[<gemeentecode>][]` en de
 * RIJEN dragen dat veld NIET — `dakvlakken.json` en `panden.json` dragen het
 * wel. Platslaan zonder de sleutel mee te nemen gaf hier dus nul kandidaten
 * per gemeente, en daarmee de melding dat een terrein "in het register niet
 * voorkomt bij deze gemeente" terwijl het er gewoon in staat.
 */
function perRin(bestand, wortel) {
  const pad = join(wortel, 'data', 'bedrijventerreinen', bestand);
  if (!existsSync(pad)) return { ok: false, waarom: `data/bedrijventerreinen/${bestand} bestaat niet`, map: new Map() };
  const j = JSON.parse(readFileSync(pad, 'utf8'));
  const map = new Map();
  for (const [gemeentecode, lijst] of Object.entries(j.per_gemeente || {})) {
    for (const r of lijst) map.set(String(r.rin), { gemeentecode: String(gemeentecode), ...r });
  }
  return { ok: true, waarom: null, map, kop: j };
}

/** Normaliseert een terreinnaam voor vergelijking: kleine letters, geen leestekens. */
export function normaliseerNaam(s) {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Welk terrein bedoelt de aanvrager?
 *
 * DRIE WEGEN, IN DEZE ORDE, EN DE DERDE IS EEN WEIGERING EN GEEN GOK.
 *
 *   1 de aanvraag noemt een terrein (`_aanvraag.bedrijventerrein`) → zoek het
 *     binnen de gemeente op genormaliseerde naam;
 *   2 de gemeente heeft er precies ÉÉN → dan is er niets te kiezen;
 *   3 anders: LEEG met de kandidatenlijst erbij.
 *
 * WAAROM NIET "HET GROOTSTE TERREIN VAN DE GEMEENTE". Dat zou een keuze zijn
 * die de aanvrager niet heeft gemaakt, op een document met zijn naam erop.
 * §3 zegt het andersom: *"Gebruik de exacte terreinidentificatie vanuit de
 * landingspagina en niet uitsluitend de gemeentenaam."*
 */
export function kiesTerrein({ naam, gemeentecode, ibis }) {
  const vanGemeente = [...ibis.map.values()].filter((r) => String(r.gemeentecode ?? '') === String(gemeentecode ?? ''));
  if (naam) {
    const gezocht = normaliseerNaam(naam);
    const exact = vanGemeente.find((r) => normaliseerNaam(r.naam) === gezocht);
    if (exact) return { rij: exact, hoe: 'de naam uit de aanvraag', kandidaten: vanGemeente };
    const deel = vanGemeente.filter((r) => normaliseerNaam(r.naam).includes(gezocht)
      || gezocht.includes(normaliseerNaam(r.naam)));
    if (deel.length === 1) return { rij: deel[0], hoe: 'de naam uit de aanvraag, op een deeltreffer', kandidaten: vanGemeente };
    return {
      rij: null,
      hoe: null,
      kandidaten: vanGemeente,
      waarom: deel.length > 1
        ? `"${naam}" past op ${deel.length} terreinen in deze gemeente; welke bedoeld is, staat niet in de aanvraag`
        : `"${naam}" komt in het IBIS-register niet voor bij deze gemeente`,
    };
  }
  if (vanGemeente.length === 1) return { rij: vanGemeente[0], hoe: 'het enige terrein in deze gemeente', kandidaten: vanGemeente };
  return {
    rij: null,
    hoe: null,
    kandidaten: vanGemeente,
    waarom: vanGemeente.length
      ? `deze gemeente heeft ${vanGemeente.length} bedrijventerreinen en de aanvraag noemt er geen`
      : 'het IBIS-register kent voor deze gemeente geen bedrijventerrein',
  };
}

/**
 * De feitenstap. STAAT IN DÍT BESTAND en niet in de engine, zodat de sleutel
 * waaronder de laag in de feiten komt op één plek is afgesproken — hetzelfde
 * patroon als `vulGebiedsaggregatie()` in module-gebied.mjs.
 *
 * WAT HIER IN DE FEITEN LANDT, LANDT IN HET RAPPORTNUMMER. `dataversie()`
 * hasht alles in `feiten`, dus twee rapportages over hetzelfde terrein met
 * dezelfde bronstand krijgen hetzelfde nummer, en een nieuwe dakmeting geeft
 * een nieuw nummer. Dat is precies de bedoeling.
 */
export async function vulTerrein(feiten, { wortel = WORTEL } = {}) {
  const ibis = perRin('ibis-kenmerken.json', wortel);
  const grens = perRin('terreingrenzen.json', wortel);
  const panden = perRin('panden.json', wortel);
  const dak = perRin('dakvlakken.json', wortel);

  const aanvraag = feiten?._aanvraag || {};
  /* ══ `feiten.gemeente` IS DE PLEK, EN DAT IS NAGEMETEN ══════════════════════
     Ik zocht eerst op `feiten.gebied?.gemeentecode` en `feiten.adres?.
     gemeentecode`, en die bestaan niet: de engine zet de gemeente op
     `feiten.gemeente` (engine.mjs regel 664). Gevolg was een terreinmodule die
     voor ELKE aanvraag meldde dat het terrein "in het register niet voorkomt
     bij deze gemeente" — terwijl het rapport de code 1876 gewoon droeg.

     De vier wegen staan er in afnemende zekerheid, en de aanvraag als laatste:
     wat de engine heeft OPGEZOCHT gaat vóór wat de aanvrager heeft INGETYPT. */
  const gemeentecode = feiten?.gemeente?.gemeentecode
    || feiten?.gebied?.gemeentecode
    || feiten?.adres?.gemeentecode
    || aanvraag.gemeentecode
    || null;

  if (!ibis.ok) {
    feiten[FEITSLEUTEL] = { ok: false, waarom: ibis.waarom, lagen: { ibis: ibis.waarom } };
    return feiten;
  }

  const keuze = kiesTerrein({ naam: aanvraag.bedrijventerrein || null, gemeentecode, ibis });
  if (!keuze.rij) {
    feiten[FEITSLEUTEL] = {
      ok: false,
      waarom: keuze.waarom,
      gemeentecode,
      kandidaten: keuze.kandidaten.map((r) => ({ rin: String(r.rin), naam: r.naam })).slice(0, 25),
    };
    return feiten;
  }

  const rin = String(keuze.rij.rin);
  feiten[FEITSLEUTEL] = {
    ok: true,
    rin,
    hoe: keuze.hoe,
    gemeentecode,
    ibis: keuze.rij,
    grens: grens.map.get(rin) || null,
    panden: panden.map.get(rin) || null,
    dak: dak.map.get(rin) || null,
    lagen: {
      ibis: ibis.ok ? null : ibis.waarom,
      grens: grens.ok ? null : grens.waarom,
      panden: panden.ok ? null : panden.waarom,
      dak: dak.ok ? null : dak.waarom,
    },
  };
  return feiten;
}

/* ══════════════════════════════════════════════════════════════ DE BLOKKEN */

function registerblok(t) {
  const r = t.ibis;
  const regels = [];
  const zet = (label, waarde, extra = {}) => {
    if (waarde === null || waarde === undefined || waarde === '') return;
    regels.push({
      label, waarde: String(waarde), herkomst: HERKOMSTKLASSE.VASTGESTELD_FEIT, bron: BRON.ibis, ...extra,
    });
  };
  zet('RIN-nummer', r.rin);
  zet('Peiljaar van deze rij', r.jaar);
  if (isGetal(r.ha_bruto)) zet('Bruto oppervlak (register)', `${r.ha_bruto.toLocaleString('nl-NL', { maximumFractionDigits: 2 })} ha`);
  /* IBIS SCHRIJFT EEN ONBEKEND NETTO OPPERVLAK ALS 0, en dat staat als val V6
     in scripts/rapport/bedrijventerreinen/bron.mjs. Een 0 die "onbekend"
     betekent, hoort niet als 0 ha op een klantdocument. */
  if (isGetal(r.ha_netto) && r.ha_netto > 0) {
    zet('Netto uitgeefbaar oppervlak (register)', `${r.ha_netto.toLocaleString('nl-NL', { maximumFractionDigits: 2 })} ha`);
  }
  if (isGetal(r.ha_uitgegeven) && r.ha_uitgegeven > 0) {
    zet('Reeds uitgegeven', `${r.ha_uitgegeven.toLocaleString('nl-NL', { maximumFractionDigits: 2 })} ha`);
  }
  if (isGetal(r.ha_uitgeefbaar) && r.ha_uitgeefbaar > 0) {
    zet('Nog uitgeefbaar', `${r.ha_uitgeefbaar.toLocaleString('nl-NL', { maximumFractionDigits: 2 })} ha`);
  }
  zet('Status in het register', r.status);
  zet('Hoogste milieucategorie', r.max_milieucategorie);
  /* VEROUDERING BLIJFT IN DE KERN, en dat is geen inconsistentie met de
     verhuizing hieronder: een terrein dat in het register als verouderd staat,
     is voor de lezer van dit document een AANLEIDING en geen administratie. De
     oorzaak hoort bij die aanleiding en gaat dus mee. */
  if (r.verouderd === true) {
    zet('Als verouderd aangemerkt', r.oorzaak_veroudering ? `ja — ${r.oorzaak_veroudering}` : 'ja');
  }
  if (!regels.length) return null;
  return { soort: 'kenmerken', kop: 'Wat het register over dit terrein zegt', regels };
}

/* ════════════════════════════════════════════════════════════════════════════
   DE REGISTERADMINISTRATIE — NAAR DE TECHNISCHE BIJLAGE
   ----------------------------------------------------------------------------
   §6 van de veertiende opdracht: "Behoud de inhoudelijke volledigheid van de
   terreinspecifieke rapportage, maar voorkom onnodig lange commerciële
   documenten. Gebruik een compacte commerciële hoofdrapportage met een
   technische bijlage waar noodzakelijk."

   GEMETEN GROND. Met browsermeting (dus niet geschat) staat de
   terreinrapportage op 13 inhoudsbladen tegen een band van 5-8, met 2.705 mm
   inhoud; de poort §30 zegt letterlijk "642 mm hoort naar de technische
   bijlage". De terreinmodule is daarvan de grootste sectie met 841 mm.

   WAT HIER HEEN GAAT, EN WAAROM PRECIES DIT. Type, startjaar, parkmanagement,
   terreinbeheer en de vijf herstructureringsvelden zijn ADMINISTRATIE van het
   register: zij beschrijven hoe de provincie het terrein boekhoudt, niet wat
   een eigenaar op dit terrein met zijn energie kan. §30 noemt detailtabellen
   bij naam als bijlagemateriaal.

   WAT HIER NOOIT HEEN MAG, en dat staat als regel in render.mjs: een
   bronvermelding, een voorbehoud of een beperking. Er verhuist dus geen enkele
   `herkomst`, geen enkele `bron` en geen enkel voorbehoud — alleen rijen die
   een FEIT dragen dat detail is. En er verdwijnt niets: wat hier staat, staat
   in de bijlage voluit met dezelfde bron en dezelfde herkomstklasse. */
function registerbijlageblok(t) {
  const r = t.ibis;
  const regels = [];
  const zet = (label, waarde) => {
    if (waarde === null || waarde === undefined || waarde === '') return;
    regels.push({
      label, waarde: String(waarde), herkomst: HERKOMSTKLASSE.VASTGESTELD_FEIT, bron: BRON.ibis,
    });
  };
  zet('Type', r.type);
  zet('Startjaar', isGetal(r.start_jaar) && r.start_jaar > 1800 ? r.start_jaar : null);
  zet('Parkmanagement', r.parkmanagement === true ? 'ja' : r.parkmanagement === false ? 'nee' : null);
  zet('Terreinbeheer', r.terreinbeheer);
  for (const [veld, label] of [
    ['ha_revitalisering', 'Revitalisering voorzien'],
    ['ha_zware_revitalisering', 'Zware revitalisering voorzien'],
    ['ha_herprofilering', 'Herprofilering voorzien'],
    ['ha_transformatie', 'Transformatie voorzien'],
    ['ha_facelift', 'Facelift voorzien'],
  ]) {
    if (isGetal(r[veld]) && r[veld] > 0) zet(label, `${r[veld].toLocaleString('nl-NL', { maximumFractionDigits: 2 })} ha`);
  }
  if (!regels.length) return null;
  return {
    soort: 'kenmerken',
    kop: 'Wat het register verder over dit terrein administreert',
    regels,
  };
}

function grensblok(t) {
  const g = t.grens;
  if (!g) {
    return {
      soort: 'voorbehoud',
      kop: 'Van dit terrein is geen grens gemeten',
      tekst: 'De IBIS-laag levert voor dit terrein geen geometrie, dus is er geen oppervlak, geen '
        + 'omtrek en geen vorm uit de kaart te berekenen. Het bruto oppervlak uit het register '
        + 'staat er wel, en dat is een ander getal: het is administratief vastgelegd en niet '
        + 'op de kaart nagemeten.',
    };
  }
  const regels = [];
  if (isGetal(g.oppervlakte_m2)) {
    regels.push({
      label: 'Oppervlak, nagemeten op de kaartgrens',
      waarde: ha(g.oppervlakte_m2),
      herkomst: HERKOMSTKLASSE.BEREKEND,
      bron: BRON.grens,
    });
  }
  if (isGetal(g.omtrek_m)) {
    regels.push({
      label: 'Omtrek', waarde: `${getal(g.omtrek_m)} m`,
      herkomst: HERKOMSTKLASSE.BEREKEND, bron: BRON.grens,
    });
  }
  if (isGetal(g.compactheid)) {
    regels.push({
      label: 'Compactheid van de vorm',
      waarde: `${g.compactheid.toLocaleString('nl-NL', { maximumFractionDigits: 2 })} (1,00 is een cirkel)`,
      herkomst: HERKOMSTKLASSE.BEREKEND, bron: BRON.grens,
    });
  }
  if (isGetal(g.ha_kaart_vs_register) && Math.abs(g.ha_kaart_vs_register) >= 0.5) {
    regels.push({
      label: 'Verschil kaart tegen register',
      waarde: `${g.ha_kaart_vs_register > 0 ? '+' : ''}${g.ha_kaart_vs_register.toLocaleString('nl-NL', { maximumFractionDigits: 2 })} ha`,
      herkomst: HERKOMSTKLASSE.BEREKEND,
      bron: BRON.grens,
    });
  }
  if (!regels.length) return null;
  return { soort: 'kenmerken', kop: 'De grens, nagemeten', regels };
}

function pandenblok(t) {
  const p = t.panden;
  if (!p) return null;
  if (p.panden === 0) {
    return {
      soort: 'voorbehoud',
      kop: 'Binnen deze grens staat geen pand',
      tekst: 'Dit is een GEMETEN nul en geen ontbrekend gegeven: de grens is er, en de '
        + 'Basisregistratie Adressen en Gebouwen kent binnen die grens geen pand waarvan het '
        + 'zwaartepunt erbinnen valt. Dat komt voor bij een terrein dat nog in ontwikkeling is.',
    };
  }
  const regels = [];
  const zet = (label, waarde, herkomst = HERKOMSTKLASSE.VASTGESTELD_FEIT) => {
    if (waarde === null || waarde === undefined) return;
    regels.push({ label, waarde: String(waarde), herkomst, bron: BRON.bag });
  };
  zet('Panden binnen de grens', getal(p.panden));
  if (isGetal(p.panden_in_gebruik) && p.panden_in_gebruik !== p.panden) {
    zet('Waarvan in gebruik', getal(p.panden_in_gebruik));
  }
  if (isGetal(p.verblijfsobjecten)) zet('Verblijfsobjecten (bedrijfseenheden)', getal(p.verblijfsobjecten));
  if (isGetal(p.grondvlak_m2)) zet('Gezamenlijk grondvlak', ha(p.grondvlak_m2));
  /* DE MEDIAAN EN HET GROOTSTE PAND STAAN IN DE BIJLAGE. Zij beschrijven de
     SPREIDING van de bebouwing — nuttig voor een adviseur die een opstelling
     ontwerpt, en geen getal waarop een eigenaar een besluit neemt. Zie
     `pandenbijlageblok()`. */
  if (isGetal(p.bouwjaar_oudste) && isGetal(p.bouwjaar_nieuwste)) {
    zet('Bouwjaren', `${p.bouwjaar_oudste} tot ${p.bouwjaar_nieuwste}, middelste ${p.bouwjaar_mediaan}`);
  }
  if (isGetal(p.panden_voor_1992) && p.panden_voor_1992 > 0) {
    zet('Panden van vóór 1992', `${getal(p.panden_voor_1992)} van ${getal(p.panden)}`);
  }
  if (isGetal(t.grens?.oppervlakte_m2) && isGetal(p.grondvlak_m2) && t.grens.oppervlakte_m2 > 0) {
    const graad = p.grondvlak_m2 / t.grens.oppervlakte_m2;
    regels.push({
      label: 'Bebouwingsgraad',
      waarde: `${(graad * 100).toLocaleString('nl-NL', { maximumFractionDigits: 1 })} % van de kaartgrens`,
      herkomst: HERKOMSTKLASSE.BEREKEND,
      bron: `${BRON.bag} en ${BRON.grens}`,
    });
  }
  if (!regels.length) return null;
  return { soort: 'kenmerken', kop: 'De panden op dit terrein', regels };
}

/** De spreiding van de bebouwing: detail voor de bijlage, geen besluitgetal. */
function pandenbijlageblok(t) {
  const p = t.panden;
  if (!p || !p.panden) return null;
  const regels = [];
  const zet = (label, waarde) => {
    if (waarde === null || waarde === undefined) return;
    regels.push({ label, waarde: String(waarde), herkomst: HERKOMSTKLASSE.VASTGESTELD_FEIT, bron: BRON.bag });
  };
  if (isGetal(p.grondvlak_mediaan_m2)) zet('Grondvlak van het middelste pand', `${getal(p.grondvlak_mediaan_m2)} m²`);
  if (isGetal(p.grondvlak_grootste_m2)) zet('Grootste pand', `${getal(p.grondvlak_grootste_m2)} m²`);
  if (!regels.length) return null;
  return {
    soort: 'kenmerken',
    kop: 'De spreiding van de bebouwing binnen de grens',
    regels,
  };
}

function functieblok(t) {
  const mix = t.panden?.gebruiksmix;
  if (!mix || typeof mix !== 'object') return null;
  const paren = Object.entries(mix)
    .filter(([, n]) => isGetal(n) && n > 0)
    .sort((a, b) => b[1] - a[1]);
  if (!paren.length) return null;
  const benoemd = paren.filter(([k]) => k !== 'onbekend');
  if (!benoemd.length) {
    return {
      soort: 'voorbehoud',
      kop: 'De gebouwfuncties zijn hier niet benoemd',
      tekst: 'Alle panden binnen deze grens dragen in de Basisregistratie de gebruiksfunctie '
        + '"onbekend". Een verdeling over functies zou dan één balk zijn met een vraagteken erin.',
    };
  }
  return {
    soort: 'tabel',
    kop: 'Gebouwfuncties van de panden binnen de grens',
    kolommen: ['Functie', 'Panden'],
    rijen: paren.map(([k, n]) => [k, getal(n)]),
    /* TWEE VOORBEHOUDEN DIE ELKE KEER MEE MOETEN, en zij staan in de bron zelf.
       (1) Dit is de mix van GEBOUWFUNCTIES en geen sectorverdeling: een
       distributiecentrum en een metaalbedrijf dragen beide 'industriefunctie'.
       (2) Een ingetekend terrein omsluit woningen: landelijk dragen 39.295 van
       de 292.307 panden binnen een terreingrens de functie 'wonen'. */
    noot: 'Dit is de verdeling van GEBOUWFUNCTIES uit de Basisregistratie en GEEN '
      + 'sectorverdeling: een distributiecentrum en een metaalbedrijf dragen beide '
      + '"industriefunctie". En een ingetekende terreingrens omsluit vaak woningen — landelijk '
      + 'dragen 39.295 van de 292.307 panden binnen een terreingrens de functie "wonen".',
    bron: BRON.bag,
  };
}

/**
 * De vijf oppervlakken, elk met zijn hardheid en de dekking erbij.
 *
 * DE NAMEN KOMEN UIT §4 EN DE WAARDEN UIT scripts/seo/lib/dakoppervlakken.mjs
 * — niet hier opnieuw berekend. Die laag bestaat omdat drie getallen in drie
 * bestanden alle drie "dakoppervlak" heten en in oplopende grootte verschillen:
 * de BAG-voetafdruk (met de aanname van een plat dak), de horizontale
 * projectie van de 3DBAG, en het werkelijke dakvlak (plat plus schuin).
 */
function dakblok(t) {
  const d = t.dak;
  if (!d) {
    return {
      soort: 'voorbehoud',
      kop: 'Van dit terrein is het dakvlak nog niet gemeten',
      tekst: 'De 3DBAG-ronde over alle bedrijventerreinen loopt nog; voor dit terrein is er nog '
        + 'geen meting. Dat is iets anders dan een dakvlak van nul: het is ONBEKEND. Wat er wél '
        + 'staat, is de voetafdruk van de panden uit de Basisregistratie — en die is niet '
        + 'hetzelfde getal, want zij gaat uit van een plat dak.',
    };
  }
  const dekking = isGetal(d.bag_panden) && d.bag_panden > 0 && isGetal(d.panden)
    ? d.panden / d.bag_panden : null;
  const regels = [];
  if (isGetal(t.panden?.grondvlak_m2)) {
    regels.push({
      label: 'BAG-pandoppervlakte (voetafdruk)',
      waarde: ha(t.panden.grondvlak_m2),
      herkomst: HERKOMSTKLASSE.VASTGESTELD_FEIT,
      bron: BRON.bag,
    });
  }
  if (isGetal(d.opp_grond_m2) && d.panden > 0) {
    regels.push({
      label: 'Horizontale dakprojectie',
      waarde: ha(d.opp_grond_m2),
      herkomst: HERKOMSTKLASSE.VASTGESTELD_FEIT,
      bron: BRON.drieD,
    });
  }
  if (isGetal(d.dak_totaal_m2) && d.panden > 0) {
    regels.push({
      label: 'Werkelijke dakoppervlakte',
      waarde: `${ha(d.dak_totaal_m2)} (plat ${ha(d.dak_plat_m2)}, schuin ${ha(d.dak_schuin_m2)})`,
      herkomst: HERKOMSTKLASSE.VASTGESTELD_FEIT,
      bron: BRON.drieD,
    });
  }
  if (isGetal(d.pv_ondergrens_m2) && d.panden > 0) {
    regels.push({
      label: 'Indicatief bruikbaar PV-oppervlak',
      waarde: ha(d.pv_ondergrens_m2),
      herkomst: HERKOMSTKLASSE.INDICATIEVE_SCHATTING,
      bron: BRON.drieD,
    });
  }
  if (dekking != null) {
    regels.push({
      label: 'Dekking van de 3DBAG op dit terrein',
      waarde: `${(dekking * 100).toLocaleString('nl-NL', { maximumFractionDigits: 0 })} % `
        + `(${getal(d.panden)} van ${getal(d.bag_panden)} panden)`,
      herkomst: HERKOMSTKLASSE.BEREKEND,
      bron: `${BRON.drieD} tegen ${BRON.bag}`,
    });
  }
  if (!regels.length) return null;
  return {
    soort: 'kenmerken',
    kop: 'Vier oppervlakken die niet hetzelfde zijn',
    regels,
    noot: 'Deze vier lopen in oplopende grootte uiteen en meten elk iets anders. De '
      + 'BAG-voetafdruk gaat uit van een PLAT dak; de horizontale projectie is wat de 3DBAG van '
      + 'bovenaf ziet; de werkelijke dakoppervlakte telt ook de schuine vlakken mee en is '
      + 'daarom altijd groter dan de projectie. Het bruikbare PV-oppervlak is een ONDERGRENS: '
      + 'oriëntatie van schuine vlakken, dakopbouwen, schaduw en draagkracht staan in geen open '
      + 'bron en gaan er nog af. Een opwekgetal in kWp staat hier met opzet niet: die omrekening '
      + 'rust op een aanname over de maat van een paneel en niet op een meting van dit dak.',
  };
}

/**
 * HET BLOK DAT DEZE MODULE ONDERSCHEIDEND MAAKT ZONDER IETS TE VERZINNEN.
 *
 * Negen van de twintig gegevens die §3 noemt, bestaan op TERREINniveau niet.
 * Elk met de gemeten reden erbij, en met de plek waar het getal wél staat.
 */
function grenzenblok() {
  /* ══ DIT BLOK IS KORTER GEWORDEN EN NIET VERPLAATST ══════════════════════
     §6 van de veertiende opdracht vraagt een compacte commerciële rapportage.
     Dit blok was met 258 mm het grootste van deze module — en het mag NIET
     naar de bijlage: `render.mjs` stelt de regel "WAT ER NOOIT NAAR DE BIJLAGE
     MAG: een bronvermelding, een voorbehoud of een beperking", en dit zijn
     beperkingen. Een lezer die de grenzen van zijn document pas in een bijlage
     vindt, leest een document dat zijn eigen grenzen verzwijgt.

     ER IS DUS GEEN REGEL WEGGEHAALD EN GEEN GROND WEGGELATEN: alle zeven
     posten staan er nog, elk met de gemeten reden en met de plek waar het
     getal wél staat. Wat eraf is, is omhaal. */
  const eigen = 'eigen beoordeling van Vibe Energy';
  const af = (label, waarde, herkomst = HERKOMSTKLASSE.AFGELEID, bron = eigen) => ({
    label, waarde, herkomst, bron,
  });
  return {
    soort: 'kenmerken',
    kop: 'Wat op terreinniveau NIET te zeggen is, en waar het wel staat',
    regels: [
      af('Bedrijfssectoren',
        'de CBS-sectorcijfers (81575NED) zijn GEMEENTELIJK en het KvK-handelsregister mag '
        + 'hiervoor niet. De gebouwfuncties hierboven zijn iets anders.'),
      af('Netbeheerder',
        'per netbeheerdergebied, toegerekend aan de GEMEENTE: die laag kent geen grens om de '
        + 'terreingrens tegen te leggen. Zie het blad over de netbeheerder.'),
      af('Netcongestie',
        'de capaciteitskaart is per postcode (PC6) gesleuteld, en geen van de 56 IBIS-attributen '
        + 'is een postcode. Er is dus geen sleutel.'),
      af('Energie-infrastructuur op het terrein',
        'de infrastructuurvelden van IBIS gaan over VERVOER — bereikbaarheid, spoor, water. Over '
        + 'stroom, gas of warmte zegt het register niets.',
        HERKOMSTKLASSE.VASTGESTELD_FEIT, BRON.ibis),
      af('Lokale initiatieven en energy hubs',
        'geen vastgelegd initiatief draagt een terreinaanduiding en van energy hubs is er geen '
        + 'register. Zie het blad over de initiatieven.'),
      af('Wat er al staat: zon, batterij, laden, EMS',
        'geen open bron zegt dit per terrein. Het zonvermogen van het CBS (85005NED) is per '
        + 'gemeente; de rest is opname en geen register.'),
      af('Energieverbruik en aansluitwaarde',
        'de 56 IBIS-attributen dragen hectares, jaartallen, letters en namen — geen kWh en geen '
        + 'kVA. Een getal hier zou een schatting zijn die als meting leest.',
        HERKOMSTKLASSE.VASTGESTELD_FEIT, BRON.ibis),
    ],
  };
}

/* ══════════════════════════════════════════════════════════════ DE MODULE */

/**
 * Het blad over dit bedrijventerrein.
 *
 * @param {object} feiten  met `feiten[FEITSLEUTEL]` uit `vulTerrein()`
 * @param {object} ctx     uit `bouwContext()`
 */
export function terreinModule(feiten, ctx = {}) {
  const type = feiten?._aanvraag?.vastgoedtype || null;
  if (type !== 'bedrijventerrein') {
    return leeg(
      type
        ? `Deze rapportage gaat over het vastgoedtype ${type} en niet over een bedrijventerrein. `
          + 'Een terreinblad zou hier naast het onderwerp staan.'
        : 'Er is geen vastgoedtype vastgesteld, dus niet dat dit een terreinrapportage is.',
    );
  }

  const t = feiten?.[FEITSLEUTEL];
  if (!t) {
    return leeg('De terreinlaag is niet in de feiten gezet. `vulTerrein()` hoort in de '
      + 'feitenstap van de engine te zijn aangeroepen; zonder die stap is er geen terrein om over '
      + 'te schrijven.');
  }
  if (!t.ok) {
    /* GEEN GOK EN GEEN LEEG BLAD, MAAR EEN VRAAG. De kandidatenlijst staat
       erbij, zodat de aanvrager in één stap kan zeggen welk terrein hij
       bedoelt — dat is de vervolgstap die hier hoort en niet "wij kozen de
       grootste". */
    const lijst = (t.kandidaten || []).map((k) => k.naam).filter(Boolean);
    return {
      naam: NAAM,
      sleutel: SLEUTEL,
      status: MODULESTATUS.LEEG,
      blokken: lijst.length
        ? [{
          soort: 'kenmerken',
          kop: 'Welk terrein bedoelt u?',
          regels: lijst.slice(0, 15).map((naam) => ({
            label: naam,
            waarde: 'in het register bij deze gemeente',
            herkomst: HERKOMSTKLASSE.VASTGESTELD_FEIT,
            bron: BRON.ibis,
          })),
        }]
        : [],
      bronnen: lijst.length ? [BRON.ibis] : [],
      waarom: t.waarom || 'het terrein is niet vast te stellen',
    };
  }

  const blokken = [
    registerblok(t),
    grensblok(t),
    pandenblok(t),
    functieblok(t),
    dakblok(t),
    grenzenblok(),
  ].filter(Boolean);

  /* ══ DE TECHNISCHE BIJLAGE — §6 VAN DE VEERTIENDE OPDRACHT ════════════════
     "Gebruik een compacte commerciële hoofdrapportage met een technische
     bijlage waar noodzakelijk." Gemeten met browsermeting: 13 inhoudsbladen
     tegen een band van 5-8, en de poort §30 zegt "642 mm hoort naar de
     technische bijlage". Deze module was met 841 mm de grootste sectie.

     WAT ER HEEN GAAT zijn twee detailtabellen: de registeradministratie (type,
     startjaar, parkmanagement, terreinbeheer en de vijf
     herstructureringsvelden) en de spreiding van de bebouwing (het middelste en
     het grootste pand). Beide dragen FEITEN die een adviseur gebruikt en geen
     getal waarop een eigenaar besluit.

     WAT ER NIET HEEN GAAT, en dat is de regel van render.mjs: geen
     bronvermelding, geen voorbehoud en geen beperking. Het blok "Wat op
     terreinniveau NIET te zeggen is" blijft dus in de KERN staan — het is de
     beperking van dit document, en een lezer die dat pas in een bijlage vindt,
     leest een document dat zijn eigen grenzen verzwijgt.

     ZONDER INHOUD GEEN BIJLAGE. Draagt dit terrein geen van beide tabellen,
     dan is er niets apart te bieden en levert deze module geen `bijlage` — dat
     is wat render.mjs van een module verwacht. */
  const bijlageblokken = [
    registerbijlageblok(t),
    pandenbijlageblok(t),
  ].filter(Boolean);

  /* DE BRONNEN ZIJN DIE DIE EEN WAARDE HEBBEN GELEVERD, en niet alle vier. Het
     contract zegt het zo, en een creditregel voor een bron die niets heeft
     bijgedragen is een onware vermelding. */
  const bronnen = [];
  if (blokken.some((b) => b?.regels?.some((r) => r.bron === BRON.ibis) || b?.kop === 'Wat het register over dit terrein zegt')) bronnen.push(BRON.ibis);
  if (t.grens) bronnen.push(BRON.grens);
  if (t.panden) bronnen.push(BRON.bag);
  if (t.dak && t.dak.panden > 0) bronnen.push(BRON.drieD);

  return {
    naam: `${NAAM}: ${t.ibis.naam}`,
    sleutel: SLEUTEL,
    status: MODULESTATUS.GEREED,
    blokken,
    ...(bijlageblokken.length ? { bijlage: { blokken: bijlageblokken } } : {}),
    bronnen: [...new Set(bronnen)],
    kpi: {
      terrein: t.ibis.naam,
      rin: t.rin,
      gekozen_op: t.hoe,
      oppervlak_ha: isGetal(t.grens?.oppervlakte_ha) ? t.grens.oppervlakte_ha : null,
      panden: isGetal(t.panden?.panden) ? t.panden.panden : null,
      dakvlak_gemeten: Boolean(t.dak && t.dak.panden > 0),
    },
  };
}
