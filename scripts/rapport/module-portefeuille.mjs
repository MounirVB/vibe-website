/* ============================================================================
   MODULE — DE PORTEFEUILLE
   ----------------------------------------------------------------------------
   De rapportagekant van `portefeuille.mjs`. Die module leest de objectlijst
   van de klant, valideert hem, ontdubbelt op adres en rangschikt; hier wordt
   daarvan een blad gemaakt.

   WAAROM DIT BESTAAT. De typen `portefeuille` en `corporatiebezit` bestonden
   al in het contract en leverden een rapportage op van tien bladen waarin
   stond dat Rotterdam in Zuid-Holland ligt en dat Stedin de netbeheerder is.
   Alle twaalf oplossingen kwamen uit op 'nader te onderzoeken'. Dat is geen
   portefeuillerapportage maar een gemeenterapportage met een ander woord op
   de omslag, en daarmee is zij commercieel onbruikbaar.

   DRIE DINGEN DIE DEZE MODULE NIET DOET.
   1. Zij verzint geen getal. Een totaal dat over minder dan de dekkingsdrempel
      van de panden gaat, draagt geen `som` en wordt hier dus ook niet
      afgedrukt — met de reden erbij.
   2. Zij rangschikt geen pand waarover te weinig bekend is. Een pand met
      alleen een adres is niet laag scorend maar ONGEMETEN, en die twee door
      elkaar halen levert een lijst op waarin de slechtst gevulde regels
      onderaan staan alsof ze de minste kans bieden.
   3. Zij presenteert niets als gemeten. Elk getal op dit blad komt uit het
      bestand van de klant. Dat staat er ook, in de kop van de tabel én in de
      verantwoording.
   ========================================================================== */
import { MODULESTATUS } from './contracten.mjs';
import { PORTEFEUILLESTATUS, DEKKINGSDREMPEL } from './portefeuille.mjs';
/* DE WEERGAVE KOMT UIT DE ZONKERN en wordt hier niet nagebouwd: `kwpGetal()` en
   `kwhGetal()` ronden precies zoals de pandroute dat doet, dus staat er in een
   portefeuillerapportage geen vermogen met een andere nauwkeurigheid dan in de
   rapportage over één pand uit diezelfde lijst. */
import { weergave } from './zon/kern.mjs';

const NAAM = 'Uw portefeuille';
const SLEUTEL = 'portefeuille';
/* De bronnaam zoals de licentiepoort hem moet herkennen. Hij valt onder
   `_gebruiker`: gegevens die de aanvrager zelf heeft aangeleverd dragen geen
   licentie van een registerhouder, dus staan zij niet in RECHTEN. De
   formulering is daarom niet vrij — zij moet op het patroon in BRONSLEUTEL
   passen, anders is dit een bron met een onbekend gebruiksrecht en weigert
   poort L1 het hele document. */
const BRON = 'objectlijst van de aanvrager, door u opgegeven';

/* Hoeveel panden de voorrangstabel toont. Een portefeuille van 400 panden
   volledig afdrukken levert tachtig bladen op die niemand leest; de lijst is
   bedoeld om het GESPREK te openen, en daar zijn de eerste tien genoeg voor.
   Het volledige bestand gaat als CSV mee, en dat staat er ook bij. */
const TOON_PANDEN = 10;

const getal = (n) => new Intl.NumberFormat('nl-NL').format(n);

/* EEN JAARTAL KRIJGT GEEN DUIZENDSCHEIDING. `getal(1920)` levert '1.920', en
   in de kolom bouwjaar stond daardoor '1.920–2.021'. Dat leest als een bedrag
   en niet als een periode. */
const jaartal = (n) => String(Math.round(Number(n)));

function zonderPunt(s) {
  return String(s || '').trim().replace(/\.$/, '');
}

