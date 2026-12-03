/* ============================================================================
   AUTHORITY ENGINE — HET LOKAAL UITGEEFBARE PRODUCT
   ----------------------------------------------------------------------------
   Rendert de goedgekeurde vertalingen naar twee vormen: Markdown en één
   zelfstandige HTML-pagina. Verder niets. Deze module publiceert niet, verstuurt
   niet en plaatst niets; `schrijfBulletin()` schrijft naar een pad op deze
   machine en weigert dat zodra één poort rood staat.

   DE VIER POORTEN HIER TOETSEN DE GERENDEERDE TEKST EN NIET HET MODEL, en dat
   is de hele reden dat ze bestaan. De les staat in
   `rapport/licentiepoort.mjs`: daar stonden alle vier de taalpoorten groen en
   ontbrak er tóch een bronvermelding in het document, omdat elke poort het
   MODEL toetste en niemand de TEKST. Een regel die alleen op het model geldt,
   wordt een keer weggerenderd.

     P1  elke vertaling in het bulletin is door A1–A4, W1–W6 en B1–B5
     P2  de gerenderde tekst draagt geen verboden nalevingsbewering
     P3  de gerenderde tekst draagt geen e-mailadres en geen telefoonnummer
     P4  elk item in de gerenderde tekst draagt zijn bron-URL én zijn
         ophaaldatum

   WAAROM P3 EEN GEMETEN POORT IS EN GEEN PRIVACYRITUEEL. De besluitteksten die
   dit product ophaalt, dragen contactgegevens. Letterlijk, uit
   stcrt-2026-35262: "Stuur uw schriftelijke zienswijze naar: Autoriteit
   Consument en Markt, Directie Toezicht Energie, Postbus 16326, 2500 BH Den
   Haag of naar ACM-post@acm.nl" en "telefoon 070-7222000". Zolang het bulletin
   alleen de vier velden en hun citaten rendert, komt daar niets van mee. Maar
   één aanroeper die ooit de volle besluittekst in het bulletin zet, zet
   daarmee ook die adressen op een lokale pagina. P3 vangt dat op de plek waar
   het gebeurt.

   DE HTML DRAAGT `noindex, nofollow` EN GEEN ENKELE EXTERNE VERWIJZING in
   opmaak of script. Niet omdat dit bestand verwacht gepubliceerd te worden —
   dat mag het niet — maar omdat een lokaal bestand ooit op een server belandt
   en dan is dit de stand die er al in zit.
   ========================================================================== */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanVerbodenBeweringen } from '../rapport/wetgeving.mjs';
import { RECHTEN_KOOP_SRU } from '../rapport/adapters/koop-sru.mjs';
import { RECHTSKRACHT, RECHTSKRACHTLABEL } from './vertaling.mjs';
import { bronverantwoording } from './bronmeting.mjs';
import { FILTERS, RELEVANTIEMETING } from './relevantie.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..');
export const UITVOERMAP = join(WORTEL, 'uitvoer', 'authority');

export const TITEL = 'Wat er veranderde in de officiële publicaties over energie';

/** De vaste tekst die onder elk bulletin hoort, en die geen enkele aanroeper
    kan uitzetten. Zij staat hier en niet in een sjabloon, zodat `rendermarkdown`
    en `renderHtml` dezelfde tekst dragen. */
export const VOORBEHOUD = [
  'Dit is geen juridisch advies en geen uitspraak over naleving. Hieronder staat wat een '
  + 'officiële publicatie zegt, met de bron eronder. Of een regel een onderneming raakt en of '
  + 'eraan is tegemoetgekomen, beoordeelt het bevoegd gezag.',
  'Een datum in de toekomst is geen geldend recht. Een wijziging die nog moet ingaan heet hier '
  + 'AANGEKONDIGD; een ontwerp waarover de toezichthouder nog niet heeft besloten heet ONTWERP.',
  'Elke uitspraak draagt de bron-URL en de datum waarop wij die bron hebben opgehaald. Staat er '
  + 'geen citaat bij een regel, dan hoort die regel hier niet te staan.',
];

