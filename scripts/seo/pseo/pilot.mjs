#!/usr/bin/env node
/* ============================================================================
   PSEO-02 — DE LOKALE PILOT
   ----------------------------------------------------------------------------
   node scripts/seo/pseo/pilot.mjs --map <doelmap>

   Bouwt alle kandidaten, laat `besluit.mjs` over elk van hen beslissen, en
   schrijft ALLEEN de goedgekeurde kandidaten als HTML-bestand weg. Van elke
   kandidaat — ook de geweigerde — komt het volledige besluit met alle acht
   poorten in `besluiten.json`.

   PUBLICEERT NIETS. Raakt geen bestaande .html, geen sitemap, geen
   data/seo/routes.json en geen data/seo/publicatiebesluit.json.

   `--map` IS VERPLICHT, EN DE DOELMAP MAG NIET IN DE REPOSITORY LIGGEN
   tenzij je dat met `--in-repo` bevestigt. Dat is geen voorzichtigheid maar een
   gemeten reden, en de meting staat hieronder mét het commando.

   POORT 1 EN POORT 5 VAN `scripts/seo/audit.mjs` LOPEN OVER ELK .html-BESTAND IN
   DE WERKBOOM, ook onder `scripts/`. Poort 1 faalt op elk bestand zonder regel in
   data/seo/routes.json; poort 5 faalt op elk bestand zonder canonical, en
   `pagina.mjs` zet er met opzet geen canonical in omdat een pilotbestand geen
   publieke URL heeft. Eén pilotbestand in de werkboom zet er dus TWEE
   bevindingen bij, één per poort.

   GEMETEN op 2026-11-30 met `node scripts/seo/audit.mjs`, zonder enig
   pilotbestand in de werkboom: 456 bestanden, poort 1 FAIL met 8 bevindingen
   'bestand zonder registerregel' en poort 5 FAIL met precies diezelfde 8
   bestanden. Vier ervan staan onder `scripts/authority/test/fixtures/` — dát is
   het bewijs dat beide poorten de map `scripts/` werkelijk inlopen.

   DAT GETAL ACHT IS GEEN BASISLIJN EN HOORT NIET ALS ZODANIG GELEZEN TE WORDEN.
   Het hangt af van wat andere sessies in deze gedeelde werkboom hebben
   neergezet; een eerdere meting van dezelfde poort gaf zes. Wat NIET verschuift
   is het mechanisme: per pilotbestand één bevinding per poort. Daarom staat hier
   het mechanisme en is het getal gedateerd.

   DE TWEEDE VAL UIT DE EERSTE RONDE IS WEG, EN DAT STAAT HIER OMDAT EEN ONWARE
   REDEN WORDT NAGESCHREVEN. Er stond: "`scripts/seo/classificeer.mjs` sluit de
   map scripts/ NIET uit, dus een .html daar wordt als publieke pagina geteld".
   Dat is onwaar geworden: `classificeer.mjs` sluit `scripts` WEL uit, met als
   gemeten reden vier HTML-fixtures in `scripts/authority/test/fixtures/` die de
   classificatiepoort rood maakten. `test/pilot.test.mjs` leest
   `UITGESLOTEN_MAPPEN` uit die module en wordt rood zodra die regel weer
   verdwijnt — dan moet deze alinea terug.

   WAT 'MINSTENS DERTIG' IN PSEO-02 BETEKENT: EEN OPEN KEUZE, NIET AAN DEZE
   MODULE. De backlogregel heet 'Lokale pilot met minstens dertig
   kandidaatpaginas' (docs/autonoom/backlog.mjs, status TODO). Gemeten uitkomst
   van dit script op 2026-12-08: 91 kandidaten beoordeeld, 3 door alle acht
   poorten. Onder de lezing 'dertig KANDIDATEN' is dat gehaald — 91 ≥ 30, en
   `test/besluit.test.mjs` houdt die ondergrens vast. Onder de lezing 'dertig
   PAGINA'S die door alle poorten komen' niet: 3 < 30. Dit script kiest niet
   tussen die twee lezingen en verlaagt geen drempel om aan een getal te komen —
   dat zou precies de engine opleveren die pagina's maakt omdat het kan. Beide
   getallen staan in de uitvoer, zodat de keuze zichtbaar bij een mens ligt.

   HIER STOND '9 DOOR ALLE ZES POORTEN' EN DAT WAS VERJAARD. Gemeten op
   2026-12-03, vóór en na de uitbreiding naar acht poorten: 8. Een getal in een
   prozaregel verjaart stil, en daarom staat het nu óók als constante in
   `BATCHSTAND` hieronder, met `test/publicatiegereed.test.mjs` eronder.

   ────────────── WELKE POORT WEERT DE MEESTE KANDIDATEN, EN TERECHT? ──────────
   Gemeten op 2026-12-05 over de volledige herbeoordeling van 1.472 kandidaten,
   en het antwoord is in twee lagen te lezen. In ÉÉN laag is er maar één poort
   die iets doet: P1_VRAAGBEWIJS weigert 1.407 van de 1.472 als eerste. Die
   weigering is inhoudelijk juist en het tegendeel van te streng: zij komt uit
   `data/.../entiteitregister.json` en dus uit de enige meting die deze
   repository over zoekvraag heeft. De soorten die zij treft zijn
   gemeente (UITSTELLEN), gemeente×product (geen rij), bedrijventerrein
   (AFWIJZEN), netbeheerder×gemeente (AFWIJZEN), woonplaats (geen rij) en
   vastgoedtype (UITSTELLEN) — en dat zijn precies de soorten waarvan de
   geografische as al heeft bewezen wat zij opleveren: 349 pagina's, 29 klikken.
   Deze poort verzwakken is wat §5 verbiedt.

   IN DE TWEEDE LAAG — de 65 kandidaten die P1 wél halen — WEERT P6_UNICITEIT
   het meest: 30 eerste weigeringen tegen 15 voor P3 en 9 voor P2. Ook die
   weigering is juist, en zij legt het PLAFOND van deze engine bloot. P6 meet
   een kandidaat tegen de 448 bestaande pagina's ÉN tegen de eerder goedgekeurde
   kandidaten; twee leden van dezelfde familie halen onderling 0,17 tot 0,30
   waar de drempel 0,16 is, want zij zijn naar inhoud één tekst met een andere
   naam erin. Een familie van veertig transportvormen levert daarom geen veertig
   pagina's maar één of twee.

   DAARUIT VOLGT WAAR DE 30-50 VAN §24 WÉL LIGT, EN HET IS GEEN KWESTIE VAN
   SCHAAL: dertig pagina's vragen dertig ONDERWERPEN, niet dertig leden van een
   familie. Het entiteitregister draagt 22 rijen met BOUWEN of PROEF, waarvan 10
   PROEF — en PROEF betekent "bouw er precies één". De bovengrens van wat dit
   register vandaag toestaat ligt dus in de orde van twintig pagina's, en de
   enige weg omhoog is een familie bij een positieve rij die er nog geen heeft.
   `registerplafond()` in entiteiten.mjs rekent dat per rij uit en de uitvoer
   van dit script noemt de rijen zonder familie bij naam. Op 5 december 2026 is
   er één bijgekomen — `subsidieregeling`, op data/subsidies/regelingen.json —
   en die bracht de telling van 8 naar 11. Op 7 december 2026 staat zij op 8,
   doordat drie van die elf — sprila, flex-e en eia — werkelijk zijn gepubliceerd en
   P3_KANNIBALISATIE haar eigen kandidaat sindsdien met URL_BESTAAT weigert;
   zie het blok bij `BATCHSTAND` hieronder, want een daling die een VERVULDE
   kans betekent leest anders dan een daling door een defect.
   ========================================================================== */
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join, resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { alleKandidaten } from './kandidaten.mjs';
import { FAMILIEBOUWERS } from './entiteiten.mjs';
import { beslisAlles, telling, STATUS, STATUSVOLGORDE, POORTEN } from './besluit.mjs';
import { paginaHtml } from './pagina.mjs';
import { PILOTDREMPEL, KERNSIGNAAL_DREMPEL, POORT11, bestaandePaginas } from './overlap.mjs';
import {
  CONTROLES_24, controleerBatch, interneLinksVoor, INTERNE_LINKS,
  POORTDEKKING, poortverantwoording,
} from './publicatiegereed.mjs';
/* DE BESTAANDE PUBLICATIEPOORT, RECHTSTREEKS. `poortnamen()` geeft de poorten
   die audit.mjs registreert ZONDER ze te draaien — zie de argv-grendel daar.
   Dit is wat §24 bedoelt met de bestaande poorten gebruiken: de lijst waartegen
   deze batch zich verantwoordt, komt uit de poort zelf en niet uit een kopie. */
