#!/usr/bin/env node
/* ============================================================================
   HERSTELPROEF — back-up maken, iets stukmaken, en het werkelijk terugzetten
   ----------------------------------------------------------------------------
     node scripts/release/herstelproef.mjs [--json] [--houd]

   §60 van de opdracht, letterlijk: "Voer een daadwerkelijke herstelproef uit.
   Een beschreven herstelprocedure zonder testbewijs is onvoldoende."

   DAT IS DE HELE REDEN DAT DIT SCRIPT BESTAAT. Een back-upprocedure die nooit
   is teruggezet, is een aanname. Dit script maakt daarom per onderdeel een
   back-up, MAAKT HET ONDERDEEL VERVOLGENS STUK, zet het terug, en vergelijkt
   bit voor bit met de begintoestand. Pas als die vergelijking klopt, staat er
   HERSTELD.

   NEGEN ONDERDELEN — precies de negen die §60 opsomt, en de lijst in dit
   script wordt door `test/herstelproef-dekking.test.mjs` tegen de opsomming
   in de opdracht zelf gelegd. Die toets bestaat omdat hier eerst ZEVEN
   onderdelen stonden met de bewering erboven dat §60 ze allemaal noemde; §60
   noemde er negen, en de twee die ontbraken waren juist de databasekant.

     §60-onderdeel                      onderdeel in dit script
     ---------------------------------  ----------------------------------
     Databaseback-up                    databaseback-up
     Gegevensherstel                    gegevensherstel
     Configuratieherstel                configuratie
     Rapportageherstel                  rapportageopslag
     Geografische dataversies           geografische dataversies
     Capacity Intelligence-snapshots    Capacity-momentopname
     Schedulerherstel                   schedulerstaat
     Queueherstel                       wachtrij
     Release-rollback                   release-rollback

   ER IS WEL EEN DATABASE, en de eerdere versie van dit script beweerde van
   niet. Gemeten op 3 december 2026: `intelligence/db/migraties` draagt 60
   SQL-migraties op schema `intel`, `intelligence/railpack.json` installeert
   `postgresql-client-17`, en `intelligence/package.json` draagt de scripts
   `backup` en `restoretest`. Die laag viel buiten deze proef.

   DE DATABASEONDERDELEN DRAAIEN OP EEN EIGEN WEGWERPCLUSTER. `initdb` in een
   tijdelijke map, een server op een unix-socket IN die map, en `pg_ctl stop`
   plus opruimen in de finally. Er wordt nooit verbonden met een bestaande
   cluster, nooit met `INTEL_DB_URL`, en er wordt geen proces gedood dat deze
   proef niet zelf heeft gestart. Ontbreekt het PostgreSQL-gereedschap, dan
   staan die twee onderdelen op NIET GEDRAAID met de reden erbij en is het
   eindoordeel ONVOLLEDIG — nooit PASS.

   WAT DIT SCRIPT NOOIT AANRAAKT, en dat is de belangrijkste eigenschap.

   HET WERKT IN EEN WEGWERPKOPIE. Elk onderdeel wordt eerst naar een eigen
   tijdelijke map gekopieerd; de PROEF draait daarin, en het stukmaken gebeurt
   daar. De echte opslag van deze machine, de echte `data/` en de echte
   werkboom blijven onaangeroerd. Een herstelproef die de echte data stukmaakt
   om te bewijzen dat zij terug te zetten is, is geen proef maar een incident.

   DE ROLLBACK RAAKT GIT NIET. Onderdeel 7 kopieert de huidige boomtoestand
   naar een wegwerpmap, verandert daar iets, en zet die kopie terug. Er wordt
   geen `git reset`, geen `git checkout` en geen `git clean` gedraaid — dat
   zijn handelingen in een werkboom waarin meerdere sessies werken.
   ========================================================================== */
