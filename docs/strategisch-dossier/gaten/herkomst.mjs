/* ============================================================================
   DE HERKOMSTKETEN VAN DE 303 GATEN — §5, volledige traceerbaarheid
   ----------------------------------------------------------------------------
   §5 vraagt VOLLEDIGE TRACEERBAARHEID van de 303 gaten die de 28
   dekkingsanalyses van 3 december 2026 hebben opgeschreven. Die traceerbaarheid
   was er NIET, en dat is in deze sessie gemeten:

     · `register.json` draagt 303 ruwe gaten met een eigen id (`G-xxxxxxxx`).
     · `clusters.json` draagt 289 clusters; elk cluster noemt zijn leden, dus
       die stap is wél navolgbaar.
     · `stromen.json` verdeelt de 256 zelfstandige clusters over tien
       werkstromen.
     · `ronde2.json` en `ronde3.json` dragen de TERUGMELDINGEN van de rondes —
       en daar breekt de keten. 47 van de 171 terugmeldingen in ronde 2 en
       7 van de 53 in ronde 3 noemen GEEN id. Zij schrijven `Cluster 12` of
       `C43`, en dat verwijst naar de POSITIE in de clusterlijst van een
       werkstroom. Zonder die sleutel is 54 keer niet te zeggen welk van de 303
       gaten werd teruggemeld.

   DEZE MODULE IS DIE SLEUTEL. Zij is geen document: zij leidt de verwijzing af
   en MEET of de afleiding klopt.

   ──────────────────────── DE TWEE NOTATIES, GEMETEN ─────────────────────────
   `Cluster N` verwijst naar de werkstroom `seo` (22 clusters) en `CN` naar de
   werkstroom `rapportniveaus` (50 clusters). Dat is geen aanname: voor elke
   terugmelding met zo'n verwijzing is de tekstoverlap met het cluster op die
   positie gemeten. Uitslag op 5 december 2026: 36 van de 54 halen een overlap
   van 0,25 of hoger, met een mediaan van 0,431 over alle 54. De overige 18 zijn
   parafrases waarvan de POSITIE klopt en het onderwerp overeenkomt. De drempel
   staat daarom laag, en elke oplossing draagt haar eigen gemeten overlap mee —
   zodat een lezer ziet hoe stevig zij is in plaats van haar te moeten aannemen.

   Zonder deze sleutel blijven die 54 onopgelost. Gemeten door haar uit te
   zetten: `NOTATIE` leeg geeft 54 ONOPGELOST en 10 van de 27 toetsen rood; met
   haar erin 0 onopgelost en 27 van de 27 groen.

   ──────────────── EEN TERUGMELDING MET EEN ID GAAT VOOR ─────────────────────
   Vijf terugmeldingen dragen BEIDE: een expliciet id (of een tweede notatie) én
   `Cluster N`. In alle vijf gevallen wijst dat nummer een ANDER cluster aan dan
   het id — het is de nummering van een eerdere ronde, niet die van
   `stromen.json`. Een positie wordt daarom alleen geloofd als er geen id staat,
   of als zij hetzelfde cluster oplevert; staan er twee posities, dan wint die
   met de hoogste overlap. Zonder die regel zou de brug vijf clusters te veel
   als teruggemeld aanmerken, en dat is precies het soort stille fout dat een
   telling onbetrouwbaar maakt.

   Draaien: node docs/strategisch-dossier/gaten/herkomst.mjs [--json]
   ========================================================================== */

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
const lees = (naam) => JSON.parse(readFileSync(resolve(HIER, `${naam}.json`), 'utf8'));

export const REGISTER = lees('register');
export const CLUSTERS = lees('clusters');
export const STROMEN = lees('stromen');
export const RONDE2 = lees('ronde2');
export const RONDE3 = lees('ronde3');
export const EXTERN_RONDE2 = lees('extern-ronde2');

/** De werkstroom waarvan de clusterpositie in een terugmelding wordt geschreven. */
export const NOTATIE = Object.freeze({
  Cluster: 'seo',
  C: 'rapportniveaus',
});

/** Minimale tekstoverlap waarboven een positie-oplossing GESTEUND heet. */
export const OVERLAPDREMPEL = 0.25;

/* ────────────────────────────── de indexen ─────────────────────────────── */

