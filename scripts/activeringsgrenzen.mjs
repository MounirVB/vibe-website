/* ============================================================================
   DE GRENZEN VAN DE ACTIVERING — DE VIER MODI (§24) EN DE ENE RELEASEBRON (§17)
   ----------------------------------------------------------------------------
   Deze module draagt geen stap en meet geen dienst. Zij draagt de twee grenzen
   waarbinnen `scripts/activeer.mjs` mag werken, en zij staat apart omdat
   `activeer.mjs` een SCRIPT is: dat bestand meet bij het laden en sluit af met
   een exitcode, en een toets kan het dus niet importeren. Dezelfde grond
   waarom `scripts/activeringsdiensten.mjs` bestaat.

   ──────────────────────────────── GRENS 1 ───────────────────────────────────
   §24: *"Maak duidelijk onderscheid tussen preflight, dry-run, geautoriseerde
   activering en rollback"*, en diezelfde paragraaf sluit af met *"Voer
   uitsluitend preflight, dry-run en toegestane geïsoleerde tests uit."*

   De geautoriseerde activering wordt dus GEBOUWD en NIET GEDRAAID. Een vlag
   die standaard uit staat is daarvoor niet genoeg: `--activeer` naast
   `--acteer` of `--activer` is één typefout. Daarom geldt hier:

     1. DE MODUS IS EEN EXACTE NAAM. Vier namen, letterlijk vergeleken. Een
        onbekende waarde valt NIET terug op preflight — zij wordt GEWEIGERD en
        de procedure draait niet. Een stille terugval op de veilige modus is
        comfortabel en leert de bediener niets; de volgende keer typt hij
        dezelfde fout bij een vlag die wél gevolgen heeft.
     2. DRIE ONAFHANKELIJKE FACTOREN. De modusnaam, een BEVOEGDHEIDSWOORD in
        de omgeving, en een bevestiging die in DEZE draai is gemeten. Geen van
        de drie is uit het hoofd te typen, en zij liggen op drie plaatsen:
        de opdrachtregel, de omgeving, en de gemeten releasebron.
     3. HET BEVOEGDHEIDSWOORD NOEMT DE HANDELING. Activeren en terugdraaien
        vragen een ANDER woord in dezelfde variabele. Een omgeving waarin de
        activering is toegestaan, staat daarmee niet ook een rollback toe —
        en omgekeerd. Eén woord voor beide zou betekenen dat wie mag activeren
        per ongeluk kan terugdraaien.

   ──────────────────────────────── GRENS 2 ───────────────────────────────────
   §17: *"De uiteindelijke activeringsprocedure mag NOOIT automatisch
   terugvallen op een onveilige ontwikkelingshistorie. Gebruik één
   gecontroleerde releasebron."*

   HET GEVAAR IS CONCREET EN GEMETEN. `docs/RELEASE-VOORWAARDEN.md` draagt V7
   (een beheersleutel in commit 23def60) en V12 (26 pandadressen in commit
   1a48485). Beide commits zijn VOOROUDER van de ontwikkelbranch. Een
   procedure die bij een ontbrekende ref of een onleesbare opgave terugvalt op
   `HEAD`, valt dus terug op precies die twee commits.

   HIER IS `HEAD` GEEN KANDIDAAT. De releasebron komt op één van twee manieren
   tot stand en op geen enkele derde:

     GENOEMD  een commit die de bediener met `--releasebron <commit>` opgeeft.
              Hij wordt gekeurd en bij afkeuring GEWEIGERD — niet vervangen.
     GEBOUWD  de wortelcommit die `scripts/release/schonebranch.mjs` uit de
              §45-classificatie bouwt. Zonder ouder, dus zonder voorouders.

   Is er geen van beide, dan is de uitkomst `bron: null` met de grond erbij, en
   dan komt de procedure niet verder dan lezen. Dat is het hele verschil met
   een terugval.

   DE IDENTITEIT VAN DE BRON IS ZIJN BOOM EN NIET ZIJN COMMIT, en dat is
   gemeten en niet bedacht. Twee keer `voorbereiden()` op dezelfde werkboom
   geeft dezelfde BOOM (70051918…) en een ANDERE COMMIT, omdat `commit-tree`
   de klok meeneemt. Een bevestiging of een vingerafdruk op de commit-SHA zou
   daarmee bij elke draai veranderen; op de boom is zij stabiel én
   inhoudsgeadresseerd. Dat is ook de reden dat een vastgepinde release-SHA
   niet werkt: een herbouw reproduceert de boom, nooit de commit.
   ========================================================================== */
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { VERBODEN_VOOROUDERS, voorbereiden } from './release/schonebranch.mjs';

