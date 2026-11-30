/* ============================================================================
   PSEO — DE LOKALE PILOTPAGINA
   ----------------------------------------------------------------------------
   Deze module rendert een kandidaat als één zelfstandig HTML-bestand. Zij raakt
   geen enkele bestaande .html, geen sitemap en geen routeregister.

   WAAROM NIET `scripts/seo/lib/sjabloon.mjs` — EEN GEMETEN REDEN, GEEN VOORKEUR.
   `pagina()` daar zet drie dingen in elke uitvoer die op een PILOTBESTAND niet
   thuishoren:
     1. een canonical naar `https://www.vibeenergy.nl/<route>` (via `url()` in
        lib/paden.mjs) — dus een verwijzing naar een URL die niet bestaat;
     2. Google Tag Manager (GTM-KM2V7VQ3) en Clarity, dus meetverkeer vanaf een
        bestand dat niemand mag zien;
     3. `<meta name="robots" content="index, follow">` tenzij je het expliciet
        uitzet.
   Een pilotbestand dat die drie draagt, is niet van een publiceerbare pagina te
   onderscheiden, en dat is precies het verschil dat bewaakt moet worden. De
   opmaak hieronder is daarom eigen, kaal, en draagt bovenaan het besluit met
   zijn redenen.

   `esc()` komt WEL uit sjabloon.mjs: een tweede escaper naast de bestaande is
   een tweede plek waar een ontsnappingsfout kan ontstaan.

   WAT ER OP DE PAGINA STAAT, EN WAT NIET
   · WEL: de kop, de eigen feiten, de grenzen, de bronnen met ophaaldatum en
     HTTP-status, de conversieweg zoals `scripts/seo/conversie.mjs` die bepaalt,
     en het volledige publicatiebesluit met elke poort en haar reden.
   · NIET: letterlijke volzinnen uit de voorwaarden van een netbeheerder (zie de
     kop van entiteiten.mjs), bedragen, en geen enkel persoonsgegeven.
   ========================================================================== */
import { esc } from '../lib/sjabloon.mjs';

/**
 * De platte tekst die in `<main>` komt te staan.
 *
 * `besluit.mjs` meet hierop de uniciteit. Daarom staat deze functie hier en
 * niet in de poort: de poort moet precies meten wat de pagina draagt, en niet
 * een benadering ervan. Het besluitblok zit er NIET in — dat is verantwoording
 * over de pagina en niet de inhoud van de pagina, en het zou bovendien bij elke
 * kandidaat dezelfde woorden toevoegen en de overlapmeting vervuilen.
 */
