#!/usr/bin/env node
/* ============================================================================
   AUTHORITY ENGINE — HERMEET DE POPULATIE WAAROP DE RELEVANTIEFILTERS RUSTEN
   ----------------------------------------------------------------------------
   DIT BESTAAT OMDAT EEN VASTGELEGD GETAL VEROUDERT. `RELEVANTIEMETING` in
   relevantie.mjs draagt de telling van 30 november 2026. De populatie is open:
   bronhouders publiceren na, dus dezelfde vraag over hetzelfde venster levert
   later meer records op. Zonder dit script kan een lezer dat verschil alleen
   als fout lezen; mét dit script ziet hij naast elkaar wat er is vastgelegd en
   wat de bron vandaag zegt.

   DIT SCRIPT IS READ-ONLY EN DOET PRECIES TWEE VERZOEKEN: één telling en één
   ophaling van de records voor de uitsplitsing. Het schrijft niets, het past
   `RELEVANTIEMETING` NIET aan, en het faalt niet wanneer de getallen
   verschillen — verschil is hier de verwachte uitkomst en geen storing. Wie de
   vastlegging wil bijwerken, leest de uitvoer en past de constante met de hand
   aan, mét een nieuwe `gemeten_op`.

   GEBRUIK
     node scripts/authority/hermeet-relevantie.mjs
     node scripts/authority/hermeet-relevantie.mjs 2026-10-01 2026-11-30

   De vraag is LETTERLIJK dezelfde die `RELEVANTIEMETING.vraag` beschrijft, met
   dezelfde tien termen uit `ACM_ENERGIETERMEN` en ZONDER `dt.creator` — dus
   alle bronhouders.
   ========================================================================== */
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ACM_ENERGIETERMEN } from '../rapport/adapters/koop-sru.mjs';
import {
  RELEVANTIEMETING, LANDELIJKE_BLADEN, LOKALE_BLADEN,
  PARLEMENTAIRE_BLADEN, PARLEMENTAIRE_TYPEN, INDIVIDUELE_TYPEN,
} from './relevantie.mjs';

const SRU = 'https://repository.overheid.nl/sru';
const UA = 'vibe-report-engine/0.1 (hermeting relevantiepopulatie; read-only)';
const TIMEOUT_MS = Number(process.env.RAPPORT_TIMEOUT_MS || 30000);

/** Het aantal verzoeken dat deze run aan de bron heeft gedaan. */
let verzoeken = 0;

function bouwVraag(vanaf, tot) {
  return [
    'c.product-area==officielepublicaties',
    `dt.title any "${ACM_ENERGIETERMEN.join(' ')}"`,
    `dt.date>=${vanaf}`,
    `dt.date<=${tot}`,
  ].join(' AND ');
}

async function haal(vraag, maximum) {
  const url = `${SRU}?operation=searchRetrieve&version=2.0`
    + `&maximumRecords=${maximum}&startRecord=1&query=${encodeURIComponent(vraag)}`;
  verzoeken += 1;
  const af = AbortSignal.timeout(TIMEOUT_MS);
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/xml' }, signal: af });
  const body = await r.text();
  if (!r.ok) throw new Error(`de bron gaf HTTP ${r.status}`);
  return { body, url };
}

/** Leest `numberOfRecords`, ook met een andere naamruimte-prefix. */
export function telling(xml) {
  const m = String(xml).match(/<(?:\w+:)?numberOfRecords>(\d+)<\/(?:\w+:)?numberOfRecords>/);
  return m ? Number(m[1]) : null;
}

/**
 * Leest per record de drie velden die de uitsplitsing nodig heeft.
 *
 * Met opzet een eigen, kleine lezer en niet `ontleed()` uit de adapter: die
 * bouwt volledige recordobjecten en dit script heeft alleen id, blad en type
 * nodig. Een dunne lezer hier is navolgbaarder dan een brede elders.
 */
