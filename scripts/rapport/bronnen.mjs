/* ============================================================================
   REPORT ENGINE — BRONADAPTERS MET DATACONTRACT
   ----------------------------------------------------------------------------
   Eén adapter per bron. Elke adapter geeft hetzelfde omhulsel terug:

     { status, waarde, herkomst, bron, bron_url, opgehaald, dataversie, waarom }

   `status` is het belangrijkste veld en kent vier waarden:

     GEMETEN      er is een waarde, uit de genoemde bron
     ONBEKEND     de bron weet het niet — en dat is GEEN nulwaarde
     GEWEIGERD    wij mogen het niet gebruiken (licentie)
     FOUT         de bron was onbereikbaar of gaf iets onverwachts

   `herkomst` zegt wat voor soort gegeven het is, en dat is iets anders dan de
   bron: VASTGESTELD_FEIT, BEREKEND, INDICATIEVE_SCHATTING, AFGELEID of
   DOOR_GEBRUIKER_VERSTREKT.

   DRIE REGELS DIE IN DE CODE STAAN EN NIET IN EEN AFSPRAAK:

     1. Een ontbrekend energielabel betekent NIET dat een gebouw een slecht
        label heeft. Status ONBEKEND, nooit een geschatte waarde.
     2. Gebiedsgebonden netcongestie betekent NIET dat een individuele
        aansluiting geen transportcapaciteit heeft. De module draagt dat
        voorbehoud mee.
     3. Een dakoppervlak betekent NIET dat het dak technisch geschikt is voor
        zonnepanelen. De opbrengstindicatie draagt al haar aannames mee.

   LICENTIE. Elke adapter draagt zijn eigen `mag` met drie rechten: intern,
   klantrapport en publiek. Een bron met `klantrapport: false` kan technisch
   werken en wordt dan alsnog GEWEIGERD — zie `capaciteitskaart()`. Een
   technisch toegankelijk endpoint is geen bewijs van gebruiksrecht.
   ========================================================================== */
import { witteLijst } from '../witte-lijst.mjs';
import { beoordeelTreffer, UITKOMST, REDEN, redenVanBronuitslag } from '../seo/lib/adresmatch.mjs';
import { RECHTEN_CAPACITEITSKAART } from './capaciteit/bron.mjs';

export const STATUS = {
  GEMETEN: 'GEMETEN',
  ONBEKEND: 'ONBEKEND',
  GEWEIGERD: 'GEWEIGERD',
  FOUT: 'FOUT',
};

export const HERKOMST = {
  VASTGESTELD_FEIT: 'VASTGESTELD_FEIT',
  BEREKEND: 'BEREKEND',
  INDICATIEVE_SCHATTING: 'INDICATIEVE_SCHATTING',
  AFGELEID: 'AFGELEID',
  DOOR_GEBRUIKER_VERSTREKT: 'DOOR_GEBRUIKER_VERSTREKT',
};

/* De licentiepositie per bron, uit het API- en databronregister van fase 0.
   Dit is de ENIGE plek waar die rechten staan; een module die ze opnieuw
   opschrijft, loopt uit de pas. */