import { poortnamen } from '../audit.mjs';
import { beoordeelBatches, batchRegels } from './batches.mjs';
import { registerplafond } from './entiteiten.mjs';
import { esc } from '../lib/sjabloon.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..', '..');

/* ============================================================================
   DE STAND VAN DE BATCH — GEMETEN EN MACHINAAL VASTGEHOUDEN
   ----------------------------------------------------------------------------
   Deze getallen staan hier als CONSTANTE en niet als prozaregel, om precies de
   reden die `CONVERSIEBLOK` in pagina.mjs al noemt: een prozaregel verjaart
   stil. Het is hier ook werkelijk gebeurd — de kop van deze module schreef
   maanden '9 door alle zes poorten' terwijl de meting 8 gaf.

   MEETWIJZE (reproduceerbaar):
     node scripts/seo/pseo/pilot.mjs --map <een map buiten de werkboom>
     node scripts/seo/pseo/pilot.mjs --map <een map buiten de werkboom> --publicatiegereed
   `test/publicatiegereed.test.mjs` rekent elk getal hieronder na uit de code
   zelf; wijkt er één af, dan is de toets rood en moet dit blok worden
   bijgewerkt in plaats van dat een lezer een getal naleest dat niet meer klopt.
   ========================================================================== */
export const BATCHSTAND = Object.freeze({
  kandidaten: 90,
  /* 13 → 14 OP 8 DECEMBER 2026, en de stijging komt van één familie met een
     naam erbij. De vlag `bedrijventerreinrapportage` is aangezet — de
     terreinmodule levert een eigen hoofdstuk, dus belooft het type geen
     afbakening meer die er niet is — en daarmee weigert P5_CONVERSIEWEG de
     bedrijventerreinkandidaten niet langer. Gemeten per familie: verplichting
     9 van 13, transportvorm 2 van 39, netbeheerder 1 van 7, woonplaats 1 van 3
     en bedrijventerrein 1 van 3 (was 0 van 3). Een stijging die uit een
     AANGEZETTE vlag komt, leest anders dan een stijging door een verzwakte
     poort: P5 is niet veranderd, de vlag eronder wel. */
  /* 14 -> 15 OP 14 DECEMBER 2026, EN GEEN POORT IS AANGERAAKT. De H1 van de
     verplichting-, transportvorm- en netbeheerderkandidaten is herschreven op
     zoekintentie (kandidaten.mjs): korter, met de zoekterm voorop en zonder de
     bronnaam. Daarmee verschuiven P3 en P6, die beide de tekst meten:
       · /verplichtingen/onderzoeksplicht-energiebesparing: P3 -> door
       · /transportvormen/deelnameverplichting-congestiemanagement: P6 -> door
       · /verplichtingen/co2-grenswaarde-werkgebonden-mobiliteit: door -> P6
         (jaccard 0,1784 met onderzoeksplicht, boven de pilotdrempel 0,16; die
         pagina staat al live en blijft dat, dit gaat over nieuwe vrijgave)
       · /netbeheerders/stedin: P3 -> P6, blijft geweigerd.
     Per saldo één meer door alle poorten. */
  door_alle_poorten: 15,
  /* Hoeveel van de goedgekeurde bestanden alle TWAALF controles van §24 halen,
     per variant. In de pilotvorm is dat met opzet niet alles: een pilotbestand
     hoort geen canonical en geen JSON-LD te dragen, maar het haalt dan ook de
     eis 'interne links' niet, want het draagt er geen.

     DE TWEE GETALLEN ZIJN VERSCHILLEND EN DAT IS HET PUNT. Vóór de
     publicatiegerede variant bestond er geen enkel bestand waarop de vijf
     artefactcontroles konden slagen.

     DIT GETAL STOND OP 2 VAN 8 EN IS OP 5 DECEMBER 2026 OPGELOPEN NAAR 7 VAN
     11, en de drempel is daarbij niet aangeraakt: `INTERNE_LINKS.ondergrens`
     staat nog op dezelfde 6. Wat eraan is gerepareerd, is dat de gemeten
     relatie de kandidaat niet bereikte. Drie dingen, elk met zijn meting:
       · `verplichtingen()` in entiteiten.mjs zette `product: []` als vaste
         waarde terwijl data/wetgeving/verplichtingen.json per verplichting
         `relevante_oplossingen` draagt, in exact de PRODUCTSLEUTELS van de
         classificatie. Regel 2 van `interneLinksVoor()` kiest juist op dat veld.
       · `OPLOSSINGSROUTE_PER_PRODUCT` noemde `peakshaving` en `flexibiliteit`
         niet, terwijl `kennis/peak-shaving` en
         `kennis/energiehandel-en-flexibiliteit` beide als INDEX in
         data/seo/routes.json staan.
       · er was geen regel voor de route WAARONDER een pagina hangt, dus vond
         /subsidies/flex-e geen link naar /subsidies.
     EN DAARNA VAN 7 VAN 11 NAAR 9 VAN 11, LATER OP DIEZELFDE DAG, en opnieuw
     zonder dat `INTERNE_LINKS.ondergrens` van 6 is afgeweken. De vier die het
     niet haalden vielen alle vier om op controle 7, en hun reden was
     verschillend:
       · /verplichtingen/label-c-kantoor noemt via zijn gemeten maatregelen
         `warmtepomp` en `klimaat`, en voor die twee productsleutels bestond er
         op de site GEEN ENKELE INDEX-pagina. De INHOUD bestond wel — beide zijn
         productsleutels met een eigen signaal in classificeer.mjs en de
         propositieregisters onder data/inhoud/ schrijven er op tientallen
         plaatsen over — dus zijn de twee ontbrekende onderwerppagina's uit dat
         materiaal gebouwd: kennis/warmtepomp-en-piekvermogen en
         kennis/klimaatinstallatie-en-koellast. Die pagina haalt nu 7 links.
       · /transportvormen/gto-liander kreeg zijn zesde link doordat
         data/netbeheerders/transportvormen.json nu zelf een
         `relevante_oplossingen` draagt. Voor deze rij staat daar `collectief`,
         en de grond citeert de gemeten voorwaarde: "u vormt een energiehub met
         andere bedrijven."
     DE TWEE DIE HET NOG NIET HALEN, HALEN HET OM EEN GEMETEN REDEN DIE BUITEN
     DEZE MODULE LIGT:
       · /subsidies/eia blijft op 4 links. Het regelingenregister draagt nu wél
         een maatregelveld, maar voor EIA is het LEEG met een reden: de bron is
         op 5 december 2026 drie keer opgevraagd en noemt geen enkel
         bedrijfsmiddel bij naam — alleen de hoofdcategorieën A tot en met G,
         met de inhoud in een brochure. Een maatregel invullen zou een gok zijn.
       · /verplichtingen/informatieplicht-energiebesparing blijft op 4 links, en
         hier is de eerdere diagnose WEERLEGD: deze pagina wijst NIET naar
         `warmtepomp` en `klimaat`. Haar rij in data/wetgeving/verplichtingen.json
         draagt `relevante_oplossingen: ["ems"]` en niets anders, dus levert zij
         één productlink op. De pagina die wél naar die twee wees, is
         /verplichtingen/energiebesparingsplicht-activiteit, en die haalde de
         ondergrens al.
     §22 verbiedt in beide gevallen een link bijzetten om aan een aantal te
     komen, dus staat daar NIET_PUBLICATIEGEREED met de reden erbij.

     ──── 11 -> 10 OP 7 DECEMBER 2026 — DE EERSTE VERVULDE KANS ──────────────
     `door_alle_poorten` ging van 11 naar 10, en dat is GEEN verslechtering.
     De elfde kandidaat WAS /subsidies/sprila. Die pagina is op 7 december
     2026 werkelijk gepubliceerd — niet als pseo-artefact maar via de
     inhoudsmachine, uit data/inhoud/subsidie/sprila.json — en sindsdien
     weigert P3_KANNIBALISATIE haar eigen kandidaat met zoveel woorden:

       /subsidies/sprila — P3_KANNIBALISATIE: 1 botsing(en): URL_BESTAAT
       met /subsidies/sprila

     Dat is de poort die precies doet wat hij moet doen: voor een URL die al
     bestaat hoort de engine geen tweede pagina te genereren. Het getal meet
     dus voortaan de RESTERENDE kansen, en dat het zakt is het bewijs dat er
     één is benut. Wie het ziet dalen en een regressie vermoedt, moet eerst
     kijken of de weigering URL_BESTAAT heet — dan is de kans vervuld en niet
     verloren. Zakt het om een andere reden, dan is er wél iets kapot.

     ──── 10 -> 8, DEZELFDE DAG — DE TWEEDE EN DERDE VERVULDE KANS ──────────
     /subsidies/flex-e en /subsidies/eia zijn óók gepubliceerd, uit
     data/inhoud/subsidie/. Beide waren goedgekeurde kandidaten, en
     P3_KANNIBALISATIE weigert ze nu met URL_BESTAAT, net als sprila. Drie van
     de oorspronkelijke elf kansen zijn daarmee benut, en 8 is wat er van die
     elf resteert. De acht die overblijven staan bij naam in de uitvoer van
     dit script: netbeheerders/enexis, twee transportvormen en vijf
     verplichtingen. Elk daarvan vraagt zijn eigen redactionele
     inhoudsbestand; de poorten keuren ze goed, maar zij schrijven de tekst
     niet.

     ──── EN 5 -> 4, 4 -> 3 OP 8 DECEMBER 2026 — DE ACHTSTE IS GEPUBLICEERD
     /verplichtingen/informatieplicht-energiebesparing is erbij gekomen, en
     daarmee zakt de teller nog één stap om precies dezelfde reden als
     hieronder. P2_EIGEN_INHOUD gaat van 30 naar 31. Het aantal RESTERENDE
     kansen is daarmee 4 over de volle populatie en 3 in de steekproef.

     ──── 9 -> 5 EN 8 -> 4 OP 7 DECEMBER 2026 — ZEVEN KANDIDATEN ZIJN
     ──── GEPUBLICEERD, EN DIE KUNNEN ZICHZELF NIET MEER GOEDKEUREN ─────────
     Dit is de belangrijkste eigenschap van deze engine en zij hoort hier te
     staan, want anders leest een dalende telling als een verslechtering.

     De acht poorten beoordelen een KANDIDAAT tegen het bestaande corpus.
     Zodra een kandidaat is gepubliceerd, zit hij ZELF in dat corpus en slaan
     drie poorten om naar een zelfverwijzing:

       P2_EIGEN_INHOUD    9 -> 30   "0 van de 6 feiten komen nergens in de
                                     870 bestaande pagina's voor" — die feiten
                                     staan op de pagina die hij zelf is
       P3_KANNIBALISATIE  359 -> 356 URL_BESTAAT met zijn eigen route
       door alle acht     9 -> 5    en in de steekproef 8 -> 4

     Op 7 december 2026 zijn via `scripts/seo/genereer-kandidaten.mjs` zeven
     kandidaten gepubliceerd: /netbeheerders/enexis, twee transportvormen en
     vier verplichtingen. Hun poortoordeel is vastgelegd op het moment dat het
     iets betekende — namelijk op een corpus ZONDER hen — en staat voluit in
     `data/seo/kandidaatselectie.json`, dat zichzelf `_bevroren` noemt.

     DE GETALLEN HIERONDER ZIJN DAARMEE VAN AARD VERANDERD. Zij meten niet
     meer "hoeveel kandidaten zijn publiceerbaar" maar "hoeveel kandidaten zijn
     publiceerbaar die nog niet gepubliceerd zijn". Dat is een nuttige vraag —
     het is precies het aantal resterende kansen — maar het is een andere
     vraag, en wie de daling voor een regressie aanziet, zoekt een oorzaak die
     er niet is. De weg terug naar het oude getal staat in
     docs/strategisch-dossier/16-verslag-autonome-run.md: een ketenrun met een
     leeg bevroren register levert een schoon corpus op.

     ──── 8 -> 9 OP 7 DECEMBER 2026 — HET GEMEENTEBESLUIT OPENT ÉÉN ROUTE ───
     §1 van docs/strategisch-dossier/12-opdracht-strategische-correctie.md zet
     de registerrij `Gemeente` van UITSTELLEN op BOUWEN. Gevolg, gemeten over
     de volledige herbeoordeling van 1.472 kandidaten: er komt ÉÉN kandidaat
     bij die alle acht poorten haalt, en dat is
     /regios/noord-holland/bloemendaal.

     WAAROM JUIST DIE ENE. 337 van de 342 gemeenten hebben al een pagina, en
     voor die 337 weigert P3_KANNIBALISATIE de kandidaat terecht met
     URL_BESTAAT — §2 van de opdracht zegt met zoveel woorden "Behoud
     bestaande URL's waar mogelijk". Bloemendaal is een van de vijf zonder
     pagina, en haalt als enige van die vijf ook P2, P4 tot P8.

     DEZE KANDIDAAT WORDT NIET GEPUBLICEERD, en dat is geen tegenspraak maar
     twee registers met twee verschillende vragen. `scripts/seo/bouw-routes.mjs`
     registreert een gemeentepagina op de BEWIJSscore van die gemeente — een
     gerealiseerd project, bedrijventerreinen, een CBS-vestigingscijfer — en
     Bloemendaal haalt die drempel niet. De pSEO-poorten zeggen "deze pagina
     zou kwalitatief kunnen"; de bewijsdrempel zegt "er is hier geen aantoonbaar
     lokaal verhaal". Dat laatste is een inhoudelijk oordeel en het blijft
     staan. Het getal 9 hoort daarom in het verslag onder de RESTERENDE
     publicatiekansen (§11) en niet onder de gepubliceerde pagina's.

     `alle_twaalf_publicatiegereed` gaat 9 -> 8 -> 7. Eerst omdat
     /subsidies/sprila bij de negen zat die alle twaalf §24-controles haalden
     (hier stond eerst dat zij er niet bij zat; dat was een aanname en de
     toets weerlegde hem met 8 !== 9), en daarna omdat één van flex-e en eia
     er ook bij zat. Die twee brachten de batch van 10 naar 8 en de
     twaalf-controlestand van 8 naar 7, dus precies één van beide haalde alle
     twaalf. De daling is in alle drie de stappen een VERVULDE kans en geen
     defect; de weigering heet URL_BESTAAT.

     ──── 3 -> 14 EN 2 -> 14 OP 8 DECEMBER 2026 — TWEE OORZAKEN, GEEN DREMPEL
     ──── IS AANGERAAKT ─────────────────────────────────────────────────────
     Dit is de grootste sprong in deze teller tot nu toe en zij heeft precies
     twee oorzaken, beide vastgelegd in een opdracht:

     1 · HET OVERKOEPELENDE DIRECTIEBESLUIT (§1 van
         docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md). Alle
         entiteitstypen en paginafamilies staan op ACTIEF ONTWIKKELEN, en een
         ontbrekende registerrij is geen weigeringsgrond meer. P1_VRAAGBEWIJS
         weigert daardoor NUL kandidaten, waar hij er in de volle populatie 727
         als eerste weerde. Hij rapporteert de meting nog voluit — met het
         besluit ernaast — maar grendelt niet meer. Dat hij het weer doet
         zodra het besluit wordt ingetrokken, is aangetoond in
         test/directiebesluiten.test.mjs met een besluitenbestand zonder dat
         besluit.

     2 · DE ZELFVERGELIJKING IS STRUCTUREEL GEREPAREERD (§6 van dezelfde
         opdracht). Een gepubliceerde pagina wordt niet meer met zichzelf
         vergeleken: `eigenPaginas()` in overlap.mjs sluit de eigen canonieke
         url uit bij P2, P3 en P6. De acht pagina's die zichzelf sinds
         7 december afkeurden, halen hun poorten dus weer — niet omdat een
         drempel is verlaagd maar omdat zij niet langer hun eigen concurrent
         zijn. Daarmee vervalt ook de noodzaak van de bevroren-registertruc als
         WERKWIJZE; `_bevroren` blijft bestaan als publicatieverslag, niet als
         vrijstelling. §6 zegt dat laatste met zoveel woorden.

     GEEN ENKELE DREMPEL IS VERSCHOVEN. PILOTDREMPEL staat nog op jaccard 0,16
     en dekking 0,32, `min_eigen_feiten` op 3, `INTERNE_LINKS.ondergrens` op 6
     en KERNSIGNAAL_DREMPEL onveranderd. De overige poorten weigeren in de
     volle populatie nog 1.458 van de 1.472 kandidaten: P3 700, P2 384, P5 324
     en P6 50. Een poort die niemand weigert staat bij naam in
     test/besluit.test.mjs onder POORTEN_ZONDER_WEIGERING, met zijn reden.

     DE DERTIEN DOORGELATENEN, gemeten op de steekproef van 90:
     netbeheerders/enexis, twee transportvormen, negen verplichtingen en
     plaatsen/alkmaar. Over de volle 1.471 zijn het óók dertien, maar niet
     dezelfde: daar valt plaatsen/alkmaar om op de onderlinge vergelijking met
     de elf andere woonplaatskandidaten en komt
     regios/noord-holland/bloemendaal erbij.

     EERST STOND HIER 14 EN 'subsidies/sde', en die kandidaat is op diezelfde
     dag weggevallen door twee reparaties: de route van een regeling met een
     eigen inhoudsbestand valt nu samen met de pagina die er al is (dus weigert
     P3 hem met URL_BESTAAT), en een regeling zonder loketstand, bedrag en
     budget levert helemaal geen kandidaat. Beide zijn strenger dan wat er
     stond, niet soepeler.
     */
  alle_twaalf_pilot: 0,
  /* 7 -> 2 OP 7 DECEMBER 2026, en om precies dezelfde reden als
     `door_alle_poorten`: vijf van de zeven kandidaten die alle twaalf
     §24-controles haalden, zijn GEPUBLICEERD en kunnen zichzelf sindsdien niet
     meer goedkeuren. Zie het lange blok hierboven over de zelfverwijzing. Hun
     uitslag van vóór publicatie staat voluit in
     data/seo/kandidaatselectie.json. */
  /* 13 → 14 OP 8 DECEMBER 2026, en dit getal loopt gelijk op met
     `door_alle_poorten` omdat ALLE veertien doorgekomen kandidaten in de
     publicatiegerede vorm ook alle twaalf §24-controles halen. De veertiende
     is de bedrijventerreinkandidaat die P5 niet langer weigert; hij draagt in
     deze vorm een canonical, JSON-LD en zijn interne links, en komt daarmee
     door dezelfde twaalf als de dertien die er al stonden. */
  /* 14 -> 15 OP 14 DECEMBER 2026, gelijk met `door_alle_poorten`: de
     vijftien doorgekomen kandidaten halen in de publicatiegerede vorm alle
     twaalf controles. Zie de toelichting bij `door_alle_poorten`. */
  alle_twaalf_publicatiegereed: 15,
  gemeten_op: '2026-12-14',
  gemeten_met: 'node --test scripts/seo/pseo/test/publicatiegereed.test.mjs, dat elk getal hier '
    + 'opnieuw narekent op de standaardsteekproef met peildatum 2026-12-03.',
});