export function velden(xml) {
  return String(xml).split('<sru:record>').slice(1).map((r) => ({
    id: (r.match(/<dcterms:identifier>([^<]*)<\/dcterms:identifier>/) || [])[1] || null,
    blad: (r.match(/<overheidwetgeving:publicatienaam>([^<]*)</) || [])[1] || null,
    type: (r.match(/<dcterms:type scheme="[^"]*">([^<]*)</) || [])[1] || null,
    datum: (r.match(/<dcterms:date>([^<]*)</) || [])[1] || null,
  }));
}

/** De driedeling en de overlappende individuele telling, uit dezelfde lijsten
    die de filters zelf gebruiken. Een hermeting met een eigen kopie van die
    lijsten zou een ander ding meten dan de filters doen. */
export function splits(lijst) {
  const laag = (s) => String(s || '').toLowerCase();
  return {
    totaal: lijst.length,
    lokaal_blad: lijst.filter((v) => LOKALE_BLADEN.includes(v.blad)).length,
    landelijk_blad: lijst.filter((v) => LANDELIJKE_BLADEN.includes(v.blad)).length,
    parlementair: lijst.filter((v) => PARLEMENTAIRE_BLADEN.includes(v.blad)
      || PARLEMENTAIRE_TYPEN.includes(v.type)).length,
    individueel_type: lijst.filter((v) => INDIVIDUELE_TYPEN.some((t) => laag(t) === laag(v.type))).length,
    met_identifier: lijst.filter((v) => v.id).length,
    unieke_identifier: new Set(lijst.filter((v) => v.id).map((v) => v.id)).size,
    landelijke_records: lijst.filter((v) => LANDELIJKE_BLADEN.includes(v.blad)).map((v) => v.id),
  };
}

function regel(naam, vastgelegd, nu) {
  const gelijk = vastgelegd === nu;
  const teken = gelijk ? '=' : '≠';
  return `  ${naam.padEnd(20)} vastgelegd ${String(vastgelegd).padStart(5)}`
    + `   nu ${String(nu).padStart(5)}   ${teken}`;
}

async function hoofd() {
  const vanaf = process.argv[2] || RELEVANTIEMETING.venster.vanaf;
  const tot = process.argv[3] || RELEVANTIEMETING.venster.tot;
  const eigenVenster = vanaf !== RELEVANTIEMETING.venster.vanaf || tot !== RELEVANTIEMETING.venster.tot;

  const vraag = bouwVraag(vanaf, tot);
  console.log('HERMETING VAN DE RELEVANTIEPOPULATIE');
  console.log(`  venster        ${vanaf} t/m ${tot}`);
  console.log(`  vastgelegd op  ${RELEVANTIEMETING.gemeten_op}`);
  console.log(`  vraag          ${vraag}\n`);

  const t = await haal(vraag, 0);
  const totaal = telling(t.body);
  if (totaal === null) {
    console.log('De bron gaf geen numberOfRecords terug; de vorm is niet die van een SRU-antwoord.');
    process.exitCode = 1;
    return;
  }

  /* Alles in één antwoord. Een plafond is niet gemeten; bij een venster dat
     groter is dan dit, bladert de aanroeper zelf. */
  const r = await haal(vraag, Math.max(totaal, 1));
  const lijst = velden(r.body);
  const nu = splits(lijst);

  if (eigenVenster) {
    console.log(`EIGEN VENSTER — niet te vergelijken met de vastlegging.\n  totaal ${totaal}`);
    for (const [k, v] of Object.entries(nu)) {
      if (k !== 'totaal' && k !== 'landelijke_records') console.log(`  ${k.padEnd(20)} ${v}`);
    }
    console.log(`  landelijke records   ${nu.landelijke_records.join(', ') || '(geen)'}`);
    console.log(`\nverzoeken aan de bron: ${verzoeken}`);
    return;
  }

  console.log(regel('totaal', RELEVANTIEMETING.totaal, totaal));
  for (const k of ['lokaal_blad', 'landelijk_blad', 'parlementair', 'individueel_type',
    'met_identifier', 'unieke_identifier']) {
    console.log(regel(k, RELEVANTIEMETING[k], nu[k]));
  }
  console.log(`\n  landelijke records vastgelegd: ${RELEVANTIEMETING.landelijke_records.join(', ')}`);
  console.log(`  landelijke records nu:        ${nu.landelijke_records.join(', ') || '(geen)'}`);

  const anders = totaal !== RELEVANTIEMETING.totaal;
  console.log(anders
    ? '\nDE POPULATIE IS VERANDERD. Dat is de verwachte uitkomst van een open bestand en geen fout.\n'
      + 'Wie de vastlegging bijwerkt, past RELEVANTIEMETING in relevantie.mjs aan MET een nieuwe\n'
      + 'gemeten_op, en draait daarna de toetsen in scripts/authority/test/.'
    : '\nDe telling is gelijk aan de vastlegging.');
  console.log(`\nverzoeken aan de bron: ${verzoeken}`);
}

/* Alleen uitvoeren wanneer dit bestand het startpunt is; de toetsen importeren
   `telling`, `velden` en `splits` zonder het netwerk aan te raken.

   VERGELIJK VOLLEDIGE PADEN EN GEEN BESTANDSNAMEN. Een vergelijking op de
   basisnaam zou dit script ook starten vanuit een gelijknamig bestand elders,
   en dan doet een toetsrun ongevraagd netwerkverzoeken aan een overheidsbron. */
const isStartpunt = process.argv[1]
  && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isStartpunt) {
  hoofd().catch((e) => {
    console.error(`de hermeting is niet gelukt: ${e.message}`);
    process.exitCode = 1;
  });
}
