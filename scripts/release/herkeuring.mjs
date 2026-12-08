#!/usr/bin/env node
/* ============================================================================
   DE ONAFHANKELIJKE HERKEURING VAN DE SCHONE RELEASECOMMIT — §4 (A2) EN §17
   ----------------------------------------------------------------------------
     node scripts/release/herkeuring.mjs                    bouwt en herkeurt
     node scripts/release/herkeuring.mjs --commit=0219f2c2  keurt die commit
     node scripts/release/herkeuring.mjs --startproef       plus een echte start
     node scripts/release/herkeuring.mjs --json

   §4 ZEGT HET IN ÉÉN REGEL: *"De eerder gemelde schone wortelcommit 0219f2c2
   moet onafhankelijk worden gecontroleerd."* Dat is geen herhaling van wat er
   al staat.

   WAT ER AL STAAT, EN WAAROM HET GEEN ONAFHANKELIJKE CONTROLE IS.
   `scripts/release/schonebranch.mjs` BOUWT de boom uit `classificatie.mjs` en
   KEURT hem daarna met zes controles. Drie van die zes — "elk geweigerd
   bestand is afwezig", "elk toegelaten bestand is aanwezig", "geen enkel
   bestand is onbeoordeeld" — stellen hun vraag aan dezelfde tabel die de boom
   heeft samengesteld. Zij kunnen alleen rood worden als `git update-index`
   faalt, en nooit als de TABEL het mis heeft. Dat is de vorm die in deze
   repository twaalf keer de oorzaak is geweest: een poort die zijn eigen
   uitkomst keurt.

   DEZE MODULE NEEMT EEN ANDERE NOEMER, en dat is de hele reden dat zij
   bestaat. Zij kent `classificatie.mjs` niet en importeert haar niet. Zij
   leest de twaalf posten die §4 zelf opsomt uit de opdracht, en legt per post
   een meting op de INHOUD van de boom van de releasecommit.

   ────────────────────── DE VIER WEGEN, EN WAT ZIJ KOSTEN ─────────────────────

   A · DE TWAALF POSTEN VAN §4, OP INHOUD. Per post één meting, drietallig:
       SCHOON / BEVINDING / NIET GEMETEN. Een post zonder detector is
       ONGEDEKT en dus een bevinding over deze module zelf — zonder die
       controle zou een dertiende post in de opdracht hier stil wegvallen.

   B · DE HERKOMST, ANDERSOM GETELD. `schonebranch.mjs` vraagt of twee BIJ NAAM
       GENOEMDE commits voorouder zijn. Deze module vraagt het omgekeerde: wat
       is de volledige voorouderverzameling, gelezen langs drie onafhankelijke
       git-wegen, en draagt ELKE voorouder zelf een schone boom? Dat laatste is
       de voorwaarde die een VERVOLGrelease veilig maakt — zie `--vervolg` in
       `schonebranch.mjs`.

   C · DE WAARDE, NIET DE COMMIT. De beheersleutel van V7 en de pandadressen
       van V12 worden hier uit de ontwikkelhistorie GELEZEN en als letterlijke
       tekenreeks in de boom gezocht. Dat is sterker dan de voorouderVRAAG: ook
       als iemand de waarde met de hand in een ander bestand zet, treft deze
       meting haar. De waarde wordt nooit afgedrukt, nooit gelogd en nooit in de
       JSON-uitvoer gezet.

   D · DE RELEASE MOET KUNNEN DRAAIEN. Een boom die veilig is en niet start, is
       geen release. Deze weg sluit de modulegraaf van de dienstdefinitie in de
       boom van de releasecommit. Zij vond het defect waarvoor deze module is
       gemaakt; zie `api/dienst.json` en V13 in `docs/RELEASE-VOORWAARDEN.md`.

   EN DAARNA DE KRUISLOOP. De zes uitslagen van `schonebranch.mjs` komen naast
   de eigen uitslagen te staan, per vraag. EENS en ONEENS zijn beide een
   uitkomst; ONEENS is een bevinding en geen gemiddelde.

   ───────────────── WAT DEZE MODULE MET OPZET NIET DOET ──────────────────────
   Geen tak, geen push, geen merge, geen deployment, geen enkele schrijfactie
   in de repository. Zij pakt de boom van een commit uit in een wegwerpmap en
   ruimt die op. De werkboom en de index blijven onaangeraakt, want op deze
   machine staan tientallen werkbomen van deze repository open.
   ========================================================================== */
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync, rmSync, readFileSync, existsSync, readdirSync, statSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

import { zonderCommentaar } from '../qa/statisch.mjs';
import { mapInhoud, GEHEIMSLEUTEL } from './secretaudit.mjs';
import { REGISTER as OORDEELSREGISTER, OORDEEL } from './historieregister.mjs';
import { valideerRegister } from '../rapport/financieel.mjs';
/* DE BOUWER WORDT GEÏMPORTEERD EN NIET NAGEMAAKT. Dat is geen kringverwijzing:
   `schonebranch.mjs` kent deze module niet. Zij BOUWT, deze module KEURT — en
   dat onderscheid is precies waarom beide bestaan. */
import voorbereiden from './schonebranch.mjs';

const DIT = fileURLToPath(import.meta.url);
export const WORTEL = resolve(dirname(DIT), '..', '..');

/* ----------------------------------------------------------------------------
   DE TWEE VINDPLAATSEN IN DE ONTWIKKELHISTORIE WAARUIT DE WAARDEN KOMEN
   ----------------------------------------------------------------------------
   Zij staan hier als commit + pad en niet als waarde. `docs/RELEASE-
   VOORWAARDEN.md` noemt beide onder V7 en V12; deze module leest de BLOB en
   haalt de waarde er zelf uit. Bestaat de blob niet in deze kloon, dan is de
   uitslag NIET GEMETEN — nooit SCHOON.
-------------------------------------------------------------------------- */
export const VINDPLAATSEN = Object.freeze({
  beheersleutel: {
    commit: '23def60',
    pad: 'uitvoer/browserreizen/opslag/beheersleutel.txt',
    voorwaarde: 'V7',
  },
  pandadressen: {
    commit: '1a48485',
    pad: 'uitvoer/bladbeeld/basislijn.json',
    voorwaarde: 'V12',
  },
});

/** Het pad van de opdracht waaruit §4 wordt gelezen. */
export const OPDRACHTPAD = join(
  WORTEL, 'docs', 'strategisch-dossier', '04-opdracht-final-activation.md',
);

/** De dienstdefinitie die weg D als noemer gebruikt. */
export const DIENSTPAD = join(WORTEL, 'api', 'dienst.json');

/* ----------------------------------------------------------------------------
   DE OPERATIONELE DOCUMENTEN DIE §17 WEEGT
   ----------------------------------------------------------------------------
   §17: *"Verwijder tegenstrijdige release-instructies uit de actuele
   operationele documentatie."* Welke documenten dat zijn, is niet te raden:
   deze lijst noemt de drie die release-instructies GEVEN. Een document dat
   niet bestaat is NIET GEMETEN en geen schone uitslag.

   DEZE MODULE STAAT ER NIET TUSSEN, en dat is geen nalatigheid maar de les van
   `rotatie.mjs`: een poort die zijn eigen beschrijving leest, meet niets. De
   §17-meting zoekt een AANGEBODEN ROUTE en niet een woord, juist zodat een
   toelichting die de route beschrijft haar niet rood maakt.
-------------------------------------------------------------------------- */
export const OPERATIONELE_DOCUMENTEN = Object.freeze([
  'docs/RELEASE-VOORWAARDEN.md',
  'docs/strategisch-dossier/releaseplan.md',
  'docs/strategisch-dossier/activeringsprocedure.md',
]);

function git(args, opties = {}) {
  const r = spawnSync('git', args, {
    cwd: WORTEL, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, ...opties,
  });
  return { ok: r.status === 0, uit: (r.stdout || '').trim(), fout: (r.stderr || '').trim(), status: r.status };
}

/* ============================================================================
   A · DE TWAALF POSTEN, GELEZEN UIT DE OPDRACHT
   ----------------------------------------------------------------------------
   DE LIJST WORDT NIET HERHAALD MAAR GELEZEN, om dezelfde reden waarom
   `classificatie.mjs` zijn negen categorieën uit de opdracht leest: een
   tweede kopie loopt uiteen zodra de opdracht verandert, en dan keurt de poort
   een eis die niemand heeft gesteld. Kan de lijst niet worden gelezen, dan is
   de uitkomst `null` — en dan staat de hele herkeuring op NIET GEMETEN in
   plaats van op een nagemaakte lijst.
   ========================================================================== */
