#!/usr/bin/env node
/* ============================================================================
   §19 — DE DERTIEN HARDE EINDCRITERIA, ELK DOOR EEN BESTAANDE POORT GEMETEN
   ----------------------------------------------------------------------------
   De Functional Completion Order noemt dertien criteria waaraan de volgende
   oplevering moet voldoen, en sluit af met: *"Geen algemene PASS zolang
   zelfstandig oplosbare essentiële functionaliteit ontbreekt."*

   Dit script is het enige instrument dat die dertien in één uitslag zet. Het
   MEET NIETS ZELF. Elk criterium wordt beantwoord door een poort die al
   bestaat, en dat is met opzet: een dertiende meetinstrument naast twaalf
   bestaande zou een eigen waarheid maken, en twee waarheden over hetzelfde zijn
   erger dan één.

   ────────────────────── DRIE WAARDEN, NOOIT TWEE ────────────────────────────
   GEHAALD · NIET_GEHAALD · NIET_GEMETEN

   Dat derde is de reden dat dit script bestaat in plaats van een document. Een
   criterium waarvan de poort niet draait, is NIET GEMETEN — en dat is iets
   anders dan gehaald. Deze repository heeft deze week twaalf keer gezien wat
   er gebeurt als die twee door elkaar lopen: een groene uitslag die niets meet.

   Bij NIET_GEHAALD hoort de EXACTE externe afhankelijkheid of harde technische
   limiet, want §19 vraagt die letterlijk. "Nog niet af" is geen grond.

   ──────────────── WAAROM EEN CRITERIUM GEEN POORT MAG MISSEN ────────────────
   Elk criterium noemt het commando dat hem beantwoordt. Bestaat dat commando
   niet, dan is het criterium NIET_GEMETEN met die reden — en niet stil groen.
   Dat is de val die `poort-met-ontbrekende-meethaak` heet en die hier al een
   keer is dichtgelopen.

   Draaien: node scripts/release/eindcriteria.mjs [--json] [--snel]
   `--snel` slaat de criteria over die minuten kosten, en meldt ze als
   NIET_GEMETEN met die reden. Nooit als gehaald.
   ========================================================================== */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '../..');

export const STAND = Object.freeze({
  GEHAALD: 'GEHAALD',
  NIET_GEHAALD: 'NIET_GEHAALD',
  NIET_GEMETEN: 'NIET_GEMETEN',
});

/**
 * De dertien criteria van §19, in de volgorde van de order.
 *
 * `poort` is het commando dat hem beantwoordt; `traag` zegt of hij minuten
 * kost. `beoordeel` krijgt de uitvoer en de exitcode en geeft een stand met een
 * grond. Een criterium zonder `poort` bestaat niet in deze lijst — dan is het
 * geen criterium maar een hoop.
 */
