/* ============================================================================
   VIBE ENERGY — de eigen boekingsmodule voor een online gesprek
   ----------------------------------------------------------------------------
   Vervangt de externe planner. De agenda die hier getoond wordt komt uit de
   Google-agenda van de adviseur zelf (via /freeBusy in het Vibe-platform), en
   een boeking zet daar een echt event in met een Google Meet-link die Google
   aanmaakt. Deze module praat met één publieke ingang:

     GET  <eindpunt>?site=vibe   -> de vrije momenten, gegroepeerd per dag
     POST <eindpunt>             -> boekt één moment en levert de bevestiging

   ══ VIER REGELS DIE HIER NIET TE ONDERHANDELEN ZIJN ════════════════════════

   1 · HTTP 200 IS GEEN SUCCES.
       Dezelfde regel als op het leadformulier: alleen `ok === true` MET een
       afspraakId geldt als geboekt. Een bevestiging voor een afspraak die
       nergens staat is het verlies dat deze module moet uitsluiten.

   2 · EEN DODE KNOP BESTAAT NIET.
       Valt de agenda weg — eindpunt onbereikbaar, geen enkel vrij moment, geen
       JavaScript — dan verschijnt de terugval met telefoon, mail en het
       vragenformulier dat op deze pagina al staat. De knop die enkel zijn eigen
       label verandert (zoals op een andere site van dit huis) is precies wat
       hier niet mag gebeuren.

   3 · DE TIJD KOMT UIT DE SERVER, DE OPMAAK UIT DE BROWSER.
       De server stuurt absolute momenten (ISO met zone) plus de tijdzone van de
       agenda. De browser maakt daar met Intl een label van IN DIE ZONE. Zou de
       browser zelf een zone kiezen, dan ziet een bezoeker in Spanje 10:00 waar
       de adviseur 09:00 bedoelt.

   4 · EEN GEKOZEN MOMENT IS EEN WENS.
       Tussen het laden van de lijst en de klik kan het moment bezet raken. Het
       platform rekent daarom bij het boeken opnieuw; antwoordt het met 409,
       dan halen we de lijst opnieuw op en zegt het scherm dat eerlijk.
   ========================================================================== */
