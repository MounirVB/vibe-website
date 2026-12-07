/* ============================================================================
   DE VIJFTIEN STAPPEN VAN §24, HUN MOTOR EN HET JOURNAAL
   ----------------------------------------------------------------------------
   §24 vraagt *"één centrale activeringsprocedure die de volledige
   productievoorbereiding controleert"*, met vijftien onderdelen, en legt
   daarop twee eisen die samen de architectuur bepalen:

     1. *"Maak de procedure idempotent. Voorkom dat een gedeeltelijk
         uitgevoerde procedure een inconsistente productieomgeving
         achterlaat."*
     2. *"Maak duidelijk onderscheid tussen preflight, dry-run, geautoriseerde
         activering en rollback."*

   Deze module draagt de stappen, de motor en het journaal. De GRENZEN — welke
   modus geldt en welke releasebron — staan in `scripts/activeringsgrenzen.mjs`;
   de DIENSTEN in `scripts/activeringsdiensten.mjs`. `scripts/activeer.mjs` is
   de opdrachtregel eromheen.

   ──────────────── WAAROM IDEMPOTENT HIER EEN EIGENSCHAP IS ───────────────────
   Een commentaar dat "deze procedure is idempotent" zegt, is een belofte. Wat
   hier staat, is te meten:

     A. TWEE KEER DRAAIEN GEEFT DEZELFDE EINDSTAND. `draai()` levert een
        `eindstand`: een SHA-256 over elk paar van stapsleutel en uitslag, plus
        de modus. Twee draaien op dezelfde opstelling geven dezelfde
        vingerafdruk, of de eigenschap is weg.

     B. EEN STAP DIE AL GEREED IS, WORDT NIET OPNIEUW UITGEVOERD. Het journaal
        houdt per stap een stand bij. Staat er GEREED met dezelfde
        invoervingerafdruk, dan wordt de stap overgeslagen met de stand
        AL_GEREED. Dat is wat idempotentie bij een VERANDERENDE stap betekent:
        niet "hij doet hetzelfde nog eens", maar "hij doet het niet nog eens".

     C. EEN ONDERBROKEN STAP LAAT NIETS HALF STAAN. Voor de uitvoering wordt
        BEZIG geschreven en daarna GEREED. Een draai die halverwege afbreekt,
        laat dus BEZIG staan. De volgende draai begint met
        `herstelOnderbreking()`: een onderbroken VERANDERENDE stap wordt eerst
        teruggedraaid, en kan hij dat niet, dan WEIGERT de procedure te
        beginnen. Een onderbroken LEZENDE stap heeft niets veranderd en wordt
        enkel opgeruimd — dat onderscheid staat er omdat anders elke
        onderbroken preflight een procedure zou blokkeren die niets kan hebben
        achtergelaten.

   ──────────────────── DE VIJFTIEN STAPPEN ZIJN CONTROLES ─────────────────────
   Alle vijftien onderdelen die §24 noemt zijn een controle, een validatie, een
   voorbereiding of een proef. Geen van hen verandert iets in productie, en
   daarom staat bij alle vijftien `verandert: false`.

   DE HANDELINGEN DIE WEL IETS VERANDEREN STAAN APART, in `HANDELINGEN`. Zij
   draaien uitsluitend in modus `activering`, elk met een `terugdraai`, en de
   procedure is in deze ronde NIET in die modus gedraaid — §24 sluit af met
   *"Voer uitsluitend preflight, dry-run en toegestane geïsoleerde tests uit."*
   Dat zij er staan met een terugdraaiweg is wat de motor en het journaal echt
   maakt in plaats van decoratief.

   ──────────────────── WAT DEZE MODULE NIET OPNIEUW DOET ──────────────────────
   §1 verbiedt een nieuw component waar een bestaand kan worden hergebruikt.
   Elke stap hieronder roept de poort aan die er al is: `secretaudit.mjs`,
   `schonebranch.mjs`, `deploymentplan.mjs`, `opslagbackup.mjs`, `vlaggen.mjs`,
   `activeringsdiensten.mjs`, de profielmigratie, het rechtenregister en de
   API zelf. Waar een poort zijn oordeel alleen in zijn opdrachtregel heeft
   staan, wordt die opdrachtregel GEDRAAID en zijn exitcode gelezen — een
   tweede exemplaar van datzelfde oordeel zou van het origineel weg kunnen
   lopen, en dat is in deze boom eerder gebeurd.
   ========================================================================== */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { LEESMODI, MODI, SCHRIJFMODI } from './activeringsgrenzen.mjs';

export const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/* ============================================================================
   DE STANDEN VAN HET JOURNAAL
   ========================================================================== */
export const STAND = Object.freeze({
  BEZIG: 'BEZIG',
  GEREED: 'GEREED',
  MISLUKT: 'MISLUKT',
  AL_GEREED: 'AL_GEREED',
  OVERGESLAGEN_MODUS: 'OVERGESLAGEN_MODUS',
  TERUGGEDRAAID: 'TERUGGEDRAAID',
  AFGEBROKEN_ZONDER_GEVOLG: 'AFGEBROKEN_ZONDER_GEVOLG',
});

/* ============================================================================
   HET JOURNAAL
   ----------------------------------------------------------------------------
   IN HET GEHEUGEN TENZIJ ER EEN PAD WORDT GEGEVEN. Een preflight hoeft niets
   te bewaren; een activering juist wel, want het journaal is wat een
   afgebroken draai herkenbaar maakt.

   HET PAD MAG NIET IN DE REPOSITORY LIGGEN. Diezelfde grens staat in
   `api/rapport/opslag.js` met de reden erbij: in commit 23def60 zijn 243
   bestanden met rapportinhoud en een beheersleutel in de git-geschiedenis
   beland, en in git geldt geen bewaartermijn. Een journaal draagt geen
   persoonsgegeven, maar het draagt wel de stand van een productieactivering,
   en dat hoort niet in een publieke boom.
   ========================================================================== */
export function binnenDeRepository(pad, wortel = WORTEL) {
  const a = resolve(pad);
  const b = resolve(wortel);
  return a === b || a.startsWith(`${b}/`);
}

export function nieuwJournaal({ pad = null, wortel = WORTEL } = {}) {
  if (pad !== null && binnenDeRepository(pad, wortel)) {
    throw new Error(
      `het journaal mag niet in de repository liggen: ${pad}. Kies een pad buiten ${wortel}`,
    );
  }

  let regels = Object.create(null);
  if (pad !== null && existsSync(pad)) {
    try {
      const gelezen = JSON.parse(readFileSync(pad, 'utf8'));
      if (gelezen && typeof gelezen === 'object' && gelezen.regels) regels = { ...gelezen.regels };
    } catch (e) {
      /* EEN ONLEESBAAR JOURNAAL IS GEEN LEEG JOURNAAL. Het stilzwijgend als
         leeg behandelen zou een afgebroken activering onzichtbaar maken, en
         dat is precies de toestand waartegen §24 waarschuwt. */
      throw new Error(`het journaal op ${pad} is onleesbaar (${e.message}); het wordt niet als leeg behandeld`);
    }
  }

  function bewaar() {
    if (pad === null) return;
    mkdirSync(dirname(pad), { recursive: true });
    const tijdelijk = `${pad}.nieuw`;
    writeFileSync(tijdelijk, `${JSON.stringify({ versie: 1, regels }, null, 1)}\n`);
    renameSync(tijdelijk, pad);
  }

  return {
    pad,
    lees: (id) => regels[id] ?? null,
    alles: () => ({ ...regels }),
    schrijf(id, regel) {
      regels[id] = { ...(regels[id] || {}), ...regel };
      bewaar();
      return regels[id];
    },
    wis() { regels = Object.create(null); bewaar(); },
  };
}

/* ============================================================================
   HULP — ÉÉN GIT-AANROEP EN ÉÉN POORTAANROEP
   ========================================================================== */
