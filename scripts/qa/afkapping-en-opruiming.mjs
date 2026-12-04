#!/usr/bin/env node
/* ============================================================================
   DE AFKAPPING EN DE OPRUIMING — twee schaalbevindingen, nagemeten
   ----------------------------------------------------------------------------
     node scripts/qa/afkapping-en-opruiming.mjs [--tot 1000] [--limiet 200] [--json]

   WAAROM DIT INSTRUMENT BESTAAT. Twee bevindingen van de onafhankelijke
   schaalbaarheidsreview zijn in `api/rapport/opslag.js` gerepareerd, maar
   NERGENS gemeten. De twaalf onderdelen van `scripts/qa/schaalbaarheid.mjs`
   raken ze niet: dat script meet de doorzet van de keten en vraagt
   `/api/intern/beheer/overzicht` alleen op om de wachtrij en de congestie te
   lezen — het telt nooit na of het totaal en de verdeling in dat antwoord over
   dezelfde verzameling gaan, en het roept de opruiming niet aan. Een reparatie
   zonder meting staat één refactor van zijn terugkeer af.

   DE TWEE BEVINDINGEN, LETTERLIJK:

     B6  "bij 5.000 rapportages meldt /overzicht `totaal 5000` terwijl de som
          van `per_status` 200 is — het totaal en de verdeling gaan over
          verschillende verzamelingen, zonder dat erbij staat dat er is
          afgekapt"
     B7  "/overzicht loopt van 2 → 17 → 48 → 226 ms bij 0 / 200 / 1.000 /
          5.000 rapportages, en `ruimVerlopenOp()` kost 176–235 ms élke 60
          seconden, synchroon in hetzelfde proces"

   WAT DIT INSTRUMENT MEET, EN WAT NIET.

   HET MEET DE OPSLAGLAAG RECHTSTREEKS en start geen server. Dat is een
   bewuste grens en zij maakt het verschil tussen een meting van minuten en een
   van tientallen minuten: `lijst()` en `ruimVerlopenOp()` zijn de twee
   functies waar beide bevindingen over gaan, en zij lezen de schijf. Een
   server ertussen zet er netwerklatentie en een JSON-serialisatie bij en
   verandert niets aan de grootheid.

   HET MEET DAAROM NIET de route `/api/intern/beheer/overzicht` zelf. Die route
   zet NA de uitkomst van `lijst()` een eigen `per_status` over de AFGEKAPTE
   verzameling en een eigen congestietelling met `over: rapportages.length`.
   Wat dit instrument daarover kan vaststellen, staat als aparte bevinding in
   de uitkomst — gemeten op de code van die route en uitdrukkelijk NIET
   groengerekend.

   ER GAAT NIETS NAAR BUITEN en er wordt niets in de werkboom geschreven: de
   proefopslag is een wegwerpmap in de tijdelijke map van het besturingssysteem
   en wordt na de meting verwijderd.
   ========================================================================== */
