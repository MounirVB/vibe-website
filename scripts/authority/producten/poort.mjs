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
         geschreven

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
   ========================================================================== */
import { join, dirname, normalize, sep } from 'node:path';
import { scanVerbodenBeweringen } from '../../rapport/wetgeving.mjs';
import { laadPrijzen } from '../../rapport/financieel.mjs';
import { PRIJSZICHTBAARHEID } from '../../rapport/contracten.mjs';
import { EMAILPATROON, TELEFOONPATROON } from '../bulletin.mjs';
import { toetsCijfer, heeftWaarde } from './getal.mjs';
import { scanBronwaarden } from './licentiepoort.mjs';
import { slug } from './render.mjs';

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
export function toetsVerwijzingen(bestanden) {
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
