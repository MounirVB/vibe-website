/* ============================================================================
   DE SLEUTELAFDRUKPOORT LEEST CODE EN GEEN COMMENTAAR
   ----------------------------------------------------------------------------
   GEMETEN OP 5 DECEMBER 2026, pakket crm-email-avg:

     node -e "toetsSleutelAfdruk({wortel: process.cwd()})"
       → ok: false, 1 treffer: scripts/dev-server.mjs regel 225

   Die regel is geen code. Zij staat in het blokcommentaar dat de OUDE fout
   beschrijft — `GEMETEN: console.log(... ${RAPPORT_BEHEER_SLEUTEL}) zette de
   WAARDE op stdout` — en de afdrukregel zelf is daar al gerepareerd. De poort
   keurde dus de beschrijving van de reparatie af.

   DAT IS DE DUURSTE SOORT FOUT die deze repository kent: een valse bevinding.
   Een poort die bij elke run één onvermijdelijke treffer meldt, wordt een poort
   waar niemand meer naar kijkt, en dan glipt de echte treffer mee.

   DEZE TOETS PINT GEEN AANTAL EN GEEN VINDPLAATS. Er staat nergens "er hoort
   nul treffer te zijn in dev-server.mjs regel 225": dat zou de volgende
   reparatie van dat bestand tegenhouden. Wat hier wordt gemeten is de
   EIGENSCHAP, op bronnen die deze toets zelf aanlevert:

     · een VALUE-afdruk in CODE wordt gevonden, met het juiste regelnummer;
     · dezelfde tekst in COMMENTAAR wordt niet gevonden;
     · een aanwezigheidsafdruk is geen bevinding;
     · het regelnummer schuift niet op door een commentaarblok ervoor — dat is
       precies waarom `zonderCommentaar()` hier niet gebruikt kan worden.
   ========================================================================== */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { toetsSleutelAfdruk, SLEUTELVARIABELEN } from '../bewaarbeleid.mjs';

/** Een wegwerpboom met één bronbestand, zodat deze toets niets echts leest. */
function metBron(inhoud, naam = 'bron.mjs') {
  const map = mkdtempSync(join(tmpdir(), 'vibe-sleutelafdruk-'));
  writeFileSync(join(map, naam), inhoud);
  return { map, naam, op: () => rmSync(map, { recursive: true, force: true }) };
}

const SLEUTEL = SLEUTELVARIABELEN[0];

describe('de poort vindt een echte afdruk van een sleutelwaarde', () => {
  test('een kale interpolatie in code is een treffer, op het juiste regelnummer', () => {
    const b = metBron([
      'const x = 1;',
      '',
      `console.log(\`sleutel \${${SLEUTEL}}\`);`,
      '',
    ].join('\n'));
    try {
      const u = toetsSleutelAfdruk({ wortel: b.map, bestanden: [b.naam] });
      assert.equal(u.ok, false, 'een echte afdruk van de sleutelwaarde is NIET gevonden');
      assert.equal(u.treffers.length, 1);
      assert.equal(u.treffers[0].regel, 3,
        `de treffer wijst naar regel ${u.treffers[0].regel} in plaats van 3; een bevinding die naar `
        + 'de verkeerde regel wijst, is een valse bevinding');
      assert.equal(u.treffers[0].variabele, SLEUTEL);
      assert.match(u.treffers[0].herstel, /aanwezigheid/);
    } finally { b.op(); }
  });

  test('en het regelnummer schuift niet op door een commentaarblok ervóór', () => {
    /* DIT IS DE REDEN DAT `zonderCommentaar()` HIER NIET KAN: die vervangt een
       blok door één spatie, waardoor elk regelnummer erna opschuift. */
    const b = metBron([
      '/* een',
      '   blok',
      '   over vier',
      '   regels */',
      `console.log(\`sleutel \${${SLEUTEL}}\`);`,
    ].join('\n'));
    try {
      const u = toetsSleutelAfdruk({ wortel: b.map, bestanden: [b.naam] });
      assert.equal(u.treffers.length, 1, JSON.stringify(u.treffers));
      assert.equal(u.treffers[0].regel, 5,
        `de treffer wijst naar regel ${u.treffers[0].regel} in plaats van 5`);
    } finally { b.op(); }
  });

  test('een aanwezigheidsafdruk is goed gedrag en geen bevinding', () => {
    const b = metBron(`console.log(\`sleutel \${${SLEUTEL} ? 'gezet' : 'ONTBREEKT'}\`);`);
    try {
      const u = toetsSleutelAfdruk({ wortel: b.map, bestanden: [b.naam] });
      assert.equal(u.ok, true, JSON.stringify(u.treffers));
      assert.equal(u.gekeurd.length, 1, 'de regel is niet eens gekeurd; dan meet de poort niets');
      assert.equal(u.gekeurd[0].waarde, false);
    } finally { b.op(); }
  });
});