import {
  mkdtempSync, mkdirSync, cpSync, rmSync, readdirSync, readFileSync,
  writeFileSync, statSync, existsSync,
} from 'node:fs';
import { join, dirname, resolve, relative, delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const DIT_BESTAND = fileURLToPath(import.meta.url);
const WORTEL = resolve(dirname(DIT_BESTAND), '..', '..');
const argv = process.argv.slice(2);
const ALS_JSON = argv.includes('--json');
const HOUD = argv.includes('--houd');

const uit = (s = '') => { if (!ALS_JSON) console.log(s); };

/* ----------------------------------------------------------------------------
   §60 ALS DATA — de negen onderdelen, letterlijk zoals de opdracht ze noemt
   ----------------------------------------------------------------------------
   Deze lijst staat hier als DATA en niet als proza, zodat een toets haar
   tegen `docs/strategisch-dossier/01-opdracht-final-completion.md` kan
   leggen. Een kop die een aantal bewéért en een lijst die iets anders doet,
   is precies het defect dat deze proef eerder droeg.
-------------------------------------------------------------------------- */
export const PARAGRAAF_60 = Object.freeze([
  'Databaseback-up',
  'Gegevensherstel',
  'Configuratieherstel',
  'Rapportageherstel',
  'Geografische dataversies',
  'Capacity Intelligence-snapshots',
  'Schedulerherstel',
  'Queueherstel',
  'Release-rollback',
]);

/* ----------------------------------------------------------------------------
   DE VINGERAFDRUK VAN EEN MAP
   ----------------------------------------------------------------------------
   Niet "bestaat het bestand" maar: is de INHOUD identiek. Een herstel dat de
   bestanden terugzet met andere inhoud, is geen herstel — en een
   vergelijking op aantal bestanden zou dat niet zien.

   DE PADEN GAAN MEE IN DE HASH, gesorteerd. Twee mappen met dezelfde
   bestanden onder andere namen zijn niet dezelfde map.
-------------------------------------------------------------------------- */
function bestanden(wortel) {
  const uitkomst = [];
  const loop = (map) => {
    for (const naam of readdirSync(map).sort()) {
      const vol = join(map, naam);
      const st = statSync(vol);
      if (st.isDirectory()) loop(vol);
      else if (st.isFile()) uitkomst.push(vol);
    }
  };
  if (existsSync(wortel)) loop(wortel);
  return uitkomst;
}

function vingerafdruk(wortel) {
  const h = createHash('sha256');
  let n = 0;
  let bytes = 0;
  for (const pad of bestanden(wortel)) {
    const rel = relative(wortel, pad).split('\\').join('/');
    const inhoud = readFileSync(pad);
    h.update(rel);
    h.update(inhoud);
    n += 1;
    bytes += inhoud.length;
  }
  return { hash: h.digest('hex'), bestanden: n, bytes };
}

const nf = (n) => new Intl.NumberFormat('nl-NL').format(n);

/* ----------------------------------------------------------------------------
   DE PROEF PER ONDERDEEL
   ----------------------------------------------------------------------------
   Vijf stappen, en alle vijf moeten slagen:
     1 · de BRON klaarzetten in een wegwerpmap (nooit de echte data)
     2 · een BACK-UP maken
     3 · de bron STUKMAKEN — en meten dat hij werkelijk anders is
     4 · TERUGZETTEN uit de back-up
     5 · VERGELIJKEN met de vingerafdruk van stap 1

   Stap 3 is de stap die het vaakst ontbreekt in een herstelproef, en zonder
   die stap meet stap 5 niets: een vergelijking van een map met zichzelf
   klopt altijd.
-------------------------------------------------------------------------- */
function proef({ naam, wat, dekt, zetKlaar, maakStuk }) {
  const werk = mkdtempSync(join(tmpdir(), 'vibe-herstel-'));
  const bron = join(werk, 'bron');
  const backup = join(werk, 'backup');
  mkdirSync(bron, { recursive: true });

  const r = {
    naam, wat, dekt, stappen: [], ok: false, werkmap: werk,
  };
  const stap = (hoe, ok, toelichting) => { r.stappen.push({ hoe, ok, toelichting }); return ok; };

  try {
    /* 1 · de bron */
    const klaar = zetKlaar(bron);
    const begin = vingerafdruk(bron);
    if (!stap('klaarzetten', begin.bestanden > 0,
      `${nf(begin.bestanden)} bestanden, ${nf(begin.bytes)} bytes${klaar?.toelichting ? ` — ${klaar.toelichting}` : ''}`)) {
      return r;
    }
    r.begin = begin;

    /* 2 · de back-up. Een kopie met behoud van tijden; geen archiefformaat,
       want een herstelproef die eerst een eigen archiefformaat moet bewijzen,
       meet twee dingen door elkaar. */
    cpSync(bron, backup, { recursive: true, preserveTimestamps: true });
    const naBackup = vingerafdruk(backup);
    if (!stap('back-up', naBackup.hash === begin.hash,
      naBackup.hash === begin.hash
        ? `identiek: ${naBackup.hash.slice(0, 16)}…`
        : `de back-up WIJKT AF van de bron (${naBackup.bestanden} vs ${begin.bestanden} bestanden)`)) {
      return r;
    }

    /* 3 · stukmaken, en meten dat het werkelijk stuk is */
    const schade = maakStuk(bron);
    const naSchade = vingerafdruk(bron);
    if (!stap('stukmaken', naSchade.hash !== begin.hash,
      naSchade.hash === begin.hash
        ? 'de bron is NIET veranderd; dan meet de vergelijking straks niets'
        : `${schade} — ${nf(naSchade.bestanden)} bestanden over (was ${nf(begin.bestanden)})`)) {
      return r;
    }

    /* 4 · terugzetten */
    rmSync(bron, { recursive: true, force: true });
    cpSync(backup, bron, { recursive: true, preserveTimestamps: true });

    /* 5 · vergelijken */
    const na = vingerafdruk(bron);
    r.na = na;
    r.ok = stap('terugzetten', na.hash === begin.hash,
      na.hash === begin.hash
        ? `HERSTELD, vingerafdruk gelijk: ${na.hash.slice(0, 16)}…`
        : `NIET hersteld: ${na.hash.slice(0, 16)}… tegen ${begin.hash.slice(0, 16)}… `
          + `(${nf(na.bestanden)} tegen ${nf(begin.bestanden)} bestanden)`);
    return r;
  } catch (e) {
    stap('fout', false, e.message);
    return r;
  } finally {
    if (!HOUD) { try { rmSync(werk, { recursive: true, force: true }); } catch { /* laat staan */ } }
  }
}

/* ----------------------------------------------------------------------------
   HULP: ECHTE GEGEVENS NABOOTSEN ZONDER DE ECHTE AAN TE RAKEN
-------------------------------------------------------------------------- */
function kopieerUitRepo(naar, paden) {
  let gekopieerd = 0;
  for (const p of paden) {
    const van = join(WORTEL, p);
    if (!existsSync(van)) continue;
    const doel = join(naar, p);
    mkdirSync(dirname(doel), { recursive: true });
    cpSync(van, doel, { recursive: true });
    gekopieerd += 1;
  }
  return gekopieerd;
}

/** Een rapportage zoals `api/rapport/opslag.js` haar wegschrijft. */
function maakRapportage(map, id, bytesPdf) {
  const m = join(map, id);
  mkdirSync(m, { recursive: true });
  writeFileSync(join(m, 'meta.json'), `${JSON.stringify({
    rapport_id: id,
    status: 'GEREED',
    aangemaakt: '2026-12-03T09:00:00.000Z',
    vervalt: '2026-12-10T09:00:00.000Z',
    titel: `Proefrapportage ${id}`,
    modules: [{ sleutel: 'dak', naam: 'Dak', status: 'GEREED' }],
  }, null, 2)}\n`);
  writeFileSync(join(m, 'rapport.html'), `<h1>Proefrapportage ${id}</h1>`);
  /* Een PDF van de juiste orde van grootte, met een vaste vulling zodat de
     vingerafdruk tussen runs van dit script niet verandert. */
  writeFileSync(join(m, 'rapport.pdf'), Buffer.alloc(bytesPdf, 0x25));
  return m;
}

/* ============================================================================
   DE WEGWERPCLUSTER — §60 "Databaseback-up" en "Gegevensherstel"
   ----------------------------------------------------------------------------
   EEN EIGEN POSTGRES IN EEN TIJDELIJKE MAP. Geen bestaande cluster, geen
   `INTEL_DB_URL`, geen poort op localhost: de server luistert UITSLUITEND op
   een unix-socket in de wegwerpmap (`-h ''` zet het TCP-luisteren uit). Twee
   gelijktijdige herstelproeven kunnen elkaar daardoor niet raken, en een
   andere sessie op deze machine kan deze cluster niet eens bereiken.
========================================================================== */

/** De map met het PostgreSQL-gereedschap, of null. */
export function vindPgMap(omgeving = process.env) {
  const nodig = ['initdb', 'pg_ctl', 'psql', 'pg_dump', 'pg_restore'];
  const kandidaten = [];
  if (omgeving.PG_BIN) kandidaten.push(omgeving.PG_BIN);
  for (const deel of String(omgeving.PATH || '').split(delimiter)) {
    if (deel) kandidaten.push(deel);
  }
  /* Vaste plekken van de pakketbeheerders op dit platform. Geen enkel pad
     hieronder noemt een gebruiker of een machine. */
  kandidaten.push(
    '/opt/homebrew/opt/postgresql@17/bin',
    '/opt/homebrew/opt/postgresql@16/bin',
    '/opt/homebrew/bin',
    '/usr/local/opt/postgresql@17/bin',
    '/usr/local/opt/postgresql@16/bin',
    '/usr/lib/postgresql/17/bin',
    '/usr/lib/postgresql/16/bin',
    '/usr/bin',
  );
  for (const map of kandidaten) {
    if (nodig.every((b) => existsSync(join(map, b)))) return map;
  }
  return null;
}

/**
 * Start een wegwerpcluster en geeft een handvat terug. De aanroeper MOET
 * `stop()` in een finally aanroepen; die stopt uitsluitend het proces dat
 * deze functie zelf heeft gestart, via `pg_ctl -D <eigen datamap>`.
 */
function wegwerpCluster(pgMap) {
  const werk = mkdtempSync(join(tmpdir(), 'vibe-herstel-pg-'));
  const data = join(werk, 'data');
  const rol = 'vibe_herstelproef';
  const draai = (bin, args) => execFileSync(join(pgMap, bin), args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PGHOST: werk, PGUSER: rol, PGPASSWORD: '' },
  }).toString();

  draai('initdb', ['-D', data, '-U', rol, '--auth=trust', '-E', 'UTF8']);
  draai('pg_ctl', ['-D', data, '-o', `-k ${werk} -h ''`, '-l', join(werk, 'server.log'), '-w', 'start']);

  let gestopt = false;
  return {
    werk,
    rol,
    sql(zin, db = 'postgres') {
      return draai('psql', ['-d', db, '-v', 'ON_ERROR_STOP=1', '-At', '-c', zin]).trim();
    },
    dump(db, bestand) {
      draai('pg_dump', ['-d', db, '-Fc', '-f', bestand]);
    },
    dumpInhoud(bestand) {
      return draai('pg_restore', ['--list', bestand]);
    },
    herstel(db, bestand) {
      draai('pg_restore', ['-d', db, '--no-owner', bestand]);
    },
    stop() {
      if (gestopt) return;
      gestopt = true;
      try { draai('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop']); } catch { /* al weg */ }
      if (!HOUD) { try { rmSync(werk, { recursive: true, force: true }); } catch { /* laat staan */ } }
    },
  };
}

