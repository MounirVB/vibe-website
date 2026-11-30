/* ============================================================================
   CAPACITEITSKAART — DE KANALEN EN DE RECHTEN, PER GEBRUIKSVORM
   ----------------------------------------------------------------------------
   De directie heeft de blokkade op de Capaciteitskaart opgeheven. Dat besluit
   gaat over ONS en niet over de bronhouder: het vervangt geen voorwaarde die
   Netbeheer Nederland stelt. Dit bestand draagt daarom twee dingen apart:

     KANALEN   wat er werkelijk bereikbaar is, met URL, responsvorm, omvang en
               meetdatum. Een kanaal dat wij niet hebben gemeten, staat hier
               als ONGEMETEN en niet als bruikbaar.
     RECHTEN   wat per GEBRUIKSVORM mag. Niet één vlag, want de uitkomst is
               per vorm verschillend: ophalen mag, een klantrapport mag, een
               openbare regiopagina mag NIET, en AI-training is uitdrukkelijk
               voorbehouden.

   ─────────────────── GEMETEN OP 30 NOVEMBER 2026, 18:40–18:55 UTC ──────────
   Alle metingen hieronder zijn in DEZE sessie gedaan, read-only, met
   User-Agent `vibe-report-engine/0.1 (capaciteitskaart-meting; read-only)`.
   Het aantal verzoeken staat per kanaal in `verzoeken`.

   1 · HET PORTAAL. `https://capaciteitskaart.netbeheernederland.nl/` geeft
       HTTP 302 naar `/totaal/afname`; die geeft HTTP 200, text/html,
       25.368 B. Vier kaartroutes bestaan: /totaal/afname, /totaal/invoeding,
       /rnb/afname en /tennet/afname. DAT IS DE SCHEIDING DIE DE BRON ZELF
       AANBRENGT — netvlak (rnb/tennet) × richting (afname/invoeding) — en zij
       is de reden dat `model.mjs` die vier cellen apart houdt.

   2 · ROBOTS.TXT. HTTP 200, text/plain, 2.676 B. Voor `User-agent: *` staat
       `Allow: /` met `Content-Signal: search=yes,ai-train=no,use=reference`.
       Een reeks AI-crawlers staat met naam op `Disallow: /` (onder andere
       ClaudeBot, anthropic-ai, Claude-Web, GPTBot, CCBot, Google-Extended).
       TWEE DINGEN VOLGEN DAARUIT, en ze zijn niet hetzelfde:
         · een eigen applicatiefetcher onder zijn EIGEN naam valt onder
           `User-agent: *` en mag dus ophalen;
         · `ai-train=no` is een uitdrukkelijk rechtenvoorbehoud onder artikel 4
           van richtlijn (EU) 2019/790. Deze gegevens mogen NOOIT een
           trainingsset in.

   3 · DE EXPORT. `/info/algemene-info/` biedt de brondata zelf aan, letterlijk:
       "Het is mogelijk om een export van de brondata te maken. Zodat u die
       bijvoorbeeld in uw GIS-systeem kunt gebruiken voor nadere analyse."
       Zeven bestanden achter `/api/download/<naam>`. Elke aanvraag geeft
       HTTP 302 naar een voorgetekende S3-URL op
       `capaciteitskaart-prd-sf12-data-portal-prd-euc1-905418303621.s3.eu-central-1.amazonaws.com/public/`
       met `X-Amz-Expires=10800`. DE REDIRECT MOET GEVOLGD WORDEN en de
       voorgetekende URL mag NOOIT worden opgeslagen: hij verloopt.

   4 · TWEE VAN DE ZEVEN WERKEN VANDAAG NIET. `voedingsgebieden.csv` en
       `tennetgebieden.csv` geven na de redirect HTTP 400 met
       `application/xml` en `<Code>ExpiredToken</Code>`. Drie pogingen,
       18:46–18:52 UTC, alle drie 400; de redirect komt uit de
       Cloudflare-cache (`cf-cache-status: HIT`, `age` 1.120–1.131 s) en draagt
       een STS-token dat al verlopen is — onafhankelijk van `X-Amz-Expires`.
       DIT IS DE BELANGRIJKSTE VAL VAN DIT KANAAL: de eerste hop geeft 302 en
       de tweede 400 met een XML-body. Een adapter die alleen de eerste hop
       bekijkt, of die `!ok` als "dit gebied heeft geen congestie" verwerkt,
       zet een lege staat in een klantdocument die eruitziet als een meting.

   5 · WAT WIJ NIET HEBBEN GEBRUIKT, met de reden:
       · DE ESRI-FEATURESERVER. Niet opgevraagd. Het register van fase 0
         (post C2) legt vast dat het distributieverbod KANAALGEBONDEN is en
         dat deze bron nooit van de FeatureServer mag komen. Wij meten een
         verboden kanaal niet "even" om te kijken of het werkt.
       · DE EIGEN BACKEND VAN DE KAART, `https://data.partnersinenergie.nl`.
         Gemeten: de wortel geeft HTTP 200 text/html, 208.870 B — een
         contentsite, geen datacatalogus — en `/robots.txt` geeft HTTP 500,
         dus er is geen leesbaar crawlbeleid. Een niet-aangeboden endpoint
         achter een kaartapplicatie is geen officieel kanaal; wij verzinnen
         er geen pad bij.
       · `energiedataportaal.nl` EN `www.energiedataportaal.nl`. Gemeten:
         DNS resolveert niet (curl-fout 6). De "open omgeving Energie
         Dataportaal" uit het fase-0-register is onder die hostnaam vandaag
         niet bereikbaar. Dat weerlegt het register niet — het zegt dat de
         naam niet volstaat om er iets op te bouwen.
       · TENNET ALS EIGEN BRON. Niet opgevraagd in deze sessie. Het
         fase-0-register legt vast dat TenneT "Alle rechten zijn voorbehouden"
         hanteert. TenneT-gegevens komen hier UITSLUITEND via de export van
         Netbeheer Nederland, en `RECHTEN_CAPACITEITSKAART.publiek` staat op
         false — mede daarom.
   ========================================================================== */