export const RECHTEN = witteLijst({
  /* DE LOCATIESERVER IS EEN RESOLVER, GEEN BRON. Gemeten in fase 2: geen
     licentieveld in de openapi, geen datasetrecord op data.overheid.nl. Dus
     `klantrapport: false` — en dat betekent niet dat wij hem niet gebruiken,
     maar dat geen enkel VELD van hem in een rapport terechtkomt. De identiteit
     die hij teruggeeft (vbo-id) slaan wij op; de weergave bouwen wij uit de
     BAG. Zie `adresregel()` hieronder. */
  pdok_locatieserver: {
    intern: true, klantrapport: false, publiek: false,
    licentie: 'GEEN licentieverklaring gevonden. Uitsluitend als resolver gebruiken; de getoonde gegevens komen uit de BAG.',
  },
  /* RVO — DE SUBSIDIEBEDRAGEN VAN SPRILA.
     GEEN LICENTIEVERKLARING GEMETEN. Wij hebben de RVO-pagina opgehaald en de
     bedragen overgenomen, maar de gebruiksvoorwaarden van rvo.nl zijn niet
     gelezen en worden hier dus niet beweerd.

     Waarom deze post toch op `klantrapport: true` staat: wat wij overnemen
     zijn BEDRAGEN uit een gepubliceerde subsidieregeling, geen tekst van de
     pagina. Een bedrag uit een regeling is een feit, en op feiten rust geen
     auteursrecht; de Auteurswet sluit wetten en besluiten bovendien expliciet
     uit. Dat is onze redenering en niet een verklaring van RVO — daarom staat
     zij hier voluit, zodat iemand haar kan tegenspreken.

     `publiek: false`: deze tabel mag in een klantrapportage, maar niet op een
     openbare pagina. Daar wordt zij een eigen informatieproduct, en dan is de
     vraag naar de voorwaarden van rvo.nl wél aan de orde.

     De CREDIT is verplicht. Wie deze bedragen leest moet zien dat ze van RVO
     komen en niet van Vibe Energy, al was het maar omdat zij veranderen
     zodra de regeling verandert.

     DE SLEUTEL IS `rvo_subsidies` EN NIET `rvo_sprila`. Register B kent deze
     bron al onder B9 ('RVO — subsidiepagina's: SPRILA, EIA, SDE++, ISDE') en
     integratiebeheer.mjs draagt hem onder die naam. Een tweede post voor
     dezelfde bron levert twee plekken op waar een recht kan staan, en dan is
     er geen enkele plek meer waar het staat. */
  rvo_subsidies: {
    intern: true, klantrapport: true, publiek: false,
    licentie: 'Geen licentieverklaring gemeten. Overgenomen zijn de BEDRAGEN uit een gepubliceerde subsidieregeling, niet de paginatekst.',
    credit: 'Subsidiebedragen: RVO — SPRILA',
  },
  /* WETTEN EN BESLUITEN. Artikel 11 van de Auteurswet sluit wetten, besluiten
     en verordeningen die door de openbare macht zijn uitgevaardigd expliciet
     uit van auteursrecht. Op de TEKST van een regeling rust dus geen
     gebruiksrecht dat wij moeten vragen.

     Dat is een uitzondering en geen vrijbrief. Wat hier onder valt: de tekst
     van de regeling en haar artikelnummers. Wat er NIET onder valt: de
     toelichtingen, de voorlichtingspagina's en de samenvattingen van RVO of
     een uitgever — dat zijn wel beschermde werken, en die staan hier dus ook
     niet onder maar onder `rvo_subsidies` of nergens.

     `publiek: true`: een wetsartikel citeren mag ook op een openbare pagina.
     De CREDIT noemt de regeling, want een lezer moet kunnen nazoeken welke
     tekst wij hebben gelezen en wanneer.

     DE SLEUTEL IS `wetten_overheid` EN NIET `wetgeving`. Het bronregister
     kent deze bron al onder die naam, met de gemeten val erbij: wetten.
     overheid.nl geeft HTTP 200 met een browsercontrole en is niet machinaal
     leesbaar. De teksten komen daarom via KOOP. Twee posten voor dezelfde
     bron zou twee plekken opleveren waar een recht kan staan. */
  wetten_overheid: {
    intern: true, klantrapport: true, publiek: true,
    licentie: 'Auteurswet artikel 11: op wetten, besluiten en verordeningen van de openbare macht rust geen auteursrecht. Geldt voor de REGELINGSTEKST, niet voor toelichtingen of voorlichting.',
    credit: 'Wettekst via KOOP (officielebekendmakingen.nl)',
  },
  pdok_bag_wfs: {
    intern: true, klantrapport: true, publiek: true,
    licentie: 'CC0 1.0 (ows:AccessConstraints), ows:Fees = none',
    credit: 'Basisregistratie Adressen en Gebouwen (BAG), Kadaster',
  },
  drie_d_bag: {
    intern: true, klantrapport: true, publiek: true,
    licentie: 'CC BY 4.0',
    /* De 3DBAG-voorwaarden eisen deze regel LETTERLIJK, en in gedrukte media
       de uitgebreide variant met een verwijzing naar 3dbag.nl. Hij staat
       daarom in de code naast de bron, niet in een stijlgids. */
    credit: '© 3DBAG door tudelft3d en 3DGI',
    credit_print: '© 3DBAG door tudelft3d en 3DGI — 3dbag.nl. Gegevens bewerkt door Vibe Energy.',
  },
  pvgis: {
    intern: true, klantrapport: true, publiek: true,
    /* Gemeten in fase 2: er is geen PVGIS-eigen licentietekst; de
       EC-kennisgeving scopet zich op "this website". Een EIGEN BEREKENING met
       PVGIS als invoer is een afgeleide en mag; de ruwe stralingsreeks
       herpubliceren is een open vraag. Het rapport doet het eerste. */
    licentie: 'EC-hergebruiksbesluit 2011/833/EU, CC BY 4.0 — met voorbehoud: geen licentietekst op de bron zelf',
    credit: 'Eigen berekening van Vibe Energy op basis van PVGIS (JRC, Europese Commissie)',
    voorwaarde: 'uitsluitend als eigen berekening presenteren, nooit als herpublicatie van de stralingsreeks',
  },
  cbs: {
    intern: true, klantrapport: true, publiek: true,
    licentie: 'CC BY 4.0 (Properties.License)',
    credit: 'CBS, CC BY 4.0',
    voorwaarde: 'altijd met de tabel-id en, waar de tabel er een draagt, de eenheid uit MeasureCodes',
  },
  /* Gemeente- en provincienaam. Gemeten op de collectiewortel:
     `license: CC BY 4.0`. Dit vervangt de Locatieserver voor de twee velden
     die in elk klantrapport staan. */
  /* CBS Gebiedsindelingen levert de gemeentegrens waarop de GEHELE
     gebiedsaggregatie rust: zonder die polygoon is er niets te tellen, want
     `bag:pand` draagt geen gemeentecode. Elk getal op het blad 'Dit gebied in
     cijfers' hangt er dus aan, terwijl het rapport alleen de BAG noemde.

     DE LICENTIE IS GEMETEN EN NIET AANGENOMEN. `licentie()` in
     adapters/cbs-gebiedsindelingen.mjs haalt hem op bij de collectiewortel
     van de dienst; gemeten op 30 november 2026 gaf die CC BY 4.0 terug met
     deze URL. CC BY verplicht tot naamsvermelding — vandaar `credit`, en
     vandaar dat de gebiedsmodule hem noemt. */
  /* KOOP — officiële bekendmakingen via het SRU-repository. De positie stond
     als `RECHTEN_KOOP_SRU` in adapters/koop-sru.mjs, met de opdracht erbij om
     hem bij integratie hiernaartoe te verhuizen; die integratie is nu gedaan.
     Het initiatievenregister en de Authority-laag rusten er allebei op.

     De licentiebepaling CC0 1.0 komt uit een eerdere meetronde en niet uit
     deze sessie; dat staat er met zoveel woorden bij, zodat niemand hem voor
     een verse meting aanziet. De VOORWAARDE is wél inhoudelijk: een
     bekendmaking zonder publicatiekenmerk en datum is niet terug te vinden,
     en dan is de verwijzing waardeloos. */
  koop_sru: {
    intern: true, klantrapport: true, publiek: true,
    licentie: 'CC0 1.0 — officiële publicaties via het KOOP-repository (vastgesteld in een eerdere meetronde, niet in deze sessie)',
    credit: 'Officiële bekendmakingen via KOOP (repository.overheid.nl) — CC0 1.0',
    voorwaarde: 'altijd met het publicatiekenmerk en de publicatiedatum erbij, en met een directe link naar de publicatie',
  },
  cbs_gebiedsindelingen: {
    intern: true, klantrapport: true, publiek: true,
    licentie: 'CC BY 4.0 (licentieverwijzing op de collectiewortel van de dienst)',
    licentie_url: 'https://creativecommons.org/licenses/by/4.0/deed.nl',
    credit: 'CBS Gebiedsindelingen — CC BY 4.0',
  },
  bestuurlijke_gebieden: {
    intern: true, klantrapport: true, publiek: true,
    licentie: 'CC BY 4.0 (licentieverwijzing op de collectiewortel van de dienst)',
    credit: 'Bestuurlijke Gebieden, Kadaster — CC BY 4.0',
  },
  /* Het netbeheerderregister is een AFGELEIDE van twee bronnen, en de tweede
     daarvan draagt een naamsvermeldingsplicht. Hier stond alleen
     'eigen afgeleide uit mijnaansluiting open data' — dat is een
     herkomstbewering en geen licentie, en het liet de CC BY 4.0-ingrediënt
     onvermeld in elk rapport. */
  netbeheerder_register: {
    intern: true, klantrapport: true, publiek: true,
    licentie: 'eigen afgeleide. Netbeheergebieden: Public Domain Mark 1.0 (Stichting Mijnaansluiting.nl). Gemeentegrenzen: CC BY 4.0 (CBS Gebiedsindelingen 2026).',
    credit: 'Netbeheergebieden: Stichting Mijnaansluiting.nl. Gemeentegrenzen: CBS Gebiedsindelingen, CC BY 4.0.',
  },
  projecten_eigen: { intern: true, klantrapport: true, publiek: true, licentie: 'eigen gegevens' },
  /* GECORRIGEERD. Het registerrecord op data.overheid.nl geeft
     `license_id = geslotenlicentie`, `license_title = "Geen open licentie"`.
     Dit stond eerder op `klantrapport: true` op grond van de
     gebruiksvoorwaardenpagina; het registerrecord is harder en strenger. Een
     sleutel ontsluit het gegeven dus INTERN, niet in een klantrapport. */
  ep_online: {
    intern: true, klantrapport: false, publiek: false,
    licentie: 'Geen open licentie (owms/terms/geslotenlicentie). Hergebruik in een commercieel rapport vraagt afzonderlijke toestemming van RVO.',
  },
  /* DE CAPACITEITSKAART IS VRIJGEGEVEN DOOR DE DIRECTIE, en de rechten per
     gebruiksvorm zijn bij de bron zelf gemeten — zie capaciteit/bron.mjs.
     Die meting staat NIET hier: een post in RECHTEN draagt één positie, en de
     capaciteitskaart heeft er tien die van elkaar verschillen. Klantrapport
     en datavisualisatie mogen; een SEO-pagina en commerciële herpublicatie
     niet, op grond van het ontbreken van een licentieverklaring en de
     Content-Signal `use=reference` in robots.txt.

     `publiek: false` blijft dus staan, en dat is geen restant maar de
     uitkomst van de meting. */
  capaciteitskaart: RECHTEN_CAPACITEITSKAART,
  /* GECORRIGEERD, de andere kant op. Het registerrecord `ibis-bedrijventerreinen`
     geeft `license_id = publicdomain/zero/1.0`, `license_title = "CC-0 (1.0)"`,
     `authority = Interprovinciaal Overleg`. Dat het WFS-endpoint zelf geen
     licentieverklaring draagt, maakt het dataproduct niet rechteloos. Wel met
     IPO-vermelding én het peiljaar erbij, want de bulkbestanden zijn ouder. */
  ibis: {
    intern: true, klantrapport: true, publiek: true,
    licentie: 'CC-0 1.0 volgens het registerrecord van het Interprovinciaal Overleg',
    credit: 'IBIS Bedrijventerreinen, Interprovinciaal Overleg',
    voorwaarde: 'altijd met het peiljaar erbij; de bulkbestanden lopen achter op de dienst',
  },
});

