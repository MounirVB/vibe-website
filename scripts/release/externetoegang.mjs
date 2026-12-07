#!/usr/bin/env node
/* ============================================================================
   §19 EXTERNE AFHANKELIJKHEDEN MINIMALISEREN — DE ZEVEN STAPPEN, GEMETEN
   ----------------------------------------------------------------------------
     node scripts/release/externetoegang.mjs            de zeven stappen
     node scripts/release/externetoegang.mjs --json     machineleesbaar
     node scripts/release/externetoegang.mjs --vragen   wat er ECHT ontbreekt

   §19 is scherp: *"De directie wil geen algemene lijst met API-sleutels die
   mogelijk nodig zijn. Vraag uitsluitend om concrete toegang die aantoonbaar
   noodzakelijk is en niet reeds beschikbaar is."*

   DAT IS EEN MEETOPDRACHT EN GEEN SCHRIJFOPDRACHT. Stap 1 en 2 — bestaande
   toegestane toegang en bestaande Vibe-configuratie — zijn hier dus geen proza
   maar een opzoeking in de GEMETEN omgeving van de bestaande infrastructuur
   (`data/infrastructuur/railway-productie.json`, gevuld door
   `node scripts/release/infrastructuur.mjs --meet`). Per afhankelijkheid staat
   vastgelegd welke variabelenaam toegang ZOU zijn; de module kijkt of die naam
   er werkelijk staat.

   ──────────── WAT DIE MEETOPZET DE EERSTE KEER DAT ZIJ DRAAIDE VOND ─────────
   INT-05 STOND ALS EXTERN GEBLOKKEERD MET DE GROND "er is geen echte GSC- of
   GA4-export in de repository". Gemeten op 5 december 2026 met de sleutel die
   AL in de bestaande infrastructuur staat (INTEL_GCS_SLEUTEL op
   vibe-intel-worker, GCP-project vibe-energy-509410):

     JWT voor webmasters.readonly   → HTTP 200
     GET /webmasters/v3/sites       → HTTP 200, property sc-domain:vibeenergy.nl
                                      met machtiging siteFullUser
     JWT voor analytics.readonly    → HTTP 200
     GET GA4 accountSummaries       → HTTP 403, analyticsadmin.googleapis.com
                                      staat uit in GCP-project 982954656950

   DE SEARCH CONSOLE-KANT IS DUS GEEN EXTERNE BLOKKADE MEER. Er is geen sleutel
   te vragen: hij is er, hij werkt, en de property staat op volledige toegang.
   `intelligence/src/analytics/gsc.ts` draagt in zijn kop nog de meting van
   1 november 2026 — HTTP 403, API uit — en die is verjaard. Een meting in een
   codecommentaar verjaart zonder dat iets omvalt; daarom staat zij hier in een
   meetstand.

   EN DE GA4-KANT IS WÉL BLOKKEREND, MAAR NIET OM EEN SLEUTEL. Wat ontbreekt is
   één schakelaar in een BESTAAND Vibe-account: de Analytics Admin API aanzetten
   in GCP-project vibe-energy-509410. Dat is het verschil tussen "configuratie
   ontbreekt" en "bevoegdheid ontbreekt" uit §18, en het is precies wat §19
   stap 7 vraagt: isoleer uitsluitend de werkelijk ontbrekende toegang.

   ─────────────────────── DE LIJST IS GEEN TWEEDE LIJST ──────────────────────
   Welke afhankelijkheden hier langs de zeven stappen gaan, komt UIT
   `docs/strategisch-dossier/gedeeltelijk.mjs`: elke post met reden
   EXTERNE_TOEGANG. Een zevende die daar bijkomt, valt hier om als zij geen
   regel heeft; een die daar verdwijnt, valt hier om als verouderd.
   ========================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { OPDRACHTEN, lijstUitParagraaf } from './lib/opdrachtlijsten.mjs';

const DIT_BESTAND = fileURLToPath(import.meta.url);
export const WORTEL = resolve(dirname(DIT_BESTAND), '..', '..');
export const MOMENTOPNAME = join(WORTEL, 'data', 'infrastructuur', 'railway-productie.json');

/** De zeven stappen van §19, uit de opdracht zelf. */
export function stappenUitOpdracht(pad = OPDRACHTEN.FA) {
  const l = lijstUitParagraaf(pad, 19);
  if (!l.ok) return { ok: false, waarom: l.waarom, stappen: [] };
  return { ok: true, waarom: null, stappen: l.namen };
}