/* De tabelnamen komen uit `intelligence/db/migraties`; de RIJEN zijn
   nagebootst. Een herstelproef op echte goedkeuringen, gebruikers en een
   auditspoor zou persoonsgegevens aanraken om een back-up te bewijzen. */
const SCHEMA = 'intel';
const ZET_SCHEMA = `
  create schema ${SCHEMA};
  create table ${SCHEMA}.migraties (versie text primary key, naam text not null, toegepast_op timestamptz not null);
  create table ${SCHEMA}.bronnen (id int primary key, sleutel text not null unique, actief boolean not null);
  create table ${SCHEMA}.brondocumenten (id int primary key, bron_id int not null references ${SCHEMA}.bronnen(id), titel text not null, hash text not null);
  create table ${SCHEMA}.publicaties (id int primary key, pad text not null, uitgegeven_op date);
  create table ${SCHEMA}.auditspoor (id int primary key, wat text not null);
  insert into ${SCHEMA}.migraties values
    ('0001','grondslag','2026-01-02T08:00:00Z'),
    ('0002','bronnen','2026-01-03T08:00:00Z'),
    ('0060','invarianten','2026-11-30T08:00:00Z');
  insert into ${SCHEMA}.bronnen values (1,'netbeheerders',true),(2,'wetgeving',true),(3,'kadaster',false);
  insert into ${SCHEMA}.brondocumenten values
    (1,1,'Capaciteitskaart','a1b2c3'),(2,1,'Transportvormen','d4e5f6'),(3,2,'Verplichtingen','070809');
  insert into ${SCHEMA}.publicaties values (1,'/nieuws/eerste',null),(2,'/nieuws/tweede','2026-11-28');
`;

