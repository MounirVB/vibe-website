/* ============================================================================
   VIBE ENERGY — STRUCTURED DATA
   ----------------------------------------------------------------------------
   Eén @graph per pagina, met stabiele @id's zodat knopen naar elkaar kunnen
   verwijzen. Wat hier NIET in komt, en waarom:

   · geen AggregateRating, Review of Offer — er is geen beoordelings- of
     prijsbron; nepsterren zijn een handhavingsrisico en een leugen.
   · geen areaServed met 342 gemeenten — Vibe bedient niet aantoonbaar elke
     gemeente. areaServed staat op Nederland, en alleen een regionale pagina
     met bewezen lokaal werk noemt het gebied.
   · geen LocalBusiness met een verzonnen vestiging per gemeente. Er is één
     vestiging: Utrechtseweg 310 B46, Arnhem.
   ============================================================================ */
import { HOST } from './paden.mjs';

export const ORG_ID = `${HOST}/#org`;
export const SITE_ID = `${HOST}/#website`;

export const BEDRIJF = {
  naam: 'Vibe Energy',
  rechtsvorm: 'Vibe Energy B.V.',
  straat: 'Utrechtseweg 310 B46',
  postcode: '6812 AR',
  plaats: 'Arnhem',
  land: 'NL',
  tel: '+31850600489',
  mail: 'info@vibeenergy.nl',
  kvk: '92191487',
  btw: 'NL865924910B01',
  logo: `${HOST}/assets/vibe-energy-logo-dark.svg`,
};

/* ============================================================================
   DE EXTERNE PROFIELEN VAN DE EIGEN ENTITEIT
   ----------------------------------------------------------------------------
   `sameAs` hoort UITSLUITEND adressen te dragen die aantoonbaar van deze
   onderneming zijn. Gemeten op 3 december 2026: in deze repository staat geen
   enkel extern profieladres van Vibe Energy — nul treffers op de bekende
   netwerkdomeinen in de HTML, de chrome en de sjablonen — en de kennislaag
   draagt er evenmin een. Een adres hier invullen zou het verzinnen zijn, en
   een onjuist `sameAs` koppelt de entiteit aan een pagina van iemand anders:
   schadelijker dan geen koppeling.

   DE LIJST IS DAAROM LEEG EN DE DOORGANG BESTAAT. Zodra een geverifieerd
   adres bekend is, komt het hier en reist het mee in elke graaf. Tot die tijd
   emitteert `organisatie()` de sleutel die WEL meetbaar is: het
   KvK-nummer.
   ========================================================================== */
export const PROFIELEN = [];

/* De identiteitssleutels van de onderneming als `PropertyValue`, zodat een
   lezer het nummer aan zijn register kan koppelen in plaats van een kale
   string te moeten raden. Het KvK-nummer stond sinds de eerste versie in
   `BEDRIJF` en werd door geen enkele knoop uitgegeven; het staat zichtbaar in
   de voet van elke pagina, dus dit maakt niets openbaar wat dat niet al was.
   `vatID` blijft staan waar het stond: dat is de eigenschap die schema.org
   voor een btw-nummer heeft, en hem verplaatsen zou een werkende verwijzing
   verwijderen. */
function identiteitssleutels() {
  return [
    {
      '@type': 'PropertyValue',
      propertyID: 'KVK',
      name: 'Kamer van Koophandel, handelsregisternummer',
      value: BEDRIJF.kvk,
    },
  ];
}

export function organisatie({ profielen = PROFIELEN } = {}) {
  const knoop = {
    '@type': 'Organization',
    '@id': ORG_ID,
    name: BEDRIJF.naam,
    legalName: BEDRIJF.rechtsvorm,
    url: `${HOST}/`,
    logo: BEDRIJF.logo,
    email: BEDRIJF.mail,
    telephone: BEDRIJF.tel,
    vatID: BEDRIJF.btw,
    identifier: identiteitssleutels(),
    address: {
      '@type': 'PostalAddress',
      streetAddress: BEDRIJF.straat,
      postalCode: BEDRIJF.postcode,
      addressLocality: BEDRIJF.plaats,
      addressCountry: BEDRIJF.land,
    },
    areaServed: { '@type': 'Country', name: 'Nederland' },
  };
  /* Een LEEG `sameAs` is geen neutrale waarde: `"sameAs": []` leest als "deze
     entiteit heeft nergens anders een profiel", en dat is een bewering die
     niemand heeft gedaan. Afwezig is het enige eerlijke. */
  if (profielen && profielen.length) knoop.sameAs = [...profielen];
  return knoop;
}

export function website() {
  return {
    '@type': 'WebSite',
    '@id': SITE_ID,
    url: `${HOST}/`,
    name: BEDRIJF.naam,
    publisher: { '@id': ORG_ID },
    inLanguage: 'nl-NL',
  };
}

