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

/* ============================================================================
   DE BESTEMMING — één plek, en dat was zij niet
   ----------------------------------------------------------------------------
   GEMETEN AFWIJKING OP 30 NOVEMBER 2026. Dit bestand zette per propositie
   `bestemming: 'energieadvies'` met anker `#aanvraag`. `scripts/seo/conversie.mjs`
   had intussen zijn eigen `BESTEMMING = { route: 'aanvraag/', anker: '' }`, en
   gaf 395 knoppen uit naar `/aanvraag`. De classificatie las DIT bestand en
   schreef dus voor alle 423 routes een `cta_gewenst` naar `/energieadvies` —
   een gewenste CTA die afweek van de geïmplementeerde, zonder dat iets rood
   werd.

   De kop van dit bestand voorspelde die stap trouwens zelf: "Wanneer de Report
   Engine landt, verandert hier het veld bestemming en lead_type per soort, en
   alle pagina's volgen in één ketenrun."

   WAAROM DE BESTEMMING IS VERZET en niet alleen hier opgeschreven:
   `/energieadvies` draagt een BROCHUREformulier — geen adresmatching, geen
   rapportage. De aanvraagreis op `/aanvraag/` is de enige route die een
   document oplevert; gemeten met een volledige browserreis tot rapport en
   lead.

   Het anker is leeg: `/aanvraag/` IS het formulier en heeft geen artikel
   erboven. Op `/energieadvies` was `#aanvraag` nodig omdat het formulier daar
   22 schermen lager stond (18.886 van 22.270 px, gemeten in Chromium).
   ========================================================================== */
import { staatAan, weigering } from '../../vlaggen.mjs';

export const BESTEMMING = { route: 'aanvraag', anker: '' };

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
    lead_type: 'contact',
    propositie: 'gebiedsadvies',
    /* ======================================================================
       DEZE BESTEMMING STAAT HIER WEER, en zij repareert een LATENTE regressie.
       ----------------------------------------------------------------------
       `scripts/seo/genereer.mjs` leest op twee plekken (regel 568 en 922)
       `PROPOSITIES.gebied.bestemming`. Dat veld was verdwenen toen `BESTEMMING`
       werd ingevoerd, en `undefined` levert `href="/undefined?van=…"` op.

       DE DEFECT WAS LATENT EN DAAROM GEVAARLIJK. De gecommitte regiopagina's
       dragen de JUISTE link — gemeten op `regios/drenthe/assen.html`:
       `/energieadvies?van=regios%2Fdrenthe%2Fassen&p=gebiedsadvies#aanvraag`
       — want de generator is sinds de naamswijziging niet opnieuw gedraaid.
       Wie hem vandaag draait, krijgt 349 regiopagina's met een hero-CTA naar
       `/undefined` en poort 7 op FAIL. De SEO-keten was dus niet herstartbaar.

       WAAROM `energieadvies` EN NIET `BESTEMMING.route`. `BESTEMMING` wijst
       naar `aanvraag`, en dat is voor de meeste pagina's juist. Voor de
       GEBIEDSpagina's is de bestemming al jaren `/energieadvies`, en dat staat
       zo in 349 gecommitte pagina's. Die 349 CTA's naar een andere
       landingspagina verleggen is een COMMERCIEEL besluit over de
       conversieroute van de hele regio-as, en geen bijvangst van een
       bugreparatie. Deze reparatie houdt de uitkomst daarom byte-identiek aan
       wat er live staat.

       WIL DE DIRECTIE DE GEBIEDSPAGINA'S NAAR `/aanvraag` LEIDEN, dan is dat
       één regel hier — en dan verandert de hero-CTA van 349 pagina's. Dat
       hoort een besluit te zijn dat iemand neemt, niet een gevolg van een
       veldnaam die wegviel. */
    bestemming: 'energieadvies',
    belofte:
      'U krijgt een advies op maat voor deze regio: welke netbeheerder er zit, waar de knelpunten ' +
      'liggen en welke ingrepen hier aantoonbaar werken.',
  },
  pand: {
    label: 'Vraag een energieadvies voor uw pand aan',
    lead_type: 'contact',
    propositie: 'pandadvies',
    belofte:
      'Wij kijken naar uw pand en uw gemeente, en komen terug met wat er binnen de bestaande ' +
      'aansluiting mogelijk is.',
  },
  netcongestie: {
    label: 'Vraag een netcongestie-analyse aan',
    lead_type: 'netcongestie',
    propositie: 'netcongestie',
    belofte:
      'Wij zoeken op welke netbeheerder u heeft, wat daar de status is voor afname en teruglevering, ' +
      'en welke contractvormen er bestaan voor uw situatie.',
  },
  oplossing: {
    label: 'Vraag een energieadvies aan',
    lead_type: 'contact',
    propositie: 'oplossingadvies',
    belofte:
      'Wij kijken of deze oplossing bij uw situatie past, en wat ervoor nodig is.',
  },
};

