/* ============================================================================
   UITGIFTE — TESTS BIJ ACCEPTATIECRITERIUM A1.9
   ----------------------------------------------------------------------------
   De PDF mag niet op een voorspelbaar pad bereikbaar zijn.

   De interessante tests hier zijn de NEGATIEVE: een geknoeide handtekening, een
   opgerekte vervaltijd, een hergebruikt id. Een test die alleen bewijst dat een
   geldige link werkt, bewijst niets over de beveiliging.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  maakVerwijzing, toetsVerwijzing, nieuwRapportId, sleutel, meldingBij,
  REDEN, GELDIG_SECONDEN,
} from '../uitgifte.mjs';

const OMG = { RAPPORT_UITGIFTE_SLEUTEL: 'x'.repeat(48) };
const ANDERE = { RAPPORT_UITGIFTE_SLEUTEL: 'y'.repeat(48) };
const NU = 1764000000000; // vaste klok; de tests mogen niet van de echte tijd afhangen

/** Haalt rapportId, t en s uit een pad. */
function ontleed(pad) {
  const m = pad.match(/^\/r\/([^?]+)\?t=(\d+)&s=(.+)$/);
  assert.ok(m, `pad niet te ontleden: ${pad}`);
  return { rapportId: m[1], t: m[2], s: m[3] };
}

describe('A1.9 · de verwijzing is ondertekend en verloopt', () => {
  test('een verse verwijzing is geldig', () => {
    const v = maakVerwijzing(nieuwRapportId(), { nu: NU, omgeving: OMG });
    const u = toetsVerwijzing(ontleed(v.pad), { nu: NU, omgeving: OMG });
    assert.equal(u.ok, true);
    assert.equal(u.reden, REDEN.GELDIG);
  });

  test('het pad draagt geen adres, geen gemeente en geen dataversie', () => {
    const v = maakVerwijzing(nieuwRapportId(), { nu: NU, omgeving: OMG });
    for (const verboden of ['arnhem', 'utrechtseweg', 'dv1-', 'dv2-', '0202']) {
      assert.ok(!v.pad.toLowerCase().includes(verboden), `het pad lekt '${verboden}'`);
    }
  });

  test('twee rapporten over hetzelfde pand krijgen VERSCHILLENDE id\'s', () => {
    /* Dit is de reden dat het id niet de dataversie mag zijn: die is een hash
       van de inhoud, dus identiek voor twee aanvragen over hetzelfde pand. */
    const a = nieuwRapportId();
    const b = nieuwRapportId();
    assert.notEqual(a, b);
    assert.ok(a.length >= 20, 'een id van 128 bits hoort minstens 20 tekens te zijn');
  });

  test('duizend id\'s leveren duizend verschillende waarden', () => {
    const set = new Set(Array.from({ length: 1000 }, () => nieuwRapportId()));
    assert.equal(set.size, 1000);
  });
});

describe('A1.9 · wat er NIET door mag', () => {
  test('een geknoeide handtekening wordt afgewezen', () => {
    const v = maakVerwijzing(nieuwRapportId(), { nu: NU, omgeving: OMG });
    const d = ontleed(v.pad);
    d.s = d.s.slice(0, -1) + (d.s.endsWith('A') ? 'B' : 'A');
    const u = toetsVerwijzing(d, { nu: NU, omgeving: OMG });
    assert.equal(u.ok, false);
    assert.equal(u.reden, REDEN.ONGELDIG);
  });

  test('een opgerekte vervaltijd wordt afgewezen', () => {
    /* De vervaltijd staat IN de ondertekende tekst. Wie hem ophoogt, breekt de
       handtekening — en krijgt ONGELDIG, niet een langer geldige link. */
    const v = maakVerwijzing(nieuwRapportId(), { nu: NU, omgeving: OMG });
    const d = ontleed(v.pad);
    d.t = String(Number(d.t) + 86400 * 365);
    const u = toetsVerwijzing(d, { nu: NU, omgeving: OMG });
    assert.equal(u.ok, false);
    assert.equal(u.reden, REDEN.ONGELDIG);
  });

  test('een handtekening van een ANDER rapport werkt niet op dit rapport', () => {
    const een = maakVerwijzing(nieuwRapportId(), { nu: NU, omgeving: OMG });
    const twee = maakVerwijzing(nieuwRapportId(), { nu: NU, omgeving: OMG });
    const d = ontleed(een.pad);
    d.s = ontleed(twee.pad).s;
    assert.equal(toetsVerwijzing(d, { nu: NU, omgeving: OMG }).ok, false);
  });

  test('een handtekening van een andere sleutel werkt niet', () => {
    const v = maakVerwijzing(nieuwRapportId(), { nu: NU, omgeving: ANDERE });
    const u = toetsVerwijzing(ontleed(v.pad), { nu: NU, omgeving: OMG });
    assert.equal(u.ok, false);
    assert.equal(u.reden, REDEN.ONGELDIG);
  });

  test('na de vervaltijd is de verwijzing VERLOPEN', () => {
    const v = maakVerwijzing(nieuwRapportId(), { nu: NU, omgeving: OMG });
    const later = NU + (GELDIG_SECONDEN + 1) * 1000;
    const u = toetsVerwijzing(ontleed(v.pad), { nu: later, omgeving: OMG });
    assert.equal(u.ok, false);
    assert.equal(u.reden, REDEN.VERLOPEN);
  });

  test('één seconde vóór de vervaltijd is hij nog geldig', () => {
    const v = maakVerwijzing(nieuwRapportId(), { nu: NU, omgeving: OMG });
    const net = NU + (GELDIG_SECONDEN - 1) * 1000;
    assert.equal(toetsVerwijzing(ontleed(v.pad), { nu: net, omgeving: OMG }).ok, true);
  });

  test('ontbrekende velden geven ONGELDIG en geen uitzondering', () => {
    for (const d of [
      {}, { rapportId: 'x' }, { rapportId: 'x', t: '1' }, { t: '1', s: 'a' },
      { rapportId: 'x', t: 'geen-getal', s: 'a' },
      { rapportId: 'x', t: '1e9', s: 'a' },
    ]) {
      const u = toetsVerwijzing(d, { nu: NU, omgeving: OMG });
      assert.equal(u.ok, false, `${JSON.stringify(d)} werd geaccepteerd`);
    }
  });

  test('een lege handtekening wordt afgewezen', () => {
    const v = maakVerwijzing(nieuwRapportId(), { nu: NU, omgeving: OMG });
    const d = ontleed(v.pad);
    for (const s of ['', ' ', 'null', 'undefined']) {
      assert.equal(toetsVerwijzing({ ...d, s }, { nu: NU, omgeving: OMG }).ok, false);
    }
  });
});

