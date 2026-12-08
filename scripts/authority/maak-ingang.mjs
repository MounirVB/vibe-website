#!/usr/bin/env node
/* ============================================================================
   DE INGANG — DE AANROEP
   ----------------------------------------------------------------------------
   Gebruik:
     node scripts/authority/maak-ingang.mjs [--schrijf] [--peildatum=JJJJ-MM-DD]

   Draait dezelfde keten als `maak-producten.mjs`: bouw → toets → schrijf, en
   er wordt NIETS weggeschreven voordat de poorten I1–I6 groen zijn.

   DE PRODUCTEN WORDEN HIER NIET OPNIEUW GEBOUWD MAAR GELEEND. `bouwUitgifte()`
   uit `maak-producten.mjs` bouwt, rendert en toetst ze, en raakt de schijf niet
   aan. Een tweede bouwer naast die ene zou bij de eerste wijziging uiteenlopen,
   en dan heet de ingang actueel zonder het te zijn.

   GEEN VLAG OP HET SCHRIJVEN, en dat is een onderscheid met `maak-producten.mjs`
   met een grond. De vlag `authority_producten` is PUBLIEK en staat daarom
   standaard uit: §57 sluit af met "Voorkom onbedoelde publieke activering", en
   de producten zijn materiaal dat de deur uit gaat. Deze ingang gaat de deur
   NIET uit — poort I6 meet met `isPubliek()` dat zij buiten het gepubliceerde
   artefact valt — en een publieke vlag op een interne pagina zou de twee door
   elkaar halen. Wat haar wél tegenhoudt is poort I1: zonder de bundel op schijf
   zijn alle verwijzingen dood en weigert zij te schrijven.

   NUL NETWERKVERZOEKEN. Alles komt uit registers in deze repository.
   ========================================================================== */
import { fileURLToPath } from 'node:url';

import { bouwUitgifte } from './maak-producten.mjs';
import { bouwIngang, schrijfIngang } from './ingang.mjs';

export async function draai({ peildatum = null, schrijf = false } = {}) {
  const uitgifte = bouwUitgifte({ peildatum });
  const ingang = await bouwIngang({ producten: uitgifte.producten, peildatum: uitgifte.peildatum });
  if (!schrijf) return { ...ingang, producten_poort_ok: uitgifte.ok, geschreven: false };
  const w = schrijfIngang(ingang);
  return {
    ...ingang,
    producten_poort_ok: uitgifte.ok,
    geschreven: w.geschreven,
    schrijf_waarom: w.waarom || null,
  };
}

async function main() {
  const argv = process.argv.slice(2);
  const u = await draai({
    schrijf: argv.includes('--schrijf'),
    peildatum: (argv.find((a) => a.startsWith('--peildatum=')) || '').split('=')[1] || null,
  });

  console.log(`AUTHORITY-INGANG — peildatum ${u.peildatum}`);
  console.log(`PAD          = ${u.pad}`);
  console.log(`GEACTIVEERD  = ${u.toegestaan.length}`);
  for (const { product, gevuld, items } of u.toegestaan) {
    console.log(`  ${product.sleutel.padEnd(32)} ${String(items).padStart(4)} onderdelen, `
      + `${gevuld.length} gevulde kerncijfers`);
  }
  console.log(`VOORBEREID   = ${u.voorbereid.length}`);
  for (const { product, waarom } of u.voorbereid) {
    console.log(`  ${product.sleutel.padEnd(32)} ${waarom}`);
  }
  console.log(`PRODUCTPOORT = ${u.producten_poort_ok ? 'GROEN (Q1–Q10)' : 'ROOD'}`);

  if (!u.ok) {
    console.log('POORT        = ROOD (I1–I6)');
    for (const b of u.bevindingen.slice(0, 30)) console.log(`  ${b.code} ${b.waar}: ${b.waarom}`);
    if (u.bevindingen.length > 30) console.log(`  … en ${u.bevindingen.length - 30} meer`);
    console.log('GESCHREVEN   = NEE');
    console.log('EINDOORDEEL  = FAIL');
    process.exitCode = 1;
    return;
  }

  console.log('POORT        = GROEN (I1–I6)');
  console.log(`GESCHREVEN   = ${u.geschreven ? `JA — ${u.pad}` : 'NEE (geef --schrijf mee)'}`);
  console.log('GEPUBLICEERD = NEE    VERZONDEN = NEE');
  console.log('EINDOORDEEL  = PASS');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    await main();
  } catch (e) {
    console.error(`DE INGANG VIEL OM: ${e.message}`);
    process.exitCode = 1;
  }
}
