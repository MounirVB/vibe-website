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
   ========================================================================== */
(() => {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const SLEUTELNAAM = 'vibe-beheersleutel';

  let sleutel = sessionStorage.getItem(SLEUTELNAAM) || '';
  let gegevens = null;
  let filter = '';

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

  const duur = (ms) => (typeof ms === 'number' ? `${nl(ms / 1000, 1)} s` : '—');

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
      throw e;
    }
    return body;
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
        ['Aangeboden', nl(w.aangeboden)],
        ['Afgerond', nl(w.geslaagd)],
        ['Mislukt', nl(w.mislukt)],
        ['Uitzonderingen', nl(w.uitzonderingen), `na ${nl(g.pogingen)} pogingen`],
        ['Tijdslimiet per rapportage', g.tijdslimietMs ? duur(g.tijdslimietMs) : '—'],
      ],
    ));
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

  function tekenBronnen(bronnen) {
    const vak = $('#bronnen');
    vak.replaceChildren();
    vak.appendChild(tabel(
      ['Bron', 'Register', 'Klasse', 'Adapter', 'Secret', 'Actualisatie', 'Gevolg bij uitval'],
      bronnen.map((b) => [
        b.naam,
        `${b.register}${(b.register_b || []).length ? ` · ${b.register_b.join(', ')}` : ''}`,
        b.klasse,
        b.adapter || '—',
        b.secretnaam || '—',
        b.actualisatie?.dagen ? `${b.actualisatie.dagen} d` : 'geen klok',
        merk(b.gevolg, gevolgSoort(b.gevolg)),
      ]),
    ));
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

  async function laad() {
    const d = await haal('/overzicht');
    gegevens = d;
    $('#gemeten').textContent = `bijgewerkt ${klok(d.gemeten_op)}`;
    tekenKpi(d);
    tekenWachtrij(d);
    tekenAandacht(d);
    tekenRapportages(d);
    const b = await haal('/bronnen');
    tekenBronnen(b.bronnen || []);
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