/* ============================================================================
   DE VOLLEDIGE HERBEOORDELING — EN WAT ZIJ WEERLEGT
   ----------------------------------------------------------------------------
   §24 begint met "Herbeoordeel alle bestaande publicatiekandidaten". De pilot
   draait met opzet een deterministische STEEKPROEF per geografische familie
   (vier gemeenten, vier gemeente×product, drie terreinen, en zo verder), en dat
   stond als beperking in het gatenregister: de geografische families zouden
   zijn "afgeknepen tot een steekproef", met de suggestie dat een volledige
   beoordeling meer kandidaten door de poorten zou brengen.

   DAT IS GEMETEN EN HET IS NIET WAAR. `--volledig` haalt elke grens weg en
   beoordeelt ALLE entiteiten die de twaalf families kunnen opleveren. Gemeten
   op 2026-12-05: 1.472 kandidaten in plaats van 91, en exact DEZELFDE 11 komen
   door — nul extra. De oorzaak staat in de telling per poort: P1_VRAAGBEWIJS
   weigert 1.407 van de 1.472 als eerste, omdat het entiteitregister voor juist
   die soorten geen positief advies draagt (gemeente UITSTELLEN,
   gemeente×product geen rij, bedrijventerrein AFWIJZEN, netbeheerder×gemeente
   AFWIJZEN, woonplaats geen rij, vastgoedtype UITSTELLEN).

   DE WEG NAAR DE 30-50 VAN §24 LOOPT DUS NIET VIA DE STEEKPROEFGRENS. Hij loopt
   via de registerrijen met advies BOUWEN of PROEF die nog geen familie in deze
   engine hebben. Dat was op 3 december een lijst van dertien; op 5 december is
   er één van afgegaan — `subsidieregeling` — en zijn het tien.
   `registerplafond()` in entiteiten.mjs noemt ze bij naam en de uitvoer van dit
   script drukt ze af, zodat de volgende post zichtbaar is in plaats van
   beschreven. Een grens oprekken die niets oplevert, zou alleen de indruk van
   meer werk geven.

   DE STEEKPROEF BLIJFT DE STANDAARD. Niet uit voorzichtigheid, maar omdat de
   volledige run niets toevoegt aan de uitkomst en wel 1.472 besluiten in
   `besluiten.json` zet waarin de elf die er zijn doorgekomen niet meer te
   vinden zijn.
   ========================================================================== */