/**
 * De vingerafdruk van een DATABASE: per tabel het aantal rijen en een hash
 * over de rijen zelf, in vaste orde.
 *
 * EEN LEGE TABEL IS NIET HETZELFDE ALS EEN ONTBREKENDE. De eerste levert
 * `0:LEEG`, de tweede valt uit de tabellijst en verandert daarmee de
 * vingerafdruk. Een vergelijking op alleen rij-aantallen zou een
 * weggevallen tabel met nul rijen niet zien.
 */
export function databaseVingerafdruk(sql, db) {
  const tabellen = sql(
    `select table_name from information_schema.tables where table_schema = '${SCHEMA}' order by table_name`,
    db,
  ).split('\n').map((s) => s.trim()).filter(Boolean);
  const delen = [];
  for (const t of tabellen) {
    const n = Number(sql(`select count(*) from ${SCHEMA}."${t}"`, db));
    const h = sql(
      `select coalesce(md5(string_agg(r::text, '|' order by r::text)), 'LEEG') from ${SCHEMA}."${t}" r`,
      db,
    );
    delen.push(`${t}:${n}:${h}`);
  }
  const tekst = delen.join('\n');
  return {
    tabellen: tabellen.length,
    namen: tabellen,
    tekst,
    hash: createHash('sha256').update(tekst).digest('hex'),
  };
}

/**
 * De vijf stappen van `proef()`, maar op een database in plaats van een map.
 * Dezelfde vorm met opzet: stap 3 maakt werkelijk stuk, en stap 5 vergelijkt
 * met de vingerafdruk van stap 1.
 */
export function proefDatabase({ naam, wat, dekt, voerUit }, pgMap) {
  const r = { naam, wat, dekt, stappen: [], ok: false, gedraaid: false };
  const stap = (hoe, ok, toelichting) => { r.stappen.push({ hoe, ok, toelichting }); return ok; };
  if (!pgMap) {
    stap('gereedschap', false,
      'initdb, pg_ctl, psql, pg_dump en pg_restore zijn niet gevonden — dit onderdeel is NIET GEDRAAID');
    return r;
  }
  let cluster = null;
  try {
    cluster = wegwerpCluster(pgMap);
    r.gedraaid = true;
    voerUit({ cluster, stap, r });
    return r;
  } catch (e) {
    stap('fout', false, (e.stderr ? String(e.stderr) : e.message).split('\n').slice(0, 3).join(' / '));
    return r;
  } finally {
    if (cluster) cluster.stop();
  }
}

