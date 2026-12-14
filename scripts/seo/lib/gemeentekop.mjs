/* ============================================================================
   DE TITEL EN DE H1 VAN EEN GEMEENTEPAGINA — UIT EEN GEMETEN LOKAAL FEIT
   ----------------------------------------------------------------------------
   §23 verbiedt plaatsnaamvervanging in generieke teksten. G-482f7456 benoemt
   precies dat: *"339 van de 436 titels delen één skelet en 343 één H1-skelet"*,
   en het register `data/seo/sjabloonuniciteit.json` noemt onder
   `wat_het_oplossen_werkelijk_vraagt`: *"Een eigen titel en H1 per
   gemeentepagina, gevoed door een gemeten lokaal feit in plaats van door de
   plaatsnaam."* Dat is wat dit bestand doet, en niets meer.

   ─────────────────────── WAT HIER GEEN TWEEDE COMPONENT IS ──────────────────
   Deze module REKENT NIETS UIT. Elk feit komt van de aanroeper, die het al
   heeft: `stuurTakken()` uit regio-inhoud.mjs voor de leidende bedrijfstak,
   `data/bewijs/netbeheerders.json` voor het netgebied en
   `data/bewijs/bedrijventerreinen.json` voor de terreinen. Zij staat APART van
   `genereer.mjs` om één reden: een titelkeuze die als tekenreeksinterpolatie
   middenin een paginabouwer staat, is niet te toetsen zonder de hele keten te
   draaien — en dan wordt zij niet getoetst.

   ───────────────────────── DE DRIE FEITEN, EN WAAROM DIE ────────────────────
   GEMETEN OP 6 DECEMBER 2026 over de 342 gemeenten in data/geo/gemeenten.json:

     leidende bedrijfstak    282 gemeenten dragen een tak met locatiequotient
                             ≥ 1,25 (LQ_STERK); 60 hebben een gemengd profiel.
                             Verdeling over de zeven takken die Vibe bedient:
                             industrie 101, bouwnijverheid 41, vastgoed 32,
                             horeca 30, vervoer en opslag 28, zorg 27,
                             handel 23. Dit is een WOORD dat per gemeente
                             verschilt, en dat is het verschil met een
                             plaatsnaam: de skeletnormalisatie van poort 18
                             vervangt plaatsnamen en getallen, en een takwoord
                             blijft staan.
     netgebied               311 gemeenten EENDUIDIG, 21 OVERWEGEND, 10
                             VERDEELD. Alleen bij EENDUIDIG staat er een naam;
                             bij de andere twee zou de pagina één netbeheerder
                             noemen waar er twee zijn.
     grootste bedrijventerrein
                             het terrein met het grootste NETTO oppervlak uit
                             IBIS. Dit is het meest lokale feit dat deze
                             repository over een gemeente draagt, en het is
                             bijna overal uniek: gemeten levert het 339
                             verschillende H1-skeletten met een grootste groep
                             van 2.

   WAT ER NIET IN STAAT. Geen verzonnen superlatief, geen "beste", geen
   schatting. Elk woord in een kop hieronder komt uit een veld dat de aanroeper
   heeft gemeten, of de vorm valt terug op de vorige. Een gemeente zonder tak,
   zonder eenduidig netgebied en zonder terrein krijgt de oude kop — dat is
   gemeten vier keer, en die vier zijn geen fout maar een gemeente zonder
   bedrijventerrein.

   ──────────────────── HET MERKACHTERVOEGSEL IS VOORWAARDELIJK ───────────────
   Google kapt een titel boven circa 60 tekens af. Het oude sjabloon was juist
   kort gemaakt om daaronder te blijven; een onderscheidend feit kost tekens, en
   dan is de MERKnaam het eerste dat mag wijken. Gemeten na deze keuze: 1 van de
   342 titels komt nog boven 60, en dat is de gemeente 'Nuenen, Gerwen en
   Nederwetten' — een naam van 31 tekens.
   ========================================================================== */

/** Het achtervoegsel dat wijkt als de titel anders wordt afgekapt. */
export const MERKACHTERVOEGSEL = ' | Vibe Energy';

