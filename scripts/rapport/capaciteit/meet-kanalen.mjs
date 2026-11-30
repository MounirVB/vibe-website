#!/usr/bin/env node
/* ============================================================================
   MEET DE KANALEN VAN DE CAPACITEITSKAART — read-only, serieel, rustig
   ----------------------------------------------------------------------------
   Gebruik:
     node scripts/rapport/capaciteit/meet-kanalen.mjs            alleen de kleine bestanden
     node scripts/rapport/capaciteit/meet-kanalen.mjs --alles    ook congestie_pc6 (47 MB)
     node scripts/rapport/capaciteit/meet-kanalen.mjs --json     uitvoer als JSON

   WAAROM DIT BESTAAT. `bron.mjs::KANALEN` draagt gemeten waarden met een
   datum. Een gemeten waarde veroudert, en een tabel die niemand opnieuw kan
   meten, wordt een aanname. Dit script meet haar opnieuw en zet de afwijking
   naast de vastgelegde waarde — het past NIETS aan, want een bron die
   verandert is een besluit en geen bijwerking.

   HET DOET ZEVEN VERZOEKEN OP ZIJN MEEST. Serieel, met de eigen User-Agent van
   de engine. Niet in een lus zetten en niet in een cron: deze bron is ons
   niets verschuldigd.
   ========================================================================== */
import { STATUS } from '../bronnen.mjs';
import { BESTANDEN, haalBestand } from './adapter.mjs';
import { KANALEN } from './bron.mjs';

const ALLES = process.argv.includes('--alles');
const JSON_UIT = process.argv.includes('--json');

/* Zonder --alles slaan wij het grootste bestand over. 47 MB ophalen om te
   zien of een endpoint leeft, is geen rustig gebruik. */
const SLEUTELS = Object.keys(BESTANDEN).filter((s) => ALLES || s !== 'congestie_pc6');

const uit = [];
for (const s of SLEUTELS) {
  // eslint-disable-next-line no-await-in-loop
  const r = await haalBestand(s, { maxBewaard: 1 });
  const verwacht = KANALEN[s] || {};
  uit.push({
    sleutel: s,
    pad: `/api/download/${BESTANDEN[s]}`,
    status: r.status,
    foutcode: r.foutcode || null,
    waarom: r.waarom || null,
    bytes_nu: r.omvang_bytes ?? null,
    bytes_bij_meting: verwacht.omvang_bytes ?? null,
    rijen_nu: r.waarde?.gelezen ?? null,
    rijen_bij_meting: verwacht.rijen ?? null,
    bronversie: r.bronversie ? r.bronversie.slice(0, 16) : null,
    gemeten_bij_vastlegging: verwacht.gemeten || null,
    nieuwe_kolommen: r.nieuwe_kolommen && r.nieuwe_kolommen.length ? r.nieuwe_kolommen : null,
  });
}

if (JSON_UIT) {
  process.stdout.write(`${JSON.stringify({ gemeten_op: new Date().toISOString(), kanalen: uit }, null, 2)}\n`);
} else {
  const regels = uit.map((r) => [
    r.sleutel.padEnd(34),
    String(r.status).padEnd(9),
    (r.rijen_nu === null ? '—' : String(r.rijen_nu)).padStart(8),
    (r.rijen_bij_meting === null ? '—' : String(r.rijen_bij_meting)).padStart(8),
    r.foutcode || (r.waarom ? r.waarom.slice(0, 60) : ''),
  ].join(' '));
  process.stdout.write(
    `KANAALMETING CAPACITEITSKAART — ${new Date().toISOString().slice(0, 19)}Z\n`
    + `${'bestand'.padEnd(34)} ${'status'.padEnd(9)} ${'rijen nu'.padStart(8)} ${'gemeten'.padStart(8)} opmerking\n`
    + `${regels.join('\n')}\n`
    + `\n${uit.filter((r) => r.status === STATUS.GEMETEN).length} van ${uit.length} bereikbaar`
    + `${ALLES ? '' : ' (congestie_pc6 overgeslagen; gebruik --alles)'}\n`,
  );
}