/* ========================================================================== */
const DATABASE_ONDERDELEN = [
  {
    naam: 'databaseback-up',
    dekt: 'Databaseback-up',
    wat: 'een pg_dump die aantoonbaar ELKE tabel en elke rij draagt',
    /* WAT HIER WORDT GEMETEN, en waarom dit niet hetzelfde is als het
       onderdeel hieronder: een back-up kan bestaan, bytes hebben en tóch
       incompleet zijn. Een `pg_dump --exclude-table` levert een geldig
       bestand dat bij terugzetten stil een tabel mist. Deze proef zet de
       dump daarom terug in een TWEEDE, VERSE database en vergelijkt de
       vingerafdruk met het origineel — de bron blijft onaangeroerd. */
    voerUit: ({ cluster, stap, r }) => {
      cluster.sql('create database herkomst');
      cluster.sql(ZET_SCHEMA, 'herkomst');
      const begin = databaseVingerafdruk(cluster.sql, 'herkomst');
      if (!stap('klaarzetten', begin.tabellen === 5,
        `${begin.tabellen} tabellen in schema ${SCHEMA}: ${begin.namen.join(', ')}`)) return;
      r.begin = begin;

      const dump = join(cluster.werk, 'herkomst.dump');
      cluster.dump('herkomst', dump);
      const bytes = existsSync(dump) ? statSync(dump).size : 0;
      const lijst = cluster.dumpInhoud(dump);
      const genoemd = begin.namen.filter((t) => new RegExp(`TABLE DATA ${SCHEMA} ${t}\\b`).test(lijst));
      if (!stap('back-up', bytes > 0 && genoemd.length === begin.tabellen,
        bytes > 0 && genoemd.length === begin.tabellen
          ? `${nf(bytes)} bytes, en de inhoudsopgave noemt alle ${begin.tabellen} tabellen met hun data`
          : `de dump draagt ${genoemd.length} van de ${begin.tabellen} tabellen (${nf(bytes)} bytes)`)) return;

      /* Stap 3 is hier GEEN schade aan de bron. Het onderdeel meet of de
         back-up een getrouwe kopie is; de bron stukmaken hoort bij
         gegevensherstel hieronder. Wat hier stukgemaakt wordt, is de
         VERGELIJKING: een verse database is leeg en moet dus afwijken. */
      cluster.sql('create database controle');
      const leeg = databaseVingerafdruk(cluster.sql, 'controle');
      if (!stap('stukmaken', leeg.hash !== begin.hash,
        leeg.hash === begin.hash
          ? 'een VERSE database heeft dezelfde vingerafdruk als de gevulde; dan meet de vergelijking niets'
          : `de verse controledatabase draagt ${leeg.tabellen} tabellen tegen ${begin.tabellen}`)) return;

      cluster.herstel('controle', dump);
      const na = databaseVingerafdruk(cluster.sql, 'controle');
      r.na = na;
      r.ok = stap('terugzetten', na.hash === begin.hash,
        na.hash === begin.hash
          ? `HERSTELD in een verse database, vingerafdruk gelijk: ${na.hash.slice(0, 16)}…`
          : `de teruggezette database WIJKT AF: ${na.tabellen} tegen ${begin.tabellen} tabellen`);
    },
  },
  {
    naam: 'gegevensherstel',
    dekt: 'Gegevensherstel',
    wat: 'rijverlies en een weggevallen tabel in de LEVENDE database terugzetten',
    /* DE ANDERE HELFT. Hier gaat de bron zelf stuk — een tabel verdwijnt en
       uit een tweede verdwijnen rijen — en de proef meet of de dump die
       schade werkelijk ongedaan maakt. Dit is de schade die in de praktijk
       voorkomt: een migratie die te veel verwijdert, of een DELETE zonder
       WHERE. Niet "de hele server is weg". */
    voerUit: ({ cluster, stap, r }) => {
      cluster.sql('create database levend');
      cluster.sql(ZET_SCHEMA, 'levend');
      const begin = databaseVingerafdruk(cluster.sql, 'levend');
      if (!stap('klaarzetten', begin.tabellen === 5,
        `${begin.tabellen} tabellen, rijen per tabel: ${begin.tekst.split('\n').map((s) => s.split(':').slice(0, 2).join('=')).join(', ')}`)) return;
      r.begin = begin;

      const dump = join(cluster.werk, 'levend.dump');
      cluster.dump('levend', dump);
      if (!stap('back-up', existsSync(dump) && statSync(dump).size > 0,
        `${nf(existsSync(dump) ? statSync(dump).size : 0)} bytes op schijf`)) return;

      cluster.sql(`delete from ${SCHEMA}.brondocumenten where bron_id = 1; drop table ${SCHEMA}.auditspoor;`, 'levend');
      const naSchade = databaseVingerafdruk(cluster.sql, 'levend');
      if (!stap('stukmaken', naSchade.hash !== begin.hash,
        naSchade.hash === begin.hash
          ? 'de database is NIET veranderd; dan meet de vergelijking straks niets'
          : `twee brondocumenten verwijderd en de tabel auditspoor laten vallen — ${naSchade.tabellen} tabellen over (was ${begin.tabellen})`)) return;

      /* TERUGZETTEN OP EEN BESTAANDE DATABASE. `pg_restore` voegt toe en
         vervangt niet, dus het schema gaat eerst weg: anders zou een rij die
         er nog staat een dubbele sleutel geven en zou de proef een FOUT
         melden waar het herstel juist moet slagen. Dit is dezelfde handeling
         als `drop schema` + restore in een echt herstelpad. */
      cluster.sql(`drop schema ${SCHEMA} cascade`, 'levend');
      cluster.herstel('levend', dump);
      const na = databaseVingerafdruk(cluster.sql, 'levend');
      r.na = na;
      r.ok = stap('terugzetten', na.hash === begin.hash,
        na.hash === begin.hash
          ? `HERSTELD, vingerafdruk gelijk: ${na.hash.slice(0, 16)}… (${na.tabellen} tabellen terug)`
          : `NIET hersteld: ${na.tabellen} tabellen tegen ${begin.tabellen}, ${na.hash.slice(0, 16)}… tegen ${begin.hash.slice(0, 16)}…`);
    },
  },
];

