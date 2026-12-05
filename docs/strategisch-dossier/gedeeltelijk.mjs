/* ============================================================================
   §5 — WAAROM ELK GEDEELTELIJK REQUIREMENT GEDEELTELIJK IS
   ----------------------------------------------------------------------------
   §5 van de Mandatory Completion Order vraagt de gedeeltelijke requirements af
   te maken, en onderscheid te maken tussen zes redenen waarom er iets ontbreekt:

     ontbrekende implementatie · ontbrekende integratie · ontbrekende acceptatie
     ontbrekende testdekking · ontbrekende externe toegang · ontbrekende
     juridische toestemming

   Dat onderscheid is de hele opdracht van deze module. Zonder hem leest
   "21 gedeeltelijk" als één hoop werk, terwijl de helft wacht op iets wat hier
   niet te maken is — een sleutel, een dataset, een besluit — en de andere helft
   een avond werk is.

   ──────────────────── TWEE DINGEN DIE DEZE MODULE NIET DOET ──────────────────
   1. ZIJ VERHOOGT GEEN ENKELE STATUS. §5 verbiedt een gunstiger status zonder
      aantoonbaar bewijs, en een classificatie is geen bewijs. Een requirement
      gaat omhoog door de reparatie en de meting die erbij hoort — zoals NET-01
      op 4 december, met een eigen toets erbij — en niet doordat hier een reden
      naast komt te staan.

   2. ZIJ VERZINT GEEN GROND. Per requirement staat `gemeten_in_deze_sessie`:
      `true` als ik de grond op 4 december 2026 zelf heb nagemeten, `false` als
      hij uit het bewijsveld van het register komt. Dat onderscheid staat er
      omdat NET-01 liet zien dat een bewijsveld kan verouderen: het zei
      "Opvolging en SEO nog niet" terwijl beide al gekoppeld waren. Een
      classificatie die op zo'n veld rust, erft die veroudering — en dan hoort
      de lezer te weten dat dat de bron is.

   Draaien: node docs/strategisch-dossier/gedeeltelijk.mjs [--json]
   ========================================================================== */

import { fileURLToPath } from 'node:url';

/** De zes redenen van §5, elk met wie hem kan wegnemen. */
export const REDENEN = {
  IMPLEMENTATIE: {
    sleutel: 'IMPLEMENTATIE',
    wat: 'de code bestaat nog niet',
    door: 'zelf uitvoerbaar',
    zelf: true,
  },
  INTEGRATIE: {
    sleutel: 'INTEGRATIE',
    wat: 'de code bestaat en is nog niet op zijn afnemer aangesloten',
    door: 'zelf uitvoerbaar',
    zelf: true,
  },
  ACCEPTATIE: {
    sleutel: 'ACCEPTATIE',
    wat: 'de code werkt en is nog niet aantoonbaar geaccepteerd',
    door: 'zelf uitvoerbaar',
    zelf: true,
  },
  TESTDEKKING: {
    sleutel: 'TESTDEKKING',
    wat: 'de code werkt en niets meet het',
    door: 'zelf uitvoerbaar',
    zelf: true,
  },
  EXTERNE_TOEGANG: {
    sleutel: 'EXTERNE_TOEGANG',
    wat: 'er is een sleutel, dataset of dienst nodig die hier niet is',
    door: 'directie of houder van de bron',
    zelf: false,
  },
  JURIDISCHE_TOESTEMMING: {
    sleutel: 'JURIDISCHE_TOESTEMMING',
    wat: 'het gebruiksrecht of de grondslag ontbreekt',
    door: 'directie',
    zelf: false,
  },
  ONTWERPBESLUIT: {
    /* DE ZEVENDE, en zij staat er omdat de zes van §5 haar niet dekken. CAP-01
       wacht op een KEUZE: of de gebruiksrechten per toepassing gescheiden
       moeten worden. Dat is geen ontbrekende implementatie — de implementatie
       hangt ervan af — en ook geen externe toegang. Hem onder een van de zes
       schuiven zou de lezer laten denken dat er code te schrijven is. */
    sleutel: 'ONTWERPBESLUIT',
    wat: 'er is een keuze te maken waarvan de implementatie afhangt',
    door: 'directie',
    zelf: false,
  },
};

/**
 * De classificatie per gedeeltelijk requirement.
 *
 * `grond` is wat er feitelijk ontbreekt, in de scherpste vorm die ik heb.
 * `gemeten_in_deze_sessie` zegt of ik dat op 4 december 2026 zelf heb nagemeten.
 */
