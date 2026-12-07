/* ============================================================================
   DE PER-AANVRAAGBRONNEN OP HET SYNCHRONISATIEMODEL — G-f8af5d27
   ----------------------------------------------------------------------------
   HET GAT, EN DE GROND DIE ERVOOR WERD GEGEVEN. Vier bronnen dragen een
   actualisatieklok in BRONREGISTER en hadden geen taak: `pdok_bag_wfs`,
   `drie_d_bag` en `pvgis` (30 dagen, grond BELEID) en `capaciteitskaart`
   (1 dag, de kortste houdbaarheid in dat register). `aansluiting()` zette de
   eerste drie op GEEN_BULKROUTE met de grond "deze bron wordt PER AANVRAAG
   bevraagd; er is geen bestand om periodiek te verversen".

   DIE GROND IS WAAR EN HIJ IS GEEN EXTERNE BLOKKADE. Er valt bij deze drie
   geen REGISTER te verversen — maar er valt wel iets te meten dat §10 met naam
   noemt: wijzigingsdetectie, validatie, foutafhandeling, retries en
   monitoring. Wat bij een per-aanvraagbron verandert, is niet de inhoud maar
   het CONTRACT: welke velden de bron teruggeeft en of ze nog gevuld zijn.

   WAAROM DAT GEEN PAPIEREN EIS IS. Alle drie de vallen die in het bronregister
   bij deze bronnen staan, zijn contractvallen die zich STIL voordoen:

     pdok_bag_wfs  "fes:Filter en nooit cql_filter — cql_filter wordt stil
                   genegeerd en geeft de eerste rijen van de hele laag met
                   HTTP 200"
     drie_d_bag    "de sleutel moet NL.IMBAG.Pand.<id> zijn; de kale
                   identificatie geeft 404 en dat las als een lege staat.
                   b3_h_dak_50p is NAP-hoogte, niet hoogte boven de grond"
     pvgis         "v5_2 rekent met SARAH2 en v5_3 met SARAH3 + ERA5"

   Elk van die drie leverde of levert een ANTWOORD met HTTP 200 en een lege of
   verkeerde module erachter. Een klant krijgt dan een rapportage zonder
   dakoppervlak of zonder opbrengstindicatie, en niemand ziet het tot iemand
   het document opent. Een proef die één bekend object opvraagt en de velden
   nagaat die het bronregister zelf als essentieel benoemt, zet dat om in een
   dode letter, een plek op het dashboard en een rood cyclusoordeel.

   ─────────────────────── WAT ER WORDT HERGEBRUIKT ───────────────────────────
     scripts/rapport/bronnen.mjs      `verblijfsobject()`, `pand()`, `dak()`,
                                      `opbrengst()` — DE ADAPTERS ZELF. Deze
                                      module bouwt geen tweede client; dan zou
                                      zij een contract meten dat de keten niet
                                      gebruikt
     scripts/sync/proefaanvraag.mjs   `metProefnetwerk()` en `PROEF`: het
                                      netwerksurrogaat met nul verzoeken, en
                                      het synthetische pand
     scheduler/taken.mjs              de taakvorm; de versieopslag, de
                                      wijzigingsdetectie en de ladder zijn die
                                      van de scheduler

   ──────────────── HET REFERENTIEOBJECT, EN WAAROM JUIST DIT ─────────────────
   Utrechtseweg 310-B01 in Arnhem is de EIGEN VESTIGING van Vibe Energy
   (scripts/seo/lib/schema.mjs draagt dat adres als vestigingsadres). Het is
   dus geen klantpand en geen pand van een derde: §4 noemt "de 26 aangetroffen
   pandadressen" als een eigen bevinding, en een periodieke proef hoort niet
   het adres van iemand anders elke maand bij drie diensten op te vragen.

   De identificaties zijn GEMETEN en niet verzonnen: zij staan in de
   gecommitte momentopname
   `scripts/seo/pseo/data/momentopnamen/dv2-6759184d44be973b.json`, gemeten op
   29 november 2026 — verblijfsobject 0202010000838007, pand 0202100000238191,
   coördinaat POINT(5.86880576 51.98462124).

   ──────────────────── TWEE MODI, EN ZIJ MOGEN NOOIT VERWISSELD ──────────────
   ECHT        de adapters gaan werkelijk naar de dienst. 2 verzoeken voor de
               BAG (verblijfsobject én pand), 1 voor de 3DBAG, 1 voor PVGIS.
               Dit is een METING VAN DE BRON.
   SYNTHETISCH het netwerksurrogaat antwoordt. NUL verzoeken. Dit is GEEN
               meting van de bron maar van onze eigen adapterketen: dat zij op
               een bekend antwoord nog steeds de velden oplevert die de modules
               lezen. De uitkomst zegt dat hardop in `soort` en `waarom`, zodat
               een groene synthetische ronde nooit als bronmeting kan worden
               gelezen. Dat onderscheid is precies wat `externe-ronde.mjs` voor
               de PDOK-ronde al afdwingt.
   ========================================================================== */