/** De officiële exportbestanden, met wat er gemeten van bekend is. */
export const KANALEN = Object.freeze({
  brondata_documentatie: Object.freeze({
    pad: '/api/download/brondata_documentatie.txt',
    responsvorm: 'text (application/octet-stream)',
    omvang_bytes: 4068,
    status: 200,
    inhoud: 'veldbeschrijving, versie 2.0, gedateerd 2024-11-20',
    gemeten: '2026-11-30',
    verzoeken: 2,
  }),
  congestie_pc6: Object.freeze({
    pad: '/api/download/congestie_pc6.csv',
    responsvorm: 'CSV, puntkomma gescheiden, komma als decimaalteken',
    omvang_bytes: 47032375,
    rijen: 462935,
    status: 200,
    inhoud: 'postcode → kleurcode afname/opwek, voedingsgebied_id, tennet_id, RNB, gemeentecode, gemeentenaam, provincie',
    gemeten: '2026-11-30',
    verzoeken: 1,
  }),
  tennetcongestie: Object.freeze({
    pad: '/api/download/tennetcongestie.csv',
    responsvorm: 'CSV',
    omvang_bytes: 17520,
    rijen: 271,
    status: 200,
    inhoud: 'tennet_id → congestiegebied afname/opwek + kleurcode afname/opwek',
    gemeten: '2026-11-30',
    verzoeken: 1,
  }),
  projecten: Object.freeze({
    pad: '/api/download/projecten.csv',
    responsvorm: 'CSV',
    omvang_bytes: 124406,
    rijen: 937,
    status: 200,
    inhoud: 'netuitbreidingen: projectnaam, gebied_id, jaar, kwartaal, project_fase, bron, netbeheerder',
    gemeten: '2026-11-30',
    verzoeken: 1,
  }),
  voedingsgebieden_year_granularity: Object.freeze({
    pad: '/api/download/voedingsgebieden_year_granularity.csv',
    responsvorm: 'CSV',
    omvang_bytes: 265313,
    rijen: 1701,
    status: 200,
    inhoud: 'per voedingsgebied per jaar 2026–2036: aanwezige en benodigde capaciteit, wachtrij, '
      + 'unieke verzoeken, jaartal congestie opgelost, congestie-URL, RNB, provincie',
    /* DEZE TABEL STAAT NIET IN DE DOCUMENTATIE v2.0 van 2024-11-20. Zij
       bestaat wél en draagt de MW-getallen; vijf van haar 21 kolommen
       (voorspelde_capaciteit_*, jaartal_opgelost_*, congestie_url, start,
       eind) komen in dat tekstbestand niet voor. Een veldbeschrijving die
       achterloopt op het bestand is een reden om het bestand te lezen, niet
       om de kolom te vertrouwen. */
    documentatie: 'ONTBREEKT in brondata_documentatie.txt v2.0',
    gemeten: '2026-11-30',
    verzoeken: 1,
  }),
  voedingsgebieden: Object.freeze({
    pad: '/api/download/voedingsgebieden.csv',
    responsvorm: 'application/xml — S3-foutdocument',
    omvang_bytes: 1056,
    status: 400,
    fout: 'ExpiredToken',
    inhoud: 'ONBEREIKBAAR. Zou de huidige MW-standen per voedingsgebied dragen; '
      + 'de jaargranulariteitstabel draagt dezelfde grootheden per jaar en is wél bereikbaar.',
    gemeten: '2026-11-30',
    verzoeken: 3,
  }),
  tennetgebieden: Object.freeze({
    pad: '/api/download/tennetgebieden.csv',
    responsvorm: 'application/xml — S3-foutdocument',
    omvang_bytes: 1056,
    status: 400,
    fout: 'ExpiredToken',
    inhoud: 'ONBEREIKBAAR. Zou de MW-standen en de wachtrij per TenneT-gebied dragen. '
      + 'Er is in deze export GEEN tweede bestand dat die getallen draagt.',
    gemeten: '2026-11-30',
    verzoeken: 2,
  }),
});

