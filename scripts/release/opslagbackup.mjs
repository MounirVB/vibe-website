#!/usr/bin/env node
/* ============================================================================
   OPSLAGBACKUP — de rapportageopslag naar een TWEEDE LOKALE BESTEMMING, en
   daadwerkelijk terugzetten
   ----------------------------------------------------------------------------
     node scripts/release/opslagbackup.mjs --proef [--json] [--houd]
     node scripts/release/opslagbackup.mjs --maak      --bron P --bestemming Q
     node scripts/release/opslagbackup.mjs --maak      --bron P --bestemming Q --basis NAAM
     node scripts/release/opslagbackup.mjs --controleer --bestemming Q [--naam NAAM]
     node scripts/release/opslagbackup.mjs --herstel    --bestemming Q --naam NAAM --doel R
     node scripts/release/opslagbackup.mjs --ruim       --bestemming Q
     node scripts/release/opslagbackup.mjs --extern

   WAAROM DIT BESTAAT, EN WAT HET NIET IS.

   `scripts/release/herstelproef.mjs` dekt §60 voor zeven onderdelen, en voor
   de rapportageopslag doet het dat met een KOPIE: `cpSync` erheen, `cpSync`
   terug, vingerafdrukken vergelijken. Dat bewijst dat een kopie een kopie is.
   Het bewijst niet dat er een BACK-UPVOORZIENING is: geen manifest, geen
   incrementele ronde, geen integriteitscontrole op de back-up zelf, en — het
   scherpste gat — geen bewaartermijn op de back-up.

   DAT LAATSTE IS GEEN NETHEID. Een rapportage draagt het adres van een pand,
   en bij een woonadres is dat een persoonsgegeven (`api/rapport/opslag.js`,
   kop). De live opslag ruimt zichzelf op via `ruimVerlopenOp()`. Een back-up
   die dat niet doet, is een tweede verzameling persoonsgegevens zonder
   termijn, en dan is de back-up een omweg om het bewaarbeleid heen. Deze
   voorziening draagt de termijn van het ORIGINEEL mee, ruimt de back-up op die
   termijn op, en WEIGERT bij een herstel een rapportage terug te zetten
   waarvan de termijn is verlopen.

   DE EXTERNE BESTEMMING STAAT ER NIET IN. Er zit geen netwerkcliënt in dit
   bestand en geen enkele uitgaande aanroep. Wat er wel staat, is de MEETBARE
   voorbereiding: welke drie omgevingsvariabelen er nodig zijn, wat de controle
   na activering is, en wat de terugval is. Zie `externeBestemming()` onderaan
   en de sectie "back-up naar een externe bestemming" in
   `docs/strategisch-dossier/activeringsprocedure.md`.

   DE VINGERAFDRUKMETHODE IS MET OPZET IDENTIEK aan die van
   `herstelproef.mjs`: SHA-256 over het RELATIEVE PAD plus de INHOUD, over alle
   bestanden in gesorteerde orde. Niet "bestaat het bestand" en niet "hoeveel
   bestanden": een herstel dat de namen terugzet met andere bytes is geen
   herstel, en een vergelijking op bestandsnamen ziet dat niet.

   WAAROM DIE FUNCTIE HIER OPNIEUW STAAT, en dat is een eerlijk ongemak.
   `herstelproef.mjs` is een SCRIPT: het voert zijn zeven proeven uit op de
   bovenste regel en eindigt met `process.exit()`. Importeren zou de hele
   herstelproef draaien en dit proces afsluiten, en dat bestand valt buiten de
   opdracht van dit pakket. De functie is daarom letterlijk overgenomen in
   plaats van herschreven — inclusief het ontbreken van een scheidingsbyte
   tussen pad en inhoud — zodat de twee proeven over dezelfde maat praten.
   De scherpere laag zit in het manifest: dáár staat per bestand een eigen
   SHA-256 over alleen de inhoud, en die is niet samen te voegen met een
   buurbestand.
   ========================================================================== */
import {
  mkdtempSync, mkdirSync, rmSync, readdirSync, readFileSync, writeFileSync,
  existsSync, statSync, copyFileSync,
} from 'node:fs';
import {
  join, dirname, resolve, relative, isAbsolute,
} from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';

const HIER = dirname(fileURLToPath(import.meta.url));
const REPOWORTEL = resolve(HIER, '..', '..');

export const SOORT = { VOLLEDIG: 'VOLLEDIG', INCREMENTEEL: 'INCREMENTEEL' };
export const MANIFEST = 'manifest.json';
export const PAYLOAD = 'opslag';

const nf = (n) => new Intl.NumberFormat('nl-NL').format(n);

/* ----------------------------------------------------------------------------
   PADEN: WAT BINNEN WAT LIGT
   ----------------------------------------------------------------------------
   Twee weigeringen die geen formaliteit zijn:

     1 · Een bestemming BINNEN de bron is geen tweede bestemming. Dan loopt de
         back-up in zijn eigen inventarisatie mee en groeit hij per ronde.
     2 · Een bestemming BINNEN de repository is verboden. In commit 23def60 zijn
         243 bestanden met rapportinhoud en een beheersleutel in de geschiedenis
         beland via precies dat mechanisme, en in git geldt geen bewaartermijn:
         een verwijderde map is er nog steeds te lezen. `.gitignore` is het
         tweede vangnet, niet het eerste.
-------------------------------------------------------------------------- */
export function binnen(pad, mogelijkeOuder) {
  const r = relative(resolve(mogelijkeOuder), resolve(pad));
  return r === '' || (!r.startsWith('..') && !isAbsolute(r));
}

/** @returns {{ok: boolean, waarom?: string}} */
export function keurBestemming(bestemming, bron) {
  if (!bestemming) return { ok: false, waarom: 'er is geen bestemming opgegeven' };
  if (bron && binnen(bestemming, bron)) {
    return {
      ok: false,
      waarom: 'de bestemming ligt BINNEN de bron; dan is het geen tweede bestemming '
        + 'maar een map die zichzelf back-upt',
    };
  }
  if (bron && binnen(bron, bestemming)) {
    return { ok: false, waarom: 'de bron ligt BINNEN de bestemming' };
  }
  if (binnen(bestemming, REPOWORTEL)) {
    return {
      ok: false,
      waarom: 'de bestemming ligt binnen de repository. Een rapportage draagt een pandadres '
        + 'en bij een woonadres is dat een persoonsgegeven; in de git-geschiedenis geldt geen '
        + 'bewaartermijn. Kies een map buiten de werkboom.',
    };
  }
  return { ok: true };
}

/* ----------------------------------------------------------------------------
   DE INVENTARISATIE VAN DE OPSLAG
-------------------------------------------------------------------------- */
/** Alle bestanden onder `wortel`, als relatieve paden met `/`, gesorteerd. */
export function bestandenVan(wortel) {
  const uit = [];
  const loop = (map) => {
    for (const naam of readdirSync(map).sort()) {
      const vol = join(map, naam);
      let st;
      try { st = statSync(vol); } catch { continue; }
      if (st.isDirectory()) loop(vol);
      else if (st.isFile()) uit.push(relative(wortel, vol).split('\\').join('/'));
    }
  };
  if (existsSync(wortel)) loop(wortel);
  return uit.sort();
}

