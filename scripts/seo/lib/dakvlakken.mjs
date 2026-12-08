/* ============================================================================
   DE 3DBAG-DAKLAAG PER TERREIN — LADEN EN LEESBAAR MAKEN
   ----------------------------------------------------------------------------
   WAAROM DEZE LAAG EEN EIGEN MODULE KRIJGT. `lib/terreinen.mjs` draagt al
   `laadGrenzen()` en `laadPanden()` met exact dezelfde vorm. Een derde kopie
   daar zou dat bestand nog langer maken, en deze laag heeft iets wat de andere
   twee niet hebben: een DEKKING die per terrein verschilt en die bij elk getal
   genoemd moet worden. Dat vraagt eigen functies, en die staan hier.

   ───────────────────── WAT DEZE LAAG TOEVOEGT, EN WAAROM HET NODIG IS ───────
   GEMETEN OP 8 DECEMBER 2026 over data/seo/terreinselectie.json: van de 3.646
   terreinen in het register staan er 804 op INDEX en 2.842 niet. De reden is
   bij 2.617 van die 2.842 TEKSTOVERLAP met een andere terreinpagina (jaccard
   ≥ 0,58 of dekking ≥ 0,82) — niet een ontbrekend gegeven. Slechts 148 missen
   onderscheidende velden en 75 missen interne links.

   De pagina's dragen op dat moment al de terreingrens én de BAG-panden. De
   daklaag is de eerstvolgende laag die per terrein werkelijk verschilt, en dat
   is gemeten in plaats van gehoopt: van de 292 afgewezen paren waarvan BEIDE
   terreinen een dakmeting hebben, verschillen bij ALLE 292 vijf of zes van de
   zes dakvelden (panden, dak_plat_m2, dak_schuin_m2, pv_ondergrens_m2,
   hoogte_mediaan_m, dak_over_grond). Honderd procent.

   §3 van de vijftiende opdracht vraagt precies dit: "Ontwikkel aanvullende
   gegevenslagen wanneer kandidaten onvoldoende unieke inhoud hebben" en
   "Verlaag geen kwaliteitscriteria om aantallen te behalen." Deze laag verlaagt
   geen drempel; zij geeft de pagina's eigen inhoud.

   ──────────────────── DE DEKKING STAAT BIJ ELK GETAL, EN WAAROM ─────────────
   De 3DBAG dekt niet elk BAG-pand. Per terrein staat in de laag hoeveel panden
   3DBAG leverde (`panden`) tegenover hoeveel de BAG er binnen dezelfde grens
   telt (`bag_panden`). Dat quotiënt is de dekking van DIT terrein, en zonder
   dat getal is een dakoppervlak niet te lezen: 60 % dekking betekent dat er
   werkelijk meer dak ligt dan hier staat.

   EEN LANDELIJKE SOM STAAT HIER NIET, en dat is een meting en geen
   voorzichtigheid. Op 8 december 2026 draagt de laag 1.306 van de 3.641
   terreinen (35,9 %) en die dekking is ruimtelijk zeer ongelijk: Zuid-Holland
   95 %, Limburg, Noord-Brabant en Zeeland alle drie 0 %. Een landelijk getal
   van vandaag is een Zuid-Hollands getal met een landelijk etiket. Per terrein
   is er geen extrapolatie: elk getal hoort bij één terrein en draagt de dekking
   van dat terrein.
   ========================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..', '..');
export const DAKVLAKKENPAD = join(WORTEL, 'data', 'bedrijventerreinen', 'dakvlakken.json');

let _dak = null;

/**
 * De daklaag, met een `perRin`-kaart.
 *
 * ONTBREKEN IS EEN ANTWOORD EN GEEN FOUT. De laag wordt door een netwerkscript
 * geschreven dat uren draait; in een verse checkout is zij er niet, en dan
 * horen de terreinpagina's gewoon zonder dakblok te verschijnen. Dezelfde vorm
 * als `laadGrenzen()` en `laadPanden()` in lib/terreinen.mjs.
 */
export function laadDakvlakken(pad = null) {
  if (_dak && !pad) return _dak;
  const bestand = pad || DAKVLAKKENPAD;
  if (!existsSync(bestand)) {
    const leeg = { ok: false, waarom: `${bestand} staat er niet`, perRin: new Map(), laag: null };
    if (!pad) _dak = leeg;
    return leeg;
  }
  let laag;
  try {
    laag = JSON.parse(readFileSync(bestand, 'utf8'));
  } catch (e) {
    const stuk = { ok: false, waarom: `${bestand} is geen geldige JSON: ${e.message}`, perRin: new Map(), laag: null };
    if (!pad) _dak = stuk;
    return stuk;
  }
  const perRin = new Map();
  for (const lijst of Object.values(laag.per_gemeente || {})) {
    for (const rij of lijst) perRin.set(String(rij.rin), rij);
  }
  const uit = { ok: true, waarom: null, perRin, laag };
  if (!pad) _dak = uit;
  return uit;
}

