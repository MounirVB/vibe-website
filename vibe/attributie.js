/* ============================================================================
   VIBE ENERGY — de herkomst van een aanvraag, in één bron
   ----------------------------------------------------------------------------
   Het platform kan per lead vastleggen waar hij vandaan kwam: utm-velden,
   gclid/fbclid, de landingspagina en de verwijzer. Die kolommen bestaan al in
   `marketing_lead_bronnen`, en zonder deze bag bleven ze leeg — dan is de keten
   advertentieklik → aanvraag → afspraak → omzet niet te volgen.

   ══ WAAROM DIT NIETS NIEUWS OPSLAAT ════════════════════════════════════════

   De advertentieparameters staan er AL. Een Custom HTML-tag in de
   GTM-container schrijft bij binnenkomst `vibe_gclid`, `vibe_utm_source`,
   `vibe_utm_medium`, `vibe_utm_campaign` en `vibe_utm_term` in
   `sessionStorage` — zie de lijst in _consent.js, die ze bij een weigering ook
   weer wist. Dit script LEEST die bron en bouwt er de bag van die het platform
   verwacht. Een tweede verzamelmechanisme zou binnen een maand van de eerste
   afwijken.

   ══ TOESTEMMING IS DE GRENS, EN DAT IS HIER GEEN SIER ══════════════════════

   De site zet Google Consent Mode standaard op 'denied'. Zolang er geen
   marketingtoestemming is:

     · wordt er NIETS bewaard dat deze pagina overleeft;
     · gaan alleen de velden mee die voor DEZE aanvraag nodig zijn: de pagina
       waarop het formulier staat en de verwijzer waarmee de bezoeker hier kwam.

   Met toestemming komt daar de eerste aanraking bij: de utm-velden en click-id's
   uit de sessie, plus één tijdstempel in localStorage. Die stempel staat in de
   wislijst van _consent.js, dus een intrekking haalt hem ook echt weg.

   Gebruik:  window.VIBE_ATTRIBUTIE()  →  een platte bag, of null als er niets is
   ========================================================================== */
(function () {
  'use strict';

  var CONSENT_SLEUTEL = 'vibe_consent_v1';
  var EERSTE_SLEUTEL = 'vibe_first_touch';

  function toestemming() {
    try {
      var ruw = localStorage.getItem(CONSENT_SLEUTEL);
      if (!ruw) return null;
      var p = JSON.parse(ruw);
      return p && p.v === 1 ? p : null;
    } catch (e) { return null; }
  }

  function uitSessie(sleutel) {
    try { return sessionStorage.getItem(sleutel) || ''; } catch (e) { return ''; }
  }

  function uitUrl(naam) {
    try {
      var p = new URL(location.href).searchParams.get(naam);
      return p ? String(p).slice(0, 200) : '';
    } catch (e) { return ''; }
  }

  /* De eerste aanraking van deze bezoeker. Alleen met marketingtoestemming, en
     alleen een tijdstempel — geen pad, geen zoekterm, niets wat hem beschrijft. */
  function eersteAanraking(magBewaren) {
    if (!magBewaren) return '';
    try {
      var bestaand = localStorage.getItem(EERSTE_SLEUTEL);
      if (bestaand) return bestaand;
      var nu = new Date().toISOString();
      localStorage.setItem(EERSTE_SLEUTEL, nu);
      return nu;
    } catch (e) { return ''; }
  }

  window.VIBE_ATTRIBUTIE = function () {
    var c = toestemming();
    var magMarketing = !!(c && c.marketing);

    /* Altijd toegestaan: dit is de aanvraag zelf, niet een profiel. De
       landingspagina is hier de pagina waarop het formulier staat; met
       toestemming mag dat de échte eerste pagina van de sessie zijn, maar die
       bewaren we zonder toestemming niet. */
    var bag = {
      landing_page: location.href,
      last_touch_page: location.href,
      referrer: document.referrer || ''
    };

    /* Zonder toestemming houdt het hier op. Een utm-veld uit de URL van DEZE
       klik zou nog verdedigbaar zijn, maar de sessiebron is dat niet — en twee
       regels voor hetzelfde veld maken de grens oncontroleerbaar. */
    if (!magMarketing) return bag;

    bag.utm_source = uitUrl('utm_source') || uitSessie('vibe_utm_source');
    bag.utm_medium = uitUrl('utm_medium') || uitSessie('vibe_utm_medium');
    bag.utm_campaign = uitUrl('utm_campaign') || uitSessie('vibe_utm_campaign');
    bag.utm_term = uitUrl('utm_term') || uitSessie('vibe_utm_term');
    bag.utm_content = uitUrl('utm_content');
    bag.gclid = uitUrl('gclid') || uitSessie('vibe_gclid');
    bag.fbclid = uitUrl('fbclid');
    bag.first_touch_at = eersteAanraking(true);

    /* Lege velden eruit: `bewaarWebsiteherkomst()` schrijft geen rij als er
       niets te melden is, en een bag vol lege strings zou hem laten denken dat
       er wél iets is. */
    var schoon = {};
    for (var k in bag) {
      if (Object.prototype.hasOwnProperty.call(bag, k) && bag[k] !== '' && bag[k] != null) {
        schoon[k] = bag[k];
      }
    }
    return schoon;
  };
})();
