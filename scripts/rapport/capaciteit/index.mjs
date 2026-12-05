/* ============================================================================
   CAPACITEIT — DE INGANG, EN DE NADEN DIE OPEN STAAN
   ----------------------------------------------------------------------------
   De capaciteitskaart van Netbeheer Nederland, aangesloten op de bestaande
   lagen van deze repo.

   DE BESTANDEN, ELK MET ÉÉN TAAK (geteld op 2026-11-30):

     bron.mjs            de kanalen, en de rechten PER GEBRUIKSVORM
     adapter.mjs         de echte ophaling van de brondata-export
     model.mjs           vijf waardesoorten, twee richtingen, twee netvlakken,
                         en de harde grens als structuur
     koppeling.mjs       postcode, gemeente en punt → gebieden, zonder te kiezen
     netuitbreidingen.mjs gepland, bevestigd, verwacht, aantoonbaar opgelost
     voorraad.mjs        de werkkopie die de scheduler bijhoudt; de rapportage
                         leest die en haalt NOOIT zelf op
     meet-kanalen.mjs    het losse meetscript voor de kanalen

   WAT HIER NIET STAAT, OMDAT HET AL BESTOND:
     · de gemeente-naar-netbeheerder afleiding → `netbeheerder()` in
       bronnen.mjs en `netbeheerderVoor()` in netbeheerder-intelligence.mjs;
     · de gebiedsidentiteit, de ouderketen en de overlaptoets → gebieden/;
     · de codestelsels en hun vertalingen → gebieden/stelsels.mjs;
     · de licentiepoort op de documenttekst → licentiepoort.mjs;
     · het bronregister en de activeringsstatus → integratiebeheer.mjs.

   ═══════════════════════════ DE NADEN NAAR DE ENGINE ═══════════════════════
   HERMETEN OP 2026-11-30, 21:0x. Deze vier naden stonden hier eerst als
   "beschreven en niet gelegd", met een regelnummer per gedeeld bestand. DRIE
   VAN DE VIER ZIJN INMIDDELS GELEGD door de hoofdsessie, en de regelnummers
   waren daarmee verschoven. Daarom staat hier nu per naad een GREP-ANKER in
   plaats van een regelnummer: een regelnummer in een bestand dat je niet zelf
   beheert, is binnen een dag onwaar. `test/naden.test.mjs` meet deze
   beweringen bij elke testronde na.

   NAAD 1 — DE RECHTEN.  GELEGD.
     scripts/rapport/bronnen.mjs draagt `capaciteitskaart: RECHTEN_CAPACITEITSKAART,`
     en bovenaan `import { RECHTEN_CAPACITEITSKAART } from './capaciteit/bron.mjs';`
       grep -n "capaciteitskaart: RECHTEN_CAPACITEITSKAART" scripts/rapport/bronnen.mjs
     `klantrapport` staat daarmee op TRUE en `publiek` BLIJFT false — zie naad 4.
     `capaciteitskaart()` bestaat nog als functie in datzelfde bestand en geeft
     nog steeds GEWEIGERD; dat MOET zo blijven, want zij is de poort voor een
     PUBLIEKE laag. Wie haar weghaalt, haalt de weigering weg die de SEO-keten
     leest.

   NAAD 2 — DE CONGESTIESTATUS IN DE FEITEN.  GELEGD, EN AL TWEE KEER ANDERS.
     scripts/rapport/engine.mjs zet `feiten.congestie` in `vulCongestie()`: met
     een postcode via `await gebiedsstatusVoorPostcode(pc, { bestanden })`, en
     anders via `await gebiedsstatusVoorGemeente(...)`, met een try/catch
     eromheen die FOUT zet.
       grep -n "vulCongestie" scripts/rapport/engine.mjs
     De gemeenteroute als terugval was in de naadbeschrijving niet voorzien en
     is een verbetering: zij geeft een LIJST gebieden en kiest er geen.

     EN DE BESTANDEN KOMEN NIET MEER UIT EEN AANROEP BIJ DE BRON. Eerst deed
     engine.mjs `laadCapaciteitsbestanden()`; dat is vervangen door
     `bestandenUitVoorraad()` uit ./voorraad.mjs, want een rapportage die zelf
     ophaalt maakt de privacy-ketentoets rood (die eist nul externe verzoeken)
     en maakt elk rapport afhankelijk van de bron op dát moment.
     `congestie_pc6.csv` is 47.032.375 B (gemeten 2026-11-30); dat hoort één
     keer per dag door de scheduler te worden gehaald, niet één keer per
     rapportage. Is er geen voorraad, dan is de uitkomst ONBEKEND MET DE REDEN
     en nooit "geen congestie".
     DIT IS DE DERDE VORM VAN DEZE NAAD IN ÉÉN DAG. Daarom toetst
     test/naden.test.mjs hier de INVARIANT (postcoderoute, await, geen
     ophaalactie in de keten) en niet de naam van de helper.

   NAAD 3 — HET RAPPORTBLOK IN DE NETBEHEERDERMODULE.  GELEGD.
     scripts/rapport/modules.mjs importeert `rapportblok as capaciteitsblok` uit
     ./capaciteit/index.mjs en doet `blokken.push(...capaciteitsblok(c).blokken)`
     vóór het voorbehoudblok met de kop 'Transportcapaciteit in dit gebied'.
       grep -n "capaciteitsblok" scripts/rapport/modules.mjs
     De excuusalinea in dat voorbehoud hangt aan `status === GEWEIGERD` en valt
     dus vanzelf weg zodra naad 2 een gemeten omhulsel geeft.
     ÉÉN DING STAAT ER NOG DUBBEL, en dat is een keuze van de hoofdsessie:
     `rapportblok()` draagt zelf een voorbehoud met de kop 'Deze status gaat
     over het gebied en niet over uw aansluiting', en de alinea die in
     modules.mjs blijft staan zegt grotendeels hetzelfde. Niet blokkerend; wel
     twee keer dezelfde waarschuwing in één blad.

   NAAD 4 — DE SEO-VLAG BLIJFT UIT.  MET OPZET NIET GELEGD, en dat blijft zo.
     data/seo/vlaggen.json houdt `netcongestieanalyse` op `aan: false`.
       grep -n '"netcongestieanalyse"' data/seo/vlaggen.json
     DIE VLAG MAG NIET AAN op grond van dit werk: `PER_GEBRUIKSVORM.SEO_PAGINA`
     staat op GEWEIGERD, want een openbare pagina per regio is de dataset in
     stukken opnieuw uitgeven en daar is geen licentie voor gemeten. Het
     directiebesluit heft ONS voorbehoud op; het verleent geen recht dat de
     bronhouder niet heeft gegeven.
     WEL MOGELIJK, en dat is de winst: een KLANTRAPPORT met de congestiestatus
     erin, en een aanvraagknop die een gebiedsrapportage belooft zonder de
     status op de openbare pagina te zetten.

   NAAD 5 — EEN REDEN IN DE SEO-KETEN DIE NIET MEER WAAR IS.  OPEN, en zij is
     van de hoofdsessie. scripts/seo/conversie.mjs verbiedt het woord
     'congestiestatus' met als reden 'capaciteitskaart staat op
     WACHT_OP_LICENTIE'.
       grep -n "woord: 'congestiestatus'" scripts/seo/conversie.mjs
     DE UITKOMST BLIJFT JUIST — het woord hoort op een openbare pagina niet
     thuis — MAAR DE REDEN IS ACHTERHAALD: de capaciteitskaart staat sinds naad
     1 niet meer op WACHT_OP_LICENTIE. De juiste reden is dat er geen licentie
     voor PUBLICATIE is gemeten (`PER_GEBRUIKSVORM.SEO_PAGINA` = GEWEIGERD),
     niet dat de bron als geheel op een licentie wacht. Wie de oude reden leest
     en ziet dat de kaart inmiddels vrij is, zet het verbod weg op een grond
     die er nooit was. Deze werkstroom raakt conversie.mjs niet aan.
   ========================================================================== */
import { STATUS, HERKOMST } from '../bronnen.mjs';
import { staatAan, weigering } from '../../vlaggen.mjs';
import {
  KANALEN, NIET_GEBRUIKTE_KANALEN, GEBRUIKSVORM, TOESTEMMING, PER_GEBRUIKSVORM,
  RECHTEN_CAPACITEITSKAART, DISCLAIMER_BRON, AFRADING_BRON, VERNIEUWD_OP,
  VERNIEUWINGSBELOFTE, mag,
} from './bron.mjs';
import {
  BESTANDEN, haalBestand, meetKanalen, parseerCsv, splitsRegel, foutcodeUitS3,
  _zetHaalVoorTests,
} from './adapter.mjs';
import {
  WAARDESOORT, RICHTING, NETVLAK, NIVEAU, KLEUR, KOLOM_PER_RICHTING,
  VERBODEN_VELDEN, GELDT_NIET_VOOR,
  kleurstatus, getalUitCel, jaarUitCel, maakWaarde, netvlakstatus, strengsteNetvlak,
  toetsGeenAansluituitspraak, aansluitvraag, verouderdheid,
} from './model.mjs';
import {
  CAPGEBIEDSOORT, RNB_ALIAS, ZEKERHEID, WIJZE, SOORTGROND, KNELPUNTSTAND,
  capGebied, netbeheerdersleutel, normaliseerPostcode, gemeentecodeUitCel, gebiedsnaam,
  indexeerOpPostcode, gebiedenVoorPostcode, gebiedenVoorGemeente, spreidingVanGebied,
  puntInVlak, overlappendeGebieden, volledigheidVanKoppeling, koppelVormenAanStand,
} from './koppeling.mjs';
import {
  UITBREIDINGSSTAND, FASE_UIT_BRON, BRON_TELLING,
  bronsoort, netuitbreiding, uitbreidingenVoorGebied, dekkingsvoorbehoud,
  verwachteOplossing, aantoonbaarOpgelost,
} from './netuitbreidingen.mjs';

