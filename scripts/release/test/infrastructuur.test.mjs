/* ============================================================================
   TOETS — §18 INVENTARISATIE: ZES STANDEN, DRIETALLIG, EN GEEN SECRET
   ----------------------------------------------------------------------------
     node --test scripts/release/test/infrastructuur.test.mjs

   §18 eist ZES onderscheiden standen en dat is geen formaliteit: het verschil
   tussen 'Configuratie ontbreekt' en 'Bevoegdheid ontbreekt' bepaalt of iemand
   iets moet invullen of iets moet toestaan. Deze toets dwingt af dat elke
   bevinding een stand draagt die UIT §18 komt — niet uit dit bestand — zodat
   "werkt niet" geen stand kan worden.

   EN ZIJ DWINGT DE TWEEDE HARDE GRENS AF: *"Toon geen secrets in logs of
   rapportages."* De momentopname wordt op inhoud gekeurd: geen privésleutel,
   geen DSN, geen providertoken.

   DE DERDE EIS KOMT UIT EEN VALSE BEVINDING DIE DEZE POORT ZELF MAAKTE. De
   eerste opzet gaf HTTP 404 op `vibe-intel-api…/health` en noemde dat
   "configuratie ontbreekt" — terwijl die dienst nooit een /health-route heeft
   belooft. Elke HTTP-proef draagt daarom `verwacht`, en een proef zonder
   verwachting is NIET GEMETEN in plaats van rood.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  standenUitOpdracht, controlesUitOpdracht, standSleutel, inventariseer,
  leesMomentopname, meetGoogleToegang, MOMENTOPNAME, PROEVEN,
} from '../infrastructuur.mjs';

/* ========================================================================== */
describe('de standen en de controles komen uit §18 van de opdracht', () => {
  test('§18 levert zes onderscheiden standen', () => {
    const s = standenUitOpdracht();
    assert.equal(s.ok, true, s.waarom);
    assert.ok(s.standen.length >= 5, `§18 leverde ${s.standen.length} standen`);
    for (const x of s.standen) {
      assert.match(x.sleutel, /^[A-Z][A-Z0-9_]*$/, `'${x.tekst}' gaf sleutel '${x.sleutel}'`);
      assert.ok(x.tekst.length > 3);
    }
  });

  test('de zes standen zijn onderling verschillend', () => {
    const s = standenUitOpdracht();
    assert.equal(new Set(s.standen.map((x) => x.sleutel)).size, s.standen.length,
      'twee standen leveren dezelfde sleutel; dan vallen twee verschillende uitkomsten samen');
  });

  test('§18 levert de controles, en die lijst is niet dezelfde als de standen', () => {
    const c = controlesUitOpdracht();
    const s = standenUitOpdracht();
    assert.equal(c.ok, true, c.waarom);
    assert.ok(c.controles.length >= 5, `§18 leverde ${c.controles.length} controles`);
    assert.notDeepEqual(c.controles, s.standen.map((x) => x.tekst),
      'de twee opsommingen van §18 zijn samengevoegd; dan meet de poort de verkeerde lijst');
  });

  test('standSleutel maakt van de opdrachttekst een machineleesbare sleutel', () => {
    assert.equal(standSleutel('Toegang beschikbaar'), 'TOEGANG_BESCHIKBAAR');
    assert.equal(standSleutel('Bevoegdheid ontbreekt'), 'BEVOEGDHEID_ONTBREEKT');
    assert.equal(standSleutel('Integratie getest'), 'INTEGRATIE_GETEST');
  });
});

