/* ============================================================================
   DE INGANG — §16, de toegestane producten DAADWERKELIJK in de lokale website
   ----------------------------------------------------------------------------
   WAT ER ONTBRAK, en het stond in de uitgifte zelf opgeschreven. De hub die
   `producten/render.mjs` maakt, draagt sinds 4 december een UITGANG naar de
   website — een lijstje routes van vibeenergy.nl — met deze aantekening erbij:

       "De INGANG — een plek in de navigatie en in een sitemap — valt buiten
        deze laag en staat als afhankelijkheid gemeld."

   Dat is precies G-384d9d78: *"de bundel is nergens vanaf de website te
   bereiken, staat in geen sitemap, in geen navigatie"*. De bundel was van
   binnenuit doorloopbaar en van buitenaf onvindbaar.

   ════════════════ WAAROM DE INGANG IN `beheer/` STAAT EN NIET IN DE WORTEL ══
   DIT IS GEMETEN EN NIET GEKOZEN. `scripts/publiek-artefact.mjs` kent drie
   soorten plaatsen:

     PUBLIEKE_MAPPEN        geserveerd in productie
     PUBLIEKE_WORTEL_EXT    een .html IN DE WORTEL is publiek
     INTERNE_WORTELPADEN    nooit geserveerd — en daar staan `beheer` en
                            `uitvoer` in

   De producten liggen in `uitvoer/authority/producten/` en `railpack.json`
   sluit `uitvoer` en `uitvoer/**` uit van het gepubliceerde artefact. Een
   ingang in de WORTEL zou dus publiek zijn en naar een pad wijzen dat in
   productie niet bestaat: een kapotte verwijzing op de echte site, en een
   publicatie die niemand heeft besloten. Het gatenregister zegt het zelf:
   *"Lokaal linken, sitemap en navigatie zijn zelfstandig uitvoerbaar; de
   daadwerkelijke publicatie is dat niet."*

   `beheer/` IS de interne schil van de lokale website. `scripts/dev-server.mjs`
   serveert de hele boom, dus `/beheer/informatieproducten.html` is lokaal een
   gewone pagina — en zij blijft buiten het artefact. Poort I6 hieronder MEET
   dat met `isPubliek()` uit publiek-artefact.mjs in plaats van het te beweren.

   ════════════════ WAT §16 NOG MEER VRAAGT, EN WAT DAARVAN MEETBAAR IS ══════
   §16: *"Gebruik actuele echte gegevens. Geen uitsluitend offline fixtures.
   Geen lege informatieproducten."* En de uitweg: *"Wanneer openbare
   Capaciteitskaart-herpublicatie niet is toegestaan, behoud de technische
   voorbereiding en activeer andere toegestane informatieproducten."*

   DAT IS DE KERN VAN DEZE LAAG EN NIET EEN BIJZAAK. De netcongestiemonitor
   staat op `UITGIFTE.GESLOTEN` met zeven kanalen en NUL waarden. Die hoort
   dus NIET als informatieproduct op de ingang te staan — dat zou het lege
   dashboard zijn dat §27 verbiedt — en hij hoort ook niet te verdwijnen, want
   §16 vraagt de technische voorbereiding te BEHOUDEN. Hij staat daarom op de
   ingang in een eigen lijst, met de reden waarom hij dicht is.

   DE SCHEIDING IS EEN MEETBARE EIGENSCHAP en geen lijst met namen: een product
   is TOEGESTAAN wanneer zijn uitgiftestand niet GESLOTEN is, het onderdelen
   heeft, en minstens één van zijn kerncijfers een WAARDE draagt met een bron en
   een meetdatum. Komt er een zevende product bij, dan valt het automatisch in
   de juiste lijst.
   ========================================================================== */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { heeftWaarde } from './producten/getal.mjs';
import { UITGIFTE } from './producten/licentiepoort.mjs';
import { esc, slug, WORTEL } from './producten/render.mjs';