export {
  KANALEN, NIET_GEBRUIKTE_KANALEN, GEBRUIKSVORM, TOESTEMMING, PER_GEBRUIKSVORM,
  RECHTEN_CAPACITEITSKAART, DISCLAIMER_BRON, AFRADING_BRON, VERNIEUWD_OP,
  VERNIEUWINGSBELOFTE, mag,
  BESTANDEN, haalBestand, meetKanalen, parseerCsv, splitsRegel, foutcodeUitS3,
  _zetHaalVoorTests,
  WAARDESOORT, RICHTING, NETVLAK, NIVEAU, KLEUR, KOLOM_PER_RICHTING,
  VERBODEN_VELDEN, GELDT_NIET_VOOR,
  kleurstatus, getalUitCel, jaarUitCel, maakWaarde, netvlakstatus, strengsteNetvlak,
  toetsGeenAansluituitspraak, aansluitvraag, verouderdheid,
  CAPGEBIEDSOORT, RNB_ALIAS, ZEKERHEID, WIJZE, SOORTGROND, KNELPUNTSTAND,
  capGebied, netbeheerdersleutel, normaliseerPostcode, gemeentecodeUitCel, gebiedsnaam,
  indexeerOpPostcode, gebiedenVoorPostcode, gebiedenVoorGemeente, spreidingVanGebied,
  puntInVlak, overlappendeGebieden, volledigheidVanKoppeling, koppelVormenAanStand,
  UITBREIDINGSSTAND, FASE_UIT_BRON, BRON_TELLING,
  bronsoort, netuitbreiding, uitbreidingenVoorGebied, dekkingsvoorbehoud,
  verwachteOplossing, aantoonbaarOpgelost,
};

const BRON = 'Capaciteitskaart elektriciteitsnet, Netbeheer Nederland';
const BRON_URL = 'https://capaciteitskaart.netbeheernederland.nl/';

/* ==========================================================================
   WELKE BRONSLEUTEL DEZE LAAG IS — voor de afhankelijkheidsgraaf
   --------------------------------------------------------------------------
   GEMETEN GAT. `feittoewijzingen()` in scripts/sync/codelezer.mjs leest de
   engine en zoekt op de rechterkant van elke `feiten.X = …` naar `B.adapter(`.
   Zo lang congestie via `B.capaciteitskaart()` liep, vond hij de rand
   congestie→capaciteitskaart. Deze laag wordt RECHTSTREEKS geïmporteerd, en
   daarmee verdween die rand uit de graaf — zonder dat er iets rood werd, want
   een lege adapterlijst is een geldige uitkomst.

   Een graaf die stil een rand verliest, is erger dan geen graaf: de scheduler
   leidt eruit af welke bronnen een feit voeden. Daarom verklaart deze module
   nu zelf bij welke bronsleutel hij hoort, en volgt de codelezer die
   verklaring. Dat werkt voor ELKE toekomstige laag die rechtstreeks wordt
   geïmporteerd, en niet alleen voor deze.
   ========================================================================== */
export const BRONSLEUTEL = 'capaciteitskaart';

function omhulsel(status, waarde, extra = {}) {
  return Object.freeze({
    status, waarde, opgehaald: new Date().toISOString().slice(0, 10),
    bron: BRON, bron_url: BRON_URL, mag: RECHTEN_CAPACITEITSKAART, ...extra,
  });
}

/**
 * DE HARDE GRENS VAN ÉÉN UITGANG, op één plek.
 *
 * De eerste helft van het acceptatiecriterium van CAP-01 — *"geen individuele
 * aansluitcapaciteit uit gebiedscongestie"* — stond als structuur in
 * `model.mjs` en werd door ÉÉN van de twee ingangen van deze laag afgedwongen.
 * Twee ingangen met dezelfde grens horen dezelfde functie te gebruiken; twee
 * geschreven varianten lopen uiteen zodra er een derde bijkomt.
 *
 * @param {*} waarde de samengestelde uitkomst van een route
 * @returns {object|null} een FOUT-omhulsel met de bevindingen, of `null`
 *   wanneer de uitkomst de grens haalt
 */
export function grensOfFout(waarde) {
  const grens = toetsGeenAansluituitspraak(waarde);
  if (grens.ok) return null;
  return omhulsel(STATUS.FOUT, null, {
    herkomst: HERKOMST.VASTGESTELD_FEIT,
    waarom:
      'het samengestelde resultaat draagt een veld dat als uitspraak over een individuele '
      + `aansluiting kan lezen: ${grens.bevindingen.map((x) => `${x.pad} (${x.waarom})`).join('; ')}`,
  });
}

/**
 * Haalt de bestanden op die een gebiedsstatus nodig heeft.
 *
 * EEN KEER AANROEPEN PER RUN, niet per adres: `congestie_pc6.csv` is 47 MB.
 * Met `postcodes` of `gemeentecodes` filtert de adapter al tijdens het lezen,
 * zodat er niets onnodig blijft staan.
 *
 * @param {object} [opties]
 * @param {string[]} [opties.postcodes]     alleen deze postcodes bewaren
 * @param {string[]} [opties.gemeentecodes] alleen deze gemeenten bewaren
 */
export async function laadBestanden({ postcodes = null, gemeentecodes = null } = {}) {
  /* ========================================================================
     DE VLAG `capacity_intelligence` — §57, ONDERDEEL DRIE
     ------------------------------------------------------------------------
     HIER, OMDAT DIT DE ENIGE PLEK IS WAAR DE BRON WORDT BEVRAAGD. Alles wat
     deze laag over congestie zegt, komt uit deze zes bestanden; wie ze niet
     krijgt, krijgt geen stand. De tweede ingang — `bestandenUitRijen()` —
     krijgt zijn rijen van de AANROEPER en bevraagt niemand, dus daar hoort
     geen vlag: dat zou een aanroeper met eigen gegevens tegenhouden zonder dat
     er iets naar buiten ging.

     DE TERUGVAL IS AL GEBOUWD EN WORDT HERGEBRUIKT. `gebiedsstatusVoorPostcode()`
     ziet `pc6.status !== GEMETEN` en antwoordt met STATUS.FOUT plus het veld
     `wat_dit_niet_betekent`: "dit is GEEN uitspraak dat er in dit gebied geen
     congestie is. Er is niets gemeten." Dat is precies de juiste mededeling
     bij een uitgezette vlag, en zij staat er al. Een eigen weg hier zou een
     tweede, zwakkere terugval opleveren.

     DE STATUS IS `FOUT` EN NIET `ONBEKEND`, en dat is een keuze. `ONBEKEND`
     betekent in deze laag: de bron is gelezen en wist het niet. Hier is de
     bron niet gelezen. Die twee mogen niet op één hoop.
     ====================================================================== */
  if (!staatAan('capacity_intelligence')) {
    const waarom = weigering('capacity_intelligence');
    const dicht = Object.freeze({ status: STATUS.FOUT, waarde: null, waarom, bronversie: null, herhaalbaar: false });
    const namen = ['congestie_pc6', 'tennetcongestie', 'projecten', 'voedingsgebieden',
      'voedingsgebieden_year_granularity', 'tennetgebieden'];
    return {
      pc6: dicht, tennet: dicht, projecten: dicht, nu: dicht, jaren: dicht, tennetgebieden: dicht,
      fouten: namen.map((bestand) => ({ bestand, status: STATUS.FOUT, waarom, herhaalbaar: false })),
      bronversie: null,
      niet_opgehaald: Object.freeze(namen.map((bestand) => ({ bestand, waarom }))),
      vlag_uit: waarom,
    };
  }

  const pcSet = postcodes ? new Set(postcodes.map(normaliseerPostcode).filter(Boolean)) : null;
  const gmSet = gemeentecodes ? new Set(gemeentecodes.map((g) => gemeentecodeUitCel(g)).filter(Boolean)) : null;
  const filterPc6 = (pcSet || gmSet)
    ? (r) => {
      if (pcSet && pcSet.has(normaliseerPostcode(r.postcode))) return true;
      if (gmSet && gmSet.has(gemeentecodeUitCel(r.Gemeentecode))) return true;
      return false;
    }
    : null;

  /* Serieel. Vier bestanden, waarvan één 47 MB — dat is geen moment om vier
     verzoeken tegelijk op een bron te zetten die ons niets verschuldigd is. */
  const pc6 = await haalBestand('congestie_pc6', { filter: filterPc6 });
  const tennet = await haalBestand('tennetcongestie');
  const projecten = await haalBestand('projecten');
  /* TWEE BESTANDEN MET DEZELFDE 21 KOLOMMEN, en ze zijn niet hetzelfde:
     `voedingsgebieden` draagt de HUIDIGE stand (605 rijen, jaar 2026) en
     `voedingsgebieden_year_granularity` draagt 2026–2036 (1.701 rijen). Het
     eerste is wat een klant vandaag wil weten; het tweede is de enige bron van
     het verwachte oplossingsjaar. Dus beide, en het eerste mag mislukken:
     gemeten in deze sessie gaf het eerst drie keer ExpiredToken en een
     half uur later HTTP 200. */
  const nu = await haalBestand('voedingsgebieden');
  const jaren = await haalBestand('voedingsgebieden_year_granularity');
  /* DE MW-GETALLEN VAN TENNET, per congestiegebied. 23 rijen, 23 kolommen.
     Zonder dit bestand draagt de TenneT-laag alleen een kleur en geen cijfers,
     en dan is het hoogspanningsnet in het rapport minder hard onderbouwd dan
     het middenspanningsnet — terwijl het op 78.109 postcodes juist het
     bepalende netvlak is. */
  const tennetgebieden = await haalBestand('tennetgebieden');

  const fouten = [
    ['congestie_pc6', pc6], ['tennetcongestie', tennet],
    ['projecten', projecten], ['voedingsgebieden', nu],
    ['voedingsgebieden_year_granularity', jaren],
    ['tennetgebieden', tennetgebieden],
  ].filter(([, r]) => r.status !== STATUS.GEMETEN)
    .map(([naam, r]) => ({
      bestand: naam, status: r.status, waarom: r.waarom, herhaalbaar: r.herhaalbaar ?? null,
    }));

  return {
    pc6, tennet, projecten, nu, jaren, tennetgebieden,
    fouten,
    /* DE BRONVERSIE VAN DE HELE SET. Verandert één bestand, dan verandert deze
       sleutel, en dan is een bewaarde momentopname niet meer vergelijkbaar. */
    bronversie: [pc6, tennet, projecten, nu, jaren, tennetgebieden]
      .map((r) => (r.bronversie || 'ONBEKEND').slice(0, 12)).join('-'),
    /* ALLE ZEVEN BESTANDEN WORDEN OPGEHAALD. Deze lijst bleef leeg zodra de
       cachebuster in de adapter zat; zij staat er nog omdat een bestand
       opnieuw tijdelijk kan uitvallen en de aanroeper dat moet kunnen zien. */
    niet_opgehaald: Object.freeze(
      fouten.map((f) => ({ bestand: f.bestand, waarom: f.waarom })),
    ),
  };
}

