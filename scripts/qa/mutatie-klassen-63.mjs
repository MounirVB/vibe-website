/* ============================================================================
   MUTATIES VOOR DE §63-KLASSEN DIE DE CENTRALE PROEF NOG NIET DEKTE
   ----------------------------------------------------------------------------
   §63 noemt ACHTTIEN klassen waarvoor relevante mutaties moeten worden
   toegevoegd. Gemeten op 3 december 2026 dekte de bestaande set er DRIE:
   licentiepoorten (K13–K15), financiële berekeningen (K16, K22, K23) en
   dashboardautorisatie (K17–K19).

   DIT BESTAND DRAAGT DE MUTATIES VAN DIE KLASSEN, en het noemt aan het eind
   met evenveel nadruk welke klassen nog NIET gedekt zijn en waarom.

   HET AANTAL STAAT HIER MET OPZET NIET IN PROZA. Het stond er wel ("dit
   bestand voegt er TIEN toe") en het was op 5 december 2026 één te laag, want
   er waren er elf. Een getal in een kop veroudert stil. `KLASSEN_63.length` is
   de meting, en `scripts/mutatieproef.mjs` rekent `18 -
   KLASSEN_63_ONGEDEKT.length` uit de lijst zelf — zodat een klasse die erbij
   komt of afgaat niet op twee plekken hoeft te worden bijgewerkt. De lijst is
   de noemer.

   OP 4 DECEMBER 2026 ZIJN ER TWEE KLASSEN AFGEGAAN: CTA-nulmeting (M63-10) en
   Conversie-integratie (M63-11). Hun grond was dat er een GELIJKTIJDIGE
   werkstroom in de SEO-laag werkte — een planningsgrond, geen technische. In
   een eigen werkboom is die grond vervallen; beide mutanten zijn geplaatst,
   op hun bundel gedraaid en gedood.

   OP 5 DECEMBER 2026 ZIJN ER VIJF AFGEGAAN, uit twee pakketten die parallel
   liepen:

     SCHEDULER                  M63-12 t/m M63-14
     DEPENDENCY GRAPH           M63-15, M63-16
     ZOEKINTENTIE               M63-17, M63-18
     GEOGRAFISCHE KOPPELINGEN   M63-19
     PUBLICATIEPOORTEN          M63-20, M63-21

   Hun gronden staan hieronder bij de mutaties zelf, met de gemeten uitslag
   ervoor en erna. Eén van de schedulergronden bleek bij nameting ONJUIST, en
   dat staat bij M63-12.

   WAAROM HET TWEEDE BLOK OP 17 BEGINT EN NIET OP 12. Het pakket dat de drie
   SEO- en publicatieklassen deed, heeft op dezelfde dag gemeten welke ids de
   ANDERE tak gebruikte en zijn eigen nummers opgeschoven. Twee takken die
   dezelfde ids aan verschillende mutaties geven, laten de uitslag twee keer
   hetzelfde id afdrukken en maken van een samenvoeging een inhoudelijk besluit
   in plaats van een tekstuele. Die afstemming is de reden dat dit bestand
   zonder inhoudelijke keuze kon worden samengevoegd.

   WAAROM DIT EEN APART BESTAND IS. `scripts/mutatieproef.mjs` is het HARNAS en
   `scripts/qa/mutatie-aanvullingen.mjs` draagt de aanvullingen van een eerdere
   ronde. Een derde lijst naast twee bestaande zou precies de versnippering
   opleveren die §7 verbiedt; daarom staat hier UITSLUITEND data, in exact de
   vorm die het harnas al leest, en wordt hij met één import aangesloten.

   DE REGEL BIJ ELKE MUTATIE: de `van`-tekst is op 3 december 2026 LETTERLIJK
   in de gecommitte bron teruggevonden, met `grep -n`. Een verlopen anker leest
   in de uitslag als een OVERLEVER — dus als een gat in de toetsen — en stuurt
   de aandacht naar de verkeerde kant. Dat is in dit project al één keer
   gebeurd (B08) en het staat in `mutatie-aanvullingen.mjs` beschreven.
   ========================================================================== */