function git(args, wortel = WORTEL) {
  const r = spawnSync('git', args, { cwd: wortel, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return { ok: r.status === 0, uit: (r.stdout || '').trim(), fout: (r.stderr || '').trim() };
}

/* DE TIJDSLIMIETEN STAAN RUIM BOVEN DE GEMETEN DUUR. Gemeten op 5 december
   2026: `secretaudit.mjs --snel` 4 s, `publiek-artefact.mjs` 0,06 s,
   `schonebranch.mjs` 2,1 s. Een limiet dicht tegen de gemeten duur valt om
   zodra de machine iets anders doet, en op deze machine draaien tientallen
   werkbomen. Vijf keer de gemeten duur is het minimum; hier staat meer. */
export const TIJDSLIMIET = Object.freeze({
  POORT_MS: 180000,
  SMOKE_MS: 120000,
  GEZONDHEID_MS: 30000,
});

/** Draait een bestaande poort en leest zijn exitcode. Niets wordt nagemaakt. */
export function draaiPoort(argumenten, { wortel = WORTEL, tijdslimiet = TIJDSLIMIET.POORT_MS } = {}) {
  const r = spawnSync(process.execPath, argumenten, {
    cwd: wortel, encoding: 'utf8', timeout: tijdslimiet, maxBuffer: 64 * 1024 * 1024,
  });
  const uitvoer = `${r.stdout || ''}${r.stderr || ''}`;
  const eind = uitvoer.split('\n').filter((l) => /EINDOORDEEL/.test(l)).slice(-1)[0] || null;
  return {
    /* EEN AFGEBROKEN POORT IS NIET GEMETEN EN NIET GEFAALD. `r.status === null`
       betekent dat het proces is gedood (tijdslimiet of signaal); dat als FOUT
       lezen zou een machinelast als bevinding melden. */
    gemeten: r.status !== null,
    code: r.status,
    eindoordeel: eind ? eind.trim() : null,
    waarom: r.status === null ? `de poort is afgebroken (${r.signal || 'tijdslimiet'})` : null,
  };
}

/* ============================================================================
   DE VIJFTIEN STAPPEN
   ----------------------------------------------------------------------------
   `uitslag` is DRIETALLIG: true, false, of null voor NIET GEMETEN. `null` is
   geen GOED. "Ik kon het niet lezen" is geen bewijs dat het er niet is, en
   een afwezige meting die als GOED leest, is in deze boom eerder de oorzaak
   van een valse groene poort geweest.
   ========================================================================== */

/** 1 · Read-only preflight: kan deze procedure de opstelling überhaupt lezen? */
const stapPreflight = {
  id: 'preflight', nr: 1, naam: 'read-only preflight', verandert: false, terugdraai: null,
  meet({ wortel }) {
    const head = git(['rev-parse', 'HEAD'], wortel);
    const tak = git(['rev-parse', '--abbrev-ref', 'HEAD'], wortel);
    const vuil = git(['status', '--porcelain'], wortel);
    if (!head.ok || !vuil.ok) {
      return {
        uitslag: null,
        meting: 'de git-staat van de werkboom is niet te lezen',
        grond: head.fout || vuil.fout || 'geen reden gegeven',
      };
    }
    const gewijzigd = vuil.uit.split('\n').filter(Boolean).length;
    return {
      uitslag: true,
      meting: `tak ${tak.uit}, HEAD ${head.uit.slice(0, 12)}, ${gewijzigd} gewijzigd(e) of ongevolgd(e) pad(en)`,
      /* HET AANTAL IS GEEN EIS. Een vuile werkboom blokkeert een preflight
         niet: de releasebron komt uit een COMMIT en niet uit de werkboom. Het
         getal staat erbij omdat het de lezer vertelt wat er niet in meegaat. */
      bewijs: { tak: tak.uit, head: head.uit, gewijzigd },
    };
  },
};

/** 2 · Controle van bestaande toegang — per dienst, zonder één verzoek. */
const stapToegang = {
  id: 'toegang', nr: 2, naam: 'controle van bestaande toegang', verandert: false, terugdraai: null,
  async meet({ omgeving }) {
    const { DIENSTEN, beoordeelDienst } = await import('./activeringsdiensten.mjs');
    const per = DIENSTEN.map((d) => {
      const b = beoordeelDienst(d, omgeving, null);
      return {
        dienst: d.sleutel,
        gradatie: b.gradatie,
        volledig: b.volledig,
        /* ALLEEN DE NAMEN. Nooit een waarde, ook niet de lengte. */
        ontbreekt: b.ontbreekt,
        instelbaar_gezet: b.instelbaar_gezet,
        instelbaar: b.instelbaar.length,
      };
    });
    const zonderGradatie = per.filter((p) => !p.gradatie);
    return {
      uitslag: DIENSTEN.length > 0 && zonderGradatie.length === 0,
      meting: `${per.length} dienst(en) beoordeeld; ${per.filter((p) => p.volledig).length} met volledige `
        + `configuratie, ${per.filter((p) => p.gradatie === 'B').length} op gradatie B`,
      grond: zonderGradatie.length
        ? `${zonderGradatie.length} dienst(en) kregen geen gradatie`
        : 'elke dienst in de tabel kreeg een gradatie op grond van wat er is gemeten; er is geen '
          + 'verzoek gedaan, dus zegt deze stap niets over bereikbaarheid',
      bewijs: { diensten: per },
    };
  },
};

/** 3 · Configuratievalidatie — het vlaggenregister en de terugvallen. */
const stapConfiguratie = {
  id: 'configuratie', nr: 3, naam: 'configuratievalidatie', verandert: false, terugdraai: null,
  async meet({ omgeving }) {
    const { valideerRegister } = await import('./vlaggen.mjs');
    const { DIENSTEN } = await import('./activeringsdiensten.mjs');

    const register = valideerRegister();

    /* ELKE INSTELBARE VARIABELE MOET EEN TERUGVAL NOEMEN. Zonder terugval is
       "niet gezet" een stille toestand, en dan weet niemand waar het verkeer
       heen gaat zodra livemodus aangaat. */
    const zonderTerugval = [];
    const dubbelGeteld = [];
    for (const d of DIENSTEN) {
      for (const v of d.instelbaar || []) {
        if (v.terugval === undefined || v.terugval === null) {
          if (v.verplicht !== true) zonderTerugval.push(`${d.sleutel}.${v.naam}`);
        }
      }
      /* EEN NAAM DIE TEGELIJK HARDE EIS EN NIET-GELEZEN IS, spreekt zichzelf
         tegen: de procedure zou hem eisen én zeggen dat hij niets doet. Dat
         is de vorm van C39 en zij hoort niet terug te kunnen komen. */
      for (const naam of d.niet_gelezen || []) {
        if ((d.variabelen || []).includes(naam)) dubbelGeteld.push(`${d.sleutel}.${naam}`);
      }
    }

    const bezwaren = [
      ...(register.bezwaren || []),
      ...zonderTerugval.map((n) => `${n} is instelbaar zonder terugval`),
      ...dubbelGeteld.map((n) => `${n} is tegelijk harde eis en NIET gelezen`),
    ];
    return {
      uitslag: bezwaren.length === 0,
      meting: `het vlaggenregister geeft ${register.bezwaren?.length ?? 0} bezwaar/bezwaren; `
        + `${zonderTerugval.length} instelbare variabele(n) zonder terugval; `
        + `${dubbelGeteld.length} tegenstrijdige naam/namen`,
      grond: bezwaren.length === 0
        ? 'het register is geldig en elke instelbare variabele noemt wat er geldt zolang zij niet is gezet'
        : bezwaren.join('; '),
      bewijs: { bezwaren, omgevingsnamen_gelezen: Object.keys(omgeving).length },
    };
  },
};

/** 4 · Releasecommitcontrole — §17, de ene gecontroleerde bron. */
const stapReleasecommit = {
  id: 'releasecommit', nr: 4, naam: 'releasecommitcontrole (§17)', verandert: false, terugdraai: null,
  meet({ releasebron }) {
    if (!releasebron || releasebron.bron === null) {
      return {
        uitslag: null,
        meting: 'er is geen releasebron vastgesteld',
        grond: releasebron?.grond
          || 'de releasebron kon niet worden vastgesteld; er wordt NIET teruggevallen op HEAD',
      };
    }
    const afgekeurd = (releasebron.controles || []).filter((c) => c.uitslag !== true);
    const drift = releasebron.drift;
    /* DRIE STANDEN PER VRAAG EN NIET TWEE. Een drift die niet is gemeten is
       geen drift van nul, en een bron waarvan een controle NIET GEMETEN is,
       is niet goedgekeurd én niet afgekeurd. */
    const driftGoed = (drift === null || drift === undefined || drift.gelijk === null
      || drift.gelijk === undefined) ? null : drift.gelijk === true;
    /* TWEE VRAGEN IN ÉÉN UITSLAG, en §17 stelt ze allebei: is de bron veilig,
       EN zitten alle definitieve wijzigingen erin. Een veilige bron die werk
       mist, is geen goede release. */
    let uitslag;
    if (releasebron.goedgekeurd === false || driftGoed === false) uitslag = false;
    else if (releasebron.goedgekeurd === true && driftGoed === true) uitslag = true;
    else uitslag = null;
    return {
      uitslag,
      meting: `bron ${releasebron.bron} ${String(releasebron.sha || '').slice(0, 12)}, boom `
        + `${String(releasebron.boom || '').slice(0, 12)}, ${releasebron.bestanden ?? '?'} bestand(en); `
        + `${afgekeurd.length} controle(s) niet goed; drift `
        + `${drift === null ? 'niet gemeten' : (drift.gelijk ? 'geen' : `${drift.paden} pad(en)`)}`,
      grond: releasebron.grond,
      bewijs: {
        bron: releasebron.bron,
        sha: releasebron.sha,
        boom: releasebron.boom,
        controles: releasebron.controles,
        drift,
      },
    };
  },
};

/** 5 · Secret scanning — de bestaande poort, met zijn eigen oordeel. */
const stapSecrets = {
  id: 'secrets', nr: 5, naam: 'secret scanning', verandert: false, terugdraai: null,
  meet({ wortel }) {
    /* `--snel` LAAT DE INHOUDSSCAN OVER DE HISTORIE WEG, en dat zegt die poort
       zelf met zoveel woorden: zij levert dan NIET GEMETEN met die reden erin
       en niet "geen bevindingen". Voor een preflight is dat de goede keuze —
       die scan duurt minuten — en de volledige scan hoort bij de
       releasecontrole, niet bij elke draai van deze procedure. */
    const p = draaiPoort([join(wortel, 'scripts', 'release', 'secretaudit.mjs'), '--snel'], { wortel });
    return {
      uitslag: p.gemeten ? p.code === 0 : null,
      meting: p.eindoordeel || (p.gemeten ? `exitcode ${p.code}` : p.waarom),
      grond: p.gemeten
        ? 'het oordeel komt uit scripts/release/secretaudit.mjs zelf; het wordt hier niet nagemaakt. '
          + 'De inhoudsscan over de volledige historie is met --snel NIET gedraaid'
        : p.waarom,
      bewijs: { exitcode: p.code },
    };
  },
};

/** 6 · Licentiecontrole — elke bron noemt zijn licentiepositie. */
const stapLicentie = {
  id: 'licentie', nr: 6, naam: 'licentiecontrole', verandert: false, terugdraai: null,
  async meet() {
    const { RECHTEN } = await import('./rapport/bronnen.mjs');
    const { GEBRUIKSVORM, mag } = await import('./rapport/capaciteit/bron.mjs');
    const sleutels = Object.keys(RECHTEN);
    if (sleutels.length === 0) {
      return { uitslag: null, meting: 'het rechtenregister is leeg', grond: 'dan meet deze stap niets' };
    }

    /* ONDERBOUWING IS NIET TE METEN AAN DE LENGTE VAN EEN TEKST, en dat is
       hier gemeten en niet bedacht. Mijn eerste versie keurde een `publiek`
       bron af zonder een licentietekst van tien tekens, en de eerste bron die
       daardoor rood werd droeg `CC BY 4.0` — negen tekens, een genoemde open
       licentie, de beste onderbouwing die er bestaat. Een tweede poging eiste
       een creditregel bij elke publieke bron; die viel om op `projecten_eigen`
       met licentie "eigen gegevens", want niemand crediteert zichzelf. Beide
       waren VALSE bevindingen, en een valse bevinding maakt elke andere
       uitslag van deze stap onbetrouwbaar. Wat hier overblijft, zijn drie
       vragen waarop geen geldige bron een vals antwoord kan geven. */
    const zonderLicentie = sleutels
      .filter((s) => typeof RECHTEN[s]?.licentie !== 'string' || RECHTEN[s].licentie.trim().length === 0);

    /* EEN BRON DIE OPENBAAR MAG EN NIET IN EEN KLANTRAPPORT, SPREEKT ZICHZELF
       TEGEN. Openbaar herpubliceren is het ruimere recht van de twee; wie dat
       mag, mag het ook in een rapport aan één klant. Staat die combinatie er
       toch, dan is één van de twee velden fout en kiest de code de verkeerde. */
    const tegenstrijdig = sleutels
      .filter((s) => RECHTEN[s]?.publiek === true && RECHTEN[s]?.klantrapport === false);

    /* DE POORT MOET KUNNEN WEIGEREN. Dit is de meethaak van deze stap: een
       licentiepoort die op elke gebruiksvorm TOEGESTAAN zegt, meet niets, en
       de hele §16-constructie rust erop dat zij weigert waar geen toestemming
       is gemeten. Er staat GEEN aantal in de eis — alleen dat beide
       uitkomsten voorkomen en dat geen enkele vorm zonder uitkomst blijft. */
    const vormen = Object.values(GEBRUIKSVORM || {});
    const uitkomsten = vormen.map((v) => ({ vorm: v, uitkomst: mag(v)?.uitkomst ?? null }));
    const zonderUitkomst = uitkomsten.filter((u) => u.uitkomst === null).map((u) => u.vorm);
    const weigert = uitkomsten.some((u) => u.uitkomst === 'GEWEIGERD');
    const staatToe = uitkomsten.some((u) => u.uitkomst === 'TOEGESTAAN');

    const bezwaren = [
      ...zonderLicentie.map((s) => `${s} draagt geen licentiepositie`),
      ...tegenstrijdig.map((s) => `${s} staat op publiek EN op klantrapport=false`),
      ...zonderUitkomst.map((v) => `gebruiksvorm ${v} krijgt geen uitkomst van de poort`),
      ...(vormen.length === 0 ? ['de poort kent geen enkele gebruiksvorm'] : []),
      ...(!weigert && vormen.length > 0 ? ['de licentiepoort weigert geen enkele gebruiksvorm; dan meet zij niets'] : []),
      ...(!staatToe && vormen.length > 0 ? ['de licentiepoort staat geen enkele gebruiksvorm toe; dan is zij geen poort maar een blokkade'] : []),
    ];
    return {
      uitslag: bezwaren.length === 0,
      meting: `${sleutels.length} bron(nen) in het rechtenregister, ${zonderLicentie.length} zonder `
        + `licentiepositie, ${tegenstrijdig.length} tegenstrijdig; de poort geeft over `
        + `${vormen.length} gebruiksvorm(en) ${uitkomsten.filter((u) => u.uitkomst === 'TOEGESTAAN').length} `
        + `TOEGESTAAN en ${uitkomsten.filter((u) => u.uitkomst === 'GEWEIGERD').length} GEWEIGERD`,
      grond: bezwaren.length === 0
        ? 'elke bron noemt zijn licentiepositie, geen bron spreekt zichzelf tegen, en de '
          + 'licentiepoort kan aantoonbaar zowel toestaan als weigeren'
        : bezwaren.join('; '),
      bewijs: { bronnen: sleutels.length, bezwaren, uitkomsten },
    };
  },
};

/** 7 · Databasecontrole — en de meting dat er geen database is. */
const stapDatabase = {
  id: 'database', nr: 7, naam: 'databasecontrole', verandert: false, terugdraai: null,
  async meet({ wortel }) {
    const { zonderCommentaar } = await import('./qa/statisch.mjs');

    /* DE ARCHITECTUUR ZEGT DAT ER GEEN DATABASE IS, en dat is hier niet
       aangenomen maar gemeten. Twee kanten:
         · geen databasestuurprogramma in de afhankelijkheden;
         · geen verbindings-URL die de code werkelijk uit de omgeving leest.
       Komt er ooit wél een database, dan slaat deze stap om naar FOUT met de
       mededeling dat zij hem niet meet — en dat is beter dan een stap die
       groen blijft op een architectuur die niet meer bestaat. */
    const stuurprogrammas = ['pg', 'postgres', 'mysql', 'mysql2', 'sqlite3', 'better-sqlite3', 'mongodb', '@prisma/client', 'drizzle-orm', 'knex', 'sequelize'];
    const gevonden = [];
    for (const pakket of ['package.json', join('api', 'package.json')]) {
      const pad = join(wortel, pakket);
      if (!existsSync(pad)) continue;
      let inhoud;
      try { inhoud = JSON.parse(readFileSync(pad, 'utf8')); } catch { continue; }
      for (const groep of ['dependencies', 'devDependencies', 'optionalDependencies']) {
        for (const naam of Object.keys(inhoud[groep] || {})) {
          if (stuurprogrammas.includes(naam)) gevonden.push(`${pakket}:${naam}`);
        }
      }
    }

    /* DE CODE WORDT MET HET COMMENTAAR ERUIT GELEZEN. Een poort die de
       toelichting van haar eigen onderwerp meeleest, meet niets: in deze boom
       staat het woord `DATABASE_URL` in tientallen commentaren en in geen
       enkele regel code. */
    const urlNamen = [];
    const serverpad = join(wortel, 'api', 'server.js');
    if (existsSync(serverpad)) {
      const code = zonderCommentaar(readFileSync(serverpad, 'utf8'));
      for (const m of code.matchAll(/process\.env\.([A-Z0-9_]*(?:DATABASE|POSTGRES|MYSQL|MONGO)[A-Z0-9_]*)/g)) {
        urlNamen.push(m[1]);
      }
    }

    const erIsEen = gevonden.length > 0 || urlNamen.length > 0;
    return {
      uitslag: !erIsEen,
      meting: erIsEen
        ? `${gevonden.length} stuurprogramma(s) en ${urlNamen.length} verbindingsvariabele(n) gevonden`
        : 'geen databasestuurprogramma in de afhankelijkheden en geen verbindingsvariabele in de servercode',
      grond: erIsEen
        ? `er is nu wél een databaselaag (${[...gevonden, ...urlNamen].join(', ')}) en deze stap meet `
          + 'haar niet: er is geen schemacontrole, geen verbindingsproef en geen back-up van een database. '
          + 'Dat is een gat en geen groene stap'
        : 'de persistentie is het bestandssysteem plus de JSON-registers in data/. Er is dus geen '
          + 'databasecontrole te doen, en dat is gemeten en niet aangenomen',
      bewijs: { stuurprogrammas: gevonden, verbindingsvariabelen: urlNamen },
    };
  },
};

/** 8 · Migratievoorbereiding — de vormmigratie als droogloop. */
const stapMigratie = {
  id: 'migratie', nr: 8, naam: 'migratievoorbereiding', verandert: false, terugdraai: null,
  async meet({ wortel }) {
    const { PROFIELVERSIE, migreerVorm } = await import('./rapport/gebiedsprofielen/profiel.mjs');
    const map = join(wortel, 'data', 'gebiedsprofielen', 'gemeente');
    if (!existsSync(map)) {
      return {
        uitslag: null,
        meting: `${map} bestaat niet`,
        grond: 'er zijn geen profielen om een migratie op te proberen; dat is NIET GEMETEN en geen GOED',
      };
    }
    const bestanden = readdirSync(map).filter((n) => n.endsWith('.json'));
    let al = 0; let bij = 0; const geweigerd = [];
    for (const naam of bestanden) {
      let bestand;
      try { bestand = JSON.parse(readFileSync(join(map, naam), 'utf8')); } catch (e) {
        geweigerd.push({ naam, waarom: `onleesbaar: ${e.message}` });
        continue;
      }
      /* DROOGLOOP: `migreerVorm()` geeft het resultaat terug en schrijft niets.
         Er wordt hier dus niets weggeschreven, in geen enkele modus. */
      const m = migreerVorm(bestand);
      if (!m.ok) { geweigerd.push({ naam, waarom: m.waarom }); continue; }
      if (m.ongewijzigd) al += 1; else bij += 1;
    }
    return {
      uitslag: bestanden.length > 0 && geweigerd.length === 0,
      meting: `${bestanden.length} profiel(en) naar vorm ${PROFIELVERSIE}: ${al} al goed, `
        + `${bij} te migreren, ${geweigerd.length} geweigerd`,
      grond: geweigerd.length === 0
        ? 'elke vorm is met de bekende stappen naar de huidige vorm te brengen; er is niets geschreven'
        : `${geweigerd.length} profiel(en) vragen een echte herbouw: `
          + geweigerd.slice(0, 5).map((g) => `${g.naam} (${g.waarom})`).join('; '),
      bewijs: { bestanden: bestanden.length, al_goed: al, te_migreren: bij, geweigerd },
    };
  },
};

/** 9 · Back-upcontrole — de voorziening en de stand van de externe bestemming. */
const stapBackup = {
  id: 'backup', nr: 9, naam: 'back-upcontrole', verandert: false, terugdraai: null,
  async meet({ omgeving }) {
    const mod = await import('./release/opslagbackup.mjs');
    /* DE VORM IS OPGEVRAAGD EN NIET GEGOKT. `externeBestemming()` draagt
       `uitkomst` en `uitvoer`, niet `stand`; een gegokte veldnaam zou hier
       `undefined` hebben gelezen en dat als "onbepaald" hebben gemeld — een
       geloofwaardig fout antwoord. */
    const extern = mod.externeBestemming({ omgeving });
    /* DRIE STANDEN EN NIET TWEE. `GEWEIGERD` is een VASTGESTELDE uitkomst — de
       voorziening weet precies welke variabelen ontbreken — en dus geen
       mislukte meting. Wat deze stap afkeurt, is een uitkomst die zij niet kan
       bepalen. */
    const bepaald = typeof extern?.uitkomst === 'string' && extern.uitkomst.length > 0;
    const volledig = ['maakBackup', 'controleer', 'herstel', 'pasBewaartermijnToe']
      .filter((n) => typeof mod[n] !== 'function');
    return {
      uitslag: volledig.length === 0 && bepaald,
      meting: `de back-upvoorziening mist ${volledig.length} van de vier kernfuncties; `
        + `de externe bestemming staat op ${extern?.uitkomst ?? 'onbepaald'} `
        + `(uitvoer ${extern?.uitvoer ?? 'onbekend'})`,
      grond: volledig.length > 0
        ? `de back-upvoorziening mist ${volledig.join(', ')}`
        : bepaald
          ? 'de voorziening bestaat en de uitkomst van de externe bestemming is vastgesteld; de '
            + 'overdracht naar een andere machine is NIET uitgevoerd en vraagt drie omgevingsvariabelen'
          : 'de uitkomst van de externe bestemming is niet te bepalen',
      bewijs: {
        /* DE URI EN DE SLEUTELNAAM STAAN HIER NIET — alleen de NAMEN van de
           variabelen die ontbreken. Bewijs van een activeringsprocedure kan in
           een logboek belanden. */
        uitkomst: extern?.uitkomst ?? null,
        uitvoer: extern?.uitvoer ?? null,
        ontbreekt: extern?.ontbreekt ?? null,
      },
    };
  },
};

/** 10 · Integratieacceptatie — en de grendel dat niets naar buiten gaat. */
const stapIntegratie = {
  id: 'integratie', nr: 10, naam: 'integratieacceptatie', verandert: false, terugdraai: null,
  async meet({ modus }) {
    const crm = await import('../api/adapters/crm.js');
    const mail = await import('../api/adapters/mail.js');

    /* DE MODUS WORDT AAN DE ADAPTER GEVRAAGD EN NIET AAN DE OMGEVING. Beide
       fabrieken kiezen hun modus zelf, uit `process.env` EN uit de vlag:
       `staatAan('crm')` kan een gevraagde livemodus nog op `uit` zetten. Een
       stap die alleen `CRM_MODUS` leest, zou dus iets anders melden dan er
       werkelijk gebeurt. */
    const standen = {
      crm: crm.maakCrmAdapter({}).modus,
      mail: mail.maakMailadapter({}).modus,
    };
    const live = Object.entries(standen)
      .filter(([, w]) => w === 'live')
      .map(([n]) => n);
    const inLeesmodus = LEESMODI.includes(modus);

    /* DE ISOLATIE WORDT BEWEZEN MET EEN VERZENDWEG DIE GOOIT. Dat is de enige
       manier om "er is niets verstuurd" te onderscheiden van een barrière die
       stil zou slagen: slaagt de aanroep én is de gooiende weg niet geraakt,
       dan is bewezen dat een niet-live adapter de verzendweg niet bereikt.
       Zou de adapter hem wél bereiken, dan komt de uitzondering eruit en staat
       deze stap op FOUT. */
    let geraakt = false;
    const gooiendeWeg = () => { geraakt = true; throw new Error('de verzendweg is geraakt'); };
    let isolatie = null;
    let isolatiegrond = null;
    try {
      const proefmail = mail.maakMailadapter({ modus: 'test', verstuur: gooiendeWeg });
      await proefmail.stuurRapportage({
        aan: 'proef@voorbeeld.invalid',
        naam: 'Proef',
        titel: 'Proef',
        link: 'https://voorbeeld.invalid/r/proef',
        vervalt: null,
        rapport_id: 'proef',
        status: 'proef',
      });
      isolatie = geraakt === false;
      isolatiegrond = geraakt
        ? 'een maildapter in testmodus heeft de verzendweg geraakt'
        : `een maildapter in testmodus bereikt de verzendweg niet; ${proefmail.verzonden.length} `
          + 'bericht(en) uitsluitend vastgelegd';
    } catch (e) {
      isolatie = false;
      isolatiegrond = `de isolatieproef viel om: ${e.message}`;
    }

    const acceptatieproef = typeof crm.acceptatieproef === 'function';

    const bezwaren = [];
    if (inLeesmodus && live.length > 0) {
      bezwaren.push(`${live.join(', ')} staat op live in modus ${modus}; een lezende modus mag geen `
        + 'record aanmaken en geen bericht versturen');
    }
    if (!acceptatieproef) bezwaren.push('api/adapters/crm.js draagt geen acceptatieproef');
    if (isolatie !== true) bezwaren.push(isolatiegrond);

    return {
      uitslag: bezwaren.length === 0,
      meting: `crm=${standen.crm}, mail=${standen.mail}; acceptatieproef `
        + `${acceptatieproef ? 'aanwezig' : 'ONTBREEKT'}; isolatieproef `
        + `${isolatie === true ? 'GOED' : 'FOUT'}`,
      grond: bezwaren.length === 0
        ? `geen adapter staat op live, de CRM-acceptatieproef bestaat, en ${isolatiegrond}`
        : bezwaren.join('; '),
      bewijs: { standen, acceptatieproef, isolatie, verzendweg_geraakt: geraakt },
    };
  },
};

/** 11 · Feature-flagcontrole — geen publieke vlag die aanstaat. */
const stapVlaggen = {
  id: 'vlaggen', nr: 11, naam: 'feature-flagcontrole', verandert: false, terugdraai: null,
  async meet({ omgeving }) {
    const { alleStanden } = await import('./vlaggen.mjs');
    const s = alleStanden({ omgeving });
    const onleesbaar = s.onleesbaar || [];
    const publiekAan = s.publiek_en_aan || [];
    return {
      /* WAT HIER WORDT GETOETST IS DE EIGENSCHAP EN NIET EEN AANTAL. Hoeveel
         vlaggen er zijn en hoeveel aanstaan, verandert met elke ronde; wat
         niet mag veranderen is dat geen PUBLIEKE vlag aanstaat zonder besluit
         en dat er geen onleesbare stand is. */
      uitslag: onleesbaar.length === 0 && publiekAan.length === 0,
      meting: `${s.aantal} vlag(gen): ${s.aan} aan, ${s.uit} uit, ${publiekAan.length} publiek EN aan, `
        + `${onleesbaar.length} onleesbaar, ${(s.afwijkend || []).length} afwijkend van hun standaard`,
      grond: publiekAan.length > 0
        ? `${publiekAan.map((v) => v.sleutel ?? v).join(', ')} is publiek EN staat aan; §24 vraagt dat `
          + 'onbedoelde publieke activering wordt voorkomen'
        : onleesbaar.length > 0
          ? `${onleesbaar.length} vlag(gen) met een onleesbare stand; een onleesbare vlag is geen uit`
          : 'geen publieke vlag staat aan en elke stand is leesbaar',
      bewijs: { aantal: s.aantal, aan: s.aan, uit: s.uit, publiek_en_aan: publiekAan, onleesbaar },
    };
  },
};

/** 12 · Deploymentvoorbereiding — het bestaande plan, met zijn eigen oordeel. */
const stapDeployment = {
  id: 'deployment', nr: 12, naam: 'deploymentvoorbereiding', verandert: false, terugdraai: null,
  async meet({ wortel }) {
    const { meet } = await import('./release/deploymentplan.mjs');
    const m = meet({ wortel });
    const niet = (m.onderdelen || []).filter((o) => !o.voorbereid);
    return {
      uitslag: m.ok === true,
      meting: `${m.voorbereid}/${m.totaal} onderdelen voorbereid`,
      grond: m.ok
        ? 'het oordeel komt uit scripts/release/deploymentplan.mjs; het wordt hier niet nagemaakt'
        : `${niet.length} onderdeel/onderdelen nog niet voorbereid: `
          + niet.slice(0, 6).map((o) => o.naam).join(', '),
      bewijs: { totaal: m.totaal, voorbereid: m.voorbereid, niet_voorbereid: niet.map((o) => o.naam) },
    };
  },
};

/** 13 · Health checks — in preflight statisch, in droogloop werkelijk. */
const stapGezondheid = {
  id: 'gezondheid', nr: 13, naam: 'health checks', verandert: false, terugdraai: null,
  async meet({ wortel, modus }) {
    const { zonderCommentaar } = await import('./qa/statisch.mjs');
    const serverpad = join(wortel, 'api', 'server.js');
    if (!existsSync(serverpad)) {
      return { uitslag: null, meting: 'api/server.js bestaat niet', grond: 'er is geen opstelling om te bevragen' };
    }
    const code = zonderCommentaar(readFileSync(serverpad, 'utf8'));
    const heeftGezondheid = /\/health/.test(code);
    const heeftGrendel = /sleutelgrendel\s*\(/.test(code);

    if (modus === MODI.PREFLIGHT) {
      return {
        uitslag: heeftGezondheid && heeftGrendel,
        meting: `statisch: gezondheidsroute ${heeftGezondheid ? 'aanwezig' : 'ONTBREEKT'}, `
          + `sleutelgrendel ${heeftGrendel ? 'aanwezig' : 'ONTBREEKT'}`,
        grond: 'een preflight bindt geen poort en start geen opstelling; het antwoord van de '
          + 'draaiende server is in deze modus NIET GEMETEN. Draai --modus droogloop voor het echte antwoord',
        bewijs: { gemeten_op: 'de code met het commentaar eruit', live: null },
      };
    }

    /* DROOGLOOP: DE OPSTELLING WORDT WERKELIJK BEVRAAGD, op poort 0.
       Poort 0 is geen detail: op deze machine draaien tientallen werkbomen,
       en een vaste poort maakt van een botsing een bevinding. */

    /* ==========================================================================
       DE UITVOER VAN DE OPSTELLING WORDT OPGEVANGEN EN NIET WEGGEGOOID
       --------------------------------------------------------------------------
       GEMETEN DEFECT, 5 december 2026: `node scripts/activeer.mjs --modus
       droogloop --json` gaf GEEN geldige JSON. Het importeren van
       `api/server.js` schrijft bij het laden een regel naar stdout
       (`[rapportage] wachtrijherstel: niets gemeten …`), en die regel kwam
       vóór het JSON-document te staan. Een machineleesbare uitvoer die niet te
       parsen is, is geen machineleesbare uitvoer.

       OPVANGEN EN NIET DEMPEN. De regels komen in het bewijs van deze stap te
       staan, zodat zij niet verdwijnen — een gedempte waarschuwing van een
       opstelling die net wordt bevraagd, is precies wat je wil zien.
       `console.error` blijft ongemoeid.

       DIT MAG OMDAT DE STAPPEN SERIEEL DRAAIEN. De motor doorloopt ze met een
       `await` per stap, dus er loopt niets anders dat tegelijk zou schrijven.
       ======================================================================== */
    const opgevangen = [];
    const echteLog = console.log;
    console.log = (...a) => { opgevangen.push(a.map((x) => String(x)).join(' ')); };
    let app;
    try {
      ({ app } = await import('../api/server.js'));
    } finally {
      console.log = echteLog;
    }
    const server = app.listen(0);
    try {
      await new Promise((klaar, fout) => {
        server.once('listening', klaar);
        server.once('error', fout);
      });
      const poort = server.address().port;
      const basis = `http://127.0.0.1:${poort}`;
      const haal = async (pad) => {
        const a = await fetch(`${basis}${pad}`, { signal: AbortSignal.timeout(TIJDSLIMIET.GEZONDHEID_MS) });
        return a.status;
      };
      const gezond = await haal('/health');
      /* DE TWEEDE VRAAG IS EEN NEGATIEVE, en zij is de belangrijkste van de
         twee: een interne route die ZONDER sleutel antwoordt met 2xx, is een
         open deur. Die is in deze boom één keer werkelijk gevonden —
         `/api/intern/rapportage/testadapters` gaf elke lead en elk bericht
         terug zonder enige controle. */
      const intern = await haal('/api/intern/rapportage/toestand');
      const internDicht = intern < 200 || intern >= 300;
      return {
        uitslag: gezond === 200 && internDicht,
        meting: `GET /health → ${gezond}; GET /api/intern/rapportage/toestand zonder sleutel → ${intern}`,
        grond: gezond !== 200
          ? `de gezondheidsroute antwoordde ${gezond} en niet 200`
          : internDicht
            ? 'de opstelling antwoordt op de gezondheidsroute en de interne route weigert zonder sleutel'
            : `de interne route antwoordde ${intern} ZONDER sleutel; dat is een open deur`,
        bewijs: {
          health: gezond,
          intern_zonder_sleutel: intern,
          poort: 0,
          /* DE REGELS DIE DE OPSTELLING ZELF SCHREEF, zodat zij niet verdwijnen
             in een gedempte console maar in het bewijs van deze stap staan. */
          uitvoer_van_de_opstelling: opgevangen,
        },
      };
    } finally {
      await new Promise((klaar) => server.close(klaar));
    }
  },
};

/** 14 · Smoke tests — de benoemde set, en in droogloop werkelijk gedraaid. */
export const SMOKESET = Object.freeze([
  {
    pad: 'scripts/publiek-artefact.mjs',
    wat: 'geen enkel intern bestand komt in de publieke uitlevering terecht',
    draai_in_droogloop: true,
  },
  {
    pad: 'scripts/release/releasebranch.mjs',
    wat: 'de negen releasevoorwaarden op de boom',
    draai_in_droogloop: false,
  },
  {
    pad: 'scripts/release/herstelproef.mjs',
    wat: 'back-up én werkelijke terugzetting',
    draai_in_droogloop: false,
  },
]);

/**
 * De melding van stap 14 in droogloop, als zuivere functie.
 *
 * ════════ WAT MET OPZET NIET DRAAIT, HOORT IN DE ZICHTBARE REGEL ════════
 * GEMETEN OP 6 DECEMBER 2026, EN HET WAS EEN LEESFOUT VAN MIJN EIGEN STAP.
 * Zij zei "1 smoke(s) gedraaid, 0 gezakt, 0 niet gemeten" terwijl de set er
 * DRIE telt: `releasebranch.mjs` en `herstelproef.mjs` dragen
 * `draai_in_droogloop: false`, de eerste omdat zij de releasevoorwaarden op de
 * boom legt en de tweede omdat zij werkelijk terugzet. Beide uitsluitingen zijn
 * juist — maar de lezer zag GOED met nul niet-gemeten en kon daaruit alleen
 * opmaken dat de smokeset slaagde.
 *
 * De lijst stond al in `bewijs.niet_gedraaid`, en dat is niet genoeg: een stap
 * die niet is gedraaid heet NIET GEDRAAID mét reden, en dat hoort in de regel
 * die iemand leest. De uitslag verandert hier NIET door — een uitsluiting met
 * grond is geen fout — en juist daarom moet zij zichtbaar zijn in plaats van
 * weggerekend.
 *
 * ZUIVER, zodat een toets de formulering kan meten zonder de smokes te draaien;
 * die duren minuten en deze functie gaat over de woorden.
 */
export function smokeMelding({ gedraaid = [], gezakt = [], afgebroken = [], buitenDroogloop = [], totaal = 0 }) {
  const uitgesloten = buitenDroogloop.length
    ? ` ${buitenDroogloop.length} van ${totaal} draait met opzet niet in droogloop`
    : '';
  const waarom = buitenDroogloop.length
    ? ` NIET GEDRAAID, met opzet: ${buitenDroogloop.map((x) => `${x.pad} (${x.wat})`).join('; ')} `
      + '— deze vragen modus geautoriseerd.'
    : '';
  const kern = gezakt.length
    ? gezakt.map((g) => `${g.pad} → exitcode ${g.code}`).join('; ')
    : afgebroken.length
      ? afgebroken.map((g) => `${g.pad} is afgebroken`).join('; ')
      : 'elke in droogloop gedraaide smoke sluit af met exitcode 0';
  return {
    meting: `${gedraaid.length} smoke(s) gedraaid, ${gezakt.length} gezakt, `
      + `${afgebroken.length} afgebroken;${uitgesloten}`,
    grond: kern + waarom,
  };
}

const stapSmoke = {
  id: 'smoke', nr: 14, naam: 'smoke tests', verandert: false, terugdraai: null,
  meet({ wortel, modus }) {
    const ontbreekt = SMOKESET.filter((s) => !existsSync(join(wortel, s.pad))).map((s) => s.pad);
    if (ontbreekt.length > 0) {
      return {
        uitslag: false,
        meting: `${ontbreekt.length} van ${SMOKESET.length} smoke(s) bestaat niet`,
        grond: `benoemd maar niet aanwezig: ${ontbreekt.join(', ')}`,
        bewijs: { ontbreekt },
      };
    }
    if (modus === MODI.PREFLIGHT) {
      return {
        uitslag: true,
        meting: `${SMOKESET.length} smoke(s) benoemd en aanwezig; geen enkele gedraaid`,
        grond: 'een preflight draait geen smoke. Of zij SLAAGT is in deze modus NIET GEMETEN; '
          + 'draai --modus droogloop',
        bewijs: { set: SMOKESET.map((s) => s.pad), gedraaid: [] },
      };
    }
    const gedraaid = [];
    for (const s of SMOKESET.filter((x) => x.draai_in_droogloop)) {
      const p = draaiPoort([join(wortel, s.pad)], { wortel, tijdslimiet: TIJDSLIMIET.SMOKE_MS });
      gedraaid.push({ pad: s.pad, gemeten: p.gemeten, code: p.code, eindoordeel: p.eindoordeel });
    }
    const gezakt = gedraaid.filter((g) => g.gemeten && g.code !== 0);
    const nietGemeten = gedraaid.filter((g) => !g.gemeten);
    const buitenDroogloop = SMOKESET.filter((x) => !x.draai_in_droogloop);
    return {
      uitslag: nietGemeten.length > 0 ? null : gezakt.length === 0,
      ...smokeMelding({
        gedraaid, gezakt, afgebroken: nietGemeten, buitenDroogloop, totaal: SMOKESET.length,
      }),
      bewijs: { gedraaid, niet_gedraaid: buitenDroogloop.map((x) => x.pad) },
    };
  },
};

/** 15 · Rollbackvoorbereiding — elke veranderende handeling kan terug. */
const stapRollback = {
  id: 'rollbackvoorbereiding', nr: 15, naam: 'rollbackvoorbereiding', verandert: false, terugdraai: null,
  async meet({ wortel, handelingen }) {
    /* DE SCHERPSTE CONTROLE VAN DE HELE PROCEDURE, en zij gaat over de
       procedure zelf: elke handeling die iets verandert, moet zeggen hoe zij
       terug te draaien is. Komt er ooit een handeling bij zonder terugdraai,
       dan staat deze stap op FOUT — en dat is wat §24 vraagt met *"voorkom dat
       een gedeeltelijk uitgevoerde procedure een inconsistente
       productieomgeving achterlaat"*. Een belofte in een commentaar zou dat
       niet doen. */
    const lijst = handelingen || HANDELINGEN;
    const zonderWeg = lijst
      .filter((h) => h.verandert === true && typeof h.terugdraai !== 'function')
      .map((h) => h.id);

    const voorzieningen = [
      'scripts/release/herstelproef.mjs',
      'scripts/release/opslagbackup.mjs',
    ];
    const ontbrekend = voorzieningen.filter((p) => !existsSync(join(wortel, p)));

    return {
      uitslag: zonderWeg.length === 0 && ontbrekend.length === 0,
      meting: `${lijst.filter((h) => h.verandert).length} veranderende handeling(en), `
        + `${zonderWeg.length} zonder terugdraaiweg; ${voorzieningen.length - ontbrekend.length} van `
        + `${voorzieningen.length} herstelvoorziening(en) aanwezig`,
      grond: zonderWeg.length
        ? `${zonderWeg.join(', ')} verandert iets en noemt geen terugdraaiweg`
        : ontbrekend.length
          ? `herstelvoorziening ontbreekt: ${ontbrekend.join(', ')}`
          : 'elke veranderende handeling noemt een terugdraaiweg, en de herstelvoorzieningen bestaan',
      bewijs: { zonder_terugdraai: zonderWeg, voorzieningen, ontbrekend },
    };
  },
};

/** De vijftien onderdelen van §24, in de orde waarin die paragraaf ze noemt. */
export const STAPPEN = Object.freeze([
  stapPreflight,
  stapToegang,
  stapConfiguratie,
  stapReleasecommit,
  stapSecrets,
  stapLicentie,
  stapDatabase,
  stapMigratie,
  stapBackup,
  stapIntegratie,
  stapVlaggen,
  stapDeployment,
  stapGezondheid,
  stapSmoke,
  stapRollback,
]);

/* ============================================================================
   DE HANDELINGEN — ALLEEN IN MODUS `activering`, ELK MET EEN TERUGDRAAIWEG
   ----------------------------------------------------------------------------
   DEZE LIJST IS KORT MET OPZET. §24 vraagt een procedure die de
   productievoorbereiding CONTROLEERT; de handelingen die daarna volgen —
   pushen, uitrollen, een migratie toepassen — vragen een productiebevoegdheid
   die hier niet is en die deze procedure niet mag nemen.

   WAT ER WEL IN HOORT, is de handeling die §17 vraagt: de ene gecontroleerde
   releasebron VASTZETTEN, zodat er niet bij elke draai een nieuwe commit
   ontstaat en zodat een mens hem kan terugvinden. Dat is een LOKALE ref, nooit
   een push, en zij is terug te draaien.

   DEZE HANDELING IS NIET GEDRAAID. Zij vraagt modus `activering`, en die
   vraagt drie onafhankelijke factoren waarvan er in deze ronde geen enkele is
   gezet.
   ========================================================================== */
export const HANDELINGEN = Object.freeze([
  {
    id: 'releasetak-vastzetten',
    naam: 'de ene gecontroleerde releasebron als LOKALE ref vastzetten (§17)',
    verandert: true,
    /* `maakTakFn` IS INJECTEERBAAR, en dat is geen nettigheid. Zonder die haak
       zou de enige manier om deze handeling te toetsen zijn: haar werkelijk
       laten draaien, en dan zet een toets een ref neer in een repository met
       tientallen werkbomen. Met de haak is de handeling te meten zonder dat er
       iets gebeurt. */
    async meet({ releasebron, maakTakFn = null }) {
      if (!releasebron || releasebron.goedgekeurd !== true || !releasebron.sha) {
        return {
          uitslag: false,
          meting: 'er is geen goedgekeurde releasebron',
          grond: 'een ref op een niet-goedgekeurde bron zou precies de onveilige historie vastzetten '
            + 'die §17 uitsluit',
        };
      }
      const naam = releasebron.takvoorstel || `release/schoon-${releasebron.boom.slice(0, 12)}`;
      /* GEEN BESTAANDE REF OVERSCHRIJVEN. `schonebranch.maakTak()` weigert dat
         al, en die weigering wordt hier niet nagemaakt maar gebruikt. */
      const maak = maakTakFn || (await import('./release/schonebranch.mjs')).maakTak;
      const r = maak(naam, releasebron.sha);
      return {
        uitslag: r.ok === true,
        meting: r.ok ? `lokale ref ${naam} → ${releasebron.sha.slice(0, 12)} (NIET gepusht)` : r.waarom,
        grond: r.ok
          ? 'er is een LOKALE ref gezet en niets gepusht, gemerged of uitgerold'
          : r.waarom,
        bewijs: { ref: naam, commit: releasebron.sha },
      };
    },
    /* DE TERUGDRAAIWEG. Zij verwijdert UITSLUITEND een ref die nog precies op
       de commit van deze handeling staat. Wijst hij ergens anders naar, dan
       heeft iemand anders hem verplaatst, en dan is hem weghalen geen
       terugdraaien maar iets kapotmaken. */
    async terugdraai({ releasebron, gitFn = git, wortel = WORTEL }) {
      const naam = releasebron?.takvoorstel || `release/schoon-${String(releasebron?.boom || '').slice(0, 12)}`;
      const huidig = gitFn(['rev-parse', '--verify', '--quiet', `refs/heads/${naam}`], wortel);
      if (!huidig.ok || huidig.uit.length === 0) {
        return { uitslag: true, meting: `de ref ${naam} bestaat niet (meer); er is niets terug te draaien` };
      }
      if (releasebron?.sha && huidig.uit !== releasebron.sha) {
        return {
          uitslag: false,
          meting: `de ref ${naam} wijst naar ${huidig.uit.slice(0, 12)} en niet naar `
            + `${releasebron.sha.slice(0, 12)}; hij wordt NIET verwijderd`,
        };
      }
      const weg = gitFn(['branch', '-D', naam], wortel);
      return {
        uitslag: weg.ok,
        meting: weg.ok ? `de lokale ref ${naam} is verwijderd` : weg.fout,
      };
    },
  },
]);

/* ============================================================================
   DE MOTOR
   ========================================================================== */

/** De invoervingerafdruk van een stap: waar hangt zijn uitkomst van af. */
export function vingerafdrukVan(stap, ctx) {
  const h = createHash('sha256');
  h.update(`${stap.id}\n`);
  h.update(`${ctx.modus}\n`);
  /* DE BOOM EN NIET DE COMMIT. Gemeten: twee bouwen van dezelfde werkboom
     geven dezelfde boom en een andere commit, omdat commit-tree de klok
     meeneemt. Een vingerafdruk op de commit zou bij elke draai veranderen en
     daarmee elke stap opnieuw laten uitvoeren — precies het tegendeel van
     idempotent. */
  h.update(`${ctx.releasebron?.boom || 'geen-bron'}\n`);
  return h.digest('hex').slice(0, 16);
}

/**
 * Ruimt een onderbroken vorige draai op.
 *
 * DIT IS DE KERN VAN §24's TWEEDE EIS. Een stand `BEZIG` betekent dat een
 * vorige draai is afgebroken terwijl die stap liep. Er zijn drie gevallen en
 * zij worden niet op één hoop gegooid:
 *
 *   · de stap VERANDERT NIETS      → er kan niets half zijn gedaan; de regel
 *                                    wordt opgeruimd als AFGEBROKEN_ZONDER_GEVOLG;
 *   · de stap verandert iets en
 *     heeft een terugdraaiweg      → die wordt eerst gelopen; de regel komt op
 *                                    TERUGGEDRAAID;
 *   · de stap verandert iets en
 *     heeft GEEN terugdraaiweg     → de procedure WEIGERT te beginnen. Doorgaan
 *                                    zou bouwen op een toestand waarvan niemand
 *                                    weet of zij half is.
 */
export async function herstelOnderbreking({ journaal, stappen, ctx }) {
  const alles = journaal.alles();
  const opgeruimd = [];
  const teruggedraaid = [];
  const vastgelopen = [];

  for (const [id, regel] of Object.entries(alles)) {
    if (regel?.stand !== STAND.BEZIG) continue;
    const stap = stappen.find((s) => s.id === id);
    if (!stap) {
      /* EEN REGEL ZONDER STAP is een journaal van een andere versie van deze
         procedure. Hem stil weggooien zou een afgebroken handeling kunnen
         verbergen, dus blijft hij staan en loopt de procedure vast. */
      vastgelopen.push({ id, waarom: 'het journaal draagt een onderbroken stap die deze procedure niet kent' });
      continue;
    }
    if (stap.verandert !== true) {
      journaal.schrijf(id, { stand: STAND.AFGEBROKEN_ZONDER_GEVOLG });
      opgeruimd.push(id);
      continue;
    }
    if (typeof stap.terugdraai !== 'function') {
      vastgelopen.push({ id, waarom: 'deze handeling verandert iets en draagt geen terugdraaiweg' });
      continue;
    }
    const t = await stap.terugdraai(ctx);
    if (t?.uitslag === true) {
      journaal.schrijf(id, { stand: STAND.TERUGGEDRAAID, meting: t.meting ?? null });
      teruggedraaid.push(id);
    } else {
      vastgelopen.push({ id, waarom: t?.meting || 'de terugdraaiweg slaagde niet' });
    }
  }

  return {
    ok: vastgelopen.length === 0,
    opgeruimd,
    teruggedraaid,
    vastgelopen,
  };
}

/**
 * Draait de procedure.
 *
 * @param {object}   o
 * @param {string}   o.modus      een van MODI
 * @param {Array}    o.stappen    standaard de vijftien van §24
 * @param {Array}    o.handelingen standaard de veranderende handelingen
 * @param {object}   o.ctx        wortel, omgeving, releasebron, …
 * @param {object}   o.journaal   nieuwJournaal(), in het geheugen of op schijf
 */
export async function draai({
  modus,
  stappen = STAPPEN,
  handelingen = HANDELINGEN,
  ctx = {},
  journaal = nieuwJournaal(),
  alleen = null,
} = {}) {
  if (!Object.values(MODI).includes(modus)) {
    throw new Error(`draai() is zonder geldige modus aangeroepen: ${String(modus)}`);
  }
  const volledigeCtx = { wortel: WORTEL, omgeving: {}, ...ctx, modus, handelingen };

  /* IN ROLLBACK DRAAIT GEEN ENKELE CONTROLE EN GEEN ENKELE HANDELING VOORUIT.
     Deze modus doet precies één ding: terugdraaien wat het journaal als
     gedaan heeft genoteerd, in omgekeerde orde. */
  if (modus === MODI.ROLLBACK) {
    return rollback({ handelingen, ctx: volledigeCtx, journaal });
  }

  const herstel = await herstelOnderbreking({
    journaal,
    stappen: [...stappen, ...handelingen],
    ctx: volledigeCtx,
  });
  if (!herstel.ok) {
    return {
      modus,
      geweigerd: true,
      herstel,
      regels: [],
      eindstand: null,
      samenvatting: { goed: 0, fout: 0, niet_gemeten: 0, overgeslagen: 0 },
      grond: 'er staat een onderbroken stap in het journaal die niet is terug te draaien; de '
        + 'procedure begint niet. Doorgaan zou bouwen op een toestand waarvan niemand weet of zij '
        + 'half is',
    };
  }

  const telijst = [...stappen, ...handelingen];
  const regels = [];

  for (const stap of telijst) {
    if (alleen !== null && stap.id !== alleen) continue;

    /* DE HARDE GRENS TUSSEN DE MODI. Een veranderende stap wordt in een
       LEESmodus niet uitgevoerd — niet "hij doet niets", maar hij wordt niet
       AANGEROEPEN. Dat is het verschil tussen een vlag en een grens. */
    if (stap.verandert === true && !SCHRIJFMODI.includes(modus)) {
      journaal.schrijf(stap.id, { stand: STAND.OVERGESLAGEN_MODUS });
      regels.push({
        id: stap.id,
        nr: stap.nr ?? null,
        naam: stap.naam,
        verandert: true,
        stand: STAND.OVERGESLAGEN_MODUS,
        uitslag: null,
        meting: `niet uitgevoerd: deze handeling verandert iets en modus ${modus} is read-only`,
        grond: 'de geautoriseerde activering is gebouwd en wordt niet gedraaid (§24)',
      });
      continue;
    }

    const vingerafdruk = vingerafdrukVan(stap, volledigeCtx);
    const eerder = journaal.lees(stap.id);
    if (eerder?.stand === STAND.GEREED && eerder.vingerafdruk === vingerafdruk) {
      regels.push({
        id: stap.id,
        nr: stap.nr ?? null,
        naam: stap.naam,
        verandert: stap.verandert === true,
        stand: STAND.AL_GEREED,
        uitslag: eerder.uitslag ?? null,
        meting: eerder.meting ?? 'eerder al gereed met dezelfde invoer; niet opnieuw uitgevoerd',
        grond: 'idempotentie: dezelfde invoervingerafdruk, dus deze stap wordt niet herhaald',
      });
      continue;
    }

    journaal.schrijf(stap.id, { stand: STAND.BEZIG, vingerafdruk });
    let uit;
    try {
      uit = await stap.meet(volledigeCtx);
    } catch (e) {
      journaal.schrijf(stap.id, { stand: STAND.MISLUKT, vingerafdruk, uitslag: false });
      regels.push({
        id: stap.id,
        nr: stap.nr ?? null,
        naam: stap.naam,
        verandert: stap.verandert === true,
        stand: STAND.MISLUKT,
        uitslag: false,
        meting: 'de stap viel om',
        grond: e.message,
      });
      continue;
    }
    journaal.schrijf(stap.id, {
      stand: STAND.GEREED, vingerafdruk, uitslag: uit.uitslag ?? null, meting: uit.meting ?? null,
    });
    regels.push({
      id: stap.id,
      nr: stap.nr ?? null,
      naam: stap.naam,
      verandert: stap.verandert === true,
      stand: STAND.GEREED,
      uitslag: uit.uitslag ?? null,
      meting: uit.meting ?? null,
      grond: uit.grond ?? null,
      bewijs: uit.bewijs ?? null,
    });
  }

  return {
    modus,
    geweigerd: false,
    herstel,
    regels,
    eindstand: eindstandVan(regels, modus),
    samenvatting: {
      goed: regels.filter((r) => r.uitslag === true).length,
      fout: regels.filter((r) => r.uitslag === false).length,
      niet_gemeten: regels.filter((r) => r.uitslag === null && r.stand !== STAND.OVERGESLAGEN_MODUS).length,
      overgeslagen: regels.filter((r) => r.stand === STAND.OVERGESLAGEN_MODUS).length,
    },
  };
}

/**
 * De vingerafdruk van de eindstand.
 *
 * TWEE KEER DRAAIEN MOET DEZELFDE WAARDE GEVEN. Er gaat daarom NIETS in wat
 * per draai verandert: geen tijdstempel, geen duur, geen tekst die een getal
 * uit de machine draagt. Alleen de modus en per stap het paar van sleutel en
 * uitslag — want dat is wat "dezelfde eindstand" betekent.
 */
export function eindstandVan(regels, modus) {
  const h = createHash('sha256');
  h.update(`modus=${modus}\n`);
  for (const r of [...regels].sort((a, b) => a.id.localeCompare(b.id))) {
    h.update(`${r.id}=${r.uitslag === null ? 'NIET_GEMETEN' : String(r.uitslag)}\n`);
  }
  return h.digest('hex');
}

/**
 * Draait terug wat het journaal als GEREED heeft genoteerd, in omgekeerde orde.
 *
 * ALLEEN VERANDERENDE HANDELINGEN. Een controle heeft niets veranderd en is
 * dus niet terug te draaien; haar regel in het journaal wordt gelaten zoals
 * zij is, zodat zichtbaar blijft wat er is gemeten.
 */
export async function rollback({ handelingen = HANDELINGEN, ctx = {}, journaal = nieuwJournaal() } = {}) {
  const regels = [];
  for (const h of [...handelingen].reverse()) {
    if (h.verandert !== true) continue;
    const eerder = journaal.lees(h.id);
    if (!eerder || ![STAND.GEREED, STAND.BEZIG, STAND.MISLUKT].includes(eerder.stand)) {
      regels.push({
        id: h.id,
        naam: h.naam,
        uitslag: null,
        stand: 'NIETS_TE_DOEN',
        meting: `het journaal noteert ${eerder?.stand || 'niets'} voor deze handeling`,
      });
      continue;
    }
    if (typeof h.terugdraai !== 'function') {
      regels.push({
        id: h.id, naam: h.naam, uitslag: false, stand: 'GEEN_WEG',
        meting: 'deze handeling draagt geen terugdraaiweg',
      });
      continue;
    }
    const t = await h.terugdraai(ctx);
    journaal.schrijf(h.id, { stand: t?.uitslag === true ? STAND.TERUGGEDRAAID : STAND.MISLUKT });
    regels.push({
      id: h.id, naam: h.naam, uitslag: t?.uitslag ?? null,
      stand: t?.uitslag === true ? STAND.TERUGGEDRAAID : STAND.MISLUKT,
      meting: t?.meting ?? null,
    });
  }
  return {
    modus: MODI.ROLLBACK,
    geweigerd: false,
    herstel: { ok: true, opgeruimd: [], teruggedraaid: [], vastgelopen: [] },
    regels,
    eindstand: eindstandVan(regels, MODI.ROLLBACK),
    samenvatting: {
      goed: regels.filter((r) => r.uitslag === true).length,
      fout: regels.filter((r) => r.uitslag === false).length,
      niet_gemeten: regels.filter((r) => r.uitslag === null).length,
      overgeslagen: 0,
    },
  };
}

export default draai;
