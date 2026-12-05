/* ============================================================================
   GEBIEDSPROFIELEN — DE INGANG, EN DE NADEN DIE OPEN STAAN
   ----------------------------------------------------------------------------
   AREA-20 tot AREA-25. Schaalbare gebiedsaggregatie: niet door het budget per
   rapportage te verhogen, maar door het getal één keer te berekenen en te
   bewaren, en door voor het ene veld dat de BAG niet heeft een andere bron te
   gebruiken.

   ELF LAGEN, ELK MET ÉÉN TAAK:

     bronmeting.mjs    welke route kan wat, wat kost hij en wat mag ermee.
                       Geen netwerk, geen rekenkern: alleen de meting. De
                       grendel `mag()` die hier staat, wordt in `bouw.mjs`
                       vóór elk verzoek aangeroepen — zie `grendel()` daar.
     velden.mjs        het veldenboek en de dekkingsregel. De regel zelf is
                       GELEEND uit module-gebied.mjs.
     ontdubbeling.mjs  één object één keer, één soort per som, één gebied één
                       keer. Leent `controleerOverlap()` uit de gebiedenlaag.
     zonpotentieel.mjs vijf sporten, met de grens tussen een bovengrens en een
                       meetwaarde als harde regel.
     profiel.mjs       het profiel en zijn drie projecties (rapportage, SEO,
                       Authority). Synchroon, geen netwerk.
     bouw.mjs          de enige laag IN DE BOUWKETEN die het netwerk raakt, met
                       een teller en met de grendel vóór elk verzoek.
     opslag.mjs        het pad, de dataversie en de index.
     meet.mjs          het meetharnas van §24. Dit bestand haalt zijn
                       gemeentegrenzen met een eigen `fetch()` op en komt dus
                       NIET langs de grendel van `bouw.mjs`; het is een
                       uitgave-run en geen rapportagepad.
     kenmerken.mjs     de vijf §16-groepen die GEEN telling zijn (netbeheerder,
                       netcongestie, netuitbreidingen, bedrijfssectoren, lokale
                       initiatieven) plus de twee die §16 noemt en die vandaag
                       geen bron hebben. Synchroon, leest niets.
     kenmerkregisters.mjs  de laag die de registers achter die kenmerken
                       ophaalt. Alle vijf staan in deze repository of in de
                       genegeerde werkmap, dus NUL externe verzoeken.
     scope16.mjs       de poort die de veertien groepen van §16 telt en per
                       groep meet of er werkelijk iets staat. Zij kan rood
                       worden op INHOUD, en haar register van bekende gaten
                       wordt ook rood zodra een gat is GEDICHT — zodat zij geen
                       anker wordt.

   ═══════════════════════ WAT DEZE RONDE HEEFT GEMETEN ══════════════════════
   Alles hieronder is op 30 november 2026 gemeten. De cijfers per route staan
   in `bronmeting.mjs`; dit is de uitkomst in één alinea.

   HET PROBLEEM WAS NIET HET AANTAL AANROEPEN MAAR HET AANTAL BYTES.
   `bag-aggregatie.mjs` stopt bij Arnhem omdat het budget op 2.000 panden
   staat. Gemeten: Arnhem heeft 93.276 panden en de telling kost 8 verzoeken.
   DE TIJD IS GEMETEN IN TWEE RUNS EN VERSCHILT: 79,7 s en 81,4 s (het harnas
   op 30 november 2026, 19:23 en 19:30 uur). Dat is geen rekentijd maar
   wachttijd bij een nationale dienst, en die is niet op de seconde
   reproduceerbaar; wie één van de twee getallen als HET getal noemt, belooft
   iets wat een tweede meting weerspreekt. De volledige pandroute zou 95
   verzoeken en 59.603.364 B kosten — 94 pagina's van 1.000, en dát getal is een
   REKENSOM op 639 gemeten bytes per pand, zie `kostenraming()`. Niet
   onhaalbaar, maar onhaalbaar PER RAPPORTAGE. Daarom staat die route op
   MOMENT.PROFIELBOUW, en `bouw.mjs` vraagt dat nu ook werkelijk aan `mag()`
   voordat hij een verzoek doet.

   HET DAKOPPERVLAK KOMT NIET UIT DE BAG, EN DAT IS GEEN BUDGETKWESTIE.
   `bag:pand` draagt de pandcontour en geen dakvlak. `wfs:PropertyName` maakt
   het antwoord wel kleiner — 555.463 B tegen 328.233 B voor dezelfde 869
   panden, dus 41 % eraf — maar laat de geometrie er IN: gemeten, 869 van 869
   features hielden hun contour. Er is met die
   dienst dus geen goedkope attribuutroute. Het dakoppervlak staat per pand in
   de 3DBAG: `b3_opp_dak_plat` en `b3_opp_dak_schuin`, plus `b3_opp_grond`,
   `b3_n_vlakken` en `oorspronkelijkbouwjaar`. Eén tegel levert dus vier velden.

   DE BULKROUTES, MET HUN OMVANG:
     3DBAG-tegels      8.941 tegels, index 3.330.872 B, uitgave v20250903.
                       Gemeten op vijf tegels: 6.849 tot 468.028 B, gemiddeld
                       275.071 B → heel Nederland GESCHAT 2,46 GB. Per pand
                       ongeveer 1.061 B gezipt, mét dakoppervlak.
     BAG-extract       lvbag-extract-nl.zip 3.657.771.488 B (bevestigd met een
                       HTTP HEAD), bag-light.gpkg 7.827.132.416 B volgens de
                       ATOM-feed. Niet gedownload.
     3DBAG-dump        de documentatie noemt `nl_3dbag.gpkg.zip`, maar de
                       opslag geeft HTTP 403 op de paden die uit de gemeten
                       versieprefix volgen. NIET GEMETEN, en wij raden geen
                       URL's.
     CBS 85005NED      één aanroep geeft 4.068 rijen voor 361 gemeenten in
                       964.609 B: het opgestelde zonvermogen in kWp. Dat is
                       2.672 B per gemeente.
     CBS-grenzen       één aanroep geeft 342 gemeentegrenzen in RD in
                       1.736.236 B.
     AHN               geen veld. De bestaande adapter kan de float32-pixels
                       met predictor 3 niet decoderen, en bij 0,5 m per pixel
                       is één gemeente van 101,6 km² ongeveer 1,6 GB.

   DRIE GEBIEDSSOORTEN DIE CBS NIET HEEFT, EN TOCH EEN TELLING KRIJGEN.
   De gebiedsindelingen van het CBS dragen 63 collecties en geen woonplaats,
   geen postcodegebied en geen netbeheergebied. Maar `bag:verblijfsobject`
   draagt `woonplaats` en `postcode` als gewoon kenmerk. Gemeten: woonplaats
   'Arnhem' geeft 93.812 verblijfsobjecten in één aanroep van 751 B, postcode
   '6821' geeft 3.091. Geen polygoon nodig.

   ═════════════════════════ DE NADEN DIE OPEN STAAN ═════════════════════════
   Deze werkstroom heeft GEEN gedeeld bestand gewijzigd. Wat de hoofdsessie
   moet doen, met de precieze plek:

   NAAD 1 · HET DAKOPPERVLAK OP HET BLAD.
     `scripts/rapport/module-gebied.mjs`, functie `oppervlakBlok()`, de regel
     die onvoorwaardelijk pusht:

         rijen.push([
           'Dakoppervlak', '—',
           'de BAG draagt dit gegeven niet; de pandcontour is de projectie …',
         ]);

     `voorRapportage()` uit `profiel.mjs` levert `waarde.dakoppervlak` nu met
     `{som_m2, panden_gemeten, methode, dekking}` zodra een profiel het draagt.
     Die push moet dus voorwaardelijk worden: bij een som de som met zijn
     dekkingsregel, anders de bestaande streep met de bestaande reden. De toets
     `profiel.test.mjs` → 'de bestaande module toont het dakoppervlak nog NIET —
     dat is de open naad' legt het huidige gedrag vast en valt om zodra die
     regel verandert — dat is de bedoeling. GECONTROLEERD op 30 november 2026,
     na de wijzigingen van de hoofdsessie in dat bestand: de push staat er nog
     onvoorwaardelijk, dus deze naad staat nog open.
     SYNCHROON. Geen netwerk, geen async.

   NAAD 2 · HET PROFIEL ALS FEITENBRON.
     `scripts/rapport/engine.mjs` vult de feiten met `vulGebiedsaggregatie()`
     (zie `module-gebied.mjs`, `FEITSLEUTEL` = 'gebiedsaggregatie'). Een
     rapportage die een vooraf berekend profiel heeft, hoeft die telling niet te
     doen. DE PLEK IS NIET DIE AANROEP. Een ronde lang stond hier een fragment
     dat inhaakte op `await vulGebiedsaggregatie(feiten, { polygoon })` met de
     belofte "NUL externe verzoeken". Dat klopte niet: een paar regels eerder,
     in hetzelfde `try`-blok, staat

         const grens = await cbsGebied({ rubriek: 'gemeente', statcode,
           jaarcode: new Date().getFullYear(), metGeometrie: true });

     en die stap is er dan al geweest. GEMETEN, met het injectiepunt van de
     adapter zelf als teller (toets: 'de grensstap kost twee verzoeken'):
     `gebied({rubriek:'gemeente', statcode:'GM0202', jaarcode:2026,
     metGeometrie:true})` doet TWEE verzoeken — eerst `/collections?f=json`
     voor de licentie op de collectiewortel, dan de items van de jaargang — en
     in hetzelfde proces daarna nog ÉÉN per gebied, want `licentieCache` staat
     in het geheugen en niet op schijf. Een rapportage in een eigen proces kost
     dus 2.

     Het inhaakpunt hoort dus BOVEN de grensstap, en dan is er één stap nodig
     die er niet stond: de ENTITEIT. Op die plek zijn alleen `gem.gemeentecode`
     en `statcode` in scope, en `padVan()` eist soort, identificatie ÉN jaargang
     — de profielen heten `GM0202@2026.json`.

         import { lees } from './gebiedsprofielen/opslag.mjs';
         import { voorRapportage } from './gebiedsprofielen/profiel.mjs';
         import { maakGebied } from './gebieden/entiteiten.mjs';

         // op de plek van `const vertaald = naarStatcode(...)`, NA die regel
         // en VÓÓR de grensstap:
         const ent = maakGebied({
           soort: 'gemeente',
           identificatie: statcode,             // 'GM0202', niet '0202'
           naam: gem.naam || statcode,          // `gem.naam` staat daar al in scope
           jaargang: new Date().getFullYear(),  // dezelfde jaarcode als de grensstap
         });
         const uit = ent.ok ? lees(ent.gebied) : { ok: false, waarom: ent.waarom };
         if (uit.ok) feiten[FEITSLEUTEL] = voorRapportage(uit.profiel);
         // geen profiel → de huidige weg, ongewijzigd: grensstap en telling

     `lees()` en `voorRapportage()` zijn synchroon en raken geen netwerk; de
     sleutel waaronder het feit komt, is onveranderd. De toets
     'de naad draait na: code → entiteit → profiel → feit' in
     `test/naad.test.mjs` draait precies deze vier stappen.

     WAT DEZE NAAD VANDAAG NOG NIET LEVERT, EN DAT IS GEEN DETAIL: nul.
     `module-gebied.mjs` zet de grens in zijn bronnenlijst via
     `feiten.gebiedsgrens?.bron`, en CBS Gebiedsindelingen staat onder CC BY
     4.0 — naamsvermelding is daar een voorwaarde en geen opmaak. Een profiel
     DRAAGT DIE GRENS NIET: gemeten op het opgeleverde Arnhemprofiel staan er
     twee bronnen in, 'PDOK BAG WFS (bag:pand)' en 'CBS (tabel 85005NED)', en
     geen grensbron. Wie de grensstap overslaat en dat feit alsnog vult, verzint
     een bron. Dus:

       · de grensstap LATEN STAAN en het profiel erna lezen: dat spaart de
         telling (voor Arnhem 8 verzoeken en ruim 80 seconden) en kost de 2
         verzoeken van de grens. Dat is wat deze naad vandaag waard is;
       · naar NUL kan pas wanneer het profiel de grens zelf meebrengt
         (collectie, jaarcode, bron, bron_url en licentie). Dat is een wijziging
         in `profiel.mjs` — deze laag, niet de engine — en zij is NIET gebouwd.
         De toets 'een profiel draagt de gebiedsgrens niet' legt dat gat vast en
         valt om zodra het wordt gedicht; dan hoort deze alinea mee te
         veranderen.

   NAAD 3 · DE PROFIELMAP ALS DATASET.
     `opslag.mjs` schrijft standaard naar het literaal 'data/gebiedsprofielen'.
     `scripts/sync/codelezer.mjs` leidt datasets AF UIT DE CODE, dus die map
     komt in de graaf zodra dit bestand wordt meegelezen. Wat de hoofdsessie
     moet wegen: of een profiel een eigen houdbaarheid krijgt in
     `scripts/sync/actualiteit.mjs` — de bronnen eronder lopen uiteen van
     dagactueel (BAG) tot twee keer per jaar (CBS 85005NED) tot per uitgave
     (3DBAG v20250903). Het profiel draagt per veld een `peildatum` en een
     `route`, dus die weging kan per veld.

   NAAD 4 · DE TEGELSELECTIE.
     `dakUitTegels()` krijgt tegels AANGELEVERD; welke tegels een gebied
     dekken, staat in `tile_index.fgb` (FlatGeobuf, 3.330.872 B). Deze
     werkstroom heeft GEEN FGB-lezer gebouwd en dus GEEN selectie. Zonder die
     lezer moet een operator de tegels zelf kiezen; dat is de reden dat
     `meet.mjs` de gemeente waarin de meegegeven tegels liggen uit de TEGELS
     zelf bepaalt en niet uit een lijst.
     GEMETEN GEVOLG: met twee tegels dekt het Landgraafprofiel 586 van de
     28.375 panden (2 %), en dat staat er dan ook zo bij.
   ========================================================================== */