/* GEMETEN PATRONEN. Beide vormen komen letterlijk in de opgehaalde
   besluitteksten voor: `ACM-post@acm.nl` en `telefoon 070-7222000`. Het
   telefoonpatroon vraagt minstens negen cijfers achter elkaar of een
   streepjesvorm, zodat een artikelnummer als `3.121` en een bedrag als
   `8.678.465` er niet onder vallen. */
/* GEËXPORTEERD, en met opzet maar één keer geschreven. De Authority-producten
   (scripts/authority/producten/poort.mjs) toetsen dezelfde twee dingen op hun
   eigen uitgifte. Twee kopieën van dit patroonpaar zouden betekenen dat een
   verbetering aan de ene kant de andere kant niet bereikt. */
export const EMAILPATROON = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
export const TELEFOONPATROON = /(?:\b0\d{1,3}[-\s]\d{6,8}\b|\b0\d{9}\b|\+31[-\s]?\d{9}\b)/;

/* ------------------------------------------------------------------- MODEL */

/**
 * Bouwt het bulletinmodel uit een getoetst register.
 *
 * `ok` is false bij één afgekeurde vertaling. Er komt dan GEEN model met de
 * goede items erin: een bulletin dat stil de afgekeurde regel weglaat, is een
 * bulletin waarvan de lezer niet weet dat er iets ontbreekt.
 *
 * @param {object} klaar  uitkomst van `register.registerKlaar()`
 * @param {object} opties { peildatum, titel }
 */
export function maakBulletin(klaar, { peildatum = null, titel = TITEL } = {}) {
  const peil = peildatum || new Date().toISOString().slice(0, 10);

  if (!klaar?.ok) {
    const redenen = [
      ...(klaar?.vormfouten || []).map((v) => `${v.sleutel}: ${v.waarom}`),
      ...(klaar?.toets?.per || []).filter((p) => !p.ok).flatMap(
        (p) => p.bevindingen.map((b) => `${p.sleutel} ${b.laag}${b.code}: ${b.waarom}`)
      ),
    ];
    return {
      ok: false,
      poort: 'P1',
      waarom: 'er is minstens één vertaling die de poorten niet haalt; er wordt geen bulletin gebouwd',
      redenen,
    };
  }

  const items = (klaar.vertalingen || []).map((v) => ({
    sleutel: v.sleutel,
    /* DE KOP IS DE OFFICIËLE TITEL en niet onze samenvatting. Hier stond eerst
       de eerste zin van `besluit`, en dat las twee keer hetzelfde: de kop
       herhaalde letterlijk wat er een regel lager stond. De officiële titel is
       bovendien de string waarmee een lezer het stuk kan terugvinden. */
    titel: v.titel || null,
    soort: v.soort,
    rechtskracht: v.rechtskracht.soort,
    rechtskracht_label: RECHTSKRACHTLABEL[v.rechtskracht.soort],
    rechtskracht_waarom: v.rechtskracht.waarom,
    ingangsdatum: v.rechtskracht.ingangsdatum,
    ingangsvorm: v.ingang?.vorm || null,
    terugwerkend: v.ingang?.terugwerkend || null,
    reactietermijn: v.reactietermijn,
    besluit: v.item.besluit,
    voor_wie: v.item.voor_wie,
    handeling: v.item.handeling,
    kenmerk: v.item.bron.kenmerk,
    publicatiedatum: v.item.bron.datum,
    link: v.item.bron.link,
    tekst_url: v.bron_ophaal.url,
    opgehaald: v.bron_ophaal.opgehaald,
    redactienota: v.redactienota || null,
  }));

  /* DE VOLGORDE IS EEN UITSPRAAK. Wat nu geldt gaat voor wat is aangekondigd,
     en een ontwerp staat achteraan. Een bulletin dat op datum sorteert, zet een
     ontwerp uit volgende week boven een regeling die vandaag geldt. */
  const volgorde = [RECHTSKRACHT.GELDT_NU, RECHTSKRACHT.AANGEKONDIGD, RECHTSKRACHT.ONTWERP, RECHTSKRACHT.ONBEKEND];
  items.sort((a, b) => {
    const d = volgorde.indexOf(a.rechtskracht) - volgorde.indexOf(b.rechtskracht);
    if (d !== 0) return d;
    return String(b.publicatiedatum || '').localeCompare(String(a.publicatiedatum || ''));
  });

  return {
    ok: true,
    titel,
    peildatum: peil,
    periode: klaar.periode,
    items,
    /* WAT ER NIET IN STAAT, EN WAAROM. Een bulletin dat alleen zijn inhoud
       toont, verzwijgt zijn eigen selectie. */
    niet_opgenomen: {
      zonder_tekst: klaar.zonder_tekst || [],
      filters: FILTERS.map((f) => ({ code: f.code, regel: f.regel, waarom: f.waarom, gemeten: f.gemeten })),
    },
    bronverantwoording: bronverantwoording(),
    licentie: {
      licentie: RECHTEN_KOOP_SRU.licentie,
      credit: RECHTEN_KOOP_SRU.credit,
      voorwaarde: RECHTEN_KOOP_SRU.voorwaarde,
    },
    voorbehoud: VOORBEHOUD,
    /* GEEN LEGE UITGIFTE ZONDER REDEN. */
    waarom_leeg: items.length === 0
      ? 'In deze periode is er geen landelijke publicatie die de filters haalde en een goedgekeurde '
        + 'vertaling heeft. Dat is een uitkomst en geen storing: gemeten op '
        + `${RELEVANTIEMETING.gemeten_op} over ${RELEVANTIEMETING.venster.vanaf} t/m `
        + `${RELEVANTIEMETING.venster.tot} waren ${RELEVANTIEMETING.landelijk_blad} van de `
        + `${RELEVANTIEMETING.totaal} energiepublicaties landelijk, dus een stille periode is `
        + `normaal. Die telling is van die datum en groeit na; hermeet met `
        + `\`${RELEVANTIEMETING.hermeet_met}\`. Hieronder staat wat er wél is langsgekomen en `
        + 'waarom het hier niet staat.'
      : null,
  };
}