export const KLASSEN_63 = [
  /* ====================================================================== 1
     AFNAME EN TERUGLEVERING — §63 noemt ze apart, en dat is geen formaliteit:
     bij een afnamebeperking kun je niet uitbreiden, bij een terugleverbeperking
     kun je je opwek niet kwijt. Een verkoper die op één vlag filtert, belt de
     helft verkeerd.

     DEZE MUTATIE VOEGT DE TWEE SAMEN: de terugleverstand wordt die van de
     afname. Een rapportage leest dan voor beide richtingen dezelfde beperking,
     en dat is precies de fout die §13 verbiedt. */
  {
    id: 'M63-01', groep: 'kritiek', bundels: ['capaciteitstand', 'capaciteit'],
    waarom: 'afname en teruglevering worden tot ÉÉN stand samengevoegd — §13 verbiedt dat',
    bestand: 'scripts/rapport/capaciteit/index.mjs',
    /* HET ANKER STAAT OP DE TERUGLEVERINGSREGEL, en dat is een CORRECTIE op
       mijn eerste poging. Die zette een TWEEDE `beperkt_teruglevering` direct
       na `beperkt_afname` — maar in een objectliteral wint de LAATSTE sleutel,
       en de oorspronkelijke regel staat erna. De mutatie deed dus niets en
       overleefde om die reden, niet omdat de toetsen een gat hadden. Een
       no-op-mutatie leest in de uitslag als een gat in de toetsen en stuurt de
       aandacht naar de verkeerde kant.

       HERANKERD op 3 december 2026. De oude ankerregel was:

           beperkt_teruglevering: Object.keys(teruglevering).length ? beperkend(teruglevering) : null,

       Die bestaat niet meer: `beperkend()` en de `Object.keys(...).length`-
       drempel zijn vervangen door `beperktUitKleuren()`, omdat beide GRIJS
       ("onvoldoende data over dit gebied") als "geen beperking" lazen. Het
       anker viel daardoor op NUL treffers, en `oplevering-consistentie.test.mjs`
       heeft dat gemeld in plaats van het als overlever te laten doorgaan —
       precies waarvoor die haak bestaat. */
    van: '    beperkt_teruglevering: beperktUitKleuren(teruglevering),',
    naar: '    beperkt_teruglevering: beperktUitKleuren(afname),',
  },

  /* ====================================================================== 2
     NETVLAKKEN — regionaal (MIDDENSPANNING_RNB) en landelijk
     (HOOGSPANNING_TENNET) zijn twee verschillende gesprekken met twee
     verschillende partijen. Deze mutatie gooit het netvlak weg en zet elke
     stand onder één sleutel; de scheiding van §13 verdwijnt dan stil. */
  {
    id: 'M63-02', groep: 'kritiek', bundels: ['capaciteitstand', 'capaciteitspreiding'],
    waarom: 'de twee netvlakken worden onder één sleutel geplat — §13 verbiedt dat',
    bestand: 'scripts/rapport/capaciteit/index.mjs',
    van: '      if (v.netvlak) uit[v.netvlak] = v.status?.kleur || null;',
    naar: "      if (v.netvlak) uit.NETVLAK = v.status?.kleur || null;",
  },

  /* ====================================================================== 2b
     GRIJS IS GEEN RUIMTE — de duurste bevinding van ronde 3.

     Kleurcode -1 (GRIJS) betekent in de bron letterlijk "Er is onvoldoende of
     onvoldoende kwalitatieve data over dit gebied beschikbaar". De oude
     afleiding gaf daarop `false`, en `false` leest door de hele keten als
     "geen beperking": een kerncijfertegel "afname ruimte", het leadsignaal
     `congestie_geen_beperking` met herkomst GEMETEN, en een spreiding die het
     gebied bij `ruimte` telde. Een geruststelling over een gebied waarover de
     bron niets zegt.

     Gevonden door een onafhankelijke review op 3 december 2026, met vier
     groene suites eromheen: de toetsen gebruikten de kleur `GROEN`, die de
     bron niet kent, en GRIJS kwam in de hele testmap niet voor.

     DEZE MUTATIE DRAAIT DE REPARATIE TERUG. Zij zet de niet-gemeten tak om in
     `false`, oftewel exact het oude gedrag. Blijft zij leven, dan is de
     bewaking weg en kan de bevinding stil terugkomen. */
  {
    id: 'M63-09', groep: 'kritiek', bundels: ['capaciteitstand', 'capaciteitspreiding'],
    waarom: 'een niet-gemeten gebiedsstand (GRIJS of leeg) leest weer als "ruimte" in plaats van als niet vastgesteld',
    bestand: 'scripts/rapport/capaciteit/index.mjs',
    van: '  if (waarden.some((k) => !KLEURNAAM_GEMETEN.has(k))) return null;',
    naar: '  if (waarden.some((k) => !KLEURNAAM_GEMETEN.has(k))) return false;',
  },

  /* ====================================================================== 3
     RAPPORTAGENIVEAUS — de poort van niveau 3. Zonder deze poort levert de
     route een businesscase van niveau 1 uit alsof het een businesscase was:
     bedragen die op niets rusten. Dat is precies de val die bij het bouwen van
     deze route is gevonden — `businesscase()` WEIGERT niet, hij degradeert. */
  {
    id: 'M63-03', groep: 'kritiek', bundels: ['niveaus'],
    waarom: 'de niveaupoort van de businesscase gaat uit: een dossier op niveau 1 krijgt bedragen',
    bestand: 'api/rapport/intern-niveaus.js',
    van: '  if (bc.niveau < NIVEAU.BUSINESSCASE) {',
    naar: '  if (false) {',
  },

  /* ====================================================================== 4
     RAPPORTAGENIVEAUS, tweede invariant: de OVERGANGEN. `mag()` toetst de
     voorwaarde uit de tabel; zet die uit en een dossier springt van
     RAPPORTAGE_VERSTREKT naar OFFERTE_IN_VOORBEREIDING zonder gegevens, zonder
     businesscase en zonder de twee reviews. */
  {
    id: 'M63-04', groep: 'kritiek', bundels: ['niveaus', 'niveauketen'],
    waarom: 'de VOORWAARDE bij een overgang wordt niet getoetst: een dossier springt naar de '
      + 'offerte zonder businesscase en zonder de twee reviews',
    bestand: 'api/rapport/niveaus.js',
    /* HET ANKER STAAT OP DE VOORWAARDE, en dat is een CORRECTIE op mijn eerste
       poging. Die zette `if (!Object.hasOwn(GESPREK, String(naar)))` op
       `if (false)` — dat schakelt alleen de controle op een ONBEKENDE
       standnaam uit, niet de overgangstabel. Een onbekende naam valt dan door
       naar de tabellookup en krijgt een andere melding; het gedrag dat §9
       beschermt verandert niet. De mutatie overleefde dus omdat zij het
       verkeerde raakte, niet omdat de toetsen een gat hadden.

       Wat §9 werkelijk beschermt, is de VOORWAARDE per overgang: twee reviews
       met een naam voordat er een offerte mag komen, en een vastgelegde
       businesscase voordat het gesprek op BUSINESSCASE_GEREED mag staan. Dáár
       staat het anker nu. */
    van: '  if (regel.voorwaarde) {',
    naar: '  if (false) {',
  },

  /* ====================================================================== 5
     OPPORTUNITY-CLASSIFICATIE — §11 eist zes GESCHEIDEN assen. Deze mutatie
     zet de telling terug naar wat zij vóór 3 december 2026 was: alleen klasse
     en commercieel. De andere vier assen worden dan buiten de kansenmatrix
     onzichtbaar, en de lead zegt ONBEKEND over iets dat bekend is. */
  {
    id: 'M63-05', groep: 'kritiek', bundels: ['kansen', 'leadassen'],
    waarom: 'de telling laat vier van de zes assen vallen; de lead kan ze dan niet dragen',
    bestand: 'scripts/rapport/kansen/matrix.mjs',
    van: '    uit.perTechnisch[k.technisch] = (uit.perTechnisch[k.technisch] || 0) + 1;',
    naar: '    // mutatie: de technische as wordt niet meer geteld',
  },

  /* ====================================================================== 6
     DASHBOARDAUTORISATIE, derde invariant. K17–K19 dekken de grendel van
     `beheer.js`. Deze mutatie haalt de grendel van de ANDERE router op
     hetzelfde pad weg — en dat is precies het gat dat
     `scripts/release/releasebranch.mjs` controle 9 heeft gevonden:
     `app.use(pad, router)` neemt de middleware van een andere router op dat pad
     NIET over, dus het pad lijkt beveiligd en staat open. */
  {
    id: 'M63-06', groep: 'kritiek', bundels: ['niveaus'],
    waarom: 'de niveauroutes worden ZONDER sleutelgrendel gemount; het pad lijkt beveiligd en staat open',
    bestand: 'scripts/dev-server.mjs',
    van: "app.use('/api/intern/beheer', sleutelgrendel(), maakNiveauRoutes({",
    naar: "app.use('/api/intern/beheer', maakNiveauRoutes({",
  },

  /* ====================================================================== 7
     ATTRIBUTIE EN CRM-IDENTIFICATIE — §63 noemt ze apart en zij hangen aan
     hetzelfde veld. `schoonAanvraag()` houdt `herkomst_url` en `campagne` met
     OPZET over, omdat het geen contactgegevens zijn; zonder die twee is er
     geen weg terug van omzet naar acquisitiebron. Deze mutatie haalt ze eruit,
     en dan breekt de attributieketen stil: de lead komt er nog, zonder
     herkomst. */
  {
    /* DE BUNDEL `niveaus` HOORT ERBIJ, en dat is gemeten: `keten` en `privacy`
       lieten deze mutatie overleven. Wat `herkomst_url` werkelijk nameet is
       `api/test/intern-niveaus.test.mjs`, in de beschrijving 'de
       attributieketen sluit tot en met de offerte' — die eist dat de
       vastgelegde overdracht de herkomst van de aanvraag draagt. */
    id: 'M63-07', groep: 'kritiek', bundels: ['keten', 'privacy', 'niveaus'],
    waarom: 'herkomst_url en campagne worden uit de bewaarde aanvraag geschrapt: geen attributie meer',
    bestand: 'api/rapport/opslag.js',
    van: "    'kwalificatie', 'intentie', 'herkomst_url', 'campagne',",
    naar: "    'kwalificatie', 'intentie',",
  },

  /* ====================================================================== 8
     SECRETS — de detectieproef van de secretaudit. §44 eist die proef omdat
     een scan die niets vindt twee dingen kan betekenen: er is niets, of de
     scan werkt niet. Deze mutatie laat de proef ALTIJD slagen; de audit zegt
     dan 'detectie GOED' zonder ooit iets te hebben gevonden, en dat is precies
     het groene vinkje dat niets heeft gemeten. */
  {
    id: 'M63-08', groep: 'kritiek', bundels: ['secretaudit'],
    waarom: 'de detectieproef slaagt altijd: de secretaudit meldt GOED zonder iets te hebben gevonden',
    bestand: 'scripts/release/secretaudit.mjs',
    van: '  return { ok: gemist.length === 0, uitkomsten, gemist };',
    naar: '  return { ok: true, uitkomsten, gemist: [] };',
  },

  /* ====================================================================== 9
     CTA-NULMETING — de klasse die hierna NIET meer onder
     `KLASSEN_63_ONGEDEKT` staat.

     DE GROND DIE DAAR STOND, IS VERVALLEN. Hij luidde: "een mutatie plaatsen in
     een bestand dat tegelijk verandert, levert een uitslag op die niets meet",
     omdat er op 3 december 2026 een gelijktijdige werkstroom in de SEO-laag
     werkte. Dat was een planningsgrond en geen technische, en zij geldt niet
     meer: deze mutatie is in een eigen werkboom geplaatst en nagemeten.

     WAT ZIJ KAPOT MAAKT. `vergelijk()` is de hele grendel onder de
     onveranderlijkheid: hij vindt een bestaand record dat is GEWIJZIGD, en de
     CLI weigert op die uitkomst met exit 1. Zet de vergelijking uit en elk
     bestaand record is stil overschrijfbaar — precies de cirkel die
     `cta-nulmeting.json` moest doorbreken.

     NAGEMETEN OP 4 DECEMBER 2026, op de bundel zelf: met de mutant 7 van de 12
     toetsen groen en 5 rood (waaronder `vergelijk() scheidt BIJGEKOMEN van
     GEWIJZIGD` en `de CLI weigert een bestaand record te overschrijven, met
     exit 1`); zonder de mutant 12 van de 12 groen. De mutant wordt dus
     GEDOOD. */
  {
    id: 'M63-10', groep: 'kritiek', bundels: ['ctanulmeting'],
    waarom: 'de onveranderlijkheid van de CTA-nulmeting valt weg: een bestaand record dat verandert '
      + 'wordt niet meer als GEWIJZIGD gemeld, en de CLI weigert dus niet',
    bestand: 'scripts/seo/cta-nulmeting.mjs',
    van: '    if (stabiel(p) !== stabiel(o)) gewijzigd.push(url);',
    naar: '    if (false) gewijzigd.push(url);',
  },

  /* ===================================================================== 10
     CONVERSIE-INTEGRATIE — dezelfde vervallen grond als bij de CTA-nulmeting.

     DEZE MUTATIE DRAAIT EEN GEMETEN REPARATIE TERUG. De voorwaarde onder de
     droogloopmelding was `!SCHRIJF && !TERUG`. Gevolg: `--terug` zonder
     `--schrijf` drukte een volledige uitslag af, meldde "AANGESLOTEN = 0 van
     448" en raakte geen enkel bestand aan — en dat las als een GESLAAGDE
     terugdraai. De kop van `integreer-conversie.mjs` schrijft erbij dat er in
     deze repository een omkeerbaarheidsproef op is gebaseerd met de verkeerde
     conclusie.

     Blijft deze mutant leven, dan kan die stille no-op terugkomen. Valkuil 12
     omgekeerd: een toets die de REPARATIE vasthoudt in plaats van het defect.

     NAGEMETEN OP 4 DECEMBER 2026: met de mutant 9 van de 10 toetsen groen en 1
     rood (`--terug zonder --schrijf meldt DROOGLOOP en schrijft niets`); zonder
     de mutant 10 van de 10 groen. */
  {
    id: 'M63-11', groep: 'kritiek', bundels: ['conversieintegratie'],
    waarom: 'een terugdraai zonder --schrijf meldt geen DROOGLOOP meer: een volledige uitslag zonder '
      + 'één geschreven bestand leest als een geslaagde terugdraai',
    bestand: 'scripts/seo/integreer-conversie.mjs',
    van: 'if (!SCHRIJF) {\n  console.log(TERUG',
    naar: 'if (!SCHRIJF && !TERUG) {\n  console.log(TERUG',
  },

  /* ===================================================================== 11
     ZOEKINTENTIE, EERSTE KANT — DE KOPPELING NAAR HET REGISTER.

     `intentieVoor()` in `scripts/seo/classificeer.mjs` leest de zoekintentie
     van een route uit `data/seo/nationaal-doel.json`, veld `bezit`. Dat is de
     enige plek waar is vastgelegd welke intentie een route in deze repository
     BEZIT; staat de route er niet, dan valt de afleiding terug op de titel en
     zegt dat in `intentie_bron`.

     DEZE MUTATIE ZET DE OPZOEKING UIT. Alle 64 routes met een registerbezit
     vallen dan terug op hun titel, en `intentie_bron` meldt "deze route staat
     niet in nationaal-doel.json" over routes die er wél in staan. De
     commerciële intentielaag (`lib/commerciele-intentie.mjs`) en de
     conversieparameters van `conversie.mjs` leunen op dat veld.

     NAGEMETEN OP 5 DECEMBER 2026, en de meting is de reden dat er een NIEUWE
     bundel bij hoort. Met de mutant was `classificatie.test.mjs` 20 van 21
     groen — rood op uitsluitend 'het bestand op schijf is gelijk aan een verse
     run van de generator'. Dat is een reproduceerbaarheidstoets: hij vangt
     ELKE wijziging in de generator en zegt niets over de zoekintentie; wie het
     JSON-bestand daarna opnieuw genereert, heeft een groene suite met een
     verbroken koppeling. `commerciele-intentie.test.mjs` (40/40) en
     `conversie.test.mjs` (47/47) bleven groen: zij lezen het gecommitte
     bestand. Op `zoekintentie.test.mjs` is de mutant 2 van 3 groen, rood op
     'elke route die het register BEZIT, draagt die zoekintentie uit dat
     register' (64 van 64 routes afwijkend); zonder de mutant 3 van 3 groen. */
  {
    /* ALLEEN `zoekintentie` IS GEREGISTREERD, en dat is een keuze met een
       grond. `classificatie.test.mjs` wordt óók rood van deze mutant, maar
       uitsluitend op zijn reproduceerbaarheidstoets; die naast de echte bundel
       registreren zou een incidentele rode uitslag tot dekking verheffen. */
    id: 'M63-17', groep: 'kritiek', bundels: ['zoekintentie'],
    waarom: 'de zoekintentie wordt niet meer uit nationaal-doel.json gelezen: 64 routes krijgen de '
      + 'titel als intentie en melden dat zij niet in het register staan',
    bestand: 'scripts/seo/classificeer.mjs',
    van: '  const bezit = bezitPerRoute.get(route);',
    naar: '  const bezit = null;',
  },

  /* ===================================================================== 12
     ZOEKINTENTIE, ANDERE KANT — EEN INTENTIE DIE NIEMAND HEEFT VASTGELEGD.

     Een koppeling heeft twee kanten, en de tweede is hier de gevaarlijkere:
     niet "het register wordt niet gelezen" maar "er komt een intentie uit
     terwijl het register zwijgt". Deze mutatie geeft elke route zonder
     registerpost een verzonnen bezit, mét het register als `intentie_bron`.
     384 pagina's dragen dan een zoekintentie die nergens is vastgelegd en
     noemen een bron die er niets over zegt.

     NAGEMETEN OP 5 DECEMBER 2026: op `zoekintentie.test.mjs` 2 van 3 groen,
     rood op 'een route die het register NIET bezit, valt terug op de titel en
     zegt dat'; de eerste toets bleef groen — de twee armen van de koppeling
     vangen dus werkelijk verschillende fouten. `classificatie.test.mjs` was
     20 van 21 (opnieuw alleen de reproduceerbaarheidstoets). Zonder de mutant
     3 van 3 groen. */
  {
    id: 'M63-18', groep: 'kritiek', bundels: ['zoekintentie'],
    waarom: 'een route zonder vastgelegde zoekintentie krijgt er stil een, met nationaal-doel.json '
      + 'als bron erbij — een verzinsel met een bronvermelding',
    bestand: 'scripts/seo/classificeer.mjs',
    van: '  const bezit = bezitPerRoute.get(route);\n  if (bezit) {',
    naar: "  const bezit = bezitPerRoute.get(route) || 'zakelijke energie';\n  if (bezit) {",
  },

  /* ===================================================================== 13
     GEOGRAFISCHE KOPPELINGEN — GEMEENTE NAAR NETBEHEERDER.

     `netbeheerderVoor()` in `scripts/rapport/netbeheerder-intelligence.mjs` is
     de koppeling van een gemeentecode naar de netbeheerder, en zij draagt één
     grendel die alle afnemers overnemen: bij zekerheid VERDEELD mag GEEN
     netbeheerder als DE netbeheerder van die gemeente worden genoemd. De kop
     van die module schrijft erbij waarom: dan mag er ook geen 'bij uw
     netbeheerder kunt u X aanvragen' in een rapport staan.

     DEZE MUTATIE HAALT DIE GRENDEL WEG. Een verdeelde gemeente krijgt dan de
     grootste netbeheerder als DE netbeheerder, met `lokaal` gevulde
     transportvormen erbij — een gesprek met de verkeerde partij, aangeboden
     als vastgesteld.

     DE BUNDEL IS NAGEMETEN EN NIET AFGELEID, want de laag heeft meerdere
     afnemers en dat was de vastgelegde grond waarom deze klasse ongedekt
     stond. Gemeten op 5 december 2026 met de mutant geplaatst:
       netbeheerder-intelligence.test.mjs   69 van 70 groen → VANGT HEM
                                            ('bij zekerheid VERDEELD mag GEEN
                                            netbeheerder als DE netbeheerder
                                            worden genoemd')
       net01-drie-afnemers.test.mjs         14 van 14 groen → vangt hem niet
       transportvormen-gebiedsstand.test.mjs 12 van 12 groen → vangt hem niet
     Zonder de mutant: 70 van 70 groen. Wie de twee andere bundels had
     geregistreerd, had een overlever gekregen die als gat in de toetsen leest. */
  {
    id: 'M63-19', groep: 'kritiek', bundels: ['netbeheerderafleiding'],
    waarom: 'de grendel op zekerheid VERDEELD valt weg: een gemeente met meerdere netbeheerders '
      + 'krijgt er één als DE netbeheerder, met transportvormen als lokaal aanbod',
    bestand: 'scripts/rapport/netbeheerder-intelligence.mjs',
    van: "  const verdeeld = w.zekerheid === 'VERDEELD';",
    naar: '  const verdeeld = false;',
  },

  /* ===================================================================== 14
     PUBLICATIEPOORTEN — DE ALLOWLIST IS HET CONTRACT.

     `scripts/publiek-artefact.mjs` bepaalt wat de statische host uitlevert.
     `isPubliek()` beslist per pad, en voor een pad in een submap is de regel:
     publiek alleen wanneer het EERSTE segment in `PUBLIEKE_MAPPEN` staat. Die
     ene regel houdt `intelligence/`, `data/`, `docs/`, `scripts/`, `api/`,
     `beheer/` en `uitvoer/` buiten. De kop van die module beschrijft de
     meting die eraan voorafging: op 12 oktober 2026 gaf
     `/intelligence/src/kern/db.ts` HTTP 200 en leverde `/data/seo/routes.json`
     2,4 MB routeregister uit.

     DEZE MUTATIE MAAKT ELKE SUBMAP PUBLIEK. Dat is exact de toestand van vóór
     die reparatie, en zij is stil: de site blijft werken.

     DE VASTGELEGDE GROND WAAROM DEZE KLASSE ONGEDEKT STOND, IS WEGGENOMEN EN
     NIET OMZEILD. Zij luidde: de poort leest `railpack.json` en de GEVOLGDE
     boom, en in een wegwerpkopie zonder git-index meet hij iets anders. De
     kopieerstap van `scripts/mutatieproef.mjs` kopieert nu `railpack.json` en
     `docs`, en legt een git-indexspiegel in de kopie: de paden komen uit
     `git ls-files` van de echte boom, de mappenvorm wordt volledig gespiegeld
     en alleen paden die ook in de kopie bestaan komen in de index.

     NAGEMETEN OP 5 DECEMBER 2026 in de werkboom: met de mutant is
     `publiek-artefact.test.mjs` 2 van 4 groen (rood op 'de poort staat op PASS
     over de gevolgde boom' en op 'geen enkel INTERN wortelpad komt in de
     publieke set') en `beheerpoort.test.mjs` 16 van 23. Zonder de mutant 4 van
     4 en 23 van 23 groen. */
  {
    id: 'M63-20', groep: 'kritiek', bundels: ['publiekartefact', 'beheerpoort'],
    waarom: 'elk pad in een submap wordt publiek: intelligence/, data/, docs/, scripts/, api/, '
      + 'beheer/ en uitvoer/ worden door de statische host uitgeleverd',
    bestand: 'scripts/publiek-artefact.mjs',
    van: "  if (pad.includes('/')) return PUBLIEKE_MAPPEN.includes(pad.split('/')[0]);",
    naar: "  if (pad.includes('/')) return true;",
  },

  /* ===================================================================== 15
     PUBLICATIEPOORTEN, HET MECHANISME — HET PAD UITSLUITEN IS NIET DE INHOUD
     UITSLUITEN.

     `railpackExclude()` zet per intern wortelpad twee posten in de lijst: het
     pad zelf en, als het een map is, `<map>/**`. Zonder die tweede post staat
     de map in de uitsluitlijst en worden de bestanden eronder alsnog in de
     bouwcontext gezet. De lijst leest dan als bescherming die er niet is —
     dezelfde fout die `scripts/release/beheerpoort.mjs` bij de maprecursie
     beschrijft.

     DEZE MUTATIE IS APART GEREGISTREERD OMDAT ZIJ EEN ANDERE BUNDEL VRAAGT, en
     dat is gemeten en niet aangenomen. Op 5 december 2026 met de mutant
     geplaatst:
       publiek-artefact.test.mjs   2 van 4 groen → VANGT HEM (controle 4 van de
                                   poort en 'elke interne MAP wordt met haar
                                   inhoud uitgesloten')
       beheerpoort.test.mjs        23 van 23 groen → VANGT HEM NIET; die bundel
                                   plant de maprecursie in een eigen
                                   railpack-bron en raakt de generator niet
     Zonder de mutant: 4 van 4 groen. */
  {
    id: 'M63-21', groep: 'kritiek', bundels: ['publiekartefact'],
    waarom: 'de maprecursie verdwijnt uit de uitsluitlijst: de interne map staat erin, de bestanden '
      + 'eronder belanden alsnog in de bouwcontext',
    bestand: 'scripts/publiek-artefact.mjs',
    van: '    if (isMap(p)) uit.push(`${p}/**`);',
    naar: '    if (false) uit.push(`${p}/**`);',
  },

  /* ===================================================================== 12
     SCHEDULER — DRIE MUTANTEN, EN DE GROND OM ZE BUITEN TE LATEN IS WEERLEGD.

     DE OUDE GROND, LETTERLIJK: "die dekking bestaat dus, maar buiten deze
     centrale set; samenvoegen vraagt dat het harnas een tweede werkmapvorm
     leert." Dat is op 5 december 2026 NAGEMETEN en het is niet waar.

     WAT ER IS GEMETEN. De wegwerpkopie van `scripts/mutatieproef.mjs` —
     dezelfde kopieerstap, letterlijk overgenomen: `scripts`, `api`, `data`,
     `aanvraag`, `beheer`, `vibe`, `package.json`, de vier paginamappen, de
     wortelpagina's, en `node_modules` als symlink — en daarin
     `node --test scripts/sync/scheduler/test/storingen.test.mjs`. Uitslag:
     20 van de 20 groen in 5,8 s, exitcode 0.

     WAAROM HET HARNAS NIETS HOEFT TE LEREN. De schedulertoetsen maken hun
     werkmap ZELF, met `mkdtempSync(join(tmpdir(), 'sync-storing-'))`. Zij
     hebben geen `.sync/` in de boom nodig en geen git-index; wat zij van de
     repository lezen — `data/`, `scripts/` en `api/` — staat al in de kopie.
     De grond was een aanname over het harnas en geen meting ervan. Dat is de
     tweede keer in deze week dat een bewijsveld ouder bleek dan de code.

     DE DRIE MUTANTEN ZIJN DIE UIT `storingen.test.mjs`, in zijn eigen woorden:
     "Haal in `afgeleide.mjs::voerAfgeleideUit()` de `try` weg, of schrijf
     `actueel.json` vóór de bevestiging in plaats van erna, en deze toets wordt
     rood." Zij staan hier in exact die drie vormen. */
  {
    /* ACTUEEL.JSON VÓÓR DE BEVESTIGING. De drietrap van §37 is stageren →
       bevestigen → aanwijzen; deze mutatie wijst AAN bij het stageren. Dan
       wordt elke half weggeschreven momentopname meteen de actuele, en dat is
       precies het geval dat de bevestiging bestaat om tegen te houden.

       NAGEMETEN OP 5 DECEMBER 2026: zonder de mutant 20/20 groen; met de
       mutant 16/20, rood op 'een halve momentopname op schijf wordt NIET
       bevestigd', 'een momentopname met een andere inhoud dan de verwachte
       hash wordt verworpen', 'ONDERBROKEN tussen stageren en bevestigen' en
       'EEN ECHT AFGEBROKEN PROCES midden in een afgeleide laag'. */
    id: 'M63-12', groep: 'kritiek', bundels: ['schedulerstoringen'],
    waarom: 'de aanwijzing `actueel.json` wordt bij het STAGEREN gezet in plaats van na de '
      + 'bevestiging: een halve of omgewisselde momentopname wordt meteen de actuele',
    bestand: 'scripts/sync/scheduler/afgeleide.mjs',
    van: '  return { pad, hash, bytes: Buffer.byteLength(tekst) };',
    naar: "  schrijfAtomisch(join(laagmap(o, laag), 'actueel.json'), `${JSON.stringify({ laag, hash })}\\n`);\n"
      + '  return { pad, hash, bytes: Buffer.byteLength(tekst) };',
  },
  {
    /* DE HASHVERGELIJKING UIT. De bevestiging leest de gestageerde bytes TERUG
       en hasht ze opnieuw; dat is de enige stap die een omgewisselde
       momentopname kan tegenhouden — geldige JSON, compleet, en van een andere
       berekening. Zonder die vergelijking bevestigt de drietrap een aanname.

       NAGEMETEN OP 5 DECEMBER 2026: zonder 20/20, met 19/20, rood op 'een
       momentopname met een andere inhoud dan de verwachte hash wordt
       verworpen'. */
    id: 'M63-13', groep: 'kritiek', bundels: ['schedulerstoringen'],
    waarom: 'de bevestiging vergelijkt de herberekende hash niet meer met de verwachte: een '
      + 'omgewisselde of afgekapte momentopname wordt alsnog de actuele',
    bestand: 'scripts/sync/scheduler/afgeleide.mjs',
    van: '  if (!inhoud?.hash || herberekend !== inhoud.hash || (verwachteHash && verwachteHash !== herberekend)) {',
    naar: '  if (false) {',
  },
  {
    /* EEN GOOIENDE BEREKENING DIE GELUKT HEET. `voerAfgeleideUit()` vangt de
       fout en geeft `ok: false`; de aanroeper laat de cyclus daarop mislukken.
       Zet die ene waarde op `true` en een laag die halverwege omviel meldt
       succes — met `momentopname: null` erbij, dus de lezer krijgt een geslaagde
       laag zonder inhoud.

       NAGEMETEN OP 5 DECEMBER 2026: zonder 20/20, met 18/20, rood op 'een
       berekening die gooit laat de vorige momentopname de actuele' en 'een
       geografische laag zonder gemeenteregister mislukt met een reden'. */
    id: 'M63-14', groep: 'kritiek', bundels: ['schedulerstoringen'],
    waarom: 'een afgeleide laag waarvan de berekening gooit, meldt ok:true: de cyclus blijft groen '
      + 'terwijl er geen momentopname is',
    bestand: 'scripts/sync/scheduler/afgeleide.mjs',
    van: '      laag, ok: false, waarom: String(e.message || e), duur_ms: Date.now() - t0,',
    naar: '      laag, ok: true, waarom: String(e.message || e), duur_ms: Date.now() - t0,',
  },

  /* ===================================================================== 12
     DEPENDENCY GRAPH — DE BUNDEL DIE DE HELE KETEN DRAAIT, BESTAAT NU.

     DE OUDE GROND, LETTERLIJK: "een MUTATIE op de graaf zou een andere vraag
     stellen — vangen de toetsen een verbroken schakel — en dat vraagt eerst
     een bundel die de hele keten draait. Die bestaat nog niet." Die grond was
     JUIST en is op 5 december 2026 weggenomen:
     `scripts/sync/scheduler/test/echte-keten.test.mjs` draait de keten over
     alle twaalf schakels van §11 via `cli.mjs echte-keten --json`, in een
     kindproces, met nul verzoeken naar buiten.

     WAT EEN GRAAFMUTATIE STIL SLOOPT, en waarom geen bestaande toets dat zag.
     De HERBEREKENING van een rapportage loopt niet via de graaf:
     `verwerkBron()` gebruikt `geraakteRapportages(index, bron)` en die leest de
     bronnen die een PROFIEL declareert. De graaf levert iets anders —
     `invalidatieplan()` haalt er zijn DATASETS, MODULES en HERBOUWSTAPPEN uit.
     Verdwijnt de rand bron → module, dan blijft elke rapportage netjes
     herberekenen, blijft elke cyclus GROEN, en meldt het invalidatieplan dat
     deze bron geen enkele module raakt. Dan rebuildt niemand de gegenereerde
     pagina's en wordt er niets rood.

     DAAROM MEET DE BUNDEL EEN KOPPELING EN GEEN LIJST. De eis is niet "de
     graaf noemt locatieprofiel" maar: de graaf noemt de module WAARIN DE
     WAARDE IS AANGEKOMEN. Schakel 7 van de ketenproef leest de nieuwe
     gemeentenaam uit een module van het samengestelde rapport; schakel 5 leest
     wat de graaf over diezelfde bron zegt. Lopen die twee uiteen, dan is er een
     verbroken schakel. */
  {
    /* DE FEITENROUTE VAN EEN BESTANDSBRON. `bestuurlijke_gebieden` loopt niet
       via een adapter maar via `lokaleBronnen()`; deze regel is de brug van een
       DATASET naar een FEIT en daarmee naar een MODULE. Gemeten zonder mutant:
       de bron hangt aan `locatieprofiel` en `samenvatting`, beide uitsluitend
       via het feit `geoBron` en niet via een dataset. Valt de brug weg, dan
       raakt deze bron volgens de graaf NUL modules.

       NAGEMETEN OP 5 DECEMBER 2026: zonder de mutant 28/28 groen; met de mutant
       26/28, rood op 'geen enkele schakel is een GAT' (schakel 5
       cache-invalidatie wordt GAT) en op 'de module waarin de nieuwe
       gemeentenaam staat, staat in het invalidatieplan'. */
    id: 'M63-15', groep: 'kritiek', bundels: ['ketenbundel'],
    waarom: 'een BESTANDSbron verliest zijn weg naar een feit en dus naar een module; het '
      + 'invalidatieplan meldt dan dat de bron niets raakt terwijl de waarde wel in het rapport '
      + 'verschuift — en niemand hergenereert de pagina\'s',
    bestand: 'scripts/sync/graaf.mjs',
    van: '        if (pad && eigenDatasets.includes(pad)) {',
    naar: '        if (false) {',
  },
  {
    /* DE MODULEHECHTING ZELF. Dit is de bredere variant: geen enkele bron
       krijgt nog een module, langs welke van de twee wegen ook. Hij staat
       NAAST M63-15 en niet in plaats daarvan, want zij raken twee verschillende
       stukken code: M63-15 de brug dataset → feit voor bestandsbronnen,
       M63-16 de toewijzing feit/dataset → module.

       NAGEMETEN OP 5 DECEMBER 2026: zonder 28/28, met 26/28, rood op dezelfde
       twee beweringen. */
    id: 'M63-16', groep: 'kritiek', bundels: ['ketenbundel'],
    waarom: 'geen enkele bron krijgt nog een module toegewezen: elk invalidatieplan is leeg en de '
      + 'hele herbouwketen wordt stil nooit meer gemeld',
    bestand: 'scripts/sync/graaf.mjs',
    van: '      if (!raak.length && !viaDataset.length) continue;',
    naar: '      if (true) continue;',
  },
];