/**
 * Dezelfde bestandenset, maar uit rijen die de aanroeper al heeft.
 *
 * Hiermee kan een rapportageproces de export ÉÉN keer ophalen en daarna
 * duizenden adressen beantwoorden zonder opnieuw 47 MB te halen — en het is
 * ook de weg waarlangs de toetsen de gemeten rijen erin zetten zonder netwerk.
 * De bronversie moet de aanroeper meegeven; zonder bronversie is een bewaarde
 * set niet te vergelijken met een verse, en dat hoort niet stil te gebeuren.
 */
export function bestandenUitRijen({
  pc6 = [], tennet = [], projecten = [], jaren = [], nu = null, tennetgebieden = null,
  bronversie = null,
} = {}) {
  const wrap = (rijen) => Object.freeze({
    status: STATUS.GEMETEN,
    waarde: { kolommen: Object.keys(rijen[0] || {}), rijen, gelezen: rijen.length, bewaard: rijen.length, misvormd: [] },
    bron: BRON, bron_url: BRON_URL, mag: RECHTEN_CAPACITEITSKAART,
  });
  return {
    pc6: wrap(pc6), tennet: wrap(tennet), projecten: wrap(projecten), jaren: wrap(jaren),
    /* `nu` MAG ONTBREKEN. Dan valt de capaciteitsstand terug op de rij van het
       huidige jaar uit de jaargranulariteitstabel, en dat staat in het
       resultaat als `bron_van_de_getallen`. */
    nu: nu === null ? { status: STATUS.ONBEKEND, waarde: null, waarom: 'niet meegegeven' } : wrap(nu),
    tennetgebieden: tennetgebieden === null
      ? { status: STATUS.ONBEKEND, waarde: null, waarom: 'niet meegegeven' }
      : wrap(tennetgebieden),
    fouten: [],
    bronversie: bronversie || 'MEEGEGEVEN-ZONDER-BRONVERSIE',
    niet_opgehaald: Object.freeze(
      [nu === null ? { bestand: 'voedingsgebieden', waarom: 'niet meegegeven' } : null,
        tennetgebieden === null ? { bestand: 'tennetgebieden', waarom: 'niet meegegeven' } : null,
      ].filter(Boolean),
    ),
  };
}

/**
 * De gebiedsstatus voor één postcode: vier cellen, een afleiding, de
 * netuitbreidingen en de harde grens.
 *
 * @param {string} postcode
 * @param {object} [opties]
 * @param {object} [opties.bestanden] het resultaat van `laadBestanden()`
 * @param {string} [opties.nu]        JJJJ-MM-DD, voor de verouderingstoets
 * @returns {Promise<object>} een omhulsel in de vorm van bronnen.mjs
 */
