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

   ÉÉN CYCLUS PER WERKMAP, EN DAT IS GEGRENDELD — `slot.mjs`. Dat ontbrak, en
   wat er zonder gebeurde is gemeten en niet beredeneerd: twee cycli die tegelijk
   in dezelfde werkmap startten, lieten de tweede de LEVENDE stage van de eerste
   naar `onderbroken/` schuiven; de eerste faalde op "bevestiging geweigerd" en
   kreeg een dode letter plus een nieuwe ladderpoging voor een bron die nooit
   weg was geweest; beide meldden PASS; en beide hadden dezelfde cyclus-id
   omdat die `c${Date.now()}` was. Het slot draagt een houdbaarheidsdatum en een
   overnameregel, want een slot zonder vervaldatum zet de scheduler na één
   `kill -9` voor altijd dicht.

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
import {
  meldFout, meldGeslaagd, FOUTSOORT,
  /* DE FREQUENTIEDATA KOMEN UIT HET BRONREGISTER EN WORDEN HIER NIET
     NAGEBOUWD — G-53984a03. `bron()` heet hier `bronVan()` omdat `bron` in dit
     bestand al een lokale betekenis heeft (de bronNAAM van een taak), en twee
     dingen met dezelfde naam in één bestand is hoe de vijfde valkuil begint. */
  bron as bronVan, ouderdomDagen, isVerouderd,
} from '../../rapport/integratiebeheer.mjs';
import { bouwGraaf } from '../graaf.mjs';
import { invalidatieplan, voerHerbouwUit, STAPSTAND } from '../invalidatie.mjs';
import { herkomstVan } from '../datasetherkomst.mjs';
import {
  opslag, journaliseer, REGEL, TAAKSTATUS, zetTaak, isAlGedaan, herstel,
  stageerVersie, bevestigVersie, actueleWaarde, actueleVersie, versies,
  zetDodeLetter, wisDodeLetter, schrijfAtomisch, dodeLetters,
  licentiewachtstand, zetLicentiewachtstand,
} from './opslag.mjs';
import { SLOT, neemSlot, vernieuwSlot, geefSlotVrij } from './slot.mjs';
import {
  vergelijk, samenvatting as vatSamen, AARD, LICENTIE,
} from './detectie.mjs';
import { tempoper } from './tempo.mjs';
import { taakregister, foutsoortVan, OPHAALSOORT, taaksleutelVan } from './taken.mjs';
import { draaiLagen, bronnamenUitDataset } from './lagen.mjs';
import * as P from './profielen.mjs';
import { staatAan, weigering } from '../../vlaggen.mjs';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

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

/* De drie redenen waarom een taak deze cyclus niet is aangeboden. Zij zijn met
   opzet GESCHEIDEN: een taak die idempotent is overgeslagen heeft zijn werk al
   gedaan, een bron die in de ladder WACHT is een gepland uitstel, en een bron
   die is OPGEGEVEN is een storing waarvoor een mens nodig is. Zolang die drie
   één lijst zonder soort waren, kon het oordeel ze niet wegen — en een cyclus
   die nul taken aanbood omdat elke bron was opgegeven, heette PASS. */
export const OVERSLAG = {
  AL_GEDAAN: 'AL_GEDAAN',
  OPGEGEVEN: 'OPGEGEVEN',
  LADDER: 'LADDER',
  /* EEN VIERDE SOORT, EN HIJ IS GEEN STORING (G-53984a03). De drie andere
     betekenen dat er iets mis is of was; deze betekent dat de bron volgens zijn
     EIGEN actualisatiefrequentie nog niet aan de orde is. Zou hij met OPGEGEVEN
     of LADDER samenvallen, dan leest een gezonde planning als een storing en
     keurt `oordeel()` een cyclus af die precies deed wat het register vraagt. */
  NOG_ACTUEEL: 'NOG_ACTUEEL',
};

/* ============================================================================
   DE ACTUALISATIEFREQUENTIE UIT HET BRONREGISTER — G-53984a03
   ----------------------------------------------------------------------------
   HET GAT, GEMETEN. Geen enkel bestand onder `scripts/sync/scheduler` las
   `.actualisatie.dagen`. De cyclus sloeg over op idempotentie, de
   opgegeven-lijst en de backoffladder; `tempo.mjs` is een tokenemmer
   (verzoeken per minuut) en geen frequentie. `kostenmodel.mjs` benoemde het
   gevolg zelf: 1.440 verzoeken per maand bij uurlijks draaien tegenover één
   keer per jaar volgens het register.

   DRIE DINGEN DIE HIER MET OPZET ZO STAAN:

   1. NOOIT GESYNCHRONISEERD IS NIET ACTUEEL. Zonder `laatste_ok` geeft deze
      functie `null` — draaien. Zou een ontbrekende waarde als 'actueel'
      lezen (valkuil 4), dan wordt een bron die nog nooit is opgehaald VOOR
      ALTIJD overgeslagen, en dat is precies de stille variant van het gat dat
      hier wordt gedicht. Een verse werkboom heeft geen integratiestaat
      (`.sync/` is genegeerd), dus dit is de normale toestand en niet de
      uitzondering.

   2. DE GRENS LIGT WAAR `isVerouderd()` HEM LEGT. Een frequentie van 30 dagen
      betekent "ververs elke 30 dagen"; op dag 30 is dat op tijd. Twee lagen
      die de grens anders leggen, geven om de dag een ander antwoord — daarom
      wordt hier `isVerouderd()` ZELF aangeroepen in plaats van de
      vergelijking na te bouwen.

   3. EEN ONBEKENDE BRONSLEUTEL DRAAIT. `bron()` gooit op een sleutel buiten
      BRONREGISTER, en dat is daar terecht; hier zou het een hele cyclus
      omleggen voor een proefregister met een eigen bronnaam. Te vaak ophalen
      is een kostenpost; niet ophalen is een stille verouderde rapportage, en
      dat is de ernstiger van de twee.

   @param {string} bronsleutel  de BRON (niet de taaksleutel): de frequentie
                                hoort bij de dienst, niet bij het bestand
   @param {object} staat        de integratiestaat
   @param {number} nu
   @returns {null|object}       `null` = draaien; anders de overslag met zijn
                                getallen
   ========================================================================== */
export function nogActueel(bronsleutel, staat, nu = Date.now()) {
  let b;
  try {
    b = bronVan(bronsleutel);
  } catch {
    return null;                     // geen register, geen frequentie, dus draaien
  }
  const dagen = b.actualisatie?.dagen;
  if (!dagen) return null;           // GEEN_KLOK: niets te wachten

  const oud = ouderdomDagen(bronsleutel, staat, nu);
  if (oud === null) return null;     // nooit gesynchroniseerd: GECONFIGUREERD, niet ACTUEEL
  if (isVerouderd(bronsleutel, staat, nu)) return null;

  const volgende = dagen - oud;
  return {
    dagen,
    grond: b.actualisatie?.grond || null,
    ouderdom_dagen: oud,
    volgende_na_dagen: volgende,
    waarom:
      `volgens BRONREGISTER ververst deze bron elke ${dagen} dag(en) en de laatste geslaagde `
      + `synchronisatie is ${oud.toFixed(2)} dag(en) oud; de volgende is over `
      + `${volgende.toFixed(2)} dag(en) aan de orde`,
  };
}

/* ================================================== de identiteit van een cyclus */

let cyclusteller = 0;

/**
 * EEN CYCLUS-ID DIE TWEE PROCESSEN NIET KUNNEN DELEN.
 *
 * De standaard was `c${Date.now()}`. Gemeten: twee cycli die in dezelfde
 * milliseconde startten kregen bééd `c1796332113921`, en daarmee dezelfde
 * taak-id's, hetzelfde stagepad en dezelfde regels in de taakstaat. Het
 * journaal droeg 2× CYCLUS_START met één naam, 12× TAAK_GEREED voor 6 taken en
 * twee keer PASS. `isAlGedaan()` kon dat niet tegenhouden: een taak staat pas
 * op GEREED als hij al klaar is.
 *
 * De pid maakt de naam uniek tussen processen op deze machine; de teller tussen
 * twee cycli in hetzelfde proces binnen één milliseconde. De tijd blijft
 * vooraan staan, zodat een journaal op naam gesorteerd nog chronologisch is.
 */
export function nieuwCyclusId() {
  cyclusteller += 1;
  return `c${Date.now()}-${process.pid}-${cyclusteller}`;
}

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

/* ================================================= het triggerregister */