import { PROEF, metProefnetwerk } from '../proefaanvraag.mjs';

export const PROEFSOORT = Object.freeze({
  ECHT: 'ECHT',
  SYNTHETISCH: 'SYNTHETISCH',
});

/**
 * Het referentieobject. Zie de kop: de eigen vestiging, gemeten identificaties.
 */
export const REFERENTIEOBJECT = Object.freeze({
  vbo_id: '0202010000838007',
  pand_id: '0202100000238191',
  coordinaat: 'POINT(5.86880576 51.98462124)',
  adres: 'Utrechtseweg 310-B01, 6812AR Arnhem',
  waarom: 'de eigen vestiging van Vibe Energy; geen klantpand en geen pand van een derde',
  herkomst: 'scripts/seo/pseo/data/momentopnamen/dv2-6759184d44be973b.json (gemeten 2026-11-29)',
});

/**
 * De velden die ESSENTIEEL zijn, per bron — en elk is een CITAAT uit
 * `BRONREGISTER` en niet een eigen keuze.
 *
 * `pdok_bag_wfs.fallback.gevolg` zegt letterlijk: "oppervlakte, gebruiksdoel,
 * bouwjaar en het aantal verblijfsobjecten zijn er niet". `val` bij dezelfde
 * bron: "Zonder `aantal_verblijfsobjecten` weigert de dakmodule bij een
 * appartement". `drie_d_bag.fallback.gevolg`: "de dakmodule wordt LEEG met de
 * reden erbij — geen dakoppervlak uit een vuistregel". `pvgis.fallback.gevolg`:
 * "oppervlakken blijven staan, het kWh-getal verdwijnt".
 *
 * WAAROM DIT GEEN VOLLEDIGE VELDENLIJST IS, en dat is met opzet. Een proef die
 * ELK veld eist, wordt rood zodra een bron een veld toevoegt of een optioneel
 * veld bij dit ene pand leeg laat — en dan houdt zij de keten tegen in plaats
 * van haar te bewaken. De volledige VORM van het antwoord gaat wél mee in de
 * versie (`vorm`), zodat de wijzigingsdetectie van de scheduler elke
 * contractverandering meldt zonder dat zij een fout is.
 */
export const ESSENTIEEL = Object.freeze({
  pdok_bag_wfs: Object.freeze(['oppervlakte_m2', 'gebruiksdoel', 'bouwjaar', 'aantal_verblijfsobjecten']),
  drie_d_bag: Object.freeze(['opp_dak_totaal_m2']),
  pvgis: Object.freeze(['kwh_per_kwp_per_jaar']),
});

/**
 * De VORM van een waarde: per veld het soort en of het gevuld is.
 *
 * NIET DE WAARDE ZELF, en dat is een besluit met twee gronden. Ten eerste
 * dataminimalisatie (§22): er hoeft geen pandgegeven in een versieopslag te
 * staan om een contract te kunnen bewaken. Ten tweede ruis: een bouwjaar dat
 * na een verbouwing verandert, is een feit over het pand en geen
 * contractwijziging — zou de waarde meereizen, dan meldde de
 * wijzigingsdetectie dat als een bronwijziging en herberekende zij alles.
 *
 * `null` WORDT NIET WEGGELATEN MAAR GEMELD. Een veld dat verdwijnt en een veld
 * dat leeg terugkomt zijn twee verschillende gebeurtenissen, en de tweede is
 * de stille: de bron antwoordt met HTTP 200 en het getal is weg.
 */
export function vormVan(waarde) {
  if (waarde === null || waarde === undefined) return null;
  if (Array.isArray(waarde)) return `array[${waarde.length ? 'gevuld' : 'leeg'}]`;
  if (typeof waarde === 'object') {
    const uit = {};
    for (const k of Object.keys(waarde).sort()) uit[k] = vormVan(waarde[k]);
    return uit;
  }
  return typeof waarde;
}

/** De essentiële velden die LEEG terugkwamen. Leeg betekent: het contract staat. */
export function legeEssentiele(bron, waarde) {
  const velden = ESSENTIEEL[bron] || [];
  return velden.filter((v) => waarde?.[v] === null || waarde?.[v] === undefined);
}

