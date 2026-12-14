/* ============================================================================
   PSEO — DE LOKALE PILOTPAGINA, EN HAAR PUBLICATIEGEREDE VARIANT
   ----------------------------------------------------------------------------
   Deze module rendert een kandidaat als één zelfstandig HTML-bestand. Zij raakt
   geen enkele bestaande .html, geen sitemap en geen routeregister.

   TWEE VARIANTEN VAN HETZELFDE BESTAND, EN DAT IS DE OPLOSSING VAN EEN
   TEGENSTRIJDIGHEID IN §24. Die paragraaf eist "Maak iedere batch lokaal
   volledig publicatiegereed" ÉN "Publiceer niet zelfstandig". Eén vorm kan die
   twee niet beide halen: een pilotbestand zonder canonical, zonder JSON-LD en
   met noindex is niet publicatiegereed, en een bestand dat die drie wél draagt
   is niet van een publiceerbare pagina te onderscheiden. Daarom:

     PILOT (standaard)      geen canonical, geen JSON-LD, robots noindex,
                            nofollow, en bovenaan een rode vlag. Dit is de vorm
                            die de pilot schrijft en die ongewijzigd is
                            gebleven.
     PUBLICATIEGEREED       canonical naar de voorgenomen route, de JSON-LD-graaf
                            van scripts/seo/lib/schema.mjs, robots index,
                            follow, en een blok interne links. Deze vorm wordt
                            alleen gerenderd wanneer de aanroeper er expliciet
                            om vraagt, en `pilot.mjs` doet dat uitsluitend met
                            `--publicatiegereed` en nog steeds naar een map
                            buiten de werkboom.

   PUBLICATIEGEREED IS GEEN PUBLICATIE. Geen van beide varianten komt in de
   sitemap, in data/seo/routes.json of in data/seo/publicatiebesluit.json
   terecht; stand GEPUBLICEERD blijft voor deze engine onbereikbaar. Wat de
   tweede vorm toevoegt is dat de vijf artefactcontroles van §24 (interne links,
   canonicals, structured data, mobiele werking, indexeerbaarheid) op een
   werkelijk bestand te MÉTEN zijn in plaats van dat zij met opzet falen.

   WAAROM NIET `scripts/seo/lib/sjabloon.mjs` — EEN GEMETEN REDEN, GEEN VOORKEUR.
   `pagina()` daar zet drie dingen in elke uitvoer die op een PILOTBESTAND niet
   thuishoren:
     1. een canonical naar `https://www.vibeenergy.nl/<route>` (via `url()` in
        lib/paden.mjs) — dus een verwijzing naar een URL die niet bestaat;
     2. Google Tag Manager (GTM-KM2V7VQ3) en Clarity, dus meetverkeer vanaf een
        bestand dat niemand mag zien;
     3. `<meta name="robots" content="index, follow">` tenzij je het expliciet
        uitzet.
   Punt 1 en 3 horen op de publicatiegerede variant juist WEL, en die komen
   daar dan ook van `url()` en van schema.mjs. PUNT 2 BLIJFT ER OOK DAAR UIT:
   meetverkeer vanaf een bestand dat niet geserveerd wordt, vervuilt de meting
   van de echte site, en §24 noemt analytics niet onder de twaalf controles.

   `esc()` komt WEL uit sjabloon.mjs: een tweede escaper naast de bestaande is
   een tweede plek waar een ontsnappingsfout kan ontstaan. De JSON-LD komt van
   schema.mjs om dezelfde reden.

   WAT ER OP DE PAGINA STAAT, EN WAT NIET
   · WEL: de kop, de eigen feiten, de grenzen, de bronnen met ophaaldatum en
     HTTP-status, de conversieweg zoals `scripts/seo/conversie.mjs` die bepaalt,
     en het volledige publicatiebesluit met elke poort en haar reden.
   · NIET: letterlijke volzinnen uit de voorwaarden van een netbeheerder (zie de
     kop van entiteiten.mjs), bedragen, en geen enkel persoonsgegeven.
   ========================================================================== */