/**
 * IDEMPOTENTIE OVER TWEE AANROEPEN HEEN — de dubbele trigger.
 *
 * Het slot lost de GELIJKTIJDIGE dubbele trigger op: de tweede komt niet
 * binnen. Het lost de VOLGTIJDELIJKE niet op. Draait een planner om 03:00 twee
 * keer — omdat hij is herstart, omdat een beheerder op de knop drukte, omdat
 * een webhaak twee keer werd afgeleverd — dan zijn dat twee processen met twee
 * verschillende cyclus-id's, en `isAlGedaan()` werkt per cyclus-id. Dan doet de
 * tweede alle zes taken opnieuw.
 *
 * Daarom mag een aanroeper een `trigger` meegeven: de sleutel van de RONDE in
 * plaats van die van het proces. Is die ronde al geslaagd, dan draait hij niet
 * opnieuw en wordt het bewaarde oordeel teruggegeven. Is hij MISLUKT, dan mag
 * hij wél opnieuw — anders zou één storing een ronde voor altijd blokkeren, en
 * dat is dezelfde permanente blokkade die het slot met zijn houdbaarheidsdatum
 * vermijdt.
 *
 * DE BESTANDSNAAM IS EEN HASH EN GEEN SLEUTEL. Een sleutel uit een
 * configuratie of van een opdrachtregel mag nooit rechtstreeks een padnaam
 * worden; de volle sleutel staat IN het bestand.
 */
function triggerpad(o, trigger) {
  return join(o.werkmap, 'triggers', `${createHash('sha256').update(String(trigger)).digest('hex').slice(0, 32)}.json`);
}

function leesTrigger(o, trigger) {
  const pad = triggerpad(o, trigger);
  if (!existsSync(pad)) return null;
  try { return JSON.parse(readFileSync(pad, 'utf8')); } catch { return null; }
}

function bewaarTrigger(o, trigger, velden) {
  schrijfAtomisch(triggerpad(o, trigger), `${JSON.stringify({
    trigger: String(trigger), ...velden,
  }, null, 2)}\n`);
}

/* ============================================ de schakelaar van de lagen */

/**
 * WELKE AFGELEIDE LAGEN MOETEN DRAAIEN — zonder de lijst hier over te schrijven.
 *
 * `lagen.mjs::draaiLagen()` heeft de vier namen in een STANDAARDPARAMETER:
 * `lagen = { geografie: true, seo: true, authority: true, dashboard: true }`.
 * Een standaardparameter wordt VOLLEDIG VERVANGEN door wat de aanroeper
 * meegeeft. Gemeten gevolg: `afgeleideLagen: { authority: false }` liet alle
 * vier de `if (lagen.X)` overslaan, want `geografie`, `seo` en `dashboard`
 * waren `undefined`. Nul lagen gedraaid, nul momentopnamen op schijf, geen
 * `dashboardstaat.json` — en het verslag meldde PASS met
 * `lagen_niet_gedraaid: null`.
 *
 * Hier wordt een deelobject gelezen als wat een aanroeper bedoelt:
 * UITZONDERINGEN OP DE STANDAARD. En de namen komen uit `draaiLagen()` zelf,
 * doordat dit object elke sleutel die hij OPVRAAGT antwoordt en opschrijft. Een
 * eigen lijst van vier namen hier zou een tweede tabel zijn die geen
 * verbetering erft: kwam er ooit een vijfde laag bij, dan zou die stil nooit
 * draaien. Nu draait zij, en een aanroeper kan haar met `{ vijfde: false }`
 * uitzetten.
 *
 * `gelezen` is daarmee ook de MEETWAARDE waarmee het verslag kan noemen welke
 * lagen zijn gevraagd en welke werkelijk hebben gedraaid.
 */
