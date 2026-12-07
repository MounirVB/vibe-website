/* ============================================================================
   AUTHORITY-PRODUCTEN — DE POORTEN OP DE GERENDEERDE UITGIFTE
   ----------------------------------------------------------------------------
   DEZE POORTEN TOETSEN DE TEKST EN NIET HET MODEL, en dat is overgenomen van
   `bulletin.mjs`, die het op haar beurt uit `rapport/licentiepoort.mjs` heeft:
   daar stonden alle modelpoorten groen en ontbrak er tóch een bronvermelding
   in het document, omdat elke poort het MODEL toetste en niemand de TEKST.
   Een regel die alleen op het model geldt, wordt een keer weggerenderd.

     Q1  elk getal in het model komt door G1–G3 uit getal.mjs
     Q2  elk getal MET een waarde draagt zijn bron én zijn meetdatum in de
         tekst waarin het staat
     Q3  elke voorgeschreven creditregel staat LETTERLIJK in ELK bestand van
         het product — niet alleen op de voorpagina
     Q4  de tekst draagt geen verboden nalevingsbewering (de zes patronen uit
         rapport/wetgeving.mjs, over onze eigen tekst)
     Q5  de tekst draagt geen e-mailadres en geen telefoonnummer
     Q6  de tekst draagt geen brongegeven uit de Capaciteitskaart
     Q7  de tekst draagt geen interne prijspost
     Q8  elke interne verwijzing wijst naar een bestand dat werkelijk wordt
         geschreven, en elke wortelrelatieve verwijzing naar een bestand van
         de WEBSITE
     Q9  de elementen die §27 vraagt, staan werkelijk in de gerenderde tekst:
         filters, grafieken, kaart, vergelijking, methodologie, actualiteit en
         een CTA met een handeling naar een bestaande route van de website
     Q10 de GEBRUIKSVOORWAARDE van een bron is NAGEKOMEN en niet alleen
         afgedrukt — zie de kop hieronder

   ──────────── WAAROM Q5 EN Q7 BESTAAN TERWIJL ZE VANDAAG NIETS VINDEN ──────
   Gemeten op 3 december 2026 met het patroonpaar uit bulletin.mjs over
   `data/netbeheerders/transportvormen.json`, `data/wetgeving/verplichtingen.json`,
   `data/prijzen/prijsstaffels.json` en `data/bewijs/bedrijventerreinen.json`:
   NUL e-mailadressen en NUL telefoonnummers. Deze vier registers zijn dus
   schoon, en Q5 vuurt vandaag niet.

   Dat is precies de reden dat hij nu wordt gelegd en niet later. De
   besluitteksten die het BULLETIN ophaalt dragen die gegevens wél — letterlijk
   `ACM-post@acm.nl` en `telefoon 070-7222000` — en die keten voedt dezelfde
   uitvoermap. Een poort die pas wordt gebouwd nadat er iets is gelekt, is een
   verklaring en geen poort.

   Q7 toetst op de zes sleutels van de groep `intern` in het prijsregister
   (pv_inkoop_per_kwp, batterij_inkoop_per_kwh, laadstation_ac_inkoop_per_stuk,
   montage_uurtarief_intern, brutomarge_doel_deel, kortingsruimte_max_deel).
   De wetgevingsmonitor leest datzelfde register en filtert op groep én op
   zichtbaarheid; Q7 is de derde grendel, op de tekst.

   ───────────────────────────── WAAROM Q9 BESTAAT ───────────────────────────
   AUTH-02 beweert dat alle elementen van §27 aanwezig zijn, en die bewering
   rustte op een telling met de hand. Geen enkele poort las de gerenderde tekst
   op de AANWEZIGHEID van een element: een filter, een grafiek, de kaart, de
   vergelijking of de CTA kon wegvallen zonder dat er iets rood werd. Dat is
   precies de les die boven dit bestand staat — een regel die alleen op het
   model geldt, wordt een keer weggerenderd.

   Q9 TOETST NIET OF ER EEN ELEMENT MOET ZIJN, MAAR OF WAT HET PRODUCT
   DECLAREERT OOK WORDT UITGEGEVEN. Een product zonder kaart (de transportvormen
   hebben er geen) wordt daar niet op afgerekend; een product dat een kaart in
   zijn model draagt en hem niet rendert, wel. Anders zou de poort een element
   voorschrijven dat in dat register niet bestaat, en dan is de uitweg een lege
   kaart — precies het lege dashboard dat §27 verbiedt.

   ──────────────────────────── WAAROM Q10 BESTAAT ───────────────────────────
   EEN VOORWAARDE DIE WORDT AFGEDRUKT, IS NIET EEN VOORWAARDE DIE WORDT
   NAGEKOMEN. Q3 toetst de CREDITREGEL letterlijk in elk bestand, en dat is de
   enige rechtenplicht die tot nu toe gemeten werd. De `voorwaarde` van een
   bronpost werd alleen gerenderd: `licentieblok()` zet hem onder een kopje en
   daarmee was het klaar.

   Gemeten op 5 december 2026 in RECHTEN (scripts/rapport/bronnen.mjs): vier
   posten dragen een `voorwaarde`, en drie daarvan zijn een EIS OVER DE
   WEERGAVE van het gegeven zelf:

     koop_sru  'altijd met het publicatiekenmerk en de publicatiedatum erbij,
                en met een directe link naar de publicatie'
     cbs       'altijd met de tabel-id en ... de eenheid uit MeasureCodes'
     ibis      'altijd met het peiljaar erbij'
     pvgis     'uitsluitend als eigen berekening presenteren'

   De eerste drie zijn te METEN: staat dat kenmerk, die datum, die link, dat
   peiljaar werkelijk op de pagina waar het gegeven staat? Een product mag die
   eis daarom DECLAREREN per onderdeel, met de letterlijke tekenreeksen die er
   volgens de bronvoorwaarde bij horen, en Q10 kijkt of ze er staan.

   WAAROM EEN DECLARATIE EN GEEN VASTE REGEL PER BRON. De plek waar de eis moet
   worden nagekomen, verschilt per product: bij de monitor collectieve
   energieprojecten is dat de itempagina van die ene bekendmaking, bij de
   gemeenteprofielen zou het de pagina van die ene gemeente zijn. Een poort die
   zelf bedenkt waar hij moet kijken, kijkt een keer op de verkeerde pagina en
   wordt dan uitgezet. Hetzelfde patroon als Q9: het product declareert, de
   poort meet het paar.

   DE DECLARATIE DRAAGT GEEN FUNCTIES, alleen tekenreeksen. De modellen van deze
   laag worden met `deepEqual` getoetst; een functie in het model is daar niet
   met een literal te vergelijken.
   ========================================================================== */