/** De kanalen die wij met opzet niet hebben gebruikt, met de reden erbij. */
export const NIET_GEBRUIKTE_KANALEN = Object.freeze([
  Object.freeze({
    kanaal: 'Esri FeatureServer van het dataproduct',
    gemeten: 'NIET OPGEVRAAGD',
    reden: 'het distributieverbod is kanaalgebonden (fase-0-register, post C2). Een verboden kanaal '
      + 'meten wij niet om te kijken of het open staat.',
  }),
  Object.freeze({
    kanaal: 'https://data.partnersinenergie.nl (de backend van de kaartapplicatie)',
    gemeten: 'wortel HTTP 200 text/html 208.870 B; /robots.txt HTTP 500',
    reden: 'geen aangeboden datakanaal en geen leesbaar crawlbeleid. De export op /api/download/ is '
      + 'wél aangeboden en levert dezelfde brondata.',
  }),
  Object.freeze({
    kanaal: 'https://energiedataportaal.nl en https://www.energiedataportaal.nl',
    gemeten: 'DNS resolveert niet (curl-fout 6)',
    reden: 'de "open omgeving Energie Dataportaal" uit het fase-0-register is onder deze hostnaam '
      + 'niet bereikbaar. Daarmee is zij geen kanaal waarop code mag rusten.',
  }),
  Object.freeze({
    kanaal: 'TenneT als zelfstandige bron',
    gemeten: 'NIET OPGEVRAAGD in deze sessie',
    reden: 'het fase-0-register legt "Alle rechten zijn voorbehouden" vast. De TenneT-laag komt '
      + 'uitsluitend via de export van Netbeheer Nederland, en gaat nooit naar een publieke laag.',
  }),
]);

/* ============================================================== DE RECHTEN
   Dezelfde vorm als de posten in `RECHTEN` in bronnen.mjs: `intern`,
   `klantrapport`, `publiek`, `licentie`, `credit`, `voorwaarde`. Daarnaast
   `per_gebruiksvorm`, want één drieluik is hier te grof: ophalen en
   herpubliceren zijn niet dezelfde handeling en de uitkomst verschilt. */

/** De gebruiksvormen waarover de opdracht een uitspraak vraagt. */
export const GEBRUIKSVORM = Object.freeze({
  OPVRAGING: 'OPVRAGING',
  INTERNE_VERWERKING: 'INTERNE_VERWERKING',
  OPSLAG: 'OPSLAG',
  HISTORISCHE_MOMENTOPNAME: 'HISTORISCHE_MOMENTOPNAME',
  KLANTRAPPORT: 'KLANTRAPPORT',
  COMMERCIELE_HERPUBLICATIE: 'COMMERCIELE_HERPUBLICATIE',
  SEO_PAGINA: 'SEO_PAGINA',
  DATAVISUALISATIE: 'DATAVISUALISATIE',
  AFGELEIDE_ANALYSE: 'AFGELEIDE_ANALYSE',
  AI_TRAINING: 'AI_TRAINING',
});