export function indexeer() {
  const gatVan = new Map(REGISTER.gaten.map((g) => [g.id, g]));
  const clusterVan = new Map();
  CLUSTERS.forEach((c, i) => c.leden.forEach((l) => clusterVan.set(l, i)));

  const stroomVan = new Map();
  const positie = new Map();
  for (const s of STROMEN) {
    s.clusters.forEach((c, i) => {
      const ci = clusterVan.get(c.leden[0]);
      stroomVan.set(ci, s.naam);
      positie.set(`${s.naam}#${i + 1}`, ci);
    });
  }
  return { gatVan, clusterVan, stroomVan, positie };
}

/* ─────────────────────── het hoofd van een cluster ─────────────────────── */

/**
 * Het eerste lid van een cluster is zijn HOOFD; de overige leden zijn
 * dubbelingen van dat hoofd. Die keuze is de ontdubbeling van `clusters.json`
 * zelf — het cluster draagt de `wat` van zijn eerste lid — en wordt hier
 * expliciet gemaakt zodat "dubbel met wie" een id heeft en niet een richting.
 */
export function hoofdVan(clusterIndex) {
  return CLUSTERS[clusterIndex].leden[0];
}

/* ──────────────────────────── de brug zelf ─────────────────────────────── */

const woorden = (s) => new Set(
  String(s).toLowerCase().replace(/[^a-z0-9§]+/g, ' ').trim().split(' ').filter((w) => w.length > 2),
);

export function overlap(a, b) {
  const A = woorden(a);
  const B = woorden(b);
  let n = 0;
  for (const x of A) if (B.has(x)) n += 1;
  const noemer = A.size + B.size - n;
  return noemer === 0 ? 0 : n / noemer;
}

const IDVORM = /G-[0-9a-f]{8}/g;
const POSITIEVORM = /\b(Cluster\s+|C)(\d{1,2})\b/g;

/** De tekst na het eerste gedachtestreepje: de beschrijving zonder de aanduiding. */
export function beschrijving(wat) {
  const i = String(wat).indexOf(' — ');
  return i === -1 ? String(wat) : String(wat).slice(i + 3);
}

/**
 * Lost één terugmelding op naar de clusters waarover zij gaat.
 *
 * Geeft altijd een uitslag met `via`, zodat een lezer ziet HOE de oplossing tot
 * stand kwam: `ID` (letterlijk genoemd), `POSITIE` (uit de clusterpositie,
 * met de gemeten overlap), of `GEEN` — en dat laatste is een gat in de keten
 * en geen nul.
 */
export function losOp(wat, { positie, clusterVan } = indexeer()) {
  const tekst = String(wat);
  const ids = [...new Set((tekst.match(IDVORM) || []))];
  if (ids.length) {
    return {
      via: 'ID',
      clusters: [...new Set(ids.map((i) => clusterVan.get(i)))].filter((x) => x !== undefined),
      ids,
      overlap: null,
      verworpen_posities: [...tekst.split(' — ')[0].matchAll(POSITIEVORM)]
        .map((m) => `${NOTATIE[m[1].trim()]}#${Number(m[2])}`)
        .filter((p) => {
          const ci = positie.get(p);
          return ci !== undefined && !ids.some((i) => clusterVan.get(i) === ci);
        }),
    };
  }

  const kandidaten = [...tekst.split(' — ')[0].matchAll(POSITIEVORM)]
    .map((m) => ({ sleutel: `${NOTATIE[m[1].trim()]}#${Number(m[2])}` }))
    .map((k) => ({ ...k, cluster: positie.get(k.sleutel) }))
    .filter((k) => k.cluster !== undefined)
    .map((k) => ({ ...k, overlap: overlap(beschrijving(tekst), CLUSTERS[k.cluster].wat) }))
    .sort((a, b) => b.overlap - a.overlap);

  if (!kandidaten.length) return { via: 'GEEN', clusters: [], ids: [], overlap: null, verworpen_posities: [] };

  const beste = kandidaten[0];
  return {
    via: 'POSITIE',
    clusters: [beste.cluster],
    ids: CLUSTERS[beste.cluster].leden,
    overlap: beste.overlap,
    positie: beste.sleutel,
    gesteund: beste.overlap >= OVERLAPDREMPEL,
    verworpen_posities: kandidaten.slice(1).map((k) => k.sleutel),
  };
}

