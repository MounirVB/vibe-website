/* ============================================================================
   DE SEO-NAAD WORDT GEMETEN, NIET BEWEERD — schakel 8 van §36 en §11
   ----------------------------------------------------------------------------
   DE NAAD ZELF, in één alinea. De scheduler bewaart elke bronversie in zijn
   eigen versieopslag en geeft de bevestigde versie door aan de lagen erna. De
   SEO-laag is de enige die hem NIET aanneemt: `scripts/seo/pseo/entiteiten.mjs`
   leest `data/geo/gemeenten.json` en `data/bewijs/netbeheerders.json` via
   `laadGemeenten()` en `laadBewijsregister()` ZONDER padargument, en die
   functies vallen dan terug op het pad in de repositoriewortel. Een bronversie
   uit de versieopslag bereikt de kandidatenlijst daarom niet. Wat de keten hier
   WEL draagt, is een afhankelijkheidsuitspraak: de lijst wordt per cyclus
   herberekend en aan de gewijzigde bronnen gebonden. Dat is een NAAD en geen
   PASS — en geen GAT, want de schakel loopt.

   ───────────────────── WAAROM DEZE MODULE ER IS ──────────────────────────────
   De naad stond tot nu toe als VASTE TEKST in `ketenproef.mjs`, met de
   vindplaatsen erin: `laadBewijsregister()` op r349, r716 en r874. Twee van die
   drie regelnummers waren op 5 december 2026 al onjuist — gemeten staan ze op
   349, 753 en 911. Een naad die zijn eigen vindplaats vastpint, veroudert bij de
   eerste regel die erboven wordt bijgeschreven, en dan wijst de uitslag van de
   ketenproef naar code die daar niet staat.

   Daarom meet deze module de naad bij elke run, langs drie onafhankelijke wegen:

     1 DE VINDPLAATSEN — hoeveel aanroepen zonder padargument staan er, in welke
       functie, op welke regel? Gemeten op de CODE: commentaar en tekenreeksen
       gaan er eerst uit met de helpers van `scripts/qa/statisch.mjs`, zodat een
       toelichting waarin `laadGemeenten()` valt niet als aanroep meetelt. Het
       aantal wordt daarna tegen diezelfde helpers gekruist; wijken de twee
       tellingen, dan is de uitkomst NIET GEMETEN en niet een getal.

     2 DE LOADERS — nemen zij een pad aan? Gemeten door een gemuteerde kopie van
       beide registers in een tijdelijke map te zetten en de loaders daarop aan
       te roepen. Dragen zij het merk, dan is de naad GEEN beperking van de
       loaders maar van hun aanroepers. Dat onderscheid bepaalt of er code te
       schrijven valt en waar.

     3 DE DOORGIFTE — komt een geïnjecteerd register werkelijk aan? Gemeten door
       `alleKandidaten()` met die twee tijdelijke paden aan te roepen en te
       zoeken naar het merk in de volle kandidatenlijst.

   MET EEN POSITIEVE CONTROLE, en zonder haar is weg 3 waardeloos. Een meting
   die zoekt of een merk NIET voorkomt, slaagt ook als de detector niets kan
   zien. Daarom wordt eerst geteld hoeveel gemeentenamen UIT het gecommitte
   register wél letterlijk in de kandidatenlijst staan. Is dat aantal nul, dan
   kan een gemuteerde naam er ook niet in staan en is de doorgifte NIET GEMETEN
   (`null`) in plaats van "niet aangekomen" (`false`).

   DRIETALLIG, overal: `true` / `false` / `null`, waar `null` NIET GEMETEN
   betekent. `doorgifte_aangekomen === true` betekent dat de naad DICHT is; dan
   hoort schakel 8 PASS te geven zonder dat iemand deze module bijwerkt.

   NUL VERZOEKEN NAAR BUITEN. Alles leest van schijf; de tijdelijke map staat
   onder `tmpdir()`.
   ========================================================================== */
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WORTEL } from './opslag.mjs';
import { GEMEENTELIJST, NETBEHEERDERREGISTER } from './taken.mjs';
import { zonderCommentaar, zonderTekenreeksen } from '../../qa/statisch.mjs';

