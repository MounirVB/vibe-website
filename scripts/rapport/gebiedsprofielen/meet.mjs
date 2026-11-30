#!/usr/bin/env node
/* ============================================================================
   GEBIEDSPROFIELEN · HET MEETHARNAS
   ----------------------------------------------------------------------------
   AREA-24. Dit script valideert de profielenlaag op negen gebiedssoorten en
   meet daarbij wat de acceptatie vraagt: dubbeltellingen, ontbrekende
   objecten, dekking, rekentijd, geheugen, opslag en reproduceerbaarheid. En
   het legt de OUDE en de NIEUWE weg naast elkaar, met het aantal verzoeken en
   de tijd erbij.

   Gebruik:
     node scripts/rapport/gebiedsprofielen/meet.mjs --uit <map> [opties]

       --uit <map>        waar de profielen en het meetverslag komen (verplicht)
       --grenzen <pad>    een eerder opgehaalde gemeente-jaargang (GeoJSON in
                          RD). Zonder dit vlag wordt hij opgehaald: één aanroep,
                          gemeten 1.736.236 B voor 342 gemeenten.
       --tegels <paden>   komma-gescheiden CityJSON-tegels van de 3DBAG, al
                          uitgepakt. Zonder dit vlag blijft de dakmeting leeg
                          MET de reden — er wordt niets geschat.
       --droog            geen enkel netwerkverzoek; alleen de lokale registers.
       --alles            ook de volledige pandroute voor de kleine gemeente
                          (die kost ongeveer N/1000 extra verzoeken).

   WAAROM DIT SCRIPT ZIJN VERZOEKEN TELT. De opdracht van deze ronde is dat het
   aantal aanroepen per rapportage niet omhoog gaat. Een vergelijking zonder
   teller is dan een mening. De teller van `bouw.mjs` ziet zijn eigen
   verzoeken; voor `gebiedsaggregatie()` wordt dezelfde haak gebruikt die de
   toetsen gebruiken (`_zetHaalVoorTests`), hier met een DOORGEEFLUIK naar het
   echte netwerk. Dat staat in de uitvoer, zodat niemand denkt dat die adapter
   zelf een teller heeft.

   DIT SCRIPT SCHRIJFT NIETS IN `data/`. Het schrijft in de map die met --uit
   is meegegeven.
   ========================================================================== */
import { readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  gebiedsaggregatie, _zetHaalVoorTests as _zetBagHaal, geometrieXml, vlakOppervlakte,
} from '../adapters/bag-aggregatie.mjs';
import { maakGebied, provincieUitRegister, uitIbisTerrein } from '../gebieden/entiteiten.mjs';
import { naarStatcode } from '../gebieden/stelsels.mjs';
import { ROUTES, kostenraming } from './bronmeting.mjs';
import { maakGebiedsprofiel, voorRapportage, voorSeo, voorAuthority, voegProfielenSamen } from './profiel.mjs';
import { bewaar, bewaarIndex } from './opslag.mjs';
import {
  nieuweTeller, telVerblijfsobjecten, haalZonbulk, zonUitBulk, dakUitTegels, puntInVlak,
  middelpuntVanBuilding, _zetHaalVoorTests as _zetBouwHaal,
} from './bouw.mjs';

const CBS_ITEMS = 'https://api.pdok.nl/cbs/gebiedsindelingen/ogc/v1/collections';
const RD = 'http://www.opengis.net/def/crs/EPSG/0/28992';
const UA = 'vibe-report-engine/0.1 (gebiedsprofielen; read-only)';