export function lagenschakelaar(gevraagd = {}) {
  const gelezen = new Map();
  const proxy = new Proxy({}, {
    get(_, sleutel) {
      /* Alleen tekstsleutels. `draaiLagen()` leest `lagen.geografie` en drie
         broers; een Symbol-lezing (bijvoorbeeld door een JSON-serialisatie of
         een `await` op dit object) mag niet als laagnaam worden geteld. */
      if (typeof sleutel !== 'string') return undefined;
      const aan = Object.hasOwn(gevraagd, sleutel) ? Boolean(gevraagd[sleutel]) : true;
      gelezen.set(sleutel, aan);
      return aan;
    },
    has(_, sleutel) { return typeof sleutel === 'string'; },
  });
  return { proxy, gelezen };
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
 * ÉÉN CYCLUS PER WERKMAP, EN DAT IS SINDS DEZE RONDE GEGRENDELD. Het slot
 * staat in `slot.mjs` en wordt hier genomen VÓÓR `herstel()` — die volgorde is
 * de hele reparatie. `herstel()` verklaart elk bestand onder `stage/` een
 * weesbestand en elke taak op AANGEBODEN of UITVOEREND onderbroken; dat mag
 * alleen als vaststaat dat niemand anders in deze werkmap bezig is. Zonder
 * slot schoof een tweede cyclus de LEVENDE stage van de eerste naar
 * `onderbroken/`, en meldden beide PASS.
 *
 * @param {string}  werkmap    waar de staat staat
 * @param {object}  register   het taakregister (zie taken.mjs)
 * @param {boolean} echt       of er werkelijk naar buiten mag worden gehaald
 * @param {string}  trigger    de sleutel van de RONDE, voor idempotentie over
 *                             twee aanroepen heen; zie `triggerpad()`
 * @param {object}  haken      instrumentatie: `naOphalen`, `naStageren`. Zo is
 *                             een ONDERBROKEN synchronisatie te meten zonder
 *                             een proces van buiten te hoeven doden.
 */
export async function draaiCyclus({
  werkmap,
  register = null,
  echt = false,
  cyclusId = nieuwCyclusId(),
  trigger = null,
  grenzen = {},
  ladder = LADDER,
  tempo = null,
  graaf = null,
  nu = Date.now(),
  haken = {},
  herberekenProfielen = true,
  /* ======================================================================
     VOLLEDIGE HERVERWERKING — §35's TWEEDE GEVAL.
     ----------------------------------------------------------------------
     `verwerkBron()` koos uitsluitend incrementeel: `bronGewijzigd ?
     raak.ids : nooitBerekend`. Een bron die ONGEWIJZIGD terugkomt liet
     daarmee elk al eens berekend profiel staan, en er was geen functie,
     vlag of CLI-opdracht om dat te doorbreken. §35 noemt incremental
     updates en volledige herverwerking als twee afzonderlijk te
     ondersteunen gevallen.

     WAT DEZE VLAG WEL DOET: elk profiel dat een verwerkte bron raakt wordt
     herberekend, ook als de bron niets veranderde en het profiel al een
     versie had. De grond staat in het journaal, zodat een
     herverwerkingsronde achteraf niet van een bronwijziging te
     onderscheiden valt.

     WAT ZIJ MET OPZET NIET DOET: zij negeert de backoffladder en de
     opgegeven-lijst NIET. Een bron die wacht omdat hij net een 503 gaf,
     wordt door een herverwerking niet alsnog bevraagd — dat zou een
     storing bij een derde verergeren. Zij overschrijft ook geen UITGEGEVEN
     profiel; die grendel zit in `profielen.mjs` en hoort daar.
     ================================================================== */
  volledig = false,
  /* `true` draait alle vier de afgeleide lagen, `false` geen enkele, en een
     object met UITZONDERINGEN op die standaard (`{ authority: false }`). Dat
     laatste is wat de storingstoetsen nodig hebben: één laag laten mislukken
     zonder de drie andere mee te sleuren. Zie `lagenschakelaar()` voor waarom
     een deelobject hier niet meer alle lagen uitzet. */
  afgeleideLagen = true,
  /* ==========================================================================
     DE ACTUALISATIEFREQUENTIE UIT BRONREGISTER — G-53984a03
     --------------------------------------------------------------------------
     DE PRODUCTIE-INGANG ZET HEM AAN, NIET DEZE STANDAARD, en dat is een
     gemeten keuze en geen slordigheid. `cli.mjs` geeft bij het commando
     `cyclus` `eerbiedigFrequentie: true` mee; dat is het pad waarlangs een
     cyclus in productie draait, en daar hoort het register te gelden.

     WAAROM DE STANDAARD `false` IS. Nagemeten op deze boom: met de standaard
     op `true` vielen 30 van de 361 toetsen onder `scripts/sync/` om — niet
     omdat de frequentiepoort fout is, maar omdat `grondleg()` een `laatste_ok`
     uit de MEETDATUM VAN HET BESTAND zet, en de bestandsbronnen in deze
     repository net zijn gemeten. Elke cyclus in die toetsen bood daarna nul
     taken aan, en die toetsen meten iets anders: validatie, herstel,
     idempotentie, dode letters, het slot. Een poort die dertig toetsen over
     andere mechanismen stil van onderwerp verandert, is geen poort maar een
     verrassing.

     WAT DAT NIET MAG BETEKENEN: dat de koppeling nergens draait.
     `test/frequentie.test.mjs` meet daarom drie dingen — de poort zelf, een
     ECHTE cyclus met de vlag aan tegenover dezelfde cyclus met de vlag uit, en
     dat `cli.mjs` de vlag werkelijk meegeeft. ========================== */
  eerbiedigFrequentie = false,
  /* ==========================================================================
     DE HERBOUWKETEN WERKELIJK UITVOEREN — §35, CACHE-INVALIDATIE
     --------------------------------------------------------------------------
     DEZELFDE OPZET ALS `eerbiedigFrequentie` HIERBOVEN, en om dezelfde reden:
     de PRODUCTIE-INGANG zet hem aan (`cli.mjs` geeft bij `cyclus` en bij
     `herverwerk` `herbouwUitvoeren: true` mee), de standaard staat uit.

     WAAROM DE STANDAARD UIT STAAT, gemeten en niet gekozen uit voorzichtigheid.
     Een herbouwstap schrijft in de REPOSITORIEWORTEL — `data/seo/routes.json`
     — en niet in de werkmap van de scheduler. Elke toets en elk meetharnas
     onder scripts/ draait cycli in een eigen wegwerpwerkmap juist om geen
     bijwerking op de boom te hebben; met de standaard op `true` zou één
     acceptatierun de afgeleide datasets van de werkboom herschrijven. De
     koppeling wordt daarom gemeten waar zij hoort: in
     `test/invalidatie.test.mjs` op het gedrag, en in `test/frequentie.test.mjs`
     op de vraag of de CLI de vlag werkelijk doorgeeft.

     WAT ER GEBEURT ALS HIJ AAN STAAT: na een bronwijziging draait
     `voerHerbouwUit()` de stappen die hij mag draaien, met de uitvoer vóór en
     na gehasht, een verliesproef die teruglegt wat een stap wegnam, en een
     journaalregel per stap. Zie de kop van `scripts/sync/invalidatie.mjs`.
     ====================================================================== */
  herbouwUitvoeren = false,
  /* ==========================================================================
     DE OPVOLGRONDE WERKELIJK LATEN AFGAAN — G-d9b84a50
     --------------------------------------------------------------------------
     DEZELFDE OPZET ALS `herbouwUitvoeren`: de standaard staat uit, de
     productie-ingang (`cli.mjs cyclus`) zet hem aan. Met de vlag uit PLANT de
     opvolglaag alleen — zij telt wat open staat en raakt geen dossier aan.

     WAAROM DE STANDAARD UIT MOET STAAN, en dat is geen voorzichtigheid maar de
     grens van §21 en §38: een opvolgactie die afgaat, wordt in het dossier
     GEBOEKT en gaat daarna nooit meer af (regel B in opvolging.js). Een
     acceptatierun die de opvolging stil laat afgaan, verbruikt dus eenmalige
     commerciële momenten van echte dossiers. De rapportopslag staat bovendien
     BUITEN de wegwerpwerkmap waarin elke toets draait.

     `opvolgadapters` BLIJFT `null` TENZIJ EEN AANROEPER ANDERS ZEGT. Dan bouwt
     de ronde zelf `maakGeisoleerdeOmgeving()` en gaat er niets naar buiten.
     ====================================================================== */
  opvolgingUitvoeren = false,
  opvolgadapters = null,
  opvolgOntvangerBron = null,
  slotHoudbaarheidMs = SLOT.houdbaarheid_ms,
  log = () => {},
} = {}) {
  const gestart = Date.now();
  const o = opslag({ werkmap });
  /* DE WERKMAP GAAT MEE NAAR HET REGISTER. `o.werkmap` is hier al bepaald
     (regel hierboven) en de capaciteitstaak schrijft zijn werkkopie zelf, niet
     via `verwerkBron()`. Zonder dit argument schreef een cyclus met
     `--werkmap <wegwerpmap>` die ene uitkomst alsnog in de echte werkmap. */
  const reg = register || taakregister({ echtOphalen: echt, werkmap: o.werkmap });
  /* DE TEMPOGRENS HANGT AAN DE TAAK EN NIET AAN DE BRON. Twee taken van
     dezelfde bron die elk hun eigen register lezen, doen elk hun eigen
     verzoeken; één emmer voor beide zou de grens halveren zonder dat iemand
     dat heeft besloten. Bij de bestaande bronnen — waar sleutel en bron gelijk
     zijn — verandert er niets. */
  const tp = tempo || tempoper({
    standaard: { per_minuut: 30 },
    perBron: Object.fromEntries(Object.values(reg).map((d) => [taaksleutelVan(d), d.tempo || { per_minuut: 30 }])),
  });

  /* ====================================================================
     DE VLAG `automatische_synchronisatie` — §57, ONDERDEEL ELF
     --------------------------------------------------------------------
     VÓÓR HET SLOT, en dat is geen plaatsingsdetail. Een cyclus die het slot
     neemt en daarna weigert, houdt een slot vast dat een andere sessie nodig
     had, en `herstel()` verklaart intussen elke gestageerde taak een wees.
     Een vlag die uit staat hoort niets aan te raken.

     ALLEEN BIJ `echt: true`, en dat is de koppeling die hier wordt gemeten.
     `echt` bepaalt of `taakregister({ echtOphalen: echt })` werkelijk naar
     buiten gaat; met `echt: false` bevraagt een cyclus geen enkele derde en
     is er niets om te voorkomen. Zo blijft elke droge cyclus in de suite
     draaien — gemeten: nul toetsen onder scripts/sync geven `echt: true` mee
     — terwijl de vlag precies dekt waar §57 over gaat: verkeer naar bronnen
     van derden dat aan staat omdat niemand het heeft uitgezet.

     HET OORDEEL KOMT UIT `verslagZonderCyclus()` EN IS GEEN NIEUWE WAARDE.
     Dezelfde weg als een niet-genomen slot: oordeel FAIL met de reden in het
     verslag, en `verslag.gedraaid` op false voor wie de twee gevallen wil
     scheiden. Een derde oordeelswaarde invoeren zou vier bestaande lezers
     breken die alleen PASS en FAIL kennen.
     ==================================================================== */
  if (echt && !staatAan('automatische_synchronisatie')) {
    const waarom = weigering('automatische_synchronisatie');
    log(`cyclus ${cyclusId} draait NIET: ${waarom}`);
    return verslagZonderCyclus({
      o, cyclusId, echt, gestart, grenzen, tp, nu, trigger,
      slot: { gehouden: false, reden: 'VLAG_UIT', waarom, houder: null },
      waarom,
    });
  }

  /* ====================================================================
     STAP 0 · HET SLOT, EN HIJ STAAT VÓÓR `herstel()`.
     --------------------------------------------------------------------
     Dit is de kern van de reparatie en niet een extra voorzorg. `herstel()`
     verklaart ÉLK bestand onder `bronnen/<bron>/stage/` een weesbestand en
     ÉLKE taak op AANGEBODEN of UITVOEREND onderbroken. Dat is juist na een
     herstart en verwoestend naast een levende cyclus: gemeten schoof cyclus B
     de stage van cyclus A naar `onderbroken/`, waarna A faalde op
     "bevestiging geweigerd" en een dode letter plus een nieuwe ladderpoging
     kreeg voor een bron die nooit weg was geweest.

     LUKT HET SLOT NIET, DAN DRAAIT DE CYCLUS NIET EN HEET HIJ OOK NIET PASS.
     Hij heet FAIL, met de reden in `verslag.slot`. Een derde oordeelswaarde
     is hier met opzet niet ingevoerd: elke bestaande lezer van
     `verslag.oordeel` (cli.mjs, lagen.mjs::werkDashboardstatussenBij,
     acceptatie.mjs, ketenproef.mjs) kent alleen PASS en FAIL, en een waarde
     die zij niet kennen zou ergens als "niet FAIL" kunnen worden gelezen. Wie
     de twee gevallen wil scheiden, leest `verslag.gedraaid`.
     ==================================================================== */
  const slotpoging = neemSlot(o, {
    cyclus: cyclusId, nu: Date.now(), houdbaarheidMs: slotHoudbaarheidMs,
  });
  if (!slotpoging.ok) {
    log(`cyclus ${cyclusId} draait NIET: ${slotpoging.waarom}`);
    return verslagZonderCyclus({
      o, cyclusId, echt, gestart, grenzen, tp, nu, trigger,
      slot: {
        gehouden: false,
        reden: slotpoging.reden,
        waarom: slotpoging.waarom,
        houder: slotpoging.houder
          ? {
            token: slotpoging.houder.token,
            pid: slotpoging.houder.pid ?? null,
            hostnaam: slotpoging.houder.hostnaam || null,
            cyclus: slotpoging.houder.cyclus || null,
            verloopt: slotpoging.houder.verloopt || null,
          }
          : null,
      },
      waarom: `het slot op ${o.werkmap} is niet genomen (${slotpoging.reden}): ${slotpoging.waarom}`,
    });
  }

  /* ---- 0b · is deze RONDE al gedraaid? De volgtijdelijke dubbele trigger ---- */
  const vorigeTrigger = trigger ? leesTrigger(o, trigger) : null;
  if (vorigeTrigger && vorigeTrigger.oordeel === 'PASS') {
    log(`trigger ${trigger} is al geslaagd in cyclus ${vorigeTrigger.cyclus}; deze cyclus doet niets`);
    geefSlotVrij(o, slotpoging.token, { cyclus: cyclusId });
    return verslagZonderCyclus({
      o, cyclusId, echt, gestart, grenzen, tp, nu, trigger,
      slot: { gehouden: false, reden: 'TRIGGER_AL_GEDAAN', waarom: 'het slot is genomen en meteen vrijgegeven', houder: null },
      triggerAlGedaan: vorigeTrigger,
      waarom: `trigger ${trigger} is al afgerond in cyclus ${vorigeTrigger.cyclus} met oordeel `
        + `${vorigeTrigger.oordeel}; er is niets opnieuw gedaan (idempotentie)`,
    });
  }

  /* ====================================================================
     DE HARTSLAG, EN HIJ DOET SINDS DEZE RONDE TWEE DINGEN.

     1 · DE GEBEURTENISLUS OPENHOUDEN. Zonder deze timer eindigt een CYCLUS
     MET EEN HERKANSING nooit en sterft het proces met exit 13. Gemeten
     oorzaak, en hij zit niet in dit bestand: `api/rapport/wachtrij.js` r93-94
     plant een herkansing met `setTimeout(...)` en roept daarop `klok.unref?.()`.
     In een serverproces is dat juist — de HTTP-server houdt de lus open en een
     niet-geref'de timer mag het afsluiten niet tegenhouden. In een EENMALIG
     proces is er niets anders dat de lus openhoudt; Node ziet een lege lus,
     sluit af en meldt `Warning: Detected unsettled top-level await` met
     exitcode 13. Gemeten: `cli.mjs acceptatie` stierf halverwege cyclus 3,
     precies tijdens de 500 ms wachttijd vóór de tweede poging.

     2 · DE LEASE OPSCHUIVEN. Het slot heeft een houdbaarheidsdatum, want
     anders zet één `kill -9` de scheduler voor altijd dicht. Een lease die
     niet wordt verlengd, verloopt dus ook onder een cyclus die gewoon nog
     bezig is. Daarom staat deze timer nu VÓÓR het aanbieden in plaats van
     erna, en daarom tikt hij korter dan de houdbaarheid.

     WAAROM DE TWEEDE TAAK HIER EN GEEN TWEEDE KLOK ERBIJ. Een tweede
     implementatie naast een bestaande wordt de zwakste, want zij erft geen
     verbetering. Deze timer bestond al en liep al precies zolang als de
     cyclus; hem laten verlengen is één regel, een eigen klok erbij zou een
     tweede plek zijn waar de lease kan verlopen.

     EEN MISLUKTE VERLENGING WORDT NIET INGESLIKT. Staat het slot niet meer op
     dit token, dan loopt er mogelijk een tweede cyclus en dat moet in het
     verslag staan — zie `slotKwijt`. Een uitzondering in een timerfunctie
     beëindigt het proces, dus hij wordt hier gevangen en opgeschreven.
     ==================================================================== */
  const slotKwijt = [];
  const hartslag = setInterval(() => {
    try {
      const v = vernieuwSlot(o, slotpoging.token, { nu: Date.now(), houdbaarheidMs: slotHoudbaarheidMs });
      if (!v.ok && !slotKwijt.some((x) => x.reden === v.reden)) {
        slotKwijt.push({ reden: v.reden, waarom: v.waarom, wanneer: new Date().toISOString() });
        journaliseer(o, REGEL.SLOT_KWIJT, { cyclus: cyclusId, token: slotpoging.token, waarom: v.waarom });
      }
    } catch (e) {
      if (!slotKwijt.some((x) => x.reden === 'VERLENGING_GOOIDE')) {
        slotKwijt.push({ reden: 'VERLENGING_GOOIDE', waarom: String(e.message || e), wanneer: new Date().toISOString() });
      }
    }
  }, SLOT.hartslag_ms);

  try {
    return await cyclusBinnenSlot();
  } finally {
    clearInterval(hartslag);
    /* VRIJGEVEN ALLEEN ALS HET NOG HET EIGEN SLOT IS. `geefSlotVrij()` leest
       het token terug; een proces dat zijn lease kwijt was, mag het slot van
       de nieuwe houder niet weghalen. */
    geefSlotVrij(o, slotpoging.token, { cyclus: cyclusId });
  }

  /* ========================================================================
     DE CYCLUS ZELF, binnen het slot. Een eigen functie en geen tweede
     `try`-blok om de hele body, zodat de `finally` hierboven de ENIGE plek is
     waar het slot wordt vrijgegeven — ook als er iets gooit.
     ====================================================================== */
  async function cyclusBinnenSlot() {
    journaliseer(o, REGEL.CYCLUS_START, {
      cyclus: cyclusId, taken: Object.keys(reg), echt, werkmap: o.werkmap, trigger: trigger || null,
      slot_token: slotpoging.token, slot_overgenomen: slotpoging.overgenomen ? slotpoging.overgenomen.waarom : null,
    });

    /* ---- 1 · herstel na een eventuele vorige, afgebroken cyclus ----
       NU MET BEWIJS. De reden bij een ONDERBROKEN taak luidde "het proces dat
       hem uitvoerde bestaat niet meer", en dat was nooit gemeten. Wat hier wél
       is gemeten, staat in `slotpoging.overgenomen.waarom`: of de vorige houder
       aantoonbaar weg was (signaal 0 gaf ESRCH) of alleen zijn lease had laten
       verlopen. Trof deze cyclus geen slot aan, dan is er ook geen vorige
       houder en zegt het bewijs dat. */
    const slotbewijs = slotpoging.overgenomen
      ? `GEMETEN bij de overname van het slot: ${slotpoging.overgenomen.waarom}`
      : 'er lag geen slot op deze werkmap, dus er was geen eerdere houder om te meten';
    const hersteld = herstel(o, { nu, slotbewijs });
    if (hersteld.weesstages.length || hersteld.taken.length || hersteld.teruggevallen.length
      || hersteld.weesafgeleiden.length) {
      log(`herstel: ${hersteld.weesstages.length} weesstage(s), ${hersteld.weesafgeleiden.length} afgeleide wees(en), `
        + `${hersteld.taken.length} taak/taken, ${hersteld.teruggevallen.length} terugval(len)`);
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

    const ctx = { o, g, staat, tp, reg, haken, nu, herberekenProfielen, volledig, herbouwUitvoeren, log, cyclusId };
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
       bronnen waarvan in deze cyclus GEEN taak is mislukt.

       DE DODE LETTER KREEG DIE BESCHERMING NIET, en dat was bevinding B5.
       `wisDodeLetter(o, bron)` filterde op BRON, de dode letter droeg geen
       taaksleutel, en de geslaagde `cbs_vestigingen` wiste daarmee de dode
       letter van de mislukte `cbs_bedrijfstakken`. Gemeten: één
       DODE_LETTER-regel in het journaal en nul dode letters op schijf. Daarom
       wordt ook het wissen van de dode letter GEBOEKT en pas na alle taken
       gedaan — hetzelfde patroon, niet een tweede mechanisme ernaast. */
    const geslaagdeBronnen = new Set();
    const geslaagdeTaken = [];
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
      geslaagdeTaken.push({ bron: taak.bron, taaksleutel: taak.sleutel || taak.bron });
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
      zetDodeLetter(o, {
        bron: taak.bron, taaksleutel: taak.sleutel || taak.bron, taak_id: taak.taak_id,
        waarom: String(fout?.message || fout), pogingen: taak.poging, soort,
      });
      try { meldFout(staat, taak.bron, { waarom: String(fout?.message || fout), soort, nu: Date.now() }); } catch { /* onbekende bron */ }
      try {
        zetInWachtrij(w, { bron: taak.bron, waarom: String(fout?.message || fout), soort: FOUTSOORT[soort], nu: Date.now() });
      } catch (e) {
        journaliseer(o, REGEL.TAAK_MISLUKT, { cyclus: cyclusId, bron: taak.bron, waarom: `ladder weigerde: ${e.message}` });
      }
      /* ================================================================
         NU VASTLEGGEN EN NIET AAN HET EINDE VAN DE CYCLUS — bevinding B4.
         `meldFout()` en `zetInWachtrij()` werkten alleen op het object IN HET
         GEHEUGEN; het wegschrijven stond pas na de afgeleide lagen. Valt het
         proces tussen de 503 en het cyclus-einde weg, dan bestaat
         `retrystaat.json` niet — de backoff is spoorloos — en houdt de
         integratiestaat `laatste_fout: null`, dus leest het dashboard een
         kapotte bron als gezond. Gemeten: na een `kill -9` stond de
         integratiestaat ONGEWIJZIGD op de grondleggingswaarden terwijl de
         dode letter, die wél meteen wordt geschreven, de 503 al droeg. Twee
         administraties die elkaar tegenspreken.

         Het kost twee kleine schrijfacties per MISLUKKING, niet per taak. Een
         cyclus zonder mislukking schrijft precies zo vaak als vroeger.
         ================================================================ */
      bewaarStaat(staat, o.werkmap);
      bewaarLadder(o, w);
      mislukkingen.push({ bron: taak.bron, taaksleutel: taak.sleutel, waarom: String(fout?.message || fout), soort });
      afvinken();
    });

    for (const def of Object.values(reg)) {
      const sleutel = taaksleutelVan(def);
      const taakId = `${cyclusId}-${sleutel}`;
      if (isAlGedaan(o, taakId)) {
        journaliseer(o, REGEL.TAAK_DUBBEL, { cyclus: cyclusId, taak_id: taakId, bron: def.bron, taaksleutel: sleutel });
        overgeslagen.push({
          bron: def.bron,
          taaksleutel: sleutel,
          soort: OVERSLAG.AL_GEDAAN,
          waarom: `taak ${taakId} is in een eerdere run al afgerond (idempotency)`,
        });
        continue;
      }
      if (opgegeven.has(def.bron)) {
        overgeslagen.push({
          bron: def.bron,
          taaksleutel: sleutel,
          soort: OVERSLAG.OPGEGEVEN,
          waarom: `staat in de opgegeven-lijst: ${w.opgegeven.get(def.bron)?.opgegeven_waarom || 'onbekend'}`,
        });
        continue;
      }
      if (wachtend.has(def.bron) && !gereed.has(def.bron)) {
        const i = wachtend.get(def.bron);
        overgeslagen.push({
          bron: def.bron,
          taaksleutel: sleutel,
          soort: OVERSLAG.LADDER,
          waarom: `wacht in de backoffladder; poging ${i.poging} is pas over ${Math.max(0, i.volgende - nu)} ms aan de orde`,
        });
        continue;
      }
      /* ====================================================================
         DE ACTUALISATIEFREQUENTIE UIT HET BRONREGISTER — G-53984a03
         --------------------------------------------------------------------
         DIT IS DE KOPPELING DIE ONTBRAK. De drie poorten hierboven gaan over
         wat er MIS is; deze gaat over wat er volgens het register nog niet
         AAN DE ORDE is. Zonder haar draait een bron die één keer per jaar
         verandert elk uur mee: 1.440 verzoeken per maand, het getal dat
         `kostenmodel.mjs` zelf al noemde.

         NA de ladder en NA de idempotentie, en die volgorde is niet
         willekeurig: een bron die in de backoffladder wacht of al is
         opgegeven, hoort die reden te krijgen en niet 'nog actueel'. Een
         storing wegschrijven als een gezonde planning is erger dan hem twee
         keer melden.

         `eerbiedigFrequentie: false` zet haar uit. Dat is voor een
         handmatige hersynchronisatie na een bronwijziging — niet voor een
         toets die een rode poort groen wil hebben.
         ==================================================================== */
      if (eerbiedigFrequentie) {
        const actueel = nogActueel(def.bron, staat, nu);
        if (actueel) {
          overgeslagen.push({
            bron: def.bron,
            taaksleutel: sleutel,
            soort: OVERSLAG.NOG_ACTUEEL,
            waarom: actueel.waarom,
            frequentie_dagen: actueel.dagen,
            ouderdom_dagen: actueel.ouderdom_dagen,
            volgende_na_dagen: actueel.volgende_na_dagen,
            grond: actueel.grond,
          });
          continue;
        }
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
    await allesAf;

    /* De ladder pas nu wissen, en alleen voor bronnen zonder mislukking. Zie de
       noot bij `geslaagdeBronnen`. */
    for (const b of geslaagdeBronnen) {
      if (misluktteBronnen.has(b)) continue;
      try { meldPogingGelukt(w, b); } catch { /* stond niet in de ladder */ }
    }
    /* En de dode letter van DIE TAAK, met dezelfde bescherming. `ookNaamloos`
       staat alleen aan als in deze cyclus geen enkele taak van deze bron is
       mislukt: een dode letter van vóór het veld `taaksleutel` bestond, is
       niet aan een taak toe te rekenen en mag niet op het succes van een
       andere taak verdwijnen. */
    for (const t of geslaagdeTaken) {
      wisDodeLetter(o, t.bron, { taaksleutel: t.taaksleutel, ookNaamloos: !misluktteBronnen.has(t.bron) });
    }

    /* ---- 3a · DE DRIE SOORTEN OVERSLAG EN DE OPENSTAANDE DODE LETTERS ----
       Deze tellingen staan HIER en niet pas in het verslag, omdat het dashboard
       zijn `laatste_cyclus.oordeel` uit het object krijgt dat hieronder aan
       `draaiLagen()` wordt meegegeven. Stond het oordeel daar nog op
       "mislukkingen of niet", dan zou het dashboard PASS tonen voor een cyclus
       die het verslag FAIL noemt — twee beelden die uiteenlopen, en dat is
       precies wat bevinding 22 op het dashboard aanrichtte. */
    const storingen = {
      opgegeven: overgeslagen.filter((s) => s.soort === OVERSLAG.OPGEGEVEN),
      wachtend: overgeslagen.filter((s) => s.soort === OVERSLAG.LADDER),
      al_gedaan: overgeslagen.filter((s) => s.soort === OVERSLAG.AL_GEDAAN),
      /* NOG ACTUEEL STAAT IN `storingen` EN IS ER GEEN. Hij hoort hier omdat
         dit het vak is dat het dashboard en het verslag beide lezen, en
         `oordeelsredenen()` kijkt met opzet alleen naar `opgegeven` en
         `dode_letters`: een bron die volgens zijn register nog niet aan de orde
         is, mag een cyclus niet afkeuren. */
      nog_actueel: overgeslagen.filter((s) => s.soort === OVERSLAG.NOG_ACTUEEL),
      dode_letters: dodeLetters(o),
    };
    const profielfouten = uitkomsten.flatMap((u) => u.profielen?.fouten || []);
    /* DE LICENTIEWIJZIGINGEN VAN DEZE CYCLUS, en de WACHTSTAND die er al
       stond. Twee aparte lijsten: de eerste is wat deze ronde heeft gezien, de
       tweede is wat nog op een mens wacht — ook van een vorige ronde. Zonder
       die tweede zou de poort precies één cyclus dicht staan. */
    const licentiewijzigingen = uitkomsten.map((u) => u.licentiewijziging).filter(Boolean);
    const licentiewacht = licentiewachtstand(o);
    /* Het voorlopige oordeel: alles behalve de lagen, want die hebben nog niet
       gedraaid. Dezelfde functie als het eindoordeel — niet een tweede regel
       ernaast, want een tweede implementatie wordt de zwakste. */
    const redenenVoorDeLagen = oordeelsredenen({
      mislukkingen, profielfouten, storingen, slotKwijt, licentiewacht,
    });

    /* ---- 3b · de vier afgeleide lagen die §34 na de profielen noemt ----
       NA ALLE BRONTAKEN en één keer, niet per bron. De reden staat in de kop van
       `lagen.mjs`: de kandidatenlijst en de Authority-producten zijn landelijke
       artefacten en het dashboard is één beeld over alles. */
    let lagen = null;
    const schakel = lagenschakelaar(
      afgeleideLagen && typeof afgeleideLagen === 'object' ? afgeleideLagen : {}
    );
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
        /* DE LADDER ZOALS HIJ NU IN HET GEHEUGEN STAAT, in de vorm van
           `retrystaat.json`. De dashboardlaag berekent hieruit het moment van
           de volgende geplande synchronisatie; zonder dit argument zou zij
           alleen de frequentie kennen en een ingeplande herkansing missen.
           Hij gaat als DATA mee en niet als het wachtrijobject: dat object
           draagt Maps, en een Map overleeft `JSON.stringify` niet. */
        ladder: { rij: [...w.rij.values()], opgegeven: [...w.opgegeven.values()] },
        /* DE SCHAKELAAR EN NIET HET RUWE OBJECT. Een deelobject rechtstreeks
           doorgeven verving de standaardparameter van `draaiLagen()` volledig
           en zette daarmee ALLE vier de lagen uit. Zie `lagenschakelaar()`. */
        lagen: schakel.proxy,
        /* DEZELFDE VLAG VOOR BEIDE AFGELEIDE SCHRIJFACTIES onder `data/`: de
           herbouwketen van §35 en het bewaren van een herberekend
           gebiedsprofiel. Eén begrip — mag deze cyclus afgeleide bestanden in
           de repositoriewortel bijwerken — en dus niet twee schakelaars die
           uiteen kunnen lopen. */
        geografieSchrijven: herbouwUitvoeren,
        /* DE OPVOLGRONDE HEEFT EEN EIGEN VLAG EN LEENT DIE VAN DE HERBOUW NIET
           — G-d9b84a50. `herbouwUitvoeren` gaat over afgeleide BESTANDEN in de
           repositoriewortel; dit gaat over commerciële acties die afgaan en in
           een dossier worden geboekt. Eén vlag voor beide zou betekenen dat wie
           de afgeleide datasets wil bijwerken, ongemerkt ook de opvolging laat
           afgaan. */
        opvolgingUitvoeren,
        opvolgadapters,
        opvolgOntvangerBron,
        haken,
        log,
        cyclus: {
          cyclus: cyclusId,
          oordeel: redenenVoorDeLagen.length ? 'FAIL' : 'PASS',
          oordeel_waarom: redenenVoorDeLagen,
          duur_ms: Date.now() - gestart,
          aangeboden,
          mislukkingen,
          /* DEZE DRIE TELLINGEN REIZEN MEE. De eerste twee staan sinds deze
             ronde ook in `dashboardstaat.json` onder
             `synchronisatie.laatste_cyclus`; `openstaande_dode_letters` staat
             daar niet als getal omdat `synchronisatie.dode_letters` de volle
             LIJST al draagt, en twee tellingen van hetzelfde lopen uiteen zodra
             er één wordt bijgewerkt. */
          overgeslagen_opgegeven: storingen.opgegeven.length,
          overgeslagen_wachtend: storingen.wachtend.length,
          /* EN DE VIERDE, zodat op het dashboard te zien is dat een bron niet
             is opgehaald omdat hij volgens zijn register nog actueel was en
             niet omdat er iets mis was. */
          overgeslagen_nog_actueel: storingen.nog_actueel.length,
          openstaande_dode_letters: storingen.dode_letters.length,
          verzoeken_naar_buiten: uitkomsten.reduce((n, u) => n + (u.verzoeken || 0), 0),
          profielen_herberekend: uitkomsten.reduce((n, u) => n + (u.profielen?.herberekend || 0), 0),
        },
      });
    }

    /* ---- 4 · afsluiten: staat en ladder vastleggen ---- */
    bewaarStaat(staat, o.werkmap);
    bewaarLadder(o, w);

    /* WELKE LAGEN ZIJN GEVRAAGD EN WELKE HEBBEN GEDRAAID. Beide getallen komen
       uit een meting: de gevraagde namen uit de sleutels die `draaiLagen()`
       werkelijk heeft opgevraagd, de gedraaide uit wat hij heeft teruggegeven.
       Een laag die is gevraagd en niet heeft gedraaid, is daarmee te NOEMEN in
       plaats van te verzwijgen — en dat was bevinding 23: nul van de vier
       lagen gedraaid, geen enkele momentopname op schijf, geen
       `dashboardstaat.json`, en een verslag met `lagen_niet_gedraaid: null` en
       oordeel PASS. */
    const gevraagdAan = [...schakel.gelezen].filter(([, aan]) => aan).map(([naam]) => naam);
    const gevraagdUit = [...schakel.gelezen].filter(([, aan]) => !aan).map(([naam]) => naam);
    const gedraaid = lagen ? Object.keys(lagen) : [];
    const stilNietGedraaid = gevraagdAan.filter((naam) => !gedraaid.includes(naam));

    const geeindigd = Date.now();
    const verslag = {
      cyclus: cyclusId,
      werkmap: o.werkmap,
      trigger: trigger || null,
      /* HEEFT DEZE CYCLUS GEDRAAID? Een eigen veld en geen derde
         oordeelswaarde, zodat geen enkele bestaande lezer van `oordeel` een
         waarde ziet die hij niet kent. */
      gedraaid: true,
      slot: {
        gehouden: true,
        token: slotpoging.token,
        overgenomen: slotpoging.overgenomen,
        /* De lease is tijdens de cyclus kwijtgeraakt als dit niet leeg is; dan
           liep er mogelijk een tweede cyclus en is het oordeel ROOD. */
        kwijtgeraakt: slotKwijt,
      },
      gestart: new Date(gestart).toISOString(),
      geeindigd: new Date(geeindigd).toISOString(),
      duur_ms: geeindigd - gestart,
      echt,
      /* §35 HEEFT TWEE GEVALLEN, EN DIT VELD ZEGT WELK. Altijd aanwezig, ook
         bij een gewone cyclus: een veld dat alleen bij de ene modus bestaat,
         leest bij de andere als `undefined` en dus als "onbekend". */
      volledige_herverwerking: Boolean(volledig),
      herstel: hersteld,
      aangeboden,
      overgeslagen,
      afgewezen,
      uitkomsten,
      mislukkingen,
      /* DE DRIE SOORTEN OVERSLAG APART GETELD. Dit zijn de getallen die in het
         oordeel meewegen; `overgeslagen` blijft de volle lijst. Zij zijn vóór
         de lagen geteld, zodat het dashboard hetzelfde oordeel krijgt als dit
         verslag. */
      storingen,
      /* DE LICENTIEKANT, twee lijsten. `licentiewijzigingen` is wat DEZE cyclus
         zag; `licentiewachtstand` is wat op een akkoord van een mens wacht, ook
         uit een vorige ronde. */
      licentiewijzigingen,
      licentiewachtstand: licentiewacht,
      /* De statistiek van de BESTAANDE wachtrij, onveranderd overgenomen. Dit is
         de rij die het werk heeft gedaan; zijn eigen tellers zijn de meting. */
      wachtrij: rij.toestand(),
      tempo: tp.toestand(),
      ladder: uitzonderingen(w, Date.now()),
      dode_letters: dodeLetters(o).length,
      verzoeken_naar_buiten: uitkomsten.reduce((n, u) => n + (u.verzoeken || 0), 0),
      profielen_herberekend: uitkomsten.reduce((n, u) => n + (u.profielen?.herberekend || 0), 0),
      profielen_overgeslagen: uitkomsten.reduce((n, u) => n + (u.profielen?.overgeslagen || 0), 0),
      profielfouten,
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
      lagen_gevraagd: gevraagdAan,
      lagen_uitgezet: gevraagdUit,
      lagen_gedraaid: gedraaid,
    };
    verslag.lagen_niet_gedraaid = laagoordeel({
      afgeleideLagen, gevraagdAan, gevraagdUit, gedraaid, stilNietGedraaid,
    });
    const laagfouten = lagen ? Object.values(lagen).filter((l) => l && l.ok === false) : [];
    verslag.laagfouten = laagfouten.map((l) => ({ laag: l.laag, waarom: l.waarom }));

    /* ====================================================================
       IS DIT EEN VOLLE CYCLUS GEWEEST? EN IS DE AUTHORITY ECHT VERVERST?
       --------------------------------------------------------------------
       G-d9c5bd42. Bevinding 23 ging over het DEELOBJECT dat per ongeluk alle
       vier de lagen uitzette; dat is gerepareerd met `lagenschakelaar()`. Wat
       daarna overbleef is dit: een cyclus met `{ authority: false }` draait de
       drie andere lagen, heet PASS, en niets in het verslag zegt
       MACHINELEESBAAR dat de Authority-producten niet zijn ververst. Een lezer
       die `oordeel === 'PASS'` ziet, concludeert dat zij dat wél zijn — en
       AUTH-01 tot AUTH-03 hangen daaraan.

       PASS BLIJFT PASS. Een aanroeper die een laag uitzet, maakt een keuze; de
       storingstoetsen hebben die keuze nodig en §5 verbiedt het weghalen van
       bestaande functionaliteit. Wat erbij komt is een MEETWAARDE naast het
       oordeel, zodat een deelcyclus van een volle cyclus te onderscheiden is
       zonder een tekstveld te hoeven ontleden.

       `authority_verversd` KOMT UIT DE LAAG ZELF en niet uit een eigen
       administratie: `lagen.authority.ok`. Een tweede telling van hetzelfde
       loopt uiteen zodra er één wordt bijgewerkt.
       ================================================================== */
    verslag.authority_verversd = Boolean(lagen?.authority?.ok);
    const nietVolledig = [];
    if (!afgeleideLagen) {
      nietVolledig.push('afgeleideLagen stond uit: geen geografie, geen seo, geen authority, geen dashboard');
    } else {
      if (gevraagdUit.length) nietVolledig.push(`uitgezette laag/lagen: ${gevraagdUit.join(', ')}`);
      if (stilNietGedraaid.length) nietVolledig.push(`gevraagd maar niet gedraaid: ${stilNietGedraaid.join(', ')}`);
      if (!gedraaid.length) nietVolledig.push('er heeft geen enkele afgeleide laag gedraaid');
      if (laagfouten.length) nietVolledig.push(`mislukte laag/lagen: ${laagfouten.map((l) => l.laag).join(', ')}`);
    }
    verslag.volledig = nietVolledig.length === 0;
    verslag.volledig_waarom = nietVolledig.length ? nietVolledig.join(' · ') : null;

    /* ====================================================================
       HET OORDEEL, EN HET WEEGT NU OOK WAT ER NIET IS GEDAAN.
       --------------------------------------------------------------------
       De oude regel was `mislukkingen === 0 && profielfouten === 0 &&
       laagfouten === 0`. Daarin kwamen `overgeslagen` en `dode_letters` niet
       voor. Gemeten gevolg: met alle vijf de bronnen op de opgegeven-lijst
       bood de cyclus NUL taken aan, had dus nul mislukkingen, en heette PASS
       met exitcode 0 — vier lagen OK, dashboard `laatste_cyclus.oordeel PASS`.
       Idem na één HTTP 500: vijf minuten lang PASS met een dode letter op
       schijf.

       WAAROM DE OPGEGEVEN-LIJST ALTIJD ROOD IS en de ladder niet apart. Een
       bron die is OPGEGEVEN heeft al zijn pogingen verbruikt; daar komt hij
       niet uit zonder een mens. Een bron die WACHT is een gepland uitstel —
       maar hij wacht omdat hij net is mislukt, en die mislukking staat als
       OPENSTAANDE DODE LETTER op schijf. Die dode letter is hier de maat, en
       dat is met opzet één maat en niet twee: zodra een volgende poging slaagt,
       wist hij zijn eigen dode letter en wordt het oordeel groen zonder dat er
       een tweede teller op nul hoeft.

       ELKE REDEN KOMT IN `oordeel_waarom`, altijd, ook als de lijst leeg is.
       Een oordeel zonder reden laat de lezer zoeken.
       ==================================================================== */
    const redenen = oordeelsredenen({
      mislukkingen,
      profielfouten,
      laagfouten,
      storingen,
      slotKwijt,
      /* DE WACHTSTAND WORDT HIER OPNIEUW GELEZEN, want `verwerkBron()` kan er
         tijdens deze cyclus een hebben bijgezet. */
      licentiewacht: licentiewachtstand(o),
      afgeleideLagen,
      gevraagdAan,
      gedraaid,
      stilNietGedraaid,
    });
    verslag.oordeel_waarom = redenen;
    verslag.oordeel = redenen.length ? 'FAIL' : 'PASS';

    if (trigger) {
      bewaarTrigger(o, trigger, {
        cyclus: cyclusId, oordeel: verslag.oordeel, geeindigd: verslag.geeindigd, duur_ms: verslag.duur_ms,
      });
    }
    journaliseer(o, REGEL.CYCLUS_EINDE, {
      cyclus: cyclusId,
      duur_ms: verslag.duur_ms,
      oordeel: verslag.oordeel,
      waarom: redenen,
      aangeboden: aangeboden.length,
      mislukt: mislukkingen.length,
      overgeslagen_opgegeven: verslag.storingen.opgegeven.length,
      overgeslagen_wachtend: verslag.storingen.wachtend.length,
      dode_letters: verslag.storingen.dode_letters.length,
      verzoeken: verslag.verzoeken_naar_buiten,
      profielen_herberekend: verslag.profielen_herberekend,
      lagen_mislukt: laagfouten.map((l) => l.laag),
      lagen_gedraaid: gedraaid,
      volledige_herverwerking: verslag.volledige_herverwerking,
      volledig: verslag.volledig,
      authority_verversd: verslag.authority_verversd,
    });
    return verslag;
  }
}