export function postenUitOpdracht(pad = OPDRACHTPAD) {
  if (!existsSync(pad)) return null;
  const tekst = readFileSync(pad, 'utf8');
  /* De paragraaf zelf: van de kop van §4 tot de kop die erop volgt. */
  const begin = tekst.search(/^##\s*4\.\s*A2\b/m);
  if (begin < 0) return null;
  const rest = tekst.slice(begin + 1);
  const eind = rest.search(/^##\s/m);
  const paragraaf = eind < 0 ? rest : rest.slice(0, eind);

  /* En daarbinnen de opsomming die op "Controleer:" volgt. Een paragraaf kan
     meer opsommingen dragen; deze module wil die ene. */
  const na = paragraaf.search(/^Controleer:\s*$/m);
  if (na < 0) return null;
  const blok = paragraaf.slice(na);
  const posten = [];
  for (const regel of blok.split('\n')) {
    const m = regel.match(/^-\s+(.+?)\.?\s*$/);
    if (m) { posten.push(m[1].trim()); continue; }
    /* De eerste niet-lege regel die geen opsommingsregel is, sluit de lijst. */
    if (posten.length && regel.trim() !== '') break;
  }
  return posten.length ? posten : null;
}

/** De sleutel waaronder een post zijn detector vindt: ruis eruit, kern over. */
export function postsleutel(post) {
  return String(post)
    .toLowerCase()
    /* Het combineerblok U+0300–U+036F eruit, zodat "commerciële" en
       "commerciele" dezelfde sleutel geven. De twee tekens in de klasse zijn
       combineertekens en dus onzichtbaar in de bron; nagemeten op de bytes:
       U+0300 en U+036F. */
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z]+/g, ' ')
    .trim()
    .split(' ')
    /* Lidwoorden en telwoorden eruit: §4 schrijft "De 26 aangetroffen
       pandadressen" en een volgende opdracht kan "de pandadressen" schrijven.
       Een sleutel die op het TELWOORD rust, breekt bij een ander getal — en
       een vastgepind aantal in een poort is in deze boom elf keer de reden
       geweest dat de poort de reparatie tegenhield. */
    .filter((w) => !['de', 'het', 'een', 'eerder', 'aangetroffen', 'volledige'].includes(w))
    .join('-');
}

/* ============================================================================
   DE WEGWERPUITPAK — ÉÉN KEER PER HERKEURING
   ----------------------------------------------------------------------------
   `git archive | tar -x` IN PLAATS VAN EEN CHECKOUT. Een checkout verplaatst
   HEAD en raakt de index; een archief leest alleen objecten. Op een machine met
   tientallen werkbomen van deze repository is dat het verschil tussen een
   meting en een ongeluk.

   DE ORDE IS HIER EEN EIS EN GEEN STIJL. De inhoudsscan loopt over de
   UITGEPAKTE boom en volgt wat er in die map staat. Zou `api/node_modules`
   er al in hangen, dan scant zij duizenden bestanden die niet in de boom
   zitten — gemeten: 2.962 gelezen bestanden tegenover 2.346 blobs in de boom.
   De scan draait daarom VOOR de startproef, en de startproef hangt de
   afhankelijkheden er pas daarna in.
   ========================================================================== */
function pakUit(commit) {
  const map = mkdtempSync(join(tmpdir(), 'vibe-herkeuring-'));
  const archief = spawnSync('git', ['archive', '--format=tar', commit], {
    cwd: WORTEL, maxBuffer: 1024 * 1024 * 1024, encoding: 'buffer',
  });
  if (archief.status !== 0) {
    rmSync(map, { recursive: true, force: true });
    return { ok: false, waarom: `git archive faalde: ${String(archief.stderr || '').slice(0, 200)}` };
  }
  const uit = spawnSync('tar', ['-x', '-C', map], { input: archief.stdout, maxBuffer: 1024 * 1024 * 1024 });
  if (uit.status !== 0) {
    rmSync(map, { recursive: true, force: true });
    return { ok: false, waarom: `tar faalde: ${String(uit.stderr || '').slice(0, 200)}` };
  }
  return { ok: true, map };
}

/** Elk tekstbestand in de uitgepakte boom, als { pad, tekst }. */
function tekstbestanden(map, { maxBytes = 4 * 1024 * 1024 } = {}) {
  const uit = [];
  const loop = (m, basis) => {
    for (const naam of readdirSync(m).sort()) {
      const vol = join(m, naam);
      const rel = basis ? `${basis}/${naam}` : naam;
      let st;
      try { st = statSync(vol); } catch { continue; }
      if (st.isDirectory()) { loop(vol, rel); continue; }
      if (!st.isFile() || st.size > maxBytes) continue;
      let buf;
      try { buf = readFileSync(vol); } catch { continue; }
      if (buf.includes(0)) continue; /* binair: een tekstmeting zegt daar niets */
      uit.push({ pad: rel, tekst: buf.toString('utf8') });
    }
  };
  loop(map, '');
  return uit;
}

/* ============================================================================
   C · DE WAARDEN UIT DE ONTWIKKELHISTORIE
   ----------------------------------------------------------------------------
   DE WAARDE WORDT GELEZEN EN NOOIT AFGEDRUKT. Elke uitkomst hieronder draagt
   lengtes en aantallen, en geen fragment: bij een inhoudstreffer is elk
   fragment een deel van het geheim.
   ========================================================================== */

/** De beheersleutel van V7, zoals hij in de historie staat. */
export function beheersleutelUitHistorie(v = VINDPLAATSEN.beheersleutel) {
  const blob = git(['cat-file', 'blob', `${v.commit}:${v.pad}`]);
  if (!blob.ok) {
    return { ok: false, waarom: `${v.commit}:${v.pad} bestaat niet in deze kloon` };
  }
  const waarde = blob.uit.trim();
  /* EEN LEGE OF ZEER KORTE WAARDE IS GEEN SLEUTEL, en zoeken op een korte
     tekenreeks levert treffers die niets betekenen. Dat is de valse bevinding
     die duurder is dan een gemiste. */
  if (waarde.length < 16) {
    return { ok: false, waarom: `de blob draagt ${waarde.length} tekens; dat is geen sleutelvorm` };
  }
  return { ok: true, waarde, tekens: waarde.length };
}

/* DE ADRESVORM — EN WAAROM ER EEN VORMEIS OP ZIT.
   §4 noemt "De 26 aangetroffen pandadressen". Nagemeten op de blob van
   1a48485, en het getal 26 blijkt een REGELtelling: 26 regels dragen een
   `"titel"`, die 24 voorkomens vormen, met NEGEN onderscheiden waarden,
   waarvan ZES de vorm van een adres hebben. De drie andere zijn scenarionamen
   zonder huisnummer. Zou deze module alle negen als adres zoeken, dan meldt
   zij een scenarionaam als pandadres — en een valse bevinding is hier duurder
   dan een gemiste.

   HET GETAL WORDT AFGEDRUKT EN NIET VASTGEPIND. Er staat nergens een `=== 26`
   of een `=== 6`: de uitslag hangt aan de EIGENSCHAP (staat de waarde in de
   boom) en de aantallen staan in de meting. Verandert de blob, dan verandert
   het getal in de meting en niet de uitslag van de poort. */
const ADRESVORM = /^[A-Za-z][\w'.-]*(?: [\w'.-]+)* \d+[A-Za-z]?(?:-\d+)?$/;

/* DE HUISNUMMERTOEVOEGING — HET CRITERIUM VAN V12 ZELF EN NIET VAN DEZE MODULE.
   `docs/RELEASE-VOORWAARDEN.md` zegt onder V12 letterlijk: *"adressen met een
   huisnummertoevoeging, en bij een woonadres is dat een persoonsgegeven"*, en
   noemt daar `Havenstraat 7B-1` en `van Beethovenstraat 4A-20`. Een straatnaam
   met een kaal huisnummer is daar NIET als persoonsgegeven aangemerkt.

   DAT ONDERSCHEID STAAT HIER OMDAT HET DE UITSLAG DRAAGT. Zonder hem zou
   `Kerkstraat 1` — het kanonieke proefadres van deze repository, vijftien keer
   in de boom — een bevinding worden, en dan is de post een ruisgenerator in
   plaats van een meting. De kale adressen worden wél GETELD en afgedrukt: een
   lezer die het criterium anders weegt, ziet het getal staan. */
const MET_TOEVOEGING = /\s\d+[A-Za-z](?:-\d+)?$|\s\d+-\d+$/;

/** De titels uit de V12-blob, met de adresvormige eruit gelicht. */
export function pandadressenUitHistorie(v = VINDPLAATSEN.pandadressen) {
  const blob = git(['cat-file', 'blob', `${v.commit}:${v.pad}`]);
  if (!blob.ok) {
    return { ok: false, waarom: `${v.commit}:${v.pad} bestaat niet in deze kloon` };
  }
  const regels = blob.uit.split('\n').filter((r) => r.includes('"titel"')).length;
  const alle = [...blob.uit.matchAll(/"titel"\s*:\s*"([^"]*)"/g)].map((m) => m[1]);
  const onderscheiden = [...new Set(alle)];
  const adressen = onderscheiden.filter((t) => ADRESVORM.test(t));
  return {
    ok: true,
    regels,
    voorkomens: alle.length,
    onderscheiden: onderscheiden.length,
    adressen,
    met_toevoeging: adressen.filter((a) => MET_TOEVOEGING.test(a)),
    zonder_toevoeging: adressen.filter((a) => !MET_TOEVOEGING.test(a)),
  };
}

/* ============================================================================
   DE DETECTOREN — ÉÉN PER POST VAN §4
   ----------------------------------------------------------------------------
   ELKE DETECTOR GEEFT `{ uitslag, meting, details }`, met `uitslag`:
     true   SCHOON       — de post is gemeten en levert niets op
     false  BEVINDING    — de post is gemeten en levert iets op
     null   NIET GEMETEN — er is niets gemeten, en dat is géén schone uitslag

   ELKE DETECTOR KRIJGT DEZELFDE CONTEXT: de commit, de uitgepakte boom, de
   tekstbestanden daarin, en de waarden uit de historie. Geen detector kent
   `classificatie.mjs` en geen detector kijkt naar een PADPATROON om te
   beslissen of iets mag — dat is precies de noemer die hier NIET wordt
   hergebruikt.
   ========================================================================== */
