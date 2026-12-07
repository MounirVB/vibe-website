/* ============================================================================
   ACTUALISATIE — CACHE-INVALIDATIE PER BRON
   ----------------------------------------------------------------------------
   DATA-04. Eén eis stuurt dit hele bestand: een gewijzigde bron mag alleen de
   rapportages invalideren die hem GEBRUIKEN. Niet alles.

   Waarom dat geen detail is. De engine maakt per adres een rapportage, en de
   SEO-keten maakt er duizenden. Wie bij elke bronwijziging alles hergenereert,
   bouwt een systeem waarvan de onderhoudslast meegroeit met het aantal
   rapportages — en dat is het moment waarop niemand de 3DBAG meer durft te
   verversen. De test `10.000 rapportages, 12 geraakt` staat er daarom als
   harde eis en niet als netheid: hij meet hoeveel rapportages er zijn
   BEZOCHT, niet hoe lang het duurde. Een tijdmeting is op een drukke machine
   groen zonder iets te bewijzen.

   DRIE BESLISSINGEN DIE HIER IN CODE STAAN

   1. WIJZIGING MEET JE OP INHOUD, NIET OP EEN TIJDSTEMPEL. `opgehaald`,
      `ophaaldatum` en `bron_datum` gaan uit de hash. Anders invalideert een
      herhaalde ophaalronde met exact dezelfde gegevens alles, en dat is de
      lineaire groei via de achterdeur. Dezelfde val staat al in
      `engine.mjs::dataversie()` gedocumenteerd.

   2. VERS IS NIET HETZELFDE ALS GEWIJZIGD. Een geslaagde synchronisatie met
      identieke inhoud verzet wél de actualiteitsklok en invalideert NIETS.

   3. EEN PERMANENTE FOUT WORDT NIET OPNIEUW GEPROBEERD. Exponentiële backoff
      op een 401 of een licentieweigering is zes nutteloze verzoeken en een
      storing die daarna nog steeds niemand heeft gezien. Die gaat direct naar
      de opgegeven-lijst, met zijn reden.
   ========================================================================== */
import { createHash } from 'node:crypto';
import { MODULES } from './modules.mjs';
import { sleutelVoor } from './licentiepoort.mjs';
import {
  bron, bronsleutels, bronnenVoorModule, isVerouderd, ouderdomDagen,
  meldGeslaagd, statusVan, FOUTSOORT, GEVOLG,
} from './integratiebeheer.mjs';

/* ============================================================== inhoudshash */

/**
 * Velden die NIETS over de inhoud zeggen en dus buiten de hash blijven.
 *
 * `opgehaald` zet elke adapter op de dag van ophalen (`omhulsel()` in
 * bronnen.mjs). Zou die meetellen, dan is elke bron elke dag "gewijzigd" en
 * invalideert elke nacht de hele voorraad rapportages — terwijl de BAG
 * hetzelfde bouwjaar teruggaf. `bron_datum` en `ophaaldatum` doen hetzelfde
 * voor de gecommitte bewijsbestanden.
 */
export const VLUCHTIGE_VELDEN = [
  'opgehaald', 'ophaaldatum', 'bron_datum', 'gemeten_op', 'tijdstempel',
  'generatiedatum', '_generatiedatum',
];

const VLUCHTIG = new Set(VLUCHTIGE_VELDEN);

/* Een niet-eindig getal wordt door JSON.stringify een `null`, en dan is NaN
   niet meer te onderscheiden van "de bron weet het niet". Dat verschil doet
   ertoe: het eerste is een rekenfout, het tweede een geldige lege staat. */