export const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/* ============================================================================
   DE VIER MODI
   ========================================================================== */
export const MODI = Object.freeze({
  PREFLIGHT: 'preflight',
  DROOGLOOP: 'droogloop',
  ACTIVERING: 'activering',
  ROLLBACK: 'rollback',
});

/** De modi waarin niets buiten de procedure mag veranderen. */
export const LEESMODI = Object.freeze([MODI.PREFLIGHT, MODI.DROOGLOOP]);

/** De modi waarin een stap iets MAG veranderen. */
export const SCHRIJFMODI = Object.freeze([MODI.ACTIVERING, MODI.ROLLBACK]);

/** De omgevingsvariabele die de bevoegdheid draagt. Nooit een sleutel. */
export const BEVOEGDHEIDSVARIABELE = 'ACTIVERING_BEVOEGDHEID';

/* DE TWEE WOORDEN NOEMEN HUN HANDELING. Zij zijn lang en in hoofdletters met
   opzet: `ja`, `1` en `true` staan per ongeluk in een omgeving, dit niet. En
   zij zijn VERSCHILLEND, zodat een bevoegdheid voor het één niet het ander
   toestaat. */
export const BEVOEGDHEIDSWOORD = Object.freeze({
  [MODI.ACTIVERING]: 'IK-ACTIVEER-VIBE-IN-PRODUCTIE',
  [MODI.ROLLBACK]: 'IK-DRAAI-DE-VIBE-ACTIVERING-TERUG',
});

/** De bevestiging die bij een rollback hoort; bij een activering is het de boom. */
export const ROLLBACKBEVESTIGING = 'terugdraaien';

/** De weigeringsgronden, elk met hun eigen sleutel zodat een toets ze kan noemen. */
export const WEIGERING = Object.freeze({
  ONBEKENDE_MODUS: 'ONBEKENDE_MODUS',
  BEVOEGDHEID_ONTBREEKT: 'BEVOEGDHEID_ONTBREEKT',
  BEVESTIGING_ONTBREEKT: 'BEVESTIGING_ONTBREEKT',
  BRON_NIET_VASTGESTELD: 'BRON_NIET_VASTGESTELD',
  BRON_NIET_GOEDGEKEURD: 'BRON_NIET_GOEDGEKEURD',
});

/**
 * Welke modus er geldt, en of er in die modus iets mag veranderen.
 *
 * GEEN ENKELE UITKOMST IS EEN TERUGVAL. Er zijn drie soorten antwoord:
 *   · `modus` is een van de vier  — die modus geldt;
 *   · `modus === MODI.PREFLIGHT`  — er is niets gevraagd; de standaard is de
 *                                   veiligste en zij staat als zodanig in de
 *                                   grond;
 *   · `modus === null`            — GEWEIGERD, met de gronden in `weigeringen`.
 *
 * @param {object}  o
 * @param {?string} o.gevraagd    de waarde van `--modus`, of null
 * @param {object}  o.omgeving    process.env of een nabootsing
 * @param {?string} o.bevestiging de waarde van `--bevestig`, of null
 * @param {?object} o.releasebron de uitkomst van bepaalReleasebron(), of null
 */
