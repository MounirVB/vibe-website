/* ============================================================================
   PSEO — DE TWAALF CONTROLES VAN §24, EN WAT 'PUBLICATIEGEREED' BETEKENT
   ----------------------------------------------------------------------------
   §24 vraagt twee dingen die op het eerste gezicht tegen elkaar in gaan:
   "Maak iedere batch lokaal volledig publicatiegereed" én "Publiceer niet
   zelfstandig". Die twee zijn te verenigen, en deze module is die vereniging:
   zij meet of een artefact ALLES draagt wat een publiceerbare pagina draagt,
   zonder het ergens heen te zetten waar het geserveerd wordt.

   WAT HIER NIET OPNIEUW WORDT GEBOUWD — dit is de kern van de module, niet een
   bijzin. Vijf van de zeven ontbrekende controles hadden hun mechanisme al in
   deze repository; wat ontbrak was een POORT die het aanriep.

     bronrechten   → `poortVoor()` en `rechtenVan()` in
                     scripts/authority/producten/licentiepoort.mjs, die op hun
                     beurt RECHTEN uit scripts/rapport/bronnen.mjs lezen. Er
                     komt hier geen tweede rechtentabel.
     actualiteit   → `verouderdWaarom()` in
                     scripts/rapport/netbeheerder-intelligence.mjs. Die functie
                     kent `geldig_tot`, een ontbrekende ophaaldatum, een te oude
                     meting (MAX_OPHAALDAGEN) en een te oude brondatum
                     (MAX_BRONDAGEN) al, elk met een eigen code. Er komt hier
                     geen tweede vervalregel.
     canonical     → `url()` en HOST uit scripts/seo/lib/paden.mjs.
     structured    → `graaf()`, `organisatie()`, `website()`, `webpagina()` en
       data          `kruimelpad()` uit scripts/seo/lib/schema.mjs.
     mobiel        → de drie regels van poort 14 in scripts/seo/audit.mjs. Die
                     poort heeft geen export, dus staan de regels hier als
                     MOBIELE_REGELS — met een toets
                     (test/publicatiegereed.test.mjs) die de broncode van
                     audit.mjs leest en rood wordt zodra een van die drie regels
                     daar verandert. Zonder die toets zou dit een tweede
                     implementatie zijn die geen verbetering erft.

   DE TWEE LAGEN, EN WAAROM HET ER TWEE ZIJN
   Vijf van de twaalf controles zijn pas op een GERENDERD bestand te meten: een
   canonical, een JSON-LD-graaf, interne links, mobiele werking en
   indexeerbaarheid bestaan niet als eigenschap van een kandidaat. Zeven zijn
   eigenschappen van de KANDIDAAT en horen te weigeren voordat er een bestand
   is. Daarom:

     laag KANDIDAAT  de zes bestaande poorten van besluit.mjs plus P7
                     (bronrechten) en P8 (actualiteit), die deze module levert
     laag ARTEFACT   `controleerArtefact()` hieronder, over de HTML zelf

   EEN KANDIDAAT KAN LOKAAL BESTAAN EN TOCH NIET PUBLICEERBAAR ZIJN, en dat
   onderscheid is gemeten en niet bedacht. Het transportvormenregister
   (data/netbeheerders/transportvormen.json) staat in BUITEN_RECHTEN van de
   licentiepoort op `publiek: false` met de reden "GEEN licentieverklaring
   gemeten … Openbaar maken vraagt eerst een licentiebesluit". Een pilotbestand
   dat daarop rust mag dus wél bestaan (stand INTERN) en mag NIET publiek
   (publicatie_mogelijk false). P7 weigert daarom op een ONGEMETEN
   rechtspositie en niet op een gemeten `publiek: false`; dat tweede is de grens
   tussen de pilotvariant en de publicatiegerede variant in pagina.mjs.
   ========================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { poortVoor, rechtenVan, UITGIFTE } from '../../authority/producten/licentiepoort.mjs';
import { BRONNEN as GEBIEDSPROFIELBRONNEN } from '../../authority/producten/gemeenteprofielen.mjs';
import {
  verouderdWaarom, MAX_OPHAALDAGEN, MAX_BRONDAGEN,
} from '../../rapport/netbeheerder-intelligence.mjs';
import { HOST, url as routeUrl } from '../lib/paden.mjs';
/* DE BESTAANDE PUBLICATIEPOORT, en niet een kopie ervan. Zie de toelichting bij
   de heruitvoer van MOBIELE_REGELS verderop. */
import { MOBIELE_REGELS, mobieleBevindingen } from '../audit.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..', '..');
export const ROUTESPAD = join(WORTEL, 'data', 'seo', 'routes.json');

/* ============================================================================
   DE TWAALF CONTROLES, LETTERLIJK UIT §24
   ----------------------------------------------------------------------------
   In de volgorde waarin §24 ze opsomt. `laag` zegt waar de controle leeft en
   `waar` noemt de plek die hem werkelijk meet. Een controle zonder meetplek
   bestaat hier niet: dan zou deze lijst beloven wat de code niet doet.
   ========================================================================== */
export const CONTROLES_24 = Object.freeze([
  Object.freeze({
    sleutel: 'unieke_informatiewaarde',
    naam: 'Unieke informatiewaarde',
    laag: 'KANDIDAAT',
    waar: 'besluit.mjs P2_EIGEN_INHOUD',
  }),
  Object.freeze({
    sleutel: 'zoekintentie',
    naam: 'Zoekintentie',
    laag: 'KANDIDAAT',
    waar: 'besluit.mjs P1_VRAAGBEWIJS',
  }),
  Object.freeze({
    sleutel: 'datakwaliteit',
    naam: 'Datakwaliteit',
    laag: 'KANDIDAAT',
    waar: 'besluit.mjs P4_RAPPORTAGEDEKKING',
  }),
  Object.freeze({
    sleutel: 'bronrechten',
    naam: 'Bronrechten',
    laag: 'KANDIDAAT',
    waar: 'besluit.mjs P7_BRONRECHTEN via licentiepoort.poortVoor()',
  }),
  Object.freeze({
    sleutel: 'actualiteit',
    naam: 'Actualiteit',
    laag: 'KANDIDAAT',
    waar: 'besluit.mjs P8_ACTUALITEIT via netbeheerder-intelligence.verouderdWaarom()',
  }),
  Object.freeze({
    sleutel: 'semantische_uniciteit',
    naam: 'Semantische uniciteit',
    laag: 'KANDIDAAT',
    waar: 'besluit.mjs P6_UNICITEIT en P3_KANNIBALISATIE',
  }),
  Object.freeze({
    sleutel: 'interne_links',
    naam: 'Interne links',
    laag: 'ARTEFACT',
    waar: 'publicatiegereed.mjs controleerArtefact()',
  }),
  Object.freeze({
    sleutel: 'canonicals',
    naam: 'Canonicals',
    laag: 'ARTEFACT',
    waar: 'publicatiegereed.mjs controleerArtefact()',
  }),
  Object.freeze({
    sleutel: 'structured_data',
    naam: 'Structured data',
    laag: 'ARTEFACT',
    waar: 'publicatiegereed.mjs controleerArtefact()',
  }),
  Object.freeze({
    sleutel: 'conversie',
    naam: 'Conversie',
    laag: 'KANDIDAAT',
    waar: 'besluit.mjs P5_CONVERSIEWEG',
  }),
  Object.freeze({
    sleutel: 'mobiele_werking',
    naam: 'Mobiele werking',
    laag: 'ARTEFACT',
    waar: 'publicatiegereed.mjs controleerArtefact(), de drie regels van audit.mjs poort 14',
  }),
  Object.freeze({
    sleutel: 'indexeerbaarheid',
    naam: 'Indexeerbaarheid',
    laag: 'ARTEFACT',
    waar: 'publicatiegereed.mjs controleerArtefact()',
  }),
]);

/** De vijf controles die alleen op een gerenderd bestand te meten zijn. */
export const ARTEFACTCONTROLES = Object.freeze(
  CONTROLES_24.filter((c) => c.laag === 'ARTEFACT').map((c) => c.sleutel)
);

/** De zeven controles die een eigenschap van de kandidaat zijn. */
export const KANDIDAATCONTROLES = Object.freeze(
  CONTROLES_24.filter((c) => c.laag === 'KANDIDAAT').map((c) => c.sleutel)
);

/* ============================================================================
   DE VERANTWOORDING TEGENOVER DE BESTAANDE PUBLICATIEPOORTEN
   ----------------------------------------------------------------------------
   §24 EN §27 VRAGEN DE BESTAANDE POORTEN TE GEBRUIKEN, en de gemeten stand was
   dat deze engine er eigen poorten NAAST zette. Die bevinding was juist, en
   gedeeltelijk onvermijdelijk: de poorten van `scripts/seo/audit.mjs` lopen over
   `data/seo/routes.json` en over de bestanden in de werkboom. Een batchbestand
   staat met opzet in geen van beide — `pilot.mjs` schrijft buiten de repository,
   omdat poort 1 en poort 5 op elk .html in de boom vallen.

   WAT DAARUIT NIET VOLGT is dat deze engine zijn eigen maatstaven mag kiezen.
   Deze tabel legt per bestaande poort vast hoe de batch zich ertoe verhoudt, en
   `poortverantwoording()` hieronder meet dat tegen de poorten die audit.mjs
   WERKELIJK registreert. Komt er een poort bij die hier niet staat, dan valt de
   toets om en moet iemand kiezen — in plaats van dat de batch stil om een
   nieuwe eis heen loopt.

   DRIE STANDEN, EN ZIJ ZIJN NIET UITWISSELBAAR

     GEDEELDE_DEFINITIE  de batch gebruikt de EIGEN definitie van die poort,
                         geïmporteerd uit audit.mjs. Een verbetering daar werkt
                         hier onmiddellijk door. Dit is de enige stand die
                         "gebruikt de bestaande poort" mag heten.
     EIGEN_CONTROLE      de batch meet dezelfde eigenschap met een §24-controle
                         die in CONTROLES_24 bij naam staat, maar met een eigen
                         maatstaf. Dit is een ECHTE rest: hij staat hier zodat
                         hij geteld kan worden, niet zodat hij weggeschreven is.
     PAS_NA_VRIJGAVE     de poort meet een eigenschap van de SITE — het
                         routeregister, de sitemap, inkomende links — en die
                         bestaat voor een batchbestand niet. audit.mjs meet hem
                         op het moment dat een mens de route vrijgeeft, en dat is
                         de juiste plek. Geen rest, wel een afhankelijkheid.

   DE STANDEN ZIJN GEMETEN EN NIET TOEGEKEND. Voor elke GEDEELDE_DEFINITIE staat
   het geïmporteerde symbool erbij, en `test/publicatiegereed.test.mjs` toetst de
   identiteit ervan. Voor elke EIGEN_CONTROLE staat de §24-sleutel erbij, en die
   moet in CONTROLES_24 bestaan.
   ========================================================================== */