/* ============================================================================
   DE HERBEOORDELING OP DE NIEUWE GEBIEDSPROFIELEN — SEO-04
   ----------------------------------------------------------------------------
   §24 vraagt "herbeoordeel alle bestaande publicatiekandidaten", en het
   bewijsveld van SEO-04 noemde als openstaand punt: "de publicatiebatch is nog
   niet op de nieuwe gebiedsprofielen herbeoordeeld".

   DIE HERBEOORDELING IS OP 5 DECEMBER 2026 GEDRAAID, met de profielmap zoals
   zij er nu staat: 358 profielen over drie soorten (342 gemeenten, 12
   provincies, 4 netgebieden) in plaats van 342 over één.

   DE UITKOMST IS BELANGRIJKER DAN HET TOTAAL, want het totaal verschoof niet:
   1.465 kandidaten, 8 door alle poorten — hetzelfde getal als op 3 december.
   WAT WEL VERSCHOOF, is de eerste weigering van twaalf kandidaten:

     EERSTE WEIGERING          vóór     na    verschil
     P1_VRAAGBEWIJS            1403   1403     0
     P2_EIGEN_INHOUD             21      9   −12
     P3_KANNIBALISATIE            3     15   +12
     P6_UNICITEIT                30     30     0
     DOOR ALLE POORTEN            8      8     0

   DIE TWAALF ZIJN DE TWAALF PROVINCIES, en hun verschuiving is het hele
   resultaat van deze ronde. Zij vielen om op P2_EIGEN_INHOUD: eerst met "1 van
   de 1 feiten komen nergens in de 448 bestaande pagina's voor; de drempel is
   3" — een provinciekandidaat droeg niets dan zijn naam — en daarna, met het
   samengestelde profiel erbij, met "geen enkele bron draagt zowel een url als
   een ophaaldatum". Dat tweede is ook gedicht: de SEO-projectie draagt sinds
   deze ronde `bron_url`, afgeleid uit het GEMETEN endpoint van de route.

   NU HALEN ZIJ ZEVEN VAN DE ACHT POORTEN en vallen zij om op precies één:
   P3_KANNIBALISATIE, met de reden "URL_BESTAAT met /regios/drenthe".

   EN DAT IS GEEN GAT MAAR HET ANTWOORD. De provinciepagina BESTAAT al, is
   gepubliceerd en staat op INDEX. Een tweede provinciepagina bouwen zou
   kannibalisatie zijn, en de poort weigert hem terecht. De conclusie van deze
   herbeoordeling is dus dat de profielgegevens van een provincie op de
   BESTAANDE pagina horen — en daar staan ze sinds deze ronde ook: 12 van de 12
   provinciepagina's dragen hun samengestelde profiel (zie SEO-03).

   DE WEG NAAR DE 30-50 VAN §24 LOOPT DUS NIET VIA DE GEOGRAFISCHE FAMILIES.
   Niet via de steekproefgrens (gemeten: --volledig levert nul extra), niet via
   de gebiedsprofielen (gemeten: hierboven), maar via de registerrijen met
   advies BOUWEN of PROEF die nog geen familie in deze engine hebben.

   DIE POST IS LATER OP DEZELFDE DAG AANGEVAT, EN DE TABEL HIERBOVEN IS DAARMEE
   EEN DATUMOPNAME EN NIET DE HUIDIGE STAND. `subsidieregeling` is als twaalfde
   familie toegevoegd en bracht de telling van 1.465/8 naar 1.472/11; de lijst
   zonder familie ging van dertien naar tien. Deze tabel blijft onveranderd
   staan omdat haar vóór-kolom een meting is van vóór de profielronde, en die
   is niet opnieuw te maken. `BATCHSTAND` en `VOLLEDIGE_HERBEOORDELING`
   hieronder dragen de HUIDIGE getallen, en `test/publicatiegereed.test.mjs`
   rekent die elke keer na.
   ========================================================================== */