/* ----------------------------------------------------------------------------
   DE UITKOMST VAN EEN KANAAL — DRIE STANDEN EN NIET TWEE
-------------------------------------------------------------------------- */
export const KANAALSTAND = Object.freeze({
  GEEN_TOEGANG: 'GEEN_TOEGANG',
  AANWEZIG_EN_WERKEND: 'AANWEZIG_EN_WERKEND',
  AANWEZIG_MAAR_GEWEIGERD: 'AANWEZIG_MAAR_GEWEIGERD',
  NIET_GEMETEN: 'NIET_GEMETEN',
});

/* ============================================================================
   HET REGISTER — PER AFHANKELIJKHEID DE ZEVEN ANTWOORDEN
   ----------------------------------------------------------------------------
   `kanalen` is het mechanische deel: per kanaal de variabelenamen die toegang
   ZOUDEN zijn, en een `proef` die zegt of die toegang WERKT. De stand komt uit
   de meting en staat hier niet opgeschreven.

   De zeven stappen staan als `stap1` tot `stap7`. Stap 1 en 2 zijn afgeleid
   uit de meting; 3 tot 7 zijn het oordeel, met de gemeten grond erbij.
   ========================================================================== */
export const REGISTER = Object.freeze({
  'DATA-03': {
    bron: 'IBIS-bedrijventerreinen (terreingrens/geometrie)',
    kanalen: [{
      naam: 'IBIS-geometrie',
      variabelen: [/IBIS/],
      proef: 'scripts/rapport/bedrijventerreinen/test/contract.test.mjs',
      proef_uitkomst: null,
    }],
    stap3: 'JA, en dat is gemeten: het register draagt 3.646 terreinen in 338 gemeenten en 10 van '
      + 'de 14 kenmerken zijn gevuld uit de publieke WFS. De vier grensafhankelijke kenmerken '
      + 'blijven leeg MET hun reden; de functionaliteit blokkeert niet.',
    stap4: 'de publieke WFS is het toegestane alternatief en wordt al gebruikt. Er is geen tweede '
      + 'openbare bron met de terreingrens die rechtmatig te gebruiken is.',
    stap5: 'alle onafhankelijke onderdelen zijn geïmplementeerd: velden, bron, haal, gebiedsprofiel '
      + 'en de vijf kansregels.',
    stap6: 'het importcontract ligt klaar: 56 attributen met hun afbeelding en 8 gemeten vallen, '
      + 'zodat een geleverde dataset zonder codewijziging ingelezen kan worden.',
    stap7: 'EEN DATASET, GEEN SLEUTEL. Wat ontbreekt is de terreingrensgeometrie zelf; IBIS levert '
      + 'die niet via het gemeten endpoint. Er is geen variabele te zetten.',
    resterend_lokaal_werk: null,
  },
  'DATA-04': {
    bron: 'EP-Online (energielabels) en de landelijke congestievoorraad van data.partnersinenergie.nl',
    kanalen: [
      { naam: 'EP-Online', variabelen: [/EP_ONLINE/, /EPONLINE/], proef: null, proef_uitkomst: null },
      { naam: 'landelijke congestievoorraad', variabelen: [/PARTNERSINENERGIE/, /CONGESTIE_BRON/], proef: null, proef_uitkomst: null },
    ],
    stap3: 'JA voor de congestiekant: die is gebouwd en met een lokale voorraad gemeten (§16-10 en '
      + '§16-11 gevuld). NEE voor het energielabel: RECHTEN.ep_online draagt klantrapport:false, '
      + 'dus het veld wordt met reden geweigerd in plaats van geschat.',
    stap4: 'de lokale werkkopie van de congestiestand is het toegestane alternatief en wordt '
      + 'gebruikt. Voor het energielabel is er geen toegestaan alternatief: schatten zou een '
      + 'onbevestigd label in een klantdocument zetten.',
    stap5: 'de congestiekoppeling is aan beide kanten geïmplementeerd en gemeten.',
    stap6: 'de licentiepoort weigert het labelveld met zijn reden; zodra er een sleutel is, valt de '
      + 'weigering weg zonder codewijziging.',
    stap7: 'EEN SLEUTEL (EP-Online) EN EEN DATASET (de landelijke voorraad, vier kanalen gaven '
      + 'HTTP 401). Geen van beide staat in de bestaande infrastructuur.',
    resterend_lokaal_werk: null,
  },
  'SEO-04': {
    bron: 'inhoudelijke dekking voor publicatiebatches',
    kanalen: [{ naam: 'bronrechten voor herpublicatie', variabelen: [], proef: null, proef_uitkomst: null }],
    stap3: 'JA: de batches zijn lokaal publicatiegereed en de poorten lopen groen. Wat de gegevens '
      + 'niet toelaten, wordt niet gepubliceerd in plaats van dun gevuld.',
    stap4: 'de toegestane bronnen worden al gebruikt; de Capaciteitskaart blijft volgens RECHTEN '
      + 'buiten elke publieke pagina.',
    stap5: 'de pilot, het besluit, de batches en de publicatiegereedheid zijn geïmplementeerd.',
    stap6: 'publiceren is één vlag (seo_publicatiebatches) en die staat standaard uit.',
    stap7: 'GEEN SLEUTEL. Wat ontbreekt is de toestemming om de resterende bronnen openbaar te '
      + 'herpubliceren; dat is een bronrechtvraag en geen toegang.',
    resterend_lokaal_werk: null,
  },
  'SEC-06': {
    bron: 'een private bestemming voor de 673 bestanden die niet in een publieke repository horen',
    kanalen: [{
      naam: 'bestaande private repository',
      variabelen: [],
      proef: 'gh repo list --visibility private',
      proef_uitkomst: null,
    }],
    stap3: 'JA: de scheiding is VOORBEREID als gekeurde wortelcommit (2.307 toegelaten, 673 '
      + 'geweigerd, zes controles GOED) zonder dat er een tak is gemaakt of iets is gepusht.',
    stap4: 'GEMETEN OP 5 DECEMBER 2026: bestaande private infrastructuur IS beschikbaar. Hetzelfde '
      + 'GitHub-account draagt 16 private repositories en het ingelogde token heeft de scope '
      + '`repo`. De vijfde regel van §45 stond tot nu toe als NIET GEMETEN; de BESCHIKBAARHEID is '
      + 'daarmee gemeten. Of die bestemming voor déze bestanden MAG worden gebruikt, is een '
      + 'besluit en geen meting.',
    stap5: 'de classificatie over negen categorieën en de gebouwde schone boom zijn af.',
    stap6: 'het script drukt het exacte commando af en voert het niet uit.',
    stap7: 'GEEN SLEUTEL EN GEEN TOEGANG. Wat ontbreekt is de KEUZE van de bestemming plus de '
      + 'toestemming om de 673 bestanden daar te plaatsen. De 40 bestanden die al op origin/main '
      + 'staan blijven buiten bereik: ze verwijderen is een destructieve historiewijziging.',
    resterend_lokaal_werk: null,
  },
  'INT-04': {
    bron: 'IBIS-aanvraag voor geometrie en rechtstreekse levering',
    kanalen: [{ naam: 'IBIS-aanvraag', variabelen: [/IBIS/], proef: null, proef_uitkomst: null }],
    stap3: 'JA tot aan de geometrie: DescribeFeatureType gaf HTTP 200 met 56 attributen en '
      + 'GetFeature count=1 gaf HTTP 200. De architectuur werkt op de publieke laag.',
    stap4: 'de publieke WFS is het alternatief en wordt gebruikt.',
    stap5: 'het importcontract draagt alle negen onderdelen van FC §53.',
    stap6: 'een geleverde dataset is zonder codewijziging in te lezen.',
    stap7: 'EEN AANVRAAG BIJ EEN DERDE PARTIJ. Er is geen variabele en geen alternatief; het '
      + 'contract zegt zelf dat er geen aanvraag is gedaan.',
    resterend_lokaal_werk: null,
  },
  'INT-05': {
    bron: 'Google Search Console en Google Analytics 4',
    kanalen: [
      {
        naam: 'Search Console',
        variabelen: [/^INTEL_GCS_SLEUTEL$/, /^INTEL_GSC_SITE_URL$/],
        proef: 'railway run --service vibe-intel-worker -- node scripts/release/infrastructuur.mjs --google',
        proef_uitkomst: 'google_toegang.gsc',
      },
      {
        naam: 'Analytics 4',
        variabelen: [/^INTEL_GCS_SLEUTEL$/],
        proef: 'railway run --service vibe-intel-worker -- node scripts/release/infrastructuur.mjs --google',
        proef_uitkomst: 'google_toegang.ga4',
      },
    ],
    stap3: 'JA: de attributieketen loopt van landingspagina tot gewonnen opdracht zonder een '
      + 'externe export, en de verzinselpoort weigert elk verzonnen verkeersgetal.',
    stap4: 'de eigen live-meting is het alternatief voor de indexatiestand, en die zet '
      + '`geindexeerd` hard op onbekend in plaats van op ja — alleen een GSC-waarneming mag dat '
      + 'veld vullen.',
    stap5: 'de inleeslaag voor GSC- en GA4-exports, de samenvoeging, de verzinselpoort en het '
      + 'OAuth-contract zijn geïmplementeerd. SINDS 5 DECEMBER 2026 OOK DE ECHTE KANT: '
      + 'gsc-api.mjs haalt een werkelijke export op met de bestaande sleutel (333 pagina\'s, 821 '
      + 'zoekvragen, HTTP 200), ga4.mjs draagt de Data API-client met methodenaam en testadapter, '
      + 'en monitoring.mjs de zeventien metingen van §28 — elk met een bron of met NIET GEMETEN.',
    stap6: 'de activering is nu EXACT bekend en bestaat uit één handeling in een bestaand account: '
      + 'analyticsadmin.googleapis.com aanzetten in GCP-project vibe-energy-509410.',
    stap7: 'NIET EEN SLEUTEL MAAR EEN SCHAKELAAR. De Search Console-kant is gemeten werkend met de '
      + 'sleutel die er al staat; de GA4-kant geeft HTTP 403 omdat de Analytics Admin API in het '
      + 'GCP-project uit staat. Er hoort dus NIETS te worden aangevraagd dat Vibe niet al heeft.',
    /* BIJGESTELD OP 5 DECEMBER 2026, NADAT HET VORIGE VERVOLG IS UITGEVOERD.
       Hier stond: "een echte Search Console-export ophalen met de bestaande
       sleutel en de kolomnamen van INFERRED naar GEMETEN brengen". Dat is
       gedaan — scripts/seo/analytics/gsc-api.mjs haalt de export op (333
       pagina's, 821 zoekvragen, HTTP 200) en KOLOMHERKOMST in
       prestatie-export.mjs draagt de vijf gemeten API-namen.

       WAT HIER NU STAAT, IS WAT ER DAARNA NOG LOKAAL TE DOEN IS met dezelfde
       werkende toegang, en niet een bedacht vervolg om deze poort te vullen:
       `gsc_inventaris` in data/seo/historische-urls.json staat nog op
       NOT_AVAILABLE met 0 URL's. Dat is de INDEXERINGSkant en een ander
       artefact dan de prestatiedata; zij hangt aan G-2ba3e154, dat sinds deze
       ronde ZELF_UITVOERBAAR_OPEN is in plaats van extern geblokkeerd — juist
       omdat de toegang werkt. */
    resterend_lokaal_werk: {
      wat: 'de prestatiekant is GEDAAN (echte export opgehaald, kolomnamen van INFERRED naar '
        + 'GEMETEN, zeventien §28-metingen). Wat met dezelfde werkende toegang nog lokaal open '
        + 'staat is de INDEXERINGSkant: gsc_inventaris staat op NOT_AVAILABLE met 0 URL\'s',
      waar: 'data/seo/historische-urls.json',
    },
  },
});

