#!/usr/bin/env node
/* ============================================================================
   DE STRUCTURELE VALIDATIE VAN DE EISENMATRIX — §6
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAAT, EN WAAROM EEN GEWONE IMPORT NIET VOLDOET.

   Op 3 december 2026 vond een onafhankelijke review dat 21 van de 63
   requirementblokken TWEE `status:`-sleutels droegen:

       afhankelijk: ['NIV-03'], status: STATUS.NIET_AFGEROND,
       status: 'LOKAAL_OPERATIONEEL',

   In een objectliteral WINT DE LAATSTE SLEUTEL. De eerste deed niets.
   Nagemeten over alle 21: twintig keer was de werkende waarde GUNSTIGER dan
   de geschreven, nul keer ongunstiger, één keer gelijk. Zestien blokken
   stonden geschreven als `NIET_AFGEROND` terwijl de matrix tegelijk
   `0 NIET_AFGEROND` meldde.

   §6 van de opdracht is daar ondubbelzinnig over:

     "Gebruik een parser of validatiemechanisme dat dubbele sleutels expliciet
      weigert. Een parser waarbij de laatste sleutel stilzwijgend wint, is niet
      voldoende."

   DAT IS DE KERN VAN DIT BESTAND. Na `import` is een dubbele sleutel
   VERDWENEN: het object heeft er één en er is niets meer te zien. Elke
   controle die op `REQUIREMENTS` werkt, kan dit dus principieel niet vinden —
   en dat is precies waarom geen van de bestaande matrixtoetsen het vond.

   Daarom leest dit bestand de BRONTEKST en loopt die teken voor teken na met
   een eigen scanner. Dat is geen omweg maar de enige plek waar het bewijs nog
   bestaat.

   ----------------------------------------------------------------------------
   WAAROM EEN EIGEN SCANNER EN NIET EEN REGEX

   Een regex op `status:` werkt tot de eerste bewijstekst die het woord
   "status" bevat — en de bewijsvelden in deze matrix zijn lange Nederlandse
   volzinnen. Dit project heeft die fout al een keer gemaakt op een andere
   poort en dat kostte 378 valse meldingen. Een valse melding is hier erger
   dan geen melding: zij leert de lezer wegklikken.

   De scanner hieronder kent daarom drie dingen die een regex niet kan:
   stringgrenzen (met ontsnappingen en template-literals), nestdiepte, en
   commentaar. Hij telt een sleutel alleen op diepte 2 — dat is het niveau van
   een requirementobject binnen de `REQUIREMENTS`-array.

   ----------------------------------------------------------------------------
   DE VALIDATIE FAALT VOORDAT DE INHOUD WORDT VERWERKT

   §6: "De validatie moet falen voordat de inhoudelijke matrix wordt verwerkt."
   `requirements.mjs` roept daarom `eisGeldigeMatrix()` aan vóór het eerste
   getal dat hij afdrukt. Een matrix met een structureel defect levert geen
   telling op — want een telling uit een defecte matrix is erger dan geen
   telling.
   ========================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = join(HIER, '..', '..');
export const BRONPAD = join(HIER, 'requirements.mjs');

/* ============================================================================
   DE SCANNER
   ----------------------------------------------------------------------------
   Eén keer door de tekst. Hij houdt bij:
     · of hij in een string, een template, of commentaar staat
     · de nestdiepte van `{` en `[`
     · welke sleutels hij per objectniveau al heeft gezien

   Hij is MET OPZET niet een volledige JavaScript-parser. Hij hoeft precies
   één ding te kunnen: binnen een objectliteral de sleutelnamen zien en een
   herhaling melden. Alles wat hij niet begrijpt, slaat hij over in plaats van
   te gokken — en dat is het verschil tussen een poort en een gok.
   ========================================================================== */

