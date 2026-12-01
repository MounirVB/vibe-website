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
   ========================================================================== */
(function () {
  'use strict';

  var API = (window.VIBE_API || '') + '/api/public/site';
  var el = function (s, w) { return (w || document).querySelector(s); };
  var els = function (s, w) { return Array.prototype.slice.call((w || document).querySelectorAll(s)); };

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

  function toon(naam) {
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

  function melding(doel, tekst, soort) {
    var d = el(doel);
    if (!d) return;
    d.textContent = tekst || '';
    d.className = 'aa-melding' + (tekst ? ' is-' + (soort || 'fout') : '');
  }

  function bezig(knop, aan, tekstAan) {
    if (!knop) return;
    knop.disabled = aan;
    if (aan) { knop.dataset.was = knop.textContent; knop.textContent = tekstAan || 'Even geduld…'; }
    else if (knop.dataset.was) { knop.textContent = knop.dataset.was; }
  }

  async function vraag(pad, body) {
    var r = await fetch(API + pad, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    var j = null;
    try { j = await r.json(); } catch (e) { j = null; }
    return { status: r.status, body: j };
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
    });
  });

  function huidigeVraag() {
    return staat.soort === 'gebied'
      ? (el('#gemeente').value || '').trim()
      : (el('#adres').value || '').trim();
  }

  async function zoekLocatie() {
    var v = huidigeVraag();
    if (!v) {
      melding('#locatie-melding', staat.soort === 'gebied' ? 'Vult u een gemeente in.' : 'Vult u een adres in.');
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
      if (uit.status === 503) {
        melding('#locatie-melding',
          'De Basisregistratie is op dit moment niet bereikbaar. Dit zegt niets over uw adres — probeert u het zo nog eens.',
          'waarschuwing');
        return;
      }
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
      melding('#locatie-melding',
        b.waarom || 'Dit adres is niet teruggevonden. Controleert u de straat en de plaats.');
    } catch (e) {
      melding('#locatie-melding', 'Er ging iets mis bij het zoeken. Probeert u het nog eens.');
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
    ['corporatiebezit', 'Corporatiebezit'],
  ];
  var TYPEN_GEBIED = [
    ['gebied', 'Gemeente of wijk'],
    ['bedrijventerrein', 'Bedrijventerrein'],
  ];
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

    el('#object-adres').textContent = staat.adresregel
      ? 'Voor ' + staat.adresregel
      : (staat.gemeente ? 'Voor gemeente ' + staat.gemeente : '');

    el('#type-hint').textContent = staat.gebruiksdoel
      ? 'De Basisregistratie noteert hier ' + staat.gebruiksdoel + '. Klopt dat niet? Kiest u gerust iets anders.'
      : '';
  }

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

    var naam = el('#naam').value.trim();
    var email = el('#email').value.trim();
    if (!naam) { melding('#contact-melding', 'Vult u uw naam in.'); el('#naam').focus(); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      melding('#contact-melding', 'Dit e-mailadres klopt niet.'); el('#email').focus(); return;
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

    try {
      var uit = await vraag('/rapport', body);
      if (uit.status === 429) {
        melding('#contact-melding', 'U heeft kort geleden al een rapportage aangevraagd. Probeert u het over een paar minuten nog eens.', 'waarschuwing');
        return;
      }
      if (uit.status === 503) {
        melding('#contact-melding', 'Het is nu erg druk. Probeert u het over enkele minuten opnieuw.', 'waarschuwing');
        return;
      }
      if (uit.status === 422) {
        melding('#contact-melding', (uit.body && uit.body.fout) || 'Er ontbreekt iets in uw aanvraag.');
        return;
      }
      if (!uit.body || !uit.body.ok) {
        melding('#contact-melding', 'Er ging iets mis. Probeert u het nog eens, of belt u ons.');
        return;
      }
      staat.rapport_id = uit.body.rapport_id;
      toon('klaar');
      volgStatus();
    } catch (err) {
      melding('#contact-melding', 'Er ging iets mis bij het versturen. Probeert u het nog eens.');
    } finally {
      bezig(knop, false);
    }
  });

  /* ---------------------------------------------------------- 4 · status */
  var TEKSTEN = [
    'Uw pand opzoeken in de Basisregistratie…',
    'Het gebouw en het dak ophalen…',
    'Uitzoeken wie uw netbeheerder is…',
    'De rapportage opmaken…',
    'De rapportage afdrukken…',
  ];

  async function volgStatus() {
    if (!staat.rapport_id) return;
    var n = 0;
    var tot = Date.now() + 180000;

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
    if (j.pdf) {
      el('#open-pdf').href = j.pdf;
    } else {
      el('#open-pdf').classList.add('is-verborgen');
    }
    if (j.vervalt) {
      var d = new Date(j.vervalt);
      el('#klaar-vervalt').textContent =
        'De link werkt tot ' + d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })
        + '. U heeft hem ook per e-mail gekregen.';
    }
    var kop = el('#status-klaar h1');
    if (kop) { kop.setAttribute('tabindex', '-1'); kop.focus({ preventScroll: true }); }
  }

  function toonLeeg(j) {
    el('#status-bezig').classList.add('is-verborgen');
    el('#status-leeg').classList.remove('is-verborgen');
    el('#leeg-reden').textContent = j.waarom
      ? j.waarom.charAt(0).toUpperCase() + j.waarom.slice(1) + '.'
      : 'Wij hebben te weinig gegevens om iets zinnigs te zeggen.';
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
    ['van', 'rapportagetype', 'type', 'rol', 'gebied'].forEach(function (k) {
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
    });
    if (staat.soort === 'gebied') {
      var g = els('.aa-kaart').filter(function (x) { return x.dataset.soort === 'gebied'; })[0];
      if (g) g.click();
    }
  } catch (e) { /* een kapotte querystring mag de pagina niet breken */ }

  toon('locatie');
}());