export async function gebiedsstatusVoorPostcode(postcode, { bestanden = null, nu = null } = {}) {
  const pc = normaliseerPostcode(postcode);
  if (!pc) {
    return omhulsel(STATUS.ONBEKEND, null, {
      herkomst: HERKOMST.VASTGESTELD_FEIT,
      waarom:
        `'${postcode}' is geen postcode-6. De capaciteitskaart kent geen andere sleutel dan de `
        + 'postcode-6; zonder postcode is er geen gebied aan te wijzen.',
    });
  }

  const b = bestanden || await laadBestanden({ postcodes: [pc] });

  if (b.pc6.status !== STATUS.GEMETEN) {
    /* EEN ONBEREIKBARE BRON IS GEEN GEBIED ZONDER CONGESTIE. Dit is dezelfde
       regel als in bronnen.mjs en zij is hier het hardst nodig: een lege staat
       die eruitziet als een meting zou een ondernemer een investering in
       laten doen. */
    return omhulsel(STATUS.FOUT, null, {
      herkomst: HERKOMST.VASTGESTELD_FEIT,
      waarom: `de brondata is niet te lezen: ${b.pc6.waarom}`,
      wat_dit_niet_betekent:
        'dit is GEEN uitspraak dat er in dit gebied geen congestie is. Er is niets gemeten.',
    });
  }

  const { index } = indexeerOpPostcode(b.pc6.waarde.rijen);
  const tennetIndex = new Map(
    (b.tennet.status === STATUS.GEMETEN ? b.tennet.waarde.rijen : [])
      .map((r) => [gebiedsnaam(r.tennet_id), r]),
  );

  const koppeling = gebiedenVoorPostcode(pc, { pc6index: index, tennet: tennetIndex });
  if (koppeling.zekerheid !== ZEKERHEID.EENDUIDIG) {
    return omhulsel(STATUS.ONBEKEND, null, {
      herkomst: HERKOMST.VASTGESTELD_FEIT,
      waarom: koppeling.waarom,
      zekerheid: koppeling.zekerheid,
    });
  }

  /* ---- de vier cellen: netvlak × richting, en nooit samengevoegd ---- */
  const cellen = [];
  for (const g of koppeling.gebieden) {
    for (const s of g.statussen) {
      cellen.push(netvlakstatus({
        netvlak: g.gebied.netvlak,
        richting: s.richting,
        kleurcel: s.status.code === null ? '' : String(s.status.code),
        gebied_id: g.gebied.identificatie,
        gebied_naam: g.gebied.naam,
        gebiedssoort: g.gebied.niveau,
        beheerder: g.gebied.beheerder,
        vernieuwd_op: g.gebied.vernieuwd_op,
      }));
    }
  }

  const perRichting = {};
  for (const r of Object.keys(RICHTING)) {
    const vanDezeRichting = cellen.filter((c) => c.richting === r);
    perRichting[r] = Object.freeze({
      netvlakken: Object.freeze(vanDezeRichting),
      /* DE AFGELEIDE COMBINATIE, met de gepubliceerde regel erbij. Zij staat
         NAAST de netvlakken en vervangt ze niet. */
      afgeleid: strengsteNetvlak(vanDezeRichting),
    });
  }

  /* ---- de netuitbreidingen, over beide sleutelruimtes ---- */
  const vgIds = koppeling.gebieden
    .filter((g) => g.gebied.soort === CAPGEBIEDSOORT.VOEDINGSGEBIED)
    .map((g) => g.gebied.identificatie);
  const cgNamen = koppeling.gebieden
    .flatMap((g) => (g.congestiegebied ? Object.values(g.congestiegebied) : []))
    .filter(Boolean);
  const nuJaar = Number(String(nu || new Date().toISOString().slice(0, 10)).slice(0, 4));
  const uitbreidingen = uitbreidingenVoorGebied({
    voedingsgebieden: vgIds,
    congestiegebieden: cgNamen,
    projectrijen: b.projecten.status === STATUS.GEMETEN ? b.projecten.waarde.rijen : [],
    nu_jaar: nuJaar,
  });

  /* ---- de MW-getallen en het verwachte oplossingsjaar, per richting ---- */
  const jaarrijen = (b.jaren.status === STATUS.GEMETEN ? b.jaren.waarde.rijen : [])
    .filter((r) => vgIds.includes(gebiedsnaam(r.voedingsgebied_id)));

  /* DE HUIDIGE STAND KOMT UIT `voedingsgebieden.csv` ALS DIE BINNEN IS, en
     anders uit de rij van dit jaar in de jaargranulariteitstabel. De twee
     dragen dezelfde kolommen, dus de rest van deze functie hoeft het verschil
     niet te kennen — maar het RESULTAAT draagt wél welke van de twee het was,
     want anders is een terugval onzichtbaar. */
  const nuRijen = (b.nu?.status === STATUS.GEMETEN ? b.nu.waarde.rijen : [])
    .filter((r) => vgIds.includes(gebiedsnaam(r.voedingsgebied_id)));
  const uitJaartabel = jaarrijen.find((r) => jaarUitCel(r.jaar) === nuJaar)
    || jaarrijen.sort((a, b2) => (jaarUitCel(a.jaar) ?? 9999) - (jaarUitCel(b2.jaar) ?? 9999))[0]
    || null;
  const huidigeJaarrij = nuRijen[0] || uitJaartabel;
  const bronVanDeGetallen = nuRijen.length
    ? 'voedingsgebieden.csv — de huidige stand zoals de bron die publiceert'
    : (uitJaartabel
      ? 'voedingsgebieden_year_granularity.csv — TERUGVAL: de huidige stand was niet op te halen, '
        + `dit is de rij voor jaar ${jaarUitCel(uitJaartabel.jaar)}`
      : null);

  const capaciteit = {};
  for (const r of Object.keys(RICHTING)) {
    const k = KOLOM_PER_RICHTING[r];
    const verzoeken = huidigeJaarrij ? getalUitCel(huidigeJaarrij[k.verzoeken]) : null;
    capaciteit[r] = Object.freeze({
      /* LET OP HET NIVEAU: VOEDINGSGEBIED. Deze getallen gaan over het gebied
         en nooit over een aansluiting; dat staat in elke waarde zelf. */
      aanwezig: maakWaarde({
        ruw: huidigeJaarrij?.[k.aanwezig], eenheid: 'MW', niveau: NIVEAU.VOEDINGSGEBIED,
      }),
      benodigd: maakWaarde({
        ruw: huidigeJaarrij?.[k.benodigd], eenheid: 'MW', niveau: NIVEAU.VOEDINGSGEBIED,
      }),
      unieke_verzoeken: maakWaarde({
        ruw: huidigeJaarrij?.[k.verzoeken], eenheid: 'aantal', niveau: NIVEAU.VOEDINGSGEBIED,
      }),
      /* HIER ZIT HET ONDERSCHEID DAT DIT PRODUCT MOET MAKEN. Een leeg
         wachtrijveld bij MEER DAN NUL verzoeken is ONDERDRUKT en niet
         ONBEKEND: er staat iemand in de rij en het vermogen staat er niet.
         HET AANTAL VERZOEKEN GAAT MEE, want het bepaalt of de bron haar eigen
         onderdrukkingsregel als reden kan dragen — zie `maakWaarde()`. */
      wachtrij: maakWaarde({
        ruw: huidigeJaarrij?.[k.wachtrij], eenheid: 'MW', niveau: NIVEAU.VOEDINGSGEBIED,
        onderdrukt: verzoeken !== null && verzoeken > 0,
        verzoeken,
      }),
      verwachte_oplossing: huidigeJaarrij ? verwachteOplossing(huidigeJaarrij, r, { nu_jaar: nuJaar }) : null,
      aantoonbaar_opgelost: huidigeJaarrij
        ? aantoonbaarOpgelost({
          verwacht: verwachteOplossing(huidigeJaarrij, r, { nu_jaar: nuJaar }),
          kleurcel: index.get(pc)?.[k.kleur],
          nu_jaar: nuJaar,
        })
        : null,
      jaar_van_de_getallen: huidigeJaarrij ? jaarUitCel(huidigeJaarrij.jaar) : null,
      bron_van_de_getallen: bronVanDeGetallen,
      /* DE CONGESTIE-URL VAN DE NETBEHEERDER ZELF, als de bron hem geeft.
         Gemeten: 551 van de 1.701 rijen dragen hem niet. Hij is de enige
         verwijzing waarmee een lezer het onderzoeksrapport kan nazoeken. */
      congestie_url: huidigeJaarrij ? (gebiedsnaam(huidigeJaarrij.congestie_url) || null) : null,
    });
  }

  /* ---- de MW-getallen van TENNET, per congestiegebied en per richting ----
     APART VAN DE RNB-GETALLEN, en niet optelbaar. De bron: "De wachtrij op de
     TenneT kaartlaag betreft enkel TenneT klanten. … Hier zit geen overlap in."
     En let op: het congestiegebied kan per richting VERSCHILLEN — gemeten op
     2026-11-30: 23 van de 271 stations, na trimmen van de gebiedsnaam; zie de
     aantekening bij `congestiegebied` in koppeling.mjs — dus de rij wordt per
     richting opgezocht. */
  const tnGebiedsrijen = b.tennetgebieden?.status === STATUS.GEMETEN ? b.tennetgebieden.waarde.rijen : [];
  const tnCongestiegebied = koppeling.gebieden
    .find((g) => g.gebied.netvlak === NETVLAK.HOOGSPANNING_TENNET)?.congestiegebied || null;

  const capaciteitTennet = {};
  for (const r of Object.keys(RICHTING)) {
    const naam = tnCongestiegebied ? tnCongestiegebied[r] : null;
    const rij = naam ? tnGebiedsrijen.find((x) => gebiedsnaam(x.congestiegebied) === naam) : null;
    const k = KOLOM_PER_RICHTING[r];
    if (!rij) {
      capaciteitTennet[r] = Object.freeze({
        congestiegebied: naam,
        soort: WAARDESOORT.ONBEKEND,
        waarom: naam
          ? `congestiegebied '${naam}' staat niet in tennetgebieden.csv`
          : 'voor dit adres is geen TenneT-congestiegebied bekend',
      });
      continue;
    }
    const verzoeken = getalUitCel(rij[k.verzoeken]);
    capaciteitTennet[r] = Object.freeze({
      congestiegebied: naam,
      netvlak: NETVLAK.HOOGSPANNING_TENNET,
      aanwezig: maakWaarde({ ruw: rij[k.aanwezig], eenheid: 'MW', niveau: NIVEAU.CONGESTIEGEBIED }),
      benodigd: maakWaarde({ ruw: rij[k.benodigd], eenheid: 'MW', niveau: NIVEAU.CONGESTIEGEBIED }),
      unieke_verzoeken: maakWaarde({ ruw: rij[k.verzoeken], eenheid: 'aantal', niveau: NIVEAU.CONGESTIEGEBIED }),
      wachtrij: maakWaarde({
        ruw: rij[k.wachtrij], eenheid: 'MW', niveau: NIVEAU.CONGESTIEGEBIED,
        onderdrukt: verzoeken !== null && verzoeken > 0,
        verzoeken,
      }),
      verwachte_oplossing: verwachteOplossing(rij, r, { nu_jaar: nuJaar }),
      /* `info` is bij TenneT vaker gevuld dan bij de RNB's en bevat een
         inhoudelijk voorbehoud van de netbeheerder zelf. Dat hoort mee. */
      info_van_de_netbeheerder: gebiedsnaam(rij.info),
      congestie_url: gebiedsnaam(rij.congestie_url),
      jaar_van_de_getallen: jaarUitCel(rij.jaar),
      optelbaar_bij_de_rnb_getallen: false,
      optelbaar_waarom:
        'NIET optellen bij de getallen van de regionale netbeheerder. De bron: "De wachtrij op de '
        + 'TenneT kaartlaag betreft enkel TenneT klanten. … Hier zit geen overlap in." Het zijn twee '
        + 'netvlakken met twee verschillende klantengroepen.',
    });
  }

  /* ---- veroudering per netbeheerder ---- */
  const beheerders = [...new Set(koppeling.gebieden.map((g) => g.gebied.beheerder_sleutel).filter(Boolean))];
  const veroudering = Object.fromEntries(beheerders.map((s) => [
    s,
    verouderdheid(VERNIEUWD_OP[s] ?? null, {
      ...(nu ? { nu } : {}),
      max_dagen: VERNIEUWINGSBELOFTE.max_dagen_kleur,
    }),
  ]));

  const dekking = Object.fromEntries(beheerders.map((s) => [s, dekkingsvoorbehoud(s)]));

  const waarde = {
    postcode: pc,
    gemeentecode: koppeling.gemeentecode,
    gemeentenaam: koppeling.gemeentenaam,
    provincie: koppeling.provincie,
    gebieden: koppeling.gebieden.map((g) => g.gebied),
    per_richting: perRichting,
    /* TWEE CAPACITEITSBLOKKEN MET TWEE NAMEN, en dat is bewust: een aanroeper
       die blind `capaciteit` leest, krijgt de getallen van het
       middenspanningsnet en nooit per ongeluk een mengsel van twee netvlakken.
       Zie `capaciteit_hoogspanning_tennet` voor het andere netvlak. */
    capaciteit,
    capaciteit_hoogspanning_tennet: Object.freeze(capaciteitTennet),
    netuitbreidingen: uitbreidingen,
    veroudering,
    dekking_netuitbreidingen: dekking,
    volledigheid: volledigheidVanKoppeling(koppeling.gebieden),
    bronversie: b.bronversie,
    /* DE HARDE GRENS, in het resultaat zelf en niet in een voetnoot. */
    geldt_voor: 'GEBIED',
    geldt_niet_voor: GELDT_NIET_VOOR,
    niet_opgehaald: b.niet_opgehaald,
  };

  /* DE STRUCTUURTOETS LOOPT OP HET RESULTAAT ZELF, elke keer. Draagt het
     object toch een aansluitveld, dan komt er geen status uit maar een fout —
     want een rapport met zo'n veld erin is erger dan geen rapport. */
  const geweigerd = grensOfFout(waarde);
  if (geweigerd) return geweigerd;

  return omhulsel(STATUS.GEMETEN, Object.freeze(waarde), {
    herkomst: HERKOMST.VASTGESTELD_FEIT,
    bronversie: b.bronversie,
    disclaimer_bron: DISCLAIMER_BRON,
    afrading_bron: AFRADING_BRON,
    voorbehoud:
      'De capaciteitskaart geeft gebiedsinformatie per voedingsgebied en per congestiegebied. Zij '
      + 'zegt niets over uw aansluiting: niet over uw aansluitwaarde, niet over uw gecontracteerde '
      + 'transportvermogen, niet over uw plaats in een wachtrij en niet of teruglevering op uw '
      + 'aansluiting mogelijk is. Alleen uw netbeheerder kan dat op uw EAN-nummer zeggen.',
  });
}

