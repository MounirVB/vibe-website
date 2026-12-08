#!/usr/bin/env node
/* ============================================================================
   AUTHORITY-PRODUCTEN — DE AANROEP
   ----------------------------------------------------------------------------
   Draait de keten: bouw → render → toets → schrijf. En die volgorde is de hele
   opzet: er wordt NIETS weggeschreven voordat elke poort groen is, net als bij
   `maak-bulletin.mjs`.

   Gebruik:
     node scripts/authority/maak-producten.mjs [--schrijf] [--peildatum=JJJJ-MM-DD]

   NUL NETWERKVERZOEKEN, ALTIJD. Er is hier geen `--online`. Alle vier de
   producten staan op registers die in deze repository liggen:

     data/netbeheerders/transportvormen.json   39 vormen, 7 netbeheerders
     data/gebiedsprofielen/gemeente/*.json     341 profielen
     data/geo/gemeenten.json                   342 gemeenten
     data/bewijs/netbeheerders.json            342 gemeenten → netbeheerder
     data/bewijs/bedrijventerreinen.json       3.646 terreinen, 338 gemeenten
     data/wetgeving/verplichtingen.json        13 verplichtingen
     data/prijzen/prijsstaffels.json           16 SPRILA-posten

   Dat is het verschil met het bulletin, dat drie fixtures leest en in de
   online-stand vijf verzoeken doet. §26 noemt dat bulletin met zoveel woorden
   onvoldoende; deze vier producten staan op gemeten registers met in totaal
   duizenden posten.

   ER WORDT NIETS GEPUBLICEERD EN NIETS VERZONDEN. `--schrijf` schrijft naar
   `uitvoer/authority/producten/` op deze machine. `railpack.json` sluit
   `uitvoer` en `uitvoer/**` uit van het gepubliceerde artefact (gemeten op
   3 december 2026), en er is in dit bestand geen vlag die iets uitgeeft.
   ========================================================================== */
import { fileURLToPath } from 'node:url';
import { maakProduct as transportmonitor } from './producten/transportmonitor.mjs';
import { maakProduct as gemeenteprofielen } from './producten/gemeenteprofielen.mjs';
import {
  maakProduct as wetgevingsmonitor,
  maakWetgevingsproduct as wetgevingAlleen,
} from './producten/wetgevingsmonitor.mjs';
import { maakProduct as initiatievenmonitor } from './producten/initiatievenmonitor.mjs';
import { maakProduct as netcongestiemonitor } from './producten/netcongestiemonitor.mjs';
import { alleBestanden, bestandenVoor, schrijfProducten, slug, UITVOERMAP } from './producten/render.mjs';
import {
  toetsProduct, toetsVerwijzingen, toetsElementen, toetsVoorwaarden,
} from './producten/poort.mjs';
import { UITGIFTE } from './producten/licentiepoort.mjs';
import { staatAan, weigering } from '../vlaggen.mjs';

/**
 * De producten, in de volgorde waarin zij op de overzichtspagina staan.
 *
 * DE WETGEVINGSMONITOR STAAT ER TWEE KEER, en dat is de hele bedoeling. De
 * gecombineerde monitor draagt ook RVO-subsidiebedragen en blijft daarom
 * intern; de variant met alleen wetgeving mag volgens de eigen rechtenmeting
 * openbaar. Zonder die splitsing kan de enige inhoud die openbaar MAG, niet
 * openbaar KOMEN — zie de kop bij `VARIANT` in producten/wetgevingsmonitor.mjs.
 * Het zijn twee projecties van één bouwer en geen twee implementaties.
 */
export const BOUWERS = Object.freeze([
  transportmonitor,
  gemeenteprofielen,
  wetgevingsmonitor,
  wetgevingAlleen,
  initiatievenmonitor,
  netcongestiemonitor,
]);

/**
 * Bouwt, rendert en toetst. Schrijft NIETS.
 *
 * @param {{peildatum?: string}} [opties]
 */
export function bouwUitgifte(opties = {}) {
  const peildatum = opties.peildatum || new Date().toISOString().slice(0, 10);
  const producten = BOUWERS.map((bouw) => bouw({ peildatum }));

  const bestanden = alleBestanden(producten, { peildatum });

  const bevindingen = [];
  for (const p of producten) {
    const eigen = bestandenVoor(p, { andere: producten.filter((x) => x.sleutel !== p.sleutel) });
    const uit = toetsProduct(p, eigen);
    bevindingen.push(...uit.bevindingen);
    /* Q9 PER PRODUCT EN OP DE EIGEN BESTANDEN, want de elementen van §27 zijn
       een eigenschap van het product en niet van de bundel. */
    bevindingen.push(...toetsElementen(p, eigen).bevindingen);
    /* Q10 OOK PER PRODUCT. Een gebruiksvoorwaarde hoort bij de bron van DIT
       product, en de plaats waar zij moet worden nagekomen is de pagina van
       het onderdeel dat het gegeven draagt. */
    bevindingen.push(...toetsVoorwaarden(p, eigen).bevindingen);
  }
  /* Q8 draait over ALLE bestanden tegelijk, inclusief de hub: een verwijzing
     tussen twee producten is pas te toetsen wanneer beide in de lijst staan. */
  bevindingen.push(...toetsVerwijzingen(bestanden).bevindingen);

  /* DE REGISTERPOORT VAN DE TRANSPORTMONITOR TELT MEE. Hij hoort niet bij de
     uitgifte maar bij het register; stond hij los, dan zou een rood register
     een groen product opleveren. */
  for (const p of producten) {
    for (const b of p.registerpoort?.bevindingen || []) {
      bevindingen.push({ code: `REGISTER:${b.code}`, product: p.sleutel, waar: b.sleutel, waarom: b.waarom });
    }
  }

  return {
    ok: bevindingen.length === 0,
    peildatum,
    producten,
    bestanden,
    bevindingen,
    waarom: bevindingen.length
      ? `${bevindingen.length} bevinding(en) in de poorten Q1–Q10; er wordt niets geschreven`
      : null,
  };
}