export function bepaalModus({
  gevraagd = null, omgeving = {}, bevestiging = null, releasebron = null,
} = {}) {
  const weigeringen = [];

  if (gevraagd === null || gevraagd === undefined) {
    return {
      modus: MODI.PREFLIGHT,
      gevraagd: null,
      mag_veranderen: false,
      weigeringen,
      grond: 'er is geen --modus meegegeven; de procedure draait read-only preflight. '
        + 'Dat is de standaard en niet een terugval: de drie andere modi moeten bij naam '
        + 'worden gevraagd',
    };
  }

  /* DE VERGELIJKING IS LETTERLIJK. Geen trim, geen kleine letters, geen
     afkorting, geen prefix. `Activering`, `activering ` en `activer` zijn
     alle drie een andere waarde dan `activering`, en zij komen hier dus niet
     door. Een procedure die `startsWith` of `toLowerCase` gebruikt, laat een
     typefout door op de plek waar een typefout het meeste kost. */
  const bekend = Object.values(MODI).includes(gevraagd);
  if (!bekend) {
    weigeringen.push(WEIGERING.ONBEKENDE_MODUS);
    return {
      modus: null,
      gevraagd,
      mag_veranderen: false,
      weigeringen,
      grond: `'${String(gevraagd)}' is geen modus. De vier zijn: ${Object.values(MODI).join(', ')}. `
        + 'Er wordt NIET teruggevallen op preflight — een onbekende modus betekent dat de '
        + 'bediener iets anders bedoelde dan hij heeft getypt',
    };
  }

  if (LEESMODI.includes(gevraagd)) {
    return {
      modus: gevraagd,
      gevraagd,
      mag_veranderen: false,
      weigeringen,
      grond: gevraagd === MODI.PREFLIGHT
        ? 'preflight: elke stap leest, en geen enkele stap die iets verandert wordt uitgevoerd'
        : 'droogloop: de stappen worden werkelijk uitgevoerd op een geïsoleerde opstelling; '
          + 'niets buiten de procedure verandert',
    };
  }

  /* ==========================================================================
     DE TWEE SCHRIJFMODI — DRIE FACTOREN, EN ALLE DRIE MOETEN KLOPPEN
     ======================================================================== */
  const woord = BEVOEGDHEIDSWOORD[gevraagd];
  if (omgeving[BEVOEGDHEIDSVARIABELE] !== woord) weigeringen.push(WEIGERING.BEVOEGDHEID_ONTBREEKT);

  if (!releasebron || typeof releasebron.boom !== 'string' || releasebron.boom.length === 0) {
    weigeringen.push(WEIGERING.BRON_NIET_VASTGESTELD);
  } else if (releasebron.goedgekeurd !== true) {
    weigeringen.push(WEIGERING.BRON_NIET_GOEDGEKEURD);
  }

  /* DE BEVESTIGING VAN EEN ACTIVERING IS DE GEMETEN BOOM VAN DE RELEASEBRON.
     Zij is dus niet uit het hoofd te typen en niet uit een vorige draai te
     kopiëren: zodra er één bestand verandert, verandert de boom en is een
     oude bevestiging ongeldig. */
  const verwacht = gevraagd === MODI.ROLLBACK
    ? ROLLBACKBEVESTIGING
    : (releasebron && typeof releasebron.boom === 'string' ? releasebron.boom.slice(0, 12) : null);
  if (verwacht === null || bevestiging !== verwacht) weigeringen.push(WEIGERING.BEVESTIGING_ONTBREEKT);

  if (weigeringen.length > 0) {
    return {
      modus: null,
      gevraagd,
      mag_veranderen: false,
      weigeringen,
      grond: `modus ${gevraagd} vraagt drie onafhankelijke factoren en `
        + `${weigeringen.length} daarvan ${weigeringen.length === 1 ? 'ontbreekt' : 'ontbreken'}: `
        + `${weigeringen.join(', ')}. De procedure draait niet.`,
    };
  }

  return {
    modus: gevraagd,
    gevraagd,
    mag_veranderen: true,
    weigeringen,
    grond: `modus ${gevraagd}: de drie factoren kloppen — de naam, `
      + `${BEVOEGDHEIDSVARIABELE} met het woord dat bij deze handeling hoort, en een `
      + 'bevestiging die in deze draai is gemeten',
  };
}

/* ============================================================================
   DE ENE GECONTROLEERDE RELEASEBRON
   ========================================================================== */

/** Eén git-aanroep, in de werkboom van deze module. Alleen lezen. */
function standaardGit(args, wortel = WORTEL) {
  const r = spawnSync('git', args, {
    cwd: wortel, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024,
  });
  return {
    ok: r.status === 0,
    uit: (r.stdout || '').trim(),
    fout: (r.stderr || '').trim(),
  };
}

/**
 * Keurt één kandidaat-commit als releasebron.
 *
 * DRIE UITKOMSTEN PER CONTROLE EN NIET TWEE. `null` betekent NIET GEMETEN, en
 * dat is iets anders dan GOED. Staat een verboden commit niet in deze kloon,
 * dan kan deze functie niet zeggen dat hij geen voorouder is — zij kan alleen
 * zeggen dat zij het niet heeft kunnen meten. Een afwezige meting die als
 * GOED leest, is hier eerder de oorzaak van een valse groene poort geweest.
 */
