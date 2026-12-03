/* ============================================================================
   SCHEDULER — DE CYCLUS DIE WERKELIJK TAKEN START
   ----------------------------------------------------------------------------
   Ronde 2 leverde een graaf, een actualiteitslaag en een invalidatieplan. Het
   verwijt was precies: een dependency graph is geen werkende automatisering.
   Dit bestand is het ontbrekende stuk — en het is met opzet KLEIN, want bijna
   alles wat een scheduler nodig heeft, stond er al.

   WAT ER IS AANGESLOTEN IN PLAATS VAN NAGEBOUWD

     api/rapport/wachtrij.js          de uitvoerder: gelijktijdigheidsgrens,
                                      rijlengte met afwijzing, herkansing met
                                      oplopende wachttijd, tijdslimiet per taak,
                                      uitzonderingenwachtrij, statistiek
     api/rapport/integratiestaat.js   laad()/bewaar(): de staat per bron,
                                      atomair weggeschreven (tmp + rename)
     scripts/rapport/actualisatie.mjs inhoudshash, isGewijzigd, de omgekeerde
                                      index met short-circuit, en de
                                      backoffladder met opgegeven-lijst
     scripts/sync/graaf.mjs           welke bron welke dataset, module en
                                      pagina raakt
     scripts/sync/invalidatie.mjs     invalidatieplan() en herbouwketen()
     scripts/rapport/engine.mjs       de berekening van een profiel
     scripts/sync/proefaanvraag.mjs   het netwerksurrogaat: nul verzoeken
     scripts/seo/pseo/kandidaten.mjs  de SEO-publicatiekandidaten met advies
     scripts/authority/maak-
       producten.mjs                  bouwUitgifte(): vier producten plus de
                                      poorten Q1–Q8
     scripts/rapport/gebiedsprofielen/
       opslag.mjs                     de profielindex en het atomair schrijven

   WAT DE BESTAANDE WACHTRIJ NIET KON, exact benoemd

     1. PERSISTENTIE. Hij zegt het zelf in zijn kop: "GEEN PERSISTENTE RIJ. Bij
        een herstart is de rij leeg." Voor een rapportage is dat verdedigbaar,
        voor een bronsynchronisatie niet — zie opslag.mjs.
     2. TEMPOGRENS. Hij begrenst GELIJKTIJDIGHEID, niet het aantal verzoeken per
        minuut naar een dienst van een derde. Zie tempo.mjs.
     3. IDEMPOTENCY. `bied()` kent geen taak-id en dus geen dubbele aanbieding.
        Zie opslag.mjs::isAlGedaan().
     4. EEN CONFIGUREERBARE BACKOFF. Zijn wachttijd is vast
        (`500 * 2 ** (poging - 1)`), zonder spreiding en zonder plafond in
        minuten. Dat is prima binnen één HTTP-verzoek en te kort tussen twee
        ophaalrondes. Daarvoor wordt de ladder uit `actualisatie.mjs` gebruikt —
        `wachttijdMs()`, `zetInWachtrij()`, `meldPogingMislukt()` — die wél
        configureerbaar is, een deterministische spreiding heeft en een
        opgegeven-lijst bijhoudt. Twee rijen, elk voor hun eigen tijdschaal:
        de ene binnen de cyclus, de andere tussen cycli.

   GEEN CRON, GEEN DAEMON, GEEN WATCHER. `draaiCyclus()` draait één cyclus en
   eindigt. Op deze machine staan tientallen werkbomen; een achtergrondproces
   dat uit zichzelf bronnen bevraagt, hoort niet te beginnen zonder besluit.
   Het inschrijven in een planner is dus een handeling van de hoofdsessie, en
   wat zij daarvoor nodig heeft, staat in `draaiboek()` — die laag bestond al.

   DE VIER STAPPEN NA DE PROFIELEN STAAN IN `lagen.mjs` en worden hier ÉÉN KEER
   per cyclus aangeroepen, na alle brontaken: de geografische herberekening, de
   SEO-publicatiekandidaten, de Authority-producten en de dashboardstatussen.
   §34 noemt ze met zoveel woorden; tot deze ronde kende de cyclus ze niet.
   Gemeten: het journaal van een volle cyclus droeg veertien soorten regels en
   geen enkele over een van die vier. Een mislukte laag maakt de cyclus ROOD —
   zie `verslag.oordeel` — en laat de aanwijzing van die laag op de vorige,
   volledige momentopname staan.

   TWEE GRENZEN DIE HIER HARDOP STAAN, zodat niemand de uitvoer ruimer leest
   dan zij is.

   1. DE SCHEDULER ACTUALISEERT DE SEO-KANDIDATENLIJST, NIET DE PAGINA'S.
      `invalidatieplan()` levert ook de herbouwketen van de paginageneratie —
      `bouw-routes.mjs`, `genereer.mjs`, `sitemap.mjs`. Die opdrachten worden
      hier GEMELD en NIET uitgevoerd. Reden: die scripts schrijven gecommitte
      HTML en datasets in de repositoriewortel, en in een werkboom waar
      meerdere sessies tegelijk werken is dat een beslissing van een mens. Dat
      is dezelfde grens die `invalidatie.mjs` in zijn kop stelt, en zij is hier
      niet opgerekt. Gevolg, en dat is de eerlijke lezing: na een bronwijziging
      zijn de PROFIELEN en de KANDIDATENLIJST bij, en staan de 431
      gegenereerde pagina's nog op de oude gegevens totdat iemand die keten
      draait.

   2. DE SCHEDULER SCHRIJFT GEEN GECOMMITTE DATASET. Een nieuwe bronversie komt
      in zijn eigen versieopslag onder de werkmap; `data/geo/…json` blijft staan
      zoals hij is. `cli.mjs gecommit-vergelijk` laat zien wat het verschil zou
      zijn. Of die kopie wordt vervangen, is een besluit.

   ÉÉN IMPORT GAAT TEGEN DE GEBRUIKELIJKE RICHTING IN: deze module onder
   `scripts/` importeert uit `api/`. Normaal loopt dat andersom
   (`api/rapport/integratiestaat.js` leest `scripts/rapport/integratiebeheer.mjs`).
   Het alternatief was de wachtrij kopiëren, en dat is precies wat §38 verbiedt.
   Technisch kan het omdat `api/package.json` `"type": "module"` draagt; dat is
   in deze sessie gemeten en de toets `hergebruik.test.mjs` houdt de naad vast.
   ========================================================================== */
