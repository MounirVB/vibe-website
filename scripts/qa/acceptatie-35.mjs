#!/usr/bin/env node
/* ============================================================================
   §35 — DE TIEN EIGENSCHAPPEN, ELK MET EEN EIGEN GEMETEN BEWIJS
   ----------------------------------------------------------------------------
     node scripts/qa/acceptatie-35.mjs [--json] [--werkmap PAD]

   WAAROM DIT BESTAND BESTAAT. §34 heeft een acceptatiestand
   (`scripts/sync/scheduler/acceptatie.mjs`, dertien punten) en §36 heeft er een
   (`ketenproef.mjs`, tien schakels). §35 had er GEEN. Gemeten over de hele
   repository: de tekenreeks "§35" komt buiten één toelichting in
   `scripts/sync/kostenmodel.mjs` nergens voor, en het eindrapport meet voor
   §35 alleen "6 taken over 5 bronnen". Daarmee was de enige paragraaf met tien
   afzonderlijk te ondersteunen eigenschappen de enige zonder stand per punt.

   DIT IS GEEN TWEEDE SCHEDULER EN GEEN TWEEDE ACCEPTATIE. Er wordt geen laag
   nagebouwd: dit bestand DRAAIT de bestaande cyclus in een geïsoleerde werkmap
   en leest daarna de echte uitkomsten, het echte journaal en de echte
   registers. Waar een eigenschap ontbreekt, staat dat met de meting erbij —
   dat is de uitkomst en niet een gebrek aan dit bestand.

   DRIE UITKOMSTEN PER PUNT, en zij zijn dezelfde drie als bij §34, zodat de
   twee standen naast elkaar te lezen zijn. `DRAAIT_NIET` is nadrukkelijk geen
   `NIET_GEMETEN`: het eerste is een meting met een negatieve uitkomst, het
   tweede is het ontbreken van een meting. Die twee samenvallen is precies hoe
   een dossier te gunstig wordt.

   ER GAAT NIETS NAAR BUITEN. De cycli draaien uit de gecommitte kopieën; het
   aantal verzoeken naar buiten wordt per cyclus GEMETEN en staat in punt 13.
   De werkmap is altijd geïsoleerd: `.sync/` in de repositoriewortel is de
   werkkopie van een andere sessie en wordt nooit aangeraakt.
   ========================================================================== */