export const CRITERIA = [
  {
    nr: 1,
    criterium: 'Nul zelfstandig uitvoerbare gedeeltelijke requirements',
    poort: ['docs/strategisch-dossier/gedeeltelijk.mjs', '--json'],
    traag: false,
    beoordeel: (uit) => {
      const d = leesJson(uit);
      if (!d) return [STAND.NIET_GEMETEN, 'de classificatie gaf geen leesbare JSON'];
      if (d.zelf_uitvoerbaar === 0) {
        return [STAND.GEHAALD, `${d.gedeeltelijk} gedeeltelijk, alle buiten eigen bereik`];
      }
      const namen = (d.regels || []).filter((r) => r.zelf_uitvoerbaar).map((r) => r.id);
      return [STAND.NIET_GEHAALD,
        `${d.zelf_uitvoerbaar} van de ${d.gedeeltelijk} zijn zelf uitvoerbaar: ${namen.join(', ')}`];
    },
  },
  {
    nr: 2,
    criterium: 'Volledige verantwoording van de 303 geïdentificeerde gaten',
    /* HET PAD IS OP 5 DECEMBER GECORRIGEERD. Dit criterium noemde
       `docs/strategisch-dossier/gaten/verantwoording.mjs` en stond daarom op
       NIET GEMETEN. Het pakket dat die poort bouwde, zette hem één map hoger:
       `docs/strategisch-dossier/verantwoording.mjs`. Een criterium dat naar een
       bestand wijst dat niet bestaat, is geen gat in het werk maar een gat in
       de verwijzing — en het verschil hoort te blijken. */
    poort: ['docs/strategisch-dossier/verantwoording.mjs', '--json'],
    traag: false,
    beoordeel: (uit, code, bestaat) => {
      if (!bestaat) {
        return [STAND.NIET_GEMETEN,
          'er is geen poort die de 303 gaten verantwoordt. §5 vraagt per gat een classificatie uit '
          + 'vijf standen; zonder meetinstrument is dat een document dat stil veroudert'];
      }
      const d = leesJson(uit);
      if (!d) return [STAND.NIET_GEMETEN, 'de verantwoording gaf geen leesbare JSON'];
      if (typeof d.gaten !== 'number' || typeof d.verantwoord !== 'number') {
        return [STAND.NIET_GEMETEN, 'de verantwoording noemt geen aantal gaten en verantwoorde gaten'];
      }
      /* En niet alleen het AANTAL: een verantwoording met interne
         tegenstrijdigheden verantwoordt niets. De poort houdt die zelf bij. */
      const scheef = (d.tegenstrijdig?.length ?? 0) + (d.zonder_bewijs?.length ?? 0);
      if (d.verantwoord !== d.gaten) {
        return [STAND.NIET_GEHAALD, `${d.gaten - d.verantwoord} van de ${d.gaten} gaten zijn niet verantwoord`];
      }
      if (scheef > 0) {
        return [STAND.NIET_GEHAALD,
          `alle ${d.gaten} gaten zijn verantwoord, maar ${scheef} regel(s) zijn tegenstrijdig of `
          + 'dragen geen bewijs'];
      }
      return [STAND.GEHAALD,
        `${d.verantwoord} van ${d.gaten} verantwoord over ${d.clusters} clusters, `
        + `${d.sondes_gedraaid} sondes gedraaid waarvan ${d.sondes_waar} waar`];
    },
  },
  {
    nr: 3,
    criterium: 'Nul zelfstandig uitvoerbare openstaande gaten',
    poort: ['docs/strategisch-dossier/verantwoording.mjs', '--json'],
    traag: false,
    beoordeel: (uit, code, bestaat) => {
      if (!bestaat) return [STAND.NIET_GEMETEN, 'zie criterium 2: de poort bestaat niet'];
      const d = leesJson(uit);
      if (!d) return [STAND.NIET_GEMETEN, 'de verantwoording gaf geen leesbare JSON'];
      if (typeof d.open !== 'number') {
        return [STAND.NIET_GEMETEN, 'de verantwoording telt geen open gaten'];
      }
      /* OPEN IS NIET HETZELFDE ALS ZELF UITVOERBAAR. De poort onderscheidt
         EXTERN_GEBLOKKEERD en BELEGD_BIJ_ANDER_PAKKET van een gat dat hier en nu
         te doen is; alleen dat laatste valt onder dit criterium. Telt de poort
         die klasse niet apart, dan is het criterium NIET GEMETEN en niet
         gehaald. */
      const perKlasse = d.per_klasse || {};
      const belegd = perKlasse.BELEGD_BIJ_ANDER_PAKKET ?? null;
      const extern = perKlasse.EXTERN_GEBLOKKEERD ?? null;
      if (belegd === null || extern === null) {
        return [STAND.NIET_GEMETEN,
          `${d.open} gaten staan open; de poort telt BELEGD_BIJ_ANDER_PAKKET of `
          + 'EXTERN_GEBLOKKEERD niet apart, dus is niet te zeggen hoeveel daarvan zelf '
          + 'uitvoerbaar zijn'];
      }
      /* ZELF UITVOERBAAR = open MIN belegd MIN extern. De eerste versie trok
         alleen `belegd` af en meldde daarom 22 zelf uitvoerbare gaten terwijl
         dezelfde regel erachter zei dat alle 22 extern geblokkeerd zijn — een
         uitslag die zichzelf tegensprak. Gemeten: 70 open = 48 belegd + 22
         extern, dus nul zelf uitvoerbaar. */
      const zelf = d.open - belegd - extern;
      return zelf <= 0
        ? [STAND.GEHAALD,
          `${d.open} open, waarvan ${belegd} belegd bij een ander pakket van deze ronde en `
          + `${extern} aantoonbaar extern geblokkeerd — nul zelf uitvoerbaar`]
        : [STAND.NIET_GEHAALD,
          `${zelf} van de ${d.open} open gaten zijn zelf uitvoerbaar (${belegd} belegd, `
          + `${extern} extern)`];
    },
  },
  {
    nr: 4,
    criterium: 'Alle negen commerciële ingangen end-to-end getest',
    poort: ['scripts/qa/negen-oplossingen.mjs', '--json'],
    traag: false,
    beoordeel: (uit) => {
      const d = leesJson(uit);
      if (!d) return [STAND.NIET_GEMETEN, 'de §18-poort gaf geen leesbare JSON'];
      if (d.met_dekkingsgat === 0) return [STAND.GEHAALD, `${d.aantal} ingangen, alle gedekt`];
      const namen = (d.uitslagen || []).filter((u) => u.dekkingsgat?.length).map((u) => u.url);
      return [STAND.NIET_GEHAALD,
        `${d.met_dekkingsgat} van de ${d.aantal} ingangen is nooit end-to-end doorlopen: ${namen.join(', ')}`];
    },
  },
  {
    nr: 5,
    criterium: 'Alle zelfstandig oplosbare commerciële dekkingsgaten gesloten',
    poort: ['scripts/qa/negen-oplossingen.mjs', '--json'],
    traag: false,
    beoordeel: (uit) => {
      const d = leesJson(uit);
      if (!d) return [STAND.NIET_GEMETEN, 'de §18-poort gaf geen leesbare JSON'];
      /* Een DEFECT is zelf oplosbaar; een dekkingsgat vraagt een klanttype en
         een bewuste uitzondering is een directiebesluit. Alleen het eerste
         valt onder dit criterium. */
      if (d.met_defect === 0) return [STAND.GEHAALD, 'geen enkele ingang draagt een defect'];
      const namen = (d.uitslagen || []).filter((u) => u.fout?.length).map((u) => `${u.url} (${u.fout.join(', ')})`);
      return [STAND.NIET_GEHAALD, `${d.met_defect} ingangen met een defect: ${namen.join('; ')}`];
    },
  },
  {
    nr: 6,
    criterium: 'Alle zelfstandig beslisbare directiebesluiten afgehandeld',
    poort: ['docs/strategisch-dossier/gedeeltelijk.mjs', '--json'],
    traag: false,
    beoordeel: (uit) => {
      const d = leesJson(uit);
      if (!d) return [STAND.NIET_GEMETEN, 'de classificatie gaf geen leesbare JSON'];
      const besluiten = (d.regels || []).filter((r) => r.reden === 'ONTWERPBESLUIT');
      if (besluiten.length === 0) {
        return [STAND.GEHAALD, 'geen enkel requirement wacht nog op een ontwerpbesluit'];
      }

      /* ======================================================================
         §8 ZEGT: bij een veilige, omkeerbare technische keuze kies je zelf; bij
         een keuze die dat niet is, "bereid alles voorbereidbaar voor en isoleer
         uitsluitend de externe activering".

         DE EERSTE VERSIE VAN DEZE BEOORDELING GAF HIER NIET_GEMETEN, met de
         grond dat de poort niet kan wegen of een besluit zelf beslisbaar was.
         Dat was eerlijk maar het hield het criterium permanent onbeantwoord
         zodra er één ontwerpbesluit overbleef — en op 5 december 2026 gebeurde
         dat: RPT-02 kwam op ONTWERPBESLUIT te staan en dit criterium sloeg om
         van GEHAALD naar NIET GEMETEN zonder dat er iets slechter was geworden.

         DE WEGING HOEFT DEZE POORT OOK NIET TE MAKEN. §77 maakt haar meetbaar:
         de directie-actielijst mag UITSLUITEND werkzaamheden dragen die
         aantoonbaar niet zelfstandig konden worden uitgevoerd — *"Verwijder alle
         taken die zelfstandig uitgevoerd konden worden."* Staat een besluit
         daar, dan is de weging GEDAAN en vastgelegd met een grond; staat het er
         niet, dan wacht het requirement op iets wat nergens is voorbereid, en
         dat is een echte bevinding en geen onmeetbaarheid.

         AFGEHANDELD betekent hier dus VOORBEREID EN GEÏSOLEERD, niet BESLOTEN.
         Een besluit nemen is niet aan deze repository; het voorbereiden wel. */
      const lijstPad = join(WORTEL, 'docs', 'strategisch-dossier', 'directie-actielijst.md');
      if (!existsSync(lijstPad)) {
        return [STAND.NIET_GEMETEN,
          `${besluiten.length} requirement(s) wachten op een ontwerpbesluit `
          + `(${besluiten.map((b) => b.id).join(', ')}), en docs/strategisch-dossier/`
          + 'directie-actielijst.md bestaat niet — dan is niet vast te stellen of zij zijn '
          + 'voorbereid'];
      }
      /* ──────── EEN VERMELDING IS GEEN VOORBEREIDING, EN DAT VERSCHIL BEET ────
         De eerste versie van deze controle deed `lijst.includes(b.id)`. Binnen
         het uur gaf zij een VALSE POSITIEVE: AUT-05 kwam op ONTWERPBESLUIT te
         staan en werd meteen als voorbereid gelezen, omdat "AUT-05" in actie A7
         voorkomt — in het veld *Afhankelijke functionaliteit*, als
         AFHANKELIJKHEID en niet als onderwerp. Er was geen actie voor AUT-05.

         Een vrije tekst doorzoeken op een id telt elke vermelding mee: een
         afhankelijkheid, een verwijzing, een zin die zegt dat iets NIET nodig
         is. Daarom draagt elke actie nu een expliciet veld `**Requirement.**`
         met de id's die zij afhandelt, en zoekt deze controle daarop. Zo is
         'voorbereid' een verklaring die iemand heeft opgeschreven en niet een
         toevallige woordtreffer. */
      const lijst = readFileSync(lijstPad, 'utf8');
      const afgehandeld = new Set();
      for (const m of lijst.matchAll(/^\*\*Requirement\.\*\*\s*(.+)$/gm)) {
        for (const id of m[1].split(/[,\s]+/)) if (id.trim()) afgehandeld.add(id.trim());
      }
      if (afgehandeld.size === 0) {
        return [STAND.NIET_GEMETEN,
          'geen enkele actie in de directie-actielijst draagt een veld **Requirement.**; dan is '
          + 'niet vast te stellen welk besluit bij welk requirement hoort, en een vrije '
          + 'tekstzoekactie op een id telt ook een afhankelijkheid mee'];
      }
      const zonder = besluiten.filter((b) => !afgehandeld.has(b.id));
      if (zonder.length) {
        return [STAND.NIET_GEHAALD,
          `${zonder.length} van ${besluiten.length} ontwerpbesluit(en) staan NIET in de `
          + `directie-actielijst: ${zonder.map((b) => b.id).join(', ')}. Een requirement dat op een `
          + 'besluit wacht dat nergens is voorbereid, is niet afgehandeld — §8 vraagt alles '
          + 'voorbereidbaar voorbereid en uitsluitend de beslissing geïsoleerd'];
      }
      return [STAND.GEHAALD,
        `${besluiten.length} ontwerpbesluit(en) (${besluiten.map((b) => b.id).join(', ')}) staan als `
        + 'actie in de directie-actielijst, met hun opties en gevolgen. Afgehandeld betekent hier '
        + 'VOORBEREID EN GEÏSOLEERD, niet besloten: een besluit nemen is niet aan deze repository'];
    },
  },
  {
    nr: 7,
    criterium: 'Volledige commerciële keten geïntegreerd',
    poort: ['scripts/demonstratie.mjs', '--controleer'],
    traag: true,
    beoordeel: (uit, code) => (code === 0
      ? [STAND.GEHAALD, 'de demonstratie draait de keten over de draaiende opstelling']
      : [STAND.NIET_GEHAALD, `de demonstratie gaf exitcode ${code}`]),
  },
  {
    nr: 8,
    criterium: 'Authority Engine operationeel binnen beschikbare bronrechten',
    poort: ['scripts/authority/maak-producten.mjs', '--controle'],
    traag: false,
    beoordeel: (uit, code, bestaat) => {
      if (!bestaat) return [STAND.NIET_GEMETEN, 'scripts/authority/maak-producten.mjs bestaat niet'];
      return code === 0
        ? [STAND.GEHAALD, 'de productenpoort staat op PASS']
        : [STAND.NIET_GEHAALD, `de productenpoort gaf exitcode ${code}`];
    },
  },
  {
    nr: 9,
    criterium: 'Automatische actualisatie operationeel',
    poort: ['scripts/sync/scheduler/ketenproef.mjs'],
    traag: true,
    beoordeel: (uit, code, bestaat) => {
      if (!bestaat) return [STAND.NIET_GEMETEN, 'scripts/sync/scheduler/ketenproef.mjs bestaat niet'];
      /* De ketenproef meldde eerder 9 PASS, 1 NAAD, 0 GAT. Een NAAD is geen
         gat: de keten loopt, maar één schakel is niet volledig gemeten. Dat
         onderscheid hoort in de uitslag te blijven. */
      const naad = /(\d+)\s+NAAD/.exec(uit);
      const gat = /(\d+)\s+GAT/.exec(uit);
      if (code !== 0) return [STAND.NIET_GEHAALD, `de ketenproef gaf exitcode ${code}`];
      if (gat && Number(gat[1]) > 0) return [STAND.NIET_GEHAALD, `${gat[1]} GAT in de keten`];
      if (naad && Number(naad[1]) > 0) {
        return [STAND.NIET_GEMETEN, `${naad[1]} NAAD: de keten loopt, maar een schakel is niet volledig gemeten`];
      }
      return [STAND.GEHAALD, 'de ketenproef meldt geen naad en geen gat'];
    },
  },
  {
    nr: 10,
    criterium: 'Veilige releasebranch',
    poort: ['scripts/release/releasebranch.mjs', '--json'],
    traag: false,
    beoordeel: (uit, code) => (code === 0
      ? [STAND.GEHAALD, 'de negen controles van §58 staan op GOED']
      : [STAND.NIET_GEHAALD, `de releasebranchpoort gaf exitcode ${code}`]),
  },
  {
    nr: 11,
    criterium: 'Geen kritieke zelfstandig oplosbare beveiligingsbevindingen',
    poort: ['intelligence/ops/geheimenscan.mjs'],
    traag: false,
    beoordeel: (uit, code) => {
      if (code !== 0) return [STAND.NIET_GEHAALD, 'de geheimenscan staat op FAIL'];
      /* De geheimenscan dekt de GEVOLGDE bestanden. De HISTORIE is V7 en V12 en
         valt onder criterium 10; dit criterium zegt daar niets over, en dat
         hoort erbij te staan. */
      return [STAND.GEHAALD,
        'geen credentialvorm in de gevolgde bestanden. Dit zegt NIETS over de historie: '
        + 'die staat in V7 en V12 en valt onder criterium 10'];
    },
  },
  {
    nr: 12,
    criterium: 'Volledige relevante eindacceptatie',
    poort: ['scripts/toets.mjs'],
    traag: true,
    beoordeel: (uit, code) => {
      const fail = /^ℹ fail (\d+)$/m.exec(uit);
      const pass = /^ℹ pass (\d+)$/m.exec(uit);
      if (!fail || !pass) return [STAND.NIET_GEMETEN, 'de suite gaf geen leesbare telling'];
      return Number(fail[1]) === 0
        ? [STAND.GEHAALD, `${pass[1]} geslaagd, 0 gefaald`]
        : [STAND.NIET_GEHAALD, `${fail[1]} gefaalde toets(en)`];
    },
  },
  {
    nr: 13,
    criterium: 'Reproduceerbare oplevering vanuit de definitieve commit',
    poort: ['scripts/oplevering.mjs', '--droog'],
    traag: false,
    beoordeel: (uit, code) => {
      /* `--droog` stopt op de werkboomcontrole. Een schone boom is de
         VOORWAARDE voor reproduceerbaarheid, niet het bewijs ervan: dat laatste
         staat in `oplevering.json` na een volle run. Daarom GEHAALD alleen op de
         voorwaarde, met die grens erbij. */
      if (/GESTOPT — de werkboom is niet schoon/.test(uit)) {
        return [STAND.NIET_GEHAALD, 'de werkboom is niet schoon; een pakket uit een bewegende boom is niet reproduceerbaar'];
      }
      return [STAND.GEHAALD,
        'de werkboom is schoon. Of de VOLLE run reproduceerbaar is, staat in '
        + 'uitvoer/oplevering/oplevering.json na `node scripts/oplevering.mjs`'];
    },
  },
];