/** De weergavegrens van Google, in tekens. Een keuze op een gemeten gewoonte. */
export const TITELGRENS = 60;

/* ============================================================================
   HET TAKWOORD — KORT, EN NOOIT EEN ANDERE TAK
   ----------------------------------------------------------------------------
   De CBS-namen zijn te lang voor een titel: 'verhuur en handel van onroerend
   goed' is 36 tekens en 'gezondheids- en welzijnszorg' 28. Hieronder staat per
   SBI-code een KORTE vorm, en elke vorm is een samenvatting van dezelfde tak
   en niet van een andere. De sleutel is de SBI-code en niet de naam, zodat een
   gewijzigde CBS-spelling hier hard botst in plaats van stil terug te vallen.

   `keurTakwoorden()` eist dat elke code die `TAK_NAAR_SECTOR` kent ook hier
   staat; anders zou een tak die Vibe wél bedient stil zonder titelwoord
   vallen, en dan valt die gemeente terug op de generieke vorm zonder dat
   iemand dat heeft besloten.
   ========================================================================== */
export const TAKWOORD = Object.freeze({
  307500: 'industrie',                 // industrie
  350000: 'de bouw',                   // bouwnijverheid
  354200: 'handel',                    // handel
  383100: 'logistiek',                 // vervoer en opslag
  389100: 'horeca',                    // horeca
  402000: 'vastgoed',                  // verhuur en handel van onroerend goed
  422400: 'de zorg',                   // gezondheids- en welzijnszorg
});

/**
 * Staat er voor elke tak die Vibe bedient een titelwoord?
 *
 * @param {object} takNaarSector `TAK_NAAR_SECTOR` uit regio-inhoud.mjs
 * @returns {{ok:boolean, bevindingen:string[], gedekt:number}}
 */
export function keurTakwoorden(takNaarSector) {
  const bevindingen = [];
  const codes = Object.keys(takNaarSector || {});
  for (const sbi of codes) {
    if (!TAKWOORD[sbi]) {
      bevindingen.push(`SBI ${sbi} staat in TAK_NAAR_SECTOR en niet in TAKWOORD; die gemeenten `
        + 'vallen stil terug op de generieke titel');
    }
  }
  for (const sbi of Object.keys(TAKWOORD)) {
    if (!takNaarSector?.[sbi]) {
      bevindingen.push(`SBI ${sbi} staat in TAKWOORD en niet in TAK_NAAR_SECTOR; dat woord wordt `
        + 'nooit gebruikt');
    }
  }
  return { ok: bevindingen.length === 0, bevindingen, gedekt: codes.length };
}

/* ============================================================================
   DE VORMEN, ALS REGISTER
   ----------------------------------------------------------------------------
   Elke vorm noemt het FEIT waarop zij rust. Dat is geen opmaak: de poort, het
   verslag en een toets moeten kunnen zien welk gemeten gegeven deze kop heeft
   gekozen, zonder de functie te volgen. De eerste vorm waarvan het feit er is,
   wint; de laatste heeft geen voorwaarde en is de terugval.
   ========================================================================== */
export const TITELVORMEN = Object.freeze([
  Object.freeze({
    sleutel: 'eigen_werk',
    feit: 'een opgeleverd project van Vibe Energy in deze gemeente',
    geldt: (f) => f.heeft_werk === true,
    maak: (f) => `Opgeleverd in ${f.naam}: energie voor bedrijven`,
  }),
  Object.freeze({
    sleutel: 'leidende_tak',
    feit: 'de bedrijfstak met het hoogste locatiequotient (CBS), boven de sterkgrens',
    geldt: (f) => Boolean(f.takwoord),
    maak: (f) => `Zakelijke energie voor ${f.takwoord} in ${f.naam}`,
  }),
  Object.freeze({
    sleutel: 'netgebied',
    feit: 'de netbeheerder van deze gemeente, bij zekerheid EENDUIDIG',
    geldt: (f) => Boolean(f.netbeheerder_kort),
    maak: (f) => `Zakelijke energie in ${f.naam} (${f.netbeheerder_kort})`,
  }),
  Object.freeze({
    sleutel: 'terugval',
    feit: 'geen van de drie feiten is gemeten; dit is de vorm van vóór deze ronde',
    geldt: () => true,
    maak: (f) => `Zakelijke energie in ${f.naam}`,
  }),
]);

