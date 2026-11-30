/* ============================================================================
   PSEO — RAPPORTAGEDEKKING: DRAAGT DE MOTOR VOOR DEZE ENTITEIT ECHT INHOUD?
   ----------------------------------------------------------------------------
   Een pagina die een rapportage belooft, moet die rapportage kunnen krijgen.
   Deze module is de enige plek waar dat GEMETEN wordt, en zij meet het met de
   echte motor: `scripts/rapport/engine.mjs` via de opdrachtregel
   `scripts/rapport/cli.mjs`.

   DRIE MODI, EN ZE DOEN NIET HETZELFDE

     meten       `node scripts/seo/pseo/dekking.mjs --meet`
                 Draait de motor voor elk meetgeval. Dit is de ENIGE stap die
                 het netwerk raakt. Hij telt zijn eigen verzoeken en schrijft
                 per geval een momentopname weg.

     verifiëren  `node scripts/seo/pseo/dekking.mjs --verifieer`
                 Bouwt elk gemeten rapport opnieuw op UIT de momentopname,
                 zonder netwerk, en legt de uitkomst naast wat in
                 `data/dekking.json` staat. Dit is de stap die een poort kan
                 draaien: hij is reproduceerbaar en kost niets.

     lezen       `dekkingVoor('gebied')`
                 Wat `besluit.mjs` gebruikt. Leest alleen het bestand.

   WAT DIT NIET BEWIJST, EN DAT HOORT ERBIJ.
   Een geslaagde meting op één adres of één gemeente bewijst dat de motor DIE
   entiteit bedient. Het bewijst niet dat elk adres in Nederland een rapport
   oplevert; de motor kan op een ander adres alsnog ONVOLDOENDE_DATA geven
   omdat de BAG daar niets heeft. Elke regel in `data/dekking.json` draagt
   daarom een veld `bereik` waarin dat staat. Een poort die dit als garantie
   per bezoeker leest, leest het verkeerd.

   ONVOLDOENDE_DATA IS EEN GELDIGE UITKOMST van de motor — zo staat het in de
   kop van engine.mjs — en voor deze poort is het een WEIGERING. Dat is precies
   het geval dat de opdracht vraagt: een pagina die een rapportage belooft die
   ONVOLDOENDE_DATA oplevert, wordt niet gepubliceerd.

   NIET GEMETEN IS OOK EEN WEIGERING. `dekkingVoor()` geeft null terug voor een
   entiteit die niet in het bestand staat, en `besluit.mjs` weigert daarop. Er
   is geen standaardwaarde.
   ========================================================================== */
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { maakRapport, uitMomentopname } from '../../rapport/engine.mjs';
import { MODULESTATUS } from '../../rapport/modules.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..', '..');
export const DEKKINGSPAD = join(HIER, 'data', 'dekking.json');
export const MOMENTOPNAMEMAP = join(HIER, 'data', 'momentopnamen');

/* ============================================================================
   DE MEETGEVALLEN
   ----------------------------------------------------------------------------
   Vier, en met opzet niet meer. Elk meetgeval kost netwerkverkeer bij PDOK,
   CBS en PVGIS; een lijst van dertig zou die diensten belasten voor een
   uitkomst die per entiteit dezelfde is.

   Elk adres is een BESTAAND, openbaar adres — dezelfde regel als in de
   voorbeeldenset van cli.mjs. Een verzonnen adres levert een leeg rapport op
   en bewijst dus niets over de keten. De aanvrager is synthetisch: er zit geen
   persoonsgegeven in.
   ========================================================================== */
export const MEETGEVALLEN = Object.freeze([
  {
    sleutel: 'gebied-arnhem',
    entiteit: 'gebied',
    waarom: 'de gebiedsrapportage is de enige rapportage over een gebied; Arnhem is '
      + 'de gemeente waarop ook data/seo/vlaggen.json zijn G6-meting deed',
    aanvraag: {
      vastgoedtype: 'gebied', gemeente: 'Arnhem', rol: 'ondernemer', synthetisch: true,
    },
  },
  {
    sleutel: 'pand-utrechtseweg-310-arnhem',
    entiteit: 'pand',
    waarom: 'BAG: kantoorfunctie, één verblijfsobject. Hetzelfde adres dat vlaggen.json '
      + 'voor de pandrun gebruikte, zodat de twee metingen vergelijkbaar zijn',
    aanvraag: {
      vastgoedtype: 'kantoorpand', straat: 'Utrechtseweg', huisnummer: '310',
      plaats: 'Arnhem', rol: 'eigenaar', synthetisch: true,
    },
  },
  {
    sleutel: 'portefeuille-nijmegen-zonder-objectlijst',
    entiteit: 'portefeuille',
    waarom: 'de weigering hoort óók gemeten te zijn. Zonder objectlijst is een '
      + 'corporatierapportage een gemeenterapportage met een andere omslag, en de motor '
      + 'weigert dat. Deze run raakt het netwerk niet: de blokkade valt vóór de adresstap',
    aanvraag: {
      vastgoedtype: 'corporatiebezit', gemeente: 'Nijmegen', rol: 'corporatie', synthetisch: true,
    },
  },
  {
    sleutel: 'pand-zonder-gemeente',
    entiteit: 'pand-onvolledig',
    waarom: 'een aanvraag zonder plaats en zonder gemeente. De motor hoort hier '
      + 'ONVOLDOENDE_DATA te geven; dat is de ondergrens waar de poort op rust',
    aanvraag: { vastgoedtype: 'bedrijfspand', synthetisch: true },
  },
]);