const argv = process.argv.slice(2);
const vlag = (naam, standaard = null) => {
  const i = argv.indexOf(`--${naam}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : (argv.includes(`--${naam}`) ? true : standaard);
};
const UIT = vlag('uit');
const DROOG = argv.includes('--droog');
const ALLES = argv.includes('--alles');

if (!UIT || UIT === true) {
  console.error('Geef --uit <map> mee. Dit script schrijft niet in data/.');
  process.exit(2);
}
mkdirSync(UIT, { recursive: true });

/* ------------------------------------------------- DE TELLER VAN DE ADAPTER */
const bagTeller = { verzoeken: 0, bytes: 0, ms: 0, pogingen_mislukt: 0, fouten: [] };
let bagEcht = null;

/** Even wachten. Een meetharnas hoort rustig te zijn tegen een open bron. */
const rust = (ms) => new Promise((r) => setTimeout(r, ms));

/* RUST TUSSEN DE VERZOEKEN. Gemeten: een hits-telling over Arnhem duurt bijna
   80 seconden en in een eerdere ronde brak de verbinding halverwege de reeks
   ('fetch failed'). Een meetharnas dat in één ruk door een nationale dienst
   heen loopt, is geen meting maar een belasting. 250 ms is willekeurig gekozen
   en staat daarom hier, waar hij te verstellen is. */
const RUST_MS = Number(process.env.RAPPORT_PROFIEL_RUST_MS || 250);

/**
 * Hangt een teller om de netwerklaag van `bag-aggregatie.mjs`.
 *
 * MET ÉÉN HERKANSING. De adapter heeft zijn eigen retry, maar die zit ACHTER
 * deze vervanger: zodra wij hem vervangen, is zijn herkansing weg. Zonder deze
 * poging liep de hele reeks stuk op één weggevallen verbinding, en dan is er
 * geen meting in plaats van een meting met een hapering. De haperingen worden
 * geteld en komen in het verslag.
 */
function telBagMee() {
  if (DROOG) {
    _zetBagHaal(async () => ({ ok: false, status: 0, fout: 'droge meting: geen netwerk' }));
    return;
  }
  bagEcht = async (url, opties = {}) => {
    for (let poging = 1; poging <= 2; poging += 1) {
      const start = Date.now();
      try {
        const r = await fetch(url, {
          method: opties.body ? 'POST' : 'GET',
          headers: opties.body
            ? { 'User-Agent': UA, 'Content-Type': 'text/xml; charset=UTF-8' }
            : { 'User-Agent': UA },
          body: opties.body,
        });
        const ct = r.headers.get('content-type') || '';
        const tekst = await r.text();
        bagTeller.verzoeken += 1;
        bagTeller.bytes += tekst.length;
        bagTeller.ms += Date.now() - start;
        let json = null;
        if (/json/.test(ct)) { try { json = JSON.parse(tekst); } catch { json = null; } }
        await rust(RUST_MS);
        return { ok: r.ok, status: r.status, ct, body: json !== null ? json : tekst };
      } catch (e) {
        bagTeller.pogingen_mislukt += 1;
        bagTeller.fouten.push({ poging, waarom: String(e.message), na_ms: Date.now() - start });
        if (poging === 2) return { ok: false, status: 0, fout: String(e.message) };
        await rust(2000);
      }
    }
    return { ok: false, status: 0, fout: 'onbereikbaar' };
  };
  _zetBagHaal(bagEcht);
}

function momentopname() {
  const m = process.memoryUsage();
  return { heap_mb: Math.round((m.heapUsed / 1048576) * 10) / 10, rss_mb: Math.round((m.rss / 1048576) * 10) / 10 };
}

/* ------------------------------------------------------------- DE GRENZEN */
async function grenzen(teller) {
  const pad = vlag('grenzen');
  if (pad && pad !== true) {
    const j = JSON.parse(readFileSync(pad, 'utf8'));
    return { bron: `lokaal bestand ${pad}`, verzoeken: 0, bytes: statSync(pad).size, features: j.features };
  }
  if (DROOG) return { bron: 'geen', verzoeken: 0, bytes: 0, features: [] };
  const url = `${CBS_ITEMS}/gemeente_gegeneraliseerd/items?jaarcode=2026&limit=400&f=json&crs=${encodeURIComponent(RD)}`;
  const start = Date.now();
  const r = await fetch(url, { headers: { 'User-Agent': UA } });
  const tekst = await r.text();
  teller.verzoeken += 1;
  teller.bytes += tekst.length;
  teller.ms += Date.now() - start;
  return { bron: url, verzoeken: 1, bytes: tekst.length, features: JSON.parse(tekst).features };
}

/** De grens van één wijk of buurt, op een punt. Eén aanroep per gebied. */
async function grensOpPunt({ rubriek, x, y, teller }) {
  if (DROOG) return null;
  const url = `${CBS_ITEMS}/${rubriek}_gegeneraliseerd/items?jaarcode=2025&limit=5&f=json`
    + `&crs=${encodeURIComponent(RD)}&bbox=${x - 1},${y - 1},${x + 1},${y + 1}&bbox-crs=${encodeURIComponent(RD)}`;
  const start = Date.now();
  const r = await fetch(url, { headers: { 'User-Agent': UA } });
  const tekst = await r.text();
  teller.verzoeken += 1;
  teller.bytes += tekst.length;
  teller.ms += Date.now() - start;
  if (!r.ok) return null;
  const f = JSON.parse(tekst).features?.[0];
  return f || null;
}

/* ---------------------------------------------------- DE OPPERVLAKTE IN km²
   GELEEND, NIET NAGEBOUWD. Hier stonden een ronde lang een eigen
   schoenveterformule (`ringOpp`) en een eigen gatenaftrek (`vlakOpp`), terwijl
   `vlakOppervlakte()` uit bag-aggregatie.mjs — die bovenaan dit bestand wordt
   geïmporteerd — exact hetzelfde doet: dezelfde formule, dezelfde aftrek, en al
   getoetst in scripts/rapport/test/adapters-gebied.test.mjs. GEMETEN op de 342
   gemeentegeometrieën van jaarcode 2026 in RD: beide wegen gaven voor alle 342
   features hetzelfde getal, grootste verschil 0 m² (Arnhem 101,6 km²). Twee
   kopieën van één formule blijven niet gelijk, dus er blijft er één over.

   HET ENIGE VERSCHIL DAT OVERBLIJFT: `vlakOppervlakte()` geeft `null` terug bij
   een geometrie die geen vlak is, en een meetverslag rekent met getallen. Die
   ene omzetting staat daarom hier, en is geen tweede implementatie. */
const vlakOpp = (geo) => vlakOppervlakte(geo) || 0;

/* ============================================================== DE METING */
const verslag = {
  gedraaid: new Date().toISOString(),
  droog: DROOG,
  gevallen: [],
  vergelijking: null,
  teller: null,
  geheugen: { start: momentopname() },
};

function meld(regel) {
  process.stdout.write(`${regel}\n`);
}

async function meetGemeente({ feature, diep, bulkZon, teller, tegels }) {
  const p = feature.properties;
  const s = naarStatcode(p.statcode, { soort: 'gemeente' });
  const ent = maakGebied({
    soort: 'gemeente', identificatie: s.statcode, naam: p.statnaam, jaargang: p.jaarcode,
  });
  const km2 = Math.round((vlakOpp(feature.geometry) / 1e6) * 10) / 10;

  const t0 = Date.now();
  const voor = bagTeller.verzoeken;
  const agg = await gebiedsaggregatie({
    gebied: { soort: 'gemeente', naam: p.statnaam, code: s.statcode },
    polygoon: feature.geometry,
    max_panden: diep ? 500000 : 0,
  });
  const verzoekenTelling = bagTeller.verzoeken - voor;
  const msTelling = Date.now() - t0;

  const metingen = {};
  let panden = null;
  if (agg.status === 'GEMETEN' && agg.waarde) {
    panden = agg.waarde.panden_totaal ?? null;
    metingen.panden_totaal = {
      waarde: panden, route: diep ? 'bag_wfs_panden' : 'bag_wfs_telling',
      methode: 'fes:Intersects op bag:pand, geteld met resultType=hits',
      peildatum: agg.waarde.peildatum,
    };
    metingen.bouwjaar = {
      klassen: (agg.waarde.bouwjaar?.klassen || []).map((k) => ({ sleutel: k.sleutel, label: k.label, panden: k.panden })),
      na_peiljaar: agg.waarde.bouwjaar?.na_peiljaar,
      onbekend: agg.waarde.bouwjaar?.onbekend,
      peiljaar: agg.waarde.peiljaar,
      route: diep ? 'bag_wfs_panden' : 'bag_wfs_telling',
      methode: agg.waarde.bouwjaar?.methode === 'UIT_FEATURES'
        ? 'pand voor pand geteld uit de opgehaalde panden'
        : 'één telling per klasse bij de bron',
    };
    if (agg.waarde.grondvlak?.som_m2 != null) {
      metingen.grondvlak = {
        som_m2: agg.waarde.grondvlak.som_m2,
        panden_gemeten: agg.waarde.grondvlak.panden_gemeten,
        route: 'bag_wfs_panden',
        methode: agg.waarde.grondvlak.methode,
      };
    } else {
      metingen.grondvlak = { som_m2: null, waarom: agg.waarde.grondvlak?.waarom };
    }
  }

  /* De dakmeting, alleen uit tegels die de aanroeper heeft meegegeven. */
  let dakuitkomst = null;
  if (tegels.length) {
    dakuitkomst = dakUitTegels(tegels, { polygoon: feature.geometry, drempel_m2: 250 });
    if (dakuitkomst.ok && dakuitkomst.panden_met_dakmeting > 0) {
      metingen.dak = {
        plat_m2: dakuitkomst.plat_m2, schuin_m2: dakuitkomst.schuin_m2,
        panden_met_dakmeting: dakuitkomst.panden_met_dakmeting,
        dakvlakken: dakuitkomst.dakvlakken, route: 'drie_d_bag_tegels',
        methode: dakuitkomst.methode,
      };
    }
  }

  if (bulkZon) {
    const z = zonUitBulk(bulkZon, s.statcode);
    metingen.zon = z.ok
      ? { totaal_kwp: z.totaal_kwp, veld_kwp: z.veld_kwp, installaties: z.installaties, periode: z.periode }
      : { waarom: z.waarom };
  }

  const uit = maakGebiedsprofiel({ gebied: ent.gebied, metingen, zon: { drempel_m2: 250, panden_boven_drempel: dakuitkomst?.panden_boven_drempel ?? null } });
  return {
    soort: 'gemeente', naam: p.statnaam, code: s.statcode, km2, panden,
    diep, verzoeken: verzoekenTelling, ms: msTelling,
    profiel: uit.ok ? uit.profiel : null,
    waarom: uit.ok ? null : uit.waarom,
    agg_status: agg.status,
    agg_waarom: agg.waarom || null,
    dak: dakuitkomst,
  };
}

async function hoofd() {
  telBagMee();
  const teller = nieuweTeller();
  if (DROOG) _zetBouwHaal(async () => ({ ok: false, status: 0, fout: 'droge meting: geen netwerk' }));

  /* ---- 1 · de grenzen, één aanroep voor alle gemeenten ---- */
  const g = await grenzen(teller);
  meld(`GRENZEN      ${g.features.length} gemeenten, ${g.bytes} B, ${g.verzoeken} verzoek(en) — ${g.bron}`);

  /* ---- 2 · de zonbulk, één aanroep voor alle regio's ---- */
  let bulkZon = null;
  if (!DROOG) {
    const z = await haalZonbulk({ periode: '2025JJ00', teller });
    if (z.ok) {
      const gemeenten = new Set(z.rijen.filter((r) => String(r.RegioS).startsWith('GM')).map((r) => r.RegioS));
      bulkZon = z;
      meld(`ZONBULK      ${z.rijen.length} rijen, ${gemeenten.size} gemeenten, ${z.bytes} B, 1 verzoek`);
    } else {
      meld(`ZONBULK      NIET GEMETEN — ${z.waarom}`);
    }
  }

  /* ---- 3 · de tegels, uit wat de aanroeper heeft klaargezet ---- */
  const tegelpaden = String(vlag('tegels', '') || '').split(',').filter(Boolean);
  const tegels = tegelpaden.map((pad) => ({ naam: pad.split('/').pop(), json: JSON.parse(readFileSync(pad, 'utf8')) }));
  meld(tegels.length
    ? `TEGELS       ${tegels.length} 3DBAG-tegel(s) uit ${tegelpaden.join(', ')}`
    : 'TEGELS       geen meegegeven; de dakmeting blijft leeg MET de reden');

  /* ---- 4 · de gemeenten: klein, middelgroot, groot ---- */
  const metOpp = g.features
    .map((f) => ({ f, km2: vlakOpp(f.geometry) / 1e6 }))
    .sort((a, b) => a.km2 - b.km2);
  const keuze = metOpp.length
    ? [
      { f: metOpp[0].f, rol: 'kleine gemeente', diep: ALLES },
      { f: metOpp[Math.floor(metOpp.length / 2)].f, rol: 'middelgrote gemeente', diep: false },
      { f: g.features.find((x) => x.properties.statcode === 'GM0202') || metOpp.at(-1).f, rol: 'grote gemeente', diep: false },
    ]
    : [];

  /* DE GEMEENTE WAARIN DE MEEGEGEVEN TEGELS LIGGEN. Zonder dit geval blijft de
     dakroute een belofte: de drie gemeenten hierboven worden op oppervlakte
     gekozen en de tegels liggen daar niet. Welke gemeente het is, komt uit de
     tegels zelf — het middelpunt van hun eerste pand — en niet uit een lijst
     hier. */
  for (const t of tegels) {
    const eerste = Object.entries(t.json.CityObjects || {}).find(([, o]) => o?.type === 'Building');
    if (!eerste) continue;
    const mp = middelpuntVanBuilding(eerste[1], t.json);
    if (!mp) continue;
    const f = g.features.find((x) => puntInVlak(mp.x, mp.y, x.geometry));
    if (!f) continue;
    if (keuze.some((k) => k.f.properties.statcode === f.properties.statcode)) continue;
    keuze.push({ f, rol: 'gemeente met tegeldekking', diep: false });
    break;
  }

  for (const k of keuze) {
    const uit = await meetGemeente({ feature: k.f, diep: k.diep, bulkZon, teller, tegels });
    uit.rol = k.rol;
    verslag.gevallen.push(uit);
    meld(
      `${k.rol.padEnd(22)} ${uit.naam} (${uit.code}) ${String(uit.km2).padStart(6)} km² — `
      + `${uit.panden === null ? 'GEEN TELLING' : `${uit.panden} panden`}, ${uit.verzoeken} verzoek(en), ${uit.ms} ms, `
      + `velden ${uit.profiel?.dekking.velden_gevuld ?? 0}/${(uit.profiel?.dekking.velden_gevuld ?? 0) + (uit.profiel?.dekking.velden_vervallen ?? 0)}`
    );
  }

  /* ---- 5 · woonplaats en postcodegebied: de twee die CBS niet heeft ---- */
  for (const [rol, opties] of [
    ['woonplaats', { woonplaats: 'Arnhem' }],
    ['postcodegebied', { postcode: '6821' }],
  ]) {
    const voor = teller.verzoeken;
    const t0 = Date.now();
    const uit = await telVerblijfsobjecten({ ...opties, teller });
    verslag.gevallen.push({
      soort: rol, naam: opties.woonplaats || opties.postcode, verzoeken: teller.verzoeken - voor,
      ms: Date.now() - t0, status: uit.status, verblijfsobjecten: uit.waarde, methode: uit.methode,
      waarom: uit.waarom || null,
      let_op:
        'dit is een telling van VERBLIJFSOBJECTEN en geen pandtelling. CBS Gebiedsindelingen heeft '
        + 'voor deze gebiedssoort geen collectie (gemeten: 63 collecties, geen woonplaats en geen '
        + 'postcodegebied), dus er is geen grens om panden binnen te tellen.',
    });
    meld(`${rol.padEnd(22)} ${opties.woonplaats || opties.postcode} — ${uit.status} ${uit.waarde ?? ''} verblijfsobjecten, ${teller.verzoeken - voor} verzoek(en), ${Date.now() - t0} ms`);
  }

  /* ---- 6 · wijk en buurt, op een punt in Arnhem ---- */
  for (const rubriek of ['wijk', 'buurt']) {
    const voor = teller.verzoeken + bagTeller.verzoeken;
    const t0 = Date.now();
    const f = await grensOpPunt({ rubriek, x: 190400, y: 442400, teller });
    if (!f) {
      verslag.gevallen.push({ soort: rubriek, status: 'NIET GEMETEN', waarom: 'de grens op dit punt kwam niet terug' });
      meld(`${rubriek.padEnd(22)} NIET GEMETEN`);
      continue;
    }
    const code = f.properties.statcode;
    const agg = await gebiedsaggregatie({
      gebied: { soort: rubriek, naam: f.properties.statnaam, code },
      polygoon: f.geometry,
      max_panden: rubriek === 'buurt' ? 3000 : 0,
    });
    const ent = maakGebied({ soort: rubriek, identificatie: code, naam: f.properties.statnaam, jaargang: f.properties.jaarcode });
    const metingen = {};
    if (agg.status === 'GEMETEN') {
      metingen.panden_totaal = { waarde: agg.waarde.panden_totaal, route: 'bag_wfs_telling', methode: 'fes:Intersects op bag:pand', peildatum: agg.waarde.peildatum };
      metingen.bouwjaar = {
        klassen: (agg.waarde.bouwjaar?.klassen || []).map((k) => ({ sleutel: k.sleutel, label: k.label, panden: k.panden })),
        na_peiljaar: agg.waarde.bouwjaar?.na_peiljaar, onbekend: agg.waarde.bouwjaar?.onbekend,
        peiljaar: agg.waarde.peiljaar, route: 'bag_wfs_telling', methode: 'telling per klasse',
      };
      if (agg.waarde.grondvlak?.som_m2 != null) {
        metingen.grondvlak = { som_m2: agg.waarde.grondvlak.som_m2, panden_gemeten: agg.waarde.grondvlak.panden_gemeten, route: 'bag_wfs_panden', methode: agg.waarde.grondvlak.methode };
      }
      if (bulkZon) {
        const z = zonUitBulk(bulkZon, code);
        metingen.zon = z.ok ? { totaal_kwp: z.totaal_kwp, veld_kwp: z.veld_kwp, installaties: z.installaties, periode: z.periode } : { waarom: z.waarom };
      }
    }
    const uit = maakGebiedsprofiel({ gebied: ent.gebied, metingen });
    verslag.gevallen.push({
      soort: rubriek, naam: f.properties.statnaam, code, panden: agg.waarde?.panden_totaal ?? null,
      verzoeken: (teller.verzoeken + bagTeller.verzoeken) - voor, ms: Date.now() - t0,
      profiel: uit.ok ? uit.profiel : null, agg_status: agg.status, agg_waarom: agg.waarom || null,
    });
    meld(
      `${rubriek.padEnd(22)} ${f.properties.statnaam} (${code}) — `
      + `${agg.waarde?.panden_totaal ?? 'GEEN TELLING'} panden, `
      + `${(teller.verzoeken + bagTeller.verzoeken) - voor} verzoek(en), ${Date.now() - t0} ms, `
      + `velden ${uit.profiel?.dekking.velden_gevuld ?? 0}`
    );
  }

  /* ---- 6b · de geneste dubbeltelling: een buurt binnen zijn eigen wijk ----
     Dit geval kost GEEN verzoek: het gebruikt de twee profielen die hierboven
     zijn gemeten. Het is de scherpste dubbeltellingsproef die er is, want de
     twee gebieden heten hetzelfde en de buurt ligt in de wijk. */
  const wijkGeval = verslag.gevallen.find((x) => x.soort === 'wijk' && x.profiel);
  const buurtGeval = verslag.gevallen.find((x) => x.soort === 'buurt' && x.profiel);
  if (wijkGeval && buurtGeval) {
    const som = voegProfielenSamen([wijkGeval.profiel, buurtGeval.profiel], {
      gebied: { soort: 'gemeente', identificatie: 'GM0202', naam: 'wijk plus buurt' },
    });
    const zouZijn = (wijkGeval.panden || 0) + (buurtGeval.panden || 0);
    verslag.gevallen.push({
      soort: 'geneste gebieden', naam: `${wijkGeval.code} + ${buurtGeval.code}`, verzoeken: 0,
      som_toegestaan: som.ok,
      waarom: som.waarom || null,
      dubbelgeteld_zonder_toets: buurtGeval.panden,
      som_zou_zijn: zouZijn,
      werkelijk_in_de_wijk: wijkGeval.panden,
    });
    meld(
      `${'geneste gebieden'.padEnd(22)} ${wijkGeval.code} + ${buurtGeval.code} — som `
      + `${som.ok ? 'TOEGESTAAN (FOUT!)' : 'GEWEIGERD'}: zonder toets zou er ${zouZijn} panden staan `
      + `waar het ${wijkGeval.panden} zijn`
    );
  }

  /* ---- 7 · bedrijventerrein: uit het eigen register, zonder geometrie ---- */
  const bt = JSON.parse(readFileSync('data/bewijs/bedrijventerreinen.json', 'utf8'));
  const terreinen = bt.per_gemeente['0202'] || [];
  const eerste = terreinen[0] || null;
  if (eerste) {
    const ent = uitIbisTerrein(eerste, { gemeentecode: '0202' });
    const uit = maakGebiedsprofiel({
      gebied: ent.gebied,
      metingen: {
        terreinen: {
          aantal: 1, ha_bruto: eerste.ha_bruto, ha_netto: eerste.ha_netto,
          ha_uitgeefbaar: eerste.ha_uitgeefbaar, peiljaren: { [eerste.jaar]: 1 },
        },
      },
    });
    verslag.gevallen.push({
      soort: 'bedrijventerrein', naam: eerste.naam, code: String(eerste.rin), verzoeken: 0, ms: 0,
      profiel: uit.ok ? uit.profiel : null,
      let_op:
        'het IBIS-register draagt GEEN geometrie (gemeten velden: rin, naam, jaar, ha_bruto, '
        + 'ha_netto, ha_uitgeefbaar, type). Een pandtelling binnen dit terrein is dus niet te maken; '
        + 'wat er wel is, is oppervlakte in hectares met de terreinen als noemer.',
    });
    meld(`${'bedrijventerrein'.padEnd(22)} ${eerste.naam} (RIN ${eerste.rin}) — 0 verzoeken, velden ${uit.profiel?.dekking.velden_gevuld ?? 0}, GEEN pandtelling mogelijk`);
  }

  /* ---- 8 · het netgebied: de som die moet weigeren ---- */
  const nb = JSON.parse(readFileSync('data/bewijs/netbeheerders.json', 'utf8'));
  const gemeentenJson = JSON.parse(readFileSync('data/geo/gemeenten.json', 'utf8'));
  const provincieVan = provincieUitRegister(gemeentenJson);
  const profielenVoorNet = verslag.gevallen
    .filter((x) => x.soort === 'gemeente' && x.profiel)
    .map((x) => x.profiel);
  const eenVerdeelde = Object.entries(nb.per_gemeente).find(([, r]) => r.zekerheid === 'VERDEELD');
  if (profielenVoorNet.length && eenVerdeelde) {
    const [code, rij] = eenVerdeelde;
    const kunstmatig = maakGebiedsprofiel({
      gebied: maakGebied({
        soort: 'gemeente', identificatie: `GM${code}`, naam: `gemeente ${code}`, jaargang: 2026,
        ouder: provincieVan(code) ? { soort: 'provincie', identificatie: provincieVan(code).identificatie } : null,
      }).gebied,
      metingen: { panden_totaal: { waarde: 1, route: 'bag_wfs_telling', methode: 'plaatshouder voor de overlaptoets' } },
    }).profiel;
    const som = voegProfielenSamen([...profielenVoorNet, kunstmatig], {
      gebied: { soort: 'provincie', identificatie: 'PV25', naam: `netgebied ${rij.netbeheerder}` },
      aandeelVan: (gg) => {
        const kaal = String(gg.identificatie).replace(/^GM/, '');
        return nb.per_gemeente[kaal]?.aandeel_grootste ?? 100;
      },
    });
    verslag.gevallen.push({
      soort: 'netgebied', naam: `netgebied ${rij.netbeheerder}`, verzoeken: 0,
      som_toegestaan: som.ok, waarom: som.waarom || null,
      gedeelde_gemeenten: { eenduidig: nb.gemeenten_eenduidig, overwegend: nb.gemeenten_overwegend, verdeeld: nb.gemeenten_verdeeld },
    });
    meld(`${'netgebied'.padEnd(22)} ${rij.netbeheerder} — som ${som.ok ? 'TOEGESTAAN' : 'GEWEIGERD'}: ${String(som.waarom || '').slice(0, 90)}`);
  }

  /* ---- 9 · opslag en reproduceerbaarheid ---- */
  const profielmap = join(UIT, 'gebiedsprofielen');
  let opslagBytes = 0;
  let bewaardeProfielen = 0;
  let herhaaldGelijk = 0;
  for (const geval of verslag.gevallen) {
    if (!geval.profiel) continue;
    const een = bewaar(geval.profiel, { wortel: profielmap, nu: '2026-11-30T00:00:00.000Z' });
    if (!een.ok) { geval.opslag = { ok: false, waarom: een.waarom }; continue; }
    const twee = bewaar(geval.profiel, { wortel: profielmap, nu: '2026-11-30T00:00:00.000Z' });
    if (twee.ongewijzigd) herhaaldGelijk += 1;
    opslagBytes += statSync(een.pad).size;
    bewaardeProfielen += 1;
    geval.opslag = { pad: een.pad, bytes: statSync(een.pad).size, dataversie: een.dataversie, tweede_keer_ongewijzigd: twee.ongewijzigd };
    /* De drie projecties moeten alle drie werken op hetzelfde profiel. */
    geval.projecties = {
      rapportage: voorRapportage(geval.profiel).status,
      seo_velden: voorSeo(geval.profiel).velden.length,
      authority_gaten: voorAuthority(geval.profiel).niet_gemeten.length,
    };
  }
  const index = bewaarIndex({ wortel: profielmap });

  /* ---- 10 · de vergelijking oud tegen nieuw ---- */
  const grootste = verslag.gevallen.find((x) => x.rol === 'grote gemeente');
  if (grootste && grootste.panden) {
    const oud = {
      wat: 'de huidige weg: per rapportage tellen, budget 2.000 panden',
      verzoeken_per_rapportage: grootste.verzoeken,
      ms_per_rapportage: grootste.ms,
      dakoppervlak: 'ONTBREEKT',
      grondvlak: grootste.profiel?.velden.grondvlak_som_m2.vervallen === false ? 'AANWEZIG' : 'ONTBREEKT',
    };
    const raming = kostenraming('bag_wfs_panden', grootste.panden);
    const nieuw = {
      wat: 'de nieuwe weg: één keer bouwen, daarna uit het profiel lezen',
      verzoeken_per_rapportage: 0,
      verzoeken_bij_de_bouw: grootste.verzoeken,
      ms_per_rapportage: 0,
      dakoppervlak: grootste.profiel?.velden.dakoppervlak_som_m2.vervallen === false ? 'AANWEZIG' : 'ONTBREEKT (geen tegels meegegeven)',
      opslag_bytes: grootste.opslag?.bytes ?? null,
    };
    verslag.vergelijking = {
      gebied: `${grootste.naam} (${grootste.code})`,
      panden: grootste.panden,
      oud,
      nieuw,
      volledige_pandroute_geraamd: raming,
      tegelroute_geraamd: kostenraming('drie_d_bag_tegels', grootste.panden),
      toelichting:
        'De oude weg kost zijn verzoeken BIJ ELKE RAPPORTAGE en levert nooit een dakoppervlak. De '
        + 'nieuwe weg kost dezelfde verzoeken één keer per gebied en daarna nul, en kan het '
        + 'dakoppervlak dragen zodra er tegels zijn.',
    };
  }

  verslag.teller = {
    bouwlaag: teller,
    bag_adapter: { ...bagTeller, hoe: 'geteld via de testhaak van bag-aggregatie.mjs, met doorgeefluik naar het echte netwerk' },
    totaal_verzoeken: teller.verzoeken + bagTeller.verzoeken + (verslag.gevallen.length ? 0 : 0),
  };
  verslag.opslag = { profielen: bewaardeProfielen, bytes: opslagBytes, index: index.ok ? index.pad : null, index_waarom: index.waarom || null };
  verslag.reproduceerbaar = { profielen: bewaardeProfielen, tweede_keer_ongewijzigd: herhaaldGelijk };
  verslag.geheugen.eind = momentopname();

  const pad = join(UIT, 'meetverslag.json');
  writeFileSync(pad, `${JSON.stringify(verslag, null, 1)}\n`, 'utf8');

  meld('');
  meld(`VERZOEKEN    bouwlaag ${teller.verzoeken}, bag-adapter ${bagTeller.verzoeken}, samen ${teller.verzoeken + bagTeller.verzoeken}`);
  meld(`BYTES        bouwlaag ${teller.bytes}, bag-adapter ${bagTeller.bytes}`);
  meld(`OPSLAG       ${bewaardeProfielen} profielen, ${opslagBytes} B${index.ok ? `, index ${index.pad}` : ''}`);
  meld(`REPRODUCEER  ${herhaaldGelijk}/${bewaardeProfielen} profielen gaven bij de tweede schrijfpoging dezelfde dataversie`);
  meld(`GEHEUGEN     heap ${verslag.geheugen.start.heap_mb} → ${verslag.geheugen.eind.heap_mb} MB, rss ${verslag.geheugen.eind.rss_mb} MB`);
  meld(`VERSLAG      ${pad}`);
  _zetBagHaal(null);
  _zetBouwHaal(null);
}

hoofd().catch((e) => {
  console.error(`de meting liep vast: ${e.stack || e.message}`);
  process.exit(1);
});

export { vlakOpp, ROUTES, geometrieXml };