export function keurBron(commit, { git = standaardGit } = {}) {
  const controles = [];

  const soort = git(['cat-file', '-t', commit]);
  if (!soort.ok || soort.uit !== 'commit') {
    return {
      bestaat: false,
      sha: null,
      boom: null,
      goedgekeurd: null,
      controles: [{
        naam: 'de opgegeven releasebron bestaat als commit in deze kloon',
        uitslag: null,
        meting: soort.ok ? `het object is van soort '${soort.uit}' en geen commit` : 'het object bestaat niet',
      }],
    };
  }

  const sha = git(['rev-parse', commit]).uit;
  const boom = git(['rev-parse', `${commit}^{tree}`]).uit;

  /* 1 · GEEN OUDERS. Dit is de kern van §17: een commit zonder ouder heeft
     geen voorouders, en dus geen ontwikkelingshistorie onder zich. */
  const ouders = git(['rev-list', '--parents', '-n', '1', sha]).uit.split(/\s+/).slice(1).filter(Boolean);
  controles.push({
    naam: 'de releasebron is een wortelcommit — nul ouders, dus nul voorouders',
    uitslag: ouders.length === 0,
    meting: `${ouders.length} ouder(s)`,
  });

  /* 2 · DE VERBODEN COMMITS ZIJN GEEN VOOROUDER. Dit meet het GEVOLG; de
     controle hierboven meet de oorzaak. Beide staan er omdat een commit met
     ouders ook schoon KAN zijn, en omdat een kloon zonder die twee commits de
     tweede controle niet kan uitvoeren. */
  for (const v of VERBODEN_VOOROUDERS) {
    const bestaat = git(['cat-file', '-t', v.commit]);
    if (!bestaat.ok || bestaat.uit !== 'commit') {
      controles.push({
        naam: `commit ${v.commit} is geen voorouder van de releasebron`,
        uitslag: null,
        meting: `NIET GEMETEN — ${v.commit} bestaat niet in deze kloon`,
        waarom: v.waarom,
      });
      continue;
    }
    const is = git(['merge-base', '--is-ancestor', v.commit, sha]);
    controles.push({
      naam: `commit ${v.commit} is geen voorouder van de releasebron`,
      uitslag: !is.ok,
      meting: is.ok ? 'IS VOOROUDER' : 'geen voorouder',
      waarom: v.waarom,
    });
  }

  /* 3 · DE BOOM IS NIET LEEG. Zonder deze controle is een lege wortelcommit de
     schoonste releasebron die er bestaat. Er staat GEEN aantal in de eis: wat
     hier wordt gemeten is de EIGENSCHAP dat er iets in zit, en het getal
     wordt afgedrukt. */
  const regels = git(['ls-tree', '-r', '--name-only', sha]).uit.split('\n').filter(Boolean);
  controles.push({
    naam: 'de boom van de releasebron is niet leeg',
    uitslag: regels.length > 0,
    meting: `${regels.length} bestand(en)`,
  });

  /* GOEDGEKEURD VRAAGT ALLE CONTROLES OP `true`. Eén `null` is genoeg om de
     goedkeuring te onthouden: niet gemeten is niet goed. */
  const goedgekeurd = controles.every((c) => c.uitslag === true);

  return {
    bestaat: true, sha, boom, goedgekeurd, controles, bestanden: regels.length,
  };
}

/**
 * De ene gecontroleerde releasebron (§17).
 *
 * `HEAD` IS HIER GEEN KANDIDAAT, en dat is de hele functie. Er zijn twee
 * wegen en geen derde; faalt de gevraagde weg, dan is de uitkomst
 * `bron: null` met de grond erbij.
 *
 * @param {object}   o
 * @param {?string}  o.genoemd  `--releasebron <commit>`, of null
 * @param {function} o.git      injecteerbaar, zodat een toets de weigering kan nabootsen
 * @param {function} o.bouwer   injecteerbaar; standaard schonebranch.voorbereiden()
 * @param {boolean}  o.metDrift of de genoemde bron tegen een verse bouw wordt gelegd
 */
