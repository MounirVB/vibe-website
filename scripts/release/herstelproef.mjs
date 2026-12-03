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

   ZEVEN ONDERDELEN, en §60 noemt ze allemaal:
     1 · rapportageopslag        (de rapportages met hun PDF en meta)
     2 · geografische dataversies (de gebiedsprofielen met hun profielversie)
     3 · configuratie            (de registers in data/ die beleid dragen)
     4 · schedulerstaat          (journaal, taakstaat, dode letters)
     5 · wachtrij                (de wachtrijtoestand van de keten)
     6 · Capacity-momentopname   (de capaciteitsvoorraad)
     7 · release-rollback        (terug naar een eerdere boomtoestand)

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
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const ALS_JSON = argv.includes('--json');
const HOUD = argv.includes('--houd');

const uit = (s = '') => { if (!ALS_JSON) console.log(s); };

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
function proef({ naam, wat, zetKlaar, maakStuk }) {
  const werk = mkdtempSync(join(tmpdir(), 'vibe-herstel-'));
  const bron = join(werk, 'bron');
  const backup = join(werk, 'backup');
  mkdirSync(bron, { recursive: true });

  const r = {
    naam, wat, stappen: [], ok: false, werkmap: werk,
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

/* ========================================================================== */
const ONDERDELEN = [
  {
    naam: 'rapportageopslag',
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

/* ========================================================================== */
uit('='.repeat(92));
uit('HERSTELPROEF — §60: een beschreven procedure zonder testbewijs is onvoldoende');
uit('='.repeat(92));
uit('');
uit('Deze proef werkt UITSLUITEND in wegwerpmappen. De echte rapportageopslag, de');
uit('echte data/ en de echte werkboom worden niet veranderd, en er wordt geen enkele');
uit('git-handeling uitgevoerd.');
uit('');

const uitkomsten = [];
for (const o of ONDERDELEN) {
  const r = proef(o);
  uitkomsten.push(r);
  uit(`${r.ok ? 'HERSTELD ' : 'MISLUKT  '} ${o.naam}`);
  uit(`           ${o.wat}`);
  for (const s of r.stappen) {
    uit(`           ${s.ok ? '·' : '✖'} ${s.hoe.padEnd(13)} ${s.toelichting}`);
  }
  uit('');
}

/* ----------------------------------------------------------------------------
   DE NEGATIEVE PROEF — meet deze proef werkelijk iets?
   ----------------------------------------------------------------------------
   Een herstelproef die altijd HERSTELD zegt, is onbruikbaar. Deze laatste
   proef maakt de BACK-UP stuk in plaats van de bron, en hoort dus te MISLUKKEN.
   Doet zij dat niet, dan vergelijkt stap 5 iets anders dan wij denken.
-------------------------------------------------------------------------- */
const negatief = (() => {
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
})();

uit('-'.repeat(92));
uit(`NEGATIEVE PROEF  ${negatief.mislukt ? 'GOED' : 'FOUT'} — ${negatief.toelichting}`);
uit('-'.repeat(92));
uit('');

const hersteld = uitkomsten.filter((r) => r.ok).length;
const oordeel = hersteld === ONDERDELEN.length && negatief.mislukt ? 'PASS' : 'FAIL';

uit(`HERSTELD ${hersteld}/${ONDERDELEN.length}   NEGATIEVE PROEF ${negatief.mislukt ? 'GOED' : 'FOUT'}`);
uit(`EINDOORDEEL HERSTELPROEF = ${oordeel}`);
uit('');
uit('WAT DEZE PROEF NIET DEKT, en dat hoort er met evenveel nadruk bij:');
uit('  · er is GEEN database in dit platform, dus ook geen databaseback-up — de');
uit('    persistentie is het bestandssysteem plus de JSON-registers in data/;');
uit('  · een back-up naar een EXTERNE plek (objectopslag, een andere machine) is');
uit('    niet geproefd: dat vraagt een bestemming en een sleutel die er niet zijn;');
uit('  · een rollback in GIT is niet geproefd maar nagebootst op een kopie, omdat');
uit('    er meerdere sessies in deze werkboom werken.');

if (ALS_JSON) {
  console.log(JSON.stringify({
    onderdelen: uitkomsten.map((r) => ({
      naam: r.naam, wat: r.wat, ok: r.ok,
      begin: r.begin || null, na: r.na || null,
      stappen: r.stappen,
    })),
    negatieve_proef: negatief,
    hersteld,
    totaal: ONDERDELEN.length,
    oordeel,
  }, null, 2));
}

process.exit(oordeel === 'PASS' ? 0 : 1);
