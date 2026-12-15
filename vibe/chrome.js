/* ============================================================================
   VIBE ENERGY — GEDEELDE CHROME
   ----------------------------------------------------------------------------
   Injecteert op elke pagina: icoonsprite, header (incl. mega-dropdowns en
   mobiel menu) en footer. Eén bron voor de navigatie, zoals _header.js /
   _footer.js dat in de oude site deden.

   Gebruik in een pagina:
     <body data-pagina="energieopslag">        <- zet de actieve rubriek
     <script src="vibe/chrome.js" defer></script>

   De <noscript>-fallback in elke pagina bevat dezelfde links, zodat de site
   ook zonder JavaScript navigeerbaar en crawlbaar blijft.
   ============================================================================ */
(function () {
  'use strict';

  /* Waar dit script vandaan komt. De pop-up laadt vibe/boeking.js en
     vibe/boeking.css uit DEZELFDE map, ook op een pagina die chrome.js relatief
     aanroept. `currentScript` bestaat alleen tijdens de eerste uitvoering, dus
     hij wordt hier vastgelegd en niet pas bij de klik. */
  var SCRIPTMAP = (function () {
    try {
      var s = document.currentScript && document.currentScript.src;
      if (s) return s.replace(/chrome\.js(?:[?#].*)?$/, '');
    } catch (e) { /* valt terug hieronder */ }
    return '/vibe/';
  })();

  /* ---------------------------------------------------------------- iconen */
  /* Vormen afgeleid van de Material Symbols die de Stitch-masters aanroepen,
     maar als inline SVG: geen externe iconfont, geen FOUT, geen 300 kB. */
  var A = 'fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"';
  var ICONEN = {
    bolt:        '<path ' + A + ' d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    accu:        '<rect ' + A + ' x="2" y="7" width="16" height="10" rx="2"/><path ' + A + ' d="M21 10.5v3"/><path ' + A + ' d="M10.5 9.5 8 12.5h3l-.5 2.5 2.8-3.2H10z"/>',
    zon:         '<circle ' + A + ' cx="12" cy="12" r="4"/><path ' + A + ' d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M19.1 4.9l-1.8 1.8M6.7 17.3l-1.8 1.8"/>',
    laadpaal:    '<rect ' + A + ' x="4" y="3" width="10" height="18" rx="2"/><path ' + A + ' d="M9.5 7.5 7.5 11h3l-2 3.5"/><path ' + A + ' d="M14 10h2.5a2 2 0 0 1 2 2v4a1.75 1.75 0 0 0 3.5 0V9l-2-2"/>',
    hub:         '<circle ' + A + ' cx="12" cy="12" r="2.4"/><circle ' + A + ' cx="5" cy="6" r="2"/><circle ' + A + ' cx="19" cy="6" r="2"/><circle ' + A + ' cx="5" cy="18" r="2"/><circle ' + A + ' cx="19" cy="18" r="2"/><path ' + A + ' d="m6.6 7.4 3.2 3.2M17.4 7.4l-3.2 3.2M6.6 16.6l3.2-3.2M17.4 16.6l-3.2-3.2"/>',
    gebied:      '<path ' + A + ' d="M3 20V9l5-3 5 3v11"/><path ' + A + ' d="M13 20V12l4-2.5 4 2.5v8"/><path ' + A + ' d="M3 20h18M6.5 12h3M16 15h2"/>',
    truck:       '<path ' + A + ' d="M2 6.5h11V16H2z"/><path ' + A + ' d="M13 9.5h3.6l3.4 3.2V16h-7z"/><circle ' + A + ' cx="6.5" cy="18" r="1.9"/><circle ' + A + ' cx="17" cy="18" r="1.9"/>',
    kantoor:     '<path ' + A + ' d="M4 21V5.5L12 2l8 3.5V21"/><path ' + A + ' d="M9.5 21v-5.5h5V21"/><path ' + A + ' d="M8 8.5h2M14 8.5h2M8 12.5h2M14 12.5h2"/>',
    woning:      '<path ' + A + ' d="M3 11 12 4l9 7"/><path ' + A + ' d="M5.5 10v10h13V10"/><path ' + A + ' d="M10 20v-5.5h4V20"/>',
    recreatie:   '<path ' + A + ' d="M4.5 19.5C4.5 11.5 11 5 19.5 4.5c0 8.5-6.5 15-15 15z"/><path ' + A + ' d="M6 18C10 14 13.5 11.5 17 10"/>',
    portefeuille:'<path ' + A + ' d="M3 20V10l5-2.5L13 10v10"/><path ' + A + ' d="M13 20V6l4-2 4 2v14"/><path ' + A + ' d="M2 20h20M6 13h2M17 9h1.5M17 13h1.5"/>',
    pijl:        '<path ' + A + ' d="M4 12h15M13 6l6 6-6 6"/>',
    caret:       '<path ' + A + ' d="m6 9 6 6 6-6"/>',
    menu:        '<path ' + A + ' d="M3.5 6.5h17M3.5 12h17M3.5 17.5h17"/>',
    sluit:       '<path ' + A + ' d="M6 6l12 12M18 6 6 18"/>',
    vink:        '<path ' + A + ' d="m4.5 12.5 5 5 10-11"/>',
    kruis:       '<path ' + A + ' d="M6 6l12 12M18 6 6 18"/>',
    schild:      '<path ' + A + ' d="M12 2.5 20 6v6c0 5-3.4 8.2-8 9.5C7.4 20.2 4 17 4 12V6z"/><path ' + A + ' d="m8.8 12 2.2 2.2 4.2-4.4"/>',
    meter:       '<path ' + A + ' d="M3.5 13.5a8.5 8.5 0 0 1 17 0"/><path ' + A + ' d="m12 13.5 4-3.2"/><circle ' + A + ' cx="12" cy="13.5" r="1.1"/>',
    net:         '<path ' + A + ' d="M12 3v4M8 21l4-6 4 6"/><path ' + A + ' d="m6 9 6-2 6 2"/><path ' + A + ' d="M7 15h10"/><circle ' + A + ' cx="12" cy="8" r="1.2"/>',
    koeling:     '<path ' + A + ' d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5 4.2 16.5"/><path ' + A + ' d="M12 7 9.8 5M12 7l2.2-2M12 17l-2.2 2M12 17l2.2 2"/>',
    tijd:        '<circle ' + A + ' cx="12" cy="12" r="9"/><path ' + A + ' d="M12 7v5.2l3.4 2"/>',
    euro:        '<circle ' + A + ' cx="12" cy="12" r="9"/><path ' + A + ' d="M15.5 9.2a4 4 0 1 0 0 5.6M8 11h6M8 13.4h6"/>',
    doc:         '<path ' + A + ' d="M6 3h8l4 4v14H6z"/><path ' + A + ' d="M14 3v4h4M9 13h6M9 16.5h5"/>',
    telefoon:    '<path ' + A + ' d="M7 3.5 9.5 9l-2 1.6a12 12 0 0 0 5.9 5.9L15 14.5l5.5 2.5-1 3A2 2 0 0 1 17.3 21 17.5 17.5 0 0 1 3 6.7 2 2 0 0 1 4.9 4.5z"/>',
    mail:        '<rect ' + A + ' x="2.5" y="5" width="19" height="14" rx="2"/><path ' + A + ' d="m3 7 9 6 9-6"/>',
    agenda:      '<rect ' + A + ' x="3" y="5" width="18" height="16" rx="2"/><path ' + A + ' d="M3 10h18M8 3v4M16 3v4"/>',
    locatie:     '<path ' + A + ' d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11z"/><circle ' + A + ' cx="12" cy="10" r="2.6"/>'
  };

  /* ------------------------------------------------------------ navigatie */
  var OPLOSSINGEN = [
    ['netcongestie',          'net',      'Netcongestie',      'Groeien terwijl de netbeheerder geen extra vermogen kan leveren'],
    ['systeem-energieopslag', 'accu',     'Energieopslag',     'Batterijopslag die capaciteit vrijspeelt op uw aansluiting'],
    ['systeem-zonnepanelen',  'zon',      'Zonne-energie',     'Opwek op dak, carport of veld, ontworpen op uw profiel'],
    ['systeem-laadpalen',     'laadpaal', 'Laadinfrastructuur','AC en DC laden binnen de bestaande aansluiting'],
    ['laadplein',             'gebied',   'Laadplein',         'Meerdere laadpunten op een terrein, zonder de aansluiting te verzwaren'],
    ['vibe-control',          'hub',      'VIBE.CONTROL',      'De stuurlaag die alle assets als één systeem bedient'],
    ['microgrids',            'net',      'Microgrids',        'Losse assets verbonden tot één lokale energiecentrale'],
    ['energy-hubs',           'gebied',   'Energy Hubs',       'Capaciteit gedeeld over meerdere panden en aansluitingen']
  ];

  var DOELGROEPEN = [
    ['industrie-logistiek',    'truck',        'Logistiek',               'Distributie, transport en koeling'],
    ['industrie-vastgoed',     'kantoor',      'Kantoren & vastgoed',     'Gebouwgebonden energie als exploitatie'],
    ['industrie-vve',          'woning',       "VvE's & wooncomplexen",   'Collectieve opwek en laden voor bewoners'],
    ['industrie-recreatie',    'recreatie',    'Recreatie',               'Parken, hotels en verblijfsaccommodatie'],
    ['industrie-residentieel', 'portefeuille', 'Woningportefeuilles',     'Verhuur, beleggers en corporaties'],
    ['sectoren',               'hub',          'Alle sectoren',           'Automotive, transport, productie, retail, zorg en meer']
  ];

  /* LET OP — deze lijst voedt ALLEEN het mobiele menu. De footerkolom 'Vibe
     Energy' verderop in dit bestand schrijft dezelfde zeven links nog een keer
     met de hand uit. Wie hier een item toevoegt en daar niet, krijgt een menu
     dat op mobiel en desktop uiteenloopt. Dat geldt ook voor /nieuws hieronder.

     Waarom dit bestand de nieuwslink met de hand draagt terwijl de
     gegenereerde pagina's hem uit het routeregister krijgen: chrome.js draait
     in de browser en kan data/seo/routes.json niet lezen. Poort 16 in
     scripts/seo/audit.mjs toetst daarom op de nieuwsroute in BEIDE lijsten
     hieronder zodra de hub op INDEX staat. Zie data/seo/nieuws-architectuur.json,
     sleutel _activeringsstap_die_een_mens_moet_doen.

     Schrijf in dit bestand geen commentaar dat het gezochte patroon zelf
     bevat. Poort 16 knipt commentaar weg voordat hij toetst, juist omdat een
     uitleg over de toets de toets eerder stil groen hield. */
  var BEDRIJF = [
    ['over-ons',     'Over Vibe'],
    ['projecten',    'Projecten'],
    ['kennis',       'Kennisbank'],
    ['toepassingen', 'Toepassingen'],
    ['subsidies',    'Subsidies'],
    ['regios',       "Regio's"],
    ['nieuws',       'Nieuws'],
    ['contact',      'Plan een gesprek']
  ];

  /* De primaire boekingsactie. Eén bron voor header en mobiel menu, zodat
     desktop en mobiel nooit uiteenlopen.

     DIT IS NU EEN INTERNE BESTEMMING. /contact draagt de eigen planner
     (vibe/boeking.js) naast het vragenformulier; de boeking landt in het
     Vibe-platform en zet het moment in de Google-agenda van de adviseur, met
     een Google Meet-link uit Google zelf.

     De vorige waarde was de URL van een externe planner, en die stond daarnaast
     40 keer met de hand in de opmaak. Deze constante alléén wijzigen was dus
     niet genoeg
     en bovendien schadelijk: de popupbinding die hier stond herkende een
     boekingsknop aan `href.indexOf(BOEKING) === 0`, zodat de 40 harde links na
     een wissel van alleen deze regel stil naar de oude dienst navigeerden.
     Die binding is weg; een boekingslink is nu gewone navigatie. Poort 13 in
     scripts/seo/audit.mjs toetst daarom op de hele site, niet op één bestand. */
  var BOEKING = '/contact';

  /* ====================================================================
     DE HERKOMST OP EEN AFSPRAAKKNOP — §14
     --------------------------------------------------------------------
     WAT ER GEMETEN LAG op 5 december 2026. De dertig pagina's met een
     afspraakknop IN DE HTML dragen hun herkomst sinds deze ronde; die komt
     van `scripts/seo/integreer-conversie.mjs`. Deze header-knop staat
     ergens anders: hij wordt door dit bestand GERENDERD, op elke pagina
     die chrome.js laadt. Gemeten:

       grep -rl 'vibe/chrome.js' --include='*.html' . | wc -l   ->  434

     Vierhonderdvierendertig pagina's, twee knoppen per pagina (header en
     mobiel menu), en geen van beide droeg een herkomstparameter. Dat is
     een ruimere opening dan de veertig statische knoppen, en zij staat in
     §14 niet benoemd.

     WAT DEZE LAAG WEET EN WAT NIET. Zij draait in de browser en heeft geen
     paginaclassificatie: het rapportagetype en de zoekintentie van de
     pagina zijn hier niet beschikbaar. Wat zij WEL weet is het pad waarop
     de bezoeker staat — en dat is de bronpagina, het veld waar §14 over
     gaat. Er wordt niets bijbedacht wat zij niet kan weten.

     EN ZIJ BEWAART DE INKOMENDE CAMPAGNE, wat de statische pas niet kan.
     Een bezoeker die via een advertentie met `?utm_campaign=...` binnenkomt
     en daarna een afspraak boekt, nam die campagne tot deze ronde niet mee
     naar de boeking. §14 vraagt uitdrukkelijk de campagneparameters door de
     VOLLEDIGE keten te behouden; dit is de enige plek waar die
     oorspronkelijke campagne bekend is.

     DE VIJF NAMEN ZIJN DIE VAN `Invitee.tracking` uit Calendly's eigen
     OpenAPI-schema, en ze staan hier opnieuw omdat een browserscript geen
     ES-module kan importeren. Dat is een tweede plek met dezelfde waarden,
     en dat is hier het risico: scripts/seo/test/boekingsherkomst.test.mjs
     LEEST deze constanten uit dit bestand en vergelijkt ze met
     scripts/seo/lib/boekingsherkomst.mjs, zodat de twee niet uiteen kunnen
     lopen zonder dat een toets rood wordt.
     ==================================================================== */
  var UTM_SOURCE = 'vibeenergy.nl';
  var UTM_MEDIUM = 'website';
  var CALENDLY_UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];

  /* De bronpagina in dezelfde spelling als `van=` en als `utm_content` van de
     statische pas: 'energy-hubs', en de homepage heet 'index' en niet een lege
     tekst. Een lege parameter valt uit de querystring weg, en dan is juist de
     herkomst van de drukstbezochte pagina onvindbaar. */
  function routeVanPad(pad) {
    var r = String(pad || '/').replace(/[?#].*$/, '').replace(/\.html$/, '');
    r = r.replace(/^\/+/, '').replace(/\/+$/, '');
    return (r === '' || r === 'index') ? 'index' : r;
  }

  /* De utm-parameters waarmee de bezoeker BINNENKWAM. Zij gaan vóór onze
     eigen waarden: een advertentiecampagne is de oorspronkelijke
     acquisitiebron en deze site is alleen de plek waar hij landde. */
  function inkomendeUtm() {
    var uit = {};
    try {
      var q = new URL(location.href).searchParams;
      for (var i = 0; i < CALENDLY_UTM.length; i++) {
        var v = q.get(CALENDLY_UTM[i]);
        if (v) uit[CALENDLY_UTM[i]] = v;
      }
    } catch (e) { /* geen URL-ondersteuning: dan geen inkomende herkomst */ }
    return uit;
  }

  /**
   * De herkomst op een boekings-URL zetten.
   *
   * TOEVOEGEN EN TER PLEKKE VERVANGEN, NOOIT HERORDENEN. `boekingslink()`
   * hieronder herkent een afspraakknop met een PREFIXvergelijking op BOEKING;
   * een URL die niet meer met BOEKING begint, opent de popup niet en
   * navigeert van de site af. Daarom blijft `hide_gdpr_banner=1` vooraan en
   * wordt een bestaande parameter op zijn eigen plaats overschreven.
   *
   * @param {string} href  de bestaande bestemming. Op de dertig statische
   *        pagina's draagt die al utm_content, utm_campaign en utm_term van de
   *        pas; die blijven staan tenzij de bezoeker met een eigen campagne
   *        binnenkwam.
   * @param {boolean} vulBronpagina  of utm_content gezet mag worden wanneer
   *        hij ontbreekt. Waar voor de knoppen die dit bestand zelf rendert.
   */
  function metHerkomst(href, vulBronpagina) {
    var inkomend = inkomendeUtm();
    var zet = {};
    if (inkomend.utm_source) zet.utm_source = inkomend.utm_source;
    if (inkomend.utm_medium) zet.utm_medium = inkomend.utm_medium;
    /* DE PREFIX `campagne:` IS DEZELFDE AFSPRAAK als in
       scripts/seo/lib/boekingsherkomst.mjs: drie soorten kunnen in
       utm_campaign staan en zonder prefix is een campagnenaam niet van een
       rapportagetype te onderscheiden. */
    if (inkomend.utm_campaign) zet.utm_campaign = 'campagne:' + inkomend.utm_campaign;
    if (inkomend.utm_term) zet.utm_term = inkomend.utm_term;

    var heeft = {};
    var q = href.indexOf('?');
    if (q !== -1) {
      var paren = href.slice(q + 1).split('&');
      for (var i = 0; i < paren.length; i++) {
        heeft[decodeURIComponent(paren[i].split('=')[0] || '')] = true;
      }
    }
    if (!heeft.utm_source) zet.utm_source = zet.utm_source || UTM_SOURCE;
    if (!heeft.utm_medium) zet.utm_medium = zet.utm_medium || UTM_MEDIUM;
    if (vulBronpagina && !heeft.utm_content) zet.utm_content = routeVanPad(location.pathname);

    var uit = href;
    for (var k = 0; k < CALENDLY_UTM.length; k++) {
      var naam = CALENDLY_UTM[k];
      if (!(naam in zet)) continue;
      var paar = naam + '=' + encodeURIComponent(zet[naam]);
      if (heeft[naam]) {
        uit = uit.replace(new RegExp('([?&])' + naam + '=[^&#]*'), '$1' + paar);
      } else {
        uit += (uit.indexOf('?') === -1 ? '?' : '&') + paar;
      }
    }
    return uit;
  }

  /* De bestemming van de knoppen die DIT bestand rendert. Een functie en geen
     constante: zij leest `location`, en op moduleniveau staat die er bij een
     vroeg geladen script nog niet in zijn definitieve vorm. */
  function boekingsbestemming() {
    return metHerkomst(BOEKING, true);
  }

  var JURIDISCH = [
    ['privacy',              'Privacyverklaring'],
    ['algemene-voorwaarden', 'Algemene voorwaarden'],
    ['cookiebeleid',         'Cookiebeleid']
  ];

  var BEDRIJFSGEGEVENS = {
    naam: 'Vibe Energy B.V.',
    straat: 'Utrechtseweg 310 B46',
    plaats: '6812 AR Arnhem',
    tel: '+31 85 060 0489',
    telHref: '+31850600489',
    mail: 'info@vibeenergy.nl',
    kvk: '92191487',
    btw: 'NL865924910B01'
  };

  /* ---------------------------------------------------------------- logo
     ÉÉN bron voor het merkteken. Header en footer renderen allebei hieruit.

     Het logo is de afgeronde horizontale master VIBE ⚡ ENERGY, als native SVG
     geladen uit assets/. Twee varianten, identiek van geometrie, alleen andere
     inkt: -dark (#171A1B) voor een lichte ondergrond, -light (#F7F7F7) voor een
     donkere. De bestanden worden ONGEWIJZIGD geladen; aan de vorm, de spatiëring
     en de verhoudingen verandert hier niets. Alleen de weergavegrootte wordt
     gezet, en die staat in .ve-logo in vibe/vibe.css.

     De <a>/<span> eromheen hoort bij de header respectievelijk de footer; de
     header draagt het aria-label, dus daar is het beeld decoratief. */
  function logoMerk(variant, alt) {
    /* variant 'licht' = lichte inkt voor een donkere ondergrond (footer),
       anders de donkere inkt voor een lichte ondergrond (header).
       De SVG's zijn de afgeronde horizontale master en worden ongewijzigd
       geladen; de weergavegrootte komt uit .ve-logo in vibe/vibe.css. */
    var bestand = variant === 'licht' ? 'vibe-energy-logo-light.svg' : 'vibe-energy-logo-dark.svg';
    return '<img class="ve-logo" src="/assets/' + bestand + '"' +
           ' alt="' + (alt || '') + '"' + (alt ? '' : ' aria-hidden="true"') +
           ' decoding="async">';
  }

  /* ------------------------------------------------------------- helpers */
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function ic(naam, klasse) {
    return '<svg class="' + (klasse || '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
           '<use href="#ve-i-' + naam + '"/></svg>';
  }

  /* welke rubriek is actief? uit data-pagina, anders uit de bestandsnaam */
  var hier = (location.pathname.split('/').pop() || 'index.html').replace(/\.html$/, '') || 'index';
  var pagina = document.body.getAttribute('data-pagina') || hier;
  function actief(href) { return href.replace(/^\//, '').replace(/\.html$/, '') === pagina; }
  function rubriekActief(lijst) {
    for (var i = 0; i < lijst.length; i++) { if (actief(lijst[i][0])) return true; }
    return false;
  }

  /* ------------------------------------------------------------- sprite */
  function sprite() {
    var s = '<svg xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true">';
    for (var k in ICONEN) {
      if (!Object.prototype.hasOwnProperty.call(ICONEN, k)) continue;
      s += '<symbol id="ve-i-' + k + '" viewBox="0 0 24 24">' + ICONEN[k] + '</symbol>';
    }
    return s + '</svg>';
  }

  /* ------------------------------------------------------------- header */
  function dropdown(id, label, lijst) {
    var h = '<div class="ve-nav__item' + (rubriekActief(lijst) ? ' ve-nav__item--actief' : '') + '" data-drop="' + id + '">' +
      '<button class="ve-nav__link" type="button" aria-expanded="false" aria-controls="ve-drop-' + id + '">' +
        esc(label) + ic('caret', 've-nav__caret') +
      '</button>' +
      '<div class="ve-drop" id="ve-drop-' + id + '">';
    for (var i = 0; i < lijst.length; i++) {
      var r = lijst[i];
      h += '<a class="ve-drop__link" href="/' + r[0] + '"' + (actief(r[0]) ? ' aria-current="page"' : '') + '>' +
             '<span class="ve-drop__ic">' + ic(r[1]) + '</span>' +
             '<span><span class="ve-drop__t">' + r[2] + '</span>' +
             '<span class="ve-drop__d">' + r[3] + '</span></span>' +
           '</a>';
    }
    return h + '</div></div>';
  }

  function header() {
    return '<a class="ve-skip" href="#hoofdinhoud">Direct naar de inhoud</a>' +
      '<header class="ve-header">' +
        '<div class="ve-wrap ve-header__bar">' +
          '<a class="ve-wordmark" href="/" aria-label="Vibe Energy, naar de homepage">' +
            logoMerk('donker') +
          '</a>' +
          '<nav class="ve-nav" aria-label="Hoofdnavigatie">' +
            dropdown('opl', 'Oplossingen', OPLOSSINGEN) +
            dropdown('doe', 'Doelgroepen', DOELGROEPEN) +
            '<div class="ve-nav__item"><a class="ve-nav__link" href="/projecten"' +
              (actief('projecten') ? ' aria-current="page"' : '') + '>Projecten</a></div>' +
            '<div class="ve-nav__item"><a class="ve-nav__link" href="/over-ons"' +
              (actief('over-ons') ? ' aria-current="page"' : '') + '>Over Vibe</a></div>' +
          '</nav>' +
          '<div class="ve-header__acties">' +
            /* Secundaire actie: direct bellen. Alleen het icoon, op elke breedte —
               het nummer komt uit BEDRIJFSGEGEVENS, dezelfde bron als de footer. */
            '<a class="ve-btn ve-btn--ghost ve-telbtn" href="tel:' + BEDRIJFSGEGEVENS.telHref + '"' +
              ' aria-label="Bel Vibe Energy" title="Bel direct">' + ic('telefoon') + '</a>' +
            '<a class="ve-btn ve-btn--primair ve-btn--sm" href="' + esc(boekingsbestemming()) + '" data-boeking-popup>Plan een gesprek</a>' +
            '<button class="ve-menubtn" type="button" aria-expanded="false" aria-controls="ve-mobiel" aria-label="Menu openen">' +
              ic('menu') + '</button>' +
          '</div>' +
        '</div>' +
      '</header>' +
      mobiel();
  }

  function mobiel() {
    function groep(titel, lijst, met) {
      var h = '<div class="ve-mobiel__groep"><p class="ve-mobiel__kop">' + esc(titel) + '</p>';
      for (var i = 0; i < lijst.length; i++) {
        h += '<a class="ve-mobiel__link" href="/' + lijst[i][0] + '">' + (met ? lijst[i][2] : lijst[i][1]) + '</a>';
      }
      return h + '</div>';
    }
    return '<div class="ve-mobiel" id="ve-mobiel" hidden>' +
      groep('Oplossingen', OPLOSSINGEN, true) +
      groep('Doelgroepen', DOELGROEPEN, true) +
      groep('Vibe Energy', BEDRIJF, false) +
      '<div class="ve-mobiel__cta">' +
        '<a class="ve-btn ve-btn--primair ve-btn--blok" href="' + esc(boekingsbestemming()) + '" data-boeking-popup>Plan een gesprek</a>' +
      '</div></div>';
  }

  /* ------------------------------------------------------------- footer */
  function kolom(titel, lijst, met) {
    var h = '<div><p class="ve-footer__kop">' + esc(titel) + '</p><ul class="ve-footer__lijst">';
    for (var i = 0; i < lijst.length; i++) {
      h += '<li><a href="/' + lijst[i][0] + '">' + (met ? lijst[i][2] : lijst[i][1]) + '</a></li>';
    }
    return h + '</ul></div>';
  }

  function footer() {
    var b = BEDRIJFSGEGEVENS;
    return '<footer class="ve-footer">' +
      '<div class="ve-wrap">' +
        '<div class="ve-footer__top">' +
          '<div class="ve-footer__merk">' +
            '<span class="ve-wordmark">' + logoMerk('licht', 'Vibe Energy') + '</span>' +
            '<p class="ve-footer__claim">Wij ontwerpen, bouwen en beheren lokale energie-infrastructuur achter de meter &mdash; als systeem, niet als los product.</p>' +
            '<ul class="ve-footer__lijst" style="margin-top:1.5rem">' +
              '<li><a href="tel:' + b.telHref + '">' + b.tel + '</a></li>' +
              '<li><a href="mailto:' + b.mail + '">' + b.mail + '</a></li>' +
              '<li>' + b.straat + ', ' + b.plaats + '</li>' +
            '</ul>' +
          '</div>' +
          kolom('Oplossingen', OPLOSSINGEN, true) +
          kolom('Doelgroepen', DOELGROEPEN, true) +
          '<div>' +
            '<p class="ve-footer__kop">Vibe Energy</p>' +
            '<ul class="ve-footer__lijst">' +
              '<li><a href="/over-ons">Over Vibe</a></li>' +
              '<li><a href="/projecten">Projecten</a></li>' +
              '<li><a href="/kennis">Kennisbank</a></li>' +
              '<li><a href="/toepassingen">Toepassingen</a></li>' +
              '<li><a href="/subsidies">Subsidies</a></li>' +
              '<li><a href="/regios">Regio\'s</a></li>' +
              '<li><a href="/nieuws">Nieuws</a></li>' +
              '<li><a href="/contact">Plan een gesprek</a></li>' +
            '</ul>' +
            '<p class="ve-footer__kop" style="margin-top:1.75rem">Juridisch</p>' +
            '<ul class="ve-footer__lijst">' +
              '<li><a href="/privacy">Privacyverklaring</a></li>' +
              '<li><a href="/algemene-voorwaarden">Algemene voorwaarden</a></li>' +
              '<li><a href="/cookiebeleid">Cookiebeleid</a></li>' +
              '<li><button type="button" data-cookie-prefs style="background:none;border:0;padding:0;cursor:pointer;font:inherit;text-align:left;color:inherit">Cookie-instellingen</button></li>' +
            '</ul>' +
          '</div>' +
        '</div>' +
        '<div class="ve-footer__onder">' +
          '<span>&copy; ' + new Date().getFullYear() + ' ' + b.naam + ' &middot; KvK ' + b.kvk + ' &middot; btw ' + b.btw + '</span>' +
          '<nav aria-label="Juridisch">' +
            '<a href="/privacy">Privacy</a>' +
            '<a href="/algemene-voorwaarden">Voorwaarden</a>' +
            '<a href="/cookiebeleid">Cookies</a>' +
          '</nav>' +
        '</div>' +
      '</div>' +
    '</footer>';
  }

  /* ------------------------------------------------------------- boeking
     DE AFSPRAAKKNOP OPENT DE EIGEN PLANNER IN EEN POP-UP — 14 DECEMBER 2026

     Hier stond: "HIER STOND EEN OVERLAY EN DIE IS WEG, MET OPZET." Die overlay
     was de popup van een EXTERNE planner, en hij ging om drie redenen weg. De
     pop-up die hier nu staat is op elk van die drie punten anders gebouwd:

     1 · GEEN DERDE PARTIJ. De pop-up toont vibe/boeking.js, dezelfde planner
         als op /contact, tegen hetzelfde eindpunt. Er komt geen extern script
         en geen cookie mee. vibe/boeking.js en vibe/boeking.css worden pas bij
         de eerste klik geladen, uit dezelfde map als dit bestand.

     2 · HERKEND AAN EEN ATTRIBUUT, NOOIT AAN TEKST OF PREFIX. L-12 in
         docs/vibe-legacy-inconsistencies-v1.md: de generatie hiervoor ving 28
         gewone navigatieknoppen af omdat hij op linktekst matchte. Deze laag
         reageert alleen op twee expliciete attributen:
           · data-boeking-popup     de twee knoppen die DIT bestand rendert;
           · data-boekingsherkomst  de afspraakknoppen in de HTML, gezet door
                                    scripts/seo/lib/boekingspas.mjs.
         Een gewone link naar /contact (de footer, de noscript-navigatie)
         navigeert gewoon.

     3 · DE HREF BLIJFT DE HELE REIS. De bestemming is nog steeds BOEKING met
         de herkomst erop; de pop-up neemt die href over en geeft hem als
         paginaUrl aan de planner, zodat het platform dezelfde herkomst krijgt
         als bij een bezoek aan /contact. Elke weg waarop de pop-up niet kan —
         geen JavaScript, geen <dialog>, een bestand dat niet laadt, een klik
         met Ctrl/Cmd/Shift of de middelste knop — eindigt in die gewone
         navigatie. Er is geen pad waarop de knop niets doet.

     De listener draait in de BUBBLE-fase en roept geen stopPropagation() aan:
     de conversiemeting onderaan dit bestand (capture-fase) ziet de klik nog
     steeds als vibe_cta_klik. Op /contact zelf opent er geen tweede planner;
     daar scrolt de knop naar de planner die er al staat. */
  var BOEKKNOP = 'a[data-boeking-popup],a[data-boekingsherkomst]';
  var dialoog = null;
  var planner = null;
  var plannerOpties = { formulierHier: false, herkomstUrl: '', weergave: 'kalender' };
  var geladen = null;
  var terugFocus = null;

  function laad(tag, url) {
    return new Promise(function (klaar, faal) {
      var n = document.createElement(tag);
      if (tag === 'link') { n.rel = 'stylesheet'; n.href = url; }
      else { n.src = url; n.async = true; }
      n.onload = function () { klaar(); };
      n.onerror = function () { faal(new Error(url)); };
      document.head.appendChild(n);
    });
  }

  /* De bestanden één keer. attributie.js mag ontbreken (dan gaat er geen
     herkomstbag mee, zoals boeking.js al afvangt); de planner en zijn opmaak
     niet. */
  function laadPlanner() {
    if (geladen) return geladen;
    /* Alle drie tegelijk. attributie.js hoeft er pas te zijn bij het
       versturen (boeking.js leest VIBE_ATTRIBUTIE op dat moment), dus de
       pop-up wacht er niet op. */
    var css = laad('link', SCRIPTMAP + 'boeking.css');
    if (!window.VIBE_ATTRIBUTIE) laad('script', SCRIPTMAP + 'attributie.js').catch(function () {});
    var js = window.VIBE_PLANNER ? Promise.resolve() : laad('script', SCRIPTMAP + 'boeking.js');
    geladen = Promise.all([css, js]).then(function () {
      if (!window.VIBE_PLANNER) throw new Error('planner ontbreekt');
    });
    geladen.catch(function () { geladen = null; });
    return geladen;
  }

  function bouwDialoog() {
    var d = document.createElement('dialog');
    d.className = 'bk-modal';
    d.setAttribute('aria-labelledby', 'bk-modal-titel');
    d.innerHTML =
      '<div class="bk-modal__kop">' +
        '<div>' +
          '<h2 class="ve-h3" id="bk-modal-titel">Plan een online gesprek</h2>' +
          '<p class="ve-small">Een gesprek met een specialist via Google Meet. U kiest het moment uit onze werkelijke agenda.</p>' +
        '</div>' +
        '<button type="button" class="bk-modal__sluit" aria-label="Sluiten">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#ve-i-sluit"/></svg>' +
        '</button>' +
      '</div>' +
      '<div class="bk-modal__romp"><div data-boeking-houder></div></div>' +
      '<div class="bk-modal__voet"><p class="ve-small">Liever eerst een vraag stellen? ' +
        '<a class="ve-link" href="/contact#ct-formulier">Naar het vragenformulier</a></p></div>';
    d.querySelector('.bk-modal__sluit').addEventListener('click', function () { d.close(); });
    /* Een klik op de achtergrond komt binnen op de dialoog zelf: de inhoud
       vult hem helemaal, dus alleen het backdrop-vlak heeft hem als doel. */
    d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
    d.addEventListener('close', function () {
      document.documentElement.classList.remove('bk-modal-open');
      if (terugFocus && terugFocus.focus) terugFocus.focus();
      terugFocus = null;
    });
    document.body.appendChild(d);
    return d;
  }

  function openBoeking(knop) {
    var href = knop.href;
    terugFocus = knop;
    laadPlanner().then(function () {
      if (!dialoog) dialoog = bouwDialoog();
      plannerOpties.herkomstUrl = href;
      var houder = dialoog.querySelector('[data-boeking-houder]');
      if (!planner) planner = window.VIBE_PLANNER.mount(houder, plannerOpties);
      /* Na een bevestiging of een terugval begint een nieuwe opening met een
         verse lijst; een half ingevulde keuze blijft staan. */
      else if (houder.querySelector('.bk-klaar,.bk-terugval')) planner.herlaad();
      document.documentElement.classList.add('bk-modal-open');
      if (!dialoog.open) dialoog.showModal();
      if (window.dataLayer) window.dataLayer.push({ event: 'vibe_boeking_popup' });
    }).catch(function () {
      /* Geen planner te laden: dan de gewone weg, naar /contact. */
      location.href = href;
    });
  }

  /* VOORLADEN BIJ DE BEDOELING. Wijst een bezoeker een afspraakknop aan —
     muis erboven, toetsenbordfocus of de eerste aanraking op een telefoon —
     dan staan de bestanden en de agenda vaak al klaar vóór de klik. Op
     /contact niet: daar staat de planner al. */
  function voorlaad(e) {
    var knop = e.target && e.target.closest ? e.target.closest(BOEKKNOP) : null;
    if (!knop || typeof window.HTMLDialogElement !== 'function') return;
    if (document.querySelector('[data-boeking]')) return;
    laadPlanner().then(function () {
      if (window.VIBE_PLANNER && window.VIBE_PLANNER.voorlaad) window.VIBE_PLANNER.voorlaad();
    }, function () { /* de klik valt dan terug op navigatie */ });
  }

  function bindBoeking() {
    document.addEventListener('pointerover', voorlaad, { passive: true });
    document.addEventListener('focusin', voorlaad);
    document.addEventListener('touchstart', voorlaad, { passive: true });
    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var knop = e.target && e.target.closest ? e.target.closest(BOEKKNOP) : null;
      if (!knop || (knop.target && knop.target !== '_self')) return;
      if (typeof window.HTMLDialogElement !== 'function') return;

      /* Op /contact staat de planner al in de pagina. */
      var hier = document.getElementById('plan');
      if (hier && document.querySelector('[data-boeking]')) {
        e.preventDefault();
        hier.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      e.preventDefault();
      openBoeking(knop);
    });
  }

  /* --------------------------------------------------------------- mount */
  function mount() {
    /* de <noscript>-fallback is alleen nodig zolang dit script niet draaide */
    var fallback = document.querySelector('[data-chrome-fallback]');
    if (fallback) fallback.remove();

    document.body.insertAdjacentHTML('afterbegin', sprite() + header());
    var voet = document.querySelector('[data-chrome-footer]');
    if (voet) voet.outerHTML = footer();
    else document.body.insertAdjacentHTML('beforeend', footer());

    bindDropdowns();
    bindMobiel();
    bindBoeking();
  }

  /* ---- dropdowns: hover op desktop, klik overal, Escape sluit ---- */
  function bindDropdowns() {
    var items = document.querySelectorAll('.ve-nav__item[data-drop]');
    function sluitAlles(behalve) {
      Array.prototype.forEach.call(items, function (el) {
        if (el === behalve) return;
        el.classList.remove('ve-nav__item--open');
        el.querySelector('.ve-nav__link').setAttribute('aria-expanded', 'false');
      });
    }
    Array.prototype.forEach.call(items, function (el) {
      var knop = el.querySelector('.ve-nav__link');
      var dicht, viaHover = false;
      function isOpen() { return el.classList.contains('ve-nav__item--open'); }
      function zet(open) {
        el.classList.toggle('ve-nav__item--open', open);
        knop.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (open) sluitAlles(el);
      }
      /* Hover opent, klik schakelt. Zonder de viaHover-vlag sluit een muisklik
         het menu meteen weer: de muis is er dan al overheen gegaan, dus hover
         had het net geopend en de klik draaide dat terug. */
      knop.addEventListener('click', function (e) {
        e.preventDefault();
        if (viaHover) { viaHover = false; return; }
        zet(!isOpen());
      });
      el.addEventListener('mouseenter', function () {
        clearTimeout(dicht);
        if (!isOpen()) { viaHover = true; zet(true); }
      });
      el.addEventListener('mouseleave', function () {
        dicht = setTimeout(function () { zet(false); viaHover = false; }, 140);
      });
      /* toetsenbord: verlaat het item met Tab, dan dicht */
      el.addEventListener('focusout', function (e) {
        if (!el.contains(e.relatedTarget)) zet(false);
      });
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') sluitAlles(null); });
    document.addEventListener('click', function (e) {
      if (!e.target.closest || !e.target.closest('.ve-nav__item[data-drop]')) sluitAlles(null);
    });
  }

  /* ---- mobiel menu ---- */
  function bindMobiel() {
    var knop = document.querySelector('.ve-menubtn');
    var menu = document.getElementById('ve-mobiel');
    if (!knop || !menu) return;
    var open = false, scrollPos = 0;

    function zet(aan) {
      open = aan;
      knop.setAttribute('aria-expanded', aan ? 'true' : 'false');
      knop.setAttribute('aria-label', aan ? 'Menu sluiten' : 'Menu openen');
      knop.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#ve-i-' +
                       (aan ? 'sluit' : 'menu') + '"/></svg>';
      if (aan) {
        scrollPos = window.scrollY;
        menu.hidden = false;
        requestAnimationFrame(function () { menu.classList.add('is-open'); });
        document.documentElement.classList.add('ve-menu-open');
        var eerste = menu.querySelector('a');
        if (eerste) eerste.focus({ preventScroll: true });
      } else {
        menu.classList.remove('is-open');
        document.documentElement.classList.remove('ve-menu-open');
        setTimeout(function () { if (!open) menu.hidden = true; }, 300);
        window.scrollTo(0, scrollPos);
      }
    }
    knop.addEventListener('click', function () { zet(!open); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) zet(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && open) zet(false); });

    /* ---- focusval ----
       Het paneel zette de focus al op zijn eerste link, maar hield hem er niet.
       Gemeten op 9 november 2026 op 390px: na 23 keer Tab stond de cursor op
       inhoud ACHTER het dichtgezette paneel — onzichtbaar, want het paneel ligt
       er met een dekkende achtergrond over. Een toetsenbord- of
       schermlezergebruiker raakte daarmee de weg kwijt in een menu dat hij niet
       kon verlaten omdat hij niet zag waar hij was.
       De menuknop zit bewust IN de cyclus: dat is de sluitknop, dus met
       Shift+Tab vanaf het eerste item kom je er direct bij.
       De lijst wordt bij elke Tab opnieuw opgebouwd — het paneel is aan de
       breedte gebonden en zijn inhoud kan tussentijds van zichtbaarheid
       veranderen; een lijst die bij het openen is vastgelegd zou dan naar een
       element wijzen dat niet meer te focussen is. */
    menu.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab' || !open) return;
      var focusbaar = [knop].concat(Array.prototype.slice.call(
        menu.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')
      )).filter(function (n) { return n.offsetWidth > 0 || n.offsetHeight > 0 || n === document.activeElement; });
      if (!focusbaar.length) return;
      var eerste = focusbaar[0], laatste = focusbaar[focusbaar.length - 1];
      if (e.shiftKey && document.activeElement === eerste) { e.preventDefault(); laatste.focus(); }
      else if (!e.shiftKey && document.activeElement === laatste) { e.preventDefault(); eerste.focus(); }
    });
    /* De menuknop staat buiten het paneel, dus Tab vanaf de knop zelf bereikt
       de bovenstaande handler niet. Vandaar dezelfde sprong hier. */
    knop.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab' || !open || e.shiftKey) return;
      var eerste = menu.querySelector('a[href],button:not([disabled])');
      if (eerste) { e.preventDefault(); eerste.focus(); }
    });
    /* boven de desktop-breakpoint hoort het paneel nooit open te staan */
    window.addEventListener('resize', function () {
      if (open && window.innerWidth >= 1200) zet(false);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();

/* ============================================================================
   CONVERSIEMETING — de drie events die ontbraken, plus attributie
   ----------------------------------------------------------------------------
   Waarom dit blok bestaat.

   Gemeten op 29 november 2026: van de eenentwintig stappen tussen vertoning en
   brutowinst waren er zes meetbaar en dertien onbestaand. Alles tussen de klik
   en het ingezonden formulier was onzichtbaar, en daarmee was geen enkele
   commerciële doelstelling verifieerbaar. Er bestonden precies twee
   dataLayer-events op de hele site: `gtm.js` en `vibe_lead`.

   Drie conversies waren volledig onzichtbaar terwijl ze op honderden pagina's
   stonden: de Calendly-boeking (30 pagina's), `tel:` (8) en `mailto:` (4).
   Dat zijn in B2B-energie de dominante kanalen.

   WAT HIER MET OPZET NIET GEBEURT.

   Geen persoonsgegevens, nooit. Geen veldwaarden, geen e-mailadres, geen
   telefoonnummer, geen volledig adres. Bij `mailto:` en `tel:` gaat alléén
   mee DAT er geklikt is, niet waarop. Consent Mode v2 staat al in _consent.js
   en GTM filtert zelf op `analytics_storage` — maar daar vertrouwen we niet
   blind op: wat er niet in zit, kan ook niet lekken bij een verkeerd
   geconfigureerde tag.

   Geen dubbeltellingen. Elk event vuurt één keer per pagina-instantie; een
   bezoeker die drie keer op hetzelfde telefoonnummer klikt levert één
   conversie op.

   ATTRIBUTIE. De landingspagina en de referrer worden bij het eerste bezoek in
   sessionStorage vastgelegd en reizen mee met élk later event. Zonder die
   capture is een conversie niet aan een landingspagina of cluster toe te
   wijzen, en dan zijn de events waardeloos — dat was de gemeten reden dat
   losse events niet volstaan.
   ========================================================================== */
(function () {
  if (typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer || [];

  var SLEUTEL = 'vibe_attributie_v1';

  /* Alleen het PAD, niet de volledige URL met querystring: daar kan een
     adres of een naam in staan die iemand uit een mail heeft geplakt. De
     bekende, eigen parameters laten we wel staan want die zijn van ons. */
  function veiligPad(u) {
    try {
      var x = new URL(u, location.href);
      var toegestaan = ['van', 'p', 'utm_source', 'utm_medium', 'utm_campaign'];
      var q = [];
      x.searchParams.forEach(function (v, k) {
        if (toegestaan.indexOf(k) >= 0) q.push(k + '=' + v);
      });
      return x.pathname + (q.length ? '?' + q.join('&') : '');
    } catch (e) {
      return '';
    }
  }

  function attributie() {
    try {
      var raw = sessionStorage.getItem(SLEUTEL);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    var a = {
      landingspagina: veiligPad(location.href),
      /* Alleen de HOST van de referrer. Een volledige externe URL kan een
         zoekopdracht bevatten en die is van de bezoeker, niet van ons. */
      referrer_host: (function () {
        try {
          return document.referrer ? new URL(document.referrer).host : '';
        } catch (e) {
          return '';
        }
      })(),
    };
    try {
      sessionStorage.setItem(SLEUTEL, JSON.stringify(a));
    } catch (e) {}
    return a;
  }

  var gezien = {};
  function duw(naam, extra) {
    var sleutel = naam + '|' + JSON.stringify(extra || {});
    if (gezien[sleutel]) return;
    gezien[sleutel] = true;
    var a = attributie();
    var payload = {
      event: naam,
      pagina: veiligPad(location.href),
      paginasoort: document.body ? document.body.getAttribute('data-pagina') || '' : '',
      landingspagina: a.landingspagina,
      referrer_host: a.referrer_host,
    };
    for (var k in extra || {}) payload[k] = extra[k];
    window.dataLayer.push(payload);
  }

  /* Eén gedelegeerde listener in plaats van een listener per link: de
     regiopagina's dragen vier knoppen elk en een listener per knop is 1.400
     listeners voor niets. */
  document.addEventListener(
    'click',
    function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a,button') : null;
      if (!a) return;
      var href = a.getAttribute('href') || '';

      if (/^tel:/i.test(href)) return duw('vibe_telefoon');
      if (/^mailto:/i.test(href)) return duw('vibe_mail');
      if (/calendly\.com/i.test(href)) return duw('vibe_boeking', { bestemming: 'calendly' });

      /* Een CTA is een knop in de huisstijl. De bestemming gaat mee als pad,
         zodat per cluster te zien is welke propositie wordt aangeklikt. */
      if (a.classList && a.classList.contains('ve-btn')) {
        duw('vibe_cta_klik', {
          bestemming: href.charAt(0) === '#' ? href : veiligPad(href),
          label: (a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60),
        });
      }
    },
    true
  );

  /* Formulierstart: de eerste aanraking van een veld, niet de eerste
     toetsaanslag — anders vuurt het bij elke letter. De VELDWAARDE gaat
     nooit mee. */
  document.addEventListener(
    'focusin',
    function (e) {
      var f = e.target && e.target.closest ? e.target.closest('form') : null;
      if (!f) return;
      duw('vibe_formulier_start', { formulier: f.getAttribute('id') || 'onbenoemd' });
    },
    true
  );

  /* ------------------------------------------------------- probleemkiezer */
  /* De kiezer (scripts/seo/lib/kiezer.mjs) staat op bijna elke pagina. Zijn
     script komt alleen mee waar de sectie er werkelijk is, zodat geen enkele
     pagina een script laadt dat niets te doen heeft. Zonder dit script blijft
     stap 1 zes werkende links naar /contact. */
  if (document.querySelector('[data-kiezer]')) {
    var kz = document.createElement('script');
    kz.src = '/vibe/kiezer.js';
    kz.defer = true;
    document.head.appendChild(kz);
  }

  /* ------------------------------------------------------- leessjablonen */
  /* Alleen op pagina's met een leessjabloon (data-sjabloon op <body>, gezet
     door scripts/seo/lib/sjabloon.mjs): provincie, gemeente, bedrijventerrein,
     netbeheer, kennisartikel, kennisbank en nieuws. De commerciele pagina's
     dragen het attribuut niet en zien hier niets van. Alles hieronder is
     verbetering bovenop werkende HTML: zonder dit script verstuurt het
     adresblok gewoon `van` en `adres` naar /aanvraag. */
  var sjabloon = document.body && document.body.getAttribute('data-sjabloon');
  if (sjabloon) {
    var hoofd = document.querySelector('main');
    /* De primaire knop van de pagina, zoals scripts/seo/integreer-conversie.mjs
       hem heeft aangesloten: die draagt rapportagetype, type en herkomst. */
    var primair = hoofd && (hoofd.querySelector('a.ve-btn--primair[data-conversie][href^="/aanvraag"]')
      || hoofd.querySelector('a.ve-btn--primair[href^="/aanvraag"]'));

    /* 1. Adresblok: dezelfde parameters als de knop, plus het adres. */
    document.addEventListener('submit', function (e) {
      var f = e.target;
      if (!f || !f.matches || !f.matches('form.ve-adres')) return;
      if (primair) {
        try {
          var q = new URL(primair.getAttribute('href'), location.href).searchParams;
          q.forEach(function (v, k) {
            if (k === 'adres' || f.querySelector('input[name="' + k + '"]')) return;
            var h = document.createElement('input');
            h.type = 'hidden'; h.name = k; h.value = v;
            f.appendChild(h);
          });
        } catch (er) { /* dan alleen van + adres */ }
      }
      duw('vibe_adresblok', { formulier: f.getAttribute('data-adresblok') || 'onbenoemd', sjabloon: sjabloon });
    }, true);

    /* 2. Compacte vaste knop op mobiel. Verschijnt pas als de knop in de
       paginakop uit beeld is, en verdwijnt zodra er een ander
       conversieblok (kiezer, slotband, adresblok) of de footer in beeld
       komt — hij dekt dus nooit een eigen knop af. De body krijgt
       onderaan ruimte zodat ook de laatste regel tekst vrij blijft. */
    if (primair && 'IntersectionObserver' in window && window.matchMedia) {
      var mq = window.matchMedia('(max-width: 759px)');
      var balk = document.createElement('div');
      balk.className = 've-plakcta';
      balk.setAttribute('role', 'region');
      balk.setAttribute('aria-label', 'Aanvraag');
      balk.hidden = true;
      var kopie = primair.cloneNode(true);
      kopie.classList.remove('ve-btn--lg');
      kopie.removeAttribute('id');
      kopie.setAttribute('data-plakcta', '');
      balk.appendChild(kopie);
      document.body.appendChild(balk);
      var zichtbaar = {};
      var bekeken = [primair].concat(Array.prototype.slice.call(
        document.querySelectorAll('[data-kiezer], .ve-slot--dark, form.ve-adres, footer, .ve-footer, [data-formulier], form[action="/aanvraag"]:not(.ve-adres)')));
      var io = new IntersectionObserver(function (items) {
        items.forEach(function (it) { zichtbaar[bekeken.indexOf(it.target)] = it.isIntersecting; });
        var ietsInBeeld = Object.keys(zichtbaar).some(function (k) { return zichtbaar[k]; });
        /* Pas tonen nadat de bezoeker voorbij de paginakop is gescrold. */
        var voorbij = primair.getBoundingClientRect().bottom < 0;
        var toon = mq.matches && voorbij && !ietsInBeeld;
        if (balk.hidden === toon) {
          balk.hidden = !toon;
          document.body.classList.toggle('ve-heeft-plakcta', toon);
        }
      });
      bekeken.forEach(function (n) { io.observe(n); });
    }

    /* 3. Inhoudsopgave: de sectie die nu in beeld is, krijgt aria-current. */
    var inhoud = document.querySelector('nav.ve-inhoud');
    if (inhoud && 'IntersectionObserver' in window) {
      var links = Array.prototype.slice.call(inhoud.querySelectorAll('a[href^="#"]'));
      var doelen = links.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
      var io2 = new IntersectionObserver(function (items) {
        items.forEach(function (it) {
          if (!it.isIntersecting) return;
          var i = doelen.indexOf(it.target);
          links.forEach(function (a, j) {
            if (j === i) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
          });
          var actief = links[i];
          var lijst = actief && actief.closest('ol');
          if (lijst && lijst.scrollWidth > lijst.clientWidth) {
            lijst.scrollTo({ left: actief.offsetLeft - 16, behavior: 'smooth' });
          }
        });
      }, { rootMargin: '-30% 0px -60% 0px' });
      doelen.forEach(function (d) { if (d) io2.observe(d); });
    }
  }
})();
