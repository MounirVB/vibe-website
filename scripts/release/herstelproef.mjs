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
   zijn handelingen in een werkboom waarin meerdere sessies werken. De ECHTE
   git-rollback wordt wél gemeten, maar buiten dit script:
   `test/rollback-git.test.mjs` doet het op een wegwerpKLOON in een tijdelijke
   map, en die kloon wordt daarna weggegooid.

   DRIE EIGENSCHAPPEN DIE EEN PASS HIER BETEKENIS GEVEN, en alle drie zijn er
   gekomen omdat zij ontbraken:

     1 · ELK ONDERDEEL NOEMT EEN ONDERGRENS. De haak op stap 1 was
         `begin.bestanden > 0`, en één bestand is meer dan nul: verdween
         `data/prijzen` of `data/netbeheerders`, dan proefde dit script nog
         `package.json` en zei PASS. Nu zegt elk onderdeel zelf hoeveel
         bestanden er minimaal horen te staan en welke verplichte paden het
         niet heeft gevonden — en beide maken stap 1 rood, met de namen erbij.
     2 · DE GEOGRAFISCHE DATAVERSIES GAAN OVER ELK PROFIEL UIT DE INDEX.
         Hier stond `.slice(0, 5)` over een map met 342 bestanden. De lijst
         komt nu uit de index, zodat een profiel dat de index noemt en dat op
         schijf mist, wordt gemeld in plaats van overgeslagen. Er staat
         bovendien een profiel van de VORIGE vorm naast de huidige, want
         tijdens een migratie staan twee vormen naast elkaar.
     3 · TWEE ONDERDELEN WORDEN NA HET HERSTEL DOOR HET PRODUCT GELEZEN.
         Gelijke bytes zijn noodzakelijk en niet voldoende: een bestand dat
         terugkomt op een pad waar de lezer niet kijkt, heeft dezelfde inhoud
         en is voor het product afwezig. De `leest`-haak roept daarom de echte
         lezer aan — op de BESCHADIGDE stand (moet weigeren) en op de
         teruggezette stand (moet werken).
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

/* ----------------------------------------------------------------------------
   DRIE LAGEN VAN HET PRODUCT ZELF, en met opzet geen eigen nabootsing ervan.
   ----------------------------------------------------------------------------
   `PROFIELVERSIE` bepaalt welke vorm van een gebiedsprofiel geldig is; zonder
   die waarde zou het versiemigratiescenario hieronder een verzonnen vorm
   dragen (valkuil 3: een toets die een fictie meet).

   `voorraadpad`, `bestandenUitVoorraad` en `_vergeetVoorraad` zijn de ECHTE
   lezers van de capaciteitsmomentopname. Een herstelproef die zelf een lezer
   meebouwt, meet haar eigen lezer; §7 verbiedt die tweede implementatie en
   hier zou zij ook het hele punt missen.

   DE SCHEDULEROPSLAG IS DE DERDE, en die kwam erbij omdat het onderdeel
   'schedulerstaat' een VERZONNEN vorm klaarzette: `journaal.jsonl` met een
   andere extensie dan het product gebruikt, en helemaal geen aanwijzerlaag.
   `opslag()`, `stageerVersie()`, `bevestigVersie()`, `actueleWaarde()` en
   `herstel()` komen daarom rechtstreeks uit `scripts/sync/scheduler/
   opslag.mjs`. De aanroepen hieronder krijgen ALTIJD een `werkmap` binnen de
   wegwerpmap mee; `STANDAARD_WERKMAP` van die module wordt nooit gebruikt.

   Alle drie de imports zijn goedkoop gemeten (samen onder 0,1 s) en doen geen
   enkel verzoek naar buiten.
-------------------------------------------------------------------------- */
import { PROFIELVERSIE } from '../rapport/gebiedsprofielen/profiel.mjs';
import { voorraadpad, bestandenUitVoorraad, _vergeetVoorraad } from '../rapport/capaciteit/voorraad.mjs';
import {
  opslag as schedulerOpslag, journaliseer, zetTaak, zetDodeLetter, stageerVersie,
  bevestigVersie, actueleVersie, actueleWaarde, versies as schedulerVersies,
  bronnenInOpslag, herstel, schrijfAtomisch, journaal, REGEL, TAAKSTATUS,
} from '../sync/scheduler/opslag.mjs';
import { valideerProjecten, PROJECTENREGISTER } from '../sync/scheduler/taken.mjs';
/* DE WACHTRIJVORM KOMT UIT HET PRODUCT. Deze proef verzon haar eigen
   `wachtrij.json` en proefde dus een vorm die de keten nooit wegschreef; sinds
   5 december 2026 schrijft `api/rapport/wachtrijstaat.js` die toestand echt en
   leest de proef haar met dezelfde functies terug. */
import {
  bewaarStaat as bewaarWachtrijstaat, leesStaat as leesWachtrijstaat, staatUitToestand,
} from '../../api/rapport/wachtrijstaat.js';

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
  /* EEN BESTAND IS OOK EEN WORTEL. `readdirSync` op een bestand gooit
     ENOTDIR, en `kopieerUitRepo()` geeft hier zowel mappen (`data/prijzen`)
     als bestanden (`railpack.json`) in. Zonder deze tak viel de telling per
     pad om op het eerste losse bestand. */
  if (!existsSync(wortel)) return uitkomst;
  if (statSync(wortel).isFile()) return [wortel];
  loop(wortel);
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

   STAP 1 HEEFT EEN ONDERGRENS, EN DAT IS NIEUW. De haak was
   `begin.bestanden > 0`, en één bestand is meer dan nul: verdween er een
   register uit de bron, dan proefde dit script nog steeds iets en zei PASS.
   Elk onderdeel noemt daarom nu ZELF hoeveel bestanden er minimaal horen te
   staan (`ondergrens`) en welke verplichte paden het niet heeft kunnen vinden
   (`ontbreekt`). Beide maken stap 1 ROOD, en beide staan in de uitvoer.

   EN ER IS EEN OPTIONELE ZESDE EN ZEVENDE STAP: de LEESHAAK. Een
   vingerafdruk zegt dat de bytes terug zijn; hij zegt niet dat het PRODUCT er
   nog mee kan werken. Draagt een onderdeel een `leest()`, dan wordt die
   aangeroepen op de BESCHADIGDE stand (moet NEE zeggen) en op de teruggezette
   stand (moet JA zeggen). Dat is de koppeling, en niet de omgeving: zonder
   bruikbare stand dit, met bruikbare stand dat — in één wegwerpmap.