export const POORTDEKKING = Object.freeze([
  Object.freeze({
    poort: '1', stand: 'PAS_NA_VRIJGAVE',
    waarom: 'pariteit tussen data/seo/routes.json en de schijf. Een batchbestand staat in geen van '
      + 'beide, en met opzet: pilot.mjs schrijft buiten de repository omdat deze poort op elk .html '
      + 'in de boom valt.',
  }),
  Object.freeze({
    poort: '2', stand: 'PAS_NA_VRIJGAVE',
    waarom: 'integriteit van de geografische registers zelf. Dat is een eigenschap van de bron, '
      + 'niet van een kandidaat; de batch leest die registers en wijzigt ze niet.',
  }),
  Object.freeze({
    poort: '3', stand: 'EIGEN_CONTROLE', controle: 'datakwaliteit',
    waarom: 'lokaal bewijs achter een regionale INDEX-route. P4_RAPPORTAGEDEKKING eist per kandidaat '
      + 'dat de rapportagemotor over dit onderwerp werkelijk iets levert; dat is dezelfde vraag, met '
      + 'een eigen maatstaf.',
  }),
  Object.freeze({
    poort: '4', stand: 'EIGEN_CONTROLE', controle: 'structured_data',
    waarom: 'metadata per pagina. controleerArtefact() leest titel, description en de JSON-LD-graaf '
      + 'van het artefact; de lengtegrenzen van poort 4 worden hier niet nagemeten.',
  }),
  Object.freeze({
    poort: '5', stand: 'EIGEN_CONTROLE', controle: 'canonicals',
    waarom: 'canonical en hostconsistentie. Beide lagen rekenen de canonical uit met url() en HOST '
      + 'van scripts/seo/lib/paden.mjs, dus de VORM is gedeeld; het CONFLICT tussen twee pagina\'s '
      + 'is pas na vrijgave te zien.',
  }),
  Object.freeze({
    poort: '6', stand: 'EIGEN_CONTROLE', controle: 'structured_data',
    waarom: 'structured data. Beide lagen bouwen de graaf met scripts/seo/lib/schema.mjs; '
      + 'controleerArtefact() toetst daarnaast dat de uitgeleverde JSON-LD werkelijk parseert.',
  }),
  Object.freeze({
    poort: '7', stand: 'EIGEN_CONTROLE', controle: 'interne_links',
    waarom: 'dode en niet-canonieke interne links. De batch meet het AANTAL unieke INDEX-links in '
      + '<main> tegen een ondergrens die uit de bestaande populatie is gekalibreerd. Of een link '
      + 'dood is, hangt van het register af en is dus pas na vrijgave volledig te meten.',
  }),
  Object.freeze({
    poort: '8', stand: 'PAS_NA_VRIJGAVE',
    waarom: 'weespagina\'s. Een batchbestand heeft per definitie geen inkomende statische link, '
      + 'want de bestaande pagina\'s kennen zijn route nog niet. Dit is precies een eigenschap die '
      + 'bij vrijgave hoort te worden gemeten.',
  }),
  Object.freeze({
    poort: '9', stand: 'PAS_NA_VRIJGAVE',
    waarom: 'sitemappariteit. De sitemap volgt uit het routeregister; de batch raakt geen van beide.',
  }),
  Object.freeze({
    poort: '10', stand: 'EIGEN_CONTROLE', controle: 'bronrechten',
    waarom: 'ongedekte en verboden claims. P2_EIGEN_INHOUD eist per feit een bron met url en '
      + 'ophaaldatum en P7_BRONRECHTEN een gemeten rechtspositie. De CLAIMTABEL van poort 10 wordt '
      + 'hier niet toegepast; dat is een echte rest.',
  }),
  Object.freeze({
    poort: '11', stand: 'GEDEELDE_DEFINITIE', symbool: 'POORT11_DREMPELS',
    waarom: 'duplicaatinhoud. De drempels — jaccard, dekking, shinglelengte en de minimale '
      + 'verzameling — komen uit audit.mjs zelf en staan niet meer als tweede getal in overlap.mjs.',
  }),
  Object.freeze({
    poort: '12', stand: 'EIGEN_CONTROLE', controle: 'semantische_uniciteit',
    waarom: 'dubbele titels en koppen. P3_KANNIBALISATIE weigert een kandidaat wiens vraag al door '
      + 'een bestaande of eerder goedgekeurde pagina wordt gepakt — strenger dan string-identiteit.',
  }),
  Object.freeze({
    poort: '13', stand: 'EIGEN_CONTROLE', controle: 'conversie',
    waarom: 'conversiepaden. P5_CONVERSIEWEG leest dezelfde propositietabel '
      + '(scripts/seo/lib/conversiepropositie.mjs) en dezelfde vlaggen als poort 13.',
  }),
  Object.freeze({
    poort: '14', stand: 'GEDEELDE_DEFINITIE', symbool: 'MOBIELE_REGELS',
    waarom: 'mobiele regressierisico\'s. De drie regels en de functie die ze toepast komen uit '
      + 'audit.mjs; hier stond tot deze ronde een kopie met een tekstvergelijking ernaast.',
  }),
  Object.freeze({
    poort: '15', stand: 'PAS_NA_VRIJGAVE',
    waarom: 'projectverwijzingen. Poort 15 kruist de gegenereerde pagina\'s met het projectbewijs '
      + 'per gemeente. De batchfamilies van vandaag zijn geen gemeentepagina\'s, dus er is voor deze '
      + 'poort nog niets te verwijzen; komt er een gemeentefamilie, dan hoort deze rij te verschuiven.',
  }),
  Object.freeze({
    poort: '16', stand: 'PAS_NA_VRIJGAVE',
    waarom: 'nieuwskanaal. Een eigen as met een eigen redactienorm; de batch maakt geen artikelen.',
  }),
  Object.freeze({
    poort: '17', stand: 'EIGEN_CONTROLE', controle: 'datakwaliteit',
    waarom: 'samengestelde claims: een telling tegen haar opsomming. De batch bouwt zijn tekst uit '
      + 'de registerrij en telt niet zelf; de patroontabel van poort 17 wordt hier niet toegepast. '
      + 'Een echte rest, en zij wordt kleiner zodra een familie wél een telling in proza zet.',
  }),
  Object.freeze({
    poort: '18', stand: 'EIGEN_CONTROLE', controle: 'semantische_uniciteit',
    waarom: 'sjabloonuniciteit van titel en H1 na normalisatie. P6_UNICITEIT meet de HOOFDTEKST '
      + 'tegen de bestaande pagina\'s en tegen de eerder goedgekeurde kandidaten, en dat is een '
      + 'strengere eis dan het titelskelet — maar het SKELET zelf wordt in de batch niet gemeten. '
      + 'Een echte rest, en dezelfde rest die G-482f7456 bij poort 18 benoemt.',
  }),
  Object.freeze({
    poort: '19', stand: 'EIGEN_CONTROLE', controle: 'conversie',
    waarom: 'commerciële belofte tegen het productregister. P5_CONVERSIEWEG weigert een belofte '
      + 'zonder vlag die hem mag doen; poort 19 toetst daarnaast de LABELTEKST tegen de '
      + 'geregistreerde productnamen, en dat doet de batch niet.',
  }),
  Object.freeze({
    poort: '20', stand: 'EIGEN_CONTROLE', controle: 'actualiteit',
    waarom: 'actualiteit van tijdgebonden inhoud. P8_ACTUALITEIT weigert op een verlopen of te oud '
      + 'opgehaalde BRON; poort 20 leest een datum in een vooruitkijkende ZIN op de pagina. Die twee '
      + 'vullen elkaar aan en vervangen elkaar niet.',
  }),
]);

/** De drie standen die POORTDEKKING kent. */
export const DEKKINGSSTANDEN = Object.freeze(['GEDEELDE_DEFINITIE', 'EIGEN_CONTROLE', 'PAS_NA_VRIJGAVE']);

/**
 * Leg POORTDEKKING naast de poorten die audit.mjs werkelijk registreert.
 *
 * GEEN AANTAL IN DE EIS. Deze functie telt wat zij vindt en pint niets vast: een
 * poort erbij of eraf verandert de getallen, en alleen een poort ZONDER rij of
 * een rij ZONDER poort is een bevinding. Dat is de eigenschap die telt — elke
 * bestaande poort is verantwoord — en niet het getal twintig.
 *
 * @param {Array<{naam:string,verplicht:boolean}>} poorten  uit audit.poortnamen()
 * @returns {{ok:boolean, per_stand:object, zonder_rij:string[], zonder_poort:string[], rijen:object[]}}
 */
export function poortverantwoording(poorten) {
  const perNummer = new Map(POORTDEKKING.map((r) => [r.poort, r]));
  const gezien = new Set();
  const rijen = [];
  const zonderRij = [];

  for (const p of poorten) {
    const nr = (String(p.naam).match(/^(\d+)\s/) || [, null])[1];
    if (nr === null) { zonderRij.push(`${p.naam} (geen nummer in de naam)`); continue; }
    const r = perNummer.get(nr);
    if (!r) { zonderRij.push(p.naam); continue; }
    gezien.add(nr);
    rijen.push({ ...r, naam: p.naam, verplicht: p.verplicht });
  }

  const zonderPoort = POORTDEKKING.filter((r) => !gezien.has(r.poort)).map((r) => r.poort);
  const perStand = {};
  for (const s of DEKKINGSSTANDEN) perStand[s] = rijen.filter((r) => r.stand === s).length;

  return {
    ok: zonderRij.length === 0 && zonderPoort.length === 0,
    per_stand: perStand,
    zonder_rij: zonderRij,
    zonder_poort: zonderPoort,
    rijen,
  };
}

/* ============================================================================
   BRONRECHTEN — CONTROLE 4
   ----------------------------------------------------------------------------
   Een kandidaat noemt zijn bronnen met naam en url, maar een url is geen
   rechtspositie. De licentiepoort kent die wél, op een SLEUTEL. Deze tabel
   verbindt de twee, en zij staat per familie omdat de familie weet welk
   register zij leest — de kop van elke familiefunctie in entiteiten.mjs noemt
   dat register bij naam.

   ELKE SLEUTEL HIERONDER IS GEMETEN. `rechtenVan()` geeft voor elke sleutel een
   post terug uit RECHTEN (scripts/rapport/bronnen.mjs) of uit BUITEN_RECHTEN
   (licentiepoort.mjs); een sleutel die in geen van beide staat levert
   `onbekend: true` op en dan weigert P7. Een familie die hier ontbreekt, levert
   dus óók een weigering en nooit een stilzwijgend ja.

   DE GEBIEDSFAMILIES ERVEN HUN SLEUTELS EN KIEZEN ZE NIET ZELF. Zij lezen
   dezelfde gebiedsprofielen als het Authority-product
   `gemeentelijke-energieprofielen`, en dat product heeft zijn rechtspositie al
   vastgelegd in `BRONNEN`. Die lijst wordt hier GEÏMPORTEERD. Zou zij hier
   opnieuw worden opgeschreven, dan konden twee plekken dezelfde data anders
   wegen — en het verschil zou niet opvallen, want een gunstiger post leest als
   een groene poort. Dit is ook de reden dat `pdok_locatieserver` daar NIET in
   staat: zijn eigen RECHTEN-post zegt "uitsluitend als resolver gebruiken; de
   getoonde gegevens komen uit de BAG", en de gemeentelijst wordt daarom aan
   `cbs_gebiedsindelingen` toegerekend. Bij de familie `woonplaats` is de
   resolver wél het product zelf, en daar staat hij dus.
   ========================================================================== */
