/* ============================================================================
   §10 — MONITORING: ÉÉN OORDEEL OVER DE GEZONDHEID VAN HET ACTUALISATIEMODEL
   ----------------------------------------------------------------------------
   HET GAT DAT DEZE LAAG DICHT, en het is gemeten en niet vermoed. §10 somt
   veertien onderdelen op die het actualisatiemodel moet ondersteunen. Dertien
   daarvan hebben een punt in een bestaande acceptatie: §34 draagt er elf
   (bronactualisatie, wijzigingsdetectie, validatie, herberekening, afhankelijke
   rapportages, SEO-kandidaten, Authority-producten, dashboardstatus,
   foutafhandeling, retries, herstel na onderbreking) en §35 twee (versiebeheer,
   cache-invalidatie). MONITORING heeft er geen. Gemeten op 5 december 2026:
   §34 heeft dertien punten en geen daarvan gaat over monitoring, §35 heeft
   dertien regels en geen daarvan gaat over monitoring.

   WAT DEZE LAAG NIET DOET: een tweede meetlaag bouwen. De signalen bestaan al.
   `actualiteitSamenvatting()` weet per bron hoeveel dagen hij te laat is en wat
   er omvalt; `dodeLetters()` weet welke bron het heeft opgegeven; de
   backoffladder staat in `retrystaat.json`; het journaal draagt het einde van
   elke cyclus. Wat er niet was, is een OORDEEL: één stand die zegt of het model
   gezond is, met per signaal de ernst en de vindplaats. Dat is wat monitoring
   is, en dat is wat hier wordt gebouwd.

   DE DRIE DINGEN DIE DEZE LAAG ANDERS DOET DAN EEN OPTELLING.

   1. EEN ONGELEZEN SIGNAAL IS NIET "NUL PROBLEMEN". Dit is de hele reden dat
      deze laag drietallig is. Vier van de zes signalen staan in de WERKMAP van
      de scheduler, en die map bestaat in een verse werkboom niet. Een
      monitoring die dan "0 dode letters, 0 herkansingen, 0 onderbroken cycli"
      meldt, zegt GEZOND over een systeem dat nog nooit heeft gelopen — en dat
      is precies het beeld waarop iemand gaat vertrouwen. Een signaal zonder
      bestand krijgt daarom `gemeten: false` en ernst NIET_GEMETEN, en het
      totaaloordeel wordt `null` in plaats van `true`.

   2. DEZE LAAG MAAKT DE WERKMAP NIET AAN. `opslag()` doet een `mkdirSync` op
      `bronnen/` en `profielen/`; die functie aanroepen om te meten of er iets
      staat, maakt de uitkomst waar. De paden worden daarom zelf samengesteld en
      alleen gelezen.

   3. DE ERNST KOMT UIT HET GEMETEN GEVOLG EN NIET UIT EEN DREMPEL. Een
      verouderde bron is LET_OP; een verouderde bron waarvan het bronregister
      zegt dat het rapport omvalt (`gevolg: RAPPORT_VALT_OM`) is KRITIEK. Dat
      onderscheid staat in `integratiebeheer.mjs` en wordt hier gelezen, niet
      nagebouwd.

   WAT DEZE LAAG MET OPZET NIET IS: een poort. Zij meet de gezondheid van de
   gegevens en die mag rood zijn zonder dat er iets stuk is — een gecommitte
   kopie van 26 dagen oud is een feit over de data en geen defect in de code.
   Wie haar als release-blokkade gebruikt, blokkeert op de leeftijd van een
   bestand. Het oordeel hoort op een dashboard, niet in een poort.
   ========================================================================== */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { STANDAARD_WERKMAP } from './opslag.mjs';
import { naleving } from './naleving.mjs';
import { actualiteitSamenvatting } from '../actualiteit.mjs';

/** De ernst van één signaal. Vier waarden, en de vierde is geen ernst. */
export const ERNST = {
  GEZOND: 'GEZOND',
  LET_OP: 'LET_OP',
  KRITIEK: 'KRITIEK',
  /* GEEN ERNST MAAR EEN LEEMTE. Niet "geen probleem": niet gelezen. */
  NIET_GEMETEN: 'NIET_GEMETEN',
};

