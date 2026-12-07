/* ============================================================================
   SCHEDULER — TEMPOGRENS PER BRON
   ----------------------------------------------------------------------------
   DIT IS DE TWEEDE EIGENSCHAP DIE DE BESTAANDE WACHTRIJ NIET HEEFT, en het
   verschil wordt vaak verward.

   `api/rapport/wachtrij.js` begrenst GELIJKTIJDIGHEID: hoeveel taken er op
   hetzelfde moment lopen. Dat beschermt de eigen machine — per PDF start Chrome
   een proces. Het beschermt de BRON NIET. Twee gelijktijdige taken die elk
   duizend verzoeken na elkaar doen, zijn voor PDOK hetzelfde als duizend
   gelijktijdige: het aantal verzoeken per minuut is wat een dienst van een
   derde merkt, en dat getal staat in geen van beide bestaande wachtrijen.

   Een tempogrens is hier geen netheid maar een voorwaarde om te mogen draaien.
   De bronnen in dit register zijn openbare diensten zonder contract en zonder
   betaling; de enige reden dat wij ze mogen gebruiken, is dat wij ze niet
   belasten.

   DRIE KEUZES:

   1. EEN TOKENEMMER EN GEEN VAST INTERVAL. Een vast interval van twee seconden
      verbiedt ook twee verzoeken direct achter elkaar na een uur stilte, en dan
      duurt een ophaalronde van 340 gemeenten elf minuten zonder dat iemand daar
      iets aan heeft. Een emmer van `capaciteit` tokens die met `per_minuut`
      bijvult, staat een korte uitbarsting toe en begrenst het gemiddelde.

   2. DE KLOK IS EEN ARGUMENT. `nu()` en `wacht()` worden meegegeven. Een
      tempogrens die alleen met echte tijd te toetsen is, wordt getoetst met
      `setTimeout` en dan duurt de toets net zo lang als de grens — en dus wordt
      hij niet getoetst.

   3. DE EMMER HOUDT BIJ HOE LANG ER IS GEWACHT. Dat getal gaat het journaal in.
      Zonder die meting weet niemand of een cyclus van zeven minuten zeven
      minuten aan werk was of zeven minuten aan wachten.
   ========================================================================== */

/**
 * Een tempogrens.
 *
 * @param {number} perMinuut hoeveel verzoeken per minuut gemiddeld toegestaan
 * @param {number} capaciteit hoeveel verzoeken er direct achter elkaar mogen
 */
export function tokenemmer({
  per_minuut: perMinuut = 30,
  capaciteit = null,
  nu = () => Date.now(),
  wacht = (ms) => new Promise((klaar) => { const k = setTimeout(klaar, ms); k.unref?.(); }),
} = {}) {
  if (!(perMinuut > 0)) throw new Error('per_minuut moet groter dan nul zijn; een emmer die nooit bijvult laat nooit iets door');
  const max = capaciteit === null ? Math.max(1, Math.min(perMinuut, 5)) : capaciteit;
  if (!(max >= 1)) throw new Error('capaciteit moet minstens 1 zijn, anders is er nooit een token om te nemen');

  const msPerToken = 60000 / perMinuut;
  const staat = { tokens: max, laatst: nu(), gewacht_ms: 0, genomen: 0, keer_gewacht: 0 };

  function bijvullen() {
    const t = nu();
    const verstreken = Math.max(0, t - staat.laatst);
    staat.tokens = Math.min(max, staat.tokens + verstreken / msPerToken);
    staat.laatst = t;
  }

  /** Hoe lang moet er gewacht worden voordat er een token is? 0 als er een is. */
  function wachttijd() {
    bijvullen();
    if (staat.tokens >= 1) return 0;
    return Math.ceil((1 - staat.tokens) * msPerToken);
  }

  /** Neem een token; wacht als dat nodig is. Geeft de gewachte tijd terug. */
  async function neem() {
    const ms = wachttijd();
    if (ms > 0) {
      staat.gewacht_ms += ms;
      staat.keer_gewacht += 1;
      await wacht(ms);
      bijvullen();
    }
    /* Nooit onder nul. Zou de emmer negatief kunnen worden, dan bouwt een
       uitbarsting een schuld op die daarna minuten lang alles tegenhoudt —
       inclusief de taak die de storing had moeten herstellen. */
    staat.tokens = Math.max(0, staat.tokens - 1);
    staat.genomen += 1;
    return ms;
  }

  return {
    neem,
    wachttijd,
    per_minuut: perMinuut,
    capaciteit: max,
    toestand: () => ({
      per_minuut: perMinuut,
      capaciteit: max,
      tokens: Math.round(staat.tokens * 100) / 100,
      genomen: staat.genomen,
      keer_gewacht: staat.keer_gewacht,
      gewacht_ms: Math.round(staat.gewacht_ms),
    }),
  };
}

/**
 * Een emmer per bron, met een standaard voor bronnen die er geen eigen heeft.
 *
 * Eén gedeelde emmer voor alle bronnen zou betekenen dat een drukke ronde naar
 * PDOK de 3DBAG afknijpt, terwijl dat twee verschillende diensten zijn met
 * verschillende grenzen.
 */
export function tempoper({ standaard = { per_minuut: 30 }, perBron = {}, nu, wacht } = {}) {
  const emmers = new Map();
  return {
    voor(bron) {
      if (!emmers.has(bron)) {
        emmers.set(bron, tokenemmer({ ...standaard, ...(perBron[bron] || {}), nu, wacht }));
      }
      return emmers.get(bron);
    },
    toestand() {
      return Object.fromEntries([...emmers].map(([b, e]) => [b, e.toestand()]));
    },
  };
}