export const CLASSIFICATIE = {
  'DATA-02': {
    reden: null,
    grond: 'VERVALLEN op 5 december 2026: dit requirement staat sinds die dag op '
      + 'LOKAAL_OPERATIONEEL. Alle TIEN entiteitssoorten van §14 staan in SOORTEN met een in die '
      + 'sessie gemeten officiële identificatie, en de profielmap draagt 358 profielen over drie '
      + 'soorten (342 gemeenten, 12 provincies, 4 netgebieden) in plaats van 342 over één. De '
      + 'zeven soorten zonder profiel dragen elk een gemeten reden in NIET_SAMENSTELBAAR, en die '
      + 'redenen zijn verschillend: KLEINER_DAN_HET_LID, GEEN_GEBIED, BRON_ONBEREIKBAAR en '
      + 'ANDERE_BRON. De oude grond noemde "de negen andere soorten"; dat was zelf onjuist, want '
      + 'het bewijsveld telde `land` mee en liet `vastgoedobject` weg.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'scripts/rapport/gebieden/test/tien-soorten.test.mjs 23/23 en '
      + 'scripts/rapport/gebiedsprofielen/test/samenstelling.test.mjs 18/18; '
      + 'node scripts/rapport/gebiedsprofielen/cli.mjs --dekking14 geeft 3 van de 10 soorten met '
      + 'een profiel en per soort zonder profiel de reden',
  },
  'DATA-03': {
    reden: 'EXTERNE_TOEGANG',
    grond: '10 van de 14 kenmerken zijn te vullen uit de WFS; de 4 andere vragen de TERREINGRENS, '
      + 'en die levert IBIS via dit endpoint niet. Het acceptatiecriterium zegt dat de '
      + 'functionaliteit niet op één ontbrekende dataset mag blokkeren, en dat doet zij niet: het '
      + 'register draagt 3.646 terreinen in 338 gemeenten en 74 van de 74 toetsen zijn groen.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'data/bewijs/bedrijventerreinen.json gelezen op 4 december: features_in_bron 3744, '
      + 'per_gemeente 3646 over 338 gemeenten, en de geboekte omvang komt overeen met het bestand '
      + '(scripts/rapport/gebiedsprofielen/test/bronmeting.test.mjs 23/23)',
  },
  'DATA-04': {
    reden: 'EXTERNE_TOEGANG',
    grond: 'het energielabel wacht op een EP-Online-sleutel (RECHTEN.ep_online draagt '
      + '`klantrapport: false` en er is geen sleutel in de omgeving), en de LANDELIJKE '
      + 'congestievoorraad is niet op te halen: alle vier de kanalen van '
      + 'data.partnersinenergie.nl gaven op 5 december 2026 HTTP 401. DE KOPPELING ZELF IS WEL '
      + 'GEBOUWD en is op 5 december gemeten met een voorraad uit de meegecommitte brondatarijen: '
      + 'zonder voorraad staan §16-10 en §16-11 op NIET GELEZEN (342), met voorraad op 17/342 en '
      + '16/342, en de §16-dekking gaat van 6 naar 8 gevulde groepen van de 14. Wat daarnaast '
      + 'openstaat en NIET extern is: de groepen 2, 4, 5, 6 (BUDGETKEUZE, ONTBREKENDE_LEZER) en '
      + '12 (ONTBREKENDE_BRON), elk met hun reden in BEKENDE_GATEN.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'node scripts/rapport/gebiedsprofielen/cli.mjs --congestie en --scope16 '
      + '--werkmap <pad>, en scripts/rapport/gebiedsprofielen/test/congestie-koppeling.test.mjs '
      + '13/13; de 401 gemeten met haalBestand() op de vier kleine kanalen',
  },
  'CAP-01': {
    reden: 'ONTWERPBESLUIT',
    grond: 'of de gebruiksrechten per toepassing gescheiden moeten worden, is een keuze die niet is '
      + 'gemaakt. De implementatie hangt ervan af, dus is dit geen ontbrekende code.',
    gemeten_in_deze_sessie: false,
  },
  'NET-01': {
    reden: null,
    grond: 'VERVALLEN op 4 december 2026: dit requirement staat sinds die dag op '
      + 'LOKAAL_OPERATIONEEL. De vijf acceptatievelden staan op 39 van 39 en alle drie de afnemers '
      + 'lezen de laag werkelijk, gemeten op de code na zonderCommentaar().',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'scripts/rapport/test/net01-drie-afnemers.test.mjs, 14/14',
  },
  'INIT-01': {
    reden: 'INTEGRATIE',
    grond: 'de koppeling aan geografische entiteiten gaat via gemeentenaam en niet via de '
      + 'entiteitenlaag; de laag bestaat, de aansluiting niet',
    gemeten_in_deze_sessie: false,
  },
  'SUB-01': {
    reden: 'IMPLEMENTATIE',
    grond: 'zes van de zeven regelingen van §20 (Flex-e, EIA, SDE++, DUMAVA, SVVE, lokaal) hebben '
      + 'geen eigen register. De actualiteitscontrole bestaat wél en werkt: de audit meldt per '
      + 'verlopen uitspraak de erkenning met hersteltermijn.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'poort 20 van scripts/seo/audit.mjs gedraaid op 4 december: zes uitspraken, vijf '
      + 'verlopen met een erkenning die een herstel_voor-datum draagt, één nog geldig. De audit '
      + 'schrijft NIETS — nul writeFileSync — dus is die erkenning vastgelegde data en geen '
      + 'zelfdemping.',
  },
  'SEO-03': {
    reden: null,
    grond: 'VERVALLEN op 5 december 2026: dit requirement staat sinds die dag op '
      + 'LOKAAL_OPERATIONEEL. De generator leest de gebiedsprofielen nu werkelijk — gemeten met '
      + 'zonderCommentaar() en zonderTekenreeksen() over de CODE, waar het woord vóór die dag in '
      + 'geen van de vier generatorbestanden voorkwam — en 349 pagina\'s dragen een '
      + 'pandvoorraadsectie met hun eigen pandtelling, bouwjaarverdeling over zes klassen en '
      + 'opgesteld zonvermogen, elk met bron en ISO-peildatum. De duplicaatpoort ging daarbij '
      + 'van hoogste jaccard 0,5714 naar 0,5673 bij een drempel van 0,60: de overlap DAALDE.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'node scripts/seo/bouw.mjs --offline (KETEN VOLLEDIG GEDRAAID, EINDOORDEEL POORT '
      + '= PASS over 20 poorten), node scripts/seo/gemeentepoort.mjs (337 PUBLICATIEKLAAR, 13/13 '
      + 'aspecten goed) en scripts/seo/test/gebiedsprofiel-op-de-pagina.test.mjs 15/15',
  },
  'SEO-04': {
    reden: 'ACCEPTATIE',
    grond: 'DE HERBEOORDELING IS OP 5 DECEMBER 2026 GEDRAAID op 358 profielen over drie soorten: '
      + '1.465 kandidaten, 8 door alle acht poorten, 0 gepubliceerd. Het totaal groeide NIET; wat '
      + 'verschoof zijn twaalf kandidaten — de provincies — van eerste weigering P2_EIGEN_INHOUD '
      + 'naar P3_KANNIBALISATIE. Zij halen nu zeven van de acht poorten en vallen om op "de url '
      + '/regios/drenthe is al een bestaande pagina". Wat OPENSTAAT is dus niet de herbeoordeling '
      + 'maar de 30-50 van §24: onder de lezing "dertig KANDIDATEN beoordeeld" gehaald (1.465), '
      + 'onder "dertig PAGINA\'S door alle poorten" niet (8). De weg daarheen loopt via de '
      + 'dertien registerrijen met advies BOUWEN of PROEF die nog geen familie in deze engine '
      + 'hebben — niet via de geografische families en niet via de steekproefgrens, beide '
      + 'gemeten: --volledig levert nul extra.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'node scripts/seo/pseo/pilot.mjs --map <buiten de werkboom> --volledig, en '
      + 'scripts/seo/pseo/test/herbeoordeling-profielen.test.mjs 14/14',
  },
  'GEO-01': {
    reden: null,
    grond: 'VERVALLEN op 4 december 2026: dit requirement staat sinds die dag op '
      + 'LOKAAL_OPERATIONEEL. De grond hier zei "een monitoringsplan bestaat niet", en dat was de '
      + 'stand van 3 december VOORDAT scripts/geo/monitoringsplan.mjs in dezelfde ronde is '
      + 'gebouwd. Het plan geeft CONTROLE = PASS met een afdruk, en de rubriek `niet_concluderen` '
      + 'dekt het tweede acceptatiecriterium af.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'scripts/geo/monitoringsplan.mjs gedraaid op 4 december (PASS, afdruk '
      + '2293eba283691518, 12 vragen over 7 omgevingen) en de 117 toetsen in scripts/geo/test/ '
      + 'zijn groen',
  },
  'RPT-01': {
    reden: 'IMPLEMENTATIE',
    grond: 'de aanbevolen vervolgstap en de ontbrekende gegevens staan niet expliciet in de '
      + 'managementsamenvatting',
    gemeten_in_deze_sessie: false,
  },
  'RPT-02': {
    reden: 'IMPLEMENTATIE',
    grond: 'de gemeten rapportagelengtes liggen boven de gestelde bandbreedte',
    gemeten_in_deze_sessie: false,
  },
  'RPT-04': {
    reden: 'IMPLEMENTATIE',
    grond: 'vier van de vijftien gevraagde voorbeeldtypen ontbreken en de niveauovergangen bestaan '
      + 'nog niet',
    gemeten_in_deze_sessie: false,
  },
  'AUT-02': {
    reden: 'ACCEPTATIE',
    grond: 'de keten is gemeten over tien schakels en de ketenproef meldt 9 PASS, 1 NAAD, 0 GAT. '
      + 'Wat §5 nog vraagt is de meting met ECHTE toegestane bronactualisaties naast de '
      + 'synthetische; die laatste is er, de eerste is één cyclus bij PDOK en nog niet over de hele '
      + 'keten doorgezet. De 14 bronnen zonder afnemer zijn MET REDEN niet aangesloten en zijn dus '
      + 'geen gat.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'scripts/sync/graaf.mjs gelezen op 4 december; de §63-mutatieronde meldt de '
      + 'klasse Dependency Graph als NIET GEDEKT met de grond dat een bundel die de hele keten '
      + 'draait nog niet bestaat',
  },
  'SEC-03': {
    reden: 'IMPLEMENTATIE',
    grond: 'één van de veertien punten is niet gerepareerd en staat als open bevinding in '
      + 'reviewbevindingen.md',
    gemeten_in_deze_sessie: false,
  },
  'SEC-04': {
    reden: 'IMPLEMENTATIE',
    grond: 'van de elf voorzieningen van §46 ontbreken gegevensinzage, pseudonimisering en veilige '
      + 'uploads. Het conceptbeleid bestaat en wacht op vaststelling — dat deel is V11 in '
      + 'docs/RELEASE-VOORWAARDEN.md en een directiebesluit.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'V11 gelezen op 4 december; api/server.js verwijst op drie plekken naar die '
      + 'voorwaarde als grondslag voor zijn privacyantwoord',
  },
  'INT-04': {
    reden: 'EXTERNE_TOEGANG',
    grond: 'geometrie en rechtstreekse levering staan op ONBEKEND omdat er GEEN aanvraag bij IBIS '
      + 'is gedaan — het contract zegt dat zelf. De toegangsstand is wél gemeten (DescribeFeatureType '
      + 'HTTP 200, 56 attributen) en 22 van de 22 toetsen zijn groen.',
    gemeten_in_deze_sessie: false,
  },
  'INT-05': {
    reden: 'EXTERNE_TOEGANG',
    grond: 'er is geen echte GSC- of GA4-export in de repository, dus staan alle kolomnamen als '
      + 'INFERRED gemarkeerd. De drie acceptatiecriteria zijn elk gehaald en de keten reikt sinds '
      + 'ronde 3 tot de gewonnen opdracht met opdrachtwaarde.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'scripts/seo/analytics/test/gewonnen-opdracht-keten.test.mjs en '
      + 'api/test/gewonnen-opdracht.test.mjs op 4 december: 70/70 groen; keten.mjs draagt zes '
      + 'schakels van landingspagina tot offerte-overdracht plus gewonnenOpdracht()',
  },
  'PROD-02': {
    reden: 'IMPLEMENTATIE',
    grond: 'negen van de twaalf genoemde onderdelen hebben nog geen eigen feature flag',
    gemeten_in_deze_sessie: false,
  },
  'ACC-04': {
    reden: 'ACCEPTATIE',
    grond: 'drie van de twaalf reizen zijn niet als reis gemeten, elk met een eigen grond — de '
      + 'aanvraagreis kent geen veld voor een bedrijventerrein, en een Authority-product is geen '
      + 'klantreis',
    gemeten_in_deze_sessie: false,
  },
  'ACC-05': {
    reden: 'IMPLEMENTATIE',
    grond: 'de schaalbaarheidsmeting is gedraaid en de reparaties die zij aanwijst zijn niet '
      + 'doorgevoerd, met de reden per stuk in reviewbevindingen.md',
    gemeten_in_deze_sessie: false,
  },
  'ACC-06': {
    reden: 'IMPLEMENTATIE',
    grond: 'negentien van de dertig kritieke reviewbevindingen staan open. De reviewdekking zelf is '
      + 'volledig: 19 van de 19 gebieden gereviewd.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'scripts/qa/reviewrol.mjs gedraaid op 4 december: GEREVIEWD 19 van 19, KRITIEK 30 '
      + 'over 17 gebieden',
  },
};

export function classificeer(requirements) {
  const gedeeltelijk = requirements.filter((r) => r.status === 'GEDEELTELIJK');
  const uit = [];
  const zonderClassificatie = [];
  for (const r of gedeeltelijk) {
    const c = CLASSIFICATIE[r.id];
    if (!c || !c.reden) {
      zonderClassificatie.push(r.id);
      continue;
    }
    const reden = REDENEN[c.reden];
    uit.push({
      id: r.id,
      beschrijving: r.beschrijving,
      reden: c.reden,
      zelf_uitvoerbaar: reden.zelf,
      door: reden.door,
      grond: c.grond,
      gemeten_in_deze_sessie: c.gemeten_in_deze_sessie === true,
      hoe_gemeten: c.hoe_gemeten ?? null,
    });
  }

  /* Een classificatie voor een requirement dat NIET meer gedeeltelijk is, hoort
     ook op te vallen: zij is dan verouderd en zou de lezer een gat laten zien
     dat gedicht is. */
  const verouderd = Object.entries(CLASSIFICATIE)
    .filter(([id, c]) => c.reden && !gedeeltelijk.some((r) => r.id === id))
    .map(([id]) => id);

  const perReden = Object.create(null);
  for (const k of Object.keys(REDENEN)) perReden[k] = 0;
  for (const u of uit) perReden[u.reden] += 1;

  return {
    gedeeltelijk: gedeeltelijk.length,
    geclassificeerd: uit.length,
    zonder_classificatie: zonderClassificatie,
    verouderde_classificaties: verouderd,
    zelf_uitvoerbaar: uit.filter((u) => u.zelf_uitvoerbaar).length,
    buiten_eigen_bereik: uit.filter((u) => !u.zelf_uitvoerbaar).length,
    gemeten_in_deze_sessie: uit.filter((u) => u.gemeten_in_deze_sessie).length,
    per_reden: perReden,
    regels: uit,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { REQUIREMENTS } = await import('./requirements.mjs');
  const r = classificeer(REQUIREMENTS);
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(r, null, 2));
  } else {
    console.log(`§5 · ${r.gedeeltelijk} gedeeltelijke requirements, ${r.geclassificeerd} geclassificeerd\n`);
    console.log(`  ${r.zelf_uitvoerbaar} zelf uitvoerbaar`);
    console.log(`  ${r.buiten_eigen_bereik} buiten eigen bereik — directie of de houder van een bron`);
    console.log(`  ${r.gemeten_in_deze_sessie} met een grond die IN DEZE SESSIE is nagemeten`);
    console.log(`  ${r.geclassificeerd - r.gemeten_in_deze_sessie} met een grond uit het bewijsveld van het register\n`);
    for (const k of Object.keys(REDENEN)) {
      if (!r.per_reden[k]) continue;
      console.log(`  ${String(r.per_reden[k]).padStart(3)}  ${k.padEnd(24)} ${REDENEN[k].door}`);
    }
    console.log();
    for (const u of r.regels.sort((a, b) => Number(b.zelf_uitvoerbaar) - Number(a.zelf_uitvoerbaar))) {
      const merk = u.zelf_uitvoerbaar ? 'ZELF ' : 'ander';
      const bron = u.gemeten_in_deze_sessie ? 'gemeten' : 'register';
      console.log(`${merk} ${bron.padEnd(8)} ${u.id.padEnd(9)} ${u.reden}`);
      console.log(`                      ${u.grond.slice(0, 140)}`);
    }
    if (r.zonder_classificatie.length) {
      console.log(`\nZONDER CLASSIFICATIE (${r.zonder_classificatie.length}): ${r.zonder_classificatie.join(', ')}`);
      console.log('§5 vraagt per gedeeltelijk requirement een reden; deze hebben er geen.');
    }
    if (r.verouderde_classificaties.length) {
      console.log(`\nVEROUDERDE CLASSIFICATIE (${r.verouderde_classificaties.length}): ${r.verouderde_classificaties.join(', ')}`);
      console.log('Deze requirements zijn niet meer GEDEELTELIJK; hun reden hoort te vervallen.');
    }
  }
  if (r.zonder_classificatie.length || r.verouderde_classificaties.length) process.exitCode = 1;
}
