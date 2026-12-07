/* ============================================================================
   DE DEKKING VAN DE HERSTELPROEF TEGEN §60 — en niet tegen zichzelf
   ----------------------------------------------------------------------------
   WAAROM DEZE TOETS BESTAAT. `herstelproef.mjs` droeg zeven onderdelen met
   de bewering erboven dat §60 ze allemaal noemde. §60 noemt er NEGEN; de twee
   die ontbraken waren Databaseback-up en Gegevensherstel — precies de laag
   waarvan de afsluitende tekst van het script beweerde dat zij niet bestond.

   DE NOEMER KOMT UIT DE OPDRACHT EN NIET UIT HET SCRIPT. Dat is de hele
   opzet: een dekkingscontrole waarvan de noemer uit het gecontroleerde
   bestand komt, kan per definitie niet rood worden. Deze toets leest de
   opsomming van §60 uit `01-opdracht-final-completion.md` en legt die op het
   register in het script.

   DEZE TOETS NOEMT DE NEGEN ONDERDELEN NERGENS LETTERLIJK. Zij staan in de
   opdracht en in het script; een derde exemplaar hier zou de eerste twee
   kunnen laten uiteenlopen zonder dat iets rood wordt.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

import {
  PARAGRAAF_60, ALLE_ONDERDELEN, VRAAGT_POSTGRES,
  vindPgMap, proefDatabase, databaseVingerafdruk, negatieveProef,
} from '../herstelproef.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = resolve(HIER, '..', '..', '..');
const OPDRACHT = join(WORTEL, 'docs', 'strategisch-dossier', '01-opdracht-final-completion.md');
const SCRIPT = join(WORTEL, 'scripts', 'release', 'herstelproef.mjs');

/** De opsomming van §60, uit de opdracht zelf. */
function onderdelenUitDeOpdracht() {
  const tekst = readFileSync(OPDRACHT, 'utf8');
  const regels = tekst.split('\n');
  const start = regels.findIndex((r) => /^##\s*60\./.test(r));
  assert.notEqual(start, -1, 'paragraaf 60 staat niet in de opdracht; dan meet deze toets niets');
  const rest = regels.slice(start + 1);
  const einde = rest.findIndex((r) => /^##\s/.test(r));
  const blok = einde === -1 ? rest : rest.slice(0, einde);
  return blok
    .filter((r) => /^-\s+\S/.test(r))
    .map((r) => r.replace(/^-\s+/, '').replace(/\.\s*$/, '').trim());
}

describe('§60 is de noemer, en het script is de teller', () => {
  test('de opdracht levert een niet-lege opsomming — anders meet deze toets niets', () => {
    const uitBron = onderdelenUitDeOpdracht();
    assert.ok(uitBron.length >= 2, `§60 leverde ${uitBron.length} onderdelen; dan is er geen noemer`);
  });

  test('het register in het script is PRECIES de opsomming van §60, in dezelfde orde', () => {
    assert.deepEqual([...PARAGRAAF_60], onderdelenUitDeOpdracht());
  });

  test('elk §60-onderdeel wordt door precies één onderdeel van de proef gedekt', () => {
    const ongedekt = [];
    const dubbel = [];
    for (const naam of PARAGRAAF_60) {
      const treffers = ALLE_ONDERDELEN.filter((o) => o.dekt === naam);
      if (treffers.length === 0) ongedekt.push(naam);
      if (treffers.length > 1) dubbel.push(`${naam} (${treffers.length}×)`);
    }
    assert.deepEqual(ongedekt, [], `§60-onderdelen zonder proef: ${ongedekt.join(', ')}`);
    assert.deepEqual(dubbel, [], `§60-onderdelen met meer dan één proef: ${dubbel.join(', ')}`);
  });

  test('geen onderdeel claimt een §60-naam die §60 niet kent', () => {
    const vreemd = ALLE_ONDERDELEN
      .filter((o) => !PARAGRAAF_60.includes(o.dekt))
      .map((o) => `${o.naam} → ${String(o.dekt)}`);
    assert.deepEqual(vreemd, [], `onderdelen met een onbekende §60-naam: ${vreemd.join(', ')}`);
  });

  test('het aantal onderdelen is gelijk aan het aantal §60-onderdelen', () => {
    assert.equal(ALLE_ONDERDELEN.length, PARAGRAAF_60.length);
  });

  test('elk onderdeel draagt een naam en een omschrijving', () => {
    for (const o of ALLE_ONDERDELEN) {
      assert.equal(typeof o.naam, 'string');
      assert.ok(o.naam.length > 0, 'een onderdeel zonder naam is in de uitvoer niet terug te vinden');
      assert.ok(String(o.wat || '').length > 0, `onderdeel ${o.naam} draagt geen omschrijving`);
    }
  });
});

describe('de kop van het script belooft niets anders dan de lijst doet', () => {
  /* VALKUIL 6: een toelichting die iets anders belooft dan de code doet. De
     kop bevatte een telwoord dat niet bij de lijst paste. Deze toets eist dat
     elk §60-onderdeel in de kop van het script wordt genoemd, zodat een lezer
     de koppeling ziet zonder het register te hoeven lezen. */
  test('elk §60-onderdeel komt in de kop van herstelproef.mjs voor', () => {
    const bron = readFileSync(SCRIPT, 'utf8');
    const kop = bron.slice(0, bron.indexOf('========================================== */') + 1);
    const ontbreekt = PARAGRAAF_60.filter((n) => !kop.includes(n));
    assert.deepEqual(ontbreekt, [], `niet genoemd in de kop: ${ontbreekt.join(', ')}`);
  });

  test('de afsluitende tekst ontkent het bestaan van de database niet meer', () => {
    /* Dat de intelligence-database BESTAAT is in deze werkboom gemeten, niet
       aangenomen: het schema staat in migraties op schijf. */
    const migraties = join(WORTEL, 'intelligence', 'db', 'migraties');
    assert.ok(existsSync(migraties), 'intelligence/db/migraties bestaat niet; dan is de aanname onjuist');
    const bron = readFileSync(SCRIPT, 'utf8');
    assert.ok(
      !/GEEN database in dit platform/.test(bron),
      'het script ontkent nog dat er een database is, terwijl de migraties op schijf staan',
    );
  });
});

describe('de databaseproef kan niet stil voor geslaagd doorgaan', () => {
  test('zonder gereedschap is de uitkomst NIET GEDRAAID — en niet HERSTELD', () => {
    const onderdeel = ALLE_ONDERDELEN.find((o) => VRAAGT_POSTGRES.includes(o.naam));
    assert.ok(onderdeel, 'geen enkel onderdeel vraagt PostgreSQL; dan is de databasekant er niet');
    const r = proefDatabase(onderdeel, null);
    assert.equal(r.ok, false, 'een onderdeel dat niet kon draaien, mag nooit ok zijn');
    assert.equal(r.gedraaid, false);
    assert.ok(r.stappen.length > 0, 'een niet gedraaid onderdeel moet de reden dragen');
    assert.match(r.stappen[0].toelichting, /pg_dump/, 'de reden noemt het ontbrekende gereedschap niet');
  });

  test('precies de twee databaseonderdelen vragen PostgreSQL', () => {
    assert.equal(VRAAGT_POSTGRES.length, 2);
    for (const naam of VRAAGT_POSTGRES) {
      assert.ok(ALLE_ONDERDELEN.some((o) => o.naam === naam), `${naam} staat niet in de onderdelen`);
    }
  });

  test('PG_BIN gaat vóór het zoekpad — anders is de proef niet te richten', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-pgbin-'));
    for (const b of ['initdb', 'pg_ctl', 'psql', 'pg_dump', 'pg_restore']) {
      writeFileSync(join(map, b), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    }
    assert.equal(vindPgMap({ PG_BIN: map, PATH: '' }), map);
  });

  test('een map zonder het volledige gereedschap wordt niet gekozen', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-pgbin-half-'));
    writeFileSync(join(map, 'psql'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    assert.notEqual(vindPgMap({ PG_BIN: map, PATH: '' }), map);
  });
});

describe('de vingerafdruk van een database onderscheidt leeg van afwezig', () => {
  /* VALKUIL 3: een afwezige waarde die als waarde leest. Een LEGE tabel en
     een ONTBREKENDE tabel geven bij een vergelijking op rij-aantallen
     dezelfde uitkomst — nul — en een herstel dat een tabel laat vallen zou
     dan als geslaagd doorgaan. */
  const stubSql = (tabellen) => (zin) => {
    if (/information_schema\.tables/.test(zin)) return Object.keys(tabellen).join('\n');
    const m = zin.match(/from intel\."([^"]+)"/);
    const naam = m ? m[1] : null;
    const rijen = tabellen[naam] || [];
    if (/count\(\*\)/.test(zin)) return String(rijen.length);
    return rijen.length === 0 ? 'LEEG' : `hash-${rijen.join('+')}`;
  };

  test('een lege tabel en een ontbrekende tabel geven een ANDERE vingerafdruk', () => {
    const leeg = databaseVingerafdruk(stubSql({ bronnen: ['a'], auditspoor: [] }), 'db');
    const weg = databaseVingerafdruk(stubSql({ bronnen: ['a'] }), 'db');
    assert.equal(leeg.tabellen, 2);
    assert.equal(weg.tabellen, 1);
    assert.notEqual(leeg.hash, weg.hash,
      'een weggevallen lege tabel levert dezelfde vingerafdruk op; dan is dat verlies onzichtbaar');
  });

  test('gelijke inhoud geeft een gelijke vingerafdruk — anders meet zij ruis', () => {
    const een = databaseVingerafdruk(stubSql({ bronnen: ['a', 'b'] }), 'db');
    const twee = databaseVingerafdruk(stubSql({ bronnen: ['a', 'b'] }), 'db');
    assert.equal(een.hash, twee.hash);
  });

  test('één rij verschil verandert de vingerafdruk', () => {
    const een = databaseVingerafdruk(stubSql({ bronnen: ['a', 'b'] }), 'db');
    const twee = databaseVingerafdruk(stubSql({ bronnen: ['a'] }), 'db');
    assert.notEqual(een.hash, twee.hash);
  });
});

/* ==========================================================================
   HET DOSSIER MAG GEEN ANDER AANTAL NOEMEN DAN DE PROEF DRAAIT
   --------------------------------------------------------------------------
   HET GEMETEN GAT (G-e7252f1e). `releaseplan.md` zette 'back-ups / herstel /
   rollback' op 'C · gereed voor gecontroleerde deployment' met als enige
   bewijs "herstelproef.mjs, 7/7 teruggezet", en `eindrapport.md` noemde
   'back-up en herstel' in dezelfde C-rij. Twee dingen waren daaraan mis, en
   beide zijn in deze sessie gemeten:

     1 · DE NOEMER WAS VEROUDERD. De proef draagt negen onderdelen
         (`PARAGRAAF_60.length`); het dossier beweerde zeven. Dat is valkuil 7:
         een toelichting die iets anders belooft dan de code doet. Vier plekken
         in drie dossierstukken droegen dat getal.
     2 · HET BEWIJS WAS HET VERKEERDE. Negen wegwerpmappen die rondgaan,
         bewijzen dat een kopie een kopie is. Zij bewijzen geen
         BACK-UPVOORZIENING: geen manifest, geen incrementele ronde, geen
         integriteitscontrole, geen bewaartermijn. Die voorziening bestaat
         inmiddels wél — `scripts/release/opslagbackup.mjs` — en de C-rij hoort
         haar te noemen in plaats van alleen de proef.

   DEZE TOETS SCHRIJFT GEEN GETAL OP. De noemer komt uit `PARAGRAAF_60`, die
   op haar beurt door de toetsen hierboven tegen de opdracht wordt gelegd. Een
   getal hier zou bij een tiende §60-onderdeel rood worden op een uitbreiding
   in plaats van op een afwijking.
   ========================================================================== */
describe('het dossier noemt dezelfde noemer als de proef draait', () => {
  /** De dossierstukken die een CURRENTE uitspraak over de proef doen. */
  const STUKKEN = ['releaseplan.md', 'eindrapport.md', 'directie-actielijst.md'];

  /** De telwoorden die in deze dossiers voorkomen, één tot twaalf. */
  const TELWOORD = Object.freeze({
    1: 'één', 2: 'twee', 3: 'drie', 4: 'vier', 5: 'vijf', 6: 'zes',
    7: 'zeven', 8: 'acht', 9: 'negen', 10: 'tien', 11: 'elf', 12: 'twaalf',
  });

  /**
   * Elke uitspraak over de herstelproef, per dossierstuk.
   *
   * Alleen het deel van de regel NA het woord `herstelproef` wordt gelezen.
   * Dezelfde regel draagt soms ook `releasebranch.mjs 9/9`, en dat is een
   * andere noemer; wie de hele regel leest, meet twee poorten door elkaar.
   */
  function uitspraken() {
    const uit = [];
    for (const stuk of STUKKEN) {
      const pad = join(WORTEL, 'docs', 'strategisch-dossier', stuk);
      if (!existsSync(pad)) continue;
      const regels = readFileSync(pad, 'utf8').split('\n');
      regels.forEach((regel, i) => {
        const bij = regel.toLowerCase().indexOf('herstelproef');
        if (bij === -1) return;
        uit.push({ stuk, regelnummer: i + 1, staart: regel.slice(bij), regel });
      });
    }
    return uit;
  }

  test('er zijn uitspraken om te meten — anders meet deze toets niets', () => {
    assert.ok(uitspraken().length > 0,
      'geen enkel dossierstuk noemt de herstelproef; dan is er niets te vergelijken');
  });

  test('geen dossierstuk noemt een ANDER aantal onderdelen in cijfers', () => {
    const fout = [];
    for (const u of uitspraken()) {
      for (const m of u.staart.matchAll(/(\d+)\s*\/\s*(\d+)/g)) {
        if (Number(m[2]) !== PARAGRAAF_60.length) {
          fout.push(`${u.stuk}:${u.regelnummer} zegt ${m[0]} en de proef draait ${PARAGRAAF_60.length} onderdelen`);
        }
      }
    }
    assert.deepEqual(fout, [],
      `het dossier noemt een andere noemer dan de proef draait:\n  ${fout.join('\n  ')}`);
  });

  test('geen dossierstuk noemt een ANDER aantal onderdelen in telwoorden', () => {
    const juist = TELWOORD[PARAGRAAF_60.length];
    assert.ok(juist, `er is geen telwoord voor ${PARAGRAAF_60.length}; vul TELWOORD aan`);
    const fout = [];
    for (const u of uitspraken()) {
      for (const [n, woord] of Object.entries(TELWOORD)) {
        if (Number(n) === PARAGRAAF_60.length) continue;
        const patroon = new RegExp(`\\b${woord}\\s+onderdel`, 'i');
        if (patroon.test(u.staart)) {
          fout.push(`${u.stuk}:${u.regelnummer} zegt '${woord} onderdelen' en het zijn ${juist}`);
        }
      }
    }
    assert.deepEqual(fout, [],
      `het dossier noemt een ander telwoord dan de proef draait:\n  ${fout.join('\n  ')}`);
  });

  test('geen dossierstuk verwijst naar een onderdeel bij NUMMER', () => {
    /* `directie-actielijst.md` droeg "herstelproef.mjs, onderdeel 7, zet een
       beschadigde boom bit voor bit terug". Onderdeel 7 is sinds de
       databasekant erbij kwam `schedulerstaat`; de rollback staat op 9. Een
       verwijzing bij positie verschuift stil zodra de lijst groeit, en dan
       belooft het dossier bewijs over iets anders. Een verwijzing bij NAAM
       niet. */
    const fout = [];
    for (const u of uitspraken()) {
      const m = u.staart.match(/onderdeel\s+(\d+)/i);
      if (m) fout.push(`${u.stuk}:${u.regelnummer} noemt 'onderdeel ${m[1]}' in plaats van de naam`);
    }
    assert.deepEqual(fout, [],
      `het dossier verwijst naar een onderdeel bij positie:\n  ${fout.join('\n  ')}`);
  });
});

/* ==========================================================================
   DE C-RIJ VAN 'BACK-UPS / HERSTEL / ROLLBACK' NOEMT DE VOORZIENING
   ========================================================================== */
describe('de back-upstand in het dossier rust op de back-upvoorziening', () => {
  const VOORZIENING = join(WORTEL, 'scripts', 'release', 'opslagbackup.mjs');

  test('de voorziening bestaat werkelijk, met de vier handelingen', () => {
    /* VALKUIL 7 ANDERSOM: eerst meten dat de voorziening bestaat voordat het
       dossier haar mag noemen. Een rij die naar een niet-bestaand bestand
       verwijst, is geen bewijs maar een belofte. */
    assert.ok(existsSync(VOORZIENING),
      'scripts/release/opslagbackup.mjs bestaat niet; dan mag geen dossierstuk een back-upvoorziening claimen');
    const bron = readFileSync(VOORZIENING, 'utf8');
    for (const vlag of ['--maak', '--controleer', '--herstel', '--ruim']) {
      assert.ok(bron.includes(vlag),
        `de voorziening kent de handeling ${vlag} niet; zonder die vier is er geen back-upKETEN`);
    }
  });

  test("de C-rij 'back-ups / herstel / rollback' noemt de voorziening en niet alleen de proef", () => {
    const pad = join(WORTEL, 'docs', 'strategisch-dossier', 'releaseplan.md');
    assert.ok(existsSync(pad), 'releaseplan.md ontbreekt; dan is er geen stand om te toetsen');
    const regels = readFileSync(pad, 'utf8').split('\n');
    const rij = regels.find((r) => /back-ups\s*\/\s*herstel\s*\/\s*rollback/i.test(r));
    assert.ok(rij, "de rij 'back-ups / herstel / rollback' staat niet meer in releaseplan.md");
    assert.match(rij, /opslagbackup\.mjs/,
      'de rij draagt alleen de herstelproef als bewijs. Negen wegwerpmappen die rondgaan bewijzen dat '
      + 'een kopie een kopie is, niet dat er een back-upvoorziening met manifest, incrementele ronde, '
      + `integriteitscontrole en bewaartermijn is. Gemeten rij: ${rij.trim()}`);
  });

  test("de C-rij van het eindrapport noemt 'back-up en herstel' niet zonder de voorziening", () => {
    const pad = join(WORTEL, 'docs', 'strategisch-dossier', 'eindrapport.md');
    assert.ok(existsSync(pad), 'eindrapport.md ontbreekt');
    const regels = readFileSync(pad, 'utf8').split('\n');
    const rij = regels.find((r) => /gereed voor gecontroleerde deployment/i.test(r) && /back-up/i.test(r));
    if (!rij) return; /* noemt het eindrapport back-up niet in de C-rij, dan is er niets te eisen */
    assert.match(rij, /opslagbackup/,
      'de C-rij van het eindrapport noemt back-up en herstel zonder de voorziening te noemen die die '
      + `stand draagt. Gemeten rij: ${rij.trim()}`);
  });
});

describe('de negatieve proef blijft kunnen falen', () => {
  test('een beschadigde back-up levert een afwijkende vingerafdruk', () => {
    const r = negatieveProef();
    assert.equal(r.hoort_te_mislukken, true);
    assert.equal(r.mislukt, true, r.toelichting);
  });
});