export const RECHTENSLEUTELS_PER_FAMILIE = Object.freeze({
  netbeheerder: Object.freeze([
    Object.freeze({ sleutel: 'netbeheerder_register', waarvoor: 'het werkgebied per gemeente' }),
    Object.freeze({ sleutel: 'transportvormenregister', waarvoor: 'de transportvormen en hun status' }),
  ]),
  transportvorm: Object.freeze([
    Object.freeze({ sleutel: 'transportvormenregister', waarvoor: 'de vorm, haar status en haar benodigde gegevens' }),
  ]),
  verplichting: Object.freeze([
    Object.freeze({ sleutel: 'wetten_overheid', waarvoor: 'de grondslag en het artikel' }),
    Object.freeze({ sleutel: 'koop_sru', waarvoor: 'de officiële bekendmaking bij de grondslag' }),
  ]),
  gemeente: GEBIEDSPROFIELBRONNEN,
  gemeente_product: GEBIEDSPROFIELBRONNEN,
  bedrijventerrein: Object.freeze([
    Object.freeze({ sleutel: 'ibis', waarvoor: 'de terreinen, hun oppervlak en hun peiljaar' }),
  ]),
  initiatief: Object.freeze([
    Object.freeze({ sleutel: 'koop_sru', waarvoor: 'de officiële bekendmaking' }),
  ]),
  netbeheerder_gemeente: Object.freeze([
    Object.freeze({ sleutel: 'netbeheerder_register', waarvoor: 'de netbeheerder van deze gemeente' }),
    Object.freeze({ sleutel: 'cbs_gebiedsindelingen', waarvoor: 'de gemeentelijst en de provincie per gemeente' }),
  ]),
  provincie: Object.freeze([
    Object.freeze({ sleutel: 'cbs_gebiedsindelingen', waarvoor: 'de provincielijst' }),
  ]),
  woonplaats: Object.freeze([
    Object.freeze({ sleutel: 'pdok_locatieserver', waarvoor: 'de woonplaats en de gemeente waarin zij ligt' }),
  ]),
  vastgoedtype: Object.freeze([
    Object.freeze({ sleutel: 'projecten_eigen', waarvoor: 'de eigen projectobjecten per vastgoedtype' }),
  ]),
  /* ÉÉN SLEUTEL EN NIET TWEE. `RECHTEN.rvo_subsidies` draagt het gebruiksrecht
     op de bedragen uit een gepubliceerde regeling, en de kop van die post zegt
     met zoveel woorden dat een tweede post voor dezelfde bron twee plekken
     oplevert waar een recht kan staan. De lokale regeling verwijst naar het
     initiatievenregister en komt niet met een eigen afschrift mee, dus hoort
     `koop_sru` hier niet bij: die bron wordt door deze familie niet gelezen.

     `publiek: false` OP DIE POST IS GEEN WEIGERING VAN P7. Zie de kop van
     `p7Bronrechten()` in besluit.mjs: deze poort weigert op een ONTBREKENDE
     rechtspositie en niet op een rechtspositie die openbaarmaking nog niet
     toestaat. Een pilotbestand mag lokaal bestaan; de uitkomst van P7 zegt dat
     er ook bij. */
  subsidieregeling: Object.freeze([
    Object.freeze({ sleutel: 'rvo_subsidies', waarvoor: 'de bedragen, het budget en de loketstand per regeling' }),
  ]),
});

/**
 * De rechtspositie van alle bronnen van één kandidaat.
 *
 * Twee uitkomsten die niet hetzelfde zijn, en het verschil is de hele reden dat
 * deze functie bestaat:
 *   `ok`                  er is voor ELKE bron een gemeten rechtspositie. Dit
 *                         is de voorwaarde om het artefact lokaal te maken.
 *   `publicatie_mogelijk` elke bron staat op `publiek: true`. Dit is de
 *                         voorwaarde om het artefact publicatiegereed te maken.
 */
export function bronrechtenVan(kandidaat) {
  const bronnen = RECHTENSLEUTELS_PER_FAMILIE[kandidaat.familie];
  if (!bronnen) {
    return {
      ok: false,
      publicatie_mogelijk: false,
      stand: UITGIFTE.GESLOTEN,
      posten: [],
      credits: [],
      weigeringen: [{
        bron: '(geen)',
        waarom: `familie '${kandidaat.familie}' noemt in RECHTENSLEUTELS_PER_FAMILIE geen enkele `
          + 'bronsleutel, dus is er voor deze kandidaat geen gemeten rechtspositie',
      }],
      waarom: `voor familie '${kandidaat.familie}' is geen bronsleutel vastgelegd`,
    };
  }
  const poort = poortVoor({ sleutel: `pseo:${kandidaat.familie}`, bronnen: [...bronnen] });
  return {
    ok: poort.ok,
    publicatie_mogelijk: poort.publicatie_mogelijk,
    stand: poort.stand,
    posten: poort.posten,
    credits: poort.credits,
    voorwaarden: poort.voorwaarden,
    weigeringen: poort.weigeringen,
    waarom: poort.waarom,
  };
}

/* ============================================================================
   ACTUALITEIT — CONTROLE 5
   ----------------------------------------------------------------------------
   `verouderdWaarom()` verwacht een object met `geldig_tot` en een `bron` met
   `opgehaald` en `datum_bron`. Een kandidaatbron heeft precies die velden,
   alleen een laag platter. Deze functie vormt hem om en voegt niets toe: de
   codes VERSTREKEN_GELDIGHEID, OUDE_METING, OUDE_BRON en DATUMVORM komen
   onveranderd uit die module.

   EEN BRON ZONDER OPHAALDATUM IS NIET ACTUEEL, en dat is geen strengheid maar
   het punt. `verouderdWaarom()` geeft daar zelf OUDE_METING op met "de bron
   draagt geen ophaaldatum". Gemeten op 3 december 2026 over de 78 kandidaten:
   de families gemeente, gemeente_product en provincie droegen bronnen zonder
   enige datum, omdat zij alleen `data/geo/*.json` als naam noemden. Dat is
   dezelfde leemte als de ontbrekende gebiedsprofielkoppeling, en zij is daar
   opgelost: het profiel draagt een peildatum per veld.
   ========================================================================== */
export const ACTUALITEIT = Object.freeze({
  max_ophaaldagen: MAX_OPHAALDAGEN,
  max_brondagen: MAX_BRONDAGEN,
  herkomst: 'scripts/rapport/netbeheerder-intelligence.mjs — MAX_OPHAALDAGEN en MAX_BRONDAGEN',
});

/**
 * De actualiteit van één kandidaat, per bron.
 *
 * @param {object} kandidaat
 * @param {object} [opties]
 * @param {string} [opties.nu] de peildatum als JJJJ-MM-DD. MEEGEVEN IN EEN
 *        TOETS: een toets die `new Date()` laat beslissen, verandert van kleur
 *        zonder dat de code verandert.
 */
export function actualiteitVan(kandidaat, { nu = null } = {}) {
  const bronnen = kandidaat.bronnen || [];
  const perBron = [];
  for (const b of bronnen) {
    const redenen = verouderdWaarom(
      {
        geldig_tot: b.geldig_tot ?? kandidaat.geldig_tot ?? null,
        bron: { opgehaald: b.opgehaald ?? null, datum_bron: b.datum_bron ?? null },
      },
      nu ? { nu } : {}
    );
    perBron.push({ naam: b.naam || b.url || '(bron zonder naam)', redenen });
  }
  const verlopen = perBron.filter((x) => x.redenen.length);
  return {
    ok: bronnen.length > 0 && verlopen.length === 0,
    bronnen_totaal: bronnen.length,
    verlopen: verlopen.length,
    per_bron: perBron,
    grenzen: ACTUALITEIT,
  };
}

/* ============================================================================
   DE ARTEFACTCONTROLES — 7 TOT 9, 11 EN 12
   ========================================================================== */

/* ============================================================================
   DE MOBIELE REGELS KOMEN UIT audit.mjs ZELF EN STAAN HIER NIET MEER
   ----------------------------------------------------------------------------
   HIER STOND EEN KOPIE van de drie regels van poort 14, met een toets die de
   BRONCODE van audit.mjs als tekst las en rood werd zodra de kopie uiteenliep.
   Die constructie was geen keuze maar een gevolg: audit.mjs draaide zijn
   twintig poorten bij het laden en sloot daarna het proces af, dus importeren
   kon niet.

   DAT IS NU WEG. `poort()` registreert, `draaiPoorten()` draait, en de uitvoer
   staat achter een argv-grendel. audit.mjs exporteert de tabel, en deze module
   importeert hem. §24 vraagt de bestaande poorten te GEBRUIKEN; een kopie met
   een tekstvergelijking ernaast is niet gebruiken.

   DE HERUITVOER BLIJFT STAAN, en met reden: `besluit.mjs`, `pilot.mjs` en
   test/publicatiegereed.test.mjs importeren `MOBIELE_REGELS` uit DEZE module.
   Hen allemaal omleiden zou de reparatie groter maken dan het gebrek. Wat
   verdwijnt is de tweede DEFINITIE, en dat was het gebrek.
   ========================================================================== */
export { MOBIELE_REGELS, mobieleBevindingen };

/* DE ONDERGRENS VOOR INTERNE LINKS IS GEMETEN EN NIET GEKOZEN.
   Meetwijze: per INDEX-route in data/seo/routes.json het aantal UNIEKE
   href="/…"-verwijzingen binnen <main> die zelf een INDEX-route zijn.

   Gemeten op 3 december 2026 over de 431 INDEX-routes:
     · de 397 GEGENEREERDE pagina's halen 6 tot 67, mediaan 50; de laagste is
       /kennis/kw-versus-kwh met 6;
     · de 34 met de hand geschreven pagina's (`bestaand: true` in het register)
       halen alle 0 — hun navigatie staat buiten <main>.

   HERMETEN OP 5 DECEMBER 2026, NA DE COMMERCIËLE KENNISKETEN VAN §12.
   `congestieKort()` in lib/regio-inhoud.mjs linkt sindsdien ook
   /kennis/transportvermogen-versus-aansluitwaarde en
   /kennis/netaansluiting-aanvragen op elk van de 337 gemeentepagina's — twee
   INDEX-routes die daar nog niet stonden terwijl de pagina's hun vaktaal wel
   gebruikten. Dat tilt de bovenkant en de mediaan van deze ijkpopulatie:

     gegenereerd_hoogste  67 -> 69   (regios/noord-brabant/tilburg)
     gegenereerd_mediaan  50 -> 52

   DE ONDERGRENS BEWEEGT NIET, en dat hoort ook niet: de laagste blijft
   /kennis/kw-versus-kwh met 6, en dat is een kennispagina en geen
   gemeentepagina. De gemeentepagina's zelf halen nu 17 tot 69 met mediaan 53.
   De twee aantallen (397 en 34) en `bestaand_hoogste` zijn ongewijzigd.

   DIT GETAL IS HIER BIJGEWERKT EN NIET DE TOETS AANGEPAST. De toets bij regel
   492 van test/publicatiegereed.test.mjs doet de meting opnieuw over
   routes.json en de bestanden; hij werd rood omdat de WERKELIJKHEID veranderde,
   niet omdat hij fout stond. Een constante die een meting vastlegt, hoort mee
   te bewegen met een gemeten verbetering — en de toets is precies het ding dat
   afdwingt dat iemand dat ook doet.
   De ondergrens is dus de LAAGSTE waarde van de gegenereerde ijkpopulatie, zoals
   PILOTDREMPEL in overlap.mjs ook op de bestaande populatie is gekalibreerd. De
   34 handgeschreven pagina's zitten er met opzet niet in: hun nul zegt iets over
   waar hun navigatie staat en niet over hoe goed zij verbonden zijn.

   Gemeten op de 8 pilotbestanden van dezelfde dag: 1 href="/…" per pagina, en
   DAARVAN NUL een INDEX-route. Die ene is de conversieknop naar `/aanvraag`, en
   dat is geen defect: de map `aanvraag` staat in `UITGESLOTEN_MAPPEN` van
   scripts/seo/classificeer.mjs, dus de aanvraagreis komt met opzet niet in
   data/seo/routes.json en is dus ook geen indexeerbare pagina. Een verwijzing
   naar de aanvraagreis is een CONVERSIEWEG — controle 10 van §24 — en geen
   interne link in de zin van controle 7. De twee tellen hier dus apart, en
   `interne_links` begint op een eerlijke nul in plaats van op een één die de
   conversieknop dubbel meerekent. */