/** Drie uitkomsten, en 'niet gemeten' is er bewust één van. */
export const TOESTEMMING = Object.freeze({
  TOEGESTAAN: 'TOEGESTAAN',
  GEWEIGERD: 'GEWEIGERD',
  ONBEVESTIGD: 'ONBEVESTIGD',
});

export const PER_GEBRUIKSVORM = Object.freeze({
  [GEBRUIKSVORM.OPVRAGING]: Object.freeze({
    uitkomst: TOESTEMMING.TOEGESTAAN,
    grond: 'GEMETEN. robots.txt geeft `User-agent: * / Allow: /`, en /info/algemene-info/ biedt de '
      + 'export zelf aan. Een eigen fetcher onder zijn eigen naam mag dus ophalen.',
    voorwaarde: 'uitsluitend via /api/download/, read-only, en met een eigen User-Agent. Nooit via '
      + 'de Esri-FeatureServer en nooit onder de naam van een crawler die op Disallow staat.',
  }),
  [GEBRUIKSVORM.INTERNE_VERWERKING]: Object.freeze({
    uitkomst: TOESTEMMING.TOEGESTAAN,
    grond: 'GEMETEN, letterlijk: "Het is mogelijk om een export van de brondata te maken. Zodat u '
      + 'die bijvoorbeeld in uw GIS-systeem kunt gebruiken voor nadere analyse."',
    voorwaarde: null,
  }),
  [GEBRUIKSVORM.OPSLAG]: Object.freeze({
    uitkomst: TOESTEMMING.ONBEVESTIGD,
    grond: 'NIET GEMETEN. De bron zegt niets over bewaren. Zij verbiedt het niet en zij staat het '
      + 'niet toe; een export aanbieden veronderstelt wel dat het bestand ergens landt.',
    voorwaarde: 'bewaar alleen wat een rapportage nodig heeft, altijd met de ophaaldatum en de '
      + 'bronversie ernaast, zodat een bewaarde regel nooit als een actuele meting kan lezen.',
  }),
  [GEBRUIKSVORM.HISTORISCHE_MOMENTOPNAME]: Object.freeze({
    uitkomst: TOESTEMMING.ONBEVESTIGD,
    grond: 'NIET GEMETEN. De bron publiceert uitsluitend de huidige stand en belooft niets over '
      + 'eerdere standen. Zij zegt zelfs het omgekeerde: "De kaart wordt dus niet altijd volledig '
      + 'ge-update."',
    voorwaarde: 'INTERN. Een momentopname dient om te zien DAT de bron is veranderd; zij mag nooit '
      + 'naar buiten als "de situatie in maand X", want wij weten niet of de bron toen klopte.',
  }),
  [GEBRUIKSVORM.KLANTRAPPORT]: Object.freeze({
    uitkomst: TOESTEMMING.TOEGESTAAN,
    /* DIT IS ONZE REDENERING EN GEEN VERKLARING VAN NETBEHEER NEDERLAND, en
       daarom staat zij hier voluit — zodat iemand haar kan tegenspreken.
       Wat wij in een klantrapport zetten is een EIGEN ANALYSE op een export
       die de bron aanbiedt voor "nadere analyse", met de bron erbij genoemd.
       Dat is dezelfde grens als bij PVGIS: een eigen berekening mag, de ruwe
       reeks herpubliceren is een andere vraag. */
    grond: 'ONZE REDENERING op twee gemeten feiten: de bron biedt de export aan voor nadere analyse, '
      + 'en het fase-0-register legt vast dat het dataproduct in de open omgeving staat met '
      + 'restricted: false. Er is GEEN licentieverklaring en GEEN verbod gemeten.',
    voorwaarde: 'altijd met bronvermelding, met de meetdatum, met de disclaimer van de bron, en '
      + 'altijd als analyse van ons en niet als uitspraak van de netbeheerder.',
  }),
  [GEBRUIKSVORM.COMMERCIELE_HERPUBLICATIE]: Object.freeze({
    uitkomst: TOESTEMMING.GEWEIGERD,
    grond: 'GEEN TOESTEMMING GEMETEN. De export in bulk opnieuw aanbieden is een ander werk dan een '
      + 'analyse erop. Zonder licentie doen wij dat niet.',
    voorwaarde: null,
  }),
  [GEBRUIKSVORM.SEO_PAGINA]: Object.freeze({
    uitkomst: TOESTEMMING.GEWEIGERD,
    /* HIER WIJKT DE UITKOMST AF VAN WAT DE OPDRACHT HOOPTE. Het directiebesluit
       haalt de blokkade op ONS weg, niet de ontbrekende licentie. Een openbare
       pagina per regio met de congestiestatus is de dataset zelf, in stukjes,
       op onze domeinnaam — dat is herpublicatie en geen analyse. */
    grond: 'GEEN TOESTEMMING GEMETEN, en een openbare pagina per regio is de dataset in stukken '
      + 'opnieuw uitgeven. Het directiebesluit over de capaciteitskaart verandert dit niet: het '
      + 'besluit gaat over ons voorbehoud, niet over de ontbrekende licentie van de bronhouder.',
    voorwaarde: 'de vlag `netcongestieanalyse` in data/seo/vlaggen.json blijft dus UIT. Wie hem aan '
      + 'zet op grond van dit werk, zet hem aan op een recht dat niemand heeft gemeten.',
  }),
  [GEBRUIKSVORM.DATAVISUALISATIE]: Object.freeze({
    uitkomst: TOESTEMMING.TOEGESTAAN,
    grond: 'volgt KLANTRAPPORT: een grafiek van de getallen is een weergave van onze analyse.',
    voorwaarde: 'niet publiek, en de legenda draagt dezelfde kleurdefinities als de bron — een eigen '
      + 'kleurschaal over dezelfde codes maakt er een andere bewering van.',
  }),
  [GEBRUIKSVORM.AFGELEIDE_ANALYSE]: Object.freeze({
    uitkomst: TOESTEMMING.TOEGESTAAN,
    grond: 'volgt INTERNE_VERWERKING; de bron noemt "nadere analyse" met zoveel woorden.',
    voorwaarde: 'een afgeleide draagt HERKOMST.AFGELEID en nooit VASTGESTELD_FEIT, ook niet wanneer '
      + 'de bron de combinatieregel zelf heeft gepubliceerd.',
  }),
  [GEBRUIKSVORM.AI_TRAINING]: Object.freeze({
    uitkomst: TOESTEMMING.GEWEIGERD,
    grond: 'GEMETEN en uitdrukkelijk: robots.txt draagt `Content-Signal: ai-train=no` met de tekst '
      + '"ANY RESTRICTIONS EXPRESSED VIA CONTENT SIGNALS ARE EXPRESS RESERVATIONS OF RIGHTS UNDER '
      + 'ARTICLE 4 OF THE EUROPEAN UNION DIRECTIVE 2019/790".',
    voorwaarde: null,
  }),
});