/* ========================================================================== */
export const ONDERDELEN = [
  {
    naam: 'rapportageopslag',
    dekt: 'Rapportageherstel',
    wat: 'de rapportages met hun meta, HTML en PDF',
    zetKlaar: (bron) => {
      /* DRIE rapportages met verschillende omvang. De echte opslag staat
         buiten de repository en wordt NIET gekopieerd: zij kan rapportages
         van echte aanvragers dragen, en die horen niet in een proef. */
      maakRapportage(bron, 'aaaaaaaaaaaaaaaaaaaaaa', 155418);
      maakRapportage(bron, 'bbbbbbbbbbbbbbbbbbbbbb', 133471);
      maakRapportage(bron, 'cccccccccccccccccccccc', 18721);
      return { toelichting: 'drie nagebootste rapportages, niet de echte opslag' };
    },
    maakStuk: (bron) => {
      /* De vorm van schade die in de praktijk voorkomt: één map verdwijnt en
         één bestand raakt afgekapt. Niet "alles weg": dat is de makkelijke
         variant, want dan is elk herstel zichtbaar. */
      rmSync(join(bron, 'bbbbbbbbbbbbbbbbbbbbbb'), { recursive: true, force: true });
      writeFileSync(join(bron, 'aaaaaaaaaaaaaaaaaaaaaa', 'rapport.pdf'), Buffer.alloc(512, 0x00));
      return 'één rapportage verwijderd, één PDF afgekapt tot 512 bytes';
    },
  },
  {
    naam: 'geografische dataversies',
    dekt: 'Geografische dataversies',
    wat: 'de gebiedsprofielen met hun profielversie en index',
    zetKlaar: (bron) => {
      const n = kopieerUitRepo(bron, ['data/gebiedsprofielen/index.json']);
      /* De profielen zelf zijn vier megabyte; voor een herstelproef is de
         INDEX het kritieke bestand — die bepaalt welke versie geldig is — plus
         een handvol profielen. Alles kopiëren maakt de proef traag en meet
         niets extra. */
      const map = join(WORTEL, 'data', 'gebiedsprofielen', 'gemeente');
      if (existsSync(map)) {
        const eersten = readdirSync(map).sort().slice(0, 5);
        for (const naam of eersten) {
          const doel = join(bron, 'data', 'gebiedsprofielen', 'gemeente', naam);
          mkdirSync(dirname(doel), { recursive: true });
          cpSync(join(map, naam), doel, { recursive: true });
        }
        return { toelichting: `de index plus ${eersten.length} profielen uit de echte repository` };
      }
      return { toelichting: `${n} bestand(en) uit de echte repository` };
    },
    maakStuk: (bron) => {
      const idx = join(bron, 'data', 'gebiedsprofielen', 'index.json');
      if (existsSync(idx)) writeFileSync(idx, '{ "profielen": [] }\n');
      return 'de index geleegd — de profielen staan er nog maar gelden niet meer';
    },
  },
  {
    naam: 'configuratie',
    dekt: 'Configuratieherstel',
    wat: 'de registers die beleid dragen: prijzen, vlaggen, rechten, netbeheerders',
    zetKlaar: (bron) => {
      const n = kopieerUitRepo(bron, [
        'data/prijzen', 'data/seo/vlaggen.json', 'data/netbeheerders',
        'data/wetgeving', 'railpack.json', 'package.json',
      ]);
      return { toelichting: `${n} configuratiepad(en) uit de echte repository` };
    },
    maakStuk: (bron) => {
      const v = join(bron, 'data', 'seo', 'vlaggen.json');
      if (existsSync(v)) writeFileSync(v, '{}\n');
      const p = join(bron, 'railpack.json');
      if (existsSync(p)) rmSync(p);
      return 'vlaggen.json geleegd en railpack.json verwijderd';
    },
  },
  {
    naam: 'schedulerstaat',
    dekt: 'Schedulerherstel',
    wat: 'journaal, taakstaat, dode letters en gestageerde versies',
    zetKlaar: (bron) => {
      /* De vorm komt uit `scripts/sync/scheduler/opslag.mjs`: een werkmap met
         een journaal, een taakstaat en een map met dode letters. Deze proef
         bootst die vorm na in plaats van een echte cyclus te draaien — een
         cyclus duurt minuten en voegt aan de HERSTELvraag niets toe. */
      mkdirSync(join(bron, 'onderbroken'), { recursive: true });
      writeFileSync(join(bron, 'journaal.jsonl'), [
        JSON.stringify({ soort: 'CYCLUS_START', op: '2026-12-03T08:00:00.000Z', cyclus: 1 }),
        JSON.stringify({ soort: 'BRON_GEMETEN', op: '2026-12-03T08:00:12.000Z', bron: 'bestuurlijke_gebieden', hash: 'a1b2c3' }),
        JSON.stringify({ soort: 'CYCLUS_EINDE', op: '2026-12-03T08:03:41.000Z', cyclus: 1, oordeel: 'PASS' }),
      ].join('\n') + '\n');
      writeFileSync(join(bron, 'taakstaat.json'), `${JSON.stringify({
        'bestuurlijke_gebieden:1': { status: 'GEDAAN', pogingen: 1 },
        'netbeheerders:1': { status: 'DODE_LETTER', pogingen: 3, waarom: 'bron gaf 503' },
      }, null, 2)}\n`);
      writeFileSync(join(bron, 'onderbroken', 'netbeheerders.json'), `${JSON.stringify({
        bron: 'netbeheerders', taak_id: 'netbeheerders:1', waarom: 'bron gaf 503', pogingen: 3,
      }, null, 2)}\n`);
      return { toelichting: 'een journaal van drie regels, een taakstaat met een dode letter' };
    },
    maakStuk: (bron) => {
      /* DE SCHADE DIE HET MEEST VOORKOMT: een proces dat halverwege wegvalt en
         een half weggeschreven journaalregel achterlaat. */
      const j = join(bron, 'journaal.jsonl');
      const regels = readFileSync(j, 'utf8').split('\n');
      writeFileSync(j, `${regels.slice(0, 2).join('\n')}\n{"soort":"CYCLUS_ST`);
      rmSync(join(bron, 'taakstaat.json'));
      return 'het journaal afgekapt midden in een regel, de taakstaat verwijderd';
    },
  },
  {
    naam: 'wachtrij',
    dekt: 'Queueherstel',
    wat: 'de wachtrijtoestand van de rapportageketen',
    zetKlaar: (bron) => {
      writeFileSync(join(bron, 'wachtrij.json'), `${JSON.stringify({
        diepte: 3, in_behandeling: 1, grenzen: { gelijktijdig: 2, maximaal: 50 },
        wachtend: ['aaaaaaaaaaaaaaaaaaaaaa', 'bbbbbbbbbbbbbbbbbbbbbb', 'cccccccccccccccccccccc'],
      }, null, 2)}\n`);
      return { toelichting: 'een wachtrij met drie wachtende rapportages' };
    },
    maakStuk: (bron) => {
      writeFileSync(join(bron, 'wachtrij.json'), '{"diepte":0,"wachtend":[]}\n');
      return 'de wachtrij geleegd — drie wachtende aanvragen zouden verdwenen zijn';
    },
  },
  {
    naam: 'Capacity-momentopname',
    dekt: 'Capacity Intelligence-snapshots',
    wat: 'de capaciteitsvoorraad per netvlak en richting',
    zetKlaar: (bron) => {
      /* DE VORM VAN §13 WORDT HIER AANGEHOUDEN, en dat is geen opsmuk: een
         momentopname waarin de twee netvlakken of de twee richtingen zijn
         samengevoegd, is bij terugzetten niet meer te scheiden. De proef
         bewaart dus de vorm die de echte voorraad draagt. */
      writeFileSync(join(bron, 'voorraad.json'), `${JSON.stringify({
        gemeten_op: '2026-12-03',
        bron: 'capaciteitskaart',
        gebieden: [
          {
            postcode: '6812AR',
            AFNAME: { MIDDENSPANNING_RNB: 'BEPERKT', HOOGSPANNING_TENNET: 'BEPERKT' },
            TERUGLEVERING: { MIDDENSPANNING_RNB: 'BEPERKT', HOOGSPANNING_TENNET: 'RUIMTE' },
          },
          {
            postcode: '3012KN',
            AFNAME: { MIDDENSPANNING_RNB: 'RUIMTE', HOOGSPANNING_TENNET: 'BEPERKT' },
            TERUGLEVERING: { MIDDENSPANNING_RNB: 'BEPERKT', HOOGSPANNING_TENNET: 'BEPERKT' },
          },
        ],
      }, null, 2)}\n`);
      return { toelichting: 'twee gebieden, beide richtingen en beide netvlakken apart' };
    },
    maakStuk: (bron) => {
      /* De ergste schade is niet 'weg' maar 'samengevoegd': een momentopname
         waarin AFNAME en TERUGLEVERING tot één stand zijn geplat, leest als
         geldig en is onherstelbaar fout. */
      writeFileSync(join(bron, 'voorraad.json'), `${JSON.stringify({
        gemeten_op: '2026-12-03',
        gebieden: [{ postcode: '6812AR', stand: 'BEPERKT' }, { postcode: '3012KN', stand: 'BEPERKT' }],
      }, null, 2)}\n`);
      return 'de twee richtingen en twee netvlakken tot één stand geplat — §13 geschonden';
    },
  },
  {
    naam: 'release-rollback',
    dekt: 'Release-rollback',
    wat: 'terug naar een eerdere boomtoestand',
    zetKlaar: (bron) => {
      /* EEN KOPIE VAN DE WERKBOOM, en met opzet geen git-handeling. Er werken
         meerdere sessies in deze repository; een `git reset` of `git checkout`
         hier zou werk van een andere sessie kunnen opruimen. Wat deze proef
         meet, is of een BOOMTOESTAND terug te zetten is — en dat is op een
         kopie net zo goed te meten. */
      const n = kopieerUitRepo(bron, [
        'api/rapport', 'scripts/release', 'package.json', 'railpack.json', 'index.html',
      ]);
      return { toelichting: `${n} pad(en) van de huidige boom, als wegwerpkopie — git is niet aangeraakt` };
    },
    maakStuk: (bron) => {
      /* De schade van een mislukte uitrol: een halve wijziging. Eén bestand
         vervangen door iets dat niet eens laadt, en één verwijderd. */
      const p = join(bron, 'api', 'rapport', 'opslag.js');
      if (existsSync(p)) writeFileSync(p, 'export const stuk = (\n');
      const q = join(bron, 'package.json');
      if (existsSync(q)) rmSync(q);
      return 'opslag.js vervangen door onleesbare code, package.json verwijderd';
    },
  },
];