function kaal(waarde) {
  if (typeof waarde === 'number' && !Number.isFinite(waarde)) return `NIET_EINDIG:${String(waarde)}`;
  if (Array.isArray(waarde)) return waarde.map(kaal);
  if (waarde && typeof waarde === 'object') {
    const uit = {};
    /* Gesorteerde sleutels. Twee adapters die dezelfde velden in een andere
       volgorde opbouwen, leveren dezelfde inhoud — en moeten dus dezelfde hash
       geven. Sleutelorde is geen gegeven. */
    for (const k of Object.keys(waarde).sort()) {
      if (VLUCHTIG.has(k)) continue;
      uit[k] = kaal(waarde[k]);
    }
    return uit;
  }
  return waarde;
}

/** De inhoudshash van een bronwaarde. Stabiel over sleutelorde en ophaaldatum. */
export function inhoudshash(waarde) {
  return `ih1-${createHash('sha256').update(JSON.stringify(kaal(waarde) ?? null)).digest('hex').slice(0, 16)}`;
}

/**
 * Is deze bronwaarde gewijzigd ten opzichte van de vorige hash?
 *
 * Een ONBEKENDE vorige hash is GEWIJZIGD. Dat is met opzet de voorzichtige
 * kant: een rapportage die nog nooit tegen deze bron is gebouwd, moet gebouwd
 * worden. Andersom zou een systeem dat na een herstart niets weet, ook niets
 * meer actualiseren.
 */
export function isGewijzigd(vorigeHash, nieuweWaarde) {
  const hash = inhoudshash(nieuweWaarde);
  return { gewijzigd: vorigeHash !== hash, hash, vorige: vorigeHash || null };
}

/* ============================================================ invalidatiegraaf */

/** bron → modules. De eerste helft van de graaf; staat vast in het register. */
export function invalidatiegraaf(bronsleutel) {
  const b = bron(bronsleutel);
  const modules = Object.entries(b.modules || {});
  return {
    bron: bronsleutel,
    modules: modules.map(([m]) => m),
    /* DEGRADEERT betekent dat de module GEREED blijft en inhoud verliest. Dat
       is nog steeds een ander document, dus ook die invalideert. Het verschil
       zit in de urgentie, niet in de noodzaak. */
    per_module: Object.fromEntries(modules),
    rapport_valt_om: b.gevolg === GEVOLG.RAPPORT_VALT_OM,
  };
}

/**
 * De index: modules → rapportages, omgekeerd opgeslagen.
 *
 * `perBron` is de hele truc. Zonder die omgekeerde lijst moet elke
 * bronwijziging alle rapportages langs om te vragen "gebruik jij deze bron?",
 * en dan is de kostprijs van een wijziging het aantal rapportages. Mét die
 * lijst is hij het aantal rapportages DAT DE BRON GEBRUIKT.
 */
export function nieuweIndex() {
  return { perBron: new Map(), perRapport: new Map() };
}

const MODULESLEUTELS = new Set(MODULES.map((m) => m.sleutel));

/**
 * Een rapportage aanmelden.
 *
 * TWEE MANIEREN, EN HET VERSCHIL DOET ERTOE.
 *
 *   - `bronnen` meegeven — de SCHERPE kant. Dit horen de bronnen te zijn die
 *     in dít document werkelijk een waarde hebben geleverd; `rapport.bronnen`
 *     van de engine is precies dat, en `sleutelsUitRapport()` zet het om.
 *   - `bronnen` weglaten — de BREDE kant. Dan volgen ze uit de modules via de
 *     graaf in het register, en dat is een overschatting: een
 *     gebiedsrapportage heeft `locatieprofiel` en zou daarmee de BAG krijgen,
 *     terwijl de engine voor een gebied geen verblijfsobject ophaalt.
 *
 * De brede kant invalideert dus te veel en nooit te weinig. Dat is de juiste
 * richting om in te falen — een rapportage die onnodig wordt herbouwd kost
 * rekentijd, een rapportage die onterecht blijft staan toont een oud getal.
 */