/**
 * De post zoals `RECHTEN.capaciteitskaart` in bronnen.mjs hem moet dragen.
 *
 * DE NAAD. bronnen.mjs is een gedeeld bestand; deze werkstroom wijzigt hem
 * niet. Wat de hoofdsessie moet doen, exact:
 *
 *   1. in scripts/rapport/bronnen.mjs, bovenaan:
 *          import { RECHTEN_CAPACITEITSKAART } from './capaciteit/bron.mjs';
 *   2. regel 210 vervangen door:
 *          capaciteitskaart: RECHTEN_CAPACITEITSKAART,
 *   3. `capaciteitskaart()` op regel 790 laten staan. Die functie geeft
 *      GEWEIGERD en moet dat BLIJVEN doen: zij is de poort voor een PUBLIEKE
 *      laag, en daar is nog steeds geen recht voor. De klantrapportweg loopt
 *      via `gebiedsstatusVoorPostcode()` in ./index.mjs.
 *
 * Beide stappen zijn synchroon en raken geen netwerk.
 */
export const RECHTEN_CAPACITEITSKAART = Object.freeze({
  intern: true,
  klantrapport: true,
  publiek: false,
  licentie:
    'GEEN licentieverklaring op de bron. Wat er wél staat: de bron biedt de brondata zelf als CSV '
    + 'aan "voor nadere analyse" (gemeten 2026-11-30), met de disclaimer "U kunt hier geen rechten '
    + 'aan ontlenen. Gebruik van de gegevens is op eigen verantwoordelijkheid." Hergebruik in een '
    + 'klantrapport rust op onze eigen redenering; herpublicatie en openbare pagina\'s niet.',
  credit: 'Capaciteitskaart elektriciteitsnet, Netbeheer Nederland',
  voorwaarde:
    'altijd met de meetdatum en de vernieuwingsdatum van de netbeheerder erbij, altijd met de '
    + 'disclaimer van de bron, nooit op een openbare pagina, en nooit als trainingsdata '
    + '(robots.txt: ai-train=no).',
  bron_url: 'https://capaciteitskaart.netbeheernederland.nl/',
  per_gebruiksvorm: PER_GEBRUIKSVORM,
});

