/* ============================================================================
   CONVERSIEPROPOSITIE PER PAGINASOORT — één tabel, één plek
   ----------------------------------------------------------------------------
   Waarom dit bestand bestaat.

   Gemeten op 2026-11-29: 698 knoppen met het label "Vraag een energiescan aan"
   op 349 regiopagina's, alle wijzend naar /contact — een generiek
   contactformulier dat `lead_type: 'contact'` verstuurt. Er bestond geen
   energiescan, niet als product en niet als formulier, en /energieadvies had
   zelf geen formulier maar twee knoppen met hetzelfde label.

   Drie fouten in dezelfde blokken:
     1. het label beloofde een product dat niet bestaat;
     2. de bestemming was een generiek formulier zonder context;
     3. de begeleidende tekst vroeg om het kwartiersprofiel en de
        aansluitgegevens als INGANG — en dat zijn precies de gegevens die
        volgens de vastgestelde scope tot de commerciële verdieping horen
        (niveau 2), niet tot de eerste conversiedrempel.

   De knoppen worden gegenereerd, dus de reparatie is één wijziging en niet 349
   handmatige edits. Dit bestand is die ene plek. Wanneer de Report Engine
   landt, verandert hier het veld `bestemming` en `lead_type` per soort, en
   alle pagina's volgen in één ketenrun.

   LET OP — de grens tussen fase 0 en fase 1.
   De proposities hieronder beloven een MENSELIJK opgevolgde aanvraag met een
   genoemde termijn. Zij beloven GEEN automatisch gegenereerd rapport. Zodra
   een soort op de Report Engine wordt aangesloten, gaat `automatisch` op true
   en wordt de belofte aangepast. Een handmatig opgevolgde aanvraag mag nooit
   als automatisch rapport worden gepresenteerd.
   ========================================================================== */

/** De termijn die wij in fase 0 kunnen nakomen zonder Report Engine. */
export const TERMIJN_HANDMATIG = 'binnen twee werkdagen';

/**
 * Per paginasoort: wat beloven wij, waar landt de aanvraag, en onder welke
 * leadsoort komt hij in het CRM.
 *
 * `lead_type` moet een soort zijn die het platform voor merk `vibe` accepteert.
 * Gemeten: dat zijn `netcongestie`, `contact` en `brochure`. Een nieuwe soort
 * toevoegen vraagt een wijziging aan de kant van het platform; tot die er is
 * valt alles terug op een geaccepteerde soort, met de werkelijke bedoeling in
 * `metadata.propositie`. Zo gaat de context niet verloren en wordt er toch
 * geen lead geweigerd.
 */
export const PROPOSITIES = {
  gebied: {
    label: 'Vraag een energieadvies voor dit gebied aan',
    bestemming: 'energieadvies',
    lead_type: 'contact',
    propositie: 'gebiedsadvies',
    automatisch: false,
    belofte:
      'U krijgt een advies op maat voor deze regio: welke netbeheerder er zit, waar de knelpunten ' +
      'liggen en welke ingrepen hier aantoonbaar werken.',
  },
  pand: {
    label: 'Vraag een energieadvies voor uw pand aan',
    bestemming: 'energieadvies',
    lead_type: 'contact',
    propositie: 'pandadvies',
    automatisch: false,
    belofte:
      'Wij kijken naar uw pand en uw gemeente, en komen terug met wat er binnen de bestaande ' +
      'aansluiting mogelijk is.',
  },
  netcongestie: {
    label: 'Vraag een netcongestie-analyse aan',
    bestemming: 'energieadvies',
    lead_type: 'netcongestie',
    propositie: 'netcongestie',
    automatisch: false,
    belofte:
      'Wij zoeken op welke netbeheerder u heeft, wat daar de status is voor afname en teruglevering, ' +
      'en welke contractvormen er bestaan voor uw situatie.',
  },
  oplossing: {
    label: 'Vraag een energieadvies aan',
    bestemming: 'energieadvies',
    lead_type: 'contact',
    propositie: 'oplossingadvies',
    automatisch: false,
    belofte:
      'Wij kijken of deze oplossing bij uw situatie past, en wat ervoor nodig is.',
  },
};

/**
 * De conversiesectie voor een paginasoort, klaar voor `conversie()`.
 *
 * @param {string} soort    sleutel in PROPOSITIES
 * @param {object} ctx
 * @param {string} ctx.kop        de kop boven de sectie
 * @param {string} ctx.route      de route van de PAGINA waarop de knop staat;
 *                                gaat mee als herkomst zodat de aanvraag
 *                                vooraf verrijkt is en de bezoeker niets hoeft
 *                                te herhalen wat wij al weten
 * @param {object} [ctx.secundair] optionele tweede knop
 */
export function conversieVoor(soort, { kop, route, secundair }) {
  const p = PROPOSITIES[soort];
  if (!p) throw new Error(`onbekende conversiepropositie '${soort}'`);

  /* De herkomst gaat als queryparameter mee. Het formulier leest hem en stuurt
     hem door als metadata, zodat de lead weet waar hij vandaan komt zonder dat
     de bezoeker het invult.

     De route blijft een ROUTE: conversie() past zelf href() toe, dus een
     samengestelde URL hier zou dubbel verwerkt worden. De query gaat als
     apart veld mee. */
  return {
    kop,
    /* De belofte en de termijn staan in de tekst, niet alleen in het label.
       Een bezoeker moet vóór de klik weten wat hij krijgt en wanneer. */
    tekst: `${p.belofte} Een aanvraag kost een minuut; u hoort ${TERMIJN_HANDMATIG} van ons.`,
    /* Het anker hoort erbij. Zonder #aanvraag landt de bezoeker bovenaan een
       pagina van ~2.590 woorden en staat het formulier 22 schermen lager op
       mobiel — gemeten in Chromium: 18.886 van 22.270 px. Een knop die een
       aanvraag belooft en een artikel levert, is nog steeds een misleidende
       CTA, ook als het label nu klopt. */
    primair: { route: p.bestemming, label: p.label, query: { van: route, p: p.propositie }, anker: '#aanvraag' },
    secundair,
  };
}

/** Alle leadsoorten die in de proposities voorkomen — voor de poort. */
export function gebruikteLeadsoorten() {
  return [...new Set(Object.values(PROPOSITIES).map((p) => p.lead_type))].sort();
}