export function voegRapportageToe(index, id, { modules = [], bronnen = null, dataversie = null } = {}) {
  if (!id) throw new Error('een rapportage zonder id is niet te invalideren');
  for (const m of modules) {
    /* Een modulesleutel met een typefout zou nooit meer invalideren: hij staat
       in geen enkele graaf en valt dus stil weg. Dat moet hier knallen. */
    if (!MODULESLEUTELS.has(m)) {
      throw new Error(`rapportage ${id} noemt module '${m}', maar modules.mjs kent die niet`);
    }
  }
  const sleutels = bronnen || [...new Set(modules.flatMap((m) => bronnenVoorModule(m)))];
  for (const s of sleutels) bron(s);   // weigert een onbekende bron

  index.perRapport.set(id, {
    modules: new Set(modules),
    bronnen: new Set(sleutels),
    dataversie,
  });
  for (const s of sleutels) {
    if (!index.perBron.has(s)) index.perBron.set(s, new Set());
    index.perBron.get(s).add(id);
  }
  return index;
}

/**
 * De brug van een gerenderd rapport naar registersleutels.
 *
 * `rapport.bronnen` draagt LEESBARE namen ('PDOK BAG WFS (bag:pand)') en
 * uitsluitend bronnen die in dát document een waarde hebben geleverd. Het
 * omzetten naar registersleutels gaat door `sleutelVoor()` van de
 * licentiepoort — dezelfde tabel, want een tweede vertaaltabel zou binnen een
 * maand anders luiden dan de eerste.
 *
 * Een naam die `sleutelVoor()` niet kent, komt terug in `onbekend` en wordt
 * NIET stil weggelaten: een bron die nergens in de index staat, invalideert
 * nooit, en dan toont het rapport straks maanden een oud getal zonder dat
 * iemand het merkt.
 */
export function sleutelsUitRapport(rapport) {
  const modules = (rapport.modules || []).map((m) => m.sleutel).filter((s) => MODULESLEUTELS.has(s));
  const bronnen = [];
  const onbekend = [];
  for (const naam of rapport.bronnen || []) {
    const s = sleutelVoor(naam);
    /* `_eigen` en `_gebruiker` zijn geen bron: een eigen aanname en een door de
       aanvrager ingetypt gegeven hebben geen synchronisatie en dus geen
       invalidatie. */
    if (s && s.startsWith('_')) continue;
    if (!s) { onbekend.push(naam); continue; }
    if (!bronnen.includes(s)) bronnen.push(s);
  }
  return { modules, bronnen, onbekend, dataversie: rapport.dataversie || null };
}

/** Een rapportage afmelden; ook uit elke bronlijst, anders lekt de index. */
export function verwijderRapportage(index, id) {
  const r = index.perRapport.get(id);
  if (!r) return index;
  for (const s of r.bronnen) index.perBron.get(s)?.delete(id);
  index.perRapport.delete(id);
  return index;
}

/**
 * Welke rapportages raakt een wijziging in deze bron?
 *
 * `bezocht` is het meetpunt van de harde eis: het aantal rapportages dat deze
 * functie heeft aangeraakt. Dat getal moet gelijk zijn aan het aantal
 * rapportages dat de bron gebruikt, en onafhankelijk zijn van de voorraad.
 */
export function geraakteRapportages(index, bronsleutel) {
  const graaf = invalidatiegraaf(bronsleutel);
  const kandidaten = index.perBron.get(bronsleutel) || new Set();
  const ids = [];
  let bezocht = 0;
  for (const id of kandidaten) {
    bezocht += 1;
    const r = index.perRapport.get(id);
    if (!r) continue;
    /* Een rapportage die de bron in zijn lijst heeft maar GEEN van de modules
       die eraan hangen, verandert niet. Een gebiedsrapportage heeft geen
       `dak` en geen `gebouwkenmerken`; een 3DBAG-wijziging raakt haar dus niet,
       ook niet als iemand de bron breed heeft aangemeld.

       Hangt in het register nog GEEN module aan de bron, dan valt er niets te
       versmallen en nemen wij de brede kant: te veel invalideren kost
       rekentijd, te weinig laat een oud getal staan. */
    if (graaf.modules.length === 0 || graaf.modules.some((m) => r.modules.has(m))) ids.push(id);
  }
  return {
    bron: bronsleutel,
    modules: graaf.modules,
    ids,
    bezocht,
    overgeslagen: index.perRapport.size - bezocht,
    voorraad: index.perRapport.size,
  };
}