/* TWEEDE BIJWERKING VAN DEZELFDE DAG, EN DE ONDERGRENS BEWEEGT OPNIEUW NIET.
   De ijkpopulatie ging van 397 naar 399 gegenereerde pagina's: er zijn twee
   kennisartikelen bij gekomen, kennis/warmtepomp-en-piekvermogen en
   kennis/klimaatinstallatie-en-koellast. Zij dragen er 15 elk, dus:

     gegenereerd_aantal   397 -> 399
     gegenereerd_mediaan   52 -> 51   (twee waarden onder de mediaan erbij)

   DE LAAGSTE BLIJFT 6 EN DE ROUTE BLIJFT kennis/kw-versus-kwh. Dat is de hele
   §5-grendel van deze ronde: de twee nieuwe pagina's maken controle 7 van §24
   haalbaar voor /verplichtingen/label-c-kantoor, en zij doen dat door een
   VERWANTE PAGINA te laten bestaan — niet door de eis te verzetten. Had een van
   de twee minder dan zes INDEX-links in <main> gedragen, dan zou de ondergrens
   zijn GEZAKT en was dit bij de eigen reparatie een verlaagde drempel geweest.
   Daarom is dat vooraf gemeten en niet achteraf aangenomen. */
/* DERDE BIJWERKING VAN DEZELFDE DAG, EN DE ONDERGRENS BEWEEGT WEER NIET.
   De ijkpopulatie ging van 399 naar 402 gegenereerde pagina's: §13 van de
   Final Activation-opdracht vroeg de drie ontbrekende commerciële ingangen
   werkelijk te maken, en dat zijn /klimaat-en-koeling, /solar-carports en
   /vastgoedportefeuille.

     gegenereerd_aantal   399 -> 402
     gegenereerd_mediaan   51 ->  49   (drie waarden onder de mediaan erbij)

   DE LAAGSTE BLIJFT 6 EN DE ROUTE BLIJFT kennis/kw-versus-kwh, en dat is
   vooraf gemeten en niet achteraf aangenomen: de drie nieuwe pagina's dragen
   13, 12 en 10 INDEX-links in <main>. Had een van de drie er minder dan zes
   gedragen, dan was de ondergrens GEZAKT door mijn eigen toevoeging — precies
   de verlaagde drempel die §5 verbiedt. De waarden hier zijn opnieuw gemeten
   met de methode van de toets zelf (over data/seo/routes.json en de bestanden
   op schijf), niet bijgeteld. */
/* VIERDE BIJWERKING, 6 DECEMBER 2026 — DE HERO-CTA WIJST NU NAAR DE
   AANVRAAGREIS, EN DE ONDERGRENS BEWEEGT OPNIEUW NIET.
   De aansluitpas `scripts/seo/integreer-conversie.mjs` sloot tot vandaag precies
   ÉÉN primaire knop per pagina aan (G-daef74dd); zij gaat nu alle primaire
   knoppen langs die `magAansluiten()` goedkeurt. Op 369 pagina's verhuist de
   HERO-knop daarmee van `/energieadvies?…#aanvraag` naar `/aanvraag?…` met acht
   contextparameters.

   DAT RAAKT DEZE IJKPOPULATIE OP ÉÉN PUNT, en de reden staat vier alinea's
   hoger al opgeschreven: `/energieadvies` IS een INDEX-route en `/aanvraag` is
   dat met opzet niet — de map staat in `UITGESLOTEN_MAPPEN` van
   classificeer.mjs, want een verwijzing naar de aanvraagreis is een
   CONVERSIEWEG (controle 10) en geen interne link (controle 7). Een pagina die
   `/energieadvies` alléén via haar hero linkte, verliest hier dus één UNIEKE
   INDEX-link en wint een conversieweg met volledige attributie.

     gegenereerd_mediaan   49 -> 48
     gegenereerd_hoogste   69 -> 68   (regios/noord-brabant/tilburg)

   DE LAAGSTE BLIJFT 6 EN DE ROUTE BLIJFT kennis/kw-versus-kwh, en dat is
   VOORAF gemeten en niet achteraf aangenomen — precies de controle die §5 hier
   eist. Was de laagste gezakt, dan had mijn eigen reparatie de drempel
   verlaagd en hoorde de reparatie te wachten, niet het getal. De
   gemeentepagina's gaan van 17–69 met mediaan 53 naar 16–68 met mediaan 52:
   alle 337 verliezen dezelfde ene link, en geen van hen komt in de buurt van
   de ondergrens van 6. De twee aantallen (402 en 34) en `bestaand_hoogste`
   zijn ongewijzigd. Opnieuw gemeten met de methode van de toets zelf, over
   data/seo/routes.json en de bestanden op schijf, en niet bijgeteld. */
