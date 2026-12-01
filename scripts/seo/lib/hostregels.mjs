/* ============================================================================
   DE HOSTREGELS — welk pad serveert deze host, en welk niet
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAAT. De conversie-integratie wijst 395 knoppen naar
   `/aanvraag`. Of die URL werkt, hangt niet van deze repository af maar van de
   host, en er staat GEEN hostingconfiguratie in de repo: geen `_redirects`,
   geen `_headers`, geen `nginx.conf`, geen `Caddyfile`. Alleen
   `railpack.json` met `{"provider":"staticfile"}`.

   WAT ER WEL IS GEMETEN, en dat is genoeg om de regels te kennen.

   `intelligence/docs/PRODUCTIE.md` legt vast: builder RAILPACK, provider
   `staticfile`, resolveert Caddy, de REPOWORTEL is de webroot, en elke push
   naar `main` is een productiedeploy van de hele wortel. De kop van `404.html`
   draagt drie metingen van 9 november 2026 op productie:

     /regios/gelderland/vibe/vibe.css  -> 404  (terwijl /vibe/vibe.css 200 geeft)
     /regios/gelderland/projecten      -> 404
     /contact/                         -> 404  (de trailing-slash-vorm)

   OP 1 DECEMBER 2026 OPNIEUW GEMETEN, read-only op www.vibeenergy.nl:

     /netcongestie   200, 29.150 B
     /sectoren       200, 42.956 B
     /aanvraag       404,  5.909 B
     /aanvraag/      404,  5.909 B

   De laatste twee zijn GEEN hostingprobleem: `aanvraag/` staat niet op
   origin/main. Gemeten: `git ls-tree -r origin/main` geeft nul bestanden onder
   `aanvraag/`. De pagina is nooit uitgerold.

   DE HOST IS IN EEN GEISOLEERDE OPSTELLING GEREPRODUCEERD, met Caddy 2.11.7 op
   deze machine en de webroot zoals `railpack.json` hem oplevert (de repowortel
   minus de exclude-lijst). Twee configuraties zijn getoetst omdat de exacte
   `try_files` van de provider niet in de repo staat:

     A  try_files {path} {path}.html {path}/index.html
     B  try_files {path} {path}.html

   BEIDE reproduceren alle bekende productiefeiten — /contact 200, /contact/
   404, een onbekend pad 404 met exact 5.909 B, dezelfde grootte als productie.
   Zij zijn dus op de productiemetingen NIET te onderscheiden. Het verschil
   zit alleen bij een map met een index:

     A  /aanvraag  -> 200
     B  /aanvraag  -> 308 naar /aanvraag/ -> 200

   EN DAT MAAKT VOOR DE KETEN NIETS UIT, want een 308 behoudt de querystring.
   Gemeten onder variant B:

     GET /aanvraag?van=netcongestie&p=netcongestie&intentie=netcongestie
         &rapportagetype=netcongestieanalyse
       -> 308 naar /aanvraag/?van=netcongestie&p=netcongestie
                   &intentie=netcongestie&rapportagetype=netcongestieanalyse
       -> 200, 10.483 B

   De herkomst en het rapportagetype overleven de doorverwijzing volledig. Dat
   was de open vraag uit de vorige oplevering en zij is hiermee beantwoord.

   WAT DIT BESTAND DOET: de try_files-regels als zuivere functie, zodat een
   poort elke uitgegeven ctaUrl tegen de WERKELIJKE bestandsboom kan leggen
   vóór er iets wordt uitgerold. Een bestemming die 404 zou geven, valt dan hier
   om en niet bij een bezoeker.
   ========================================================================== */

/** De twee configuraties die de productiemetingen reproduceren. */
export const HOSTVARIANT = Object.freeze({
  MET_DIRECTORY_INDEX: 'MET_DIRECTORY_INDEX',
  ZONDER_DIRECTORY_INDEX: 'ZONDER_DIRECTORY_INDEX',
});