/* ============================================================================
   DE SCANNER WERKT OP DE REQUIREMENTS-ARRAY EN NIET OP DE HELE MODULE
   ----------------------------------------------------------------------------
   De eerste versie liep het hele bestand af en meldde twee niet-gesloten
   objectliterals op regel 812 en 823 — de `if (import.meta.url === …) {` en de
   `} else if (…) {` van de CLI. De accolades balanceren in de ruwe tekst
   (145 tegenover 145), dus dat waren VALSE meldingen: de scanner verloor er
   twee op modulecode die hij niet hoeft te begrijpen.

   Een valse melding is hier erger dan geen melding, want zij leert de lezer
   wegklikken — dit project heeft daar al een keer 378 meldingen aan verspeeld.

   EN DE OORZAAK IS NIET "een bug in de scanner" MAAR EEN VERKEERDE OPDRACHT.
   §6 gaat over de requirementOBJECTEN. Om die te valideren hoeft een scanner
   geen arrow functions, blokken, regexliteralen of labels te kennen. Hij hoeft
   één datalijst te lezen. Door hem tot die lijst te begrenzen, verdwijnt de
   hele klasse van misverstanden in plaats van één geval ervan.

   `grensVanArray()` vindt de `REQUIREMENTS`-array en geeft precies dat stuk
   terug. Een niet-gesloten object BINNEN die grens blijft een echte fout, en
   die melding is nu betekenisvol.
   ========================================================================== */

/**
 * Het stuk brontekst van `export const <naam> = [` tot de sluitende `]`.
 * @returns {{tekst: string, beginregel: number}}
 */
export function grensVanArray(bron, naam = 'REQUIREMENTS') {
  const kop = new RegExp(`export const ${naam}\\s*=\\s*\\[`);
  const m = kop.exec(bron);
  if (!m) throw new Error(`de array '${naam}' is niet in de bron te vinden`);
  const begin = m.index + m[0].length - 1;   // op de `[` zelf
  /* Vanaf de `[` de diepte bijhouden, met strings en commentaar overgeslagen —
     anders sluit een `]` in een bewijstekst de array te vroeg. */
  let diepte = 0;
  let i = begin;
  while (i < bron.length) {
    const c = bron[i];
    if (c === '/' && bron[i + 1] === '*') { const e = bron.indexOf('*/', i + 2); i = e === -1 ? bron.length : e + 2; continue; }
    if (c === '/' && bron[i + 1] === '/') { const e = bron.indexOf('\n', i); i = e === -1 ? bron.length : e; continue; }
    if (c === '"' || c === "'" || c === '`') {
      const dicht = c; let j = i + 1;
      while (j < bron.length) { if (bron[j] === '\\') { j += 2; continue; } if (bron[j] === dicht) break; j += 1; }
      i = j + 1; continue;
    }
    if (c === '[') diepte += 1;
    if (c === ']') { diepte -= 1; if (diepte === 0) return { tekst: bron.slice(begin, i + 1), beginregel: (bron.slice(0, begin).match(/\n/g) || []).length + 1 }; }
    i += 1;
  }
  throw new Error(`de array '${naam}' is niet gesloten`);
}