export const HERBEOORDELING_PROFIELEN = Object.freeze({
  gemeten_op: '2026-12-05',
  gemeten_met: 'node scripts/seo/pseo/pilot.mjs --map <buiten de werkboom> --volledig',
  profielen_in_de_map: 358,
  profielsoorten: 3,
  kandidaten: 1465,
  door_alle_poorten: 8,
  /* De eerste weigering per poort, vóór en na. `verschoven` is het aantal
     kandidaten dat van poort veranderde; het totaal `door` is gelijk gebleven. */
  eerste_weigering_voor: Object.freeze({
    P1_VRAAGBEWIJS: 1403, P2_EIGEN_INHOUD: 21, P3_KANNIBALISATIE: 3, P6_UNICITEIT: 30,
  }),
  eerste_weigering_na: Object.freeze({
    P1_VRAAGBEWIJS: 1403, P2_EIGEN_INHOUD: 9, P3_KANNIBALISATIE: 15, P6_UNICITEIT: 30,
  }),
  verschoven: 12,
  verschoven_welke: 'de twaalf provincies',
  provincie_poorten_gehaald: 7,
  provincie_enige_rode_poort: 'P3_KANNIBALISATIE',
  provincie_reden:
    'de provinciepagina /regios/<provincie> BESTAAT al en staat op INDEX; een tweede pagina voor '
    + 'dezelfde entiteit is kannibalisatie. De profielgegevens horen dus op de bestaande pagina, '
    + 'en daar staan zij sinds deze ronde ook.',
});

export const VOLLEDIGE_HERBEOORDELING = Object.freeze({
  kandidaten: 1471,
  /* 13 → 14 OP 8 DECEMBER 2026, om dezelfde reden als bij `BATCHSTAND` en met
     een eigen naam erbij: de veertiende is /bedrijventerreinen/aa-en-hunze. De
     vlag `bedrijventerreinrapportage` staat aan, dus weigert P5_CONVERSIEWEG
     deze familie niet langer. In de steekproef van 90 valt die plek op een
     ander terrein (almere, groningen of stadskanaal) — in de volle run claimt
     het eerste terrein in de lijst hem, en de rest valt op P6_UNICITEIT tegen
     die eerste. Dat is de poort die zijn werk doet, niet een verschil tussen
     de twee runs.
     14 -> 15 OP 14 DECEMBER 2026: zie de toelichting bij BATCHSTAND. */
  door_alle_poorten: 15,
  /* 1407 -> 727 OP 7 DECEMBER 2026, EN HET VERSCHIL IS EXACT TE VERANTWOORDEN.
     §1 van docs/strategisch-dossier/12-opdracht-strategische-correctie.md geeft
     de registerrijen `Bedrijventerrein (IBIS)` en `Gemeente` vrij. P1 weigerde
     die twee families als eerste; nu niet meer:

       bedrijventerrein  338 kandidaten
       gemeente          342 kandidaten
       samen             680

       1.407 − 680 = 727   en dat is wat er gemeten wordt.

     De 727 die overblijven zijn de families die P1 nog steeds weert, en die
     weigering is onveranderd: gemeente×product (342, geen rij in het
     register), netbeheerder×gemeente (AFWIJZEN), woonplaats (geen rij) en
     vastgoedtype (UITSTELLEN). Daar is geen besluit over genomen en er is dus
     niets aan verzwakt.

     WAAR DIE 680 NU OMVALLEN, en dat is het inhoudelijke antwoord op de vraag
     of het besluit de poorten heeft uitgehold: P3_KANNIBALISATIE weigert er
     359 (van 15 naar 359 — de 337 bestaande gemeentepagina's plus de
     terreinroutes die al bestaan) en P5_CONVERSIEWEG 324 (van 9 naar 324 — de
     vlag `bedrijventerreinrapportage` staat UIT op G5_BELOFTE). Niet één van
     die 680 is door een open poort geglipt.

     ──── 727 -> 0 OP 8 DECEMBER 2026, EN DAT IS EEN BESLUIT ────────────────
     §1 van docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md zet
     ALLE entiteitstypen en paginafamilies op ACTIEF ONTWIKKELEN en zegt: "Een
     ontbrekende registerrij is geen reden om een relevante categorie niet te
     onderzoeken of ontwikkelen." P1_VRAAGBEWIJS weigert daardoor niemand meer.
     De 727 die hij als laatste weerde — gemeente×product, netbeheerder×
     gemeente, woonplaats en vastgoedtype — gaan nu door naar P2 en verder, en
     daar vallen zij grotendeels alsnog om. De volledige eerste-weigering
     ná het besluit, gemeten op 8 december 2026 over dezelfde 1.472:

       P1_VRAAGBEWIJS       0     (was 727)
       P2_EIGEN_INHOUD    385     (was 30)
       P3_KANNIBALISATIE  700     (was 359)
       P5_CONVERSIEWEG    324     (onveranderd)
       P6_UNICITEIT        49     (was 32)
       door alle acht      13     (was 4)

       0 + 385 + 700 + 324 + 49 + 13 = 1.471

     HET TOTAAL IS 1.471 EN NIET 1.472, en die ene is de subsidieregeling
     `lokaal`. Zij levert sinds 8 december 2026 geen kandidaat meer: haar
     loketstand is NIET_GEMETEN, zij draagt geen bedrag en geen budget, en
     `bouwSubsidieregelingen()` weigert haar daarom met reden
     GEEN_GEMETEN_INHOUD. Dat was tot die dag een prozaoordeel in
     docs/strategisch-dossier/16-verslag-autonome-run.md, en de poorten kenden
     het niet — zodra /subsidies/sde van deze weg af ging, haalde
     /subsidies/lokaal-en-provinciaal alle acht poorten en zou hij zijn
     gepubliceerd. Een inhoudelijk oordeel dat alleen in een document staat,
     is geen poort.

     DE POORTEN DIE HET WERK DOEN ZIJN DUS P3, P2 EN P5, en zij weigeren méér
     dan voorheen omdat zij nu kandidaten te beoordelen krijgen die P1 eerder
     al had weggestuurd. Geen van hun drempels is aangeraakt. */
  eerste_weigering_p1: 0,
  eerste_weigering: Object.freeze({
    P1_VRAAGBEWIJS: 0,
    P2_EIGEN_INHOUD: 385,
    P3_KANNIBALISATIE: 700,
    P4_RAPPORTAGEDEKKING: 0,
    P5_CONVERSIEWEG: 324,
    P6_UNICITEIT: 49,
    P7_BRONRECHTEN: 0,
    P8_ACTUALITEIT: 0,
  }),
  door_per_familie: Object.freeze({
    netbeheerder: 1,
    transportvorm: 2,
    verplichting: 9,
    gemeente: 1,
  }),
  per_familie: Object.freeze({
    netbeheerder: 7,
    transportvorm: 39,
    verplichting: 13,
    gemeente: 342,
    gemeente_product: 342,
    bedrijventerrein: 338,
    initiatief: 10,
    netbeheerder_gemeente: 342,
    provincie: 12,
    woonplaats: 12,
    vastgoedtype: 8,
    /* 7 -> 6 OP 8 DECEMBER 2026: de regeling `lokaal` levert geen kandidaat
       meer (geen loketstand, geen bedrag, geen budget). */
    subsidieregeling: 6,
  }),
  gemeten_op: '2026-12-08',
  gemeten_met: 'node scripts/seo/pseo/pilot.mjs --map <buiten de werkboom> --volledig, en '
    + 'nagerekend door test/herbeoordeling-profielen.test.mjs op peildatum 2026-12-05.',
});