/**
 * De volle actualisatieslag voor één bron: hashen, vergelijken, en alleen bij
 * een echte wijziging de graaf aflopen.
 *
 * DE SHORT-CIRCUIT IS DE KERN. Bij gelijke inhoud wordt de index niet eens
 * aangeraakt — `bezocht` is dan 0, ook met tienduizend rapportages in de
 * voorraad. De actualiteitsklok wordt wél verzet, want de bron is opnieuw
 * bevestigd.
 */
export function actualiseer(index, staat, bronsleutel, waarde, { nu = Date.now() } = {}) {
  bron(bronsleutel);
  if (!staat || typeof staat !== 'object') {
    throw new Error('actualiseer() heeft een staat nodig (beginstaat()); zonder staat is er geen vorige hash om tegen te vergelijken');
  }
  const vorige = staat[bronsleutel]?.dataversie || null;
  const { gewijzigd, hash } = isGewijzigd(vorige, waarde);

  meldGeslaagd(staat, bronsleutel, { dataversie: hash, nu });

  if (!gewijzigd) {
    return {
      bron: bronsleutel, gewijzigd: false, hash, vorige,
      ids: [], bezocht: 0, voorraad: index.perRapport.size,
      waarom: 'de inhoudshash is gelijk; de bron is opnieuw bevestigd maar niet gewijzigd',
    };
  }
  return { ...geraakteRapportages(index, bronsleutel), gewijzigd: true, hash, vorige };
}

/* ====================================================== uitzonderingenwachtrij */

/**
 * De standaardinstelling van de backoff.
 *
 * `spreiding` staat op 0 zodat de wachttijden exact en dus toetsbaar zijn. In
 * productie hoort hij op bijvoorbeeld 0,2: zonder spreiding proberen al deze
 * bronnen na een netwerkstoring in dezelfde seconde opnieuw, en dan is de
 * tweede ronde een zelfgemaakte stormloop. De spreiding is DETERMINISTISCH uit
 * de bronsleutel afgeleid en niet toevallig — een toevallige backoff is niet
 * te toetsen, en een niet-getoetste retry is een retry waarvan niemand weet of
 * hij ooit stopt.
 */
export const WACHTRIJ_STANDAARD = {
  basis_ms: 60 * 1000,
  factor: 2,
  max_ms: 6 * 60 * 60 * 1000,
  max_pogingen: 6,
  spreiding: 0,
};

export function nieuweWachtrij(opties = {}) {
  const o = { ...WACHTRIJ_STANDAARD, ...opties };
  if (!(o.factor > 1)) throw new Error('een backoff met factor <= 1 loopt niet op en blijft dus eeuwig op de basistijd hameren');
  if (!(o.basis_ms > 0)) throw new Error('basis_ms moet groter dan nul zijn');
  if (!(o.max_pogingen >= 1)) throw new Error('max_pogingen moet minstens 1 zijn, anders wordt er nooit geprobeerd');
  return { opties: o, rij: new Map(), opgegeven: new Map() };
}

/** Een deterministische fractie in [0,1) uit een sleutel. */
function fractieVan(sleutel) {
  const h = createHash('sha256').update(String(sleutel)).digest();
  return h.readUInt32BE(0) / 2 ** 32;
}

/**
 * De wachttijd vóór poging `poging`. Poging 1 wacht de basistijd, daarna maal
 * de factor, met een plafond — zonder plafond staat poging 20 op elf dagen en
 * is de wachtrij in de praktijk een prullenbak.
 */