/* VIJFDE BIJWERKING, 7 DECEMBER 2026 — DE PLANNER IS NAAR BINNEN VERHUISD, EN
   DE ONDERGRENS BEWEEGT OPNIEUW NIET.
   De samenvoeging met origin/main bracht de eigen planner op /contact mee en
   haalde de externe dienst eruit (commit e8654306). Op de met-de-hand
   geschreven pagina's stond die externe afspraakknop IN <main>; hij is nu een
   link naar `/contact`, en /contact IS een INDEX-route. Twee van de 34
   bestaande pagina's winnen daarmee hun eerste getelde interne link:

     bestaand_hoogste       0 -> 1   (/over-ons en /projecten)

   GEMETEN EN NIET BIJGETELD, met de methode van de toets zelf en met de oude
   inhoud uit `git show <commit>:<pad>`, zodat beide kanten met dezelfde lat
   zijn geteld:

     commit 60edaea5 (vóór de samenvoeging)  ->  bestaand max 0
     commit dce8c86d (erna)                  ->  bestaand max 1
     verschil, per soort: 2x  weg: —  bij: /contact

   DE LAAGSTE BLIJFT 6 EN DE ROUTE BLIJFT kennis/kw-versus-kwh. Deze wijziging
   raakt de gegenereerde pagina's niet: hun <main> is in die samenvoeging alleen
   op JSON-LD veranderd en niet op één link. Zou de ondergrens hier zakken, dan
   was dat een bevinding en geen bijwerking.

   ──────── EN ÉÉN GEPIND GETAL WAS AL ONWAAR VOORDAT DEZE RONDE BEGON ────────
   `gegenereerd_mediaan` stond op 48. Hermeten met dezelfde methode:

     commit ab8daa16 (waar de 48 werd gepind)  ->  mediaan 45
     commit 60edaea5 (vóór de samenvoeging)    ->  mediaan 45
     werkboom op dce8c86d                      ->  mediaan 45

   Vijfenveertig, op alle drie. `data/seo/routes.json` is tussen ab8daa16 en nu
   ongewijzigd, dus het verschil zit niet in de ijkpopulatie: de 48 was bij het
   pinnen al fout. Zij kwam door omdat de toets de MEDIAAN niet assert — hij
   assert de twee aantallen, de laagste, de hoogste en `bestaand_hoogste`. Een
   getal in een constante dat door geen enkele toets wordt gelezen, drijft weg
   zonder dat iets rood wordt; dat is hier vier dagen gebeurd. Het staat nu
   gecorrigeerd op de meting, met deze regel erbij zodat de volgende lezer weet
   dat de waarde is nagemeten en niet overgenomen.

   ──── ZESDE BIJWERKING, DEZELFDE DAG — DE AFSPRAAKKNOP IS TERUGGEZET ────────
   De vijfde bijwerking hierboven telde twee bestaande pagina's die hun eerste
   getelde interne link wonnen. Dat getal was juist op het moment van meten en
   het was een MOMENTOPNAME van een halve toestand: op dat moment had
   `scripts/seo/integreer-conversie.mjs` de afspraakknop op 26 pagina's al
   herschreven naar de aanvraagroute, omdat zijn uitsluiting nog aan de naam
   van de vertrokken externe dienst hing. Alleen de 3 pagina's die die pas toch
   al uitzondert hielden hun `/contact`-knop — vandaar 'over-ons en projecten'
   plus /404, dat geen INDEX-route is en dus niet meetelt.

   Met die uitsluiting hersteld (zie `isAfspraakknop()` in
   lib/boekingsherkomst.mjs) staat de knop weer op alle 29 pagina's waar main
   hem zette, en winnen er dus veel meer hun eerste getelde link:

     bestaand_hoogste         1 -> 1   (ongewijzigd: nog steeds één link)
     bestaand_hoogste_routes  2 -> 28  pagina's op dat maximum

   GEMETEN met de methode van de toets zelf, op de werkboom na één volledige
   ketenrun. `/aanvraag` is géén INDEX-route en telde dus niet mee; `/contact`
   is dat wel. Het MAXIMUM beweegt daarom niet — één is nog steeds één — maar de
   verzameling pagina's die het halen, groeit van 2 naar 28. Dat is precies de
   reden dat die verzameling hier staat en niet alleen het getal: zonder de
   routes was deze verschuiving onzichtbaar gebleven.

   DE ONDERGRENS BEWEEGT OPNIEUW NIET, en de gegenereerde pagina's evenmin: 402
   pagina's, laagste 6 op kennis/kw-versus-kwh, hoogste 68 op
   regios/noord-brabant/tilburg, mediaan 45. Hun <main> draagt geen
   afspraakknop.

   ──── ZEVENDE BIJWERKING, 7 december 2026 — ÉÉN GEPUBLICEERDE PAGINA ───────
   `/subsidies/sprila` is erbij gekomen, gegenereerd uit
   data/inhoud/subsidie/sprila.json. Twee waarden bewegen:

     gegenereerd_aantal   402 -> 403
     gegenereerd_mediaan   45 ->  42

   DE MEDIAAN VERSCHUIFT DRIE PUNTEN DOOR ÉÉN PAGINA, en dat is geen fout maar
   een rekenkundig gevolg van de pariteit: bij 402 waarden was de mediaan het
   gemiddelde van de 201e en de 202e (42 en 48, samen 45), bij 403 is zij de
   202e alleen — en dat is 42. Rond de mediaan liggen de waarden dus dun; wie
   deze beweging voor een inhoudelijke verschuiving aanziet, zoekt een oorzaak
   die er niet is.

   DE ONDERGRENS HEEFT GEWERKT, en dat is de reden dat deze bijwerking hier in
   deze vorm staat. Bij de eerste meting droeg de nieuwe pagina 2 interne
   INDEX-links in <main> en werd zij daarmee de nieuwe `gegenereerd_laagste` —
   twee tegen een ondergrens van zes. Dat getal is niet verlaagd: de PAGINA is
   aangevuld met de verbanden die zij inhoudelijk al had (laadplein, de drie
   aansluitgrenzen, laden met een beperkte aansluiting, batterij
   dimensioneren, hoe een subsidieregeling werkt, laadpalen). Zij draagt er nu
   zeven, en `gegenereerd_laagste` staat weer op 6 bij kennis/kw-versus-kwh.
   Een ondergrens die was meegezakt had deze pagina als geslaagd gemeld.

   ──── TWAALFDE BIJWERKING, 8 december 2026 — ÉÉN VERPLICHTING ERBIJ ────────
     gegenereerd_aantal   821 -> 822

   /verplichtingen/informatieplicht-energiebesparing haalde alle acht poorten
   maar viel af op een VOORFILTER dat strenger was dan de poort die het
   nabootste: kies-kandidaten.mjs telde alleen de links uit
   interneLinksVoor() en niet de twee of drie vaste links die de renderer per
   familie garandeert in zijn groep "Breder kijken". Gemeten: 4 volgens het
   filter, 7 op de gerenderde pagina. Een voorfilter dat strenger is dan de
   poort weigert pagina's die de poort zou doorlaten, en dat is net zo fout als
   te soepel zijn. De zusters tellen nog steeds NIET mee, want hoeveel zusters
   er zijn hangt wél aan de selectie — en dat zou de kringverwijzing
   terugbrengen.

   DE ANDERE DRIE DIE BIJ EEN VERVUILD CORPUS DOORKWAMEN, BLIJVEN BUITEN.
   Gemeten op een corpus DÁT de zeven gepubliceerde pagina's bevatte: 11
   kandidaten, waaronder drie extra transportvormen. Op een SCHOON corpus:
   8. Die drie kwamen er alleen door omdat de pagina's waartegen zij werden
   vergeleken op dat moment uit de vergelijking waren gevallen. Hun goedkeuring
   was een artefact en geen oordeel.

   ──── ELFDE BIJWERKING, 8 december 2026 — DRIE SUBSIDIEPAGINA'S ERBIJ ──────
   SVVE, DUMAVA en SDE++ zijn gepubliceerd uit data/subsidies/regelingen.json,
   via de inhoudsmachine. Eén waarde beweegt:

     gegenereerd_aantal   818 -> 821

   De mediaan blijft 14 en `gegenereerd_laagste` blijft 6. De vierde regeling
   in dat register — `lokaal`, de lokale en provinciale regelingen — is NIET
   gepubliceerd: haar loketstand is NIET_GEMETEN, zij draagt geen bedragen en
   geen budget, en een pagina die van haar onderwerp alleen de naam weet is
   precies wat §4 van de negende opdracht verbiedt.

   ──── TIENDE BIJWERKING, 7 december 2026 — 7 pSEO-KANDIDAATPAGINA'S ────────
   §1 van docs/strategisch-dossier/15-opdracht-autonome-run.md. Eén
   netbeheerder, twee transportvormen en vier wettelijke verplichtingen zijn
   gepubliceerd via `genereer-kandidaten.mjs`. Eén waarde beweegt:

     gegenereerd_aantal   811 -> 818

   De mediaan blijft 14, de hoogste blijft 72 op
   regios/noord-brabant/land-van-cuijk, en `gegenereerd_laagste` blijft 6 —
   nu op 46 routes in plaats van 44.

   DE ONDERGRENS HEEFT OPNIEUW GEWERKT, en op een manier die een les draagt.
   Gemeten: /transportvormen/gto-liander rendeerde 4 interne INDEX-links. Een
   filter op `interneLinksVoor()` in de selectie loste dat NIET op, want die
   functie geeft routes terug die `verwant()` daarna tegen de vaste navigatie
   ontdubbelt — haar telling is dus hoger dan wat er rendert. De oplossing zit
   in de renderer: een groep "Breder kijken" met per familie twee of drie
   pagina's die het onderwerp in een breder verband zetten. Niet dezelfde voor
   elke familie, want dan was het gedeelde tekst die de overlap verhoogt
   zonder de lezer iets te geven.

   ──── NEGENDE BIJWERKING, 7 december 2026 — 406 TERREINPAGINA'S ────────────
   §3 van docs/strategisch-dossier/12-opdracht-strategische-correctie.md. De
   terreinpagina's van `scripts/seo/genereer-terreinen.mjs` zijn erbij
   gekomen, en zij verschuiven vier waarden:

     gegenereerd_aantal   405 -> 811
     gegenereerd_mediaan   42 ->  14
     gegenereerd_hoogste   68 ->  72   (regios/noord-brabant/land-van-cuijk)
     gegenereerd_laagste_route  kennis/kw-versus-kwh -> het laagste getal staat
                                nu op 44 routes, alle terreinpagina's

   DE MEDIAAN ZAKT VAN 42 NAAR 14, en dat is geen verslechtering van bestaande
   pagina's maar het gevolg van een nieuwe populatie die de helft van het
   totaal uitmaakt. Een gemeentepagina draagt 40 tot 72 interne links omdat zij
   naar twaalf families, de buurgemeenten en haar terreinen wijst; een
   terreinpagina draagt 6 tot ongeveer 20, want zij wijst naar haar gemeente,
   haar provincie, de hub en de oplossingen die bij háár registergegevens
   horen. Dat verschil is inhoudelijk juist: een terreinpagina die naar
   zeventig andere pagina's wijst, zou haar lezer niets aanwijzen.

   DE ONDERGRENS IS NIET VERLAAGD EN HEEFT GEWERKT. `gegenereerd_laagste`
   staat op 6 — exact de ondergrens — en op 44 routes. Dat is geen toeval maar
   een poort: `scripts/seo/kies-terreinen.mjs` publiceert een terrein alleen
   wanneer zijn pagina minstens zes interne INDEX-links draagt. Gemeten vóór
   die voorwaarde: 58 terreinpagina's droegen er 3, omdat hun register geen
   enkele kans draagt en zij het enige gekozen terrein van hun gemeente waren.
   Die 58 zijn niet opgevuld met links die op elke pagina hetzelfde zijn — dat
   zou de overlap verhogen en de lezer niets geven — maar niet gepubliceerd.

   ──── ACHTSTE BIJWERKING, DEZELFDE DAG — TWEE SUBSIDIEPAGINA'S ERBIJ ────────
   `/subsidies/flex-e` en `/subsidies/eia` zijn gepubliceerd, uit
   data/inhoud/subsidie/. Één waarde beweegt:

     gegenereerd_aantal   403 -> 405

   De mediaan blijft 42, de laagste blijft 6 op kennis/kw-versus-kwh en de
   hoogste blijft 68 op regios/noord-brabant/tilburg. Beide nieuwe pagina's
   dragen meer dan de ondergrens van zes interne INDEX-links in <main>; dat is
   te zien aan `gegenereerd_laagste`, die niet beweegt. */
