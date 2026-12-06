/* ============================================================================
   HET BEHEERSCHERM
   ----------------------------------------------------------------------------
   Vanilla JavaScript, geen bouwstap, geen afhankelijkheden — dezelfde regel
   als de aanvraagpagina.

   DE SLEUTEL GAAT IN sessionStorage EN NIET IN localStorage. Een beheersleutel
   die een gesloten tabblad overleeft, blijft op een gedeelde machine staan tot
   iemand hem wist. sessionStorage verdwijnt met het tabblad.

   ELKE WAARDE DIE VAN DE SERVER KOMT, GAAT VIA textContent DE PAGINA IN.
   Nooit via innerHTML. Op dit scherm staan foutmeldingen, bestandsnamen en
   poortbevindingen die hun oorsprong in een aanvraag van buiten hebben; één
   innerHTML met zo'n waarde is een scriptinjectie op precies het scherm waar
   de beheersleutel in het geheugen staat.

   WAT ER IN DEZE RONDE IS BIJGEKOMEN, EN WAAROM
   ----------------------------------------------------------------------------
   Het gatenregister van 3 december 2026 vond op dit scherm zes keer hetzelfde
   patroon: de API rekent iets uit, de route staat achter de grendel, de
   toetsen zijn groen — en dit bestand vraagt het nooit op. Gemeten:

     · ZESTIEN routeregistraties achter `/api/intern/beheer` (vijf in
       api/rapport/beheer.js, elf in api/rapport/intern-niveaus.js) over
       veertien verschillende paden, en dit scherm riep er VIJF van aan:
       /overzicht, /bronnen, /niveaus, /herkans en /ruim-op;
     · vijf grootheden kwamen in de /overzicht-lading binnen en werden
       weggegooid: laatste geslaagde synchronisatie, licentiebeperkingen,
       verwerkingskosten per bron, ontbrekende toegangen (`secret_aanwezig`) en
       de modus van de mail- en CRM-adapter;
     · de congestietelling werd gerekend en nergens gerenderd;
     · `/niveaus/:id` werd nooit opgevraagd, waardoor `nog_nodig`,
       `ontsluit_nog`, `volgende_stappen`, `reviews` en `heeft_businesscase`
       onbereikbaar waren;
     · de uitzonderingenrij stond als getal op het scherm, zonder actie.

   NA DEZE RONDE: negentien verschillende paden achter die grendel, waarvan dit
   scherm er ACHTTIEN aanroept. Niet aangeroepen blijft `/portefeuille`: die
   leest een objectlijst uit een CSV en hoort bij een andere ingang dan een
   beheerscherm dat per rapportage werkt.

   TWEE REGELS DIE DE UITBREIDING DRAGEN.

   1. ELK PANEEL VANGT ZIJN EIGEN FOUT. Met zeven panelen meer is de kans dat
      één route struikelt zeven keer groter. Een beheerder die de wachtrij wil
      zien OMDAT er iets misgaat, hoort niet op een leeg scherm te kijken.
      `paneel()` doet dat één keer voor allemaal. De KETEN is de uitzondering:
      die vult twee vakken met één aanroep en vangt daarom zelf af.

   2. ELKE MUTATIE LOOPT LANGS ÉÉN WEG. `muteer()` zet de knop uit, stuurt het
      verzoek, laadt het dossier opnieuw en zet de REDEN van een weigering op
      het scherm. Negen knoppen met elk hun eigen foutafhandeling levert
      onvermijdelijk één knop op die stil niets doet.
   ========================================================================== */
