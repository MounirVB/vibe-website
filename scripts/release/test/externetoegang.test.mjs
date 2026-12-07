/* ============================================================================
   TOETS — §19 EXTERNE AFHANKELIJKHEDEN, DE ZEVEN STAPPEN
   ----------------------------------------------------------------------------
     node --test scripts/release/test/externetoegang.test.mjs

   §19: *"De directie wil geen algemene lijst met API-sleutels die mogelijk
   nodig zijn. Vraag uitsluitend om concrete toegang die aantoonbaar noodzakelijk
   is en niet reeds beschikbaar is."*

   DE REGEL DIE DEZE TOETS BEWAAKT is de omgekeerde van wat je verwacht. Niet
   "staat er voor elke blokkade een verzoek klaar", maar: EEN KANAAL WAARVAN
   GEMETEN IS DAT HET WERKT, MAG NIET ALS EXTERNE BLOKKADE BLIJVEN STAAN. Toen
   de meting voor het eerst draaide, bleek de Search Console-kant van INT-05 te
   werken met de sleutel die al in de bestaande infrastructuur stond — HTTP 200
   en machtiging siteFullUser op sc-domain:vibeenergy.nl. Daar hoort dus niets
   te worden aangevraagd.

   EN DE TWEEDE REGEL HOUDT DAT EERLIJK: een kanaal dat werkt, moet zeggen wat
   er dan nog LOKAAL te doen is, met een pad dat bestaat. Zonder die eis leest
   "de toegang is er al" binnen een week als "dus is het af".
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  meet, REGISTER, KANAALSTAND, stappenUitOpdracht, toegangInOmgeving,
  afhankelijkhedenUitDossier, leesMomentopname, MOMENTOPNAME, WORTEL,
} from '../externetoegang.mjs';

/* ========================================================================== */
describe('de zeven stappen komen uit §19 van de opdracht', () => {
  test('§19 levert de stappen en elke stap is tekst', () => {
    const s = stappenUitOpdracht();
    assert.equal(s.ok, true, s.waarom);
    assert.ok(s.stappen.length >= 5, `§19 leverde ${s.stappen.length} stappen`);
    assert.match(s.stappen[0], /bestaande toegestane toegang/i);
    assert.match(s.stappen[s.stappen.length - 1], /werkelijk ontbrekende toegang/i);
  });
});

/* ========================================================================== */
describe('de afhankelijkhedenlijst is geen tweede lijst', () => {
  test('zij komt uit gedeeltelijk.mjs en niet uit dit pakket', async () => {
    const d = await afhankelijkhedenUitDossier();
    assert.ok(d.length >= 3, `het dossier leverde ${d.length} externe posten`);
    for (const x of d) {
      assert.match(x.id, /^[A-Z]+-\d\d$/, `'${x.id}' is geen requirement-id`);
      assert.ok(String(x.grond).length > 40, `${x.id} draagt geen grond in het dossier`);
    }
  });

  test('elke externe post uit het dossier heeft een registerregel', async () => {
    const r = await meet();
    assert.deepEqual(r.zonder_registerregel, [],
      `externe posten zonder zeven stappen: ${r.zonder_registerregel.join(', ')}`);
  });

  test('het register noemt geen post die niet (meer) extern is', async () => {
    const r = await meet();
    assert.deepEqual(r.verouderde_registerregel, [],
      `verouderde regels: ${r.verouderde_registerregel.join(', ')}`);
  });
});

/* ========================================================================== */
describe('elke stap heeft per afhankelijkheid een antwoord', () => {
  test('geen enkele stap blijft leeg', async () => {
    const r = await meet();
    assert.deepEqual(r.stap_zonder_antwoord, [],
      `stappen zonder antwoord: ${r.stap_zonder_antwoord.join(' | ')}`);
  });

  test('stap 1 en 2 komen uit de METING en niet uit het register', async () => {
    const r = await meet();
    for (const p of r.posten) {
      const s1 = p.stappen[0].antwoord;
      const s2 = p.stappen[1].antwoord;
      /* STAP 1 NOEMT PER KANAAL EEN STAND UIT DE METING. Zou hij uit het
         register komen, dan stond daar proza en geen stand. */
      for (const k of p.kanalen) {
        assert.ok(s1.includes(k.naam), `${p.id} stap 1 noemt kanaal '${k.naam}' niet`);
        assert.ok(s1.includes(k.stand), `${p.id} stap 1 draagt geen gemeten stand voor '${k.naam}'`);
        assert.ok(s2.includes(k.naam), `${p.id} stap 2 noemt kanaal '${k.naam}' niet`);
      }
    }
  });

  test('stap 7 isoleert WAT er ontbreekt en niet dat er iets ontbreekt', async () => {
    const r = await meet();
    for (const p of r.posten) {
      const s7 = p.stappen[6].antwoord;
      assert.ok(String(s7).length > 60, `${p.id} stap 7 is te kort om een isolatie te zijn`);
      assert.match(s7, /SLEUTEL|DATASET|AANVRAAG|SCHAKELAAR|TOEGANG|KEUZE/,
        `${p.id} stap 7 zegt niet WAT voor soort toegang ontbreekt`);
    }
  });
});