/**
 * Welke propositie bij welk rapportagetype hoort.
 *
 * Vier proposities en veertien rapportagetypen, dus dit is een SAMENVOEGING:
 * wat de bezoeker op de knop ziet, is grover dan wat de engine levert.
 *
 * DEZE TABEL STOND IN classificeer.mjs en niet hier, en daardoor kende
 * conversie.mjs hem niet. Die leidde de propositie af uit de ENTITEIT van de
 * pagina, wat voor de meeste typen hetzelfde antwoord geeft maar niet voor
 * netcongestieanalyse: entiteit `pand` gaf `pandadvies`, terwijl er een
 * propositie `netcongestie` bestaat met lead_type 'netcongestie' — een soort
 * die het platform accepteert. Een netcongestie-aanvraag landde daardoor als
 * `contact` in het CRM.
 */
export const PROPOSITIE_PER_RAPPORTAGETYPE = Object.freeze({
  netcongestieanalyse: 'netcongestie',
  gebiedsrapportage: 'gebied',
  bedrijventerreinrapportage: 'gebied',
  'collectieve-verkenning': 'gebied',
  vastgoedenergieanalyse: 'pand',
  appartementenrapportage: 'pand',
  'vve-analyse': 'pand',
  portefeuillescan: 'pand',
  batterijverkenning: 'oplossing',
  laadpleinanalyse: 'oplossing',
  zonpotentieel: 'oplossing',
  'ems-verkenning': 'oplossing',
  subsidieverkenning: 'oplossing',
  elektrificatieanalyse: 'oplossing',
});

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

  /* ========================================================================
     DE VLAG `conversieflow` — §57, ONDERDEEL EEN
     ------------------------------------------------------------------------
     HIER, OMDAT DIT DE WEG IS DIE DE PAGINA'S WERKELIJK GEBRUIKT. Deze functie
     wordt door `scripts/seo/genereer.mjs` tweemaal aangeroepen (regel 837 en
     1290) en levert daarmee het conversieblok van de regio- en pandpagina's.
     De tweede weg — `conversieVoor()` in scripts/seo/conversie.mjs — draagt
     dezelfde vlag; dat zijn twee parallelle conversiepaden, een bekend gat, en
     een vlag die er maar één dekt zou de helft van de knoppen laten staan.

     WAT UIT BETEKENT, en dit is met opzet geen leeg blok. Een pagina zonder
     enig vervolg is voor een bezoeker een doodlopende weg; §27 verbiedt
     plaatshouders en dit zou het omgekeerde zijn. UIT betekent: géén belofte
     van een rapportage en géén bestemming die er een uitgeeft. De knop wijst
     naar /contact — menselijke opvolging, zoals data/seo/vlaggen.json het zelf
     formuleert: "wie daar landt, krijgt menselijke opvolging en geen document".

     MEETBAAR AAN DRIE DINGEN, en alle drie staan in de uitvoer-HTML:
       · de bestemming is /contact en niet /aanvraag;
       · de parameters `van` en `p` staan er niet meer in;
       · de tekst noemt de termijn en belooft geen document.
     ====================================================================== */
  if (!staatAan('conversieflow')) {
    return {
      kop,
      tekst: 'Wij kijken met u mee naar wat er op deze locatie mogelijk is. Een aanvraag kost een '
        + `minuut; u hoort ${TERMIJN_HANDMATIG} van ons.`,
      primair: { route: 'contact', label: 'Plan een adviesgesprek' },
      secundair,
      /* DE REDEN REIST MEE. `conversie()` in lib/sjabloon.mjs leest dit veld
         niet en de HTML verandert er niet door; een generator of een poort die
         wil weten WAAROM dit blok anders is, hoeft de vlag niet zelf te lezen. */
      vlag_uit: weigering('conversieflow'),
    };
  }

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
    primair: { route: BESTEMMING.route, label: p.label, query: { van: route, p: p.propositie }, anker: BESTEMMING.anker },
    secundair,
  };
}

/** Alle leadsoorten die in de proposities voorkomen — voor de poort. */
export function gebruikteLeadsoorten() {
  return [...new Set(Object.values(PROPOSITIES).map((p) => p.lead_type))].sort();
}