/* ============================================================================
   DE MEETSTAND
   ========================================================================== */
export function leesMomentopname(pad = MOMENTOPNAME) {
  if (!existsSync(pad)) return { ok: false, waarom: `er is geen momentopname op ${pad}`, opname: null };
  try {
    return { ok: true, waarom: null, opname: JSON.parse(readFileSync(pad, 'utf8')) };
  } catch (e) {
    return { ok: false, waarom: `de momentopname is onleesbaar: ${e.message}`, opname: null };
  }
}

/** Welke gemeten variabelenamen op een patroon passen, en op welke dienst. */
export function toegangInOmgeving(patronen, opname) {
  const treffers = [];
  for (const d of opname.diensten ?? []) {
    for (const n of d.variabelen?.namen ?? []) {
      if (patronen.some((p) => p.test(n))) treffers.push({ dienst: d.naam, variabele: n });
    }
  }
  return treffers;
}

function uitkomstVanProef(pad, opname) {
  if (!pad) return { gemeten: false, waarom: 'dit kanaal draagt geen proef' };
  const delen = pad.split('.');
  let x = opname;
  for (const d of delen) {
    if (x === null || typeof x !== 'object' || !(d in x)) {
      return { gemeten: false, waarom: `de momentopname draagt geen '${pad}'` };
    }
    x = x[d];
  }
  return { gemeten: true, waarde: x };
}