/** Waar de ingang komt te staan, wortelrelatief. */
export const INGANGPAD = join('beheer', 'informatieproducten.html');

/** Waar de bundel staat, wortelrelatief — en dus ook de prefix van elke link. */
export const BUNDELMAP = join('uitvoer', 'authority', 'producten');

/**
 * De pagina's van de lokale website die naar de ingang MOETEN wijzen.
 *
 * EEN INGANG WAAR NIETS NAAR WIJST, IS GEEN INGANG. Poort I5 leest deze
 * bestanden en eist de verwijzing erin; zonder die poort zou de pagina bestaan
 * en nog steeds onvindbaar zijn — exact de stand die dit gat beschrijft.
 */
export const VERWIJZERS = Object.freeze([join('beheer', 'index.html')]);

const NL = new Intl.NumberFormat('nl-NL');

/* ---------------------------------------------------------------------------
   1 · DE SCHEIDING TOEGESTAAN / VOORBEREID
-------------------------------------------------------------------------- */

/** De kerncijfers die een WAARDE dragen MET bron en meetdatum. */
export function gevuldeCijfers(product) {
  return (product.kerncijfers || []).filter((c) => heeftWaarde(c) && c.bron && c.gemeten);
}

/**
 * Splitst de producten in wat op de ingang mag en wat technische voorbereiding
 * blijft. Elke post in `voorbereid` draagt de REDEN.
 */
export function classificeer(producten) {
  const toegestaan = [];
  const voorbereid = [];
  for (const p of producten || []) {
    const gevuld = gevuldeCijfers(p);
    const items = (p.items || []).length;
    if (p.uitgifte?.stand === UITGIFTE.GESLOTEN) {
      voorbereid.push({
        product: p,
        waarom: 'de licentiepoort staat dicht: dit product draagt geen enkele waarde uit zijn bron '
          + 'en blijft technische voorbereiding (§16). De kanalen staan klaar; de herpublicatie is '
          + 'niet toegestaan.',
      });
      continue;
    }
    if (items === 0) {
      voorbereid.push({ product: p, waarom: 'het product heeft geen enkel onderdeel' });
      continue;
    }
    if (gevuld.length === 0) {
      voorbereid.push({
        product: p,
        waarom: 'geen enkel kerncijfer draagt een waarde MET een bron en een meetdatum; dat is een '
          + 'leeg informatieproduct en §16 verbiedt die',
      });
      continue;
    }
    toegestaan.push({ product: p, gevuld, items });
  }
  return { toegestaan, voorbereid };
}

/* ---------------------------------------------------------------------------
   2 · DE PAGINA

   GEEN EIGEN OPMAAKLAAG. Zij leent `tokens.css`, `vibe.css` en `beheer.css`
   van de schil waarin zij staat, net als `beheer/index.html` doet, en zij
   draagt NUL externe bronnen.
-------------------------------------------------------------------------- */

/** De wortelrelatieve verwijzing naar de voorpagina van één product. */
export function productlink(product) {
  return `/${BUNDELMAP.split(/[\\/]/).join('/')}/${slug(product.sleutel)}/index.html`;
}

/** De verwijzing naar de hub van de bundel. */
export function hublink() {
  return `/${BUNDELMAP.split(/[\\/]/).join('/')}/index.html`;
}

function cijferregel(c) {
  const waarde = c.eenheid
    ? `${typeof c.waarde === 'number' ? NL.format(c.waarde) : c.waarde} ${c.eenheid}`
    : String(typeof c.waarde === 'number' ? NL.format(c.waarde) : c.waarde);
  return `<li><strong>${esc(c.titel)}</strong>: ${esc(waarde)}`
    + ` <span class="bh-hint">${esc(c.bron)} · gemeten ${esc(c.gemeten)}</span></li>`;
}