/** De drie totalen, met per totaal de reden als het er niet is. */
function totalenBlok(p) {
  const rijen = [];
  for (const t of Object.values(p.totalen || {})) {
    if (!t) continue;
    if (!t.toonbaar) {
      rijen.push([t.naam, '—', zonderPunt(t.waarom)]);
      continue;
    }
    /* NIET ELK GETAL IS OP TE TELLEN. De som van 114 bouwjaren is 229.000 en
       betekent niets; voor zo'n gegeven zet `portefeuille.mjs` `optelbaar` op
       false en levert alleen gemiddelde, laagste en hoogste. Hier stond
       `getal(Math.round(t.som))` voor alles, en bij het bouwjaar drukte dat
       letterlijk 'undefined jaar' af. */
    if (t.optelbaar === false) {
      const jaarachtig = /jaar/i.test(t.eenheid || '') || /bouwjaar/i.test(t.naam || '');
      const f = jaarachtig ? jaartal : getal;
      rijen.push([
        t.naam,
        `${f(t.laagste)}–${f(t.hoogste)}`,
        `gemiddeld ${f(t.gemiddelde)}, over ${getal(t.n)} van de ${getal(t.van)} panden`,
      ]);
      continue;
    }
    rijen.push([
      t.naam,
      `${getal(Math.round(t.som))} ${t.eenheid}`,
      `opgeteld over ${getal(t.n)} van de ${getal(t.van)} panden, gemiddeld ${getal(t.gemiddelde)} ${t.eenheid}`,
    ]);
  }
  if (!rijen.length) return null;
  return {
    soort: 'tabel',
    kop: 'Wat uw lijst bij elkaar opgeteld laat zien',
    kolommen: ['Gegeven', 'Totaal', 'Waarop dit getal rust'],
    rijen,
    voet:
      `Deze getallen komen uit het bestand dat u heeft aangeleverd; wij hebben ze niet aan een ` +
      `register getoetst. Een totaal dat over minder dan ${Math.round(DEKKINGSDREMPEL * 100)} % van de panden zou gaan, ` +
      'drukken wij niet af: zo\'n som leest als een som over de hele portefeuille terwijl hij ' +
      'dat niet is.',
  };
}

/** De verdelingen — vastgoedtype, energielabel, plaats. */
function verdelingenBlokken(p) {
  const uit = [];
  const titels = {
    vastgoedtype: 'Naar vastgoedtype',
    energielabel: 'Naar energielabel',
    plaats: 'Naar plaats',
  };
  for (const [sleutel, titel] of Object.entries(titels)) {
    const v = p.verdelingen?.[sleutel];
    const posten = v?.reeksen;
    if (!posten || !posten.length) continue;
    const rijen = posten.slice(0, 12).map((x) => [String(x.waarde), getal(x.n)]);
    if (!rijen.length) continue;
    uit.push({
      soort: 'tabel', kop: titel,
      kolommen: [titel.replace('Naar ', '').replace(/^./, (c) => c.toUpperCase()), 'Panden'],
      rijen,
      voet: v.zonder_waarde
        ? `Bij ${getal(v.zonder_waarde)} van de ${getal(v.van)} panden staat dit gegeven niet in uw bestand; die tellen hier niet mee.`
        : undefined,
    });
  }
  return uit;
}

/* ============================================================================
   HET ZONPOTENTIEEL VAN DE HELE LIJST
   ----------------------------------------------------------------------------
   DIT BLOK IS HET COMMERCIËLE GETAL VAN EEN PORTEFEUILLERAPPORTAGE, en het
   stond er niet. De totalentabel hierboven geeft VIERKANTE METERS dak; een
   eigenaar van veertig panden vraagt wat daarop kan. `portefeuille.mjs ·
   zonpotentieel()` rekent dat met dezelfde kern als de pandroute en telt op met
   `somPotentieel()` — elk pand één keer.

   DRIE DINGEN STAAN ER BIJ, EN GEEN ERVAN IS OPSMUK.
   1. DE NOEMER. "over 2 van de 3 panden" — zonder noemer leest een som als een
      som over de hele lijst.
   2. DE ONTDUBBELING. Staat hetzelfde pand twee keer in het bestand, dan telt
      het dak één keer, en dat getal staat erbij. Dat is de belofte die
      `somPotentieel()` afdwingt en die een lezer moet kunnen zien.
   3. DE JAAROPBRENGST BLIJFT WEG ZOLANG ZIJ NIET IS OPGEHAALD. Een CSV draagt
      geen specifieke opbrengst per pand; die komt van PVGIS en per pand. Null
      is hier dus geen nul, en er staat geen kWh-regel in plaats van een regel
      met een nul erin.
   ========================================================================== */