/**
 * Hetzelfde voor een hele gemeente: een LIJST gebieden en geen keuze.
 *
 * @param {string|number} gemeentecode
 * @param {object} [opties]
 */
export async function gebiedsstatusVoorGemeente(gemeentecode, { bestanden = null } = {}) {
  const gc = gemeentecodeUitCel(gemeentecode) || gemeentecodeUitCel(String(gemeentecode));
  if (!gc) {
    return omhulsel(STATUS.ONBEKEND, null, {
      herkomst: HERKOMST.VASTGESTELD_FEIT,
      waarom: `'${gemeentecode}' is geen kale gemeentecode van vier cijfers`,
    });
  }
  const b = bestanden || await laadBestanden({ gemeentecodes: [gc] });
  if (b.pc6.status !== STATUS.GEMETEN) {
    return omhulsel(STATUS.FOUT, null, {
      herkomst: HERKOMST.VASTGESTELD_FEIT,
      waarom: `de brondata is niet te lezen: ${b.pc6.waarom}`,
      wat_dit_niet_betekent: 'dit is GEEN uitspraak dat er in deze gemeente geen congestie is.',
    });
  }
  const g = gebiedenVoorGemeente(gc, b.pc6.waarde.rijen);
  const status = g.zekerheid === ZEKERHEID.GEWEIGERD
    ? STATUS.GEWEIGERD
    : (g.zekerheid === ZEKERHEID.GEEN ? STATUS.ONBEKEND : STATUS.GEMETEN);
  const gemeentewaarde = status === STATUS.GEMETEN ? Object.freeze({
    ...g,
    geldt_voor: 'GEBIED',
    geldt_niet_voor: GELDT_NIET_VOOR,
    bronversie: b.bronversie,
  }) : null;

  /* DEZELFDE STRUCTUURTOETS ALS OP DE POSTCODEROUTE, en zij stond hier niet.
     De eerste helft van het acceptatiecriterium van CAP-01 — *"geen
     individuele aansluitcapaciteit uit gebiedscongestie"* — werd alleen door
     `gebiedsstatusVoorPostcode()` afgedwongen. Deze route spreidt met `...g`
     de hele uitkomst van `gebiedenVoorGemeente()` uit, en die bouwt haar
     gebieden uit de BRONKOLOMMEN.

     GEMETEN WAT ER VANDAAG GEBEURT, zodat hier geen defect wordt geclaimd dat
     er niet is: `gebiedenVoorGemeente()` en `capGebied()` zetten elk veld bij
     naam en spreiden geen enkele ruwe rij, dus er LEKT vandaag niets. Dit is
     dus hardening en geen reparatie — maar de grens hoort een eigenschap van
     de LAAG te zijn en niet van één van haar twee ingangen. Dezelfde functie
     als op de postcoderoute, zodat de twee niet uiteen kunnen lopen. */
  const geweigerd = gemeentewaarde ? grensOfFout(gemeentewaarde) : null;
  if (geweigerd) return geweigerd;

  return omhulsel(status, gemeentewaarde, {
    herkomst: HERKOMST.VASTGESTELD_FEIT,
    zekerheid: g.zekerheid,
    bevestiging_nodig: Boolean(g.bevestiging_nodig),
    waarom: g.waarom,
    disclaimer_bron: DISCLAIMER_BRON,
  });
}

/* ============================================================================
   DE MACHINELEESBARE STAND — ÉÉN AFLEIDING, DRIE AFNEMERS
   ----------------------------------------------------------------------------
   Deze functie stond als anonieme IIFE in `modules.mjs`. Zij staat hier omdat
   er inmiddels drie lagen hetzelfde moeten weten — de netbeheerdermodule, de
   managementsamenvatting en de portefeuille-intelligence — en omdat de regel
   die zij afdwingt (§13) de duurste regel van deze laag is om na te bouwen.

   VIER WAARDEN EN NIET TWEE: twee richtingen maal twee netvlakken.

   GEMETEN WAAROM. Een eerste versie nam per richting de ZWAARSTE kleur over
   beide netvlakken. Voor 7532CC gaf dat `teruglevering: ROOD`, terwijl de
   regionale netbeheerder daar TRANSPARANT geeft en alleen TenneT rood staat.
   Dat is de samenvoeging die §13 verbiedt: het middenspanningsnet van de
   netbeheerder en het hoogspanningsnet van TenneT zijn twee netten, en welke
   van de twee knelt, bepaalt wie de klant moet bellen.

   `beperkt_afname` en `beperkt_teruglevering` staan er als afgeleide BOOLEAN
   naast, want daar rust het leadsignaal op. Die afleiding verliest de
   netvlakken niet — zij staan ernaast — en zegt alleen "er is een beperking in
   deze richting", wat waar is zodra één van de twee netten knelt.

   GEEN CIJFER, GEEN WACHTRIJ, GEEN VERMOGEN. Zodra een getal uit deze bron aan
   één adres wordt gehangen, wordt het een uitspraak over de aansluiting (§11).

   `null` BETEKENT NIET GEMETEN en nooit "geen beperking". Dat onderscheid is in
   dit onderwerp het verschil tussen een voorbehoud en een verkeerde
   investering.

   ----------------------------------------------------------------------------
   EN DAT LAATSTE STOND ER WEL, MAAR DE CODE DEED HET NIET. Gevonden door een
   onafhankelijke review op 3 december 2026, bevestigd en hier gerepareerd.

   De afleiding was:

       const beperkend = (kleuren) => Object.values(kleuren)
         .some((k) => k === 'ROOD' || k === 'ORANJE' || k === 'GEEL');
       beperkt_afname: Object.keys(afname).length ? beperkend(afname) : null,

   Twee gaten, en zij liepen dezelfde kant uit — naar "er is ruimte":

   1 · GRIJS IS GEEN RUIMTE. Kleurcode -1 betekent in de bron letterlijk *"Er is
       onvoldoende of onvoldoende kwalitatieve data over dit gebied
       beschikbaar"*. `beperkend()` gaf daarop `false`, en `false` leest door de
       hele keten als "geen beperking". Vier grijze cellen leverden
       `beperkt_afname: false`, een kerncijfertegel "afname ruimte, terug
       ruimte" en het leadsignaal `congestie_geen_beperking` met herkomst
       GEMETEN. Dat is een geruststelling over een gebied waarover de bron
       niets zegt.

   2 · `Object.keys(afname).length` TELT SLEUTELS, NIET METINGEN. Die sleutels
       zet `perNetvlak()` zelf, voor elk netvlak dat in de rij voorkomt — ook
       als de kleur `null` is. De drempel die "is er iets gemeten" moest
       bewaken, bewaakte dus "heeft deze rij netvlakken", en dat is altijd zo.

   DE REPARATIE scheidt drie standen in plaats van twee, en leidt de
   meetbaarheid af uit de KLEUR-tabel in plaats van uit een tweede handlijst:

       true   ten minste één GEMETEN netvlak knelt
       false  ALLE netvlakken zijn gemeten en geen enkele knelt
       null   er is geen netvlak, of een netvlak is niet gemeten en geen enkel
              gemeten netvlak knelt

   `true` gaat vóór `null`: knelt het regionale net en is TenneT onbekend, dan
   is "er is een beperking in deze richting" een geldige conclusie. Omgekeerd
   niet — één gemeten TRANSPARANT naast één GRIJS is géén ruimte.
   ========================================================================== */