/* ---------------------------------------------------------------- MARKDOWN */

function regelsVoorItem(it) {
  const r = [];
  r.push(`### ${it.titel || it.sleutel}`);
  r.push('');
  r.push(`**${it.rechtskracht_label}** — ${it.rechtskracht_waarom}`);
  r.push('');
  r.push(`**Wat er verandert.** ${it.besluit}`);
  r.push('');
  r.push(`**Voor wie.** ${it.voor_wie}`);
  r.push('');
  r.push(`**Wat u nu doet.** ${it.handeling}`);
  r.push('');
  if (it.ingangsdatum) {
    r.push(`**Ingangsdatum.** ${it.ingangsdatum} (gelezen als ${it.ingangsvorm}).`
      + (it.terugwerkend ? ` De regeling werkt terug tot en met ${it.terugwerkend}; dat is geen ingangsdatum.` : ''));
  } else {
    r.push('**Ingangsdatum.** Staat niet in de bron, dus noemen wij er geen.');
  }
  r.push('');
  if (it.reactietermijn) {
    r.push(`**Zienswijze.** ${it.reactietermijn.verstreken ? 'De termijn is verstreken' : 'De termijn loopt'}: `
      + `laatste dag ${it.reactietermijn.laatste_dag}. Bron: "${it.reactietermijn.citaat}"`);
    r.push('');
  }
  r.push(`**Bron.** ${it.kenmerk} · gepubliceerd ${it.publicatiedatum} · <${it.link}>`);
  r.push(`**Tekst opgehaald.** ${it.opgehaald} van <${it.tekst_url}>`);
  if (it.redactienota) {
    r.push('');
    r.push(`**Redactienota.** ${it.redactienota}`);
  }
  r.push('');
  return r;
}