import { esc } from '../lib/sjabloon.mjs';
import { url as routeUrl } from '../lib/paden.mjs';
import {
  graaf, organisatie, website, webpagina, kruimelpad,
} from '../lib/schema.mjs';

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
  kandidaten: 90,
  /* 91 -> 90 OP 8 DECEMBER 2026. De subsidieregeling `lokaal` levert geen
     kandidaat meer: geen gemeten loketstand, geen bedrag, geen budget. Zie
     bouwSubsidieregelingen() in entiteiten.mjs. De grenzen van de blokomvang
     veranderen daar niet van — zij lagen bij een verplichting en een
     netbeheerder×gemeente, en die twee families zijn ongemoeid. */
  /* HERMETEN OP 3 DECEMBER 2026, en de toets hieronder dwong dat af — precies
     waarvoor zij er staat. Drie dingen veranderden tegelijk:
       1. de families `woonplaats` en `vastgoedtype` zijn erbij gekomen, dus
          78 → 84 kandidaten;
       2. de gebiedsfamilies lezen nu het gebiedsprofiel, dus dragen zij vier
          gemeten velden méér en is hun hoofdtekst langer. Daardoor is de
          kandidaat met het GROOTSTE aandeel niet langer een provincie
          (/regios/drenthe, 79 reeksen) maar een netbeheerder×gemeente
          (107 reeksen) — die familie leest het profiel met opzet niet, zodat
          zij de gemeentepagina niet overlapt;
       3. het aandeel zelf daalde daarmee van 0,671 naar 0,495.
     Was op 30 november 2026: 78 kandidaten, kleinste 52/403, grootste 53/79.

     HERMETEN OP 5 DECEMBER 2026, opnieuw afgedwongen door de toets. De familie
     `subsidieregeling` is erbij gekomen (84 → 91 kandidaten) en zij schuift
     ALLEEN de bovengrens van de blokomvang op: 55 → 61. Dat is geen groter
     conversieblok maar een ANDER blok — deze familie draagt rapportagetype
     `subsidieverkenning`, en de belofte van dat type ("wij zoeken uit welke
     regelingen er voor uw soort pand en uw locatie gelden") is langer dan die
     van `ems-verkenning` en `vastgoedenergieanalyse`. De zeven pagina's met
     blok 61 zijn precies de zeven subsidieregelingen.
     Het kleinste en het grootste AANDEEL bewogen niet: die liggen bij
     /verplichtingen/eed-energie-audit (52/403) en bij de twee
     netbeheerder×gemeente-pagina's (53/107). */
  /* HERMETEN OP 8 DECEMBER 2026, voor de derde keer afgedwongen door de toets
     eronder — en ook deze keer is het een ANDER blok en niet een groter. De
     vlag `bedrijventerreinrapportage` is aangezet (de terreinmodule levert een
     eigen hoofdstuk), dus dragen de drie bedrijventerreinkandidaten nu de
     belofte van DAT type in plaats van de terugvalpropositie `gebiedsadvies`.
     Die belofte is langer: zij noemt het register, de terreingrens, de panden
     binnen die grens en het bruikbare dakoppervlak.

     ALLEEN DE BOVENGRENS BEWOOG: 61 → 71. De drie pagina's op dat maximum zijn
     precies /bedrijventerreinen/almere, /bedrijventerreinen/groningen en
     /bedrijventerreinen/stadskanaal. De ondergrens blijft 48 (46 pagina's,
     waaronder de vier netbeheerderspagina's), het kleinste aandeel blijft
     /verplichtingen/eed-energie-audit 52/403, het grootste de twee
     liander×gemeentepagina's 53/107, en alle drie de voorbeelden hieronder
     reproduceren tot op de reeks. */
  /* de omvang van het blok zelf, in vijfwoordreeksen */
  /* HERMETEN OP 14 DECEMBER 2026. De H1 van de netbeheerder-, transportvorm-
     en verplichtingkandidaten is herschreven op zoekintentie (kandidaten.mjs):
     korter, met de zoekterm voorop. Daardoor kromp ALLEEN de hoofdtekst:
     eed-energie-audit 403 -> 398, gto-liander 210 -> 208, enexis 296 -> 285,
     label-c-kantoor 402 -> 397. Het blok zelf, de grenzen 48/71 en de
     netbeheerder×gemeente-uitersten (53/107) bewogen niet. */
  shingles_min: 48,
  shingles_max: 71,
  /* het aandeel van de hoofdtekst dat uit het blok komt, als breuk van twee
     gemeten getallen in plaats van als afgerond percentage */
  kleinste_aandeel: Object.freeze({
    urls: Object.freeze(['/verplichtingen/eed-energie-audit']),
    shingles: 398, blok: 52,
  }),
  /* twee kandidaten halen exact dezelfde maten; daarom een lijst en geen url */
  grootste_aandeel: Object.freeze({
    urls: Object.freeze(['/netbeheerders/liander/aalsmeer', '/netbeheerders/liander/aalten']),
    shingles: 107, blok: 53,
  }),
  /* drie kandidaten van drie families, elk met zijn eigen maat */
  voorbeelden: Object.freeze([
    Object.freeze({ url: '/transportvormen/gto-liander', shingles: 208, blok: 48 }),
    Object.freeze({ url: '/netbeheerders/enexis', shingles: 285, blok: 48 }),
    Object.freeze({ url: '/verplichtingen/label-c-kantoor', shingles: 397, blok: 52 }),
  ]),
  gemeten_op: '2026-12-14',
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
  .links { margin: 2rem 0; }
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
 * Het blok met de interne links.
 *
 * DIT BLOK STAAT IN `<main>` EN NIET IN EEN `<nav>` BUITEN `<main>`, en dat is
 * een gemeten keuze. De 34 met de hand geschreven pagina's van deze site dragen
 * hun navigatie buiten `<main>` en halen daarom alle 0 interne links in
 * `<main>`; de 397 gegenereerde pagina's zetten hun verwijzingen erbinnen en
 * halen 6 tot 67. De controle van §24 meet in `<main>`, dus hoort het blok daar
 * te staan — anders meet de controle de navigatie van de sjabloon in plaats van
 * de verwijzingen van deze pagina.
 *
 * DE LINKTEKSTEN TELLEN NIET MEE IN `hoofdtekstVan()`, om dezelfde reden als
 * het besluitblok: 'Over netcongestie' is een verwijzing en geen inhoud, en zij
 * zou bij elke kandidaat van dezelfde familie dezelfde woorden toevoegen en de
 * overlapmeting van poort P6 vervuilen. De omvang van het blok staat wel in de
 * uitvoer van de artefactcontrole, zodat zij niet onzichtbaar is.
 */