/* De zwaarte-orde, zodat het totaal niet van de volgorde van de signalen
   afhangt. NIET_GEMETEN staat BOVEN LET_OP en ONDER KRITIEK: een leemte weegt
   zwaarder dan een bekende waarschuwing — je weet immers niet wat er staat —
   maar een gemeten kritiek signaal gaat voor. */
const ZWAARTE = { [ERNST.GEZOND]: 0, [ERNST.LET_OP]: 1, [ERNST.NIET_GEMETEN]: 2, [ERNST.KRITIEK]: 3 };

/** Een JSON-bestand lezen zonder het te maken en zonder te gokken. */
function leesOfNull(pad) {
  if (!existsSync(pad)) return null;
  try { return JSON.parse(readFileSync(pad, 'utf8')); } catch { return undefined; }
}

function signaal(naam, ernst, { gemeten, waar, waarde = null, grond }) {
  return { signaal: naam, ernst, gemeten, waar, waarde, grond };
}

/**
 * Hoeveel weesbestanden staan er onder `stage/`?
 *
 * Een bestand onder `stage/` is een cyclus die halverwege is afgebroken; de
 * herstelstap ruimt ze op. Staat er iets, dan is er een onderbreking die nog
 * niet is hersteld — en dat is precies wat §10's "herstel na onderbreking"
 * bewaakt. Bestaat de map niet, dan is dit NIET GEMETEN en geen nul.
 */
function weesstages(werkmap) {
  const wortels = [join(werkmap, 'bronnen'), join(werkmap, 'afgeleiden')];
  let gemeten = false;
  const gevonden = [];
  for (const wortel of wortels) {
    if (!existsSync(wortel)) continue;
    gemeten = true;
    for (const naam of readdirSync(wortel)) {
      const stage = join(wortel, naam, 'stage');
      if (!existsSync(stage)) continue;
      for (const b of readdirSync(stage)) gevonden.push(`${naam}/${b}`);
    }
  }
  return { gemeten, gevonden };
}

/**
 * Het gezondheidsoordeel over het actualisatiemodel.
 *
 * @param {string} opties.werkmap    de werkmap van de scheduler (niet aangemaakt)
 * @param {object} opties.register   BRONREGISTER
 * @param {object} opties.graaf      `bouwGraaf()`
 * @param {object} opties.actualiteit  de uitkomst van `actualiteitSamenvatting()`
 *                                     (injecteerbaar; zij leest 442 datasets)
 */