/** De stand van één kanaal, uit de meting. */
function standVanKanaal(kanaal, opname) {
  const treffers = kanaal.variabelen?.length ? toegangInOmgeving(kanaal.variabelen, opname) : [];
  const u = uitkomstVanProef(kanaal.proef_uitkomst, opname);

  if (!treffers.length && !u.gemeten) {
    /* GEEN VARIABELE GEVONDEN EN GEEN PROEF. Dat is nog steeds een meting: er
       staat in de bestaande infrastructuur niets wat op deze bron past. */
    return {
      stand: KANAALSTAND.GEEN_TOEGANG, treffers: [],
      wat: kanaal.variabelen?.length
        ? 'geen enkele gemeten variabelenaam past op deze bron'
        : 'deze bron kent geen omgevingsvariabele; de toegang is geen sleutel',
      proef: null,
    };
  }
  if (treffers.length && !u.gemeten) {
    return {
      stand: KANAALSTAND.NIET_GEMETEN, treffers,
      wat: `er staat wél configuratie (${treffers.map((t) => `${t.variabele}@${t.dienst}`).join(', ')}) `
        + 'maar of zij werkt is niet gemeten',
      proef: u.waarom,
    };
  }
  const w = u.waarde ?? {};
  const codes = Object.entries(w).filter(([k]) => /status$/.test(k));
  const statussen = codes.map(([k, v]) => `${k}=${v}`);
  /* EEN PROEF ZONDER STATUSCODE HEEFT NIETS GEMETEN. Zonder deze uitgang zou
     een leeg of veranderd meetblok als AANWEZIG_MAAR_GEWEIGERD lezen, en dat is
     een bewering over de bron in plaats van over de meting. */
  if (!codes.length) {
    return {
      stand: KANAALSTAND.NIET_GEMETEN, treffers,
      wat: 'de proef in de momentopname draagt geen enkele statuscode',
      proef: kanaal.proef,
    };
  }
  const geslaagd = codes.some(([, v]) => v === 200)
    && !codes.some(([, v]) => typeof v === 'number' && v >= 400);
  return {
    stand: geslaagd ? KANAALSTAND.AANWEZIG_EN_WERKEND : KANAALSTAND.AANWEZIG_MAAR_GEWEIGERD,
    treffers,
    wat: `${statussen.join(', ') || 'geen statuscode in de proef'}${w.reden ? ` — ${String(w.reden).slice(0, 180)}` : ''}`,
    proef: kanaal.proef,
  };
}