export function hoofdtekstVan(kandidaat, conversie = null) {
  const delen = [kandidaat.h1];
  for (const b of kandidaat.blokken) {
    delen.push(b.kop);
    for (const a of b.alineas || []) delen.push(a);
    for (const r of b.lijst || []) delen.push(r);
    for (const br of b.bronnen || []) {
      delen.push([br.naam, br.url, br.opgehaald, br.licentie].filter(Boolean).join(' '));
    }
  }
  if (conversie) {
    delen.push(conversie.kop, conversie.tekst, conversie.ctaTekst);
  }
  return delen.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

/* ============================================================================
   HOE GROOT HET GEDEELDE CONVERSIEBLOK IS — GEMETEN, EN MACHINAAL VASTGEHOUDEN
   ----------------------------------------------------------------------------
   De knop en haar belofte komen uit één centrale component
   (`scripts/seo/conversie.mjs`) en zijn dus op elke kandidaat met hetzelfde
   rapportagetype woordelijk gelijk. Dat blok telt mee in de uniciteitsmeting van
   poort P6, dus hoort zijn omvang bekend te zijn en niet geschat.

   Deze getallen staan hier als CONSTANTE en niet als prozaregel in een
   commentaar, omdat een prozaregel stil verjaart zodra een gedeelde laag
   verandert. `test/pagina.test.mjs` rekent elk getal hieronder opnieuw na uit de
   code zelf; wijkt er één af, dan is de toets rood en moet dit blok worden
   bijgewerkt in plaats van dat een lezer een getal naleest dat niet meer klopt.

   MEETWIJZE (reproduceerbaar):
     shingles(hoofdtekstVan(k, conversieVoor(k))) MINUS
     shingles(hoofdtekstVan(k, null)), over alle kandidaten van
     `scripts/seo/pseo/kandidaten.mjs`.

   Eerder stond hier in `besluit.mjs` "46 tot 50 vijfwoordreeksen … 22,5 % /
   15,6 % / 12,4 %". Dat was op drie pagina's gemeten en op twee ervan verkeerd
   overgeschreven, en de bovengrens 50 gold alleen voor die drie: over alle 78
   kandidaten loopt het blok tot 53 en het aandeel tot 66,2 %.
   ========================================================================== */
export const CONVERSIEBLOK = Object.freeze({
  kandidaten: 78,
  /* HERMETEN OP 30 NOVEMBER 2026. De conversiebelofte veranderde van "u hoort
     binnen twee werkdagen van ons" naar "u krijgt de rapportage direct,
     achter een persoonlijke link", nadat de automatische uitgifte is gemeten.
     Daarmee verandert elk getal hieronder: het blok bevat andere woorden en
     dus andere vijfwoordreeksen. Was: min 46, max 53. */
  /* de omvang van het blok zelf, in vijfwoordreeksen */
  shingles_min: 48,
  shingles_max: 55,
  /* het aandeel van de hoofdtekst dat uit het blok komt, als breuk van twee
     gemeten getallen in plaats van als afgerond percentage */
  kleinste_aandeel: Object.freeze({
    urls: Object.freeze(['/verplichtingen/eed-energie-audit']),
    shingles: 403, blok: 52,
  }),
  /* twee kandidaten halen exact dezelfde maten; daarom een lijst en geen url */
  grootste_aandeel: Object.freeze({
    urls: Object.freeze(['/regios/drenthe', '/regios/flevoland']),
    shingles: 79, blok: 53,
  }),
  /* drie kandidaten van drie families, elk met zijn eigen maat */
  voorbeelden: Object.freeze([
    Object.freeze({ url: '/transportvormen/gto-liander', shingles: 210, blok: 48 }),
    Object.freeze({ url: '/netbeheerders/enexis', shingles: 296, blok: 48 }),
    Object.freeze({ url: '/verplichtingen/label-c-kantoor', shingles: 402, blok: 52 }),
  ]),
  gemeten_op: '2026-11-30',
  gemeten_met: 'node --test "scripts/seo/pseo/test/pagina.test.mjs"',
});

const STIJL = `
  :root { color-scheme: light dark; }
  body { margin: 0; font: 16px/1.55 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  main, header, footer { max-width: 46rem; margin: 0 auto; padding: 0 1.25rem; }
  .vlag { background: #7a1b1b; color: #fff; padding: .75rem 1.25rem; font-weight: 700; }
  .vlag p { max-width: 46rem; margin: 0 auto; }
  h1 { font-size: 1.7rem; line-height: 1.25; margin: 1.5rem 0 .5rem; }
  h2 { font-size: 1.15rem; margin: 2rem 0 .5rem; }
  h3 { font-size: 1rem; margin: 1.25rem 0 .25rem; }
  ul { padding-left: 1.2rem; }
  li { margin: .3rem 0; }
  .lead { font-size: 1.05rem; }
  .besluit { border: 1px solid currentColor; padding: 1rem 1.25rem; margin: 2rem 0; }
  .poort { margin: .6rem 0; }
  .poort b { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .ja { color: #1b6b2a; } .nee { color: #9b1c1c; }
  .bron { font-size: .9rem; }
  .cta { border: 2px solid currentColor; padding: 1rem 1.25rem; margin: 2rem 0; }
  .voet { font-size: .85rem; margin: 3rem 0 2rem; }
  @media (prefers-color-scheme: dark) {
    body { background: #111; color: #eee; }
    .ja { color: #7ddc96; } .nee { color: #ff9c9c; }
  }
`;

function blokHtml(b) {
  const delen = [`  <h2>${esc(b.kop)}</h2>`];
  for (const a of b.alineas || []) delen.push(`  <p class="lead">${esc(a)}</p>`);
  if (b.lijst?.length) {
    delen.push('  <ul>');
    for (const r of b.lijst) delen.push(`    <li>${esc(r)}</li>`);
    delen.push('  </ul>');
  }
  if (b.bronnen?.length) {
    delen.push('  <ul class="bron">');
    for (const br of b.bronnen) {
      const stukken = [];
      stukken.push(br.url ? `<a href="${esc(br.url)}" rel="nofollow noopener">${esc(br.naam || br.url)}</a>` : esc(br.naam || 'bron zonder naam'));
      if (br.opgehaald) stukken.push(`opgehaald ${esc(br.opgehaald)}`);
      if (br.http_status) stukken.push(`HTTP ${esc(String(br.http_status))}`);
      if (br.licentie) stukken.push(esc(br.licentie));
      if (br.url_gemeten === false) stukken.push('deze leesbare url is NIET aangeroepen');
      delen.push(`    <li>${stukken.join(' · ')}</li>`);
    }
    delen.push('  </ul>');
  }
  return delen.join('\n');
}

function poortHtml(p) {
  return `    <p class="poort"><b>${esc(p.poort)}</b> `
    + `<span class="${p.ok ? 'ja' : 'nee'}">${p.ok ? 'DOOR' : 'WEIGERT'}</span> — ${esc(p.waarom)}</p>`;
}

/**
 * Het hele bestand.
 *
 * @param {object} kandidaat
 * @param {object} besluit   de uitkomst van `beslis()` in besluit.mjs
 * @param {object|null} conversie de uitkomst van `conversieVoor()`
 */
export function paginaHtml(kandidaat, besluit, conversie) {
  const blokken = kandidaat.blokken.map(blokHtml).join('\n\n');
  const poorten = besluit.poorten.map(poortHtml).join('\n');

  const ctaHtml = conversie
    ? `  <div class="cta">
    <h2>${esc(conversie.kop)}</h2>
    <p>${esc(conversie.tekst)}</p>
    <p><a href="${esc(conversie.ctaUrl)}">${esc(conversie.ctaTekst)}</a></p>
    <p class="bron">Deze knop komt uit scripts/seo/conversie.mjs. Rapportagetype
      <b>${esc(kandidaat.rapportagetype)}</b>, vlag ${conversie.aan ? 'AAN' : 'UIT'}${conversie.fallback ? `, terugval op ${esc(conversie.fallback.propositie)}` : ''}.
      Automatische uitgifte: ${conversie.automatisch ? 'ja' : 'nee'}.</p>
  </div>`
    : `  <div class="cta">
    <h2>Geen conversieweg</h2>
    <p class="bron">scripts/seo/conversie.mjs geeft voor deze kandidaat geen conversieweg terug.</p>
  </div>`;

  return `<!DOCTYPE html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(kandidaat.titel)}</title>
<meta name="description" content="${esc(kandidaat.beschrijving)}">
<!-- GEEN canonical: deze pagina heeft geen publieke URL. GEEN analytics. -->
<meta name="robots" content="noindex, nofollow">
<style>${STIJL}</style>
</head>
<body>

<div class="vlag"><p>LOKALE PILOT — NIET GEPUBLICEERD. Besluit:
  ${esc(besluit.status)}. Deze pagina staat niet op de site, niet in een sitemap
  en niet in data/seo/routes.json. De voorgenomen route is
  <code>${esc(kandidaat.url)}</code>.</p></div>

<main>
  <h1>${esc(kandidaat.h1)}</h1>

${blokken}

${ctaHtml}
</main>

<footer>
  <div class="besluit">
    <h2>Het publicatiebesluit</h2>
    <p><b>${esc(besluit.status)}</b> — ${esc(besluit.reden)}</p>
${poorten}
    <h3>Herkomst</h3>
    <p class="bron">Familie <b>${esc(kandidaat.familie)}</b>, entiteit
      <code>${esc(kandidaat.entiteitsleutel)}</code>, rapport-entiteit
      <code>${esc(kandidaat.rapportagetype_entiteit)}</code>, onderwerpmodule
      <code>${esc(kandidaat.subjectmodule)}</code>.</p>
    <p class="bron">Entiteitregister: ${kandidaat.registerrij ? `rij &ldquo;${esc(kandidaat.registerrij)}&rdquo;, advies ${esc(kandidaat.advies)}` : 'geen rij — de zoekvraag voor deze soort is nooit gemeten'}.</p>
    <p class="bron">Gekozen rapportagetype <code>${esc(kandidaat.rapportagetype)}</code>: ${esc(kandidaat.rapportagetype_waarom)}</p>
  </div>
  <p class="voet">Gegenereerd door <code>scripts/seo/pseo/pilot.mjs</code>. Dit
    bestand is een werkstuk voor beoordeling, geen webpagina.</p>
</footer>

</body>
</html>
`;
}