/**
 * ELKE REDEN WAAROM EEN CYCLUS NIET GROEN IS, op één plek.
 *
 * Deze functie wordt TWEE KEER aangeroepen in één cyclus: één keer vóór de
 * afgeleide lagen, om het dashboard hetzelfde oordeel te geven als het
 * eindverslag, en één keer erna met de laaguitkomsten erbij. Twee keer dezelfde
 * regels naast elkaar opschrijven zou betekenen dat het dashboard en het
 * verslag uiteenlopen zodra er een reden bij komt — en een tweede implementatie
 * naast een bestaande wordt de zwakste, want hij erft geen verbetering.
 *
 * De lijst is LEEG bij PASS. Dat is met opzet geen `null`: een lezer die
 * `redenen.length` doet, moet niet eerst hoeven weten of het veld bestaat.
 */
function oordeelsredenen({
  mislukkingen = [],
  profielfouten = [],
  laagfouten = [],
  storingen = { opgegeven: [], wachtend: [], dode_letters: [] },
  slotKwijt = [],
  licentiewacht = [],
  afgeleideLagen = null,
  gevraagdAan = [],
  gedraaid = [],
  stilNietGedraaid = [],
} = {}) {
  const redenen = [];
  if (mislukkingen.length) {
    redenen.push(`${mislukkingen.length} taak/taken mislukt: `
      + `${mislukkingen.map((m) => m.taaksleutel || m.bron).join(', ')}`);
  }
  if (profielfouten.length) redenen.push(`${profielfouten.length} profielfout(en)`);
  if (laagfouten.length) redenen.push(`afgeleide laag mislukt: ${laagfouten.map((l) => l.laag).join(', ')}`);
  if (storingen.opgegeven.length) {
    redenen.push(`${storingen.opgegeven.length} taak/taken overgeslagen omdat de bron op de `
      + `opgegeven-lijst staat (${[...new Set(storingen.opgegeven.map((s) => s.bron))].join(', ')}); `
      + 'daar komt hij niet uit zonder een mens');
  }
  if (storingen.dode_letters.length) {
    redenen.push(`${storingen.dode_letters.length} openstaande dode letter(s): `
      + `${[...new Set(storingen.dode_letters.map((d) => d.taaksleutel || d.bron))].join(', ')}`);
  }
  if (slotKwijt.length) {
    redenen.push(`het slot op de werkmap is tijdens deze cyclus kwijtgeraakt `
      + `(${slotKwijt.map((x) => x.reden).join(', ')}); er kan een tweede cyclus hebben gelopen`);
  }
  /* EEN OPEN LICENTIEWACHTSTAND IS ALTIJD ROOD, en dat is dezelfde regel als
     bij de opgegeven-lijst: daar komt hij niet uit zonder een mens. De
     wachtstand is de publicatiepoort — `storingen.test.mjs::'een rode poort
     publiceert niet'` legt vast dat een rode cyclus niets uitgeeft. Zou een
     gewijzigd gebruiksrecht alleen de ÉNE cyclus rood maken waarin het werd
     gezien, dan was de volgende ronde groen en zou de nieuwe voorwaarde stil
     in een klantdocument belanden. */
  if (licentiewacht.length) {
    redenen.push(`${licentiewacht.length} licentiewachtstand(en) open: `
      + `${licentiewacht.map((x) => `${x.taaksleutel} ${x.stand} (${x.was || 'geen'} → ${x.nu || 'geen'})`).join(', ')}`
      + '; een gewijzigd gebruiksrecht vraagt een akkoord van een mens voordat deze bron weer '
      + 'mag worden uitgegeven');
  }
  /* NUL LAGEN TERWIJL ER OM LAGEN IS GEVRAAGD. `gevraagdAan.length` staat er
     met opzet bij: een aanroeper die alle vier de lagen expliciet uitzet, heeft
     hetzelfde gezegd als `afgeleideLagen: false` en dat is een keuze. Nul lagen
     terwijl er WEL om lagen is gevraagd, is een defect. */
  if (afgeleideLagen && gevraagdAan.length && gedraaid.length === 0) {
    redenen.push(`er is om de lagen ${gevraagdAan.join(', ')} gevraagd en er heeft geen enkele gedraaid`);
  }
  if (stilNietGedraaid.length) redenen.push(`gevraagde laag niet gedraaid: ${stilNietGedraaid.join(', ')}`);
  return redenen;
}

