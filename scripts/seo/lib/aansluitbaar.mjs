/* ============================================================================
   WELKE KNOPPEN WIJ WEL EN NIET AANRAKEN — ÉÉN TABEL, ÉÉN VRAAG
   ----------------------------------------------------------------------------
   WAAROM DIT EEN EIGEN BESTAND IS, EN HET IS DEZELFDE REDEN ALS BIJ
   lib/boekingspas.mjs. `scripts/seo/integreer-conversie.mjs` is een CLI met
   uitvoerende code op het hoogste niveau: wie dat bestand importeert om één
   functie te gebruiken, draait de hele pas over 450 pagina's. Deze tabel en
   deze vraag stonden daar, en dus kon geen enkele toets ze gebruiken.

   WAT DAT HEEFT GEKOST, en het is op 7 december 2026 gemeten. De poort "geen
   pagina laat een EERDERE primaire knop zonder conversieweg achter" in
   scripts/seo/test/integratie-duurzaamheid.test.mjs kon de vraag niet stellen
   en gebruikte daarom een proxy: elke niet-dragende primaire knop VÓÓR de
   laatste dragende is een gebrek, met één uitzondering voor een anker op de
   eigen pagina. Dat mat vier dagen lang hetzelfde, tot de samenvoeging met
   origin/main de hero-CTA van index.html aansloot. Toen stond er:

     knop 0   /aanvraag?van=index&…          data-conversie   (hero)
     knop 1   project-ratio-16               geen             (projectkaart)
     knop 2   /aanvraag?van=index&…          data-conversie   (afsluiting)

   en meldde de poort knop 1 als gebrek. Onwaar: wie bovenaan klikt, krijgt de
   volledige conversieweg, en knop 1 is NAVIGATIE naar een projectpagina die
   zelf een conversieweg draagt. De pas keurt zo'n knop met opzet af en laat hem
   staan; een poort die dat een gebrek noemt, houdt de reparatie tegen die zij
   moet bewaken.

   DE VRAAG WOONT DAAROM HIER, en zowel de pas als de poort stelt hem aan
   dezelfde tabel.

   ══ DE TABEL ════════════════════════════════════════════════════════════════
   GEMETEN over de 448 pagina's, naar waar de primaire knop toen wees:

      350  /energieadvies      de aanvraagreis — hier hoort de context bij
       46  /contact            een generiek contactformulier
       28  calendly.com        een afspraak inplannen
        …  /laadplein e.a.     navigatie binnen de site

   DE EERSTE TWEE GROEPEN WORDEN AANGESLOTEN. Een knop naar de aanvraagreis of
   naar het generieke contactformulier vraagt om een conversie; hem zonder
   context laten vertrekken is geen aanvaardbare vervolgstap (§53).

   DE DERDE GROEP NIET. Een afspraak is een BEWUSTE commerciële keuze van wie
   die pagina schreef, en voor sommige pagina's een sterkere conversie dan een
   formulier. Die vervangen is een commercieel besluit en geen integratie.
   (Sinds 7 december 2026 loopt de afspraak over de EIGEN planner op het
   plannerpad; de herkomst komt daar van lib/boekingspas.mjs en niet van deze
   pas. Zie `PLANNER_PAD` in lib/boekingsherkomst.mjs.)

   DE VIERDE EN VIJFDE GROEP OOK NIET. Een knop naar `/laadplein` of
   `/vibe-control` is navigatie binnen de site en geen conversiepunt; hem
   omleiden naar een aanvraagformulier haalt een stap uit de reis weg.

   De aanvraagpagina zelf blijft ongemoeid: haar knop wijst naar haar eigen
   `#aanvraag`, en die naar zichzelf laten wijzen met een querystring maakt een
   lus.

   ───────────── `/aanvraag` STAAT HIER SINDS 4 DECEMBER 2026 BIJ ─────────────
   Deze tabel kende de EIGEN BESTEMMING van deze pas niet als aansluitbare
   HERKOMST, en dat kostte 349 pagina's hun context.

   Wat er gebeurde. De generator is op 4 december opnieuw gedraaid — de
   gecommitte HTML liep ruim achter. Sindsdien levert hij op een regiopagina
   zelf een knop naar `/aanvraag?van=…&p=pandadvies`: de juiste BESTEMMING, maar
   de propositie van de PANDpagina en zonder de zes contextparameters. De pas
   keek naar die knop, vond `/aanvraag` niet in de tabel, en zette de pagina op
   BEWUSTE UITZONDERING met de grond "navigatie binnen de site".

   Gemeten gevolg: pagina's met `data-conversie` liepen van 395 terug naar 46.
   Op `regios/drenthe/assen` ging de knop van acht parameters naar twee — `type`,
   `gebied`, `intentie`, `paginatype`, `product` en `rapportagetype` vielen weg,
   en daarmee de hele attributie van die lead.

   DE REGEL DIE HIERUIT VOLGT. Een pas die een bestemming SCHRIJFT, moet die
   bestemming ook als herkomst kunnen LEZEN. Anders is hij niet idempotent zodra
   een andere schrijver diezelfde bestemming gaat produceren — en dat is precies
   wat de generator ging doen. De pas blijft `data-conversie` als merk van eigen
   werk gebruiken; dit patroon gaat over een knop die er nog niet staat.

   Dit is GEEN commercieel besluit. De bestemming `/aanvraag` met acht
   parameters is wat de 349 gecommitte pagina's al droegen vóór de
   generatieronde; deze regel brengt die stand terug in plaats van een nieuwe te
   kiezen.
   ========================================================================== */