/* ============================================================================
   WELKE KLEUREN ZEGGEN IETS, EN WELKE ZEGGEN "IK WEET HET NIET"
   ----------------------------------------------------------------------------
   Afgeleid uit `KLEUR` in model.mjs en NIET met de hand opgeschreven. Een
   tweede handlijst naast een bestaande tabel is precies hoe GRIJS stil aan de
   goede kant van de streep belandde: `beperkend()` noemde drie kleuren en al
   het andere viel door naar "geen beperking".

   `KLEURNAAM_GEMETEN` draagt de kleuren waarvan de bron zegt dat zij een
   meting zijn (`soort: GEMETEN`). GRIJS valt er buiten, en een lege of
   onbekende cel levert helemaal geen kleurnaam op.

   `KLEURNAAM_BEPERKEND` moet wél met de hand, want "beperkend" is geen veld in
   de tabel: GEEL draagt `congestie: false` en is toch beperkend — zijn legenda
   is *"Transportcapaciteit beperkt beschikbaar zonder wachtrij"*. Dat is een
   redactionele keuze en geen afleiding.

   DE VANGRAIL DAAROP STAAT IN DE TOETSEN: zodra `KLEUR` een GEMETEN kleur
   krijgt die hier niet is ingedeeld, valt
   `capaciteit/test/machineleesbare-stand.test.mjs` om met de instructie hem in
   te delen. Zonder die haak zou een nieuwe kleur stil als "ruimte" lezen —
   dezelfde fout, een tabelregel later. */
export const KLEURNAAM_GEMETEN = Object.freeze(new Set(
  Object.values(KLEUR).filter((k) => k.soort === WAARDESOORT.GEMETEN).map((k) => k.naam),
));
export const KLEURNAAM_BEPERKEND = Object.freeze(new Set(['ROOD', 'ORANJE', 'GEEL']));

/**
 * De drie standen uit een kleurmap `{netvlak: kleurnaam|null}`.
 *
 * @returns {boolean|null} true = ten minste één gemeten netvlak knelt;
 *   false = alle netvlakken gemeten en geen enkele knelt; null = niet
 *   vastgesteld. Zie de uitleg boven `machineleesbareStand`.
 */
export function beperktUitKleuren(kleuren) {
  const waarden = Object.values(kleuren || {});
  if (!waarden.length) return null;
  /* `true` eerst: één gemeten knelpunt is een geldige conclusie, ook als het
     andere netvlak onbekend is. */
  if (waarden.some((k) => KLEURNAAM_BEPERKEND.has(k))) return true;
  /* Eén niet-gemeten netvlak maakt "geen beperking" onhoudbaar. */
  if (waarden.some((k) => !KLEURNAAM_GEMETEN.has(k))) return null;
  return false;
}

/* ============================================================================
   WELKE NETVLAKKEN DE UITKOMST VAN EEN RICHTING DRAGEN
   ----------------------------------------------------------------------------
   GEMETEN DEFECT, 5 december 2026, en het is de tweede helft van het
   acceptatiecriterium van CAP-01: *"regionale en landelijke netvlakken nooit
   samengevoegd"*.

   `machineleesbareStand()` zette hier:

       gebied:       w.per_richting.AFNAME?.netvlakken?.[0]?.gebied_naam
       vernieuwd_op: w.per_richting.AFNAME?.netvlakken?.[0]?.vernieuwd_op

   Dat is een POSITIONELE greep: cel `[0]` is het netvlak dat als eerste in
   `koppeling.gebieden` stond, en niet het netvlak waar de uitkomst op rust.
   Gemeten op de brondatafixture van 30 november, postcode 6441CV Brunssum —
   het geval dat de FAQ van de bron zelf als val noemt:

     MIDDENSPANNING_RNB   TRANSPARANT   TRBK Treebeek             2026-08-01
     HOOGSPANNING_TENNET  ROOD          Station Treebeek 150 kV   2026-10-19

   `beperkt_afname` werd `true` — terecht, want TenneT knelt — en ernaast stond
   `gebied: 'TRBK Treebeek'` en `vernieuwd_op: '2026-08-01'`: de naam en de
   meetdatum van het netvlak dat JUIST GEEN beperking meldt. Drie afnemers
   drukken dat letterlijk af — met een GREP-ANKER erbij en geen regelnummer,
   want dit zijn bestanden die deze laag niet beheert en een regelnummer daarin
   is binnen een dag onwaar (zie de kop boven en test/naden.test.mjs):

     module-samenvatting.mjs        'afname beperkt, terug beperkt', herkomst
                                    'gebiedsstand 2026-08-01'
       grep -n "gebiedsstand" scripts/rapport/module-samenvatting.mjs
     module-infrastructuur.mjs      'De capaciteitskaart meldt voor gebied TRBK
                                    Treebeek, stand 2026-08-01 een beperking op
                                    de afname en de teruglevering'
       grep -n "cs.vernieuwd_op" scripts/rapport/module-infrastructuur.mjs
     netbeheerder-intelligence.mjs  'voor het gebied van deze gemeente (TRBK
                                    Treebeek) … knelt'
       grep -n "congestie.vernieuwd_op" scripts/rapport/netbeheerder-intelligence.mjs

   en `congestiespreiding()` telt panden onder diezelfde naam. Dat is precies
   de samenvoeging die het criterium verbiedt: het knelpunt van het landelijke
   net wordt toegeschreven aan het gebied en de meetdatum van het regionale
   net. Commercieel bepaalt juist dát wie de klant moet bellen, en hier wees
   het naar de verkeerde partij.

   DE REPARATIE IS NIET "een ander netvlak kiezen" MAAR "de uitkomst mag niet
   van de VOLGORDE afhangen". Daarom leidt deze functie de dragende cellen af
   uit dezelfde twee kleurtabellen waar `beperktUitKleuren()` op rust — geen
   tweede handlijst — en loopt de attributie daarlangs:

     beperkt === true   de uitkomst rust op de BEPERKENDE gemeten cellen
     beperkt === false  alle netvlakken zijn gemeten en geen knelt; de uitkomst
                        rust op ALLE cellen samen
     beperkt === null   niet vastgesteld; er is niets te attribueren

   En waar de dragers het NIET eens zijn over de gebiedsnaam, komt er geen
   naam. Dat is de derde stand uit §13 toegepast op de attributie: niet
   "eenduidig", niet "verzonnen", maar NIET TOE TE WIJZEN met de reden erbij.
   De afnemers hebben die terugval al (`cs.gebied ? … : 'dit gebied'`), en de
   volledige tabel per netvlak staat ongewijzigd in `rapportblok()`.
   ========================================================================== */

/**
 * De cellen van ÉÉN richting waarop de uitkomst van die richting rust.
 *
 * Spiegelt `beperktUitKleuren()` regel voor regel: dezelfde drie standen,
 * afgeleid uit dezelfde twee tabellen.
 *
 * @param {object[]} cellen de netvlakcellen van één richting
 * @returns {object[]} de dragende cellen; leeg wanneer er niets is vastgesteld
 */
export function dragendeNetvlakken(cellen) {
  const lijst = (cellen || []).filter((c) => c && c.netvlak);
  if (!lijst.length) return [];
  const kleurVan = (c) => c.status?.kleur || null;
  const beperkend = lijst.filter((c) => KLEURNAAM_BEPERKEND.has(kleurVan(c)));
  /* `true` eerst, net als in `beperktUitKleuren()`: één gemeten knelpunt is een
     geldige conclusie, ook als het andere netvlak onbekend is. */
  if (beperkend.length) return beperkend;
  /* Eén niet-gemeten netvlak maakt "geen beperking" onhoudbaar — en dan is er
     ook geen uitkomst om aan een netvlak toe te schrijven. */
  if (lijst.some((c) => !KLEURNAAM_GEMETEN.has(kleurVan(c)))) return [];
  return lijst;
}

/**
 * De attributie van de dragende cellen: één gebied en één datum, of geen.
 *
 * @param {object[]} dragers de cellen uit `dragendeNetvlakken()`, over beide
 *   richtingen samengenomen
 */
export function attributieVanDragers(dragers) {
  const lijst = (dragers || []).filter(Boolean);
  const namen = [...new Set(lijst.map((c) => c.gebied_naam).filter(Boolean))];
  const data = [...new Set(lijst.map((c) => c.vernieuwd_op).filter(Boolean))].sort();
  return {
    /* EENDUIDIG OF NIETS. Twee netvlakken met twee namen hebben geen
       gezamenlijke naam, en er een van de twee uit kiezen is de samenvoeging
       die CAP-01 verbiedt. */
    gebied: namen.length === 1 ? namen[0] : null,
    /* DE OUDSTE VAN DE DRAGERS. Een stand is niet frisser dan zijn stalste
       drager; de jongste nemen zou de uitkomst actueler laten lijken dan de
       meting waarop zij rust. */
    vernieuwd_op: data.length ? data[0] : null,
    netvlakken: Object.freeze(lijst.map((c) => c.netvlak)),
    /* Per netvlak zijn EIGEN naam en datum, zodat niets verloren gaat wanneer
       de gezamenlijke naam wegvalt. */
    per_netvlak: Object.freeze(Object.fromEntries(lijst.map((c) => [
      c.netvlak,
      Object.freeze({ gebied: c.gebied_naam ?? null, vernieuwd_op: c.vernieuwd_op ?? null }),
    ]))),
    waarom: namen.length > 1
      ? `de uitkomst rust op ${lijst.length} netvlakken met verschillende gebiedsnamen `
        + `(${namen.join(' / ')}); één naam noemen zou het ene netvlak aan het andere toeschrijven`
      : (namen.length ? null : 'geen van de dragende netvlakken draagt een gebiedsnaam'),
  };
}