-------------------------------------------------------------------------- */
export function proef({ naam, wat, dekt, zetKlaar, maakStuk, leest = null }) {
  const werk = mkdtempSync(join(tmpdir(), 'vibe-herstel-'));
  const bron = join(werk, 'bron');
  const backup = join(werk, 'backup');
  mkdirSync(bron, { recursive: true });

  const r = {
    naam, wat, dekt, stappen: [], ok: false, werkmap: werk,
  };
  const stap = (hoe, ok, toelichting) => { r.stappen.push({ hoe, ok, toelichting }); return ok; };

  try {
    /* 1 · de bron, met de ondergrens van het onderdeel zelf */
    const klaar = zetKlaar(bron) || {};
    const begin = vingerafdruk(bron);
    const ontbreekt = Array.isArray(klaar.ontbreekt) ? klaar.ontbreekt : [];
    /* `?? 1` en niet `|| 1`: een onderdeel dat met opzet 0 meegeeft, hoort die
       0 te houden. Een afwezige waarde die als waarde leest, is valkuil 4. */
    const ondergrens = Number.isInteger(klaar.ondergrens) ? klaar.ondergrens : 1;
    r.ondergrens = ondergrens;
    r.ontbreekt = ontbreekt;
    const genoeg = begin.bestanden >= ondergrens && ontbreekt.length === 0;
    if (!stap('klaarzetten', genoeg,
      `${nf(begin.bestanden)} bestanden (ondergrens ${nf(ondergrens)}), ${nf(begin.bytes)} bytes`
      + `${klaar.toelichting ? ` — ${klaar.toelichting}` : ''}`
      + `${ontbreekt.length ? ` — VERPLICHTE PADEN ONTBREKEN: ${ontbreekt.join(', ')}` : ''}`
      + `${begin.bestanden < ondergrens ? ` — ONDER DE ONDERGRENS: ${nf(begin.bestanden)} < ${nf(ondergrens)}` : ''}`)) {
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

    /* 3b · DE LEESHAAK OP DE BESCHADIGDE STAND. Zegt de echte lezer van het
       product hier nog JA, dan meet de haak in stap 5b niets — precies de
       vorm van valkuil 9. */
    if (leest) {
      const kapot = leest(bron);
      if (!stap('leesbaar na schade', kapot.ok === false,
        kapot.ok === false
          ? `de echte lezer weigert de beschadigde stand — ${kapot.toelichting}`
          : `de echte lezer vindt de BESCHADIGDE stand bruikbaar: ${kapot.toelichting}`)) {
        return r;
      }
    }

    /* 4 · terugzetten */
    rmSync(bron, { recursive: true, force: true });
    cpSync(backup, bron, { recursive: true, preserveTimestamps: true });

    /* 5 · vergelijken */
    const na = vingerafdruk(bron);
    r.na = na;
    const gelijk = stap('terugzetten', na.hash === begin.hash,
      na.hash === begin.hash
        ? `HERSTELD, vingerafdruk gelijk: ${na.hash.slice(0, 16)}…`
        : `NIET hersteld: ${na.hash.slice(0, 16)}… tegen ${begin.hash.slice(0, 16)}… `
          + `(${nf(na.bestanden)} tegen ${nf(begin.bestanden)} bestanden)`);
    if (!gelijk) return r;

    /* 5b · EN KAN HET PRODUCT ER WEER MEE WERKEN? Gelijke bytes zijn een
       noodzakelijke en geen voldoende voorwaarde: een teruggezet bestand op
       het verkeerde pad heeft dezelfde inhoud en is voor de lezer afwezig. */
    if (leest) {
      const heel = leest(bron);
      r.ok = stap('leesbaar door het product', heel.ok === true,
        heel.ok === true
          ? `de echte lezer gebruikt de teruggezette stand — ${heel.toelichting}`
          : `de bytes zijn terug maar de echte lezer kan er niets mee: ${heel.toelichting}`);
      return r;
    }

    r.ok = true;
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
/**
 * Kopieert paden uit de repository naar een wegwerpmap en MELDT wat er niet
 * was.
 *
 * HIER STOND `if (!existsSync(van)) continue;` EN NIETS ANDERS. Dat is een
 * stille overslag, en zij maakte de proef blind voor precies de schade die zij
 * hoort te vinden: verdween `data/prijzen` of `data/netbeheerders` uit de
 * repository, dan zette het onderdeel 'configuratie' alleen nog
 * `package.json` klaar, haalde `begin.bestanden > 0` en zei PASS. Een
 * herstelproef die een verdwenen register niet meldt, dekt dat register niet.
 *
 * De overslag zelf blijft — een pad dat er niet is, valt niet te kopiëren —
 * maar hij komt nu in `ontbreekt` terecht, en `proef()` laat stap 1 daarop
 * vallen.
 */
function kopieerUitRepo(naar, paden) {
  let gekopieerd = 0;
  const ontbreekt = [];
  for (const p of paden) {
    const van = join(WORTEL, p);
    if (!existsSync(van)) { ontbreekt.push(`${p} (bestaat niet)`); continue; }
    const doel = join(naar, p);
    mkdirSync(dirname(doel), { recursive: true });
    cpSync(van, doel, { recursive: true });
    /* EEN LEGE MAP IS GEEN GEKOPIEERD PAD. `existsSync` zegt ja over een map
       waaruit elk bestand is verdwenen, en dan zou de overslag alsnog stil
       zijn — nu met één niveau ertussen. */
    const n = bestanden(doel).length;
    if (n === 0) { ontbreekt.push(`${p} (bestaat, nul bestanden)`); continue; }
    gekopieerd += 1;
  }
  return { gekopieerd, ontbreekt, ondergrens: paden.length };
}

/* ----------------------------------------------------------------------------
   DE VIJF ARTEFACTEN PER RAPPORTAGE
   ----------------------------------------------------------------------------
   HIER STONDEN ER DRIE, en dat was een gemeten onderdekking: `meta.json`,
   `rapport.html` en `rapport.pdf`. `api/rapport/opslag.js` schrijft er VIJF —
   `bewaarResultaat()` zet naast die drie ook `momentopname.json` en
   `rapport.json` weg, en `leesRapport()` bestaat juist omdat de niveaulaag dat
   laatste bestand nodig heeft (het DAKOPPERVLAK staat niet in de meta). Een
   herstelproef die twee van de vijf artefacten niet kent, dekt de twee
   bestanden niet waarop niveau 3 rust.

   DE VELDNAMEN KOMEN UIT `opslag.js` EN ZIJN NIET VERZONNEN: `maakAan()` zet
   `rapport_id`, `status`, `aangemaakt`, `vervalt`, `aanvraag`, `modules`,
   `dataversie` en `generatiedatum`; `bewaarResultaat()` voegt `titel`,
   `waarom`, `congestie`, `heeftPdf`, `pdf_bytes` en `duur_ms` toe.

   WAT DIT NOG STEEDS NIET IS, en dat hoort er met evenveel nadruk bij: deze
   rapportages worden hier NAGEBOOTST en niet door `opslag.js` zelf
   weggeschreven. De echte opslagmap van deze machine wordt met opzet nooit
   aangeraakt — zij kan rapportages van echte aanvragers dragen. De heen-en-
   terugweg DOOR de echte opslaglaag wordt apart gemeten, op een wegwerpmap,
   door `test/herstel-opslaglaag.test.mjs`.

   GEEN ADRES EN GEEN PERSOONSGEGEVEN. De aanvraag hieronder draagt een
   gemeentecode en een vastgoedtype; `schoonAanvraag()` houdt die velden over.
   Een straat met een huisnummer zou een uitspraak over een bestaand pand zijn.
-------------------------------------------------------------------------- */
export const ARTEFACTEN_PER_RAPPORTAGE = Object.freeze([
  'meta.json', 'rapport.html', 'rapport.pdf', 'rapport.json', 'momentopname.json',
]);

function maakRapportage(map, id, bytesPdf) {
  const m = join(map, id);
  mkdirSync(m, { recursive: true });
  const modules = [
    { naam: 'Samenvatting', sleutel: 'samenvatting', status: 'GEREED', waarom: null },
    { naam: 'Netbeheerder', sleutel: 'netbeheerder', status: 'GEREED', waarom: null },
  ];
  writeFileSync(join(m, 'meta.json'), `${JSON.stringify({
    rapport_id: id,
    status: 'GEREED',
    aangemaakt: '2026-12-03T09:00:00.000Z',
    vervalt: '2026-12-10T09:00:00.000Z',
    aanvraag: { vastgoedtype: 'gebied', rol: 'gemeente', gemeente: 'Arnhem' },
    titel: `Proefrapportage ${id}`,
    dataversie: 'dv1-0000000000000000',
    generatiedatum: '2026-12-03',
    modules,
    congestie: { vorm: 'GEBIEDSSTAND', beperkt_afname: true, beperkt_teruglevering: false },
    heeftPdf: true,
    pdf_bytes: bytesPdf,
    duur_ms: 1234,
  }, null, 2)}\n`);
  writeFileSync(join(m, 'rapport.html'), `<h1>Proefrapportage ${id}</h1>`);
  /* Een PDF van de juiste orde van grootte, met een vaste vulling zodat de
     vingerafdruk tussen runs van dit script niet verandert. */
  writeFileSync(join(m, 'rapport.pdf'), Buffer.alloc(bytesPdf, 0x25));
  /* HET VOLLEDIGE RAPPORT. Dit is het bestand dat de niveaulaag leest; het
     draagt per module meer dan de meta overhoudt. */
  writeFileSync(join(m, 'rapport.json'), `${JSON.stringify({
    rapport_id: id,
    status: 'GEREED',
    titel: `Proefrapportage ${id}`,
    dataversie: 'dv1-0000000000000000',
    generatiedatum: '2026-12-03',
    modules,
  }, null, 2)}\n`);
  /* DE MOMENTOPNAME. Zonder dit bestand is een afgegeven rapportage niet meer
     na te rekenen op de brondata waarop zij rustte. */
  writeFileSync(join(m, 'momentopname.json'), `${JSON.stringify({
    gemeten_op: '2026-12-03',
    bronversies: { capaciteitskaart: 'bv1-000000000000', bestuurlijke_gebieden: 'bv1-111111111111' },
  }, null, 2)}\n`);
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
    /* DE OMSCHRIJVING NOEMT GEEN DRIE BESTANDEN MEER. Hier stond 'met hun
       meta, HTML en PDF', en dat waren de drie die dit onderdeel kende toen de
       set er vijf bleek te zijn. Een omschrijving die minder opsomt dan de
       proef dekt, is dezelfde fout als een proef die minder dekt dan zij
       belooft — alleen de andere kant op. De set komt daarom uit het
       register. */
    wat: `de rapportages met elk ${ARTEFACTEN_PER_RAPPORTAGE.length} artefacten `
      + `(${ARTEFACTEN_PER_RAPPORTAGE.join(', ')})`,
    zetKlaar: (bron) => {
      /* DRIE rapportages met verschillende omvang. De echte opslag staat
         buiten de repository en wordt NIET gekopieerd: zij kan rapportages
         van echte aanvragers dragen, en die horen niet in een proef. */
      const ids = ['aaaaaaaaaaaaaaaaaaaaaa', 'bbbbbbbbbbbbbbbbbbbbbb', 'cccccccccccccccccccccc'];
      for (const [i, id] of ids.entries()) maakRapportage(bron, id, [155418, 133471, 18721][i]);
      return {
        toelichting: `${ids.length} nagebootste rapportages met elk ${ARTEFACTEN_PER_RAPPORTAGE.length} `
          + `artefacten (${ARTEFACTEN_PER_RAPPORTAGE.join(', ')}), niet de echte opslag`,
        /* DE ONDERGRENS IS AFGELEID EN NIET OPGESCHREVEN: drie rapportages maal
           de artefactenset die `opslag.js` wegschrijft. Verdwijnt er één
           artefact uit `maakRapportage()`, dan valt stap 1 om in plaats van
           dat de proef stil minder dekt. */
        ondergrens: ids.length * ARTEFACTEN_PER_RAPPORTAGE.length,
        ontbreekt: [],
      };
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
    wat: 'ELK gebiedsprofiel uit de index, plus een profiel van de vorige vorm',
    zetKlaar: (bron) => {
      /* ======================================================================
         ELK PROFIEL, EN NIET DE EERSTE VIJF.
         ----------------------------------------------------------------------
         Hier stond `readdirSync(map).sort().slice(0, 5)` met de toelichting dat
         dat een snelheidskeuze was. Gemeten: `data/gebiedsprofielen/gemeente`
         draagt 342 bestanden en 4,0 MB. Voor §60 'Geografische dataversies'
         bleven er daarmee 337 ongemeten — en een kopie van vier megabyte kost
         op deze machine een fractie van een seconde. De snelheidsgrond hield
         dus geen stand.

         DE LIJST KOMT UIT DE INDEX EN NIET UIT DE MAP. Dat is het verschil
         tussen "wat er ligt" en "wat er hoort te liggen": een profiel dat de
         index noemt en dat op schijf ontbreekt, is precies het verlies dat
         deze proef moet melden. Het komt in `ontbreekt` terecht en maakt stap 1
         rood.
         ==================================================================== */
      const indexPad = join(WORTEL, 'data', 'gebiedsprofielen', 'index.json');
      const r = kopieerUitRepo(bron, ['data/gebiedsprofielen/index.json']);
      const ontbreekt = [...r.ontbreekt];
      if (!existsSync(indexPad)) {
        return { toelichting: 'de index ontbreekt', ondergrens: 1, ontbreekt };
      }
      const index = JSON.parse(readFileSync(indexPad, 'utf8'));
      const lijst = Array.isArray(index) ? index : (index.profielen || []);
      let gekopieerd = 0;
      let laatsteProfiel = null;
      for (const p of lijst) {
        const rel = typeof p === 'string' ? p : p.pad;
        if (!rel) continue;
        const van = join(WORTEL, 'data', 'gebiedsprofielen', rel);
        if (!existsSync(van)) { ontbreekt.push(`data/gebiedsprofielen/${rel} (in de index, niet op schijf)`); continue; }
        const doel = join(bron, 'data', 'gebiedsprofielen', rel);
        mkdirSync(dirname(doel), { recursive: true });
        cpSync(van, doel);
        gekopieerd += 1;
        laatsteProfiel = doel;
      }

      /* ======================================================================
         HET VERSIEMIGRATIESCENARIO — EEN PROFIEL VAN DE VORIGE VORM ERNAAST.
         ----------------------------------------------------------------------
         Tijdens een migratie staan twee vormen naast elkaar, en dat is de
         toestand waarin een herstel het makkelijkst stil iets verandert: wie
         bij het terugzetten "normaliseert", maakt van een bestand van vorm 1
         een bestand van vorm 2 en dan is de migratie niet meer over te doen.
         De vingerafdruk van deze proef gaat over de INHOUD, dus zo'n stille
         normalisatie valt hier om.

         DE VORM IS GEMETEN EN NIET VERZONNEN: `migreerVorm()` in
         scripts/rapport/gebiedsprofielen/profiel.mjs kent precies één stap,
         1 → 2, en die stap voegt `credits` toe. Een profiel van vorm 1 is dus
         een profiel ZONDER `credits`. `test/herstelproef-ondergrens.test.mjs`
         laat de echte migratiefunctie dit bestand lezen, zodat hier geen vorm
         kan staan die de code niet kent.
         ==================================================================== */
      let vorige = 0;
      if (laatsteProfiel && PROFIELVERSIE > 1) {
        const p = JSON.parse(readFileSync(laatsteProfiel, 'utf8'));
        delete p.credits;
        const oud = { ...p, profielversie: PROFIELVERSIE - 1 };
        const doel = join(bron, 'data', 'gebiedsprofielen', 'gemeente', `VORIGE-VORM@${PROFIELVERSIE - 1}.json`);
        mkdirSync(dirname(doel), { recursive: true });
        writeFileSync(doel, `${JSON.stringify(oud, null, 2)}\n`);
        vorige = 1;
      }

      return {
        toelichting: `de index plus ${nf(gekopieerd)} van de ${nf(lijst.length)} profielen die de index `
          + `noemt, en ${vorige} profiel van vorm ${PROFIELVERSIE - 1} ernaast`,
        /* De index, elk profiel uit de index, en het migratiebestand. */
        ondergrens: 1 + lijst.length + vorige,
        ontbreekt,
      };
    },
    maakStuk: (bron) => {
      /* TWEE SOORTEN SCHADE IN ÉÉN, en de tweede is de reden dat het
         migratiebestand er staat: de index geldt niet meer EN het profiel van
         de vorige vorm is weg. Een herstel dat alleen de huidige vorm
         terugzet, komt hier niet door. */
      const idx = join(bron, 'data', 'gebiedsprofielen', 'index.json');
      if (existsSync(idx)) writeFileSync(idx, '{ "profielen": [] }\n');
      /* De variabele heet `p` omdat `releasepoorten.test.mjs` elke `rmSync`
         in dit bestand op zijn doel controleert en alleen namen toestaat die
         aantoonbaar binnen de wegwerpmap vallen. */
      const p = join(bron, 'data', 'gebiedsprofielen', 'gemeente', `VORIGE-VORM@${PROFIELVERSIE - 1}.json`);
      if (existsSync(p)) rmSync(p);
      return 'de index geleegd en het profiel van de vorige vorm verwijderd — de profielen staan er '
        + 'nog maar gelden niet meer, en het migratiescenario is weg';
    },
  },
  {
    naam: 'configuratie',
    dekt: 'Configuratieherstel',
    wat: 'de registers die beleid dragen: prijzen, vlaggen, rechten, netbeheerders',
    zetKlaar: (bron) => {
      /* ALLE ZES ZIJN VERPLICHT, en dat is de hele reparatie van dit
         onderdeel. Hier stond alleen een telling van wat er wél was; verdween
         `data/prijzen` of `data/netbeheerders`, dan bleef dit onderdeel PASS
         zeggen over `package.json` alleen. De ondergrens is het AANTAL PADEN:
         elk pad moet ten minste één bestand opleveren. */
      const r = kopieerUitRepo(bron, [
        'data/prijzen', 'data/seo/vlaggen.json', 'data/netbeheerders',
        'data/wetgeving', 'railpack.json', 'package.json',
      ]);
      return {
        toelichting: `${r.gekopieerd} van de ${r.ondergrens} verplichte configuratiepaden uit de echte repository`,
        ondergrens: r.ondergrens,
        ontbreekt: r.ontbreekt,
      };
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
    wat: 'de echte opslagvorm van de scheduler: journaal, taakstaat, dode letters, '
      + 'retrystaat, de versiehistorie per bron en de aanwijzer `actueel.json`',
    /* ========================================================================
       DE VORM KOMT UIT HET PRODUCT, EN DAT WAS HIER NIET ZO.
       ------------------------------------------------------------------------
       Dit onderdeel fabriceerde `journaal.jsonl`, `taakstaat.json` en
       `onderbroken/netbeheerders.json` in de wortel van de werkmap. Drie
       gemeten afwijkingen van wat `scripts/sync/scheduler/opslag.mjs`
       werkelijk wegschrijft:

         1 · het journaal heet `journaal.ndjson` en niet `.jsonl`, en elke
             regel draagt `t` plus een soort uit `REGEL` — een regel van soort
             `BRON_GEMETEN` bestaat niet;
         2 · de dode letters staan in ÉÉN bestand `dode-letters.json` naast
             `retrystaat.json`, niet in een map `onderbroken/` in de wortel;
         3 · en het zwaarste: de hele VERSIELAAG ontbrak. Per bron staat er
             `bronnen/<bron>/` met `stage/`, `versies/<inhoudshash>.json` en de
             AANWIJZER `actueel.json`.

       DE AANWIJZER IS HET HELE PUNT. De kop van `opslag.mjs` noemt één
       invariant: *"`actueel.json` verwijst nooit naar een onvolledige
       versie."* Een herstel waarbij de aanwijzer terugkomt en de versie
       waarnaar hij wijst NIET, is precies de fout die een herstelproef hoort
       te vinden — en dat scenario was met de oude vorm niet te draaien. De
       echte `herstel()` werd nooit aangeroepen.

       ER DRAAIT GEEN CYCLUS. Dat hoeft ook niet: de staat wordt met de ECHTE
       schrijvers van de module opgebouwd (`journaliseer`, `zetTaak`,
       `zetDodeLetter`, `stageerVersie`, `bevestigVersie`), dus de vorm komt
       uit het product en niet uit deze proef. Een volle cyclus kost minuten en
       zou aan de HERSTELvraag niets toevoegen.

       DE WAARDE IS EEN ECHTE DATASET. `scripts/projecten.json` is het register
       van de taak `projecten_eigen`, en `valideerProjecten()` — de validatie
       van het product — moet hem goedkeuren voordat hij hier de versielaag in
       gaat. Zou die validatie vallen, dan staat dat in `ontbreekt` en komt
       stap 1 er niet door.
       ==================================================================== */
    zetKlaar: (bron) => {
      const ontbreekt = [];
      const o = schedulerOpslag({ werkmap: bron });

      const registerpad = join(WORTEL, PROJECTENREGISTER);
      if (!existsSync(registerpad)) {
        ontbreekt.push(`${PROJECTENREGISTER} (bestaat niet)`);
        return { toelichting: 'het projectenregister ontbreekt', ondergrens: 7, ontbreekt };
      }
      const eerste = JSON.parse(readFileSync(registerpad, 'utf8'));
      const val = valideerProjecten(eerste);
      if (!val.ok) {
        ontbreekt.push(`${PROJECTENREGISTER} (afgekeurd door valideerProjecten: ${val.fouten.join('; ')})`);
      }

      /* DE TWEEDE VERSIE IS DE EERSTE MET ÉÉN VELD ANDERS. Zo ontstaan er twee
         inhoudshashes en dus twee bestanden onder `versies/` — en alleen dan
         kan de terugval van `herstel()` straks iets vinden om naar terug te
         vallen. Het veld is een kopveld van de synchronisatie zelf en geen
         projectgegeven. */
      const tweede = { ...eerste, _synchronisatieronde: 2 };

      const sleutel = 'projecten_eigen';
      const cyclus = 'c1764835200000-0-1';
      journaliseer(o, REGEL.CYCLUS_START, { cyclus, taken: [sleutel] });

      for (const [n, waarde] of [[1, eerste], [2, tweede]]) {
        const taakId = `${cyclus}-${sleutel}-r${n}`;
        journaliseer(o, REGEL.TAAK_GESTART, { cyclus, taak_id: taakId, bron: sleutel });
        const st = stageerVersie(o, sleutel, taakId, waarde);
        const bev = bevestigVersie(o, sleutel, taakId, st.hash);
        if (!bev.ok) ontbreekt.push(`ronde ${n} is niet bevestigd: ${bev.waarom}`);
        zetTaak(o, taakId, {
          status: TAAKSTATUS.GEREED, bron: sleutel, taaksleutel: sleutel, cyclus, pogingen: 1,
        });
      }

      /* EEN DODE LETTER EN EEN WACHTSTAND, want die twee bestanden horen bij de
         staat van een scheduler die een nacht met een storing achter zich
         heeft. `zetDodeLetter()` journaliseert zelf. */
      zetDodeLetter(o, {
        bron: 'netbeheerder_register',
        taak_id: `${cyclus}-netbeheerder_register`,
        taaksleutel: 'netbeheerder_register',
        waarom: 'de bron gaf HTTP 503',
        pogingen: 3,
        soort: 'TIJDELIJK',
      });
      schrijfAtomisch(o.retrypad, `${JSON.stringify({
        netbeheerder_register: { pogingen: 3, volgende_poging: '2026-12-05T02:00:00.000Z' },
      }, null, 2)}\n`);
      journaliseer(o, REGEL.CYCLUS_EINDE, { cyclus, oordeel: 'ROOD', mislukt: 1 });

      const a = actueleVersie(o, sleutel);
      if (!a?.hash) ontbreekt.push('er is geen aanwijzing `actueel.json` opgebouwd');
      const hoeveelVersies = schedulerVersies(o, sleutel).length;
      if (hoeveelVersies < 2) ontbreekt.push(`er staan ${hoeveelVersies} versies onder versies/; twee zijn er nodig`);

      return {
        toelichting: `journaal.ndjson, taakstaat.json, dode-letters.json, retrystaat.json en `
          + `${hoeveelVersies} bewaarde versies van ${sleutel} met de aanwijzer actueel.json`,
        /* ZEVEN BESTANDEN: de vier staatsbestanden plus twee versies plus de
           aanwijzer. Verdwijnt er één uit `zetKlaar`, dan dekt dit onderdeel
           stil minder en valt stap 1. */
        ondergrens: 7,
        ontbreekt,
      };
    },
    maakStuk: (bron) => {
      const o = schedulerOpslag({ werkmap: bron });
      const sleutel = 'projecten_eigen';
      const schade = [];

      /* 1 · DE AANWIJZER RAAKT LOS. De versie waarnaar `actueel.json` wijst
         verdwijnt, de aanwijzer zelf blijft staan. Dat is de toestand na een
         back-up die de aanwijzer wél en de versie niet heeft teruggezet, en
         precies de invariant die `opslag.mjs` bewaakt. */
      const a = actueleVersie(o, sleutel);
      if (a?.hash) {
        const p = join(bron, 'bronnen', sleutel, 'versies', `${a.hash}.json`);
        if (existsSync(p)) {
          rmSync(p);
          schade.push(`de versie waarnaar actueel.json wijst (${a.hash.slice(0, 12)}…) verwijderd`);
        }
      }

      /* 2 · EEN WEESBESTAND ONDER `stage/`. Een cyclus die tussen het stageren
         en het bevestigen wegviel. `herstel()` hoort hem naar `onderbroken/` te
         schuiven en nooit de actuele versie te laten worden. */
      stageerVersie(o, sleutel, `${sleutel}-afgebroken`, { projecten: [], _halve_ronde: true });
      schade.push('een gestageerde halve versie achtergelaten onder stage/');

      /* 3 · HET JOURNAAL AFGEKAPT MIDDEN IN EEN REGEL — de schade die het
         vaakst voorkomt bij een proces dat wegvalt. `journaal()` hoort die
         staart in `kapot` te melden en niet te verzwijgen. */
      const q = o.journaalpad;
      const regels = readFileSync(q, 'utf8').split('\n').filter((r) => r.trim());
      writeFileSync(q, `${regels.slice(0, 2).join('\n')}\n{"t":"2026-12-04T0`);
      schade.push('het journaal afgekapt midden in een regel');

      /* 4 · EN DE TAAKSTAAT OP UITVOEREND, zodat `herstel()` ook de taakkant
         raakt: een taak die op UITVOEREND stond terwijl niemand hem uitvoert. */
      zetTaak(o, `${sleutel}-afgebroken`, {
        status: TAAKSTATUS.UITVOEREND, bron: sleutel, taaksleutel: sleutel,
      });
      schade.push('een taak op UITVOEREND achtergelaten');

      return schade.join(', ');
    },
    /* ========================================================================
       DE LEESHAAK ROEPT DE ECHTE `herstel()` AAN.
       ------------------------------------------------------------------------
       Niet `existsSync`: een bestand dat terugkomt op een pad waar de
       scheduler niet kijkt, bestaat wel en doet niets. De haak meet drie
       dingen met de lezers van de module zelf:

         · lost `actueleWaarde()` de aanwijzer op naar een waarde? Op de
           beschadigde staat hoort dat `null` te zijn — dat is de losgeraakte
           aanwijzer;
         · meldt `journaal()` een kapotte staart? Op de beschadigde staat hoort
           dat er één te zijn;
         · en wat doet `herstel()`? Op de beschadigde staat hoort hij een
           weesstage op te ruimen EN een terugval te melden; op de
           teruggezette staat hoort hij niets te vinden.

       `herstel()` MUTEERT, en dat mag hier: `proef()` roept deze haak pas aan
       NA de vingerafdruk van de beschadigde staat en NA de vergelijking van de
       teruggezette staat. Hij draait bovendien uitsluitend binnen de
       wegwerpmap, want `werkmap` is altijd `bron`.
       ==================================================================== */
    leest: (bron) => {
      const o = schedulerOpslag({ werkmap: bron });
      const sleutel = 'projecten_eigen';

      const bronnen = bronnenInOpslag(o);
      if (!bronnen.includes(sleutel)) {
        return { ok: false, toelichting: `de bron ${sleutel} staat niet in de opslag; herstel() heeft niets om te lezen` };
      }

      /* EERST METEN, DAN HERSTELLEN. Omgekeerd zou `herstel()` de losgeraakte
         aanwijzer al hebben gerepareerd en zou deze haak nooit NEE zeggen. */
      const waardeVoor = actueleWaarde(o, sleutel);
      const j = journaal(o);
      const h = herstel(o, {
        slotbewijs: 'de herstelproef draait zonder slot; er is geen vorige houder gemeten',
      });

      const losgeraakt = waardeVoor === null;
      const kapotteStaart = j.kapot > 0;
      const opgeruimd = h.weesstages.length;
      const teruggevallen = h.teruggevallen.length;

      const samen = `herstel(): ${opgeruimd} weesstage(s), ${teruggevallen} terugval(len), `
        + `${h.taken.length} onderbroken taak(en); journaal: ${j.regels.length} regels en `
        + `${j.kapot} kapotte staart(en)`;

      if (losgeraakt || kapotteStaart) {
        return {
          ok: false,
          toelichting: `${losgeraakt ? 'actueel.json wijst naar een verdwenen versie' : 'het journaal is afgekapt'}`
            + ` — ${samen}`,
        };
      }
      if (!waardeVoor || !Array.isArray(waardeVoor.projecten) || waardeVoor.projecten.length === 0) {
        return { ok: false, toelichting: `de actuele versie draagt geen projecten — ${samen}` };
      }
      if (opgeruimd > 0 || teruggevallen > 0) {
        return { ok: false, toelichting: `de staat was niet heel — ${samen}` };
      }
      return {
        ok: true,
        toelichting: `${waardeVoor.projecten.length} projecten uit de actuele versie, en ${samen}`,
      };
    },
  },
  {
    naam: 'wachtrij',
    dekt: 'Queueherstel',
    wat: 'de wachtrijtoestand van de rapportageketen, in de vorm die `wachtrijstaat.js` werkelijk wegschrijft',
    /* ========================================================================
       DEZE PROEF VERZON ZIJN EIGEN BESTAND, EN DAT WAS DE HELE FOUT.
       ------------------------------------------------------------------------
       Hier stond een `writeFileSync` met een met de hand geschreven
       `{diepte, in_behandeling, grenzen, wachtend}`, en het platform schreef
       NOOIT een `wachtrij.json`: `api/rapport/wachtrij.js` hield zijn rij in
       het geheugen en had geen enkele schrijfactie. Deze proef zette dus een
       bestand klaar, maakte het stuk en zette het terug — vijf groene stappen
       over een bestand dat in productie niet bestond.

       Nu komt de vorm uit `staatUitToestand()` en wordt hij met
       `bewaarStaat()` weggeschreven: dezelfde twee functies die de
       rapportageketen gebruikt. Loopt die vorm ooit uiteen, dan loopt deze
       proef mee — dat is het verschil tussen een proef en een fixture.
       ====================================================================== */
    zetKlaar: (bron) => {
      const ids = ['aaaaaaaaaaaaaaaaaaaaaa', 'bbbbbbbbbbbbbbbbbbbbbb', 'cccccccccccccccccccccc'];
      const uit = bewaarWachtrijstaat(
        staatUitToestand({
          wachtend: ids.slice(1),
          inUitvoering: [ids[0]],
          grenzen: { gelijktijdig: 2, rijlengte: 50 },
        }),
        { wortel: bron },
      );
      return {
        toelichting: uit.ok
          ? 'drie rapportages in de rij — één in uitvoering, twee wachtend — weggeschreven met bewaarStaat()'
          : `bewaarStaat() kon niets wegschrijven: ${uit.waarom}`,
        ondergrens: 1,
        ontbreekt: uit.ok ? [] : [`${uit.pad} (niet geschreven)`],
      };
    },
    maakStuk: (bron) => {
      bewaarWachtrijstaat(staatUitToestand({ grenzen: { gelijktijdig: 2, rijlengte: 50 } }), { wortel: bron });
      return 'de wachtrij geleegd — drie onderbroken rapportages zouden na een herstart op IN_BEHANDELING blijven staan';
    },
    /* DE LEESHAAK MEET DE KOPPELING EN NIET DE BYTES. `leesStaat()` is de
       functie waarmee `herstelOnderbroken()` aan de vorige draai komt; geeft
       zij geen enkel rapport-id, dan weet een herstart niet wélke rapportages
       zijn afgebroken en blijven zij voor altijd op IN_BEHANDELING. Op de
       geleegde stand hoort dat NEE te zijn en op de teruggezette stand JA. */
    leest: (bron) => {
      const staat = leesWachtrijstaat({ wortel: bron });
      if (!staat) {
        return { ok: false, toelichting: 'leesStaat() geeft null; er is geen bruikbare wachtrijtoestand' };
      }
      const n = staat.wachtend.length + staat.in_uitvoering.length;
      if (n === 0) {
        return {
          ok: false,
          toelichting: 'leesStaat() geeft een toestand zonder enig rapport-id; een herstart kan dan geen '
            + 'enkele onderbroken rapportage op MISLUKT zetten',
        };
      }
      return {
        ok: true,
        toelichting: `leesStaat() geeft ${staat.in_uitvoering.length} in uitvoering en `
          + `${staat.wachtend.length} wachtend; herstelOnderbroken() heeft ${n} rapport-id('s) om na te lopen`,
      };
    },
  },
  {
    naam: 'Capacity-momentopname',
    dekt: 'Capacity Intelligence-snapshots',
    wat: 'de capaciteitsvoorraad in de vorm die `voorraad.mjs` werkelijk wegschrijft',
    /* ========================================================================
       DE VORM KOMT UIT HET PRODUCT, EN DAT WAS HIER NIET ZO.
       ------------------------------------------------------------------------
       Deze proef fabriceerde `{gemeten_op, bron, gebieden:[{postcode, AFNAME,
       TERUGLEVERING}]}`, en de schadestap platte "de twee richtingen tot één
       stand". Dat is een mooi verhaal over §13 en het gaat over een vorm die
       NERGENS wordt weggeschreven.

       GEMETEN: `vernieuwVoorraad()` in scripts/rapport/capaciteit/voorraad.mjs
       schrijft naar `voorraadpad(werkmap)` — dus `<werkmap>/capaciteit/
       voorraad.json` — en de vorm is
       `{_wat,_recht,_bron,bronversie,gemeten_op,fouten,niet_opgehaald,
       bestanden{…}}`, waarbij `bestanden` per brondossier een omhulsel draagt
       met `{status, waarde, opgehaald, bron, bron_url, mag}`. De zes sleutels
       hieronder — pc6, tennet, projecten, nu, jaren, tennetgebieden — zijn de
       zes die `laadBestanden()` oplevert.

       EN DE PROEF LEEST HEM TERUG MET DE ECHTE LEZER. `bestandenUitVoorraad()`
       is de functie waarmee een rapportage aan deze momentopname komt; geeft
       die `null`, dan is de voorraad voor het product afwezig, ongeacht hoeveel
       bytes er op schijf staan. Dat is de koppeling die de `leest`-haak meet.

       WAAROM DE SCHADE 'bestanden' WEGHAALT. Dat is de gevaarlijkste van alle
       varianten: `leesVoorraad()` geeft dan nog een geldig object terug — met
       meetdatum en bronversie — en `bestandenUitVoorraad()` geeft `null`. Een
       rapportage leest dat als "geen congestiegegevens", en een gebied zonder
       congestiegegevens is GEEN gebied zonder congestie.
       ====================================================================== */
    zetKlaar: (bron) => {
      const omhulsel = (rijen) => ({
        status: 'GEMETEN',
        waarde: { rijen },
        opgehaald: '2026-12-03',
        bron: 'Capaciteitskaart elektriciteitsnet, Netbeheer Nederland',
        bron_url: 'https://capaciteitskaart.netbeheernederland.nl/',
        mag: { OPVRAGING: 'TOEGESTAAN', INTERNE_VERWERKING: 'TOEGESTAAN' },
      });
      /* §13 BLIJFT HET PUNT, maar nu in de vorm die de bron draagt: de
         kleurcellen staan per netvlak en per richting in eigen kolommen, en
         een momentopname die ze samenvoegt is bij terugzetten niet meer te
         scheiden. De postcodes zijn vier cijfers plus twee letters en horen
         bij geen enkel pand: zij staan hier als celwaarde, niet als adres. */
      const voorraad = {
        _wat: 'Werkkopie van de brondata-export van de Capaciteitskaart. INTERN.',
        _recht: 'OPSLAG staat op ONBEVESTIGD bij de bron; dit is interne verwerking in een '
          + 'genegeerde werkmap, geen publicatie en geen historische reeks.',
        _bron: 'Capaciteitskaart elektriciteitsnet, Netbeheer Nederland',
        bronversie: 'bv1-00000000-bv1-11111111-bv1-22222222-bv1-33333333-bv1-44444444-bv1-55555555',
        gemeten_op: '2026-12-03',
        fouten: [],
        niet_opgehaald: [],
        bestanden: {
          pc6: omhulsel([
            { postcode: '6812AR', Gemeentecode: 'GM0202', afname: 'rood', teruglevering: 'oranje' },
            { postcode: '3012KN', Gemeentecode: 'GM0599', afname: 'geel', teruglevering: 'rood' },
          ]),
          tennet: omhulsel([{ gebied: 'Arnhem', afname: 'rood', teruglevering: 'groen' }]),
          projecten: omhulsel([{ gebied: 'Arnhem', project: 'uitbreiding', jaar: 2031 }]),
          nu: omhulsel([{ gebied: 'Arnhem', jaar: 2026, afname: 'rood' }]),
          jaren: omhulsel([{ gebied: 'Arnhem', jaar: 2031, afname: 'oranje' }]),
          tennetgebieden: omhulsel([{ gebied: 'Arnhem', afname_mw: 0, teruglevering_mw: 120 }]),
        },
      };
      const pad = voorraadpad(bron);
      mkdirSync(dirname(pad), { recursive: true });
      writeFileSync(pad, `${JSON.stringify(voorraad, null, 2)}\n`);
      return {
        toelichting: `de vorm van vernieuwVoorraad() met ${Object.keys(voorraad.bestanden).length} `
          + 'brondossiers, op het pad dat voorraadpad() oplevert',
        ondergrens: 1,
        ontbreekt: [],
      };
    },
    maakStuk: (bron) => {
      const pad = voorraadpad(bron);
      const v = JSON.parse(readFileSync(pad, 'utf8'));
      delete v.bestanden;
      v.bronversie = null;
      writeFileSync(pad, `${JSON.stringify(v, null, 2)}\n`);
      return 'de brondossiers uit de momentopname verwijderd en de bronversie geleegd — het bestand '
        + 'leest nog als geldige JSON en draagt geen enkele congestiestand meer';
    },
    leest: (bron) => {
      /* `_vergeetVoorraad()` moet hiervoor; `leesVoorraad()` houdt de voorraad
         per PAD in het geheugen, en het pad is voor en na de schade hetzelfde.
         Zonder dit zou de haak de stand van vóór de schade teruggeven — een
         toets die zijn eigen cache meet. */
      _vergeetVoorraad();
      const b = bestandenUitVoorraad({ werkmap: bron });
      if (!b) {
        return {
          ok: false,
          toelichting: 'bestandenUitVoorraad() geeft null; voor een rapportage is er geen voorraad',
        };
      }
      const dossiers = Object.keys(b).filter((k) => !['bronversie', 'fouten', 'niet_opgehaald'].includes(k));
      return {
        ok: dossiers.length > 0 && Boolean(b.bronversie),
        toelichting: `bestandenUitVoorraad() levert ${dossiers.length} brondossier(s) op `
          + `(${dossiers.join(', ')}) met bronversie ${b.bronversie ? 'aanwezig' : 'LEEG'}`,
      };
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
      const r = kopieerUitRepo(bron, [
        'api/rapport', 'scripts/release', 'package.json', 'railpack.json', 'index.html',
      ]);
      return {
        toelichting: `${r.gekopieerd} van de ${r.ondergrens} verplichte paden van de huidige boom, als `
          + 'wegwerpkopie — git is hier niet aangeraakt; de ECHTE git-rollback wordt gemeten door '
          + 'test/rollback-git.test.mjs op een wegwerpkloon',
        ondergrens: r.ondergrens,
        ontbreekt: r.ontbreekt,
      };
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
  uit('  · een rollback in GIT wordt hier niet gedaan maar nagebootst op een kopie, omdat');
  uit('    er meerdere sessies in deze werkboom werken; de echte git-rollback wordt');
  uit('    gemeten door scripts/release/test/rollback-git.test.mjs op een wegwerpkloon;');
  uit('  · de rapportages zijn NAGEBOOTST en niet door api/rapport/opslag.js zelf');
  uit('    weggeschreven; die heen-en-terugweg meet scripts/release/test/');
  uit('    herstel-opslaglaag.test.mjs op een wegwerpmap.');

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