const UA = 'vibe-report-engine/0.1 (fase 1 lokaal; read-only)';
const TIMEOUT_MS = Number(process.env.RAPPORT_TIMEOUT_MS || 15000);

/* HET INJECTIEPUNT VOOR TESTS.
   Een mutatieharnas stelde vast dat `adres()`, `verblijfsobject()`, `pand()`,
   `dak()` en `opbrengst()` door GEEN ENKELE test werden aangeroepen: 18 van
   26 mutaties overleefden, waaronder het weghalen van het
   `NL.IMBAG.Pand.`-voorvoegsel en van de maaiveldaftrek. De oorzaak was
   praktisch — die functies raken het netwerk, en een test die van PDOK afhangt
   is op een slechte dag rood zonder dat er iets kapot is.

   Daarom één plek waar het netwerk vervangbaar is. Alleen tests zetten hem;
   productie laat hem op null en gebruikt `fetch`. */
let haalVervanger = null;

/** Alleen voor tests. Geef null mee om het echte netwerk terug te zetten. */
export function _zetHaalVoorTests(fn) {
  haalVervanger = fn;
}

/** Eén plek voor het netwerk: timeout, retry en een eerlijke foutvorm. */
async function haal(url, opties = {}) {
  if (haalVervanger) return haalVervanger(url, opties);
  return haalEcht(url, opties);
}

async function haalEcht(url, { pogingen = 2 } = {}) {
  let laatste = null;
  for (let i = 1; i <= pogingen; i += 1) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), TIMEOUT_MS);
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: ac.signal });
      const ct = r.headers.get('content-type') || '';
      /* GEMETEN VAL. `r.ok` alleen is niet genoeg. Een proxy, een
         gastennetwerk of een onderhoudspagina antwoordt met HTTP 200 én HTML.
         Dan is `body.features` undefined en concludeerde de adapter "de BAG
         kent geen verblijfsobject met identificatie X" — een POSITIEVE
         bewering over het register, terwijl het register niets heeft gezegd.
         Een storing moet als storing aankomen. */
      if (r.ok && !/json/.test(ct)) {
        laatste = `de bron antwoordde met ${ct || 'een onbekend type'} in plaats van JSON`;
        continue;
      }
      const body = /json/.test(ct) ? await r.json() : await r.text();
      /* Een 5xx is een tijdelijke storing en verdient de tweede poging die
         alleen transportfouten kregen. Register A beweerde "één herhaling";
         dat gold niet voor een 500. */
      if (!r.ok && r.status >= 500 && i < pogingen) {
        laatste = `HTTP ${r.status}`;
        continue;
      }
      return { ok: r.ok, status: r.status, body, ct };
    } catch (e) {
      laatste = e.name === 'AbortError' ? 'timeout' : String(e.message);
    } finally {
      clearTimeout(t);
    }
  }
  return { ok: false, status: 0, fout: laatste };
}

function omhulsel(status, waarde, extra = {}) {
  return { status, waarde, opgehaald: new Date().toISOString().slice(0, 10), ...extra };
}

/* ------------------------------------------------------------------ 1 · adres
   Levert de BAG-identiteit. Gebruikt beoordeelTreffer() uit fase 0, dus een
   fuzzy treffer die niet bij de vraag hoort wordt GEWEIGERD en niet gerapporteerd.
   Dat is de hele reden dat die module bestaat. */
const LS = 'https://api.pdok.nl/bzk/locatieserver/search/v3_1';

/* GEMETEN VAL. "Spui 70 Den Haag" leverde ONVOLDOENDE_DATA met de reden
   "geen enkele past bij de vraag (beste: 'Spui 70, 2511BT 's-Gravenhage')".
   De registers dragen de formele naam, de klant typt de spreektaalnaam, en de
   woordgrensmatching van `adresmatch` weigert dan terecht — maar daarmee is
   geen enkel adres in Den Haag te rapporteren. Deze tabel vertaalt de vraag
   vóór hij de geocoder in gaat; hij verzwakt de matching niet. */
const SPREEKTAAL = new Map([
  ['den haag', "'s-Gravenhage"],
  ['s-gravenhage', "'s-Gravenhage"],
  ['den bosch', "'s-Hertogenbosch"],
  ['s-hertogenbosch', "'s-Hertogenbosch"],
  ['sgravenhage', "'s-Gravenhage"],
]);

