/* ============================================================================
   DE AANVRAAGREIS — van locatie naar rapportage
   ----------------------------------------------------------------------------
   Vanille JavaScript, geen bouwstap. De site is statisch en dat blijft zo; de
   dynamiek zit achter de API (ADR-001).

   VIER DINGEN DIE HIER MET OPZET ZO ZIJN:

   1. DE VOORKANT KIEST NOOIT EEN ADRES. Bij meerdere kandidaten toont hij ze
      en laat de gebruiker aanwijzen. Dat is niet alleen netter: de server
      WEIGERT een bevestiging die niet bij de oorspronkelijke vraag past, dus
      een voorkant die stil de eerste neemt, zou die weigering omzeilen.

   2. ELKE STAP IS AFZONDERLIJK TE DOORLOPEN MET HET TOETSENBORD. Enter in het
      adresveld zoekt; de kandidaten zijn een listbox; de stappen krijgen
      focus. Een formulier dat alleen met een muis werkt, sluit een deel van de
      zakelijke gebruikers uit.

   3. EEN BRONSTORING IS GEEN UITSPRAAK OVER UW ADRES. De API geeft daar een
      eigen vorm voor terug (503 met `bron_onbereikbaar`) en de voorkant zegt
      dat ook met zoveel woorden.

   4. DE TIJD WORDT GEMETEN VANAF HET EERSTE VELD. De leadroute van het
      dashboard beschouwt een inzending onder 1.200 ms als een bot. Wij meten
      het echt in plaats van een getal mee te sturen.

   5. DEZE PAGINA VERZINT GEEN API-ADRES. Zie het blok DE API-CONFIGURATIE
      hieronder; hier stond een terugval op de lege tekenreeks en die heeft
      bezoekers verteld dat hun adres niet bestaat.
   ========================================================================== */