import { existsSync } from 'node:fs';
import { join, dirname, normalize, sep } from 'node:path';
import { scanVerbodenBeweringen } from '../../rapport/wetgeving.mjs';
import { laadPrijzen } from '../../rapport/financieel.mjs';
import { PRIJSZICHTBAARHEID } from '../../rapport/contracten.mjs';
import { EMAILPATROON, TELEFOONPATROON } from '../bulletin.mjs';
import { toetsCijfer, heeftWaarde } from './getal.mjs';
import { scanBronwaarden } from './licentiepoort.mjs';
import { slug, WORTEL } from './render.mjs';

/** De sleutels van de interne prijsposten, uit het register zelf. */
export function interneSleutels(prijzen = null) {
  const reg = prijzen || laadPrijzen();
  return (reg.posten || [])
    .filter((p) => p.zichtbaarheid === PRIJSZICHTBAARHEID.INTERN)
    .map((p) => p.sleutel);
}

/** Alle getallen van een product, met hun vindplaats in het model. */
export function alleCijfers(product) {
  const uit = [];
  for (const c of product.kerncijfers || []) uit.push({ c, waar: `${product.sleutel}.kerncijfers` });
  for (const i of product.items || []) {
    for (const c of i.cijfers || []) uit.push({ c, waar: `${product.sleutel}.${i.sleutel}`, item: i });
  }
  for (const s of product.subsidies || []) {
    for (const c of s.cijfers || []) uit.push({ c, waar: `${product.sleutel}.subsidies.${s.sleutel}` });
  }
  return uit;
}

