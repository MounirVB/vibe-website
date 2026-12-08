/* ============================================================================
   DIGITALE PR — HET HERHAALBARE PROCES (§28)
   ----------------------------------------------------------------------------
   §28 vraagt een herhaalbaar proces voor acht dingen, concrete digitale
   PR-materialen, en GEEN outreach. Gemeten vóór deze laag bestond: 'digitale
   PR' en 'branchepartner' kwamen uitsluitend voor in de opdrachttekst zelf, en
   'perslijst', 'mediaregister' en 'publicatiekalender' kwamen in de hele
   repository niet voor. AUTH-03 droeg de naam van §28 maar implementatie,
   test, acceptatie en bewijs gingen alle vier over de licentiepoort.

   WAT EEN PROCES HIER BETEKENT, EN WAT NIET. Niet een beschrijving in een
   document — die is er al te veel. Elk onderdeel hieronder noemt: uit welke
   BRON in deze repository het wordt gevuld, welk ARTEFACT het oplevert, welke
   POORT eroverheen gaat en met welk RITME. Draait dat niet, dan heet het
   onderdeel `vulbaar: false` MET de reden, en niet 'nog te doen'.

   VIER VAN DE ACHT ONDERDELEN ZIJN VANDAAG NIET VULBAAR, en dat is een
   uitkomst en geen tekortkoming van dit bestand. Vakmedia, branchepartners,
   ondernemersverenigingen en bedrijventerreinorganisaties zijn LIJSTEN VAN
   DERDEN. Er is in deze repository geen gemeten publieke bron die zegt welke
   dat zijn; `data/bewijs/bedrijventerreinen.json` draagt 3.646 terreinen maar
   geen parkmanagementorganisatie, en een naam die ik hier zelf opschrijf is
   precies de verzonnen bewering die de rest van deze laag uitsluit. De VORM
   staat daarom vast en de inhoud blijft leeg tot zij is gemeten.

   EN GEEN ENKELE DOELLIJSTREGEL MAG EEN CONTACTGEGEVEN DRAGEN. Dat is geen
   netheid maar de bouwtechnische helft van het outreachverbod: zonder
   e-mailadres en zonder telefoonnummer is er niets om iets heen te sturen.
   `DOELLIJSTVORM.verboden_velden` legt dat vast en poort P2 toetst het op de
   tekst.
   ========================================================================== */