/* ----------------------------------------------------------------------------
   ALLE NEGEN BIJ ELKAAR, in de orde van §60
   ----------------------------------------------------------------------------
   De twee databaseonderdelen staan vooraan omdat §60 ze vooraan noemt, en de
   lijst wordt op die paragraafnamen gesorteerd in plaats van op de orde
   waarin zij hier zijn opgeschreven. Zo kan de orde niet uiteenlopen met de
   bron.
-------------------------------------------------------------------------- */
export const ALLE_ONDERDELEN = [...DATABASE_ONDERDELEN, ...ONDERDELEN]
  .sort((a, b) => PARAGRAAF_60.indexOf(a.dekt) - PARAGRAAF_60.indexOf(b.dekt));

/* De drempel staat hier als DATA zodat de toets haar kan lezen: alleen een
   onderdeel dat PostgreSQL nodig heeft, mag op NIET GEDRAAID uitkomen. */
export const VRAAGT_POSTGRES = Object.freeze(DATABASE_ONDERDELEN.map((o) => o.naam));

/* ========================================================================== */
function draaiAlles() {
  uit('='.repeat(92));
  uit('HERSTELPROEF — §60: een beschreven procedure zonder testbewijs is onvoldoende');
  uit('='.repeat(92));
  uit('');
  uit('Deze proef werkt UITSLUITEND in wegwerpmappen en op een wegwerp-Postgres die zij');
  uit('zelf start en zelf stopt. De echte rapportageopslag, de echte data/, de echte');
  uit('werkboom en elke bestaande database blijven onaangeroerd, en er wordt geen enkele');
  uit('git-handeling uitgevoerd.');
  uit('');

  const pgMap = vindPgMap();
  uit(pgMap
    ? 'PostgreSQL-gereedschap gevonden; de twee databaseonderdelen draaien op een eigen cluster'
    : 'PostgreSQL-gereedschap NIET gevonden — de twee databaseonderdelen worden NIET GEDRAAID');
  uit('');

  const uitkomsten = [];
  for (const o of ALLE_ONDERDELEN) {
    const r = VRAAGT_POSTGRES.includes(o.naam) ? proefDatabase(o, pgMap) : proef(o);
    uitkomsten.push(r);
    const kop = r.ok ? 'HERSTELD ' : (r.gedraaid === false && VRAAGT_POSTGRES.includes(o.naam) ? 'NIET GEDRAAID' : 'MISLUKT  ');
    uit(`${kop} ${o.naam}  (§60: ${o.dekt})`);
    uit(`           ${o.wat}`);
    for (const s of r.stappen) {
      uit(`           ${s.ok ? '·' : '✖'} ${s.hoe.padEnd(13)} ${s.toelichting}`);
    }
    uit('');
  }
  return uitkomsten;
}