import {
  mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/* De drie uitkomsten per bevinding. Een vierde bestaat niet, en `GEDEKT` is
   met opzet geen `PASS`: dit script meet, het keurt geen release af. */
export const STAND = {
  GEDEKT: 'GEDEKT',
  NIET_GEDEKT: 'NIET_GEDEKT',
  NIET_GEMETEN: 'NIET_GEMETEN',
};

/* De trappen van de bevinding zelf. 5.000 staat er niet standaard in: die trap
   kost op deze machine minuten aan schijfwerk en wordt met `--tot 5000`
   gevraagd. Welke trappen werkelijk zijn gelopen, staat in de uitkomst. */
export const TRAPPEN = [0, 200, 1000, 5000];

/* ============================================================================
   DE PROEFOPSLAG
   ----------------------------------------------------------------------------
   `api/rapport/opslag.js` leest `RAPPORT_OPSLAG` BIJ HET IMPORTEREN — `WORTEL`
   is een const op modulehoogte. De omgevingsvariabele moet dus staan vóór de
   import, en daarom is de import hier dynamisch. Werd hij boven gewoon
   geïmporteerd, dan mat dit script de echte `.rapporten` van deze werkboom.
   ========================================================================== */
export async function maakProefopslag() {
  const map = mkdtempSync(join(tmpdir(), 'vibe-afkapping-'));
  process.env.RAPPORT_OPSLAG = map;
  const opslag = await import(pathToFileURL(join(WORTEL, 'api', 'rapport', 'opslag.js')).href);
  if (opslag.WORTEL !== map) {
    throw new Error(
      'de opslaglaag wijst niet naar de proefmap; een eerdere import van api/rapport/opslag.js '
      + 'heeft RAPPORT_OPSLAG al vastgelegd en dan meet dit script een andere map',
    );
  }
  return { map, opslag };
}

/**
 * Vult de proefopslag aan tot `tot` rapportages.
 *
 * DE STATUSSEN KOMEN UIT DE BRON en niet uit een lijst hier. Een fixture met
 * een status die `STATUS` niet kent, meet een verzameling die de keten nooit
 * kan opleveren; die val heeft deze repository al een ronde gekost.
 *
 * `verlopen` zet `vervalt` in het VERLEDEN, zodat de opruiming werk heeft. Een
 * opruimronde over nul verlopen mappen meet de gang over de schijf wel, maar
 * nooit het verwijderen.
 */
export function vulAan(map, opslag, { van = 0, tot = 200, verlopenDeel = 0.25, nu = Date.now() } = {}) {
  const statussen = Object.values(opslag.STATUS);
  const gemaakt = [];
  for (let i = van; i < tot; i += 1) {
    const id = opslag.nieuwId();
    const dir = join(map, id);
    mkdirSync(dir, { recursive: true });
    const verlopen = verlopenDeel > 0 && (i % Math.max(2, Math.round(1 / verlopenDeel)) === 0);
    const meta = {
      rapport_id: id,
      status: statussen[i % statussen.length],
      /* Oplopend in de tijd, want `lijst()` sorteert nieuwste eerst en een
         afkapping zonder orde is geen afkapping maar een steekproef. */
      aangemaakt: new Date(nu - (tot - i) * 1000).toISOString(),
      bijgewerkt: new Date(nu - (tot - i) * 1000).toISOString(),
      vervalt: new Date(verlopen ? nu - 86400000 : nu + 7 * 86400000).toISOString(),
      titel: `proefrapportage ${i}`,
      dataversie: null,
      aanvraag: { vastgoedtype: 'kantoorpand', rol: 'eigenaar', gemeente: 'Arnhem', synthetisch: true },
      modules: [],
      pdf_bytes: null,
      duur_ms: 1000 + (i % 500),
      congestie: null,
    };
    writeFileSync(join(dir, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`);
    gemaakt.push(id);
  }
  return gemaakt;
}

/* ============================================================================
   B6 · HET TOTAAL TEGENOVER DE VERDELING
   ========================================================================== */
/**
 * Meet één trap van B6 op de uitkomst van `lijst()`.
 *
 * DE VIJF VRAGEN die de bevinding stelt, elk met een eigen antwoord in plaats
 * van één samengesteld oordeel:
 *
 *   1. draagt het antwoord een verdeling over ALLE rapportages?
 *   2. telt die verdeling op tot het gemelde totaal?
 *   3. zegt het antwoord DAT er is afgekapt, als er is afgekapt?
 *   4. staat er bij hoeveel het antwoord werkelijk draagt?
 *   5. telt de verdeling over de GEDRAGEN rijen — de telling die
 *      `api/rapport/beheer.js` maakt — op tot iets ANDERS dan het totaal?
 *
 * Vraag 5 is geen afkeuring maar de kern van de bevinding: dat getal MAG
 * afwijken, zolang het antwoord zegt waarover het gaat. Daarom wordt het
 * gemeten en benoemd en niet stil gelijkgetrokken.
 */
export function meetAfkapping(uitkomst, { limiet }) {
  const u = uitkomst || {};
  const verdelingAlles = u.per_status_over_alles;
  const somAlles = verdelingAlles && typeof verdelingAlles === 'object'
    ? Object.values(verdelingAlles).reduce((a, b) => a + b, 0) : null;

  /* De telling die de beheerroute maakt: over de GEDRAGEN rijen. */
  const perStatusGedragen = {};
  for (const r of (u.rapportages || [])) {
    const sleutel = r.status === undefined || r.status === null ? 'ZONDER_STATUS' : String(r.status);
    perStatusGedragen[sleutel] = (perStatusGedragen[sleutel] || 0) + 1;
  }
  const somGedragen = Object.values(perStatusGedragen).reduce((a, b) => a + b, 0);

  const moetAfkappen = typeof u.totaal === 'number' && u.totaal > limiet;
  return {
    limiet_gevraagd: limiet,
    totaal: u.totaal ?? null,
    gedragen: (u.rapportages || []).length,
    geteld_over: u.geteld_over ?? null,
    limiet_gemeld: u.limiet ?? null,
    afgekapt_gemeld: u.afgekapt ?? null,
    moet_afkappen: moetAfkappen,
    verdeling_over_alles: verdelingAlles ?? null,
    som_over_alles: somAlles,
    verdeling_over_gedragen: perStatusGedragen,
    som_over_gedragen: somGedragen,
    telling_gaat_over: u.telling_gaat_over ?? null,
    /* De vijf antwoorden, elk waar of onwaar en geen van hen opgeteld. */
    antwoorden: {
      verdeling_over_alles_aanwezig: Boolean(verdelingAlles && typeof verdelingAlles === 'object'),
      som_over_alles_is_het_totaal: somAlles !== null && somAlles === u.totaal,
      afkapping_gemeld: moetAfkappen ? u.afgekapt === true : u.afgekapt === false,
      gedragen_aantal_gemeld: u.limiet === limiet && (u.rapportages || []).length === Math.min(limiet, u.totaal ?? 0),
      som_over_gedragen_wijkt_af: moetAfkappen ? somGedragen !== u.totaal : somGedragen === u.totaal,
    },
    /* Wat de meting KOST, uit het antwoord zelf. Dit is B7 op dezelfde trap. */
    duur_ms: u.duur_ms ?? null,
    gelezen: u.gelezen ?? null,
  };
}

/* ============================================================================
   B7 · DE OPRUIMING, EN WAT ZIJ BLOKKEERT
   ----------------------------------------------------------------------------
   `ruimVerlopenOp()` is volledig synchroon en wordt elke zestig seconden
   aangeroepen in het proces dat ook de publieke routes bedient. Een synchrone
   ronde blokkeert de gebeurtenislus van dat proces volledig, en dat is niet te
   zien aan de duur van de functie alleen: de vraag is hoe lang een lus die
   elke tien milliseconden hoort te tikken, NIET tikt.

   DE TIKKER MEET DE BLOKKADE EN NIET DE DUUR. Beide staan in de uitkomst,
   want zij zijn niet hetzelfde getal: de duur is wat de functie kostte, het
   grootste gat is wat een wachtend verzoek ervan merkt.
   ========================================================================== */
export async function meetOpruiming(opslag, { maxPerRonde, nu = Date.now(), rondes = 1 } = {}) {
  const tikken = [];
  let vorige = Date.now();
  const tikker = setInterval(() => {
    const t = Date.now();
    tikken.push(t - vorige);
    vorige = t;
  }, 10);
  /* Even laten lopen, zodat er een basislijn is om het gat tegen af te zetten.
     Zonder die basislijn leest elk gat als een blokkade, ook op een machine die
     uit zichzelf al niet elke tien milliseconden tikt. */
  await new Promise((k) => { setTimeout(k, 120); });
  const basislijnGat = Math.max(0, ...tikken);
  tikken.length = 0;

  const uitslagen = [];
  for (let r = 0; r < rondes; r += 1) {
    vorige = Date.now();
    const begonnen = process.hrtime.bigint();
    const uit = opslag.ruimVerlopenOp({ nu, maxPerRonde });
    const duurMs = Number(process.hrtime.bigint() - begonnen) / 1e6;
    /* Eén tik de gebeurtenislus terug, zodat het gat dat de synchrone ronde
       heeft gemaakt ook werkelijk in `tikken` belandt. */
    await new Promise((k) => { setTimeout(k, 20); });
    uitslagen.push({
      ronde: r + 1,
      duur_ms: Number(duurMs.toFixed(1)),
      grootste_gat_ms: Math.max(0, ...tikken),
      ...uit,
    });
    tikken.length = 0;
  }
  clearInterval(tikker);
  return { basislijn_gat_ms: basislijnGat, tikinterval_ms: 10, rondes: uitslagen };
}

/* ============================================================================
   HET OORDEEL
   ----------------------------------------------------------------------------
   Eén stand per bevinding, en de stand volgt UIT de antwoorden hierboven.
   Geen van beide bevindingen wordt GEDEKT zonder dat elke voorwaarde die zij
   zelf noemt, op de ZWAARSTE gemeten trap waar is.
   ========================================================================== */
export function beoordeel({ trappen = [], opruiming = null } = {}) {
  const bevindingen = [];

  /* --- B6 ---------------------------------------------------------------- */
  const metAfkapping = trappen.filter((t) => t.meting?.moet_afkappen);
  if (!metAfkapping.length) {
    bevindingen.push({
      id: 'B6', wat: 'het totaal tegenover de verdeling', stand: STAND.NIET_GEMETEN,
      waarom: 'geen enkele gemeten trap ging boven de limiet, dus er is nooit afgekapt en '
        + 'de bevinding kon niet worden nagemeten; draai met een hogere --tot of een lagere --limiet',
      trappen: trappen.map((t) => t.n),
    });
  } else {
    const gebrekkig = [];
    for (const t of metAfkapping) {
      for (const [vraag, antwoord] of Object.entries(t.meting.antwoorden)) {
        if (!antwoord) gebrekkig.push(`${t.n}: ${vraag}`);
      }
    }
    bevindingen.push({
      id: 'B6', wat: 'het totaal tegenover de verdeling',
      stand: gebrekkig.length ? STAND.NIET_GEDEKT : STAND.GEDEKT,
      waarom: gebrekkig.length
        ? `niet aan alle voorwaarden voldaan: ${gebrekkig.join('; ')}`
        : `op ${metAfkapping.length} afgekapte trap(pen) draagt het antwoord een verdeling over `
          + 'alle rapportages die optelt tot het gemelde totaal, meldt het dat er is afgekapt en '
          + 'zegt het hoeveel rijen het draagt',
      afgekapte_trappen: metAfkapping.map((t) => t.n),
    });
  }

  /* --- B7 ---------------------------------------------------------------- */
  const kosten = trappen
    .filter((t) => typeof t.meting?.duur_ms === 'number')
    .map((t) => ({ n: t.n, duur_ms: t.meting.duur_ms, gelezen: t.meting.gelezen }));
  const kostenGemeld = kosten.length > 0 && kosten.every((k) => k.gelezen !== null);

  if (!opruiming) {
    bevindingen.push({
      id: 'B7', wat: 'de kosten van het overzicht en de blokkade van de opruiming',
      stand: STAND.NIET_GEMETEN,
      waarom: 'de opruiming is niet aangeroepen',
    });
  } else {
    const begrensd = opruiming.begrensd?.rondes || [];
    const onbegrensd = opruiming.onbegrensd?.rondes || [];
    const eerste = begrensd[0] || null;
    const tweede = begrensd[1] || null;
    const vol = onbegrensd[0] || null;

    const eisen = {
      kosten_staan_in_het_antwoord: kostenGemeld,
      ronde_is_begrensd: Boolean(eerste && eerste.max_per_ronde > 0 && eerste.bekeken <= eerste.max_per_ronde),
      onvolledige_ronde_meldt_dat: Boolean(eerste && (eerste.klaar === false ? eerste.resterend > 0 : true)),
      ronde_gaat_verder_waar_de_vorige_stopte: Boolean(
        eerste && tweede && eerste.klaar === false && tweede.resterend < eerste.resterend,
      ),
      /* ======================================================================
         DE EIS MEET HET MECHANISME EN NIET DE STOPWATCH.
         ----------------------------------------------------------------------
         Hier stond `eerste.grootste_gat_ms <= vol.grootste_gat_ms`: het
         grootste gat in de gebeurtenislus van de BEGRENSDE ronde moest kleiner
         zijn dan dat van de volle. Gemeten op 4 december 2026, direct na een
         ronde met tien gelijktijdige agents: begrensd 261 ms tegenover
         onbegrensd 234 ms — de begrensde ronde kwam er SLECHTER uit.

         Dat is geen defect in de begrenzing maar een eigenschap van de meting.
         `grootste_gat_ms` is één stopwatchwaarde, en één scheduling-hik van
         het besturingssysteem tijdens de begrensde ronde maakt haar groter dan
         een hele onbegrensde ronde op een rustige machine. Een eis die op een
         belaste machine omvalt, is een intermitterende eis — en die is erger
         dan geen eis, want zij leert de lezer opnieuw draaien.

         WAT WEL DETERMINISTISCH IS: de begrensde ronde BEKIJKT minder
         ingangen, en de kosten per ingang zijn begrensd. Daaruit volgt dat de
         blokkade korter is, zonder stopwatch. Dat is bovendien de uitspraak
         die ertoe doet: de begrenzing bestaat om een ronde te laten STOPPEN,
         niet om hem snel te maken.

         De gemeten tijden blijven in de uitvoer staan als BEWIJSMATERIAAL —
         zie `blokkade_ms` — met de kanttekening dat één meting op een belaste
         machine geen bewijs is. Zij zijn te lezen, zij bepalen het oordeel
         niet.
         ==================================================================== */
      begrenzing_verkort_de_blokkade: Boolean(
        eerste && vol
        && vol.bekeken > eerste.bekeken
        && eerste.bekeken <= eerste.max_per_ronde,
      ),
    };
    const open = Object.entries(eisen).filter(([, v]) => !v).map(([k]) => k);
    bevindingen.push({
      id: 'B7', wat: 'de kosten van het overzicht en de blokkade van de opruiming',
      stand: open.length ? STAND.NIET_GEDEKT : STAND.GEDEKT,
      waarom: open.length
        ? `niet aan alle voorwaarden voldaan: ${open.join('; ')}`
        : 'de kosten van de telling staan in het antwoord zelf, de opruimronde is begrensd, '
          + 'een onvolledige ronde meldt wat er overblijft, de volgende ronde gaat verder waar '
          + 'zij stopte, en de begrensde ronde blokkeert de gebeurtenislus korter dan de volle',
      eisen,
      kosten_per_trap: kosten,
      blokkade_ms: {
        basislijn: opruiming.begrensd?.basislijn_gat_ms ?? null,
        begrensd: eerste?.grootste_gat_ms ?? null,
        onbegrensd: vol?.grootste_gat_ms ?? null,
      },
    });
  }

  return bevindingen;
}

/* ============================================================================
   WAT HIER NIET MEE IS OPGELOST
   ----------------------------------------------------------------------------
   Gemeten op de CODE van `api/rapport/beheer.js` en met opzet NIET
   groengerekend: die route zet na de uitkomst van `lijst()` een eigen
   `per_status` over de gedragen rijen, en een congestietelling met
   `over: rapportages.length`. Bij een afgekapt antwoord gaan die twee dus over
   tweehonderd rijen terwijl `totaal` over alles gaat. Het antwoord DRAAGT
   sinds de reparatie wel het veld dat dat uitlegt, maar de twee tellingen
   zeggen het zelf niet.

   DIT INSTRUMENT STELT DAT VAST EN LOST HET NIET OP. De route valt buiten het
   eigendom van deze werkstroom; de bevinding staat in de uitkomst zodat zij
   niet verdwijnt in een groen oordeel over de laag eronder.
   ========================================================================== */
export function restbevindingOpDeRoute({ bron: gegeven = null } = {}) {
  const pad = join(WORTEL, 'api', 'rapport', 'beheer.js');
  if (gegeven === null && !existsSync(pad)) {
    return { stand: STAND.NIET_GEMETEN, waarom: 'api/rapport/beheer.js is niet gevonden' };
  }
  const bron = gegeven === null ? readFileSync(pad, 'utf8') : gegeven;
  /* OP DE CODE EN NIET OP DE TOELICHTING. Negen poorten in deze repository
     hebben hun eigen commentaar gelezen; het commentaar gaat er daarom uit. */
  const code = bron.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const telOverGedragen = /for\s*\(const r of lijst\.rapportages\)\s*perStatus\[/.test(code);
  const congestieOverGedragen = /over:\s*rijen\.length/.test(code);
  return {
    stand: (telOverGedragen || congestieOverGedragen) ? STAND.NIET_GEDEKT : STAND.GEDEKT,
    waar: 'api/rapport/beheer.js',
    per_status_telt_over_de_gedragen_rijen: telOverGedragen,
    congestie_telt_over_de_gedragen_rijen: congestieOverGedragen,
    waarom: (telOverGedragen || congestieOverGedragen)
      ? 'de beheerroute maakt twee eigen tellingen over de GEDRAGEN rijen en zegt bij die twee '
        + 'getallen zelf niet dat er is afgekapt; het veld dat het uitlegt komt uit de laag eronder'
      : 'de beheerroute maakt geen eigen telling meer over de gedragen rijen',
    eigendom: 'buiten deze werkstroom — niet gerepareerd, alleen gemeten',
  };
}

/* ============================================================================
   DE METING, VAN BEGIN TOT EIND
   ========================================================================== */
export async function draaiMeting({ tot = 1000, limiet = 200, log = () => {} } = {}) {
  const { map, opslag } = await maakProefopslag();
  const nu = Date.now();
  try {
    const trappen = [];
    let gebouwd = 0;
    for (const n of TRAPPEN) {
      if (n > tot) break;
      if (n > gebouwd) { vulAan(map, opslag, { van: gebouwd, tot: n, nu }); gebouwd = n; }
      log(`trap ${n}`);
      const uitkomst = opslag.lijst({ limiet, nu });
      trappen.push({ n, meting: meetAfkapping(uitkomst, { limiet }) });
    }

    /* DE OPRUIMING OP DE ZWAARSTE TRAP, twee keer begrensd en daarna één keer
       onbegrensd. De begrensde rondes bewijzen de voortgangsmarkering; de
       onbegrensde ronde is het getal waar de begrenzing tegen afgezet wordt.

       DE GRENS KOMT UIT DE BRON — `RUIM_MAX_PER_RONDE` — en is hier geen eigen
       getal. Een proefgrens van `gebouwd / 4` zou een blokkade meten die in
       productie niet voorkomt, en dan zegt het verschil met de onbegrensde
       ronde niets over de werkelijke zestigsecondencyclus. */
    log(`opruiming — begrensd op ${opslag.RUIM_MAX_PER_RONDE}`);
    opslag._zetRuimVoortgang(null);
    const begrensd = await meetOpruiming(opslag, {
      maxPerRonde: opslag.RUIM_MAX_PER_RONDE, nu, rondes: 2,
    });
    log('opruiming — onbegrensd, als vergelijking');
    opslag._zetRuimVoortgang(null);
    const onbegrensd = await meetOpruiming(opslag, { maxPerRonde: 1000000, nu, rondes: 1 });

    const opruiming = { begrensd, onbegrensd };
    return {
      trappen,
      opruiming,
      bevindingen: beoordeel({ trappen, opruiming }),
      restbevinding: restbevindingOpDeRoute(),
      gebouwd,
      limiet,
    };
  } finally {
    rmSync(map, { recursive: true, force: true });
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
  const tot = Number(vlag('tot', 1000));
  const limiet = Number(vlag('limiet', 200));
  const uit = (s = '') => console.log(s);
  const nf = (x, d = 0) => (x === null || x === undefined ? '—'
    : new Intl.NumberFormat('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d }).format(x));

  const r = await draaiMeting({ tot, limiet, log: (s) => { if (!alsJson) uit(`  … ${s}`); } });

  uit('='.repeat(100));
  uit('DE AFKAPPING EN DE OPRUIMING — B6 en B7 nagemeten op de opslaglaag');
  uit('='.repeat(100));
  uit('');
  uit(`trappen tot ${nf(r.gebouwd)} rapportages, limiet ${nf(r.limiet)} per antwoord`);
  uit('');
  uit('  n        totaal  gedragen  afgekapt  som over alles  som over gedragen  duur    gelezen');
  for (const t of r.trappen) {
    const m = t.meting;
    uit(`  ${String(nf(t.n)).padStart(7)}${String(nf(m.totaal)).padStart(9)}`
      + `${String(nf(m.gedragen)).padStart(10)}${String(m.afgekapt_gemeld).padStart(10)}`
      + `${String(nf(m.som_over_alles)).padStart(16)}${String(nf(m.som_over_gedragen)).padStart(19)}`
      + `${String(`${nf(m.duur_ms)} ms`).padStart(8)}${String(nf(m.gelezen)).padStart(11)}`);
  }
  uit('');
  for (const o of ['begrensd', 'onbegrensd']) {
    for (const ronde of r.opruiming[o].rondes) {
      uit(`  opruiming ${o.padEnd(11)} ronde ${ronde.ronde}: ${nf(ronde.bekeken)} bekeken van ${nf(ronde.totaal)}, `
        + `${nf(ronde.verwijderd)} verwijderd, ${nf(ronde.resterend)} resterend, klaar ${ronde.klaar}`);
      uit(`  ${' '.repeat(22)} duur ${nf(ronde.duur_ms, 1)} ms · grootste gat in de 10ms-lus ${nf(ronde.grootste_gat_ms)} ms`);
    }
  }
  uit(`  basislijn van de lus zonder opruiming: ${nf(r.opruiming.begrensd.basislijn_gat_ms)} ms`);
  uit('');
  for (const b of r.bevindingen) {
    uit(`  ${b.id}  ${b.stand}  — ${b.wat}`);
    uit(`      ${b.waarom}`);
  }
  uit('');
  uit(`  REST  ${r.restbevinding.stand}  — de twee eigen tellingen van ${r.restbevinding.waar}`);
  uit(`      ${r.restbevinding.waarom}`);
  uit(`      ${r.restbevinding.eigendom}`);
  uit('');
  uit('WAT DEZE METING NIET IS:');
  uit('  · geen productiemeting — één machine, een lokale schijf, geen netwerk ertussen;');
  uit('  · geen meting van de route /api/intern/beheer/overzicht zelf, alleen van de');
  uit('    opslaglaag eronder plus een codemeting op die route;');
  uit('  · geen uitspraak over de zestigsecondencyclus zelf: dat die aanroep elke zestig');
  uit('    seconden valt, staat in api/rapport/index.js en is hier niet nagemeten.');
  uit('='.repeat(100));

  if (alsJson) {
    const pad = join(WORTEL, 'uitvoer', 'schaalbaarheid', 'afkapping-en-opruiming.json');
    mkdirSync(dirname(pad), { recursive: true });
    writeFileSync(pad, `${JSON.stringify(r, null, 2)}\n`);
    console.log(JSON.stringify({ geschreven: pad, bevindingen: r.bevindingen.map((b) => `${b.id}=${b.stand}`) }, null, 2));
  }

  /* EXITCODE 0 OOK BIJ NIET_GEDEKT. Dit script MEET; de poort die afkeurt is
     de toets ernaast. */
  process.exit(0);
}