import { mkdtempSync, rmSync, readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { draaiCyclus, grondleg } from '../sync/scheduler/scheduler.mjs';
import {
  opslag, journaal, REGEL, actueleVersie, versies, dodeLetters, herstel, stageerVersie,
} from '../sync/scheduler/opslag.mjs';
import { taakregister, taaksleutelVan } from '../sync/scheduler/taken.mjs';
import { naleving } from '../sync/scheduler/naleving.mjs';
import { bouwGraaf } from '../sync/graaf.mjs';
import {
  meldProefprofielenAan, mutatieregister, proefmutatie, alleen,
} from '../sync/scheduler/proefopstelling.mjs';
import { vergelijk, AARD, LICENTIE } from '../sync/scheduler/detectie.mjs';
import { herbouwketen } from '../sync/invalidatie.mjs';
import { actualiteitPerBron } from '../sync/actualiteit.mjs';
import {
  BRONREGISTER, bronsleutels, beginstaat, isVerouderd, ouderdomDagen,
} from '../rapport/integratiebeheer.mjs';

export const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** De drie uitkomsten per punt. Een vierde bestaat niet. */
export const PUNT = {
  DRAAIT: 'DRAAIT',
  DRAAIT_NIET: 'DRAAIT_NIET',
  NIET_GEMETEN: 'NIET_GEMETEN',
};

/* De dertien regels van §35: de tien te ondersteunen eigenschappen plus de
   drie eisen die de paragraaf daarnaast stelt. De namen zijn LITERAAL de
   woorden van de paragraaf; wie ze hier verandert, verandert de eis. */
export const EIGENSCHAPPEN = [
  'Incremental updates',
  'Volledige herverwerking',
  'Versiebeheer',
  'Wijzigingsdetectie',
  'Cache-invalidatie',
  'Geografische herberekening',
  'Licentiewijzigingen',
  'Bronuitval',
  'Verouderde gegevens',
  'Herstelprocedures',
  'Alle operationele databronnen aangesloten',
  'Passende bronafhankelijke actualisatiefrequenties',
  'Voorkom onnodige API-aanroepen',
];

export function punt(nr, naam, uitkomst, waar, bewijs, waarom = null) {
  if (!Object.values(PUNT).includes(uitkomst)) {
    throw new Error(`punt ${nr} kreeg uitkomst '${uitkomst}', en dat is geen van de drie`);
  }
  return { nr, naam, uitkomst, waar, bewijs, waarom };
}

/* ============================================================================
   DE CODEMETING
   ----------------------------------------------------------------------------
   Drie van de dertien punten gaan over een KOPPELING die ontbreekt, en die is
   niet aan een journaalregel te zien: een laag die een veld nooit leest, laat
   geen spoor na. Daarvoor wordt de code gelezen.

   OP DE CODE EN NIET OP DE TOELICHTING. Deze repository heeft negen keer een
   poort gehad die zijn eigen commentaar las. Het commentaar gaat er daarom
   eerst uit, en de gezochte tekenreeksen staan hieronder opgebouwd uit delen
   zodat deze telling niet op haar eigen regels valt.
   ========================================================================== */
export function zonderCommentaar(bron) {
  return String(bron).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

const SCHEDULERBESTANDEN = [
  'scripts/sync/scheduler/scheduler.mjs',
  'scripts/sync/scheduler/taken.mjs',
  'scripts/sync/scheduler/lagen.mjs',
  'scripts/sync/scheduler/profielen.mjs',
  'scripts/sync/scheduler/afgeleide.mjs',
  'scripts/sync/scheduler/cli.mjs',
  'scripts/sync/scheduler/opslag.mjs',
  'scripts/sync/scheduler/detectie.mjs',
  'scripts/sync/scheduler/tempo.mjs',
];

/**
 * Hoeveel keer een tekenreeks in de CODE van de schedulerbestanden voorkomt.
 * De naam wordt uit delen samengesteld, zodat dit bestand zichzelf niet telt
 * wanneer het ooit naast de scheduler komt te staan.
 */
export function treffersInScheduler(delen, { wortel = WORTEL, bestanden = SCHEDULERBESTANDEN } = {}) {
  const naald = delen.join('');
  const perBestand = {};
  let totaal = 0;
  for (const rel of bestanden) {
    const pad = join(wortel, rel);
    if (!existsSync(pad)) { perBestand[rel] = null; continue; }
    const code = zonderCommentaar(readFileSync(pad, 'utf8'));
    const n = code.split(naald).length - 1;
    perBestand[rel] = n;
    totaal += n;
  }
  return { naald_lengte: naald.length, totaal, per_bestand: perBestand };
}

/* ============================================================================
   DE ACCEPTATIE
   ----------------------------------------------------------------------------
   DRIE CYCLI EN EEN HERSTELSTAP, en elk heeft zijn eigen rol:
     1. een volle ronde uit de gecommitte kopieën  — incrementeel, versies
     2. dezelfde ronde nog eens, ONVERANDERD       — wat er NIET opnieuw gebeurt
     3. een ronde met een synthetische bronmutatie — wijzigingsdetectie
     4. een ronde met een bron die faalt           — bronuitval, ladder
   en daarna de herstelstap op de staat die ronde 4 achterlaat.
   ========================================================================== */
export async function draaiAcceptatie35({ werkmap = null, log = () => {} } = {}) {
  const map = werkmap || mkdtempSync(join(tmpdir(), 'acceptatie-35-'));
  const eigenMap = werkmap === null;
  const o = opslag({ werkmap: map });
  /* BUITEN DE `try` GEDECLAREERD, zodat de `finally` hem kan ruimen ook als de
     acceptatie halverwege gooit. Een wegwerpmap die bij een fout blijft staan,
     is een lek dat niemand opmerkt. */
  let licentieMap = null;

  try {
    log('grondlegging');
    const gelegd = await grondleg({ werkmap: map });
    meldProefprofielenAan(o);

    log('cyclus 1 — volle ronde uit de gecommitte kopieën');
    const c1 = await draaiCyclus({ werkmap: map, cyclusId: 'a35-1', log });

    log('cyclus 2 — dezelfde ronde, onveranderd');
    const c2 = await draaiCyclus({ werkmap: map, cyclusId: 'a35-2', log });

    /* ========================================================================
       DE HERVERWERKINGSRONDE, EN ZIJ STAAT HIER MET OPZET.
       ------------------------------------------------------------------------
       Na cyclus 2 is elke bron ONGEWIJZIGD en is elk geraakt profiel precies
       één keer berekend. Dat is de enige stand waarin het verschil tussen de
       twee §35-gevallen te meten valt: incrementeel hoort hier NUL te
       herberekenen en een volledige herverwerking ALLES. Zij staat vóór de
       bronmutatie van cyclus 3, want daarna is 'ongewijzigd' niet meer waar.

       Punt 2 van deze acceptatie toetste tot deze ronde of de CLI een
       OPDRACHTNAAM kende. Dat is een lezing van een naam en geen meting van
       gedrag; nu draait de modus werkelijk.
       ==================================================================== */
    log('herverwerking — §35\'s tweede geval: volledig, op een ongewijzigde bron');
    const cVolledig = await draaiCyclus({
      werkmap: map, cyclusId: 'a35-volledig', volledig: true, afgeleideLagen: false, log,
    });

    log('cyclus 3 — met een synthetische bronmutatie');
    const c3 = await draaiCyclus({
      werkmap: map, cyclusId: 'a35-3', register: mutatieregister(proefmutatie), log,
    });

    log('cyclus 4 — een bron die faalt, met één herkansing');
    let pogingen = 0;
    const kapot = alleen(taakregister(), 'bestuurlijke_gebieden');
    kapot.bestuurlijke_gebieden = {
      ...kapot.bestuurlijke_gebieden,
      ophalen: async () => { pogingen += 1; throw new Error('de bron gaf HTTP 503'); },
    };
    const c4 = await draaiCyclus({
      werkmap: map, cyclusId: 'a35-4', register: kapot, grenzen: { pogingen: 2 },
      afgeleideLagen: false, log,
    });

    /* ========================================================================
       EEN ECHTE WEESSTAGE, met opzet achtergelaten
       ------------------------------------------------------------------------
       EEN HERSTELSTAP DIE NIETS VINDT, BEWIJST NIETS. Mijn eerste versie riep
       `herstel()` aan op een nette staat: de stap gaf vier lege lijsten terug
       en dat las als "herstel werkt". Dat is precies de val waar §3 van dit
       register over gaat — een afwezige waarde die als waarde leest.

       Er wordt daarom eerst een WEESSTAGE gemaakt: een gestageerde versie die
       nooit is bevestigd, zoals een cyclus die halverwege afbreekt er een
       achterlaat. Dan heeft de herstelstap werk, en is wat zij terugmeldt een
       meting. De stage draagt in zijn inhoud dat hij synthetisch is.
       ==================================================================== */
    log('een weesstage achterlaten, zodat de herstelstap werk heeft');
    const weesBron = 'netbeheerder_register';
    const weesTaak = 'a35-wees-synthetisch';
    stageerVersie(o, weesBron, weesTaak, {
      _synthetisch: 'SYNTHETISCHE WEESSTAGE van de §35-acceptatie. Nooit bevestigd, met opzet.',
      netbeheerders: {},
    });

    log('herstelstap');
    const hersteld = herstel(o, { slotbewijs: 'de §35-acceptatie liet deze stage met opzet achter' });

    /* ========================================================================
       DE LICENTIECYCLUS STAAT IN EEN EIGEN WERKMAP, en dat is geen netheid.
       ------------------------------------------------------------------------
       Een gewijzigde licentie zet een WACHTSTAND op schijf die elke volgende
       cyclus rood houdt — dat is precies de publicatiepoort die punt 7 meet.
       In de hoofdwerkmap zou die wachtstand de cycli van de punten erna
       besmetten, en dan zou punt 7 de andere punten meten in plaats van
       zichzelf. De map is een eigen `mkdtemp` en wordt in de finally geruimd.
       ==================================================================== */
    log('licentiecyclus — een gewijzigd gebruiksrecht, in een eigen werkmap');
    licentieMap = mkdtempSync(join(tmpdir(), 'acceptatie-35-licentie-'));
    const oLic = opslag({ werkmap: licentieMap });
    await grondleg({ werkmap: licentieMap });
    const licentieRegister = alleen(taakregister(), 'bestuurlijke_gebieden');
    const oorspronkelijkOphalen = licentieRegister.bestuurlijke_gebieden.ophalen;
    licentieRegister.bestuurlijke_gebieden = {
      ...licentieRegister.bestuurlijke_gebieden,
      ophalen: async (opties) => {
        const op = await oorspronkelijkOphalen(opties);
        /* EEN SYNTHETISCHE VOORWAARDE, en zij is als synthetisch te herkennen:
           deze acceptatie verzint geen bestaande licentienaam, want dan zou een
           lezer van het journaal denken dat PDOK zijn voorwaarden heeft
           veranderd. */
        return { ...op, waarde: { ...op.waarde, licentie: 'SYNTHETISCHE-VOORWAARDE-VAN-DE-ACCEPTATIE 1.0' } };
      },
    };
    const cLicentie = await draaiCyclus({
      werkmap: licentieMap, cyclusId: 'a35-licentie', register: licentieRegister,
      afgeleideLagen: false, herberekenProfielen: false, log,
    });

    const j = (soort) => journaal(o, { soort }).regels;
    /* Het journaal van de LICENTIEWERKMAP, apart: de hoofdwerkmap kent die
       regels niet en mag ze ook niet kennen. */
    const jLic = (soort) => journaal(oLic, { soort }).regels;
    const punten = [];

    /* --- 1 · Incremental updates ---------------------------------------- */
    punten.push((() => {
      /* DE MAAT IS WAT ER NIET OPNIEUW GEBEURT. Cyclus 1 berekent de profielen
         die nog nooit zijn berekend; cyclus 2 is dezelfde ronde op dezelfde
         bytes en hoort NUL te herberekenen. Zou cyclus 2 hetzelfde getal geven
         als cyclus 1, dan is er geen incrementele weg maar een volle. */
      const ok = c1.profielen_herberekend > 0
        && c2.profielen_herberekend === 0
        && c2.profielen_overgeslagen > 0
        && c3.profielen_herberekend > 0;
      return punt(1, 'Incremental updates', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
        'scripts/sync/scheduler/scheduler.mjs::verwerkTaak() — `teHerberekenen = bronGewijzigd ? raak.ids : nooitBerekend`', {
          cyclus_1_herberekend: c1.profielen_herberekend,
          cyclus_1_overgeslagen: c1.profielen_overgeslagen,
          cyclus_2_herberekend: c2.profielen_herberekend,
          cyclus_2_overgeslagen: c2.profielen_overgeslagen,
          cyclus_3_na_mutatie_herberekend: c3.profielen_herberekend,
          journaal_ONGEWIJZIGD: j(REGEL.ONGEWIJZIGD).length,
          journaal_WIJZIGING: j(REGEL.WIJZIGING).length,
          journaal_PROFIEL_OVERGESLAGEN: j(REGEL.PROFIEL_OVERGESLAGEN).length,
        });
    })());

    /* --- 2 · Volledige herverwerking ------------------------------------ */
    punten.push((() => {
      /* §35 noemt incrementele bijwerking en volledige herverwerking als TWEE
         afzonderlijk te ondersteunen gevallen.

         DIT PUNT TOETSTE EEN NAAM EN NIET EEN GEDRAG. Het las de
         opdrachtenlijst van de CLI en zocht de tekst `herverwerk` in de
         schedulerbestanden. Een opdrachtnaam die niets doet, zou daarmee
         voldoende zijn geweest — en een werkende modus zonder dat woord niet.
         De maat is nu de HERBEREKENING ZELF, op dezelfde stand waarop punt 1
         zijn nul meet: dezelfde bron, dezelfde bytes, één keer incrementeel
         (nul) en één keer volledig (alles). De statische lezing blijft
         eronder staan als toelichting, niet als maat. */
      const cliPad = join(WORTEL, 'scripts', 'sync', 'scheduler', 'cli.mjs');
      const cliCode = existsSync(cliPad) ? zonderCommentaar(readFileSync(cliPad, 'utf8')) : '';
      const opdrachten = [...cliCode.matchAll(/case\s+'([a-z-]+)'/g)].map((m) => m[1]);
      const vlagInCyclus = treffersInScheduler(['herverwerk']);

      /* DE NOEMER IS HET AANTAL GERAAKTE PROFIELEN, en niet
         `profielen_overgeslagen`. Dat laatste telt per taak `raak.voorraad -
         teHerberekenen.length` — de hele voorraad dus, ook profielen die deze
         bron NIET gebruiken — en is daarmee over zes taken een veelvoud van
         wat er te herberekenen valt. Gemeten op deze stand: 24 overgeslagen
         tegen 3 geraakte profielen. Een volledige herverwerking hoort elk
         GERAAKT profiel te doen; de voorraad van een andere bron hoort zij
         niet aan te raken. */
      const geraaktTotaal = cVolledig.uitkomsten.reduce((n, u) => n + (u.profielen?.geraakt || 0), 0);
      const ok = geraaktTotaal > 0
        && c2.profielen_herberekend === 0
        && cVolledig.volledige_herverwerking === true
        && cVolledig.profielen_herberekend === geraaktTotaal;
      return punt(2, 'Volledige herverwerking', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
        'scripts/sync/scheduler/scheduler.mjs::verwerkBron() — `teHerberekenen = (volledig || bronGewijzigd) '
        + "? raak.ids : nooitBerekend`, aangeroepen met `volledig: true` (CLI: `herverwerk`)", {
          incrementele_ronde_herberekend: c2.profielen_herberekend,
          incrementele_ronde_overgeslagen: c2.profielen_overgeslagen,
          herverwerkingsronde_geraakte_profielen: geraaktTotaal,
          herverwerkingsronde_herberekend: cVolledig.profielen_herberekend,
          verslag_zegt_volledige_herverwerking: cVolledig.volledige_herverwerking,
          journaal_ONGEWIJZIGD_met_volledige_herverwerking:
            j(REGEL.ONGEWIJZIGD).filter((r) => r.volledige_herverwerking === true).length,
          cli_opdrachtnamen: opdrachten,
          treffers_op_een_herverwerkvlag: vlagInCyclus.totaal,
        },
        ok ? null
          : 'de herverwerkingsronde herberekende niet elk geraakt profiel '
            + `(${cVolledig.profielen_herberekend} tegen ${geraaktTotaal} geraakt, terwijl de `
            + `incrementele ronde er ${c2.profielen_herberekend} deed). §35 vraagt een herverwerking `
            + 'die onafhankelijk van wijzigingsdetectie alle afhankelijke profielen opnieuw doet.');
    })());

    /* --- 3 · Versiebeheer ------------------------------------------------ */
    punten.push((() => {
      /* DE VERSIES STAAN OP DE TAAKSLEUTEL EN NIET OP DE BRONNAAM, en dat
         onderscheid is geen detail: twee taken van dezelfde bron die elk hun
         eigen register lezen, hebben elk hun eigen versiereeks. Mijn eerste
         versie las `d.taaksleutel || d.bron` — dat veld bestaat niet in het
         taakregister, dus de terugval pakte de bronnaam en twee van de zes
         taken leken nul versies te hebben. `taaksleutelVan()` is de functie die
         de scheduler zelf gebruikt. */
      const perBron = {};
      for (const def of Object.values(taakregister())) {
        const s = taaksleutelVan(def);
        perBron[s] = versies(o, s).length;
      }
      const metVersie = Object.values(perBron).filter((n) => n > 0).length;
      const ok = metVersie >= 5
        && j(REGEL.VERSIE_GESTAGEERD).length > 0
        && j(REGEL.VERSIE_BEVESTIGD).length > 0;
      return punt(3, 'Versiebeheer', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
        'scripts/sync/scheduler/opslag.mjs::stageerVersie/bevestigVersie/versies; journaal VERSIE_*', {
          versies_per_taaksleutel: perBron,
          taaksleutels_met_ten_minste_een_versie: metVersie,
          journaal_VERSIE_GESTAGEERD: j(REGEL.VERSIE_GESTAGEERD).length,
          journaal_VERSIE_BEVESTIGD: j(REGEL.VERSIE_BEVESTIGD).length,
          journaal_VERSIE_VERWORPEN: j(REGEL.VERSIE_VERWORPEN).length,
          actuele_versie_van_de_geografiebron: actueleVersie(o, 'bestuurlijke_gebieden') ? 'aanwezig' : 'ONTBREEKT',
        });
    })());

    /* --- 4 · Wijzigingsdetectie ------------------------------------------ */
    punten.push((() => {
      /* DRIE AARDEN EN NIET TWEE. `vergelijk()` onderscheidt ONGEWIJZIGD,
         TECHNISCH_IRRELEVANT en INHOUDELIJK, en dat derde onderscheid is het
         punt: andere bytes met dezelfde inhoud mag geen herberekening
         uitlokken. Beide takken worden hier gemeten. */
      const zelfde = vergelijk(
        { ophaaldatum: '2026-01-01', per_gemeente: { 1: { naam: 'A' } } },
        { ophaaldatum: '2026-01-01', per_gemeente: { 1: { naam: 'A' } } },
        { entiteiten: { pad: 'per_gemeente' } },
      );
      const andereBytes = vergelijk(
        { ophaaldatum: '2026-01-01', per_gemeente: { 1: { naam: 'A' } } },
        { ophaaldatum: '1999-01-01', per_gemeente: { 1: { naam: 'A' } } },
        { entiteiten: { pad: 'per_gemeente' } },
      );
      const echt = vergelijk(
        { ophaaldatum: '2026-01-01', per_gemeente: { 1: { naam: 'A' } } },
        { ophaaldatum: '2026-01-01', per_gemeente: { 1: { naam: 'B' }, 2: { naam: 'C' } } },
        { entiteiten: { pad: 'per_gemeente' } },
      );
      const mutatie = c3.uitkomsten.find((u) => u.aard === AARD.INHOUDELIJK) || null;
      const ok = zelfde.aard === AARD.ONGEWIJZIGD
        && andereBytes.gewijzigd === false
        && echt.aard === AARD.INHOUDELIJK
        && echt.veranderd.length === 1 && echt.nieuw.length === 1
        && Boolean(mutatie);
      return punt(4, 'Wijzigingsdetectie', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
        'scripts/sync/scheduler/detectie.mjs::vergelijk(); journaal WIJZIGING en ONGEWIJZIGD', {
          dezelfde_bytes: zelfde.aard,
          andere_bytes_zelfde_inhoud: `${andereBytes.aard} (gewijzigd ${andereBytes.gewijzigd})`,
          echte_wijziging: `${echt.aard}: ${echt.nieuw.length} nieuw, ${echt.veranderd.length} veranderd, ${echt.verdwenen.length} verdwenen`,
          in_cyclus_3_gedetecteerd: mutatie
            ? `${mutatie.bron}: ${mutatie.kort}` : 'GEEN inhoudelijke wijziging gedetecteerd',
          journaal_WIJZIGING: j(REGEL.WIJZIGING).length,
        });
    })());

    /* --- 5 · Cache-invalidatie ------------------------------------------- */
    punten.push((() => {
      /* DE KETEN WORDT BEREKEND EN NIET GEDRAAID, en dat is te meten aan twee
         kanten. Kant één: `herbouwketen()` geeft werkelijk stappen terug, dus
         het PLAN bestaat. Kant twee: nergens in de invalidatielaag of de
         scheduler staat een uitvoering van die stappen, dus na een
         bronwijziging blijven de afgeleide bestanden staan zoals ze waren. */
      const keten = herbouwketen(['data/geo/bestuurlijke-gebieden.json']);
      const stappen = Array.isArray(keten) ? keten : (keten?.stappen || []);
      const inv = join(WORTEL, 'scripts', 'sync', 'invalidatie.mjs');
      const invCode = existsSync(inv) ? zonderCommentaar(readFileSync(inv, 'utf8')) : '';
      const draaitZelf = /\b(spawnSync|execSync|spawn|exec)\s*\(/.test(invCode);
      const uitgevoerdInCyclus = treffersInScheduler(['herbouw', 'Uitgevoerd']);
      /* De cyclus MELDT de stappen wel: zij staan per uitkomst in
         `afhankelijken.stappen`. Dat is het plan en niet de uitvoering. */
      const gemeld = c3.uitkomsten.reduce((n, u) => n + (u.afhankelijken?.stappen?.length || 0), 0);
      const ok = draaitZelf || uitgevoerdInCyclus.totaal > 0;
      return punt(5, 'Cache-invalidatie', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
        'scripts/sync/invalidatie.mjs::herbouwketen() en scheduler.mjs (`afhankelijken.stappen`)', {
          stappen_in_de_herbouwketen: stappen.length,
          stappen_gemeld_in_cyclus_3: gemeld,
          invalidatielaag_voert_zelf_iets_uit: draaitZelf,
          treffers_op_een_uitvoering_in_de_scheduler: uitgevoerdInCyclus.totaal,
        },
        ok ? null
          : `de herbouwketen levert ${stappen.length} opdracht(en) als TEKST en cyclus 3 meldt er `
            + `${gemeld}; geen enkele laag voert ze uit. De afgeleide bestanden blijven na een `
            + 'bronwijziging dus op de oude gegevens staan tot een mens de keten draait.');
    })());

    /* --- 6 · Geografische herberekening --------------------------------- */
    punten.push((() => {
      /* WAT WEL EN WAT NIET. De laag verzoent het gemeenteregister met de
         profielvoorraad — dat draait en is hier gemeten. De GEMETEN VELDEN van
         een profiel (panden, dakoppervlak, zonvermogen) worden niet opnieuw
         berekend, en de laag zegt dat zelf in `niet_herberekend`. §35 vraagt
         geografische HERBEREKENING; een verzoening is niet hetzelfde. */
      const laag = c3.lagen?.geografie || c1.lagen?.geografie || null;
      const pad = join(WORTEL, 'scripts', 'sync', 'scheduler', 'lagen.mjs');
      const code = existsSync(pad) ? zonderCommentaar(readFileSync(pad, 'utf8')) : '';
      const meldtNietHerberekend = /niet_herberekend/.test(code);
      const ok = Boolean(laag?.ok) && !meldtNietHerberekend;
      return punt(6, 'Geografische herberekening', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
        'scripts/sync/scheduler/lagen.mjs::verzoenGeografie() — veld `niet_herberekend`', {
          laag_gedraaid: Boolean(laag),
          laag_ok: laag?.ok ?? null,
          laag_kort: laag?.kort ?? null,
          profielen_herberekend_in_cyclus_3: c3.profielen_herberekend,
          laag_meldt_zelf_wat_zij_niet_herberekent: meldtNietHerberekend,
        },
        ok ? null
          : 'de verzoening van het gemeenteregister met de profielvoorraad draait wel, maar de '
            + 'gemeten velden van een gebiedsprofiel (panden, dakoppervlak, zonvermogen) worden '
            + 'niet opnieuw berekend; de laag benoemt dat zelf in `niet_herberekend`.');
    })());

    /* --- 7 · Licentiewijzigingen ---------------------------------------- */
    punten.push((() => {
      /* HET ONTBREKEN van een licentie wordt afgekeurd — dat is gemeten en het
         werkt. Een licentie die VERANDERT was een ander geval, en dat bestond
         niet: de detectie meldde het veld als generiek envelopveld en geen
         enkele laag maakte daar een gevolg aan vast.

         DIT PUNT TELDE EEN TEKENREEKS IN DE CODE (`licentie` + `Gewijzigd`).
         Een identifier met die naam die niets doet, zou daarmee voldoende zijn
         geweest. De maat is nu het GEDRAG: een gewijzigde licentie komt uit
         `vergelijk()` met een eigen stand, laat een journaalregel en een
         wachtstand achter, en maakt de cyclus ROOD — en zonder wijziging
         gebeurt geen van die drie (de koppeling, valkuil 10). */
      const lijf = { per_gemeente: { 1507: { naam: 'Cuijk' } } };
      const metLicentie = vergelijk(
        { ...lijf, licentie: 'CC-BY-4.0' },
        { ...lijf, licentie: 'ODbL-1.0' },
        { entiteiten: { pad: 'per_gemeente' } },
      );
      const zonderWijziging = vergelijk(
        { ...lijf, licentie: 'CC-BY-4.0' },
        { per_gemeente: { 1507: { naam: 'Land van Cuijk' } }, licentie: 'CC-BY-4.0' },
        { entiteiten: { pad: 'per_gemeente' } },
      );
      const verdwenen = vergelijk({ ...lijf, licentie: 'CC-BY-4.0' }, { ...lijf },
        { entiteiten: { pad: 'per_gemeente' } });
      const afwezigheidAfgekeurd = treffersInScheduler(['geen licentieverwijzing']);
      const ok = metLicentie.licentie?.stand === LICENTIE.GEWIJZIGD
        && zonderWijziging.licentie?.stand === LICENTIE.ONGEWIJZIGD
        && verdwenen.licentie?.stand === LICENTIE.VERDWENEN
        && cLicentie.licentiewijzigingen.length === 1
        && cLicentie.licentiewachtstand.length === 1
        && cLicentie.oordeel === 'FAIL'
        && jLic(REGEL.LICENTIE_GEWIJZIGD).length === 1;
      return punt(7, 'Licentiewijzigingen', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
        'scripts/sync/scheduler/detectie.mjs::licentieoordeel(), opslag.mjs::licentiewachtstand() '
        + 'en scheduler.mjs (journaal LICENTIE_GEWIJZIGD, oordeelsreden)', {
          een_gewijzigde_licentie_komt_eruit_als: metLicentie.licentie?.stand ?? 'GEEN LICENTIEOORDEEL',
          een_verdwenen_licentie_komt_eruit_als: verdwenen.licentie?.stand ?? 'GEEN LICENTIEOORDEEL',
          een_ongewijzigde_licentie_komt_eruit_als: zonderWijziging.licentie?.stand ?? 'GEEN LICENTIEOORDEEL',
          cyclus_met_gewijzigde_licentie_oordeel: cLicentie.oordeel,
          cyclus_met_gewijzigde_licentie_wijzigingen: cLicentie.licentiewijzigingen.length,
          openstaande_wachtstanden: cLicentie.licentiewachtstand.length,
          journaal_LICENTIE_GEWIJZIGD: jLic(REGEL.LICENTIE_GEWIJZIGD).length,
          afwezige_licentie_wordt_afgekeurd: afwezigheidAfgekeurd.totaal > 0,
        },
        ok ? null
          : 'een licentie die verandert levert geen eigen stand, geen journaalregel, geen wachtstand '
            + 'of geen rood cyclusoordeel op. Dan belandt een nieuwe gebruiksvoorwaarde stil in een '
            + 'klantdocument.');
    })());

    /* --- 8 · Bronuitval ------------------------------------------------- */
    punten.push((() => {
      const mislukt = j(REGEL.TAAK_MISLUKT);
      const herkansing = j(REGEL.TAAK_HERKANSING);
      const letters = dodeLetters(o);
      const ok = mislukt.length > 0 && herkansing.length > 0 && pogingen >= 2;
      return punt(8, 'Bronuitval', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
        'scripts/sync/scheduler/scheduler.mjs (ladder, dode letters); journaal TAAK_MISLUKT/TAAK_HERKANSING', {
          ophaalpogingen_op_de_kapotte_bron: pogingen,
          journaal_TAAK_MISLUKT: mislukt.length,
          journaal_TAAK_HERKANSING: herkansing.length,
          dode_letters: letters.length,
          cyclus_4_oordeel: c4.oordeel,
          cyclus_4_mislukkingen: c4.mislukkingen.length,
          ladder: c4.ladder?.length ?? null,
        });
    })());

    /* --- 9 · Verouderde gegevens ---------------------------------------- */
    punten.push((() => {
      /* TWEE KANTEN, en zij geven niet hetzelfde antwoord. De VASTSTELLING dat
         een bron verouderd is, bestaat en werkt: `isVerouderd()` rekent met
         `actualisatie.dagen` uit het register. Het HANDELEN ernaar bestaat niet:
         de cyclus biedt elke taak elke keer aan en kijkt niet of een bron
         volgens zijn houdbaarheid aan de orde is. */
      const staat = beginstaat();
      const perBron = actualiteitPerBron({ graaf: null });
      const sleutels = bronsleutels();
      const metKlok = sleutels.filter((s) => Number.isFinite(BRONREGISTER[s]?.actualisatie?.dagen));
      const leestDeKlok = treffersInScheduler(['actualisatie', '.dagen']);
      const leestIsVerouderd = treffersInScheduler(['isVerouderd']);
      const ok = leestDeKlok.totaal > 0 || leestIsVerouderd.totaal > 0;
      return punt(9, 'Verouderde gegevens', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
        'scripts/rapport/integratiebeheer.mjs::isVerouderd() tegenover scripts/sync/scheduler/scheduler.mjs (taakselectie)', {
          bronnen_in_het_register: sleutels.length,
          bronnen_met_een_houdbaarheid_in_dagen: metKlok.length,
          bronnen_zonder_klok_met_grond_GEEN_KLOK: sleutels.length - metKlok.length,
          vaststelling_bestaat: typeof isVerouderd === 'function' && typeof ouderdomDagen === 'function',
          actualiteit_per_bron_gemeten: Array.isArray(perBron?.bronnen) ? perBron.bronnen.length
            : Object.keys(perBron || {}).length,
          verouderd_op_een_koude_staat: sleutels.filter((s) => isVerouderd(s, staat)).length,
          treffers_in_de_scheduler_op_de_houdbaarheid: leestDeKlok.totaal,
          treffers_in_de_scheduler_op_isVerouderd: leestIsVerouderd.totaal,
          aangeboden_in_cyclus_1: c1.aangeboden.length,
          aangeboden_in_cyclus_2: c2.aangeboden.length,
          overgeslagen_in_cyclus_2: c2.overgeslagen.length,
        },
        ok ? null
          : 'de vaststelling dat een bron verouderd is, bestaat en rekent met de houdbaarheid uit '
            + `het register. De scheduler leest die houdbaarheid niet: cyclus 1 en cyclus 2 boden `
            + `beide ${c1.aangeboden.length} taken aan met ${c2.overgeslagen.length} overgeslagen, `
            + 'dus de cyclus biedt elke taak elke keer aan ongeacht zijn frequentie.');
    })());

    /* --- 10 · Herstelprocedures ----------------------------------------- */
    punten.push((() => {
      const soorten = {
        HERSTEL_WEESSTAGE: j(REGEL.HERSTEL_WEESSTAGE).length,
        HERSTEL_TAAK: j(REGEL.HERSTEL_TAAK).length,
        HERSTEL_TERUGVAL: j(REGEL.HERSTEL_TERUGVAL).length,
      };
      /* DE TELLINGEN ZIJN LENGTES EN GEEN LIJSTEN. `hersteld.weesstages` is een
         ARRAY; `(a ?? 0) + (b ?? 0)` maakt daar een tekenreeksoptelling van en
         gaf letterlijk "00" als bewijs. Een getal dat geen getal is, is geen
         meting. */
      const lengte = (x) => (Array.isArray(x) ? x.length : 0);
      const gevondenWeesstages = lengte(hersteld?.weesstages);
      const vond = gevondenWeesstages + lengte(hersteld?.weesafgeleiden)
        + lengte(hersteld?.teruggevallen) + lengte(hersteld?.taken);
      /* DE WEESSTAGE DIE WIJ ACHTERLIETEN, MOET ERBIJ ZITTEN. Zonder deze
         voorwaarde zou een herstelstap die alles negeert óók DRAAIT geven. */
      const onzeWees = (hersteld?.weesstages || [])
        .some((w) => w.bron === weesBron && w.taak_id === weesTaak);
      const ok = onzeWees && gevondenWeesstages > 0 && soorten.HERSTEL_WEESSTAGE > 0;
      return punt(10, 'Herstelprocedures', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
        'scripts/sync/scheduler/opslag.mjs::herstel(); journaal HERSTEL_*', {
          met_opzet_achtergelaten_weesstage: `${weesBron}/${weesTaak}`,
          die_weesstage_is_teruggevonden: onzeWees,
          weesstages_gevonden: gevondenWeesstages,
          weesafgeleiden_gevonden: lengte(hersteld?.weesafgeleiden),
          taken_hersteld: lengte(hersteld?.taken),
          teruggevallen: lengte(hersteld?.teruggevallen),
          bewaard_als: (hersteld?.weesstages || []).map((w) => w.bewaard_als).filter(Boolean),
          journaal_per_soort: soorten,
          alles_wat_de_stap_vond: vond,
        },
        ok ? null
          : 'de herstelstap vond de weesstage niet terug die deze acceptatie met opzet heeft '
            + 'achtergelaten; dan is niet gemeten dat zij een afgebroken cyclus opruimt');
    })());

    /* ======================================================================
       11 · Alle operationele databronnen aangesloten
       ----------------------------------------------------------------------
       DEZE REGEL IS OP 5 DECEMBER 2026 HERLEGD, en dat is geen versoepeling
       maar het doorvoeren van een besluit. Tot die dag las deze regel het
       taakregister naast BRONREGISTER en eiste dat ELKE bron een taak had. Zij
       stond daarmee onhaalbaar: van de bronnen zonder taak vroegen er vier een
       sleutel die niet in de omgeving staat, stond er één vast op UITGESCHAKELD
       met "alle rechten voorbehouden", werden er vier per aanvraag bevraagd
       zonder register om te verversen, en werd de rest door niemand gelezen.

       §10 VAN DE OPDRACHT VAN 5 DECEMBER BESLIST PRECIES DAT:
         · "Alle operationele databronnen MET EEN DAADWERKELIJKE AFNEMER moeten
            automatisch kunnen worden geactualiseerd."
         · "Ongebruikte bronnen hoeven niet actief te synchroniseren."
         · "Bronnen zonder toegang blijven volledig voorbereid en gedeactiveerd."

       DE EIS WORDT DAARMEE STRENGER OP ÉÉN PUNT en ruimer op een ander. Ruimer:
       een bron zonder afnemer is een geldige eindstand. Strenger: een bron
       waarvan NIET GEMETEN is hoe hij zou worden opgehaald, is dat niet — en dat
       is de enige manier waarop deze regel groen kan worden zonder dat er iets
       klopt. `naleving()` beoordeelt dat drietallig; deze regel eist dat geen
       enkele bron op `false` staat EN geen enkele op `null`.

       ER STAAT HIER GEEN AANTAL. Niet 25, niet 8. Gemeten wordt de eigenschap.
       ====================================================================== */
    punten.push((() => {
      const n = naleving({ register: BRONREGISTER, graaf: bouwGraaf(), taken: taakregister() });
      const ok = n.eis_gehaald && n.zonder_grond === 0;
      const open = n.rijen.filter((r) => r.naleeft !== true);
      return punt(11, 'Alle operationele databronnen aangesloten', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
        'scripts/sync/scheduler/naleving.mjs::naleving() tegenover scripts/rapport/integratiebeheer.mjs::BRONREGISTER', {
          bronnen_in_het_bronregister: n.bronnen,
          taken_in_het_register: n.taken,
          per_eindstand: n.per_eindstand,
          bronnen_in_een_geldige_eindstand: n.naleeft,
          bronnen_zonder_route: n.naleeft_niet,
          bronnen_niet_beoordeeld: n.niet_gemeten,
          bronnen_zonder_grond: n.zonder_grond,
          welke_niet: open.map((r) => `${r.bron}: ${r.eindstand}`),
          /* WAT DEZE REGEL NIET MEET, en dat hoort erbij te staan: of de taak
             die een bron heeft ook werkelijk slaagt. Dat is punt 1 en 2. */
          wat_hier_niet_is_gemeten: 'of de taak van een aangesloten bron ook slaagt; dat is punt 1 en 2',
        },
        ok ? null
          : `${n.naleeft_niet} bron(nen) hebben een afnemer en toegang en geen actualisatieroute, en van `
            + `${n.niet_gemeten} bron(nen) is niet gemeten hoe zij zouden worden geactualiseerd. §10 `
            + 'vraagt een route voor elke bron MET afnemer; een niet-meting is daarbij geen geldige '
            + 'eindstand. Welke bronnen dat zijn, staat hierboven met hun eindstand.');
    })());

    /* --- 12 · Passende bronafhankelijke actualisatiefrequenties --------- */
    punten.push((() => {
      /* HET REGISTER DRAAGT DE FREQUENTIES, en dat is de helft van de eis. De
         andere helft is dat de scheduler ernaar handelt; dat is punt 9 en het
         antwoord daar is negatief. Daarom staat deze eis OOK op DRAAIT_NIET:
         een frequentie die nergens wordt gelezen, is een getal in een tabel. */
      const alle = bronsleutels();
      const perGrond = {};
      for (const s of alle) {
        const a = BRONREGISTER[s]?.actualisatie;
        const k = `${a?.grond ?? 'ONTBREEKT'}`;
        perGrond[k] = (perGrond[k] || 0) + 1;
      }
      const zonderGrond = alle.filter((s) => !BRONREGISTER[s]?.actualisatie?.grond);
      const leestDeKlok = treffersInScheduler(['actualisatie', '.dagen']);
      const ok = zonderGrond.length === 0 && leestDeKlok.totaal > 0;
      return punt(12, 'Passende bronafhankelijke actualisatiefrequenties',
        ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
        'scripts/rapport/integratiebeheer.mjs (`actualisatie: { dagen, grond }`) en de taakselectie van de scheduler', {
          bronnen: alle.length,
          per_grond: perGrond,
          bronnen_zonder_grond: zonderGrond,
          bronnen_met_een_houdbaarheid_in_dagen:
            alle.filter((s) => Number.isFinite(BRONREGISTER[s]?.actualisatie?.dagen)).length,
          treffers_in_de_scheduler_op_de_houdbaarheid: leestDeKlok.totaal,
        },
        ok ? null
          : 'elke bron draagt een grond voor zijn frequentie, maar geen enkel bestand onder '
            + 'scripts/sync/scheduler leest die frequentie. De frequentie is daarmee vastgelegd en '
            + 'niet aangesloten.');
    })());

    /* --- 13 · Voorkom onnodige API-aanroepen ---------------------------- */
    punten.push((() => {
      /* VIER CYCLI MET NUL VERZOEKEN NAAR BUITEN. Dat is gemeten en niet
         belooft — en het is tegelijk de grens van deze meting: deze vier cycli
         draaiden uit de gecommitte kopieën. Wat een cyclus MET `--echt` kost,
         staat in de §34-acceptatie en is hier niet gemeten. */
      const perCyclus = {
        cyclus_1: c1.verzoeken_naar_buiten,
        cyclus_2: c2.verzoeken_naar_buiten,
        cyclus_3: c3.verzoeken_naar_buiten,
        cyclus_4: c4.verzoeken_naar_buiten,
      };
      /* DE TEMPOTOESTAND IS LEEG, EN DAT IS DE MEETWAARDE. De tokenemmer houdt
         per bron bij hoeveel verzoeken er zijn gedaan; een lege toestand
         betekent dat er van geen enkele bron een token is verbruikt. Dat is
         hetzelfde feit als `verzoeken_naar_buiten: 0`, langs een andere weg
         gemeten, en daarom staat het erbij en niet in plaats daarvan. */
      const tempo = c1.tempo ?? null;
      const tempoLeeg = tempo !== null && Object.keys(tempo).length === 0;
      const ok = Object.values(perCyclus).every((n) => n === 0)
        && tempo !== null
        && j(REGEL.TEMPO_GEWACHT).length === 0;
      return punt(13, 'Voorkom onnodige API-aanroepen', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
        'scripts/sync/scheduler/tempo.mjs (tokenemmer) en de overslagredenen van de cyclus', {
          verzoeken_naar_buiten_per_cyclus: perCyclus,
          tempotoestand_na_cyclus_1: tempo,
          geen_enkel_token_verbruikt: tempoLeeg,
          journaal_TEMPO_GEWACHT: j(REGEL.TEMPO_GEWACHT).length,
          overslag_AL_GEDAAN_journaal_TAAK_DUBBEL: j(REGEL.TAAK_DUBBEL).length,
          deze_meting_draaide_uit_de_gecommitte_kopieen: true,
          wat_hier_niet_is_gemeten:
            'wat een cyclus met --echt kost; die weg doet werkelijke verzoeken en staat in de '
            + '§34-acceptatie',
        },
        ok ? null : 'een van de vier cycli deed verzoeken naar buiten, of er is geen tempotoestand');
    })());

    const tel = (u) => punten.filter((p) => p.uitkomst === u).length;
    return {
      werkmap: map,
      grondlegging: gelegd?.gelegd ?? null,
      cycli: [c1, c2, c3, c4].map((c) => ({
        cyclus: c.cyclus, oordeel: c.oordeel, aangeboden: c.aangeboden.length,
        overgeslagen: c.overgeslagen.length, mislukkingen: c.mislukkingen.length,
        verzoeken_naar_buiten: c.verzoeken_naar_buiten,
        profielen_herberekend: c.profielen_herberekend,
        profielen_overgeslagen: c.profielen_overgeslagen,
      })),
      punten,
      samenvatting: {
        totaal: punten.length,
        eigenschappen_in_de_paragraaf: EIGENSCHAPPEN.length,
        draait: tel(PUNT.DRAAIT),
        draait_niet: tel(PUNT.DRAAIT_NIET),
        niet_gemeten: tel(PUNT.NIET_GEMETEN),
      },
    };
  } finally {
    if (eigenMap) rmSync(map, { recursive: true, force: true });
    if (licentieMap) rmSync(licentieMap, { recursive: true, force: true });
  }
}

/* ============================================================================
   CLI
   ========================================================================== */
const DIT_IS_HET_SCRIPT = process.argv[1]
  && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (DIT_IS_HET_SCRIPT) {
  const argv = process.argv.slice(2);
  const vlag = (n, d) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };
  const alsJson = argv.includes('--json');
  const uit = (s = '') => console.log(s);

  const r = await draaiAcceptatie35({
    werkmap: vlag('werkmap', null),
    log: (s) => { if (!alsJson) uit(`  … ${s}`); },
  });

  uit('='.repeat(100));
  uit('§35 AUTOMATISCHE ACTUALISATIE — DE DERTIEN REGELS, ELK MET EEN GEMETEN BEWIJS');
  uit('='.repeat(100));
  uit('');
  uit('Vier cycli in een geïsoleerde werkmap, uit de gecommitte kopieën. Verzoeken naar');
  uit('buiten: zie punt 13 — dat getal is gemeten en niet belooft.');
  uit('');
  for (const p of r.punten) {
    uit(`${String(p.nr).padStart(3)} · ${p.naam.padEnd(50)} ${p.uitkomst}`);
    uit(`      waar: ${p.waar}`);
    for (const [k, v] of Object.entries(p.bewijs)) {
      const w = typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v);
      uit(`      ${k.padEnd(52)} ${w.length > 110 ? `${w.slice(0, 107)}…` : w}`);
    }
    if (p.waarom) {
      for (const regel of p.waarom.match(/.{1,88}(\s|$)/g) || [p.waarom]) {
        uit(`      ⟶ ${regel.trim()}`);
      }
    }
    uit('');
  }
  uit('='.repeat(100));
  uit(`DRAAIT ${r.samenvatting.draait}/${r.samenvatting.totaal} · `
    + `DRAAIT NIET ${r.samenvatting.draait_niet} · NIET GEMETEN ${r.samenvatting.niet_gemeten}`);
  uit('');
  uit('WAT DEZE STAND NIET IS:');
  uit('  · geen poort. Dit script meet; de toets ernaast bewaakt dat de meting zelf werkt.');
  uit('  · geen uitspraak over een cyclus met --echt. Die weg doet werkelijke verzoeken');
  uit('    bij PDOK en staat in de §34-acceptatie.');
  uit('  · geen reparatie. Elk punt op DRAAIT_NIET noemt waar de koppeling ontbreekt;');
  uit('    de bestanden waarin dat hoort te worden opgelost, liggen buiten deze werkstroom.');
  uit('='.repeat(100));

  if (alsJson) {
    const pad = join(WORTEL, 'uitvoer', 'schaalbaarheid', 'acceptatie-35.json');
    mkdirSync(dirname(pad), { recursive: true });
    writeFileSync(pad, `${JSON.stringify(r, null, 2)}\n`);
    console.log(JSON.stringify({ geschreven: pad, samenvatting: r.samenvatting }, null, 2));
  }

  /* EXITCODE 0 OOK BIJ DRAAIT_NIET. Dit script MEET. */
  process.exit(0);
}