export function ingangHtml({ toegestaan, voorbereid, peildatum }) {
  const kaarten = toegestaan.map(({ product, gevuld, items }) => `
    <article class="bh-paneel">
      <h3><a href="${esc(productlink(product))}">${esc(product.titel)}</a></h3>
      <p class="bh-lead">${esc(product.ondertitel)}</p>
      <p class="bh-hint">${esc(NL.format(items))} onderdelen · stand ${esc(product.uitgifte.stand)}
      · peildatum ${esc(product.peildatum || peildatum)}</p>
      <ul>
${gevuld.slice(0, 4).map(cijferregel).join('\n')}
      </ul>
    </article>`).join('\n');

  const wachtend = voorbereid.map(({ product, waarom }) => `
    <li><strong>${esc(product.titel)}</strong> — ${esc(waarom)}
    <span class="bh-hint">stand ${esc(product.uitgifte?.stand || 'onbekend')}; de technische
    voorbereiding blijft staan en is niet weggehaald.</span></li>`).join('\n');

  return `<!doctype html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Informatieproducten — Vibe Acquisition Engine</title>
<meta name="robots" content="noindex,nofollow,noarchive">
<link rel="stylesheet" href="/vibe/tokens.css">
<link rel="stylesheet" href="/vibe/vibe.css">
<link rel="stylesheet" href="/beheer/beheer.css">
</head>
<body>

<header class="bh-kop">
  <div class="bh-merk">Vibe <span>Energy</span> — informatieproducten</div>
  <div class="bh-kopknoppen"><a class="ve-btn" href="/beheer/index.html">Terug naar beheer</a></div>
</header>

<main class="bh">

  <section>
    <h1>De informatieproducten van de Authority Engine</h1>
    <p class="bh-lead">Dit is de ingang vanaf de lokale website naar de bundel in
    <code>${esc(BUNDELMAP.split(/[\\/]/).join('/'))}</code>. Elk product hieronder staat op een
    register in deze repository, draagt per getal zijn bron en zijn meetdatum, en noemt wat er niet
    is gemeten.</p>
    <p class="bh-hint">Peildatum ${esc(peildatum)}. Deze pagina staat in <code>beheer/</code> en
    valt daarmee buiten het gepubliceerde artefact: er is niets gepubliceerd en niets verzonden.
    De bundel zelf staat in <code>uitvoer/</code>, dat <code>railpack.json</code> uitsluit.</p>
    <p><a class="ve-btn ve-btn--primair" href="${esc(hublink())}">Open de volledige bundel</a></p>
  </section>

  <section>
    <h2>Geactiveerd — ${esc(String(toegestaan.length))} ${toegestaan.length === 1 ? 'product' : 'producten'}</h2>
${kaarten}
  </section>

  <section>
    <h2>Technische voorbereiding — ${esc(String(voorbereid.length))} ${voorbereid.length === 1 ? 'product' : 'producten'}</h2>
    <p class="bh-lead">Deze producten staan klaar en zijn niet geactiveerd. De reden staat erbij;
    de voorbereiding is behouden en niet weggehaald.</p>
    <ul>
${wachtend || '    <li class="bh-hint">geen</li>'}
    </ul>
  </section>

</main>
</body>
</html>
`;
}

/* ---------------------------------------------------------------------------
   3 · DE POORT

     I1  elke verwijzing op de ingang wijst naar een bestand dat werkelijk in
         deze boom staat
     I2  geen GESLOTEN product staat als informatieproduct op de ingang
     I3  geen leeg informatieproduct: elk geactiveerd product draagt onderdelen
         EN minstens één gevuld kerncijfer
     I4  elk getal op de ingang draagt zijn bron en zijn meetdatum in de tekst
         waarin het staat
     I5  een pagina van de lokale website wijst naar de ingang
     I6  de ingang valt buiten het gepubliceerde artefact

   DEZE POORT TOETST DE TEKST EN NIET HET MODEL, overgenomen van
   `producten/poort.mjs`: daar stonden alle modelpoorten groen en ontbrak er
   tóch een bronvermelding in het document, omdat elke poort het MODEL toetste
   en niemand de TEKST.
-------------------------------------------------------------------------- */

