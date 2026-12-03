/* ============================================================================
   MUTATIES VOOR DE §63-KLASSEN DIE DE CENTRALE PROEF NOG NIET DEKTE
   ----------------------------------------------------------------------------
   §63 noemt ACHTTIEN klassen waarvoor relevante mutaties moeten worden
   toegevoegd. Gemeten op 3 december 2026 dekte de bestaande set er DRIE:
   licentiepoorten (K13–K15), financiële berekeningen (K16, K22, K23) en
   dashboardautorisatie (K17–K19).

   DIT BESTAND VOEGT ER ACHT TOE, en het noemt aan het eind met evenveel
   nadruk welke zeven klassen nog NIET gedekt zijn en waarom.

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
};

/* ============================================================================
   DE ZEVEN KLASSEN DIE NOG NIET GEDEKT ZIJN, EN WAAROM
   ----------------------------------------------------------------------------
   §63 eist dat iedere overgeslagen of niet-detecteerbare mutatie AFZONDERLIJK
   wordt gerapporteerd. Dat geldt ook voor een klasse waarvoor nog geen mutatie
   bestaat; anders leest '11 van de 18' als een percentage zonder noemer.

   Deze lijst staat in de code en niet in een document, zodat de mutatieproef
   hem zelf kan afdrukken en hij niet stil veroudert.
   ========================================================================== */
export const KLASSEN_63_ONGEDEKT = [
  {
    klasse: 'CTA-nulmeting',
    waarom:
      'de nulmeting ligt in `data/seo/cta-nulmeting.json` en wordt door `scripts/seo/cta-nulmeting.mjs` '
      + 'gemaakt. Een mutatie daarop raakt de SEO-laag, en daar werkte op 3 december 2026 een '
      + 'gelijktijdige werkstroom; een mutatie plaatsen in een bestand dat tegelijk verandert, '
      + 'levert een uitslag op die niets meet.',
  },
  {
    klasse: 'Conversie-integratie',
    waarom: 'zelfde grond als CTA-nulmeting: `scripts/seo/integreer-conversie.mjs` en '
      + '`data/seo/conversie-integratie.json`.',
  },
  {
    klasse: 'Zoekintentie',
    waarom: 'zelfde grond: de zoekintentie zit in de SEO-classificatie '
      + '(`scripts/seo/classificeer.mjs`, `data/seo/paginaclassificatie.json`).',
  },
  {
    klasse: 'Geografische koppelingen',
    waarom:
      'de koppeling gemeente → netbeheerder zit in `netbeheerderVoor()`. Een mutatie daarop is te '
      + 'maken, maar de bundel die hem zou vangen is nog niet vastgesteld: de laag heeft meerdere '
      + 'afnemers en een mutatie zonder nagemeten bundel levert een overlever op die als gat leest.',
  },
  {
    klasse: 'Scheduler',
    waarom:
      'de scheduler draagt zijn EIGEN mutatiecontrole in `scripts/sync/scheduler/test/storingen.test.mjs`: '
      + 'drie mutanten zijn daar geplaatst en teruggedraaid (actueel.json vóór de bevestiging, '
      + 'hashvergelijking uit, gooiende berekening). Die dekking bestaat dus, maar buiten deze '
      + 'centrale set; samenvoegen vraagt dat het harnas een tweede werkmapvorm leert.',
  },
  {
    klasse: 'Dependency Graph',
    waarom:
      'de ketenproef (`scripts/sync/scheduler/ketenproef.mjs`) meet de keten over tien schakels en '
      + 'rapporteert 9 PASS, 1 NAAD, 0 GAT. Een MUTATIE op de graaf zou een andere vraag stellen — '
      + 'vangen de toetsen een verbroken schakel — en dat vraagt eerst een bundel die de hele keten '
      + 'draait. Die bestaat nog niet.',
  },
  {
    klasse: 'Publicatiepoorten',
    waarom:
      '`scripts/publiek-artefact.mjs` is zelf een poort met acht controles en hij staat op PASS met '
      + '865 publieke en 1.220 interne bestanden. Een mutatie erop is zinvol, maar hij leest '
      + '`railpack.json` en de gevolgde boom; in een wegwerpkopie zonder git-index meet hij iets '
      + 'anders dan in de echte boom. Dat vraagt een aanpassing van de kopieerstap van het harnas.',
  },
];
