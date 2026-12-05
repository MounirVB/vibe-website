/* ============================================================================
   DE TWEE PROFIELEN VAN DE BROWSERACCEPTATIE — §64, desktop en mobiel
   ----------------------------------------------------------------------------
   §64 vraagt elke reis op DESKTOP EN MOBIEL. Tot 5 december 2026 stond die
   keuze als twee ternaries in `scripts/browsertest-paginareis.mjs`:

       const BREED = MOBIEL ? 390 : 1440;
       const HOOG  = MOBIEL ? 844 : 1000;
       ... Emulation.setDeviceMetricsOverride({ deviceScaleFactor: 2, mobile })

   DAT IS EEN HALVE MOBIELE METING. Er ging een breedte mee en een vlag, maar
   geen pixelratio van een telefoon, geen aanraakscherm en geen mobiele
   User-Agent. Een pagina die op `navigator.maxTouchPoints` of op de UA kijkt,
   kreeg in de 'mobiele' helft van het harnas dus het bureaubladantwoord — en
   dan meet de mobiele reis de mobiele weg niet.

   HET MOBIELE PROFIEL KOMT HIER NIET VANDAAN. Het staat in
   `scripts/seo/lib/echte-browser.mjs` als `MOBIEL`, en het staat daar met een
   grond die in dit onderzoek drie keer is misgegaan: een meegegeven
   User-Agent is géén mobiele browser. `Emulation.setDeviceMetricsOverride` en
   `Emulation.setUserAgentOverride` samen zetten de viewport, de pixelratio,
   het aanraakscherm én de UA, terwijl de verbinding die van echte Chrome
   blijft. Dit bestand IMPORTEERT dat profiel en herhaalt het niet: twee
   plekken met dezelfde getallen lopen uiteen zodra er één wordt bijgewerkt,
   en dan heet de reis mobiel zonder het te zijn.

   HET BUREAUBLADPROFIEL ZET GEEN UA, en dat is geen vergetelheid. De echte
   Chrome die het harnas start, draagt al de juiste bureaublad-UA; die
   overschrijven zou een gegeven vervangen door een aanname.
   ========================================================================== */
import { MOBIEL } from '../seo/lib/echte-browser.mjs';

/** Het bureaubladprofiel van §64: 1440 breed. */
export const DESKTOP = Object.freeze({
  naam: 'desktop 1440',
  breedte: 1440,
  hoogte: 1000,
  pixelratio: 2,
  mobiel: false,
  /* `null` is hier NIET OVERSCHRIJVEN en niet 'leeg'. Zie de kop. */
  ua: null,
});

/**
 * Het profiel voor één helft van een reis.
 *
 * @param {{mobiel?: boolean}} [opties]
 * @returns {{naam: string, breedte: number, hoogte: number, pixelratio: number,
 *            mobiel: boolean, ua: string|null}}
 */
export function profielVoor({ mobiel = false } = {}) {
  if (!mobiel) return DESKTOP;
  return Object.freeze({
    naam: MOBIEL.naam,
    breedte: MOBIEL.breedte,
    hoogte: MOBIEL.hoogte,
    pixelratio: MOBIEL.pixelratio,
    mobiel: true,
    ua: MOBIEL.ua,
  });
}

/**
 * De CDP-opdrachten die één profiel in de browser zetten, in de volgorde
 * waarin zij moeten worden gestuurd.
 *
 * STAAT APART VAN HET VERSTUREN, zodat de keuze te toetsen is zonder een
 * browser te starten. Een toets die hiervoor Chrome moet opstarten, meet de
 * machine mee en valt om onder last.
 *
 * @param {ReturnType<typeof profielVoor>} profiel
 * @returns {Array<[string, object]>}
 */
export function cdpOpdrachten(profiel) {
  const uit = [
    ['Emulation.setDeviceMetricsOverride', {
      width: profiel.breedte,
      height: profiel.hoogte,
      deviceScaleFactor: profiel.pixelratio,
      mobile: profiel.mobiel === true,
    }],
  ];
  if (profiel.ua) uit.push(['Emulation.setUserAgentOverride', { userAgent: profiel.ua }]);
  if (profiel.mobiel) {
    uit.push(['Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }]);
  }
  return uit;
}

export default profielVoor;