/** Welke lagen zijn NIET gedraaid, en waarom — in één tekst of null. */
export function laagoordeel({
  afgeleideLagen, gevraagdAan = [], gevraagdUit = [], gedraaid = [], stilNietGedraaid = [],
}) {
  if (!afgeleideLagen) {
    return 'afgeleideLagen stond uit; de geografische herberekening, de SEO-kandidaten, de '
      + 'Authority-producten en de dashboardstatussen zijn NIET GEDRAAID';
  }
  const stukken = [];
  if (gevraagdUit.length) stukken.push(`met opzet uitgezet door de aanroeper: ${gevraagdUit.join(', ')}`);
  if (stilNietGedraaid.length) {
    stukken.push(`GEVRAAGD MAAR NIET GEDRAAID: ${stilNietGedraaid.join(', ')} — dit is een defect en geen keuze`);
  }
  if (!gedraaid.length && !gevraagdAan.length) {
    stukken.push('draaiLagen() heeft geen enkele laagnaam opgevraagd; de lagenlijst is leeg');
  }
  return stukken.length ? stukken.join(' · ') : null;
}

/**
 * HET VERSLAG VAN EEN CYCLUS DIE NIET HEEFT GEDRAAID.
 *
 * Dezelfde sleutels als een gewoon verslag, want `cli.mjs::drukVerslag()` en de
 * dashboardlaag lezen er een handvol zonder te vragen of de cyclus heeft
 * gedraaid. De lege wachtrij en de tempotoestand komen uit de ECHTE klassen en
 * niet uit een met de hand geschreven object met dezelfde velden: een tweede
 * vorm naast een bestaande loopt uiteen zodra er een teller bij komt.
 */