import { Wachtrij } from '../../../api/rapport/wachtrij.js';
import { laad as laadStaat, bewaar as bewaarStaat } from '../../../api/rapport/integratiestaat.js';
import {
  nieuweWachtrij, zetInWachtrij, gereedVoorPoging, meldPogingGelukt,
  uitzonderingen, geraakteRapportages, wachttijdMs,
} from '../../rapport/actualisatie.mjs';
import { meldFout, meldGeslaagd, FOUTSOORT } from '../../rapport/integratiebeheer.mjs';
import { bouwGraaf } from '../graaf.mjs';
import { invalidatieplan } from '../invalidatie.mjs';
import { herkomstVan } from '../datasetherkomst.mjs';
import {
  opslag, journaliseer, REGEL, TAAKSTATUS, zetTaak, isAlGedaan, herstel,
  stageerVersie, bevestigVersie, actueleWaarde, actueleVersie, versies,
  zetDodeLetter, wisDodeLetter, schrijfAtomisch, dodeLetters,
} from './opslag.mjs';
import { vergelijk, samenvatting as vatSamen, AARD } from './detectie.mjs';
import { tempoper } from './tempo.mjs';
import { taakregister, foutsoortVan, OPHAALSOORT, taaksleutelVan } from './taken.mjs';
import { draaiLagen, bronnamenUitDataset } from './lagen.mjs';
import * as P from './profielen.mjs';
import { existsSync, readFileSync } from 'node:fs';

/* De grenzen van de uitvoerder. Dezelfde vorm als `wachtrij.js::GRENZEN`, met
   eigen omgevingsvariabelen — anders zou het verhogen van de rapportagegrens
   ongemerkt ook de synchronisatie opschroeven. */
export const GRENZEN = {
  gelijktijdig: Number(process.env.SYNC_GELIJKTIJDIG || 2),
  rijlengte: Number(process.env.SYNC_RIJLENGTE || 50),
  pogingen: Number(process.env.SYNC_POGINGEN || 2),
  tijdslimietMs: Number(process.env.SYNC_TIJDSLIMIET_MS || 60000),
};

/* De ladder tussen cycli. Basis vijf minuten, plafond zes uur, met spreiding —
   een bron die net 503 gaf, is vijf minuten later misschien terug en twee
   seconden later zeker niet. */
export const LADDER = {
  basis_ms: 5 * 60 * 1000,
  factor: 2,
  max_ms: 6 * 60 * 60 * 1000,
  max_pogingen: 5,
  spreiding: 0.2,
};

/* ===================================================== de ladder bewaren */

function laadLadder(o) {
  const w = nieuweWachtrij(LADDER);
  if (!existsSync(o.retrypad)) return w;
  let ruw;
  try { ruw = JSON.parse(readFileSync(o.retrypad, 'utf8')); } catch { return w; }
  for (const i of ruw.rij || []) {
    /* `bron()` in zetInWachtrij weigert een onbekende sleutel. Een bron die uit
       het register is gehaald, mag niet via een oud bestand terugkomen — zelfde
       regel als in `integratiestaat.js::laad()`. */
    try { w.rij.set(i.bron, i); } catch { /* onbekende bron: laten vallen */ }
  }
  for (const i of ruw.opgegeven || []) w.opgegeven.set(i.bron, i);
  return w;
}

function bewaarLadder(o, w) {
  schrijfAtomisch(o.retrypad, `${JSON.stringify({
    rij: [...w.rij.values()], opgegeven: [...w.opgegeven.values()],
  }, null, 2)}\n`);
}

/* ============================================================== grondleg */

/**
 * DE GRONDLEGGING. De gecommitte kopie van elke dataset wordt versie nul.
 *
 * Zonder deze stap is de eerste cyclus altijd een WIJZIGING — er is geen vorige
 * versie — en dan herberekent hij alles. Dat is één keer juist en daarna niet
 * meer: `isGewijzigd()` behandelt een onbekende vorige hash met opzet als
 * gewijzigd, en dat is de voorzichtige kant. Door de bestaande kopie als versie
 * nul te bevestigen, begint de scheduler op de werkelijkheid in plaats van op
 * een lege staat.
 *
 * Dit is géén synchronisatie: er wordt niets opgehaald. De integratiestaat
 * wordt wél bijgewerkt, en met de MEETDATUM VAN HET BESTAND en niet met de
 * klok van nu — precies zoals `actualiteit.mjs::staatUitSchijf()` dat doet. Een
 * `laatste_ok` van vandaag zetten op een kopie van 29 november zou betekenen
 * dat de scheduler zijn eigen grondlegging als een verse meting opschrijft, en
 * dan verloopt die bron een jaar te laat.
 */