/* ------------------------------------------------------------------- lezen */

let _dekking = null;

export function dekking(pad = DEKKINGSPAD) {
  if (!_dekking) {
    if (!existsSync(pad)) {
      throw new Error(
        `${pad} bestaat niet. Draai eerst 'node scripts/seo/pseo/dekking.mjs --meet'. `
        + 'Zonder meting weigert elke publicatiebeslissing.'
      );
    }
    _dekking = JSON.parse(readFileSync(pad, 'utf8'));
  }
  return _dekking;
}

export function herlaad() {
  _dekking = null;
}

/**
 * De gemeten dekking voor een rapport-entiteit, of null.
 *
 * null is een ANTWOORD en geen fout: het betekent dat er voor deze entiteit
 * niets is gemeten, en daar hoort een weigering bij.
 */
export function dekkingVoor(entiteit, pad = DEKKINGSPAD) {
  const d = dekking(pad);
  return d.per_entiteit?.[entiteit] || null;
}

/** Is deze module GEREED geworden in de gemeten run van deze entiteit? */
export function moduleIsGereed(entiteit, modulesleutel, pad = DEKKINGSPAD) {
  const d = dekkingVoor(entiteit, pad);
  if (!d) return false;
  return Array.isArray(d.gereed) && d.gereed.includes(modulesleutel);
}

/* ------------------------------------------------------------------ meten */

/**
 * Draait de motor voor alle meetgevallen en schrijft `data/dekking.json`.
 *
 * TELT ZIJN EIGEN VERZOEKEN. `globalThis.fetch` wordt tijdelijk ingepakt zodat
 * er een getal uit komt in plaats van een schatting. Alleen tellen, niets
 * veranderen aan het verzoek zelf.
 */
export async function meet({ gevallen = MEETGEVALLEN, momentopnameMap = MOMENTOPNAMEMAP } = {}) {
  mkdirSync(momentopnameMap, { recursive: true });
  const origineel = globalThis.fetch;
  const verzoeken = [];
  globalThis.fetch = (...args) => {
    const u = typeof args[0] === 'string' ? args[0] : (args[0]?.url || String(args[0]));
    verzoeken.push(u);
    return origineel(...args);
  };

  const per = {};
  try {
    for (const g of gevallen) {
      const voor = verzoeken.length;
      const { rapport, bewaarMomentopname } = await maakRapport(g.aanvraag, { momentopnameMap });
      /* Zonder gemeten sectiehoogtes: die zijn voor de PDF-opmaak en niet voor
         de vraag of er inhoud is. Dat scheelt een browserstart per geval. */
      const pad = bewaarMomentopname(null);
      const modules = rapport.modules || [];
      per[g.entiteit] = {
        meetgeval: g.sleutel,
        waarom_dit_geval: g.waarom,
        aanvraag: g.aanvraag,
        status: rapport.status,
        waarom: rapport.waarom || null,
        dataversie: rapport.dataversie,
        vastgoedtype: rapport.vastgoedtype || null,
        gereed: modules.filter((m) => m.status === MODULESTATUS.GEREED).map((m) => m.sleutel),
        leeg: modules.filter((m) => m.status === MODULESTATUS.LEEG).map((m) => m.sleutel),
        geweigerd: modules.filter((m) => m.status === MODULESTATUS.GEWEIGERD).map((m) => m.sleutel),
        niet_relevant: modules.filter((m) => m.status === MODULESTATUS.NIET_RELEVANT).map((m) => m.sleutel),
        momentopname: pad ? pad.replace(`${WORTEL}/`, '') : null,
        externe_verzoeken: verzoeken.length - voor,
        bereik: 'één gemeten geval. Dit zegt dat de motor deze entiteit bedient, '
          + 'niet dat elk adres of elke gemeente een rapport oplevert.',
      };
    }
  } finally {
    globalThis.fetch = origineel;
  }

  const uit = {
    _toelichting: 'De GEMETEN rapportagedekking per entiteit. Dit bestand is de enige grond '
      + 'waarop scripts/seo/pseo/besluit.mjs poort P4 laat passeren. Een entiteit die hier niet '
      + 'staat, heeft geen dekking — er is geen standaardwaarde. Niet met de hand bijwerken: '
      + 'draai `node scripts/seo/pseo/dekking.mjs --meet` en daarna `--verifieer`.',
    _gemeten_op: new Date().toISOString().slice(0, 10),
    _gemeten_met: 'scripts/rapport/engine.mjs via scripts/seo/pseo/dekking.mjs --meet',
    _externe_verzoeken_totaal: verzoeken.length,
    _hosts: [...new Set(verzoeken.map((u) => {
      try { return new URL(u).host; } catch { return 'onbekend'; }
    }))].sort(),
    per_entiteit: per,
  };
  mkdirSync(dirname(DEKKINGSPAD), { recursive: true });
  writeFileSync(DEKKINGSPAD, `${JSON.stringify(uit, null, 2)}\n`);
  herlaad();
  return uit;
}

