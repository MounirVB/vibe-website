/* ============================================================================
   robots.txt — ALLEEN DE SITEMAPREGEL BIJWERKEN, nooit het hele bestand
   ----------------------------------------------------------------------------
   TWEE SCHRIJVERS OP ÉÉN BESTAND, en dat ging op 4 december 2026 mis.

   `sitemap.mjs` schreef hier een volledige robots.txt van achttien regels.
   robots.txt was ondertussen met de hand uitgebreid tot 111: drie
   crawlergroepen, de antwoordmachines bij naam, een `Content-Signal`-regel, en
   zeven interne mappen op Disallow in plaats van vijf. Eén ketenrun langs
   `bouw.mjs` zette het bestand terug op achttien regels en maakte zes toetsen
   rood. De helft van de inhoud was weg.

   De schrijver wist niet wat hij overschreef, en kan dat ook niet weten. Wat
   hij WEL hoort te weten is het sitemapadres — dat volgt uit de sitemaps die
   hij net zelf heeft geschreven. Dus dat is wat hij nog aanraakt.

   WAAROM DIT EEN EIGEN MODULE IS. `sitemap.mjs` heeft geen main-guard: hij
   draait zijn werk op moduleniveau. Een toets die hem importeerde om deze
   functie te bereiken, zou de hele sitemapgeneratie uitvoeren en bestanden in
   de werkboom schrijven. Een toets hoort niet te hoeven kiezen tussen de
   functie bereiken en de werkboom heel laten.
   ========================================================================== */

export const TERUGVAL_ROBOTS = `User-agent: *
Allow: /

# Bouwinvoer, geen inhoud. Deze mappen worden door de statische host wel
# geserveerd maar horen niet gecrawld te worden.
Disallow: /data/
Disallow: /scripts/
Disallow: /docs/
Disallow: /api/
Disallow: /intelligence/
Disallow: /beheer/
Disallow: /uitvoer/

# Sitemap op de host die zelf 200 geeft. De apex vibeenergy.nl stuurt met 301
# door naar www; een sitemapverwijzing naar een doorverwijzing is onnodig.
__SITEMAP__
`;

/**
 * Werkt de sitemapverwijzing in een robots.txt bij, en laat de rest staan.
 *
 * DIT IS EEN FUNCTIE EN GEEN BLOK IN HET SCRIPT, en dat is er met reden van
 * gemaakt. De eerste toets erop draaide het hele script in een kopie van de
 * repository; dat script brak daar af op een ontbrekend HTML-bestand, schreef
 * dus niets, en de toets "elke regel staat er nog" werd groen omdat er niets
 * was gebeurd. Een toets die groen wordt doordat de gemeten handeling niet
 * plaatsvond, meet niets.
 *
 * `bestaand` is null wanneer er geen robots.txt is. Dan komt de terugval, met
 * ALLE ZEVEN interne mappen — niet de vijf die hier eerder stonden, want een
 * terugval die minder dekt dan het bestand dat hij vervangt, is een stille
 * verslechtering.
 */
export function robotsMetSitemap(bestaand, sitemapregel) {
  if (bestaand === null || bestaand === undefined) {
    return { inhoud: TERUGVAL_ROBOTS.replace('__SITEMAP__', sitemapregel), hoe: 'nieuw aangelegd' };
  }
  const regels = bestaand.split('\n');
  const treffers = regels
    .map((r, i) => [r, i])
    .filter(([r]) => /^\s*Sitemap\s*:/i.test(r));

  if (!treffers.length) {
    return {
      inhoud: `${bestaand.replace(/\n*$/, '')}\n\n${sitemapregel}\n`,
      hoe: 'sitemapregel toegevoegd',
    };
  }

  /* De eerste treffer wordt de juiste, de overige verdwijnen: twee
     sitemapverwijzingen naar verschillende hosts is erger dan geen, want dan
     is onbekend welke Search Console leest. */
  const [, eerste] = treffers[0];
  const weg = new Set(treffers.slice(1).map(([, i]) => i));
  const uit = regels
    .map((r, i) => (i === eerste ? sitemapregel : r))
    .filter((_, i) => !weg.has(i));
  return {
    inhoud: `${uit.join('\n').replace(/\n*$/, '')}\n`,
    hoe: treffers.length > 1
      ? `sitemapregel bijgewerkt, ${treffers.length - 1} dubbele verwijdering(en)`
      : 'sitemapregel bijgewerkt',
  };
}
