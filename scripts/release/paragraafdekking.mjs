#!/usr/bin/env node
/* ============================================================================
   PARAGRAAFDEKKING — de matrix tegen de OORSPRONKELIJKE paragraaflijst
   ----------------------------------------------------------------------------
     node scripts/release/paragraafdekking.mjs [--json]

   DE STRUCTURELE OORZAAK, en dat is waarom deze poort bestaat.

   Er was geen enkele dekkingscontrole van de requirementmatrix tegen de
   paragraaflijst van de opdracht. `docs/strategisch-dossier/valideer.mjs`
   valideert de VORM van de elf velden van §6; `matrix.test.mjs` valideert de
   interne consistentie van de matrix. Beide nemen de matrix als noemer.

   Gevolg: §59 Deploymentvoorbereiding kon VOLLEDIG wegvallen — geen id, geen
   acceptatiecriterium, geen status, geen testbewijs — zonder dat één toets
   rood werd. Dat is precies de val die §22 beschrijft: wie de dekking meet
   met de dekking zelf als noemer, meet niets.

   DE NOEMER KOMT HIER UIT DE OPDRACHT. Elke `## N. Titel` in
   `01-opdracht-final-completion.md` is een paragraaf, en elke paragraaf moet
   in één van drie toestanden vallen:

     GEDEKT_IN_MATRIX     een requirement noemt haar in zijn `herkomst`
     GEDEKT_BUITEN_MATRIX haar oplevering is een DOCUMENT en geen requirement;
                          dat document moet dan wél bestaan, en dat wordt
                          gecontroleerd
     UITVOERINGSREGEL     een instructie aan de uitvoerder zonder oplevering

   Alles daarbuiten heet ONTBREEKT. Een paragraaf zonder toestand is dus niet
   stil in orde; zij is een bevinding.

   ----------------------------------------------------------------------------
   WAAROM DIE DERDE EN VIERDE TOESTAND ER ZIJN, en waarom zij geen vrijbrief
   zijn.

   Niet elke paragraaf hoort een requirement te worden. §83 zegt "Begin
   onmiddellijk"; daar is geen acceptatiecriterium voor te schrijven. Een
   tweewaardige poort zou óf elke instructie als gat melden — en dan leest
   niemand de lijst meer — óf het onderscheid moeten raden.

   DAAROM DRAAGT ELKE UITZONDERING EEN REDEN, en bij een document ook een
   PAD dat moet bestaan. Een uitzondering zonder reden is een plek om een gat
   in te verbergen, en een pad dat niet bestaat is een belofte.

   WAT DEZE POORT NIET DOET. Zij verandert `requirements.mjs` niet en zij
   verzint geen requirement. Zij meldt per paragraaf de toestand; een
   ontbrekende requirement toevoegen is werk aan de matrix.
   ========================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIT_BESTAND = fileURLToPath(import.meta.url);
export const WORTEL = resolve(dirname(DIT_BESTAND), '..', '..');
export const OPDRACHTPAD = join(WORTEL, 'docs', 'strategisch-dossier', '01-opdracht-final-completion.md');
export const MATRIXPAD = join(WORTEL, 'docs', 'strategisch-dossier', 'requirements.mjs');

/** Elke `## N. Titel` uit de opdracht, in de orde van het document. */
export function paragrafenUitOpdracht(pad = OPDRACHTPAD) {
  if (!existsSync(pad)) return { ok: false, waarom: 'de opdracht staat niet op zijn plek', paragrafen: [] };
  const tekst = readFileSync(pad, 'utf8');
  const paragrafen = [...tekst.matchAll(/^##\s*(\d+)\.\s*(.+)$/gm)]
    .map((m) => ({ nr: Number(m[1]), titel: m[2].trim() }));
  if (!paragrafen.length) return { ok: false, waarom: 'de opdracht draagt geen enkele paragraafkop', paragrafen: [] };
  /* TWEE KOPPEN MET HETZELFDE NUMMER zou de noemer stil halveren. */
  const dubbel = paragrafen.map((p) => p.nr).filter((n, i, a) => a.indexOf(n) !== i);
  if (dubbel.length) {
    return { ok: false, waarom: `dubbele paragraafnummers: ${[...new Set(dubbel)].join(', ')}`, paragrafen };
  }
  return { ok: true, paragrafen };
}

/**
 * Welke paragrafen noemt de matrix, en met welke requirement-id's?
 *
 * LEEST DE BRONTEKST en importeert de module niet. Dat is met opzet: een
 * `import` zou de LAATSTE van twee `status:`-sleutels in een objectliteral
 * stil laten winnen — in deze repository droegen 21 requirementblokken twee
 * `status:`-sleutels. Voor de HERKOMST maakt dat hier niet uit, maar een
 * poort die zijn gegevens uit een parser haalt, erft stil elke voorkeur van
 * die parser. De regex leest wat er STAAT.
 */
export function paragrafenUitMatrix(pad = MATRIXPAD) {
  if (!existsSync(pad)) return { ok: false, waarom: 'de requirementmatrix staat niet op zijn plek', perParagraaf: new Map() };
  const tekst = readFileSync(pad, 'utf8');
  const blokken = [...tekst.matchAll(/id:\s*'([A-Z]+-\d+)'[\s\S]{0,400}?herkomst:\s*'([^']*)'/g)];
  const perParagraaf = new Map();
  for (const [, id, herkomst] of blokken) {
    for (const m of herkomst.matchAll(/§\s*(\d+)/g)) {
      const nr = Number(m[1]);
      if (!perParagraaf.has(nr)) perParagraaf.set(nr, []);
      perParagraaf.get(nr).push(id);
    }
  }
  if (!blokken.length) return { ok: false, waarom: 'geen enkel requirementblok gelezen', perParagraaf };
  return { ok: true, blokken: blokken.length, perParagraaf };
}

/* ----------------------------------------------------------------------------
   DE PARAGRAFEN DIE GEEN REQUIREMENT HOREN TE ZIJN
   ----------------------------------------------------------------------------
   Elke regel draagt een REDEN, en bij een oplevering buiten de matrix ook een
   PAD dat moet bestaan. Deze tabel is de enige plek waar een paragraaf buiten
   de requirementdekking mag vallen; staat een paragraaf hier niet en in de
   matrix niet, dan is zij een bevinding.
-------------------------------------------------------------------------- */
export const UITVOERINGSREGELS = Object.freeze({
  1: 'een directiebesluit: de opdracht zelf, geen op te leveren functionaliteit',
  3: 'de scopeafbakening; de onderdelen erin zijn elk apart een eigen paragraaf',
  5: 'de uitvoeringsbevoegdheid: wat de uitvoerder mag, geen oplevering',
  7: 'de regel GEEN ONNODIGE HERBOUW: een werkwijze, geen functionaliteit',
  49: 'de algemene uitvoeringsregel bij een ontbrekende externe toegang',
  68: 'de werkverdeling over parallelle werkstromen: een werkwijze',
  70: 'het verbod op tussentijdse directievragen: een werkwijze',
  71: 'de werkwijze bij een externe blokkade; de UITKOMST staat in §26',
  72: 'het verbod op kunstmatige voortgang: een maatstaf, geen oplevering',
  82: 'de stopvoorwaarden: zij gelden over de hele ronde en niet per onderdeel',
  83: 'de slotinstructie: begin onmiddellijk, werk zelfstandig',
});

export const BUITEN_DE_MATRIX = Object.freeze({
  6: {
    pad: 'docs/strategisch-dossier/gaten/register.json',
    reden: 'de gap-analyse levert een REGISTER op en geen functionaliteit; '
      + 'een requirement erover zou zijn eigen noemer zijn',
  },
  69: {
    pad: 'docs/autonoom/voortgang.json',
    reden: 'de voortgangsadministratie is een bestand dat tijdens de ronde wordt bijgehouden',
  },
  75: {
    pad: 'docs/strategisch-dossier/requirements.mjs',
    reden: 'de eindstatus per requirement is een VELD in de matrix zelf; '
      + 'een requirement erover zou naar zichzelf verwijzen',
  },
  78: {
    pad: 'docs/strategisch-dossier/releaseplan.md',
    reden: 'de drie gereedheidsniveaus staan als fasen in het releaseplan',
  },
  81: {
    pad: 'docs/strategisch-dossier/eindrapport.md',
    reden: 'het eindrapport is het document zelf',
  },
});

export const TOESTAND = Object.freeze({
  IN_MATRIX: 'GEDEKT_IN_MATRIX',
  BUITEN_MATRIX: 'GEDEKT_BUITEN_MATRIX',
  UITVOERINGSREGEL: 'UITVOERINGSREGEL',
  ONTBREEKT: 'ONTBREEKT',
});

/* ========================================================================== */
/**
 * @param {object} [opties]
 * @param {object} [opties.uitvoeringsregels] De uitzonderingstabel.
 * @param {object} [opties.buitenDeMatrix]    De documententabel.
 *
 * WAAROM DIE TWEE PARAMETERS BESTAAN, en het is geen testhaak. De poort
 * weigert een uitzondering voor een paragraaf die de opdracht niet heeft —
 * dode vracht die een lezer laat denken dat er iets is afgedekt. Op een
 * WEGWERPOPDRACHT met twee paragrafen zijn de echte tabellen dus per
 * definitie dode vracht, en zou elke fixtureproef om die reden rood staan.
 * Zonder deze parameters is de poort dus niet op een fixture te meten, en een
 * poort die alleen op de echte boom draait, is niet te weerleggen.
 */
export function meet({
  opdracht = OPDRACHTPAD, matrix = MATRIXPAD, wortel = WORTEL,
  uitvoeringsregels = UITVOERINGSREGELS, buitenDeMatrix = BUITEN_DE_MATRIX,
} = {}) {
  const o = paragrafenUitOpdracht(opdracht);
  if (!o.ok) return { ok: false, waarom: o.waarom, paragrafen: [] };
  const m = paragrafenUitMatrix(matrix);
  if (!m.ok) return { ok: false, waarom: m.waarom, paragrafen: [] };

  const paragrafen = o.paragrafen.map((p) => {
    const ids = m.perParagraaf.get(p.nr);
    if (ids && ids.length) {
      return { ...p, toestand: TOESTAND.IN_MATRIX, requirements: ids, reden: null, pad: null, pad_bestaat: null };
    }
    if (Object.hasOwn(buitenDeMatrix, p.nr)) {
      const b = buitenDeMatrix[p.nr];
      return {
        ...p,
        toestand: TOESTAND.BUITEN_MATRIX,
        requirements: [],
        reden: b.reden,
        pad: b.pad,
        /* EEN BELOFTE DIE NIET BESTAAT IS GEEN DEKKING. */
        pad_bestaat: existsSync(join(wortel, b.pad)),
      };
    }
    if (Object.hasOwn(uitvoeringsregels, p.nr)) {
      return {
        ...p,
        toestand: TOESTAND.UITVOERINGSREGEL,
        requirements: [],
        reden: uitvoeringsregels[p.nr],
        pad: null,
        pad_bestaat: null,
      };
    }
    return { ...p, toestand: TOESTAND.ONTBREEKT, requirements: [], reden: null, pad: null, pad_bestaat: null };
  });

  const ontbreekt = paragrafen.filter((p) => p.toestand === TOESTAND.ONTBREEKT);
  const loosPad = paragrafen.filter((p) => p.toestand === TOESTAND.BUITEN_MATRIX && p.pad_bestaat === false);
  /* EEN UITZONDERING VOOR EEN PARAGRAAF DIE NIET BESTAAT is dode vracht die
     een latere lezer laat denken dat er iets is afgedekt. */
  const bekend = new Set(o.paragrafen.map((p) => p.nr));
  const vreemd = [
    ...Object.keys(uitvoeringsregels).map(Number),
    ...Object.keys(buitenDeMatrix).map(Number),
  ].filter((n) => !bekend.has(n));
  /* EN EEN REQUIREMENT DAT EEN PARAGRAAF NOEMT DIE NIET BESTAAT. */
  const matrixVreemd = [...m.perParagraaf.keys()].filter((n) => !bekend.has(n)).sort((a, b) => a - b);

  return {
    ok: ontbreekt.length === 0 && loosPad.length === 0 && vreemd.length === 0 && matrixVreemd.length === 0,
    totaal: paragrafen.length,
    requirementblokken: m.blokken,
    paragrafen,
    per_toestand: Object.fromEntries(
      Object.values(TOESTAND).map((t) => [t, paragrafen.filter((p) => p.toestand === t).length]),
    ),
    ontbreekt: ontbreekt.map((p) => `§${p.nr} ${p.titel}`),
    ontbrekende_nummers: ontbreekt.map((p) => p.nr),
    pad_ontbreekt: loosPad.map((p) => `§${p.nr} verwijst naar ${p.pad}, en dat bestaat niet`),
    uitzondering_zonder_paragraaf: vreemd,
    matrix_noemt_onbekende_paragraaf: matrixVreemd,
  };
}

/* ---------------------------------------------------------------------- CLI */
const IS_HOOFDMODULE = Boolean(process.argv[1])
  && resolve(process.argv[1]) === resolve(DIT_BESTAND);

if (IS_HOOFDMODULE) {
  const r = meet();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(r, null, 2));
    process.exit(r.ok ? 0 : 1);
  }
  console.log('');
  console.log('PARAGRAAFDEKKING — de matrix tegen de paragraaflijst van de opdracht');
  console.log('='.repeat(92));
  console.log('');
  if (r.waarom) {
    console.log(`  NIET GEMETEN: ${r.waarom}`);
    process.exit(1);
  }
  console.log(`  paragrafen in de opdracht   ${r.totaal}`);
  console.log(`  requirementblokken gelezen  ${r.requirementblokken}`);
  console.log('');
  for (const [toestand, aantal] of Object.entries(r.per_toestand)) {
    console.log(`  ${String(aantal).padStart(4)}  ${toestand}`);
  }
  console.log('');
  if (r.ontbreekt.length) {
    console.log(`  ONTBREEKT — geen requirement, geen document en geen uitvoeringsregel  (${r.ontbreekt.length})`);
    for (const p of r.ontbreekt) console.log(`      ${p}`);
    console.log('');
  }
  if (r.pad_ontbreekt.length) {
    console.log(`  BELOFTE ZONDER BESTAND  (${r.pad_ontbreekt.length})`);
    for (const p of r.pad_ontbreekt) console.log(`      ${p}`);
    console.log('');
  }
  if (r.uitzondering_zonder_paragraaf.length) {
    console.log(`  UITZONDERING VOOR EEN PARAGRAAF DIE NIET BESTAAT: §${r.uitzondering_zonder_paragraaf.join(', §')}`);
  }
  if (r.matrix_noemt_onbekende_paragraaf.length) {
    console.log(`  DE MATRIX NOEMT EEN PARAGRAAF DIE DE OPDRACHT NIET HEEFT: §${r.matrix_noemt_onbekende_paragraaf.join(', §')}`);
  }
  console.log('='.repeat(92));
  console.log(r.ok
    ? 'UITSLAG = DEKKING VOLLEDIG — elke paragraaf heeft een requirement, een document of een reden'
    : 'UITSLAG = DEKKING ONVOLLEDIG — de paragrafen hierboven vallen buiten elke dekking');
  console.log('');
  process.exit(r.ok ? 0 : 1);
}