/** Wat de host met een pad doet. */
export const UITKOMST = Object.freeze({
  BESTAND: 'BESTAND',             // er wordt een bestand geserveerd (200)
  DOORVERWIJZING: 'DOORVERWIJZING', // 308 naar de slash-vorm, daarna een bestand
  VIERNULVIER: 'VIERNULVIER',     // 404.html, met de URL ongewijzigd
});

/**
 * Welk bestand de host voor dit pad serveert.
 *
 * `bestaat(relpad)` zegt of een bestand in de webroot bestaat; `isMap(relpad)`
 * of het een map is. Die twee komen van de aanroeper, zodat deze functie geen
 * schijf raakt en in een toets met een verzonnen boom te gebruiken is.
 *
 * DE QUERYSTRING EN HET ANKER DOEN NIET MEE. Een statische host kijkt alleen
 * naar het pad; dat is gemeten (dezelfde 200 met en zonder parameters) en het
 * is ook de reden dat de attributie een doorverwijzing overleeft.
 */
export function serveert(url, { bestaat, isMap, variant = HOSTVARIANT.MET_DIRECTORY_INDEX } = {}) {
  const pad = String(url || '').split('#')[0].split('?')[0];
  if (!pad.startsWith('/')) {
    return { uitkomst: UITKOMST.VIERNULVIER, waarom: `'${pad}' is geen absoluut pad` };
  }

  const kaal = pad.replace(/^\/+/, '');
  const eindigtOpSlash = pad.length > 1 && pad.endsWith('/');

  /* De wortel. `/` serveert index.html — gemeten: 200 met 38.688 B. */
  if (kaal === '' || kaal === '/') {
    return bestaat('index.html')
      ? { uitkomst: UITKOMST.BESTAND, bestand: 'index.html' }
      : { uitkomst: UITKOMST.VIERNULVIER, waarom: 'index.html bestaat niet' };
  }

  const zonderSlash = kaal.replace(/\/+$/, '');

  /* 1 · het pad zelf als bestand. */
  if (!eindigtOpSlash && bestaat(zonderSlash) && !isMap(zonderSlash)) {
    return { uitkomst: UITKOMST.BESTAND, bestand: zonderSlash };
  }

  /* 2 · het pad met .html erachter. DIT IS DE WEG VAN ALLE 448 SITEPAGINA'S.
     En dit is ook waarom `/contact/` 404 geeft: met een sluitende streep wordt
     er `contact/.html` gezocht, en dat bestaat niet. Gemeten op productie op
     9 november 2026 en hier gereproduceerd. */
  if (!eindigtOpSlash && bestaat(`${zonderSlash}.html`)) {
    return { uitkomst: UITKOMST.BESTAND, bestand: `${zonderSlash}.html` };
  }

  /* 3 · een map met een index. Hier lopen de twee varianten uiteen. */
  const index = `${zonderSlash}/index.html`;
  if (bestaat(index)) {
    if (eindigtOpSlash) return { uitkomst: UITKOMST.BESTAND, bestand: index };
    if (variant === HOSTVARIANT.MET_DIRECTORY_INDEX) {
      return { uitkomst: UITKOMST.BESTAND, bestand: index };
    }
    /* Caddy's file_server verwijst een map met 308 naar de slash-vorm. Een 308
       behoudt methode EN querystring — gemeten, de volledige parameterreeks
       kwam ongeschonden aan. */
    return {
      uitkomst: UITKOMST.DOORVERWIJZING,
      naar: `${pad}/`,
      bestand: index,
      waarom: 'Caddy verwijst een map met 308 naar de slash-vorm; de querystring blijft intact',
    };
  }

  return {
    uitkomst: UITKOMST.VIERNULVIER,
    waarom: `geen ${zonderSlash}, geen ${zonderSlash}.html en geen ${index}`,
  };
}

/**
 * Komt de bezoeker uiteindelijk bij een bestand uit?
 *
 * Een doorverwijzing telt als AANKOMEN: zij houdt de querystring vast, en dat
 * is het enige wat voor de attributie telt. Een 404 niet.
 */
export function komtAan(url, opties) {
  const u = serveert(url, opties);
  return u.uitkomst === UITKOMST.BESTAND || u.uitkomst === UITKOMST.DOORVERWIJZING;
}