export function machineleesbareStand(statusOmhulsel) {
  const c = statusOmhulsel;
  if (c?.status !== STATUS.GEMETEN) return null;
  const w = c.waarde;
  if (!w?.per_richting) {
    /* De gemeentevorm: meerduidig, en met opzet geen richting. */
    return Array.isArray(w?.gebieden)
      ? { vorm: 'MEERDUIDIG', gebieden: w.gebieden.length, afname: null, teruglevering: null }
      : null;
  }
  const cellenVan = (richting) => w.per_richting[richting]?.netvlakken || [];
  /* DE LUS BLIJFT ZOALS ZIJ WAS, met de `if (v.netvlak)` erin en niet in een
     filter ervoor. Die regel is het ANKER van mutatie M63-02 in
     scripts/qa/mutatie-klassen-63.mjs, en een anker met nul treffers meldt een
     overlever die niets met de toetsen te maken heeft. `cellenVan()` ernaast
     is daarom niet voorgefilterd; `dragendeNetvlakken()` doet dat zelf. */
  const perNetvlak = (richting) => {
    const uit = {};
    for (const v of cellenVan(richting)) {
      if (v.netvlak) uit[v.netvlak] = v.status?.kleur || null;
    }
    return uit;
  };
  const afname = perNetvlak('AFNAME');
  const teruglevering = perNetvlak('TERUGLEVERING');

  const dragersAfname = dragendeNetvlakken(cellenVan('AFNAME'));
  const dragersTerug = dragendeNetvlakken(cellenVan('TERUGLEVERING'));
  const samen = attributieVanDragers([...dragersAfname, ...dragersTerug]);

  return {
    vorm: 'PER_RICHTING',
    afname,
    teruglevering,
    beperkt_afname: beperktUitKleuren(afname),
    beperkt_teruglevering: beperktUitKleuren(teruglevering),
    gebied: samen.gebied,
    vernieuwd_op: samen.vernieuwd_op,
    /* DE ATTRIBUTIE PER RICHTING, want afname en teruglevering kunnen op
       verschillende netvlakken rusten — gemeten op 7532CC (afname regionaal,
       teruglevering landelijk). Wie één zin per richting schrijft, hoort hier
       het netvlak van DIE richting te vinden. */
    herkomst_afname: Object.freeze(attributieVanDragers(dragersAfname)),
    herkomst_teruglevering: Object.freeze(attributieVanDragers(dragersTerug)),
    /* En waarom er geen gezamenlijke naam is, als die er niet is. */
    gebied_waarom: samen.gebied ? null : samen.waarom,
  };
}

/* ============================================================================
   DE SPREIDING OVER EEN LIJST GEBIEDEN
   ----------------------------------------------------------------------------
   Voor een portefeuille en voor een collectieve verkenning is de vraag niet
   "wat is de stand hier" maar "hoeveel van mijn panden staan in een gebied waar
   het knelt, en in welke richting". Dat is het getal waarop een eigenaar met
   veertig panden zijn volgorde bepaalt.

   DRIE GRENZEN, en zij zijn alle drie de reden dat deze functie bestaat in
   plaats van een telling bij de aanroeper:

     1 · §11 — DIT BLIJFT EEN GEBIEDSTELLING. De uitkomst zegt "zestien panden
         staan in een gebied waar de teruglevering knelt", en nooit "van deze
         zestien panden kan de aansluiting niet terugleveren". Daarom reist het
         voorbehoud mee in de uitkomst en niet alleen in de opmaak.
     2 · §13 — DE TWEE RICHTINGEN BLIJVEN APART, en ook de twee netvlakken. Een
         pand kan in de ene richting knellen en in de andere niet, en dat is
         commercieel het hele verschil.
     3 · NIET VASTGESTELD IS EEN EIGEN BAK. Een pand zonder postcode, een
         postcode buiten de voorraad en een meerduidige gemeente zijn drie
         verschillende redenen en geen van drieën is "geen beperking". Zij
         worden geteld, met hun reden, en de noemer blijft het totaal.

   DE AANROEPER LEVERT DE STANDEN AAN. Deze functie doet geen enkele opvraging:
   zij krijgt per pand het resultaat van `machineleesbareStand()` of `null`, en
   telt. Dat houdt haar zuiver en toetsbaar, en het houdt de bronopvraging op
   één plek.
   ========================================================================== */
export function congestiespreiding(invoer) {
  const rijen = Array.isArray(invoer) ? invoer : [];
  const totaal = rijen.length;
  if (!totaal) {
    return { status: STATUS.ONBEKEND, waarom: 'er zijn geen panden om over te tellen', totaal: 0 };
  }

  const leeg = () => ({ beperkt: 0, ruimte: 0, niet_vastgesteld: 0 });
  const per_richting = { AFNAME: leeg(), TERUGLEVERING: leeg() };
  /* Per netvlak apart, zodat zichtbaar blijft WELK net knelt — dat bepaalt wie
     de klant moet bellen en is dus geen detail. */
  const per_netvlak = {
    AFNAME: { MIDDENSPANNING_RNB: leeg(), HOOGSPANNING_TENNET: leeg() },
    TERUGLEVERING: { MIDDENSPANNING_RNB: leeg(), HOOGSPANNING_TENNET: leeg() },
  };
  const redenen = new Map();
  const gebieden = new Map();
  let gemeten = 0;
  let meerduidig = 0;

  const knelt = (kleur) => KLEURNAAM_BEPERKEND.has(kleur);

  for (const rij of rijen) {
    const stand = rij?.stand || null;
    if (!stand || stand.vorm !== 'PER_RICHTING') {
      const reden = stand?.vorm === 'MEERDUIDIG'
        ? 'de gemeente valt onder meerdere congestiegebieden en wij kiezen er geen'
        : (rij?.waarom || 'voor dit pand is geen gebiedsstand vastgesteld');
      if (stand?.vorm === 'MEERDUIDIG') meerduidig += 1;
      redenen.set(reden, (redenen.get(reden) || 0) + 1);
      for (const r of ['AFNAME', 'TERUGLEVERING']) {
        per_richting[r].niet_vastgesteld += 1;
        for (const nv of ['MIDDENSPANNING_RNB', 'HOOGSPANNING_TENNET']) {
          per_netvlak[r][nv].niet_vastgesteld += 1;
        }
      }
      continue;
    }
    gemeten += 1;
    if (stand.gebied) gebieden.set(stand.gebied, (gebieden.get(stand.gebied) || 0) + 1);

    for (const r of ['AFNAME', 'TERUGLEVERING']) {
      const kleuren = r === 'AFNAME' ? stand.afname : stand.teruglevering;
      const beperkt = r === 'AFNAME' ? stand.beperkt_afname : stand.beperkt_teruglevering;
      if (beperkt === null) per_richting[r].niet_vastgesteld += 1;
      else if (beperkt) per_richting[r].beperkt += 1;
      else per_richting[r].ruimte += 1;

      for (const nv of ['MIDDENSPANNING_RNB', 'HOOGSPANNING_TENNET']) {
        const k = kleuren?.[nv];
        /* `!KLEURNAAM_GEMETEN.has(k)` en niet `!k`. Een GRIJS is een WAARDE —
           de string 'GRIJS' is waarheidswaar — en viel daarom door naar
           `ruimte`. Eén `congestiespreiding` kon zo zichzelf tegenspreken:
           `per_richting.ruimte = 1` naast `per_netvlak.*.niet_vastgesteld = 1`.
           Dezelfde reparatie als bij `beperktUitKleuren`; zie de uitleg daar. */
        if (!KLEURNAAM_GEMETEN.has(k)) per_netvlak[r][nv].niet_vastgesteld += 1;
        else if (knelt(k)) per_netvlak[r][nv].beperkt += 1;
        else per_netvlak[r][nv].ruimte += 1;
      }
    }
  }

  return {
    status: STATUS.GEMETEN,
    bron: 'Capaciteitskaart elektriciteitsnet, Netbeheer Nederland',
    totaal,
    gemeten,
    meerduidig,
    per_richting,
    per_netvlak,
    /* De gebieden met hun aantal, aflopend. Geen top-N-afkapping zonder
       melding: `gebieden_totaal` zegt hoeveel er zijn, de lijst is de volledige
       lijst en de aanroeper kapt af met zijn eigen zichtbare grens. */
    gebieden: [...gebieden.entries()]
      .map(([naam, panden]) => ({ naam, panden }))
      .sort((a, b) => b.panden - a.panden || String(a.naam).localeCompare(String(b.naam))),
    niet_vastgesteld: [...redenen.entries()]
      .map(([waarom, panden]) => ({ waarom, panden }))
      .sort((a, b) => b.panden - a.panden),
    voorbehoud:
      'Dit is een telling over GEBIEDEN en niet over aansluitingen. Dat een pand in een gebied '
      + 'staat waar de netbeheerder een beperking meldt, zegt niet dat de aansluiting van dát pand '
      + 'niets meer kan — en het omgekeerde geldt ook: in een gebied zonder melding kan een '
      + 'afzonderlijke aansluiting toch vol zitten. Afname en teruglevering staan apart omdat het '
      + 'twee verschillende gesprekken met de netbeheerder zijn.',
  };
}