function leesJson(uit) {
  /* De eerste `{` tot de laatste `}`: een script kan een regel log vóór zijn
     JSON zetten, en dan is `JSON.parse` op de hele uitvoer onnodig streng. */
  const a = uit.indexOf('{');
  const b = uit.lastIndexOf('}');
  if (a === -1 || b <= a) return null;
  try {
    return JSON.parse(uit.slice(a, b + 1));
  } catch {
    return null;
  }
}

export function meetCriterium(c, { snel = false } = {}) {
  const script = c.poort[0];
  const bestaat = existsSync(resolve(WORTEL, script));
  if (!bestaat) {
    const [stand, grond] = c.beoordeel('', null, false);
    return { ...kern(c), stand, grond, poort: c.poort.join(' '), gedraaid: false };
  }
  if (snel && c.traag) {
    return {
      ...kern(c),
      stand: STAND.NIET_GEMETEN,
      grond: `--snel: deze poort kost minuten en is NIET gedraaid. Dat is geen uitspraak over het criterium`,
      poort: c.poort.join(' '),
      gedraaid: false,
    };
  }
  const r = spawnSync(process.execPath, c.poort, {
    cwd: WORTEL, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, timeout: 1800000,
  });
  const uit = `${r.stdout || ''}\n${r.stderr || ''}`;
  /* EEN TIJDSLIMIET IS GEEN UITSLAG. `spawnSync` geeft dan status null, en dat
     is iets anders dan een niet-nul exitcode: de poort heeft niets gezegd. */
  if (r.status === null) {
    return {
      ...kern(c),
      stand: STAND.NIET_GEMETEN,
      grond: `de poort gaf geen exitcode (tijdslimiet of signaal): ${r.error?.message || 'geen reden'}`,
      poort: c.poort.join(' '),
      gedraaid: true,
    };
  }
  const [stand, grond] = c.beoordeel(uit, r.status, true);
  return { ...kern(c), stand, grond, poort: c.poort.join(' '), gedraaid: true };
}