describe('de poort leest zijn eigen beschrijving NIET', () => {
  test('dezelfde afdruk in een BLOKcommentaar is geen bevinding', () => {
    const b = metBron([
      '/* DE SLEUTEL GAAT NAAR EEN BESTAND, NIET NAAR STDOUT.',
      '',
      `   GEMETEN: \`console.log(... \${${SLEUTEL}})\` zette de WAARDE op stdout.`,
      '   Dat is hier gerepareerd. */',
      `console.log(\`sleutel \${${SLEUTEL} ? 'gezet' : 'ONTBREEKT'}\`);`,
    ].join('\n'));
    try {
      const u = toetsSleutelAfdruk({ wortel: b.map, bestanden: [b.naam] });
      assert.equal(u.ok, true,
        'de poort keurt de BESCHRIJVING van een gerepareerde fout af: '
        + JSON.stringify(u.treffers));
      assert.ok(u.commentaarregels > 0, 'er zijn geen commentaarregels overgeslagen');
    } finally { b.op(); }
  });

  test('en in een REGELcommentaar ook niet', () => {
    const b = metBron(`// hier stond console.log(\`\${${SLEUTEL}}\`) en dat was fout`);
    try {
      const u = toetsSleutelAfdruk({ wortel: b.map, bestanden: [b.naam] });
      assert.equal(u.ok, true, JSON.stringify(u.treffers));
    } finally { b.op(); }
  });

  test('een blok dat op dezelfde regel sluit, verbergt de code erna niet', () => {
    /* ANDERS IS DE REPARATIE EEN GAT: wie zijn afdrukregel achter een afgesloten
       commentaar zet, zou aan de poort ontsnappen. */
    const b = metBron(`/* uitleg */ console.log(\`sleutel \${${SLEUTEL}}\`);`);
    try {
      const u = toetsSleutelAfdruk({ wortel: b.map, bestanden: [b.naam] });
      assert.equal(u.ok, false, 'code ná een afgesloten commentaar op dezelfde regel is gemist');
      assert.equal(u.treffers[0].regel, 1);
    } finally { b.op(); }
  });

  test('en code VÓÓR een openend blok ook niet', () => {
    const b = metBron([
      `console.log(\`sleutel \${${SLEUTEL}}\`); /* en daarna commentaar`,
      '   dat doorloopt */',
    ].join('\n'));
    try {
      const u = toetsSleutelAfdruk({ wortel: b.map, bestanden: [b.naam] });
      assert.equal(u.ok, false, 'code vóór een openend commentaarblok is gemist');
    } finally { b.op(); }
  });

  test('een URL met :// wordt niet als regelcommentaar gelezen', () => {
    /* Dezelfde uitzondering die scripts/qa/statisch.mjs maakt. Zonder haar zou
       alles na `https://` van de regel vallen, inclusief de afdruk. */
    const b = metBron(`console.log(\`https://x.test \${${SLEUTEL}}\`);`);
    try {
      const u = toetsSleutelAfdruk({ wortel: b.map, bestanden: [b.naam] });
      assert.equal(u.ok, false, 'de afdruk achter een URL op dezelfde regel is gemist');
    } finally { b.op(); }
  });
});

describe('de poort over de echte boom', () => {
  test('zij staat GROEN en heeft toch iets gekeurd', () => {
    /* TWEE HELFTEN, en de tweede is de reden dat deze haak bestaat: een poort
       die groen staat omdat zij nul regels heeft bekeken, meet niets. Er staat
       GEEN verwacht aantal — alleen dat het er meer dan nul zijn. */
    const u = toetsSleutelAfdruk({ wortel: new URL('../../../..', import.meta.url).pathname });
    assert.equal(u.ok, true,
      `de sleutelafdrukpoort staat rood: ${JSON.stringify(u.treffers, null, 1)}`);
    assert.ok(u.gekeurd.length > 0,
      'er is geen enkele regel gekeurd; dan is deze poort groen op een leeg resultaat');
    assert.equal(u.ontbrekend.length, 0,
      `deze bestanden zijn niet gevonden: ${u.ontbrekend.join(', ')}`);
  });
});