(function () {
  'use strict';

  /* ══ TWEE PLEKKEN, ÉÉN PLANNER ═══════════════════════════════════════════
     De planner staat op /contact in de houder [data-boeking], en hij staat in
     de pop-up die vibe/chrome.js opent wanneer een bezoeker op een andere
     pagina op "Plan een gesprek" klikt. Beide lopen door `maakPlanner()`
     hieronder: dezelfde vier regels, dezelfde terugval, hetzelfde eindpunt.

     Wat per plek verschilt, gaat mee in `opties`:
       · formulierHier  staat het vragenformulier op dezelfde pagina? Op
                        /contact wel; in de pop-up niet, en dan wijst de
                        terugval ernaar met een link in plaats van "hieronder".
       · herkomstUrl    de bestemming van de knop waarop geklikt is. Die draagt
                        de herkomst (utm_content = de bronpagina). Op /contact
                        is dat de adresbalk zelf; in de pop-up is het de href
                        van de knop, zodat het platform dezelfde paginaUrl
                        krijgt als wanneer de bezoeker naar /contact was gegaan.

     Er staat nooit meer dan één planner tegelijk in een document: chrome.js
     opent op /contact geen pop-up maar scrolt naar de planner die er al staat.
     Daarom mogen de id's (bk-naam, bk-status …) blijven zoals ze waren. */
  var EINDPUNT = (window.VIBE_BOEKING && window.VIBE_BOEKING.endpoint)
    || 'https://dashboard.vibeenergy.nl/api/public/site/afspraak';
  var MERK = (window.VIBE_BOEKING && window.VIBE_BOEKING.site) || 'vibe';
  var GEOPEND = Date.now();

  var TEL = '+31 85 060 0489';
  var TELHREF = '+31850600489';
  var MAIL = 'info@vibeenergy.nl';

  function maakPlanner(houder, opties) {
    opties = opties || {};
    var formulierHier = opties.formulierHier !== false;

    /* De stand van het scherm. `dagen` komt van de server; `dag` en `moment` zijn
       wat de bezoeker heeft aangewezen. */
    var stand = { dagen: [], tijdzone: 'Europe/Amsterdam', duur: 30, dag: null, moment: null,
      bezig: false,
      /* Kon de server de agenda uitlezen?
         De server biedt sinds 3-12-2026 GEEN momenten meer aan uit een agenda
         waarvan hij de externe stand niet kent: wat hier als vrij op het scherm
         staat, is vrij. Dit veld is daarom geen voorbehoud meer bij een gevulde
         lijst, maar het onderscheid bij een LEGE lijst — tussen "de agenda zit vol"
         en "wij kunnen de agenda nu niet uitlezen". Die twee vragen een andere
         zin, want alleen het tweede is onze kant van het probleem.
         Default true: een oudere server die het veld niet stuurt zegt daarmee
         niets over leesbaarheid, en dan blijft de oude zin de juiste. */
      agendaLeesbaar: true };

    /* ---------------------------------------------------------------- helpers */

    function el(tag, klasse, tekst) {
      var n = document.createElement(tag);
      if (klasse) n.className = klasse;
      if (tekst != null) n.textContent = tekst;
      return n;
    }

    function leeg(n) { while (n.firstChild) n.removeChild(n.firstChild); }

    /* Een label in de zone van de AGENDA, niet die van de bezoeker. Faalt Intl of
       kent de browser de zone niet, dan liever de ruwe tijd dan een lege knop. */
    function tijdLabel(iso) {
      try {
        return new Intl.DateTimeFormat('nl-NL', {
          hour: '2-digit', minute: '2-digit', timeZone: stand.tijdzone,
        }).format(new Date(iso));
      } catch (e) {
        return String(iso).slice(11, 16);
      }
    }

    function dagLabel(datum, lang) {
      try {
        /* Middag-UTC, zodat het kalenderdeel in elke Europese zone dezelfde dag
           blijft; met 00:00Z zou Amsterdam een dag terug kunnen vallen. */
        return new Intl.DateTimeFormat('nl-NL', lang
          ? { weekday: 'long', day: 'numeric', month: 'long', timeZone: stand.tijdzone }
          : { weekday: 'short', day: 'numeric', month: 'short', timeZone: stand.tijdzone })
          .format(new Date(datum + 'T12:00:00Z'));
      } catch (e) {
        return datum;
      }
    }

    function melding(tekst, soort) {
      var n = document.getElementById('bk-status');
      if (!n) return;
      n.textContent = tekst || '';
      n.className = 'bk-status' + (soort ? ' bk-status--' + soort : '');
    }

    /* ------------------------------------------------------------- terugval  */

    /* Geen agenda? Dan de wegen die wél werken, met de reden erbij. Nooit een
       knop die doet alsof er een agenda is. */
    function terugval(reden) {
      leeg(houder);
      var kaart = el('div', 'bk-terugval');
      kaart.appendChild(el('h3', 've-h4', 'Even persoonlijk plannen'));
      kaart.appendChild(el('p', 've-body', reden));

      var rij = el('p', 've-body bk-terugval__wegen');
      var a = el('a', 've-link', TEL);
      a.href = 'tel:' + TELHREF;
      rij.appendChild(a);
      rij.appendChild(document.createTextNode(' · '));
      var m = el('a', 've-link', MAIL);
      m.href = 'mailto:' + MAIL;
      rij.appendChild(m);
      kaart.appendChild(rij);

      if (formulierHier) {
        kaart.appendChild(el('p', 've-small',
          'Werkdagen van 08:30 tot 17:30. Of stuur het formulier hieronder; wij '
          + 'reageren binnen één werkdag met een voorstel voor een moment.'));
      } else {
        /* In de pop-up staat er geen formulier "hieronder". Dan de link ernaar,
           anders verwijst de terugval naar iets wat de bezoeker niet ziet. */
        var r = el('p', 've-small');
        r.appendChild(document.createTextNode('Werkdagen van 08:30 tot 17:30. Of stuur het '));
        var f = el('a', 've-link', 'vragenformulier');
        f.href = '/contact#ct-formulier';
        r.appendChild(f);
        r.appendChild(document.createTextNode('; wij reageren binnen één werkdag met een '
          + 'voorstel voor een moment.'));
        kaart.appendChild(r);
      }
      houder.appendChild(kaart);
    }

    /* ------------------------------------------------------------ momenten  */

    /* Wachten op de agenda. In de pop-up een kalendervormig skelet, zodat de
       bezoeker meteen ziet wat er komt in plaats van één regel tekst; de
       tekst blijft erbij voor schermlezers. */
    function laadScherm() {
      leeg(houder);
      var t = el('p', 've-body bk-laden', 'De agenda wordt opgehaald…');
      t.setAttribute('role', 'status');
      houder.appendChild(t);
      if (opties.weergave !== 'kalender') return;
      var sk = el('div', 'bk-skelet');
      sk.setAttribute('aria-hidden', 'true');
      var raster = el('div', 'bk-skelet__raster');
      for (var i = 0; i < 35; i++) raster.appendChild(el('span'));
      sk.appendChild(raster);
      var tijden = el('div', 'bk-skelet__tijden');
      for (var k = 0; k < 4; k++) tijden.appendChild(el('span'));
      sk.appendChild(tijden);
      houder.appendChild(sk);
    }

    /* `vers` dwingt een nieuwe opvraging af: na een 409 en bij een nieuwe
       opening na een bevestiging. Anders mag een voorgeladen lijst van minder
       dan een minuut oud worden gebruikt — zie haalLijst() onderaan. */
    function haalMomenten(vers) {
      var wacht = haalLijst(vers === true);
      laadScherm();

      return wacht
        .then(function (res) {
          if (!res.r.ok || !res.j || res.j.ok !== true || !Array.isArray(res.j.dagen)) {
            throw new Error('agenda niet beschikbaar');
          }
          stand.dagen = res.j.dagen.filter(function (d) { return d && d.momenten && d.momenten.length; });
          stand.tijdzone = res.j.tijdzone || stand.tijdzone;
          stand.duur = res.j.duurMinuten || stand.duur;
          stand.dag = stand.dagen.length ? stand.dagen[0].datum : null;
          stand.maand = stand.dag ? stand.dag.slice(0, 7) : null;
          stand.moment = null;
          /* `agendaLeesbaar` is het nieuwe veld; `betrouwbaar` stuurt de server er
             nog naast mee en betekent hetzelfde. Beide lezen, zodat deze pagina
             het goede doet tegen een server van vóór én na die wijziging. */
          stand.agendaLeesbaar = res.j.agendaLeesbaar !== false && res.j.betrouwbaar !== false;

          if (!stand.dagen.length) {
            terugval(stand.agendaLeesbaar
              ? 'Er staan de komende dagen geen vrije momenten in de agenda.'
              : 'Wij kunnen de agenda op dit moment niet uitlezen. We bieden liever '
                + 'geen moment aan dan een moment dat we niet kunnen vasthouden.');
            return;
          }
          toon();
        })
        .catch(function () {
          terugval('De agenda is op dit moment niet op te halen.');
        });
    }

    /* ----------------------------------------------------------------- scherm */

    function toon() {
      if (opties.weergave === 'kalender') return toonKalender();
      leeg(houder);

      var intro = el('p', 've-body bk-intro');
      intro.textContent = 'Kies een moment. Het gesprek duurt ' + stand.duur
        + ' minuten en gaat via Google Meet; u krijgt de link in de bevestiging.';
      houder.appendChild(intro);

      /* HIER STOND EEN VOORBEHOUD, EN DAT IS WEG — 3 DECEMBER 2026
         ----------------------------------------------------------------------
         De zin luidde: "We kunnen de agenda nu niet volledig uitlezen. Uw keuze
         komt bij ons binnen en we bevestigen hem per e-mail." Hij stond onder de
         momenten zodra de server `betrouwbaar: false` meldde.

         Een voorbehoud bij een knop die "11:00 — vrij" zegt, lost het probleem
         niet op: de bezoeker kiest alsnog een tijdstip dat in werkelijkheid bezet
         kan zijn, en merkt dat pas als er niemand in de vergadering zit. De
         server biedt die momenten daarom niet meer aan. Wat een bezoeker hier
         ziet, is vrij; kan de agenda niet worden gelezen, dan komt hij in
         `terugval()` terecht met telefoon, e-mail en het formulier.

         Eén belofte minder in de uitleg, en één belofte meer die waar is. */

      /* --- de dagen --- */
      var dagen = el('div', 'bk-dagen');
      dagen.setAttribute('role', 'group');
      dagen.setAttribute('aria-label', 'Kies een dag');
      stand.dagen.forEach(function (d) {
        var b = el('button', 'bk-dag', dagLabel(d.datum, false));
        b.type = 'button';
        b.setAttribute('aria-pressed', d.datum === stand.dag ? 'true' : 'false');
        if (d.datum === stand.dag) b.className += ' bk-dag--aan';
        b.appendChild(el('span', 'bk-dag__n', d.momenten.length + ' vrij'));
        b.addEventListener('click', function () {
          stand.dag = d.datum;
          stand.moment = null;
          toon();
        });
        dagen.appendChild(b);
      });
      houder.appendChild(dagen);

      /* --- de momenten van de gekozen dag --- */
      var dag = stand.dagen.filter(function (d) { return d.datum === stand.dag; })[0];
      var sloten = el('div', 'bk-sloten');
      sloten.setAttribute('role', 'group');
      sloten.setAttribute('aria-label', 'Kies een tijd op ' + dagLabel(stand.dag, true));
      (dag ? dag.momenten : []).forEach(function (m) {
        var b = el('button', 'bk-slot', tijdLabel(m.start));
        b.type = 'button';
        var gekozen = stand.moment && stand.moment.start === m.start;
        b.setAttribute('aria-pressed', gekozen ? 'true' : 'false');
        if (gekozen) b.className += ' bk-slot--aan';
        b.addEventListener('click', function () {
          stand.moment = m;
          toon();
          var naam = document.getElementById('bk-naam');
          if (naam) naam.focus();
        });
        sloten.appendChild(b);
      });
      houder.appendChild(sloten);

      if (stand.moment) houder.appendChild(formulier());

      var status = el('p', 'bk-status', '');
      status.id = 'bk-status';
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      houder.appendChild(status);
    }

    /* ------------------------------------------------------------- kalender
       DE WEERGAVE VAN DE POP-UP, ZOALS EEN BEZOEKER HET VAN EEN PLANNER KENT.
       Stap 1: een maandkalender waarin alleen de dagen met een vrij moment
       aanklikbaar zijn, met de tijden van de gekozen dag ernaast. Stap 2: na
       de klik op een tijd alleen nog het gekozen moment en het formulier, met
       een weg terug. Dezelfde stand, hetzelfde formulier en dezelfde regels
       als de lijstweergave op /contact; alleen de opmaak verschilt. */

    var WEEKDAGEN = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'];

    function maandLabel(maand) {
      try {
        return new Intl.DateTimeFormat('nl-NL', { month: 'long', year: 'numeric', timeZone: 'UTC' })
          .format(new Date(maand + '-15T12:00:00Z'));
      } catch (e) {
        return maand;
      }
    }

    function verschuifMaand(maand, n) {
      var j = +maand.slice(0, 4), m = +maand.slice(5, 7) - 1 + n;
      var d = new Date(Date.UTC(j, m, 1));
      return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2);
    }

    function toonKalender() {
      leeg(houder);
      if (stand.moment) return toonFormulierStap();

      var vrij = {};
      stand.dagen.forEach(function (d) { vrij[d.datum] = d; });
      var eerste = stand.dagen[0].datum.slice(0, 7);
      var laatste = stand.dagen[stand.dagen.length - 1].datum.slice(0, 7);
      var maand = stand.maand || eerste;

      var intro = el('p', 've-body bk-intro');
      intro.textContent = 'Kies een dag en een tijd. Het gesprek duurt ' + stand.duur
        + ' minuten en gaat via Google Meet.';
      houder.appendChild(intro);

      var kal = el('div', 'bk-kal');

      /* --- links: de maand --- */
      var links = el('div', 'bk-kal__maandvak');
      var kop = el('div', 'bk-kal__kop');
      function navKnop(richting, label, mag) {
        var b = el('button', 'bk-kal__nav', richting < 0 ? '‹' : '›');
        b.type = 'button';
        b.setAttribute('aria-label', label);
        b.disabled = !mag;
        b.addEventListener('click', function () {
          stand.maand = verschuifMaand(maand, richting);
          toonKalender();
        });
        return b;
      }
      kop.appendChild(navKnop(-1, 'Vorige maand', maand > eerste));
      var titel = el('p', 'bk-kal__maand', maandLabel(maand));
      titel.setAttribute('aria-live', 'polite');
      kop.appendChild(titel);
      kop.appendChild(navKnop(1, 'Volgende maand', maand < laatste));
      links.appendChild(kop);

      var raster = el('div', 'bk-kal__raster');
      raster.setAttribute('role', 'group');
      raster.setAttribute('aria-label', 'Kies een dag in ' + maandLabel(maand));
      WEEKDAGEN.forEach(function (w) {
        var k = el('span', 'bk-kal__wd', w);
        k.setAttribute('aria-hidden', 'true');
        raster.appendChild(k);
      });
      var j = +maand.slice(0, 4), m = +maand.slice(5, 7) - 1;
      var start = (new Date(Date.UTC(j, m, 1)).getUTCDay() + 6) % 7;
      var aantal = new Date(Date.UTC(j, m + 1, 0)).getUTCDate();
      for (var i = 0; i < start; i++) raster.appendChild(el('span', 'bk-kal__leeg'));
      for (var n = 1; n <= aantal; n++) {
        var datum = maand + '-' + ('0' + n).slice(-2);
        var b = el('button', 'bk-kal__dag', String(n));
        b.type = 'button';
        var d = vrij[datum];
        if (!d) {
          b.disabled = true;
          b.setAttribute('aria-label', dagLabel(datum, true) + ', geen vrije tijden');
        } else {
          b.className += ' bk-kal__dag--vrij';
          b.setAttribute('aria-label', dagLabel(datum, true) + ', ' + d.momenten.length + ' vrij');
          var aan = datum === stand.dag;
          b.setAttribute('aria-pressed', aan ? 'true' : 'false');
          if (aan) b.className += ' bk-kal__dag--aan';
          (function (datum) {
            b.addEventListener('click', function () {
              stand.dag = datum;
              toonKalender();
              var t = houder.querySelector('.bk-tijden .bk-slot');
              if (t) t.focus();
            });
          })(datum);
        }
        raster.appendChild(b);
      }
      links.appendChild(raster);
      kal.appendChild(links);

      /* --- rechts: de tijden van de gekozen dag --- */
      var rechts = el('div', 'bk-kal__tijdvak');
      var dag = vrij[stand.dag];
      rechts.appendChild(el('p', 'bk-kal__daglabel',
        dag ? dagLabel(stand.dag, true) : 'Kies een dag'));
      var tijden = el('div', 'bk-tijden');
      tijden.setAttribute('role', 'group');
      if (dag) tijden.setAttribute('aria-label', 'Kies een tijd op ' + dagLabel(stand.dag, true));
      (dag ? dag.momenten : []).forEach(function (mo) {
        var t = el('button', 'bk-slot', tijdLabel(mo.start));
        t.type = 'button';
        t.addEventListener('click', function () {
          stand.moment = mo;
          toonKalender();
          var naam = document.getElementById('bk-naam');
          if (naam) naam.focus();
        });
        tijden.appendChild(t);
      });
      rechts.appendChild(tijden);
      kal.appendChild(rechts);
      houder.appendChild(kal);

      houder.appendChild(statusRegel());
    }

    function toonFormulierStap() {
      var terug = el('button', 'bk-terug', '‹ Ander moment kiezen');
      terug.type = 'button';
      terug.addEventListener('click', function () {
        stand.moment = null;
        toonKalender();
      });
      houder.appendChild(terug);
      houder.appendChild(formulier());
      houder.appendChild(statusRegel());
    }

    function statusRegel() {
      var status = el('p', 'bk-status', '');
      status.id = 'bk-status';
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      return status;
    }

    /* --------------------------------------------------------------- formulier */

    function veld(id, label, type, verplicht, autocomplete) {
      var wrap = el('div', 've-veld');
      var l = el('label', null, label + (verplicht ? ' *' : ''));
      l.htmlFor = id;
      var i = el('input');
      i.id = id;
      i.type = type;
      if (verplicht) i.required = true;
      if (autocomplete) i.autocomplete = autocomplete;
      wrap.appendChild(l);
      wrap.appendChild(i);
      return wrap;
    }

    function formulier() {
      var sectie = el('div', 'bk-formulier');

      var kop = el('p', 've-body bk-gekozen');
      kop.textContent = 'Gekozen: ' + dagLabel(stand.dag, true) + ' om '
        + tijdLabel(stand.moment.start) + ' (' + stand.tijdzone + ').';
      sectie.appendChild(kop);

      var f = el('form', 've-stack ve-stack--lg');
      f.id = 'bk-formulier';
      f.noValidate = true;

      var rij1 = el('div', 've-cols ve-cols--2');
      rij1.appendChild(veld('bk-naam', 'Naam', 'text', true, 'name'));
      rij1.appendChild(veld('bk-bedrijf', 'Bedrijf of organisatie', 'text', false, 'organization'));
      f.appendChild(rij1);

      var rij2 = el('div', 've-cols ve-cols--2');
      rij2.appendChild(veld('bk-email', 'E-mailadres', 'email', true, 'email'));
      rij2.appendChild(veld('bk-tel', 'Telefoonnummer', 'tel', false, 'tel'));
      f.appendChild(rij2);

      var vraag = el('div', 've-veld');
      var vl = el('label', null, 'Waar gaat het over?');
      vl.htmlFor = 'bk-vraag';
      var ta = el('textarea');
      ta.id = 'bk-vraag';
      ta.placeholder = 'Bijvoorbeeld: wij willen laadpunten bijplaatsen maar onze aansluiting zit vol.';
      vraag.appendChild(vl);
      vraag.appendChild(ta);
      f.appendChild(vraag);

      /* honeypot — het platform behandelt een gevuld veld als bot en antwoordt
         exact als bij succes, zonder iets weg te schrijven */
      var honing = el('div', 'bk-honing');
      honing.setAttribute('aria-hidden', 'true');
      var hl = el('label', null, 'Laat dit veld leeg');
      hl.htmlFor = 'bk-company';
      var hi = el('input');
      hi.id = 'bk-company';
      hi.type = 'text';
      hi.tabIndex = -1;
      hi.autocomplete = 'off';
      honing.appendChild(hl);
      honing.appendChild(hi);
      f.appendChild(honing);

      var knopRij = el('div');
      var knop = el('button', 've-btn ve-btn--primair ve-btn--lg', 'Zet het gesprek in de agenda');
      knop.type = 'submit';
      knop.id = 'bk-verstuur';
      knopRij.appendChild(knop);

      /* De privacyregel hoort BIJ het formulier te staan en niet alleen in een
         beleidspagina: de bezoeker staat hier zijn naam, e-mailadres en vraag af,
         en die gaan in een agenda-item en in een Google Meet-uitnodiging. Zelfde
         vorm als onder het vragenformulier twintig regels verderop — inclusief de
         link, die daar ook staat. */
      var regel = el('p', 've-small bk-privacy');
      regel.appendChild(document.createTextNode(
        'Wij gebruiken uw gegevens alleen voor dit gesprek. Voor de uitnodiging '
        + 'en de Meet-link gebruiken wij Google Agenda. Zie de '));
      var pl = el('a', 've-link', 'privacyverklaring');
      pl.href = '/privacy';
      regel.appendChild(pl);
      regel.appendChild(document.createTextNode('.'));
      knopRij.appendChild(regel);
      f.appendChild(knopRij);

      f.addEventListener('submit', verstuur);
      sectie.appendChild(f);
      return sectie;
    }

    /* ---------------------------------------------------------------- boeken  */

    /* De URL die de herkomst draagt. Alleen een absolute URL op deze origin telt;
       al het andere valt terug op de adresbalk, zoals vóór de pop-up. */
    function herkomstUrl() {
      if (!opties.herkomstUrl) return location.href;
      try {
        var u = new URL(opties.herkomstUrl, location.href);
        return u.origin === location.origin ? u.href : location.href;
      } catch (e) {
        return location.href;
      }
    }

    function verstuur(e) {
      e.preventDefault();
      if (stand.bezig) return;

      var form = e.target;
      if (!form.reportValidity()) return;

      var knop = document.getElementById('bk-verstuur');
      var oorspronkelijk = knop ? knop.innerHTML : '';
      stand.bezig = true;
      if (knop) { knop.disabled = true; knop.textContent = 'Bezig met vastzetten…'; }
      melding('', '');

      var body = {
        site: MERK,
        start: stand.moment.start,
        naam: (document.getElementById('bk-naam') || {}).value || '',
        bedrijf: (document.getElementById('bk-bedrijf') || {}).value || '',
        email: (document.getElementById('bk-email') || {}).value || '',
        telefoon: (document.getElementById('bk-tel') || {}).value || '',
        vraag: (document.getElementById('bk-vraag') || {}).value || '',
        paginaUrl: herkomstUrl(),
        referrer: document.referrer || '',
        /* De herkomst, uit vibe/attributie.js. Die bag respecteert de
           cookiekeuze: zonder marketingtoestemming draagt hij alleen de pagina en
           de verwijzer. Ontbreekt het script, dan gaat er niets mee — het
           platform maakt dan simpelweg geen herkomstrij aan. */
        attributie: window.VIBE_ATTRIBUTIE ? window.VIBE_ATTRIBUTIE() : undefined,
        landingPage: herkomstUrl(),
        metadata: {
          form_id: 'boeking',
          elapsed_ms: Date.now() - GEOPEND,
          company: (document.getElementById('bk-company') || {}).value || '',
        },
      };

      fetch(EINDPUNT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
      })
        .then(function (r) {
          return r.json().catch(function () { return null; }).then(function (j) { return { r: r, j: j }; });
        })
        .then(function (res) {
          /* Het moment is net weggegaan. Geen foutmelding maar een nieuwe lijst:
             de bezoeker kan meteen opnieuw kiezen. */
          if (res.r.status === 409) {
            return haalMomenten(true).then(function () {
              melding('Dat moment is net bezet geraakt. Kies een ander tijdstip.', 'fout');
            });
          }
          if (res.r.status === 422 && res.j && res.j.fouten) {
            melding('Controleer de velden: ' + res.j.fouten.join(' '), 'fout');
            return;
          }
          if (!res.r.ok || !res.j || res.j.ok !== true || !res.j.afspraakId) {
            throw new Error('niet bevestigd');
          }
          bevestig(res.j);
        })
        .catch(function () {
          melding('Het vastzetten is niet gelukt. Bel ' + TEL + ' of mail ' + MAIL
            + ' — dan zetten wij het moment voor u vast.', 'fout');
        })
        .finally(function () {
          stand.bezig = false;
          if (knop) { knop.disabled = false; knop.innerHTML = oorspronkelijk; }
        });
    }

    /* ------------------------------------------------------------ bevestiging */

    function bevestig(antwoord) {
      leeg(houder);
      var kaart = el('div', 'bk-klaar');
      kaart.appendChild(el('h3', 've-h3', 'Het staat in de agenda.'));

      var moment = (antwoord.moment && antwoord.moment.start) || stand.moment.start;
      /* De DAG komt uit de groepering van de server (stand.dag), niet uit de
         ISO-string: het kalenderdeel daarvan staat in UTC en kan bij een moment
         rond middernacht een dag afwijken van de agenda-zone. */
      var datum = (antwoord.moment && antwoord.moment.datum) || stand.dag;
      kaart.appendChild(el('p', 've-body',
        dagLabel(datum, true) + ' om ' + tijdLabel(moment)
        + ', ' + stand.duur + ' minuten.'));

      /* De Meet-link komt van Google en wordt nooit zelf samengesteld. */
      var online = antwoord.online || {};
      if (online.deelnameUrl) {
        var p = el('p', 've-body');
        var a = el('a', 've-btn ve-btn--primair', 'Open het Google Meet-gesprek');
        a.href = online.deelnameUrl;
        a.rel = 'noopener';
        p.appendChild(a);
        kaart.appendChild(p);
      }

      /* ══ DE SLOTZIN KOMT VAN DE SERVER ════════════════════════════════════
         Hier stond "U ontvangt de bevestiging met de Google Meet-link per
         e-mail." als vaste tekst. Dat is een belofte over twee dingen die beide
         kunnen ontbreken: de bevestigingsmail hangt aan een communicatieregel die
         per bedrijf uit kan staan, en de Meet-link bestaat pas als Google hem
         heeft gegeven. GEMETEN bij de eerste echte boeking op de live site: de
         API antwoordde eerlijk met "wij nemen contact met u op met de Google
         Meet-link" en `mailKlaar: false`, terwijl dit scherm een mail beloofde.

         Het platform weet het wel — het vraagt het oordeel van zijn eigen
         communicatiemotor op — dus die zin nemen we over. De terugval hieronder
         is alleen voor een ouder antwoord zonder dat veld. */
      var slot = typeof antwoord.bevestiging === 'string' && antwoord.bevestiging !== ''
        ? antwoord.bevestiging
        : (online.deelnameUrl
          ? 'Het gesprek staat in de agenda; de link staat hierboven.'
          : 'Het gesprek staat in de agenda. Wij nemen contact met u op met de link.');
      kaart.appendChild(el('p', 've-body', slot));
      if (online.deelnameUrl && antwoord.mailKlaar === true) {
        kaart.appendChild(el('p', 've-small', 'Dezelfde link staat in uw bevestigingsmail.'));
      }

      kaart.appendChild(el('p', 've-small',
        'Komt het toch niet uit? Bel ' + TEL + ' of mail ' + MAIL + '.'));
      houder.appendChild(kaart);

      if (window.dataLayer) {
        window.dataLayer.push({ event: 'vibe_afspraak', lead_type: 'online_gesprek' });
      }
    }

    haalMomenten();
    return { herlaad: function () { return haalMomenten(true); } };
  }

  /* ══ DE LIJST VOORLADEN ═════════════════════════════════════════════════
     Het eindpunt leest bij elke opvraging de Google-agenda van de adviseur
     uit, en dat is de traagste schakel van de pop-up. chrome.js vraagt de
     lijst daarom al op zodra een bezoeker een afspraakknop aanwijst (hover,
     focus, aanraking); bij de klik is hij er dan vaak al.

     Regel 4 bovenaan blijft gelden: een lijst is een wens, het platform
     rekent bij het boeken opnieuw en antwoordt met 409 als een moment bezet
     raakte. Een voorgeladen lijst wordt daarom hooguit een minuut gebruikt,
     en een mislukte opvraging wordt nooit bewaard. */
  var VERS_MS = 60 * 1000;
  var lijst = null;
  var lijstVan = 0;

  function haalLijst(vers) {
    if (!vers && lijst && Date.now() - lijstVan < VERS_MS) return lijst;
    var url = EINDPUNT + (EINDPUNT.indexOf('?') === -1 ? '?' : '&') + 'site=' + encodeURIComponent(MERK);
    lijstVan = Date.now();
    var deze = fetch(url, { headers: { Accept: 'application/json' } })
      .then(function (r) {
        return r.json().catch(function () { return null; }).then(function (j) { return { r: r, j: j }; });
      });
    deze.then(function (res) {
      if (!res.r.ok || !res.j || res.j.ok !== true) { if (lijst === deze) lijst = null; }
    }, function () { if (lijst === deze) lijst = null; });
    lijst = deze;
    return deze;
  }

  /* Voor de pop-up van vibe/chrome.js, die dit script pas bij de eerste klik
     laadt. */
  window.VIBE_PLANNER = { mount: maakPlanner, voorlaad: function () { haalLijst(false); } };

  var houder = document.querySelector('[data-boeking]');
  if (houder) maakPlanner(houder, { formulierHier: true });
})();
