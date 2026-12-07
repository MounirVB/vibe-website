/* ============================================================================
   LEADMAPPING — van een rapportage naar een lead met herkomst per veld
   ----------------------------------------------------------------------------
   Requirement CRM-02 vraagt zestien verrijkingskenmerken; CRM-03 vraagt dat
   ELK leadveld zijn herkomstklasse draagt. Die twee horen bij elkaar: een
   verrijkt veld zonder herkomst is een bewering, en een verkoper die niet ziet
   of een getal gemeten of afgeleid is, gaat het verkeerd gebruiken.

   DAAROM DRAAGT ELK VELD DRIE DINGEN: de waarde, de herkomstklasse en de bron.
   Dat is precies hetzelfde contract als in een rapportage — het is dezelfde
   waarheid, alleen voor een ander publiek.

   WAT HIER NIET IN ZIT: een score. Leadscoring is CRM-04 en vraagt een
   transparant model dat de directie moet vaststellen; een score verzinnen zou
   precies het soort zwarte doos zijn dat die requirement verbiedt. Wat hier
   wél staat, is de SIGNAALLIJST waarop een score later gebouwd kan worden.
   ========================================================================== */
import { HERKOMSTKLASSE, LEADSTATUS } from '../../scripts/rapport/contracten.mjs';
import { datavolledigheid } from '../../scripts/rapport/kansen/assen.mjs';
import { INTENTIES, intentieVan } from '../../scripts/rapport/intentie.mjs';

const V = (waarde, herkomst, bron) => (
  waarde === null || waarde === undefined || waarde === ''
    ? null
    : { waarde, herkomst, bron: bron || null }
);

/**
 * Bouwt een lead uit een rapportage.
 * @returns {{rapport_id, status, titel, velden: Record<string, {waarde, herkomst, bron}>, signalen: string[]}}
 */