/** @returns {{objecten: Array<{begin:number, regel:number, sleutels: string[], dubbel: string[]}>}} */
export function scanObjectsleutels(bron) {
  const objecten = [];
  const stapel = [];                   // open objecten, elk met zijn sleutelverzameling
  let i = 0;
  let regel = 1;
  const n = bron.length;

  /* Of er op deze plek een SLEUTEL mag beginnen. Dat is zo aan het begin van
     een object en na een komma — niet midden in een waarde. Zonder deze vlag
     zou `{ a: {b: 1} }` de `b` aan het buitenste object toekennen. */
  let sleutelmag = false;

  while (i < n) {
    const c = bron[i];

    /* --- regeltelling en witruimte --- */
    if (c === '\n') { regel += 1; i += 1; continue; }

    /* --- commentaar --- */
    if (c === '/' && bron[i + 1] === '*') {
      const eind = bron.indexOf('*/', i + 2);
      const stuk = bron.slice(i, eind === -1 ? n : eind + 2);
      regel += (stuk.match(/\n/g) || []).length;
      i = eind === -1 ? n : eind + 2;
      continue;
    }
    if (c === '/' && bron[i + 1] === '/') {
      const eind = bron.indexOf('\n', i);
      i = eind === -1 ? n : eind;
      continue;
    }

    /* --- strings en templates: in één keer overslaan --- */
    if (c === '"' || c === "'" || c === '`') {
      const dicht = c;
      let j = i + 1;
      while (j < n) {
        if (bron[j] === '\\') { j += 2; continue; }
        if (bron[j] === dicht) break;
        if (bron[j] === '\n') regel += 1;
        j += 1;
      }
      i = j + 1;
      /* Een string KAN een sleutel zijn (`'status': …`). Dat wordt hieronder
         bij de dubbele punt opgepikt; hier alleen de positie onthouden. */
      continue;
    }

    /* --- nesten --- */
    if (c === '{') {
      stapel.push({ begin: i, regel, sleutels: [], dubbel: [] });
      sleutelmag = true;
      i += 1;
      continue;
    }
    if (c === '}') {
      const dicht = stapel.pop();
      if (dicht) objecten.push(dicht);
      sleutelmag = false;
      i += 1;
      continue;
    }
    if (c === '[') { stapel.push(null); sleutelmag = false; i += 1; continue; }
    if (c === ']') { stapel.pop(); sleutelmag = false; i += 1; continue; }
    if (c === ',') { sleutelmag = true; i += 1; continue; }

    /* --- een sleutelnaam --- */
    if (sleutelmag && /[A-Za-z_$]/.test(c)) {
      let j = i;
      while (j < n && /[A-Za-z0-9_$]/.test(bron[j])) j += 1;
      const naam = bron.slice(i, j);
      /* Witruimte overslaan en kijken of er een dubbele punt volgt. Zonder die
         controle zou `true` in `[true, false]` als sleutel tellen. */
      let k = j;
      while (k < n && /\s/.test(bron[k])) k += 1;
      if (bron[k] === ':') {
        const top = stapel[stapel.length - 1];
        if (top) {
          if (top.sleutels.includes(naam) && !top.dubbel.includes(naam)) top.dubbel.push(naam);
          top.sleutels.push(naam);
        }
        sleutelmag = false;
      }
      regel += (bron.slice(i, j).match(/\n/g) || []).length;
      i = j;
      continue;
    }

    i += 1;
  }

  /* Niet-gesloten objecten horen er ook bij: een syntaxfout moet opvallen. */
  for (const rest of stapel) if (rest) objecten.push({ ...rest, nietGesloten: true });
  return { objecten };
}

/* ============================================================================
   DE CONTROLES VAN §6
   ========================================================================== */

/** De elf velden die §6 eist, met of zij verplicht zijn en welke vorm. */
export const VELDEISEN = Object.freeze({
  id: { verplicht: true, vorm: 'string' },
  herkomst: { verplicht: true, vorm: 'string' },
  prioriteit: { verplicht: true, vorm: 'string' },
  beschrijving: { verplicht: true, vorm: 'string' },
  acceptatie: { verplicht: true, vorm: 'string' },
  implementatie: { verplicht: true, vorm: 'array' },
  test: { verplicht: true, vorm: 'array' },
  review: { verplicht: false, vorm: 'string-of-null' },
  afhankelijk: { verplicht: true, vorm: 'array' },
  status: { verplicht: true, vorm: 'string' },
  bewijs: { verplicht: true, vorm: 'string' },
});

/**
 * Valideert de matrix STRUCTUREEL, op de brontekst én op de ingelezen inhoud.
 *
 * @param {{bron?: string, requirements?: Array, statussen?: object, prioriteiten?: object}} opties
 * @returns {{ok: boolean, fouten: Array<{soort: string, waar: string, waarom: string}>, gemeten: object}}
 */