export function webpagina({ url, titel, beschrijving, gewijzigd, type = 'WebPage' }) {
  const knoop = {
    '@type': type,
    '@id': `${url}#webpage`,
    url,
    name: titel,
    description: beschrijving,
    isPartOf: { '@id': SITE_ID },
    inLanguage: 'nl-NL',
    breadcrumb: { '@id': `${url}#kruimels` },
  };
  if (gewijzigd) knoop.dateModified = gewijzigd;
  return knoop;
}

/** kruimels: [{naam, url}] — de laatste is de huidige pagina. */
export function kruimelpad(paginaUrl, kruimels) {
  return {
    '@type': 'BreadcrumbList',
    '@id': `${paginaUrl}#kruimels`,
    itemListElement: kruimels.map((k, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: k.naam,
      item: k.url,
    })),
  };
}

/* ============================================================================
   ÉÉN BRONKNOOP VOOR DE HELE GRAAF
   ----------------------------------------------------------------------------
   `nieuwsartikel()` bouwde deze knoop inline en legde er de reden bij vast:
   een antwoordmachine die de JSON-LD leest en de HTML overslaat, moet nog
   steeds zien waar het feit vandaan komt. `faq()` had die vorm niet, en een
   tweede bronvorm ernaast zou de zwakste van de twee worden — dat is in deze
   repository drie keer gebeurd. Er is er dus één, en beide knopen gebruiken
   hem.

   DE SLEUTELORDE IS name, url, dateAccessed en dat is geen smaak: zo stond
   het in `nieuwsartikel()`, en de uitvoer van de 23 nieuwsartikelen moet
   byte-voor-byte gelijk blijven aan wat er nu op schijf staat.

   `b.url` ONTBREEKT soms. Dan hoort de sleutel WEG te blijven en niet als
   `url: undefined` mee te reizen: JSON.stringify laat undefined vallen, maar
   een latere lezer die de knoop zonder stringify gebruikt, krijgt een sleutel
   die bestaat en niets betekent.
   ========================================================================== */
export function bronknoop(b) {
  return {
    '@type': 'CreativeWork',
    name: b.naam,
    ...(b.url ? { url: b.url } : {}),
    ...(b.datum ? { dateAccessed: b.datum } : {}),
  };
}

/* De bronnen van één item, uit beide vormen die de inhoudsbestanden kennen:
   `bronnen: [{naam,url,datum}]` zoals de sjabloonlaag ze doorgeeft, en de
   losse `bron`/`bron_url`/`bron_datum` zoals het claimregister in
   data/inhoud/**.json ze per bewering vastlegt. Twee vormen lezen is hier
   goedkoper dan één vorm afdwingen in 40 inhoudsbestanden van een andere
   werkstroom. */
function bronnenVan(v) {
  if (Array.isArray(v.bronnen) && v.bronnen.length) return v.bronnen.filter(Boolean);
  if (v.bron) return [{ naam: v.bron, url: v.bron_url, datum: v.bron_datum }];
  return [];
}

/** vragen: [{vraag, antwoord, bronnen?, bron?, bron_url?, bron_datum?,
    gewijzigd?}] — alleen aanroepen als de vragen ook zichtbaar op de pagina
    staan. Verborgen FAQ-markup is een richtlijnovertreding.

    WAAROM DE BRON OP HET ANTWOORD STAAT EN NIET OP DE VRAAG. Een `FAQPage` is
    de knoop die een antwoordmachine het liefst letterlijk overneemt, en wat
    zij overneemt is `acceptedAnswer.text`. Gemeten op 3 december 2026: 265
    FAQ-antwoorden over 46 FAQPage-knopen, waarvan 14 een getal dragen en 6
    daarvan zonder jaartal én zonder bronwoord — waaronder wettelijke
    drempels. `citation` kwam op nul van de 431 pagina's voor. `directAntwoord()`
    in lib/sjabloon.mjs eist voor exact hetzelfde soort alinea al een eigen
    bronregel; die regel gold alleen niet in de machinelaag.

    `dateModified` op het antwoord, niet `datePublished`: de datum die telt is
    wanneer de UITSPRAAK voor het laatst is nagekeken. Een wettelijke drempel
    van 2023 die in 2026 is herbevestigd, is actueel; de publicatiedatum van de
    pagina zegt daarover niets. */
export function faq(paginaUrl, vragen) {
  return {
    '@type': 'FAQPage',
    '@id': `${paginaUrl}#faq`,
    mainEntity: vragen.map((v) => {
      const antwoord = { '@type': 'Answer', text: v.antwoord };
      const bronnen = bronnenVan(v);
      if (bronnen.length) antwoord.citation = bronnen.map(bronknoop);
      if (v.gewijzigd) antwoord.dateModified = v.gewijzigd;
      return {
        '@type': 'Question',
        name: v.vraag,
        acceptedAnswer: antwoord,
      };
    }),
  };
}