/* ============================================================================
   DE DRIE PROEVEN
   ----------------------------------------------------------------------------
   Elke proef geeft dezelfde vorm terug: de uitslagen per adapter met status,
   reden en vorm, plus het aantal verzoeken dat werkelijk is gedaan. De
   adapters leveren al een omhulsel met `status`, `waarde`, `waarom` en `reden`
   (zie `omhulsel()` in bronnen.mjs); dat wordt hier GELEZEN en niet nagebouwd.
   ========================================================================== */

/**
 * Haalt de drie bronnen op via de echte adapters.
 *
 * @param {object} B  de bronnenmodule (injecteerbaar voor een toets)
 * @param {object} obj het object waarop wordt gemeten
 */
async function meetMetAdapters(B, obj) {
  const vbo = await B.verblijfsobject(obj.vbo_id);
  const pnd = await B.pand(obj.pand_id);
  const dk = await B.dak(obj.pand_id);
  const opb = await B.opbrengst({ coordinaat: obj.coordinaat });
  return {
    pdok_bag_wfs: {
      verzoeken: 2,
      uitslagen: {
        verblijfsobject: omhulselnaarRij(vbo),
        pand: omhulselnaarRij(pnd),
      },
      /* DE TWEE WAARDEN SAMEN VORMEN HET CONTRACT VAN DEZE BRON. Het aantal
         verblijfsobjecten komt uit `bag:pand` en de oppervlakte uit
         `bag:verblijfsobject`; een essentieel veld van de ene in de andere
         zoeken, geeft een val die er niet is. */
      waarde: { ...(vbo.waarde || {}), ...(pnd.waarde || {}) },
    },
    drie_d_bag: {
      verzoeken: 1,
      uitslagen: { dak: omhulselnaarRij(dk) },
      waarde: dk.waarde || null,
    },
    pvgis: {
      verzoeken: 1,
      uitslagen: { opbrengst: omhulselnaarRij(opb) },
      waarde: opb.waarde || null,
    },
  };
}

/** Eén adapteruitslag, zonder de waarden zelf. */
function omhulselnaarRij(o) {
  return {
    status: o?.status ?? null,
    reden: o?.reden ?? null,
    waarom: o?.waarom ?? null,
    bron: o?.bron ?? null,
    vorm: vormVan(o?.waarde ?? null),
  };
}

/**
 * ÉÉN CONTRACTPROEF OP ÉÉN BRON.
 *
 * @param {string}  bron   `pdok_bag_wfs`, `drie_d_bag` of `pvgis`
 * @param {boolean} echt   `false` zet het netwerksurrogaat aan: nul verzoeken
 * @returns {object} de bronversie zoals de scheduler hem stageert
 */
export async function contractproef(bron, {
  echt = false, object = null, bronnen = null, nu = Date.now(),
} = {}) {
  if (!ESSENTIEEL[bron]) {
    throw new Error(`'${bron}' is geen per-aanvraagbron met een contractproef; `
      + `bekend zijn ${Object.keys(ESSENTIEEL).join(', ')}`);
  }
  const B = bronnen || await import('../../rapport/bronnen.mjs');

  /* HET OBJECT HANGT AAN DE MODUS. Het surrogaat kent alleen het proefpand —
     een echte identificatie erin stoppen geeft daar een onbekende URL en dus
     een lege uitslag, en dan meet de synthetische ronde het verkeerde pad. */
  const obj = object || (echt
    ? REFERENTIEOBJECT
    : {
      vbo_id: PROEF.vbo_id,
      pand_id: PROEF.pand_id,
      coordinaat: 'POINT(5.9 51.98)',
      adres: `${PROEF.straat} ${PROEF.huisnummer}, ${PROEF.plaats}`,
      waarom: 'het synthetische proefpand uit scripts/sync/proefaanvraag.mjs',
      herkomst: 'scripts/sync/proefaanvraag.mjs',
    });

  let alles;
  let onbekend = [];
  if (echt) {
    alles = await meetMetAdapters(B, obj);
  } else {
    /* HET SURROGAAT WORDT ALLEEN IN DE DROGE MODUS GEÏNSTALLEERD. Het vervangt
       `haal` in bronnen.mjs voor het hele proces; in een ECHTE cyclus zou een
       gelijktijdige taak daardoor een nagebootst antwoord kunnen krijgen. In
       een droge cyclus doet geen enkele andere taak een verzoek — zij lezen
       allemaal een gecommitte kopie — dus is er niets om te besmetten. */
    const r = await metProefnetwerk({}, () => meetMetAdapters(B, obj));
    alles = r.uitkomst;
    onbekend = r.onbekende_verzoeken;
  }

  const deel = alles[bron];
  const leeg = legeEssentiele(bron, deel.waarde);
  const statussen = Object.values(deel.uitslagen).map((u) => u.status);

  return {
    waarde: {
      _wat: `Contractproef op ${bron}: één bekend object, de velden die de modules lezen.`,
      _recht: 'GEEN WAARDEN BEWAARD, alleen de vorm per veld. Zie vormVan() voor waarom.',
      bron,
      soort: echt ? PROEFSOORT.ECHT : PROEFSOORT.SYNTHETISCH,
      /* DE SYNTHETISCHE RONDE ZEGT HARDOP DAT ZIJ GEEN BRONMETING IS. Zonder
         deze regel leest een groene droge cyclus als "de bron doet het nog". */
      waarom: echt
        ? `werkelijk opgehaald bij de bron op ${obj.adres}`
        : 'NIET GEMETEN BIJ DE BRON: het netwerksurrogaat antwoordde. Deze ronde meet de eigen '
          + 'adapterketen en niet de dienst; zie PROEFSOORT in bronproef.mjs',
      object: { adres: obj.adres, waarom: obj.waarom, herkomst: obj.herkomst },
      gemeten_op: new Date(nu).toISOString().slice(0, 10),
      uitslagen: deel.uitslagen,
      vorm: vormVan(deel.waarde),
      essentieel: ESSENTIEEL[bron],
      essentieel_leeg: leeg,
      statussen,
      onbekende_verzoeken: onbekend,
    },
    verzoeken: echt ? deel.verzoeken : 0,
    soort: echt ? 'EXTERN' : 'SYNTHETISCH',
    herkomst: echt ? (Object.values(deel.uitslagen)[0]?.bron || bron) : 'scripts/sync/proefaanvraag.mjs',
  };
}