/** De afhankelijkheden met reden EXTERNE_TOEGANG, uit gedeeltelijk.mjs. */
export async function afhankelijkhedenUitDossier() {
  const { CLASSIFICATIE } = await import('../../docs/strategisch-dossier/gedeeltelijk.mjs');
  return Object.entries(CLASSIFICATIE)
    .filter(([, c]) => c.reden === 'EXTERNE_TOEGANG')
    .map(([id, c]) => ({ id, grond: c.grond }));
}

/**
 * De §19-meting.
 *
 * WAT DE POORT EIST:
 *   · elke EXTERNE_TOEGANG-post uit gedeeltelijk.mjs heeft een registerregel;
 *   · het register noemt geen post die daar niet (meer) zo staat;
 *   · elke stap van §19 heeft per post een antwoord;
 *   · elk kanaal heeft een GEMETEN stand;
 *   · en een kanaal dat AANWEZIG_EN_WERKEND is, moet het resterende LOKALE werk
 *     noemen met een pad dat bestaat. Dat is de enige manier waarop "de toegang
 *     is er al" niet stil als "dus is het af" gaat lezen.
 */
export async function meet({ pad = MOMENTOPNAME, opdracht = OPDRACHTEN.FA, register = REGISTER, wortel = WORTEL } = {}) {
  const s = stappenUitOpdracht(opdracht);
  if (!s.ok) return { ok: false, waarom: s.waarom, posten: [] };
  const m = leesMomentopname(pad);
  if (!m.ok) return { ok: false, waarom: m.waarom, posten: [], stappen: s.stappen };

  const dossier = await afhankelijkhedenUitDossier();
  const posten = [];
  const zonderRegel = [];
  for (const d of dossier) {
    if (!Object.hasOwn(register, d.id)) { zonderRegel.push(d.id); continue; }
    const r = register[d.id];
    const kanalen = (r.kanalen ?? []).map((k) => ({ naam: k.naam, ...standVanKanaal(k, m.opname) }));
    const stappen = s.stappen.map((tekst, i) => ({
      nummer: i + 1,
      stap: tekst,
      antwoord: i === 0
        ? kanalen.map((k) => `${k.naam}: ${k.stand} — ${k.wat}`).join(' | ')
        : i === 1
          ? kanalen.map((k) => `${k.naam}: ${k.treffers.length
            ? k.treffers.map((t) => `${t.variabele} op ${t.dienst}`).join(', ')
            : 'geen Vibe-configuratie gemeten'}`).join(' | ')
          : (r[`stap${i + 1}`] ?? null),
    }));
    posten.push({
      id: d.id, bron: r.bron, kanalen, stappen,
      resterend_lokaal_werk: r.resterend_lokaal_werk ?? null,
      grond_in_het_dossier: d.grond,
    });
  }
  const verouderd = Object.keys(register).filter((id) => !dossier.some((d) => d.id === id));
  const zonderAntwoord = posten.flatMap((p) => p.stappen.filter((x) => !x.antwoord)
    .map((x) => `${p.id} stap ${x.nummer}`));
  const nietGemetenKanaal = posten.flatMap((p) => p.kanalen
    .filter((k) => k.stand === KANAALSTAND.NIET_GEMETEN).map((k) => `${p.id}/${k.naam}: ${k.proef}`));

  /* DE REGEL DIE DEZE POORT ZIJN WAARDE GEEFT. Een kanaal dat gemeten WERKT,
     is geen externe blokkade. Dan moet er staan wat er LOKAAL nog te doen is,
     en dat pad moet bestaan — anders is "de toegang is er" een vrijbrief. */
  const werkendZonderVervolg = posten
    .filter((p) => p.kanalen.some((k) => k.stand === KANAALSTAND.AANWEZIG_EN_WERKEND))
    .filter((p) => !(p.resterend_lokaal_werk?.wat && p.resterend_lokaal_werk?.waar
      && existsSync(join(wortel, p.resterend_lokaal_werk.waar))))
    .map((p) => p.id);

  const perStand = Object.create(null);
  for (const k of Object.values(KANAALSTAND)) perStand[k] = 0;
  for (const p of posten) for (const k of p.kanalen) perStand[k.stand] += 1;

  return {
    ok: zonderRegel.length === 0 && verouderd.length === 0 && zonderAntwoord.length === 0
      && nietGemetenKanaal.length === 0 && werkendZonderVervolg.length === 0,
    gemeten_op: m.opname.gemeten_op ?? null,
    stappen: s.stappen,
    posten,
    per_kanaalstand: perStand,
    zonder_registerregel: zonderRegel,
    verouderde_registerregel: verouderd,
    stap_zonder_antwoord: zonderAntwoord,
    kanaal_niet_gemeten: nietGemetenKanaal,
    werkend_zonder_lokaal_vervolg: werkendZonderVervolg,
  };
}