/* -------------------------------------------------------------- verifiëren */

/**
 * Bouwt elke gemeten rapportage opnieuw op uit haar momentopname en vergelijkt
 * de uitkomst met wat in `data/dekking.json` staat. Zonder netwerk.
 *
 * Een ontbrekende momentopname is NIET TE VERIFIEREN en geen PASS.
 */
export function verifieer({ pad = DEKKINGSPAD } = {}) {
  const d = dekking(pad);
  const regels = [];
  for (const [entiteit, rij] of Object.entries(d.per_entiteit || {})) {
    if (!rij.momentopname) {
      regels.push({ entiteit, uitslag: 'NIET TE VERIFIEREN', waarom: 'geen momentopname vastgelegd' });
      continue;
    }
    const mpad = join(WORTEL, rij.momentopname);
    if (!existsSync(mpad)) {
      regels.push({ entiteit, uitslag: 'NIET TE VERIFIEREN', waarom: `${rij.momentopname} staat niet op schijf` });
      continue;
    }
    let rapport;
    try {
      ({ rapport } = uitMomentopname(mpad));
    } catch (e) {
      regels.push({ entiteit, uitslag: 'FAIL', waarom: `herbouw mislukt: ${e.message}` });
      continue;
    }
    const gereed = (rapport.modules || [])
      .filter((m) => m.status === MODULESTATUS.GEREED).map((m) => m.sleutel);
    const fouten = [];
    if (rapport.status !== rij.status) fouten.push(`status ${rapport.status} ≠ ${rij.status}`);
    if (rapport.dataversie !== rij.dataversie) fouten.push(`dataversie ${rapport.dataversie} ≠ ${rij.dataversie}`);
    if (gereed.join(',') !== (rij.gereed || []).join(',')) {
      fouten.push(`GEREED-modules wijken af: ${gereed.join(' ')} ≠ ${(rij.gereed || []).join(' ')}`);
    }
    regels.push({
      entiteit,
      uitslag: fouten.length ? 'FAIL' : 'PASS',
      waarom: fouten.length ? fouten.join(' · ') : `herbouwd uit ${rij.momentopname}, zonder netwerk`,
    });
  }
  return {
    ok: regels.every((r) => r.uitslag === 'PASS'),
    regels,
  };
}

/* -------------------------------------------------------- opdrachtregel */

async function hoofd(argv) {
  if (argv.includes('--meet')) {
    const uit = await meet();
    console.log('PSEO — RAPPORTAGEDEKKING GEMETEN');
    console.log('='.repeat(78));
    for (const [e, r] of Object.entries(uit.per_entiteit)) {
      console.log(`${e.padEnd(18)} ${r.status.padEnd(18)} ${r.gereed.length} GEREED · `
        + `${r.leeg.length} LEEG · ${r.externe_verzoeken} extern verzoek(en)`);
      if (r.waarom) console.log(`${''.padEnd(19)}waarom: ${r.waarom}`);
    }
    console.log('');
    console.log(`externe verzoeken totaal: ${uit._externe_verzoeken_totaal}`);
    console.log(`hosts: ${uit._hosts.join(', ') || 'geen'}`);
    console.log(`geschreven: ${DEKKINGSPAD.replace(`${WORTEL}/`, '')}`);
    return 0;
  }
  if (argv.includes('--verifieer')) {
    const v = verifieer();
    console.log('PSEO — RAPPORTAGEDEKKING GEVERIFIEERD (zonder netwerk)');
    console.log('='.repeat(78));
    for (const r of v.regels) console.log(`${r.uitslag.padEnd(20)} ${r.entiteit.padEnd(18)} ${r.waarom}`);
    console.log('');
    console.log(`EINDOORDEEL = ${v.ok ? 'PASS' : 'FAIL'}`);
    return v.ok ? 0 : 1;
  }
  if (argv.includes('--toon')) {
    console.log(JSON.stringify(dekking(), null, 2));
    return 0;
  }
  console.log('gebruik: node scripts/seo/pseo/dekking.mjs --meet | --verifieer | --toon');
  return 2;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  hoofd(process.argv.slice(2))
    .then((c) => process.exit(c))
    .catch((e) => { console.error(e); process.exit(1); });
}