export async function grondleg({ werkmap, register = taakregister(), log = () => {} } = {}) {
  const o = opslag({ werkmap });
  const staat = laadStaat(o.werkmap);
  const gelegd = [];
  let gewijzigdeStaat = false;
  for (const def of Object.values(register)) {
    const sleutel = taaksleutelVan(def);
    if (actueleVersie(o, sleutel)) continue;
    const op = await def.ophalen({ tempo: null });
    const val = def.valideren(op.waarde);
    if (!val.ok) {
      /* Een gecommitte kopie die zijn eigen validatie niet haalt, is een
         bevinding en geen grondlegging. Hij wordt NIET versie nul: dan zou een
         ongeldige dataset de referentie worden waartegen alles verder meet. */
      journaliseer(o, REGEL.VALIDATIE_FOUT, { bron: def.bron, taaksleutel: sleutel, fase: 'grondlegging', fouten: val.fouten });
      gelegd.push({ bron: def.bron, sleutel, ok: false, fouten: val.fouten });
      continue;
    }
    const taakId = `grondleg-${sleutel}`;
    const stage = stageerVersie(o, sleutel, taakId, op.waarde);
    const bev = bevestigVersie(o, sleutel, taakId, stage.hash);

    /* De meetdatum uit het bestand zelf, via de bestaande herkomstlezer. Geen
       meetdatum betekent: géén `laatste_ok`. Dan blijft de bron staan op
       "nooit gesynchroniseerd", en dat is eerlijker dan een verzonnen datum. */
    const h = herkomstVan(def.dataset);
    let meetdatum = null;
    if (h.oudste) {
      const t = Date.parse(`${h.oudste}T00:00:00Z`);
      if (Number.isFinite(t)) {
        try { meldGeslaagd(staat, def.bron, { dataversie: stage.hash, nu: t }); meetdatum = h.oudste; gewijzigdeStaat = true; } catch { /* vaste status */ }
      }
    }
    gelegd.push({ bron: def.bron, ok: bev.ok, hash: stage.hash, gemeten: val.gemeten, meetdatum });
    log(`grondlegging ${def.bron} → ${stage.hash}${meetdatum ? ` (meetdatum ${meetdatum})` : ' (geen meetdatum in het bestand)'}`);
  }
  if (gewijzigdeStaat) bewaarStaat(staat, o.werkmap);
  return { werkmap: o.werkmap, gelegd };
}

/* ============================================================== de cyclus */

/**
 * ÉÉN VOLLEDIGE CYCLUS. Begin, einde, en een verslag.
 *
 * @param {string}  werkmap    waar de staat staat
 * @param {object}  register   het taakregister (zie taken.mjs)
 * @param {boolean} echt       of er werkelijk naar buiten mag worden gehaald
 * @param {object}  haken      instrumentatie: `naOphalen`, `naStageren`. Zo is
 *                             een ONDERBROKEN synchronisatie te meten zonder
 *                             een proces van buiten te hoeven doden.
 */