/** Een dienst zonder prijs en zonder beoordeling. */
export function dienst(paginaUrl, { naam, beschrijving, gebied }) {
  const d = {
    '@type': 'Service',
    '@id': `${paginaUrl}#dienst`,
    name: naam,
    description: beschrijving,
    provider: { '@id': ORG_ID },
    serviceType: naam,
  };
  d.areaServed = gebied || { '@type': 'Country', name: 'Nederland' };
  return d;
}

/** Kennisartikel. `gewijzigd` moet een echte wijzigingsdatum zijn. */
export function artikel(paginaUrl, { titel, beschrijving, gepubliceerd, gewijzigd, beeld }) {
  const a = {
    '@type': 'TechArticle',
    '@id': `${paginaUrl}#artikel`,
    headline: titel,
    description: beschrijving,
    datePublished: gepubliceerd,
    dateModified: gewijzigd || gepubliceerd,
    author: { '@id': ORG_ID },
    publisher: { '@id': ORG_ID },
    inLanguage: 'nl-NL',
    isPartOf: { '@id': SITE_ID },
  };
  /* Google vraagt `image` voor een artikel-rich-result; zonder beeld valt
     het artikel daarvoor af (SEO-controle 16 december 2026). */
  if (beeld) a.image = beeld;
  return a;
}

/**
 * Nieuwsartikel. Naast `artikel()` omdat een nieuwsbericht twee dingen draagt
 * die een TechArticle niet heeft:
 *
 * · `citation` — de primaire bronnen, zodat het getal in het artikel zijn
 *   herkomst meedraagt in de structured data en niet alleen in de zichtbare
 *   bronregel. Een antwoordmachine die de JSON-LD leest en de HTML overslaat,
 *   ziet zo nog steeds waar het feit vandaan komt.
 * · `isBasedOn` — de onderwerp-eigenaar. Het artikel claimt de commerciële
 *   intentie niet zelf; het leent die van de nationale pagina.
 *
 * Er komt bewust GEEN `author` met een persoonsnaam in: de site heeft geen
 * redactieleden met een profiel, en een verzonnen auteur is een verzinsel.
 * De organisatie is auteur en uitgever, zoals bij `artikel()`.
 */
export function nieuwsartikel(paginaUrl, { titel, beschrijving, gepubliceerd, gewijzigd, bronnen, eigenaarUrl }) {
  const k = {
    '@type': 'NewsArticle',
    '@id': `${paginaUrl}#artikel`,
    headline: titel,
    description: beschrijving,
    datePublished: gepubliceerd,
    dateModified: gewijzigd || gepubliceerd,
    author: { '@id': ORG_ID },
    publisher: { '@id': ORG_ID },
    inLanguage: 'nl-NL',
    isPartOf: { '@id': SITE_ID },
  };
  /* Dezelfde `bronknoop()` als `faq()`. Zie de toelichting daar: één vorm,
     zodat een verbetering aan de bronknoop beide knopen bereikt. */
  if (bronnen && bronnen.length) k.citation = bronnen.map(bronknoop);
  if (eigenaarUrl) k.isBasedOn = eigenaarUrl;
  return k;
}

/** Bestuurlijk gebied. `code` is de CBS-gemeentecode of de provinciecode. */
export function gebied(paginaUrl, { naam, soort, code, ouderNaam, centroide }) {
  const g = {
    '@type': soort === 'provincie' ? 'AdministrativeArea' : 'AdministrativeArea',
    '@id': `${paginaUrl}#gebied`,
    name: naam,
    identifier: code,
    additionalType: soort === 'provincie' ? 'https://schema.org/State' : 'https://schema.org/City',
  };
  if (ouderNaam) g.containedInPlace = { '@type': 'AdministrativeArea', name: ouderNaam };
  if (centroide) g.geo = { '@type': 'GeoCoordinates', latitude: centroide.lat, longitude: centroide.lon };
  return g;
}

/* De JSON-LD belandt tussen <script type="application/ld+json"> en
   </script>. JSON.stringify maakt geldige JSON, maar een titel die
   `</script>` bevat sluit daarmee het scriptblok af en alles erna is
   gewone HTML — een injectie die geen enkele JSON-controle ziet.
   `<\/` is binnen een JSON-string gelijk aan `</`, dus de betekenis
   verandert niet en de parser leest hetzelfde. U+2028 en U+2029 zijn
   geldige JSON maar ongeldige JavaScript-stringtekens; die ook maar
   meteen, want dit blok wordt door een scriptparser gelezen. */
export function graaf(knopen) {
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': knopen.filter(Boolean) })
    .replace(/<\//g, '<\\/')
    /* Deze twee met een \u-escape IN de regex en niet als letterlijk
       teken: U+2028 en U+2029 zijn in JavaScript regelafsluiters, dus
       een letterlijke vorm breekt de regexliteral zelf open. Precies
       de reden dat ze hier ontsnapt moeten worden. */
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