/** Het bestand met de naad, als pad vanaf de repositoriewortel. */
export const NAADBESTAND = 'scripts/seo/pseo/entiteiten.mjs';

/** De twee loaders die een padargument KENNEN maar het hier niet krijgen. */
export const LOADERS = Object.freeze(['laadGemeenten', 'laadBewijsregister']);

/**
 * Het merk in de gemuteerde registers.
 *
 * Een tekenreeks die in geen van beide gecommitte registers voorkomt — dat
 * wordt gemeten en niet aangenomen. Zou hij er wel in staan, dan zou de
 * doorgiftemeting altijd "aangekomen" melden.
 */
export const MERK = 'NAADMERK-ZEVEN';

/* ====================================================== 1 · de vindplaatsen */

/**
 * COMMENTAAR ERUIT MET BEHOUD VAN DE REGELINDELING.
 *
 * `zonderCommentaar()` uit `scripts/qa/statisch.mjs` vervangt een blokcommentaar
 * door ÉÉN spatie en trekt daarmee alle regels erin samen. Voor een poort die
 * alleen wil weten OF iets in de code staat is dat genoeg; voor een bevinding
 * met een regelnummer niet — elk nummer ná het eerste blokcommentaar schuift
 * dan op. Gemeten op `entiteiten.mjs`: r104 wordt r37.
 *
 * Deze variant houdt de regels heel. Eerst gaan de TEKENREEKSEN eruit (die
 * helper bewaart de regels al), zodat een `/*` in een tekenreeks geen
 * commentaar opent; daarna wordt elk blokcommentaar vervangen door zijn eigen
 * witruimte; pas dan gaat `zonderCommentaar()` per regel over de rest, voor de
 * regelcommentaren. Dat laatste mag per regel omdat er op dat moment geen
 * blokcommentaar meer staat.
 */
export function zonderCommentaarMetRegels(bron) {
  const zonderTekst = zonderTekenreeksen(String(bron));
  const zonderBlokken = zonderTekst.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  return zonderBlokken.split('\n').map((r) => zonderCommentaar(r)).join('\n');
}