export const INTERNE_LINKS = Object.freeze({
  ondergrens: 6,
  /* HERMETEN OP 8 DECEMBER 2026, en alleen de TELLING is veranderd: 822 -> 828.
     Er zijn zes verplichtingenpagina's bijgekomen — de kandidaten die de
     poorten goedkeurden zodra de zelfvergelijking was gerepareerd (§6 van
     docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md) — en de
     subsidiepagina /subsidies/sde is vervallen omdat haar regeling al op
     /subsidies/sde-plus-plus staat.

     EN DAARNA 828 -> 1.226, LATER OP DIEZELFDE DAG. De terreinselectie ging van
     406 naar 804 pagina's nadat de terreingrens en de pandenlaag per terrein
     eigen tekst gaven; §3 van de elfde opdracht vroeg juist die lagen.

     DE ONDERGRENS BLEEF 6 EN DE LAAGSTE GEMETEN WAARDE OOK: geen enkele
     gegenereerde pagina telt minder dan 6 interne INDEX-links in <main>. De
     mediaan zakte van 14 naar 12 en de hoogste steeg van 72 naar 76 — beide
     gevolgen van de nieuwe terreinpagina's: er zijn er meer (dus meer pagina's
     met het minimum aan zusterlinks) en de gemeentepagina's halen er meer aan
     (dus meer uitgaande links op land-van-cuijk). Geen van beide verschuivingen
     raakt de eis.

     EN TEN SLOTTE 1.226 -> 1.227, DEZELFDE DAG, DOOR ÉÉN KENNISPAGINA. De
     landelijke dakanalyse /kennis/dakvlak-op-bedrijventerreinen is erbij
     gekomen (§7 van de elfde opdracht). Alleen de telling beweegt; laagste 6,
     mediaan 12, hoogste 76 en bestaand_aantal 34 blijven staan.

     DEZE TOETS HEEFT DAARBIJ ECHT WERK GEDAAN, en dat hoort hier te staan. De
     nieuwe pagina droeg bij haar eerste bouw VIJF interne INDEX-links in
     <main>, één onder de ondergrens, en `gegenereerd_laagste` zakte daardoor
     van 6 naar 5. De verleiding is dan om de ondergrens te verlagen; §10 van
     de elfde opdracht verbiedt dat, en terecht. Wat er werkelijk aan de hand
     was: haar `verwant` noemde zes routes, maar drie ervan (/energy-hubs,
     /systeem-zonnepanelen, /systeem-energieopslag) staan al in de vaste
     navigatie en worden door `verwant()` ontdubbeld — zie de achtste
     bijwerking hierboven. Er zijn twee kennisroutes bijgezet die inhoudelijk
     doorlopen waar deze pagina ophoudt: transportvermogen-versus-aansluitwaarde
     (dakvlak zegt niets over de aansluiting) en normen-en-keuringen (de
     draagkracht die in geen open bron staat). Zij draagt er nu zeven, en de
     laagste gemeten waarde staat weer op 6 — op 50 routes.

     1.227 -> 1.562 OP 9 DECEMBER 2026, DOOR DE 335 NIEUWE TERREINPAGINA'S.
     Hermeten met exact de meting van de toets zelf (regel 686-718 van
     publicatiegereed.test.mjs: dezelfde routes.json, dezelfde indexRoutes(),
     dezelfde bestandVan() en tel()) over alle INDEX-routes:

       gegenereerd_aantal   1227 -> 1562
       gegenereerd_hoogste    76 -> 81   (regios/noord-holland/haarlemmermeer)
       gegenereerd_laagste     6 -> 6    (nu op 49 routes in plaats van 50)
       gegenereerd_mediaan    12 -> 12   ongewijzigd
       bestaand_aantal        34 -> 34   ongewijzigd
       bestaand_hoogste        1 -> 1    ongewijzigd

     De som klopt: 1.562 gegenereerd + 34 bestaand = 1.596 INDEX-routes, en
     geen van die 1.596 mist een bestand op schijf. De ondergrens van 6 is
     NIET aangeraakt — de laagste gemeten waarde is nog steeds 6 en dus is er
     niets te verlagen, wat §3 van het definitieve besluit ook verbiedt.

     DE HOOGSTE VERHUISDE VAN LAND VAN CUIJK NAAR HAARLEMMERMEER, en dat is
     geen toeval: een gemeentepagina haalt haar terreinpagina's aan, dus de
     gemeente met de meeste nieuw vrijgegeven terreinen klimt naar boven.

     WAAROM DIT BLOK ÉÉN KEER IS TERUGGEVALLEN. Deze zes getallen stonden op
     8 december al op de nieuwe waarden en kwamen weer op 1227/76 terecht bij
     het terugmergen van main in deze tak — de conflictoplossing nam de
     oude kant. De toets ving dat in Release 1b op met "1562 !== 1227". Dat is
     deze toets die precies doet waarvoor hij bestaat: een hard getal dat
     meeverhuist met de werkelijkheid in plaats van een telling die zichzelf
     bevestigt. */
  /* HERMETEN OP 11 DECEMBER 2026, na de profielsectie en de groep "Wat hier van
     toepassing is". Beide voegen per terrein tekst en links toe, dus bewogen de
     vier gemeten waarden mee:
       gegenereerd_aantal   1562 -> 2157  (545 terreinen erbij, zie
                            lib/terreinprofiel.mjs voor de vier gemeten
                            ontwerpen en waarom de sobere is gekozen)
       gegenereerd_mediaan    12 -> 15    (de nieuwe linkgroep draagt er tot
                            vier bij, elk door een gemeten veld gerechtvaardigd)
       gegenereerd_hoogste    81 -> 87
       laagste_route        alphen-chaam/baarleseweg-noord -> ameland/bedr-terr-nes
                            (de oude route draagt nu meer dan het minimum; de
                            toets eist een route DIE het minimum draagt)

     `gegenereerd_laagste` IS 6 GEBLEVEN EN DAARMEE DE ONDERGRENS OOK. Dat is
     het getal dat telt: de toets eist `ondergrens === gegenereerd_laagste`, dus
     een gezakt minimum zou de drempel meeslepen. Hij is niet gezakt, dus er is
     hier geen drempel aangeraakt — alleen vier metingen bijgewerkt.
     `bestaand_aantal` (34) en `bestaand_hoogste` (1) zijn ongewijzigd. */
  /* HERMETEN OP 13 DECEMBER 2026, na de 21 terreinpagina's die met deze ronde
     op INDEX komen (1.734 live -> 1.755 gekozen). ÉÉN getal beweegt:
       gegenereerd_aantal   2157 -> 2178  (precies die 21 pagina's)

     EN DE ANDERE ZEVEN ZIJN HERMETEN EN BLIJVEN STAAN. Dat is hier de helft van
     de boodschap: 21 nieuwe pagina's hadden het minimum kunnen verlagen of de
     mediaan kunnen verschuiven, en dat doen ze niet.
       gegenereerd_laagste        6  (nog steeds op ameland/bedr-terr-nes)
       gegenereerd_mediaan       15
       gegenereerd_hoogste       87  (nog steeds op noord-holland/haarlemmermeer)
       bestaand_aantal           34
       bestaand_hoogste           1
     DE ONDERGRENS IS DUS OPNIEUW NIET AANGERAAKT. Gemeten met de methode van de
     toets zelf — `node --test scripts/seo/pseo/test/publicatiegereed.test.mjs`
     gaf vóór deze wijziging "actual: 2178, expected: 2157" en verder geen
     enkele andere afwijking. */
  /* HERMETEN OP 14 DECEMBER 2026, na de brondata-ronde van 00:04 (run
     49182547391). De daklaagstap bracht nieuwe dakcijfers binnen en daarmee
     haalden 21 terreinen alsnog de publicatiedrempel. WEER ÉÉN getal:
       gegenereerd_aantal   2178 -> 2199  (opnieuw precies 21 pagina's)

     DE ANDERE ZEVEN ZIJN OPNIEUW HERMETEN EN BLIJVEN OPNIEUW STAAN — laagste 6
     op ameland/bedr-terr-nes, mediaan 15, hoogste 87 op
     noord-holland/haarlemmermeer, bestaand 34 en 1. De ondergrens is dus voor de
     tweede ronde op rij niet aangeraakt.

     WAAROM DIT GETAL HIER MET DE HAND STAAT, en waarom dat deze ronde opviel.
     Een autonome brondata-ronde die pagina's TOEVOEGT kan dit bestand niet
     bijwerken: `INTERNE_LINKS` is `Object.freeze` in de broncode en heeft geen
     enkele schrijver — gemeten met `git grep -w gegenereerd_aantal`, dat alleen
     historische notities, deze constante en lezers vindt. De toets zegt het ook
     met zoveel woorden: hermeten, en de oude én de nieuwe waarde erbij
     schrijven. Dat is een BEWUSTE menselijke controle en geen omissie; zij is
     tegelijk de reden dat zo'n ronde niet zonder mensenhand kan mergen.
     Gemeten vóór deze wijziging: "actual: 2199, expected: 2178", en 31 van de 32
     gevallen in deze bundel groen. */
  gemeten_op: '2026-12-14',
  gegenereerd_laagste: 6,
  gegenereerd_laagste_route: 'bedrijventerreinen/ameland/bedr-terr-nes',
  gegenereerd_mediaan: 15,
  gegenereerd_hoogste: 87,
  gegenereerd_hoogste_route: 'regios/noord-holland/haarlemmermeer',
  gegenereerd_aantal: 2199,
  bestaand_aantal: 34,
  bestaand_hoogste: 1,
  /* Achtentwintig routes, en zij staan er alle achtentwintig uitgeschreven.
     Een `.length`-toets zou meebewegen met elke pagina die erbij komt; deze
     lijst maakt zichtbaar WELKE pagina's hun afspraakknop dragen, en dus ook
     wanneer er één stil uitvalt. */
  bestaand_hoogste_routes: Object.freeze([
    '', 'energy-hubs', 'industrie-logistiek', 'industrie-recreatie',
    'industrie-residentieel', 'industrie-vastgoed', 'industrie-vve', 'microgrids',
    'over-ons', 'project-arnhem-60', 'project-bart-crumstraat', 'project-burchtstraat',
    'project-dormio-medemblik', 'project-formupgrade', 'project-hazenweg-61',
    'project-hedin-alkmaar', 'project-hedin-amsterdam', 'project-ketsheuvel',
    'project-kwakkenbergflat', 'project-nieuw-schoonoord', 'project-piersonstraat',
    'project-purmerend', 'project-ratio-16', 'project-schouwburgring',
    'project-van-beethovenstraat', 'projecten', 'systeem-laadpalen', 'vibe-control',
  ]),
});

let _indexRoutes = null;
let _routeRijen = null;

/* WAAROM HIER EEN TWEEDE LEZER VAN routes.json STAAT, EN WAT HET VERSCHIL IS.
   `besluit.mjs` leest dat bestand ook, in een eigen private `indexRoutes()`.
   Die geeft de routes ZONDER leidende streep terug, want `isVrijgegeven()`
   vergelijkt ze met de sleutels van `vrijgegeven` in publicatiebesluit.json, en
   die staan daar zonder streep. Deze lezer geeft ze MET streep, want hij
   vergelijkt ze met een `href="/…"` uit HTML. Een van de twee omvormen bij elke
   vergelijking zou de val uit valkuil 3 terugbrengen: `/contact` en `contact`
   zijn dan twee sleutels voor één route.

   Hergebruiken kan hier niet: die functie is in besluit.mjs niet geëxporteerd,
   en besluit.mjs IMPORTEERT deze module — een import de andere kant op maakt
   een cirkel. Beide lezen hetzelfde bestand en beide filteren op
   `staat === 'INDEX'`; `test/publicatiegereed.test.mjs` houdt vast dat de twee
   verzamelingen dezelfde routes beschrijven. */

/** De INDEX-routes uit het routeregister, als verzameling van `/route`. */
export function indexRoutes(pad = ROUTESPAD) {
  if (!_indexRoutes) {
    const reg = existsSync(pad) ? JSON.parse(readFileSync(pad, 'utf8')) : { routes: [] };
    _routeRijen = (reg.routes || []).filter((r) => r.staat === 'INDEX');
    _indexRoutes = new Set(_routeRijen.map((r) => `/${r.route}`.replace(/\/+$/, '') || '/'));
  }
  return _indexRoutes;
}

/** De INDEX-rijen zelf, met hun soort en subsoort. */
export function indexRijen(pad = ROUTESPAD) {
  indexRoutes(pad);
  return _routeRijen;
}

/** Alleen voor toetsen die een ander routeregister willen laten lezen. */
export function herlaad() {
  _indexRoutes = null;
  _routeRijen = null;
}

/* ============================================================================
   DE INTERNE LINKS VAN EEN PUBLICATIEGEREDE PAGINA
   ----------------------------------------------------------------------------
   §24 vraagt interne links; §22 verbiedt tekst toevoegen om een aantal te
   halen. Die twee zijn hier verenigd door de links op RELATIE te kiezen en
   nooit op aantal: elke link hieronder is er omdat hij over hetzelfde gebied of
   hetzelfde onderwerp gaat, en als dat er minder dan `INTERNE_LINKS.ondergrens`
   oplevert, dan MELDT de controle dat en wordt er geen link bij verzonnen.

   ELKE LINK WORDT TEGEN HET ROUTEREGISTER GEHOUDEN. Een link naar een route die
   niet als INDEX in data/seo/routes.json staat, is een link naar een pagina die
   niet bestaat of niet geïndexeerd mag worden; die valt weg in plaats van in de
   uitvoer te belanden.
   ========================================================================== */

/* Van een productsleutel van de classificatie naar de oplossingsroute die er
   werkelijk over gaat. Alleen sleutels waarvoor zo'n route bestaat; de rest
   levert geen link op in plaats van een gok.

   TWEE SLEUTELS STONDEN HIER NIET TERWIJL HUN ROUTE WEL BESTAAT, en dat is
   gemeten: `kennis/peak-shaving` en `kennis/energiehandel-en-flexibiliteit`
   staan beide als INDEX in data/seo/routes.json. `peakshaving` en
   `flexibiliteit` zijn productsleutels van de classificatie, dus viel voor die
   twee een bestaande, verwante pagina weg — niet omdat de regel hierboven dat
   zegt, maar omdat de post ontbrak. `test/interne-links-relatie.test.mjs` legt
   de regel nu machinaal vast: bestaat er een INDEX-route onder oplossing,
   kennis of toepassing waarvan de slug de productsleutel bevat, dan MOET die
   sleutel hier een post hebben. Een sleutel zonder zo'n route mag hier wel
   staan (`collectief` → `energy-hubs`, een inhoudelijke keuze) en hoeft het
   niet.

   TWEE VAN DE ZES ONTBREKENDE SLEUTELS HEBBEN NU WEL EEN ROUTE, en dat is de
   reparatie van 5 december 2026. Hier stond dat het routeregister voor
   `carport`, `klimaat`, `warmtepomp` en `noodstroom` geen enkele INDEX-route
   draagt waarvan de slug dat woord bevat. Dat was waar en het hield twee
   pagina's tegen: /verplichtingen/label-c-kantoor noemt via zijn gemeten
   maatregelen `warmtepomp` en `klimaat`, en viel om op controle 7 van §24 met
   5 links waar de ondergrens 6 is. DE INHOUD VOOR BEIDE ONDERWERPEN BESTOND
   AL — `warmtepomp` en `klimaat` zijn productsleutels van de classificatie met
   een eigen signaal, en de propositieregisters onder data/inhoud/ schrijven er
   op tientallen plaatsen over — alleen een eigen onderwerppagina bestond niet.
   Die zijn gebouwd uit dat materiaal: kennis/warmtepomp-en-piekvermogen en
   kennis/klimaatinstallatie-en-koellast.

   EN `carport` HEEFT SINDS 5 DECEMBER 2026 WÉL EEN ROUTE. §13 van de Final
   Activation-opdracht vroeg de drie ontbrekende commerciële ingangen werkelijk
   te maken, en /solar-carports is er een van: een INDEX-route onder paginatype
   `oplossing` waarvan de slug het woord draagt. De regel hierboven dwingt dan
   een post af, en `test/interne-links-relatie.test.mjs` heeft dat ook gedaan —
   die toets werd rood op precies deze sleutel.

   DE ÉÉN DIE ER NOG NIET STAAT, STAAT ER MET DEZELFDE GEMETEN REDEN NIET:
   voor `noodstroom` draagt het routeregister geen enkele INDEX-route waarvan de
   slug dat woord bevat. Die levert dus geen link op, en dat is de regel
   hierboven en geen vergissing.

   WAAROM `klimaat` NAAR HET KENNISARTIKEL BLIJFT WIJZEN en niet naar de nieuwe
   ingang /klimaat-en-koeling: de pagina's die deze tabel gebruiken zijn
   verplichtingen- en subsidiepagina's, en die vragen de UITLEG van een
   maatregel en niet de commerciële ingang ervan. Beide routes bestaan en beide
   staan op INDEX; de keuze is inhoudelijk en niet technisch. */