function potentieelBlok(p) {
  const pot = p?.potentieel;
  const som = pot?.som;
  if (!som) return null;

  if (!som.toonbaar) {
    return {
      soort: 'voorbehoud',
      kop: 'Wij kunnen het zonpotentieel van uw lijst nog niet optellen',
      tekst: `${zonderPunt(som.waarom)}. Vult u per pand het dakoppervlak aan, dan rekenen wij het `
        + 'vermogen per pand en tellen wij het op — elk pand één keer, ook wanneer er twee adressen '
        + 'in hetzelfde pand staan.',
    };
  }

  const kwp = weergave.kwpGetal(som.kwp);
  const kwh = weergave.kwhGetal(som.kwh);
  const dubbelOpPand = (p.tellingen?.dubbel_op_pand ?? 0);

  /* ==========================================================================
     HET VELD `bron` IS EEN BRONNAAM EN GEEN BIJSCHRIFT
     --------------------------------------------------------------------------
     GEMETEN DEFECT, 6 december 2026, en de licentiepoort heeft het gevonden.
     Mijn eerste versie zette de NOEMER in `bron`: "over 11 van de 20 panden".
     `gebruikteBronnen()` leest dat veld als de BRON van het gegeven en legt hem
     langs RECHTEN; poort L1 vuurde met "deze bron staat niet in RECHTEN, dus
     zijn gebruiksrecht is niet vastgelegd", twee keer, BLOKKEREND. Gevolg over
     de hele keten: `api/rapport/index.js` weigert de uitgifte bij een
     licentiebevinding, dus kwam elke corporatieaanvraag MET labels uit op
     MISLUKT — "de rapportage kon niet worden opgemaakt".

     DIE POORT HEEFT GELIJK. Een bijschrift in een bronveld is een bron die
     niemand heeft, en precies daarvoor bestaat L1. De noemer hoort in de
     WAARDE, waar een lezer hem bij het getal ziet staan, en de volledige
     verantwoording staat al in de voet van dit blok.

     EN HET WAS NIET ZICHTBAAR IN MIJN EIGEN TOETSEN: die draaiden de
     portefeuilleketen op een lijst ZONDER labels, en dan is de uitkomst van
     deze module te klein om de poort te halen. `test/portefeuille-potentieel.
     test.mjs` draait de licentiepoort nu op een VOLLEDIG gevulde lijst.
     ====================================================================== */
  const noemer = (n) => `over ${getal(n)} van de ${getal((p.panden || []).length)} panden`;
  const regels = [
    {
      label: 'Opgesteld vermogen, bij elkaar',
      waarde: kwp === null
        ? '—'
        : `${getal(kwp)} kWp — ${noemer(som.panden_met_vermogen)}`,
    },
  ];
  if (kwh !== null) {
    regels.push({
      label: 'Jaaropbrengst, bij elkaar',
      waarde: `${getal(kwh)} kWh per jaar — ${noemer(som.panden_met_opbrengst)}`,
    });
  }
  if (som.panden_zonder_waarde.length) {
    regels.push({
      label: 'Panden zonder dakoppervlak',
      waarde: `${getal(som.panden_zonder_waarde.length)} — daarvoor rekenen wij geen vermogen `
        + 'en schatten wij er ook geen',
    });
  }

  return {
    soort: 'kenmerken',
    kop: 'Wat er op uw daken kan',
    regels,
    voet:
      `${som.waarom.charAt(0).toUpperCase()}${som.waarom.slice(1)} `
      + (dubbelOpPand
        ? `${getal(dubbelOpPand)} keer stonden twee adressen in hetzelfde pand; dat dak is één keer `
          + 'geteld. '
        : '')
      + 'Het dakoppervlak komt uit uw eigen bestand en is niet door ons gemeten; '
      + (kwh === null
        ? 'de jaaropbrengst staat er niet, omdat die per pand bij de netbeheerder en de '
          + 'zonnestralingskaart wordt opgehaald en niet uit een oppervlak volgt. '
        : '')
      + 'Een vermogen is geen plan: hoeveel er werkelijk op kan, blijkt per pand uit de '
      + 'dakmeting en de aansluiting.',
  };
}