/**
 * De bundels die deze mutaties vangen.
 *
 * ELKE BUNDEL IS NAGEMETEN. Een mutatie registreren bij een bundel die hem
 * niet vangt, levert een overlever op die als gat in de toetsen leest — en dan
 * gaat de aandacht naar de verkeerde kant.
 */
export const KLASSEN_63_BUNDELS = {
  /* GEMETEN: `machineleesbareStand()` komt voor in `naden.test.mjs` en in
     `spreiding.test.mjs`. De NADEN-toets is de bundel die de twee richtingen
     en de twee netvlakken pint; de spreidingstoets rekent erop. Beide worden
     geregistreerd, want een mutatie die maar één van de twee rood maakt, is
     nog steeds gevangen — en wie de bundel te smal kiest, krijgt een
     overlever die als gat leest. */
  /* DE BUNDEL DIE DE STAND WERKELIJK NAMEET, en zij is op 3 december 2026
     ERBIJ GEKOMEN omdat M63-01 en M63-02 in een volle ronde ALSNOG overleefden.
     Ik had de twee toetsen geschreven en apart bewezen dat zij de mutaties
     vangen — maar het nieuwe bestand nooit als BUNDEL geregistreerd. Het
     harnas draaide dus `naden` en `spreiding`, en die meten wat zij altijd
     meetten.

     Dat is de derde keer in deze ronde dat een overlever niets zei over de
     toetsen en alles over mijn registratie. Vandaar deze toets in het harnas
     zelf: `scripts/test/oplevering-consistentie.test.mjs` eist nu dat elke
     bundel van elke mutatie bestaat. */
  capaciteitstand: 'scripts/rapport/capaciteit/test/machineleesbare-stand.test.mjs',
  capaciteit: 'scripts/rapport/capaciteit/test/naden.test.mjs',
  capaciteitspreiding: 'scripts/rapport/capaciteit/test/spreiding.test.mjs',
  niveaus: 'api/test/intern-niveaus.test.mjs',
  niveauketen: 'api/test/niveauketen.test.mjs',
  kansen: 'scripts/rapport/test/kansen.test.mjs',
  leadassen: 'api/test/lead-assen.test.mjs',
  privacy: 'scripts/qa/privacy/test/keten-privacy.test.mjs',
  secretaudit: 'scripts/release/test/secretaudit.test.mjs',
  /* DE TWEE SEO-BUNDELS, en beide zijn op 4 december 2026 nagemeten door de
     mutant te PLAATSEN en de bundel te draaien — niet door de code te lezen.
     Zie de toelichting bij M63-10 en M63-11 voor de getallen. */
  ctanulmeting: 'scripts/seo/test/cta-nulmeting.test.mjs',
  conversieintegratie: 'scripts/seo/test/integratie-duurzaamheid.test.mjs',

  /* ---------------------------------------------------------------------------
     DE DRIE BUNDELS VAN 5 DECEMBER 2026 — bij de klassen ZOEKINTENTIE,
     GEOGRAFISCHE KOPPELINGEN en PUBLICATIEPOORTEN.

     `zoekintentie` en `publiekartefact` zijn NIEUW, en alleen omdat er geen
     bundel bestond die de mutatie op de eigenschap zelf ving: de zoekintentie
     werd alleen zijdelings geraakt door een reproduceerbaarheidstoets, en de
     publicatiepoort had geen eigen bundel. `netbeheerderafleiding` en
     `beheerpoort` zijn BESTAANDE bundels; bij die twee is alleen de
     registratie bijgekomen.

     Alle vier zijn nagemeten door de mutant te PLAATSEN en de bundel te
     draaien. De getallen staan bij de mutaties M63-17 tot en met M63-21. */
  zoekintentie: 'scripts/seo/test/zoekintentie.test.mjs',
  netbeheerderafleiding: 'scripts/rapport/test/netbeheerder-intelligence.test.mjs',
  publiekartefact: 'scripts/test/publiek-artefact.test.mjs',
  beheerpoort: 'scripts/release/test/beheerpoort.test.mjs',
  /* DE TWEE BUNDELS VAN DE SCHEDULERLAAG, en beide zijn op 5 december 2026
     nagemeten IN DE WEGWERPKOPIE van het harnas en niet alleen in de werkboom.
     Dat onderscheid doet ertoe: de grond om deze klassen buiten te laten was
     een aanname over die kopie.

       schedulerstoringen  20/20 groen in 5,8 s, exitcode 0
       ketenbundel         28/28 groen in 13,7 s, exitcode 0

     De schedulertoetsen maken hun werkmap zelf onder `tmpdir()`; zij hebben
     geen `.sync/` in de boom en geen git-index nodig. Daarom hoefde de
     kopieerstap van het harnas niets te leren. */
  schedulerstoringen: 'scripts/sync/scheduler/test/storingen.test.mjs',
  ketenbundel: 'scripts/sync/scheduler/test/echte-keten.test.mjs',
};