export const OPLOSSINGSROUTE_PER_PRODUCT = Object.freeze({
  zon: 'systeem-zonnepanelen',
  batterij: 'systeem-energieopslag',
  laden: 'systeem-laadpalen',
  ems: 'vibe-control',
  aansluiting: 'netcongestie',
  collectief: 'energy-hubs',
  carport: 'solar-carports',
  peakshaving: 'kennis/peak-shaving',
  flexibiliteit: 'kennis/energiehandel-en-flexibiliteit',
  warmtepomp: 'kennis/warmtepomp-en-piekvermogen',
  klimaat: 'kennis/klimaatinstallatie-en-koellast',
});

/* Woorden die in een routeslug niets onderscheiden en een valse verwantschap
   zouden opleveren. `energie` treft bijna elke kennisroute. */
const LEGE_WOORDEN = new Set([
  'de', 'het', 'een', 'en', 'in', 'van', 'voor', 'met', 'op', 'bij', 'uw', 'u',
  'energie', 'zakelijke', 'vibe', 'nederland', 'versus', 'uitgelegd',
]);

const woorden = (s) => String(s || '')
  .toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .split(/[^a-z0-9]+/)
  .filter((w) => w.length >= 4 && !LEGE_WOORDEN.has(w));

/* HOE LANG EEN GEDEELDE STAM MOET ZIJN OM EEN VERBAND TE HETEN.
   Zeven letters, en dat getal is op de routeslugs van deze site nagerekend in
   `test/publicatiegereed.test.mjs`: bij zeven zijn de kortste stammen die
   treffen 'laadpun', 'netcong' en 'transpo' en die staan alle drie voor een
   echt onderwerp; bij zes treft 'ingen' uit 'oplossingen' en 'aansluitingen'
   elkaar nog niet, maar begint 'opslag' ook 'dakopslag' te vinden. Een stam is
   bovendien alleen geldig binnen een woord dat zelf minstens vier letters heeft
   en niet in LEGE_WOORDEN staat. */
export const STAMLENGTE = 7;

/**
 * De langste gedeelde letterreeks van twee woorden, of null wanneer die korter
 * is dan STAMLENGTE.
 *
 * Twee woorden van hoogstens enkele tientallen letters, dus de eenvoudige
 * dubbele lus is hier geen kostenpost en wel leesbaar.
 */
export function gedeeldeStam(a, b, lengte = STAMLENGTE) {
  const x = String(a);
  const y = String(b);
  if (x.length < lengte || y.length < lengte) return null;
  let beste = null;
  for (let i = 0; i + lengte <= x.length; i += 1) {
    for (let j = x.length; j - i >= lengte; j -= 1) {
      const stuk = x.slice(i, j);
      if (stuk.length <= (beste?.length || 0)) break;
      if (y.includes(stuk)) { beste = stuk; break; }
    }
  }
  return beste;
}

/**
 * De interne links van een publicatiegerede pagina, met per link de reden.
 *
 * @returns {{route: string, url: string, tekst: string, waarom: string}[]}
 */
