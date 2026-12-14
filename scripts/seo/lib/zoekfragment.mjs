/* ============================================================================
   DE META-OMSCHRIJVING VAN DE GEBIEDS- EN TERREINPAGINA'S — GESCHREVEN VOOR
   DE ZOEKER, NIET VOOR HET REGISTER
   ----------------------------------------------------------------------------
   AANLEIDING, GEMETEN. data/seo/analytics/gsc-meting.json, 5 nov t/m 2 dec
   2026: 14.548 vertoningen, 127 klikken (CTR 0,87%), gemiddelde positie 22,6.
   Niet-merkgebonden zoekvragen: 9.219 vertoningen en 2 klikken.

   De omschrijvingen van de ruim 2.000 regio- en terreinpagina's waren een
   opsomming van registerfeiten ("Ommen: 2.715 vestigingen, 5
   bedrijventerreinen, relatief veel horeca." / "... volgens IBIS, peiljaar
   2024: 5,9 ha netto · vol · milieucategorie 3."). Dat is juist, maar het
   zegt een zoeker niet waarom hij zou klikken. Een omschrijving is de
   advertentietekst van de pagina in het zoekresultaat.

   DE VORM. Elke omschrijving begint bij het probleem van de bezoeker (de
   aansluiting die knelt), noemt de oplossing in de woorden waarop gezocht
   wordt (batterij, zonnepanelen, laadpalen, sturing) en draagt een lokaal
   feit dat de pagina werkelijk toont (de plaats, de netbeheerder bij
   zekerheid EENDUIDIG, het terrein). Geen belofte die de pagina niet waarmaakt:
   geen "gratis", geen termijn (die hangt af van de vlag `conversieflow`) en
   geen congestiestatus per gemeente (die kent de pagina zelf niet toe).
   "Vaak" en niet "altijd": de gemeentepagina antwoordt zelf "Meestal wel".

   DE LENGTE. Google toont circa 155-160 tekens. Poort 4 waarschuwt boven 165.
   `pas()` probeert de vormen van lang naar kort en neemt de eerste die past,
   zodat een lange plaats- of terreinnaam een bijzin kost en niet de zin
   middenin wordt afgekapt.
   ========================================================================== */

/** De weergavegrens voor een omschrijving, in tekens. */
export const OMSCHRIJVINGSGRENS = 160;

/** De eerste kandidaat die binnen de grens past; anders de kortste. */
export function pas(kandidaten, grens = OMSCHRIJVINGSGRENS) {
  const lijst = kandidaten.filter(Boolean);
  for (const k of lijst) if (k.length <= grens) return k;
  return lijst.reduce((a, b) => (b.length < a.length ? b : a));
}

/**
 * Omschrijving van een gemeentepagina.
 * @param {{naam:string, heeftWerk?:boolean, netbeheerder?:string|null}} f
 */
export function omschrijvingGemeente({ naam, heeftWerk = false, netbeheerder = null }) {
  if (heeftWerk) {
    return pas([
      `Bekijk de energieprojecten die Vibe Energy in ${naam} opleverde, en wat er binnen uw eigen `
        + 'aansluiting kan met batterij, zonnepanelen en sturing.',
      `Energieprojecten van Vibe Energy in ${naam}, en wat er binnen uw eigen aansluiting kan met `
        + 'batterij en zon.',
    ]);
  }
  const kern = `Uitbreiden in ${naam} zonder zwaardere aansluiting? Met batterij, zonnepanelen en `
    + 'slimme sturing lukt dat vaak';
  return pas([
    netbeheerder ? `${kern}, ook in het net van ${netbeheerder}. Bekijk wat er kan.` : null,
    netbeheerder ? `${kern}, ook in het net van ${netbeheerder}.` : null,
    `${kern}. Bekijk wat er kan voor uw pand.`,
    `${kern}.`,
  ]);
}

/**
 * Omschrijving van een provinciepagina.
 * @param {{naam:string, heeftWerk?:boolean, gemeenten:number, terreinen:number, getal:(n:number)=>string}} f
 */
export function omschrijvingProvincie({ naam, heeftWerk = false, gemeenten, terreinen, getal }) {
  if (heeftWerk) {
    return pas([
      `Energieprojecten van Vibe Energy in ${naam}, en per gemeente wat er binnen uw aansluiting kan `
        + 'met batterij, zonnepanelen en sturing.',
      `Energieprojecten van Vibe Energy in ${naam}, en wat er binnen uw aansluiting kan.`,
    ]);
  }
  return pas([
    `Uitbreiden in ${naam} zonder zwaardere aansluiting? Batterij, zonnepanelen en sturing, met per `
      + `gemeente de netbeheerder en ${getal(terreinen)} bedrijventerreinen.`,
    `Uitbreiden in ${naam} zonder zwaardere aansluiting? Batterij, zonnepanelen en sturing voor `
      + `bedrijven in ${getal(gemeenten)} gemeenten.`,
    `Uitbreiden in ${naam} zonder zwaardere aansluiting? Batterij, zonnepanelen en sturing.`,
  ]);
}

/**
 * Omschrijving van een bedrijventerreinpagina.
 * Het oppervlak, 'vol' en de milieucategorie blijven op de pagina en uit de
 * omschrijving: "5,9 ha netto · vol · milieucategorie 3" is registertaal die
 * een zoeker niet tot klikken brengt.
 * @param {{naam:string, gemeente:string, jaar?:string|number}} f
 */
export function omschrijvingTerrein({ naam, gemeente, jaar = '' }) {
  const vraag = `Gevestigd op ${naam} in ${gemeente}?`;
  const aanbod = 'Meer uit uw aansluiting met batterij, zonnepanelen op het dak en laadpalen';
  return pas([
    `${vraag} ${aanbod}, met de IBIS-cijfers${jaar ? ` (${jaar})` : ''} van het terrein.`,
    `${vraag} ${aanbod}.`,
    `${naam}, ${gemeente}: ${aanbod.charAt(0).toLowerCase()}${aanbod.slice(1)}.`,
  ]);
}
