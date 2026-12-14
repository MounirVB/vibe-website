/* ============================================================================
   PROBLEEMKIEZER — DE ENIGE BRON VAN DE MARKUP
   ----------------------------------------------------------------------------
   Vier stappen naar een gesprek in de agenda. Deze module levert de HTML die
   op de pagina staat; vibe/kiezer.js neemt hem over en bouwt stap 2 t/m 4.

   WAAR HIJ STAAT, en dat is een besluit van de directie (14 december 2026):

     - op elke pagina direct onder de paginakop (de hero);
     - op gemeente-, provincie- en bedrijventerreinpagina's ná de eerste
       inhoudssectie, zodat het directe antwoord over die plek eerst komt.

   Wie de plaatsing wil wijzigen: scripts/kiezer/plaats.mjs voor de
   handgeschreven pagina's, en de aanroepen van `probleemkiezer()` in de
   generatoren voor de gegenereerde.

   ZONDER JAVASCRIPT is stap 1 zes werkende links naar het agendascherm op
   /contact, met het gekozen probleem in de query. De sectie heeft vanaf de
   eerste paint haar uiteindelijke hoogte; er verspringt niets als het script
   laadt.

   DE TEKSTEN staan hier en nergens anders; vibe/kiezer.js leest titel,
   uitleg en icoon van stap 1 uit de pagina.
   ========================================================================== */

export const KIEZER_MARKER_BEGIN = '<!-- probleemkiezer:begin -->';
export const KIEZER_MARKER_EIND = '<!-- probleemkiezer:eind -->';

export const PROBLEMEN = [
  { id: 'vol', t: 'Aansluiting zit vol', s: 'Groei zonder zwaardere netaansluiting.',
    k: 'M8 34a16 16 0 0 1 29.9-8M24 34l9-7M11.9 24.6l2.3 1.6M17.5 19.4l1.3 2.4M24 17.5v3M30.5 19.4l-1.3 2.4M22 34a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
    b: 'M37.9 26A16 16 0 0 1 40 34' },
  { id: 'laden', t: 'Laden zonder vermogen', s: 'Meer laadpunten op uw bestaande aansluiting.',
    k: 'M14 41V10a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v31M9 41h28M32 19h3a3 3 0 0 1 3 3v9a2 2 0 0 0 4 0V17l-3-3',
    b: 'M24 15l-4 7h6l-4 7' },
  { id: 'sturing', t: 'Assets slim aansturen', s: 'Batterij, zon en laden als één intelligent systeem.',
    k: 'M24 7L6 17l18 10 18-10zM6 26l18 10 18-10', b: 'M6 34l18 10 18-10' },
  { id: 'pieken', t: 'Pieken in verbruik', s: 'Verlaag uw vermogenspieken en voorkom extra kosten.',
    k: 'M12 38v-6M19 38V26M26 38V20', b: 'M33 38V10' },
  { id: 'terug', t: 'Zonnestroom kan niet weg', s: 'Benut uw eigen opgewekte energie optimaal.',
    k: 'M7 41l5-14h24l5 14zM9.5 34h29M20 27l-2 14M28 27l2 14', b: 'M24 7v3M15 11l2 2M33 11l-2 2M18 21a6 6 0 0 1 12 0' },
  { id: 'groei', t: 'Uitbreiding of meer locaties', s: 'Maak uw vastgoed toekomstbestendig.',
    k: 'M7 42h34M10 42V14l14-6v34M24 42V20h14v22M15 19h4M15 26h4M15 33h4M29 27h4M29 34h4', b: 'M39 5v8M35 9h8' },
];

const BELOFTEN = [
  ['M13 2L4 14h7l-1 8 9-12h-7l1-8z', 'Binnen 60 seconden', true],
  ['M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5', 'Vrijblijvend advies', false],
  ['M4 6h16v15H4zM4 10h16M8 3v4M16 3v4', 'Reactie binnen één werkdag', false],
];

function svg(k, b) {
  return `<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">`
    + `<path class="kz-ink" d="${k}"/><path class="kz-acc" d="${b}"/></svg>`;
}

/**
 * De volledige kiezersectie, met markers zodat scripts/kiezer/plaats.mjs hem
 * in handgeschreven pagina's kan vinden en bijwerken.
 * @param {{ inspring?: string }} [opties]
 */
export function probleemkiezer({ inspring = '  ' } = {}) {
  const i = inspring;
  const kaarten = PROBLEMEN.map((p) => `${i}        <a class="kz-kaart" href="/contact?probleem=${p.id}#plan" data-kiezer-keuze="${p.id}">
${i}          <span class="kz-kaart__ic">${svg(p.k, p.b)}</span>
${i}          <span class="kz-kaart__tekst"><span class="kz-kaart__t">${p.t}</span><span class="kz-kaart__s">${p.s}</span></span>
${i}          <span class="kz-kaart__radio"></span>
${i}        </a>`).join('\n');
  const beloften = BELOFTEN.map(([d, t, accent]) => `${i}          <li><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="${accent ? 'var(--ve-action)' : 'currentColor'}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>${t}</li>`).join('\n');
  return `${i}${KIEZER_MARKER_BEGIN}
${i}<section class="ve-sec ve-sec--lg kz" id="plan-een-gesprek" data-kiezer aria-labelledby="kz-vraag">
${i}  <div class="ve-wrap">
${i}    <div class="kz-kop">
${i}      <div>
${i}        <p class="kz-stap">Stap <span data-kiezer-teller>1</span> van 4</p>
${i}        <h2 class="kz-vraag" id="kz-vraag" data-kiezer-vraag>Met welk probleem <span class="kz-vraag__licht">komt u?</span></h2>
${i}      </div>
${i}      <button type="button" class="kz-terug" data-kiezer-terug hidden>← Vorige stap</button>
${i}    </div>
${i}    <div class="kz-balken" aria-hidden="true"><span class="kz-balk kz-balk--aan" data-kiezer-balk></span><span class="kz-balk" data-kiezer-balk></span><span class="kz-balk" data-kiezer-balk></span><span class="kz-balk" data-kiezer-balk></span></div>
${i}    <div class="kz-raster" data-kiezer-stap>
${kaarten}
${i}    </div>
${i}    <div class="kz-voet">
${i}      <ul class="kz-beloften">
${beloften}
${i}      </ul>
${i}      <button type="button" class="ve-btn ve-btn--primair ve-btn--lg kz-verder" data-kiezer-verder hidden disabled><span data-kiezer-label>Volgende stap</span><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ve-i-pijl"/></svg></button>
${i}    </div>
${i}    <p class="kz-status" data-kiezer-status role="status" aria-live="polite"></p>
${i}  </div>
${i}</section>
${i}${KIEZER_MARKER_EIND}`;
}