export const H1VORMEN = Object.freeze([
  Object.freeze({
    sleutel: 'grootste_terrein_met_buren',
    feit: 'het bedrijventerrein met het grootste netto oppervlak (IBIS), plus de telling',
    geldt: (f) => Boolean(f.grootste_terrein) && f.terreinen > 1,
    maak: (f) => `Batterijopslag en laadpalen voor bedrijven in ${f.naam}: ${f.grootste_terrein} `
      + `en ${f.terreinen - 1} andere bedrijventerreinen`,
  }),
  Object.freeze({
    sleutel: 'enig_terrein',
    feit: 'het enige bedrijventerrein van deze gemeente (IBIS)',
    geldt: (f) => Boolean(f.grootste_terrein) && f.terreinen === 1,
    maak: (f) => `Batterijopslag en laadpalen voor bedrijven in ${f.naam}: bedrijventerrein ${f.grootste_terrein}`,
  }),
  Object.freeze({
    sleutel: 'geen_terrein_met_netgebied',
    feit: 'geen terrein in IBIS, en een eenduidig netgebied',
    geldt: (f) => f.terreinen === 0 && Boolean(f.netbeheerder_kort),
    maak: (f) => `Batterijopslag en laadpalen voor bedrijven in ${f.naam}, netgebied ${f.netbeheerder_kort}`,
  }),
  Object.freeze({
    sleutel: 'terugval',
    feit: 'geen terrein en geen eenduidig netgebied',
    geldt: () => true,
    maak: (f) => `Batterijopslag en laadpalen voor bedrijven in ${f.naam}`,
  }),
]);

/* ============================================================================
   DE FEITEN BIJ ELKAAR — EN WAT ER NIET WORDT AANGENOMEN
   ========================================================================== */
/**
 * De gemeten feiten van één gemeente, in de vorm die de vormen lezen.
 *
 * @param {object} invoer
 * @param {string} invoer.naam              de naam zoals hij in de kop moet staan
 * @param {object|null} [invoer.leidendeTak]  de rij uit `stuurTakken()` met de hoogste lq
 * @param {boolean} [invoer.leidendeTakIsSterk] of die lq boven LQ_STERK ligt
 * @param {object|null} [invoer.netbeheerder] de rij uit data/bewijs/netbeheerders.json
 * @param {Array} [invoer.terreinen]          de terreinen van deze gemeente
 * @param {boolean} [invoer.heeftWerk]        is er een opgeleverd project?
 */
export function feitenVanGemeente({
  naam, leidendeTak = null, leidendeTakIsSterk = false,
  netbeheerder = null, terreinen = [], heeftWerk = false,
} = {}) {
  const lijst = Array.isArray(terreinen) ? terreinen : [];
  /* HET GROOTSTE TERREIN OP NETTO OPPERVLAK, met bruto als terugval. `||` en
     niet `??`: IBIS schrijft een onbekend netto oppervlak als 0, en dan is
     bruto het enige getal dat er is. Dezelfde regel als in
     scripts/rapport/bedrijventerreinen/index.mjs — zie val V6 in bron.mjs. */
  const gesorteerd = [...lijst].sort(
    (a, b) => (b.ha_netto || b.ha_bruto || 0) - (a.ha_netto || a.ha_bruto || 0),
  );
  const grootste = gesorteerd[0]?.naam || null;
  return {
    naam,
    heeft_werk: heeftWerk === true,
    /* ALLEEN BIJ EEN STERKE TAK. Een tak die niet boven het landelijke beeld
       uitkomt, is geen kenmerk van deze gemeente; hem in de titel zetten zou
       een profiel claimen dat de meting niet geeft. */
    takwoord: leidendeTakIsSterk && leidendeTak ? (TAKWOORD[leidendeTak.sbi] || null) : null,
    takcode: leidendeTakIsSterk && leidendeTak ? leidendeTak.sbi : null,
    /* ALLEEN BIJ ZEKERHEID EENDUIDIG, en de KORTE naam. `netbeheerder` draagt
       in dat register de korte vorm ('Enexis') en `netbeheerder_naam` de
       statutaire ('Enexis Netbeheer B.V.'); die laatste is vijftien tekens te
       lang voor een titel. */
    netbeheerder_kort: netbeheerder?.zekerheid === 'EENDUIDIG'
      ? (netbeheerder.netbeheerder || netbeheerder.netbeheerder_naam || null)
      : null,
    terreinen: lijst.length,
    grootste_terrein: grootste,
  };
}