function interneLinksHtml(links) {
  if (!links.length) {
    return `  <section class="links">
    <h2>Verwante pagina's</h2>
    <p class="bron">Het routeregister draagt geen enkele INDEX-route die over hetzelfde gebied
      of hetzelfde onderwerp gaat. Er is hier met opzet geen link bijgezet om een aantal te
      halen; §22 verbiedt dat.</p>
  </section>`;
  }
  const rijen = links.map((l) => `      <li><a href="${esc(l.url)}">${esc(l.tekst)}</a>`
    + ` <span class="bron">— ${esc(l.waarom)}</span></li>`).join('\n');
  return `  <section class="links">
    <h2>Verwante pagina's</h2>
    <ul>
${rijen}
    </ul>
    <p class="bron">Elk van deze ${links.length} verwijzingen staat als INDEX in
      data/seo/routes.json en is gekozen op het verband dat erachter staat, niet op aantal.</p>
  </section>`;
}

/**
 * Het hele bestand.
 *
 * @param {object} kandidaat
 * @param {object} besluit   de uitkomst van `beslis()` in besluit.mjs
 * @param {object|null} conversie de uitkomst van `conversieVoor()`
 * @param {object} [opties]
 * @param {boolean} [opties.publicatiegereed] rendert de tweede variant; zie de
 *        kop van deze module. STANDAARD FALSE: wie niets meegeeft, krijgt het
 *        pilotbestand dat er altijd was.
 * @param {{route: string, url: string, tekst: string, waarom: string}[]}
 *        [opties.interneLinks] uit `interneLinksVoor()` in publicatiegereed.mjs.
 *        Alleen gebruikt in de publicatiegerede variant.
 */