function kern(c) {
  return { nr: c.nr, criterium: c.criterium, traag: c.traag === true };
}

export function meet({ snel = false } = {}) {
  const rijen = CRITERIA.map((c) => meetCriterium(c, { snel }));
  const gehaald = rijen.filter((r) => r.stand === STAND.GEHAALD).length;
  const nietGehaald = rijen.filter((r) => r.stand === STAND.NIET_GEHAALD).length;
  const nietGemeten = rijen.filter((r) => r.stand === STAND.NIET_GEMETEN).length;
  return {
    criteria: rijen.length,
    gehaald,
    niet_gehaald: nietGehaald,
    niet_gemeten: nietGemeten,
    /* GEEN ALGEMENE PASS zolang er één criterium niet is gehaald, en ook niet
       zolang er één niet is GEMETEN. §19 zegt het letterlijk, en een PASS naast
       een niet-gemeten criterium is precies de uitslag die deze week twaalf keer
       is misgegaan. */
    eindoordeel: nietGehaald === 0 && nietGemeten === 0 ? 'PASS' : 'GEEN_PASS',
    rijen,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const snel = process.argv.includes('--snel');
  const r = meet({ snel });
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(r, null, 2));
  } else {
    console.log('§19 · DE DERTIEN HARDE EINDCRITERIA\n');
    console.log(`  ${r.gehaald} gehaald · ${r.niet_gehaald} niet gehaald · ${r.niet_gemeten} NIET GEMETEN\n`);
    for (const x of r.rijen) {
      const merk = x.stand === STAND.GEHAALD ? 'GEHAALD    '
        : x.stand === STAND.NIET_GEHAALD ? 'NIET GEHAALD' : 'NIET GEMETEN';
      console.log(`  ${String(x.nr).padStart(2)}  ${merk}  ${x.criterium}`);
      console.log(`      ${x.grond}`);
      console.log(`      poort: node ${x.poort}${x.gedraaid ? '' : '  (NIET GEDRAAID)'}`);
    }
    console.log();
    console.log(`EINDOORDEEL = ${r.eindoordeel}`);
    if (r.eindoordeel !== 'PASS') {
      console.log('§19: "Geen algemene PASS zolang zelfstandig oplosbare essentiële functionaliteit');
      console.log('ontbreekt." Een NIET GEMETEN criterium telt daarbij mee: het is geen gehaald.');
    }
  }
  if (r.eindoordeel !== 'PASS') process.exitCode = 1;
}