export function wachttijdMs(poging, opties = WACHTRIJ_STANDAARD, sleutel = '') {
  const o = { ...WACHTRIJ_STANDAARD, ...opties };
  const ruw = o.basis_ms * o.factor ** Math.max(0, poging - 1);
  const basis = Math.min(o.max_ms, ruw);
  if (!o.spreiding) return basis;
  return Math.round(basis * (1 + o.spreiding * fractieVan(sleutel)));
}

/**
 * Een mislukte synchronisatie in de wachtrij zetten.
 *
 * Een PERMANENTE fout gaat direct naar `opgegeven`. Een al wachtende bron
 * wordt NIET teruggezet naar poging 1 — dat zou de backoff uitschakelen en de
 * bron voor altijd op de basistijd laten hameren.
 */
export function zetInWachtrij(wachtrij, { bron: sleutel, waarom, soort = FOUTSOORT.TIJDELIJK, nu = Date.now() } = {}) {
  bron(sleutel);
  if (!waarom) throw new Error(`zetInWachtrij(${sleutel}) zonder reden: een uitzondering zonder reden is niet te beoordelen`);
  if (!Object.hasOwn(FOUTSOORT, soort)) {
    throw new Error(`'${soort}' is geen FOUTSOORT; bekend zijn ${Object.keys(FOUTSOORT).join(' en ')}`);
  }

  if (soort === FOUTSOORT.PERMANENT) {
    wachtrij.opgegeven.set(sleutel, {
      bron: sleutel, waarom, soort, pogingen: 0, sinds: nu,
      opgegeven_waarom: 'permanente fout: opnieuw proberen verandert niets. Dit vraagt een mens — een sleutel, een brief of een adapterwijziging.',
    });
    wachtrij.rij.delete(sleutel);
    return wachtrij.opgegeven.get(sleutel);
  }

  const bestaand = wachtrij.rij.get(sleutel);
  if (bestaand) return meldPogingMislukt(wachtrij, sleutel, { nu, waarom });

  const item = {
    bron: sleutel, waarom, soort, poging: 1, sinds: nu,
    volgende: nu + wachttijdMs(1, wachtrij.opties, sleutel),
  };
  wachtrij.rij.set(sleutel, item);
  return item;
}

/** Wat mag nu opnieuw? Opgegeven bronnen komen hier nooit meer in. */
export function gereedVoorPoging(wachtrij, nu = Date.now()) {
  return [...wachtrij.rij.values()].filter((i) => i.volgende <= nu);
}

/** Opnieuw mislukt: poging omhoog, wachttijd omhoog, en boven het maximum eruit. */
export function meldPogingMislukt(wachtrij, sleutel, { nu = Date.now(), waarom } = {}) {
  const item = wachtrij.rij.get(sleutel);
  if (!item) throw new Error(`${sleutel} staat niet in de wachtrij; meld hem eerst met zetInWachtrij()`);
  item.poging += 1;
  if (waarom) item.waarom = waarom;
  if (item.poging > wachtrij.opties.max_pogingen) {
    wachtrij.rij.delete(sleutel);
    const op = {
      ...item,
      pogingen: item.poging - 1,
      opgegeven_waarom:
        `na ${item.poging - 1} pogingen met oplopende wachttijd nog steeds mislukt. ` +
        'Verder proberen levert alleen meer verzoeken op; dit vraagt een mens.',
    };
    wachtrij.opgegeven.set(sleutel, op);
    return op;
  }
  item.volgende = nu + wachttijdMs(item.poging, wachtrij.opties, sleutel);
  return item;
}

/** Gelukt: uit de wachtrij én uit de opgegeven-lijst. */
export function meldPogingGelukt(wachtrij, sleutel) {
  bron(sleutel);
  wachtrij.rij.delete(sleutel);
  wachtrij.opgegeven.delete(sleutel);
  return wachtrij;
}