describe('A1.9 · de sleutel', () => {
  test('zonder sleutel wordt er NIETS uitgegeven', () => {
    const v = maakVerwijzing(nieuwRapportId(), { nu: NU, omgeving: {} });
    assert.equal(v.fout, REDEN.GEEN_SLEUTEL);
    assert.ok(!v.pad, 'er is een pad gemaakt zonder sleutel');
  });

  test('een te korte sleutel telt als geen sleutel', () => {
    assert.equal(sleutel({ RAPPORT_UITGIFTE_SLEUTEL: 'kort' }), null);
    assert.equal(sleutel({ RAPPORT_UITGIFTE_SLEUTEL: 'x'.repeat(31) }), null);
    assert.ok(sleutel({ RAPPORT_UITGIFTE_SLEUTEL: 'x'.repeat(32) }));
  });

  test('er is GEEN terugval op een ingebakken sleutel', () => {
    /* Een standaardsleutel werkt, en daarom merkt niemand dat hij er is. */
    assert.equal(sleutel({}), null);
    assert.equal(sleutel({ RAPPORT_UITGIFTE_SLEUTEL: '' }), null);
  });

  test('de sleutel staat niet in de broncode', async () => {
    const { readFileSync } = await import('node:fs');
    const { join, dirname } = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const hier = dirname(fileURLToPath(import.meta.url));
    const bron = readFileSync(join(hier, '..', 'uitgifte.mjs'), 'utf8');
    assert.ok(!/RAPPORT_UITGIFTE_SLEUTEL\s*=\s*['"][^'"]{8,}/.test(bron),
      'er staat een sleutelwaarde in de broncode');
    assert.ok(!/\|\|\s*['"][A-Za-z0-9+/=]{16,}['"]/.test(bron),
      'er staat een terugvalsleutel in de broncode');
  });
});

describe('A1.9 · wat de bezoeker te zien krijgt', () => {
  test('een verlopen link geeft 410 en legt uit waarom hij verloopt', () => {
    const m = meldingBij(REDEN.VERLOPEN);
    assert.equal(m.status, 410);
    assert.match(m.tekst, /zeven dagen/);
    assert.match(m.tekst, /Vraag gerust een nieuwe aan/);
  });

  test('een ongeldige link verraadt NIET of het rapport bestaat', () => {
    const m = meldingBij(REDEN.ONGELDIG);
    assert.equal(m.status, 404);
    for (const verraad of ['bestaat', 'gevonden', 'verwijderd', 'onbekend rapport']) {
      assert.ok(!m.tekst.toLowerCase().includes(verraad),
        `de melding zegt iets over het bestaan van het rapport: '${verraad}'`);
    }
  });

  test('een configuratiefout is 503 en geeft de bezoeker niet de schuld', () => {
    const m = meldingBij(REDEN.GEEN_SLEUTEL);
    assert.equal(m.status, 503);
    assert.match(m.tekst, /ligt aan ons/);
  });
});