/** De acht onderdelen van §28, in de volgorde van de opdracht. */
export const ONDERDELEN = Object.freeze([
  Object.freeze({
    sleutel: 'originele_data_analyses',
    wat: 'Originele data-analyses',
    bron: 'scripts/authority/maak-producten.mjs — de vier informatieproducten op eigen registers',
    artefact: 'per product één analyse met kernbewering, drie citeerbare feiten en de methodologie',
    poort: 'P1 tot P7 in scripts/authority/pr/poort.mjs',
    ritme: 'bij elke nieuwe peildatum van de producten',
    vulbaar: true,
    waarom: 'de producten bestaan en elk getal draagt al bron en meetdatum.',
  }),
  Object.freeze({
    sleutel: 'citeerbare_onderzoeksresultaten',
    wat: 'Citeerbare onderzoeksresultaten',
    bron: 'de kerncijfers van elk product, elk met bron, meetdatum en herkomstklasse',
    artefact: 'een citeerregel per feit: waarde, eenheid, bron, meetdatum',
    poort: 'P1 — een getal zonder bron of meetdatum komt er niet in',
    ritme: 'bij elke nieuwe peildatum van de producten',
    vulbaar: true,
    waarom: 'dezelfde cijfers die de productpagina draagt, in een vorm die iemand kan overnemen.',
  }),
  Object.freeze({
    sleutel: 'periodieke_informatieproducten',
    wat: 'Periodieke informatieproducten',
    bron: 'de agenda van elk product — uitsluitend data die in een register staan',
    artefact: 'een publicatiekalender met per datum de aanleiding en de bron',
    poort: 'P1 — een datum zonder bron komt er niet in',
    ritme: 'maandelijks herrekend op de peildatum; de data zelf komen uit de registers',
    vulbaar: true,
    waarom: 'de subsidie- en wetgevingsmonitor draagt agendaposten met een gemeten grondslag.',
  }),
  Object.freeze({
    sleutel: 'relevante_vakmedia',
    wat: 'Relevante vakmedia',
    bron: null,
    artefact: 'doellijst `vakmedia` in de vorm van DOELLIJSTVORM',
    poort: 'P2 — geen contactgegeven, in geen enkele regel',
    ritme: 'bij elke uitbreiding opnieuw gemeten',
    vulbaar: false,
    waarom:
      'er is in deze repository geen gemeten publieke bron die zegt welke vakmedia dit zijn. '
      + 'Een titel die hier zonder bron wordt opgeschreven, is een verzonnen bewering over een derde.',
  }),
  Object.freeze({
    sleutel: 'potentiele_branchepartners',
    wat: 'Potentiële branchepartners',
    bron: null,
    artefact: 'doellijst `branchepartners` in de vorm van DOELLIJSTVORM',
    poort: 'P2 — geen contactgegeven, in geen enkele regel',
    ritme: 'bij elke uitbreiding opnieuw gemeten',
    vulbaar: false,
    waarom:
      'een partner is een partij die zelf iets vindt van de samenwerking. Een lijst met namen '
      + 'zonder gemeten bron en zonder hun instemming is geen voorbereiding maar een aanname.',
  }),
  Object.freeze({
    sleutel: 'lokale_ondernemersverenigingen',
    wat: 'Lokale ondernemersverenigingen',
    bron: null,
    artefact: 'doellijst `ondernemersverenigingen` in de vorm van DOELLIJSTVORM',
    poort: 'P2 — geen contactgegeven, in geen enkele regel',
    ritme: 'bij elke uitbreiding opnieuw gemeten',
    vulbaar: false,
    waarom:
      'deze verenigingen staan niet in een register dat deze repository draagt. '
      + 'data/bewijs/bedrijventerreinen.json kent terreinen, geen verenigingen.',
  }),
  Object.freeze({
    sleutel: 'bedrijventerreinorganisaties',
    wat: 'Bedrijventerreinorganisaties',
    bron: null,
    artefact: 'doellijst `bedrijventerreinorganisaties` in de vorm van DOELLIJSTVORM',
    poort: 'P2 — geen contactgegeven, in geen enkele regel',
    ritme: 'bij elke uitbreiding opnieuw gemeten',
    vulbaar: false,
    waarom:
      'het terreinenregister draagt wel 3.646 terreinen maar geen parkmanagement- of '
      + 'ondernemersorganisatie per terrein. De koppeling terrein → organisatie is niet gemeten.',
  }),
  Object.freeze({
    sleutel: 'relevante_publicaties',
    wat: 'Relevante publicaties',
    bron: 'data/initiatieven/initiatieven.json en de ACM/KOOP-bulletinketen — openbare bekendmakingen',
    artefact: 'per publicatie het kenmerk, de datum, de vindplaats en waarom zij relevant is',
    poort: 'P1 en P6 — vindplaats verplicht, creditregel van de bron verplicht',
    ritme: 'bij elke oogstronde van de bulletinketen',
    vulbaar: true,
    waarom:
      'het initiatievenregister draagt tien openbare bekendmakingen met kenmerk, datum en URL, '
      + 'en de licentie van KOOP eist die drie er juist bij.',
  }),
]);

/**
 * De vorm die één regel van een doellijst moet dragen.
 *
 * DE VERBODEN VELDEN ZIJN HET BELANGRIJKSTE DEEL. §28 verbiedt outreach. Een
 * doellijst zonder contactgegeven kan niet worden gebruikt om iets te
 * versturen, ook niet per ongeluk en ook niet door een volgende laag die deze
 * lijst leest en denkt dat zij een adresboek is.
 */