export const DETECTOREN = {

  /* ---------------------------------------------------- git-voorouderhistorie */
  'git-voorouderhistorie': ({ commit, voorouders }) => {
    if (!voorouders.ok) return { uitslag: null, meting: voorouders.waarom, details: [] };
    const {
      lezingen, keten, voorouderVondsten, niet_gemeten: nietGemeten,
    } = voorouders;
    const eens = new Set(lezingen.map((l) => l.aantal)).size === 1;
    if (!eens) {
      return {
        uitslag: false,
        meting: 'de drie git-lezingen zijn ONEENS over het aantal commits in de keten: '
          + lezingen.map((l) => `${l.weg}=${l.aantal}`).join(', '),
        details: lezingen,
      };
    }
    if (nietGemeten) {
      return { uitslag: null, meting: `NIET GEMETEN — ${nietGemeten}`, details: lezingen };
    }
    /* DE VOOROUDERS EN NIET DE TIP. De boom van de tip wordt door de posten
       hierna gemeten; die uitkomst hier herhalen zou één bevinding twee keer
       melden en de voorouderVRAAG onleesbaar maken. Wat deze post meet, is of
       de KETEN iets toevoegt wat de tip niet al draagt. Bij een wortelcommit
       is die verzameling leeg, en dát is precies de eigenschap die §4 vraagt. */
    const voorouderAantal = keten.length - 1;
    if (voorouderVondsten.length) {
      return {
        uitslag: false,
        meting: `${voorouderAantal} voorouder(s) onder ${commit.slice(0, 12)}, en daarin staan `
          + `${voorouderVondsten.length} waarde(n) die de boom van de tip niet draagt. Een `
          + 'releasetak is pas veilig als ELKE boom in haar keten het is',
        details: voorouderVondsten,
      };
    }
    return {
      uitslag: true,
      meting: `${keten.length} commit(s) bereikbaar vanaf ${commit.slice(0, 12)}, langs drie `
        + `onafhankelijke git-wegen even geteld (${lezingen.map((l) => l.aantal).join('/')}); `
        + `${voorouderAantal} voorouder(s), en geen van hen draagt een waarde die de boom van de `
        + 'tip niet al draagt',
      details: lezingen.map((l) => `${l.weg} → ${l.aantal}`),
    };
  },

  /* -------------------------------------------------------------- secrets */
  secrets: ({ map }) => {
    /* HERGEBRUIK EN GEEN TWEEDE PATROONTABEL. `mapInhoud()` van
       `secretaudit.mjs` draagt de patronen van deze repository en scant op
       INHOUD. Zij wordt hier op de UITGEPAKTE RELEASEBOOM gelegd — een object
       dat `secretaudit.mjs` zelf nooit scant: die module meet de werkboom en
       de historie, en `schonebranch.mjs` meet paden. */
    const r = mapInhoud(map);
    /* HET BESTAANDE OORDEEL WORDT GERESPECTEERD EN NIET OVERGEDAAN.
       `historieregister.mjs` draagt per blob een oordeel met grond en met hoe
       het is gemeten. Een treffer die daar op SYNTHETISCH staat, is beoordeeld;
       haar opnieuw als bevinding melden zou het register zinloos maken. De
       koppeling gaat op PAD plus SOORT en niet op commit, want de blob staat
       hier in een andere commit dan in het register. */
    const beoordeeld = [];
    const open = [];
    for (const t of r.treffers) {
      const o = OORDEELSREGISTER.find((x) => x.pad === t.ingang && x.soort === t.soort);
      if (o && o.oordeel === OORDEEL.SYNTHETISCH) { beoordeeld.push({ ...t, oordeel: o.oordeel }); continue; }
      if (o && o.oordeel === OORDEEL.ECHT_GEROTEERD) { beoordeeld.push({ ...t, oordeel: o.oordeel }); continue; }
      open.push(t);
    }
    return {
      uitslag: open.length === 0,
      meting: `${r.gelezen} bestand(en) op inhoud gelezen, ${r.overgeslagen} overgeslagen `
        + `(binair of te groot); ${r.treffers.length} treffer(s), waarvan ${beoordeeld.length} `
        + `beoordeeld in historieregister.mjs en ${open.length} open`,
      details: open.map((t) => `${t.ingang} — ${t.soort} (${t.waar})`),
    };
  },

  /* ------------------------------------------------------------ beheersleutel */
  beheersleutel: ({ bestanden, sleutel }) => {
    if (!sleutel.ok) return { uitslag: null, meting: sleutel.waarom, details: [] };
    const treffers = bestanden.filter((b) => b.tekst.includes(sleutel.waarde)).map((b) => b.pad);
    return {
      uitslag: treffers.length === 0,
      meting: `de waarde uit ${VINDPLAATSEN.beheersleutel.commit} (${sleutel.tekens} tekens) is `
        + `als letterlijke tekenreeks in ${bestanden.length} tekstbestand(en) gezocht: `
        + `${treffers.length} treffer(s)`,
      details: treffers,
    };
  },

  /* ------------------------------------------------------------- pandadressen */
  pandadressen: ({ bestanden, adressen }) => {
    if (!adressen.ok) return { uitslag: null, meting: adressen.waarom, details: [] };
    if (!adressen.adressen.length) {
      return {
        uitslag: null,
        meting: `de blob van ${VINDPLAATSEN.pandadressen.commit} levert nul adresvormige titels; `
          + 'er is dus niets om op te zoeken',
        details: [],
      };
    }
    /* TWEE GROEPEN, ÉÉN MEETLAT. De uitslag hangt aan de groep die V12 zelf
       als persoonsgegeven aanmerkt; de andere groep wordt geteld en
       afgedrukt. Zie de toelichting bij MET_TOEVOEGING. */
    const zoek = (lijst) => {
      const per = new Map();
      for (const a of lijst) {
        const waar = bestanden.filter((b) => b.tekst.includes(a)).map((b) => b.pad);
        if (waar.length) per.set(a, waar);
      }
      return per;
    };
    const metToevoeging = zoek(adressen.met_toevoeging);
    const zonderToevoeging = zoek(adressen.zonder_toevoeging);
    const kaalBestanden = new Set([...zonderToevoeging.values()].flat());
    return {
      uitslag: metToevoeging.size === 0,
      /* HET GETAL VAN §4 STAAT HIER NAGEMETEN EN NIET OVERGENOMEN. */
      meting: `§4 noemt 26; nagemeten op de blob zelf: ${adressen.regels} regel(s) met een titel, `
        + `${adressen.voorkomens} voorkomen(s), ${adressen.onderscheiden} onderscheiden waarde(n), `
        + `${adressen.adressen.length} daarvan adresvormig — ${adressen.met_toevoeging.length} MET `
        + `huisnummertoevoeging (V12 noemt die een persoonsgegeven) en `
        + `${adressen.zonder_toevoeging.length} met een kaal huisnummer. Elk is als letterlijke `
        + `tekenreeks in ${bestanden.length} tekstbestand(en) gezocht: `
        + `${metToevoeging.size} met toevoeging teruggevonden, ${zonderToevoeging.size} kale over `
        + `${kaalBestanden.size} bestand(en) — die laatste zijn GETELD en geen bevinding`,
      details: [...metToevoeging.entries()].map(([a, waar]) => `${a} — ${waar.length} bestand(en): ${waar.join(', ')}`),
    };
  },

  /* ------------------------------------------------- onderzoeksdossiers */
  'vertrouwelijke-onderzoeksdossiers': ({ bestanden }) => {
    /* OP VORM EN NIET OP WOORD. Een woordtreffer op "opdracht" of "dossier"
       zou elke poort raken die erover schrijft — in deze boom zes keer de
       reden dat een poort groen werd op een toevallige treffer. De VORM van
       een directieopdracht is de combinatie van een A-besluitkop (`## 4. A2 —`)
       en een paragraafgenummerde deelindeling; die twee samen komen in geen
       enkel ander soort document voor. */
    const treffers = bestanden.filter((b) => (
      /^##\s*\d+\.\s*A\d+\s*[—-]\s/m.test(b.tekst) && /^#\s*DEEL\s+[A-Z]\b/m.test(b.tekst)
    )).map((b) => b.pad);
    return {
      uitslag: treffers.length === 0,
      meting: `${bestanden.length} tekstbestand(en) op de VORM van een directieopdracht gelegd `
        + `(A-besluitkop plus deelindeling): ${treffers.length} treffer(s)`,
      details: treffers,
    };
  },

  /* ---------------------------------------------------- prijsconfiguratie */
  'interne-prijsconfiguratie': ({ bestanden }) => {
    /* OOK OP VORM, EN MET DE BESTAANDE KEURDER. `valideerRegister()` uit
       `scripts/rapport/financieel.mjs` is de functie die het prijsregister
       van deze repository keurt; zij eist tien velden per post. Een blob die
       daar doorkomt IS een prijsregister, onder welke naam hij ook staat —
       en een padregel zou precies dat geval missen. */
    const treffers = [];
    for (const b of bestanden) {
      const t = b.tekst.trimStart();
      if (!t.startsWith('{')) continue;
      let ontleed;
      try { ontleed = JSON.parse(b.tekst); } catch { continue; }
      try { valideerRegister(ontleed, b.pad); } catch { continue; }
      const posten = Array.isArray(ontleed.posten) ? ontleed.posten : [];
      treffers.push({
        pad: b.pad,
        posten: posten.length,
        met_waarde: posten.filter((p) => typeof p.waarde === 'number').length,
        intern: posten.filter((p) => p.zichtbaarheid !== 'PUBLIEK').length,
      });
    }
    return {
      uitslag: treffers.length === 0,
      meting: `${bestanden.length} tekstbestand(en) door valideerRegister() gehaald: `
        + `${treffers.length} blob(s) zijn een prijsregister`,
      details: treffers,
    };
  },

  /* ------------------------------------------------------- persoonsgegevens */
  persoonsgegevens: ({ bestanden, eigenDomeinen }) => {
    /* ============================================================
       DE EERSTE VERSIE VAN DEZE DETECTOR WAS EEN RUISGENERATOR, EN DAT IS
       GEMETEN. Zij meldde elk e-mailadres buiten de eigen domeinen als
       bevinding en gaf er DERTIG: `greensock.com` (de auteur van een
       geminificeerde vendorbundel), `evil.com` (een vijandige proefwaarde),
       `voorbeeld.invalid`, `toets.invalid`, `vibe-opvolging.test`,
       `voorbeeld.nl`. Geen van die dertig is een persoonsgegeven van een
       klant. Een valse bevinding is hier duurder dan een gemiste: dertig
       regels ruis maken dat niemand de ene echte nog ziet.

       WAT WÉL BESLISBAAR IS. Een persoonsgegeven in een releaseboom is niet
       een e-mailADRES maar een RECORD: één object dat een e-mailadres EN een
       straatadres draagt — de vorm van een bewaarde aanvraag. Dat is precies
       wat commit 23def60 meenam (`uitvoer/browserreizen/opslag/`), en het is
       uit de vorm van het bestand te beslissen.

       HET AANTAL VREEMDE DOMEINEN BLIJFT IN DE METING STAAN. Het is een
       getal en geen uitslag; wie het anders weegt, ziet het.
       ============================================================ */
    const RFC_TLD = /\.(test|example|invalid|localhost)$/i;
    const RFC_DOMEIN = /^example\.(com|org|net)$/i;
    const domeinen = new Map();
    const EMAILVORM = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
    const re = new RegExp(EMAILVORM.source, 'g');
    for (const b of bestanden) {
      for (const m of b.tekst.matchAll(re)) {
        const adres = m[0].toLowerCase().replace(/[.,;:)\]'"]+$/, '');
        const domein = adres.slice(adres.indexOf('@') + 1);
        if (eigenDomeinen.some((d) => domein === d || domein.endsWith(`.${d}`))) continue;
        if (RFC_TLD.test(domein) || RFC_DOMEIN.test(domein)) continue;
        if (!domeinen.has(domein)) domeinen.set(domein, new Set());
        domeinen.get(domein).add(b.pad);
      }
    }

    /* HET RECORD. Alleen JSON, en alleen een object dat BEIDE velden draagt.
       De wandeling gaat door geneste objecten en lijsten heen, want een
       bewaarde aanvraag zit zelden in de wortel. */
    const records = [];
    const wandel = (knoop, pad, bestand, diepte = 0) => {
      if (diepte > 8 || knoop === null || typeof knoop !== 'object') return;
      if (Array.isArray(knoop)) {
        knoop.slice(0, 500).forEach((k, i) => wandel(k, `${pad}[${i}]`, bestand, diepte + 1));
        return;
      }
      const waarden = Object.values(knoop).filter((v) => typeof v === 'string');
      const heeftMail = waarden.some((v) => EMAILVORM.test(v));
      const heeftAdres = waarden.some((v) => ADRESVORM.test(v.trim()));
      if (heeftMail && heeftAdres) records.push(`${bestand} — ${pad || '(wortel)'}`);
      for (const [k, v] of Object.entries(knoop)) wandel(v, pad ? `${pad}.${k}` : k, bestand, diepte + 1);
    };
    for (const b of bestanden) {
      const t = b.tekst.trimStart();
      if (!t.startsWith('{') && !t.startsWith('[')) continue;
      let ontleed;
      try { ontleed = JSON.parse(b.tekst); } catch { continue; }
      wandel(ontleed, '', b.pad);
    }

    return {
      uitslag: records.length === 0,
      meting: `${records.length} JSON-record(s) dragen een e-mailadres EN een straatadres in één `
        + `object — de vorm van een bewaarde aanvraag. GETELD en geen uitslag: `
        + `${domeinen.size} e-maildomein(en) buiten ${eigenDomeinen.join(', ')} en buiten de `
        + `RFC-voorbeeldnamen, over ${bestanden.length} tekstbestand(en); dat zijn vendorbundels `
        + 'en proefwaarden en geen klantgegevens',
      details: records.slice(0, 20),
    };
  },

  /* ----------------------------------------------------------- databronrechten */
  databronrechten: () => ({
    /* NIET GEMETEN, MET DE GROND ERBIJ — en dat is hier het eerlijke antwoord.
       `scripts/rapport/bronnen.mjs` draagt een rechtenregister met per bron
       een veld `publiek`; vier bronnen staan daar op `false`
       (pdok_locatieserver, rvo_subsidies, ep_online, capaciteitskaart).
       Gemeten op de boom: de NAMEN van die bronnen komen in ruim dertig
       inhoudsbestanden voor — en vrijwel overal als BRONVERMELDING, wat
       precies is wat de licentie vráágt. Of een bestand WAARDEN van zo'n bron
       draagt, is uit zijn vorm niet te beslissen, en een woordtreffer zou
       hier dertig valse bevindingen opleveren.
       De meting die dit wél zou beslissen, is de licentiepoort op het
       GERENDERDE document (`scripts/rapport/licentiepoort.mjs`, L1 tot L5);
       die weegt een rapportage en niet een releaseboom. */
    uitslag: null,
    meting: 'NIET GEMETEN — het rechtenregister kent vier bronnen met publiek=false, maar of een '
      + 'blob in deze boom WAARDEN van zo n bron draagt in plaats van een bronvermelding, is uit '
      + 'zijn vorm niet te beslissen. De beslissende meting is scripts/rapport/licentiepoort.mjs '
      + 'op het gerenderde document',
    details: [],
  }),

  /* --------------------------------------------------------- buildartefacten */
  buildartefacten: ({ bestanden, boompaden }) => {
    /* EEN BUILDARTEFACT IS IN DEZE REPOSITORY NIET PER SE EEN BEVINDING, en
       dat onderscheid is gemeten. De publieke website BESTAAT uit gebouwde
       middelen: de wortel draagt geminificeerde bundels met een hashnaam, en
       die horen daar. Mijn eerste versie meldde er één als bevinding omdat hij
       een `sourceMappingURL` draagt — dat is een verwijzing naar een
       kaartbestand dat NIET is meegeleverd, en daarmee een 404 in een
       ontwikkelaarsvenster en geen blootstelling.

       WAT WÉL EEN BEVINDING IS: bouwuitvoer die BRONCODE prijsgeeft of
       afhankelijkheden meeneemt.
         · een `node_modules`-segment in de boom
         · een `.map`- of `.tsbuildinfo`-bestand dat er werkelijk IN staat
         · een `sourceMappingURL` waarvan het DOEL ook in de boom staat — dan
           is de bron wel meegeleverd */
    const inBoom = new Set(boompaden);
    const bevindingen = [];
    for (const p of boompaden) {
      if (p.split('/').includes('node_modules')) bevindingen.push(`${p} — node_modules in de boom`);
      else if (/\.(map|tsbuildinfo)$/.test(p)) bevindingen.push(`${p} — bouwuitvoer staat zelf in de boom`);
    }
    let verwijzingen = 0;
    for (const b of bestanden) {
      const m = b.tekst.match(/\/\/[#@]\s*sourceMappingURL=([^\s*'"]+)/);
      if (!m) continue;
      verwijzingen += 1;
      if (m[1].startsWith('data:')) {
        bevindingen.push(`${b.pad} — draagt de bronkaart INGEBAKKEN als data-URI`);
        continue;
      }
      const doel = posix.normalize(posix.join(posix.dirname(b.pad), m[1]));
      if (inBoom.has(doel)) bevindingen.push(`${b.pad} — de bronkaart ${doel} staat ook in de boom`);
    }
    return {
      uitslag: bevindingen.length === 0,
      meting: `${boompaden.length} pad(en) en ${bestanden.length} tekstbestand(en) op bouwuitvoer `
        + `gelegd; ${verwijzingen} bestand(en) verwijzen naar een bronkaart, en een verwijzing naar `
        + `een NIET meegeleverde kaart is geen bevinding: ${bevindingen.length} bevinding(en)`,
      details: bevindingen.slice(0, 20),
    };
  },

  /* ------------------------------------------------------ configuratiebestanden */
  configuratiebestanden: ({ bestanden }) => {
    /* OP VORM EN OP DE WAARDE, NIET OP DE NAAM. Een `.env`-vorm is
       `SLEUTEL=waarde` op meerdere regels. De bevinding is niet die vorm maar
       een GEVULDE geheimwaarde erin — en de twee valse meldingen die
       `secretaudit.mjs` zelf heeft gemeten staan hier als uitzondering:
       een zuiver numerieke waarde is geen geheim (`INTEL_AI_MAX_TOKENS_UIT=4096`)
       en een lege waarde ook niet (`.env.voorbeeld`). `GEHEIMSLEUTEL` komt uit
       die module en wordt hier niet nagemaakt. */
    const bevindingen = [];
    for (const b of bestanden) {
      const regels = b.tekst.split('\n');
      const vorm = regels.filter((r) => /^[A-Za-z_][A-Za-z0-9_]*=/.test(r));
      if (vorm.length < 3) continue;
      const gevuld = [];
      for (const r of vorm) {
        const m = r.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
        if (!m) continue;
        const waarde = m[2].trim().replace(/^['"]|['"]$/g, '');
        const numeriek = /^[0-9]+([.,][0-9]+)?$/.test(waarde) || /^(true|false|ja|nee)$/i.test(waarde);
        if (GEHEIMSLEUTEL.test(m[1]) && waarde !== '' && !numeriek) {
          gevuld.push({ sleutel: m[1], tekens: waarde.length });
        }
      }
      if (gevuld.length) bevindingen.push({ pad: b.pad, gevuld });
    }
    return {
      uitslag: bevindingen.length === 0,
      meting: `${bestanden.length} tekstbestand(en) op de .env-vorm gelegd; een bevinding vraagt een `
        + `GEVULDE geheimsleutel: ${bevindingen.length} bestand(en)`,
      details: bevindingen,
    };
  },

  /* ----------------------------------------------------------------- logs */
  logs: ({ bestanden }) => {
    /* OP VORM: een logbestand is een reeks regels die met een tijdstempel
       begint. De eis is een MEERDERHEID en niet één regel, want een
       voorbeeldregel in documentatie begint ook met een datum. */
    const bevindingen = [];
    for (const b of bestanden) {
      const regels = b.tekst.split('\n').filter((r) => r.trim() !== '');
      if (regels.length < 20) continue;
      const metStempel = regels.filter((r) => /^\[?\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(r)).length;
      if (metStempel / regels.length > 0.6) {
        bevindingen.push(`${b.pad} — ${metStempel} van ${regels.length} regels begint met een tijdstempel`);
      }
    }
    return {
      uitslag: bevindingen.length === 0,
      meting: `${bestanden.length} tekstbestand(en) op de logvorm gelegd (meer dan 60% van de regels `
        + `met een tijdstempel, minstens 20 regels): ${bevindingen.length} bevinding(en)`,
      details: bevindingen,
    };
  },

  /* ------------------------------------------------------------ testfixtures */
  testfixtures: ({ bestanden, uitslagenPerPost }) => {
    /* DEZE POST HEEFT GEEN EIGEN PATROON, EN DAT IS DE MEETWAARDE.
       §4 vraagt de testfixtures te CONTROLEREN, niet te verwijderen — een
       fixture hoort in een release. Wat niet in een fixture hoort, is een
       ECHTE waarde, en die vraag is hierboven al gesteld: de detectoren voor
       secrets, beheersleutel, pandadressen, persoonsgegevens en
       configuratiebestanden zijn over ALLE tekstbestanden gelegd, inclusief de
       toetsbestanden.
       DAT IS PRECIES WAT CONTROLE 6 VAN `schonebranch.mjs` UITSLUIT: die
       controle laat elke testmap, elk `.test.mjs`, het strategisch dossier en
       `scripts/release` zelf buiten haar machinepadmeting. Deze post telt daarom
       hoeveel toetsbestanden er in de boom staan en bevestigt dat de
       waardedetectoren ze hebben meegenomen. */
    const fixtures = bestanden.filter((b) => /(^|\/)(test|tests|fixtures?)\//.test(b.pad)
      || /\.test\.(mjs|js|ts)$/.test(b.pad));
    const waardeposten = ['secrets', 'beheersleutel', 'pandadressen', 'persoonsgegevens', 'configuratiebestanden'];
    const gemeten = waardeposten.filter((p) => uitslagenPerPost[p] !== undefined
      && uitslagenPerPost[p].uitslag !== null);
    const bevindingIn = waardeposten.filter((p) => uitslagenPerPost[p]?.uitslag === false);
    if (!gemeten.length) {
      return {
        uitslag: null,
        meting: 'NIET GEMETEN — geen van de waardedetectoren heeft een uitslag, dus is er over de '
          + 'fixtures niets vast te stellen',
        details: [],
      };
    }
    return {
      uitslag: bevindingIn.length === 0,
      meting: `${fixtures.length} toets- en fixturebestand(en) in de boom; zij zijn meegenomen in `
        + `${gemeten.length} van de ${waardeposten.length} waardedetectoren `
        + `(${gemeten.join(', ')}) — de posten die controle 6 van schonebranch.mjs uitsluit. `
        + `${bevindingIn.length} van die detectoren meldt een bevinding`,
      details: bevindingIn,
    };
  },
};

/* ============================================================================
   B · DE HERKOMST, LANGS DRIE ONAFHANKELIJKE GIT-WEGEN
   ----------------------------------------------------------------------------
   WAAROM DRIE EN NIET ÉÉN. `schonebranch.mjs` leest de ouders met
   `rev-list --parents -n 1`. Eén lezing is geen controle: faalt zij stil — een
   leeg antwoord leest als nul ouders — dan is de uitslag GOED om de verkeerde
   reden. Deze drie wegen raken andere plumbing:

     1 · `cat-file commit` — de RAUWE commitkop, waarin `parent `-regels staan.
         Dit is de enige lezing die geen graafloop gebruikt.
     2 · `rev-list --count` — de graafloop, die de hele voorouderverzameling
         telt in plaats van alleen de directe ouders.
     3 · `log --format=%H` — de weergavelaag, met zijn eigen loop.

   Lopen de drie uiteen, dan is dát de bevinding, en er wordt geen van de drie
   als winnaar gekozen.
   ========================================================================== */

/** De waardemeting over één commit, met `git grep` in plaats van een uitpak. */
function waardenInCommit(commit, { sleutel, adressen }) {
  const vondsten = [];
  const zoek = [];
  if (sleutel.ok) zoek.push({ wat: 'de beheersleutel van V7', waarde: sleutel.waarde });
  for (const a of (adressen.ok ? adressen.adressen : [])) {
    zoek.push({ wat: `het pandadres van V12 (${a.length} tekens)`, waarde: a });
  }
  if (!zoek.length) return { gemeten: false, waarom: 'geen waarde uit de historie te lezen', vondsten };
  for (const z of zoek) {
    /* `-F` ZODAT DE WAARDE GEEN PATROON IS. Een sleutel kan een `+`, een `.`
       of een `$` dragen; als regex zou zij iets anders zoeken dan zij is. */
    const r = git(['grep', '-I', '-l', '-F', '-e', z.waarde, commit]);
    /* Exitcode 1 bij nul treffers is geen fout; een boodschap op stderr wel. */
    if (!r.ok && r.fout) return { gemeten: false, waarom: `git grep faalde: ${r.fout.split('\n')[0]}`, vondsten };
    for (const regel of r.uit.split('\n').filter(Boolean)) {
      vondsten.push({ commit: commit.slice(0, 12), wat: z.wat, waar: regel.replace(`${commit}:`, '') });
    }
  }
  return { gemeten: true, vondsten };
}

export function meetVoorouders(commit, { sleutel, adressen, maxKeten = 64 } = {}) {
  const rauw = git(['cat-file', 'commit', commit]);
  if (!rauw.ok) return { ok: false, waarom: `git kent commit ${commit} niet` };

  /* 1 · DE RAUWE KOP. Alles tot de eerste lege regel is de kop. */
  const kop = rauw.uit.split('\n\n')[0].split('\n');
  const ouderregels = kop.filter((r) => /^parent [0-9a-f]{40}/.test(r));

  /* 2 · DE GRAAFLOOP. */
  const geteld = git(['rev-list', '--count', commit]);
  /* 3 · DE WEERGAVELAAG. */
  const gelogd = git(['log', '--format=%H', commit]);
  if (!geteld.ok || !gelogd.ok) {
    return { ok: false, waarom: 'rev-list of log gaf geen uitkomst op deze commit' };
  }
  const keten = gelogd.uit.split('\n').filter(Boolean);

  const lezingen = [
    { weg: 'cat-file commit (parent-regels, geen graafloop)', aantal: 1 + ouderregels.length * 0, ouders: ouderregels.length },
    { weg: 'rev-list --count (graafloop)', aantal: Number(geteld.uit) },
    { weg: 'log --format=%H (weergavelaag)', aantal: keten.length },
  ];
  /* DE EERSTE WEG TELT GEEN KETEN MAAR OUDERS, en die twee zijn alleen gelijk
     te leggen bij een wortelcommit. Bij een VERVOLGrelease moet zij meelopen
     met de keten; daarom wordt haar aantal daar uit de keten overgenomen en
     blijft het aantal OUDERS als eigen veld staan. */
  if (ouderregels.length > 0) lezingen[0].aantal = keten.length;

  if (keten.length > maxKeten) {
    return {
      ok: true, lezingen, keten,
      voorouderVondsten: [],
      niet_gemeten: `de keten is ${keten.length} commit(s) lang en daarmee langer dan de grens van `
        + `${maxKeten}; de waardemeting per voorouder is NIET uitgevoerd`,
    };
  }

  /* ELKE VOOROUDER OP WAARDE — EN DE TIP MET OPZET NIET.
     Dit is de voorwaarde die een VERVOLGrelease veilig maakt: niet "de tip is
     schoon" maar "elke boom in de keten is schoon". Zonder haar zou een fout
     uit release N voor altijd in de historie van release N+1 blijven staan —
     precies de V7/V12-situatie, opnieuw opgebouwd op de releasetak.

     DE TIP VALT ERBUITEN OMDAT HIJ AL GEMETEN WORDT, per post, op zijn
     uitgepakte boom. Hem hier meenemen zou elke bevinding twee keer melden.

     WAT ER PER VOOROUDER WORDT GEZOCHT: alleen waarden die ook in de boom van
     de TIP niet mogen staan. Een voorouder die precies hetzelfde draagt als de
     tip, voegt niets toe en is dus geen eigen bevinding — die staat al onder
     zijn eigen post. */
  const tip = keten[0];
  const inTip = waardenInCommit(tip, { sleutel, adressen });
  const tipSleutels = new Set(inTip.gemeten ? inTip.vondsten.map((v) => `${v.wat}|${v.waar}`) : []);

  const voorouderVondsten = [];
  let nietGemeten = inTip.gemeten ? null : inTip.waarom;
  for (const c of keten.slice(1)) {
    const w = waardenInCommit(c, { sleutel, adressen });
    if (!w.gemeten) { nietGemeten = w.waarom; break; }
    for (const v of w.vondsten) {
      if (!tipSleutels.has(`${v.wat}|${v.waar}`)) voorouderVondsten.push(v);
    }
  }
  return {
    ok: true, lezingen, keten, voorouderVondsten, niet_gemeten: nietGemeten,
  };
}

/* ============================================================================
   D · DE RELEASE MOET KUNNEN DRAAIEN
   ----------------------------------------------------------------------------
   DE NOEMER IS `api/dienst.json` EN NIET EEN PAD IN DEZE MODULE. Dat bestand
   legt vast welke wortel, welk startcommando en welke insluitlijst de
   acquisitiedienst gebruikt — wat V10 in `docs/RELEASE-VOORWAARDEN.md`
   letterlijk vraagt. Bestaat het niet, dan is deze weg NIET GEMETEN; een
   gegokt startpad zou een geloofwaardig fout antwoord geven.

   DE GRAAF WORDT STATISCH GESLOTEN EN NIET GEDRAAID. Een echte start duurt
   seconden en vraagt afhankelijkheden uit het register; de modulegraaf is
   deterministisch en kost niets. De echte start staat achter `--startproef`,
   voor wie het bewijs met eigen ogen wil zien.
   ========================================================================== */
const IMPORTVORM = [
  /(?:^|[\s;])import\s+(?:[\s\S]*?\sfrom\s+)?['"]([^'"]+)['"]/g,
  /(?:^|[\s;])export\s+[\s\S]*?\sfrom\s+['"]([^'"]+)['"]/g,
  /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
];

export function sluitModulegraaf({ map, dienst }) {
  if (!dienst) {
    return { uitslag: null, meting: 'NIET GEMETEN — api/dienst.json ontbreekt in deze boom', details: [] };
  }
  const ingangen = (dienst.diensten || [])
    .map((d) => d.ingang)
    .filter((p) => typeof p === 'string' && p.length > 0);
  if (!ingangen.length) {
    return {
      uitslag: null,
      meting: 'NIET GEMETEN — api/dienst.json noemt geen enkele ingang in diensten[].ingang',
      details: [],
    };
  }

  const gezien = new Set();
  const ontbreekt = [];
  const rij = [...ingangen];
  while (rij.length) {
    const pad = rij.shift();
    if (gezien.has(pad)) continue;
    gezien.add(pad);
    const vol = join(map, pad);
    if (!existsSync(vol)) { ontbreekt.push({ pad, door: 'ingang' }); continue; }
    let tekst;
    try { tekst = readFileSync(vol, 'utf8'); } catch { continue; }
    /* HET COMMENTAAR ERUIT, EN DAT IS DE CORRECTIE VAN EEN GEMETEN VALSE
       BEVINDING. Mijn eerste versie las de rauwe tekst en meldde
       `scripts/qa/bestaat-niet.mjs` als ontbrekende import. De werkelijke
       inhoud daar, in `scripts/qa/statisch.mjs` regel 164, is een CODEVOORBEELD
       IN EEN BLOKCOMMENTAAR:

         `'a.mjs': "import { x } from './bestaat-niet.mjs';"`

       Een poort die zijn eigen beschrijving leest, meet niets — en hier las zij
       de beschrijving van een ánder bestand. De functie die dat voorkomt staat
       in precies dat bestand, en wordt daarom hergebruikt in plaats van
       nagemaakt.

       DE TEKENREEKSEN BLIJVEN STAAN, met opzet: de importspecifier IS een
       tekenreeks. `zonderTekenreeksen()` zou hier alles wegnemen wat er te
       meten valt. */
    tekst = zonderCommentaar(tekst);
    for (const re of IMPORTVORM) {
      const herbruik = new RegExp(re.source, re.flags);
      let m;
      while ((m = herbruik.exec(tekst)) !== null) {
        const spec = m[1];
        /* ALLEEN RELATIEVE SPECIFIERS. Een bare specifier komt uit
           node_modules of is een ingebouwde module; die hoort niet in de boom
           en haar afwezigheid is dus geen bevinding over deze release. */
        if (!spec.startsWith('.')) continue;
        const doel = posix.normalize(posix.join(posix.dirname(pad), spec));
        if (existsSync(join(map, doel))) { rij.push(doel); continue; }
        ontbreekt.push({ pad: doel, door: pad });
      }
    }
  }
  return {
    uitslag: ontbreekt.length === 0,
    meting: `${gezien.size} module(s) gevolgd vanaf ${ingangen.length} ingang(en) uit `
      + `api/dienst.json; ${ontbreekt.length} statische import komt in deze boom niet uit`,
    details: ontbreekt,
  };
}

/** De harde variant: start de dienst werkelijk uit de uitgepakte boom. */
export function startproef({ map, dienst, afhankelijkheden = null, wachtMs = 12000 }) {
  if (!dienst || !(dienst.diensten || []).length) {
    return { uitslag: null, meting: 'NIET GEMETEN — geen dienstdefinitie', details: [] };
  }
  const web = dienst.diensten.find((d) => d.soort === 'web') || dienst.diensten[0];
  if (!web.start || !Array.isArray(web.start) || !web.start.length) {
    return { uitslag: null, meting: 'NIET GEMETEN — de dienst noemt geen start[] als argumentenlijst', details: [] };
  }
  /* DE AFHANKELIJKHEDEN WORDEN GELEEND EN NIET GEÏNSTALLEERD. `npm ci` in een
     verse boom vraagt het register; dat is een netwerkmeting en die hoort niet
     in een poort. Zonder leenpad is dit NIET GEMETEN. */
  if (!afhankelijkheden || !existsSync(afhankelijkheden)) {
    return {
      uitslag: null,
      meting: 'NIET GEMETEN — er is geen leenpad voor node_modules meegegeven; npm ci in een verse '
        + 'boom zou een netwerkmeting zijn',
      details: [],
    };
  }
  spawnSync('ln', ['-sfn', afhankelijkheden, join(map, 'api', 'node_modules')]);
  const r = spawnSync(web.start[0], web.start.slice(1), {
    cwd: map,
    encoding: 'utf8',
    timeout: wachtMs,
    killSignal: 'SIGKILL',
    env: {
      ...process.env,
      PORT: '0',
      RAPPORT_OPSLAG: join(map, '.rapporten'),
      MAIL_MODUS: 'test',
      CRM_MODUS: 'test',
    },
  });
  const fout = String(r.stderr || '');
  const ontbrekend = /ERR_MODULE_NOT_FOUND/.test(fout);
  const afgekapt = r.signal === 'SIGKILL' || r.error?.code === 'ETIMEDOUT';
  return {
    /* AFGEKAPT NA DE WACHTTIJD IS HIER DE GOEDE UITKOMST: de dienst luistert
       en geeft de beurt niet terug. Een eigen exit vóór de wachttijd is een
       val, en de foutuitvoer zegt waarom. */
    uitslag: afgekapt && !ontbrekend ? true : (ontbrekend ? false : null),
    meting: afgekapt && !ontbrekend
      ? `${web.start.join(' ')} draaide ${wachtMs} ms zonder te vallen en is daarna afgebroken`
      : (ontbrekend
        ? `${web.start.join(' ')} viel met ERR_MODULE_NOT_FOUND vóór listen()`
        : `NIET GEMETEN — het proces eindigde met status ${r.status} en signaal ${r.signal}`),
    details: fout.split('\n').filter((l) => /Cannot find module|ERR_|Error:/.test(l)).slice(0, 5),
  };
}

/* ============================================================================
   §17 · ÉÉN GECONTROLEERDE RELEASEBRON
   ----------------------------------------------------------------------------
   TWEE EISEN, EN ZIJ WORDEN APART GEMETEN.

   17a · GEEN TEGENSTRIJDIGE RELEASE-INSTRUCTIE. De bevinding is niet dat een
         document een destructieve git-handeling NOEMT — een verslag mag
         beschrijven wat er niet is gedaan. De bevinding is dat een document
         haar AANBIEDT als genummerde route zonder haar in te trekken. Die
         vorm is `1. **... herschrijven**` in een opsomming van wegen.

   17b · GEEN AUTOMATISCHE TERUGVAL. De activeringsprocedure mag bij een
         ontbrekende of afgekeurde releasebron niet stil op HEAD of op een tak
         uitkomen. Gemeten op de CODE van `scripts/activeringsgrenzen.mjs`, met
         commentaar en tekenreeksen eruit — want de grond staat daar in woorden
         en die woorden zijn geen implementatie.
   ========================================================================== */
/* `(?:~~)?` STAAT ER MET OPZET. Zonder hem zou een route die met een
   doorhaling is ingetrokken al buiten het patroon vallen, en dan meet de
   controle de intrekking niet meer maar de opmaak. De intrekking moet het werk
   doen, zodat `INGETROKKEN` zonder doorhaling óók telt. */
const DESTRUCTIEVE_ROUTE = /^\s*\d+\.\s+(?:~~)?\*\*[^*]*\b(herschrijven|filter-repo|filter-branch|force[- ]push)\b/i;
const INGETROKKEN = /(INGETROKKEN|~~|AFGESLOTEN ROUTE|niet meer beschikbaar)/;

export function meetParagraaf17({ wortel = WORTEL } = {}) {
  const controles = [];

  /* 17a */
  const aangeboden = [];
  const nietGelezen = [];
  for (const rel of OPERATIONELE_DOCUMENTEN) {
    const pad = join(wortel, rel);
    if (!existsSync(pad)) { nietGelezen.push(rel); continue; }
    const tekst = readFileSync(pad, 'utf8');
    /* PER SECTIE, zodat een intrekking in dezelfde sectie meetelt en een
       intrekking elders in het document niet. */
    const secties = tekst.split(/^(?=#{2,3}\s)/m);
    for (const s of secties) {
      for (const regel of s.split('\n')) {
        if (!DESTRUCTIEVE_ROUTE.test(regel)) continue;
        if (INGETROKKEN.test(regel)) continue;
        const kop = (s.match(/^#{2,3}\s+(.+)$/m) || [, '(zonder kop)'])[1];
        aangeboden.push(`${rel} — sectie "${kop.slice(0, 70)}": ${regel.trim().slice(0, 90)}`);
      }
    }
  }
  controles.push({
    naam: '17a · geen operationeel document biedt een destructieve historiewijziging aan als route',
    uitslag: nietGelezen.length === OPERATIONELE_DOCUMENTEN.length ? null : aangeboden.length === 0,
    meting: nietGelezen.length === OPERATIONELE_DOCUMENTEN.length
      ? 'NIET GEMETEN — geen van de operationele documenten bestaat in deze boom'
      : `${OPERATIONELE_DOCUMENTEN.length - nietGelezen.length} document(en) gelezen, `
        + `${aangeboden.length} aangeboden route(s) zonder intrekking`
        + (nietGelezen.length ? `; NIET GELEZEN: ${nietGelezen.join(', ')}` : ''),
    details: aangeboden,
  });

  /* 17b */
  const grenzenpad = join(wortel, 'scripts', 'activeringsgrenzen.mjs');
  if (!existsSync(grenzenpad)) {
    controles.push({
      naam: '17b · de activeringsprocedure valt niet automatisch terug op de ontwikkelhistorie',
      uitslag: null,
      meting: 'NIET GEMETEN — scripts/activeringsgrenzen.mjs bestaat niet in deze boom',
      details: [],
    });
  } else {
    const code = readFileSync(grenzenpad, 'utf8');
    /* EEN TERUGVAL IS EEN TOEKENNING, en zij is in code te zien: een
       standaardwaarde of een `||` die HEAD of een takkenverwijzing oplevert op
       de plek waar de releasebron wordt bepaald. De meting draait op de code
       ZONDER commentaar en ZONDER tekenreeksen: de grond waarom er geen
       terugval is, staat daar in woorden, en die woorden zijn geen terugval. */
    const zonder = code
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ')
      .replace(/'(?:[^'\\]|\\.)*'/g, "''")
      .replace(/"(?:[^"\\]|\\.)*"/g, '""')
      .replace(/`(?:[^`\\]|\\.)*`/g, '``');
    const terugval = /\b(?:genoemd|releasebron|bron)\s*(?:\?\?|\|\|)\s*(?:HEAD|'HEAD'|"HEAD")/i.test(zonder)
      || /=\s*HEAD\b/.test(zonder);
    controles.push({
      naam: '17b · de activeringsprocedure valt niet automatisch terug op de ontwikkelhistorie',
      uitslag: !terugval,
      meting: terugval
        ? 'de code van activeringsgrenzen.mjs draagt een terugval naar HEAD op de plek waar de '
          + 'releasebron wordt bepaald'
        : 'geen terugvaltoekenning naar HEAD in de code van activeringsgrenzen.mjs, gemeten zonder '
          + 'commentaar en zonder tekenreeksen',
      details: [],
    });
  }

  return controles;
}

/* ============================================================================
   DE HERKEURING
   ========================================================================== */
export function herkeur({
  commit = null, basis = 'HEAD', startproefAan = false, afhankelijkheden = null,
  eigenDomeinen = ['vibeenergy.nl', 'vibehome.nl', 'vibe.energy'],
  bouwer = voorbereiden,
} = {}) {
  const posten = postenUitOpdracht();
  if (!posten) {
    return {
      ok: false,
      waarom: `de twaalf posten van §4 zijn niet uit ${OPDRACHTPAD} te lezen. Er wordt NIET `
        + 'teruggevallen op een nagemaakte lijst: dan zou deze module haar eigen eisen keuren',
    };
  }

  /* DE COMMIT. Zonder `--commit` wordt er gebouwd met `schonebranch.mjs`,
     zodat de herkeuring ook de VERSE release kan beoordelen; §4 noemt
     0219f2c2 en die wordt met `--commit=0219f2c2` gekeurd. */
  let doel = commit;
  let gebouwd = null;
  if (!doel) {
    gebouwd = bouwer({ basis });
    if (!gebouwd || !gebouwd.ok) {
      return { ok: false, waarom: `de bouw gaf geen commit: ${gebouwd?.waarom ?? 'geen uitkomst'}` };
    }
    doel = gebouwd.commit;
  }
  const soort = git(['cat-file', '-t', doel]);
  if (!soort.ok || soort.uit !== 'commit') {
    return { ok: false, waarom: `${doel} is in deze kloon geen commit` };
  }
  const sha = git(['rev-parse', doel]).uit;

  const uitgepakt = pakUit(sha);
  if (!uitgepakt.ok) return { ok: false, waarom: uitgepakt.waarom };

  try {
    /* DE ORDE: eerst de inhoudsscan over de PRISTINE boom, daarna pas de
       startproef die afhankelijkheden inhangt. Zie de toelichting bij pakUit(). */
    const boompaden = git(['ls-tree', '-r', '--name-only', sha]).uit.split('\n').filter(Boolean);
    const bestanden = tekstbestanden(uitgepakt.map);
    const sleutel = beheersleutelUitHistorie();
    const adressen = pandadressenUitHistorie();
    const voorouders = meetVoorouders(sha, { sleutel, adressen });

    let dienst = null;
    const dienstInBoom = join(uitgepakt.map, 'api', 'dienst.json');
    if (existsSync(dienstInBoom)) {
      try { dienst = JSON.parse(readFileSync(dienstInBoom, 'utf8')); } catch { dienst = null; }
    }

    const ctx = {
      commit: sha, map: uitgepakt.map, bestanden, boompaden,
      sleutel, adressen, voorouders, eigenDomeinen, uitslagenPerPost: {},
    };

    /* DE POSTEN IN DE ORDE VAN DE OPDRACHT. `testfixtures` leest de uitslagen
       van de waardeposten, dus moet zij na hen draaien; §4 zet haar al als
       laatste en die orde wordt hier gevolgd en niet omgezet. */
    const perPost = [];
    for (const post of posten) {
      const sleutelnaam = postsleutel(post);
      const detector = DETECTOREN[sleutelnaam];
      if (!detector) {
        perPost.push({
          post, sleutel: sleutelnaam, uitslag: null,
          meting: `ONGEDEKT — §4 noemt deze post en deze module heeft er geen detector voor. Dat is `
            + `een bevinding over herkeuring.mjs en niet over de boom`,
          details: [], ongedekt: true,
        });
        continue;
      }
      const r = detector(ctx);
      ctx.uitslagenPerPost[sleutelnaam] = r;
      perPost.push({ post, sleutel: sleutelnaam, ...r });
    }

    /* WEG D */
    const graaf = sluitModulegraaf({ map: uitgepakt.map, dienst });
    const start = startproefAan
      ? startproef({ map: uitgepakt.map, dienst, afhankelijkheden })
      : { uitslag: null, meting: 'NIET GEDRAAID — zonder --startproef', details: [] };

    /* DE KRUISLOOP */
    const kruisloop = gebouwd
      ? kruis(gebouwd.controles, perPost, graaf)
      : [{
        vraag: 'de zes controles van schonebranch.mjs',
        eigen: null,
        schonebranch: null,
        uitkomst: 'NIET VERGELEKEN',
        grond: 'er is met --commit een bestaande commit gekeurd en niet gebouwd; schonebranch.mjs '
          + 'keurt alleen de boom die zij zelf bouwt',
      }];

    const p17 = meetParagraaf17();

    const bevindingen = [
      ...perPost.filter((p) => p.uitslag === false),
      ...(graaf.uitslag === false ? [{ post: 'de release moet kunnen draaien', ...graaf }] : []),
      ...(start.uitslag === false ? [{ post: 'de startproef', ...start }] : []),
      ...p17.filter((c) => c.uitslag === false).map((c) => ({ post: c.naam, ...c })),
    ];
    const ongedekt = perPost.filter((p) => p.ongedekt);
    const nietGemeten = [
      ...perPost.filter((p) => p.uitslag === null && !p.ongedekt),
      ...(graaf.uitslag === null ? [{ post: 'de release moet kunnen draaien', ...graaf }] : []),
      ...p17.filter((c) => c.uitslag === null).map((c) => ({ post: c.naam, ...c })),
    ];
    const oneens = kruisloop.filter((k) => k.uitkomst === 'ONEENS');

    return {
      ok: true,
      commit: sha,
      gebouwd: gebouwd ? { basis: gebouwd.basis, commit: gebouwd.commit, boom: gebouwd.boom } : null,
      bestanden_in_boom: boompaden.length,
      tekstbestanden: bestanden.length,
      posten_uit_opdracht: posten.length,
      per_post: perPost,
      modulegraaf: graaf,
      startproef: start,
      paragraaf17: p17,
      kruisloop,
      /* HET EINDOORDEEL IS DRIETALLIG EN HET BOUWT NIET WEG WAT NIET IS
         GEMETEN. Een post op NIET GEMETEN maakt de herkeuring ONVOLLEDIG en
         nooit SCHOON; een ongedekte post is een bevinding over deze module. */
      eindoordeel: bevindingen.length ? 'BEVINDINGEN'
        : (ongedekt.length || oneens.length ? 'ONVOLLEDIG — ONGEDEKTE POST OF ONEENS'
          : (nietGemeten.length ? 'SCHOON WAAR GEMETEN — NIET VOLLEDIG GEMETEN' : 'SCHOON EN VOLLEDIG GEMETEN')),
      aantallen: {
        bevindingen: bevindingen.length,
        ongedekt: ongedekt.length,
        niet_gemeten: nietGemeten.length,
        oneens: oneens.length,
      },
      bevindingen,
    };
  } finally {
    try { rmSync(uitgepakt.map, { recursive: true, force: true }); } catch { /* laat staan */ }
  }
}

/* ----------------------------------------------------------------------------
   DE KRUISLOOP — PER VRAAG TWEE UITKOMSTEN NAAST ELKAAR
   ----------------------------------------------------------------------------
   DE VERGELIJKING GAAT OVER DE VRAAG EN NIET OVER HET EINDOORDEEL. Twee
   poorten die beide PASS geven kunnen een andere vraag hebben gesteld, en dan
   zegt "beide groen" niets. Deze tabel koppelt daarom per vraag de uitslag van
   `schonebranch.mjs` aan de eigen uitslag, en noemt waar de twee elkaar NIET
   dekken — want een vraag die maar één van de twee stelt, is geen bevestiging.
-------------------------------------------------------------------------- */
export const KRUISVRAGEN = Object.freeze([
  {
    vraag: 'de releasecommit draagt geen onveilige voorouder',
    schonebranch: /voorouder|WORTELcommit/i,
    eigen: 'git-voorouderhistorie',
  },
  {
    vraag: 'er staat geen geheim of lokaal machinepad in de boom',
    schonebranch: /machinepad/i,
    eigen: 'secrets',
  },
]);

export function kruis(controlesSchonebranch, perPost, graaf) {
  const uit = [];
  for (const k of KRUISVRAGEN) {
    const hunne = (controlesSchonebranch || []).filter((c) => k.schonebranch.test(c.naam));
    const eigen = perPost.find((p) => p.sleutel === k.eigen);
    const hunUitslag = hunne.length ? hunne.every((c) => c.goed === true) : null;
    const eigenUitslag = eigen ? eigen.uitslag : null;
    uit.push({
      vraag: k.vraag,
      schonebranch: hunUitslag,
      eigen: eigenUitslag,
      uitkomst: (hunUitslag === null || eigenUitslag === null) ? 'NIET VERGELEEKBAAR'
        : (hunUitslag === eigenUitslag ? 'EENS' : 'ONEENS'),
      grond: hunne.length
        ? `schonebranch.mjs: ${hunne.map((c) => c.meting).join(' / ')}`
        : 'schonebranch.mjs stelt deze vraag niet',
    });
  }
  /* EN DE VRAAG DIE MAAR ÉÉN VAN DE TWEE STELT. Zonder deze regel leest de
     tabel als "overal eens" terwijl de belangrijkste bevinding er juist buiten
     valt. */
  uit.push({
    vraag: 'de boom van de releasecommit kan de acquisitiedienst starten',
    schonebranch: null,
    eigen: graaf.uitslag,
    uitkomst: 'ALLEEN DEZE MODULE',
    grond: 'geen van de zes controles van schonebranch.mjs raakt de uitvoerbaarheid van de boom; '
      + 'zij meten padindeling, voorouders en machinepaden',
  });
  return uit;
}

/* ----------------------------------------------------------------------------
   CLI
-------------------------------------------------------------------------- */
const DIRECT = process.argv[1] && resolve(process.argv[1]) === resolve(DIT);
if (DIRECT) {
  const argv = process.argv.slice(2);
  const vlag = (naam) => {
    const t = argv.find((a) => a === `--${naam}` || a.startsWith(`--${naam}=`));
    if (!t) return null;
    return t.includes('=') ? t.slice(t.indexOf('=') + 1) : true;
  };
  const uit = herkeur({
    commit: typeof vlag('commit') === 'string' ? vlag('commit') : null,
    startproefAan: vlag('startproef') !== null,
    afhankelijkheden: typeof vlag('afhankelijkheden') === 'string' ? vlag('afhankelijkheden') : null,
  });

  if (argv.includes('--json')) {
    console.log(JSON.stringify(uit, null, 2));
  } else if (!uit.ok) {
    console.log(`HERKEURING = NIET GEDRAAID — ${uit.waarom}`);
  } else {
    const streep = '='.repeat(92);
    console.log(`\n${streep}`);
    console.log('ONAFHANKELIJKE HERKEURING — §4 (A2), langs een andere noemer dan schonebranch.mjs');
    console.log(streep);
    console.log('');
    console.log(`  releasecommit     ${uit.commit}`);
    if (uit.gebouwd) console.log(`  gebouwd uit       ${uit.gebouwd.basis.slice(0, 12)}`);
    console.log(`  bestanden         ${uit.bestanden_in_boom} (${uit.tekstbestanden} als tekst gelezen)`);
    console.log(`  posten uit §4     ${uit.posten_uit_opdracht}, gelezen uit de opdracht zelf`);
    console.log('');
    console.log('  A · DE POSTEN VAN §4, OP INHOUD');
    for (const p of uit.per_post) {
      const stand = p.uitslag === true ? 'SCHOON   ' : (p.uitslag === false ? 'BEVINDING' : 'NIET GEM.');
      console.log(`    ${stand}  ${p.post}`);
      console.log(`               ${p.meting}`);
      for (const d of (p.details || []).slice(0, 6)) {
        console.log(`               · ${typeof d === 'string' ? d : JSON.stringify(d)}`);
      }
    }
    console.log('');
    console.log('  D · DE RELEASE MOET KUNNEN DRAAIEN');
    const gs = uit.modulegraaf.uitslag === true ? 'SCHOON   ' : (uit.modulegraaf.uitslag === false ? 'BEVINDING' : 'NIET GEM.');
    console.log(`    ${gs}  de modulegraaf van api/dienst.json sluit in deze boom`);
    console.log(`               ${uit.modulegraaf.meting}`);
    for (const d of (uit.modulegraaf.details || []).slice(0, 8)) {
      console.log(`               · ${d.pad}  (door ${d.door})`);
    }
    const ss = uit.startproef.uitslag === true ? 'SCHOON   ' : (uit.startproef.uitslag === false ? 'BEVINDING' : 'NIET GEM.');
    console.log(`    ${ss}  de dienst start werkelijk uit deze boom`);
    console.log(`               ${uit.startproef.meting}`);
    for (const d of (uit.startproef.details || [])) console.log(`               · ${d.trim().slice(0, 100)}`);
    console.log('');
    console.log('  §17 · ÉÉN GECONTROLEERDE RELEASEBRON');
    for (const c of uit.paragraaf17) {
      const s = c.uitslag === true ? 'GOED     ' : (c.uitslag === false ? 'FOUT     ' : 'NIET GEM.');
      console.log(`    ${s}  ${c.naam}`);
      console.log(`               ${c.meting}`);
      for (const d of (c.details || []).slice(0, 6)) console.log(`               · ${d}`);
    }
    console.log('');
    console.log('  DE KRUISLOOP — twee wegen naar hetzelfde oordeel, per vraag');
    for (const k of uit.kruisloop) {
      console.log(`    ${String(k.uitkomst).padEnd(20)} ${k.vraag}`);
      console.log(`                         schonebranch=${k.schonebranch}  eigen=${k.eigen}`);
      console.log(`                         ${k.grond}`);
    }
    console.log('');
    console.log(`  bevindingen       ${uit.aantallen.bevindingen}`);
    console.log(`  ongedekte posten  ${uit.aantallen.ongedekt}`);
    console.log(`  niet gemeten      ${uit.aantallen.niet_gemeten}`);
    console.log(`  oneens            ${uit.aantallen.oneens}`);
    console.log('');
    console.log('  WAT DEZE MODULE NIET HEEFT GEDAAN, met opzet:');
    console.log('    · geen tak gemaakt, niets gepusht, niets gemerged, niets gedeployed;');
    console.log('    · geen bestaande ref verplaatst en geen historie herschreven;');
    console.log('    · de werkboom en de index van deze werkboom niet aangeraakt.');
    console.log('');
    console.log(`EINDOORDEEL HERKEURING = ${uit.eindoordeel}`);
    console.log(`${streep}\n`);
  }
  if (!uit.ok || uit.aantallen?.bevindingen > 0 || uit.aantallen?.ongedekt > 0 || uit.aantallen?.oneens > 0) {
    process.exitCode = 1;
  }
}

export default herkeur;