/** De bestemmingen die deze pas mag aansluiten, met de groep als reden. */
export const AANSLUITBAAR = Object.freeze([
  { patroon: /^\/energieadvies(\?|#|$)/, groep: 'aanvraagreis' },
  { patroon: /^\/aanvraag(\?|$)/, groep: 'aanvraagreis zonder context' },
  { patroon: /^\/contact(\?|#|$)/, groep: 'generiek contact' },
]);

/**
 * De href als PAD, opgelost tegen de pagina waarin hij staat.
 *
 * GEMETEN GAT, en het kostte twee pagina's. De patronen hierboven eisen een
 * leidende streep, en `systeem-energieopslag.html` en
 * `systeem-zonnepanelen.html` dragen `href="contact"` — relatief, zonder
 * streep. Beide knoppen heten "Vraag een opslaganalyse aan" en "Vraag een
 * dakanalyse aan": zij VRAGEN om de rapportageroute. Ze vielen in de uitslag
 * onder "navigatie binnen de site (contact)", en dat was onwaar.
 *
 * Een relatieve href mag NIET blind als wortelpad worden gelezen. Vanaf
 * `/kennis/ems-energiemanagementsysteem` wijst `contact` naar
 * `/kennis/contact` en niet naar `/contact`; dat is een andere pagina, en die
 * aansluiten zou een knop omleiden die ergens anders heen gaat. Daarom wordt
 * de href opgelost tegen de MAP van de pagina, net als een browser doet.
 */
export function hrefAlsPad(href, paginaUrl = '/') {
  const h = String(href || '').trim();
  if (!h || /^[a-z][a-z0-9+.-]*:/i.test(h) || h.startsWith('//') || h.startsWith('#')) return h;
  if (h.startsWith('/')) return h;
  /* De map van de pagina: /systeem-zonnepanelen → /, /kennis/x → /kennis/ */
  const basis = String(paginaUrl || '/').replace(/[^/]*$/, '');
  const samen = (basis.startsWith('/') ? basis : `/${basis}`) + h;
  /* `..` en `.` wegwerken zonder een URL-object, want de invoer is geen URL. */
  const uit = [];
  for (const deel of samen.split('/')) {
    if (deel === '' || deel === '.') continue;
    if (deel === '..') { uit.pop(); continue; }
    uit.push(deel);
  }
  return `/${uit.join('/')}`;
}

/**
 * Mag deze knop worden aangesloten?
 *
 * @returns {string|null} de groep, of `null` wanneer de bestemming geen
 *          conversiepropositie is — een anker op de eigen pagina, een externe
 *          bestemming of navigatie binnen de site.
 */
export function magAansluiten(href, paginaUrl = '/') {
  const pad = hrefAlsPad(href, paginaUrl);
  return AANSLUITBAAR.find((a) => a.patroon.test(pad))?.groep || null;
}