export const DOELLIJSTVORM = Object.freeze({
  verplichte_velden: Object.freeze(['naam', 'soort', 'publieke_url', 'gemeten_op', 'waarom_relevant']),
  verboden_velden: Object.freeze(['email', 'e_mail', 'telefoon', 'telefoonnummer', 'contactpersoon', 'adres']),
  toelichting:
    'Een regel noemt een partij, de soort, een publieke vindplaats, de datum waarop die vindplaats '
    + 'is gemeten en waarom de partij relevant is. Een contactgegeven hoort er NIET in: zonder '
    + 'adres is er niets om iets heen te sturen, en dat is de bouwtechnische helft van het '
    + 'outreachverbod van paragraaf 28.',
});

/** De vier doellijsten. Leeg, met de reden erbij — en niet weggelaten. */
export const DOELLIJSTEN = Object.freeze({
  vakmedia: Object.freeze({ soort: 'vakmedia', regels: Object.freeze([]) }),
  branchepartners: Object.freeze({ soort: 'branchepartner', regels: Object.freeze([]) }),
  ondernemersverenigingen: Object.freeze({ soort: 'ondernemersvereniging', regels: Object.freeze([]) }),
  bedrijventerreinorganisaties: Object.freeze({ soort: 'bedrijventerreinorganisatie', regels: Object.freeze([]) }),
});

/**
 * Keurt één doellijstregel. Geeft de bevindingen terug; een lege lijst is goed.
 *
 * BESTAAT TERWIJL DE LIJSTEN VANDAAG LEEG ZIJN, en dat is met opzet: een poort
 * die pas wordt gebouwd nadat er een regel in staat, is een verklaring en geen
 * poort. Dezelfde reden die boven Q5 in producten/poort.mjs staat.
 */
export function keurDoellijstregel(regel, waar = 'doellijst') {
  const bevindingen = [];
  if (!regel || typeof regel !== 'object' || Array.isArray(regel)) {
    return [{ code: 'D0', waar, waarom: 'een doellijstregel is geen object' }];
  }
  for (const veld of DOELLIJSTVORM.verplichte_velden) {
    const w = regel[veld];
    if (w === null || w === undefined || String(w).trim() === '') {
      bevindingen.push({ code: 'D1', waar, waarom: `het verplichte veld '${veld}' ontbreekt of is leeg` });
    }
  }
  for (const veld of Object.keys(regel)) {
    if (DOELLIJSTVORM.verboden_velden.includes(veld)) {
      bevindingen.push({
        code: 'D2', waar,
        waarom: `het veld '${veld}' is een contactgegeven; een doellijst draagt die niet (zie paragraaf 28)`,
      });
    }
  }
  if (regel.publieke_url && !/^https:\/\//.test(String(regel.publieke_url))) {
    bevindingen.push({ code: 'D3', waar, waarom: 'publieke_url is geen https-URL, dus geen vindplaats' });
  }
  if (regel.soort && !Object.values(DOELLIJSTEN).some((l) => l.soort === regel.soort)) {
    bevindingen.push({ code: 'D4', waar, waarom: `soort '${regel.soort}' hoort bij geen enkele doellijst` });
  }
  return bevindingen;
}

/** De stand van het proces: hoeveel onderdelen zijn vandaag vulbaar. */
export function procesStand() {
  const vulbaar = ONDERDELEN.filter((o) => o.vulbaar);
  return {
    onderdelen: ONDERDELEN.length,
    vulbaar: vulbaar.length,
    niet_vulbaar: ONDERDELEN.length - vulbaar.length,
    doellijsten: Object.fromEntries(
      Object.entries(DOELLIJSTEN).map(([k, v]) => [k, v.regels.length]),
    ),
    waarom:
      `${vulbaar.length} van de ${ONDERDELEN.length} onderdelen van paragraaf 28 zijn uit registers in `
      + 'deze repository te vullen. De vier doellijsten zijn dat niet: zij noemen partijen van buiten '
      + 'en er is geen gemeten publieke bron voor. De vorm staat vast, de inhoud blijft leeg tot zij '
      + 'is gemeten.',
  };
}