(() => {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const SLEUTELNAAM = 'vibe-beheersleutel';

  let sleutel = sessionStorage.getItem(SLEUTELNAAM) || '';
  let gegevens = null;
  let filter = '';
  /* Het dossier dat nu open staat. `null` is geen fout: zolang niemand er een
     kiest, is er niets te tonen en zegt het paneel dat ook. */
  let geopend = null;

  /* ------------------------------------------------------------- gereedschap */
  const el = (tag, klasse, tekst) => {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    if (tekst !== undefined && tekst !== null) e.textContent = String(tekst);
    return e;
  };

  const nl = (n, d = 0) => (typeof n === 'number' && Number.isFinite(n)
    ? new Intl.NumberFormat('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n)
    : '—');

  const klok = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  };

  const dag = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const duur = (ms) => (typeof ms === 'number' ? `${nl(ms / 1000, 1)} s` : '—');

  /**
   * Een JA/NEE dat ONBEKEND als derde uitkomst houdt.
   *
   * `b ? 'ja' : 'nee'` maakt van `null` stil 'nee'. Op dit scherm is dat het
   * verschil tussen 'dit secret ontbreekt' en 'deze bron heeft er geen nodig'.
   */
  const jaNee = (b, { ja = 'ja', nee = 'nee', onbekend = '—' } = {}) => {
    if (b === true) return ja;
    if (b === false) return nee;
    return onbekend;
  };

  function tabel(kolommen, rijen, { leeg = 'niets te tonen' } = {}) {
    if (!rijen.length) return el('p', 'bh-leeg', leeg);
    const t = el('table');
    const thead = el('thead');
    const kr = el('tr');
    for (const k of kolommen) kr.appendChild(el('th', null, k));
    thead.appendChild(kr);
    t.appendChild(thead);
    const tb = el('tbody');
    for (const rij of rijen) {
      const tr = el('tr');
      for (const cel of rij) {
        const td = el('td');
        if (cel && typeof cel === 'object' && cel.nodeType) td.appendChild(cel);
        else td.textContent = cel === null || cel === undefined ? '—' : String(cel);
        tr.appendChild(td);
      }
      tb.appendChild(tr);
    }
    t.appendChild(tb);
    return t;
  }

  const merk = (tekst, soort) => el('span', `bh-merkje bh-merkje--${soort}`, tekst);

  /** Een verdeling als tabel, in een opgegeven volgorde en zonder lege rijen. */
  function verdelingTabel(verdeling, { volgorde = null, labels = null, kop = 'Soort' } = {}) {
    const bron = verdeling && typeof verdeling === 'object' ? verdeling : {};
    const sleutels = volgorde && volgorde.length
      ? volgorde.filter((s) => Object.hasOwn(bron, s))
      : Object.keys(bron).sort();
    /* Wat de volgorde niet kent, valt er niet buiten: het komt eronder. Een
       nieuwe klasse in de bron zou anders stil van het scherm verdwijnen. */
    const rest = Object.keys(bron).filter((s) => !sleutels.includes(s)).sort();
    return tabel([kop, 'Aantal'],
      [...sleutels, ...rest].map((s) => [labels?.[s] ? `${s} — ${labels[s]}` : s, nl(bron[s])]),
      { leeg: 'geen enkele waarde geteld' });
  }

  /* ----------------------------------------------------------------- netwerk */
  async function haal(pad, opties = {}) {
    const r = await fetch(`/api/intern/beheer${pad}`, {
      ...opties,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${sleutel}`, ...(opties.headers || {}) },
    });
    let body = null;
    try { body = await r.json(); } catch { /* geen JSON */ }
    if (!r.ok) {
      const e = new Error(body?.waarom || `de server antwoordde met ${r.status}`);
      e.status = r.status;
      e.body = body;
      throw e;
    }
    return body;
  }

  /**
   * Eén paneel vullen, met zijn eigen foutafhandeling.
   *
   * Een fout in één route mag de rest van het scherm niet omleggen. De reden
   * komt IN het paneel te staan, zodat zichtbaar is welk deel niet werkt en
   * niet alleen dát er iets niet werkt.
   */
  async function paneel(id, vul) {
    const vak = $(id);
    if (!vak) return;
    try {
      await vul(vak);
    } catch (e) {
      vak.replaceChildren();
      vak.appendChild(el('p', 'bh-leeg', `dit paneel is niet op te halen: ${e.message}`));
    }
  }

  /* ------------------------------------------------------------------ tekenen */
  function tekenKpi(d) {
    const vak = $('#kpi');
    vak.replaceChildren();
    const r = d.rapportages || {};
    const w = d.wachtrij || {};
    const cijfers = [
      ['Rapportages', nl(r.totaal), `${nl(r.per_status?.GEREED || 0)} gereed`],
      ['In de rij', nl(w.diepte), `${nl(w.actief)} nu in bewerking`],
      ['Mislukt', nl(r.per_status?.MISLUKT || 0), `${nl(w.uitzonderingen)} in de uitzonderingenrij`],
      ['Doorlooptijd p90', r.doorlooptijd_ms ? duur(r.doorlooptijd_ms.p90) : '—',
        r.doorlooptijd_ms ? `over ${nl(r.doorlooptijd_ms.n)} gereed` : 'nog niets gemeten'],
      ['Bronnen met aandacht', nl((d.bronnen?.aandacht || []).length), `van ${nl(d.bronnen?.totaal)}`],
    ];
    for (const [label, waarde, onder] of cijfers) {
      const v = el('div', 'bh-kpi-vak');
      v.appendChild(el('span', 'bh-kpi-getal', waarde));
      v.appendChild(el('span', 'bh-kpi-label', label));
      v.appendChild(el('span', 'bh-kpi-onder', onder));
      vak.appendChild(v);
    }
  }

  function tekenWachtrij(d) {
    const vak = $('#wachtrij');
    vak.replaceChildren();
    const w = d.wachtrij;
    if (!w) { vak.appendChild(el('p', 'bh-leeg', 'deze server draait geen wachtrij')); return; }
    const g = w.grenzen || {};
    vak.appendChild(tabel(
      ['Gegeven', 'Waarde', 'Grens'],
      [
        ['Diepte', nl(w.diepte), nl(g.rijlengte)],
        ['Nu in bewerking', nl(w.actief), nl(g.gelijktijdig)],
        ['Herkansingen in de wacht', nl(w.herkansingen_in_de_wacht)],
        ['Aangeboden', nl(w.aangeboden)],
        ['Afgerond', nl(w.geslaagd)],
        ['Mislukt', nl(w.mislukt)],
        ['Afgewezen (rij vol)', nl(w.afgewezen)],
        ['Uitzonderingen', nl(w.uitzonderingen), `na ${nl(g.pogingen)} pogingen`],
        ['Tijdslimiet per rapportage', g.tijdslimietMs ? duur(g.tijdslimietMs) : '—'],
      ],
    ));
  }

  /* ==========================================================================
     DE UITZONDERINGENRIJ — §42
     --------------------------------------------------------------------------
     Hier stond een getal in de kerncijfers en verder niets. `Opnieuw aanbieden`
     is NIET hetzelfde als `Herkans` bij een rapportage: die bouwt een nieuwe
     rapportage uit wat er op schijf staat, deze zet de ORIGINELE taak terug in
     de rij. Een rapportage die omviel vóórdat er iets was weggeschreven, is
     alleen langs deze tweede weg nog te redden.

     Een regel ZONDER rapport_id — `stop()` zet die erin bij een afgebroken
     herkansing — krijgt geen knop. Een knop die onvermijdelijk 404 geeft, is
     erger dan geen knop.
     ======================================================================== */
  function tekenUitzonderingen(u) {
    const vak = $('#uitzonderingen');
    vak.replaceChildren();
    const lijst = u.uitzonderingen || [];
    $('#uitzonderingen-telling').textContent = lijst.length ? `${nl(lijst.length)}` : '';
    vak.appendChild(tabel(
      ['Wanneer', 'Rapportage', 'Pogingen', 'Waarom', 'Actie'],
      lijst.map((x) => {
        const actie = el('div', 'bh-cel-actie');
        if (x.herkansbaar) {
          const knop = el('button', 've-btn bh-klein', 'Opnieuw aanbieden');
          knop.addEventListener('click', () => biedOpnieuw(x.rapport_id, knop));
          actie.appendChild(knop);
        } else {
          actie.appendChild(el('span', 'bh-waarom', 'geen taak bewaard; niets om aan te bieden'));
        }
        return [
          klok(x.tijd),
          x.rapport_id || '—',
          x.pogingen === null ? '—' : nl(x.pogingen),
          x.waarom || '—',
          actie,
        ];
      }),
      { leeg: 'er staat niets in de uitzonderingenrij' },
    ));
    if (u.toelichting) vak.appendChild(el('p', 'bh-lead', u.toelichting));
  }

  /* ==========================================================================
     NETCONGESTIE OVER DE AANGEVRAAGDE RAPPORTAGES — §13, §11
     --------------------------------------------------------------------------
     DE RICHTINGEN BLIJVEN APART. Afname en teruglevering zijn twee
     verschillende gesprekken met de netbeheerder; één samengevat 'congestie:
     ja' gooit ze op één hoop.

     `niet_vastgesteld` IS EEN EIGEN KOLOM. Zonder die kolom leest 'wij hebben
     geen stand' als 'er is ruimte', en dat is de duurste leesfout die dit
     paneel kan veroorzaken.

     ER IS GEEN NETVLAKKOLOM, en dat is geen omissie. api/rapport/opslag.js
     bewaart per rapportage met opzet alleen de vorm en twee booleans; een
     netvlak hangt aan een gebied en niet aan één aanvraag. Een kolom tonen die
     uit geen enkele meting komt, zou een dimensie suggereren die niet bestaat.
     ======================================================================== */
  function tekenCongestie(c) {
    const vak = $('#congestie');
    vak.replaceChildren();
    if (!c) { vak.appendChild(el('p', 'bh-leeg', 'de congestietelling zit niet in deze lading')); return; }
    vak.appendChild(tabel(
      ['Richting', 'Beperkt', 'Ruimte', 'Niet vastgesteld'],
      [
        ['Afname', nl(c.afname?.beperkt), nl(c.afname?.ruimte), nl(c.afname?.niet_vastgesteld)],
        ['Teruglevering', nl(c.teruglevering?.beperkt), nl(c.teruglevering?.ruimte),
          nl(c.teruglevering?.niet_vastgesteld)],
      ],
    ));
    vak.appendChild(tabel(
      ['Zonder stand per richting', 'Aantal'],
      [
        ['Meerduidige gemeenteroute', nl(c.meerduidig)],
        ['Geen gebiedsstand gemeten', nl(c.zonder_stand)],
        ['Rapportages in deze telling', nl(c.over)],
      ],
    ));
    if (c.voorbehoud) vak.appendChild(el('p', 'bh-lead', c.voorbehoud));
  }

  function gevolgSoort(g) {
    if (g === 'RAPPORT_VALT_OM' || g === 'POORT_VALT_OM') return 'rood';
    if (g === 'MODULE_LEEG') return 'oranje';
    return 'grijs';
  }

  function tekenAandacht(d) {
    const vak = $('#aandacht');
    vak.replaceChildren();
    const lijst = d.bronnen?.aandacht || [];
    $('#aandacht-telling').textContent = lijst.length ? `${lijst.length}` : '';
    vak.appendChild(tabel(
      ['Bron', 'Status', 'Gevolg bij uitval', 'Ouderdom', 'Reden'],
      lijst.map((b) => [
        b.naam,
        merk(b.status, b.status === 'ACTIEF' ? 'groen' : 'oranje'),
        merk(b.gevolg, gevolgSoort(b.gevolg)),
        b.actualiteit?.ouderdom_dagen != null ? `${nl(b.actualiteit.ouderdom_dagen)} d` : '—',
        b.waarom || b.laatste_fout?.waarom || b.actualiteit?.waarom || '—',
      ]),
      { leeg: 'geen enkele bron vraagt aandacht' },
    ));
  }

  function statusSoort(s) {
    if (s === 'GEREED') return 'groen';
    if (s === 'MISLUKT') return 'rood';
    if (s === 'ONVOLDOENDE_DATA') return 'oranje';
    return 'grijs';
  }

  function tekenRapportages(d) {
    const vak = $('#rapportages');
    vak.replaceChildren();
    const alle = d.rapportages?.rapportages || [];
    const lijst = filter ? alle.filter((r) => r.status === filter) : alle;
    $('#rapport-telling').textContent = `${lijst.length}${filter ? ` van ${alle.length}` : ''}`;

    if (d.rapportages?.overgeslagen) {
      vak.appendChild(el('p', 'bh-waarschuwing',
        `${d.rapportages.overgeslagen} map(pen) zonder leesbare meta.json overgeslagen.`));
    }

    vak.appendChild(tabel(
      ['Aangemaakt', 'Type', 'Rol', 'Plaats', 'Status', 'Duur', 'PDF', 'Waarom / actie'],
      lijst.map((r) => {
        const laatste = el('div', 'bh-cel-actie');
        if (r.waarom) laatste.appendChild(el('span', 'bh-waarom', r.waarom));
        for (const b of (r.poortbevindingen || []).slice(0, 3)) {
          laatste.appendChild(el('span', 'bh-bevinding', `${b.code || ''} ${b.waarom || b.bron || ''}`.trim()));
        }
        if (r.status !== 'GEREED') {
          const knop = el('button', 've-btn bh-klein', 'Herkans');
          knop.addEventListener('click', () => herkans(r.rapport_id, knop));
          laatste.appendChild(knop);
        }
        const open = el('button', 've-btn bh-klein', 'Open dossier');
        open.addEventListener('click', () => opendossier(r.rapport_id));
        laatste.appendChild(open);
        return [
          klok(r.aangemaakt),
          r.vastgoedtype,
          r.rol,
          r.gemeente,
          merk(r.status, statusSoort(r.status)),
          duur(r.duur_ms),
          r.pdf_bytes ? `${nl(Math.round(r.pdf_bytes / 1024))} kB` : '—',
          laatste,
        ];
      }),
      { leeg: filter ? `geen rapportages met status ${filter}` : 'er zijn nog geen rapportages' },
    ));
  }

  /* ==========================================================================
     DE BRONNENTABEL — §42, en dit is de GEMETEN stand
     --------------------------------------------------------------------------
     Hier stond `b.actualisatie.dagen`: de BELEIDSfrequentie uit het register.
     Een bron die een jaar niet was gesynchroniseerd, stond daarmee met '30 d'
     in de tabel. Dat botst rechtstreeks met de acceptatie van DASH-03 dat elke
     grootheid uit een meting komt.

     Nu staan beide kolommen er, en met een naam die zegt welke welke is.
     `laatste_synchronisatie`, `secret_aanwezig`, `kosten` en `rechten.licentie`
     kwamen allemaal al in de lading binnen en werden weggegooid.
     ======================================================================== */
  function tekenBronnen(d) {
    const vak = $('#bronnen');
    vak.replaceChildren();
    /* `bronnen.overzicht` komt uit /overzicht en draagt de gemeten stand;
       /bronnen draagt het REGISTER. De eerste is hier de bron van waarheid en
       de tweede vult aan wat alleen in het register staat. */
    const gemeten = new Map((d.overzicht || []).map((b) => [b.sleutel, b]));
    const lijst = (d.register || []).length ? d.register : (d.overzicht || []);
    vak.appendChild(tabel(
      ['Bron', 'Register', 'Status', 'Laatst geslaagd', 'Ouderdom', 'Beleid', 'Secret', 'Licentie', 'Kosten', 'Gevolg bij uitval'],
      lijst.map((b) => {
        const m = gemeten.get(b.sleutel) || {};
        const licentie = m.rechten?.licentie || m.rechten?.waarom || '—';
        return [
          b.naam || m.naam,
          `${b.register || m.register || '—'}${(b.register_b || []).length ? ` · ${b.register_b.join(', ')}` : ''}`,
          m.status ? merk(m.status, m.status === 'ACTIEF' ? 'groen' : 'oranje') : '—',
          m.laatste_synchronisatie ? dag(m.laatste_synchronisatie) : 'nooit',
          m.actualiteit?.ouderdom_dagen != null ? `${nl(m.actualiteit.ouderdom_dagen, 1)} d` : '—',
          (b.actualisatie?.dagen ?? m.actualiteit?.frequentie_dagen)
            ? `${nl(b.actualisatie?.dagen ?? m.actualiteit?.frequentie_dagen)} d`
            : 'geen klok',
          b.secretnaam || m.secretnaam
            ? jaMerk(m.secret_aanwezig, b.secretnaam || m.secretnaam)
            : 'geen secret',
          String(licentie).slice(0, 60),
          m.kosten === null || m.kosten === undefined ? '—' : String(m.kosten).slice(0, 40),
          merk(b.gevolg || m.gevolg, gevolgSoort(b.gevolg || m.gevolg)),
        ];
      }),
      { leeg: 'het bronregister is leeg' },
    ));
  }

  /**
   * Of een secret aanwezig is, met de NAAM van de variabele en nooit de waarde.
   *
   * De naam mag: zonder haar weet een beheerder niet wat hij moet zetten. De
   * waarde staat nergens in deze lading en hoort dat ook nooit te doen.
   */
  function jaMerk(aanwezig, naam) {
    const span = el('span', 'bh-cel-actie');
    span.appendChild(merk(jaNee(aanwezig, { ja: 'aanwezig', nee: 'ONTBREEKT', onbekend: 'onbekend' }),
      aanwezig === true ? 'groen' : (aanwezig === false ? 'rood' : 'grijs')));
    span.appendChild(el('span', 'bh-waarom', naam));
    return span;
  }

  /* ==========================================================================
     DE VERZENDWEGEN — §42
     --------------------------------------------------------------------------
     `adapters.mail.modus` en `adapters.crm.modus` kwamen al binnen en werden
     weggegooid. Gevolg: dit scherm kon groene cijfers tonen boven een keten
     waarvan mail en CRM in testmodus stonden — elke rapportage 'afgehandeld'
     en niets de deur uit.
     ======================================================================== */
  function tekenAdapters(adapters) {
    const vak = $('#adapters');
    vak.replaceChildren();
    const rijen = [];
    for (const [naam, a] of [['Mail', adapters?.mail], ['CRM', adapters?.crm]]) {
      if (!a) {
        rijen.push([naam, '—', merk('niet gekoppeld', 'grijs'), '—', 'deze server heeft deze adapter niet']);
        continue;
      }
      rijen.push([
        naam,
        a.modus || '—',
        merk(jaNee(a.verzendt, { ja: 'verzendt', nee: 'verzendt NIET', onbekend: 'onbekend' }),
          a.verzendt === true ? 'groen' : (a.verzendt === false ? 'oranje' : 'grijs')),
        a.aantal === null || a.aantal === undefined ? '—' : nl(a.aantal),
        a.waarschuwing || '—',
      ]);
    }
    vak.appendChild(tabel(['Weg', 'Modus', 'Stand', 'Aantal', 'Waarschuwing'], rijen));
  }

  /* ==========================================================================
     COMMERCIËLE KANSEN / OPPORTUNITY INTELLIGENCE — §40 en §41
     ======================================================================== */
  function tekenKansen(k) {
    const vak = $('#kansen');
    vak.replaceChildren();
    $('#kansen-telling').textContent =
      `${nl(k.kansen_totaal)} kans(en) over ${nl(k.met_kansenmodule)} rapportage(s)`;

    const kpi = el('div', 'bh-kpi');
    for (const [label, waarde, onder] of [
      ['Kansen geteld', nl(k.kansen_totaal), `over ${nl(k.met_kansenmodule)} rapportages`],
      ['Zonder kansenmodule', nl(k.zonder_kansenmodule), 'module leeg of niet gedraaid'],
      ['Concreet', nl(k.per_klasse?.CONCREET || 0), 'een gemeten gegeven wijst dit aan'],
      ['Afhankelijk', nl(k.per_klasse?.AFHANKELIJK || 0), 'wij weten welk gegeven ontbreekt'],
      ['Collectief', nl(k.per_klasse?.COLLECTIEF || 0), 'het besluit ligt niet bij één eigenaar'],
    ]) {
      const v = el('div', 'bh-kpi-vak');
      v.appendChild(el('span', 'bh-kpi-waarde', waarde));
      v.appendChild(el('span', 'bh-kpi-label', label));
      v.appendChild(el('span', 'bh-kpi-onder', onder));
      kpi.appendChild(v);
    }
    vak.appendChild(kpi);

    vak.appendChild(el('h3', 'bh-subkop', 'Per klasse'));
    vak.appendChild(verdelingTabel(k.per_klasse, {
      volgorde: k.klassevolgorde, labels: k.klasselabel, kop: 'Klasse',
    }));
    vak.appendChild(el('h3', 'bh-subkop', 'Per collectieve as'));
    vak.appendChild(verdelingTabel(k.per_collectief, { kop: 'Collectief' }));
    vak.appendChild(el('h3', 'bh-subkop', 'Per urgentie'));
    vak.appendChild(verdelingTabel(k.per_urgentie, { kop: 'Urgentie' }));
    vak.appendChild(el('h3', 'bh-subkop', 'Per bewijskracht'));
    vak.appendChild(verdelingTabel(k.per_bewijs, { kop: 'Bewijs' }));

    vak.appendChild(tabel(['Noemer', 'Waarde'], [
      ['Rapportages in deze telling', nl(k.over)],
      ['Van totaal op schijf', nl(k.van_totaal)],
      ['Afgekapt op', k.afgekapt ? nl(k.limiet) : 'niet afgekapt'],
      ['Zonder rapportbestand', nl(k.zonder_rapportbestand)],
      ['Leeskosten', `${nl(k.leeskosten?.gelezen)} gelezen in ${duur(k.leeskosten?.duur_ms)}`],
    ]));
    if (k.toelichting) vak.appendChild(el('p', 'bh-lead', k.toelichting));
  }

  /* ==========================================================================
     NETBEHEERDER INTELLIGENCE — §40
     ======================================================================== */
  function tekenNetbeheerders(n) {
    const vak = $('#netbeheerders');
    vak.replaceChildren();
    $('#netbeheerders-telling').textContent =
      `${nl(n.vormen_totaal)} transportvorm(en), ${nl(n.verouderd?.length)} verouderd`;

    vak.appendChild(tabel(['Gegeven', 'Waarde'], [
      ['Transportvormen', nl(n.vormen_totaal)],
      ['Netbeheerders in het register', nl(n.netbeheerders_in_register)],
      ['Aanvraagbaar', nl(n.aanvraagbaar)],
      ['Actualiteitsdatum', dag(n.actualiteitsdatum)],
      ['Registerversie', n.versie === null || n.versie === undefined ? '—' : String(n.versie)],
    ]));

    vak.appendChild(el('h3', 'bh-subkop', 'Per status'));
    vak.appendChild(verdelingTabel(n.per_status, { volgorde: n.statussen, kop: 'Status' }));

    vak.appendChild(el('h3', 'bh-subkop', 'Per netbeheerder'));
    vak.appendChild(verdelingTabel(n.per_netbeheerder, { kop: 'Netbeheerder' }));

    vak.appendChild(el('h3', 'bh-subkop', 'Verouderde vormen'));
    vak.appendChild(tabel(['Vorm', 'Status', 'Waarom verouderd'],
      (n.verouderd || []).map((v) => [v.naam || v.sleutel, v.status, v.waarom]),
      { leeg: 'geen enkele transportvorm is verouderd' }));

    if (n.toelichting) vak.appendChild(el('p', 'bh-lead', n.toelichting));
  }

  /* ==========================================================================
     DE REGISTERS EN DE PRODUCTIECONFIGURATIE — §40 en §41
     --------------------------------------------------------------------------
     'Niet gemeten' is hier een eigen uitkomst met een REDEN erbij. Nul
     gebiedsprofielen en 'er is in deze werkboom geen gebiedsprofielregister'
     zijn twee verschillende mededelingen, en alleen de tweede brengt iemand
     tot actie.
     ======================================================================== */
  function tekenOnderdelen(o) {
    const vak = $('#onderdelen');
    vak.replaceChildren();
    const lijst = o.onderdelen || [];
    $('#onderdelen-telling').textContent = `${nl(o.gemeten)} gemeten, ${nl(o.niet_gemeten)} niet`;
    vak.appendChild(tabel(
      ['Onderdeel', 'Paragraaf', 'Stand', 'Bron'],
      lijst.map((x) => {
        const stand = el('div', 'bh-cel-actie');
        if (!x.gemeten) {
          stand.appendChild(merk('niet gemeten', 'oranje'));
          stand.appendChild(el('span', 'bh-waarom', x.waarom || 'geen reden opgegeven'));
        } else {
          for (const [k, v] of Object.entries(x.stand || {})) {
            const tekst = v !== null && typeof v === 'object'
              ? Object.entries(v).map(([a, b]) => `${a}: ${b === null ? '—' : b}`).join(', ')
              : String(v === null ? '—' : v);
            stand.appendChild(el('span', 'bh-waarom', `${k}: ${tekst}`.slice(0, 220)));
          }
        }
        return [x.naam, x.paragraaf, stand, x.bron || 'geen bestand'];
      }),
      { leeg: 'er zijn geen onderdelen gemeld' },
    ));
    if (o.toelichting) vak.appendChild(el('p', 'bh-lead', o.toelichting));
  }

  /* ==========================================================================
     DE TWAALF FEATURE FLAGS VAN §57
     --------------------------------------------------------------------------
     WAAROM OP DIT SCHERM. §57 maakt twaalf onderdelen onafhankelijk
     activeerbaar; §40 noemt 'Productieconfiguratie' als een van de negentien
     dashboardonderdelen. Een schakelaar die alleen in de omgeving van een
     proces leeft, is bij een storing niet te lezen — en dan is de eerste vraag
     "staat dit onderdeel wel aan".

     DIT SCHERM SCHAKELT NIET. Er staat met opzet geen knop bij: een vlag die
     een onderdeel van het platform aan of uit zet, hoort bij de INRICHTING van
     een omgeving en niet bij een sessie in een browser. Wie hem omzet, zet de
     omgevingsvariabele en herstart het proces — dan staat de keuze in de
     configuratie van die omgeving en niet in het geheugen van één server. De
     kolom `variabele` staat er daarom bij: zij is de instructie.

     DRIE MERKJES, EN ELK ERVAN IS EEN ANDERE MEDEDELING. `uit` is een stand.
     `onleesbaar` is een typefout in de inrichting — de stand viel terug op de
     standaard en dat is niet hetzelfde als uitgezet. `publiek en aan` is de
     enige waarschuwing op dit paneel: een vlag die iets naar buiten brengt en
     die aan staat, is een bewuste keuze en hoort zichtbaar te zijn.
     ======================================================================== */
  function tekenVlaggen(v) {
    const vak = $('#vlaggen');
    vak.replaceChildren();
    const lijst = v.vlaggen || [];
    $('#vlaggen-telling').textContent = `${nl(v.aan)} aan, ${nl(v.uit)} uit`;

    /* WAT ER IN DEZE OPSTELLING ANDERS STAAT DAN HET REGISTER VOORSCHRIJFT,
       BOVENAAN. Twaalf regels waarvan tien voorspelbaar zijn, leest niemand;
       de afwijking is wat een beheerder zoekt. */
    const koppen = [];
    if ((v.publiek_en_aan || []).length) {
      koppen.push(['Publiek EN aan', (v.publiek_en_aan || []).join(', '), 'rood']);
    }
    if ((v.onleesbaar || []).length) {
      koppen.push(['Onleesbare waarde in de omgeving', (v.onleesbaar || []).join(', '), 'oranje']);
    }
    if ((v.afwijkend || []).length) {
      koppen.push(['Wijkt af van de standaard', (v.afwijkend || []).join(', '), 'oranje']);
    }
    if (koppen.length) {
      vak.appendChild(tabel(['Let op', 'Welke vlaggen'],
        koppen.map(([k, w, soort]) => [merk(k, soort), w])));
    }

    vak.appendChild(tabel(
      ['Onderdeel (§57)', 'Stand', 'Herkomst', 'Variabele', 'Wat UIT doet'],
      lijst.map((x) => {
        const stand = el('div', 'bh-cel-actie');
        stand.appendChild(merk(x.aan ? 'aan' : 'uit', x.aan ? 'groen' : 'grijs'));
        if (x.publiek) stand.appendChild(merk('publiek', x.aan ? 'rood' : 'oranje'));
        const herkomst = x.bron === 'standaard_na_afwijzing'
          ? 'onleesbaar — teruggevallen op de standaard'
          : x.bron;
        return [
          x.onderdeel,
          stand,
          herkomst,
          /* GEEN WAARDE, ALLEEN DE NAAM. Dezelfde regel als in de
             bronnentabel, die per bron uitsluitend meldt OF het secret
             aanwezig is. */
          `${x.omgeving}=${x.aan ? 'aan' : 'uit'}`,
          String(x.wat_uit_doet || '—').slice(0, 220),
        ];
      }),
      { leeg: 'er zijn geen vlaggen gemeld' },
    ));
    if (v.toelichting) vak.appendChild(el('p', 'bh-lead', v.toelichting));
  }

  /* ==========================================================================
     DE MONITORING — §9, DE ALARMWACHT
     --------------------------------------------------------------------------
     DE GRENS STAAT NAAST DE STAND, en dat is hier geen opmaak. 'geen alarm'
     zonder de grens is geen mededeling: een wachtrij van 24 taken is in orde
     bij een grens van 25 en een storing bij een grens van 10. Een beheerder
     die zich afvraagt waarom er niets is gemeld, hoort dat hier te kunnen
     nazien in plaats van in de code.

     DRIE MERKJES, want `null` is NIET GEMETEN. Een proces zonder wachtrij
     meldt niet dat de rij in orde is.
     ======================================================================== */
  function tekenAlarm(a) {
    const vak = $('#alarm');
    vak.replaceChildren();

    const bewakingen = Array.isArray(a.bewakingen) ? a.bewakingen : [];
    const nietGemeten = Array.isArray(a.niet_gemeten) ? a.niet_gemeten : [];
    $('#alarm-telling').textContent = a.alarm === true
      ? `ALARM — ${(a.redenen || []).length} storing(en)`
      : (a.alarm === false ? 'geen alarm' : 'niet gemeten');

    const kop = el('div', 'bh-cel-actie');
    kop.appendChild(merk(
      jaNee(a.alarm, { ja: 'alarm', nee: 'geen alarm', onbekend: 'niet gemeten' }),
      a.alarm === true ? 'rood' : (a.alarm === false ? 'groen' : 'oranje'),
    ));
    /* DE BESTEMMING, want een alarm zonder bestemming is een voorbereide
       melding en geen verstuurde. Dat onderscheid hoort op het scherm. */
    kop.appendChild(merk(
      a.bestemming_gezet ? 'bestemming gezet' : `${a.bestemmingsvariabele || 'ALARM_ONTVANGER'} ontbreekt`,
      a.bestemming_gezet ? 'groen' : 'oranje',
    ));
    if (nietGemeten.length) {
      kop.appendChild(el('span', 'bh-waarom', `niet gemeten: ${nietGemeten.join(', ')}`));
    }
    vak.appendChild(kop);

    vak.appendChild(tabel(
      ['Bewaking', 'Stand', 'Waarom'],
      bewakingen.map((b) => [
        b.bewaking,
        merk(
          jaNee(b.alarm, { ja: 'ALARM', nee: 'in orde', onbekend: 'niet gemeten' }),
          b.alarm === true ? 'rood' : (b.alarm === false ? 'groen' : 'oranje'),
        ),
        String(b.waarom || '—').slice(0, 260),
      ]),
      { leeg: 'er is geen bewaking gemeld' },
    ));

    /* DE GRENZEN MET HUN GROND. §9 vraagt deze configureerbaar te maken; dan
       hoort ook leesbaar te zijn waarom zij staan waar zij staan. */
    const gronden = Array.isArray(a.grensgronden) ? a.grensgronden : [];
    const nu = a.grenzen && typeof a.grenzen === 'object' ? a.grenzen : {};
    vak.appendChild(tabel(
      ['Grens', 'Nu', 'Wat zij begrenst', 'Waarom deze waarde'],
      gronden.map((g) => [g.naam, nl(nu[g.naam]), g.wat, String(g.grond || '—').slice(0, 300)]),
      { leeg: 'er zijn geen grenzen gemeld' },
    ));

    if (a.toelichting) vak.appendChild(el('p', 'bh-lead', a.toelichting));
  }

  /* ==========================================================================
     DE BEVEILIGINGSSTATUS — §42, HET GAT G-980d850b
     --------------------------------------------------------------------------
     'Beveiligingsstatus' is een van de dertien grootheden van §42 en bestond
     nergens: het woord `beveilig` kwam in api/rapport/beheer.js precies één
     keer voor, in een KOPTEKST. De sonde van dat gat snijdt commentaar weg
     voordat zij meet, en daarom stond hij terecht open.

     DRIE MERKJES EN NIET TWEE, en dat is hier het hele punt. `null` is NIET
     GEMETEN: een server zonder CRM-adapter kan niet zeggen of er leads worden
     geregistreerd, en dat als 'nee' tonen zou van een afwezige laag een
     storing maken. `jaNee()` bestaat op dit scherm al precies daarvoor.

     DE BLOKKERENDE POST STAAT BOVENAAN EN NIET OP ZIJN PLAATS IN DE LIJST.
     Zonder `RAPPORT_UITGIFTE_SLEUTEL` komt er geen rapportage bij een
     aanvrager — dat is geen detail onderaan een tabel maar de eerste vraag van
     een beheerder die zich afvraagt waarom er niets aankomt.
     ======================================================================== */
  function tekenBeveiliging(b) {
    const vak = $('#beveiliging');
    vak.replaceChildren();

    const posten = Array.isArray(b.posten) ? b.posten : [];
    const aandacht = Array.isArray(b.aandacht) ? b.aandacht : [];
    const nietGemeten = Array.isArray(b.niet_gemeten) ? b.niet_gemeten : [];
    $('#beveiliging-telling').textContent = `${b.stand || '—'}`
      + `${aandacht.length ? ` — ${aandacht.length} met aandacht` : ''}`;

    /* DE SAMENVATTING, met de uitgiftevraag erbij. */
    const kop = el('div', 'bh-cel-actie');
    kop.appendChild(merk(
      String(b.stand || 'onbekend').toLowerCase().replace(/_/g, ' '),
      b.stand === 'GOED' ? 'groen' : (b.stand === 'AANDACHT' ? 'rood' : 'oranje'),
    ));
    kop.appendChild(merk(
      b.uitgifte_mogelijk === false ? 'uitgifte GEBLOKKEERD' : 'uitgifte mogelijk',
      b.uitgifte_mogelijk === false ? 'rood' : 'groen',
    ));
    if (nietGemeten.length) {
      kop.appendChild(el('span', 'bh-waarom', `${nietGemeten.length} post(en) niet gemeten in deze opstelling`));
    }
    vak.appendChild(kop);

    vak.appendChild(tabel(
      ['Post (§42)', 'Stand', 'Variabele', 'Waarom'],
      posten.map((p) => {
        const stand = el('div', 'bh-cel-actie');
        stand.appendChild(merk(
          jaNee(p.stand, { ja: 'in orde', nee: 'aandacht', onbekend: 'niet gemeten' }),
          p.stand === true ? 'groen' : (p.stand === false ? 'rood' : 'oranje'),
        ));
        if (p.blokkeert_uitgifte === true) stand.appendChild(merk('blokkeert uitgifte', 'rood'));
        if (Array.isArray(p.lijst) && p.lijst.length) {
          stand.appendChild(el('span', 'bh-waarom', p.lijst.join(', ')));
        }
        return [
          p.naam,
          stand,
          /* GEEN WAARDE, ALLEEN DE NAAM — dezelfde regel als in de
             vlaggen- en de bronnentabel hierboven. */
          p.variabele || '—',
          String(p.waarom || '—').slice(0, 260),
        ];
      }),
      { leeg: 'er is geen beveiligingspost gemeld' },
    ));

    /* DE GEHEIMEN, UITSLUITEND ALS AANWEZIGHEID. §18: geen secret in een
       rapportage. Deze tabel is de verklaring onder de posten hierboven —
       zonder RESEND_API_KEY kan de mailadapter niet live staan, en dat is in
       een testopstelling volkomen in orde. */
    if (Array.isArray(b.geheimen) && b.geheimen.length) {
      vak.appendChild(tabel(
        ['Omgevingsvariabele', 'Gezet'],
        b.geheimen.map((g) => [g.naam, jaNee(g.gezet)]),
      ));
    }

    if (b.toelichting) vak.appendChild(el('p', 'bh-lead', b.toelichting));
  }

  /* ==========================================================================
     DE SYNCHRONISATIELAAG — HET GAT G-4f531efe
     --------------------------------------------------------------------------
     `scripts/sync/scheduler/lagen.mjs` berekende de volledige operationele
     staat per cyclus en schreef hem naar `dashboardstaat.json`; de kop van dat
     bestand zei zelf dat geen route en geen scherm hem las. Dit paneel is de
     leeskant van die route.

     'NIET GEMETEN' IS EEN EIGEN UITKOMST MET EEN REDEN. Nul cycli en 'er is
     geen werkmap in deze werkboom' zijn twee verschillende mededelingen, en
     alleen de tweede vraagt een `grondleg`.

     DE VLAG STAAT ERBIJ, want zonder haar is 'de laatste cyclus is van vorige
     week' niet te onderscheiden van 'de automatische synchronisatie staat
     uit'. Dat tweede is een besluit en geen storing.
     ======================================================================== */
  function tekenSynchronisaties(s) {
    const vak = $('#synchronisaties');
    vak.replaceChildren();

    if (s.vlag) {
      const v = el('div', 'bh-cel-actie');
      v.appendChild(merk(s.vlag.aan ? 'automatische synchronisatie: aan' : 'automatische synchronisatie: uit',
        s.vlag.aan ? 'groen' : 'grijs'));
      v.appendChild(el('span', 'bh-waarom', `${s.vlag.omgeving} — herkomst ${s.vlag.bron}`));
      vak.appendChild(v);
    }

    if (!s.gemeten) {
      $('#synchronisaties-telling').textContent = 'niet gemeten';
      vak.appendChild(merk('niet gemeten', 'oranje'));
      vak.appendChild(el('p', 'bh-waarom', s.waarom || 'geen reden opgegeven'));
      vak.appendChild(el('p', 'bh-waarom', `gezocht in: ${s.bron || s.werkmap || '—'}`));
      return;
    }

    const st = s.staat || {};
    const c = st.laatste_cyclus;
    const vol = st.volgende_synchronisatie || {};
    $('#synchronisaties-telling').textContent = c ? `laatste cyclus ${c.oordeel || '—'}` : 'nog geen cyclus';

    vak.appendChild(tabel(
      ['Gegeven', 'Waarde'],
      [
        ['Momentopname bevestigd', klok(st.bevestigd)],
        ['Laatste cyclus', c ? c.cyclus : 'nog geen cyclus geschreven'],
        ['Oordeel', c ? c.oordeel : '—'],
        ['Duur', c && typeof c.duur_ms === 'number' ? duur(c.duur_ms) : '—'],
        ['Taken aangeboden', c ? nl(c.aangeboden) : '—'],
        ['Taken mislukt', c ? nl(c.mislukt) : '—'],
        ['Verzoeken naar buiten', c ? nl(c.verzoeken_naar_buiten) : '—'],
        ['Overgeslagen — opgegeven', c ? nl(c.overgeslagen_opgegeven) : '—'],
        ['Overgeslagen — wachtend', c ? nl(c.overgeslagen_wachtend) : '—'],
        /* ONDERBROKEN TAKEN APART. Een taak op ONDERBROKEN is de handtekening
           van een weggevallen proces, en die hoort een beheerder te zien
           zonder de taakstaat te openen. */
        ['Onderbroken taken', nl(st.onderbroken)],
        ['Dode letters', st.dode_letters ? nl(st.dode_letters.length) : '—'],
        /* ======================================================================
           §42 'VOLGENDE GEPLANDE SYNCHRONISATIE'
           ----------------------------------------------------------------------
           DE EERSTVOLGENDE STAAT IN `eerstvolgende` EN NIET IN `moment`. Deze
           regel las eerst `vol.moment`, en dat veld bestaat uitsluitend PER
           BRON (`volgende_synchronisatie.per_bron.<bron>.moment`). Gemeten in
           een echte browser: de rij stond daardoor op '—' terwijl de
           momentopname een eerstvolgend moment van 1 januari 2027 voor `cbs`
           droeg. Een veldnaam die net niet bestaat levert `undefined` op, en
           `undefined` leest als 'niet gemeten' — precies de leesfout die dit
           scherm elders met `jaNee()` voorkomt.

           ER STAAT MET OPZET GEEN AFTELLING BIJ. Een duur verandert elke
           milliseconde en zou deze momentopname elke cyclus een nieuwe hash
           geven; de kop van lagen.mjs legt dat uit.

           EN HET AANTAL ZONDER MOMENT STAAT ERNAAST. 'de eerstvolgende is over
           een maand' zonder 'en zes bronnen zijn nog nooit gesynchroniseerd'
           is een halve mededeling. */
        ['Volgende geplande synchronisatie', vol.eerstvolgende?.moment
          ? `${klok(vol.eerstvolgende.moment)} — ${vol.eerstvolgende.bron} (${vol.eerstvolgende.grond})`
          : (vol.eerstvolgende_waarom || '—')],
        ['Bronnen met een gepland moment', nl(vol.met_moment)],
        ['Bronnen zonder moment', vol.zonder_moment
          ? Object.entries(vol.zonder_moment).filter(([, n]) => n > 0)
            .map(([k, n]) => `${k}: ${n}`).join(', ') || 'geen'
          : '—'],
        ['Herkansingsladder gelezen', jaNee(vol.ladder_gelezen)],
      ],
    ));

    if (st.dode_letters && st.dode_letters.length) {
      vak.appendChild(tabel(['Bron', 'Soort', 'Waarom'],
        st.dode_letters.map((d) => [d.bron, d.soort, d.waarom || '—'])));
    }

    /* DE DRIE AFGELEIDE LAGEN. Zij staan in dezelfde momentopname en horen
       hier: 'Gegevensdekking' en 'SEO-publicatiepoorten' van §42 komen
       hiervandaan en bestonden op dit scherm niet. */
    const geo = st.geografie || {};
    const seo = st.seo_kandidaten || {};
    const auth = st.authority_producten || {};
    const prof = st.rapportageprofielen || {};
    vak.appendChild(tabel(
      ['Afgeleide laag', 'Stand'],
      [
        ['Geografische dekking', geo.waarom
          || `${nl(geo.profielen)} profielen van ${nl(geo.gemeenten_in_register)} gemeenten, `
            + `${nl(geo.zonder_profiel)} zonder profiel`],
        ['SEO-kandidaten', seo.waarom || `${nl(seo.kandidaten)} kandidaten, ${nl(seo.indexeerbaar)} indexeerbaar`],
        ['Authority-producten', auth.waarom || `${nl(auth.producten)} producten, poort ${auth.poort || '—'}`],
        ['Rapportageprofielen', `${nl(prof.aangemeld)} aangemeld, ${nl(prof.berekend)} berekend, ${nl(prof.uitgegeven)} uitgegeven`],
      ],
    ));

    if (s.toelichting) vak.appendChild(el('p', 'bh-lead', s.toelichting));
  }

  /* ============================================================================
     DE COMMERCIËLE KETEN NA DE RAPPORTAGE
     ----------------------------------------------------------------------------
     §39 t/m §42: dit hoort IN het bestaande beveiligde dashboard en niet in een
     apart scherm. De gegevens komen van `/api/intern/beheer/niveaus`, achter
     dezelfde sleutel als de rest van dit scherm.

     WAAROM DE OVERGANGSTABEL ERBIJ STAAT. Een beheerder ziet straks een dossier
     dat vastzit en wil weten waarom. De voorwaarde per overgang is het antwoord,
     en die staat in de laag zelf — niet in een handleiding die veroudert. Een
     knop die grijs blijft zonder uitleg, is een knop waar iemand op blijft
     klikken.

     DE OFFERTEKOLOM IS ER IN DEZE RONDE BIJ GEKOMEN. `offerte_overdracht` sluit
     de attributieketen — zij draagt de herkomst-URL van de aanvraag — en werd
     door dit scherm niet gelezen. Daarmee was de vraag "welk dossier heeft een
     offerte gekregen" vanaf het dashboard niet te beantwoorden.
     ========================================================================== */
  function tekenKeten(k) {
    const kpi = $('#keten-kpi');
    kpi.replaceChildren();
    const dossiers = k.dossiers || [];
    const vastgelegd = dossiers.filter((d) => d.aangelegd).length;
    const metOfferte = dossiers.filter((d) => d.offerte_overdracht).length;
    const perNiveau = k.verdeling?.per_niveau || {};
    for (const [label, waarde, onder] of [
      ['Dossiers', nl(dossiers.length), `${nl(vastgelegd)} vastgelegd`],
      ['Niveau 1', nl(perNiveau['1'] || 0), 'eerste energieanalyse'],
      ['Niveau 2', nl(perNiveau['2'] || 0), 'individuele verdieping'],
      ['Niveau 3', nl(perNiveau['3'] || 0), 'businesscase'],
      ['Met offerte-overdracht', nl(metOfferte), 'de attributieketen is gesloten'],
      ['Gegevenssoorten', nl(k.gegevenssoorten), 'die niveau 2 kent'],
    ]) {
      const v = el('div', 'bh-kpi-vak');
      v.appendChild(el('span', 'bh-kpi-waarde', waarde));
      v.appendChild(el('span', 'bh-kpi-label', label));
      if (onder) v.appendChild(el('span', 'bh-kpi-onder', onder));
      kpi.appendChild(v);
    }

    $('#keten-telling').textContent = `${nl(dossiers.length)} dossier(s)`;

    const vak = $('#keten');
    vak.replaceChildren();
    if (k.verdeling?.waarschuwing) {
      vak.appendChild(el('p', 'bh-waarschuwing', k.verdeling.waarschuwing));
    }
    vak.appendChild(tabel(
      ['Rapportage', 'Gesprek', 'Niveau', 'Gegevens', 'Toegewezen aan', 'Offerte', 'Vastgelegd', ''],
      dossiers.map((d) => {
        const open = el('button', 've-btn bh-klein', 'Open');
        open.addEventListener('click', () => opendossier(d.rapport_id));
        const o = d.offerte_overdracht;
        return [
          d.rapport_id,
          /* De kleuren komen uit beheer.css: groen, oranje, rood, grijs. Een
             vijfde naam levert een merkje zonder stijl op, en dat valt niet op. */
          merk(d.gesprek, ({
            AFGEWEZEN: 'rood',
            AFGEROND: 'groen',
            OFFERTE_IN_VOORBEREIDING: 'groen',
            BUSINESSCASE_GEREED: 'groen',
            ANALYSE_GEREED: 'oranje',
            GEGEVENS_ONTVANGEN: 'oranje',
            UITGENODIGD_VOOR_GEGEVENS: 'oranje',
          })[d.gesprek] || 'grijs'),
          d.niveaulabel ? `${d.niveau} — ${d.niveaulabel}` : String(d.niveau),
          nl(d.gegevens_gereed),
          d.toegewezen_aan || '—',
          o ? `${nl(o.regels)} regel(s) · ${o.herkomst_url || 'geen herkomst'}` : 'nog niet',
          d.aangelegd ? 'ja' : 'nog niet',
          open,
        ];
      }),
      { leeg: 'er zijn nog geen verstrekte rapportages' },
    ));
    if (k.toelichting) vak.appendChild(el('p', 'bh-lead', k.toelichting));
  }

  function tekenOvergangen(k) {
    const vak = $('#overgangen');
    vak.replaceChildren();
    const rijen = [];
    for (const [van, naar] of Object.entries(k.overgangen || {})) {
      if (!naar.length) {
        rijen.push([van, '— eindstand —', 'van hier gaat het gesprek nergens meer naartoe']);
        continue;
      }
      for (const o of naar) rijen.push([van, o.naar, o.voorwaarde || 'geen voorwaarde']);
    }
    vak.appendChild(tabel(['Van', 'Naar', 'Voorwaarde'], rijen, { leeg: 'geen overgangen gevonden' }));
  }

  /* ==========================================================================
     HET GEOPENDE DOSSIER — §41, en dit was de grootste dode laag
     --------------------------------------------------------------------------
     GEMETEN: `/niveaus/:id` werd door dit scherm NOOIT opgevraagd. Daarmee
     waren `nog_nodig`, `ontsluit_nog`, `volgende_stappen`, `reviews` en
     `heeft_businesscase` vanaf het dashboard onbereikbaar — vijf velden die de
     route al teruggaf en waarvan de toetsen groen stonden.

     ELKE KNOP ZEGT WAAROM HIJ NIET MAG. `volgende_stappen` draagt per overgang
     `kan` en `waarom`; een knop die niet mag, staat uit mét die reden erbij.
     Dat is de hele reden dat de route die reden teruggeeft.
     ======================================================================== */
  function tekenDossier(id, stand, detail) {
    const vak = $('#dossier');
    vak.replaceChildren();
    $('#dossier-telling').textContent = id;

    vak.appendChild(tabel(['Gegeven', 'Waarde'], [
      ['Rapportage', id],
      ['Gesprek', stand.gesprek],
      ['Niveau', stand.niveaulabel ? `${stand.niveau} — ${stand.niveaulabel}` : nl(stand.niveau)],
      ['Vastgelegd dossier', jaNee(detail.vastgelegd)],
      ['Businesscase vastgelegd', jaNee(stand.heeft_businesscase)],
      ['Toegewezen aan', stand.toegewezen_aan || '—'],
      ['Technische review', stand.reviews?.technisch
        ? `${stand.reviews.technisch.door} · ${jaNee(stand.reviews.technisch.akkoord, { ja: 'akkoord', nee: 'niet akkoord' })}`
        : 'nog niet'],
      ['Financiële review', stand.reviews?.financieel
        ? `${stand.reviews.financieel.door} · ${jaNee(stand.reviews.financieel.akkoord, { ja: 'akkoord', nee: 'niet akkoord' })}`
        : 'nog niet'],
    ]));

    vak.appendChild(el('h3', 'bh-subkop', 'Nog nodig voor het volgende niveau'));
    vak.appendChild(tabel(['Gegeven', 'Waarvoor'],
      (stand.nog_nodig || []).map((n) => [
        typeof n === 'string' ? n : (n.sleutel || n.naam || JSON.stringify(n)),
        typeof n === 'string' ? '—' : (n.waarvoor || n.label || '—'),
      ]),
      { leeg: 'er is niets meer nodig voor het volgende niveau' }));

    vak.appendChild(el('h3', 'bh-subkop', 'Wat één gegeven nog ontsluit'));
    vak.appendChild(tabel(['Gegeven', 'Ontsluit'],
      Object.entries(stand.ontsluit_nog || {}).map(([k, v]) => [
        k, Array.isArray(v) ? v.join(', ') : String(v),
      ]),
      { leeg: 'geen enkel gegeven ontsluit nu nog iets nieuws' }));

    vak.appendChild(el('h3', 'bh-subkop', 'Technische vervolgstappen'));
    vak.appendChild(tabel(['Naar', 'Kan nu', 'Waarom niet'],
      (stand.volgende_stappen || []).map((s) => [
        s.naar,
        merk(jaNee(s.kan, { ja: 'ja', nee: 'nee' }), s.kan ? 'groen' : 'grijs'),
        s.waarom || '—',
      ]),
      { leeg: 'van deze toestand gaat het gesprek nergens meer naartoe' }));
  }

  /* ==========================================================================
     DE ACTIES OP HET GEOPENDE DOSSIER — §41
     --------------------------------------------------------------------------
     Zeven mutatieroutes stonden achter dezelfde grendel en werden door dit
     scherm niet aangeroepen. Hier staan ze, elk met de velden die de route
     werkelijk valideert — niet meer, want een veld dat de route negeert, wekt
     de verwachting dat het iets doet.

     ER GAAT GEEN CONTACTGEGEVEN MEE. De opslag van een rapportage draagt er
     geen, en dit scherm vraagt er geen. Een opvolgactie die een adres nodig
     heeft, wordt dus geweigerd mét die reden — en dat is eerlijker dan een
     veld waarin iemand hier een adres gaat typen.
     ======================================================================== */
  function veld(naam, label, { soort = 'text', opties = null, waarde = '' } = {}) {
    const wrap = el('label', 'bh-veld-klein');
    wrap.appendChild(el('span', null, label));
    let invoer;
    if (opties) {
      invoer = el('select');
      for (const o of opties) invoer.appendChild(el('option', null, o));
    } else {
      invoer = el('input');
      invoer.type = soort;
      invoer.value = waarde;
      invoer.autocomplete = 'off';
    }
    invoer.dataset.veld = naam;
    wrap.appendChild(invoer);
    return { wrap, invoer };
  }

  function actieblok(kop, uitleg, velden, knoptekst, bouwLichaam, pad) {
    const blok = el('div', 'bh-actie');
    blok.appendChild(el('h4', 'bh-subkop', kop));
    if (uitleg) blok.appendChild(el('p', 'bh-waarom', uitleg));
    const invoeren = {};
    for (const v of velden) {
      blok.appendChild(v.wrap);
      invoeren[v.invoer.dataset.veld] = v.invoer;
    }
    const knop = el('button', 've-btn bh-klein', knoptekst);
    knop.addEventListener('click', () => {
      const lees = (n) => (invoeren[n] ? invoeren[n].value.trim() : '');
      muteer(pad(lees), bouwLichaam(lees), knop);
    });
    blok.appendChild(knop);
    return blok;
  }

  function tekenDossieracties(id, k, opvolging) {
    const vak = $('#dossier-acties');
    vak.replaceChildren();

    vak.appendChild(actieblok(
      'Toestand verzetten',
      'De route weigert met 409 als de overgang niet mag, en noemt de voorwaarde uit de tabel.',
      [veld('naar', 'Naar', { opties: k.toestanden || [] }),
        veld('waarom', 'Waarom'),
        veld('toegewezen_aan', 'Toewijzen aan'),
        veld('door', 'Door')],
      'Verzet',
      (lees) => ({
        naar: lees('naar'), waarom: lees('waarom') || null,
        toegewezen_aan: lees('toegewezen_aan') || null, door: lees('door') || null,
      }),
      () => `/niveaus/${id}/verzet`,
    ));

    vak.appendChild(actieblok(
      'Een gegeven aanleveren',
      'Alleen een sleutel die niveau 2 kent. Versies worden nooit overschreven.',
      [veld('sleutel', 'Gegevenssoort', { opties: k.gegevenssleutels || [] }),
        veld('waarde', 'Waarde'),
        veld('door', 'Door')],
      'Leg vast',
      (lees) => ({ sleutel: lees('sleutel'), waarde: lees('waarde'), door: lees('door') || null }),
      () => `/niveaus/${id}/gegeven`,
    ));

    vak.appendChild(actieblok(
      'Review vastleggen',
      'Een review zonder naam is geen review; dat weigert de laag zelf.',
      [veld('soort', 'Soort', { opties: ['technisch', 'financieel'] }),
        veld('door', 'Door'),
        veld('bevinding', 'Bevinding'),
        veld('akkoord', 'Akkoord', { opties: ['nee', 'ja'] })],
      'Leg review vast',
      (lees) => ({
        soort: lees('soort'), door: lees('door'),
        bevinding: lees('bevinding') || null, akkoord: lees('akkoord') === 'ja',
      }),
      () => `/niveaus/${id}/review`,
    ));

    vak.appendChild(actieblok(
      'Businesscase vaststellen',
      'Wat wordt vastgelegd is de samenvatting MET de prijsversie, zodat navraagbaar blijft onder '
      + 'welke prijzen welk bedrag is afgegeven.',
      [veld('door', 'Door')],
      'Stel vast',
      (lees) => ({ door: lees('door') }),
      () => `/niveaus/${id}/businesscase`,
    ));

    vak.appendChild(actieblok(
      'Offerte-overdracht bouwen',
      'Hij BOUWT en geeft terug; hij zet niets in een CRM en verstuurt niets.',
      [veld('deal', 'Dealaanduiding'), veld('door', 'Door')],
      'Bouw overdracht',
      (lees) => ({ deal: lees('deal') || null, door: lees('door') }),
      () => `/niveaus/${id}/offerte`,
    ));

    /* ==========================================================================
       DE COMMERCIËLE UITKOMST — §54, 'TOT GEWONNEN OPDRACHT'
       --------------------------------------------------------------------------
       TWEE STAPPEN EN NIET ÉÉN, en dat is met opzet: dit blok LEGT DE UITKOMST
       VAST en verzet de stand niet. De overgang naar GEWONNEN of VERLOREN gaat
       daarna langs 'Toestand verzetten', dus langs `mag()` — de enige poort.
       Eén knop die beide doet, zou die poort omzeilen.

       DE OPDRACHTWAARDE IS VERPLICHT BIJ GEWONNEN. Zonder bedrag is 'gewonnen'
       een vinkje en niet de meting waar §54 om vraagt; de route weigert nul
       euro met een eigen reden, en die reden komt via `muteer()` op het scherm.
       ======================================================================== */
    vak.appendChild(actieblok(
      'Commerciële uitkomst vastleggen',
      'GEWONNEN vraagt een opdrachtwaarde exclusief btw; VERLOREN vraagt een reden. Dit legt het '
      + 'feit vast — de stand verzetten doet u daarna hierboven, langs de overgangstabel.',
      [veld('soort', 'Uitkomst', { opties: ['GEWONNEN', 'VERLOREN'] }),
        veld('opdrachtwaarde_excl', 'Opdrachtwaarde excl. btw', { soort: 'number' }),
        veld('reden', 'Reden (bij verloren)'),
        veld('door', 'Door')],
      'Leg uitkomst vast',
      (lees) => ({
        soort: lees('soort'),
        door: lees('door'),
        /* EEN LEEG VELD IS `null` EN NIET `0`. Zou hier `Number('')` staan,
           dan wordt een leeg veld nul en weigert de route met de reden 'nul
           euro' in plaats van met 'er is geen bedrag opgegeven'. Dat zijn twee
           verschillende fouten en de verkoper moet de juiste zien. */
        opdrachtwaarde_excl: lees('opdrachtwaarde_excl') === '' ? null : Number(lees('opdrachtwaarde_excl')),
        reden: lees('reden') || null,
      }),
      () => `/niveaus/${id}/uitkomst`,
    ));

    /* ----------------------------------------------------- de opvolgacties */
    const blok = el('div', 'bh-actie');
    blok.appendChild(el('h4', 'bh-subkop', 'Commerciële opvolging'));
    if (!opvolging) {
      blok.appendChild(el('p', 'bh-waarom', 'het opvolgplan is niet opgehaald'));
    } else {
      const plan = opvolging.plan || {};
      blok.appendChild(el('p', 'bh-waarom', opvolging.waarom_mail_kan_ontbreken || ''));
      const naam = veld('door', 'Door');
      blok.appendChild(naam.wrap);
      blok.appendChild(tabel(['Bak', 'Actie', 'Waarom / wanneer', ''], [
        ...(plan.open || []).map((a) => {
          const knop = el('button', 've-btn bh-klein', 'Voer uit');
          knop.addEventListener('click', () => muteer(
            `/niveaus/${id}/opvolging`, { actie: a.actie, door: naam.invoer.value.trim() }, knop,
          ));
          return ['open', a.actie, a.aanleiding || '—', knop];
        }),
        ...(plan.wacht || []).map((a) => ['wacht', a.actie, a.klaarOp ? klok(a.klaarOp) : '—', '']),
        ...(plan.geblokkeerd || []).map((a) => ['geblokkeerd', a.actie, a.waarom || '—', '']),
        ...(plan.gemist || []).map((a) => ['gemist', a.actie, a.aanleiding || '—', '']),
        ...(plan.gedaan || []).map((a) => ['gedaan', a.actie, klok(a.op), '']),
      ], { leeg: 'er staat geen opvolging open voor dit dossier' }));

      /* ======================================================================
         DE MISLUKTE OPVOLGING — G-b6bdba8e
         ----------------------------------------------------------------------
         `openstaandeFouten()` in api/rapport/opvolging.js had geen aanroeper
         buiten zijn eigen toets, terwijl de kop van die module hem opvoert als
         de plek waar mislukkingen zichtbaar worden. Een mislukte mail of
         CRM-doorgifte stond in het grootboek op schijf en nergens voor een
         mens.

         DE LEGE STAAT DRAAGT ZIJN REDEN. De route levert
         `waarom_geen_openstaande_fouten` mee; zonder die regel leest een leeg
         vak als een mislukte meting in plaats van als 'er is nog niets
         afgegaan dat kon mislukken'.
         ==================================================================== */
      const fouten = opvolging.openstaande_fouten || [];
      blok.appendChild(el('h4', 'bh-subkop', 'Opvolging die niet lukte'));
      if (!fouten.length && opvolging.waarom_geen_openstaande_fouten) {
        blok.appendChild(el('p', 'bh-waarom', opvolging.waarom_geen_openstaande_fouten));
      }
      blok.appendChild(tabel(['Actie', 'Wanneer', 'Kanaal', 'Waarom het niet lukte'],
        fouten.map((r) => [
          r.actie || '—',
          r.op ? klok(r.op) : '—',
          r.kanaal || '—',
          merk(r.waarom || r.fout || 'geen reden vastgelegd', 'rood'),
        ]),
        { leeg: 'geen enkele afgegane opvolgactie is mislukt' }));
    }
    vak.appendChild(blok);
  }

  /* ------------------------------------------------------------------ acties */
  async function herkans(id, knop) {
    knop.disabled = true;
    knop.textContent = 'bezig…';
    try {
      await haal('/herkans', { method: 'POST', body: JSON.stringify({ rapport_id: id }) });
      await laad();
    } catch (e) {
      knop.disabled = false;
      knop.textContent = 'Herkans';
      const m = el('span', 'bh-waarom', e.message);
      knop.parentNode.appendChild(m);
    }
  }

  /** De uitzonderingenrij: de ORIGINELE taak terug in de rij. */
  async function biedOpnieuw(id, knop) {
    knop.disabled = true;
    knop.textContent = 'bezig…';
    try {
      await haal('/herkans-uitzondering', { method: 'POST', body: JSON.stringify({ rapport_id: id }) });
      await laad();
    } catch (e) {
      knop.disabled = false;
      knop.textContent = 'Opnieuw aanbieden';
      knop.parentNode.appendChild(el('span', 'bh-waarom', e.message));
    }
  }

  /**
   * ÉÉN WEG VOOR ELKE MUTATIE.
   *
   * Zet de knop uit, stuurt het verzoek, haalt het dossier opnieuw op en zet
   * de REDEN van een weigering op het scherm. De route antwoordt 409 bij een
   * overgang die niet mag en 422 bij een veld dat niet klopt; beide dragen een
   * `waarom`, en dat is precies wat hier wordt getoond.
   */
  async function muteer(pad, lichaam, knop) {
    const melding = $('#dossier-melding');
    const oud = knop.textContent;
    knop.disabled = true;
    knop.textContent = 'bezig…';
    melding.textContent = '';
    melding.className = 'bh-melding';
    try {
      const uit = await haal(pad, { method: 'POST', body: JSON.stringify(lichaam) });
      melding.textContent = `gelukt: ${pad}`;
      melding.className = 'bh-melding';
      if (uit?.dekking?.telling) {
        melding.textContent = `gelukt: ${pad} — ${uit.dekking.telling} onderwerp(en) gewaardeerd`;
      }
      if (geopend) await opendossier(geopend);
      await laad();
    } catch (e) {
      melding.textContent = e.message;
      melding.className = 'bh-melding is-fout';
    } finally {
      knop.disabled = false;
      knop.textContent = oud;
    }
  }

  /** Eén dossier openen: de stand, de acties en het opvolgplan. */
  async function opendossier(id) {
    geopend = id;
    await paneel('#dossier', async (vak) => {
      const detail = await haal(`/niveaus/${id}`);
      /* Het rapport zelf erbij: de poortbevindingen en de modulestanden staan
         in de meta en niet in de dossierstand. */
      let meta = null;
      try { meta = await haal(`/rapportage/${id}`); } catch { meta = null; }
      tekenDossier(id, detail.stand || {}, detail);
      if (meta?.rapportage) {
        vak.appendChild(el('h3', 'bh-subkop', 'Modules van deze rapportage'));
        vak.appendChild(tabel(['Module', 'Status', 'Waarom'],
          (meta.rapportage.modules || []).map((m) => [
            m.naam || m.sleutel, merk(m.status, m.status === 'GEREED' ? 'groen' : 'oranje'), m.waarom || '—',
          ]),
          { leeg: 'deze rapportage draagt geen modulestanden' }));
      }
      let opvolging = null;
      try { opvolging = await haal(`/niveaus/${id}/opvolging`); } catch (e) { opvolging = null; void e; }
      tekenDossieracties(id, gegevens?.keten || {}, opvolging);
    });
  }

  async function laad() {
    const d = await haal('/overzicht');
    gegevens = d;
    $('#gemeten').textContent = `bijgewerkt ${klok(d.gemeten_op)}`;
    tekenKpi(d);
    tekenWachtrij(d);
    tekenAandacht(d);
    tekenRapportages(d);
    await paneel('#congestie', () => { tekenCongestie(d.congestie); });
    await paneel('#adapters', () => { tekenAdapters(d.adapters); });

    /* ELK PANEEL APART, en een fout daarin mag de rest van het scherm niet
       omleggen. Een beheerder die de wachtrij wil zien omdat er iets misgaat,
       hoort niet op een leeg scherm te kijken omdat één paneel struikelt. */
    await paneel('#bronnen', async () => {
      const b = await haal('/bronnen');
      /* `d.bronnen.overzicht` is de GEMETEN stand per bron en kwam al in deze
         lading binnen; dit scherm gooide hem weg en toonde in plaats daarvan
         alleen de beleidsfrequentie uit het register. */
      const gemeten = d.bronnen ? d.bronnen.overzicht : [];
      tekenBronnen({ register: b.bronnen || [], overzicht: gemeten || [] });
    });

    await paneel('#uitzonderingen', async () => {
      tekenUitzonderingen(await haal('/uitzonderingen'));
    });

    await paneel('#kansen', async () => {
      tekenKansen(await haal('/kansen'));
    });

    await paneel('#netbeheerders', async () => {
      tekenNetbeheerders(await haal('/netbeheerders'));
    });

    await paneel('#vlaggen', async () => {
      tekenVlaggen(await haal('/vlaggen'));
    });

    await paneel('#alarm', async () => {
      tekenAlarm(await haal('/alarm'));
    });

    await paneel('#beveiliging', async () => {
      tekenBeveiliging(await haal('/beveiliging'));
    });

    await paneel('#synchronisaties', async () => {
      tekenSynchronisaties(await haal('/synchronisaties'));
    });

    await paneel('#onderdelen', async () => {
      tekenOnderdelen(await haal('/onderdelen'));
    });

    /* DE KETEN APART OPGEHAALD, en NIET via `paneel()`. Eén aanroep vult hier
       TWEE vakken — de ketentabel en de overgangstabel — en `paneel()` vangt
       de fout per vak op. Zonder deze eigen afhandeling zou de overgangstabel
       bij een fout stil op de vorige lading blijven staan, en dat is erger dan
       een lege tabel met de reden erin. */
    try {
      const k = await haal('/niveaus');
      gegevens.keten = k;
      tekenKeten(k);
      tekenOvergangen(k);
    } catch (e) {
      for (const [id, tekst] of [['#keten', e.message], ['#overgangen', e.message]]) {
        const vak = $(id);
        vak.replaceChildren();
        vak.appendChild(el('p', 'bh-leeg', `de commerciële keten is niet op te halen: ${tekst}`));
      }
    }

    if (geopend) await opendossier(geopend);
  }

  async function open() {
    const melding = $('#poort-melding');
    melding.textContent = '';
    melding.className = 'bh-melding';
    sleutel = $('#sleutel').value.trim();
    if (!sleutel) {
      melding.textContent = 'Vult u de sleutel in.';
      melding.className = 'bh-melding is-fout';
      return;
    }
    try {
      await laad();
      sessionStorage.setItem(SLEUTELNAAM, sleutel);
      $('#poort').classList.add('is-verborgen');
      $('#scherm').classList.remove('is-verborgen');
    } catch (e) {
      melding.textContent = e.message;
      melding.className = 'bh-melding is-fout';
    }
  }

  /* ---------------------------------------------------------------- aansluiten */
  $('#open').addEventListener('click', open);
  $('#sleutel').addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });

  $('#ververs').addEventListener('click', async () => {
    try { await laad(); } catch (e) { $('#gemeten').textContent = e.message; }
  });

  $('#ruim').addEventListener('click', async () => {
    const m = $('#ruim-melding');
    m.textContent = 'bezig…';
    try {
      const uit = await haal('/ruim-op', { method: 'POST', body: '{}' });
      m.textContent = `${uit.verwijderd} van ${uit.bekeken} verwijderd.`;
      await laad();
    } catch (e) {
      m.textContent = e.message;
    }
  });

  for (const knop of document.querySelectorAll('.bh-filter')) {
    knop.addEventListener('click', () => {
      filter = knop.dataset.status || '';
      for (const k of document.querySelectorAll('.bh-filter')) k.classList.toggle('is-aan', k === knop);
      if (gegevens) tekenRapportages(gegevens);
    });
  }

  /* Een sleutel uit deze sessie probeert het scherm meteen te openen. Mislukt
     dat — de server is herstart met een andere sleutel — dan komt de poort
     gewoon terug, zonder foutmelding over iets wat de gebruiker niet deed. */
  if (sleutel) {
    $('#sleutel').value = sleutel;
    laad().then(() => {
      $('#poort').classList.add('is-verborgen');
      $('#scherm').classList.remove('is-verborgen');
    }).catch(() => { sessionStorage.removeItem(SLEUTELNAAM); sleutel = ''; $('#sleutel').value = ''; });
  }
})();