/** Alleen voor toetsen die een eigen daklaag willen laten lezen. */
export function herlaadDakvlakken() {
  _dak = null;
}

/**
 * De dekking van de 3DBAG op ÉÉN terrein, als breuk van twee gemeten getallen.
 *
 * `null` wanneer zij niet te bepalen is — dan draagt het terrein geen
 * BAG-vergelijking, en een dekking van 1,0 aannemen zou het dakgetal
 * betrouwbaarder laten lijken dan het is.
 */
export function dekkingVan(dak) {
  if (!dak || !Number.isFinite(dak.bag_panden) || dak.bag_panden <= 0) return null;
  if (!Number.isFinite(dak.panden)) return null;
  return dak.panden / dak.bag_panden;
}

/**
 * Is dit dakgetal bruikbaar op een publieke pagina?
 *
 * DRIE REDENEN OM HET NIET TE TONEN, en alle drie staan in de laag zelf:
 *   · geen panden gemeten — dan is er niets te zeggen;
 *   · `afgekapt` — de API gaf meer bladen dan er zijn gelezen, dus is de som
 *     een ondergrens waarvan niemand weet hoe ver hij eronder zit;
 *   · een dekking onder de helft — dan mist het getal meer dak dan het toont,
 *     en een voorbehoud repareert dat niet.
 *
 * De grens van 0,5 is een keuze en staat daarom hier, met haar reden, in
 * plaats van verspreid door de generator.
 */
export const DEKKINGSONDERGRENS = 0.5;

export function bruikbaar(dak) {
  if (!dak || !Number.isFinite(dak.panden) || dak.panden <= 0) {
    return { ok: false, waarom: 'de 3DBAG leverde voor dit terrein geen enkel pand' };
  }
  if (dak.afgekapt === true) {
    return {
      ok: false,
      waarom: 'de bevraging is afgekapt: de API meldde meer bladen dan er zijn gelezen, dus is elk '
        + 'oppervlak hier een ondergrens van onbekende afstand',
    };
  }
  const d = dekkingVan(dak);
  if (d !== null && d < DEKKINGSONDERGRENS) {
    return {
      ok: false,
      waarom: `de 3DBAG dekt ${Math.round(d * 100)} % van de ${dak.bag_panden} BAG-panden binnen deze `
        + 'grens; onder de helft mist het getal meer dak dan het toont',
    };
  }
  return { ok: true, waarom: null, dekking: d };
}

/**
 * Het woord bij een dakverdeling: zegt deze mix iets dat gevolgen heeft?
 *
 * GEEN WOORD BIJ EEN GEWONE STAND, en dat is dezelfde regel die
 * `sectiePandenGevolg()` in genereer-terreinen.mjs stelt: een alinea die op elk
 * terrein hetzelfde zou zeggen, is gedeelde en geen eigen inhoud.
 */
export function platDeel(dak) {
  if (!dak || !Number.isFinite(dak.dak_totaal_m2) || dak.dak_totaal_m2 <= 0) return null;
  if (!Number.isFinite(dak.dak_plat_m2)) return null;
  return dak.dak_plat_m2 / dak.dak_totaal_m2;
}

/* ============================================================================
   DE REGELS VOOR DE PAGINA — DATA HIER, OPMAAK IN DE GENERATOR
   ----------------------------------------------------------------------------
   Deze functie levert paren [label, waarde]. Zij kent `specs()`, `esc()` en de
   opmaakhelpers van genereer-terreinen.mjs NIET, en dat is met opzet: zo is zij
   te toetsen zonder een pagina te renderen, en zo blijft de opmaak op één plek.

   WAT ER WEL EN NIET IN KOMT. Elke regel moet per terrein verschillen —
   anders is zij gedeelde inhoud en dat is precies wat de overlappoort weert.
   `daktypen` komt er daarom NIET in als lijst: dat is bij vrijwel elk terrein
   dezelfde opsomming. Wat er wel in komt, is per terrein gemeten en in deze
   boom nergens anders te vinden.
   ========================================================================== */

/** 1.234,5 → "1.234,5" met een Nederlandse scheiding. */
function nl(n, decimalen = 0) {
  return new Intl.NumberFormat('nl-NL', {
    minimumFractionDigits: decimalen, maximumFractionDigits: decimalen,
  }).format(n);
}

/**
 * De regels van het dakblok voor één terrein, of een lege lijst.
 *
 * @returns {{regels: Array<[string,string]>, dekking: number|null, waarom: string|null}}
 */