/** De naam van de functie waarin een regel valt: de laatste declaratie erboven. */
function omliggendeFunctie(regels, index) {
  for (let i = index; i >= 0; i -= 1) {
    const m = regels[i].match(/^(?:export\s+)?(?:async\s+)?function\s+([A-Za-z0-9_$]+)\s*\(/);
    if (m) return m[1];
  }
  return null;
}

/**
 * ELKE AANROEP VAN DE TWEE LOADERS IN HET NAADBESTAND, met en zonder pad.
 *
 * @returns {{bestand:string, bestaat:boolean, zonder_pad:Array, met_pad:Array,
 *            aantal_zonder_pad:number|null, reden:string|null}}
 */
export function vindplaatsen({ wortel = WORTEL, bestand = NAADBESTAND } = {}) {
  const pad = join(wortel, bestand);
  if (!existsSync(pad)) {
    return {
      bestand,
      bestaat: false,
      zonder_pad: [],
      met_pad: [],
      aantal_zonder_pad: null,
      reden: `${bestand} bestaat niet in deze boom; de naad is dan niet te meten`,
    };
  }
  const bron = readFileSync(pad, 'utf8');
  const code = zonderCommentaarMetRegels(bron);
  const regels = code.split('\n');

  const zonderPad = [];
  const metPad = [];
  for (const naam of LOADERS) {
    const re = new RegExp(`\\b${naam}\\s*\\(([^)]*)\\)`);
    regels.forEach((regel, i) => {
      const m = regel.match(re);
      if (!m) return;
      const rij = { loader: naam, regel: i + 1, functie: omliggendeFunctie(regels, i) };
      if (m[1].trim() === '') zonderPad.push(rij);
      else metPad.push({ ...rij, argument: m[1].trim() });
    });
  }

  /* DE KRUISCONTROLE MET DE HELPERS ZELF. Wijkt mijn regelbehoudende variant af
     van `zonderCommentaar(zonderTekenreeksen(...))` in het AANTAL, dan meet een
     van de twee iets anders dan code en is dit geen getal maar een vermoeden. */
  const viaDeHelpers = zonderCommentaar(zonderTekenreeksen(bron));
  const telViaHelpers = LOADERS.reduce((n, naam) => {
    const alle = viaDeHelpers.match(new RegExp(`\\b${naam}\\s*\\(\\s*\\)`, 'g')) || [];
    return n + alle.length;
  }, 0);
  if (telViaHelpers !== zonderPad.length) {
    return {
      bestand,
      bestaat: true,
      zonder_pad: zonderPad,
      met_pad: metPad,
      aantal_zonder_pad: null,
      reden: `de regelbehoudende lezing telt ${zonderPad.length} aanroepen zonder pad en `
        + `zonderCommentaar(zonderTekenreeksen()) telt ${telViaHelpers}; bij een verschil `
        + 'meet een van de twee geen code',
    };
  }

  return {
    bestand,
    bestaat: true,
    zonder_pad: zonderPad,
    met_pad: metPad,
    aantal_zonder_pad: zonderPad.length,
    reden: null,
  };
}

/* ================================================ 2 en 3 · de echte doorgifte */

/** Een gemuteerde kopie van beide registers in een eigen tijdelijke map. */
export function gemerkteRegisters({ wortel = WORTEL, merk = MERK } = {}) {
  const map = mkdtempSync(join(tmpdir(), 'seonaad-'));

  const gPad = join(wortel, GEMEENTELIJST);
  const bPad = join(wortel, NETBEHEERDERREGISTER);
  const gBron = readFileSync(gPad, 'utf8');
  const bBron = readFileSync(bPad, 'utf8');

  /* HET MERK MOET NIEUW ZIJN. Stond het al in een van beide registers, dan zou
     de doorgiftemeting het merk vinden zonder dat er iets is doorgegeven. */
  if (gBron.includes(merk) || bBron.includes(merk)) {
    return { map, merk, bruikbaar: false, reden: `het merk '${merk}' staat al in een gecommit register` };
  }

  const g = JSON.parse(gBron);
  const lijst = Array.isArray(g) ? g : g.gemeenten;
  /* ALLE gemeenten worden omgedoopt en niet één. Welke gemeenten in de
     kandidatenlijst belanden, is een steekproef met een eigen grens
     (`gemeenten({ max = 4 })`); een mutatie op één gemeente zou buiten die
     steekproef kunnen vallen en dan meet dit niets. De SLUG blijft staan, zodat
     de routes niet verschuiven en het merk het enige verschil is. */
  for (const r of lijst) {
    r.naam = `${merk} ${r.naam}`;
    r.naam_officieel = r.naam;
  }
  const gUit = join(map, 'gemeenten.json');
  writeFileSync(gUit, JSON.stringify(g));

  const b = JSON.parse(bBron);
  for (const rij of Object.values(b.per_gemeente || {})) {
    if (rij?.netbeheerder) rij.netbeheerder = merk;
  }
  if (Array.isArray(b.netbeheerders)) {
    b.netbeheerders = [...b.netbeheerders, {
      label: merk, naam: `${merk} B.V.`, code: merk, website: 'https://example.invalid',
    }];
  }
  const bUit = join(map, 'netbeheerders.json');
  writeFileSync(bUit, JSON.stringify(b));

  return { map, merk, bruikbaar: true, reden: null, gemeentenpad: gUit, bewijspad: bUit };
}

/**
 * MEET OF EEN GEÏNJECTEERD REGISTER DE KANDIDATENLIJST BEREIKT.
 *
 * @param {object} opties
 * @param {Function} [opties.kandidaten] `alleKandidaten`; injecteerbaar voor de toetsen
 * @param {Function} [opties.loaders]    `{ laadGemeenten, laadBewijsregister }`
 * @returns {Promise<object>} met `aangekomen: true|false|null`
 */
export async function meetDoorgifte({
  wortel = WORTEL, kandidaten = null, loaders = null, merk = MERK,
} = {}) {
  const bouwer = kandidaten || (await import('../../seo/pseo/kandidaten.mjs')).alleKandidaten;
  const laders = loaders || await import('../../rapport/netbeheerder-intelligence.mjs');

  const registers = gemerkteRegisters({ wortel, merk });
  if (!registers.bruikbaar) {
    return {
      aangekomen: null, loader_neemt_een_pad: null, positieve_controle: null, reden: registers.reden,
    };
  }

  /* 2 · NEMEN DE LOADERS EEN PAD AAN? Beide, of het is geen meting. */
  const gemeentenMerk = (() => {
    try {
      const g = laders.laadGemeenten(registers.gemeentenpad);
      const lijst = Array.isArray(g) ? g : (g.gemeenten || []);
      return lijst.some((r) => String(r.naam).startsWith(merk));
    } catch { return false; }
  })();
  const bewijsMerk = (() => {
    try {
      const b = laders.laadBewijsregister(registers.bewijspad);
      return Object.values(b.per_gemeente || {}).some((r) => r?.netbeheerder === merk);
    } catch { return false; }
  })();
  const loaderNeemtEenPad = gemeentenMerk && bewijsMerk;

  /* 3 · DE POSITIEVE CONTROLE op de ongemuteerde lijst. */
  const basis = bouwer();
  const basisJson = JSON.stringify(basis);
  const gecommitteNamen = (() => {
    const g = laders.laadGemeenten();
    const lijst = Array.isArray(g) ? g : (g.gemeenten || []);
    return lijst.map((r) => String(r.naam)).filter((n) => n && basisJson.includes(n));
  })();

  if (!loaderNeemtEenPad) {
    return {
      aangekomen: null,
      loader_neemt_een_pad: false,
      positieve_controle: gecommitteNamen.length,
      kandidaten: basis.length,
      werkmap: registers.map,
      reden: 'de loaders dragen het merk niet bij een meegegeven pad; dan meet de doorgiftemeting '
        + 'de loaders en niet hun aanroepers',
    };
  }
  if (!gecommitteNamen.length) {
    return {
      aangekomen: null,
      loader_neemt_een_pad: true,
      positieve_controle: 0,
      kandidaten: basis.length,
      werkmap: registers.map,
      reden: 'geen enkele gemeentenaam uit het gecommitte register staat letterlijk in de '
        + 'kandidatenlijst; dan kan een gemuteerde naam er ook niet in staan en meet het zoeken '
        + 'naar het merk niets',
    };
  }

  /* 3b · DE DOORGIFTE ZELF. */
  const na = bouwer({ registers: { gemeentenpad: registers.gemeentenpad, bewijspad: registers.bewijspad } });
  const naJson = JSON.stringify(na);
  const aangekomen = naJson.includes(merk);

  return {
    aangekomen,
    loader_neemt_een_pad: true,
    positieve_controle: gecommitteNamen.length,
    kandidaten: `${basis.length} → ${na.length}`,
    lijst_ongewijzigd: basisJson === naJson,
    werkmap: registers.map,
    reden: aangekomen
      ? null
      : `de twee registers zijn met '${merk}' gemerkt in een eigen map en als \`registers\` `
        + 'meegegeven; het merk staat niet in de kandidatenlijst en de lijst is byte voor byte '
        + 'gelijk aan de ongemuteerde',
  };
}

/* ===================================================== de hele meting, en de tekst */

/**
 * DE NAAD, GEMETEN.
 *
 * @returns {Promise<object>} `doorgifte_aangekomen` is `true` (de naad is dicht),
 *   `false` (hij staat open en dat is gemeten) of `null` (niet gemeten).
 */
export async function meetSeoNaad(opties = {}) {
  const plaatsen = vindplaatsen(opties);
  const doorgifte = await meetDoorgifte(opties);
  return {
    bestand: plaatsen.bestand,
    doorgifte_aangekomen: doorgifte.aangekomen,
    loader_neemt_een_pad: doorgifte.loader_neemt_een_pad,
    positieve_controle_namen: doorgifte.positieve_controle,
    kandidaten: doorgifte.kandidaten ?? null,
    aanroepen_zonder_pad: plaatsen.aantal_zonder_pad,
    vindplaatsen: plaatsen.zonder_pad,
    aanroepen_met_pad: plaatsen.met_pad.length,
    waarom_niet_gemeten: doorgifte.reden && doorgifte.aangekomen === null ? doorgifte.reden : null,
    doorgiftemeting: doorgifte.reden,
    vindplaatsmeting: plaatsen.reden,
    werkmap: doorgifte.werkmap ?? null,
  };
}

/**
 * DE NAADTEKST, OPGEBOUWD UIT DE METING.
 *
 * Elke vindplaats in deze tekst is in DEZE run gelezen. Er staat geen
 * regelnummer in dat niet uit het bestand komt zoals het nu op schijf staat.
 */
export function naadtekst(meting) {
  if (!meting) return 'NAAD: niet gemeten — er is geen meting meegegeven';

  if (meting.doorgifte_aangekomen === true) {
    return `DICHT: een geïnjecteerd register bereikt de kandidatenlijst wel — gemeten met het merk `
      + `'${MERK}' in beide registers. Deze schakel is geen naad meer.`;
  }

  const plaatsen = (meting.vindplaatsen || [])
    .map((v) => `${v.loader}() in ${v.functie || 'de modulewortel'} op r${v.regel}`)
    .join(', ');
  const kop = meting.doorgifte_aangekomen === false
    ? `NAAD: \`${meting.bestand}\` leest de gecommitte kopieën via `
      + `\`${LOADERS.join('()` en `')}()\` zonder padargument. Een bronversie uit de versieopslag `
      + 'van de scheduler bereikt de kandidatenlijst daarom NIET; de lijst wordt wel per cyclus '
      + 'herberekend en aan de gewijzigde bronnen gebonden. '
    : `NIET GEMETEN: ${meting.waarom_niet_gemeten || 'de doorgifte is in deze run niet te meten'}. `;

  const gemeten = meting.doorgifte_aangekomen === false
    ? 'DIT IS GEMETEN EN NIET GELEZEN: '
      + `${meting.doorgiftemeting}. De positieve controle staat op `
      + `${meting.positieve_controle_namen} gemeentenamen uit het gecommitte register die letterlijk `
      + 'in de kandidatenlijst staan, dus het merk zou er bij een werkende doorgifte in moeten '
      + 'staan. '
    : '';

  const werk = meting.aanroepen_zonder_pad === null
    ? `Het aantal aanroepen zonder pad is NIET GEMETEN: ${meting.vindplaatsmeting}. `
    : `Dichten vraagt dat de ${meting.aanroepen_zonder_pad} aanroepen zonder padargument hun `
      + `register uit de meegegeven opties halen (${plaatsen}); de loaders zelf nemen een pad `
      + `${meting.loader_neemt_een_pad ? 'WEL' : 'NIET'} aan, gemeten. `;

  return `${kop}${gemeten}${werk}`
    + `Dat bestand valt buiten \`scripts/sync/\` en is hier niet aangeraakt; de regelnummers `
    + 'hierboven zijn in deze run gelezen en niet vastgelegd.';
}