/** De volledige brug over beide terugmeldrondes. */
export function brug() {
  const idx = indexeer();
  const regels = [];
  for (const [ronde, lijst] of [['ronde2', RONDE2], ['ronde3', RONDE3]]) {
    for (const stroom of lijst) {
      for (const c of stroom.clusters) {
        const uitslag = losOp(c.wat, idx);
        regels.push({
          ronde,
          terugmeldstroom: stroom.naam,
          wat: c.wat,
          soort: c.soort ?? null,
          uit_stroom: c.uit_stroom ?? null,
          ...uitslag,
        });
      }
    }
  }
  const onopgelost = regels.filter((r) => r.via === 'GEEN');
  const viaPositie = regels.filter((r) => r.via === 'POSITIE');
  return {
    regels,
    aantal: regels.length,
    via_id: regels.filter((r) => r.via === 'ID').length,
    via_positie: viaPositie.length,
    onopgelost: onopgelost.length,
    onopgeloste_teksten: onopgelost.map((r) => `${r.ronde}/${r.terugmeldstroom}: ${r.wat.slice(0, 80)}`),
    gesteunde_posities: viaPositie.filter((r) => r.gesteund).length,
    mediane_overlap: mediaan(viaPositie.map((r) => r.overlap)),
    verworpen_posities: regels.reduce((a, r) => a + r.verworpen_posities.length, 0),
  };
}