/** De disclaimer van de bron, letterlijk. Hoort bij elk getal dat wij afdrukken. */
export const DISCLAIMER_BRON =
  'De capaciteitskaart is met grote zorg samengesteld. Desondanks kunnen geen garanties worden '
  + 'gegeven voor de volledigheid, juistheid of actualiteit van de informatie op deze kaart. U kunt '
  + 'hier geen rechten aan ontlenen. Gebruik van de gegevens is op eigen verantwoordelijkheid.';

/** Het advies van de bron zelf, letterlijk, uit de FAQ. Dit hoort in elk document. */
export const AFRADING_BRON =
  'Het wordt afgeraden om puur op basis van de capaciteitskaart investeringen te doen waarbij extra '
  + 'vermogen nodig is.';

/**
 * Mag deze gebruiksvorm?
 *
 * @param {string} vorm sleutel uit GEBRUIKSVORM
 * @returns {{vorm: string, uitkomst: string, grond: string, voorwaarde: string|null}}
 */
export function mag(vorm) {
  const p = PER_GEBRUIKSVORM[vorm];
  if (!p) {
    /* Een onbekende gebruiksvorm is GEEN toestemming. Dat is de hele reden dat
       deze functie bestaat in plaats van een lookup bij de aanroeper: een
       typefout in een sleutel zou daar `undefined` opleveren en `undefined` is
       falsy, wat als "niet toegestaan" leest — maar een aanroeper die
       `.uitkomst` uitleest op undefined, crasht. Liever een eerlijk antwoord. */
    return {
      vorm: String(vorm),
      uitkomst: TOESTEMMING.ONBEVESTIGD,
      grond: `'${vorm}' is geen gemeten gebruiksvorm; bekend zijn: ${Object.keys(GEBRUIKSVORM).join(', ')}`,
      voorwaarde: null,
    };
  }
  return { vorm, ...p };
}

/** De vernieuwingsdata per netbeheerder, gemeten op /info/laatst-vernieuwd/.
 *
 *  DE BRON ZEGT ZELF WAAROM DIT ERBIJ MOET: "De datum van update geeft het
 *  laatste moment aan dat de netbeheerder ergens in de kaart data van deze
 *  categorie heeft aangepast. De kaart wordt dus niet altijd volledig
 *  ge-update."
 *
 *  LET OP DRIE ONTBREKENDE NAMEN. De pagina noemt Enexis, Liander, Stedin en
 *  TenneT. In `congestie_pc6.csv` staan daarnaast Westland (3.351 postcodes),
 *  Coteq (3.270) en Rendo (1.921) — samen 8.542 van de 462.935 rijen. Voor die
 *  drie is de vernieuwingsdatum dus ONBEKEND, en dat is niet hetzelfde als
 *  vers. */
export const VERNIEUWD_OP = Object.freeze({
  enexis: '2026-08-01',
  liander: '2026-10-30',
  stedin: '2026-10-30',
  tennet: '2026-10-19',
  westland_infra: null,
  coteq: null,
  rendo: null,
});

/** Hoe vaak de bron zegt te vernieuwen. Twee uitspraken, en ze verschillen. */
export const VERNIEUWINGSBELOFTE = Object.freeze({
  kleur_capaciteit_netuitbreiding: 'minimaal één keer per kwartaal; grote ontwikkelingen vrijwel direct',
  wachtrij: 'maandelijks',
  afwijkende_uitspraak_faq:
    'de FAQ zegt elders "bijgewerkt zodra nieuwe, gevalideerde gegevens beschikbaar zijn" en noemt '
    + 'geen termijn. Twee beloftes op dezelfde pagina; wij rekenen met de strengste van de twee.',
  /* Een kwartaal is 92 dagen; wij geven er een maand speling bij voordat een
     waarde als verouderd geldt, omdat de bron "minimaal" zegt. Dit is ONZE
     keuze en staat hier zodat zij te overschrijven is. */
  max_dagen_kleur: 122,
  max_dagen_wachtrij: 62,
});