(function () {
  'use strict';

  var el = function (s, w) { return (w || document).querySelector(s); };
  var els = function (s, w) { return Array.prototype.slice.call((w || document).querySelectorAll(s)); };

  /* ==========================================================================
     DE API-CONFIGURATIE — één blok in de pagina, geen terugval (§11)
     --------------------------------------------------------------------------
     HIER STOND:  var API = (window.VIBE_API || '') + '/api/public/site';

     `window.VIBE_API` werd nergens gezet, dus de terugval was de LEGE
     TEKENREEKS: dezelfde origin als de pagina, en dat is volgens ADR-001 de
     STATISCHE host. Daar staat geen API — `railpack.json` sluit `api/**` uit
     en het publieke artefact draagt nul bestanden onder `api/`. Read-only
     gemeten op productie: `/api/public/site/adres` gaf 404 met `text/html`.

     DAT WAS NIET HET ERGSTE. Een niet-JSON-antwoord werd hieronder `null`, en
     de laatste tak van de zoekfunctie had geen voorwaarde. Daardoor kreeg
     iedere bezoeker met een geldig adres te horen dat zijn adres niet werd
     teruggevonden. Een inrichtingsfout van ons werd gepresenteerd als een
     fout van de bezoeker.

     WAT ER NU GEBEURT:
       · de configuratie komt uit ÉÉN declaratief blok in index.html;
       · `''`, `null`, een onbekende host en een onzinwaarde zijn alle vier
         een HARDE fout, elk met hun eigen reden — geen van de vier is een
         keuze voor dezelfde origin;
       · bij zo'n fout start de reis niet: de zoekknop gaat dicht, er staat
         een TECHNISCHE melding in beeld en er gaat één regel naar de console;
       · de melding over het adres van de bezoeker is alleen nog bereikbaar
         als de API letterlijk `uitkomst: "GEEN"` antwoordt.

     DIT IS HET TWEEDE EXEMPLAAR VAN DE KEURING. Het eerste staat in
     `scripts/seo/lib/apibasis.mjs`. De site is statisch en heeft geen
     bouwstap, dus de browser kan die module niet importeren — `scripts/` is
     intern en staat niet in het artefact. Twee exemplaren lopen uiteen tenzij
     iemand ze tegen elkaar meet: `scripts/release/apipoort.mjs` roept
     `window.VIBE_AANVRAAG.keur()` hieronder in een ECHTE browser aan op
     dezelfde gevallenlijst en eist per geval hetzelfde oordeel.
     ========================================================================== */
  var CONFIGURATIE_ID = 'vibe-api-configuratie';
  var ZELFDE_ORIGIN = 'zelfde-origin';
  var API_PAD = '/api/public/site';

  function isLoopback(h) {
    if (typeof h !== 'string') return false;
    var l = h.toLowerCase();
    return l === 'localhost' || l === '::1' || l === '[::1]'
      || /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(l);
  }

  /* Dezelfde vijf soorten als apibasis.mjs. 'ontbreekt' en 'ongeldig' zijn
     met opzet verschillend: het eerste is inrichting die nog moet gebeuren,
     het tweede een typefout die al gemaakt is. */
  function keurApiBasis(waarde) {
    if (waarde === undefined || waarde === null) {
      return { geldig: false, soort: 'ontbreekt', reden: 'er is geen waarde ingevuld', origin: null };
    }
    if (typeof waarde !== 'string') {
      return { geldig: false, soort: 'ongeldig', reden: 'de waarde is geen tekst maar ' + typeof waarde, origin: null };
    }
    var t = waarde.trim();
    if (t === '') {
      return { geldig: false, soort: 'ontbreekt', reden: 'de waarde is leeg; een lege waarde is geen keuze voor dezelfde origin', origin: null };
    }
    if (t === ZELFDE_ORIGIN) {
      return { geldig: true, soort: 'zelfde-origin', reden: 'de API komt op dezelfde origin uit', origin: null };
    }
    var u;
    try { u = new URL(t); } catch (e) {
      return { geldig: false, soort: 'ongeldig', reden: 'dit is geen absolute URL en niet de tekst zelfde-origin', origin: null };
    }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      return { geldig: false, soort: 'ongeldig', reden: 'het schema ' + u.protocol + ' is geen http of https', origin: null };
    }
    if (!u.hostname) {
      return { geldig: false, soort: 'ongeldig', reden: 'de URL draagt geen hostnaam', origin: null };
    }
    if (u.username || u.password) {
      return { geldig: false, soort: 'ongeldig', reden: 'een API-basis draagt geen inloggegevens', origin: null };
    }
    if (u.search || u.hash) {
      return { geldig: false, soort: 'ongeldig', reden: 'een API-basis draagt geen zoekreeks en geen anker', origin: null };
    }
    if (u.pathname !== '/' && u.pathname !== '') {
      return { geldig: false, soort: 'ongeldig', reden: 'een API-basis is een ORIGIN zonder pad; ' + u.pathname + ' hoort hier niet', origin: null };
    }
    if (u.protocol === 'http:' && !isLoopback(u.hostname)) {
      return { geldig: false, soort: 'ongeldig', reden: 'http mag alleen naar een loopbackhost; een https-pagina kan geen http-API bereiken', origin: null };
    }
    return { geldig: true, soort: 'absolute-origin', reden: 'een eigen API-origin', origin: u.origin };
  }

  function leesConfiguratietabel() {
    var blok = document.getElementById(CONFIGURATIE_ID);
    if (!blok) return { tabel: null, reden: 'het configuratieblok ' + CONFIGURATIE_ID + ' staat niet in de pagina' };
    var tabel;
    try { tabel = JSON.parse(blok.textContent || ''); } catch (e) {
      return { tabel: null, reden: 'het configuratieblok is geen geldige JSON' };
    }
    if (tabel === null || typeof tabel !== 'object' || Array.isArray(tabel)) {
      return { tabel: null, reden: 'het configuratieblok is geen object van hostnaam naar API-basis' };
    }
    return { tabel: tabel, reden: null };
  }

  function kiesApiBasis(host, tabel) {
    if (!tabel || typeof tabel !== 'object') {
      return { host: host, waarde: null, geldig: false, soort: 'ontbreekt', reden: 'er is geen configuratietabel', origin: null };
    }
    /* hasOwnProperty en niet tabel[host]: een host die 'constructor' heet zou
       anders een functie opleveren en als typefout worden gelezen in plaats
       van als een host die niemand heeft ingevuld. */
    if (!Object.prototype.hasOwnProperty.call(tabel, host)) {
      return { host: host, waarde: null, geldig: false, soort: 'onbekende-host', reden: 'de host ' + host + ' staat niet in de configuratietabel', origin: null };
    }
    var uit = keurApiBasis(tabel[host]);
    return {
      host: host, waarde: tabel[host], geldig: uit.geldig,
      soort: uit.soort, reden: uit.reden, origin: uit.origin,
    };
  }

  var CONFIG = (function () {
    var gelezen = leesConfiguratietabel();
    if (!gelezen.tabel) {
      return { host: location.hostname, waarde: null, geldig: false, soort: 'ontbreekt', reden: gelezen.reden, origin: null };
    }
    return kiesApiBasis(location.hostname, gelezen.tabel);
  }());

  var API = CONFIG.geldig
    ? ((CONFIG.soort === 'zelfde-origin' ? '' : CONFIG.origin) + API_PAD)
    : null;

  /* ══ DE UITGIFTEPADEN STAAN OP DE API-ORIGIN EN NIET OP DEZE PAGINA ════════
     GEMETEN DEFECT, 8 december 2026, en het kwam boven toen de directie
     variant 2 koos (zie het blok `vibe-api-configuratie` in index.html).

     De server geeft in zijn statusantwoord drie ONDERTEKENDE paden terug:
     `pdf`, `documenten` en `vervolg`. Alle drie hebben de vorm
     `/r/<id>?t=<vervalt>&s=<handtekening>` — ORIGIN-RELATIEF, want
     `maakVerwijzing()` in scripts/rapport/uitgifte.mjs zet er geen host voor.
     Die routes hangen in api/server.js onder `app.use("/", uitgifteRoutes)`,
     dus op de API-origin.

     Zolang de API op DEZELFDE origin stond als deze pagina, viel dat niet op.
     Onder variant 2 staat de pagina op www.vibeenergy.nl en lost de browser
     `/r/...` op tegen de STATISCHE host. Nagemeten op diezelfde dag:

       https://www.vibeenergy.nl/r/proef                           404, text/html
       https://vibe-website-api-production.up.railway.app/r/proef  404, maar MET
         het eigen antwoord van de uitgifteroute ("Deze verwijzing klopt niet")

     De eerste 404 komt van de statische host, die nul bestanden onder api/ en
     niets onder /r/ uitlevert; de tweede bewijst dat de route daar wél woont.
     Zonder deze voorvoegsels zou de knop "Open uw rapportage" dus naar een
     www-URL wijzen die niet bestaat, zou het vervolgblok stil verborgen
     blijven (startVervolg meldt niets bij een niet-ok antwoord) en zou de
     uploadstap een storingsmelding tonen — terwijl de rapportage wél klaar is.

     WAAROM EEN EIGEN VOORVOEGSEL EN NIET `API`. `API` draagt al het pad
     `/api/public/site`; de uitgiftepaden hangen aan de WORTEL van dezelfde
     origin. Twee verschillende dingen, dus twee namen.

     EN DIT WERKT IN BEIDE VARIANTEN. Bij `zelfde-origin` (variant 1, en
     localhost) is het voorvoegsel de lege tekenreeks en verandert er niets.
     ══════════════════════════════════════════════════════════════════════ */
  var UITGIFTE_BASIS = CONFIG.geldig
    ? (CONFIG.soort === 'zelfde-origin' ? '' : CONFIG.origin)
    : null;

  /**
   * Een ondertekend uitgiftepad uit het serverantwoord, met de juiste origin
   * ervoor. Geeft null terug als er geen pad is of de configuratie ontbreekt,
   * zodat een aanroeper nooit per ongeluk de pagina-origin gebruikt.
   */
  function uitgifteUrl(pad) {
    if (!pad || UITGIFTE_BASIS === null) return null;
    return UITGIFTE_BASIS + pad;
  }

  /* DE MEETHAAK. Leest alleen; verandert niets. `scripts/release/apipoort.mjs`
     meet hiermee of de keuring van DEZE pagina hetzelfde oordeel geeft als
     `scripts/seo/lib/apibasis.mjs` — zonder zo'n haak zou de poort twee
     implementaties niet tegen elkaar kunnen leggen. */
  window.VIBE_AANVRAAG = {
    configuratie: CONFIG,
    basis: API,
    pad: API_PAD,
    keur: keurApiBasis,
    /* OOK DE UITGIFTEWEG IS MEETBAAR, en met opzet: zonder deze haak kan
       `scripts/release/apipoort.mjs` niet in een echte browser vaststellen dat
       een ondertekend `/r/...`-pad de API-origin krijgt in plaats van de
       pagina-origin. Dat verschil was het gemeten defect van 8 december 2026;
       zie het blok bij UITGIFTE_BASIS hierboven. */
    uitgifteUrl: uitgifteUrl,
    /* DE ATTRIBUTIE, MEETBAAR ZONDER ÉÉN LEAD TE MAKEN.
       §1 van de dertiende opdracht vraagt de commerciële attributie te
       VALIDEREN, en dat kon alleen door een aanvraag te versturen — op de
       productiedienst dus een echte lead, want MAIL_MODUS en CRM_MODUS staan
       daar op `live` en de keten kent geen verzoekveld om één aanvraag als
       test te merken. Met deze haak is in een echte browser vast te stellen
       dat de bronpagina en de intentie uit de querystring zijn OPGEPIKT,
       vóórdat er iets wordt verstuurd.

       EEN FUNCTIE EN GEEN WAARDE, want `staat` wordt pas na dit blok gevuld en
       de velden veranderen tijdens de reis. Zij leest en schrijft niets. */
    attributie: function () {
      return {
        herkomst_url: staat.herkomst_url,
        intentie: staat.intentie,
        soort: staat.soort,
      };
    },
  };

  var staat = {
    soort: 'pand',
    vraag: '',
    vbo_id: null,
    pand_id: null,
    adresregel: null,
    gemeente: null,
    begonnen: Date.now(),
    rapport_id: null,
    /* Waar de bezoeker vandaan komt. Geen persoonsgegeven en geen tracker:
       alleen de interne pagina die naar dit formulier wees, zodat de
       rapportage kan beginnen bij het onderwerp waarvoor iemand kwam. */
    intentie: null,
    herkomst_url: null,
  };

  /* -------------------------------------------------------------- stappen */
  var VOLGORDE = ['locatie', 'kandidaten', 'object', 'kwalificatie', 'contact', 'klaar'];
  /* De kwalificatiestap krijgt GEEN eigen bolletje in de voortgangsbalk. Vier
     bolletjes die een optionele stap als een verplichte vierde fase tonen,
     maken overslaan tot iets wat je mist. Hij hoort bij 'object'. */
  var VOORTGANG = {
    locatie: 'locatie', kandidaten: 'locatie', object: 'object',
    kwalificatie: 'object', contact: 'contact', klaar: 'klaar',
  };

  /* FUNNELMETING (conversie 2026-12-14). Tot nu toe was deze reis volledig
     onzichtbaar in de analytics: de pagina laadde geen consent, geen GTM en
     geen enkel event. Hier gaan alleen STAPNAMEN en de soort reis mee — nooit
     een adres, naam of e-mailadres. GTM respecteert Consent Mode uit
     _consent.js; zonder toestemming worden deze events niet als cookie-meting
     verwerkt. Elk event één keer per pagina-instantie. */
  var gemeten = {};
  function meet(naam, extra) {
    var sleutel = naam + '|' + JSON.stringify(extra || {});
    if (gemeten[sleutel]) return;
    gemeten[sleutel] = true;
    try {
      window.dataLayer = window.dataLayer || [];
      var p = { event: naam, reis: staat.soort || 'pand', herkomst: staat.herkomst_url || '' };
      for (var k in extra || {}) p[k] = extra[k];
      window.dataLayer.push(p);
    } catch (e) { /* meten mag de reis nooit breken */ }
  }

  function toon(naam) {
    meet('vibe_aanvraag_stap', { stap: naam });
    els('.aa-stap').forEach(function (s) { s.classList.toggle('is-nu', s.dataset.stap === naam); });
    var merk = VOORTGANG[naam];
    var bereikt = false;
    els('.aa-stappen li').forEach(function (li) {
      if (li.dataset.stap === merk) { bereikt = true; li.classList.add('is-nu'); li.classList.remove('is-gedaan'); }
      else if (!bereikt) { li.classList.add('is-gedaan'); li.classList.remove('is-nu'); }
      else { li.classList.remove('is-nu', 'is-gedaan'); }
    });
    var huidig = el('.aa-stap.is-nu');
    if (huidig) {
      var kop = el('h1', huidig);
      if (kop) { kop.setAttribute('tabindex', '-1'); kop.focus({ preventScroll: true }); }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  /**
   * `aard` zegt WAAROVER de melding gaat en staat als data-attribuut in de
   * DOM: 'techniek' (onze inrichting of onze dienst), 'bron' (een register
   * buiten ons), 'adres' (een uitspraak van de API over het adres) of
   * 'invoer' (de bezoeker moet iets invullen). Alleen bij 'adres' mag er iets
   * over het adres van de bezoeker worden gezegd. Het attribuut draagt geen
   * eigen opmaak — `aanvraag.css` kent alleen is-fout en is-waarschuwing — en
   * bestaat zodat een poort de SOORT melding kan meten in plaats van op de
   * letterlijke tekst te moeten matchen.
   */
  function melding(doel, tekst, soort, aard) {
    var d = el(doel);
    if (!d) return;
    d.textContent = tekst || '';
    d.className = 'aa-melding' + (tekst ? ' is-' + (soort || 'fout') : '');
    if (tekst && aard) d.setAttribute('data-aard', aard);
    else d.removeAttribute('data-aard');
  }

  /* ------------------------------------------------------ de vaste teksten
     DE ADRESMELDING STAAT HIER ÉÉN KEER, en zij heeft precies één gebruiker:
     de tak die op `uitkomst === 'GEEN'` staat. Dat is wat deze reparatie
     afdwingt en wat `scripts/release/apipoort.mjs` nameet in het artefact:
     twee regels met deze naam, en de tweede staat op de GEEN-vergelijking. */
  var GEEN_TREFFER = 'Dit adres is niet teruggevonden. Controleert u de straat en de plaats.';

  var BEL_ONS = ' Belt u ons gerust op +31 85 060 0489.';
  var STORING_CONFIGURATIE = 'Deze pagina kan op dit moment geen aanvraag aannemen: de aanvraagdienst is hier niet geconfigureerd. Dit is een fout aan onze kant en zegt niets over het adres dat u wilt invullen.' + BEL_ONS;
  var STORING_ONBEREIKBAAR = 'De aanvraagdienst is op dit moment niet bereikbaar. Dit zegt niets over uw adres.' + BEL_ONS;
  var STORING_VERKEERD_ADRES = 'De aanvraagdienst staat niet op het adres waar deze pagina hem verwacht. Dit is een inrichtingsfout aan onze kant en zegt niets over uw adres.' + BEL_ONS;
  var STORING_ANTWOORD = 'De aanvraagdienst gaf geen bruikbaar antwoord. Dit zegt niets over uw adres.' + BEL_ONS;

  /**
   * Zet een TECHNISCHE melding neer en geeft `true` terug, zodat de aanroeper
   * kan schrijven: `if (technisch(...)) return;`.
   */
  function technisch(doel, tekst, uitleg) {
    if (uitleg) console.error('[aanvraag] ' + uitleg);
    melding(doel, tekst, 'fout', 'techniek');
    return true;
  }

  /**
   * Weegt het ANTWOORD van een API-aanroep en meldt elke technische uitkomst.
   * Geeft `true` als er iets technisch mis was — dan is er al gemeld en mag
   * de aanroeper niets meer over het adres zeggen.
   *
   * VIER VAN DE VIJF GEVALLEN die vóór deze reparatie allemaal als "geen
   * treffer" eindigden, krijgen hier hun eigen tak: een mislukt transport
   * (status 0), een 404 of 405 van een host die deze route niet kent, een
   * 5xx-storing, en een antwoord dat geen JSON is. Het vijfde geval — een
   * JSON-antwoord met een vorm die deze pagina niet kent — kan deze functie
   * niet beoordelen en staat in `zoekLocatie` na de GEEN-tak.
   *
   * De 429 is geen van de vijf: die bestond nog niet op deze route en staat
   * er omdat een drukteweigering ook geen uitspraak over een adres is.
   */
  function technischeFout(doel, uit) {
    if (uit.status === 0) {
      return technisch(doel, STORING_ONBEREIKBAAR,
        'het verzoek naar ' + uit.url + ' kwam niet aan: ' + uit.vervoerfout);
    }
    if (uit.status === 404 || uit.status === 405) {
      return technisch(doel, STORING_VERKEERD_ADRES,
        'de aanvraagdienst antwoordde ' + uit.status + ' op ' + uit.url
        + '. Controleer het configuratieblok ' + CONFIGURATIE_ID + ' in deze pagina.');
    }
    if (uit.status === 429) {
      melding(doel, 'Er zijn kort achter elkaar te veel aanvragen gedaan. Probeert u het over een paar minuten nog eens.', 'waarschuwing', 'techniek');
      return true;
    }
    /* Een 503 MET een JSON-antwoord is de bronstoring van de API zelf en
       wordt elders behandeld; een 503 zonder JSON komt van iets ervoor. */
    if (uit.status >= 500) {
      return technisch(doel, STORING_ONBEREIKBAAR,
        'de aanvraagdienst gaf ' + uit.status + ' op ' + uit.url);
    }
    if (uit.body === null) {
      return technisch(doel, STORING_ANTWOORD,
        'het antwoord op ' + uit.url + ' was geen JSON (status ' + uit.status
        + ', type ' + (uit.type || 'onbekend') + ')');
    }
    return false;
  }

  function bezig(knop, aan, tekstAan) {
    if (!knop) return;
    knop.disabled = aan;
    if (aan) { knop.dataset.was = knop.textContent; knop.textContent = tekstAan || 'Even geduld…'; }
    else if (knop.dataset.was) { knop.textContent = knop.dataset.was; }
  }

  /**
   * Doet één verzoek en geeft ALTIJD een weegbare uitkomst terug.
   *
   * `status: 0` betekent: er is geen antwoord geweest. Dat is een eigen geval
   * en geen 'leeg antwoord'; hier stond een `throw` die in de aanroeper in
   * dezelfde catch viel als een programmeerfout. `type` en `url` reizen mee,
   * want een 404 met `text/html` zegt iets heel anders dan een 404 met JSON:
   * de eerste komt van een host die deze route niet kent.
   */
  async function vraag(pad, body) {
    var url = API + pad;
    var r;
    try {
      r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch (e) {
      return { status: 0, type: null, url: url, body: null, vervoerfout: String((e && e.message) || e) };
    }
    var j = null;
    try { j = await r.json(); } catch (e) { j = null; }
    return {
      status: r.status,
      type: r.headers.get('content-type') || null,
      url: url,
      body: j,
      vervoerfout: null,
    };
  }

  /* -------------------------------------------------------- 1 · locatie */
  els('.aa-kaart').forEach(function (k) {
    k.addEventListener('click', function () {
      staat.soort = k.dataset.soort;
      els('.aa-kaart').forEach(function (x) {
        var aan = x === k;
        x.classList.toggle('is-gekozen', aan);
        x.setAttribute('aria-checked', aan ? 'true' : 'false');
      });
      els('[data-voor]').forEach(function (v) {
        v.classList.toggle('is-verborgen', v.dataset.voor !== staat.soort);
      });
      melding('#locatie-melding', '');
      zetReistaal();
    });
  });

  /* ========================================================================
     DE REIS NOEMT WAT ZIJ WERKELIJK OPLEVERT — FA §15

     GEMETEN OP 5 DECEMBER 2026. Wie op /energy-hubs op 'Vraag de collectieve
     verkenning aan' drukte, kwam hier met `type=gebied` binnen en zag daarna:

       stap 2 in de voortgangsbalk  "Uw pand"
       tijdens het wachten         "Uw pand opzoeken in de Basisregistratie…"
                                   "Het gebouw en het dak ophalen…"

     Drie beloftes over een PAND in een reis die een GEBIEDSrapportage oplevert.
     `MODULES` in scripts/rapport/modules.mjs sluit de dak- en gebouwmodule voor
     `entiteit: 'gebied'` uit, dus die twee stappen gebeuren niet eens. §15 noemt
     precies dit: een reis die een gebiedsrapportage belooft, mag er geen
     pandrapportage van maken — en omgekeerd mag zij geen pand beloven waar zij
     een gebied levert.

     DE TEKSTEN ZIJN DE ENIGE PLEK WAAR DIT KAN. De reisroute zelf stond al goed
     sinds 5 december (`type=gebied` kiest de gebiedsroute); wat ontbrak was dat
     de pagina er iets anders bij zei dan zij deed.
     ======================================================================== */
  var STAPLABEL = { pand: 'Uw pand', gebied: 'Uw gebied' };

  function isGebiedsreis() { return staat.soort === 'gebied'; }

  function zetReistaal() {
    var li = els('.aa-stappen li').filter(function (x) { return x.dataset.stap === 'object'; })[0];
    var label = li && el('.aa-staplabel', li);
    if (label) label.textContent = STAPLABEL[staat.soort] || STAPLABEL.pand;

    var lead = el('.aa-stap[data-stap="klaar"] #status-bezig .aa-lead');
    if (lead) {
      lead.textContent = isGebiedsreis()
        ? 'Dit duurt meestal een paar seconden. Wij halen de panden en de bedrijvigheid van dit '
          + 'gebied op, kijken naar de transportcapaciteit en zoeken uit wie hier netbeheerder is.'
        : 'Dit duurt meestal een paar seconden. Wij halen uw pand op bij de Basisregistratie, '
          + 'kijken naar het dak en zoeken uit wie uw netbeheerder is.';
    }
  }

  function huidigeVraag() {
    return staat.soort === 'gebied'
      ? (el('#gemeente').value || '').trim()
      : (el('#adres').value || '').trim();
  }

  async function zoekLocatie() {
    /* DE GRENDEL STAAT HIER EN NIET ALLEEN OP DE KNOP. Enter in het adresveld
       roept deze functie rechtstreeks aan; een uitgezette knop houdt dat niet
       tegen. Zonder deze regel zou een toetsenbordgebruiker wél een verzoek
       doen naar een adres dat niet bestaat, en dat verzoek eindigt in de
       melding die deze reparatie juist wegneemt. */
    if (!API) {
      technisch('#locatie-melding', STORING_CONFIGURATIE, 'de reis is gegrendeld: ' + CONFIG.reden);
      return;
    }
    var v = huidigeVraag();
    if (!v) {
      melding('#locatie-melding', staat.soort === 'gebied' ? 'Vult u een gemeente in.' : 'Vult u een adres in.', 'fout', 'invoer');
      return;
    }
    staat.vraag = v;
    melding('#locatie-melding', '');

    if (staat.soort === 'gebied') {
      /* Een gebiedsrapportage heeft geen adresketen nodig: de gemeente is de
         entiteit. De engine toetst zelf of de gemeente bestaat. */
      staat.gemeente = v;
      staat.vbo_id = null;
      staat.adresregel = null;
      vulObjectstap();
      toon('object');
      return;
    }

    var knop = el('#zoek');
    bezig(knop, true, 'Zoeken…');
    try {
      var uit = await vraag('/adres', { query: v });
      /* EEN 503 MET EEN JSON-ANTWOORD is de bronstoring van de API zelf: zij
         zegt met zoveel woorden dat de Basisregistratie onbereikbaar is. Een
         503 ZONDER JSON komt van iets vóór de API — een proxy, een gateway —
         en is een storing van ons. Dat onderscheid bestond hier niet. */
      if (uit.status === 503 && uit.body) {
        melding('#locatie-melding',
          'De Basisregistratie is op dit moment niet bereikbaar. Dit zegt niets over uw adres — probeert u het zo nog eens.',
          'waarschuwing', 'bron');
        return;
      }
      if (technischeFout('#locatie-melding', uit)) return;
      var b = uit.body || {};
      if (b.uitkomst === 'EXACT') {
        staat.vbo_id = b.treffer.vbo_id;
        staat.adresregel = regelVan(b.treffer);
        staat.gemeente = b.treffer.gemeente || null;
        staat.straat = b.treffer.straat || null;
        staat.huisnummer = b.treffer.huisnummer != null ? String(b.treffer.huisnummer) : null;
        staat.postcode = b.treffer.postcode || null;
        staat.plaats = b.treffer.plaats || null;
        vulObjectstap();
        toon('object');
        return;
      }
      if (b.uitkomst === 'AMBIGU') {
        toonKandidaten(b);
        return;
      }
      /* DE ENIGE PLEK WAAR IETS OVER HET ADRES VAN DE BEZOEKER WORDT GEZEGD,
         en alleen als de API dat letterlijk zelf zegt. Alles wat hierboven
         niet is afgevangen, is een antwoordvorm die deze pagina niet kent —
         en dat is techniek en geen uitspraak over een adres. */
      if (b.uitkomst === 'GEEN') { melding('#locatie-melding', b.waarom || GEEN_TREFFER, 'fout', 'adres'); return; }
      technisch('#locatie-melding', STORING_ANTWOORD,
        'onbekende antwoordvorm op ' + uit.url + ': uitkomst=' + JSON.stringify(b.uitkomst));
    } catch (e) {
      /* Dit is nu het laatste vangnet voor een PROGRAMMEERFOUT in deze
         pagina, niet meer voor een netwerk- of statusgeval: die hebben
         hierboven elk hun eigen tak. */
      technisch('#locatie-melding', STORING_ANTWOORD, 'fout in de pagina: ' + String((e && e.message) || e));
    } finally {
      bezig(knop, false);
    }
  }

  el('#zoek').addEventListener('click', zoekLocatie);
  ['#adres', '#gemeente'].forEach(function (s) {
    el(s).addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); zoekLocatie(); }
    });
  });

  function regelVan(k) {
    var nummer = [k.huisnummer, k.toevoeging].filter(function (x) {
      return x !== null && x !== undefined && x !== '';
    }).join('');
    var links = [k.straat, nummer].filter(Boolean).join(' ');
    var rechts = [k.postcode, k.plaats].filter(Boolean).join(' ');
    return [links, rechts].filter(Boolean).join(', ');
  }

  /* ----------------------------------------------------- 1b · kandidaten */
  function toonKandidaten(b) {
    var lijst = el('#kandidaten');
    lijst.innerHTML = '';
    el('#kandidaten-reden').textContent =
      (b.waarom ? b.waarom.charAt(0).toUpperCase() + b.waarom.slice(1) + '. ' : '')
      + 'Wij kiezen er geen voor u — dan zou de rapportage over het verkeerde pand kunnen gaan.';

    (b.kandidaten || []).forEach(function (k, i) {
      var li = document.createElement('li');
      var knop = document.createElement('button');
      knop.type = 'button';
      knop.className = 'aa-kandidaat';
      knop.setAttribute('role', 'option');
      knop.setAttribute('aria-selected', 'false');
      knop.innerHTML = '<strong></strong><span></span>';
      knop.querySelector('strong').textContent = regelVan(k);
      knop.querySelector('span').textContent = k.gemeente ? 'gemeente ' + k.gemeente : '';
      knop.addEventListener('click', function () { kiesKandidaat(k, knop); });
      li.appendChild(knop);
      lijst.appendChild(li);
      if (i === 0) setTimeout(function () { knop.focus(); }, 60);
    });
    toon('kandidaten');
  }

  async function kiesKandidaat(k, knop) {
    bezig(knop, true, 'Controleren…');
    try {
      /* De server haalt het object opnieuw op en toetst of het bij de
         oorspronkelijke vraag hoort. Een keuze is pas geldig na die toets. */
      var uit = await vraag('/adres', { bevestig: { vbo_id: k.vbo_id, query: staat.vraag } });
      var b = uit.body || {};
      /* DEZELFDE SCHEIDING ALS BIJ HET ZOEKEN. "Deze keuze kon niet worden
         bevestigd" leest als een afwijzing van de keuze van de bezoeker;
         bij een 404 of een mislukt transport is het onze dienst die niet
         antwoordde, en dan hoort dat er te staan. */
      if (uit.status === 0 || uit.status === 404 || uit.status === 405 || uit.status >= 500 || uit.body === null) {
        console.error('[aanvraag] bevestiging mislukte technisch: status ' + uit.status + ' op ' + uit.url
          + (uit.vervoerfout ? ' — ' + uit.vervoerfout : ''));
        el('#kandidaten-reden').textContent = uit.status === 404 || uit.status === 405
          ? STORING_VERKEERD_ADRES : STORING_ONBEREIKBAAR;
        return;
      }
      if (b.uitkomst !== 'EXACT') {
        el('#kandidaten-reden').textContent = b.waarom || 'Deze keuze kon niet worden bevestigd.';
        return;
      }
      staat.vbo_id = b.treffer.vbo_id;
      staat.pand_id = b.treffer.pand_id;
      staat.adresregel = b.treffer.adresregel;
      staat.gebruiksdoel = b.treffer.gebruiksdoel || null;
      /* De losse delen gaan mee naar de aanvraag. Een vbo-id alleen is niet
         genoeg: de engine leidt de gemeente uit het adres af. */
      staat.straat = b.treffer.straat || null;
      staat.huisnummer = b.treffer.huisnummer || null;
      staat.toevoeging = b.treffer.toevoeging || null;
      staat.postcode = b.treffer.postcode || null;
      staat.plaats = b.treffer.plaats || null;
      vulObjectstap();
      toon('object');
    } finally {
      bezig(knop, false);
    }
  }

  el('#kandidaten-terug').addEventListener('click', function () { toon('locatie'); });

  /* ------------------------------------------------------ 2 · object en rol */
  var TYPEN_PAND = [
    ['bedrijfspand', 'Bedrijfspand'],
    ['kantoorpand', 'Kantoorpand'],
    ['industrie', 'Industrieel pand'],
    ['logistiek', 'Logistiek centrum'],
    ['supermarkt', 'Supermarkt'],
    ['winkelcentrum', 'Winkelcentrum'],
    ['appartement', 'Individueel appartement'],
    ['complex', 'Appartementencomplex'],
    ['vve', 'Vereniging van eigenaars'],
  ];
  /* ========================================================================
     WELKE LIJST EEN TYPE IN STAAT, GAAT OVER DE LOCATIEVRAAG EN NIET OVER DE
     ENTITEIT — §29, "geen kunstmatige verplichting om irrelevante gegevens in
     te voeren"
     ------------------------------------------------------------------------
     `TYPEN_PAND` is de lijst waarvoor de reis één ADRES opzoekt in de
     Basisregistratie; `TYPEN_GEBIED` die waarvoor zij met een GEMEENTE
     volstaat. Dat is het enige verschil tussen de twee, en het gaat dus over
     de vraag die de bezoeker krijgt.

     CORPORATIEBEZIT IS HIERHEEN VERHUISD, en dat is de reparatie van hetzelfde
     gat dat bij de collectieve reis is gedicht. Gemeten op 5 december 2026:
     `corporatiebezit` stond in `TYPEN_PAND`, dus vroeg de reis een
     straatadres, zocht dat op, en kwam met het dak en het bouwjaar van ÉÉN
     pand terug — terwijl het type `entiteit: 'portefeuille'` draagt en de
     rapportage over het hele bezit gaat. Het acceptatieharnas deed hetzelfde:
     het gaf voor /vastgoedportefeuille één straatadres op. Een
     woningcorporatie met vierhonderd woningen moest dus één adres kiezen dat
     daarna niets betekende.

     DE UNIE VAN DE TWEE LIJSTEN BLIJFT GELIJK, en dat is geen bijkomstigheid:
     `scripts/seo/test/conversie.test.mjs` kruist die unie tegen
     `in_aanvraagreis` in contracten.mjs. Verhuizen mag daarom; toevoegen of
     weghalen zou dat contract raken.
     ====================================================================== */
  var TYPEN_GEBIED = [
    ['gebied', 'Gemeente of wijk'],
    ['bedrijventerrein', 'Bedrijventerrein'],
    ['corporatiebezit', 'Corporatiebezit'],
  ];

  /* ========================================================================
     DE TYPEN DIE EEN OBJECTLIJST VRAGEN
     ------------------------------------------------------------------------
     In `scripts/rapport/contracten.mjs` zijn dit de typen met
     `entiteit: 'portefeuille'`. Die tabel is niet in de browser te lezen —
     deze pagina is gewone scriptloze JS zonder bundelstap — dus staat de lijst
     hier. TWEE LIJSTEN DIE HETZELFDE ZEGGEN KUNNEN UIT ELKAAR LOPEN, en dat is
     in deze boom al vaker de oorzaak geweest; `api/test/portefeuille-aanvraag.test.mjs`
     kruist deze lijst daarom tegen `VASTGOEDTYPEN` en wordt rood zodra er een
     portefeuilletype bij komt dat hier niet staat.
     ====================================================================== */
  var TYPEN_MET_OBJECTLIJST = ['corporatiebezit', 'portefeuille'];

  function vraagtObjectlijst(type) {
    return TYPEN_MET_OBJECTLIJST.indexOf(type) !== -1;
  }
  var ROLLEN = [
    ['eigenaar', 'Vastgoedeigenaar'],
    ['ondernemer', 'Ondernemer / huurder'],
    ['beheerder', 'Vastgoedbeheerder'],
    ['vve_bestuurder', 'VvE-bestuurder'],
    ['bewoner', 'Bewoner'],
    ['parkmanager', 'Parkmanager'],
    ['corporatie', 'Woningcorporatie'],
    ['gemeente', 'Gemeente'],
    ['ontwikkelaar', 'Projectontwikkelaar'],
  ];

  function vulKeuze(select, paren, gekozen) {
    select.innerHTML = '';
    paren.forEach(function (p) {
      var o = document.createElement('option');
      o.value = p[0];
      o.textContent = p[1];
      if (p[0] === gekozen) o.selected = true;
      select.appendChild(o);
    });
  }

  function vulObjectstap() {
    var typen = staat.soort === 'gebied' ? TYPEN_GEBIED : TYPEN_PAND;
    /* Het gemeten gebruiksdoel uit de BAG is een beter voorstel dan een
       standaardwaarde: wie een kantoor intypt, krijgt kantoorpand voorgesteld. */
    var voorstel = /kantoor/i.test(staat.gebruiksdoel || '') ? 'kantoorpand'
      : /woon/i.test(staat.gebruiksdoel || '') ? 'appartement'
        : (staat.soort === 'gebied' ? 'gebied' : 'bedrijfspand');
    /* Een voorstel uit de URL weegt zwaarder dan het gebruiksdoel uit de BAG:
       wie op een pagina over bedrijventerreinen op 'vraag een analyse aan'
       klikt, heeft zijn type al gekozen. Het blijft een voorstel — de lijst
       staat open. */
    if (staat.voorgesteldType && typen.some(function (x) { return x[0] === staat.voorgesteldType; })) {
      voorstel = staat.voorgesteldType;
    }
    vulKeuze(el('#vastgoedtype'), typen, voorstel);
    vulKeuze(el('#rol'), [['', '— kiest u een rol —']].concat(ROLLEN), staat.voorgesteldeRol || '');
    toonTerreinveld();
    toonPortefeuilleveld();

    el('#object-adres').textContent = staat.adresregel
      ? 'Voor ' + staat.adresregel
      : (staat.gemeente ? 'Voor gemeente ' + staat.gemeente : '');

    el('#type-hint').textContent = staat.gebruiksdoel
      ? 'De Basisregistratie noteert hier ' + staat.gebruiksdoel + '. Klopt dat niet? Kiest u gerust iets anders.'
      : '';
  }

  /* ---------------------------------------------------- het terreinveld
     ÉÉN BRON VOOR 'HOORT DIT VELD HIER': het gekozen vastgoedtype. Zou de
     zichtbaarheid aan `staat.voorgesteldType` uit de URL hangen, dan zou wie
     het type HIER kiest geen veld krijgen — en dat is precies de bezoeker die
     op de overzichtspagina niet op de terreinknop klikte.

     HET VELD WORDT LEEGGEMAAKT ZODRA HET VERDWIJNT. Anders reist een
     terreinnaam mee in een aanvraag over een appartementencomplex, en staat er
     in de lead een terrein waar de bezoeker het type al had gewijzigd. */
  function toonTerreinveld() {
    var aan = el('#vastgoedtype').value === 'bedrijventerrein';
    el('#terreinveld').classList.toggle('is-verborgen', !aan);
    if (!aan) { el('#bedrijventerrein').value = ''; el('#terrein-hint').textContent = ''; return; }
    /* ══ WAT DE LANDINGSPAGINA AL WEET, VRAGEN WIJ NIET OPNIEUW ══════════════
       §3 van de dertiende opdracht: "Gebruik de exacte terreinidentificatie
       vanuit de landingspagina en niet uitsluitend de gemeentenaam" en "De
       bezoeker mag niet opnieuw hoeven invoeren wat de landingspagina al
       weet." Een terreinpagina kent haar eigen terrein bij naam; die naam komt
       mee in de parameter `bedrijventerrein`.

       ALLEEN ALS HET VELD LEEG IS. Wie zelf iets intypt en dan van type wisselt
       en terugwisselt, zou zijn eigen invoer verliezen aan de URL. En de hint
       staat erbij: een voorgevuld veld zonder uitleg leest als een veld dat de
       bezoeker zelf heeft ingevuld, en dan durft hij het niet te wijzigen. Het
       BLIJFT een voorstel — `kiesTerrein()` in scripts/rapport/module-terrein.mjs
       weigert een naam die niet in het register staat, en zegt dan welke
       terreinen die gemeente wél heeft. */
    if (staat.voorgesteldTerrein && !el('#bedrijventerrein').value) {
      el('#bedrijventerrein').value = staat.voorgesteldTerrein;
      el('#terrein-hint').textContent =
        'Overgenomen van de pagina waar u vandaan kwam. Klopt dat niet? Wijzigt u het gerust.';
    }
  }

  /* ---------------------------------------------------- het objectlijstveld
     DEZELFDE REGEL ALS BIJ HET TERREINVELD, en om dezelfde twee redenen: de
     zichtbaarheid hangt aan het GEKOZEN type (niet aan het voorstel uit de
     URL, want dan krijgt wie het type hier kiest geen veld), en het veld wordt
     LEEGGEMAAKT zodra het verdwijnt — anders reist een objectlijst mee in een
     aanvraag over een bedrijfspand. */
  function toonPortefeuilleveld() {
    var aan = vraagtObjectlijst(el('#vastgoedtype').value);
    el('#portefeuilleveld').classList.toggle('is-verborgen', !aan);
    if (!aan) {
      el('#portefeuille-csv').value = '';
      el('#portefeuille-bestand').value = '';
      el('#portefeuille-stand').textContent = '';
      objectlijst = null;
    }
  }

  el('#vastgoedtype').addEventListener('change', function () {
    toonTerreinveld();
    toonPortefeuilleveld();
  });

  /* ========================================================================
     HET BESTAND WORDT IN DE BROWSER GELEZEN
     ------------------------------------------------------------------------
     `File.text()` geeft de INHOUD; wat er naar de server gaat is tekst en
     nooit een naam waarvan de server iets zou openen. Zie
     VERBODEN_AANVRAAGVELDEN in contracten.mjs: `portefeuille_bestand`, `pad`
     en `bestand` worden door de route hard geweigerd, en dat hoort zo.

     DE MAAT WORDT HIER NIET GEKEURD. Het plafond staat in
     `api/rapport/aanvraag.js` (`MAX_OBJECTLIJST_IN_AANVRAAG`, afgeleid van de
     JSON-grens van de server) en de weigering dáár draagt de maat, de grens én
     de weg die wél werkt. Een tweede grens in deze pagina zou achter die route
     aan gaan lopen — dezelfde afweging die bij de documentupload staat.
     ====================================================================== */
  var objectlijst = null;

  el('#portefeuille-bestand').addEventListener('change', async function () {
    var invoer = el('#portefeuille-bestand');
    var bestand = invoer.files && invoer.files[0];
    if (!bestand) { objectlijst = null; el('#portefeuille-stand').textContent = ''; return; }
    try {
      var inhoud = await bestand.text();
      objectlijst = { csv: inhoud, naam: bestand.name || 'objectlijst.csv' };
      /* HET AANTAL REGELS EN NIET HET AANTAL OBJECTEN. Hoeveel objecten erin
         staan, bepaalt de server bij het ontdubbelen; een getal dat deze
         pagina verzint zou straks van het rapport afwijken. */
      var regels = inhoud.split('\n').filter(function (r) { return r.trim() !== ''; }).length;
      el('#portefeuille-stand').textContent = 'Gelezen: ' + objectlijst.naam + ', '
        + regels + ' regel' + (regels === 1 ? '' : 's') + '. De lijst gaat mee met uw aanvraag.';
      el('#portefeuille-csv').value = '';
    } catch (e) {
      objectlijst = null;
      melding('#portefeuille-stand', 'Dit bestand kon niet worden gelezen. Plakt u de lijst '
        + 'hieronder, of levert u hem na de aanvraag aan.', 'fout', 'invoer');
    }
  });

  el('#portefeuille-csv').addEventListener('input', function () {
    var tekst = el('#portefeuille-csv').value;
    if (!tekst.trim()) {
      /* ALLEEN HET GEPLAKTE WEGHALEN, en niet een gelezen bestand: wie een
         bestand koos en daarna in het tekstvak typte en wiste, hoort zijn
         bestand te houden. */
      if (objectlijst && objectlijst.geplakt) objectlijst = null;
      return;
    }
    objectlijst = { csv: tekst, naam: null, geplakt: true };
    el('#portefeuille-bestand').value = '';
  });

  el('#naar-contact').addEventListener('click', async function () {
    if (!el('#rol').value) {
      el('#rol').focus();
      return;
    }
    await naarKwalificatie();
  });

  /* ---------------------------------------------- 3 · optionele kwalificatie
     DRIE REGELS DIE DEZE STAP NIET MAG BREKEN.

     1. OVERSLAAN IS GEEN UITZONDERING. Niets invullen en 'Verder' doen is
        hetzelfde als 'Overslaan': beide sturen geen kwalificatie mee en
        leveren exact de rapportage die er zonder deze stap ook was. De
        toets 'overslaan levert dezelfde rapportage als voorheen' dekt dat
        aan de rekenkant; hier mag niets een stille voorwaarde worden.
     2. DEZE STAP BLOKKEERT NOOIT. Haalt de route de vragen niet op — geen
        netwerk, een oude server, een fout — dan slaan wij de stap over en
        gaan rechtstreeks naar contact. Een optionele vraag mag een aanvraag
        niet kosten.
     3. DRIE ANTWOORDEN, NIET TWEE. 'Ja', 'Nee' en 'Weet ik niet' zijn
        verschillende dingen: een NEE sluit een oplossing uit, 'weet ik niet'
        laat haar open. Een vinkje kan dat onderscheid niet maken — dat is
        waarom hier knoppen staan en geen checkboxen. Niets kiezen is
        hetzelfde als 'weet ik niet' en wordt niet meegestuurd. */
  var kwalificatie = {};

  async function haalVragen() {
    /* Zonder API geen vragen, en vooral: geen verzoek naar `null/kwalificatie`.
       Deze stap mag nooit blokkeren (regel 2 hierboven), dus hij meldt niets. */
    if (!API) return [];
    var zoek = new URLSearchParams({ type: el('#vastgoedtype').value });
    if (el('#rol').value) zoek.set('rol', el('#rol').value);
    if (staat.intentie) zoek.set('intentie', staat.intentie);
    try {
      var r = await fetch(API + '/kwalificatie?' + zoek.toString(), { headers: { accept: 'application/json' } });
      if (!r.ok) return [];
      var j = await r.json();
      return Array.isArray(j.vragen) ? j.vragen : [];
    } catch (e) {
      return [];
    }
  }

  function bouwVraag(v) {
    var kaart = document.createElement('div');
    kaart.className = 'aa-kwal-vraag';

    var vraag = document.createElement('p');
    vraag.textContent = v.vraag;
    kaart.appendChild(vraag);

    /* WAAROM WIJ HET VRAGEN. Niet weg te laten: een vraag zonder reden voelt
       als gegevensverzameling, en dit formulier vraagt al om een e-mailadres. */
    if (v.toelichting) {
      var waarom = document.createElement('p');
      waarom.className = 'aa-kwal-waarom';
      waarom.textContent = v.toelichting;
      kaart.appendChild(waarom);
    }

    var keuze = document.createElement('div');
    keuze.className = 'aa-kwal-keuze';
    keuze.setAttribute('role', 'group');
    keuze.setAttribute('aria-label', v.vraag);

    [['ja', true], ['nee', false], ['weet ik niet', null]].forEach(function (paar) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = paar[0].charAt(0).toUpperCase() + paar[0].slice(1);
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () {
        els('button', keuze).forEach(function (x) { x.setAttribute('aria-pressed', 'false'); });
        if (paar[1] === null) {
          delete kwalificatie[v.sleutel];
        } else {
          kwalificatie[v.sleutel] = paar[1];
        }
        b.setAttribute('aria-pressed', 'true');
      });
      keuze.appendChild(b);
    });

    kaart.appendChild(keuze);
    return kaart;
  }

  async function naarKwalificatie() {
    var knop = el('#naar-contact');
    bezig(knop, true, 'Even kijken…');
    var vragen;
    try {
      vragen = await haalVragen();
    } finally {
      bezig(knop, false);
    }
    /* REGEL 2: geen vragen, geen stap. */
    if (!vragen.length) { toon('contact'); return; }

    kwalificatie = {};
    var doel = el('#kwal-vragen');
    doel.innerHTML = '';
    vragen.forEach(function (v) { doel.appendChild(bouwVraag(v)); });

    /* De kop telde 'Vier korte vragen' terwijl het aantal per vastgoedtype
       en rol verschilt — bij een bewoner zijn het er drie. Een kop die een
       ander getal noemt dan er staat, ondermijnt de rest van het blad. */
    var KOP = [
      '', 'Eén korte vraag — u mag hem overslaan',
      'Twee korte vragen — u mag ze overslaan',
      'Drie korte vragen — u mag ze overslaan',
      'Vier korte vragen — u mag ze overslaan',
    ];
    el('#kwal-kop').textContent = KOP[vragen.length]
      || (vragen.length + ' korte vragen — u mag ze overslaan');
    toon('kwalificatie');
  }

  el('#kwal-overslaan').addEventListener('click', function () {
    kwalificatie = {};
    toon('contact');
  });
  el('#kwal-verder').addEventListener('click', function () { toon('contact'); });

  els('[data-terug]').forEach(function (b) {
    b.addEventListener('click', function () { toon(b.dataset.terug); });
  });

  /* -------------------------------------------------------- 3 · contact */
  el('#contactformulier').addEventListener('submit', async function (e) {
    e.preventDefault();
    melding('#contact-melding', '');

    /* Dezelfde grendel als bij het zoeken. Hier hoort niemand te kunnen
       komen zonder API — de locatiestap zit dicht — maar een formulier dat
       gegevens inneemt en daarna niets kan doen, is erger dan een formulier
       dat vooraf zegt dat het niet kan. */
    if (!API) {
      technisch('#contact-melding', STORING_CONFIGURATIE, 'verzending gegrendeld: ' + CONFIG.reden);
      return;
    }

    var naam = el('#naam').value.trim();
    var email = el('#email').value.trim();
    if (!naam) { melding('#contact-melding', 'Vult u uw naam in.', 'fout', 'invoer'); el('#naam').focus(); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      melding('#contact-melding', 'Dit e-mailadres klopt niet.', 'fout', 'invoer'); el('#email').focus(); return;
    }

    var knop = el('#verstuur');
    bezig(knop, true, 'Versturen…');

    var body = {
      vastgoedtype: el('#vastgoedtype').value,
      rol: el('#rol').value || undefined,
      naam: naam,
      email: email,
      telefoon: el('#telefoon').value.trim() || undefined,
      organisatie: el('#organisatie').value.trim() || undefined,
      doelstelling: el('#doelstelling').value.trim() || undefined,
      website: el('#website').value,
    };
    /* Een LEGE kwalificatie is geen kwalificatie. Zou hier `{}` meegaan, dan
       zou de server een veld opslaan dat niets zegt, en zou de rapportage
       'u heeft niets bevestigd' kunnen gaan onderscheiden van 'u bent niets
       gevraagd'. Dat onderscheid bestaat niet en mag niet ontstaan. */
    if (Object.keys(kwalificatie).length) body.kwalificatie = kwalificatie;
    if (staat.intentie) body.intentie = staat.intentie;
    if (staat.herkomst_url) body.herkomst_url = staat.herkomst_url;
    if (staat.vbo_id) body.vbo_id = staat.vbo_id;
    if (staat.pand_id) body.pand_id = staat.pand_id;
    if (staat.straat) body.straat = staat.straat;
    if (staat.huisnummer) body.huisnummer = staat.huisnummer;
    if (staat.toevoeging) body.toevoeging = staat.toevoeging;
    if (staat.postcode) body.postcode = staat.postcode;
    if (staat.plaats) body.plaats = staat.plaats;
    if (staat.gemeente) body.gemeente = staat.gemeente;
    if (!staat.straat && staat.soort === 'pand') body.straat = staat.vraag;
    /* HET TERREIN GAAT ALLEEN MEE BIJ HET TYPE WAAR HET BIJ HOORT. Het veld is
       dan ook zichtbaar; een naam die bij een ander type nog in de DOM staat,
       hoort niet in de aanvraag. */
    var terrein = (el('#bedrijventerrein').value || '').trim();
    if (terrein && el('#vastgoedtype').value === 'bedrijventerrein') {
      body.bedrijventerrein = terrein;
    }

    /* DE OBJECTLIJST, OM DEZELFDE REDEN ALLEEN BIJ HET TYPE WAAR ZIJ BIJ HOORT.
       `portefeuille_csv` draagt de INHOUD; de route weigert elk padveld hard.
       Zonder lijst gaat er niets mee en levert de reis wat zij nu levert: de
       vastgelegde vraag plus de ondertekende aanleverroute. */
    if (objectlijst && objectlijst.csv && objectlijst.csv.trim()
        && vraagtObjectlijst(el('#vastgoedtype').value)) {
      body.portefeuille_csv = objectlijst.csv;
      if (objectlijst.naam) body.portefeuille_naam = objectlijst.naam;
    }

    /* DE CAMPAGNE. `valideer()` in api/rapport/aanvraag.js accepteert dit veld
       al en `opslag.schoonAanvraag()` bewaart het — maar deze pagina las het
       niet uit de URL en stuurde het dus nooit mee. Gemeten op 5 december
       2026: nul aanvragen met een campagne, terwijl de hele keten erop
       voorbereid was. Wie uit een advertentie of een nieuwsbrief komt met
       `?campagne=…`, verloor zijn herkomst bij het formulier. */
    if (staat.campagne) body.campagne = staat.campagne;

    try {
      var uit = await vraag('/rapport', body);
      if (uit.status === 429) {
        melding('#contact-melding', 'U heeft kort geleden al een rapportage aangevraagd. Probeert u het over een paar minuten nog eens.', 'waarschuwing', 'techniek');
        return;
      }
      if (uit.status === 503 && uit.body) {
        melding('#contact-melding', 'Het is nu erg druk. Probeert u het over enkele minuten opnieuw.', 'waarschuwing', 'bron');
        return;
      }
      if (uit.status === 422) {
        melding('#contact-melding', (uit.body && uit.body.fout) || 'Er ontbreekt iets in uw aanvraag.', 'fout', 'invoer');
        return;
      }
      /* ======================================================================
         413 · HET LICHAAM IS TE GROOT — EN DEZE PAGINA GOOIDE DE REDEN WEG
         ----------------------------------------------------------------------
         DE AFSPRAAK STOND AL IN DEZE PAGINA. Bij het objectlijstveld staat met
         zoveel woorden dat de maat hier NIET wordt gekeurd, omdat *"de
         weigering dáár de maat, de grens én de weg die wél werkt draagt"*. Die
         afspraak was maar half nagekomen: er was geen tak voor 413, dus viel
         het antwoord door naar de laatste regel hieronder.

         GEMETEN IN DE ECHTE REIS, 7 december 2026, Chrome op /aanvraag/ met
         type Corporatiebezit en een geplakte objectlijst van 7.384 bytes: de
         bezoeker kreeg *"Er ging iets mis. Probeert u het nog eens, of belt u
         ons."* — terwijl de server in hetzelfde antwoord letterlijk schreef
         hoe het wél kon: "Vraagt u de rapportage aan zonder lijst en levert u
         hem daarna aan via de ondertekende documentroute die u bij uw aanvraag
         krijgt." Een beheerder met vierhonderd woningen werd zo naar de
         telefoon gestuurd voor iets wat hij zelf in twee stappen kon doen.

         TWEE GEVALLEN, EN BEIDE ZIJN GEMETEN. Welke van de twee het is, zegt
         het antwoord zelf met `veld` — niet deze pagina door te raden.

           MET `veld`   de route zelf weigerde, boven `MAX_OBJECTLIJST_IN_
                        AANVRAAG`. Haar zin noemt de maat, de grens en de
                        andere weg; dan is die zin de beste die wij kunnen
                        tonen en verzinnen wij er geen eigen tekst naast.
                        Gemeten: een lijst van 7.174 bytes.
           ZONDER `veld` de JSON-ontleder weigerde vóór de route, dus is er
                        geen vindplaats en geen reden. Gemeten op twee manieren
                        bereikbaar: een lijst van 7.979 bytes, en — zónder
                        lijst — een doelstelling van 9.000 tekens.

         WAT WIJ IN HET TWEEDE GEVAL ZEGGEN, RUST OP WAT DEZE PAGINA WEET en
         niet op een gok: `body.portefeuille_csv` zit hier in de hand, dus is
         het geen aanname dat er een lijst mee ging. Zonder lijst noemen wij de
         toelichting, het enige veld van dit formulier dat zo groot kan worden
         — de rest is begrensd of een adresveld. Een oorzaak die wij niet
         hebben gemeten, noemen wij niet.
         ==================================================================== */
      if (uit.status === 413) {
        if (uit.body && uit.body.veld && uit.body.fout) {
          melding('#contact-melding', uit.body.fout, 'fout', 'invoer');
          return;
        }
        melding('#contact-melding', body.portefeuille_csv
          ? 'Uw aanvraag is te groot om in één keer te versturen. Haalt u de objectlijst hier '
            + 'weg en vraagt u de rapportage zonder lijst aan; u krijgt bij uw aanvraag een '
            + 'beveiligde link waarmee u de lijst daarna kunt aanleveren.'
          : 'Uw aanvraag is te groot om te versturen. Maakt u uw toelichting korter; het '
            + 'gesprek erover voeren wij liever met u.',
        'fout', 'invoer');
        return;
      }
      /* Een 404, een mislukt transport of een antwoord dat geen JSON is, is
         een storing van ons en geen "er ging iets mis" dat de bezoeker laat
         raden of hij zelf iets verkeerd deed. */
      if (technischeFout('#contact-melding', uit)) return;
      if (!uit.body || !uit.body.ok) {
        melding('#contact-melding', 'Er ging iets mis. Probeert u het nog eens, of belt u ons.', 'fout', 'techniek');
        return;
      }
      staat.rapport_id = uit.body.rapport_id;
      /* Pas NA een bevestigde aanvraag (ok + rapport_id), net als vibe_lead
         op /contact: een HTTP 200 alleen is geen lead. */
      meet('vibe_lead', { lead_type: 'rapportage' });
      toon('klaar');
      volgStatus();
    } catch (err) {
      technisch('#contact-melding', 'Er ging iets mis bij het versturen. Probeert u het nog eens.',
        'fout in de pagina bij het versturen: ' + String((err && err.message) || err));
    } finally {
      bezig(knop, false);
    }
  });

  /* ---------------------------------------------------------- 4 · status */
  var TEKSTEN_PAND = [
    'Uw pand opzoeken in de Basisregistratie…',
    'Het gebouw en het dak ophalen…',
    'Uitzoeken wie uw netbeheerder is…',
    'De rapportage opmaken…',
    'De rapportage afdrukken…',
  ];
  /* VIJF STAPPEN DIE WERKELIJK GEBEUREN BIJ EEN GEBIEDSRAPPORTAGE. Geen pand,
     geen dak: die modules draaien hier niet (FA §15, zie `zetReistaal()`). */
  var TEKSTEN_GEBIED = [
    'De grens van dit gebied ophalen…',
    'De panden en de bedrijvigheid in dit gebied tellen…',
    'De transportcapaciteit en de netbeheerder van dit gebied opzoeken…',
    'De gebiedsrapportage opmaken…',
    'De rapportage afdrukken…',
  ];

  async function volgStatus() {
    if (!staat.rapport_id || !API) return;
    var n = 0;
    var tot = Date.now() + 180000;
    var TEKSTEN = isGebiedsreis() ? TEKSTEN_GEBIED : TEKSTEN_PAND;

    for (;;) {
      el('#status-tekst').textContent = TEKSTEN[Math.min(n, TEKSTEN.length - 1)];
      n += 1;

      var r;
      try {
        r = await fetch(API + '/rapport/' + encodeURIComponent(staat.rapport_id));
      } catch (e) {
        await pauze(1500);
        continue;
      }
      var j = null;
      try { j = await r.json(); } catch (e) { j = null; }

      if (j && j.status === 'GEREED') { toonKlaar(j); return; }
      if (j && j.status === 'ONVOLDOENDE_DATA') { toonLeeg(j); return; }
      if (j && j.status === 'MISLUKT') {
        toonLeeg({ waarom: 'de rapportage kon niet worden opgemaakt' });
        return;
      }
      if (Date.now() > tot) {
        el('#status-tekst').textContent =
          'Dit duurt langer dan verwacht. U krijgt de rapportage per e-mail zodra hij klaar is.';
        return;
      }
      await pauze(1200);
    }
  }

  function pauze(ms) { return new Promise(function (k) { setTimeout(k, ms); }); }

  function toonKlaar(j) {
    el('#status-bezig').classList.add('is-verborgen');
    el('#status-klaar').classList.remove('is-verborgen');
    el('#klaar-titel').textContent = j.titel ? 'Voor ' + j.titel : '';
    var pdfUrl = uitgifteUrl(j.pdf);
    if (pdfUrl) {
      el('#open-pdf').href = pdfUrl;
    } else {
      el('#open-pdf').classList.add('is-verborgen');
    }
    if (j.vervalt) {
      var d = new Date(j.vervalt);
      el('#klaar-vervalt').textContent =
        'De link werkt tot ' + d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })
        + '. U heeft hem ook per e-mail gekregen.';
    }
    /* DE AANLEVERWEG KOMT UIT HET ANTWOORD EN WORDT HIER NIET OPGEBOUWD. Het
       pad is ONDERTEKEND (`?t=&s=`); een pad dat deze pagina zelf in elkaar zet
       zou die handtekening missen en 403 krijgen, en dan zou de bezoeker een
       weigering zien voor zijn eigen rapportage. Staat `documenten` er niet,
       dan is er niets aan te leveren en verschijnt het blok niet. */
    var documentenUrl = uitgifteUrl(j.documenten);
    if (documentenUrl) startUpload(documentenUrl);
    zetVervolgtaal();
    /* DE VERVOLGSTAP KOMT UIT HET ANTWOORD, om dezelfde reden als het
       documentenpad: `vervolg` is ONDERTEKEND. Staat hij er niet, dan is er
       niets aan te leveren en verschijnt het blok niet. */
    var vervolgUrl = uitgifteUrl(j.vervolg);
    if (vervolgUrl) startVervolg(vervolgUrl);

    var kop = el('#status-klaar h1');
    if (kop) { kop.setAttribute('tabindex', '-1'); kop.focus({ preventScroll: true }); }
  }

  /* ========================================================================
     DE VERVOLGSTAP IN WOORDEN — FA §15

     Bij een pandrapportage is de vervolgstap een OPNAME OP LOCATIE. Bij een
     gebiedsrapportage over een bedrijventerrein of een energy hub bestaat die
     opname niet: er is geen dak en geen meterkast, en de vervolgstap is de
     COLLECTIEVE technische analyse. Die vraagt wie er meedoen, wat de
     gezamenlijke piek is en of er een groepstransportovereenkomst ligt.

     DEZE FUNCTIE BELOOFT NIETS OVER DE UITKOMST. Zij noemt de SOORT
     vervolgstap; WELKE gegevens die stap vraagt, komt van de server — zie
     `startVervolg()`. Zou deze pagina die lijst zelf dragen, dan vraagt zij een
     collectief om individuele pandgegevens zodra de server-side set verandert.
     ======================================================================== */
  function zetVervolgtaal() {
    if (!isGebiedsreis()) return;
    var delen = el('#vervolg-delen');
    if (delen) {
      delen.textContent = 'De rapportage is bedoeld om in het gebied te delen — met het '
        + 'parkmanagement, de deelnemende bedrijven of de gemeente.';
    }
    var kop = el('#vervolg-stap-kop');
    if (kop) kop.textContent = 'Een collectieve technische analyse.';
    var stap = el('#vervolg-stap');
    if (stap) {
      stap.textContent = 'Voor een gezamenlijke voorziening is nodig wie er meedoen, wat de '
        + 'gezamenlijke piek is en of er een groepstransportovereenkomst ligt. Die drie bepalen de '
        + 'maat; de aansluiting van een afzonderlijke deelnemer leiden wij niet uit het gebiedsbeeld '
        + 'af.';
    }
  }

  /* ========================================================================
     WAT DE VERVOLGSTAP VRAAGT — VOLLEDIG VAN DE SERVER

     `GET <vervolg>` levert `niveau`, `niveaulabel`, `voortgang` en twee lijsten:
     `nog_nodig` (VEREIST voor het volgende niveau) en `aanvullend`. Elk item
     draagt `label`, `waarom` en `ontsluit`. Deze functie drukt dat af en voegt
     niets toe.

     DRIE REGELS.
     1. ZIJ BLOKKEERT NOOIT. Komt de route niet door — geen netwerk, een oude
        server, een verlopen handtekening — dan blijft het blok verborgen. Een
        leesblok mag een geleverde rapportage niet in de weg staan.
     2. GEEN TWEEDE LIJST IN DEZE PAGINA. Het label en de reden komen van de
        server; de reden dat §15 bestond, is dat twee lijsten uiteenliepen.
     3. ALLEEN DE VEREISTE POSTEN. `aanvullend` is een lange lijst en hoort niet
        op een bevestigingsblad; wie alles wil zien, krijgt dat in het gesprek.
     ======================================================================== */
  async function startVervolg(pad) {
    try {
      var r = await fetch(pad, { headers: { accept: 'application/json' } });
      if (!r.ok) return;
      var j = await r.json();
      if (!j || !j.ok) return;
      var nodig = Array.isArray(j.nog_nodig) ? j.nog_nodig : [];
      if (!nodig.length && !j.niveaulabel) return;

      el('#vervolg-niveau-kop').textContent = 'Wat de vervolgstap nog nodig heeft';
      el('#vervolg-niveau').textContent = j.niveaulabel
        ? 'Met de gegevens die nu bekend zijn, is dit haalbaar: ' + j.niveaulabel + '.'
        : '';
      el('#vervolg-voortgang').textContent = j.voortgang && j.voortgang.tekst
        ? j.voortgang.tekst.charAt(0).toUpperCase() + j.voortgang.tekst.slice(1) + '.'
        : '';

      var ul = el('#vervolg-lijst');
      ul.innerHTML = '';
      nodig.forEach(function (v) {
        var li = document.createElement('li');
        var sterk = document.createElement('strong');
        sterk.textContent = v.label + (v.eenheid ? ' (' + v.eenheid + ')' : '');
        li.appendChild(sterk);
        if (v.waarom) {
          var waarom = document.createElement('span');
          waarom.textContent = ' — ' + v.waarom + '.';
          li.appendChild(waarom);
        }
        ul.appendChild(li);
      });

      el('#vervolg-slot').textContent = nodig.length
        ? 'Deze gegevens hoeft u nu niet aan te leveren. Wij vragen ze in het gesprek, of u stuurt '
          + 'ze mee met het document hieronder.'
        : 'Er is op dit moment niets meer nodig voor de vervolgstap.';
      el('#vervolgblok').classList.remove('is-verborgen');
    } catch (e) {
      /* REGEL 1: een leesblok mag een geleverde rapportage niet in de weg
         staan. Geen melding, geen blok. */
    }
  }

  /* ========================================================================
     DE GEGEVENSUPLOAD — §46 en §64

     De route neemt het bestand als RUW lichaam aan, met de inhoudssoort in
     Content-Type en de naam in X-Bestandsnaam. Geen multipart: zie
     api/rapport/index.js voor de grond. `fetch(pad, {method:'POST',
     body: bestand})` stuurt precies dat, en een File uit een `<input
     type=file>` is een geldig lichaam.

     DE GRENZEN KOMEN VAN DE SERVER. Deze pagina draagt geen tweede lijst met
     toegestane soorten en geen eigen bytegrens: zij zou achter de route aan
     gaan lopen en de bezoeker iets toestaan wat daarna wordt geweigerd.
     ======================================================================== */
  var uploadpad = null;

  function toonUploads(lijst) {
    var ul = el('#upload-lijst');
    ul.innerHTML = '';
    (lijst || []).forEach(function (u) {
      var li = document.createElement('li');
      li.textContent = (u.naam || 'document ' + u.nummer) + ' — ' + u.soort + ', ' + u.bytes + ' bytes';
      li.setAttribute('data-nummer', String(u.nummer));
      ul.appendChild(li);
    });
  }

  async function startUpload(pad) {
    uploadpad = pad;
    el('#uploadblok').classList.remove('is-verborgen');
    try {
      var r = await fetch(pad, { headers: { accept: 'application/json' } });
      var j = await r.json();
      if (!r.ok || !j.ok) {
        technisch('#upload-melding', STORING_ANTWOORD,
          'de documentenroute antwoordde ' + r.status);
        return;
      }
      var g = j.grenzen || {};
      var soorten = Object.keys(g.toegestane_soorten || {});
      el('#upload-grenzen').textContent =
        'Maximaal ' + Math.round((g.max_bytes || 0) / 1048576) + ' MB per document, '
        + 'ten hoogste ' + g.max_aantal + ' documenten. Toegestaan: ' + soorten.join(', ') + '.';
      toonUploads(j.uploads);
    } catch (e) {
      technisch('#upload-melding', STORING_ANTWOORD,
        'de documentenroute was niet te bereiken: ' + String((e && e.message) || e));
    }
  }

  el('#upload-verstuur').addEventListener('click', async function () {
    if (!uploadpad) return;
    var invoer = el('#upload-bestand');
    var bestand = invoer.files && invoer.files[0];
    if (!bestand) {
      melding('#upload-melding', 'Kiest u eerst een document.', 'fout', 'invoer');
      invoer.focus();
      return;
    }
    var knop = el('#upload-verstuur');
    bezig(knop, true, 'Versturen…');
    melding('#upload-melding', '');
    try {
      var r = await fetch(uploadpad, {
        method: 'POST',
        /* DE SOORT KOMT VAN HET BESTAND. Een vaste soort meesturen zou de
           keuring van de route op een verzinsel laten besluiten. Een browser
           die geen soort kent, stuurt een lege waarde en krijgt van de route
           de weigering die daarbij hoort — en niet onze gok. */
        headers: {
          'content-type': bestand.type || 'application/octet-stream',
          'x-bestandsnaam': bestand.name || 'document',
        },
        body: bestand,
      });
      var j = null;
      try { j = await r.json(); } catch (e2) { j = null; }
      if (r.status === 201 && j && j.ok) {
        /* GEEN `aard` BIJ EEN GELUKTE UPLOAD. `data-aard` zegt waarover een
           STORING gaat; een bevestiging is geen storing en hoort er dus geen
           te dragen. Zie de toelichting bij `melding()`. */
        melding('#upload-melding',
          'Ontvangen: ' + (j.upload && j.upload.naam ? j.upload.naam : 'uw document')
          + '. Wij nemen het mee in de doorrekening.', 'gelukt', null);
        invoer.value = '';
        var opnieuw = await fetch(uploadpad, { headers: { accept: 'application/json' } });
        var lijst = await opnieuw.json();
        toonUploads(lijst.uploads);
        return;
      }
      /* DE REDEN VAN DE ROUTE WORDT DOORGEGEVEN en niet vervangen. Zij weet
         waarom een document is geweigerd — te groot, verkeerde soort, te veel
         pogingen — en een eigen tekst zou de bezoeker naar de verkeerde
         oorzaak sturen. */
      if (j && j.waarom) { melding('#upload-melding', j.waarom, 'fout', 'invoer'); return; }
      technisch('#upload-melding', STORING_ANTWOORD,
        'de uploadroute antwoordde ' + r.status + ' zonder reden');
    } catch (e) {
      technisch('#upload-melding', 'Het document kon niet worden verstuurd. Probeert u het nog eens.',
        'fout bij het versturen van een document: ' + String((e && e.message) || e));
    } finally {
      bezig(knop, false);
    }
  });

  function toonLeeg(j) {
    el('#status-bezig').classList.add('is-verborgen');
    el('#status-leeg').classList.remove('is-verborgen');
    el('#leeg-reden').textContent = j.waarom
      ? j.waarom.charAt(0).toUpperCase() + j.waarom.slice(1) + '.'
      : 'Wij hebben te weinig gegevens om iets zinnigs te zeggen.';
    /* OOK HIER, EN HIER HET HARDST. `MAG_AANLEVEREN` in api/rapport/index.js is
       `{GEREED, ONVOLDOENDE_DATA}`: de server biedt het documentenpad juist ook
       aan wanneer er te weinig gegevens waren. Dit is het ene scherm waarop de
       bezoeker iets kán doen aan de uitkomst die hij net kreeg. Zou het blok
       alleen bij een GEREDE rapportage verschijnen, dan is de aanleverweg dicht
       in het geval waarvoor zij bestaat. */
    if (j.documenten) startUpload(j.documenten);
  }

  /* De echte tijd sinds het eerste veld. De leadroute beschouwt een inzending
     onder 1.200 ms als een bot; wij meten dat in plaats van een getal mee te
     sturen. */
  ['focusin', 'keydown'].forEach(function (g) {
    document.addEventListener(g, function eenmalig() {
      staat.begonnen = staat.begonnen || Date.now();
      document.removeEventListener(g, eenmalig);
    }, { once: true });
  });

  /* ----------------------------------- context uit de verwijzende pagina (§25)
     GEMETEN DEFECT: dit blok zette `staat.herkomst`, `staat.voorgesteldType`
     en `staat.voorgesteldeRol`, en NIETS las ze. De verzendcode stuurde
     `staat.herkomst_url` mee, een veld dat nergens werd gevuld. Daardoor kwam
     van 350 pagina's die naar dit formulier wijzen geen enkele herkomst in de
     aanvraag terecht, en werd een voorgesteld vastgoedtype in de URL genegeerd.
     De sleutel 'p' stond wel in de lijst en had geen tak.

     Een voorstel uit een URL mag ALLEEN een optie selecteren die wij zelf
     kennen; anders bepaalt de querystring de inhoud van een keuzelijst. */
  function geldigeWaarde(paren, v) {
    return paren.some(function (x) { return x[0] === v; }) ? v : null;
  }

  try {
    var zp = new URLSearchParams(location.search);
    ['van', 'rapportagetype', 'type', 'rol', 'gebied', 'bedrijventerrein', 'campagne', 'adres'].forEach(function (k) {
      var v = zp.get(k);
      if (!v) return;
      if (k === 'van') {
        /* `van` draagt de ROUTENAAM van de verwijzende pagina, zonder schuine
           streep: `netcongestie`, `regios/drenthe`. De API eist voor
           `herkomst_url` een PAD en weigert alles wat niet met / begint —
           stil, want een onbekend veld wordt daar verwijderd en niet gemeld.

           GEMETEN: de lead van een paginareis vanaf /netcongestie droeg geen
           enkele herkomst, terwijl de knop hem netjes meegaf. De hele
           attributieketen hing op één ontbrekend teken. */
        var pad = v.slice(0, 200);
        staat.herkomst_url = pad.charAt(0) === '/' ? pad : '/' + pad;
      }
      /* DE ZOEKINTENTIE KOMT UIT `rapportagetype` EN NIET UIT `intentie`.

         GEMETEN over de 423 links die de conversiecomponent uitgeeft: NUL
         dragen een `intentie=` die de rapportagemotor kent — dat veld bevat
         de zoekintentie van de PAGINA als vrije tekst ("energieadvies en
         energiescan voor bedrijven"). `rapportagetype=` draagt wél een
         sleutel uit INTENTIES, en dat is bij 65 van de 423 links het geval.

         Las deze pagina `intentie`, dan deed de hele intentielaag voor een
         echte bezoeker niets — precies het gebrek dat deze ronde moest
         oplossen. De overige 358 dragen gebiedsrapportage,
         vastgoedenergieanalyse of subsidieverkenning; die staan met opzet
         niet in INTENTIES omdat zij geen smalle vraag hebben, en dan is
         'geen intentie' het juiste antwoord. */
      if (k === 'rapportagetype') staat.intentie = v.slice(0, 60);
      if (k === 'type') {
        staat.voorgesteldType = geldigeWaarde(TYPEN_PAND.concat(TYPEN_GEBIED), v.slice(0, 40));
        /* EEN GEBIEDSTYPE KIEST OOK DE GEBIEDSROUTE, en dat ontbrak.

           GEMETEN met de twaalf paginareizen. Vanaf /regios/drenthe draagt de
           knop `type=gebied` — de pagina belooft een gebiedsrapportage. Maar
           `gebied=<naam>` reist daar NIET mee, en terecht: dat veld is een
           alias voor het aanvraagveld `gemeente`, en Drenthe is een provincie
           en geen gemeente. Zonder gebiedsnaam bleef de reis op de pandroute
           staan, vroeg zij een straatadres, en stond het formulier na de
           adresbevestiging op `bedrijfspand`.

           Gevolg: de pagina belooft een gebiedsrapportage en de reis levert
           een pandrapportage. Zes van de vierentwintig reizen vielen hierop —
           /regios/drenthe (provincie), /sectoren/bedrijventerreinen en
           /toepassingen/meerdere-locaties (beide geografieniveau `land`).

           Het TYPE is genoeg om de route te kiezen; de naam is alleen nodig om
           hem voor te vullen. Dus: bij een gebiedstype de gebiedsroute, en de
           bezoeker typt zelf welke gemeente. Dat is één veld in plaats van een
           volledig adres, en het is wat de pagina beloofde. */
        if (staat.voorgesteldType
            && TYPEN_GEBIED.some(function (x) { return x[0] === staat.voorgesteldType; })) {
          staat.soort = 'gebied';
        }
      }
      if (k === 'rol') staat.voorgesteldeRol = geldigeWaarde(ROLLEN, v.slice(0, 40));
      if (k === 'gebied') { staat.soort = 'gebied'; el('#gemeente').value = v.slice(0, 80); }
      /* DE TERREINNAAM UIT DE LANDINGSPAGINA, en de parameter heet zoals het
         AANVRAAGVELD heet. `bedrijventerrein` staat in AANVRAAGVELDEN
         (scripts/rapport/contracten.mjs), dus is hier niets te vertalen en komt
         er geen tweede spelling bij — zie `PARAMETERALIASSEN` in
         scripts/seo/conversie.mjs, waar een alias uitsluitend bestaat voor de
         drie parameters die ANDERS heten dan hun veld.

         120 EN NIET 80, want dat is de `maxlength` van het invoerveld in
         aanvraag/index.html. Een grens die strakker staat dan het veld eronder,
         kapt een terreinnaam af die de bezoeker zelf wél had mogen intypen.

         DIT ZET DE ROUTE NIET. Een terreinnaam zonder `type=bedrijventerrein`
         is geen keuze van een rapportagetype; `toonTerreinveld()` toont het
         veld pas bij dat GEKOZEN type en maakt het leeg zodra het verdwijnt.
         Zou deze tak `staat.soort` zetten, dan zou een losse parameter de reis
         naar de gebiedsroute duwen zonder dat enige pagina dat belooft. */
      if (k === 'bedrijventerrein') staat.voorgesteldTerrein = v.slice(0, 120);
      /* HET ADRES UIT DE ADRESCHECK OP DE HOMEPAGE (conversie 2026-12-14).
         De bezoeker heeft het adres daar al getypt; hier nog eens vragen kost
         een stap voor niets. Alleen bij de pandroute: wie met een gebiedstype
         binnenkomt, krijgt geen straatadres opgedrongen. Het veld wordt alleen
         VOORGEVULD — de zoekopdracht hieronder start pas na de API-controle. */
      if (k === 'adres' && staat.soort !== 'gebied') {
        el('#adres').value = v.slice(0, 160);
        staat.adresUitUrl = true;
      }
      /* DE CAMPAGNE WORDT HIER GEKEURD EN NIET ALLEEN DOORGEGEVEN. `valideer()`
         laat uitsluitend `[\w.-]{1,80}` door en verwijdert de rest STIL — en
         een veld dat stil wordt verwijderd, is een attributie die je kwijt bent
         zonder dat iemand het ziet. Dezelfde vorm hier betekent: wat deze
         pagina meestuurt, komt ook aan. Een UTM-waarde met een spatie of een
         plus hoort dus hier al af te vallen en niet pas daar. */
      if (k === 'campagne') {
        var c = v.slice(0, 80);
        if (/^[\w.-]{1,80}$/.test(c)) staat.campagne = c;
      }
    });
    if (staat.soort === 'gebied') {
      var g = els('.aa-kaart').filter(function (x) { return x.dataset.soort === 'gebied'; })[0];
      if (g) g.click();
    }
  } catch (e) { /* een kapotte querystring mag de pagina niet breken */ }

  /* DE REISTAAL ÉÉN KEER BIJ HET STARTEN, en niet alleen bij een klik. Wie met
     `type=gebied` binnenkomt (352 pagina's doen dat, plus
     /sectoren/bedrijventerreinen met `type=bedrijventerrein`) klikt de
     gebiedskaart niet zelf aan: `g.click()` hierboven doet dat, en die weg
     loopt wel langs `zetReistaal()`. Maar een bezoeker die rechtstreeks op
     /aanvraag begint, hoort de pandtaal te zien — en dat is wat deze aanroep
     vastzet in plaats van aan de HTML overlaat. */
  zetReistaal();

  toon('locatie');

  /* ==========================================================================
     VALIDATIE BIJ INITIALISATIE (§11)
     --------------------------------------------------------------------------
     De pagina controleert bij het starten of zij weet waar de API staat, en
     zegt het meteen als dat niet zo is. Dat is het verschil met de oude
     situatie: daar begon de reis gewoon, deed een verzoek naar een adres dat
     niet bestaat, en vertelde de bezoeker daarna dat zijn adres niet bestond.

     DRIE DINGEN GEBEUREN HIER, EN GEEN VAN DRIE RAAKT HET ADRES:
       1. één regel naar de console, met de hostnaam en de reden — zodat wie
          de pagina inspecteert niet hoeft te raden;
       2. een technische melding in beeld, met een telefoonnummer;
       3. de zoekknop en de velden gaan dicht. De grendel zit óók in
          `zoekLocatie()` en in het verzendformulier, want Enter in het
          adresveld omzeilt een uitgezette knop.
     ========================================================================== */
  if (!API) {
    console.error('[aanvraag] geen API-configuratie voor host "' + CONFIG.host + '": '
      + CONFIG.reden + ' (soort: ' + CONFIG.soort + '). Zie het blok '
      + CONFIGURATIE_ID + ' in aanvraag/index.html.');
    technisch('#locatie-melding', STORING_CONFIGURATIE, null);
    ['#zoek', '#adres', '#gemeente'].forEach(function (s) {
      var d = el(s);
      if (d) d.disabled = true;
    });
  } else if (staat.adresUitUrl && staat.soort !== 'gebied') {
    /* Het adres kwam uit de adrescheck: meteen zoeken, zodat de bezoeker op
       "Welk adres bedoelt u?" landt in plaats van op een tweede adresveld. */
    meet('vibe_adrescheck_start');
    zoekLocatie();
  }
}());