/* Geen grens. `Number.MAX_SAFE_INTEGER` en niet `Infinity`: `slice()` met
   Infinity werkt wel, maar een vergelijking `uit.length >= Infinity` in de
   familiebouwers zou nooit waar worden en dat leest als een lus zonder uitgang. */
export const GEEN_GRENS = Number.MAX_SAFE_INTEGER;

/** De steekproefopties voor een volledige herbeoordeling. */
export function volledigeSteekproef(families) {
  const uit = {};
  for (const f of families) uit[f] = { max: GEEN_GRENS };
  return uit;
}

const argv = process.argv.slice(2);
const vlag = (n, d = null) => {
  const i = argv.indexOf(`--${n}`);
  return i === -1 ? d : (argv[i + 1]?.startsWith('--') ? true : argv[i + 1] ?? true);
};
const heeft = (n) => argv.includes(`--${n}`);

/* ----------------------------------------------------------------- overzicht */

function indexHtml(besluiten, t, map) {
  const rij = (b) => {
    const k = b.kandidaat;
    const s = b.besluit;
    const door = s.status === STATUS.WACHT_OP_VRIJGAVE || s.status === STATUS.GEPUBLICEERD;
    return `      <tr>
        <td>${esc(k.familie)}</td>
        <td><code>${esc(k.url)}</code></td>
        <td class="${door ? 'ja' : 'nee'}">${esc(s.status)}</td>
        <td>${door ? `<a href="paginas/${esc(k.bestand)}">bekijk</a>` : '—'}</td>
        <td>${esc(s.reden)}</td>
      </tr>`;
  };

  const perStatus = STATUSVOLGORDE
    .map((s) => `      <li><b>${esc(s)}</b>: ${t.per_status[s] || 0}</li>`).join('\n');
  const perPoort = POORTEN.map(([naam]) => `      <li><b>${esc(naam)}</b>: eerste weigering `
    + `${t.per_poort_eerste[naam]}, weigert in totaal ${t.per_poort_alle[naam]}</li>`).join('\n');
  const perFamilie = Object.entries(t.per_familie)
    .map(([f, v]) => `      <li><b>${esc(f)}</b>: ${v.door} van ${v.kandidaten}</li>`).join('\n');

  return `<!DOCTYPE html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>PSEO-02 — lokale pilot, ${t.kandidaten} kandidaten, ${t.door} door de poorten</title>
<meta name="robots" content="noindex, nofollow">
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; font: 15px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  main { max-width: 74rem; margin: 0 auto; padding: 0 1.25rem 4rem; }
  .vlag { background: #7a1b1b; color: #fff; padding: .75rem 1.25rem; font-weight: 700; }
  table { border-collapse: collapse; width: 100%; font-size: .85rem; }
  th, td { border-bottom: 1px solid rgba(128,128,128,.4); text-align: left; padding: .4rem .5rem; vertical-align: top; }
  td:nth-child(5) { font-size: .8rem; }
  .ja { color: #1b6b2a; font-weight: 700; } .nee { color: #9b1c1c; }
  code { font-size: .85em; }
  @media (prefers-color-scheme: dark) { body { background:#111; color:#eee; } .ja{color:#7ddc96;} .nee{color:#ff9c9c;} }
</style>
</head>
<body>
<div class="vlag">LOKALE PILOT — NIETS HIERVAN IS GEPUBLICEERD. Geen sitemap, geen routeregister, geen bestaande pagina aangeraakt.</div>
<main>
  <h1>PSEO-02 · ${t.kandidaten} kandidaten, ${t.door} door alle acht poorten</h1>

  <p>Van <b>${t.kandidaten}</b> kandidaten wachten <b>${t.door}</b> op een
  menselijke vrijgave en zijn er <b>${t.geweigerd}</b> geweigerd. Geen enkele
  kandidaat is gepubliceerd: dat kan deze engine niet, want stand
  <code>GEPUBLICEERD</code> vraagt een regel in
  <code>data/seo/publicatiebesluit.json</code> én een INDEX-regel in
  <code>data/seo/routes.json</code>, en dit script schrijft geen van beide.</p>

  <h2>PSEO-02 vraagt &ldquo;minstens dertig&rdquo; — twee lezingen, beide gemeten</h2>
  <ul>
    <li>dertig <b>kandidaten</b> beoordeeld: <b>${t.kandidaten}</b> —
      ${t.kandidaten >= 30 ? 'gehaald' : 'niet gehaald'}</li>
    <li>dertig <b>pagina&rsquo;s</b> die door alle acht poorten komen: <b>${t.door}</b> —
      ${t.door >= 30 ? 'gehaald' : 'niet gehaald'}</li>
  </ul>
  <p>Welke van die twee lezingen geldt, is een besluit van een mens. Dit script
  verlaagt geen drempel om aan een getal te komen: een engine die pagina&rsquo;s
  maakt omdat het kan, is in deze repository al één keer gemeten en leverde 29
  klikken op 349 pagina&rsquo;s.</p>

  <h2>Per stand op de ladder</h2>
  <ul>
${perStatus}
  </ul>

  <h2>Per poort</h2>
  <ul>
${perPoort}
  </ul>

  <h2>Per familie</h2>
  <ul>
${perFamilie}
  </ul>

  <h2>De drempels, en waar zij vandaan komen</h2>
  <ul>
    <li>inhoudsoverlap jaccard <b>${PILOTDREMPEL.jaccard}</b> — het midden van de lege band
      tussen de pagina's met een eigen onderwerp (hoogste ${PILOTDREMPEL.eigen_onderwerp_max_jaccard})
      en de enige sjabloonfamilie van deze site (laagste ${PILOTDREMPEL.sjabloonfamilie_min_jaccard}).
      De weerlegde geografische as begint bij ${PILOTDREMPEL.weerlegde_as_min_jaccard}.</li>
    <li>inhoudsoverlap dekking <b>${PILOTDREMPEL.dekking}</b> — zelfde constructie
      (${PILOTDREMPEL.eigen_onderwerp_max_dekking} … ${PILOTDREMPEL.sjabloonfamilie_min_dekking}).</li>
    <li>kernsignaal jaccard <b>${KERNSIGNAAL_DREMPEL}</b> over driewoordreeksen van titel, h1,
      beschrijving en intentie.</li>
    <li>poort 11 van <code>scripts/seo/audit.mjs</code> houdt voor BESTAANDE pagina's
      ${POORT11.jaccard} aan en meet daar ${POORT11.gemeten_hoogste_jaccard} als hoogste waarde.</li>
    <li>minstens <b>${PILOTDREMPEL.min_eigen_feiten}</b> feiten die letterlijk nergens in de
      ${bestaandePaginas().length} bestaande pagina's voorkomen.</li>
  </ul>

  <h2>Alle besluiten</h2>
  <table>
    <thead><tr><th>familie</th><th>voorgenomen route</th><th>stand</th><th>pagina</th><th>reden</th></tr></thead>
    <tbody>
${besluiten.map(rij).join('\n')}
    </tbody>
  </table>

  <p style="margin-top:2rem"><code>besluiten.json</code> in deze map draagt per kandidaat
  alle acht poorten met hun meting.</p>
</main>
</body>
</html>
`;
}