/** De voorrangstabel. Alleen panden die RANGSCHIKBAAR zijn. */
function voorrangBlok(p) {
  const alle = p.panden || [];
  const rang = alle.filter((x) => x.prioriteit?.rangschikbaar);
  const ongemeten = alle.length - rang.length;

  if (!rang.length) {
    return {
      soort: 'voorbehoud',
      kop: 'Wij kunnen uw panden nog niet op volgorde zetten',
      tekst:
        `Van geen van de ${getal(alle.length)} panden in uw lijst is genoeg bekend om een ` +
        'onderbouwde volgorde te maken. Een pand waarover wij bijna niets weten, is niet het ' +
        'minst kansrijke pand maar het minst gemeten pand, en die twee door elkaar halen levert ' +
        'precies de verkeerde volgorde op. Vult u dakoppervlak, vloeroppervlak, bouwjaar en ' +
        'energielabel aan, dan kan dat wel.',
    };
  }

  const top = rang.slice(0, TOON_PANDEN);
  return {
    soort: 'tabel',
    kop: `De ${top.length === 1 ? 'eerste kandidaat' : `eerste ${getal(top.length)} kandidaten`} uit uw lijst`,
    kolommen: ['#', 'Adres', 'Dak', 'Label', 'Score', 'Waarop de score rust'],
    rijen: top.map((x) => [
      String(x.rang),
      [x.adres?.straat, x.adres?.huisnummer, x.adres?.plaats].filter(Boolean).join(' ') || '—',
      x.kenmerken?.dakoppervlak_m2 != null ? `${getal(x.kenmerken.dakoppervlak_m2)} m²` : '—',
      x.kenmerken?.energielabel || '—',
      `${getal(Math.round(x.prioriteit.score))} / ${getal(x.prioriteit.score_max)}`,
      `${x.prioriteit.basis_pct} % van de weging is gemeten`,
    ]),
    voet:
      'De score is de som van vijf bijdragen — dakoppervlak, energielabel, vloeroppervlak, ' +
      'bouwjaar en het aantal adressen in het pand — elk met een eigen gewicht. Er zit geen ' +
      'vermenigvuldiger achter die u niet kunt terugrekenen. ' +
      (ongemeten
        ? `${getal(ongemeten)} van de ${getal(alle.length)} panden staan NIET in deze volgorde: ` +
          'daarover is te weinig bekend om ze te kunnen rangschikken. Zij zijn niet afgevallen.'
        : 'Alle panden uit uw lijst konden worden gerangschikt.'),
  };
}

/* ============================================================================
   DE TRANSPORTCAPACITEIT OVER DE HELE LIJST
   ----------------------------------------------------------------------------
   WAAROM DIT BLOK ER IS. De voorrangstabel hierboven rangschikt op dak, label,
   vloer, bouwjaar en adressen — alle vijf eigenschappen van het GEBOUW. Geen
   van de vijf zegt of er transport voor is. Gemeten op een portefeuille van
   veertig bedrijfspanden levert dat een nette volgorde op waarin het pand op
   nummer één in een gebied staat waar de teruglevering knelt: het grootste dak
   met het minste perspectief.

   DIT BLOK IS EEN GEBIEDSTELLING EN GEEN AANSLUITINGSUITSPRAAK — §11. Er staat
   "zestien panden staan in een gebied waar de teruglevering knelt", nooit "van
   deze zestien kan de aansluiting niets". Het voorbehoud komt uit de
   capaciteitslaag mee en wordt hier niet herschreven.

   DE TWEE RICHTINGEN STAAN APART — §13 — want het zijn twee verschillende
   gesprekken: beperkte afname gaat over aangevraagd vermogen en een wachtrij,
   beperkte teruglevering over opslag en eigen gebruik.

   HET BLOK VERVALT ALS ER NIETS IS GEMETEN. Een tabel met drie nullen en een
   voorbehoud leest als een bevinding, en dat is het niet.
   ========================================================================== */