export function interneLinksVoor(kandidaat, { pad = ROUTESPAD } = {}) {
  const index = indexRoutes(pad);
  const rijen = indexRijen(pad);
  const uit = [];
  const gezien = new Set([`/${kandidaat.route}`.replace(/\/+$/, '')]);

  const zet = (route, tekst, waarom) => {
    const sleutel = `/${String(route).replace(/^\/+|\/+$/g, '')}` || '/';
    if (gezien.has(sleutel)) return;
    if (!index.has(sleutel)) return;
    gezien.add(sleutel);
    uit.push({ route: sleutel.replace(/^\//, ''), url: sleutel, tekst, waarom });
  };

  /* 1 · het gebied waarin deze pagina ligt, van klein naar groot. */
  const geo = kandidaat.geografie || {};
  if (kandidaat.gemeentecode) {
    const rij = rijen.find((r) => r.subsoort === 'gemeente' && r.gemeentecode === kandidaat.gemeentecode);
    if (rij) zet(rij.route, `De gemeentepagina van ${kandidaat.gemeentenaam || geo.naam}`, 'dezelfde gemeente');
  }
  if (kandidaat.provincie_slug) {
    zet(`regios/${kandidaat.provincie_slug}`, `Alle gemeenten in ${kandidaat.provincie || kandidaat.provincie_slug}`, 'de provincie van dit gebied');
  }
  if (geo.niveau === 'gemeente' || geo.niveau === 'provincie' || geo.niveau === 'plaats') {
    zet('regios', 'Alle regio\'s', 'de regiowortel');
  }

  /* 1b · DE ROUTE WAARONDER DEZE PAGINA HANGT, als die zelf een INDEX-route is.
          Een structurele verwantschap die het routeregister zelf vastlegt en
          die geen enkele andere regel hier vindt: regel 1 kijkt naar het
          GEBIED, regel 3 naar WOORDEN en regel 4 naar een vaste hub per soort.
          Gemeten gevolg van het ontbreken: /subsidies/flex-e vond geen link
          naar /subsidies, terwijl dat de hub is waar hij letterlijk onder
          hangt en die als INDEX in het register staat.

          DE REGEL IS ALGEMEEN EN NIET OP ÉÉN FAMILIE GESNEDEN, en hij levert
          daarom ook niets op waar hij niets hoort op te leveren: van de
          voorgenomen wortels `verplichtingen/`, `netbeheerders/`,
          `transportvormen/`, `bedrijventerreinen/`, `initiatieven/`,
          `plaatsen/` en `vastgoedtypen/` staat er geen enkele als INDEX in
          data/seo/routes.json, dus valt de link daar weg in plaats van naar een
          pagina te wijzen die niet bestaat.

          DE DIRECTE OUDER EN NIET ELKE VOOROUDER. Eén niveau omhoog, want
          `zet()` laat alleen een route door die zelf INDEX is en een hele keten
          omhoog lopen zou van `regios/gelderland/arnhem` zowel
          `regios/gelderland` als `regios` opleveren — twee links voor één
          verband, waarvan regel 1 de eerste al zet. */
  const ouder = String(kandidaat.route || '').split('/').slice(0, -1).join('/');
  if (ouder) zet(ouder, `De pagina ${ouder}, waaronder deze route hangt`, 'de route waaronder deze pagina hangt');

  /* 2 · de oplossing die bij elk product van deze pagina hoort.

        DE LINKTEKST VOLGT DE SOORT VAN DE ROUTE EN NIET ÉÉN VASTE ZIN. Zij
        stond op "Wat Vibe Energy met <product> doet", en dat is onwaar zodra de
        post naar een KENNISpagina wijst: /kennis/peak-shaving legt uit wat
        piekafvlakking is en niet wat Vibe ermee doet. De soort staat in het
        routeregister; die lezen is goedkoper dan hem naast de tabel nog eens
        opschrijven. */
  for (const p of kandidaat.product || []) {
    const r = OPLOSSINGSROUTE_PER_PRODUCT[p];
    if (!r) continue;
    const soort = rijen.find((x) => x.route === r)?.subsoort || null;
    zet(
      r,
      soort === 'kennis' ? `Hoe ${p} werkt` : `Wat Vibe Energy met ${p} doet`,
      `het product '${p}' van deze pagina`
    );
  }

  /* 3 · kennis- en toepassingspagina's die een onderscheidend woord met deze
         pagina delen. De woorden komen uit de intentie, de kop en de
         entiteitsleutel van de kandidaat, niet uit zijn hele tekst: een hele
         tekst deelt met alles iets.

         TWEE TREFFERS ZIJN GELDIG EN DE TWEEDE IS DE BELANGRIJKSTE. Een gelijk
         woord, en een GEDEELDE STAM van minstens `STAMLENGTE` letters. Een
         regel op bevatten alleen is niet genoeg en dat is gemeten:
         'congestieverzachter' en 'netcongestie' delen 'congestie', maar geen
         van beide zit in het andere, dus vond een pagina over die vorm geen
         verband met /kennis/netcongestie-uitgelegd en bleef zij op 3 links
         staan. De conclusie zou zijn geweest dat er geen verwante pagina's
         bestaan terwijl er twee zijn. */
  const eigen = new Set([
    ...woorden(kandidaat.intentie_primair),
    ...woorden(kandidaat.h1),
    ...woorden(kandidaat.entiteitsleutel),
  ]);
  /* DE STAM ZELF MAG GEEN LEEG WOORD ZIJN, en zonder die regel was de stamregel
     erger dan geen stamregel. Gemeten op /verplichtingen/label-c-kantoor:
     'energielabel' deelt met 'energieadvies', 'energiehandel',
     'energieprestatie' en 'energieopslag' de stam 'energie', en de pagina kreeg
     vier links naar onderwerpen waar zij niets mee te maken heeft. 'energie'
     staat in LEGE_WOORDEN juist omdat het op deze site niets onderscheidt; die
     lijst hoort dus ook voor de stam te gelden en niet alleen voor het hele
     woord. */
  const deelt = (a, b) => {
    if (a === b) return true;
    const stam = gedeeldeStam(a, b);
    return stam !== null && !LEGE_WOORDEN.has(stam);
  };
  const verwant = [];
  for (const r of rijen) {
    if (r.subsoort !== 'kennis' && r.subsoort !== 'toepassing' && r.subsoort !== 'oplossing') continue;
    const gedeeld = [];
    for (const w of woorden(r.route)) {
      for (const e of eigen) {
        if (deelt(w, e)) { gedeeld.push(w); break; }
      }
    }
    if (gedeeld.length) verwant.push({ route: r.route, gedeeld: [...new Set(gedeeld)] });
  }
  verwant.sort((a, b) => b.gedeeld.length - a.gedeeld.length || a.route.localeCompare(b.route));
  for (const v of verwant) {
    zet(v.route, `Over ${v.gedeeld.join(' en ')}`, `deelt het woord ${v.gedeeld.join(', ')} met deze pagina`);
  }

  /* 4 · de hub van de soort waarover deze pagina gaat. */
  if (kandidaat.subjectmodule === 'wetgeving') zet('subsidies', 'Subsidies en regelingen', 'deze pagina gaat over een verplichting met een regeling erachter');
  if (kandidaat.familie === 'bedrijventerrein') zet('sectoren/bedrijventerreinen', 'Bedrijventerreinen', 'dezelfde soort gebied');
  zet('kennis', 'De kennisbank', 'de hub waaronder de achtergrond van dit onderwerp staat');
  zet('toepassingen', 'De toepassingen', 'de hub met de situaties waarin dit speelt');

  return uit;
}

const mainVan = (html) => (String(html).match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) || [, ''])[1];

/**
 * De vijf artefactcontroles over één gerenderd bestand.
 *
 * @param {string} html
 * @param {object} p
 * @param {object} p.kandidaat
 * @param {boolean} p.publicatiegereed  of dit bestand publicatiegereed HOORT te
 *        zijn. Bij `false` is de pilotvorm de juiste vorm en meldt elke controle
 *        dat met zijn reden — een pilotbestand dat een canonical draagt, is niet
 *        van een publiceerbare pagina te onderscheiden en dat is precies het
 *        verschil dat bewaakt moet worden (zie de kop van pagina.mjs).
 * @param {Set<string>} [p.routes]  de INDEX-routes; standaard uit routes.json
 */
export function controleerArtefact(html, { kandidaat, publicatiegereed = false, routes = null } = {}) {
  const s = String(html);
  const main = mainVan(s);
  const index = routes || indexRoutes();
  const uit = {};

  /* -- 8 · canonical ------------------------------------------------------- */
  const canonical = (s.match(/<link rel="canonical" href="([^"]+)"/i) || [, null])[1];
  const verwacht = routeUrl(kandidaat.route);
  if (!publicatiegereed) {
    uit.canonicals = {
      ok: canonical === null,
      waarom: canonical === null
        ? 'geen canonical, en dat hoort zo op een pilotbestand: er is geen publieke URL om naar te verwijzen'
        : `een pilotbestand draagt een canonical naar ${canonical}, en verwijst dus naar een URL die niet bestaat`,
      meting: { canonical, publicatiegereed },
    };
  } else {
    uit.canonicals = {
      ok: canonical === verwacht,
      waarom: canonical === verwacht
        ? `canonical ${canonical}, gelijk aan de voorgenomen route`
        : `canonical is ${canonical === null ? 'afwezig' : canonical} en niet ${verwacht}`,
      meting: { canonical, verwacht, host: HOST },
    };
  }

  /* -- 9 · structured data ------------------------------------------------- */
  const blokken = [...s.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)]
    .map((m) => m[1]);
  const typen = [];
  const stuk = [];
  for (const b of blokken) {
    try {
      const j = JSON.parse(b);
      for (const knoop of (j['@graph'] || [j])) {
        if (knoop && knoop['@type']) typen.push(knoop['@type']);
      }
    } catch (e) {
      stuk.push(e.message);
    }
  }
  if (!publicatiegereed) {
    uit.structured_data = {
      ok: blokken.length === 0,
      waarom: blokken.length === 0
        ? 'geen JSON-LD, en dat hoort zo op een pilotbestand'
        : `een pilotbestand draagt ${blokken.length} JSON-LD-blok(ken) met een @id op een host waar het bestand niet staat`,
      meting: { blokken: blokken.length, typen },
    };
  } else {
    uit.structured_data = {
      ok: blokken.length > 0 && stuk.length === 0 && typen.includes('WebPage'),
      waarom: !blokken.length
        ? 'geen enkel <script type="application/ld+json">'
        : stuk.length
          ? `${stuk.length} JSON-LD-blok(ken) zijn geen geldige JSON: ${stuk[0]}`
          : typen.includes('WebPage')
            ? `${blokken.length} blok(ken) met de typen ${[...new Set(typen)].join(', ')}`
            : `de graaf draagt ${[...new Set(typen)].join(', ') || 'geen enkel @type'} en geen WebPage`,
      meting: { blokken: blokken.length, typen: [...new Set(typen)], onleesbaar: stuk },
    };
  }

  /* -- 7 · interne links --------------------------------------------------- */
  const hrefs = [...main.matchAll(/<a\b[^>]*href="([^"]+)"/gi)].map((m) => m[1]);
  const intern = new Set(hrefs
    .filter((h) => h.startsWith('/'))
    .map((h) => h.split('#')[0].split('?')[0].replace(/\/+$/, '') || '/')
    .filter((h) => index.has(h)));
  uit.interne_links = {
    ok: intern.size >= INTERNE_LINKS.ondergrens,
    waarom: intern.size >= INTERNE_LINKS.ondergrens
      ? `${intern.size} unieke interne links in <main> die zelf een INDEX-route zijn (ondergrens ${INTERNE_LINKS.ondergrens})`
      : `${intern.size} unieke interne links in <main>; de ondergrens is ${INTERNE_LINKS.ondergrens}, `
        + `de laagste waarde van de ${INTERNE_LINKS.gegenereerd_aantal} gegenereerde pagina's `
        + `(${INTERNE_LINKS.gegenereerd_laagste_route})`,
    meting: { intern: intern.size, ondergrens: INTERNE_LINKS.ondergrens, voorbeelden: [...intern].slice(0, 5) },
  };

  /* -- 11 · mobiele werking ------------------------------------------------ */
  /* DE REGELS WORDEN HIER NIET MEER DOORLOPEN maar aan poort 14 zelf gevraagd.
     Dezelfde lus stond hier en daar; nu is er één. */
  const mobielFouten = mobieleBevindingen(s);
  uit.mobiele_werking = {
    ok: mobielFouten.length === 0,
    waarom: mobielFouten.length
      ? mobielFouten.join('; ')
      : `alle ${MOBIELE_REGELS.length} regels van audit.mjs poort 14 gehaald`,
    meting: { fouten: mobielFouten, regels: MOBIELE_REGELS.map((r) => r.sleutel) },
  };

  /* -- 12 · indexeerbaarheid ----------------------------------------------- */
  const robots = (s.match(/<meta name="robots" content="([^"]+)"/i) || [, null])[1];
  const noindex = robots !== null && /noindex/i.test(robots);
  if (!publicatiegereed) {
    uit.indexeerbaarheid = {
      ok: noindex === true,
      waarom: noindex
        ? `robots ${robots}, en dat hoort zo: dit bestand staat niet op de site`
        : `een pilotbestand zonder noindex (robots: ${robots === null ? 'afwezig' : robots})`,
      meting: { robots, noindex },
    };
  } else {
    uit.indexeerbaarheid = {
      ok: robots !== null && !noindex,
      waarom: robots === null
        ? 'geen robots-meta; een publicatiegereed bestand zegt expliciet dat het geïndexeerd mag worden'
        : noindex
          ? `robots ${robots} houdt deze pagina uit de index`
          : `robots ${robots}`,
      meting: { robots, noindex },
    };
  }

  return uit;
}

/* ============================================================================
   DE TWAALF VOOR ÉÉN KANDIDAAT, EN VOOR EEN HELE BATCH
   ========================================================================== */

/**
 * Alle twaalf controles van §24 voor één kandidaat.
 *
 * De zeven kandidaatcontroles komen uit het besluit dat `besluit.mjs` al heeft
 * genomen; zij worden hier NIET opnieuw gedraaid. Dat is geen efficiëntie maar
 * een eis: twee plekken die dezelfde controle meten, lopen uiteen.
 */
export function controleerKandidaat(kandidaat, besluit, html, opties = {}) {
  const poortVan = (naam) => besluit.poorten.find((p) => p.poort === naam) || null;
  const uitPoort = (naam) => {
    const p = poortVan(naam);
    return p
      ? { ok: p.ok, waarom: p.waarom, meting: p.meting }
      : { ok: false, waarom: `poort ${naam} is niet gedraaid, en niet gedraaid is geen ja`, meting: null };
  };

  const artefact = html === null || html === undefined
    ? null
    : controleerArtefact(html, { kandidaat, ...opties });

  const uit = {};
  for (const c of CONTROLES_24) {
    if (c.laag === 'ARTEFACT') {
      uit[c.sleutel] = artefact
        ? artefact[c.sleutel]
        : {
          ok: false,
          waarom: 'er is geen gerenderd bestand, en zonder bestand is deze controle niet te meten',
          meting: null,
        };
      continue;
    }
    switch (c.sleutel) {
      case 'unieke_informatiewaarde': uit[c.sleutel] = uitPoort('P2_EIGEN_INHOUD'); break;
      case 'zoekintentie': uit[c.sleutel] = uitPoort('P1_VRAAGBEWIJS'); break;
      case 'datakwaliteit': uit[c.sleutel] = uitPoort('P4_RAPPORTAGEDEKKING'); break;
      case 'bronrechten': uit[c.sleutel] = uitPoort('P7_BRONRECHTEN'); break;
      case 'actualiteit': uit[c.sleutel] = uitPoort('P8_ACTUALITEIT'); break;
      case 'conversie': uit[c.sleutel] = uitPoort('P5_CONVERSIEWEG'); break;
      case 'semantische_uniciteit': {
        const a = uitPoort('P6_UNICITEIT');
        const b = uitPoort('P3_KANNIBALISATIE');
        uit[c.sleutel] = {
          ok: a.ok && b.ok,
          waarom: a.ok && b.ok ? `${a.waarom} · ${b.waarom}` : [a.ok ? null : a.waarom, b.ok ? null : b.waarom].filter(Boolean).join(' · '),
          meting: { uniciteit: a.meting, kannibalisatie: b.meting },
        };
        break;
      }
      default:
        throw new Error(`controle '${c.sleutel}' heeft geen meetplek in controleerKandidaat()`);
    }
  }

  const gehaald = CONTROLES_24.filter((c) => uit[c.sleutel].ok).length;
  return {
    controles: uit,
    gehaald,
    van: CONTROLES_24.length,
    publicatiegereed: gehaald === CONTROLES_24.length,
  };
}

/**
 * De §24-controlelijst over een hele batch.
 *
 * @param {Array<{kandidaat: object, besluit: object, html: string|null}>} rijen
 */
export function controleerBatch(rijen, opties = {}) {
  const perControle = {};
  for (const c of CONTROLES_24) perControle[c.sleutel] = { ok: 0, niet_ok: 0 };
  const perKandidaat = [];

  for (const r of rijen) {
    const u = controleerKandidaat(r.kandidaat, r.besluit, r.html ?? null, opties);
    for (const c of CONTROLES_24) {
      perControle[c.sleutel][u.controles[c.sleutel].ok ? 'ok' : 'niet_ok'] += 1;
    }
    perKandidaat.push({ url: r.kandidaat.url, familie: r.kandidaat.familie, ...u });
  }

  return {
    kandidaten: rijen.length,
    controles: CONTROLES_24.length,
    publicatiegereed: perKandidaat.filter((k) => k.publicatiegereed).length,
    per_controle: perControle,
    per_kandidaat: perKandidaat,
  };
}

/** Wat `rechtenVan()` van één sleutel zegt — voor de pagina en de uitvoer. */
export { rechtenVan };