export function naarLead({ rapport_id, aanvraag, contact, rapport, correlatie }) {
  const F = HERKOMSTKLASSE.VASTGESTELD_FEIT;
  const G = HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT;
  const A = HERKOMSTKLASSE.AFGELEID;
  const B = HERKOMSTKLASSE.BEREKEND;
  const I = HERKOMSTKLASSE.INDICATIEVE_SCHATTING;

  const mod = (sleutel) => (rapport?.modules || []).find((m) => m.sleutel === sleutel);
  const regelsVan = (sleutel) => (mod(sleutel)?.blokken || []).flatMap((b) => b.regels || []);
  const regel = (sleutel, patroon) => regelsVan(sleutel).find((r) => patroon.test(r.label || ''));

  const gebouw = regel('gebouwkenmerken', /bouwjaar/i);
  const doel = regel('gebouwkenmerken', /gebruiksdoel/i);
  const opp = regel('gebouwkenmerken', /^oppervlakte/i);
  const dak = regel('dak', /dakoppervlak totaal|plat dakdeel/i);
  const nb = regelsVan('netbeheerder')[0];

  const rekenstap = (mod('dak')?.blokken || []).find((b) => b.soort === 'rekenstap');
  const opbrengst = rekenstap?.stappen?.[rekenstap.stappen.length - 1];

  const velden = {
    /* 1–4 · wie en waarvandaan */
    naam: V(contact?.naam, G),
    email: V(contact?.email, G),
    telefoon: V(contact?.telefoon, G),
    organisatie: V(contact?.organisatie, G),

    /* 5–11 · wat is aangevraagd, en waar het vandaan komt

       HET VELD `rapportagetype` DROEG HET VASTGOEDTYPE. Gemeten op een lead
       uit een paginareis vanaf /netcongestie: er stond "bedrijfspand" in,
       terwijl de bezoeker via een netcongestiepagina binnenkwam en het
       rapportagetype `netcongestieanalyse` was. Een verkoper die op dat veld
       filtert, ziet dus het pandtype en denkt dat het de vraag is.

       Het veld heet nu waar het over gaat, en het ECHTE rapportagetype staat
       er apart naast — samen met de herkomst, de zoekintentie en de campagne.
       Zonder die drie is er geen attributie: §29 van de opdracht vraagt
       expliciet dat de campagneattributie tot in de CRM-leadmapping komt, en
       zij kwam tot de API en niet verder. */
    vastgoedtype: V(aanvraag?.vastgoedtype, G),
    rapportagetype: V(aanvraag?.intentie, G),
    aanvragersrol: V(aanvraag?.rol, G),
    doelstelling: V(aanvraag?.doelstelling, G),
    herkomst_url: V(aanvraag?.herkomst_url, G),
    campagne: V(aanvraag?.campagne, G),
    rapportnummer: V(rapport?.dataversie, F, 'Vibe Report Engine'),

    /* 9–12 · waar gaat het over */
    adres: V(rapport?.adres?.adresregel, F, 'BAG'),
    /* DE POSTCODE APART, NAAST DE ADRESREGEL — en dat is geen dubbeling.
       Gemeten aan de ontvangende leadroute: zij schrijft `postcode` als
       PLANBAAR leadveld weg (`bewaarIntakevelden`), en daar haalt de
       slotmotor het werkgebied uit; zonder postcode geen werkgebied, dus geen
       adviseurs en geen voorgestelde tijden. Uit de adresregel komt hij daar
       niet: die is vrije tekst voor een mens. Hij staat als eigen veld in het
       rapportobject (`adres.postcode`, bag:verblijfsobject, CC0), dus is dit
       een projectie van een gemeten feit en geen ontleding van een string. */
    postcode: V(rapport?.adres?.postcode, F, 'BAG'),
    huisnummer: V(rapport?.adres?.huisnummer, F, 'BAG'),
    huisnummertoevoeging: V(rapport?.adres?.toevoeging, F, 'BAG'),
    /* HET BEDRIJVENTERREIN IS DOOR DE AANVRAGER VERSTREKT en staat daarom op
       `G` en niet op `F`. Dat onderscheid is hier het hele punt: `gemeente`
       hieronder komt uit Bestuurlijke Gebieden en is een vastgesteld feit, de
       terreinnaam is wat iemand heeft ingetypt. Zou hij als feit staan, dan
       zou een verkoper een niet-geverifieerde naam voor een registerwaarde
       aanzien. §64 noemt de bedrijventerreinrapportage als eigen reis, en tot
       5 december 2026 kwam het terrein in geen enkel leadveld terecht. */
    bedrijventerrein: V(aanvraag?.bedrijventerrein, G),
    gemeente: V(rapport?.gemeente?.naam, F, 'Bestuurlijke Gebieden, Kadaster'),
    provincie: V(rapport?.gemeente?.provincie, F, 'Bestuurlijke Gebieden, Kadaster'),
    bag_pand: V(rapport?.pand_id, F, 'BAG'),

    /* 13–16 · wat weten wij van het object */
    bouwjaar: V(gebouw?.waarde, F, gebouw?.bron),
    gebruiksdoel: V(doel?.waarde, F, doel?.bron),
    oppervlakte: V(opp?.waarde, F, opp?.bron),
    netbeheerder: V(nb?.waarde, A, nb?.bron),

    /* aanvullend — alleen wanneer de rapportage ze werkelijk draagt */
    dakoppervlak: V(dak?.waarde, F, dak?.bron),
    opbrengstindicatie: V(opbrengst?.getal, I, 'eigen berekening op basis van PVGIS'),
    matchkwaliteit: V(rapport?.matchkwaliteit, B, 'adresmatch'),
    correlatie: V(correlatie, F, 'API'),
  };

  /* De SIGNALEN waarop later een transparante score gebouwd kan worden. Elk
     signaal is een vaststelling, geen gewicht — het gewicht is een
     directiebesluit (CRM-04). */
  const signalen = [];
  const m = (s) => mod(s)?.status;
  if (m('dak') === 'GEREED') signalen.push('dak_toerekenbaar');
  if (m('dak') === 'GEWEIGERD') signalen.push('dak_niet_toerekenbaar_collectief');
  if (opbrengst?.getal) signalen.push('opbrengstindicatie_beschikbaar');
  if (/kantoor/i.test(String(doel?.waarde || ''))) signalen.push('kantoorfunctie_labelplicht');
  if (rapport?.matchkwaliteit === 'B') signalen.push('adres_niet_eenduidig');
  if (m('praktijkcases') === 'GEREED') signalen.push('referentie_in_de_buurt');
  if (aanvraag?.rol && ['vve_bestuurder', 'corporatie', 'parkmanager', 'gemeente'].includes(aanvraag.rol)) {
    signalen.push('collectieve_beslisser');
  }
  if (rapport?.status === 'ONVOLDOENDE_DATA') signalen.push('onvoldoende_data');

  /* GEBIEDSSIGNALEN. Alle acht signalen hierboven kijken naar een PAND: het
     dak, de opbrengst, het gebruiksdoel, de adresmatch. Gemeten op een lead
     uit een gebiedsrapportage voor Assen: NUL signalen, terwijl dezelfde reis
     vanaf een pandpagina er drie opleverde. Een verkoper die op signalen
     filtert, ziet een gebiedsaanvraag dus helemaal niet — en dat is precies
     de aanvraag van een parkmanager of een gemeente.

     Deze vier kijken naar modules die bij een GEBIED wel vuren. Het blijven
     vaststellingen en geen gewichten; het wegen is een directiebesluit. */
  /* EEN BENOEMD TERREIN IS EEN EIGEN SIGNAAL. Zonder dit signaal is een
     aanvraag over een terrein in de lijst niet te onderscheiden van een
     gewone gemeenteaanvraag — het vastgoedtype zegt `bedrijventerrein`, maar
     een verkoper die op signalen filtert, ziet dat veld niet. Het blijft een
     vaststelling en geen gewicht: of een terrein zwaarder weegt, is een
     directiebesluit (CRM-04). */
  if (aanvraag?.bedrijventerrein) signalen.push('bedrijventerrein_benoemd');
  if (m('gebied') === 'GEREED') signalen.push('gebiedsprofiel_beschikbaar');
  if (m('initiatieven') === 'GEREED') signalen.push('lokale_initiatieven_gevonden');
  if (m('infrastructuur') === 'GEREED') signalen.push('transportvormen_bekend');

  /* ==========================================================================
     CONGESTIE — het signaal waar de verkoper als eerste naar vraagt
     --------------------------------------------------------------------------
     DIT ONTBRAK. Gemeten op een lead uit een volledige browserreis vanaf
     /netcongestie: zes signalen, en geen enkele over congestie — terwijl dat
     de AANLEIDING van die aanvraag was. Een verkoper die de lijst openslaat,
     ziet dat de bezoeker via de congestiepagina binnenkwam (`herkomst_url`)
     maar niet wat de netbeheerder voor dat gebied meldt.

     DE BRON IS DE MODULE EN NIET DE FEITEN, en dat is de regel van dit
     bestand: de lead mag niets dragen dat niet ook in het document staat. De
     netbeheerdermodule draagt daarvoor een machineleesbaar veld `congestie`;
     zie de toelichting daar voor waarom dat geen cijfer bevat.

     DRIE SIGNALEN EN NIET ÉÉN "congestie: ja". Afname en teruglevering zijn
     twee verschillende gesprekken: bij een afnamebeperking kun je niet
     uitbreiden, bij een terugleverbeperking kun je je opwek niet kwijt. Een
     verkoper die op één vlag filtert, belt de helft verkeerd.

     EN GEEN SIGNAAL BIJ `null`. Niet gemeten is niet hetzelfde als geen
     beperking; een signaal dat in beide gevallen ontbreekt, laat de verkoper
     het verschil niet zien. Daarom draagt de onbekende stand zijn EIGEN
     signaal. */
  const cong = mod('netbeheerder')?.congestie || null;
  if (cong?.vorm === 'PER_RICHTING') {
    if (cong.beperkt_afname === true) signalen.push('congestie_afname_beperkt');
    if (cong.beperkt_teruglevering === true) signalen.push('congestie_teruglevering_beperkt');
    if (cong.beperkt_afname === false && cong.beperkt_teruglevering === false) {
      signalen.push('congestie_geen_beperking');
    }
  } else if (cong?.vorm === 'MEERDUIDIG') {
    signalen.push('congestie_meerduidig_in_gebied');
  } else if (m('netbeheerder') === 'GEREED') {
    /* De module staat op GEREED maar draagt geen stand: dan is er gekeken en
       niets gevonden. Dat is een derde uitkomst en geen van de twee. */
    signalen.push('congestie_niet_vastgesteld');
  }

  /* DE TWEE DIE VOOR BEIDE WERKEN, en commercieel het meest zeggen: komt er
     uit de kansenmatrix een CONCRETE of een COLLECTIEVE kans. De matrix
     reist mee in de module; de klassen staan in `telling.perKlasse`. */
  const kansen = mod('kansen');
  const perKlasse = kansen?.telling?.perKlasse || {};
  if (perKlasse.CONCREET > 0) signalen.push('concrete_kans_vastgesteld');
  if (perKlasse.COLLECTIEF > 0) signalen.push('collectieve_kans_vastgesteld');

  /* ==========================================================================
     DE ZES ASSEN VAN §11, APART EN ELK UITLEGBAAR
     --------------------------------------------------------------------------
     §11 eist zes GESCHEIDEN assen — commerciële relevantie, technische
     haalbaarheid, financiële haalbaarheid, klantintentie, urgentie en
     datakwaliteit — en verbiedt een willekeurige leadscore. Vier van de zes
     reisden al mee in de kansenmatrix; TWEE stonden nog nergens in de lead:
     KLANTINTENTIE en DATAKWALITEIT.

     Dat was een gemeten gat en geen vergissing van een rapportage: de intentie
     staat in de aanvraag (`aanvraag.intentie`, een SLEUTEL en geen vrije tekst)
     en de datakwaliteit is uit de modulestanden te lezen — maar een verkoper
     die de lead opensloeg, zag geen van beide.

     ER KOMT GEEN SCORE BIJ. Niet één getal, en ook geen gemiddelde over de zes.
     Elke as draagt haar eigen waarde, haar eigen herkomst en haar eigen
     UITLEG. Dat is wat §11 met "uitlegbaar" bedoelt: een verkoper moet kunnen
     zien waaróm een as staat zoals hij staat, en een as die uit een gemiddelde
     komt, kan dat nooit.

     DE ASSEN STAAN NAAST `signalen` EN NIET ERIN. Een signaal is een vlag om
     op te filteren; een as is een beoordeling met een grond. Ze door elkaar
     halen levert een signaallijst op waarin 'datakwaliteit: 7 van de 12' als
     filter verschijnt. */
  const assen = {};

  /* AS 4 · KLANTINTENTIE. Uit de aanvraag, en uit niets anders: wat de
     bezoeker heeft GEVRAAGD is het enige wat zijn intentie laat zien. Een
     intentie afleiden uit de uitkomst van de rapportage zou de vraag door het
     antwoord vervangen. */
  {
     const sleutel = aanvraag?.intentie || null;
     const bekend = sleutel ? intentieVan(sleutel) : null;
     assen.klantintentie = {
       waarde: bekend ? sleutel : (sleutel ? 'ONBEKEND' : 'NIET_OPGEGEVEN'),
       herkomst: HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT,
       bron: 'de aanvraag',
       uitleg: bekend
         ? `de aanvrager vroeg ${bekend.aanhef} — de vraag is ${bekend.vraag}`
         : (sleutel
           ? `'${sleutel}' staat niet in het intentieregister (${Object.keys(INTENTIES).length} bekende intenties); `
             + 'de lead draagt hem daarom als ONBEKEND en niet als een van de bekende'
           : 'de aanvrager kwam binnen zonder intentiesleutel; dat gebeurt bij een directe aanvraag '
             + 'zonder landingspagina en is geen tekortkoming'),
       kern: bekend?.kern || null,
     };
  }

  /* AS 6 · DATAKWALITEIT. Niet "hoeveel velden zijn gevuld" maar: hoeveel van
     de modules die deze rapportage KENT, hebben werkelijk een uitkomst. Een
     module op LEEG heeft gekeken en niets gevonden — dat is informatie en geen
     gat, en daarom telt zij apart.

     De breuk komt uit `datavolledigheid()` in de kansenlaag, zodat er niet
     twee manieren bestaan om dezelfde verhouding uit te drukken. */
  {
    const modules = rapport?.modules || [];
    const gereed = modules.filter((x) => x.status === 'GEREED');
    const leeg = modules.filter((x) => x.status === 'LEEG');
    const mislukt = modules.filter((x) => x.status === 'MISLUKT' || x.status === 'GEWEIGERD');
    const breuk = datavolledigheid(gereed.length, modules.length);
    assen.datakwaliteit = {
      waarde: breuk.tekst.replace('benodigde gegevens', 'modules met een uitkomst'),
      deel: modules.length ? Number((gereed.length / modules.length).toFixed(2)) : null,
      herkomst: HERKOMSTKLASSE.AFGELEID,
      bron: 'de modulestanden van deze rapportage',
      uitleg: `${gereed.length} van de ${modules.length} modules draagt een uitkomst; `
        + `${leeg.length} keek en vond niets (dat is informatie, geen gat); `
        + `${mislukt.length} mislukte of werd geweigerd`
        + (mislukt.length
          ? `: ${mislukt.map((x) => x.sleutel).join(', ')}`
          : ''),
      /* GEEN PERCENTAGE ZONDER NOEMER, en geen cijfer om op te sorteren: een
         gebiedsrapportage heeft minder modules dan een pandrapportage, dus
         twee leads vergelijken op dit deel vergelijkt twee verschillende
         producten. */
      voorbehoud:
        'Deze verhouding geldt BINNEN één rapportage. Een gebiedsrapportage kent minder modules '
        + 'dan een pandrapportage; twee leads hierop sorteren vergelijkt twee verschillende producten.',
      leeg_met_reden: leeg.map((x) => ({ sleutel: x.sleutel, waarom: x.waarom || null })),
    };
  }

  /* DE VIER ASSEN DIE UIT DE KANSENMATRIX KOMEN. Zij worden hier niet
     OPNIEUW bepaald — dat zou een tweede waarheid zijn — maar overgenomen uit
     de module, met de telling per klasse erbij. Ontbreekt de kansenmodule, dan
     staan zij op ONBEKEND met die reden. */
  {
    const t = kansen?.telling || null;
    for (const [as, veld, wat] of [
      ['commerciele_relevantie', 'perKlasse', 'welke kansen hier concreet of collectief zijn'],
      ['technische_haalbaarheid', 'perTechnisch', 'of de oplossing hier fysiek kan'],
      ['financiele_haalbaarheid', 'perFinancieel', 'of de oplossing hier rendeert'],
      ['urgentie', 'perUrgentie', 'of er een termijn, een knelpunt of een gelegenheid is'],
    ]) {
      assen[as] = t && t[veld]
        ? {
          waarde: t[veld],
          herkomst: HERKOMSTKLASSE.AFGELEID,
          bron: 'de kansenmatrix van deze rapportage',
          uitleg: `de verdeling over de klassen van deze as; zij zegt ${wat}`,
        }
        : {
          waarde: 'ONBEKEND',
          herkomst: HERKOMSTKLASSE.AFGELEID,
          bron: null,
          uitleg: kansen
            ? `de kansenmodule draagt geen telling '${veld}'; deze as is daarom niet vast te stellen`
            : 'er is geen kansenmodule in deze rapportage; deze as is niet vast te stellen',
        };
    }
  }

  return {
    rapport_id,
    status: LEADSTATUS[0], // RAPPORTAGE_AANGEVRAAGD
    titel: rapport?.titel || null,
    velden: Object.fromEntries(Object.entries(velden).filter(([, v]) => v !== null)),
    signalen,
    /* DE ZES ASSEN VAN §11, apart en elk met een uitleg. Er staat met opzet
       GEEN samengestelde score bij; zie de toelichting hierboven. */
    assen,
    bron: 'rapportage-aanvraag',
  };
}

/** De volgende geldige statusovergangen. Een lead springt geen fasen over. */
export function volgendeStatussen(huidig) {
  const i = LEADSTATUS.indexOf(huidig);
  if (i === -1) return [];
  /* Vooruit naar de volgende fase, of blijven staan. Teruggaan mag ook: een
     gekwalificeerde lead die afhaakt, is geen gewonnen opdracht. */
  return LEADSTATUS.filter((_, j) => j <= i + 1);
}

export function magOvergaan(van, naar) {
  return volgendeStatussen(van).includes(naar);
}
