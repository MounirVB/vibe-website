/* ============================================================================
   BROWSERREIS — WELKE CONVERSIEKNOP WORDT GEVOLGD, EN WAAROM DIE
   ----------------------------------------------------------------------------
   GEMETEN DEFECT. `scripts/browsertest-paginareis.mjs` koos zijn knop met
   `[...document.querySelectorAll('a[data-conversie]')].pop()` — op regel 200
   om hem te LEZEN en op regel 221 om hem te KLIKKEN. `.pop()` is de LAATSTE
   in documentorde, en dat is op deze site de knop onderaan de pagina. De
   hero-CTA die 349 pagina's bovenaan dragen, werd in geen enkele reis
   aangeklikt. §64 eist de volledige keten en geen geïsoleerde frontendtest;
   de reis bewees dus de werking van de aangesloten knop en niet van de knop
   die de meeste bezoekers als eerste zien.

   WAAROM DE KEUZE HIER STAAT EN NIET IN DAT SCRIPT.
   `browsertest-paginareis.mjs` start bij het laden een browser en eindigt met
   `process.exit`; hij is niet te importeren en dus niet te toetsen. De
   DOM-kant blijft daar — een `querySelectorAll` hoort in de pagina — maar de
   KEUZE is een pure functie over de lijst die daaruit komt, en die staat
   hier. Dezelfde opzet als `leadkeuze.mjs` ernaast.

   DE EERSTE IN DOCUMENTORDE IS DE HERO, en dat is een aanname die hardop
   moet staan: documentorde is niet hetzelfde als visuele orde. Op deze site
   staat de hero bovenaan de `<main>` en komt hij dus als eerste in de
   documentorde; een knop die met CSS naar boven wordt geschoven zou dat
   breken. De uitkomst draagt daarom `waarom` mee, zodat de reis kan melden
   WELKE knop hij volgt en op welke grond.

   EN ALLE KNOPPEN WORDEN GEKEURD, niet alleen de gevolgde. Een reis kan er
   één klikken; de contextparameters van de andere zijn zonder klik te lezen.
   Dat is het verschil tussen 'de knop die wij volgen werkt' en 'elke knop op
   deze pagina draagt zijn context mee'.
   ========================================================================== */

/** De parameters die elke conversieknop hoort mee te geven. */
export const VERPLICHTE_PARAMETERS = Object.freeze(['van', 'rapportagetype']);

/**
 * De knop die de reis volgt.
 *
 * @param {{index: number, href: string, tekst?: string, type?: string}[]} knoppen
 *   in DOCUMENTORDE, zoals `querySelectorAll` ze teruggeeft.
 * @returns {{ok: boolean, knop: object|null, aantal: number, waarom: string}}
 */
export function kiesConversieknop(knoppen) {
  const lijst = Array.isArray(knoppen) ? knoppen.filter(Boolean) : [];
  if (!lijst.length) {
    return {
      ok: false,
      knop: null,
      aantal: 0,
      waarom: 'geen a[data-conversie] op deze pagina; zij is niet aangesloten en de rest van '
        + 'deze reis heeft geen betekenis',
    };
  }
  /* DE EERSTE EN NIET DE LAATSTE. Zie de kop: `.pop()` koos de voetknop. */
  const knop = lijst[0];
  return {
    ok: true,
    knop,
    aantal: lijst.length,
    waarom: lijst.length === 1
      ? 'deze pagina draagt één conversieknop; die wordt gevolgd'
      : `de EERSTE van ${lijst.length} conversieknoppen in documentorde — de hero-CTA. `
        + 'De overige worden gelezen maar niet geklikt.',
  };
}

/**
 * Welke knoppen hun context NIET meegeven.
 *
 * @param {object[]} knoppen
 * @param {string} basis  de basis-URL, om een relatieve href te kunnen lezen
 * @param {string[]} [verplicht]
 * @returns {{ok: boolean, gebreken: {index: number, href: string, mist: string[]}[], gekeurd: number}}
 */
export function contextGebreken(knoppen, basis, verplicht = VERPLICHTE_PARAMETERS) {
  const lijst = Array.isArray(knoppen) ? knoppen.filter(Boolean) : [];
  const gebreken = [];
  for (const k of lijst) {
    let params;
    try {
      params = new URL(String(k.href ?? ''), basis).searchParams;
    } catch {
      gebreken.push({ index: k.index, href: String(k.href ?? ''), mist: ['een leesbare href'] });
      continue;
    }
    /* EEN LEGE PARAMETER IS GEEN PARAMETER. `?van=` draagt de context niet, en
       `params.get('van')` geeft daar de lege tekst terug — die zou als
       aanwezig lezen. */
    const mist = verplicht.filter((naam) => !String(params.get(naam) ?? '').trim());
    if (mist.length) gebreken.push({ index: k.index, href: k.href, mist });
  }
  return { ok: gebreken.length === 0, gebreken, gekeurd: lijst.length };
}