export function formelePlaats(p) {
  if (!p) return p;
  const n = String(p).toLowerCase().replace(/[''`]/g, '').trim();
  return SPREEKTAAL.get(n) || p;
}

export async function adres({ postcode, huisnummer, toevoeging, straat, plaats: plaatsRuw, gemeente: gemeenteRuw }) {
  const plaats = formelePlaats(plaatsRuw);
  const gemeente = formelePlaats(gemeenteRuw);
  const delen = [straat, huisnummer, toevoeging, postcode, plaats || gemeente].filter(Boolean);
  const vraag = delen.join(' ').trim();
  if (!vraag) {
    return omhulsel(STATUS.ONBEKEND, null, {
      bron: 'PDOK Locatieserver',
      waarom: 'geen adresgegevens opgegeven',
      reden: REDEN.ADRES_NIET_OPGEGEVEN,
      herkomst: HERKOMST.DOOR_GEBRUIKER_VERSTREKT,
    });
  }

  const fl = 'type,weergavenaam,gemeentecode,gemeentenaam,provincienaam,adresseerbaarobject_id,nummeraanduiding_id,pandid,centroide_ll,postcode,huisnummer,huisletter,huisnummertoevoeging,straatnaam,woonplaatsnaam';
  const url = `${LS}/free?q=${encodeURIComponent(vraag)}&fq=type:adres&rows=20&fl=${fl}&wt=json`;
  const r = await haal(url);
  if (!r.ok) {
    /* EEN STORING IS GEEN UITSPRAAK OVER HET ADRES, en de zeven gevallen van
       §10 zijn niet één geval. Een 401 (geen sleutel of geen recht), een 503
       (de bron kan niet leveren) en een timeout (er kwam geen antwoord) staan
       hier niet meer in één tekstveld maar elk onder hun eigen code. De
       vertaling staat in `redenVanBronuitslag()`, op één plek, zodat elke
       adapter dezelfde codes geeft. */
    return omhulsel(STATUS.FOUT, null, {
      bron: 'PDOK Locatieserver', bron_url: url,
      waarom: `de bron gaf ${r.status || r.fout}`,
      reden: redenVanBronuitslag(r),
      herkomst: HERKOMST.VASTGESTELD_FEIT,
    });
  }

  const docs = (r.body?.response?.docs || []).filter((d) => d.gemeentecode);
  /* DE TOEVOEGING EN DE POSTCODE GAAN MEE NAAR DE BEOORDELING. Ze zaten al in
     de zoekvraag hierboven, maar werden daarna nergens VERGELEKEN: een vraag
     om "Kerkstraat 14-T001" kreeg klasse A op Kerkstraat 14, en
     "Damstraat 5 9999ZZ" klasse A op 1012AB. Een fuzzy geocoder beantwoordt
     een vraag die hij niet kan beantwoorden; het filter zit aan deze kant. */
  const oordeel = beoordeelTreffer(
    { plaats: plaats || gemeente || '', straat, huisnummer, toevoeging, postcode },
    docs,
    { numFound: r.body?.response?.numFound }
  );

  if (oordeel.uitkomst === UITKOMST.GEEN) {
    return omhulsel(STATUS.ONBEKEND, null, {
      bron: 'PDOK Locatieserver', bron_url: url,
      waarom: oordeel.waarom,
      reden: oordeel.reden,
      afgewezen: oordeel.afgewezen || [],
      matchkwaliteit: 'D',
      herkomst: HERKOMST.VASTGESTELD_FEIT,
    });
  }
  if (oordeel.uitkomst === UITKOMST.AMBIGU) {
    return omhulsel(STATUS.ONBEKEND, null, {
      bron: 'PDOK Locatieserver', bron_url: url,
      waarom: oordeel.waarom,
      reden: oordeel.reden,
      kandidaten: oordeel.kandidaten,
      matchkwaliteit: 'C',
      bevestiging_nodig: true,
      herkomst: HERKOMST.VASTGESTELD_FEIT,
    });
  }

  const t = oordeel.treffer;
  /* Hoeveel ADRESSEN in de zoekuitslag dragen hetzelfde huisnummer? Dat zegt
     dat de vraag niet één adres aanwijst, en drukt de matchkwaliteit naar B.

     WAT HET NIET ZEGT. Dit is een telling van ZOEKTREFFERS en GEEN telling van
     verblijfsobjecten in een pand. Gemeten op Utrechtseweg 310 Arnhem: 20
     treffers, terwijl `bag:pand` voor het gevonden pand
     `aantal_verblijfsobjecten = 1` geeft — die twintig liggen over meer panden
     verdeeld. Wie dit getal als complexindicatie gebruikt, weigert een dak dat
     wél aan één adres toehoort. De complexvraag wordt uitsluitend op
     `bag:pand` beantwoord; zie `dakEnOpbrengst()`. */
  const zelfdeNummer = docs.filter(
    (d) => d.postcode === t.postcode && String(d.huisnummer) === String(t.huisnummer)
  );
  const kwaliteit = oordeel.uitkomst === UITKOMST.ONVOLDOENDE_ZEKER || zelfdeNummer.length > 1 ? 'B' : 'A';

  /* Welke documenten passen bij de vraag? Bij ONVOLDOENDE_ZEKER zijn dat er
     meer in dezelfde gemeente; bij een dubbel huisnummer zijn het de adressen
     op dat nummer. De treffer staat altijd vooraan, zodat de voorkant hem als
     voorstel kan tonen. */
  const passendeDocs = [t, ...(zelfdeNummer.length > 1 ? zelfdeNummer : docs)
    .filter((d) => d !== t && d.gemeentecode === t.gemeentecode)];

  return omhulsel(STATUS.GEMETEN, {
    /* GEEN `weergavenaam`. Die is van de Locatieserver, en die draagt geen
       licentie. De weergave komt uit `verblijfsobject().adresregel`, gebouwd
       uit BAG-velden onder CC0. Hij stond hier nog en reisde daardoor mee in
       elke momentopname — mijn eigen nieuwe test betrapte dat.

       In `waarom` staat hij WEL, en dat is bewust: dat veld is diagnostiek
       voor de aanvrager zelf ("beste treffer: Spui 70 in 's-Gravenhage"), en
       het helpt iemand die Den Haag intypte zijn vraag te corrigeren. Het is
       geen gegeven dat wij over een pand publiceren. */
    vbo_id: t.adresseerbaarobject_id || null,
    nummeraanduiding_id: t.nummeraanduiding_id || null,
    /* GEMETEN: de Locatieserver geeft GEEN pand-identificatie terug, op `free`
       noch op `lookup?fl=*`, en een onbekend veld in `fl` wordt stil genegeerd
       in plaats van afgewezen. Het pand komt daarom uit `verblijfsobject()`
       hieronder, op `bag:verblijfsobject.pandidentificatie`. */
    gemeentecode: t.gemeentecode,
    gemeentenaam: t.gemeentenaam,
    provincienaam: t.provincienaam,
    postcode: t.postcode || null,
    straat: t.straatnaam || null,
    huisnummer: t.huisnummer ?? null,
    woonplaats: t.woonplaatsnaam || null,
    coordinaat: t.centroide_ll || null,
    adressen_met_dit_huisnummer: zelfdeNummer.length,
    /* DE KANDIDATEN VOOR EEN KEUZESCHERM — en alleen daarvoor.
       Bij matchkwaliteit B past meer dan één adres bij de vraag. De voorkant
       moet die kunnen tonen zodat de gebruiker aanwijst welk pand hij bedoelt;
       de engine mag niet stil de eerste nemen (dat is op echte adressen
       gemeten: `Kerkstraat 1 Land van Cuijk` geeft tien kandidaten).

       DE LICENTIEGRENS BLIJFT STAAN. Dit zijn Locatieserver-velden en zij
       dienen uitsluitend om een IDENTITEIT te kiezen — de resolverfunctie waar
       die dienst wél voor mag. Zodra er gekozen is, haalt de engine het object
       opnieuw op bij de BAG, en het RAPPORT draagt uitsluitend BAG-velden.
       Daarom komen deze kandidaten ook niet in het rapportobject terecht. */
    kandidaten: kwaliteit === 'B'
      ? passendeDocs.slice(0, 12).map((d) => ({
        vbo_id: d.adresseerbaarobject_id || null,
        straatnaam: d.straatnaam || null,
        huisnummer: d.huisnummer ?? null,
        huisletter: d.huisletter || null,
        huisnummertoevoeging: d.huisnummertoevoeging || null,
        postcode: d.postcode || null,
        woonplaatsnaam: d.woonplaatsnaam || null,
        gemeentenaam: d.gemeentenaam || null,
      }))
      : [],
  }, {
    bron: 'PDOK Locatieserver', bron_url: url,
    matchkwaliteit: kwaliteit,
    waarom: oordeel.waarom,
    /* Klasse B betekent: er past meer dan één adres bij de vraag, of de enige
       die past is niet eenduidig te bevestigen. Dat is §10-geval 2 en het
       draagt dus die code — ook als de beoordeling zelf EXACT gaf en pas
       `zelfdeNummer` hierboven de kwaliteit naar B drukte. */
    reden: kwaliteit === 'B' ? REDEN.MEERDERE_RESULTATEN : (oordeel.reden || null),
    /* WELK VELD WRINGT, en wat niet te vergelijken was. Zonder deze twee
       lijsten weet de voorkant alleen DAT er gekozen moet worden en niet
       waarom, en dan gaat een typefout in de postcode over in een keuzescherm
       zonder uitleg. */
    conflict: oordeel.conflict || [],
    voorbehouden: oordeel.voorbehouden || [],
    herkomst: HERKOMST.VASTGESTELD_FEIT,
    mag: RECHTEN.pdok_locatieserver,
  });
}

/* --------------------------------------------------------------- 2 · BAG-pand
   fes:Filter en NIET cql_filter. Dat is geen stijlkeuze: op
   service.pdok.nl wordt cql_filter volgens het fase-2-onderzoek stil genegeerd,
   en dan krijg je de eerste rijen van de hele laag met HTTP 200. De negatieve
   test in de testsuite eist dat een kapotte filter 400 geeft. */
const BAG_WFS = 'https://service.pdok.nl/lv/bag/wfs/v2_0';

function fesFilter(veld, waarde) {
  return (
    '<fes:Filter xmlns:fes="http://www.opengis.net/fes/2.0">' +
    '<fes:PropertyIsEqualTo><fes:ValueReference>' + veld + '</fes:ValueReference>' +
    '<fes:Literal>' + waarde + '</fes:Literal>' +
    '</fes:PropertyIsEqualTo></fes:Filter>'
  );
}

/** Een adresregel uit BAG-velden. `Utrechtseweg 310-B01, 6812AR Arnhem`. */
/**
 * Het huisnummer en de toevoeging als APARTE velden, uit dezelfde BAG-feature.
 *
 * ══ WAAROM DIT EEN EIGEN FUNCTIE IS ════════════════════════════════════════
 *
 * De leadroute van het dashboard bewaart `huisnummer` en `toevoeging` als
 * planbare leadvelden; daar haalt de slotmotor zijn werkgebied uit. Die twee
 * zaten tot nu toe alleen SAMENGEVOEGD in de adresregel, en de enige manier om
 * ze daar weer uit te krijgen was de regel ontleden — een tweede adreswaarheid
 * naast de BAG, die bij 'Plein 1944 12' aantoonbaar de verkeerde kant kiest.
 *
 * `adresUitBag()` GEBRUIKT DEZE FUNCTIE, en dat is het punt: de regel die een
 * mens leest en de velden die een planner krijgt komen uit één berekening en
 * kunnen dus niet uiteenlopen.
 */
export function huisnummerUitBag(f) {
  const nummer = [
    f.huisnummer,
    f.huisletter && String(f.huisletter).trim() ? String(f.huisletter).trim() : '',
  ].filter((x) => x !== null && x !== undefined && x !== '').join('');
  const toev = f.toevoeging && String(f.toevoeging).trim() ? String(f.toevoeging).trim() : '';
  return { huisnummer: nummer || null, toevoeging: toev || null };
}

export function adresUitBag(f) {
  const { huisnummer: nummer, toevoeging } = huisnummerUitBag(f);
  const toev = toevoeging ? `-${toevoeging}` : '';
  const links = [f.openbare_ruimte, `${nummer || ''}${toev}`].filter(Boolean).join(' ').trim();
  const rechts = [f.postcode, f.woonplaats].filter(Boolean).join(' ').trim();
  return [links, rechts].filter(Boolean).join(', ') || null;
}

/* Het verblijfsobject. Dit is de brug van een adres naar een pand, en de enige
   bron in deze keten die de WERKELIJKE oppervlakte en het officiële
   gebruiksdoel geeft — twee gegevens waar een rapportage over een bedrijfspand
   op staat. */
export async function verblijfsobject(vboId) {
  if (!vboId) {
    return omhulsel(STATUS.ONBEKEND, null, {
      bron: 'PDOK BAG WFS', waarom: 'geen verblijfsobject-id beschikbaar uit de adresstap',
      herkomst: HERKOMST.VASTGESTELD_FEIT,
    });
  }
  const url =
    `${BAG_WFS}?service=WFS&version=2.0.0&request=GetFeature&typeNames=bag:verblijfsobject` +
    `&outputFormat=application/json&srsName=EPSG:4326&count=2` +
    `&filter=${encodeURIComponent(fesFilter('identificatie', vboId))}`;
  const r = await haal(url);
  if (!r.ok) {
    return omhulsel(STATUS.FOUT, null, {
      bron: 'PDOK BAG WFS', bron_url: url, waarom: `de bron gaf ${r.status || r.fout}`,
      reden: redenVanBronuitslag(r),
      herkomst: HERKOMST.VASTGESTELD_FEIT,
    });
  }
  const f = r.body?.features?.[0]?.properties;
  if (!f) {
    return omhulsel(STATUS.ONBEKEND, null, {
      bron: 'PDOK BAG WFS', bron_url: url,
      waarom: `de BAG kent geen verblijfsobject met identificatie ${vboId}`,
      reden: REDEN.GEEN_RESULTAAT,
      herkomst: HERKOMST.VASTGESTELD_FEIT,
    });
  }
  return omhulsel(STATUS.GEMETEN, {
    identificatie: f.identificatie,
    pand_id: f.pandidentificatie || null,
    oppervlakte_m2: typeof f.oppervlakte === 'number' ? f.oppervlakte : null,
    gebruiksdoel: f.gebruiksdoel || null,
    status: f.status || null,
    pandstatus: f.pandstatus || null,
    bouwjaar: f.bouwjaar ?? null,
    /* HET ADRES ZOALS HET IN HET RAPPORT KOMT, uit de BAG en niet uit de
       Locatieserver. De Locatieserver draagt geen licentie, dus zijn
       `weergavenaam` hoort nergens in een klantdocument; deze velden komen uit
       bag:verblijfsobject en vallen onder CC0. */
    adresregel: adresUitBag(f),
    postcode: f.postcode || null,
    woonplaats: f.woonplaats || null,
    /* HUISNUMMER EN TOEVOEGING APART, uit dezelfde feature en dezelfde
       berekening als de adresregel hierboven. Zie `huisnummerUitBag()`: zij
       zijn nodig als planbaar leadveld en mogen niet uit de regel worden
       terugontleed. Ook deze velden komen uit bag:verblijfsobject en vallen
       dus onder CC0 — er komt geen bron bij. */
    ...huisnummerUitBag(f),
  }, {
    bron: 'PDOK BAG WFS (bag:verblijfsobject)', bron_url: url,
    herkomst: HERKOMST.VASTGESTELD_FEIT, mag: RECHTEN.pdok_bag_wfs,
  });
}

export async function pand(pandId) {
  if (!pandId) {
    return omhulsel(STATUS.ONBEKEND, null, {
      bron: 'PDOK BAG WFS', waarom: 'geen pand-id beschikbaar uit de adresstap',
      herkomst: HERKOMST.VASTGESTELD_FEIT,
    });
  }
  const url =
    `${BAG_WFS}?service=WFS&version=2.0.0&request=GetFeature&typeNames=bag:pand` +
    `&outputFormat=application/json&srsName=EPSG:4326&count=5` +
    `&filter=${encodeURIComponent(fesFilter('identificatie', pandId))}`;
  const r = await haal(url);
  if (!r.ok) {
    return omhulsel(STATUS.FOUT, null, {
      bron: 'PDOK BAG WFS', bron_url: url, waarom: `de bron gaf ${r.status || r.fout}`,
      reden: redenVanBronuitslag(r),
      herkomst: HERKOMST.VASTGESTELD_FEIT,
    });
  }
  const f = r.body?.features?.[0]?.properties;
  if (!f) {
    return omhulsel(STATUS.ONBEKEND, null, {
      bron: 'PDOK BAG WFS', bron_url: url,
      waarom: `de BAG kent geen pand met identificatie ${pandId}`,
      reden: REDEN.GEEN_RESULTAAT,
      herkomst: HERKOMST.VASTGESTELD_FEIT,
    });
  }
  return omhulsel(STATUS.GEMETEN, {
    identificatie: f.identificatie,
    bouwjaar: f.bouwjaar ?? f.oorspronkelijkbouwjaar ?? null,
    status: f.status || null,
    gebruiksdoel: f.gebruiksdoel || null,
    oppervlakte_min: f.oppervlakte_min ?? null,
    oppervlakte_max: f.oppervlakte_max ?? null,
    aantal_verblijfsobjecten: f.aantal_verblijfsobjecten ?? null,
  }, {
    bron: 'PDOK BAG WFS (bag:pand)', bron_url: url,
    herkomst: HERKOMST.VASTGESTELD_FEIT, mag: RECHTEN.pdok_bag_wfs,
  });
}

/* ----------------------------------------------------------------- 3 · 3DBAG
   De respons is CityJSON en GEEN GeoJSON: de attributen staan op
   `feature.CityObjects[<id>].attributes`. Mijn eerste proef zocht
   `features[0].properties` en concludeerde 'onbruikbaar'; dat was een foute
   aanname over de vorm, niet een kapotte bron.

   En `b3_opp_dak_plat` is NIET zonder meer het bruikbare dakoppervlak: het kan
   volgens het onderzoek tot +99,6 % afwijken van de LoD2.2-geometrie. Daarom
   geven wij plat en schuin apart terug, met het voorbehoud erbij. */
const DRIEDBAG = 'https://api.3dbag.nl/collections/pand/items';

export async function dak(pandId) {
  if (!pandId) {
    return omhulsel(STATUS.ONBEKEND, null, {
      bron: '3DBAG', waarom: 'geen pand-id beschikbaar uit de adresstap',
      herkomst: HERKOMST.VASTGESTELD_FEIT,
    });
  }
  /* GEMETEN: de 3DBAG wil de volledige BAG-URI als sleutel. Met de kale
     identificatie geeft hij HTTP 404 — en dat zou in deze keten als "dit pand
     zit niet in de collectie" in het rapport belanden. Een valse lege staat die
     eruitziet als een eerlijke is erger dan een fout, dus het voorvoegsel staat
     hier en niet bij de aanroeper. */
  const uriSleutel = /^NL\.IMBAG\.Pand\./.test(pandId) ? pandId : `NL.IMBAG.Pand.${pandId}`;
  const url = `${DRIEDBAG}/${encodeURIComponent(uriSleutel)}`;
  const r = await haal(url);
  if (!r.ok) {
    /* 404 betekent hier: dit pand zit niet in deze collectieversie. Dat is iets
       anders dan 'dit pand bestaat niet' — nieuwbouw ontbreekt stelselmatig. */
    const nieuwbouw = r.status === 404;
    return omhulsel(nieuwbouw ? STATUS.ONBEKEND : STATUS.FOUT, null, {
      bron: '3DBAG', bron_url: url,
      waarom: nieuwbouw
        ? 'dit pand zit niet in de huidige 3DBAG-collectie; dat komt bij recente nieuwbouw voor en betekent niet dat er geen dak is'
        : `de bron gaf ${r.status || r.fout}`,
      /* DE 404 IS HIER GEVAL 1 EN NIET GEVAL 5, en dat is de enige plek in deze
         keten waar van `redenVanBronuitslag()` wordt afgeweken. Die functie
         leest een 404 als een verdwenen endpoint — juist voor een VAST
         endpoint. Hier staat de pandidentificatie in het pad, dus een 404 is
         een antwoord OVER DIT PAND: het zit niet in deze collectieversie. Het
         onderscheid stond al in `status` hierboven; alleen de code ontbrak. */
      reden: nieuwbouw ? REDEN.GEEN_RESULTAAT : redenVanBronuitslag(r),
      herkomst: HERKOMST.VASTGESTELD_FEIT,
    });
  }
  const objecten = r.body?.feature?.CityObjects || {};
  const sleutel = Object.keys(objecten).find((k) => objecten[k]?.attributes) || null;
  const a = sleutel ? objecten[sleutel].attributes : null;
  if (!a) {
    return omhulsel(STATUS.ONBEKEND, null, {
      bron: '3DBAG', bron_url: url,
      waarom: 'de 3DBAG gaf geen attributen voor dit pand',
      reden: REDEN.GEEN_RESULTAAT,
      herkomst: HERKOMST.VASTGESTELD_FEIT,
    });
  }
  const plat = typeof a.b3_opp_dak_plat === 'number' ? a.b3_opp_dak_plat : null;
  const schuin = typeof a.b3_opp_dak_schuin === 'number' ? a.b3_opp_dak_schuin : null;
  return omhulsel(STATUS.GEMETEN, {
    collectieversie: r.body?.metadata?.collection_version || r.body?.metadata?.version || null,
    opp_dak_plat_m2: plat,
    opp_dak_schuin_m2: schuin,
    opp_dak_totaal_m2: plat === null && schuin === null ? null : Number(((plat || 0) + (schuin || 0)).toFixed(1)),
    dak_type: a.b3_dak_type || null,
    /* b3_bouwlagen is volgens de documentatie alleen beschikbaar tot vijf
       verdiepingen; bij grotere panden is het null en dat is geen nul. */
    bouwlagen: typeof a.b3_bouwlagen === 'number' ? a.b3_bouwlagen : null,
    /* HOOGTE BOVEN DE GROND, niet boven NAP. `b3_h_dak_50p` is een absolute
       hoogte in het NAP-stelsel; `b3_h_maaiveld` is het maaiveld op dezelfde
       plek. Gemeten op Utrechtseweg 310 Arnhem: dak 45,15 en maaiveld 25,36 —
       een pand van 19,8 m dat als 45,2 m in het rapport zou staan. Zonder het
       maaiveld geven wij liever niets dan een getal dat 25 m te hoog is. */
    hoogte_boven_maaiveld_m: typeof a.b3_h_dak_50p === 'number' && typeof a.b3_h_maaiveld === 'number'
      ? Number((a.b3_h_dak_50p - a.b3_h_maaiveld).toFixed(1)) : null,
    hoogte_dak_nap_m: typeof a.b3_h_dak_50p === 'number' ? Number(a.b3_h_dak_50p.toFixed(1)) : null,
    opp_grondvlak_m2: typeof a.b3_opp_grond === 'number' ? Number(a.b3_opp_grond.toFixed(1)) : null,
    glasdak: a.b3_is_glas_dak === true,
    /* Een kas is geen draagvlak voor panelen, en de glasdakvlag alleen vangt
       hem niet: er bestaan panden met `b3_kas_warenhuis = true` én
       `b3_is_glas_dak = false`. Een daarvan meet 60.952 m² dak — dat zou
       7.680 kWp opleveren in een klantdocument. */
    kas: a.b3_kas_warenhuis === true,
    /* DE KWALITEITSVLAGGEN. Zonder deze drie drukt het rapport een
       modelartefact af als VASTGESTELD_FEIT:
       - `b3_extrusie === 'lod11_fallback'` betekent dat er GEEN dak is
         gemodelleerd maar een doosdeksel op het grondvlak gelegd. Dan is
         `b3_opp_dak_plat` per definitie gelijk aan het grondvlak;
       - `b3_kwaliteitsindicator === false` is het oordeel van de bron zelf;
       - `b3_nodata_fractie_ahn*` van 1 betekent dat er geen hoogtemeting
         onder dit pand lag. */
    extrusie: a.b3_extrusie || null,
    doosdeksel: a.b3_extrusie === 'lod11_fallback',
    kwaliteit_ok: a.b3_kwaliteitsindicator !== false,
    nodata_hoogte: a.b3_nodata_fractie_ahn5 === 1 || a.b3_nodata_fractie_ahn4 === 1,
    bouwjaar: a.oorspronkelijkbouwjaar ?? null,
  }, {
    bron: '3DBAG', bron_url: url,
    herkomst: HERKOMST.VASTGESTELD_FEIT, mag: RECHTEN.drie_d_bag,
    voorbehoud:
      'Het dakoppervlak komt uit een landelijk 3D-model en is geen opmeting. Het attribuut voor ' +
      'plat dak kan afwijken van de gemodelleerde dakvlakken. Een dakoppervlak zegt niets over de ' +
      'technische geschiktheid voor zonnepanelen: dakconstructie, obstakels, schaduw en de ' +
      'aansluiting bepalen dat.',
  });
}

/* ------------------------------------------------------------------ 4 · PVGIS
   Een opbrengstgetal zonder hellingshoek, oriëntatie, verlies en modelversie is
   onweerlegbaar. Alle vier gaan daarom mee in de waarde, niet in een voetnoot. */
/* v5_3 en niet v5_2. Gemeten 29 november 2026: v5_2 rekent met PVGIS-SARAH2,
   v5_3 met PVGIS-SARAH3 + ERA5 over 2005–2023 én met de horizon uit het
   hoogtemodel. Het register claimde SARAH3 terwijl de code v5_2 aanriep — een
   claim die alleen klopte omdat de test hem uit een verzonnen fixture las. */
const PVGIS = 'https://re.jrc.ec.europa.eu/api/v5_3/PVcalc';

export async function opbrengst({ coordinaat, hoek = 35, azimut = 0, verlies = 14, kwp = 1 }) {
  if (!coordinaat) {
    return omhulsel(STATUS.ONBEKEND, null, {
      bron: 'PVGIS', waarom: 'geen coördinaat beschikbaar uit de adresstap',
      herkomst: HERKOMST.INDICATIEVE_SCHATTING,
    });
  }
  const [lat, lon] = String(coordinaat).replace(/POINT\(|\)/g, '').trim().split(/\s+/).reverse();
  const url = `${PVGIS}?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&peakpower=${kwp}&loss=${verlies}&angle=${hoek}&aspect=${azimut}&outputformat=json`;
  const r = await haal(url);
  const ey = r.body?.outputs?.totals?.fixed?.E_y;
  if (!r.ok || typeof ey !== 'number') {
    return omhulsel(STATUS.FOUT, null, {
      bron: 'PVGIS', bron_url: url, waarom: `de bron gaf ${r.status || r.fout || 'geen E_y'}`,
      /* TWEE OORZAKEN IN ÉÉN TAK, EN ZIJ ZIJN NIET HETZELFDE GEVAL. Antwoordt
         de dienst niet, dan is het een bronuitslag (geval 4, 5, 6 of 7).
         Antwoordt hij netjes met HTTP 200 maar zonder `E_y`, dan is dat geval
         1: de bron heeft iets gezegd en er zat geen bruikbaar getal in. Die
         tweede vorm als storing melden, legt de oorzaak bij de dienst terwijl
         er een geldig antwoord lag. De tak zelf blijft heel — alleen de code
         onderscheidt nu de twee. */
      reden: r.ok ? REDEN.GEEN_RESULTAAT : redenVanBronuitslag(r),
      herkomst: HERKOMST.INDICATIEVE_SCHATTING,
    });
  }
  return omhulsel(STATUS.GEMETEN, {
    kwh_per_kwp_per_jaar: Math.round(ey / kwp),
    /* Alle aannames in ÉÉN object, inclusief de modelversie. Die stond er
       eerder naast en werd daardoor nergens gerenderd, terwijl het register
       beweerde dat alle vier meereizen. */
    aannames: {
      hellingshoek_graden: hoek,
      azimut_graden: azimut,
      systeemverlies_procent: verlies,
      modelversie: r.body?.inputs?.meteo_data?.radiation_db || 'PVGIS v5_3',
      jaren: r.body?.inputs?.meteo_data
        ? `${r.body.inputs.meteo_data.year_min}–${r.body.inputs.meteo_data.year_max}`
        : null,
    },
    modelversie: r.body?.inputs?.meteo_data?.radiation_db || 'PVGIS v5_3',
  }, {
    bron: 'PVGIS (JRC, Europese Commissie)', bron_url: url,
    herkomst: HERKOMST.INDICATIEVE_SCHATTING, mag: RECHTEN.pvgis,
    voorbehoud:
      'Een indicatie bij de genoemde aannames. Een andere hellingshoek of oriëntatie verandert de ' +
      'uitkomst met tientallen procenten; dit is geen opbrengstgarantie en geen dimensionering.',
  });
}

/* ------------------------------------------------- 5 · netbeheerder (lokaal)
   Uit het gecommitte bewijsbestand, met de zekerheidsklasse die daar al staat.
   Gebiedsinformatie is NOOIT een uitspraak over een individuele aansluiting, en
   dat voorbehoud reist mee. */
export function netbeheerder(gemeentecode, register) {
  const nb = register?.per_gemeente?.[gemeentecode];
  if (!nb) {
    return omhulsel(STATUS.ONBEKEND, null, {
      bron: 'Netbeheerderregister (eigen afgeleide)',
      waarom: `geen netbeheerder vastgelegd voor gemeentecode ${gemeentecode}`,
      herkomst: HERKOMST.AFGELEID,
    });
  }
  /* GEMETEN FOUT. Hier stond `nb.alternatieven || nb.anderen`, en geen van
     beide velden bestaat in `netbeheerders.json`. Het bestand draagt
     `verdeling`: een lijst van {label, aandeel}. De alternatieven vielen dus
     stil weg, en in 31 gemeenten stond in het rapport de regel
     "Netbeheerders in deze gemeente: Enexis" — een meervoudslabel met één
     naam — pal naast de zin "Wij kiezen er daarom geen voor".
     Erger nog: op twee gecontroleerde adressen was de genoemde netbeheerder
     ook nog de verkeerde, omdat alleen de grootste werd getoond. */
  const verdeling = Array.isArray(nb.verdeling) ? nb.verdeling : [];
  const anderen = verdeling
    .filter((v) => v.label && v.label !== nb.netbeheerder)
    .sort((a, b) => (b.aandeel || 0) - (a.aandeel || 0));

  return omhulsel(STATUS.GEMETEN, {
    netbeheerder: nb.netbeheerder,
    zekerheid: nb.zekerheid || (nb.zeker ? 'EENDUIDIG' : 'ONBEKEND'),
    aandeel_grootste: nb.aandeel_grootste ?? null,
    verdeling,
    alternatieven: anderen,
  }, {
    bron: register.bron || 'Netbeheerderregister (eigen afgeleide uit mijnaansluiting open data)',
    bron_url: register.bron_url || null,
    opgehaald: register.opgehaald || register.ophaaldatum || null,
    herkomst: HERKOMST.AFGELEID, mag: RECHTEN.netbeheerder_register,
    voorbehoud:
      'De netbeheerder is per gemeente bepaald. Een gemeente kan door meer dan één netbeheerder ' +
      'worden bediend; controleer uw eigen aansluiting voordat u een aanvraag doet.',
  });
}

/* ------------------------------------------------------- 6 · eigen projecten */
export function projecten(gemeentecode, provincienaam, projGeo, projectenLijst, gemeenten) {
  const hier = projGeo?.[gemeentecode] || [];
  if (hier.length) {
    const vol = hier.map((p) => projectenLijst.find((x) => x.slug === p.slug) || p);
    return omhulsel(STATUS.GEMETEN, { niveau: 'gemeente', projecten: vol }, {
      bron: 'Eigen projectregister', herkomst: HERKOMST.VASTGESTELD_FEIT, mag: RECHTEN.projecten_eigen,
    });
  }
  /* Geen project in deze gemeente: dan de provincie, en als die ook leeg is een
     EERLIJKE lege staat. Nooit een project uit een andere plaats opvoeren als
     lokaal bewijs — dat is wat poort 15 tegenhoudt. */
  const inProvincie = (gemeenten || [])
    .filter((g) => g.provincienaam === provincienaam || g.provincie === provincienaam)
    .flatMap((g) => (projGeo?.[g.gemeentecode] || []).map((p) => ({ ...p, gemeente: g.naam })));
  if (inProvincie.length) {
    return omhulsel(STATUS.GEMETEN, { niveau: 'provincie', projecten: inProvincie }, {
      bron: 'Eigen projectregister', herkomst: HERKOMST.VASTGESTELD_FEIT, mag: RECHTEN.projecten_eigen,
      voorbehoud: 'Deze projecten liggen in dezelfde provincie, niet in deze gemeente.',
    });
  }
  return omhulsel(STATUS.ONBEKEND, null, {
    bron: 'Eigen projectregister',
    waarom: 'Vibe Energy heeft in dit gebied nog geen project opgeleverd dat wij kunnen laten zien',
    herkomst: HERKOMST.VASTGESTELD_FEIT, mag: RECHTEN.projecten_eigen,
  });
}

/* -------------------------------------------------- 7 · netcongestie (dicht)
   Technisch bereikbaar, juridisch niet vrijgegeven. Deze adapter bestaat met
   opzet en geeft GEWEIGERD, zodat de module in het rapport zichtbaar is als
   ONTBREKEND met de reden — en zodat hij later aan gaat door één veld in
   RECHTEN te wijzigen, zonder architectuurwijziging. */
export function capaciteitskaart() {
  return omhulsel(STATUS.GEWEIGERD, null, {
    bron: 'Capaciteitskaart Netbeheer Nederland',
    bron_url: 'https://capaciteitskaart.netbeheernederland.nl/',
    waarom:
      'Het hergebruiksrecht voor verwerking in een commercieel klantrapport is niet schriftelijk ' +
      'bevestigd. Tot die bevestiging binnen is, nemen wij geen congestiestatus op.',
    herkomst: HERKOMST.VASTGESTELD_FEIT, mag: RECHTEN.capaciteitskaart,
    verwijzing: {
      naam: 'Capaciteitskaart elektriciteitsnet',
      url: 'https://capaciteitskaart.netbeheernederland.nl/',
      toelichting: 'De actuele congestiestatus voor afname en teruglevering staat bij de bron zelf.',
    },
  });
}

/** Alle adapters op een rij, voor het bronregister in het rapport. */
export const ADAPTERS = {
  adres, pand, dak, opbrengst, netbeheerder, projecten, capaciteitskaart,
};