/* ----------------------------------------------------------------------------
   DE NEGATIEVE PROEF — meet deze proef werkelijk iets?
   ----------------------------------------------------------------------------
   Een herstelproef die altijd HERSTELD zegt, is onbruikbaar. Deze laatste
   proef maakt de BACK-UP stuk in plaats van de bron, en hoort dus te MISLUKKEN.
   Doet zij dat niet, dan vergelijkt stap 5 iets anders dan wij denken.
-------------------------------------------------------------------------- */
export function negatieveProef() {
  const werk = mkdtempSync(join(tmpdir(), 'vibe-herstel-negatief-'));
  try {
    const bron = join(werk, 'bron');
    const backup = join(werk, 'backup');
    mkdirSync(bron, { recursive: true });
    maakRapportage(bron, 'dddddddddddddddddddddd', 4096);
    const begin = vingerafdruk(bron);
    cpSync(bron, backup, { recursive: true });
    /* De back-up wordt BESCHADIGD — precies wat in het echt gebeurt met een
       back-up die niemand ooit heeft teruggezet. */
    writeFileSync(join(backup, 'dddddddddddddddddddddd', 'rapport.pdf'), Buffer.alloc(16, 0x00));
    rmSync(bron, { recursive: true, force: true });
    cpSync(backup, bron, { recursive: true });
    const na = vingerafdruk(bron);
    return {
      hoort_te_mislukken: true,
      mislukt: na.hash !== begin.hash,
      toelichting: na.hash !== begin.hash
        ? 'een beschadigde back-up levert een AFWIJKENDE vingerafdruk op — de vergelijking werkt'
        : 'een beschadigde back-up kwam er als HERSTELD door; de vergelijking meet niets',
    };
  } finally {
    try { rmSync(werk, { recursive: true, force: true }); } catch { /* laat staan */ }
  }
}

/* ----------------------------------------------------------------------------
   DE INGANG — en UITSLUITEND als dit bestand zelf wordt uitgevoerd
   ----------------------------------------------------------------------------
   De registers hierboven zijn exports, zodat een toets de DEKKING tegen §60
   kan leggen zonder negen herstelproeven en een Postgres-cluster te starten.
   Zonder deze grens zou `import` van dit bestand de hele proef draaien.
-------------------------------------------------------------------------- */
const IS_HOOFDMODULE = Boolean(process.argv[1])
  && resolve(process.argv[1]) === resolve(DIT_BESTAND);

if (IS_HOOFDMODULE) {
  const uitkomsten = draaiAlles();
  const negatief = negatieveProef();

  uit('-'.repeat(92));
  uit(`NEGATIEVE PROEF  ${negatief.mislukt ? 'GOED' : 'FOUT'} — ${negatief.toelichting}`);
  uit('-'.repeat(92));
  uit('');

  const hersteld = uitkomsten.filter((r) => r.ok).length;
  const nietGedraaid = uitkomsten.filter((r) => !r.ok && r.gedraaid === false);
  const mislukt = uitkomsten.filter((r) => !r.ok && r.gedraaid !== false);

  /* DRIE UITKOMSTEN, want twee zijn er te weinig. Een onderdeel dat niet kon
     draaien is geen geslaagd onderdeel en ook geen defect; het heet
     ONVOLLEDIG en het eindoordeel is dan niet PASS. §2 van de staande regels:
     een stap die niet is gedraaid heet NIET GEDRAAID met de reden. */
  let oordeel = 'FAIL';
  if (mislukt.length === 0 && negatief.mislukt) {
    oordeel = nietGedraaid.length === 0 ? 'PASS' : 'ONVOLLEDIG';
  }

  uit(`HERSTELD ${hersteld}/${ALLE_ONDERDELEN.length}   NIET GEDRAAID ${nietGedraaid.length}   `
    + `MISLUKT ${mislukt.length}   NEGATIEVE PROEF ${negatief.mislukt ? 'GOED' : 'FOUT'}`);
  for (const r of nietGedraaid) {
    uit(`NIET GEDRAAID  ${r.naam} (§60: ${r.dekt}) — ${r.stappen.map((s) => s.toelichting).join('; ')}`);
  }
  uit(`EINDOORDEEL HERSTELPROEF = ${oordeel}`);
  uit('');
  uit('WAT DEZE PROEF NIET DEKT, en dat hoort er met evenveel nadruk bij:');
  uit('  · de databaseproef draait op een WEGWERPCLUSTER met nagebootste rijen en de');
  uit('    tabelnamen van intelligence/db/migraties; de 60 echte migraties zijn niet');
  uit('    toegepast en de echte intelligence-database is niet aangeraakt;');
  uit('  · een back-up naar een EXTERNE plek (objectopslag, een andere machine) is');
  uit('    niet geproefd: dat vraagt een bestemming en een sleutel die er niet zijn;');
  uit('  · een rollback in GIT is niet geproefd maar nagebootst op een kopie, omdat');
  uit('    er meerdere sessies in deze werkboom werken.');

  if (ALS_JSON) {
    console.log(JSON.stringify({
      onderdelen: uitkomsten.map((r) => ({
        naam: r.naam, wat: r.wat, dekt: r.dekt || null, ok: r.ok,
        gedraaid: r.gedraaid !== false,
        begin: r.begin || null, na: r.na || null,
        stappen: r.stappen,
      })),
      paragraaf_60: PARAGRAAF_60,
      negatieve_proef: negatief,
      hersteld,
      niet_gedraaid: nietGedraaid.length,
      mislukt: mislukt.length,
      totaal: ALLE_ONDERDELEN.length,
      oordeel,
    }, null, 2));
  }

  process.exit(oordeel === 'PASS' ? 0 : (oordeel === 'ONVOLLEDIG' ? 2 : 1));
}