/** Elke wortelrelatieve href uit een stuk HTML. */
export function hrefsUit(html) {
  return [...String(html).matchAll(/href="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((h) => h.startsWith('/'));
}

export async function toetsIngang({ html, toegestaan, voorbereid, wortel = WORTEL }) {
  const b = [];

  /* I1 — elke verwijzing bestaat werkelijk. */
  for (const href of hrefsUit(html)) {
    const pad = join(wortel, href.replace(/^\/+/, '').split('?')[0]);
    if (!existsSync(pad)) {
      b.push({
        code: 'I1',
        waar: href,
        waarom: 'deze verwijzing wijst naar een bestand dat niet in deze boom staat. Een ingang met '
          + 'een dode verwijzing is erger dan geen ingang: zij belooft een product dat er niet is. '
          + 'Draai `node scripts/authority/maak-producten.mjs --schrijf` met de vlag '
          + '`authority_producten` aan.',
      });
    }
  }

  /* I2 — geen gesloten product als informatieproduct. */
  for (const { product } of toegestaan) {
    if (product.uitgifte?.stand === UITGIFTE.GESLOTEN) {
      b.push({
        code: 'I2',
        waar: product.sleutel,
        waarom: 'dit product staat op GESLOTEN en hoort geen informatieproduct te heten; §16 vraagt '
          + 'de technische voorbereiding te BEHOUDEN en andere producten te activeren',
      });
    }
  }

  /* I3 — geen leeg informatieproduct. */
  for (const { product, gevuld, items } of toegestaan) {
    if (!items) b.push({ code: 'I3', waar: product.sleutel, waarom: 'nul onderdelen' });
    if (!gevuld.length) {
      b.push({
        code: 'I3',
        waar: product.sleutel,
        waarom: 'geen enkel kerncijfer met een waarde, een bron en een meetdatum',
      });
    }
  }

  /* I4 — elk getal op de pagina draagt bron EN meetdatum in de tekst ernaast.
     GEMETEN OP DE GERENDERDE TEKST: de regel wordt opgezocht en daar moet de
     bron en de datum in staan. Een poort die alleen het model leest, zou een
     weggerenderde bronregel niet zien. */
  for (const { product, gevuld } of toegestaan) {
    for (const c of gevuld.slice(0, 4)) {
      const regel = String(html)
        .split('\n')
        .find((r) => r.includes(esc(c.titel)));
      if (!regel) {
        b.push({ code: 'I4', waar: `${product.sleutel}.${c.sleutel}`, waarom: 'het getal staat niet in de tekst' });
        continue;
      }
      if (!regel.includes(esc(c.bron))) {
        b.push({
          code: 'I4',
          waar: `${product.sleutel}.${c.sleutel}`,
          waarom: `de bron "${c.bron}" staat niet in de regel waarin dit getal staat`,
        });
      }
      if (!regel.includes(esc(c.gemeten))) {
        b.push({
          code: 'I4',
          waar: `${product.sleutel}.${c.sleutel}`,
          waarom: `de meetdatum ${c.gemeten} staat niet in de regel waarin dit getal staat`,
        });
      }
    }
  }

  /* I5 — een pagina van de lokale website wijst naar de ingang. */
  const doel = `/${INGANGPAD.split(/[\\/]/).join('/')}`;
  for (const verwijzer of VERWIJZERS) {
    const pad = join(wortel, verwijzer);
    if (!existsSync(pad)) {
      b.push({ code: 'I5', waar: verwijzer, waarom: 'deze pagina bestaat niet' });
      continue;
    }
    if (!readFileSync(pad, 'utf8').includes(`href="${doel}"`)) {
      b.push({
        code: 'I5',
        waar: verwijzer,
        waarom: `deze pagina wijst niet naar ${doel}. Dat is precies de stand die G-384d9d78 `
          + 'beschrijft: de bundel bestaat en is van de website niet te bereiken.',
      });
    }
  }

  /* I6 — DE INGANG ÉN DE BUNDEL BLIJVEN BUITEN HET GEPUBLICEERDE ARTEFACT.

     GEMETEN OP `railpack.json` EN NIET VIA `publiek-artefact.mjs`, en dat is
     geen omweg maar de enige veilige weg. Dat bestand is een SCRIPT: het
     draait zijn hele controle bij import en sluit af met `process.exit()`.
     Gemeten op 6 december 2026 door het te importeren: de volledige
     artefactcontrole liep en dit proces werd beëindigd vóórdat de poort haar
     uitslag kon geven. Dezelfde val staat in `oplevering-consistentie.test.mjs`
     over `mutatieproef.mjs` opgeschreven.

     EN `railpack.json` IS DE GRENS VAN RECORD: dat is de excludelijst die de
     hoster leest. Een bewering over mapnamen zou een aanname zijn; dit is het
     bestand dat het doet. */
  try {
    const rp = JSON.parse(readFileSync(join(wortel, 'railpack.json'), 'utf8'));
    const exclude = Array.isArray(rp.exclude) ? rp.exclude : [];
    const gedekt = (pad) => {
      const delen = pad.split('/');
      return exclude.includes(pad)
        || delen.some((_, i) => {
          const prefix = delen.slice(0, i + 1).join('/');
          return exclude.includes(prefix) || exclude.includes(`${prefix}/**`);
        });
    };
    for (const pad of [INGANGPAD.split(/[\\/]/).join('/'), BUNDELMAP.split(/[\\/]/).join('/')]) {
      if (!gedekt(pad)) {
        b.push({
          code: 'I6',
          waar: pad,
          waarom: 'dit pad staat NIET in de excludelijst van railpack.json en valt dus binnen het '
            + 'gepubliceerde artefact. Dan wordt deze lokale ingang een publicatie die niemand '
            + 'heeft besloten, of wijst zij in productie naar een pad dat daar niet bestaat',
        });
      }
    }
  } catch (e) {
    b.push({ code: 'I6', waar: 'railpack.json', waarom: `de artefactgrens is NIET GEMETEN: ${e.message}` });
  }

  return { ok: b.length === 0, bevindingen: b };
}

/* ---------------------------------------------------------------------------
   4 · BOUWEN EN SCHRIJVEN — in die volgorde, en nooit andersom
-------------------------------------------------------------------------- */

/** Bouwt en toetst. Raakt de schijf niet aan. */
export async function bouwIngang({ producten, peildatum, wortel = WORTEL }) {
  const { toegestaan, voorbereid } = classificeer(producten);
  const html = ingangHtml({ toegestaan, voorbereid, peildatum });
  const poort = await toetsIngang({ html, toegestaan, voorbereid, wortel });
  return {
    ok: poort.ok,
    html,
    pad: INGANGPAD,
    peildatum,
    toegestaan,
    voorbereid,
    bevindingen: poort.bevindingen,
    waarom: poort.ok ? null : `${poort.bevindingen.length} bevinding(en) in de poorten I1–I6`,
  };
}

/**
 * Schrijft de ingang weg. WEIGERT zodra de poort rood is, en gooit dan niet
 * maar geeft de reden terug — dezelfde keuze als `schrijfProducten()`.
 */
export function schrijfIngang(uitgifte, { wortel = WORTEL } = {}) {
  if (!uitgifte.ok) {
    return { geschreven: false, waarom: uitgifte.waarom || 'de poort is niet groen' };
  }
  const pad = join(wortel, uitgifte.pad);
  mkdirSync(dirname(pad), { recursive: true });
  writeFileSync(pad, uitgifte.html, 'utf8');
  return { geschreven: true, pad };
}