/* ========================================================================== */
describe('een kanaal draagt een GEMETEN stand en nooit een aanname', () => {
  test('geen kanaal blijft op NIET_GEMETEN staan terwijl er configuratie is', async () => {
    const r = await meet();
    assert.deepEqual(r.kanaal_niet_gemeten, [],
      `kanalen met configuratie maar zonder meting: ${r.kanaal_niet_gemeten.join(' | ')}`);
  });

  test('elke stand komt uit KANAALSTAND', async () => {
    const r = await meet();
    const geldig = new Set(Object.values(KANAALSTAND));
    for (const p of r.posten) {
      for (const k of p.kanalen) assert.ok(geldig.has(k.stand), `${p.id}/${k.naam}: '${k.stand}'`);
    }
  });

  test('de meting onderscheidt WERKEND van GEWEIGERD en niet alleen aan/uit', async () => {
    const r = await meet();
    const gebruikt = Object.entries(r.per_kanaalstand).filter(([, v]) => v > 0).map(([k]) => k);
    assert.ok(gebruikt.length >= 2,
      `er wordt maar ${gebruikt.length} kanaalstand gebruikt (${gebruikt.join(', ')})`);
  });

  test('toegangInOmgeving vindt een gezette variabele en verzint er geen', () => {
    const m = leesMomentopname();
    assert.equal(m.ok, true, m.waarom);
    const gevonden = toegangInOmgeving([/^RESEND_API_KEY$/], m.opname);
    assert.ok(gevonden.length > 0, 'RESEND_API_KEY staat niet in de gemeten namen');
    for (const g of gevonden) {
      assert.equal(g.variabele, 'RESEND_API_KEY');
      assert.ok(String(g.dienst).length > 0, 'een treffer zonder dienst');
    }
    assert.deepEqual(toegangInOmgeving([/^BESTAAT_NIET_XYZ$/], m.opname), []);
  });
});

/* ==========================================================================
   DE REGEL DIE DEZE POORT ZIJN WAARDE GEEFT
   ====================================================================== */
describe('werkende toegang mag geen externe blokkade blijven heten', () => {
  test('een kanaal dat werkt, noemt het resterende LOKALE werk met een bestaand pad', async () => {
    const r = await meet();
    assert.deepEqual(r.werkend_zonder_lokaal_vervolg, [],
      `deze posten hebben werkende toegang zonder lokaal vervolg: ${r.werkend_zonder_lokaal_vervolg.join(', ')}`);
    const werkend = r.posten.filter((p) => p.kanalen.some((k) => k.stand === KANAALSTAND.AANWEZIG_EN_WERKEND));
    assert.ok(werkend.length > 0,
      'geen enkel kanaal is gemeten werkend; dan meet deze regel niets en is de meting mogelijk niet gedraaid');
    for (const p of werkend) {
      assert.ok(existsSync(join(WORTEL, p.resterend_lokaal_werk.waar)),
        `${p.id} wijst naar ${p.resterend_lokaal_werk.waar} en dat bestaat niet`);
    }
  });

  test('een werkend kanaal zonder lokaal vervolg maakt de poort ROOD', async () => {
    /* DE NEGATIEVE PROEF. Haal het vervolg weg en de poort hoort om te vallen;
       anders is de regel hierboven een vrome wens. */
    const register = structuredClone(REGISTER);
    for (const id of Object.keys(register)) register[id].resterend_lokaal_werk = null;
    const r = await meet({ register });
    assert.equal(r.ok, false, 'zonder lokaal vervolg blijft de poort groen');
    assert.ok(r.werkend_zonder_lokaal_vervolg.length > 0);
  });

  test('een vervolg dat naar een onbestaand pad wijst, maakt de poort ROOD', async () => {
    const register = structuredClone(REGISTER);
    for (const id of Object.keys(register)) {
      if (register[id].resterend_lokaal_werk) {
        register[id].resterend_lokaal_werk.waar = 'scripts/bestaat-niet-xyz.mjs';
      }
    }
    const r = await meet({ register });
    assert.equal(r.ok, false, 'een belofte naar een onbestaand bestand komt erdoor');
  });
});

/* ========================================================================== */
describe('de meting kan NIET GEMETEN zijn, en dat is geen groen', () => {
  test('zonder momentopname is er geen uitslag', async () => {
    const r = await meet({ pad: join(tmpdir(), 'geen-opname-xyz.json') });
    assert.equal(r.ok, false);
    assert.match(r.waarom, /momentopname/);
  });

  test('een momentopname zonder Google-meting zet dat kanaal op NIET_GEMETEN', async () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-ext-'));
    try {
      const pad = join(map, 'opname.json');
      const echt = JSON.parse(readFileSync(MOMENTOPNAME, 'utf8'));
      delete echt.google_toegang;
      writeFileSync(pad, JSON.stringify(echt));
      const r = await meet({ pad });
      assert.equal(r.ok, false, 'een ontbrekende meting komt als volledige uitslag door');
      assert.ok(r.kanaal_niet_gemeten.length > 0);
      const int05 = r.posten.find((p) => p.id === 'INT-05');
      for (const k of int05.kanalen) {
        assert.equal(k.stand, KANAALSTAND.NIET_GEMETEN,
          `${k.naam} kreeg stand ${k.stand} zonder dat er een meting is`);
      }
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('zonder opdrachtbestand zijn er geen stappen en dus geen uitslag', async () => {
    const r = await meet({ opdracht: join(tmpdir(), 'geen-opdracht-xyz.md') });
    assert.equal(r.ok, false);
    assert.ok(r.waarom.length > 0);
  });
});
