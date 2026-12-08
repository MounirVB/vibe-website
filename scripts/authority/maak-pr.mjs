#!/usr/bin/env node
/* ============================================================================
   DIGITALE PR — DE AANROEP (§28)
   ----------------------------------------------------------------------------
   Draait de keten: producten bouwen → materialen bouwen → poorten → pas dan
   schrijven. Dezelfde volgorde als maak-producten.mjs en maak-bulletin.mjs:
   er gaat niets naar schijf voordat elke poort groen is.

   Gebruik:
     node scripts/authority/maak-pr.mjs [--schrijf] [--peildatum=JJJJ-MM-DD]

   ER WORDT NIETS VERZONDEN EN NIETS GEPUBLICEERD. `--schrijf` schrijft naar
   `uitvoer/authority/pr/` op deze machine; `railpack.json` sluit `uitvoer` en
   `uitvoer/**` uit van het gepubliceerde artefact. Er is in deze hele laag geen
   netwerkmodule, geen adres en geen verzendfunctie — en dus ook geen vlag die
   er outreach van maakt. Dat is de bouwtechnische helft van het verbod van
   paragraaf 28; `pr.test.mjs` toetst het op de brontekst.
   ========================================================================== */
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bouwUitgifte } from './maak-producten.mjs';
import { bouwMaterialen, materiaalTekst } from './pr/materialen.mjs';
import { toetsMateriaal, toetsDoellijsten } from './pr/poort.mjs';
import { procesStand, ONDERDELEN } from './pr/proces.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const PRMAP = join(HIER, '..', '..', 'uitvoer', 'authority', 'pr');

/** Bouwt en toetst. Schrijft NIETS. */
export function bouwPr(opties = {}) {
  const peildatum = opties.peildatum || new Date().toISOString().slice(0, 10);
  const uitgifte = opties.uitgifte || bouwUitgifte({ peildatum });
  const pakket = bouwMaterialen(uitgifte.producten, { peildatum });

  const bevindingen = [];
  for (const m of pakket.materialen) {
    const product = uitgifte.producten.find((p) => p.sleutel === m.product);
    const tekst = materiaalTekst({ ...m, kalender: pakket.kalender });
    bevindingen.push(...toetsMateriaal({ ...m, kalender: pakket.kalender }, product, tekst).bevindingen);
  }
  bevindingen.push(...toetsDoellijsten().bevindingen);

  return {
    ok: bevindingen.length === 0,
    peildatum,
    proces: procesStand(),
    materialen: pakket.materialen,
    kalender: pakket.kalender,
    bestanden: pakket.bestanden,
    bevindingen,
    waarom: bevindingen.length
      ? `${bevindingen.length} bevinding(en) in de poorten P1–P7; er wordt niets geschreven`
      : null,
  };
}

/** Schrijft de materialen weg. Weigert zodra de poort rood is. */
export function schrijfPr({ ok, bestanden, waarom = null }, { map = PRMAP, leegmaken = true } = {}) {
  if (!ok) {
    return { geschreven: false, waarom: waarom || 'de poort is niet groen, dus er wordt niets geschreven' };
  }
  if (leegmaken && existsSync(map)) rmSync(map, { recursive: true, force: true });
  mkdirSync(map, { recursive: true });
  for (const b of bestanden) {
    const volledig = join(map, b.pad);
    mkdirSync(dirname(volledig), { recursive: true });
    writeFileSync(volledig, b.inhoud, 'utf8');
  }
  return { geschreven: true, map, aantal: bestanden.length };
}

function main() {
  const argv = process.argv.slice(2);
  const peildatum = (argv.find((a) => a.startsWith('--peildatum=')) || '').split('=')[1] || null;
  const u = bouwPr({ peildatum });

  console.log(`DIGITALE PR — peildatum ${u.peildatum}`);
  console.log(`PROCES       = ${u.proces.vulbaar} van ${u.proces.onderdelen} onderdelen vulbaar`);
  for (const o of ONDERDELEN) {
    console.log(`  ${(o.vulbaar ? 'VULBAAR' : 'NIET VULBAAR').padEnd(13)} ${o.wat}`);
    if (!o.vulbaar) console.log(`      ${o.waarom}`);
  }
  console.log(`MATERIALEN   = ${u.materialen.length}`);
  for (const m of u.materialen) {
    console.log(`  ${m.stand.padEnd(14)} ${m.product}`);
    console.log(`      ${m.citeerbare_feiten.length} citeerbare feiten, ${m.wat_dit_niet_zegt.length}x 'wat dit niet zegt', ${m.credits.length} creditregels`);
  }
  console.log(`KALENDER     = ${u.kalender.length} posten uit de registers`);
  for (const k of u.kalender) console.log(`  ${k.datum}  ${k.aanleiding}`);
  console.log(`DOELLIJSTEN  = ${Object.entries(u.proces.doellijsten).map(([k, n]) => `${k}:${n}`).join(' ')}`);

  if (!u.ok) {
    console.log('POORT        = ROOD (P1–P7)');
    for (const b of u.bevindingen.slice(0, 30)) console.log(`  ${b.code} ${b.materiaal}: ${b.waarom}`);
    console.log('GESCHREVEN   = NEE');
    console.log('EINDOORDEEL  = FAIL');
    process.exitCode = 1;
    return;
  }

  console.log('POORT        = GROEN (P1–P7)');
  if (argv.includes('--schrijf')) {
    const w = schrijfPr(u);
    console.log(`GESCHREVEN   = ${w.geschreven ? `JA — ${w.aantal} bestanden in ${w.map}` : `NEE — ${w.waarom}`}`);
  } else {
    console.log('GESCHREVEN   = NEE (geef --schrijf mee)');
  }
  console.log('VERZONDEN    = NEE    GEPUBLICEERD = NEE');
  console.log('EINDOORDEEL  = PASS');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    main();
  } catch (e) {
    console.error(`FOUT: ${e.message}`);
    process.exitCode = 1;
  }
}