export function bepaalReleasebron({
  genoemd = null, git = standaardGit, bouwer = voorbereiden, metDrift = true,
} = {}) {
  if (genoemd !== null && genoemd !== undefined && String(genoemd).length > 0) {
    const k = keurBron(String(genoemd), { git });
    if (!k.bestaat) {
      return {
        bron: null,
        genoemd: String(genoemd),
        sha: null,
        boom: null,
        goedgekeurd: null,
        controles: k.controles,
        drift: null,
        grond: `de genoemde releasebron '${genoemd}' is in deze kloon geen commit. Er wordt NIET `
          + 'teruggevallen op HEAD of op een tak: dat zou de ontwikkelingshistorie tot releasebron '
          + 'maken, en daarin staan de commits van V7 en V12',
      };
    }

    /* DE DRIFT TEGEN EEN VERSE BOUW — §17: *"Controleer dat alle definitieve
       wijzigingen zijn opgenomen in de veilige release."* Een genoemde bron
       kan ouder zijn dan de werkboom, en dan mist de release werk dat wél is
       geaccepteerd. Dat is geen aanname: op 5 december 2026 is gemeten dat de
       eerder gemelde schone wortelcommit 103 paden verschilt van een bouw op
       de definitieve commit. */
    let drift = null;
    if (metDrift) {
      const vers = bouwer({ basis: 'HEAD' });
      if (!vers || !vers.ok) {
        drift = { gemeten: false, gelijk: null, waarom: vers?.waarom || 'de verse bouw gaf geen uitkomst' };
      } else {
        const verschil = git(['diff', '--name-status', k.boom, vers.boom]).uit
          .split('\n').filter(Boolean);
        drift = {
          gemeten: true,
          gelijk: verschil.length === 0,
          verse_boom: vers.boom,
          paden: verschil.length,
          voorbeelden: verschil.slice(0, 10),
        };
      }
    }

    return {
      bron: 'GENOEMD',
      genoemd: String(genoemd),
      sha: k.sha,
      boom: k.boom,
      bestanden: k.bestanden,
      goedgekeurd: k.goedgekeurd,
      controles: k.controles,
      drift,
      grond: k.goedgekeurd
        ? `de genoemde releasebron ${k.sha.slice(0, 12)} is gekeurd: wortelcommit, geen verboden `
          + 'voorouder, niet-lege boom'
        : 'de genoemde releasebron is AFGEKEURD of niet volledig gemeten; zij wordt niet vervangen '
          + 'door een andere bron',
    };
  }

  /* ==========================================================================
     DE GEBOUWDE BRON — DE ENIGE ANDERE WEG
     --------------------------------------------------------------------------
     `voorbereiden()` BOUWT EEN WORTELCOMMIT en keurt hem met zes controles.
     Die keuring wordt hier NIET nagemaakt: zij wordt overgenomen en aangevuld
     met dezelfde drie vragen die een genoemde bron krijgt, zodat de twee wegen
     op één maat worden beoordeeld.

     `basis: 'HEAD'` is hier de INHOUD en niet de releasebron. Dat onderscheid
     is het hele punt van §17: de boom komt uit de werkboom van de definitieve
     commit, maar de commit die eruit komt heeft GEEN ouder en draagt dus geen
     enkele voorouder van die werkboom.
     ======================================================================== */
  const gebouwd = bouwer({ basis: 'HEAD' });
  if (!gebouwd || !gebouwd.ok) {
    return {
      bron: null,
      genoemd: null,
      sha: null,
      boom: null,
      goedgekeurd: null,
      controles: [],
      drift: null,
      grond: `de releasebron kon niet worden gebouwd: ${gebouwd?.waarom || 'geen uitkomst'}. `
        + 'Er wordt NIET teruggevallen op HEAD',
    };
  }

  const k = keurBron(gebouwd.commit, { git });
  const controles = [
    ...gebouwd.controles.map((c) => ({ naam: c.naam, uitslag: c.goed === true, meting: c.meting })),
    ...k.controles,
  ];

  return {
    bron: 'GEBOUWD',
    genoemd: null,
    sha: gebouwd.commit,
    boom: gebouwd.boom,
    bestanden: k.bestanden ?? gebouwd.aantallen?.toegelaten ?? null,
    goedgekeurd: controles.every((c) => c.uitslag === true),
    controles,
    /* GEEN DRIFT TE METEN: deze bron IS de verse bouw. */
    drift: { gemeten: true, gelijk: true, verse_boom: gebouwd.boom, paden: 0, voorbeelden: [] },
    aantallen: gebouwd.aantallen,
    takvoorstel: gebouwd.takvoorstel,
    grond: 'de releasebron is gebouwd met scripts/release/schonebranch.mjs: een wortelcommit uit de '
      + '§45-classificatie, zonder ouder en dus zonder voorouders. Er is geen ref naar gezet',
  };
}

export default bepaalReleasebron;