/** SHA-256 over pad plus inhoud, gesorteerd. Zie de kop. */
export function vingerafdruk(wortel) {
  const h = createHash('sha256');
  let n = 0;
  let bytes = 0;
  for (const rel of bestandenVan(wortel)) {
    const inhoud = readFileSync(join(wortel, rel));
    h.update(rel);
    h.update(inhoud);
    n += 1;
    bytes += inhoud.length;
  }
  return { hash: h.digest('hex'), bestanden: n, bytes };
}

/** Het rapport-id waar een relatief pad bij hoort, of `null` voor een los bestand. */
export function idVan(rel) {
  const i = rel.indexOf('/');
  return i === -1 ? null : rel.slice(0, i);
}

/**
 * De bewaartermijn van één rapportage, uit haar eigen `meta.json`.
 *
 * `null` IS NIET "GEEN TERMIJN" maar "niet gemeten". Een map zonder leesbare
 * meta is geen rapportage van deze engine — `ruimVerlopenOp()` laat die om
 * dezelfde reden staan — maar hij telt wel mee in `zonder_termijn`, zodat een
 * back-up met onbepaalbare termijn niet stil blijft.
 */
export function termijnVan(wortel, id) {
  const pad = join(wortel, id, 'meta.json');
  if (!existsSync(pad)) return null;
  try {
    const m = JSON.parse(readFileSync(pad, 'utf8'));
    return typeof m?.vervalt === 'string' && !Number.isNaN(new Date(m.vervalt).getTime())
      ? m.vervalt : null;
  } catch { return null; }
}

/**
 * De volledige staat van een opslagmap: per bestand een eigen SHA-256 over
 * alleen de inhoud, plus per rapportage haar bewaartermijn.
 */
export function inventariseer(wortel, { nu = Date.now() } = {}) {
  const bestanden = {};
  for (const rel of bestandenVan(wortel)) {
    const inhoud = readFileSync(join(wortel, rel));
    bestanden[rel] = {
      sha256: createHash('sha256').update(inhoud).digest('hex'),
      bytes: inhoud.length,
    };
  }
  const bewaartermijn = {};
  const zonderTermijn = [];
  const verlopen = [];
  for (const id of new Set(Object.keys(bestanden).map(idVan).filter(Boolean))) {
    const t = termijnVan(wortel, id);
    bewaartermijn[id] = t;
    if (t === null) zonderTermijn.push(id);
    else if (new Date(t).getTime() < nu) verlopen.push(id);
  }
  const termijnen = Object.values(bewaartermijn).filter(Boolean).sort();
  return {
    bestanden,
    bewaartermijn,
    zonder_termijn: zonderTermijn.sort(),
    verlopen: verlopen.sort(),
    rapportages: Object.keys(bewaartermijn).sort(),
    losse_bestanden: Object.keys(bestanden).filter((r) => idVan(r) === null).sort(),
    bewaren_tot: termijnen.length ? termijnen[termijnen.length - 1] : null,
    vingerafdruk: vingerafdruk(wortel),
  };
}

/* ----------------------------------------------------------------------------
   HET MANIFEST
   ----------------------------------------------------------------------------
   Vier velden doen het werk, en het verschil tussen de eerste twee is de hele
   reden dat een incrementele back-up terug te zetten is:

     bestanden        wat er in DEZE back-up aan bytes ligt
     volledige_staat  hoe de BRON er op dat moment uitzag — ook de bestanden die
                      in een eerdere schakel liggen
     bewaartermijn    per rapportage de `vervalt` van het origineel
     bron_vingerafdruk  de maat van de bron op het moment van de back-up
-------------------------------------------------------------------------- */
export function leesManifest(backupmap) {
  const pad = join(backupmap, MANIFEST);
  if (!existsSync(pad)) return { ok: false, waarom: `er staat geen ${MANIFEST} in deze back-up` };
  let m;
  try { m = JSON.parse(readFileSync(pad, 'utf8')); } catch (e) {
    return { ok: false, waarom: `${MANIFEST} is niet te lezen: ${e.message}` };
  }
  for (const veld of ['soort', 'naam', 'bestanden', 'volledige_staat', 'bewaartermijn']) {
    if (m[veld] === undefined) return { ok: false, waarom: `${MANIFEST} mist het veld ${veld}` };
  }
  if (m.soort !== SOORT.VOLLEDIG && m.soort !== SOORT.INCREMENTEEL) {
    return { ok: false, waarom: `onbekende soort ${JSON.stringify(m.soort)}` };
  }
  return { ok: true, manifest: m };
}

