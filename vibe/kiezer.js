/* ============================================================================
   VIBE ENERGY — DE PROBLEEMKIEZER
   ----------------------------------------------------------------------------
   Vier stappen naar een gesprek in de agenda:

     1 Met welk probleem komt u?        zes kaarten
     2 Wat voor locatie is het?          zes kaarten
     3 Wanneer schikt het gesprek?       maandagenda met de vrije momenten
     4 Waar kunnen wij u bereiken?       naam, bedrijf, e-mail, adres

   ══ WAT DE PAGINA AL DRAAGT, EN WAT DIT SCRIPT DAARAAN TOEVOEGT ════════════

   De HTML van de kiezer staat in de pagina zelf (zie
   scripts/seo/lib/kiezer.mjs, de enige bron van die markup). Stap 1 is daar
   al zichtbaar, als zes LINKS naar /contact?probleem=…. Dat is met opzet:

   - zonder JavaScript is elke kaart een werkende link naar het contact- en
     agendascherm, met het gekozen probleem in de URL — een dode knop bestaat
     niet (dezelfde regel als in vibe/boeking.js);
   - de sectie heeft vanaf de eerste paint haar hoogte, dus er verspringt
     niets als dit script laadt.

   Dit script neemt de kiezer over: de kaarten worden knoppen, stap 2 t/m 4
   worden hier opgebouwd.

   ══ DE AGENDA IS DEZELFDE ALS OP /contact ══════════════════════════════════

   Momenten en boeking lopen via hetzelfde eindpunt en hetzelfde contract als
   vibe/boeking.js: GET <eindpunt>?site=vibe voor de vrije momenten per dag,
   POST <eindpunt> om er één vast te zetten. Dezelfde vier regels gelden:

   1 HTTP 200 is geen succes; alleen ok === true MET een afspraakId telt.
   2 Valt de agenda weg, dan telefoon, e-mail en /contact — nooit een knop die
     doet alsof er een agenda is.
   3 De tijd komt uit de server, de opmaak uit de browser, in de zone van de
     agenda.
   4 Een gekozen moment is een wens: bij 409 halen we de agenda opnieuw op en
     zegt het scherm dat eerlijk.

   De keuzes uit stap 1 en 2 gaan mee als `vraag` (leesbaar voor de adviseur)
   en als metadata (probleem, locatie, adres, form_id 'probleemkiezer').
   ========================================================================== */