/** De hele wachtrij voor een beheerder: wat wacht, en wat is opgegeven. */
export function uitzonderingen(wachtrij, nu = Date.now()) {
  return {
    wachtend: [...wachtrij.rij.values()].map((i) => ({
      bron: i.bron, poging: i.poging, waarom: i.waarom,
      volgende_over_ms: Math.max(0, i.volgende - nu),
      gereed: i.volgende <= nu,
    })),
    opgegeven: [...wachtrij.opgegeven.values()].map((i) => ({
      bron: i.bron, waarom: i.waarom, soort: i.soort,
      pogingen: i.pogingen ?? i.poging ?? 0,
      opgegeven_waarom: i.opgegeven_waarom,
    })),
  };
}

/* =========================================== volgende geplande synchronisatie */

/**
 * Een etmaal in milliseconden.
 *
 * `integratiebeheer.mjs` heeft dezelfde constante, maar privé en niet
 * geëxporteerd. Hem daar exporteren zou een bestand raken dat niet bij deze
 * laag hoort; hem hier opnieuw opschrijven is geen tweede TABEL maar een
 * rekenfeit van vierentwintig uur. `isVerouderd()` blijft de enige plek waar
 * de VERGELIJKING met de frequentie staat.
 */
const DAG_MS = 24 * 60 * 60 * 1000;

/**
 * Waarom een bron op dat moment staat — of waarom hij geen moment heeft.
 *
 * DRIE VAN DE ZES ZIJN EEN AFWEZIGHEID MET EEN REDEN en geen nulwaarde. Een
 * dashboard dat `null` als "nu" of als "nooit" leest, toont een belofte die het
 * systeem niet heeft gedaan: een bron die nog nooit is gesynchroniseerd heeft
 * geen volgend moment omdat er geen vorig moment is, en dat is iets anders dan
 * een bron zonder klok of een bron die is opgegeven.
 */
export const PLANGROND = {
  HERKANSING: 'HERKANSING',
  FREQUENTIE: 'FREQUENTIE',
  NOOIT_GESYNCHRONISEERD: 'NOOIT_GESYNCHRONISEERD',
  GEEN_KLOK: 'GEEN_KLOK',
  OPGEGEVEN: 'OPGEGEVEN',
  NIET_VAN_TOEPASSING: 'NIET_VAN_TOEPASSING',
  /* De zevende is geen gewone uitkomst maar een BESCHADIGDE laddervermelding:
     de bron staat in de rij en de regel draagt geen geldig tijdstip. Hij staat
     apart omdat hij een bevinding is en geen toestand van de bron. */
  HERKANSING_ZONDER_MOMENT: 'HERKANSING_ZONDER_MOMENT',
};

/* Statussen waarbij er niets te plannen valt. Een bron die op een sleutel of
   een licentie wacht, krijgt geen moment: een moment zou beloven dat er dan
   iets gebeurt, en dat gebeurt niet voordat die sleutel er is. */
const NIETS_TE_PLANNEN = new Set([
  'UITGESCHAKELD', 'WACHT_OP_LICENTIE', 'WACHT_OP_SLEUTEL', 'NIET_GECONFIGUREERD',
]);