/**
 * De validatie van een contractproef.
 *
 * DRIE AFKEURGRONDEN, en elk is een gemeten stille val:
 *
 *   1 EEN ADAPTER DIE OP FOUT UITKOMT. Dan is de bron onbereikbaar of
 *     antwoordt hij iets onbruikbaars. Dat hoort een dode letter te worden.
 *   2 EEN ESSENTIEEL VELD DAT LEEG TERUGKOMT. Dit is de val waar het om gaat:
 *     HTTP 200, een geldig antwoord, en het getal dat de module nodig heeft is
 *     weg. Het bronregister noemt per bron wat er dan omvalt.
 *   3 EEN ONBEKEND VERZOEK IN DE DROGE MODUS. Dan roept een adapter een host
 *     aan die het surrogaat niet kent — meestal omdat een endpoint is
 *     verplaatst. Stil doorlaten zou betekenen dat de droge ronde een ander
 *     pad meet dan de echte.
 *
 * EEN `ONBEKEND`-STATUS IS GEEN FOUT. De 3DBAG geeft bij recente nieuwbouw
 * HTTP 404 en de adapter leest dat als ONBEKEND met de reden erbij; dat is een
 * antwoord over dit pand en geen storing. Wel is het essentiële veld dan leeg,
 * en dus vangt grond 2 het geval alsnog — met de juiste reden.
 */
export function valideerContractproef(waarde) {
  const fouten = [];
  const uitslagen = waarde?.uitslagen || {};
  for (const [naam, u] of Object.entries(uitslagen)) {
    if (u.status === 'FOUT') {
      fouten.push(`adapter ${naam} kwam op FOUT uit: ${u.waarom || u.reden || 'geen reden'}`);
    }
  }
  for (const veld of waarde?.essentieel_leeg || []) {
    fouten.push(`het essentiële veld \`${veld}\` kwam LEEG terug. Het bronregister noemt dit veld bij `
      + `${waarde.bron} als voorwaarde voor een gevulde module; een antwoord met HTTP 200 en een leeg `
      + 'veld is de stille variant van een storing');
  }
  for (const url of waarde?.onbekende_verzoeken || []) {
    fouten.push(`een adapter riep een host aan die het proefnetwerk niet kent: ${url}. `
      + 'Dan meet de droge ronde een ander pad dan de echte');
  }
  return {
    ok: fouten.length === 0,
    fouten,
    gemeten: {
      bron: waarde?.bron ?? null,
      soort: waarde?.soort ?? null,
      adapters: Object.keys(uitslagen).length,
      velden_in_de_vorm: waarde?.vorm && typeof waarde.vorm === 'object' ? Object.keys(waarde.vorm).length : 0,
      essentieel: (waarde?.essentieel || []).length,
      essentieel_leeg: (waarde?.essentieel_leeg || []).length,
    },
  };
}