function schrijfManifest(backupmap, manifest) {
  writeFileSync(join(backupmap, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`);
}

const stempelUit = (nu) => new Date(nu).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

/* ----------------------------------------------------------------------------
   EEN BACK-UP MAKEN
   ----------------------------------------------------------------------------
   VOLLEDIG      alle bestanden gaan mee.
   INCREMENTEEL  alleen wat NIEUW of GEWIJZIGD is tegenover de `volledige_staat`
                 van de basis. Gewijzigd wordt bepaald op SHA-256 van de
                 INHOUD, niet op tijdstempel of omvang: een PDF die in plaats
                 van zeven dagen één byte verschilt, is een andere PDF.

   WAAROM INCREMENTEEL HIER KAN, terwijl het bij veel opslagvormen niet loont:
   een rapportagemap wordt één keer volgeschreven en daarna alleen nog door het
   bewaarbeleid aangeraakt. De verschilverzameling tussen twee rondes is dus
   bijna altijd "de rapportages van vandaag", en dat is wat een incrementele
   ronde moet zijn.
-------------------------------------------------------------------------- */
export function maakBackup({
  bron, bestemming, basis = null, nu = Date.now(), stempel = null,
}) {
  const keur = keurBestemming(bestemming, bron);
  if (!keur.ok) return { ok: false, waarom: keur.waarom };
  if (!existsSync(bron)) return { ok: false, waarom: 'de bron bestaat niet' };

  const soort = basis ? SOORT.INCREMENTEEL : SOORT.VOLLEDIG;
  const naam = stempel || `${soort === SOORT.VOLLEDIG ? 'volledig' : 'incrementeel'}-${stempelUit(nu)}`;
  const map = join(bestemming, naam);
  if (existsSync(map)) return { ok: false, waarom: `er bestaat al een back-up met de naam ${naam}` };

  let basisStaat = null;
  if (basis) {
    const b = leesManifest(join(bestemming, basis));
    if (!b.ok) return { ok: false, waarom: `de basis ${basis} is onbruikbaar: ${b.waarom}` };
    basisStaat = b.manifest.volledige_staat;
  }

  const inv = inventariseer(bron, { nu });
  mkdirSync(join(map, PAYLOAD), { recursive: true });

  const payload = {};
  let nieuw = 0;
  let gewijzigd = 0;
  let overgeslagen = 0;
  for (const [rel, meta] of Object.entries(inv.bestanden)) {
    const oud = basisStaat ? basisStaat[rel] : null;
    if (oud && oud.sha256 === meta.sha256) { overgeslagen += 1; continue; }
    if (oud) gewijzigd += 1; else nieuw += 1;
    const doel = join(map, PAYLOAD, rel);
    mkdirSync(dirname(doel), { recursive: true });
    copyFileSync(join(bron, rel), doel);
    payload[rel] = meta;
  }
  const verwijderd = basisStaat
    ? Object.keys(basisStaat).filter((rel) => !inv.bestanden[rel]).sort()
    : [];

  const manifest = {
    soort,
    naam,
    basis,
    gemaakt_op: new Date(nu).toISOString(),
    bron_vingerafdruk: inv.vingerafdruk.hash,
    bron_bestanden: inv.vingerafdruk.bestanden,
    bron_bytes: inv.vingerafdruk.bytes,
    bewaren_tot: inv.bewaren_tot,
    bewaartermijn: inv.bewaartermijn,
    zonder_termijn: inv.zonder_termijn,
    bestanden: payload,
    volledige_staat: inv.bestanden,
    verwijderd,
    geruimd: [],
  };
  schrijfManifest(map, manifest);

  return {
    ok: true,
    naam,
    map,
    soort,
    vingerafdruk: inv.vingerafdruk,
    payload_bestanden: Object.keys(payload).length,
    payload_bytes: Object.values(payload).reduce((s, b) => s + b.bytes, 0),
    nieuw,
    gewijzigd,
    ongewijzigd: overgeslagen,
    verwijderd,
    bewaren_tot: inv.bewaren_tot,
    zonder_termijn: inv.zonder_termijn,
    rapportages: inv.rapportages.length,
  };
}

/* ----------------------------------------------------------------------------
   DE INTEGRITEITSCONTROLE OP DE BACK-UP ZELF
   ----------------------------------------------------------------------------
   Dit is de laag die een stille bitrot of een halve kopie opmerkt VOORDAT er
   iets van afhangt. Hij hertelt per bestand de SHA-256 en vergelijkt met het
   manifest, en hij ziet ook een bestand dat in de payload ligt maar nergens
   genoemd wordt — dat is net zo verdacht als een ontbrekend bestand.
-------------------------------------------------------------------------- */
export function controleer(backupmap) {
  const m = leesManifest(backupmap);
  if (!m.ok) {
    return { ok: false, afwijkingen: [{ soort: 'MANIFEST_ONBRUIKBAAR', waarom: m.waarom }], gelezen: 0 };
  }
  const manifest = m.manifest;
  const afwijkingen = [];
  let gelezen = 0;
  for (const [rel, meta] of Object.entries(manifest.bestanden)) {
    const pad = join(backupmap, PAYLOAD, rel);
    if (!existsSync(pad)) { afwijkingen.push({ soort: 'ONTBREEKT', pad: rel }); continue; }
    const inhoud = readFileSync(pad);
    gelezen += 1;
    const sha = createHash('sha256').update(inhoud).digest('hex');
    if (sha !== meta.sha256) {
      afwijkingen.push({
        soort: 'INHOUD_WIJKT_AF',
        pad: rel,
        verwacht: meta.sha256.slice(0, 16),
        gemeten: sha.slice(0, 16),
        bytes_verwacht: meta.bytes,
        bytes_gemeten: inhoud.length,
      });
    } else if (inhoud.length !== meta.bytes) {
      afwijkingen.push({ soort: 'OMVANG_WIJKT_AF', pad: rel });
    }
  }
  for (const rel of bestandenVan(join(backupmap, PAYLOAD))) {
    if (!manifest.bestanden[rel]) afwijkingen.push({ soort: 'ONVERWACHT_BESTAND', pad: rel });
  }
  return { ok: afwijkingen.length === 0, afwijkingen, gelezen, manifest };
}

/* ----------------------------------------------------------------------------
   DE KETEN
-------------------------------------------------------------------------- */
export function ketenVan(bestemming, naam) {
  const keten = [];
  const gezien = new Set();
  let huidig = naam;
  while (huidig) {
    if (gezien.has(huidig)) return { ok: false, waarom: `de keten verwijst in een kring naar ${huidig}` };
    gezien.add(huidig);
    const map = join(bestemming, huidig);
    const m = leesManifest(map);
    if (!m.ok) return { ok: false, waarom: `${huidig}: ${m.waarom}` };
    keten.unshift({ naam: huidig, map, manifest: m.manifest });
    huidig = m.manifest.basis || null;
  }
  if (!keten.length) return { ok: false, waarom: 'er is geen back-up opgegeven' };
  if (keten[0].manifest.soort !== SOORT.VOLLEDIG) {
    return { ok: false, waarom: 'de keten begint niet bij een volledige back-up' };
  }
  return { ok: true, keten };
}

/* ----------------------------------------------------------------------------
   HERSTELLEN
   ----------------------------------------------------------------------------
   DRIE WEIGERINGSGRONDEN, en ze staan vóór de eerste byte die wordt
   weggeschreven:

     1 · de keten is niet volledig of niet te lezen;
     2 · een schakel in de keten faalt op `controleer()` — een beschadigde
         back-up mag NOOIT half worden teruggezet;
     3 · een bestand uit de volledige staat is in geen enkele schakel te vinden
         met de juiste inhoudshash.

   EN ÉÉN OVERSLAGGROND, die geen fout is maar beleid: een rapportage waarvan de
   bewaartermijn is verlopen wordt NIET teruggezet. Zonder die regel zou een
   herstel uit een back-up van vorige maand persoonsgegevens terugzetten die
   het bewaarbeleid al had verwijderd, en dan is de back-up een omweg om de
   termijn heen. Het aantal overgeslagen rapportages staat in de uitkomst: een
   stille overslag zou als verlies lezen.
-------------------------------------------------------------------------- */
export function herstel({
  bestemming, naam, doel, nu = Date.now(),
}) {
  const k = ketenVan(bestemming, naam);
  if (!k.ok) return { ok: false, waarom: k.waarom, afwijkingen: [], overgeslagen_verlopen: [] };

  const afwijkingen = [];
  for (const schakel of k.keten) {
    const c = controleer(schakel.map);
    for (const a of c.afwijkingen) afwijkingen.push({ backup: schakel.naam, ...a });
  }
  if (afwijkingen.length) {
    return {
      ok: false,
      waarom: `${afwijkingen.length} afwijking(en) in de back-upketen; er is niets teruggezet`,
      afwijkingen,
      overgeslagen_verlopen: [],
      keten: k.keten.map((s) => s.naam),
    };
  }

  const laatste = k.keten[k.keten.length - 1].manifest;
  const overgeslagen = [];
  const paden = Object.keys(laatste.volledige_staat).sort();
  mkdirSync(doel, { recursive: true });

  let teruggezet = 0;
  let bytes = 0;
  for (const rel of paden) {
    const meta = laatste.volledige_staat[rel];
    const id = idVan(rel);
    const vervalt = id ? (laatste.bewaartermijn[id] ?? null) : null;
    if (vervalt && new Date(vervalt).getTime() < nu) {
      if (!overgeslagen.includes(id)) overgeslagen.push(id);
      continue;
    }
    /* De NIEUWSTE schakel die deze inhoud draagt. Zoeken op (pad, sha256) en
       niet op pad alleen: twee schakels kunnen hetzelfde pad dragen met
       verschillende bytes, en dan is alleen de versie uit de volledige staat
       de juiste. */
    let van = null;
    for (let i = k.keten.length - 1; i >= 0; i -= 1) {
      const kandidaat = k.keten[i].manifest.bestanden[rel];
      if (kandidaat && kandidaat.sha256 === meta.sha256) {
        van = join(k.keten[i].map, PAYLOAD, rel);
        break;
      }
    }
    if (!van) {
      return {
        ok: false,
        waarom: `geen schakel in de keten draagt de inhoud van ${rel}`,
        afwijkingen: [{ soort: 'GEEN_PAYLOAD', pad: rel }],
        overgeslagen_verlopen: overgeslagen,
        keten: k.keten.map((s) => s.naam),
      };
    }
    const naarPad = join(doel, rel);
    mkdirSync(dirname(naarPad), { recursive: true });
    copyFileSync(van, naarPad);
    teruggezet += 1;
    bytes += meta.bytes;
  }

  const v = vingerafdruk(doel);
  return {
    ok: true,
    teruggezet,
    bytes,
    overgeslagen_verlopen: overgeslagen,
    keten: k.keten.map((s) => s.naam),
    vingerafdruk: v,
    manifest_vingerafdruk: laatste.bron_vingerafdruk,
    /* GELIJK AAN HET MANIFEST is iets anders dan GELIJK AAN DE BRON. Dit veld
       vergelijkt met de maat die de back-up zelf noteerde; een proef die
       werkelijk iets meet, vergelijkt daarnaast met een ONAFHANKELIJK gemeten
       vingerafdruk van de bron. Zie `proef()`. */
    gelijk_aan_manifest: v.hash === laatste.bron_vingerafdruk && overgeslagen.length === 0,
  };
}

/* ----------------------------------------------------------------------------
   HET BEWAARBELEID OP DE BACK-UP
   ----------------------------------------------------------------------------
   Dezelfde termijn als het origineel, en daarom dezelfde bron: de `vervalt`
   uit de `meta.json` van de rapportage zelf, zoals die bij de back-up in het
   manifest is vastgelegd.

   WAT ER GEBEURT. Per back-up worden de bestanden van verlopen rapportages uit
   de payload verwijderd en uit `bestanden` en `volledige_staat` geschrapt; de
   `bewaartermijn` blijft staan en het id komt in `geruimd`. Die laatste twee
   zijn nodig, want `herstel()` moet een geruimd id als VERLOPEN kunnen
   overslaan in plaats van als ONTBREKENDE PAYLOAD te falen.

   EEN BACK-UP DIE LEEG RAAKT WORDT VERWIJDERD, tenzij een overlevende back-up
   hem als basis noemt. Een keten waarvan de eerste schakel is weggeruimd, is
   geen keten meer.
-------------------------------------------------------------------------- */
export function pasBewaartermijnToe({ bestemming, nu = Date.now() }) {
  if (!existsSync(bestemming)) {
    return {
      ok: true, bekeken: 0, geruimde_rapportages: 0, geruimde_bestanden: 0,
      verwijderde_backups: [], resterend: 0, onbruikbaar: [],
    };
  }
  const namen = readdirSync(bestemming, { withFileTypes: true })
    .filter((d) => d.isDirectory()).map((d) => d.name).sort();

  const manifesten = new Map();
  const onbruikbaar = [];
  for (const naam of namen) {
    const m = leesManifest(join(bestemming, naam));
    if (!m.ok) { onbruikbaar.push({ naam, waarom: m.waarom }); continue; }
    manifesten.set(naam, m.manifest);
  }

  let geruimdeRapportages = 0;
  let geruimdeBestanden = 0;
  const leeg = [];
  for (const [naam, manifest] of manifesten) {
    const map = join(bestemming, naam);
    const verlopen = Object.entries(manifest.bewaartermijn)
      .filter(([, t]) => t && new Date(t).getTime() < nu)
      .map(([id]) => id);
    let geraakt = false;
    for (const id of verlopen) {
      const paden = Object.keys(manifest.volledige_staat).filter((r) => idVan(r) === id);
      const inPayload = Object.keys(manifest.bestanden).filter((r) => idVan(r) === id);
      if (!paden.length && !inPayload.length && (manifest.geruimd || []).includes(id)) continue;
      for (const rel of inPayload) { geruimdeBestanden += 1; delete manifest.bestanden[rel]; }
      for (const rel of paden) delete manifest.volledige_staat[rel];
      rmSync(join(map, PAYLOAD, id), { recursive: true, force: true });
      manifest.geruimd = [...new Set([...(manifest.geruimd || []), id])].sort();
      geruimdeRapportages += 1;
      geraakt = true;
    }
    if (geraakt) {
      const over = Object.values(manifest.bewaartermijn)
        .filter((t) => t && !(new Date(t).getTime() < nu)).sort();
      manifest.bewaren_tot = over.length ? over[over.length - 1] : null;
      manifest.bewaarbeleid_toegepast_op = new Date(nu).toISOString();
      schrijfManifest(map, manifest);
    }
    if (!Object.keys(manifest.volledige_staat).length) leeg.push(naam);
  }

  /* Wie is nog nodig als basis? Een lege back-up die basis is van een back-up
     die NIET leeg is, blijft staan. */
  const nodigAlsBasis = new Set();
  for (const [naam, manifest] of manifesten) {
    if (leeg.includes(naam)) continue;
    if (manifest.basis) nodigAlsBasis.add(manifest.basis);
  }
  const verwijderd = [];
  for (const naam of leeg) {
    if (nodigAlsBasis.has(naam)) continue;
    rmSync(join(bestemming, naam), { recursive: true, force: true });
    verwijderd.push(naam);
  }

  return {
    ok: true,
    bekeken: manifesten.size,
    geruimde_rapportages: geruimdeRapportages,
    geruimde_bestanden: geruimdeBestanden,
    verwijderde_backups: verwijderd.sort(),
    resterend: manifesten.size - verwijderd.length,
    onbruikbaar,
  };
}

/* ----------------------------------------------------------------------------
   PROEFGEGEVENS — NOOIT DE ECHTE OPSLAG
   ----------------------------------------------------------------------------
   De echte opslag kan rapportages van echte aanvragers dragen, met een
   pandadres erin. Die horen niet in een proef, niet in een tijdelijke map en
   niet in een logboek. De proef bootst de vorm na die
   `api/rapport/opslag.js` wegschrijft.
-------------------------------------------------------------------------- */
export function maakProefRapportage(map, id, {
  bytesPdf = 4096, vervalt = '2027-01-01T00:00:00.000Z',
  aangemaakt = '2026-12-01T09:00:00.000Z', vulling = 0x25,
} = {}) {
  const m = join(map, id);
  mkdirSync(m, { recursive: true });
  writeFileSync(join(m, 'meta.json'), `${JSON.stringify({
    rapport_id: id,
    status: 'GEREED',
    aangemaakt,
    vervalt,
    titel: `Proefrapportage ${id}`,
    aanvraag: { vastgoedtype: 'bedrijfspand', synthetisch: true },
    modules: [{ sleutel: 'dak', naam: 'Dak', status: 'GEREED' }],
  }, null, 2)}\n`);
  writeFileSync(join(m, 'rapport.html'), `<h1>Proefrapportage ${id}</h1>\n`);
  writeFileSync(join(m, 'momentopname.json'), `${JSON.stringify({ bron: 'proef', id }, null, 2)}\n`);
  /* Een vaste vulling, zodat de vingerafdruk tussen runs van dit script niet
     verandert en een verschil dus altijd iets betekent. */
  writeFileSync(join(m, 'rapport.pdf'), Buffer.alloc(bytesPdf, vulling));
  return m;
}

/* ----------------------------------------------------------------------------
   DE PROEF — ÉÉN FUNCTIE VOOR DE POSITIEVE EN DE NEGATIEVE RONDE
   ----------------------------------------------------------------------------
   DIT IS DE BELANGRIJKSTE EIGENSCHAP VAN DIT BESTAND, en hij is er omdat het
   in dit project één keer is misgegaan: in `herstelproef.mjs:416-441` liep de
   negatieve proef langs zijn eigen proeffunctie heen, met zijn eigen
   `cpSync`-paar en zijn eigen vergelijking. Een mutatie op de
   vingerafdrukvergelijking van de ECHTE proef gaf daar 7/7 HERSTELD mét
   NEGATIEVE PROEF GOED — de negatieve proef kon dus niet aanslaan op de fout
   die hij hoort te vinden.

   HIER LOPEN BEIDE RONDES DOOR DEZELFDE REGELS. Het enige verschil is één
   ingespoten functie, `saboteer`, die na het maken van de back-ups en vóór het
   terugzetten iets aan de BACK-UP verandert. Is `saboteer` niet gegeven, dan is
   dit de positieve ronde en hoort `ok` waar te zijn; is hij gegeven, dan hoort
   `ok` ONWAAR te zijn — en er is geen tweede code-pad waarin dat ook zonder
   werkende vergelijking lukt.

   DE ZES STAPPEN:
     1 · klaarzetten        de bron in een wegwerpmap, en meten dat er iets staat
     2 · volledige back-up  plus de eis dat zijn maat die van de bron is
     3 · wijzigen           de bron verandert, zodat er iets incrementeel te doen is
     4 · incrementele back-up  plus de eis dat hij MINDER draagt dan het geheel
     5 · stukmaken          de bron, en meten dat hij werkelijk anders is
     6 · terugzetten        uit de keten, en vergelijken met de ONAFHANKELIJK
                            gemeten vingerafdruk van stap 3 — niet met de maat
                            die in het manifest staat, want die kan meegesaboteerd
                            zijn

   Stap 5 is de stap die in een herstelproef het vaakst ontbreekt, en zonder die
   stap meet stap 6 niets: een map vergelijken met zichzelf klopt altijd.
-------------------------------------------------------------------------- */
export function proef({
  naam, wat, bouwBron, wijzig = null, maakStuk, saboteer = null,
  nu = Date.now(), houd = false,
}) {
  const werk = mkdtempSync(join(tmpdir(), 'vibe-opslagbackup-'));
  const bron = join(werk, 'opslag');
  const bestemming = join(werk, 'tweede-bestemming');
  const r = {
    naam, wat, hoort_te_mislukken: Boolean(saboteer), stappen: [], ok: false, werkmap: werk,
  };
  const stap = (hoe, ok, toelichting) => { r.stappen.push({ hoe, ok, toelichting }); return ok; };

  try {
    mkdirSync(bron, { recursive: true });
    mkdirSync(bestemming, { recursive: true });
    bouwBron(bron);

    /* 1 */
    const begin = vingerafdruk(bron);
    if (!stap('klaarzetten', begin.bestanden > 0,
      `${nf(begin.bestanden)} bestanden, ${nf(begin.bytes)} bytes — nagebootst, niet de echte opslag`)) return r;
    r.begin = begin;

    /* 2 */
    const vol = maakBackup({ bron, bestemming, nu, stempel: '0001-volledig' });
    if (!stap('volledige back-up', vol.ok && vol.vingerafdruk.hash === begin.hash,
      vol.ok
        ? `${nf(vol.payload_bestanden)} bestanden, ${nf(vol.rapportages)} rapportages, `
          + `bewaren tot ${vol.bewaren_tot || 'ONBEPAALD'}`
        : vol.waarom)) return r;

    /* 3 en 4 */
    let laatste = vol.naam;
    let doelV = begin;
    if (wijzig) {
      const wijziging = wijzig(bron);
      doelV = vingerafdruk(bron);
      if (!stap('bron gewijzigd', doelV.hash !== begin.hash,
        doelV.hash === begin.hash
          ? 'de bron is NIET veranderd; dan meet de incrementele ronde niets'
          : `${wijziging} — ${nf(doelV.bestanden)} bestanden (was ${nf(begin.bestanden)})`)) return r;

      const inc = maakBackup({ bron, bestemming, basis: vol.naam, nu, stempel: '0002-incrementeel' });
      const incOk = inc.ok
        && inc.vingerafdruk.hash === doelV.hash
        && inc.payload_bestanden > 0
        && inc.payload_bestanden < doelV.bestanden;
      if (!stap('incrementele back-up', incOk,
        inc.ok
          ? `${nf(inc.payload_bestanden)} van ${nf(doelV.bestanden)} bestanden gekopieerd `
            + `(${inc.nieuw} nieuw, ${inc.gewijzigd} gewijzigd, ${inc.ongewijzigd} ongewijzigd, `
            + `${inc.verwijderd.length} verwijderd)`
          : inc.waarom)) return r;
      laatste = inc.naam;
      r.incrementeel = {
        payload_bestanden: inc.payload_bestanden,
        van_totaal: doelV.bestanden,
        nieuw: inc.nieuw,
        gewijzigd: inc.gewijzigd,
        ongewijzigd: inc.ongewijzigd,
        verwijderd: inc.verwijderd.length,
      };
    }
    r.doel = doelV;

    /* de ingespoten mutatie, als die er is */
    if (saboteer) {
      const toelichting = saboteer({ bestemming, keten: [vol.naam, laatste], laatste });
      stap('back-up gesaboteerd', true, toelichting);
    }

    /* 5 */
    const schade = maakStuk(bron);
    const naSchade = vingerafdruk(bron);
    if (!stap('bron stukgemaakt', naSchade.hash !== doelV.hash,
      naSchade.hash === doelV.hash
        ? 'de bron is NIET veranderd; dan meet de vergelijking straks niets'
        : `${schade} — ${nf(naSchade.bestanden)} bestanden over (was ${nf(doelV.bestanden)})`)) return r;

    /* 6 */
    rmSync(bron, { recursive: true, force: true });
    const h = herstel({ bestemming, naam: laatste, doel: bron, nu });
    const na = vingerafdruk(bron);
    r.na = na;
    r.herstel = {
      ok: h.ok,
      waarom: h.waarom || null,
      teruggezet: h.teruggezet ?? 0,
      overgeslagen_verlopen: h.overgeslagen_verlopen,
      afwijkingen: h.afwijkingen || [],
      keten: h.keten || [],
    };
    const gelijk = na.hash === doelV.hash;
    r.ok = stap('terugzetten', h.ok && gelijk && h.overgeslagen_verlopen.length === 0,
      !h.ok
        ? `GEWEIGERD: ${h.waarom}`
        : (gelijk
          ? `HERSTELD, vingerafdruk gelijk aan de onafhankelijk gemeten bron: ${na.hash.slice(0, 16)}…`
          : `NIET hersteld: ${na.hash.slice(0, 16)}… tegen ${doelV.hash.slice(0, 16)}… `
            + `(${nf(na.bestanden)} tegen ${nf(doelV.bestanden)} bestanden)`));
    return r;
  } catch (e) {
    stap('fout', false, e.message);
    return r;
  } finally {
    if (!houd) { try { rmSync(werk, { recursive: true, force: true }); } catch { /* laat staan */ } }
  }
}

/* ----------------------------------------------------------------------------
   DE DRIE RONDES DIE SAMEN IETS BEWIJZEN
-------------------------------------------------------------------------- */
const NU_PROEF = Date.parse('2026-12-03T12:00:00.000Z');

const BOUW_BRON = (bron) => {
  maakProefRapportage(bron, 'aaaaaaaaaaaaaaaaaaaaaa', { bytesPdf: 155418, vervalt: '2027-01-05T09:00:00.000Z' });
  maakProefRapportage(bron, 'bbbbbbbbbbbbbbbbbbbbbb', { bytesPdf: 133471, vervalt: '2027-01-06T09:00:00.000Z' });
  maakProefRapportage(bron, 'cccccccccccccccccccccc', { bytesPdf: 18721, vervalt: '2027-01-07T09:00:00.000Z' });
};

const WIJZIG_BRON = (bron) => {
  maakProefRapportage(bron, 'dddddddddddddddddddddd', { bytesPdf: 20480, vervalt: '2027-01-08T09:00:00.000Z' });
  /* EEN HERKANSING OP EEN BESTAANDE RAPPORTAGE: zelfde pad, andere bytes,
     ZELFDE OMVANG. Een incrementele ronde die op omvang of tijdstempel kijkt,
     ziet dit niet. */
  writeFileSync(join(bron, 'cccccccccccccccccccccc', 'rapport.pdf'), Buffer.alloc(18721, 0x26));
  return 'één rapportage toegevoegd en één PDF herschreven met gelijke omvang';
};

const MAAK_STUK = (bron) => {
  rmSync(join(bron, 'bbbbbbbbbbbbbbbbbbbbbb'), { recursive: true, force: true });
  writeFileSync(join(bron, 'aaaaaaaaaaaaaaaaaaaaaa', 'rapport.pdf'), Buffer.alloc(512, 0x00));
  return 'één rapportage verwijderd, één PDF afgekapt tot 512 bytes';
};

/** Eén byte omzetten in een bestand, met dezelfde omvang. */
function kantelEenByte(pad) {
  const b = readFileSync(pad);
  if (!b.length) throw new Error(`${pad} is leeg; daar valt geen byte te kantelen`);
  const i = Math.floor(b.length / 2);
  const was = b[i];
  b[i] = (b[i] + 1) % 256;
  writeFileSync(pad, b);
  return { index: i, was, werd: b[i], bytes: b.length };
}

export const RONDES = [
  {
    naam: 'positief',
    wat: 'volledig, incrementeel, stukmaken, terugzetten — en bit voor bit gelijk',
    bouwBron: BOUW_BRON,
    wijzig: WIJZIG_BRON,
    maakStuk: MAAK_STUK,
    saboteer: null,
  },
  {
    naam: 'negatief · één gekantelde byte in de payload',
    wat: 'de integriteitscontrole op de back-up MOET dit zien',
    bouwBron: BOUW_BRON,
    wijzig: WIJZIG_BRON,
    maakStuk: MAAK_STUK,
    saboteer: ({ bestemming }) => {
      const pad = join(bestemming, '0001-volledig', PAYLOAD, 'aaaaaaaaaaaaaaaaaaaaaa', 'rapport.pdf');
      const k = kantelEenByte(pad);
      return `byte ${nf(k.index)} van ${nf(k.bytes)} in een PDF van 0x${k.was.toString(16)} naar `
        + `0x${k.werd.toString(16)} — de omvang en de bestandsnamen zijn ONGEWIJZIGD`;
    },
  },
  {
    naam: 'negatief · byte én manifest samenhangend gesaboteerd',
    wat: 'de controle ziet niets; alleen de eindvergelijking met de bron kan dit vinden',
    bouwBron: BOUW_BRON,
    wijzig: WIJZIG_BRON,
    maakStuk: MAAK_STUK,
    saboteer: ({ bestemming }) => {
      /* DE MOEILIJKSTE SABOTAGE, en met opzet: de byte wordt gekanteld EN het
         manifest wordt volledig kloppend bijgewerkt — de inhoudshash, de
         volledige staat én de vingerafdruk van de bron. `controleer()` kan hier
         niets vinden, want alles rijmt. Wat niet meer rijmt, is de werkelijke
         bron, en die wordt in `proef()` onafhankelijk gemeten. Zou die
         eindvergelijking stuk zijn, dan komt deze ronde er als GESLAAGD door en
         valt de hele poort om. */
      const volMap = join(bestemming, '0001-volledig');
      const incMap = join(bestemming, '0002-incrementeel');
      const rel = 'aaaaaaaaaaaaaaaaaaaaaa/rapport.pdf';
      const pad = join(volMap, PAYLOAD, rel);
      const k = kantelEenByte(pad);
      const sha = createHash('sha256').update(readFileSync(pad)).digest('hex');

      const vol = leesManifest(volMap);
      const inc = leesManifest(incMap);
      if (!vol.ok) throw new Error(`de volledige back-up is onleesbaar: ${vol.waarom}`);
      vol.manifest.bestanden[rel].sha256 = sha;
      vol.manifest.volledige_staat[rel].sha256 = sha;
      schrijfManifest(volMap, vol.manifest);
      if (inc.ok) {
        inc.manifest.volledige_staat[rel].sha256 = sha;
        schrijfManifest(incMap, inc.manifest);
      }

      /* OOK DE BRONMAAT KLOPPEND MAKEN, en de enige eerlijke manier om die te
         berekenen is de keten daadwerkelijk terugzetten en de uitkomst meten.
         Daarna staat er in het manifest een vingerafdruk die bij de inhoud
         past, en dan verraadt `gelijk_aan_manifest` niets meer. Wat er dan nog
         overblijft om de sabotage te vinden, is de ONAFHANKELIJKE meting van de
         bron in `proef()` — precies de vergelijking die deze ronde moet
         bewaken. */
      const schets = mkdtempSync(join(tmpdir(), 'vibe-opslagbackup-sabotage-'));
      try {
        const nagebootst = herstel({
          bestemming, naam: inc.ok ? inc.manifest.naam : vol.manifest.naam, doel: schets, nu: NU_PROEF,
        });
        if (!nagebootst.ok) throw new Error(`de sabotage kon niet worden afgemaakt: ${nagebootst.waarom}`);
        const maat = vingerafdruk(schets).hash;
        vol.manifest.bron_vingerafdruk = maat;
        schrijfManifest(volMap, vol.manifest);
        if (inc.ok) {
          inc.manifest.bron_vingerafdruk = maat;
          schrijfManifest(incMap, inc.manifest);
        }
      } finally {
        try { rmSync(schets, { recursive: true, force: true }); } catch { /* laat staan */ }
      }
      return `byte ${nf(k.index)} van ${nf(k.bytes)} gekanteld én het manifest volledig kloppend `
        + 'bijgewerkt (inhoudshash, volledige staat en bronmaat)';
    },
  },
];

/* ----------------------------------------------------------------------------
   DE BEWAARTERMIJNPROEF
   ----------------------------------------------------------------------------
   Drie uitspraken, en de derde is de eigenlijke eis:
     1 · het bewaarbeleid verwijdert een verlopen rapportage UIT de back-up;
     2 · een back-up waarin niets meer over is, verdwijnt;
     3 · een herstel zet een verlopen rapportage NIET terug, ook niet uit een
         back-up die nog niet is opgeruimd.
-------------------------------------------------------------------------- */
export function bewaartermijnproef({ nu = NU_PROEF, houd = false } = {}) {
  const werk = mkdtempSync(join(tmpdir(), 'vibe-opslagbackup-termijn-'));
  const uitspraken = [];
  const zeg = (wat, ok, toelichting) => { uitspraken.push({ wat, ok, toelichting }); };
  try {
    const bron = join(werk, 'opslag');
    const bestemming = join(werk, 'tweede-bestemming');
    mkdirSync(bron, { recursive: true });
    mkdirSync(bestemming, { recursive: true });
    /* Eén rapportage die nog geldt, één die over een uur verloopt. */
    maakProefRapportage(bron, 'eeeeeeeeeeeeeeeeeeeeee', { bytesPdf: 2048, vervalt: '2027-01-09T09:00:00.000Z' });
    maakProefRapportage(bron, 'ffffffffffffffffffffff', { bytesPdf: 2048, vervalt: '2026-12-03T13:00:00.000Z' });
    const vol = maakBackup({ bron, bestemming, nu, stempel: '0001-volledig' });

    /* nu + twee uur: de tweede is verlopen */
    const later = nu + (2 * 3600 * 1000);

    const h1 = herstel({ bestemming, naam: vol.naam, doel: join(werk, 'herstel-laat'), nu: later });
    zeg('een herstel na de termijn slaat de verlopen rapportage over',
      h1.ok && h1.overgeslagen_verlopen.length === 1
        && h1.overgeslagen_verlopen[0] === 'ffffffffffffffffffffff'
        && !existsSync(join(werk, 'herstel-laat', 'ffffffffffffffffffffff'))
        && existsSync(join(werk, 'herstel-laat', 'eeeeeeeeeeeeeeeeeeeeee')),
      h1.ok
        ? `${h1.teruggezet} bestanden terug, ${h1.overgeslagen_verlopen.length} rapportage(s) overgeslagen `
          + `wegens bewaartermijn: ${h1.overgeslagen_verlopen.join(', ') || 'geen'}`
        : `het herstel weigerde: ${h1.waarom}`);

    const r1 = pasBewaartermijnToe({ bestemming, nu: later });
    const m1 = leesManifest(join(bestemming, vol.naam));
    zeg('het bewaarbeleid verwijdert de verlopen rapportage uit de back-up',
      r1.geruimde_rapportages === 1
        && !existsSync(join(bestemming, vol.naam, PAYLOAD, 'ffffffffffffffffffffff'))
        && m1.ok && (m1.manifest.geruimd || []).includes('ffffffffffffffffffffff'),
      `${r1.geruimde_rapportages} rapportage(s) en ${r1.geruimde_bestanden} bestand(en) geruimd`);

    const c1 = controleer(join(bestemming, vol.naam));
    zeg('de back-up blijft na het ruimen integer',
      c1.ok, c1.ok ? `${c1.gelezen} bestanden herteld, geen afwijking` : JSON.stringify(c1.afwijkingen));

    /* ver na alle termijnen: de hele back-up hoort te verdwijnen */
    const r2 = pasBewaartermijnToe({ bestemming, nu: Date.parse('2027-06-01T00:00:00.000Z') });
    zeg('een back-up waarin niets meer over is, verdwijnt',
      r2.verwijderde_backups.includes(vol.naam) && !existsSync(join(bestemming, vol.naam)),
      `verwijderd: ${r2.verwijderde_backups.join(', ') || 'geen'}`);

    return { ok: uitspraken.every((u) => u.ok), uitspraken };
  } catch (e) {
    zeg('fout', false, e.message);
    return { ok: false, uitspraken };
  } finally {
    if (!houd) { try { rmSync(werk, { recursive: true, force: true }); } catch { /* laat staan */ } }
  }
}

/* ============================================================================
   DE EXTERNE BESTEMMING — VOORBEREID, NIET UITGEVOERD
   ----------------------------------------------------------------------------
   §5 verbiedt het aanmaken van accounts en het aanspreken van productie, en er
   is geen bestemming en geen sleutel gemeten. Deze functie MEET de stand en
   noemt haar grond; zij draagt geen netwerkcliënt en doet geen aanroep.

   DE SLEUTEL ZELF KOMT HIER NOOIT LANGS. `RAPPORT_BACKUP_EXTERN_SLEUTELNAAM`
   draagt de NAAM van de variabele waarin de sleutel staat, niet de sleutel. Wat
   deze functie teruggeeft is de naam plus een boolean 'gezet'. Een
   `JSON.stringify` van deze uitkomst in een logboek kan dus geen sleutel
   lekken — en dat is in dit project al een keer anders gelopen.
   ========================================================================== */
export const EXTERNE_VARIABELEN = [
  'RAPPORT_BACKUP_EXTERN_URI',
  'RAPPORT_BACKUP_EXTERN_SLEUTELNAAM',
  'RAPPORT_BACKUP_EXTERN_AAN',
];

export function externeBestemming({ omgeving = process.env } = {}) {
  const uri = omgeving.RAPPORT_BACKUP_EXTERN_URI || null;
  const sleutelnaam = omgeving.RAPPORT_BACKUP_EXTERN_SLEUTELNAAM || null;
  const aan = omgeving.RAPPORT_BACKUP_EXTERN_AAN === 'ja';
  const sleutelGezet = Boolean(sleutelnaam && omgeving[sleutelnaam]);

  const ontbreekt = [];
  if (!uri) ontbreekt.push('RAPPORT_BACKUP_EXTERN_URI');
  if (!sleutelnaam) ontbreekt.push('RAPPORT_BACKUP_EXTERN_SLEUTELNAAM');
  else if (!sleutelGezet) ontbreekt.push(`de variabele ${sleutelnaam} zelf`);
  if (!aan) ontbreekt.push('RAPPORT_BACKUP_EXTERN_AAN=ja');

  return {
    /* GEEN WAARDE, ALLEEN DE VORM. Een URI kan een bucketnaam dragen en die
       hoort niet in een artefact; het SCHEMA is genoeg om te zien dat er iets
       staat. */
    uri_schema: uri ? (uri.split('://')[0] || 'zonder schema') : null,
    uri_gezet: Boolean(uri),
    sleutelnaam,
    sleutel_gezet: sleutelGezet,
    aangezet: aan,
    ontbreekt,
    uitkomst: ontbreekt.length ? 'GEWEIGERD' : 'GEREED_VOOR_ACTIVERING',
    grond: ontbreekt.length
      ? `er ontbreekt: ${ontbreekt.join(', ')}. §5 verbiedt het aanmaken van een account `
        + 'of het aanspreken van productie, dus de bestemming wordt niet aangemaakt.'
      : 'alle drie de variabelen staan. De overdracht wordt hier NIET uitgevoerd: dit bestand '
        + 'draagt geen netwerkcliënt, met opzet. Zie de activeringsprocedure.',
    uitvoer: 'NIET_UITGEVOERD',
    terugval: 'de tweede LOKALE bestemming blijft de werkende keten; zij is volledig geproefd.',
  };
}

/* ============================================================================
   CLI
   ========================================================================== */
const argv = process.argv.slice(2);
const vlag = (n, d = null) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : (argv[i + 1] ?? d); };
const ALS_JSON = argv.includes('--json');
const HOUD = argv.includes('--houd');
const uit = (s = '') => { if (!ALS_JSON) console.log(s); };

function draaiProef() {
  uit('='.repeat(92));
  uit('OPSLAGBACKUP — de rapportageopslag naar een TWEEDE LOKALE BESTEMMING (§60)');
  uit('='.repeat(92));
  uit('');
  uit('Deze proef werkt UITSLUITEND in wegwerpmappen. De echte rapportageopslag wordt');
  uit('niet gelezen en niet veranderd, en er is geen netwerkverkeer.');
  uit('');

  const rondes = RONDES.map((o) => proef({ ...o, nu: NU_PROEF, houd: HOUD }));
  for (const r of rondes) {
    const goed = r.hoort_te_mislukken ? !r.ok : r.ok;
    uit(`${goed ? 'GOED   ' : 'FOUT   '} ${r.naam}`);
    uit(`         ${r.wat}`);
    uit(`         verwacht: ${r.hoort_te_mislukken ? 'MISLUKKEN' : 'SLAGEN'} — gemeten: ${r.ok ? 'GESLAAGD' : 'MISLUKT'}`);
    for (const s of r.stappen) uit(`         ${s.ok ? '·' : '✖'} ${s.hoe.padEnd(24)} ${s.toelichting}`);
    uit('');
  }

  const termijn = bewaartermijnproef({ nu: NU_PROEF, houd: HOUD });
  uit('-'.repeat(92));
  uit('BEWAARTERMIJN OP DE BACK-UP — dezelfde termijn als het origineel');
  uit('-'.repeat(92));
  for (const u of termijn.uitspraken) {
    uit(`  ${u.ok ? '·' : '✖'} ${u.wat}`);
    uit(`      ${u.toelichting}`);
  }
  uit('');

  const extern = externeBestemming();
  uit('-'.repeat(92));
  uit(`EXTERNE BESTEMMING  ${extern.uitkomst} — uitvoer ${extern.uitvoer}`);
  uit(`  ${extern.grond}`);
  uit(`  terugval: ${extern.terugval}`);
  uit('-'.repeat(92));
  uit('');

  const goedPerRonde = rondes.map((r) => (r.hoort_te_mislukken ? !r.ok : r.ok));
  const oordeel = goedPerRonde.every(Boolean) && termijn.ok ? 'PASS' : 'FAIL';
  uit(`RONDES ${goedPerRonde.filter(Boolean).length}/${rondes.length} GOED   `
    + `BEWAARTERMIJN ${termijn.ok ? 'GOED' : 'FOUT'}`);
  uit(`EINDOORDEEL OPSLAGBACKUP = ${oordeel}`);
  uit('');
  uit('WAT DEZE VOORZIENING NIET DEKT:');
  uit('  · de overdracht naar een EXTERNE bestemming is voorbereid maar niet uitgevoerd —');
  uit('    drie omgevingsvariabelen, een controle en een terugval staan in');
  uit('    docs/strategisch-dossier/activeringsprocedure.md;');
  uit('  · er is geen database in dit platform, dus ook geen databaseback-up;');
  uit('  · de proef draait op NAGEBOOTSTE rapportages. Een rapportage van een echte');
  uit('    aanvrager draagt een pandadres, en dat hoort niet in een proef.');

  if (ALS_JSON) {
    console.log(JSON.stringify({
      rondes: rondes.map((r) => ({
        naam: r.naam,
        wat: r.wat,
        hoort_te_mislukken: r.hoort_te_mislukken,
        gemeten_ok: r.ok,
        goed: r.hoort_te_mislukken ? !r.ok : r.ok,
        begin: r.begin || null,
        doel: r.doel || null,
        na: r.na || null,
        incrementeel: r.incrementeel || null,
        herstel: r.herstel || null,
        stappen: r.stappen,
      })),
      bewaartermijn: termijn,
      externe_bestemming: extern,
      oordeel,
    }, null, 2));
  }
  return oordeel === 'PASS' ? 0 : 1;
}

function hoofd() {
  if (argv.includes('--extern')) {
    const e = externeBestemming();
    if (ALS_JSON) console.log(JSON.stringify(e, null, 2));
    else {
      uit(`EXTERNE BESTEMMING  ${e.uitkomst} — uitvoer ${e.uitvoer}`);
      uit(`  schema        ${e.uri_schema || 'niet gezet'}`);
      uit(`  sleutelnaam   ${e.sleutelnaam || 'niet gezet'} (waarde gezet: ${e.sleutel_gezet ? 'ja' : 'nee'})`);
      uit(`  grond         ${e.grond}`);
      uit(`  terugval      ${e.terugval}`);
    }
    return e.uitkomst === 'GEWEIGERD' ? 1 : 0;
  }

  if (argv.includes('--maak')) {
    const r = maakBackup({
      bron: vlag('bron'), bestemming: vlag('bestemming'), basis: vlag('basis'),
    });
    console.log(JSON.stringify(r, null, 2));
    return r.ok ? 0 : 1;
  }

  if (argv.includes('--controleer')) {
    const bestemming = vlag('bestemming');
    const naam = vlag('naam');
    if (!bestemming) { console.error('--controleer vraagt --bestemming'); return 2; }
    const namen = naam ? [naam] : readdirSync(bestemming, { withFileTypes: true })
      .filter((d) => d.isDirectory()).map((d) => d.name).sort();
    const rijen = namen.map((n) => ({ naam: n, ...controleer(join(bestemming, n)) }));
    console.log(JSON.stringify(rijen.map((r) => ({
      naam: r.naam, ok: r.ok, gelezen: r.gelezen, afwijkingen: r.afwijkingen,
    })), null, 2));
    return rijen.every((r) => r.ok) ? 0 : 1;
  }

  if (argv.includes('--herstel')) {
    const r = herstel({ bestemming: vlag('bestemming'), naam: vlag('naam'), doel: vlag('doel') });
    console.log(JSON.stringify(r, null, 2));
    return r.ok ? 0 : 1;
  }

  if (argv.includes('--ruim')) {
    const r = pasBewaartermijnToe({ bestemming: vlag('bestemming') });
    console.log(JSON.stringify(r, null, 2));
    return r.ok ? 0 : 1;
  }

  return draaiProef();
}

const ALS_CLI = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (ALS_CLI) process.exit(hoofd());