/* ============================================================================
   DE VLAG `authority_producten` — §57, ONDERDEEL NEGEN
   ----------------------------------------------------------------------------
   DEZE VLAG IS PUBLIEK EN STAAT DAAROM STANDAARD UIT. Een Authority-product is
   materiaal dat de deur uit gaat: een bulletin, een gemeenteprofiel, een
   monitor. §57 sluit af met "Voorkom onbedoelde publieke activering", en een
   uitgifte die aan staat omdat niemand hem heeft uitgezet, is precies dat.
   `scripts/vlaggen.mjs` dwingt die combinatie af: een vlag met `publiek: true`
   mag geen `standaard: true` hebben, en het register weigert te laden als dat
   toch gebeurt.

   DE VLAG ZIT OP HET SCHRIJVEN EN NIET OP HET BOUWEN, en dat is een gemeten
   keuze. `bouwUitgifte()` bouwt, rendert en toetst — Q1 tot en met Q9, de
   registerpoort en de licentiepoort — en raakt de schijf niet aan. Dat is de
   enige manier om te zien OF er iets uitgegeven kan worden zonder het uit te
   geven, en precies de vorm die `scripts/activeer.mjs` voor elke externe
   dienst gebruikt: "een activeringsprocedure die activeert, kan niet veilig
   worden gedraaid om te KIJKEN of activeren kan". Een vlag op `bouwUitgifte()`
   zou die controle onmogelijk maken.
   ========================================================================== */

/** De hele keten, met schrijven als de poorten groen zijn. */
export function draai({ peildatum = null, schrijf = false, map = UITVOERMAP } = {}) {
  const uitgifte = bouwUitgifte({ peildatum });
  if (!schrijf) {
    return { ...uitgifte, geschreven: false };
  }
  if (!staatAan('authority_producten')) {
    return { ...uitgifte, geschreven: false, aantal: 0, map: null, schrijf_waarom: weigering('authority_producten') };
  }
  const w = schrijfProducten(uitgifte, { map });
  return { ...uitgifte, geschreven: w.geschreven, map: w.map || null, aantal: w.aantal || 0, schrijf_waarom: w.waarom || null };
}

/* ------------------------------------------------------------------- CLI */

function leesVlaggen(argv) {
  return {
    schrijf: argv.includes('--schrijf'),
    peildatum: (argv.find((a) => a.startsWith('--peildatum=')) || '').split('=')[1] || null,
  };
}

function main() {
  const v = leesVlaggen(process.argv.slice(2));
  const u = draai(v);

  console.log(`AUTHORITY-PRODUCTEN — peildatum ${u.peildatum}`);
  console.log('STAND        = OFFLINE (eigen registers, 0 netwerkverzoeken)');
  console.log(`PRODUCTEN    = ${u.producten.length}`);
  for (const p of u.producten) {
    const items = (p.items || []).length;
    console.log(`  ${p.uitgifte.stand.padEnd(9)} ${String(items).padStart(4)} onderdelen  ${p.sleutel}`
      + `${p.uitgifte.stand === UITGIFTE.GESLOTEN ? '  (geen waarden — licentiepoort dicht)' : ''}`);
    for (const c of (p.kerncijfers || []).slice(0, 3)) {
      const w = c.waarde === null ? 'niet gemeten' : c.waarde;
      console.log(`      ${String(c.sleutel).padEnd(26)} ${w}`);
    }
  }
  console.log(`BESTANDEN    = ${u.bestanden.length}`);
  for (const p of u.producten) {
    console.log(`  ${slug(p.sleutel).padEnd(34)} ${bestandenVoor(p).length}`);
  }

  if (!u.ok) {
    console.log('POORT        = ROOD (Q1–Q10)');
    for (const b of u.bevindingen.slice(0, 40)) {
      console.log(`  ${b.code} ${b.product} ${b.waar}: ${b.waarom}`);
    }
    if (u.bevindingen.length > 40) console.log(`  … en ${u.bevindingen.length - 40} meer`);
    console.log('GESCHREVEN   = NEE');
    console.log('EINDOORDEEL  = FAIL');
    process.exitCode = 1;
    return;
  }

  console.log('POORT        = GROEN (G1–G3, Q1–Q10)');
  console.log(`GESCHREVEN   = ${u.geschreven ? `JA — ${u.aantal} bestanden in ${u.map}` : 'NEE (geef --schrijf mee)'}`);
  console.log('GEPUBLICEERD = NEE    VERZONDEN = NEE');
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