function congestieBlok(feiten) {
  const s = feiten?.portefeuille_congestie;
  if (!s || s.status !== 'GEMETEN' || !s.totaal) return null;
  if (!s.gemeten) {
    /* Niets vastgesteld: dan is de REDEN de boodschap en niet de telling. */
    const redenen = (s.niet_vastgesteld || []).slice(0, 3)
      .map((r) => `${getal(r.panden)}× ${r.waarom}`).join('; ');
    return {
      soort: 'voorbehoud',
      kop: 'Over de transportcapaciteit bij uw panden kunnen wij niets zeggen',
      tekst:
        `Van geen van de ${getal(s.totaal)} panden in uw lijst konden wij vaststellen in welk `
        + `congestiegebied het staat. ${redenen ? `${redenen.charAt(0).toUpperCase()}${redenen.slice(1)}. ` : ''}`
        + 'Dat is uitdrukkelijk niet hetzelfde als "er is geen beperking": er is niets gemeten.',
    };
  }

  const r = s.per_richting;
  const rij = (label, k) => [
    label,
    getal(k.beperkt), getal(k.ruimte), getal(k.niet_vastgesteld),
  ];
  const gebieden = (s.gebieden || []).slice(0, 5)
    .map((g) => `${g.naam} (${getal(g.panden)})`).join(', ');

  return {
    soort: 'tabel',
    kop: 'In wat voor gebieden staan uw panden',
    kolommen: ['Richting', 'Knelt', 'Ruimte', 'Niet vastgesteld'],
    rijen: [rij('Afname', r.AFNAME), rij('Teruglevering', r.TERUGLEVERING)],
    voet:
      `Geteld over ${getal(s.totaal)} panden, waarvan er ${getal(s.gemeten)} in een gebied vallen `
      + `dat de netbeheerder noemt. ${s.voorbehoud}`
      + (gebieden
        ? ` De gebieden met de meeste panden: ${gebieden}${(s.gebieden || []).length > 5
          ? ` — en nog ${getal(s.gebieden.length - 5)} andere` : ''}.`
        : '')
      + (s.meerduidig
        ? ` Bij ${getal(s.meerduidig)} ${s.meerduidig === 1 ? 'pand' : 'panden'} valt de gemeente `
          + 'onder meerdere congestiegebieden; dan kiezen wij er geen.'
        : ''),
  };
}

/** Wat er met het bestand zelf mis was. Verzwijgen is hier het duurst. */
function bestandsblok(p) {
  const t = p.tellingen || {};
  const regels = [];
  if (t.geldige_regels != null) regels.push({ label: 'Bruikbare regels', waarde: getal(t.geldige_regels) });
  if (t.afgewezen_regels) regels.push({ label: 'Afgewezen regels', waarde: getal(t.afgewezen_regels) });
  if ((p.dubbelen || []).length) regels.push({ label: 'Samengevoegde dubbelen', waarde: getal(p.dubbelen.length) });
  if (p.adressen != null) regels.push({ label: 'Adressen in totaal', waarde: getal(p.adressen) });
  if (!regels.length) return null;

  const eersteFouten = (p.fouten || []).slice(0, 5);
  return {
    soort: 'kenmerken',
    kop: 'Wat wij van uw bestand hebben gemaakt',
    regels: [
      ...regels,
      /* `melding` is het veld dat portefeuille.mjs vult. Hier stond
         `f.waarom || f.reden || String(f)` — geen van de eerste twee bestaat,
         dus viel het terug op String(f) en drukte '[object Object]' af in een
         klantdocument. Een terugval die een object als tekst afdrukt, is
         erger dan geen terugval: hij maakt van een ontbrekend veld een
         zichtbaar defect. */
      ...eersteFouten.map((f) => ({
        label: f.regel != null ? `Regel ${f.regel}` : 'Bestand',
        waarde: zonderPunt(f.melding || f.waarom || f.code || 'niet bruikbaar, reden niet vastgelegd'),
      })),
      ...((p.fouten || []).length > eersteFouten.length
        ? [{
          label: 'En verder',
          waarde: `nog ${getal(p.fouten.length - eersteFouten.length)} meldingen; die staan voluit in het ` +
            'terugkoppelbestand dat u bij deze rapportage krijgt',
        }]
        : []),
    ],
  };
}