/** Rendert het bulletin naar Markdown. */
export function renderMarkdown(model) {
  if (!model?.ok) throw new Error('renderMarkdown kreeg een bulletin dat de poorten niet haalde');
  const r = [];
  r.push(`# ${model.titel}`);
  r.push('');
  r.push(`Periode ${model.periode.vanaf} tot en met ${model.periode.tot}. Peildatum ${model.peildatum}.`);
  r.push('');
  r.push('> ' + model.voorbehoud.join('\n>\n> '));
  r.push('');

  if (!model.items.length) {
    r.push('## Deze periode: niets');
    r.push('');
    r.push(model.waarom_leeg);
    r.push('');
  } else {
    r.push(`## ${model.items.length} ${model.items.length === 1 ? 'wijziging' : 'wijzigingen'}`);
    r.push('');
    for (const it of model.items) r.push(...regelsVoorItem(it));
  }

  r.push('## Wat hier niet in staat, en waarom');
  r.push('');
  for (const f of model.niet_opgenomen.filters) {
    r.push(`- **${f.code}** ${f.regel} ${f.waarom} _Gemeten: ${f.gemeten}_`);
  }
  for (const z of model.niet_opgenomen.zonder_tekst) {
    r.push(`- **Geen tekst** ${z.sleutel}: ${z.waarom}`);
  }
  r.push('');

  r.push('## Bronnen, en wat er van elk is gemeten');
  r.push('');
  r.push(`Gemeten op ${model.bronverantwoording.gemeten_op}. De metingen in deze tabel kostten ${model.bronverantwoording.verzoeken_totaal} HTTP-verzoeken; een bulletinrun zelf doet er 5.`);
  r.push('');
  for (const p of model.bronverantwoording.posten) {
    r.push(`- **${p.naam}** — ${p.bereikbaar}${p.http ? ` (HTTP ${p.http})` : ''}, `
      + `${p.bruikbaar ? 'gebruikt' : 'niet gebruikt'}, ${p.verzoeken} verzoek(en). ${p.waarom}`);
  }
  r.push('');
  r.push('## Licentie');
  r.push('');
  r.push(`${model.licentie.licentie}`);
  r.push('');
  r.push(`${model.licentie.credit} — ${model.licentie.voorwaarde}`);
  r.push('');
  return r.join('\n');
}

/* -------------------------------------------------------------------- HTML */