/** HTML naar platte tekst, zodat een controle op een string niet op `&amp;` struikelt. */
function platte(tekst) {
  return String(tekst || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ');
}

/**
 * De poort over één product en zijn bestanden.
 *
 * @param {object} product
 * @param {{pad: string, inhoud: string}[]} bestanden  de bestanden VAN DIT PRODUCT
 * @param {{prijzen?: object}} [opties]
 */
export function toetsProduct(product, bestanden, opties = {}) {
  const bevindingen = [];
  const bev = (code, waar, waarom) => bevindingen.push({ code, product: product.sleutel, waar, waarom });

  /* ------------------------------------------------------------------- Q1 */
  for (const { c, waar } of alleCijfers(product)) {
    for (const b of toetsCijfer(c, waar)) bev('Q1', b.sleutel, `${b.code}: ${b.waarom}`);
  }

  const platteTekst = new Map(bestanden.map((b) => [b.pad, platte(b.inhoud)]));
  const map = slug(product.sleutel);
  const markdownPad = join(map, `${map}.md`);
  const indexPad = join(map, 'index.html');

  /* ------------------------------------------------------------------- Q2
     Elk getal wordt getoetst op de pagina waar het staat: de kerncijfers op de
     productpagina en in de Markdown, een itemcijfer op de pagina van dat item.
     Een algemene controle "staat ergens in de uitgifte" zou een getal op de
     ene pagina en zijn bron op de andere goedkeuren. */
  const controleer = (c, paden, waar) => {
    for (const p of paden) {
      const t = platteTekst.get(p);
      if (t === undefined) {
        bev('Q2', waar, `het bestand ${p} bestaat niet in de uitgifte, dus de bronregel is niet te toetsen`);
        continue;
      }
      if (c.bron && !t.includes(c.bron)) {
        bev('Q2', waar, `de bron van '${c.sleutel}' staat niet in ${p}: "${c.bron}"`);
      }
      if (c.gemeten && !t.includes(c.gemeten)) {
        bev('Q2', waar, `de meetdatum van '${c.sleutel}' (${c.gemeten}) staat niet in ${p}`);
      }
    }
  };
  for (const c of product.kerncijfers || []) {
    if (heeftWaarde(c)) controleer(c, [indexPad, markdownPad], `${product.sleutel}.kerncijfers`);
  }
  for (const i of product.items || []) {
    const pad = join(map, `${slug(i.sleutel)}.html`);
    for (const c of i.cijfers || []) {
      if (heeftWaarde(c)) controleer(c, [pad], `${product.sleutel}.${i.sleutel}`);
    }
  }
  for (const s of product.subsidies || []) {
    for (const c of s.cijfers || []) {
      if (heeftWaarde(c)) controleer(c, [indexPad, markdownPad], `${product.sleutel}.subsidies.${s.sleutel}`);
    }
  }

  /* ------------------------------------------------------------------- Q3 */
  for (const credit of product.uitgifte?.credits || []) {
    for (const b of bestanden) {
      if (!platteTekst.get(b.pad).includes(credit)) {
        bev('Q3', b.pad, `de voorgeschreven bronvermelding staat niet in dit bestand: "${credit}"`);
      }
    }
  }

  /* --------------------------------------------------------------- Q4 t/m Q7 */
  const intern = interneSleutels(opties.prijzen || null);
  for (const b of bestanden) {
    const t = platteTekst.get(b.pad);
    for (const w of scanVerbodenBeweringen(t, b.pad)) {
      bev('Q4', b.pad, `verboden bewering ${w.code} — "${w.tekst}"`);
    }
    const e = t.match(EMAILPATROON);
    if (e) bev('Q5', b.pad, `er staat een e-mailadres in de uitgifte — "${e[0]}"`);
    const tel = t.match(TELEFOONPATROON);
    if (tel) bev('Q5', b.pad, `er staat een telefoonnummer in de uitgifte — "${tel[0]}"`);
    /* C2 alleen op het product dat de Capaciteitskaart raakt; zie de kop van
       licentiepoort.mjs voor de gemeten botsing die dat afdwong. */
    for (const s of scanBronwaarden(t, b.pad, { getallen: product.scan_kanaalgetallen === true })) {
      bev('Q6', b.pad, `${s.code}: ${s.waarom}`);
    }
    for (const sleutel of intern) {
      if (t.includes(sleutel)) bev('Q7', b.pad, `er staat een interne prijspost in de uitgifte — "${sleutel}"`);
    }
  }

  return { ok: bevindingen.length === 0, bevindingen };
}

/**
 * Q10 over één product: is de gebruiksvoorwaarde van de bron NAGEKOMEN?
 *
 * Twee delen, en ze meten verschillende dingen.
 *
 *   Q10a  per ONDERDEEL dat een `licentieplicht` declareert: staat elke
 *         verplichte tekenreeks op de pagina van dát onderdeel? Dit is de eis
 *         zelf — het publicatiekenmerk bij de publicatie, het peiljaar bij het
 *         oppervlak.
 *   Q10b  de voorwaardeTEKST van elke bronpost staat op de productpagina én in
 *         de citeerbare Markdown. Wie het product doorgeeft, geeft de
 *         voorwaarde mee; anders staat de eis alleen in de HTML die niemand
 *         meeneemt.
 *
 * Een product zonder voorwaarden en zonder declaratie wordt hier niet op
 * afgerekend: dan is er geen eis om na te komen.
 *
 * @param {object} product
 * @param {{pad: string, inhoud: string}[]} bestanden  de bestanden VAN DIT PRODUCT
 */
export function toetsVoorwaarden(product, bestanden) {
  const bevindingen = [];
  const bev = (deelcode, waar, waarom) => bevindingen.push({
    code: 'Q10', deelcode, product: product.sleutel, waar, waarom,
  });

  const platteTekst = new Map(bestanden.map((b) => [b.pad, platte(b.inhoud)]));
  const map = slug(product.sleutel);

  /* ------------------------------------------------------------------ Q10a */
  for (const item of product.items || []) {
    const plicht = item.licentieplicht;
    if (!plicht) continue;
    const pad = join(map, `${slug(item.sleutel)}.html`);
    const tekst = platteTekst.get(pad);
    if (tekst === undefined) {
      bev('Q10a', pad, `onderdeel '${item.sleutel}' declareert een licentieplicht, maar zijn pagina `
        + 'staat niet in de uitgifte');
      continue;
    }
    if (!(plicht.verplichte_tekst || []).length) {
      bev('Q10a', pad, `onderdeel '${item.sleutel}' declareert een licentieplicht zonder verplichte `
        + 'tekst. Een lege plicht is geen plicht en zou hier stil goedkeuren');
      continue;
    }
    for (const nodig of plicht.verplichte_tekst) {
      if (!String(nodig || '').trim()) {
        bev('Q10a', pad, `de licentieplicht van '${item.sleutel}' draagt een lege waarde; de `
          + `voorwaarde van ${plicht.bron} is dan niet na te komen en niet te meten`);
        continue;
      }
      if (!tekst.includes(platte(nodig))) {
        bev('Q10a', pad, `de voorwaarde van ${plicht.bron} eist "${nodig}" op deze pagina, en die `
          + `staat er niet. Voorwaarde: ${plicht.voorwaarde}`);
      }
    }
  }

  /* ------------------------------------------------------------------ Q10b */
  const indexPad = join(map, 'index.html');
  const markdownPad = join(map, `${map}.md`);
  for (const voorwaarde of product.uitgifte?.voorwaarden || []) {
    for (const pad of [indexPad, markdownPad]) {
      const tekst = platteTekst.get(pad);
      if (tekst === undefined) {
        bev('Q10b', pad, `het bestand bestaat niet in de uitgifte, dus de voorwaarde is niet te toetsen`);
        continue;
      }
      if (!tekst.includes(platte(voorwaarde))) {
        bev('Q10b', pad, `de gebruiksvoorwaarde van een bron staat niet in dit bestand: "${voorwaarde}"`);
      }
    }
  }

  return { ok: bevindingen.length === 0, bevindingen };
}

/**
 * Q8 over de hele uitgifte: wijst elke interne verwijzing naar een bestand dat
 * werkelijk wordt geschreven?
 *
 * EEN GEBROKEN INTERNE LINK IS HIER GEEN SCHOONHEIDSFOUT. §27 vraagt interne
 * links als onderdeel van het product; een link naar een pagina die niet
 * bestaat, is een belofte die het artefact zelf niet nakomt. En hij is
 * meetbaar, dus hij hoort in een poort en niet in een steekproef.
 *
 * @param {{pad: string, inhoud: string}[]} bestanden  ALLE bestanden, inclusief de hub
 */
export function toetsVerwijzingen(bestanden, { websitewortel = WORTEL } = {}) {
  const bestaat = new Set(bestanden.map((b) => normalize(b.pad).split(sep).join('/')));
  const bevindingen = [];
  for (const b of bestanden) {
    if (!b.pad.endsWith('.html')) continue;
    for (const m of String(b.inhoud).matchAll(/href="([^"]+)"/g)) {
      const doel = m[1];
      /* Externe verwijzingen (de bron-URL's) horen hier niet bij; die worden
         met opzet NIET opgehaald om te kijken of ze bestaan — dat zou van een
         poort een netwerkafhankelijkheid maken. */
      if (/^(https?:|mailto:|#)/.test(doel)) continue;
      /* EEN WORTELRELATIEVE VERWIJZING IS EEN WEBSITEROUTE EN GEEN PAGINA VAN
         DE UITGIFTE. Zonder dit onderscheid werd elke CTA naar de website hier
         rood — en dat is de reden dat er eerst geen enkele CTA naar de website
         wees. Hij wordt wél getoetst, maar tegen de bestanden van de
         repository: een belofte naar een pagina die niet bestaat, is net zo
         gebroken als een link binnen de bundel. */
      if (doel.startsWith('/')) {
        const bestand = join(websitewortel, doel.replace(/^\/+/, '').split('?')[0].split('#')[0]);
        if (!existsSync(bestand)) {
          bevindingen.push({
            code: 'Q8',
            waar: b.pad,
            waarom: `de websiteroute '${doel}' bestaat niet in deze repository`,
          });
        }
        continue;
      }
      const opgelost = normalize(join(dirname(b.pad), doel)).split(sep).join('/');
      if (!bestaat.has(opgelost)) {
        bevindingen.push({
          code: 'Q8',
          waar: b.pad,
          waarom: `de verwijzing '${doel}' wijst naar '${opgelost}', en dat bestand staat niet in de uitgifte`,
        });
      }
    }
  }
  return { ok: bevindingen.length === 0, bevindingen };
}

/* ========================================================================= Q9
   DE ELEMENTEN VAN §27, GETOETST OP DE GERENDEERDE TEKST.

   De lijst hieronder is de lijst van §27, met per element de vraag: declareert
   het product het, en staat het dan ook in de uitgifte? Zie de kop van dit
   bestand voor waarom de poort op het DECLARATIE-paar toetst en niet op een
   vaste eis per product. */
const ELEMENTEN = [
  {
    code: 'E1',
    wat: 'kerncijfers',
    declareert: (p) => (p.kerncijfers || []).length > 0,
    staat: (t) => t.includes('Kerncijfers'),
  },
  {
    code: 'E2',
    wat: 'actualiteitsinformatie',
    declareert: (p) => Boolean(p.actualiteit),
    staat: (t) => t.includes('Actualiteit'),
  },
  {
    code: 'E3',
    wat: 'methodologie',
    declareert: (p) => (p.methodologie || []).length > 0,
    staat: (t) => t.includes('Methodologie'),
  },
  {
    code: 'E4',
    wat: 'een grafiek met posten',
    /* EEN GRAFIEK ZONDER POSTEN DECLAREERT GEEN STAAF. De netcongestiemonitor
       draagt een grafiek waarvan elke waarde op null staat; die hoort géén
       staaf te tonen maar de reden. Dat is E4b. */
    declareert: (p) => (p.grafieken || []).some((g) => g.posten?.length),
    staat: (t, html) => (html.match(/class="staaf"/g) || []).length > 0,
  },
  {
    code: 'E4b',
    wat: 'een grafiek zonder posten, die dus zijn reden moet noemen',
    declareert: (p) => (p.grafieken || []).some((g) => !g.posten?.length),
    staat: (t, html, p) => (p.grafieken || [])
      .filter((g) => !g.posten?.length)
      .every((g) => g.waarom_leeg && platte(html).includes(platte(g.waarom_leeg))),
  },
  {
    code: 'E5',
    wat: 'een kaart',
    declareert: (p) => Boolean(p.kaart?.punten?.length),
    staat: (t, html) => /<svg[\s>]/.test(html) && /<circle[\s>]/.test(html),
  },
  {
    code: 'E6',
    wat: 'een vergelijking',
    declareert: (p) => Boolean(p.vergelijking?.rijen?.length),
    /* OP DE INHOUD EN NIET OP EEN VASTE ZIN. De titel van de vergelijking en
       het label van de eerste rij komen uit het product zelf; een poort die op
       een zin van de renderer let, vuurt bij elke herformulering. */
    staat: (t, html, p) => html.includes('<table')
      && t.includes(platte(p.vergelijking.titel))
      && t.includes(platte(p.vergelijking.rijen[0].label)),
  },
  {
    code: 'E7',
    wat: 'filters met een eigen pagina',
    declareert: (p) => (p.filters || []).some((f) => f.posten?.length),
    staat: (t, html) => /href="filter-[^"]+\.html"/.test(html),
  },
  {
    code: 'E8',
    wat: 'bronvermelding of de vastgestelde reden dat er geen is',
    declareert: () => true,
    staat: (t) => t.includes('Bronvermelding'),
  },
];

/**
 * Q9 over één product: staan de §27-elementen in de GERENDEERDE productpagina,
 * en draagt de CTA een handeling naar een bestaande route van de website?
 *
 * @param {object} product
 * @param {{pad: string, inhoud: string}[]} bestanden  de bestanden VAN DIT PRODUCT
 */
export function toetsElementen(product, bestanden, { websitewortel = WORTEL } = {}) {
  const bevindingen = [];
  const bev = (code, waar, waarom) => bevindingen.push({ code: 'Q9', deelcode: code, product: product.sleutel, waar, waarom });

  const map = slug(product.sleutel);
  const indexPad = join(map, 'index.html');
  const pagina = bestanden.find((b) => b.pad === indexPad);
  if (!pagina) {
    bev('E0', indexPad, 'het product heeft geen productpagina in de uitgifte');
    return { ok: false, bevindingen };
  }
  const html = String(pagina.inhoud);
  const tekst = platte(html);

  for (const el of ELEMENTEN) {
    if (!el.declareert(product)) continue;
    if (!el.staat(tekst, html, product)) {
      bev(el.code, indexPad, `het product draagt ${el.wat} in zijn model, maar de pagina geeft het niet uit`);
    }
  }

  /* ---------------------------------------------------- de CTA met handeling */
  const cta = product.cta;
  if (!cta) {
    bev('E9', indexPad, 'het product draagt geen CTA, en §27 vraagt een contextspecifieke CTA');
  } else {
    const handelingen = cta.handelingen || [];
    if (!handelingen.length) {
      bev('E9', indexPad, 'de CTA draagt geen handeling: een kop met tekst en geen route is geen CTA');
    }
    for (const h of handelingen) {
      if (!h.pad || !h.pad.startsWith('/')) {
        bev('E9', indexPad, `de handeling '${h.label || '(zonder label)'}' draagt geen wortelrelatief pad op de website`);
        continue;
      }
      const bestand = join(websitewortel, h.pad.replace(/^\/+/, '').split('?')[0].split('#')[0]);
      if (!existsSync(bestand)) {
        bev('E9', indexPad, `de handeling verwijst naar '${h.pad}', en dat bestand bestaat niet in deze repository`);
      }
      if (!html.includes(`href="${h.pad}"`)) {
        bev('E9', indexPad, `de handeling naar '${h.pad}' staat in het model maar niet in de gerenderde pagina`);
      }
    }
    if (!handelingen.some((h) => h.conversie === true)) {
      bev('E9', indexPad, 'geen van de handelingen is aangemerkt als conversieroute');
    }
    /* DE CTA HOORT OOK OP DE ITEM- EN FILTERPAGINA'S, en dat is het halve gat:
       hij stond op twee bestanden per product terwijl een product er
       honderden heeft. Contextspecifiek betekent niets wanneer de lezer de
       CTA alleen op de voorpagina ziet. */
    for (const b of bestanden) {
      if (!b.pad.endsWith('.html')) continue;
      if (!String(b.inhoud).includes(cta.kop)) {
        bev('E10', b.pad, 'deze pagina van het product draagt geen CTA');
      }
    }
  }

  return { ok: bevindingen.length === 0, bevindingen };
}