export async function draaiCyclus({
  werkmap,
  register = null,
  echt = false,
  cyclusId = `c${Date.now()}`,
  grenzen = {},
  ladder = LADDER,
  tempo = null,
  graaf = null,
  nu = Date.now(),
  haken = {},
  herberekenProfielen = true,
  /* `true` draait alle vier de afgeleide lagen, `false` geen enkele, en een
     object per laag (`{ geografie: true, authority: false, … }`). Dat laatste
     is wat de storingstoetsen nodig hebben: één laag laten mislukken zonder de
     drie andere mee te sleuren. */
  afgeleideLagen = true,
  log = () => {},
} = {}) {
  const gestart = Date.now();
  const o = opslag({ werkmap });
  const reg = register || taakregister({ echtOphalen: echt });
  /* DE TEMPOGRENS HANGT AAN DE TAAK EN NIET AAN DE BRON. Twee taken van
     dezelfde bron die elk hun eigen register lezen, doen elk hun eigen
     verzoeken; één emmer voor beide zou de grens halveren zonder dat iemand
     dat heeft besloten. Bij de bestaande bronnen — waar sleutel en bron gelijk
     zijn — verandert er niets. */
  const tp = tempo || tempoper({
    standaard: { per_minuut: 30 },
    perBron: Object.fromEntries(Object.values(reg).map((d) => [taaksleutelVan(d), d.tempo || { per_minuut: 30 }])),
  });

  journaliseer(o, REGEL.CYCLUS_START, {
    cyclus: cyclusId, taken: Object.keys(reg), echt, werkmap: o.werkmap,
  });

  /* ---- 1 · herstel na een eventuele vorige, afgebroken cyclus ---- */
  const hersteld = herstel(o, { nu });
  if (hersteld.weesstages.length || hersteld.taken.length || hersteld.teruggevallen.length) {
    log(`herstel: ${hersteld.weesstages.length} weesstage(s), ${hersteld.taken.length} taak/taken, ${hersteld.teruggevallen.length} terugval(len)`);
  }

  /* ---- 2 · de staat en de ladder ---- */
  const staat = laadStaat(o.werkmap);
  const w = laadLadder(o);
  const g = graaf || bouwGraaf();

  /* ---- 3 · wie mag deze cyclus draaien? ---- */
  const gereed = new Set(gereedVoorPoging(w, nu).map((i) => i.bron));
  const wachtend = new Map([...w.rij.values()].map((i) => [i.bron, i]));
  const opgegeven = new Set([...w.opgegeven.keys()]);

  const aangeboden = [];
  const overgeslagen = [];
  const afgewezen = [];

  const ctx = { o, g, staat, tp, reg, haken, nu, herberekenProfielen, log, cyclusId };
  const rij = new Wachtrij((taak) => verwerkBron(ctx, taak), { ...GRENZEN, ...grenzen });

  const uitkomsten = [];
  const mislukkingen = [];
  /* DE LADDER IS PER BRON EN DE TAKEN ZIJN PER REGISTER, en dat loopt uiteen
     zodra één bron twee registers draagt. `zetInWachtrij()` roept `bron()` aan
     en weigert dus een taaksleutel die geen bronsleutel is — terecht: de ladder
     bewaakt de bereikbaarheid van een DIENST, niet van een bestand.

     Gevolg dat anders stil zou zijn: als `cbs_vestigingen` mislukt en
     `cbs_bedrijfstakken` slaagt, zou `meldPogingGelukt(w, 'cbs')` de
     wachtstand van de mislukte taak wissen en zou die taak de volgende cyclus
     direct opnieuw worden aangeboden — zonder wachttijd. Daarom wordt het
     slagen niet meteen gemeld maar GEBOEKT, en pas na alle taken gewist voor de
     bronnen waarvan in deze cyclus GEEN taak is mislukt. */
  const geslaagdeBronnen = new Set();
  const misluktteBronnen = new Set();
  let resterend = 0;
  let afgerond;
  const allesAf = new Promise((klaar) => { afgerond = klaar; });
  const afvinken = () => { resterend -= 1; if (resterend <= 0) afgerond(); };

  rij.on('klaar', ({ taak, uitkomst }) => {
    zetTaak(o, taak.taak_id, {
      status: TAAKSTATUS.GEREED, bron: taak.bron, taaksleutel: taak.sleutel, uitkomst: uitkomst.kort,
    });
    journaliseer(o, REGEL.TAAK_GEREED, {
      cyclus: cyclusId, taak_id: taak.taak_id, bron: taak.bron, taaksleutel: taak.sleutel, kort: uitkomst.kort,
    });
    geslaagdeBronnen.add(taak.bron);
    wisDodeLetter(o, taak.bron);
    uitkomsten.push(uitkomst);
    afvinken();
  });

  rij.on('herkansing', ({ taak, fout, overNaMs }) => {
    journaliseer(o, REGEL.TAAK_HERKANSING, {
      cyclus: cyclusId, taak_id: taak.taak_id, bron: taak.bron, poging: taak.poging,
      over_na_ms: overNaMs, waarom: String(fout?.message || fout),
    });
  });

  rij.on('mislukt', ({ taak, fout }) => {
    const soort = foutsoortVan(fout);
    misluktteBronnen.add(taak.bron);
    zetTaak(o, taak.taak_id, {
      status: TAAKSTATUS.MISLUKT, bron: taak.bron, taaksleutel: taak.sleutel, waarom: String(fout?.message || fout),
    });
    journaliseer(o, REGEL.TAAK_MISLUKT, {
      cyclus: cyclusId, taak_id: taak.taak_id, bron: taak.bron, taaksleutel: taak.sleutel, foutsoort: soort,
      waarom: String(fout?.message || fout),
    });
    /* DRIE DINGEN BIJ ÉÉN MISLUKKING, en ze doen elk iets anders:
       - de dode letter is de administratie voor een beheerder;
       - `meldFout()` zet de status van de bron in de integratiestaat;
       - `zetInWachtrij()` plant de VOLGENDE poging, met oplopende wachttijd. */
    zetDodeLetter(o, { bron: taak.bron, taak_id: taak.taak_id, waarom: String(fout?.message || fout), pogingen: taak.poging, soort });
    try { meldFout(staat, taak.bron, { waarom: String(fout?.message || fout), soort, nu: Date.now() }); } catch { /* onbekende bron */ }
    try {
      zetInWachtrij(w, { bron: taak.bron, waarom: String(fout?.message || fout), soort: FOUTSOORT[soort], nu: Date.now() });
    } catch (e) {
      journaliseer(o, REGEL.TAAK_MISLUKT, { cyclus: cyclusId, bron: taak.bron, waarom: `ladder weigerde: ${e.message}` });
    }
    mislukkingen.push({ bron: taak.bron, taaksleutel: taak.sleutel, waarom: String(fout?.message || fout), soort });
    afvinken();
  });

  for (const def of Object.values(reg)) {
    const sleutel = taaksleutelVan(def);
    const taakId = `${cyclusId}-${sleutel}`;
    if (isAlGedaan(o, taakId)) {
      journaliseer(o, REGEL.TAAK_DUBBEL, { cyclus: cyclusId, taak_id: taakId, bron: def.bron, taaksleutel: sleutel });
      overgeslagen.push({ bron: def.bron, taaksleutel: sleutel, waarom: `taak ${taakId} is in een eerdere run al afgerond (idempotency)` });
      continue;
    }
    if (opgegeven.has(def.bron)) {
      overgeslagen.push({
        bron: def.bron,
        taaksleutel: sleutel,
        waarom: `staat in de opgegeven-lijst: ${w.opgegeven.get(def.bron)?.opgegeven_waarom || 'onbekend'}`,
      });
      continue;
    }
    if (wachtend.has(def.bron) && !gereed.has(def.bron)) {
      const i = wachtend.get(def.bron);
      overgeslagen.push({
        bron: def.bron,
        taaksleutel: sleutel,
        waarom: `wacht in de backoffladder; poging ${i.poging} is pas over ${Math.max(0, i.volgende - nu)} ms aan de orde`,
      });
      continue;
    }

    zetTaak(o, taakId, { status: TAAKSTATUS.AANGEBODEN, bron: def.bron, taaksleutel: sleutel, cyclus: cyclusId });
    const b = rij.bied({ taak_id: taakId, bron: def.bron, sleutel, cyclus: cyclusId });
    if (!b.ok) {
      zetTaak(o, taakId, { status: TAAKSTATUS.AFGEWEZEN, bron: def.bron, taaksleutel: sleutel, waarom: b.reden });
      journaliseer(o, REGEL.TAAK_AFGEWEZEN, {
        cyclus: cyclusId, taak_id: taakId, bron: def.bron, taaksleutel: sleutel, reden: b.reden, retry_na: b.retryNa,
      });
      afgewezen.push({ bron: def.bron, taaksleutel: sleutel, reden: b.reden, retry_na: b.retryNa });
      continue;
    }
    journaliseer(o, REGEL.TAAK_AANGEBODEN, {
      cyclus: cyclusId, taak_id: taakId, bron: def.bron, taaksleutel: sleutel, positie: b.positie,
    });
    aangeboden.push({ bron: def.bron, taaksleutel: sleutel, taak_id: taakId });
    resterend += 1;
  }

  if (!resterend) afgerond();
  /* ====================================================================
     DE HARTSLAG. Zonder deze vier regels eindigt een CYCLUS MET EEN
     HERKANSING nooit, en het proces sterft met exit 13.

     GEMETEN OORZAAK, en hij zit niet in dit bestand. `api/rapport/wachtrij.js`
     r93-94 plant een herkansing met `setTimeout(...)` en roept daarop
     `klok.unref?.()`. In een serverproces is dat juist: de HTTP-server houdt
     de gebeurtenislus open, en een niet-geref'de timer voorkomt dat een
     openstaande herkansing het afsluiten van de server tegenhoudt. In een
     EENMALIG proces is er niets anders dat de lus openhoudt. Node ziet een
     lege lus, besluit af te sluiten, en meldt:

         Warning: Detected unsettled top-level await
         (exitcode 13)

     Gemeten in deze sessie: `cli.mjs acceptatie` stierf halverwege cyclus 3 —
     de cyclus met een bron die faalt — precies tijdens de 500 ms wachttijd
     vóór de tweede poging. Dezelfde cyclus in een losse aanroep MET een eigen
     `setTimeout` erbij liep wel af, en dat was het bewijs.

     WAAROM DE OPLOSSING HIER STAAT EN NIET IN DE WACHTRIJ. De `unref()` daar
     is geen fout; hij hoort bij een server. Wat ontbreekt is dat een eenmalige
     aanroeper zijn eigen lus openhoudt zolang hij op de rij wacht. Dat is de
     verantwoordelijkheid van de aanroeper, en dit is de aanroeper.

     WAAROM EEN INTERVAL EN GEEN TIMER. Een enkele `setTimeout` zou een
     maximum op de cyclusduur zetten; een interval houdt de lus open zolang
     hij loopt en wordt in de `finally` opgeruimd — ook als er iets gooit. De
     tik van een seconde doet niets en kost niets; hij bestaat alleen om de lus
     niet leeg te laten lopen.
     ==================================================================== */
  const hartslag = setInterval(() => {}, 1000);
  try {
    await allesAf;
  } finally {
    clearInterval(hartslag);
  }

  /* De ladder pas nu wissen, en alleen voor bronnen zonder mislukking. Zie de
     noot bij `geslaagdeBronnen`. */
  for (const b of geslaagdeBronnen) {
    if (misluktteBronnen.has(b)) continue;
    try { meldPogingGelukt(w, b); } catch { /* stond niet in de ladder */ }
  }

  /* ---- 3b · de vier afgeleide lagen die §34 na de profielen noemt ----
     NA ALLE BRONTAKEN en één keer, niet per bron. De reden staat in de kop van
     `lagen.mjs`: de kandidatenlijst en de Authority-producten zijn landelijke
     artefacten en het dashboard is één beeld over alles. */
  let lagen = null;
  if (afgeleideLagen) {
    const bronbinding = Object.values(reg).map((def) => ({
      sleutel: taaksleutelVan(def),
      bron: def.bron,
      dataset: def.dataset || null,
      /* De bronnaamvelden van de ACTUELE versie, zodat een kandidaat die een
         bron bij naam noemt ('Stichting Mijnaansluiting.nl — WFS …') aan deze
         taak gebonden kan worden. Zonder dit zouden alleen kandidaten die het
         datasetpad citeren te binden zijn, en dat zijn er gemeten twee. */
      namen: [...bronnamenUitDataset(actueleWaarde(o, taaksleutelVan(def)))],
    }));
    lagen = await draaiLagen(o, {
      cyclusId,
      staat,
      bronbinding,
      nu,
      lagen: typeof afgeleideLagen === 'object' ? afgeleideLagen : undefined,
      haken,
      log,
      cyclus: {
        cyclus: cyclusId,
        oordeel: mislukkingen.length ? 'FAIL' : 'PASS',
        duur_ms: Date.now() - gestart,
        aangeboden,
        mislukkingen,
        verzoeken_naar_buiten: uitkomsten.reduce((n, u) => n + (u.verzoeken || 0), 0),
        profielen_herberekend: uitkomsten.reduce((n, u) => n + (u.profielen?.herberekend || 0), 0),
      },
    });
  }

  /* ---- 4 · afsluiten: staat en ladder vastleggen ---- */
  bewaarStaat(staat, o.werkmap);
  bewaarLadder(o, w);

  const geeindigd = Date.now();
  const verslag = {
    cyclus: cyclusId,
    werkmap: o.werkmap,
    gestart: new Date(gestart).toISOString(),
    geeindigd: new Date(geeindigd).toISOString(),
    duur_ms: geeindigd - gestart,
    echt,
    herstel: hersteld,
    aangeboden,
    overgeslagen,
    afgewezen,
    uitkomsten,
    mislukkingen,
    /* De statistiek van de BESTAANDE wachtrij, onveranderd overgenomen. Dit is
       de rij die het werk heeft gedaan; zijn eigen tellers zijn de meting. */
    wachtrij: rij.toestand(),
    tempo: tp.toestand(),
    ladder: uitzonderingen(w, Date.now()),
    dode_letters: dodeLetters(o).length,
    verzoeken_naar_buiten: uitkomsten.reduce((n, u) => n + (u.verzoeken || 0), 0),
    profielen_herberekend: uitkomsten.reduce((n, u) => n + (u.profielen?.herberekend || 0), 0),
    profielen_overgeslagen: uitkomsten.reduce((n, u) => n + (u.profielen?.overgeslagen || 0), 0),
    profielfouten: uitkomsten.flatMap((u) => u.profielen?.fouten || []),
    /* De vier afgeleide lagen, met per laag de samenvatting en zonder de volle
       momentopname: de kandidatenvingerafdruk alleen is al 78 regels en een
       cyclusverslag is bedoeld om gelezen te worden. De volle momentopname
       staat in `afgeleiden/<laag>/versies/<hash>.json`. */
    lagen: lagen
      ? Object.fromEntries(Object.entries(lagen).map(([naam, l]) => [naam, {
        ok: l.ok,
        hash: l.hash,
        ongewijzigd: l.ongewijzigd,
        duur_ms: l.duur_ms,
        waarom: l.waarom || null,
        kort: kortoverLaag(naam, l),
      }]))
      : null,
    lagen_niet_gedraaid: lagen ? null : 'afgeleideLagen stond uit; de geografische herberekening, de '
      + 'SEO-kandidaten, de Authority-producten en de dashboardstatussen zijn NIET GEDRAAID',
  };
  const laagfouten = lagen ? Object.values(lagen).filter((l) => l && l.ok === false) : [];
  verslag.laagfouten = laagfouten.map((l) => ({ laag: l.laag, waarom: l.waarom }));
  /* EEN MISLUKTE AFGELEIDE LAAG MAAKT DE CYCLUS ROOD. Zou hij dat niet doen,
     dan zou een cyclus waarin de Authority-poort rood stond PASS heten en
     niemand zou merken dat de producten een cyclus achterlopen. De bronversies
     zijn dan wél bevestigd — dat is juist, want die zijn volledig; alleen de
     afgeleide momentopname is niet aangewezen. */
  verslag.oordeel = mislukkingen.length === 0 && verslag.profielfouten.length === 0 && laagfouten.length === 0
    ? 'PASS' : 'FAIL';
  journaliseer(o, REGEL.CYCLUS_EINDE, {
    cyclus: cyclusId,
    duur_ms: verslag.duur_ms,
    oordeel: verslag.oordeel,
    aangeboden: aangeboden.length,
    mislukt: mislukkingen.length,
    verzoeken: verslag.verzoeken_naar_buiten,
    profielen_herberekend: verslag.profielen_herberekend,
    lagen_mislukt: laagfouten.map((l) => l.laag),
  });
  return verslag;
}