/**
 * Het rapportblok dat naad 3 nodig heeft.
 *
 * Geeft dezelfde blokvorm als `module-infrastructuur.mjs` gebruikt: een lijst
 * met `{soort, kop, kolommen, rijen, voet}` en `{soort: 'voorbehoud', kop, tekst}`.
 * SYNCHROON — het krijgt het resultaat van `gebiedsstatusVoorPostcode()` mee.
 */
export function rapportblok(statusOmhulsel) {
  const o = statusOmhulsel || {};
  if (o.status !== STATUS.GEMETEN || !o.waarde) {
    return {
      blokken: [{
        soort: 'voorbehoud',
        kop: 'Transportcapaciteit in dit gebied',
        tekst:
          `Wij hebben voor dit adres geen congestiestatus kunnen vaststellen. ${o.waarom || ''} `
          + 'Dat is geen uitspraak dat er ruimte op het net is: er is niets gemeten. De actuele '
          + `status staat bij de bron zelf: ${BRON_URL}`,
      }],
      bronnen: [BRON],
    };
  }
  const w = o.waarde;
  const labelRichting = { AFNAME: 'Afname', TERUGLEVERING: 'Teruglevering' };
  const labelNetvlak = {
    MIDDENSPANNING_RNB: 'Regionale netbeheerder (middenspanning)',
    HOOGSPANNING_TENNET: 'TenneT (hoogspanning)',
  };

  const rijen = [];
  for (const r of Object.keys(RICHTING)) {
    for (const c of w.per_richting[r].netvlakken) {
      rijen.push([
        labelRichting[r],
        labelNetvlak[c.netvlak] || c.netvlak,
        c.status.soort === WAARDESOORT.GEMETEN
          ? `${c.status.kleur.toLowerCase()} — ${c.status.legenda}`
          : 'onbekend',
        c.gebied_naam || c.gebied_id || '—',
        c.vernieuwd_op || 'onbekend',
      ]);
    }
  }

  const blokken = [{
    soort: 'tabel',
    kop: 'Congestiestatus in dit gebied, per netvlak en per richting',
    kolommen: ['Richting', 'Netvlak', 'Status', 'Gebied', 'Vernieuwd op'],
    rijen,
    voet:
      'Afname en teruglevering zijn twee verschillende vragen, en het middenspanningsnet van uw '
      + 'netbeheerder en het hoogspanningsnet van TenneT zijn twee verschillende netten. Een gebied '
      + 'kan op het ene net ruimte hebben en op het andere niet; wij voegen die statussen daarom '
      + 'niet samen.',
  }];

  /* DE CIJFERS, PER NETVLAK APART EN MET DE SOORT ERBIJ.
     De soort is hier geen metadata maar de inhoud: 'onbekend' en '0 MW' zijn
     twee verschillende mededelingen en een tabel die ze allebei als een lege
     cel afdrukt, liegt. */
  function getalcel(v) {
    if (!v) return 'onbekend';
    if (v.soort === WAARDESOORT.GEMETEN) {
      return `${v.waarde.toLocaleString('nl-NL', { maximumFractionDigits: 1 })} ${v.eenheid === 'MW' ? 'MW' : ''}`.trim();
    }
    if (v.soort === WAARDESOORT.GEMETEN_NUL) return v.eenheid === 'MW' ? '0 MW (minder dan 0,5 MW)' : '0';
    if (v.soort === WAARDESOORT.ONDERDRUKT) return 'niet getoond door de netbeheerder';
    if (v.soort === WAARDESOORT.ONTBREKEND) return 'levert de bron niet';
    return 'onbekend';
  }

  const cijferrijen = [];
  for (const r of Object.keys(RICHTING)) {
    const rnb = w.capaciteit[r];
    cijferrijen.push([
      labelRichting[r], labelNetvlak.MIDDENSPANNING_RNB,
      getalcel(rnb.aanwezig), getalcel(rnb.benodigd), getalcel(rnb.wachtrij), getalcel(rnb.unieke_verzoeken),
    ]);
    const tn = w.capaciteit_hoogspanning_tennet?.[r];
    cijferrijen.push([
      labelRichting[r], labelNetvlak.HOOGSPANNING_TENNET,
      getalcel(tn?.aanwezig), getalcel(tn?.benodigd), getalcel(tn?.wachtrij), getalcel(tn?.unieke_verzoeken),
    ]);
  }
  blokken.push({
    soort: 'tabel',
    kop: 'Transportcapaciteit en wachtrij in dit gebied, per netvlak',
    kolommen: ['Richting', 'Netvlak', 'Aanwezig', 'Benodigd', 'Wachtrij', 'Verzoeken'],
    rijen: cijferrijen,
    voet:
      'Deze getallen gelden voor het hele voedingsgebied respectievelijk het hele '
      + 'congestiegebied, en zij zijn NIET bij elkaar op te tellen: de wachtrij van TenneT bestaat '
      + 'uit klanten met een hoogspanningsaansluiting en die van uw netbeheerder uit klanten op het '
      + 'middenspanningsnet. "Niet getoond door de netbeheerder" betekent dat er wél een wachtrij '
      + 'is: bij drie of minder partijen houdt de bron het vermogen achter omdat het herleidbaar zou '
      + 'zijn. "Onbekend" betekent dat de bron hier geen cijfer publiceert — niet dat het nul is.',
  });

  const uit = w.netuitbreidingen;
  if (uit.aantal) {
    blokken.push({
      soort: 'tabel',
      kop: 'Netuitbreidingen die in dit gebied gepland staan',
      kolommen: ['Project', 'Stand', 'Beoogd jaar', 'Netbeheerder', 'Bron'],
      rijen: uit.uitbreidingen.slice(0, 6).map((u) => [
        u.naam, u.stand.toLowerCase().replace(/_/g, ' '),
        u.opleverjaar === null ? 'onbekend' : String(u.opleverjaar) + (u.verstreken ? ' (verstreken)' : ''),
        u.netbeheerder || '—',
        u.bron_soort === 'INVESTERINGSPLAN' ? 'investeringsplan' : 'laatste inzichten',
      ]),
      voet:
        'De beoogde inbedrijfname is een indicatie en geen garantie. Eén verzwaring lost niet altijd '
        + 'de volledige congestie op, en een uitbreiding kan alleen capaciteit voor afname óf alleen '
        + 'voor teruglevering opleveren.'
        + (uit.aantal > 6 ? ` Er zijn er ${uit.aantal}; de volledige lijst staat in de bijlage.` : ''),
    });
  } else {
    const onvolledig = Object.values(w.dekking_netuitbreidingen || {}).filter((d) => d.volledig !== true);
    blokken.push({
      soort: 'voorbehoud',
      kop: 'Netuitbreidingen in dit gebied',
      tekst: onvolledig.length
        ? `In de brondata staat voor dit gebied geen netuitbreiding. Dat betekent hier niet dat er `
          + `niets gebouwd wordt: ${onvolledig[0].waarom}`
        : 'In de brondata staat voor dit gebied geen netuitbreiding. Deze netbeheerder publiceert '
          + 'zowel huidige als verwachte knelpunten, dus dit is een betekenisvol leeg resultaat.',
    });
  }

  /* HET ONDERSCHEID DAT ONDERNEMERS MAANDEN KOST — dezelfde regel die
     module-infrastructuur.mjs al draagt, nu met de gemeten status ernaast. */
  blokken.push({
    soort: 'voorbehoud',
    kop: 'Deze status gaat over het gebied en niet over uw aansluiting',
    tekst:
      'Wat hierboven staat, is de status van het voedingsgebied en van het hoogspanningsgebied '
      + 'waarin dit adres ligt. Het zegt niets over uw aansluitwaarde, niets over uw gecontracteerde '
      + 'transportvermogen, niets over uw plaats in een wachtrij en niets over de vraag of '
      + 'teruglevering op uw aansluiting mogelijk is. In een rood gebied kan uw bestaande '
      + 'aansluiting ruimte hebben die u niet gebruikt, en in een transparant gebied kan uw aanvraag '
      + 'toch afgewezen worden. Alleen uw netbeheerder kan op uw EAN-nummer zeggen wat er werkelijk '
      + `beschikbaar is. ${AFRADING_BRON}`,
  });

  blokken.push({
    soort: 'voorbehoud',
    kop: 'Herkomst en actualiteit',
    tekst:
      `Bron: ${BRON}, gemeten op ${o.opgehaald}. ${DISCLAIMER_BRON} `
      + 'De netbeheerder bepaalt zelf wanneer hij zijn gegevens vernieuwt; de kolom "Vernieuwd op" '
      + 'in de tabel hierboven noemt die datum. De bron zelf: "De kaart wordt dus niet altijd '
      + 'volledig ge-update."',
  });

  return { blokken, bronnen: [BRON], credit: RECHTEN_CAPACITEITSKAART.credit };
}