/* ---------------------------------------------------------------------- CLI */
const IS_HOOFDMODULE = Boolean(process.argv[1]) && resolve(process.argv[1]) === resolve(DIT_BESTAND);

if (IS_HOOFDMODULE) {
  const r = await meet();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(r, null, 2));
    process.exit(r.ok ? 0 : 1);
  }
  if (process.argv.includes('--vragen')) {
    console.log('');
    console.log('§19 · UITSLUITEND DE TOEGANG DIE AANTOONBAAR ONTBREEKT');
    console.log('='.repeat(96));
    if (!r.ok && r.waarom) { console.log(`  NIET GEMETEN: ${r.waarom}`); process.exit(1); }
    for (const p of r.posten) {
      const echt = p.kanalen.filter((k) => k.stand !== KANAALSTAND.AANWEZIG_EN_WERKEND);
      if (!echt.length) continue;
      console.log(`  ${p.id} · ${p.bron}`);
      for (const k of echt) console.log(`      ${k.stand.padEnd(26)} ${k.naam} — ${k.wat}`);
      console.log(`      isolatie: ${p.stappen[6].antwoord}`);
      console.log('');
    }
    console.log('NIET GEVRAAGD, OMDAT DE TOEGANG ER AL IS EN WERKT:');
    for (const p of r.posten) {
      for (const k of p.kanalen.filter((x) => x.stand === KANAALSTAND.AANWEZIG_EN_WERKEND)) {
        console.log(`  ${p.id} · ${k.naam} — ${k.wat}`);
        console.log(`      resterend LOKAAL werk: ${p.resterend_lokaal_werk?.wat ?? '(geen)'}`);
      }
    }
    console.log('');
    process.exit(0);
  }

  console.log('');
  console.log('§19 EXTERNE AFHANKELIJKHEDEN — de zeven stappen uit de opdracht, per bron');
  console.log('='.repeat(96));
  if (!r.ok && r.waarom) { console.log(`\n  NIET GEMETEN: ${r.waarom}\n`); process.exit(1); }
  console.log(`  momentopname ${r.gemeten_op ?? '(zonder datum)'} · ${r.posten.length} afhankelijkheden · `
    + `${r.stappen.length} stappen`);
  console.log('');
  for (const p of r.posten) {
    console.log(`  ${p.id} · ${p.bron}`);
    for (const k of p.kanalen) {
      console.log(`      KANAAL ${k.naam}: ${k.stand}`);
      console.log(`             ${k.wat}`);
      if (k.proef) console.log(`             proef: ${k.proef}`);
    }
    for (const x of p.stappen) {
      console.log(`      ${String(x.nummer)}. ${x.stap}`);
      console.log(`         ${x.antwoord}`);
    }
    if (p.resterend_lokaal_werk) {
      console.log(`      RESTEREND LOKAAL WERK: ${p.resterend_lokaal_werk.wat}`);
      console.log(`                             ${p.resterend_lokaal_werk.waar}`);
    }
    console.log('');
  }
  console.log('  PER KANAALSTAND');
  for (const [k, v] of Object.entries(r.per_kanaalstand)) if (v) console.log(`      ${String(v).padStart(3)}  ${k}`);
  console.log('');
  for (const [kop, lijst] of [
    ['EXTERNE POST ZONDER REGISTERREGEL', r.zonder_registerregel],
    ['REGISTERREGEL ZONDER EXTERNE POST', r.verouderde_registerregel],
    ['STAP ZONDER ANTWOORD', r.stap_zonder_antwoord],
    ['KANAAL MET CONFIGURATIE MAAR ZONDER METING', r.kanaal_niet_gemeten],
    ['WERKENDE TOEGANG ZONDER LOKAAL VERVOLG', r.werkend_zonder_lokaal_vervolg],
  ]) if (lijst.length) console.log(`  ${kop}: ${lijst.join(' | ')}`);
  console.log('='.repeat(96));
  console.log(r.ok
    ? `UITSLAG = ZEVEN STAPPEN VOLLEDIG — ${r.posten.length} afhankelijkheden, elk kanaal gemeten`
    : 'UITSLAG = ONVOLLEDIG — zie hierboven');
  console.log('');
  process.exit(r.ok ? 0 : 1);
}