export function paginaHtml(kandidaat, besluit, conversie, opties = {}) {
  const { publicatiegereed = false, interneLinks = [] } = opties;
  const blokken = kandidaat.blokken.map(blokHtml).join('\n\n');
  const poorten = besluit.poorten.map(poortHtml).join('\n');
  const paginaUrl = routeUrl(kandidaat.route);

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

  /* De kop verschilt per variant en nergens anders in dit bestand. */
  const kop = publicatiegereed
    ? `<link rel="canonical" href="${esc(paginaUrl)}">
<meta name="robots" content="index, follow">
<!-- GEEN analytics, ook niet in deze variant: meetverkeer vanaf een bestand dat
     niet geserveerd wordt, vervuilt de meting van de echte site. -->
<script type="application/ld+json">${graaf([
    organisatie(),
    website(),
    webpagina({
      url: paginaUrl,
      titel: kandidaat.titel,
      beschrijving: kandidaat.beschrijving,
      gewijzigd: null,
    }),
    kruimelpad(paginaUrl, [
      { naam: 'Vibe Energy', url: `${routeUrl('')}` },
      { naam: kandidaat.h1, url: paginaUrl },
    ]),
  ])}</script>`
    : `<!-- GEEN canonical: deze pagina heeft geen publieke URL. GEEN analytics. -->
<meta name="robots" content="noindex, nofollow">`;

  const vlagHtml = publicatiegereed
    ? `<div class="vlag"><p>PUBLICATIEGEREED, MAAR NIET GEPUBLICEERD. Besluit:
  ${esc(besluit.status)}. Dit bestand draagt alles wat een publiceerbare pagina
  draagt, zodat de twaalf controles van §24 erop te meten zijn. Het staat niet
  op de site, niet in een sitemap en niet in data/seo/routes.json; de
  voorgenomen route is <code>${esc(kandidaat.url)}</code> en zonder een regel in
  data/seo/publicatiebesluit.json komt hij daar nooit.</p></div>`
    : `<div class="vlag"><p>LOKALE PILOT — NIET GEPUBLICEERD. Besluit:
  ${esc(besluit.status)}. Deze pagina staat niet op de site, niet in een sitemap
  en niet in data/seo/routes.json. De voorgenomen route is
  <code>${esc(kandidaat.url)}</code>.</p></div>`;

  return `<!DOCTYPE html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(kandidaat.titel)}</title>
<meta name="description" content="${esc(kandidaat.beschrijving)}">
${kop}
<style>${STIJL}</style>
</head>
<body>

${vlagHtml}

<main>
  <h1>${esc(kandidaat.h1)}</h1>

${blokken}

${ctaHtml}
${publicatiegereed ? `\n${interneLinksHtml(interneLinks)}\n` : ''}</main>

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
    bestand is ${publicatiegereed
    ? 'in de publicatiegerede vorm gerenderd zodat de twaalf controles van §24 erop te meten '
      + 'zijn. Het is daarmee nog steeds een werkstuk voor beoordeling: niemand heeft het '
      + 'vrijgegeven en het staat op geen enkele host.'
    : 'een werkstuk voor beoordeling, geen webpagina.'}</p>
</footer>

</body>
</html>
`;
}