/** Eén regel per afgeleide laag, met het getal dat die laag draagt. */
function kortoverLaag(naam, l) {
  if (!l?.ok) return `MISLUKT — ${l?.waarom || 'onbekend'}`;
  const m = l.momentopname;
  const staart = l.ongewijzigd ? ' (ongewijzigd)' : '';
  if (naam === 'geografie') {
    return `${m.gedekt}/${m.gemeenten_in_register} gemeenten met gebiedsprofiel, `
      + `${m.weesprofielen.length} weesprofiel(en), ${m.naamafwijkingen.length} naamafwijking(en)${staart}`;
  }
  if (naam === 'seo') {
    return `${m.kandidaten} publicatiekandidaten, ${m.indexeerbaar} indexeerbaar, niet gepubliceerd${staart}`;
  }
  if (naam === 'authority') {
    return `${m.producten.length} producten in ${m.bestanden} bestanden, poort ${m.poort}, `
      + `${m.producten.reduce((n, p) => n + p.onderdelen, 0)} onderdelen${staart}`;
  }
  if (naam === 'dashboard') {
    return `${m.bronnen.totaal} bronnen, ${m.bronnen.aandacht.length} vragen aandacht, `
      + `${m.synchronisatie.dode_letters.length} dode letter(s)${staart}`;
  }
  return `bijgewerkt${staart}`;
}