export {
  KOSTEN, MOMENT, OBJECTSOORT, NOEMERWOORD, ROUTES,
  kostenraming, mag, routesVoorVeld,
} from './bronmeting.mjs';

export {
  VELDEN, M2_PER_KWP, maakVeld, vervallen, dekkingMetSoort, gevuld, vervallenVelden,
} from './velden.mjs';

export {
  pandSleutel, telPandenUitCityObjects, voegObjectenSamen, optelbaar,
  mogenSamen, ligtInMetReden, beoordeelVerdeling,
} from './ontdubbeling.mjs';

export {
  TRAP, TRAPORDE, LEESBAARHEID, zonladder, bovengrensKwp,
  sportTheoretisch, sportGeometrisch, sportTeOnderzoeken, sportGeinstalleerd, sportFinancieel,
} from './zonpotentieel.mjs';

export {
  PROFIELVERSIE, maakGebiedsprofiel, voorRapportage, voorSeo, voorAuthority,
  voegProfielenSamen, rechtenVoor, metKenmerken,
} from './profiel.mjs';

export {
  KENMERKEN, KENMERK_VELD16, maakKenmerk, vervallenKenmerk,
  gevuldeKenmerken, vervallenKenmerken,
  kenmerkNetbeheerder, kenmerkBedrijfssectoren, kenmerkNetcongestie,
  kenmerkNetuitbreidingen, kenmerkenInitiatieven, kenmerkenVoorGemeente,
} from './kenmerken.mjs';

export {
  REGISTERPADEN, laadRegisters, laadCapaciteitskenmerken, kenmerkenUitRegisters,
  leesVerrijkt, _vergeetRegisters,
} from './kenmerkregisters.mjs';

export {
  SAMENSTELBAAR, NIET_SAMENSTELBAAR, provinciegroepen, netgebiedgroepen,
  somNaarMetingen, leesLeden, stelSamen, stelSoortSamen, dekking14,
} from './samenstelling.mjs';

export {
  GROEPEN16, BEKENDE_GATEN, meetScope16, toetsScope16, scope16Regels,
} from './scope16.mjs';

export {
  nieuweTeller, telVerblijfsobjecten, haalZonbulk, zonUitBulk, ZONPOSTEN,
  dakUitTegels, haalTegel, meetPanden, puntInVlak, middelpuntVanBuilding,
  vboFilterXml, leesHits,
} from './bouw.mjs';

export { WORTEL, INDEXBESTAND, padVan, bewaar, lees, bouwIndex, bewaarIndex } from './opslag.mjs';