/* --------------------------------------------------------------------- hoofd */

function hoofd() {
  const mapRuw = vlag('map');
  if (!mapRuw || mapRuw === true) {
    console.error('node scripts/seo/pseo/pilot.mjs --map <doelmap> [--in-repo] [--schoon]');
    console.error('');
    console.error('--map is verplicht en heeft met opzet geen standaardwaarde. Een doelmap BINNEN');
    console.error('deze werkboom vraagt bovendien --in-repo, en dat is een gemeten reden:');
    console.error('poort 1 van scripts/seo/audit.mjs loopt over elk .html-bestand in de werkboom,');
    console.error('ook onder scripts/, en faalt op elk bestand zonder regel in');
    console.error('data/seo/routes.json; poort 5 faalt op hetzelfde bestand omdat een');
    console.error('pilotpagina met opzet geen canonical draagt. Elk pilotbestand in de werkboom');
    console.error('zet dus twee bevindingen bij. Gemeten 2026-11-30 met node scripts/seo/audit.mjs:');
    console.error('poort 1 en poort 5 beide FAIL op dezelfde 8 bestanden, waarvan 4 onder');
    console.error('scripts/authority/test/fixtures/ — dat getal 8 drift met wat andere sessies');
    console.error('neerzetten en is geen basislijn.');
    console.error('');
    console.error('Wat hier EERDER stond en onwaar is geworden: classificeer.mjs sluit de map');
    console.error('scripts WEL uit (UITGESLOTEN_MAPPEN), dus een .html daar wordt NIET als');
    console.error('publieke pagina geteld. De grendel blijft staan op de twee auditpoorten.');
    return 2;
  }
  const map = resolve(String(mapRuw));
  const binnen = !relative(WORTEL, map).startsWith('..');
  if (binnen && !heeft('in-repo')) {
    console.error(`${map} ligt binnen de werkboom. Geef --in-repo mee als dat de bedoeling is,`);
    console.error('en weet dan dat poort 1 EN poort 5 van scripts/seo/audit.mjs er elk een');
    console.error('bevinding per bestand bij krijgen. Zonder die vlag schrijft dit script niets.');
    return 2;
  }

  const paginamap = join(map, 'paginas');
  if (heeft('schoon') && existsSync(paginamap)) rmSync(paginamap, { recursive: true, force: true });
  mkdirSync(paginamap, { recursive: true });

  const publicatiegereed = heeft('publicatiegereed');
  const volledig = heeft('volledig');
  const kandidaten = volledig
    ? alleKandidaten({ steekproef: volledigeSteekproef(Object.keys(FAMILIEBOUWERS)) })
    : alleKandidaten();
  const besluiten = beslisAlles(kandidaten);
  const t = telling(besluiten);

  let geschreven = 0;
  /* De rijen voor de §24-controlelijst: per goedgekeurde kandidaat het bestand
     zoals het werkelijk op schijf staat. De controle leest dus niet een tweede
     rendering maar dezelfde tekst. */
  const batchrijen = [];
  for (const b of besluiten) {
    const door = b.besluit.status === STATUS.WACHT_OP_VRIJGAVE
      || b.besluit.status === STATUS.GEPUBLICEERD;
    if (!door) continue;
    const links = publicatiegereed ? interneLinksVoor(b.kandidaat) : [];
    const html = paginaHtml(b.kandidaat, b.besluit, b.besluit.conversie, {
      publicatiegereed,
      interneLinks: links,
    });
    writeFileSync(join(paginamap, b.kandidaat.bestand), html);
    batchrijen.push({ kandidaat: b.kandidaat, besluit: b.besluit, html });
    geschreven += 1;
  }
  const controle24 = controleerBatch(batchrijen, { publicatiegereed });
  /* DE BATCHES VAN §24, PER REGISTERRIJ. Zie de kop van batches.mjs: dit is de
     eenheid waarop het entiteitregister zijn advies al geeft, en dus de eenheid
     waarover een mens kan vrijgeven. */
  const batchuitslag = beoordeelBatches(batchrijen, controle24);
  const plafond = registerplafond();

  /* Het besluitenbestand. `tekstShingles` gaat er NIET in: dat is een Set van
     honderden woordreeksen per kandidaat en maakt het bestand onleesbaar
     zonder er iets aan toe te voegen. */
  writeFileSync(
    join(map, 'besluiten.json'),
    `${JSON.stringify({
      _toelichting: 'Per kandidaatpagina het publicatiebesluit met alle acht poorten en hun meting. '
        + 'Niets hiervan is gepubliceerd.',
      _gemaakt_met: `node scripts/seo/pseo/pilot.mjs${publicatiegereed ? ' --publicatiegereed' : ''}`,
      _drempels: {
        PILOTDREMPEL, KERNSIGNAAL_DREMPEL, poort11: POORT11, interne_links: INTERNE_LINKS,
      },
      telling: t,
      /* DE TWAALF CONTROLES VAN §24, OVER DE BESTANDEN DIE ER WERKELIJK STAAN.
         `publicatiegereed: false` betekent dat de vijf artefactcontroles de
         PILOTVORM als de juiste vorm meten; zie de kop van pagina.mjs. */
      controlelijst_24: {
        variant: publicatiegereed ? 'PUBLICATIEGEREED' : 'PILOT',
        controles: CONTROLES_24,
        uitslag: controle24,
      },
      /* DE CONCRETE EERSTE PUBLICATIEBATCHES VAN §24, elk met zijn stand en de
         regel die hem tegenhoudt. Niets hiervan is gepubliceerd; `vrijgave_vraagt`
         zegt wat er nog voor nodig is en dat dit script dat niet schrijft. */
      batches_24: batchuitslag,
      /* HET PLAFOND VAN HET ENTITEITREGISTER. Waarom de telling staat waar zij
         staat, in de vorm die §24 vraagt: "wanneer de gegevens dit toelaten". */
      registerplafond: plafond,
      besluiten: besluiten.map((b) => ({
        familie: b.kandidaat.familie,
        entiteit: b.kandidaat.entiteitsleutel,
        voorgenomen_route: b.kandidaat.url,
        titel: b.kandidaat.titel,
        h1: b.kandidaat.h1,
        beschrijving: b.kandidaat.beschrijving,
        rapportagetype: b.kandidaat.rapportagetype,
        rapportagetype_waarom: b.kandidaat.rapportagetype_waarom,
        rapport_entiteit: b.kandidaat.rapportagetype_entiteit,
        onderwerpmodule: b.kandidaat.subjectmodule,
        registerrij: b.kandidaat.registerrij,
        advies: b.kandidaat.advies,
        status: b.besluit.status,
        reden: b.besluit.reden,
        geweigerd_door: b.besluit.geweigerd_door,
        bestand: b.besluit.status === STATUS.WACHT_OP_VRIJGAVE
          ? `paginas/${b.kandidaat.bestand}` : null,
        poorten: b.besluit.poorten,
      })),
    }, null, 2)}\n`
  );

  writeFileSync(join(map, 'index.html'), indexHtml(besluiten, t, map));

  /* ------------------------------------------------------------- de uitslag */
  console.log('PSEO-02 — LOKALE PILOT');
  console.log('='.repeat(96));
  for (const b of besluiten) {
    console.log(`${b.kandidaat.familie.slice(0, 20).padEnd(21)}`
      + `${b.kandidaat.url.slice(0, 48).padEnd(49)}${b.besluit.status}`);
  }
  console.log('-'.repeat(96));
  console.log(`VAN ${t.kandidaten} KANDIDATEN → ${t.door} WACHTEN OP VRIJGAVE, ${t.geweigerd} GEWEIGERD`);
  console.log('');
  console.log(`PSEO-02 VRAAGT 'MINSTENS DERTIG'. Twee lezingen, beide gemeten:`);
  console.log(`  dertig KANDIDATEN beoordeeld                 ${t.kandidaten} ${t.kandidaten >= 30 ? '≥ 30  GEHAALD' : '< 30  NIET GEHAALD'}`);
  console.log(`  dertig PAGINA'S door alle acht poorten       ${t.door} ${t.door >= 30 ? '≥ 30  GEHAALD' : '< 30  NIET GEHAALD'}`);
  console.log('  Welke lezing geldt, is een besluit van een mens. Dit script verlaagt geen');
  console.log('  drempel om aan een getal te komen; zie de kop van pilot.mjs.');
  console.log('');
  console.log('per stand:');
  for (const s of STATUSVOLGORDE) console.log(`  ${s.padEnd(30)} ${t.per_status[s] || 0}`);
  console.log('');
  console.log('per poort (eerste weigering / weigert in totaal):');
  for (const [naam] of POORTEN) {
    console.log(`  ${naam.padEnd(24)} ${String(t.per_poort_eerste[naam]).padStart(3)} / ${String(t.per_poort_alle[naam]).padStart(3)}`);
  }
  console.log('');
  console.log('per familie (door / kandidaten):');
  for (const [f, v] of Object.entries(t.per_familie)) {
    console.log(`  ${f.padEnd(24)} ${String(v.door).padStart(3)} / ${String(v.kandidaten).padStart(3)}`);
  }
  console.log('');
  console.log(volledig
    ? `VOLLEDIGE HERBEOORDELING (--volledig): elke grens per familie is weggehaald, ${t.kandidaten} kandidaten`
    : `STEEKPROEF (standaard): ${t.kandidaten} kandidaten. Geef --volledig voor ALLE entiteiten; `
      + `gemeten op ${VOLLEDIGE_HERBEOORDELING.gemeten_op} gaf dat ${VOLLEDIGE_HERBEOORDELING.kandidaten} `
      + `kandidaten en dezelfde ${VOLLEDIGE_HERBEOORDELING.door_alle_poorten} door de poorten`);
  console.log('');
  console.log(`DE TWAALF CONTROLES VAN §24, OVER DE ${controle24.kandidaten} GESCHREVEN BESTANDEN`);
  console.log(`  variant: ${publicatiegereed ? 'PUBLICATIEGEREED' : 'PILOT (geef --publicatiegereed voor de andere)'}`);
  for (const c of CONTROLES_24) {
    const u = controle24.per_controle[c.sleutel];
    console.log(`  ${c.naam.padEnd(24)} ${String(u.ok).padStart(3)} ok / ${String(u.niet_ok).padStart(3)} niet · ${c.laag.toLowerCase()} · ${c.waar}`);
  }
  console.log(`  BESTANDEN DIE ALLE TWAALF HALEN           ${controle24.publicatiegereed} van ${controle24.kandidaten}`);
  console.log('');

  /* ==========================================================================
     DE BATCH TEGENOVER DE BESTAANDE PUBLICATIEPOORTEN
     --------------------------------------------------------------------------
     §24 EN §27 VRAGEN DE BESTAANDE POORTEN TE GEBRUIKEN, en de gemeten stand
     was dat deze engine er eigen poorten NAAST zette zonder dat ergens stond
     hoe de twee zich verhouden. Daardoor was er geen manier om te zien welke
     bestaande eis de batch oversloeg.

     DIT BLOK IS DIE VERANTWOORDING, en het leest de poorten uit audit.mjs zelf
     in plaats van uit een lijst die hier is opgeschreven. Een poort erbij die
     in POORTDEKKING geen rij heeft, maakt deze uitslag NIET OK — dan moet
     iemand kiezen of de batch hem overneemt, en kan hij er niet stil langs.

     DE RESTEN WORDEN GETELD EN NIET WEGGESCHREVEN. EIGEN_CONTROLE betekent
     "dezelfde vraag, eigen maatstaf" en dat is een echte rest; de regels
     eronder noemen per poort wat er precies niet wordt overgenomen.
     ========================================================================== */
  const dekking = poortverantwoording(poortnamen());
  console.log('DE BATCH TEGENOVER DE BESTAANDE PUBLICATIEPOORTEN VAN scripts/seo/audit.mjs');
  console.log(`  poorten die audit.mjs registreert          ${dekking.rijen.length}`);
  console.log(`  GEDEELDE_DEFINITIE (de poort zelf)         ${dekking.per_stand.GEDEELDE_DEFINITIE}`);
  console.log(`  EIGEN_CONTROLE (zelfde vraag, eigen maat)  ${dekking.per_stand.EIGEN_CONTROLE}`);
  console.log(`  PAS_NA_VRIJGAVE (eigenschap van de site)   ${dekking.per_stand.PAS_NA_VRIJGAVE}`);
  for (const r of dekking.rijen) {
    const bij = r.stand === 'GEDEELDE_DEFINITIE' ? `uit audit.mjs: ${r.symbool}`
      : r.stand === 'EIGEN_CONTROLE' ? `§24-controle: ${r.controle}` : '—';
    console.log(`    ${r.naam.padEnd(52)} ${r.stand.padEnd(19)} ${bij}`);
  }
  if (!dekking.ok) {
    for (const n of dekking.zonder_rij) {
      console.log(`  ONVERANTWOORD — poort "${n}" heeft geen rij in POORTDEKKING`);
    }
    for (const n of dekking.zonder_poort) {
      console.log(`  VEROUDERD — POORTDEKKING draagt rij ${n}, maar audit.mjs registreert die poort niet`);
    }
  }
  console.log(`  uitslag: ${dekking.ok ? 'elke bestaande poort is verantwoord' : 'NIET OK — zie hierboven'}`);
  console.log('');
  console.log(`DE CONCRETE EERSTE PUBLICATIEBATCHES (§24), PER REGISTERRIJ`);
  for (const r of batchRegels(batchuitslag)) console.log(`  ${r}`);
  console.log(`  ${batchuitslag.batches_publicatiegereed} van ${batchuitslag.batch_aantal} batches `
    + `is volledig publicatiegereed, samen ${batchuitslag.paginas_in_gerede_batches} van `
    + `${batchuitslag.paginas_totaal} pagina('s). GEPUBLICEERD = ${batchuitslag.gepubliceerd}.`);
  console.log(`  vrijgave vraagt: ${batchuitslag.vrijgave_vraagt}`);
  console.log('');
  console.log('HET PLAFOND VAN HET ENTITEITREGISTER — WAAROM DE TELLING HIER STAAT');
  console.log(`  rijen in het register                      ${plafond.rijen_totaal}`);
  console.log(`  met advies BOUWEN of PROEF                 ${plafond.positief_totaal}`
    + ` (${plafond.bouwrijen} BOUWEN, ${plafond.proefrijen} PROEF)`);
  console.log(`  daarvan MET een familie in deze engine     ${plafond.met_familie.length}`);
  console.log(`  daarvan ZONDER familie                     ${plafond.zonder_familie.length}`);
  for (const r of plafond.zonder_familie) console.log(`    ${r.advies.padEnd(7)} ${r.naam}`);
  console.log('  Een PROEF-rij levert er volgens het register precies één op, hoeveel entiteiten');
  console.log('  haar familie ook heeft. Dat is de bovengrens die niet met code te verhogen is.');
  if (plafond.genoemd_maar_niet_in_register.length) {
    console.log(`  LET OP — een familie noemt een rij die het register niet draagt: `
      + plafond.genoemd_maar_niet_in_register.join(', '));
  }
  console.log('');
  console.log(`${geschreven} pagina('s) geschreven in ${paginamap}`);
  console.log(`besluiten: ${join(map, 'besluiten.json')}`);
  console.log(`overzicht: ${join(map, 'index.html')}`);
  console.log('');
  console.log('GEPUBLICEERD = 0. Deze engine kan die stand niet bereiken: zij vraagt een regel in');
  console.log('data/seo/publicatiebesluit.json en een INDEX-regel in data/seo/routes.json, en dit');
  console.log('script schrijft geen van beide.');
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exit(hoofd());
}
