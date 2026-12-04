/* ============================================================================
   VIBE ENERGY — DE ACTUALITEITSDATUM IN EEN BESTAAND JSON-LD-BLOK
   ----------------------------------------------------------------------------
   §25 noemt actualiteitsdatums met zoveel woorden. Gemeten op 4 december 2026
   over de hele werkboom: 454 HTML-bestanden, 431 met een ld+json-blok, 396
   met `dateModified` — 35 dus zonder. Alle 35 zijn met de hand geschreven
   wortelpagina's; `scripts/seo/herstel-bestaand.mjs` gaf hun WebPage-knoop
   `gewijzigd: null` mee, en `schema.mjs:121` zet `dateModified` alleen bij een
   waarde. Een machinelezer kreeg daar dus geen actualiteitssignaal, terwijl de
   sitemap voor diezelfde pagina's wél een `lastmod` afgaf.

   WAAROM DIT EEN APARTE MODULE IS. Twee redenen, en de tweede is de
   belangrijkste.

     1 De pagina's dragen hun JSON-LD al. Een datum erbij zetten is dus geen
       kwestie van de knoop anders bouwen maar van een bestaand blok
       BIJWERKEN, en dat is precies de bewerking die nergens bestond.
     2 Zij is PUUR en daarom toetsbaar. `herstel-bestaand.mjs` leest en
       schrijft de werkboom; een regel die in zo'n script zit, is alleen te
       meten door de hele site te herschrijven.

   HET BLOK WORDT GEPARSEERD EN NIET MET EEN REGEX BEWERKT. Een JSON-LD-blok
   is JSON; er met een tekstvervanging in prikken is hoe een tweede
   escapingregel ontstaat. De heruitvoer gaat door `graaf()`, dezelfde
   serialisatie die de generator gebruikt, zodat beide wegen dezelfde bytes
   geven.
   ========================================================================== */
import { graaf } from './schema.mjs';

const LD = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/;

/**
 * Het JSON-LD-blok uit een pagina, al ontdaan van de HTML-ontsnapping.
 * @returns {{ruw: string, graaf: object} | null}
 */
export function leesLd(html) {
  const m = LD.exec(String(html ?? ''));
  if (!m) return null;
  /* `graaf()` ontsnapt `</` naar `<\/` zodat het blok geen `</script>` kan
     bevatten. Dat terugdraaien is geen cosmetica: zonder dit faalt JSON.parse
     niet, maar krijgt elke URL met een slash een backslash erbij. */
  const tekst = m[1].replace(/<\\\//g, '</');
  try {
    const g = JSON.parse(tekst);
    return { ruw: m[0], graaf: g };
  } catch {
    return null;
  }
}

/** De WebPage-knoop uit een @graph, of null. */
export function webpaginaKnoop(g) {
  const knopen = Array.isArray(g?.['@graph']) ? g['@graph'] : [];
  return knopen.find((k) => typeof k?.['@id'] === 'string' && k['@id'].endsWith('#webpage')) || null;
}

/**
 * Zet (of vervangt) `dateModified` op de WebPage-knoop van een pagina.
 *
 * @param {string} html   de hele pagina
 * @param {string|null} datum  ISO-datum, of null om de eigenschap te WISSEN
 * @returns {{html: string, gewijzigd: boolean}}
 *   `gewijzigd` is false zodra er niets te doen was: geen blok, geen
 *   WebPage-knoop, of de datum stond er al. Dat onderscheid is nodig omdat
 *   het aanroepende script alleen schrijft wat werkelijk verandert.
 */
export function zetDateModified(html, datum) {
  const bron = String(html ?? '');
  const gelezen = leesLd(bron);
  if (!gelezen) return { html: bron, gewijzigd: false };
  const knoop = webpaginaKnoop(gelezen.graaf);
  if (!knoop) return { html: bron, gewijzigd: false };

  const nu = knoop.dateModified ?? null;
  const doel = datum || null;
  if (nu === doel) return { html: bron, gewijzigd: false };

  /* DE EIGENSCHAP KOMT OP DEZELFDE PLEK ALS BIJ DE GENERATOR: `webpagina()`
     in schema.mjs zet hem als LAATSTE veld van de knoop. Een knoop opnieuw
     opbouwen in plaats van muteren houdt die volgorde gelijk, en daarmee de
     bytes van een gegenereerde en een herstelde pagina. */
  const vervangen = { ...knoop };
  delete vervangen.dateModified;
  if (doel) vervangen.dateModified = doel;

  const knopen = gelezen.graaf['@graph'].map((k) => (k === knoop ? vervangen : k));
  const nieuw = `<script type="application/ld+json">${graaf(knopen)}</script>`;
  return { html: bron.replace(gelezen.ruw, nieuw), gewijzigd: true };
}

/**
 * De bytes zoals zij HOREN te hashen: zonder de datum die zelf uit de hash
 * volgt.
 *
 * ZONDER DEZE NORMALISATIE IS HET GROOTBOEK CIRCULAIR, en dat is geen
 * theorie: de kop van `vingerafdruk.mjs` legt uit dat de plaatshouder bestaat
 * omdat de datum IN de gegenereerde HTML staat. Voor de handgeschreven
 * pagina's stond daar "er zit geen datum in, dus geen circulariteit" — waar
 * tot het moment dat die datum er wél in komt. De datum eruit halen vóór het
 * hashen geeft dezelfde bescherming als de plaatshouder, met één verschil dat
 * hier de doorslag gaf: de hash van een pagina die nog GEEN `dateModified`
 * droeg verandert er niet van, dus het bestaande grootboek blijft geldig en
 * er verschuift geen enkele `lastmod` door deze reparatie.
 */
export function zonderDatestempel(inhoud) {
  return String(inhoud ?? '').replace(/,"dateModified":"[^"]*"/g, '');
}