function verslagZonderCyclus({
  o, cyclusId, echt, gestart, grenzen, tp, nu, trigger, slot, waarom, triggerAlGedaan = null,
}) {
  const leeg = new Wachtrij(() => {
    throw new Error('deze wachtrij heeft nooit een taak gekregen; de cyclus is niet gedraaid');
  }, { ...GRENZEN, ...grenzen });
  const geeindigd = Date.now();
  const verslag = {
    cyclus: cyclusId,
    werkmap: o.werkmap,
    trigger: trigger || null,
    gedraaid: false,
    slot,
    trigger_al_gedaan: triggerAlGedaan,
    gestart: new Date(gestart).toISOString(),
    geeindigd: new Date(geeindigd).toISOString(),
    duur_ms: geeindigd - gestart,
    echt,
    /* GEEN HERSTEL. Dat is de hele winst: `herstel()` mag niet lopen zonder
       slot, want hij verklaart elk stagebestand wees en elke lopende taak
       onderbroken. */
    herstel: {
      weesstages: [], weesafgeleiden: [], teruggevallen: [], taken: [],
      waarom: 'NIET GEDRAAID: herstel() loopt alleen met het slot in de hand',
    },
    aangeboden: [],
    overgeslagen: [],
    afgewezen: [],
    uitkomsten: [],
    mislukkingen: [],
    storingen: {
      opgegeven: [], wachtend: [], al_gedaan: [], dode_letters: dodeLetters(o),
    },
    /* DEZE CYCLUS ZAG NIETS, dus geen wijzigingen — maar de WACHTSTAND die er
       al stond, staat er nog en hoort gelezen te kunnen worden. */
    licentiewijzigingen: [],
    licentiewachtstand: licentiewachtstand(o),
    wachtrij: leeg.toestand(),
    tempo: tp.toestand(),
    ladder: uitzonderingen(laadLadder(o), nu),
    dode_letters: dodeLetters(o).length,
    verzoeken_naar_buiten: 0,
    profielen_herberekend: 0,
    profielen_overgeslagen: 0,
    profielfouten: [],
    lagen: null,
    lagen_gevraagd: [],
    lagen_uitgezet: [],
    lagen_gedraaid: [],
    lagen_niet_gedraaid: `de cyclus is niet gedraaid: ${waarom}`,
    laagfouten: [],
    /* DEZELFDE VELDEN ALS EEN GEWOON VERSLAG, met de enige waarde die hier
       waar is. Een lezer die `volledig` of `authority_verversd` opvraagt, mag
       hier geen `undefined` krijgen: een afwezige waarde leest als waarde
       (valkuil 4), en `undefined` is in een `if` hetzelfde als `false` maar in
       een `=== false` niet. */
    volledige_herverwerking: false,
    volledig: false,
    volledig_waarom: `de cyclus is niet gedraaid: ${waarom}`,
    authority_verversd: false,
  };
  /* EEN TRIGGER DIE AL GESLAAGD WAS, IS GEEN FOUT. Dan is het bewaarde oordeel
     het antwoord: de ronde is gedaan, en dat opnieuw doen zou dubbele
     gegevensverwerking zijn. In elk ander geval heeft deze aanroep zijn werk
     NIET gedaan en is dat FAIL. */
  verslag.oordeel = triggerAlGedaan ? triggerAlGedaan.oordeel : 'FAIL';
  verslag.oordeel_waarom = triggerAlGedaan ? [] : [waarom];
  journaliseer(o, REGEL.CYCLUS_EINDE, {
    cyclus: cyclusId,
    duur_ms: verslag.duur_ms,
    oordeel: verslag.oordeel,
    gedraaid: false,
    waarom: [waarom],
    aangeboden: 0,
    mislukt: 0,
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
  const {
    o, g, staat, tp, reg, haken, nu, herberekenProfielen, volledig = false, herbouwUitvoeren = false, cyclusId,
  } = ctx;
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

  /* ---- d2 · DE LICENTIE, als eigen geval ----
     Dit staat VOOR de bevestiging, zodat de wachtstand er is ook als het
     proces tussen de bevestiging en het cyclus-einde wegvalt — dezelfde reden
     waarom `zetDodeLetter()` meteen schrijft (bevinding B4). De versie wordt
     wél bevestigd: de dataset zelf is geldig en de historie hoort te bestaan.
     Wat dicht gaat, is de PUBLICATIE ervan, en dat is het rode cyclusoordeel
     plus de wachtstand. */
  const lic = v.licentie || null;
  let licentiewijziging = null;
  if (lic && (lic.stand === LICENTIE.GEWIJZIGD || lic.stand === LICENTIE.VERDWENEN)) {
    licentiewijziging = {
      taaksleutel: sleutel, bron: taak.bron, stand: lic.stand,
      was: lic.was, nu: lic.nu, velden: lic.velden, waarom: lic.waarom,
    };
    zetLicentiewachtstand(o, licentiewijziging);
    journaliseer(o, REGEL.LICENTIE_GEWIJZIGD, {
      cyclus: cyclusId, bron: taak.bron, taaksleutel: sleutel,
      stand: lic.stand, was: lic.was, nu: lic.nu, waarom: lic.waarom,
    });
  }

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
  /* DE DERDE REDEN OM TE REKENEN, en zij is een EXPLICIETE OPDRACHT en geen
     gevolgtrekking: een volledige herverwerking (§35). Zij staat vooraan in de
     voorwaarde omdat zij de twee andere redenen overbodig maakt — niet omdat
     zij hen overschrijft. */
  const teHerberekenen = (volledig || bronGewijzigd) ? raak.ids : nooitBerekend;

  if (bronGewijzigd) {
    journaliseer(o, REGEL.WIJZIGING, {
      cyclus: cyclusId, bron: taak.bron, aard: v.aard, samenvatting: vatSamen(v),
      nieuw: v.nieuw?.length ?? null, veranderd: v.veranderd?.length ?? null, verdwenen: v.verdwenen?.length ?? null,
      oneens,
      volledige_herverwerking: volledig,
    });
  } else {
    journaliseer(o, REGEL.ONGEWIJZIGD, {
      cyclus: cyclusId, bron: taak.bron, hash: stage.hash, aard: v.aard, waarom: v.waarom,
      profielen_herberekend_omdat_nooit_berekend: nooitBerekend.length,
      /* ZONDER DIT VELD IS EEN HERVERWERKINGSRONDE NIET TE VERANTWOORDEN. De
         uitkomst — elk geraakt profiel opnieuw berekend — is gelijk aan die
         van een bronwijziging die er niet was. */
      volledige_herverwerking: volledig,
      profielen_herberekend_omdat_volledig: volledig ? raak.ids.length : 0,
    });
  }

  /* ==========================================================================
     f-BIS · DE HERBOUWKETEN UITVOEREN — §35, CACHE-INVALIDATIE
     --------------------------------------------------------------------------
     TOT 5 DECEMBER 2026 STOND HIER ALLEEN HET JOURNAAL HIERBOVEN: de stappen
     werden GEMELD en door niemand gedraaid, en het gemeten gevolg was dat de
     afgeleide bestanden na een bronwijziging op de oude gegevens bleven staan
     tot een mens de keten draaide.

     RONDE 0 GAAT ER MET OPZET AF. Dat zijn de PRODUCENTEN van de dataset — de
     `haal-*.mjs`-scripts. Die opnieuw laten draaien is een verversing van de
     bron en geen herbouw van een afgeleide, en het zou een ronde verzoeken
     naar een derde kosten binnen een cyclus die de bron net heeft opgehaald.
     `herbouwketen()` houdt ze om dezelfde reden uit de benedenstroom.

     EN ALLEEN BIJ EEN WIJZIGING. `plan.stappen` is al leeg wanneer de
     inhoudshash gelijk is; `bronGewijzigd` is de tweede grendel, zodat een
     ronde waarin alleen de integratiestaat het oneens was geen keten draait.
     ====================================================================== */
  const herbouwstappen = plan.stappen.filter((s) => (s.ronde ?? 0) > 0);
  const herbouw = voerHerbouwUit(herbouwstappen, {
    uitvoeren: Boolean(herbouwUitvoeren && bronGewijzigd),
    haak: (regel) => {
      /* EEN DROOGLOOP IS GEEN GEBEURTENIS en komt dus niet in het journaal.
         Een regel die zegt dat er niets is gebeurd, leest later als een
         uitvoering die er geen was. */
      if (regel.stand === STAPSTAND.DROOG) return;
      const soort = regel.stand === STAPSTAND.MISLUKT
        ? REGEL.HERBOUW_MISLUKT
        : (regel.stand === STAPSTAND.GEWEIGERD || regel.stand === STAPSTAND.NIET_GEDRAAID
          ? REGEL.HERBOUW_GEWEIGERD
          : REGEL.HERBOUW_UITGEVOERD);
      journaliseer(o, soort, {
        cyclus: cyclusId, bron: taak.bron, taaksleutel: sleutel,
        script: regel.script, stand: regel.stand, ververst: regel.ververst || [],
        doelen: regel.doelen || [], duur_ms: regel.duur_ms ?? null,
        teruggezet: regel.teruggezet || null, verlies: regel.verlies || null,
        waarom: regel.waarom || null,
      });
    },
  });

  /* ---- g · alleen de geraakte profielen herberekenen ---- */
  const profielen = {
    geraakt: raak.ids.length,
    te_herberekenen: teHerberekenen.length,
    nooit_berekend: nooitBerekend.length,
    bron_gewijzigd: bronGewijzigd,
    volledige_herverwerking: volledig,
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
      /* DE UITVOERING NAAST HET PLAN, en nooit in plaats daarvan. Wie alleen
         `stappen` leest, ziet wat er zou moeten; wie `herbouw` leest, ziet wat
         er is gebeurd en met welk gevolg per afgeleid bestand. */
      herbouw,
    },
    profielen,
    versies: versies(o, sleutel).length,
    oneens,
    /* HET LICENTIEOORDEEL REIST MEE, altijd, en `licentiewijziging` is `null`
       als er geen is. Een veld dat alleen bij een wijziging bestaat, leest bij
       een gewone ronde als `undefined` en dus als "niet gemeten". */
    licentie: lic,
    licentiewijziging,
  };
}

export { AARD, taakregister, opslag, herstel, wachttijdMs };