/**
 * HET MOMENT VAN DE VOLGENDE GEPLANDE SYNCHRONISATIE, per bron.
 *
 * Deze grootheid bestond niet. §42 vraagt haar op het operationele dashboard;
 * wat er was, was `b.actualisatie.dagen` (een FREQUENTIE, geen moment) en
 * `volgende_over_ms` uit `uitzonderingen()` (een DUUR, en alleen voor bronnen
 * die in de herkansingsladder staan). Een frequentie van dertig dagen zegt niet
 * wanneer de volgende ronde is.
 *
 * ER STAAT GEEN DUUR IN DE UITKOMST, en dat is geen gemak maar een eis. Deze
 * uitkomst gaat in `dashboardstaat.json`, en die wordt per cyclus gehasht om
 * ongewijzigde lagen niet te herberekenen. Een `over_ms` of een `verschuldigd`
 * verandert elke milliseconde en maakt elke cyclus een nieuwe hash — precies de
 * val die `afgeleide.mjs` met zijn vluchtige velden voorkomt. Een MOMENT is
 * stabiel: het verschuift alleen als er werkelijk is gesynchroniseerd of als er
 * een herkansing is ingepland. Wie een aftelling wil, trekt hem bij het lezen
 * van `nu` af.
 *
 * DE ORDE VAN DE ZES BESLISSINGEN, van hard naar zacht:
 *
 *   1 uit            een beheerder heeft hem uitgezet; er is geen planning
 *   2 opgegeven      een permanente fout; de ladder probeert niet meer
 *   3 in de ladder   er staat een HERKANSING, en die is eerder dan de frequentie
 *   4 geen adapter,
 *     geen sleutel,
 *     geen licentie  er valt niets te synchroniseren
 *   5 geen klok      de bron heeft geen actualisatiefrequentie
 *   6 frequentie     laatste geslaagde synchronisatie plus de eigen frequentie
 *
 * 3 vóór 4 is met opzet. Staat een bron werkelijk in de ladder, dan gaat er een
 * poging komen; dat is een gemeten feit en geen gevolgtrekking uit een status.
 *
 * @param {object} staat    de integratiestaat (bronsleutel → regel met laatste_ok)
 * @param {object} ladder   de vorm van `retrystaat.json`: { rij: [...], opgegeven: [...] }
 */
export function volgendeGeplandeSynchronisatie(staat = {}, {
  ladder = null, omgeving = process.env, nu = Date.now(),
} = {}) {
  const wachtend = new Map((ladder?.rij || []).map((i) => [i.bron, i]));
  const opgegeven = new Map((ladder?.opgegeven || []).map((i) => [i.bron, i]));

  const perBron = {};
  const zonderMoment = {
    [PLANGROND.NOOIT_GESYNCHRONISEERD]: 0,
    [PLANGROND.GEEN_KLOK]: 0,
    [PLANGROND.OPGEGEVEN]: 0,
    [PLANGROND.NIET_VAN_TOEPASSING]: 0,
    [PLANGROND.HERKANSING_ZONDER_MOMENT]: 0,
  };

  for (const s of bronsleutels()) {
    const regel = staat?.[s] || {};
    const b = bron(s);
    let uit;

    if (regel.uit) {
      uit = { grond: PLANGROND.NIET_VAN_TOEPASSING, moment: null, poging: null, waarom: regel.uit_waarom || 'de bron staat uit' };
    } else if (opgegeven.has(s)) {
      const i = opgegeven.get(s);
      uit = {
        grond: PLANGROND.OPGEGEVEN, moment: null, poging: i.pogingen ?? i.poging ?? null,
        waarom: i.opgegeven_waarom || i.waarom || 'de bron staat op de opgegeven-lijst',
      };
    } else if (wachtend.has(s)) {
      const i = wachtend.get(s);
      uit = {
        grond: PLANGROND.HERKANSING,
        moment: Number.isFinite(i.volgende) ? new Date(i.volgende).toISOString() : null,
        poging: i.poging ?? null,
        waarom: i.waarom || null,
      };
      /* Een laddervermelding zonder bruikbaar `volgende` is geen moment. Stil
         een nul invullen zou "nu" betekenen en dat is niet gemeten; hij krijgt
         daarom zijn EIGEN grond en valt niet onder een van de andere vier. */
      if (uit.moment === null) {
        uit.grond = PLANGROND.HERKANSING_ZONDER_MOMENT;
        uit.waarom = 'in de herkansingsladder, maar de bewaarde regel draagt geen geldig volgend tijdstip';
      }
    } else if (NIETS_TE_PLANNEN.has(statusVan(s, staat, { nu, omgeving }))) {
      uit = {
        grond: PLANGROND.NIET_VAN_TOEPASSING, moment: null, poging: null,
        waarom: `status ${statusVan(s, staat, { nu, omgeving })}: er valt niets te synchroniseren`,
      };
    } else if (!b.actualisatie?.dagen) {
      uit = { grond: PLANGROND.GEEN_KLOK, moment: null, poging: null, waarom: 'deze bron heeft geen actualisatiefrequentie' };
    } else if (!regel.laatste_ok) {
      uit = {
        grond: PLANGROND.NOOIT_GESYNCHRONISEERD, moment: null, poging: null,
        waarom: 'er is nog nooit een geslaagde synchronisatie vastgelegd, dus er is geen vorig moment om vanaf te rekenen',
      };
    } else {
      uit = {
        grond: PLANGROND.FREQUENTIE,
        moment: new Date(regel.laatste_ok + b.actualisatie.dagen * DAG_MS).toISOString(),
        poging: null,
        waarom: b.actualisatie.grond || null,
      };
    }

    if (uit.moment === null && Object.hasOwn(zonderMoment, uit.grond)) zonderMoment[uit.grond] += 1;
    perBron[s] = uit;
  }

  const metMoment = Object.entries(perBron).filter(([, v]) => v.moment);
  metMoment.sort((a, b2) => (a[1].moment < b2[1].moment ? -1 : a[1].moment > b2[1].moment ? 1 : 0));

  return {
    per_bron: perBron,
    /* NULL MET EEN REDEN en niet een moment dat er niet is. Een dashboard dat
       hier een datum verwacht, hoort te lezen dat er geen enkele bron een
       gepland moment heeft — dat is zelf het signaal. */
    eerstvolgende: metMoment.length
      ? { bron: metMoment[0][0], moment: metMoment[0][1].moment, grond: metMoment[0][1].grond }
      : null,
    eerstvolgende_waarom: metMoment.length ? null
      : 'geen enkele bron heeft een gepland moment; zie zonder_moment voor de redenen',
    met_moment: metMoment.length,
    zonder_moment: zonderMoment,
  };
}