export function monitoring({
  /* `werkmap: gegeven` MET EEN `||` ERONDER en geen standaardparameter, en dat
     is dezelfde val die `opslag()` in zijn eigen kop beschrijft: een aanroeper
     die `{ werkmap: null }` doorgeeft — een CLI-vlag die niet is meegegeven —
     krijgt met een standaardparameter een `join(null, …)` en een stapeldump in
     plaats van de standaardmap. Gemeten: `cli.mjs veertien` viel hier precies
     zo om voordat deze regel er stond. */
  werkmap: gegeven = null,
  register = null,
  graaf = null,
  taken = null,
  omgeving = process.env,
  actualiteit = null,
} = {}) {
  const werkmap = gegeven || STANDAARD_WERKMAP;
  const signalen = [];

  /* ---- 1 · BRONACTUALITEIT — leest gecommitte data, dus altijd meetbaar --- */
  const act = actualiteit || actualiteitSamenvatting();
  const verouderd = act.verouderde_bronnen || [];
  const omvallend = verouderd.filter((b) => b.gevolg === 'RAPPORT_VALT_OM');
  signalen.push(signaal('BRONACTUALITEIT',
    omvallend.length ? ERNST.KRITIEK : (verouderd.length ? ERNST.LET_OP : ERNST.GEZOND), {
      gemeten: true,
      waar: 'scripts/sync/actualiteit.mjs::actualiteitSamenvatting()',
      waarde: {
        peildatum: act.peildatum,
        verouderde_bronnen: verouderd.length,
        waarvan_rapport_valt_om: omvallend.length,
        welke: verouderd.map((b) => `${b.bron}: ${b.te_laat_dagen} dagen te laat, ${b.gevolg}`),
      },
      grond: omvallend.length
        ? `${omvallend.length} verouderde bron(nen) waarvan het bronregister zegt dat het rapport omvalt`
        : (verouderd.length ? `${verouderd.length} bron(nen) voorbij hun houdbaarheid, geen daarvan laat een rapport omvallen`
          : 'geen enkele bron is voorbij zijn houdbaarheid'),
    }));

  /* ---- 2 · §10-NALEVING — leest het register en de graaf, dus meetbaar ----- */
  if (register) {
    const n = naleving({ register, graaf, taken, omgeving });
    signalen.push(signaal('NALEVING_PARAGRAAF_10',
      n.naleeft_niet ? ERNST.KRITIEK : (n.niet_gemeten ? ERNST.NIET_GEMETEN : ERNST.GEZOND), {
        gemeten: true,
        waar: 'scripts/sync/scheduler/naleving.mjs::naleving()',
        waarde: {
          bronnen: n.bronnen, naleeft: n.naleeft, naleeft_niet: n.naleeft_niet, niet_gemeten: n.niet_gemeten,
          welke_niet: n.rijen.filter((r) => r.naleeft !== true).map((r) => `${r.bron}: ${r.eindstand}`),
        },
        grond: n.eis_gehaald
          ? 'elke bron staat in een geldige eindstand onder §10'
          : `${n.naleeft_niet} bron(nen) zonder route en ${n.niet_gemeten} onbeoordeeld`,
      }));
  } else {
    signalen.push(signaal('NALEVING_PARAGRAAF_10', ERNST.NIET_GEMETEN, {
      gemeten: false,
      waar: 'scripts/sync/scheduler/naleving.mjs::naleving()',
      grond: 'geen bronregister meegegeven; zonder register is de nalevingsstand niet te bepalen',
    }));
  }

  /* ---- 3 · DODE LETTERS — in de werkmap, dus NIET altijd meetbaar --------- */
  const dode = leesOfNull(join(werkmap, 'dode-letters.json'));
  signalen.push(dode === null
    ? signaal('DODE_LETTERS', ERNST.NIET_GEMETEN, {
      gemeten: false,
      waar: `${werkmap}/dode-letters.json`,
      grond: 'het bestand bestaat niet. Dat is GEEN nul dode letters: in een werkboom waarin de '
        + 'scheduler nooit heeft gelopen bestaat de werkmap niet, en dan is er niets gemeten',
    })
    : signaal('DODE_LETTERS',
      (dode?.letters?.length || dode?.rij?.length || (Array.isArray(dode) ? dode.length : 0)) ? ERNST.KRITIEK : ERNST.GEZOND, {
        gemeten: true,
        waar: `${werkmap}/dode-letters.json`,
        waarde: dode === undefined ? null : dode,
        grond: dode === undefined
          ? 'het bestand staat er maar is geen geldige JSON'
          : 'een dode letter is een bron die het na alle herkansingen heeft opgegeven; dat vraagt een mens',
      }));

  /* ---- 4 · HERKANSINGEN — de backoffladder op schijf ---------------------- */
  const retry = leesOfNull(join(werkmap, 'retrystaat.json'));
  signalen.push(retry === null
    ? signaal('HERKANSINGEN', ERNST.NIET_GEMETEN, {
      gemeten: false,
      waar: `${werkmap}/retrystaat.json`,
      grond: 'het bestand bestaat niet; er is geen ladder gelezen en dus ook geen lege ladder gemeten',
    })
    : signaal('HERKANSINGEN', (retry?.rij?.length || 0) ? ERNST.LET_OP : ERNST.GEZOND, {
      gemeten: true,
      waar: `${werkmap}/retrystaat.json`,
      waarde: { wachtend: retry?.rij?.length || 0, bronnen: (retry?.rij || []).map((x) => `${x.bron}: poging ${x.poging}`) },
      grond: (retry?.rij?.length || 0)
        ? 'bronnen in de ladder zijn mislukt en wachten op een volgende poging; dat is het model dat werkt, '
          + 'maar het hoort gezien te worden'
        : 'geen enkele bron wacht op een herkansing',
    }));

  /* ---- 5 · ONDERBROKEN CYCLI — weesbestanden onder stage/ ---------------- */
  const wees = weesstages(werkmap);
  signalen.push(!wees.gemeten
    ? signaal('ONDERBROKEN_CYCLI', ERNST.NIET_GEMETEN, {
      gemeten: false,
      waar: `${werkmap}/{bronnen,afgeleiden}/*/stage/`,
      grond: 'geen van beide mappen bestaat; er is geen stage gelezen en dus geen lege stage gemeten',
    })
    : signaal('ONDERBROKEN_CYCLI', wees.gevonden.length ? ERNST.LET_OP : ERNST.GEZOND, {
      gemeten: true,
      waar: `${werkmap}/{bronnen,afgeleiden}/*/stage/`,
      waarde: { weesbestanden: wees.gevonden.length, welke: wees.gevonden.slice(0, 10) },
      grond: wees.gevonden.length
        ? 'een bestand onder stage/ is een afgebroken cyclus; de herstelstap van de volgende cyclus ruimt '
          + 'hem op, maar zolang hij er staat is er een onderbreking die niet is hersteld'
        : 'geen enkel weesbestand onder stage/',
    }));

  /* ---- 6 · LAATSTE CYCLUS — uit het journaal ----------------------------- */
  const journaalpad = join(werkmap, 'journaal.ndjson');
  if (!existsSync(journaalpad)) {
    signalen.push(signaal('LAATSTE_CYCLUS', ERNST.NIET_GEMETEN, {
      gemeten: false,
      waar: journaalpad,
      grond: 'er is geen journaal; wanneer de laatste cyclus liep en hoe hij eindigde is niet gemeten',
    }));
  } else {
    const regels = readFileSync(journaalpad, 'utf8').split('\n').filter(Boolean);
    const eindes = [];
    for (const r of regels) {
      try { const j = JSON.parse(r); if (j.soort === 'CYCLUS_EINDE') eindes.push(j); } catch { /* een halve regel is geen einde */ }
    }
    const laatste = eindes[eindes.length - 1] || null;
    signalen.push(signaal('LAATSTE_CYCLUS',
      !laatste ? ERNST.NIET_GEMETEN : (String(laatste.oordeel) === 'PASS' ? ERNST.GEZOND : ERNST.KRITIEK), {
        gemeten: Boolean(laatste),
        waar: journaalpad,
        waarde: laatste ? { op: laatste.op || laatste.tijd || null, oordeel: laatste.oordeel ?? null, cyclus: laatste.cyclus ?? null } : null,
        grond: !laatste
          ? `het journaal draagt ${regels.length} regel(s) en geen enkele CYCLUS_EINDE; er is geen cyclus `
            + 'gemeten die is afgerond'
          : `de laatste afgeronde cyclus eindigde op '${laatste.oordeel}'`,
      }));
  }

  /* ---- het totaaloordeel ------------------------------------------------- */
  const zwaarste = signalen.reduce((z, s) => (ZWAARTE[s.ernst] > ZWAARTE[z] ? s.ernst : z), ERNST.GEZOND);
  const kritiek = signalen.filter((s) => s.ernst === ERNST.KRITIEK);
  const letop = signalen.filter((s) => s.ernst === ERNST.LET_OP);
  const blind = signalen.filter((s) => s.ernst === ERNST.NIET_GEMETEN);

  return {
    werkmap,
    signalen,
    gemeten: signalen.filter((s) => s.gemeten).length,
    niet_gemeten: blind.length,
    ernst: zwaarste,
    /* DRIETALLIG, EN DE VOLGORDE IS EEN BESLUIT. Een gemeten kritiek signaal
       gaat voor een leemte, want dat is een bekend defect. Zonder kritiek en
       zonder waarschuwing is een leemte `null` en niet `true`: dan is niet
       gemeten dat het goed staat. */
    gezond: kritiek.length || letop.length ? false : (blind.length ? null : true),
    kritiek: kritiek.map((s) => s.signaal),
    let_op: letop.map((s) => s.signaal),
    blind: blind.map((s) => s.signaal),
    /* OF DEZE LAAG ZELF DRAAIT, en dat is een andere vraag dan of het model
       gezond is. §10 vraagt dat monitoring BESTAAT; dat is aangetoond wanneer
       er signalen zijn en er minstens één werkelijk is gelezen. Een rode
       gezondheid is dan geen ontbrekende monitoring maar een werkende. */
    monitoring_draait: signalen.length > 0 && signalen.some((s) => s.gemeten),
  };
}