(function () {
  'use strict';

  var houders = document.querySelectorAll('[data-kiezer]');
  if (!houders.length || !window.fetch) return;

  var EINDPUNT = (window.VIBE_BOEKING && window.VIBE_BOEKING.endpoint)
    || 'https://dashboard.vibeenergy.nl/api/public/site/afspraak';
  var MERK = (window.VIBE_BOEKING && window.VIBE_BOEKING.site) || 'vibe';
  var TEL = '+31 85 060 0489';
  var TELHREF = '+31850600489';
  var MAIL = 'info@vibeenergy.nl';
  var SVG = 'http://www.w3.org/2000/svg';

  /* De iconen van stap 1 staan in de HTML; die van stap 2 komen hier. Twee
     lagen per icoon: inkt (k) en het merkblauw als accent (b). */
  var LOCATIES = [
    { id: 'industrie', t: 'Bedrijfspand & industrie', s: 'Productie, werkplaats en opslag.',
      k: 'M5 42h38M7 42V24l8 5v-5l8 5v-5l8 5V9h7v33', b: 'M13 36h5M23 36h5' },
    { id: 'logistiek', t: 'Logistiek & distributie', s: 'Hallen, docks en een wagenpark.',
      k: 'M4 12h22v20H4zM26 18h9l7 7v7H26zM4 32h38M8 36a3 3 0 1 0 6 0a3 3 0 1 0-6 0M32 36a3 3 0 1 0 6 0a3 3 0 1 0-6 0', b: 'M16 16l-4 6h5l-4 6' },
    { id: 'vastgoed', t: 'Vastgoed & portefeuille', s: 'Kantoren en meerdere panden.',
      k: 'M5 42h38M8 42V18h11v24M19 42V8h12v34M31 42V22h10v20', b: 'M23 15h4M23 22h4M23 29h4' },
    { id: 'vve', t: 'VvE & woningen', s: 'Complexen en woongebouwen.',
      k: 'M5 42h38M10 42V15l14-6 14 6v27M16 21h4M28 21h4M16 29h4M28 29h4M21 42v-7h6v7', b: 'M13 11l11-5 11 5' },
    { id: 'recreatie', t: 'Recreatie & hospitality', s: 'Parken, hotels en campings.',
      k: 'M4 42h40M6 42l13-24 13 24M19 18v24M15 42l4-8 4 8M38 42V33', b: 'M38 33c-5 0-5-13 0-13s5 13 0 13' },
    { id: 'anders', t: 'Iets anders', s: 'Vertel het ons in het gesprek.',
      k: 'M10.5 24a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M32.5 24a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0', b: 'M21.5 24a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0' }
  ];

  var VRAGEN = [
    ['Met welk probleem', 'komt u?'],
    ['Wat voor', 'locatie is het?'],
    ['Wanneer', 'schikt het gesprek?'],
    ['Waar kunnen wij', 'u bereiken?']
  ];

  /* ---------------------------------------------------------------- helpers */

  function el(tag, klasse, tekst) {
    var n = document.createElement(tag);
    if (klasse) n.className = klasse;
    if (tekst != null) n.textContent = tekst;
    return n;
  }
  function leeg(n) { while (n.firstChild) n.removeChild(n.firstChild); }

  function icoon(k, b, maat) {
    var s = document.createElementNS(SVG, 'svg');
    s.setAttribute('viewBox', '0 0 48 48');
    s.setAttribute('width', maat || 52);
    s.setAttribute('height', maat || 52);
    s.setAttribute('aria-hidden', 'true');
    s.setAttribute('fill', 'none');
    s.setAttribute('stroke-linecap', 'round');
    s.setAttribute('stroke-linejoin', 'round');
    [[k, 'kz-ink'], [b, 'kz-acc']].forEach(function (p) {
      if (!p[0]) return;
      var path = document.createElementNS(SVG, 'path');
      path.setAttribute('d', p[0]);
      path.setAttribute('class', p[1]);
      s.appendChild(path);
    });
    return s;
  }

  function maak(houder) {
    var GEOPEND = Date.now();
    var stap = 1;
    var keuze = { probleem: null, locatie: null };
    var agenda = { status: 'nog', dagen: {}, lijst: [], tijdzone: 'Europe/Amsterdam', duur: 30, maand: null };
    var gekozen = { datum: null, moment: null };
    var velden = { naam: '', bedrijf: '', email: '', adres: '', company: '' };
    var bezig = false;

    var raster = houder.querySelector('[data-kiezer-stap]');
    var kop = houder.querySelector('[data-kiezer-vraag]');
    var balken = houder.querySelectorAll('[data-kiezer-balk]');
    var teller = houder.querySelector('[data-kiezer-teller]');
    var terugKnop = houder.querySelector('[data-kiezer-terug]');
    var verderKnop = houder.querySelector('[data-kiezer-verder]');
    var status = houder.querySelector('[data-kiezer-status]');
    if (!raster || !kop || !verderKnop) return;

    /* De zes problemen lezen we UIT DE PAGINA: daar staan titel, uitleg en
       icoon al, en dan bestaat er maar één tekst van. */
    var PROBLEMEN = [];
    Array.prototype.forEach.call(raster.querySelectorAll('[data-kiezer-keuze]'), function (a) {
      PROBLEMEN.push({ id: a.getAttribute('data-kiezer-keuze'), knoop: a });
    });

    houder.classList.add('kz--actief');
    verderKnop.hidden = false;

    /* ------------------------------------------------------------- kaarten */

    function kaart(id, titel, uitleg, svg, aan, kies) {
      var b = el('button', 'kz-kaart' + (aan ? ' kz-kaart--aan' : ''));
      b.type = 'button';
      b.setAttribute('aria-pressed', aan ? 'true' : 'false');
      var ic = el('span', 'kz-kaart__ic');
      ic.appendChild(svg);
      b.appendChild(ic);
      var tekst = el('span', 'kz-kaart__tekst');
      tekst.appendChild(el('span', 'kz-kaart__t', titel));
      tekst.appendChild(el('span', 'kz-kaart__s', uitleg));
      b.appendChild(tekst);
      b.appendChild(el('span', 'kz-kaart__radio'));
      b.addEventListener('click', function () { kies(id); });
      return b;
    }

    function stapProblemen() {
      raster.className = 'kz-raster';
      leeg(raster);
      PROBLEMEN.forEach(function (p) {
        var bron = p.knoop;
        var svg = bron.querySelector('svg').cloneNode(true);
        raster.appendChild(kaart(p.id,
          bron.querySelector('.kz-kaart__t').textContent,
          bron.querySelector('.kz-kaart__s').textContent,
          svg, keuze.probleem === p.id,
          function (id) { keuze.probleem = id; teken(); }));
      });
    }

    function stapLocaties() {
      raster.className = 'kz-raster';
      leeg(raster);
      LOCATIES.forEach(function (l) {
        raster.appendChild(kaart(l.id, l.t, l.s, icoon(l.k, l.b), keuze.locatie === l.id,
          function (id) { keuze.locatie = id; teken(); }));
      });
    }

    /* -------------------------------------------------------------- agenda */

    function datumVan(iso) {
      /* 'YYYY-MM-DD' -> [jaar, maand(0-11), dag] zonder tijdzoneverschuiving */
      var d = String(iso).split('-');
      return [Number(d[0]), Number(d[1]) - 1, Number(d[2])];
    }
    function iso(j, m, d) {
      return j + '-' + (m < 9 ? '0' : '') + (m + 1) + '-' + (d < 10 ? '0' : '') + d;
    }
    function vandaagInZone() {
      try {
        var p = new Intl.DateTimeFormat('en-CA', { timeZone: agenda.tijdzone, year: 'numeric', month: '2-digit', day: '2-digit' })
          .format(new Date());
        return p.slice(0, 10);
      } catch (e) {
        var n = new Date();
        return iso(n.getFullYear(), n.getMonth(), n.getDate());
      }
    }
    function tijdLabel(start) {
      try {
        return new Intl.DateTimeFormat('nl-NL', { hour: '2-digit', minute: '2-digit', timeZone: agenda.tijdzone })
          .format(new Date(start));
      } catch (e) { return String(start).slice(11, 16); }
    }
    function dagLabel(datum) {
      try {
        return new Intl.DateTimeFormat('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: agenda.tijdzone })
          .format(new Date(datum + 'T12:00:00Z'));
      } catch (e) { return datum; }
    }
    function maandLabel(j, m) {
      try {
        var t = new Intl.DateTimeFormat('nl-NL', { month: 'long', year: 'numeric', timeZone: 'UTC' })
          .format(new Date(Date.UTC(j, m, 15)));
        return t.charAt(0).toUpperCase() + t.slice(1);
      } catch (e) { return (m + 1) + '-' + j; }
    }

    function haalAgenda() {
      agenda.status = 'laden';
      var url = EINDPUNT + (EINDPUNT.indexOf('?') === -1 ? '?' : '&') + 'site=' + encodeURIComponent(MERK);
      return fetch(url, { headers: { Accept: 'application/json' } })
        .then(function (r) {
          return r.json().catch(function () { return null; }).then(function (j) { return { r: r, j: j }; });
        })
        .then(function (res) {
          if (!res.r.ok || !res.j || res.j.ok !== true || !Array.isArray(res.j.dagen)) throw new Error('agenda');
          agenda.tijdzone = res.j.tijdzone || agenda.tijdzone;
          agenda.duur = res.j.duurMinuten || agenda.duur;
          agenda.dagen = {};
          agenda.lijst = res.j.dagen.filter(function (d) { return d && d.datum && d.momenten && d.momenten.length; });
          agenda.lijst.forEach(function (d) { agenda.dagen[d.datum] = d.momenten; });
          agenda.leesbaar = res.j.agendaLeesbaar !== false && res.j.betrouwbaar !== false;
          agenda.status = agenda.lijst.length ? 'klaar' : 'leeg';
          var start = agenda.lijst.length ? datumVan(agenda.lijst[0].datum) : datumVan(vandaagInZone());
          agenda.maand = [start[0], start[1]];
          if (gekozen.datum && !agenda.dagen[gekozen.datum]) { gekozen.datum = null; gekozen.moment = null; }
        })
        .catch(function () { agenda.status = 'fout'; })
        .then(function () { if (stap === 3) teken(); });
    }

    function terugval(reden) {
      var kaartje = el('div', 'kz-paneel kz-terugval');
      kaartje.appendChild(el('p', 'kz-terugval__t', 'Even persoonlijk plannen'));
      kaartje.appendChild(el('p', 'kz-terugval__s', reden));
      var rij = el('p', 'kz-terugval__wegen');
      var a = el('a', 've-link', TEL); a.href = 'tel:' + TELHREF; rij.appendChild(a);
      rij.appendChild(document.createTextNode(' · '));
      var m = el('a', 've-link', MAIL); m.href = 'mailto:' + MAIL; rij.appendChild(m);
      rij.appendChild(document.createTextNode(' · '));
      var c = el('a', 've-link', 'stuur ons een bericht'); c.href = '/contact'; rij.appendChild(c);
      kaartje.appendChild(rij);
      kaartje.appendChild(el('p', 'kz-terugval__s', 'Werkdagen van 08:30 tot 17:30. Wij reageren binnen één werkdag met een voorstel voor een moment.'));
      return kaartje;
    }

    function stapAgenda() {
      raster.className = 'kz-agenda-houder';
      leeg(raster);
      if (agenda.status === 'nog' || agenda.status === 'laden') {
        if (agenda.status === 'nog') haalAgenda();
        raster.appendChild(el('div', 'kz-paneel kz-laden', 'De agenda wordt opgehaald…'));
        return;
      }
      if (agenda.status === 'fout') { raster.appendChild(terugval('De agenda is op dit moment niet op te halen.')); return; }
      if (agenda.status === 'leeg') {
        raster.appendChild(terugval(agenda.leesbaar
          ? 'Er staan de komende weken geen vrije momenten in de agenda.'
          : 'Wij kunnen de agenda op dit moment niet uitlezen. We bieden liever geen moment aan dan een moment dat we niet kunnen vasthouden.'));
        return;
      }

      var paneel = el('div', 'kz-paneel kz-agenda');
      var links = el('div', 'kz-agenda__maand');
      var j = agenda.maand[0], m = agenda.maand[1];
      var eerste = datumVan(agenda.lijst[0].datum), laatste = datumVan(agenda.lijst[agenda.lijst.length - 1].datum);
      var vandaag = datumVan(vandaagInZone());
      var minM = Math.min(vandaag[0] * 12 + vandaag[1], eerste[0] * 12 + eerste[1]);
      var maxM = laatste[0] * 12 + laatste[1];
      var hier = j * 12 + m;

      var balk = el('div', 'kz-agenda__kop');
      balk.appendChild(el('span', 'kz-agenda__titel', maandLabel(j, m)));
      var nav = el('span', 'kz-agenda__nav');
      [[-1, 'Vorige maand', 'M15 6l-6 6 6 6', hier <= minM], [1, 'Volgende maand', 'M9 6l6 6-6 6', hier >= maxM]].forEach(function (n) {
        var b = el('button', 'kz-agenda__pijl');
        b.type = 'button';
        b.setAttribute('aria-label', n[1]);
        b.disabled = n[3];
        var s = document.createElementNS(SVG, 'svg');
        s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
        var p = document.createElementNS(SVG, 'path'); p.setAttribute('d', n[2]); s.appendChild(p);
        b.appendChild(s);
        b.addEventListener('click', function () {
          var t = hier + n[0];
          agenda.maand = [Math.floor(t / 12), t % 12];
          teken();
        });
        nav.appendChild(b);
      });
      balk.appendChild(nav);
      links.appendChild(balk);

      var weekdagen = el('div', 'kz-agenda__week');
      ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'].forEach(function (w) { weekdagen.appendChild(el('span', null, w)); });
      links.appendChild(weekdagen);

      var dagen = el('div', 'kz-agenda__dagen');
      dagen.setAttribute('role', 'group');
      dagen.setAttribute('aria-label', 'Kies een dag in ' + maandLabel(j, m));
      var lead = (new Date(Date.UTC(j, m, 1)).getUTCDay() + 6) % 7;
      var aantal = new Date(Date.UTC(j, m + 1, 0)).getUTCDate();
      var vandaagIso = iso(vandaag[0], vandaag[1], vandaag[2]);
      for (var i = 0; i < lead; i++) dagen.appendChild(el('span', 'kz-dag kz-dag--leeg'));
      for (var d = 1; d <= aantal; d++) {
        (function (d) {
          var datum = iso(j, m, d);
          var vrij = !!agenda.dagen[datum];
          var aan = gekozen.datum === datum;
          var b = el('button', 'kz-dag' + (vrij ? ' kz-dag--vrij' : '') + (aan ? ' kz-dag--aan' : '') + (datum === vandaagIso ? ' kz-dag--vandaag' : ''), String(d));
          b.type = 'button';
          b.disabled = !vrij;
          b.setAttribute('aria-label', dagLabel(datum) + (vrij ? ', ' + agenda.dagen[datum].length + ' tijden vrij' : ', niet beschikbaar'));
          b.setAttribute('aria-pressed', aan ? 'true' : 'false');
          if (vrij) b.addEventListener('click', function () { gekozen.datum = datum; gekozen.moment = null; teken(); });
          dagen.appendChild(b);
        })(d);
      }
      links.appendChild(dagen);
      var legenda = el('p', 'kz-agenda__legenda');
      legenda.appendChild(el('span', 'kz-legenda kz-legenda--vrij', 'Tijden beschikbaar'));
      legenda.appendChild(el('span', 'kz-legenda kz-legenda--vol', 'Vol of gesloten'));
      links.appendChild(legenda);
      paneel.appendChild(links);

      var rechts = el('div', 'kz-agenda__tijden');
      rechts.appendChild(el('p', 'kz-agenda__duur', 'Online gesprek · ' + agenda.duur + ' minuten'));
      var dl = gekozen.datum ? dagLabel(gekozen.datum) : 'Kies een dag';
      rechts.appendChild(el('p', 'kz-agenda__dag', dl.charAt(0).toUpperCase() + dl.slice(1)));
      if (gekozen.datum) {
        var tijden = el('div', 'kz-tijden');
        tijden.setAttribute('role', 'group');
        tijden.setAttribute('aria-label', 'Kies een tijd op ' + dl);
        agenda.dagen[gekozen.datum].forEach(function (mo) {
          var aan = gekozen.moment && gekozen.moment.start === mo.start;
          var b = el('button', 'kz-tijd' + (aan ? ' kz-tijd--aan' : ''), tijdLabel(mo.start));
          b.type = 'button';
          b.setAttribute('aria-pressed', aan ? 'true' : 'false');
          b.addEventListener('click', function () { gekozen.moment = mo; teken(); });
          tijden.appendChild(b);
        });
        rechts.appendChild(tijden);
      } else {
        rechts.appendChild(el('p', 'kz-agenda__hint', 'Kies links een dag met een blauwe stip. Daarna ziet u hier de vrije tijden.'));
      }
      paneel.appendChild(rechts);
      raster.appendChild(paneel);
    }

    /* ------------------------------------------------------------ gegevens */

    function stapGegevens() {
      raster.className = 'kz-gegevens-houder';
      leeg(raster);
      var samen = el('div', 'kz-gekozen');
      var tekst = el('span', 'kz-gekozen__t');
      var sterk = el('strong', null, dagLabel(gekozen.datum) + ' om ' + tijdLabel(gekozen.moment.start));
      tekst.appendChild(sterk);
      tekst.appendChild(document.createTextNode(' · online gesprek van ' + agenda.duur + ' minuten'));
      samen.appendChild(tekst);
      var wijzig = el('button', 'kz-gekozen__wijzig', 'Wijzig moment');
      wijzig.type = 'button';
      wijzig.addEventListener('click', function () { stap = 3; teken(); });
      samen.appendChild(wijzig);
      raster.appendChild(samen);

      var f = el('form', 'kz-paneel kz-velden');
      f.noValidate = true;
      [['naam', 'Naam', 'text', 'name', 'Voor- en achternaam', true],
       ['bedrijf', 'Bedrijf', 'text', 'organization', 'Uw organisatie', false],
       ['email', 'E-mailadres', 'email', 'email', 'naam@bedrijf.nl', true],
       ['adres', 'Postcode en huisnummer', 'text', 'postal-code', '6812 AR 310', false]].forEach(function (v) {
        var l = el('label', 'kz-veld');
        l.appendChild(el('span', null, v[1] + (v[5] ? ' *' : '')));
        var i = el('input', 'kz-invoer');
        i.type = v[2]; i.name = v[0]; i.autocomplete = v[3]; i.placeholder = v[4];
        i.required = v[5];
        i.value = velden[v[0]];
        i.addEventListener('input', function () { velden[v[0]] = i.value; zetVerder(); });
        l.appendChild(i);
        f.appendChild(l);
      });
      var honing = el('div', 'kz-honing');
      honing.setAttribute('aria-hidden', 'true');
      var hi = el('input'); hi.type = 'text'; hi.tabIndex = -1; hi.autocomplete = 'off'; hi.name = 'company';
      hi.addEventListener('input', function () { velden.company = hi.value; });
      honing.appendChild(hi);
      f.appendChild(honing);
      var priv = el('p', 'kz-privacy');
      priv.appendChild(document.createTextNode('Wij gebruiken uw gegevens alleen voor dit gesprek. Voor de uitnodiging en de Meet-link gebruiken wij Google Agenda. Zie de '));
      var pl = el('a', 've-link', 'privacyverklaring'); pl.href = '/privacy'; priv.appendChild(pl);
      priv.appendChild(document.createTextNode('.'));
      f.appendChild(priv);
      f.addEventListener('submit', function (e) { e.preventDefault(); verder(); });
      raster.appendChild(f);
    }

    function geldig() {
      if (stap === 1) return !!keuze.probleem;
      if (stap === 2) return !!keuze.locatie;
      if (stap === 3) return !!(gekozen.datum && gekozen.moment);
      return !!(velden.naam.trim() && /.+@.+\..+/.test(velden.email.trim()));
    }

    function zetVerder() {
      var ok = geldig() && !bezig;
      verderKnop.disabled = !ok;
      verderKnop.setAttribute('aria-disabled', ok ? 'false' : 'true');
    }

    function titelVan(lijst, id) {
      for (var i = 0; i < lijst.length; i++) {
        if (lijst[i].id === id) return lijst[i].t || lijst[i].knoop.querySelector('.kz-kaart__t').textContent;
      }
      return '';
    }

    function verstuur() {
      bezig = true;
      zetVerder();
      melding('Het gesprek wordt vastgezet…', '');
      var probleem = titelVan(PROBLEMEN, keuze.probleem);
      var locatie = titelVan(LOCATIES, keuze.locatie);
      var body = {
        site: MERK,
        start: gekozen.moment.start,
        naam: velden.naam.trim(),
        bedrijf: velden.bedrijf.trim(),
        email: velden.email.trim(),
        telefoon: '',
        vraag: 'Probleem: ' + probleem + '. Locatie: ' + locatie + '.'
          + (velden.adres.trim() ? ' Adres: ' + velden.adres.trim() + '.' : ''),
        paginaUrl: location.href,
        referrer: document.referrer || '',
        attributie: window.VIBE_ATTRIBUTIE ? window.VIBE_ATTRIBUTIE() : undefined,
        landingPage: location.href,
        metadata: {
          form_id: 'probleemkiezer',
          probleem: keuze.probleem,
          locatie: keuze.locatie,
          adres: velden.adres.trim(),
          elapsed_ms: Date.now() - GEOPEND,
          company: velden.company
        }
      };
      fetch(EINDPUNT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body)
      })
        .then(function (r) {
          return r.json().catch(function () { return null; }).then(function (j) { return { r: r, j: j }; });
        })
        .then(function (res) {
          if (res.r.status === 409) {
            gekozen.moment = null;
            stap = 3;
            agenda.status = 'nog';
            teken();
            melding('Dat moment is net bezet geraakt. Kies een ander tijdstip.', 'fout');
            return;
          }
          if (res.r.status === 422 && res.j && res.j.fouten) {
            melding('Controleer de velden: ' + res.j.fouten.join(' '), 'fout');
            return;
          }
          if (!res.r.ok || !res.j || res.j.ok !== true || !res.j.afspraakId) throw new Error('niet bevestigd');
          bevestig(res.j);
        })
        .catch(function () {
          melding('Het vastzetten is niet gelukt. Bel ' + TEL + ' of mail ' + MAIL + ', dan zetten wij het moment voor u vast.', 'fout');
        })
        .then(function () { bezig = false; zetVerder(); });
    }

    function bevestig(antwoord) {
      stap = 5;
      leeg(raster);
      raster.className = 'kz-gegevens-houder';
      var k = el('div', 'kz-paneel kz-klaar');
      k.appendChild(el('p', 'kz-klaar__t', 'Het staat in de agenda.'));
      var datum = (antwoord.moment && antwoord.moment.datum) || gekozen.datum;
      var start = (antwoord.moment && antwoord.moment.start) || gekozen.moment.start;
      k.appendChild(el('p', 'kz-klaar__s', dagLabel(datum) + ' om ' + tijdLabel(start) + ', ' + agenda.duur + ' minuten.'));
      var online = antwoord.online || {};
      if (online.deelnameUrl) {
        var a = el('a', 've-btn ve-btn--primair', 'Open het Google Meet-gesprek');
        a.href = online.deelnameUrl;
        a.rel = 'noopener';
        k.appendChild(a);
      }
      /* De slotzin komt van de server — zie vibe/boeking.js, bevestig(). */
      k.appendChild(el('p', 'kz-klaar__s', typeof antwoord.bevestiging === 'string' && antwoord.bevestiging !== ''
        ? antwoord.bevestiging
        : (online.deelnameUrl ? 'Het gesprek staat in de agenda; de link staat hierboven.'
          : 'Het gesprek staat in de agenda. Wij nemen contact met u op met de link.')));
      raster.appendChild(k);
      kop.textContent = 'Dank u wel.';
      verderKnop.hidden = true;
      if (terugKnop) terugKnop.hidden = true;
      Array.prototype.forEach.call(balken, function (b) { b.classList.add('kz-balk--aan'); });
      melding('', '');
      /* HETZELFDE EVENT ALS DE PLANNER (vibe/boeking.js): `vibe_afspraak` is
         wat het meetplan (docs/seo-meetplan-en-analytics.md) als conversie
         telt. Een eigen eventnaam zou elke boeking via de kiezer onzichtbaar
         maken. `formulier` onderscheidt de bron zonder een tweede conversie
         te tellen. Geen persoonsgegevens. */
      if (window.dataLayer) {
        window.dataLayer.push({
          event: 'vibe_afspraak', lead_type: 'online_gesprek', formulier: 'probleemkiezer',
          probleem: keuze.probleem, locatie: keuze.locatie,
        });
      }
    }

    function melding(tekst, soort) {
      if (!status) return;
      status.textContent = tekst || '';
      status.className = 'kz-status' + (soort ? ' kz-status--' + soort : '');
    }

    function verder() {
      if (!geldig() || bezig) return;
      melding('', '');
      if (stap < 4) {
        stap += 1;
        teken();
        var y = houder.getBoundingClientRect().top;
        if (y < 0) houder.scrollIntoView({ block: 'start', behavior: 'smooth' });
        return;
      }
      verstuur();
    }

    /* --------------------------------------------------------------- teken */

    function teken() {
      if (stap === 1) stapProblemen();
      else if (stap === 2) stapLocaties();
      else if (stap === 3) stapAgenda();
      else if (stap === 4) stapGegevens();
      var v = VRAGEN[stap - 1];
      leeg(kop);
      kop.appendChild(document.createTextNode(v[0] + ' '));
      kop.appendChild(el('span', 'kz-vraag__licht', v[1]));
      if (teller) teller.textContent = String(stap);
      Array.prototype.forEach.call(balken, function (b, i) { b.classList.toggle('kz-balk--aan', i < stap); });
      if (terugKnop) terugKnop.hidden = stap === 1;
      var label = verderKnop.querySelector('[data-kiezer-label]');
      if (label) label.textContent = stap === 4 ? 'Plan het gesprek in' : 'Volgende stap';
      zetVerder();
    }

    verderKnop.addEventListener('click', verder);
    if (terugKnop) terugKnop.addEventListener('click', function () {
      if (stap > 1 && stap < 5) { stap -= 1; melding('', ''); teken(); }
    });

    /* Kwam de bezoeker binnen met ?probleem= (de link zonder JavaScript, of
       een campagne), dan staat die keuze al aan. */
    var gevraagd = (location.search.match(/[?&]probleem=([a-z]+)/) || [])[1];
    if (gevraagd && PROBLEMEN.some(function (p) { return p.id === gevraagd; })) keuze.probleem = gevraagd;

    teken();
    /* De agenda alvast ophalen zodra iemand begint te kiezen, zodat stap 3
       meteen klaar staat. */
    houder.addEventListener('click', function eenmaal() {
      if (agenda.status === 'nog') haalAgenda();
      houder.removeEventListener('click', eenmaal);
    });
  }

  Array.prototype.forEach.call(houders, maak);

  /* DE HERKOMST MOET MEE. chrome.js laadt vibe/attributie.js alleen bij het
     openen van de pop-up-planner; zonder die bag gaat een boeking via de
     kiezer zonder utm, gclid en landingspagina naar het platform, en is zij
     aan geen campagne of pagina toe te wijzen. attributie.js respecteert de
     cookiekeuze zelf. */
  if (houders.length && !window.VIBE_ATTRIBUTIE) {
    var at = document.createElement('script');
    at.src = '/vibe/attributie.js';
    at.async = true;
    document.head.appendChild(at);
  }
})();