/* ================================================== actualiteitswaarschuwingen */

/**
 * Welke bronnen zijn ouder dan hun eigen actualisatiefrequentie?
 *
 * De waarschuwing noemt het aantal rapportages dat op die bron staat, want dat
 * is het verschil tussen "de IBIS-kopie is een jaar oud" en "de bron onder
 * 4.000 pagina's is een jaar oud". Beide zijn VEROUDERD; alleen de tweede is
 * een probleem van vandaag.
 *
 * Er staat GEEN schatting in de waarschuwing. Een verouderde bron levert geen
 * benadering van zijn nieuwe waarde; hij levert een opdracht om hem op te
 * halen.
 */
export function actualiteitswaarschuwingen(staat = {}, { nu = Date.now(), index = null, omgeving = process.env } = {}) {
  const uit = [];
  for (const s of bronsleutels()) {
    if (!isVerouderd(s, staat, nu)) continue;
    const b = bron(s);
    const oud = ouderdomDagen(s, staat, nu);
    const graaf = invalidatiegraaf(s);
    uit.push({
      bron: s,
      naam: b.naam,
      status: statusVan(s, staat, { nu, omgeving }),
      ouderdom_dagen: Math.round(oud * 10) / 10,
      frequentie_dagen: b.actualisatie.dagen,
      grond: b.actualisatie.grond,
      te_laat_dagen: Math.round((oud - b.actualisatie.dagen) * 10) / 10,
      modules: graaf.modules,
      rapportages: index ? (index.perBron.get(s)?.size ?? 0) : null,
      rapport_valt_om: graaf.rapport_valt_om,
      wat_nu: `${s} opnieuw ophalen en met actualiseer() door de graaf halen; ` +
        'bij een gelijke inhoudshash wordt er niets hergenereerd',
    });
  }
  /* Het zwaarste gevolg bovenaan: wie dit lijstje van boven naar beneden
     afwerkt, repareert eerst de bron die een rapport laat omvallen. */
  return uit.sort((a, b2) => (Number(b2.rapport_valt_om) - Number(a.rapport_valt_om)) || (b2.te_laat_dagen - a.te_laat_dagen));
}