export function valideerMatrix({ bron = null, requirements = null, statussen = null, prioriteiten = null } = {}) {
  const tekst = bron ?? readFileSync(BRONPAD, 'utf8');
  const fouten = [];
  const voeg = (soort, waar, waarom) => fouten.push({ soort, waar, waarom });

  /* ---------------------------------------------------- 1 · dubbele sleutels */
  /* Op de REQUIREMENTS-array en niet op de hele module; zie grensVanArray(). */
  const arr = grensVanArray(tekst);
  const { objecten } = scanObjectsleutels(arr.tekst);
  for (const o of objecten) {
    if (o.nietGesloten) {
      voeg('SYNTAXIS', `regel ~${arr.beginregel + o.regel - 1}`, 'een objectliteral is niet gesloten');
      continue;
    }
    for (const naam of o.dubbel) {
      voeg(
        'DUBBELE_SLEUTEL',
        `regel ~${arr.beginregel + o.regel - 1}`,
        `de sleutel '${naam}' staat twee keer in hetzelfde object. In een objectliteral WINT DE `
        + `LAATSTE; de eerste doet niets en valt bij het inlezen stil weg. Dat is op 3 december `
        + `2026 bij 'status' gevonden in 21 van de 63 blokken, en in 20 daarvan was de werkende `
        + `waarde GUNSTIGER dan de geschreven. Voeg de twee samen tot één sleutel.`,
      );
    }
  }

  /* ------------------------------------------- 2 · geen status als losse string */
  /* De tekstvorm omzeilt de enum, dus een typefout maakt stil een NIEUWE
     statuscategorie aan in plaats van een fout. Dat was de helft van het
     oorspronkelijke defect. */
  const zonderStrings = tekst.replace(/\/\*[\s\S]*?\*\//g, ' ');
  for (const m of zonderStrings.matchAll(/(?:^|[,{]|\n)\s*status:\s*'([A-Z_]+)'/g)) {
    voeg('STATUS_ALS_STRING', `'${m[1]}'`,
      'een status staat als losse string in de bron in plaats van als STATUS.X. Dat omzeilt de '
      + 'enum: een typefout maakt dan stil een nieuwe statuscategorie aan.');
  }

  /* --------------------------------------------- 3 · de ingelezen inhoud zelf */
  const gemeten = { requirements: 0, dubbele_sleutels: 0, objecten: objecten.length };
  if (requirements) {
    gemeten.requirements = requirements.length;

    const gezien = new Set();
    const alleIds = new Set(requirements.map((r) => r.id));
    for (const r of requirements) {
      const waar = r.id || '(zonder id)';

      /* unieke ID's */
      if (!r.id) voeg('GEEN_ID', waar, 'een requirement zonder id is niet te volgen');
      else if (gezien.has(r.id)) voeg('DUBBEL_ID', waar, 'dit requirement-id komt meer dan één keer voor');
      else gezien.add(r.id);

      /* de elf velden */
      for (const [veld, eis] of Object.entries(VELDEISEN)) {
        const w = r[veld];
        const leeg = w === undefined || w === null || w === ''
          || (Array.isArray(w) && w.length === 0 && eis.verplicht && veld !== 'afhankelijk');
        if (eis.verplicht && leeg && !(veld === 'afhankelijk' && Array.isArray(w))) {
          voeg('LEEG_VELD', `${waar}.${veld}`, `het veld '${veld}' is verplicht en is leeg of ontbreekt`);
          continue;
        }
        if (w === undefined || w === null) continue;
        if (eis.vorm === 'array' && !Array.isArray(w)) {
          voeg('VERKEERDE_VORM', `${waar}.${veld}`, `'${veld}' hoort een lijst te zijn`);
        }
        if (eis.vorm === 'string' && typeof w !== 'string') {
          voeg('VERKEERDE_VORM', `${waar}.${veld}`, `'${veld}' hoort tekst te zijn`);
        }
      }

      /* geldige statuswaarde */
      if (statussen && r.status && !Object.values(statussen).includes(r.status)) {
        voeg('ONBEKENDE_STATUS', `${waar}.status`,
          `'${r.status}' staat niet in de STATUS-tabel (${Object.values(statussen).join(', ')})`);
      }
      if (prioriteiten && r.prioriteit && !Object.values(prioriteiten).includes(r.prioriteit)) {
        voeg('ONBEKENDE_PRIORITEIT', `${waar}.prioriteit`, `'${r.prioriteit}' staat niet in de PRIORITEIT-tabel`);
      }

      /* het bewijsveld moet een MEETWAARDE dragen en geen voornemen */
      if (typeof r.bewijs === 'string' && r.bewijs.length < 40) {
        voeg('BEWIJS_TE_KORT', `${waar}.bewijs`,
          `het bewijsveld is ${r.bewijs.length} tekens; dat kan geen meting beschrijven`);
      }

      /* implementatie-, test- en reviewverwijzingen moeten BESTAAN */
      for (const veld of ['implementatie', 'test']) {
        for (const pad of (Array.isArray(r[veld]) ? r[veld] : [])) {
          if (typeof pad !== 'string') continue;
          /* Een pad met een jokerteken of een toelichting erachter is een
             VERZAMELING en geen bestand; die wordt op zijn map getoetst. */
          const schoon = pad.replace(/\s*\(.*\)$/, '').trim();
          const basis = schoon.replace(/\*\*?.*$/, '');
          const vol = isAbsolute(basis) ? basis : join(WORTEL, basis);
          if (!existsSync(vol)) {
            voeg('ONBESTAAND_PAD', `${waar}.${veld}`, `'${pad}' bestaat niet in deze werkboom`);
          }
        }
      }
      if (typeof r.review === 'string' && r.review) {
        const vol = join(WORTEL, r.review);
        if (!existsSync(vol)) voeg('ONBESTAAND_PAD', `${waar}.review`, `'${r.review}' bestaat niet`);
      }

      /* afhankelijkheden moeten naar een BESTAAND requirement wijzen */
      for (const dep of (Array.isArray(r.afhankelijk) ? r.afhankelijk : [])) {
        if (!alleIds.has(dep)) {
          voeg('ONBEKENDE_AFHANKELIJKHEID', `${waar}.afhankelijk`, `'${dep}' is geen bestaand requirement-id`);
        }
        if (dep === r.id) voeg('AFHANKELIJK_VAN_ZICHZELF', waar, 'een requirement kan niet van zichzelf afhangen');
      }
    }

    /* een kring in de afhankelijkheden maakt elke voortgangsuitspraak leeg */
    const kring = zoekKring(requirements);
    if (kring) voeg('KRING', kring.join(' → '), 'de afhankelijkheden vormen een kring');
  }

  gemeten.dubbele_sleutels = fouten.filter((f) => f.soort === 'DUBBELE_SLEUTEL').length;
  return { ok: fouten.length === 0, fouten, gemeten };
}

/** De eerste kring in de afhankelijkheidsgraaf, of null. */
function zoekKring(requirements) {
  const buren = new Map(requirements.map((r) => [r.id, (r.afhankelijk || []).filter(Boolean)]));
  const bezig = new Set();
  const klaar = new Set();
  let gevonden = null;
  const loop = (id, pad) => {
    if (gevonden) return;
    if (bezig.has(id)) { gevonden = [...pad.slice(pad.indexOf(id)), id]; return; }
    if (klaar.has(id)) return;
    bezig.add(id);
    for (const b of (buren.get(id) || [])) loop(b, [...pad, id]);
    bezig.delete(id);
    klaar.add(id);
  };
  for (const r of requirements) loop(r.id, []);
  return gevonden;
}

/**
 * Valideert en GOOIT bij een defect.
 *
 * Dit is de vorm die §6 eist: *"De validatie moet falen voordat de
 * inhoudelijke matrix wordt verwerkt."* Een telling uit een defecte matrix is
 * erger dan geen telling, want zij leest als een meting.
 */
export function eisGeldigeMatrix(opties = {}) {
  const uit = valideerMatrix(opties);
  if (!uit.ok) {
    const regels = uit.fouten.map((f) => `  ${f.soort.padEnd(26)} ${f.waar}\n      ${f.waarom}`);
    throw new Error(
      `de eisenmatrix is structureel ongeldig — ${uit.fouten.length} fout(en):\n${regels.join('\n')}`,
    );
  }
  return uit;
}

/* ------------------------------------------------------------------- CLI */
if (import.meta.url === `file://${process.argv[1]}`) {
  const { REQUIREMENTS, STATUS, PRIORITEIT } = await import('./requirements.mjs');
  const uit = valideerMatrix({ requirements: REQUIREMENTS, statussen: STATUS, prioriteiten: PRIORITEIT });

  console.log('STRUCTURELE VALIDATIE VAN DE EISENMATRIX — §6');
  console.log('='.repeat(96));
  console.log(`  requirements        ${uit.gemeten.requirements}`);
  console.log(`  objectliterals      ${uit.gemeten.objecten} gescand in de BRONTEKST`);
  console.log(`  dubbele sleutels    ${uit.gemeten.dubbele_sleutels}`);
  console.log('');
  if (uit.ok) {
    console.log('  UITSLAG             PASS — geen structureel defect');
  } else {
    for (const f of uit.fouten) {
      console.log(`  ${f.soort.padEnd(26)} ${f.waar}`);
      console.log(`      ${f.waarom}`);
    }
    console.log('');
    console.log(`  UITSLAG             FAIL — ${uit.fouten.length} fout(en)`);
  }
  console.log('');
  process.exit(uit.ok ? 0 : 1);
}