function mediaan(reeks) {
  if (!reeks.length) return null;
  const s = [...reeks].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/* ───────────────────────── de rondeboekhouding ─────────────────────────── */

/**
 * Welk cluster is in welke ronde teruggemeld, en welke dus niet.
 *
 * DIT IS DE TELLING DIE IN DE RONDEVERSLAGEN NIET SLOOT. Het verslag van ronde
 * 1 (`56f12613`) noemt "68 clusters"; het verslag van ronde 2 (`63144c97`)
 * noemt "50 van de 171 clusters gedaan, 64 met reden niet". Opgeteld dekt dat
 * 68 + 171 = 239 van de 256 zelfstandige clusters, en binnen ronde 2 dekken
 * 50 + 64 = 114 van de 171. Hier wordt de telling uit de REGISTERS zelf
 * afgeleid, zodat elk van de 256 in precies één bak valt.
 */
export function boekhouding() {
  const idx = indexeer();
  const raakt = (lijst) => {
    const uit = new Set();
    for (const stroom of lijst) {
      for (const c of stroom.clusters) losOp(c.wat, idx).clusters.forEach((ci) => uit.add(ci));
    }
    return uit;
  };
  const in2 = raakt(RONDE2);
  const in3 = raakt(RONDE3);
  const zelfstandig = CLUSTERS.map((c, i) => i).filter((i) => CLUSTERS[i].zelfstandig);

  const ronde1Gesloten = zelfstandig.filter((i) => !in2.has(i));
  const ronde2Gesloten = [...in2].filter((i) => !in3.has(i));
  const ronde3Open = [...in3];

  return {
    clusters: CLUSTERS.length,
    gaten: REGISTER.gaten.length,
    zelfstandig: zelfstandig.length,
    niet_zelfstandig: CLUSTERS.length - zelfstandig.length,
    teruggemeld_ronde2: in2.size,
    teruggemeld_ronde3: in3.size,
    gesloten_in_ronde1: ronde1Gesloten.length,
    gesloten_in_ronde2: ronde2Gesloten.length,
    open_na_ronde2: ronde3Open.length,
    ronde3_buiten_zelfstandig: ronde3Open.filter((i) => !CLUSTERS[i].zelfstandig).length,
    sluit: ronde1Gesloten.length + ronde2Gesloten.length + ronde3Open.length === zelfstandig.length,
    verslagafwijking: {
      ronde1_verslag: 68,
      ronde1_gemeten: ronde1Gesloten.length,
      ronde2_verslag: 50,
      ronde2_gemeten: ronde2Gesloten.length,
      ronde2_teruggemeld_verslag: 64,
      ronde2_teruggemeld_gemeten: ronde3Open.length,
    },
    indexen: { ronde1: ronde1Gesloten, ronde2: ronde2Gesloten, ronde3: ronde3Open },
  };
}

/* ─────────────────── wat de ontdubbeling heeft laten vallen ─────────────── */

/**
 * Het VOLLEDIGE cluster: de ontdubbelde vorm plus alles wat zijn leden dragen.
 *
 * §5 zegt: ontdubbel zonder de oorspronkelijke acceptatiecriteria te verliezen.
 * Gemeten op `clusters.json`: de requirements zijn de VERENIGING van de leden
 * en gaan dus niet verloren — maar twee andere velden wél.
 *
 *   · `soort` — de §5-reden — wordt van het EERSTE lid overgenomen. Vier
 *     clusters voegen leden samen met een ANDERE soort, en dan verdwijnt die
 *     tweede reden. Dat is geen boekhouding: de soort bepaalt WIE het gat kan
 *     wegnemen, en een gat dat voor één lezer ACCEPTATIE was en voor een ander
 *     IMPLEMENTATIE heeft twee verschillende antwoorden nodig.
 *   · `onderdelen` — de laag waar het gat zit — staat in GEEN enkel cluster.
 *     Alle 289 verliezen die toeschrijving.
 *
 * Deze functie geeft ze terug. Niets wordt hier verzonnen: elk veld komt uit de
 * leden in `register.json`.
 */
export function volledigCluster(clusterIndex) {
  const { gatVan, stroomVan } = indexeer();
  const c = CLUSTERS[clusterIndex];
  const leden = c.leden.map((l) => gatVan.get(l));
  return {
    index: clusterIndex,
    hoofd: c.leden[0],
    leden: c.leden,
    wat: c.wat,
    watten: leden.map((g) => g.wat),
    zelfstandig: c.zelfstandig,
    zelfstandig_betwist: leden.some((g) => g.zelfstandig_betwist),
    soort: c.soort,
    soorten: [...new Set(leden.map((g) => g.soort))],
    soort_verloren: [...new Set(leden.map((g) => g.soort))].filter((s) => s !== c.soort),
    requirements: c.requirements,
    requirements_uit_leden: [...new Set(leden.flatMap((g) => g.requirements))].sort(),
    onderdelen: [...new Set(leden.flatMap((g) => g.onderdelen))].sort(),
    toelichtingen: leden.map((g) => g.toelichting),
    stroom: stroomVan.get(clusterIndex) ?? null,
  };
}

export function ontdubbelverlies() {
  const alles = CLUSTERS.map((_, i) => volledigCluster(i));
  return {
    clusters: alles.length,
    met_verloren_soort: alles.filter((c) => c.soort_verloren.length).map((c) => ({
      hoofd: c.hoofd, soort: c.soort, verloren: c.soort_verloren,
    })),
    zonder_onderdelen_in_clusters: CLUSTERS.filter((c) => !('onderdelen' in c)).length,
    requirements_verloren: alles.filter((c) => c.requirements_uit_leden
      .some((r) => !c.requirements.includes(r))).map((c) => c.hoofd),
  };
}

/* ───────────────────────── de tegenspraken, gemeten ────────────────────── */

const TELWOORD = Object.freeze({
  nul: 0, een: 1, één: 1, twee: 2, drie: 3, vier: 4, vijf: 5, zes: 6, zeven: 7,
  acht: 8, negen: 9, tien: 10, elf: 11, twaalf: 12, dertien: 13, veertien: 14,
  vijftien: 15, zestien: 16, zeventien: 17, achttien: 18, negentien: 19,
  twintig: 20, eenentwintig: 21, dertig: 30, veertig: 40, vijftig: 50,
});

export function getalVan(woord) {
  const k = String(woord).toLowerCase().replace(/[^a-zéë0-9]/g, '');
  if (/^\d+$/.test(k)) return Number(k);
  return Object.prototype.hasOwnProperty.call(TELWOORD, k) ? TELWOORD[k] : null;
}

const BREUK = /\b([0-9]{1,4}|[a-zA-Zéë]{3,16})\s+van\s+de\s+([0-9]{1,4}|[a-zA-Zéë]{3,16})\b/gi;

export function breuken(tekst) {
  const uit = [];
  for (const m of String(tekst).matchAll(BREUK)) {
    const deel = getalVan(m[1]);
    const geheel = getalVan(m[2]);
    if (deel === null || geheel === null || geheel === 0 || deel > geheel) continue;
    uit.push({ deel, geheel, tekst: m[0].trim() });
  }
  return uit;
}

/**
 * Twee lezers die over HETZELFDE geheel een ander deel noemen.
 *
 * `README.md` van dit register zegt dat elf clusters zo'n tegenspraak dragen en
 * noemt er drie bij naam. Van die drie is er één (§40/§41 dashboard) in de
 * README zelf al weerlegd — "twee verschillende noemers voor twee verschillende
 * paragrafen" — en één (§24 publicatiecontroles) heeft de vorm "vijf ervan",
 * zonder noemer in dezelfde zin. Deze meting vindt daarom de tegenspraken die
 * MACHINAAL vast te stellen zijn: dezelfde paragraaf, hetzelfde geheel, een
 * ander deel. Wat zij vindt is bewijs; het getal elf uit de README is dat niet,
 * want er staat geen lijst bij.
 */
export function tegenspraken() {
  const uitspraken = [];
  for (const g of REGISTER.gaten) {
    const tekst = `${g.wat} ${g.toelichting}`;
    const paragrafen = [...new Set([...tekst.matchAll(/§\s?(\d{1,2})/g)].map((m) => m[1]))];
    for (const b of breuken(tekst)) uitspraken.push({ id: g.id, ...b, paragrafen });
  }
  const gevonden = new Map();
  for (let i = 0; i < uitspraken.length; i += 1) {
    for (let j = i + 1; j < uitspraken.length; j += 1) {
      const x = uitspraken[i];
      const y = uitspraken[j];
      if (x.id === y.id || x.geheel !== y.geheel || x.deel === y.deel) continue;
      const gedeeld = x.paragrafen.filter((p) => y.paragrafen.includes(p));
      if (!gedeeld.length) continue;
      gevonden.set([x.id, y.id, x.geheel, gedeeld.join('/')].join('|'), {
        paragrafen: gedeeld, geheel: x.geheel,
        lezingen: [{ id: x.id, deel: x.deel, tekst: x.tekst }, { id: y.id, deel: y.deel, tekst: y.tekst }],
      });
    }
  }
  return {
    uitspraken: uitspraken.length,
    aantal: gevonden.size,
    readme_beweert: 11,
    regels: [...gevonden.values()],
  };
}

/* ───────────────────────────────── stand ───────────────────────────────── */

export function stand() {
  return {
    brug: brug(),
    boekhouding: boekhouding(),
    ontdubbelverlies: ontdubbelverlies(),
    tegenspraken: tegenspraken(),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = stand();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(s, null, 2));
  } else {
    const b = s.brug;
    console.log(`HERKOMSTBRUG — ${b.aantal} terugmeldingen over twee rondes`);
    console.log(`  ${b.via_id} met een expliciet id`);
    console.log(`  ${b.via_positie} via de clusterpositie (${b.gesteunde_posities} met overlap ≥ ${OVERLAPDREMPEL}, `
      + `mediaan ${b.mediane_overlap === null ? 'n.v.t.' : b.mediane_overlap.toFixed(3)})`);
    console.log(`  ${b.verworpen_posities} positieverwijzingen verworpen omdat het id een ander cluster aanwees`);
    console.log(`  ${b.onopgelost} ONOPGELOST`);
    for (const t of b.onopgeloste_teksten) console.log(`      ${t}`);

    const k = s.boekhouding;
    console.log(`\nBOEKHOUDING — ${k.gaten} gaten, ${k.clusters} clusters `
      + `(${k.zelfstandig} zelfstandig, ${k.niet_zelfstandig} niet)`);
    console.log(`  ${k.gesloten_in_ronde1} gesloten in ronde 1 (verslag zegt ${k.verslagafwijking.ronde1_verslag})`);
    console.log(`  ${k.gesloten_in_ronde2} gesloten in ronde 2 (verslag zegt ${k.verslagafwijking.ronde2_verslag})`);
    console.log(`  ${k.open_na_ronde2} open aan het begin van ronde 3 `
      + `(verslag zegt ${k.verslagafwijking.ronde2_teruggemeld_verslag} teruggemeld)`);
    console.log(`  TELLING SLUIT: ${k.sluit ? 'JA' : 'NEE'}`);

    const o = s.ontdubbelverlies;
    console.log(`\nONTDUBBELVERLIES — ${o.met_verloren_soort.length} clusters verliezen een §5-soort, `
      + `${o.zonder_onderdelen_in_clusters} verliezen hun onderdeel`);
    for (const r of o.met_verloren_soort) console.log(`      ${r.hoofd}: ${r.soort} hield stand, ${r.verloren.join('/')} viel weg`);
    console.log(`  requirements verloren: ${o.requirements_verloren.length}`);

    const t = s.tegenspraken;
    console.log(`\nTEGENSPRAKEN — ${t.aantal} machinaal vastgesteld uit ${t.uitspraken} uitspraken `
      + `(README beweert ${t.readme_beweert} zonder lijst)`);
    for (const r of t.regels) {
      console.log(`      §${r.paragrafen.join('/§')} geheel ${r.geheel}: `
        + r.lezingen.map((l) => `${l.id} "${l.tekst}"`).join(' tegenover '));
    }
  }
  if (s.brug.onopgelost || !s.boekhouding.sluit) process.exitCode = 1;
}