export function portefeuilleModule(feiten) {
  const p = feiten?.portefeuille;

  if (!p) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom:
        'Er is geen objectlijst aangeleverd. Een portefeuillerapportage zonder portefeuille is ' +
        'een gemeenterapportage met een andere omslag.',
    };
  }

  if (p.status === PORTEFEUILLESTATUS.GEWEIGERD || p.status === PORTEFEUILLESTATUS.LEEG) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom: `Wij konden uw objectlijst niet gebruiken: ${zonderPunt(p.waarom)}.`,
    };
  }

  const blokken = [
    {
      soort: 'kenmerken',
      kop: 'Uw portefeuille in één oogopslag',
      regels: [
        { label: 'Panden', waarde: getal((p.panden || []).length) },
        ...(p.adressen != null ? [{ label: 'Adressen', waarde: getal(p.adressen) }] : []),
        ...(p.bestand?.naam ? [{ label: 'Uit bestand', waarde: p.bestand.naam }] : []),
      ],
    },
    totalenBlok(p),
    /* HET POTENTIEEL STAAT ACHTER DE TOTALEN EN VÓÓR DE VERDELINGEN. De totalen
       zeggen hoeveel dak er is; dit blok zegt wat daarop kan. Dat is de volgorde
       waarin een lezer de vraag stelt, en §8 staat het aanpassen van de
       leesvolgorde uitdrukkelijk toe. */
    potentieelBlok(p),
    ...verdelingenBlokken(p),
    voorrangBlok(p),
    /* DE NETZIJDE STAAT ACHTER DE VOORRANGSTABEL, met opzet: de lezer heeft dan
       de volgorde gezien en krijgt er meteen bij wat die volgorde NIET
       meeweegt. Ervoor zou het een losse tabel zijn; erna is het een
       kwalificatie van de volgorde die hij net heeft gelezen. */
    congestieBlok(feiten),
    bestandsblok(p),
    {
      soort: 'voorbehoud',
      kop: 'Waar deze bladen op rusten',
      tekst:
        'Alles op dit blad komt uit de objectlijst die u zelf heeft aangeleverd. Wij hebben die ' +
        'niet aan de Basisregistratie getoetst en er geen dakmeting op gedaan: dat gebeurt pas ' +
        'per pand, in een vervolgrapportage over de panden die u hieruit kiest. Een energielabel ' +
        'uit uw eigen bestand is uw eigen gegeven en mogen wij tonen; een label uit EP-Online ' +
        'niet, en dat halen wij hier dus ook niet op.',
    },
  ].filter(Boolean);

  /* DE CAPACITEITSKAART ERBIJ ZODRA ZIJ IETS HEEFT GELEVERD, en niet eerder:
     haar recht draagt een creditplicht, en een bron die een blad vult zonder
     in de lijst te staan komt langs licentiepoort L1 zonder voorwaardetoets. */
  const bronnen = [BRON];
  if (feiten?.portefeuille_congestie?.status === 'GEMETEN'
      && feiten.portefeuille_congestie.gemeten > 0
      && feiten.portefeuille_congestie.bron) {
    bronnen.push(feiten.portefeuille_congestie.bron);
  }
  /* ==========================================================================
     HET VELD `zon` REIST MEE OP DE MODULE — G-45e6ee0e
     --------------------------------------------------------------------------
     `businesscase.mjs · zonUit()` leest dit veld op de DAKmodule en vindt het
     bij een portefeuille niet, want die module draait daar niet. Door hetzelfde
     veld hier te dragen, is er een niveau-2- en een niveau-3-weg over een
     portefeuille — op het dak dat de eigenaar ZELF heeft aangeleverd, en niet
     op een geschat oppervlak.

     DEZELFDE NAAM EN DEZELFDE VORM, want `zonUit()` leest één veld en kent geen
     twee varianten. Een tweede veldnaam zou daar een tweede tak afdwingen.
     ====================================================================== */
  const mod = { naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.GEREED, blokken, bronnen };
  if (p.potentieel?.zon) mod.zon = p.potentieel.zon;
  return mod;
}