/** De eerste vorm die geldt. Er is altijd één, want de laatste heeft geen voorwaarde. */
function kies(vormen, feiten) {
  for (const v of vormen) {
    let geldt = false;
    try { geldt = Boolean(v.geldt(feiten)); } catch { geldt = false; }
    if (geldt) return v;
  }
  /* Onbereikbaar zolang de laatste vorm geen voorwaarde heeft; `keurVormen()`
     dwingt dat af. Een worp is hier beter dan een lege kop. */
  throw new Error('geen enkele kopvorm geldt; de terugval mist een onvoorwaardelijke vorm');
}

/**
 * De titel en de H1 van deze gemeentepagina, met de grond erbij.
 *
 * @param {object} feiten uit `feitenVanGemeente()`
 * @returns {{titel:string, titelvorm:string, titel_feit:string, titel_merk:boolean,
 *            h1:string, h1vorm:string, h1_feit:string}}
 */
export function kopVoorGemeente(feiten) {
  const tv = kies(TITELVORMEN, feiten);
  const kern = tv.maak(feiten);
  const metMerk = (kern + MERKACHTERVOEGSEL).length <= TITELGRENS;
  const hv = kies(H1VORMEN, feiten);
  return {
    titel: metMerk ? kern + MERKACHTERVOEGSEL : kern,
    titelkern: kern,
    titelvorm: tv.sleutel,
    titel_feit: tv.feit,
    titel_merk: metMerk,
    h1: hv.maak(feiten),
    h1vorm: hv.sleutel,
    h1_feit: hv.feit,
  };
}

/**
 * Zijn de twee registers bruikbaar?
 *
 * DRIE EISEN, en alle drie zijn gaten die anders pas in de uitvoer opvallen:
 * elke vorm noemt een feit, elke vorm maakt een niet-lege kop, en de LAATSTE
 * vorm heeft geen voorwaarde — anders kan er een gemeente zijn zonder kop.
 */
export function keurVormen() {
  const bevindingen = [];
  for (const [naam, vormen] of [['TITELVORMEN', TITELVORMEN], ['H1VORMEN', H1VORMEN]]) {
    if (!vormen.length) { bevindingen.push(`${naam} is leeg`); continue; }
    for (const v of vormen) {
      if (!v.sleutel) bevindingen.push(`${naam}: een vorm zonder sleutel`);
      if (!v.feit) bevindingen.push(`${naam}/${v.sleutel}: geen feit genoemd`);
      if (typeof v.geldt !== 'function') bevindingen.push(`${naam}/${v.sleutel}: geldt is geen functie`);
      if (typeof v.maak !== 'function') bevindingen.push(`${naam}/${v.sleutel}: maak is geen functie`);
    }
    const laatste = vormen[vormen.length - 1];
    if (laatste.sleutel !== 'terugval') {
      bevindingen.push(`${naam}: de laatste vorm heet '${laatste.sleutel}' en niet 'terugval'`);
    }
    /* DE TERUGVAL MOET ONVOORWAARDELIJK ZIJN. Met een lege feitenverzameling
       moet er een kop uitkomen; anders kan een gemeente zonder enig feit geen
       kop krijgen. */
    try {
      const uit = laatste.maak({ naam: 'X', terreinen: 0 });
      if (!uit || !String(uit).trim()) bevindingen.push(`${naam}: de terugval levert een lege kop`);
      if (!laatste.geldt({})) bevindingen.push(`${naam}: de terugval heeft een voorwaarde`);
    } catch (e) {
      bevindingen.push(`${naam}: de terugval wierp een fout: ${e.message}`);
    }
  }
  return { ok: bevindingen.length === 0, bevindingen };
}