export function dakRegels(dak) {
  const uit = bruikbaar(dak);
  if (!uit.ok) return { regels: [], dekking: null, waarom: uit.waarom };

  const regels = [];
  const d = uit.dekking;

  /* DE DEKKING STAAT BOVENAAN EN NIET IN EEN VOETNOOT. Wie de getallen
     hieronder leest zonder te weten over hoeveel panden zij gaan, leest ze
     verkeerd. */
  if (d !== null) {
    regels.push(['Panden met een gemeten dakvorm',
      `${nl(dak.panden)} van de ${nl(dak.bag_panden)} BAG-panden binnen deze grens — `
      + `${nl(d * 100, 0)} %`]);
  } else {
    regels.push(['Panden met een gemeten dakvorm',
      `${nl(dak.panden)} — hoeveel panden de BAG binnen deze grens telt, is voor dit terrein niet `
      + 'vergeleken']);
  }

  if (Number.isFinite(dak.dak_totaal_m2) && dak.dak_totaal_m2 > 0) {
    regels.push(['Werkelijke dakoppervlakte',
      `${nl(Math.round(dak.dak_totaal_m2))} m² — ${nl(dak.dak_totaal_m2 / 10000, 1)} ha`]);
  }
  const plat = platDeel(dak);
  if (plat !== null && Number.isFinite(dak.dak_plat_m2) && Number.isFinite(dak.dak_schuin_m2)) {
    regels.push(['Plat en schuin',
      `${nl(Math.round(dak.dak_plat_m2))} m² plat (${nl(plat * 100, 0)} %) en `
      + `${nl(Math.round(dak.dak_schuin_m2))} m² schuin`]);
  }
  if (Number.isFinite(dak.pv_ondergrens_m2) && dak.pv_ondergrens_m2 > 0) {
    regels.push(['Indicatief bruikbaar voor zonnepanelen',
      `${nl(Math.round(dak.pv_ondergrens_m2))} m² — een ONDERGRENS: alleen het platte deel, zonder `
      + 'opbouwen, dakramen en onderhoudspaden']);
  }
  if (Number.isFinite(dak.dak_over_grond) && dak.dak_over_grond > 0) {
    regels.push(['Dak tegenover voetafdruk',
      `${nl(dak.dak_over_grond, 2)}× — zoveel groter is het werkelijke dakvlak dan de platte `
      + 'voetafdruk van dezelfde panden']);
  }
  if (Number.isFinite(dak.hoogte_mediaan_m) && dak.hoogte_mediaan_m > 0) {
    regels.push(['Hoogte van de panden',
      `mediaan ${nl(dak.hoogte_mediaan_m, 1)} m`
      + (Number.isFinite(dak.hoogte_hoogste_m) && dak.hoogte_hoogste_m > dak.hoogte_mediaan_m
        ? `, hoogste ${nl(dak.hoogte_hoogste_m, 1)} m` : '')]);
  }
  /* GLAS EN KASSEN ZIJN GEEN DETAIL MAAR EEN UITSLUITING. Een kasdak draagt
     geen zonnepanelen, en een terrein met kassen heeft dus minder bruikbaar
     dak dan zijn oppervlak suggereert. Alleen vermelden wanneer het er is. */
  if (Number.isFinite(dak.panden_kas_warenhuis) && dak.panden_kas_warenhuis > 0) {
    regels.push(['Kassen en warenhuizen',
      `${nl(dak.panden_kas_warenhuis)} pand(en)`
      + (Number.isFinite(dak.kas_m2) && dak.kas_m2 > 0 ? `, samen ${nl(Math.round(dak.kas_m2))} m²` : '')
      + ' — een kasdak draagt geen panelen en is van het bruikbare oppervlak afgetrokken']);
  } else if (Number.isFinite(dak.panden_met_glasdak) && dak.panden_met_glasdak > 0) {
    regels.push(['Panden met een glasdak',
      `${nl(dak.panden_met_glasdak)} — glas draagt geen panelen`]);
  }
  if (Number.isFinite(dak.panden_zwakke_puntenwolk) && dak.panden_zwakke_puntenwolk > 0) {
    regels.push(['Panden met een zwakke puntenwolk',
      `${nl(dak.panden_zwakke_puntenwolk)} — voor deze panden is de dakvorm minder zeker gemeten`]);
  }

  return { regels, dekking: d, waarom: null };
}

/**
 * Het peiljaar en de bron van de daklaag, voor de bronregel onder het blok.
 *
 * DE CREDIT IS VERPLICHT. 3DBAG staat onder CC BY 4.0 en die licentie eist
 * naamsvermelding; een blok zonder deze regel mag niet gepubliceerd worden.
 */
export function dakBron(laag = null) {
  const l = laag || laadDakvlakken().laag;
  if (!l) return null;
  return {
    naam: l.bron,
    url: l.bron_url || 'https://3dbag.nl/',
    opgehaald: l.bron_datum,
    licentie: l.licentie,
    credit: l.credit,
  };
}