function esc(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * Rendert één zelfstandige HTML-pagina.
 *
 * ALLE OPMAAK STAAT IN DE PAGINA. Geen externe stijl, geen lettertype van een
 * andere host, geen script. Een lokale pagina die een externe host aanroept, is
 * een lokale pagina die dat bezoek doorgeeft.
 */
export function renderHtml(model) {
  if (!model?.ok) throw new Error('renderHtml kreeg een bulletin dat de poorten niet haalde');

  const kaart = (it) => `
    <article class="item ${esc(it.rechtskracht.toLowerCase())}">
      <p class="kracht">${esc(it.rechtskracht_label)}</p>
      <h3>${esc(it.titel || it.sleutel)}</h3>
      <p class="waarom">${esc(it.rechtskracht_waarom)}</p>
      <dl>
        <dt>Wat er verandert</dt><dd>${esc(it.besluit)}</dd>
        <dt>Voor wie</dt><dd>${esc(it.voor_wie)}</dd>
        <dt>Wat u nu doet</dt><dd>${esc(it.handeling)}</dd>
        <dt>Ingangsdatum</dt><dd>${it.ingangsdatum
          ? `${esc(it.ingangsdatum)} (gelezen als ${esc(it.ingangsvorm)})${it.terugwerkend
            ? `. Werkt terug tot en met ${esc(it.terugwerkend)}; dat is geen ingangsdatum.` : '.'}`
          : 'Staat niet in de bron, dus noemen wij er geen.'}</dd>
        ${it.reactietermijn ? `<dt>Zienswijze</dt><dd>${it.reactietermijn.verstreken
          ? 'De termijn is verstreken' : 'De termijn loopt'}: laatste dag ${esc(it.reactietermijn.laatste_dag)}.
          <q>${esc(it.reactietermijn.citaat)}</q></dd>` : ''}
        <dt>Bron</dt><dd>${esc(it.kenmerk)} &middot; gepubliceerd ${esc(it.publicatiedatum)} &middot;
          <a href="${esc(it.link)}" rel="nofollow noreferrer">${esc(it.link)}</a></dd>
        <dt>Tekst opgehaald</dt><dd>${esc(it.opgehaald)} van
          <a href="${esc(it.tekst_url)}" rel="nofollow noreferrer">${esc(it.tekst_url)}</a></dd>
        ${it.redactienota ? `<dt>Redactienota</dt><dd class="nota">${esc(it.redactienota)}</dd>` : ''}
      </dl>
    </article>`;

  return `<!doctype html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive">
<title>${esc(model.titel)} — ${esc(model.periode.vanaf)} tot ${esc(model.periode.tot)}</title>
<style>
  :root { color-scheme: light dark; --rand: #d8d8d8; --zacht: #666; }
  body { font: 16px/1.6 system-ui, sans-serif; max-width: 46rem; margin: 0 auto; padding: 2rem 1rem; }
  h1 { font-size: 1.6rem; line-height: 1.25; }
  h2 { font-size: 1.15rem; margin-top: 2.5rem; }
  h3 { font-size: 1.05rem; margin: .2rem 0 .4rem; }
  .niet-uitgegeven { border: 2px solid currentColor; padding: .6rem .8rem; font-weight: 600; }
  .voorbehoud { border-left: 3px solid var(--rand); padding-left: 1rem; color: var(--zacht); }
  .item { border: 1px solid var(--rand); border-radius: .5rem; padding: 1rem; margin: 1rem 0; }
  .kracht { font-size: .75rem; letter-spacing: .08em; text-transform: uppercase; margin: 0; font-weight: 700; }
  .geldt_nu .kracht { color: #1d6f42; }
  .aangekondigd .kracht { color: #8a5a00; }
  .ontwerp .kracht, .onbekend .kracht { color: var(--zacht); }
  .waarom { color: var(--zacht); margin: 0 0 .8rem; font-size: .9rem; }
  dl { margin: 0; } dt { font-weight: 600; margin-top: .7rem; font-size: .85rem; }
  dd { margin: .15rem 0 0; }
  dd.nota { color: var(--zacht); font-size: .9rem; }
  q { color: var(--zacht); } a { word-break: break-all; }
  ul { padding-left: 1.2rem; } li { margin: .35rem 0; }
  footer { margin-top: 3rem; border-top: 1px solid var(--rand); padding-top: 1rem; color: var(--zacht); font-size: .85rem; }
</style>
</head>
<body>
<p class="niet-uitgegeven">Lokaal bestand. Dit bulletin is niet gepubliceerd en niet verzonden.</p>
<h1>${esc(model.titel)}</h1>
<p>Periode ${esc(model.periode.vanaf)} tot en met ${esc(model.periode.tot)}. Peildatum ${esc(model.peildatum)}.</p>
<div class="voorbehoud">${model.voorbehoud.map((v) => `<p>${esc(v)}</p>`).join('\n')}</div>
${model.items.length
    ? `<h2>${model.items.length} ${model.items.length === 1 ? 'wijziging' : 'wijzigingen'}</h2>${model.items.map(kaart).join('')}`
    : `<h2>Deze periode: niets</h2><p>${esc(model.waarom_leeg)}</p>`}
<h2>Wat hier niet in staat, en waarom</h2>
<ul>
${model.niet_opgenomen.filters.map((f) => `  <li><strong>${esc(f.code)}</strong> ${esc(f.regel)} ${esc(f.waarom)} <em>Gemeten: ${esc(f.gemeten)}</em></li>`).join('\n')}
${model.niet_opgenomen.zonder_tekst.map((z) => `  <li><strong>Geen tekst</strong> ${esc(z.sleutel)}: ${esc(z.waarom)}</li>`).join('\n')}
</ul>
<h2>Bronnen, en wat er van elk is gemeten</h2>
<p>Gemeten op ${esc(model.bronverantwoording.gemeten_op)}. De metingen in deze tabel kostten
${esc(model.bronverantwoording.verzoeken_totaal)} HTTP-verzoeken; een bulletinrun zelf doet er 5.</p>
<ul>
${model.bronverantwoording.posten.map((p) => `  <li><strong>${esc(p.naam)}</strong> — ${esc(p.bereikbaar)}${p.http ? ` (HTTP ${esc(p.http)})` : ''}, ${p.bruikbaar ? 'gebruikt' : 'niet gebruikt'}, ${esc(p.verzoeken)} verzoek(en). ${esc(p.waarom)}</li>`).join('\n')}
</ul>
<footer>
<p>${esc(model.licentie.licentie)}</p>
<p>${esc(model.licentie.credit)} — ${esc(model.licentie.voorwaarde)}</p>
</footer>
</body>
</html>
`;
}

/* ------------------------------------------------------------- DE POORTEN */

/**
 * Toetst de GERENDEERDE tekst. P2, P3 en P4.
 *
 * @param {object} model  uitkomst van `maakBulletin()`
 * @param {object} teksten { markdown, html }
 */
export function toetsUitgifte(model, teksten) {
  const bevindingen = [];

  /* P2 — dezelfde zes patronen als het verplichtingenregister, nu over de
     tekst die iemand werkelijk leest. */
  for (const [vorm, tekst] of Object.entries(teksten)) {
    for (const w of scanVerbodenBeweringen(tekst, vorm)) {
      bevindingen.push({ code: 'P2', waarom: `${vorm}: verboden bewering ${w.code} — "${w.tekst}"` });
    }
  }

  /* P3 — contactgegevens. Gemeten: de besluitteksten dragen die wel. */
  for (const [vorm, tekst] of Object.entries(teksten)) {
    const e = String(tekst).match(EMAILPATROON);
    if (e) bevindingen.push({ code: 'P3', waarom: `${vorm}: er staat een e-mailadres in de uitgifte — "${e[0]}"` });
    const t = String(tekst).match(TELEFOONPATROON);
    if (t) bevindingen.push({ code: 'P3', waarom: `${vorm}: er staat een telefoonnummer in de uitgifte — "${t[0]}"` });
  }

  /* P4 — elke bron-URL en elke ophaaldatum staat in de tekst. Dit is de poort
     die de licentiepoortles in code zet: het model had ze, het document moet
     ze hebben. */
  for (const it of model.items || []) {
    for (const [vorm, tekst] of Object.entries(teksten)) {
      const s = String(tekst);
      if (!s.includes(it.link)) {
        bevindingen.push({ code: 'P4', waarom: `${vorm}: de bron-URL van ${it.sleutel} staat niet in de uitgifte` });
      }
      if (!s.includes(it.tekst_url)) {
        bevindingen.push({ code: 'P4', waarom: `${vorm}: het tekstadres van ${it.sleutel} staat niet in de uitgifte` });
      }
      if (!s.includes(it.opgehaald)) {
        bevindingen.push({ code: 'P4', waarom: `${vorm}: de ophaaldatum van ${it.sleutel} staat niet in de uitgifte` });
      }
    }
  }

  return { ok: bevindingen.length === 0, bevindingen };
}

/**
 * Bouwt, rendert en toetst. Schrijft NIETS.
 *
 * @returns {{ok, model?, markdown?, html?, poort?, waarom?, redenen?, bevindingen?}}
 */
export function bouwUitgifte(klaar, opties = {}) {
  const model = maakBulletin(klaar, opties);
  if (!model.ok) return model;

  const markdown = renderMarkdown(model);
  const html = renderHtml(model);
  const poort = toetsUitgifte(model, { markdown, html });
  if (!poort.ok) {
    return {
      ok: false,
      poort: 'P2/P3/P4',
      waarom: 'de gerenderde uitgifte haalde de uitgiftepoorten niet',
      bevindingen: poort.bevindingen,
    };
  }
  return { ok: true, model, markdown, html, poort };
}

/**
 * Schrijft de uitgifte naar schijf.
 *
 * WEIGERT ZODRA `ok` FALSE IS, en gooit dan niet maar geeft de reden terug —
 * een aanroeper die een uitzondering opvangt en doorgaat, zou anders een halve
 * uitgifte achterlaten. Er wordt niets verstuurd en niets gepubliceerd; dit is
 * een bestand op deze machine.
 */
export function schrijfBulletin(uitgifte, { map = UITVOERMAP, naam = null } = {}) {
  if (!uitgifte?.ok) {
    return {
      geschreven: false,
      waarom: uitgifte?.waarom || 'de uitgifte is niet goedgekeurd, dus er wordt niets geschreven',
      poort: uitgifte?.poort || null,
      redenen: uitgifte?.redenen || uitgifte?.bevindingen || [],
    };
  }
  const basis = naam || `bulletin-${uitgifte.model.periode.vanaf}_${uitgifte.model.periode.tot}`;
  mkdirSync(map, { recursive: true });
  const md = join(map, `${basis}.md`);
  const html = join(map, `${basis}.html`);
  writeFileSync(md, uitgifte.markdown, 'utf8');
  writeFileSync(html, uitgifte.html, 'utf8');
  return { geschreven: true, paden: { markdown: md, html }, items: uitgifte.model.items.length };
}