/* ============================================================================
   DE KLASSEN DIE NOG NIET GEDEKT ZIJN, EN WAAROM
   ----------------------------------------------------------------------------
   §63 eist dat iedere overgeslagen of niet-detecteerbare mutatie AFZONDERLIJK
   wordt gerapporteerd. Dat geldt ook voor een klasse waarvoor nog geen mutatie
   bestaat; anders leest '11 van de 18' als een percentage zonder noemer.

   Deze lijst staat in de code en niet in een document, zodat de mutatieproef
   hem zelf kan afdrukken en hij niet stil veroudert.
   ========================================================================== */
export const KLASSEN_63_ONGEDEKT = [
  /* ========================================================================
     CTA-NULMETING EN CONVERSIE-INTEGRATIE STAAN HIER NIET MEER.
     ------------------------------------------------------------------------
     Hun grond was: "daar werkte op 3 december 2026 een gelijktijdige
     werkstroom; een mutatie plaatsen in een bestand dat tegelijk verandert,
     levert een uitslag op die niets meet." Dat is een PLANNINGSGROND en geen
     technische, en zij is vervallen: M63-10 en M63-11 zijn in een eigen
     werkboom geplaatst, op hun bundel gedraaid en teruggedraaid, en beide
     worden GEDOOD. De getallen staan bij de mutaties zelf.

       OP 5 DECEMBER 2026 ZIJN ER VIJF AFGEGAAN: SCHEDULER, DEPENDENCY GRAPH,
       ZOEKINTENTIE, GEOGRAFISCHE KOPPELINGEN en PUBLICATIEPOORTEN.
       ------------------------------------------------------------------------
       Hun gronden zijn weggenomen en niet omzeild, en elk van de vijf is met
       een GEPLAATSTE mutant nagemeten; de uitslagen staan bij de mutaties
       zelf. Twee pakketten deden dat parallel — het eerste de twee
       schedulerklassen, het tweede de drie SEO- en publicatieklassen.

     deze lijst halen is alleen eerlijk nadat de mutatieproef over die klasse
     is gedraaid en de mutant dood is — niet omdat de reden oud klinkt.
     ==================================================================== */
  /* DEZE LIJST IS OP 5 DECEMBER 2026 LEEG GEWORDEN, en dat is een uitkomst en
     geen opruiming.

     Twee pakketten liepen die dag parallel. Het ene nam de gronden van
     SCHEDULER en DEPENDENCY GRAPH weg (M63-12 t/m M63-16), het andere die van
     ZOEKINTENTIE, GEOGRAFISCHE KOPPELINGEN en PUBLICATIEPOORTEN (M63-17 t/m
     M63-21). Elk haalde zijn eigen klassen hier weg en liet die van de ander
     staan; samengevoegd blijft er niets over.

     DAT IS PRECIES HET SOORT UITSLAG DAT NAGEMETEN HOORT TE WORDEN. Een lege
     lijst betekent `18 - 0 = 18` gedekt, en dat is een bewering over tien
     mutaties die in deze samenvoeging voor het eerst naast elkaar staan. De
     mutatieproef over M63-12 t/m M63-21 is de enige manier om haar te
     controleren; staat één van die tien op OVERLEEFD, dan hoort zijn klasse
     hier terug met die uitslag als grond.

     En de regel hierboven blijft: een klasse uit deze lijst halen is alleen
     eerlijk nadat de mutatieproef over die klasse is gedraaid en de mutant
     dood is — niet omdat de reden oud klinkt. */
];