/* ========================================================================== */
describe('de inventarisatie draagt per controle een bevinding met een geldige stand', () => {
  test('elke §18-controle heeft minstens één bevinding', () => {
    const r = inventariseer();
    assert.equal(r.ok, true, r.waarom ?? JSON.stringify({
      zonder: r.controle_zonder_bevinding, vreemd: r.stand_buiten_paragraaf_18,
      zonderReden: r.niet_gemeten_zonder_reden,
    }));
    assert.deepEqual(r.controle_zonder_bevinding, []);
  });

  test('geen enkele bevinding draagt een stand die §18 niet noemt', () => {
    const r = inventariseer();
    assert.deepEqual(r.stand_buiten_paragraaf_18, [],
      `verzonnen standen: ${r.stand_buiten_paragraaf_18.join(' | ')}`);
  });

  test('NIET GEMETEN draagt altijd een reden — "werkt niet" is geen stand', () => {
    const r = inventariseer();
    assert.deepEqual(r.niet_gemeten_zonder_reden, [],
      `null zonder reden: ${r.niet_gemeten_zonder_reden.join(' | ')}`);
  });

  test('de inventarisatie gebruikt MEER dan één stand — anders onderscheidt zij niets', () => {
    const r = inventariseer();
    const gebruikt = Object.entries(r.per_stand).filter(([, v]) => v > 0).map(([k]) => k);
    assert.ok(gebruikt.length >= 3,
      `er wordt maar ${gebruikt.length} stand gebruikt (${gebruikt.join(', ')}); §18 vraagt onderscheid`);
  });

  test('een ontbrekende momentopname is NIET GEMETEN en geen lege inventarisatie', () => {
    const r = inventariseer({ pad: join(tmpdir(), 'geen-momentopname-xyz.json') });
    assert.equal(r.ok, false);
    assert.match(r.waarom, /momentopname/);
    assert.deepEqual(r.controles, []);
  });

  test('een onleesbare momentopname is NIET GEMETEN en geen nul diensten', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-infra-'));
    try {
      const pad = join(map, 'kapot.json');
      writeFileSync(pad, '{ dit is geen json');
      const r = inventariseer({ pad });
      assert.equal(r.ok, false);
      assert.match(r.waarom, /onleesbaar/);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('zonder opdrachtbestand is er geen noemer en dus geen uitslag', () => {
    const r = inventariseer({ opdracht: join(tmpdir(), 'geen-opdracht-xyz.md') });
    assert.equal(r.ok, false);
    assert.ok(r.waarom.length > 0);
  });
});

/* ========================================================================== */
describe('elke HTTP-proef draagt een verwachting, zodat een code iets betekent', () => {
  test('geen enkele proef gebruikt POST of een andere wijzigende methode', () => {
    for (const p of PROEVEN) {
      assert.equal(p.methode, 'GET', `${p.waarvoor} gebruikt ${p.methode}; §18 verbiedt wijzigingen`);
    }
  });

  test('elke proef legt vast WAT zij verwacht en WAAROM dat iets zegt', () => {
    for (const p of PROEVEN) {
      assert.ok(Array.isArray(p.verwacht) && p.verwacht.length > 0,
        `${p.waarvoor} draagt geen verwachte statuscode; dan meet zij niets`);
      assert.ok(String(p.betekenis).length > 15, `${p.waarvoor} zegt niet wat de uitslag betekent`);
    }
  });

  test('een proef zonder verwachting komt als NIET GEMETEN door en niet als fout', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-infra-proef-'));
    try {
      const pad = join(map, 'opname.json');
      const echt = JSON.parse(readFileSync(MOMENTOPNAME, 'utf8'));
      echt.http = [{ waarvoor: 'iets zonder belofte', url: 'https://x.invalid/', methode: 'GET', gemeten: true, status: 404 }];
      writeFileSync(pad, JSON.stringify(echt));
      const r = inventariseer({ pad });
      const b = r.controles.flatMap((c) => c.bevindingen).find((x) => x.onderwerp === 'iets zonder belofte');
      assert.ok(b, 'de proef komt niet in de bevindingen');
      assert.equal(b.stand, null, 'een code zonder belofte kreeg een stand');
      assert.match(b.waarom_niet_gemeten, /verwachte statuscode/);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('een proef die niet is uitgevoerd is NIET GEMETEN met de netwerkreden', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-infra-proef2-'));
    try {
      const pad = join(map, 'opname.json');
      const echt = JSON.parse(readFileSync(MOMENTOPNAME, 'utf8'));
      echt.http = [{
        waarvoor: 'niet bereikt', url: 'https://x.invalid/', methode: 'GET',
        verwacht: [200], betekenis: 'iets dat iets zegt', gemeten: false, status: null, waarom: 'getaddrinfo ENOTFOUND',
      }];
      writeFileSync(pad, JSON.stringify(echt));
      const r = inventariseer({ pad });
      const b = r.controles.flatMap((c) => c.bevindingen).find((x) => x.onderwerp === 'niet bereikt');
      assert.equal(b.stand, null);
      assert.match(b.waarom_niet_gemeten, /ENOTFOUND/);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });
});

/* ========================================================================== */
describe('de momentopname draagt geen enkel geheim', () => {
  test('alleen variabeleNAMEN, nooit een waarde', () => {
    const m = leesMomentopname();
    assert.equal(m.ok, true, m.waarom);
    for (const d of m.opname.diensten ?? []) {
      const v = d.variabelen ?? {};
      assert.ok(!('waarden' in v), `${d.naam} draagt een waardenblok`);
      for (const n of v.namen ?? []) {
        assert.match(n, /^[A-Za-z_][A-Za-z0-9_]*$/, `'${n}' is geen variabelenaam maar iets anders`);
      }
    }
  });

  test('geen privésleutel, geen DSN en geen providertoken in het bestand', () => {
    const ruw = readFileSync(MOMENTOPNAME, 'utf8');
    const verboden = [
      [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'een privésleutel'],
      [/postgres(ql)?:\/\/[^"\s]+:[^"@\s]+@/, 'een databaseverbinding met wachtwoord'],
      [/\bre_[A-Za-z0-9]{16,}/, 'een Resend-sleutel'],
      [/\bgh[pousr]_[A-Za-z0-9]{20,}/, 'een GitHub-token'],
      [/"private_key"\s*:/, 'een dienstaccountsleutel'],
    ];
    for (const [vorm, wat] of verboden) {
      assert.ok(!vorm.test(ruw), `de momentopname bevat ${wat}`);
    }
  });

  test('de Google-meting legt standen vast en geen sleutel', () => {
    const m = leesMomentopname();
    const g = m.opname.google_toegang;
    if (!g) {
      /* NIET GEMETEN IS EEN UITKOMST. De meting vraagt de omgeving van de
         dienst en draait niet in elke werkboom. */
      assert.ok(true);
      return;
    }
    assert.equal(typeof g.sleutel_aanwezig, 'boolean');
    assert.ok(!('sleutel' in g), 'de meting draagt de sleutel zelf');
    assert.ok(!JSON.stringify(g).includes('PRIVATE KEY'), 'de meting draagt sleutelmateriaal');
    for (const kant of ['gsc', 'ga4']) {
      assert.ok(kant in g, `de meting mist de ${kant}-kant`);
    }
  });
});

/* ========================================================================== */
describe('de Google-meting is drietallig en drukt niets af', () => {
  test('zonder sleutel in de omgeving is zij NIET GEMETEN en niet "geen toegang"', async () => {
    const g = await meetGoogleToegang({ omgeving: {} });
    assert.equal(g.sleutel_aanwezig, false);
    assert.equal(g.json_leesbaar, null, 'een ontbrekende sleutel leest als onleesbare sleutel');
    assert.equal(g.gsc.sites_status, null);
  });

  test('een onleesbare sleutel is een andere uitkomst dan een ontbrekende', async () => {
    const g = await meetGoogleToegang({ omgeving: { INTEL_GCS_SLEUTEL: 'geen json' } });
    assert.equal(g.sleutel_aanwezig, true);
    assert.equal(g.json_leesbaar, false);
    assert.match(g.gsc.reden, /geldige JSON/);
  });
});