/* ====================================================== de werker per bron */

/**
 * De volle gang voor ÉÉN bron. Dit is de functie die de Wachtrij aanroept.
 *
 * Een fout die hier wordt gegooid, is de taal waarin de bestaande wachtrij
 * praat: hij vangt hem, herkanst zo nodig en zet hem anders in zijn
 * uitzonderingenlijst. Daarom worden fouten hier NIET ingeslikt.
 */
async function verwerkBron(ctx, taak) {
  const { o, g, staat, tp, reg, haken, nu, herberekenProfielen, cyclusId } = ctx;
  /* OP TAAKSLEUTEL OPZOEKEN EN NIET OP BRON, met een terugval op de bron voor
     een register dat met de hand is gebouwd. `taak.sleutel` komt uit `bied()`;
     zonder deze terugval zou elk bestaand register — en elke bestaande toets —
     hier op `undefined` stuklopen. */
  const sleutel = taak.sleutel || taak.bron;
  const def = reg[sleutel] || reg[taak.bron];
  if (!def) throw new Error(`${sleutel} staat niet in het taakregister`);

  zetTaak(o, taak.taak_id, {
    status: TAAKSTATUS.UITVOEREND, bron: taak.bron, taaksleutel: sleutel, poging: taak.poging,
  });
  journaliseer(o, REGEL.TAAK_GESTART, {
    cyclus: cyclusId, taak_id: taak.taak_id, bron: taak.bron, taaksleutel: sleutel, poging: taak.poging,
  });

  /* ---- a · ophalen, met tempogrens als het naar buiten gaat ---- */
  const emmer = def.ophaalwijze === OPHAALSOORT.EXTERN ? tp.voor(sleutel) : null;
  const t0 = Date.now();
  const op = await def.ophalen({ tempo: emmer });
  /* `ophaalwijze` en niet `soort`: dat laatste is de naam van de
     journaalsoort zelf. Zie de noot bij `journaliseer()`. */
  journaliseer(o, REGEL.OPHAAL_GEDAAN, {
    cyclus: cyclusId, bron: taak.bron, taaksleutel: sleutel, ophaalwijze: op.soort, verzoeken: op.verzoeken,
    herkomst: op.herkomst, duur_ms: Date.now() - t0,
  });
  if (emmer) {
    const t = emmer.toestand();
    if (t.keer_gewacht) journaliseer(o, REGEL.TEMPO_GEWACHT, { bron: taak.bron, taaksleutel: sleutel, ...t });
  }
  await haken.naOphalen?.({ ctx, taak, op });

  /* ---- b · valideren VÓÓR enige bevestiging ---- */
  const val = def.valideren(op.waarde);
  if (!val.ok) {
    journaliseer(o, REGEL.VALIDATIE_FOUT, {
      cyclus: cyclusId, bron: taak.bron, taaksleutel: sleutel, fouten: val.fouten, gemeten: val.gemeten,
    });
    throw new Error(`validatie afgekeurd: ${val.fouten.join(' · ')}`);
  }
  journaliseer(o, REGEL.VALIDATIE_GOED, { cyclus: cyclusId, bron: taak.bron, taaksleutel: sleutel, gemeten: val.gemeten });

  /* ---- c · stageren; hier is het nog geen actuele versie ---- */
  const stage = stageerVersie(o, sleutel, taak.taak_id, op.waarde);
  /* HET ONDERBREKINGSPUNT. Valt het proces hier om, dan staat er een
     weesbestand onder `stage/` en verwijst `actueel.json` nog naar de VORIGE,
     volledige versie. Dat is de belangrijkste eigenschap van deze laag en
     daarom is dit het enige punt waar een haak zit. */
  await haken.naStageren?.({ ctx, taak, op, stage });

  /* ---- d · wijzigingsdetectie op INHOUD, per entiteit ---- */
  const vorige = actueleWaarde(o, sleutel);
  const v = vergelijk(vorige, op.waarde, { entiteiten: def.entiteiten });

  /* ---- e · bevestigen: herlezen, hash vergelijken, dan aanwijzen ---- */
  const bev = bevestigVersie(o, sleutel, taak.taak_id, stage.hash);
  if (!bev.ok) throw new Error(`bevestiging geweigerd: ${bev.waarom}`);

  /* ---- f · afhankelijke entiteiten via de BESTAANDE graaf ---- */
  const ix = P.index(o);
  const raak = geraakteRapportages(ix, taak.bron);
  const plan = invalidatieplan(taak.bron, {
    nieuweWaarde: op.waarde, index: ix, staat, graaf: g, nu,
  });
  journaliseer(o, REGEL.AFHANKELIJKEN, {
    cyclus: cyclusId,
    bron: taak.bron,
    datasets: plan.datasets,
    modules: plan.modules,
    herbouwstappen: plan.stappen.map((s) => s.opdracht),
    keuringen: plan.keuringen.map((s) => s.opdracht),
    profielen_geraakt: raak.ids.length,
    profielen_bezocht: raak.bezocht,
    profielen_voorraad: raak.voorraad,
  });

  /* DE TWEE VERGELIJKINGEN MOETEN HETZELFDE ZEGGEN. Mijn versieopslag en de
     integratiestaat dragen elk een vorige hash; zij worden in deze functie na
     elkaar bijgewerkt, dus een crash ertussen laat ze één cyclus uiteenlopen.
     Dan wordt er TE VEEL herberekend en nooit te weinig — dezelfde richting die
     `actualisatie.mjs` kiest bij een onbekende vorige hash. Het verschil wordt
     gemeld en niet weggewerkt. */
  const bronGewijzigd = Boolean(plan.gewijzigd) || v.gewijzigd;
  const oneens = Boolean(plan.gewijzigd) !== v.gewijzigd;

  /* EEN TWEEDE, ONAFHANKELIJKE REDEN OM TE REKENEN: een profiel dat deze bron
     gebruikt en nog NOOIT is berekend. Zonder deze regel zou een vers
     aangemeld profiel pas een versie krijgen bij de eerstvolgende
     bronwijziging — en dat kan bij `actualisatie: { dagen: 365 }` een jaar
     duren. Het is nadrukkelijk GEEN volledige herberekening: alleen profielen
     die deze bron werkelijk gebruiken komen in deze lijst. */
  const nooitBerekend = raak.ids.filter((id) => !P.actueleVersie(o, id));
  const teHerberekenen = bronGewijzigd ? raak.ids : nooitBerekend;

  if (bronGewijzigd) {
    journaliseer(o, REGEL.WIJZIGING, {
      cyclus: cyclusId, bron: taak.bron, aard: v.aard, samenvatting: vatSamen(v),
      nieuw: v.nieuw?.length ?? null, veranderd: v.veranderd?.length ?? null, verdwenen: v.verdwenen?.length ?? null,
      oneens,
    });
  } else {
    journaliseer(o, REGEL.ONGEWIJZIGD, {
      cyclus: cyclusId, bron: taak.bron, hash: stage.hash, aard: v.aard, waarom: v.waarom,
      profielen_herberekend_omdat_nooit_berekend: nooitBerekend.length,
    });
  }

  /* ---- g · alleen de geraakte profielen herberekenen ---- */
  const profielen = {
    geraakt: raak.ids.length,
    te_herberekenen: teHerberekenen.length,
    nooit_berekend: nooitBerekend.length,
    bron_gewijzigd: bronGewijzigd,
    herberekend: 0,
    overgeslagen: raak.voorraad - teHerberekenen.length,
    fouten: [],
    voorraad: raak.voorraad,
    regels: [],
  };
  if (herberekenProfielen && teHerberekenen.length) {
    const lokaleSleutel = P.lokaleSleutelVoorDataset(def.dataset);
    if (!lokaleSleutel) {
      profielen.fouten.push({
        bron: taak.bron,
        waarom: `${def.dataset} is geen sleutel van lokaleBronnen(); een herberekening zou de nieuwe versie `
          + 'niet in de engine krijgen en stil met de oude rekenen',
      });
    } else {
      for (const id of teHerberekenen) {
        try {
          const r = await P.herbereken(o, id, {
            injectie: { [lokaleSleutel]: op.waarde },
            datasethashes: { [def.dataset]: stage.hash },
          });
          profielen.herberekend += 1;
          profielen.regels.push(r);
          journaliseer(o, REGEL.PROFIEL_HERBEREKEND, {
            cyclus: cyclusId, bron: taak.bron, profiel: id,
            dataversie: r.dataversie, vorige_dataversie: r.vorige_dataversie,
            nieuwe_versie: r.nieuwe_versie, uitgegeven_dataversie: r.uitgegeven_dataversie,
            status: r.status,
          });
        } catch (e) {
          profielen.fouten.push({ profiel: id, waarom: String(e.message || e) });
          journaliseer(o, REGEL.PROFIEL_OVERGESLAGEN, { cyclus: cyclusId, profiel: id, waarom: String(e.message || e) });
        }
      }
    }
  }
  /* Het getal dat §41 draagt: hoeveel profielen zijn NIET aangeraakt. */
  journaliseer(o, REGEL.PROFIEL_OVERGESLAGEN, {
    cyclus: cyclusId, bron: taak.bron,
    aantal: raak.voorraad - teHerberekenen.length,
    waarom: 'deze profielen gebruiken deze bron niet, niet via een module die eraan hangt, of de bron '
      + 'is niet gewijzigd en zij hebben al een berekende versie',
  });

  return {
    bron: taak.bron,
    taaksleutel: sleutel,
    dataset: def.dataset || null,
    kort: `${v.aard} — ${vatSamen(v)}; ${profielen.herberekend} van ${raak.voorraad} profielen herberekend`,
    aard: v.aard,
    hash: stage.hash,
    verzoeken: op.verzoeken,
    gemeten: val.gemeten,
    detectie: v,
    afhankelijken: {
      datasets: plan.datasets,
      modules: plan.modules,
      stappen: plan.stappen.map((s) => s.opdracht),
      keuringen: plan.keuringen.map((s) => s.opdracht),
      overgeslagen: plan.overgeslagen.map((s) => s.opdracht),
    },
    profielen,
    versies: versies(o, sleutel).length,
    oneens,
  };
}

export { AARD, taakregister, opslag, herstel, wachttijdMs };
