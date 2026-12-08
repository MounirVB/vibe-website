/* ============================================================================
   DE DOCUMENTEN VAN NIVEAU 2, NIVEAU 3 EN DE OFFERTE
   ----------------------------------------------------------------------------
   DRIE GATEN KOMEN HIER SAMEN, en het waren drie keer dezelfde soort gat: een
   laag die BESTAAT en niet is AANGESLOTEN.

     G-1259d19d  er is geen rapportagedocument voor niveau 2 en niveau 3.
                 `businesscase()` had één productie-aanroeper — de interne route
                 — en die levert JSON. In `uitvoer/voorbeelden-ronde3/` stond
                 nul niveau-2- en nul niveau-3-documenten. §3 noemt niveau 3
                 letterlijk "de technische en financiële businesscase"; zonder
                 document is er niets om aan een klant te geven.
     G-2a00ccd8  er wordt geen offertedocument gerenderd. `naarOfferteregels()`
                 levert regels, de offerteroute levert JSON, en §26 vraagt
                 offerte-integratie.
     G-577352c5  de financiële buitendeur (`financieel/index.mjs`) en de
                 klantregel-witte-lijst hadden geen productieaanroeper. De
                 interne route levert het RUWE businesscase-object uit, alleen
                 afgedekt door `eisGeenLek()` — de ZWARTE lijst.

   ──────────────────── WAT DEZE MODULE IS, EN WAT ZIJ NIET IS ────────────────
   Zij is een SAMENSTELLER en geen renderer. Zij maakt van een
   `businesscase()`-uitkomst of een offerte-overdracht een rapportOBJECT in
   precies de vorm die `stelSamen()` in engine.mjs oplevert: `{status,
   typelabel, titel, ondertitel, gemeente, modules, dataversie,
   generatiedatum}`. Daarna doet `render.mjs` wat het altijd doet.

   DAT IS §1 LETTERLIJK: *"Geen nieuwe componenten wanneer bestaande componenten
   kunnen worden hergebruikt."* De bladvuller, de printstijl, de fonts, de
   voetregel, de bladkeuring, de taalpoort, de licentiepoort, de lekpoort en de
   PDF-poort blijven dezelfde. Een tweede renderer zou betekenen dat een
   verbetering in de bladvuller aan de offerte voorbijgaat.

   ─────────────── DE BEDRAGEN GAAN DOOR DE BUITENDEUR, NIET LANGS ────────────
   `businesscase()` rekent met `bereken()` — de route van de MOTOR. Die levert
   bedragen onder de prijsversie zoals zij op schijf staat, goedgekeurd of niet.
   Voor een KLANTDOCUMENT is dat de verkeerde route, en `financieel/index.mjs`
   schrijft dat zelf op (naad 3): wie een bedrag in een document wil, roept
   `rekenMetGoedkeuring()` aan.

   DEZE MODULE DOET DAT, en daarmee is naad 3 gesloten. Gemeten met het register
   zoals het op 6 december 2026 op schijf staat: `data/prijzen/prijsstaffels.json`
   draagt GEEN `goedkeuring` op de wortel, dus komt `beoordeelPrijsversie()` op
   CONCEPT en levert `rekenMetGoedkeuring()` zes weigeringen zonder één bedrag.

   HET DOCUMENT IS DAARMEE NIET LEEG — het is EERLIJK. Elke weigering draagt
   haar prijsversie en haar reden, de technische dimensionering staat er
   volledig in (kWp, kWh, kW piek, stations), en §3 vraagt precies dat: *"Behoud
   menselijke goedkeuring voor definitieve commerciële offertes."* Zodra de
   directie `goedkeuring` in het register zet — configuratie, geen code — draagt
   hetzelfde document de bedragen.

   ──────────────────────── DRIE DINGEN DIE HIER NIET GEBEUREN ────────────────
   1. GEEN PRIJS VERZINNEN. Er staat geen getal in dit bestand.
   2. GEEN PAGINABAND BEDENKEN. §8 geeft paginadoelen voor zes
      RAPPORTAGEsoorten en noemt een businesscase of een offerte niet. Een band
      bedenken zou een streefwaarde verzinnen; `bandhaalbaarheid()` meldt voor
      deze documenten dus NIET_GETOETST, en dat is het juiste antwoord.
   3. GEEN TWEEDE DATAVERSIE-MOTOR. Het documentnummer komt uit `dataversie()`
      van engine.mjs, met als invoer het nummer van het basisrapport, de soort
      en de uitkomst. Drie documenten over hetzelfde object krijgen daardoor
      drie verschillende nummers — en hetzelfde document twee keer gemaakt
      hetzelfde nummer.
   ========================================================================== */
import { dataversie } from './engine.mjs';
import { MODULESTATUS, HERKOMSTKLASSE } from './contracten.mjs';
import { DOCUMENTSOORT } from './render.mjs';
import { UITKOMSTSLEUTELS } from './financieel.mjs';
/* DE FINANCIËLE BUITENDEUR — één import, zoals haar koptekst het bedoelt. */
import { rekenMetGoedkeuring } from './financieel/index.mjs';
import { NIVEAULABEL } from './niveaus.mjs';
import { nietOpgenomen } from './offerte/contract.mjs';

/* ─────────────────────────────── gereedschap ─────────────────────────────── */

const nf = (n, d = 0) => (typeof n === 'number' && Number.isFinite(n)
  ? n.toLocaleString('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d })
  : null);

const euro = (n) => (typeof n === 'number' && Number.isFinite(n) ? `€ ${nf(Math.round(n))}` : null);

/** Een tekst zonder sluitpunt, voor een zin die verderop doorloopt. */
const zonderPunt = (s) => String(s || '').trim().replace(/\.$/, '');

/* ============================================================================
   GEEN `String(object)` IN DIT BESTAND — EEN GEMETEN REGEL
   ----------------------------------------------------------------------------
   `String({})` levert `[object Object]`, en dat kwam in de eerste run van deze
   module twee keer op een blad terecht. `bladkeuring.mjs` meldt dat als FOUT en
   terecht: een document met die tekst erin is niet uitleverbaar.

   `tekstOf()` is de enige weg van een onbekende waarde naar een cel. Een
   lijst wordt samengevoegd, een getal geformatteerd, en een OBJECT levert de
   terugval — nooit zijn eigen `toString`.
   ========================================================================== */
function tekstOf(w, terugval = '—') {
  if (w === null || w === undefined || w === '') return terugval;
  if (typeof w === 'string') return w.trim() || terugval;
  if (typeof w === 'number') return nf(w, Number.isInteger(w) ? 0 : 1) ?? terugval;
  if (typeof w === 'boolean') return w ? 'ja' : 'nee';
  if (Array.isArray(w)) {
    const delen = w.map((x) => tekstOf(x, '')).filter(Boolean);
    return delen.length ? delen.join('; ') : terugval;
  }
  return terugval;
}

/* De zes uitkomsten in de taal van een klantdocument. De sleutels komen uit
   `UITKOMSTSLEUTELS` en worden hier niet herhaald: een zevende uitkomst in de
   rekenkern krijgt daardoor automatisch een blok, met zijn eigen sleutel als
   kop zolang niemand hier een naam bijzet. */
const UITKOMSTKOP = Object.freeze({
  investeringsindicatie: 'Investering',
  opbrengstwaarde: 'Opbrengstwaarde per jaar',
  exploitatiekosten: 'Exploitatiekosten per jaar',
  besparing: 'Besparing per jaar',
  terugverdientijd: 'Terugverdientijd',
  subsidiebedrag: 'Subsidie',
});

/**
 * Eén uitkomst van de rekenkern als `klantregel`-blok.
 *
 * DE VELDEN WORDEN NIET GEFILTERD. Dat is met opzet: `maakKlantregel()` is de
 * witte lijst, en die moet de VOLLEDIGE uitkomst zien. Zou deze functie eerst
 * de bekende velden eruit halen, dan zou een nieuw veld in de rekenkern stil
 * langs de lijst glijden — en dan bewaakt de lijst niets meer.
 */
function uitkomstBlok(sleutel, uitkomst, goedkeuring) {
  if (!uitkomst) return null;
  const regel = { ...uitkomst };
  /* DE GOEDKEURING HOORT BIJ HET BEDRAG EN NIET BIJ DE RAPPORTKOP.
     `maakKlantregel()` eist haar bij een toonbaar bedrag; `bereken()` zet haar
     op de WORTEL van zijn uitkomst en niet per post. Hier wordt zij toegevoegd
     en nergens anders, zodat een bedrag zonder goedkeuring niet door een
     tweede weg alsnog toonbaar wordt. */
  if (regel.toonbaar && goedkeuring && !regel.goedkeuring) regel.goedkeuring = goedkeuring;

  /* ==========================================================================
     DE REDEN VAN DE VERSIE WORDT ÉÉN KEER VERTELD, NIET ZES KEER
     --------------------------------------------------------------------------
     GEZIEN OP HET BLAD, 6 december 2026 — §30 vraagt letterlijk "Controleer
     iedere pagina visueel", en dit is wat die controle opleverde. Zolang de
     prijsversie niet is vastgesteld, geeft `rekenMetGoedkeuring()` aan ALLE ZES
     de uitkomsten dezelfde `waarom`: de reden ligt bij de VERSIE en niet bij de
     uitkomst. Op blad 4 van de businesscase stonden daardoor twee identieke
     oranje blokken onder elkaar, en op blad 5 nog vier — zes keer dezelfde
     alinea van vier regels in een document dat compact moest zijn.

     ERGER NOG WAS WAT ER IN DIE ALINEA STOND: `goedgekeurd_door,
     vastgesteld_op, geldig_tot`. Dat zijn VELDNAMEN uit een configuratiebestand,
     en die horen niet in de prozatekst van een klantdocument. De zin begon
     bovendien met een kleine letter, omdat zij in de oorspronkelijke melding
     middenin een zin stond.

     WAT HIER GEBEURT, EN WAT NIET. De technische melding blijft volledig
     bewaard — zij staat ongewijzigd in `financieel_klant` in het JSON naast het
     document en in de toelichting op de managementsamenvatting. Wat hier wordt
     vervangen is uitsluitend de ZIN DIE OP HET BLAD KOMT, en alleen wanneer de
     reden de versiebrede reden is. Een uitkomst met een EIGEN reden ("er is
     geen jaaropbrengst opgegeven") houdt die reden.

     DIT IS GEEN FILTEREN. `maakKlantregel()` krijgt nog steeds het VOLLEDIGE
     object te zien — er gaat geen veld af, er komt er geen bij. Een nieuw veld
     uit de rekenkern komt dus nog steeds langs de witte lijst.
     ====================================================================== */
  const versiereden = goedkeuring && goedkeuring.bruikbaar === false
    ? goedkeuring.waarom : null;
  if (versiereden && regel.toonbaar === false && regel.waarom === versiereden) {
    /* EN DE EERSTE VERTELT HET, DE REST VERWIJST. Zes keer dezelfde alinea is
       zes keer dezelfde alinea, ook als zij kort is; gezien op blad 4 en 5 bij
       de tweede visuele ronde. De eerste uitkomst draagt de zin, de volgende
       vijf een regel die ernaar wijst — met hun eigen prijsversie erbij, want
       die hoort bij ELKE regel (F5 van de lekpoort) en niet alleen bij de
       eerste. */
    regel.waarom = sleutel === UITKOMSTSLEUTELS[0]
      ? 'Hier staat geen bedrag: de prijslijst waarmee dit zou worden berekend, is nog niet '
        + 'vastgesteld. Wat daarvoor nodig is, staat in de toelichting bij de '
        + 'managementsamenvatting. De technische maat hierboven verandert daar niet door.'
      : `Geen bedrag, om dezelfde reden als bij ${UITKOMSTKOP[UITKOMSTSLEUTELS[0]]}: de prijslijst `
        + 'is nog niet vastgesteld.';
  }

  return {
    soort: 'klantregel',
    kop: UITKOMSTKOP[sleutel] || sleutel,
    regel,
  };
}

/* ============================================================================
   DE TECHNISCHE DIMENSIONERING — DEZELFDE TABEL VOOR NIVEAU 2 EN NIVEAU 3
   ----------------------------------------------------------------------------
   §3 noemt bij niveau 3 "Technische dimensionering" als eigen onderwerp, en bij
   niveau 2 de individuele analyse op basis van de aangeleverde gegevens. De
   dimensionering is in beide gevallen dezelfde uitkomst van `businesscase()`;
   het verschil tussen de twee documenten is of er BEDRAGEN bij staan.

   ELKE WEIGERING KRIJGT EEN RIJ. Een oplossing die niet kon worden
   gedimensioneerd verdwijnt niet uit de tabel: zij staat er met de reden. Een
   tabel die alleen de gelukte dimensioneringen toont, leest als "dit is alles
   wat er kan".
   ========================================================================== */
const DIMENSIEKOP = Object.freeze({
  pv: 'Zonnestroom',
  piek: 'Piekvermogen',
  batterij: 'Batterijopslag',
  peakshaving: 'Peak shaving',
  eigengebruik: 'Eigen gebruik',
  laden: 'Laadinfrastructuur',
  laadbalancering: 'Laadsturing',
  klimaat: 'Klimaat',
  carport: 'Solar carport',
  flexibiliteit: 'Flexibiliteit',
  collectief: 'Collectieve voorziening',
});

/** De maat van één gedimensioneerde oplossing, in woorden. */
function maatVan(sleutel, d) {
  if (!d?.ok) return null;
  const delen = [];
  if (sleutel === 'pv') {
    if (d.kwp_nieuw != null) delen.push(`${nf(d.kwp_nieuw, 1)} kWp`);
    if (d.kwh_per_jaar != null) delen.push(`${nf(Math.round(d.kwh_per_jaar))} kWh per jaar`);
  } else if (sleutel === 'batterij') {
    if (d.kwh != null) delen.push(`${nf(d.kwh, 1)} kWh`);
    if (d.kw != null) delen.push(`${nf(d.kw, 1)} kW`);
  } else if (sleutel === 'piek') {
    if (d.piek_kw != null) delen.push(`${nf(d.piek_kw, 1)} kW`);
    if (d.gecontracteerd_kw != null) delen.push(`contract ${nf(d.gecontracteerd_kw, 1)} kW`);
  } else if (sleutel === 'peakshaving') {
    if (d.vermogensbesparing_kw != null) delen.push(`${nf(d.vermogensbesparing_kw, 1)} kW van de piek`);
    if (d.piek_na_kw != null) delen.push(`piek na: ${nf(d.piek_na_kw, 1)} kW`);
  } else if (sleutel === 'eigengebruik') {
    if (d.deel != null) delen.push(`${nf(Math.round(d.deel * 100))} % van de opwek`);
  } else if (sleutel === 'laden') {
    if (d.stations != null) delen.push(`${nf(d.stations)} station(s)`);
    if (d.punten != null) delen.push(`${nf(d.punten)} laadpunt(en)`);
  } else if (sleutel === 'laadbalancering') {
    if (d.nodig === true) delen.push('nodig');
    if (d.nodig === false) delen.push('niet nodig');
  }
  if (!delen.length) return 'vastgesteld';
  return delen.join(' · ');
}

function dimensieTabel(bc) {
  const rijen = [];
  for (const [sleutel, kop] of Object.entries(DIMENSIEKOP)) {
    const d = bc.dimensies?.[sleutel];
    if (!d) continue;
    const maat = maatVan(sleutel, d);
    rijen.push([
      kop,
      maat || '—',
      d.ok ? (Array.isArray(d.grond) ? d.grond.join('; ') : (d.grond || 'uit de aangeleverde gegevens'))
        : zonderPunt(d.waarom || 'niet vast te stellen'),
    ]);
  }
  if (!rijen.length) return null;
  return {
    soort: 'tabel',
    kop: 'Technische dimensionering',
    kolommen: ['Oplossing', 'Maat', 'Waarop dit rust'],
    rijen,
    voet: 'Een maat is geen plan: wat er werkelijk past, blijkt uit de opname op locatie en de '
      + 'aansluitgegevens van de netbeheerder. Een oplossing zonder maat staat hier met de reden '
      + 'waarom zij niet is vast te stellen, en nooit als nul.',
  };
}

/* ─────────────────── wat de aanvrager heeft aangeleverd ─────────────────── */

function aangeleverdBlok(bc) {
  const ns = bc.niveaustand;
  const geldig = ns?.geldig || {};
  const regels = Object.entries(geldig).map(([sleutel, waarde]) => ({
    label: sleutel.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()),
    waarde: beschrijfWaarde(waarde),
    herkomst: HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT,
  }));
  if (!regels.length) return null;
  return {
    soort: 'kenmerken',
    kop: 'Wat u heeft aangeleverd',
    regels,
  };
}

/* ============================================================================
   EEN AANGELEVERD BESTAND WORDT BESCHREVEN EN NIET GEËCHOOD
   ----------------------------------------------------------------------------
   GEMETEN OP 6 DECEMBER 2026, EN DE LEKPOORT VOND HET: de eerste versie drukte
   de BESTANDSNAAM af — `${v.naam}` — en de proefgegevens heten
   `SYNTHETISCH-jaarnota-2026.pdf`. Regel F4 van `financieel/lekpoort.mjs` zoekt
   de statuswaarde `SYNTHETISCH` in een uitgaand document en vuurde op beide
   documenten: *"F4 op de JSON-bijlage: hier staat de statuswaarde
   SYNTHETISCH"*. Er is niets weggeschreven, en dat was de juiste uitkomst.

   DE SONDE IS NIET VERLAAGD. Het alternatief — F4 laten negeren wat in een
   bestandsnaam staat — zou een poort zwakker maken op precies het woord dat zij
   moet vinden. De REPARATIE zit aan de andere kant, en zij was ook zonder die
   poort juist geweest:

     EEN BESTANDSNAAM IS TEKST VAN DE KLANT. Hij komt uit een upload en komt
     daarmee ongefilterd in een document dat Vibe Energy uitgeeft. Wat een
     lezer nodig heeft is niet de naam maar het ANTWOORD op "wat hebben wij van
     u ontvangen": een soort, een omvang en bij kwartierdata het aantal regels.
     Dat is precies zo informatief en het draagt geen tekst die iemand anders
     heeft gekozen.
   ========================================================================== */
const MIMELABEL = Object.freeze({
  'application/pdf': 'PDF',
  'text/csv': 'CSV',
  'application/vnd.ms-excel': 'Excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'Excel',
  'image/jpeg': 'foto',
  'image/png': 'afbeelding',
});

function beschrijfBestand(v) {
  const delen = [];
  const label = MIMELABEL[v.soort];
  if (label) delen.push(label);
  else if (typeof v.soort === 'string' && v.soort.includes('/')) {
    /* ONBEKEND TYPE: de SUBnaam zonder de leverancier ervoor. `application/
       vnd.een-of-andere-leverancier+xml` zegt een lezer niets, en de volledige
       tekst is bovendien weer tekst die een ander heeft gekozen. */
    delen.push(String(v.soort).split('/')[1].replace(/[^a-z0-9.+-]/gi, '').slice(0, 24));
  }
  if (typeof v.bytes === 'number' && Number.isFinite(v.bytes) && v.bytes > 0) {
    delen.push(v.bytes >= 1_000_000
      ? `${nf(v.bytes / 1_000_000, 1)} MB`
      : `${nf(Math.round(v.bytes / 1000))} kB`);
  }
  if (typeof v.regels === 'number' && Number.isFinite(v.regels)) {
    delen.push(`${nf(v.regels)} regels`);
  }
  return delen.length ? `ontvangen · ${delen.join(' · ')}` : 'ontvangen';
}

/** De waarde van één aangeleverd gegeven in één regel, zonder de inhoud ervan. */
function beschrijfWaarde(w) {
  const v = w && typeof w === 'object' && 'waarde' in w ? w.waarde : w;
  if (v === null || v === undefined) return '—';
  if (typeof v === 'boolean') return v ? 'ja' : 'nee';
  if (typeof v === 'number') return nf(v, Number.isInteger(v) ? 0 : 1);
  if (Array.isArray(v)) return `${nf(v.length)} ${v.length === 1 ? 'post' : 'posten'}`;
  if (typeof v === 'object') {
    /* EEN BESTAND WORDT BESCHREVEN EN NIET AFGEDRUKT. Een jaarnota is een
       document van de klant; in de rapportage hoort dat het is ontvangen, niet
       wat erin staat en niet hoe het heet. */
    if (v.naam || v.bytes != null || v.soort) return beschrijfBestand(v);
    return 'aangeleverd';
  }
  /* EEN TEKSTWAARDE WORDT AFGEKAPT. Een aangeleverd veld is tekst van de klant,
     en een regel in een kenmerkenlijst is één regel. */
  return String(v).slice(0, 120);
}

function nogNodigBlok(bc) {
  const lijst = bc.nog_nodig || [];
  if (!lijst.length) return null;
  return {
    soort: 'tabel',
    kop: 'Wat er nog nodig is',
    kolommen: ['Gegeven', 'Wat het ontsluit', 'Waarom'],
    rijen: lijst.map((x) => [
      tekstOf(x.label ?? x.sleutel),
      tekstOf(x.ontsluit),
      zonderPunt(tekstOf(x.waarom ?? x.gevolg,
        'zonder dit gegeven blijft deze oplossing een aanname')),
    ]),
    voet: 'Deze lijst is de brug terug: elk gegeven hierboven maakt een volgende uitkomst mogelijk. '
      + 'Wij vullen geen van deze velden met een schatting.',
  };
}

/* ============================================================================
   DE VORM IS OPGEVRAAGD EN NIET GERADEN — EN DE EERSTE VERSIE RAADDE HEM FOUT
   ----------------------------------------------------------------------------
   GEMETEN VORM van `businesscase().voorbehouden[i]`, met `Object.keys()`:

     { vereiste: 'dakconstructie', uit_module: 'dak', voorbehoud: '…' }

   MIJN EERSTE VERSIE LAS `v.tekst || v.waarom || v` — en geen van die eerste
   twee bestaat. De terugval `String(v)` zette daarop letterlijk
   `[object Object]` op blad 5 van het niveau-2-document en blad 4 van de
   businesscase. `scripts/rapport/bladkeuring.mjs` vond het bij de eerste run:
   bevinding `onopgeloste_waarde`, ernst FOUT, "deze documenten zijn zo niet
   uitleverbaar". Precies dezelfde fout stond eerder in
   `module-portefeuille.mjs` beschreven — een terugval die een object als tekst
   afdrukt, is erger dan geen terugval.

   DE TERUGVAL IS NU EEN WEIGERING EN GEEN TEKST. Een voorbehoud waarvan de
   tekst niet te vinden is, verdwijnt uit het document en komt als `null` uit
   deze functie; een lege plek is beter dan een zichtbaar defect, en `[object
   Object]` kan hier niet meer ontstaan omdat er geen `String(object)` meer in
   staat.
   ========================================================================== */
function voorbehoudBlokken(bc) {
  return (bc.voorbehouden || []).map((v) => {
    if (typeof v === 'string') return { soort: 'voorbehoud', kop: 'Voorbehoud', tekst: v };
    const tekst = [v?.voorbehoud, v?.tekst, v?.waarom].find((x) => typeof x === 'string' && x.trim());
    if (!tekst) return null;
    /* DE KOP IS EEN KOP EN GEEN SLEUTEL. `v.vereiste` is `dakconstructie` —
       kleine letter, zonder spatie — en dat stond zo als kop op blad 4. Een
       kop in een klantdocument begint met een hoofdletter en draagt geen
       onderstrepingsteken; gezien bij de visuele controle van §30. */
    const ruw = v.kop || v.vereiste;
    const kop = ruw
      ? String(ruw).replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
      : 'Voorbehoud';
    return { soort: 'voorbehoud', kop, tekst };
  }).filter(Boolean);
}

/* ──────────────────── de scenario's en de gevoeligheid ─────────────────────── */

function scenarioTabel(bc) {
  const lijst = bc.scenarios || [];
  if (!lijst.length) return null;
  return {
    soort: 'tabel',
    kop: 'Scenariovergelijking',
    kolommen: ['Scenario', 'Investering', 'Besparing per jaar', 'Terugverdientijd'],
    rijen: lijst.map((s) => [
      s.naam,
      euro(s.investering) || '—',
      euro(s.besparing_per_jaar) || '—',
      s.terugverdientijd_jaar != null ? `${nf(s.terugverdientijd_jaar, 1)} jaar` : '—',
    ]),
    voet: 'Elk scenario is dezelfde berekening met één verschoven ingang. Een streepje betekent dat '
      + 'die uitkomst voor dit scenario niet is vastgesteld — niet dat zij nul is.',
  };
}

function gevoeligheidTabel(bc) {
  const lijst = bc.gevoeligheid || [];
  if (!lijst.length) return null;
  return {
    soort: 'tabel',
    kop: 'Gevoeligheidsanalyse',
    kolommen: ['Aanname', 'Waarde', 'Uitkomst'],
    rijen: lijst.map((g) => [
      tekstOf(g.aanname).replace(/_/g, ' '),
      typeof g.waarde === 'number' ? nf(g.waarde, g.waarde < 1 ? 2 : 1) : tekstOf(g.waarde),
      g.terugverdientijd_jaar != null
        ? `${nf(g.terugverdientijd_jaar, 1)} jaar`
        : (g.netto_contante_waarde != null ? `NCW ${euro(g.netto_contante_waarde)}` : '—'),
    ]),
    voet: 'Eén aanname per keer verschoven, de rest gelijk. Zo is te zien welke aanname de uitkomst '
      + 'werkelijk draagt.',
  };
}

function onderwerpTabel(bc) {
  const o = bc.onderwerpen;
  if (!o?.regels?.length) return null;
  return {
    soort: 'tabel',
    kop: 'De onderwerpen van een businesscase, één voor één',
    kolommen: ['Onderwerp', 'Stand', 'Wat er nog nodig is'],
    rijen: o.regels.map((r) => [
      tekstOf(r.onderwerp),
      tekstOf(r.status),
      zonderPunt(r.waarom || (Array.isArray(r.nodig) ? r.nodig.join('; ') : '')) || '—',
    ]),
    voet: `Van de ${nf(o.van)} onderwerpen die een volledige businesscase beslaat, staat hierboven `
      + 'per onderwerp of hij een dimensionering, een bedrag of niets opleverde. Een onderwerp dat '
      + 'niet aan de orde is, is iets anders dan een onderwerp dat ontbreekt.',
  };
}

function aannameTabel(bc) {
  const a = bc.aannames || {};
  const rijen = Object.entries(a)
    .filter(([, v]) => v && typeof v === 'object' && 'waarde' in v)
    .map(([sleutel, v]) => [
      sleutel.replace(/([A-Z])/g, ' $1').toLowerCase().replace(/^./, (c) => c.toUpperCase()),
      typeof v.waarde === 'number' ? nf(v.waarde, Number.isInteger(v.waarde) ? 0 : 3) : tekstOf(v.waarde),
      zonderPunt(v.waarom || '—'),
    ]);
  if (!rijen.length) return null;
  return {
    soort: 'tabel',
    kop: 'De parameters waarmee is gerekend',
    kolommen: ['Parameter', 'Waarde', 'Waarop deze waarde rust'],
    rijen,
    voet: 'Dit zijn de waarden waarmee de uitkomsten hierboven zijn berekend — niet de '
      + 'ontwerpwaarden. Is er een parameter vastgesteld die hiervan afwijkt, dan staat die waarde '
      + 'hier en niet de standaard.',
  };
}

/* ============================================================================
   HET DOCUMENTNUMMER
   ----------------------------------------------------------------------------
   `dataversie()` van engine.mjs, met het nummer van het basisrapport, de soort
   en de uitkomst als invoer. Geen tweede hashmotor: dezelfde functie, dezelfde
   `dv2-`-reeks, dezelfde belofte "dit document is te reproduceren".

   DE UITKOMST GAAT ER IN EN NIET ALLEEN DE SOORT. Zou alleen de soort meetellen,
   dan kregen twee businesscases over hetzelfde pand met verschillende
   aangeleverde gegevens hetzelfde nummer — en dat nummer is juist de belofte
   dat ze te onderscheiden zijn.
   ========================================================================== */
function documentnummer(basis, soort, uitkomst) {
  return dataversie({
    _basisdocument: basis || null,
    _documentsoort: soort,
    _uitkomst: uitkomst ?? null,
  });
}

/* De velden die elk afgeleid document van het basisrapport overneemt. */
function omslagUit(rapport, { titel = null, ondertitel = null } = {}) {
  return {
    vastgoedtype: rapport.vastgoedtype ?? null,
    typelabel: rapport.typelabel ?? null,
    titel: titel || rapport.titel,
    ondertitel: ondertitel || rapport.ondertitel,
    gemeente: rapport.gemeente,
    adres: rapport.adres ?? null,
    pand_id: rapport.pand_id ?? null,
    generatiedatum: rapport.generatiedatum,
    synthetisch: Boolean(rapport.synthetisch),
    /* DE NETBEHEERDERMODULE REIST MEE, met `kern: false`. De omslag leest de
       netbeheerder uit de modules (`netbeheerderUit()` in render.mjs); zonder
       deze module zou daar "zie de netbeheerdermodule" staan op een document
       dat die module niet heeft. Zij staat in de bijlage omdat zij in een
       businesscase technische onderbouwing is en geen kernboodschap. */
    _netbeheerder: (rapport.modules || []).find((m) => m.sleutel === 'netbeheerder') || null,
  };
}

function metNetbeheerder(omslag, modules) {
  const { _netbeheerder, ...rest } = omslag;
  const extra = _netbeheerder
    ? [{ ..._netbeheerder, kern: false }]
    : [];
  return { rest, modules: [...modules, ...extra] };
}

/* ============================================================================
   NIVEAU 2 — DE INDIVIDUELE ENERGIEANALYSE
   ----------------------------------------------------------------------------
   §3: *"De individuele energieanalyse gebruikt aanvullende klantgegevens,
   bestaande installaties, aansluitgegevens, energieverbruik, kwartierdata en
   toekomstplannen."* Wat §3 er NIET bij noemt zijn prijzen; die horen bij
   niveau 3. Dit document draagt daarom GEEN bedrag — niet omdat er geen is,
   maar omdat het niveau er niet over gaat.
   ========================================================================== */
export function niveau2Document(rapport, bc) {
  if (!rapport || rapport.status !== 'GEREED') {
    return { ok: false, waarom: 'een niveau-2-document rust op een afgeronde eerste rapportage' };
  }
  if (!bc?.ok) {
    return {
      ok: false,
      waarom: `er is geen bruikbare analyse: ${bc?.waarom || 'onbekend'}`,
      fouten: bc?.fouten || null,
    };
  }

  const omslag = omslagUit(rapport);
  const modules = [
    {
      naam: 'Uw gegevens en wat zij opleveren',
      sleutel: 'niveau2-gegevens',
      status: MODULESTATUS.GEREED,
      kern: true,
      bronnen: [BRON_AANGELEVERD],
      blokken: [
        {
          soort: 'kpi',
          kop: 'Wat deze analyse heeft bereikt',
          kpis: [
            { label: 'Bereikt niveau', waarde: tekstOf(bc.niveau), herkomst: NIVEAULABEL[bc.niveau] || '' },
            {
              label: 'Gegevens aangeleverd',
              waarde: nf(Object.keys(bc.niveaustand?.geldig || {}).length),
              herkomst: 'door u verstrekt',
            },
            {
              label: 'Nog nodig',
              waarde: nf((bc.nog_nodig || []).length),
              herkomst: 'voor een volledige businesscase',
            },
          ],
        },
        aangeleverdBlok(bc),
        nogNodigBlok(bc),
      ].filter(Boolean),
    },
    {
      naam: 'Wat uw gegevens technisch mogelijk maken',
      sleutel: 'niveau2-dimensionering',
      status: MODULESTATUS.GEREED,
      kern: true,
      bronnen: [BRON_AANGELEVERD],
      blokken: [
        dimensieTabel(bc),
        {
          soort: 'voorbehoud',
          kop: 'Waarom hier geen bedragen staan',
          tekst: 'Deze analyse is niveau 2: zij zet uw gegevens om in technische maten. De '
            + 'investering, de besparing en de terugverdientijd horen bij niveau 3, de '
            + 'businesscase, omdat daarvoor vastgestelde prijzen en rekenparameters nodig zijn. '
            + 'Wij zetten die stap graag met u, en pas nadat u deze maten heeft gezien.',
        },
        ...voorbehoudBlokken(bc),
      ].filter(Boolean),
    },
  ];

  const samen = metNetbeheerder(omslag, modules);
  return {
    ok: true,
    status: 'GEREED',
    documentsoort: DOCUMENTSOORT.NIVEAU2,
    ...samen.rest,
    modules: samen.modules,
    bronnen: [...new Set(samen.modules.flatMap((m) => m.bronnen || []))],
    geweigerd: rapport.geweigerd || [],
    dataversie: documentnummer(rapport.dataversie, DOCUMENTSOORT.NIVEAU2, {
      niveau: bc.niveau,
      geldig: Object.keys(bc.niveaustand?.geldig || {}).sort(),
      dimensies: Object.fromEntries(Object.entries(bc.dimensies || {})
        .map(([k, v]) => [k, Boolean(v?.ok)])),
    }),
  };
}

/* De bronnaam van een aangeleverd gegeven. Hij moet op het `_gebruiker`-patroon
   van `BRONSLEUTEL` passen, anders is dit voor de licentiepoort een bron met
   een onbekend gebruiksrecht en weigert poort L1 het hele document. */
const BRON_AANGELEVERD = 'gegevens van de aanvrager, door u opgegeven';

/* ============================================================================
   NIVEAU 3 — DE TECHNISCHE EN FINANCIËLE BUSINESSCASE
   ========================================================================== */
export function businesscaseDocument(rapport, bc, { op = null, register = null } = {}) {
  if (!rapport || rapport.status !== 'GEREED') {
    return { ok: false, waarom: 'een businesscasedocument rust op een afgeronde eerste rapportage' };
  }
  if (!bc?.ok) {
    return {
      ok: false,
      waarom: `er is geen bruikbare businesscase: ${bc?.waarom || 'onbekend'}`,
      fouten: bc?.fouten || null,
    };
  }

  /* ==========================================================================
     DE BUITENDEUR, EN NIET DE MOTOR
     --------------------------------------------------------------------------
     `bc.financieel` komt uit `bereken()`. Dat is de interne route. Voor een
     document gaat dezelfde invoer opnieuw door `rekenMetGoedkeuring()`, die
     eerst de prijsVERSIE beoordeelt en pas daarna rekent. Zonder vastgestelde
     goedkeuring levert dat zes weigeringen MET reden en geen bedrag.

     DE INVOER KOMT UIT DE BUSINESSCASE ZELF (`bc.invoer`) en wordt hier niet
     opnieuw samengesteld. Twee plekken die dezelfde invoer bouwen, lopen uiteen
     — en dan staat er in het document een bedrag over een andere opstelling dan
     waarover de dimensionering gaat.
     ====================================================================== */
  const klant = rekenMetGoedkeuring(bc.invoer || {}, {
    ...(op ? { op } : {}),
    register,
  });

  const uitkomstblokken = UITKOMSTSLEUTELS
    .map((s) => uitkomstBlok(s, klant[s], klant.goedkeuring))
    .filter(Boolean);

  const omslag = omslagUit(rapport);
  const modules = [
    {
      naam: 'Managementsamenvatting',
      sleutel: 'bc-samenvatting',
      status: MODULESTATUS.GEREED,
      kern: true,
      bronnen: [BRON_AANGELEVERD],
      blokken: [
        {
          soort: 'kpi',
          kop: 'De kerncijfers van deze businesscase',
          kpis: [
            {
              label: 'Opgesteld vermogen',
              waarde: bc.dimensies?.pv?.ok ? `${nf(bc.dimensies.pv.kwp_nieuw, 1)} kWp` : '—',
              herkomst: bc.dimensies?.pv?.ok ? 'berekend' : 'niet vastgesteld',
            },
            {
              label: 'Batterijopslag',
              waarde: bc.dimensies?.batterij?.ok ? `${nf(bc.dimensies.batterij.kwh, 1)} kWh` : '—',
              herkomst: bc.dimensies?.batterij?.ok ? 'berekend' : 'niet vastgesteld',
            },
            {
              label: 'Investering',
              waarde: klant.investeringsindicatie?.toonbaar
                ? euro(klant.investeringsindicatie.bedrag) : '—',
              herkomst: klant.investeringsindicatie?.toonbaar
                ? `prijsversie ${klant.prijsversie}` : 'geen vastgestelde prijs',
            },
            {
              label: 'Terugverdientijd',
              waarde: klant.terugverdientijd?.toonbaar
                ? `${nf(klant.terugverdientijd.bedrag, 1)} jaar` : '—',
              herkomst: klant.terugverdientijd?.toonbaar
                ? `prijsversie ${klant.prijsversie}` : 'geen vastgestelde prijs',
            },
          ],
          voet: `Deze businesscase staat op niveau ${bc.niveau} (${
            bc.niveaulabel || NIVEAULABEL[bc.niveau] || '—'}). Een streepje betekent dat die `
            + 'uitkomst niet is vastgesteld — nooit dat zij nul is.',
        },
        {
          soort: 'voorbehoud',
          kop: klant.toonbaar === false && klant.goedkeuring?.bruikbaar === false
            ? 'Waarom er geen bedragen in dit document staan'
            : 'Onder welke prijsversie deze bedragen staan',
          /* DE REDEN IN KLANTTAAL EN NIET IN VELDNAMEN. Hier stond
             `zonderPunt(klant.goedkeuring.waarom)` — de technische melding, die
             `goedgekeurd_door, vastgesteld_op, geldig_tot` voluit noemt en met
             een kleine letter begint omdat zij voor een logregel is geschreven.
             Gezien op blad 2 bij de visuele controle van §30. De melding zelf
             blijft ongewijzigd in `financieel_klant` staan; wat op het blad komt
             is deze zin, met de prijsversie erin zodat F5 van de lekpoort haar
             terugvindt. */
          tekst: klant.goedkeuring?.bruikbaar === false
            ? `Er staat in dit document geen bedrag. Prijsversie ${klant.prijsversie} is nog niet `
              + 'door de directie vastgesteld, en een bedrag onder een niet-vastgestelde prijslijst '
              + 'zou een bedrag zijn waarvoor niemand staat. '
              + 'De technische dimensionering hieronder is wel volledig: die rust op uw gegevens en '
              + 'niet op een prijs. Zodra de prijslijst is vastgesteld, levert hetzelfde document de '
              + 'bedragen — zonder dat er iets aan de berekening verandert.'
            : `Alle bedragen in dit document zijn berekend met prijsversie ${
              klant.prijsversie}, vastgesteld op ${klant.goedkeuring?.vastgesteld_op} door ${
              klant.goedkeuring?.goedgekeurd_door}. Een definitieve commerciële offerte vraagt `
              + 'daarnaast een menselijke technische en financiële goedkeuring; die staat op de '
              + 'offerte en niet op dit document.',
        },
      ],
    },
    {
      naam: 'Technische dimensionering',
      sleutel: 'bc-dimensionering',
      status: MODULESTATUS.GEREED,
      kern: true,
      bronnen: [BRON_AANGELEVERD],
      blokken: [dimensieTabel(bc), ...voorbehoudBlokken(bc)].filter(Boolean),
      bijlage: { blokken: [aangeleverdBlok(bc)].filter(Boolean) },
    },
    {
      naam: 'De financiële uitkomst',
      sleutel: 'bc-financieel',
      status: uitkomstblokken.length ? MODULESTATUS.GEREED : MODULESTATUS.LEEG,
      kern: true,
      bronnen: [BRON_AANGELEVERD],
      waarom: uitkomstblokken.length ? undefined
        : 'de rekenkern leverde geen enkele uitkomst om af te drukken',
      blokken: uitkomstblokken,
    },
    {
      naam: 'Scenario’s en gevoeligheid',
      sleutel: 'bc-scenarios',
      status: MODULESTATUS.GEREED,
      kern: true,
      bronnen: [BRON_AANGELEVERD],
      blokken: [scenarioTabel(bc), gevoeligheidTabel(bc), nogNodigBlok(bc)].filter(Boolean),
    },
    {
      /* NAAR DE BIJLAGE, EN OP FUNCTIE GEKOZEN: deze twee tabellen zijn
         BEREKENINGSVERANTWOORDING en uitgebreide technische detaillering — de
         twee soorten die §8 bij naam naar de technische bijlage verwijst. Zij
         dragen geen bewering over het object en geen bronvermelding, dus
         verschuift er niets in wat het kerndocument zegt. */
      naam: 'Berekeningsverantwoording',
      sleutel: 'bc-verantwoording',
      status: MODULESTATUS.GEREED,
      kern: false,
      bronnen: [BRON_AANGELEVERD],
      blokken: [aannameTabel(bc), onderwerpTabel(bc)].filter(Boolean),
    },
  ].filter((m) => (m.blokken || []).length || m.status === MODULESTATUS.LEEG);

  const samen = metNetbeheerder(omslag, modules);
  return {
    ok: true,
    status: 'GEREED',
    documentsoort: DOCUMENTSOORT.BUSINESSCASE,
    ...samen.rest,
    modules: samen.modules,
    bronnen: [...new Set(samen.modules.flatMap((m) => m.bronnen || []))],
    geweigerd: rapport.geweigerd || [],
    /* DE KLANTUITKOMST REIST MEE, zodat een aanroeper kan zien WAT er is
       afgedrukt zonder het document te hoeven lezen. Dit is de uitkomst van de
       buitendeur en niet die van de motor. */
    financieel_klant: klant,
    dataversie: documentnummer(rapport.dataversie, DOCUMENTSOORT.BUSINESSCASE, {
      niveau: bc.niveau,
      prijsversie: klant.prijsversie,
      staat: klant.goedkeuring?.staat || null,
      invoer: bc.invoer || null,
    }),
  };
}

/* ============================================================================
   DE OFFERTE — §26, EN DE TWEE GOEDKEURINGEN STAAN OP HET BLAD
   ----------------------------------------------------------------------------
   `naarOfferteregels()` levert de regels en weigert zonder een technische ÉN
   een financiële goedkeuring, elk met een naam. Dit document drukt die twee
   namen AF, en dat is geen opsmuk: §3 eist menselijke goedkeuring voor een
   definitieve commerciële offerte, en een goedkeuring die alleen in een
   databasekolom staat, staat niet op de offerte.

   WAT ER NIET IN KOMT, STAAT ERIN. `niet_opgenomen` draagt per post de reden —
   werkzaamheden zonder vastgesteld tarief, oplossingen zonder prijs,
   catalogusregels zonder productverwijzing. Een offerte die die posten
   weglaat, leest als "inbegrepen".
   ========================================================================== */
export function offertedocument(rapport, overdracht, bc, {
  nu = null, op = null, register = null,
} = {}) {
  if (!rapport || rapport.status !== 'GEREED') {
    return { ok: false, waarom: 'een offertedocument rust op een afgeronde eerste rapportage' };
  }
  if (!overdracht?.ok) {
    return {
      ok: false,
      waarom: `er is geen aangenomen offerte-overdracht: ${overdracht?.waarom || 'onbekend'}`,
    };
  }

  /* ==========================================================================
     DE PRIJSVERSIE VAN DE OFFERTEREGELS MOET DE GOEDGEKEURDE VERSIE ZIJN
     --------------------------------------------------------------------------
     GEMETEN GAT, 6 december 2026, en het was niet klein. `naarOfferteregels()`
     haalt zijn prijs per eenheid uit `businesscase.financieel`, en dat object
     komt van `bereken()` — de route van de MOTOR. Die route rekent met de
     prijsversie zoals zij op schijf staat, goedgekeurd of niet, en met
     `testcontext: true` zelfs met SYNTHETISCHE prijzen.

     Gemeten gevolg zonder deze poort: met een synthetisch testregister leverde
     de overdracht twee regels van samen € 934.000 en rendeerde dit document ze
     ZONDER MARKERING. Dat is precies het bedrag waarvoor niemand staat.

     DEZE POORT GEBRUIKT DE BESTAANDE BUITENDEUR en bedenkt geen eigen regel:
     `rekenMetGoedkeuring()` beoordeelt de prijsVERSIE, en alleen een
     GOEDGEKEURDE versie waarvan de naam gelijk is aan die van de regels laat
     een offertedocument bestaan. Twee verschillende versies is geen detail: dan
     zijn de regels onder een andere lijst geprijsd dan de lijst die is
     vastgesteld.
     ====================================================================== */
  const klant = rekenMetGoedkeuring(bc?.invoer || {}, {
    ...(op ? { op } : {}),
    register,
  });
  const versieRegels = overdracht.herkomst?.prijsversie || null;
  if (!klant.goedkeuring?.bruikbaar) {
    return {
      ok: false,
      waarom: `er mag geen offertedocument van deze regels worden gemaakt: ${
        zonderPunt(klant.goedkeuring?.waarom || 'de prijsversie is niet beoordeeld')}. Een offerte `
        + 'is het document waarin een bedrag bindend wordt; een niet-vastgestelde prijslijst mag '
        + 'daar niet in belanden.',
      prijsversie_regels: versieRegels,
      goedkeuring: klant.goedkeuring || null,
    };
  }
  if (versieRegels && versieRegels !== klant.prijsversie) {
    return {
      ok: false,
      waarom: `de offerteregels zijn geprijsd met versie '${versieRegels}' en de goedgekeurde `
        + `versie is '${klant.prijsversie}'. Dan staat er in de offerte een bedrag onder een lijst `
        + 'die niet is vastgesteld. Bouw de overdracht opnieuw op de goedgekeurde versie.',
      prijsversie_regels: versieRegels,
      goedkeuring: klant.goedkeuring,
    };
  }
  /* ==========================================================================
     EN DE VERSIE GOEDGEKEURD ZIJN IS NIET GENOEG — DE POSTEN MOETEN HET OOK ZIJN
     --------------------------------------------------------------------------
     GEMETEN, 6 december 2026, en het was de scherpste van de drie poorten.
     `beoordeelPrijsversie()` beoordeelt de LIJST als geheel; de afzonderlijke
     POSTEN hebben hun eigen status. Een register met een goedgekeurde wortel en
     SYNTHETISCHE posten komt dus langs de twee poorten hierboven, waarna
     `rekenMetGoedkeuring()` zonder testcontext op ONTBREEKT uitkomt — terwijl
     `naarOfferteregels()` zijn prijs per eenheid uit de MOTORroute haalde en wél
     regels leverde. Over dat verschil van vier uitkomsten tegen één bedrag
     bestond geen poort.

     ZONDER DEZE POORT kwam het eruit als een gegooide renderer: de witte lijst
     van `maakKlantregel()` weigerde terecht de status ONTBREEKT op een bedrag,
     met `offertedocument()` dat `ok: true` had gemeld. Dat is een landmijn voor
     de aanroeper: de reden hoort bij het SAMENSTELLEN te komen, niet bij het
     opmaken. Er is niets aan de witte lijst veranderd — zij deed precies wat ze
     moet doen; wat erbij is gekomen, is dat deze laag dezelfde grond eerder
     vindt en benoemt.
     ====================================================================== */
  if (!klant.investeringsindicatie?.toonbaar) {
    return {
      ok: false,
      waarom: 'de offerteregels dragen een prijs die de klantroute niet afgeeft: '
        + `${zonderPunt(klant.investeringsindicatie?.waarom || klant.waarom
          || 'er is geen investeringsindicatie langs de goedgekeurde route')}. `
        + 'De regels komen dan uit de interne rekenroute en niet uit de route naar een '
        + 'klantdocument, en dat verschil mag een offerte niet overbruggen.',
      prijsversie_regels: versieRegels,
      goedkeuring: klant.goedkeuring,
      ontbrekende_posten: klant.investeringsindicatie?.ontbrekende_posten || [],
    };
  }

  const g = overdracht.goedkeuring || {};
  const regelrijen = (overdracht.regels || []).map((r) => [
    r.omschrijving,
    nf(r.aantal, Number.isInteger(r.aantal) ? 0 : 2),
    r.eenheid,
    euro(r.prijs_excl) || '—',
    euro(r.aantal * r.prijs_excl * (1 - (r.korting_pct || 0) / 100)) || '—',
  ]);

  const grondrijen = (overdracht.gronden || []).map((x) => [
    x.omschrijving,
    tekstOf(x.grond),
  ]);

  const nietrijen = [...(overdracht.niet_opgenomen || []), ...nietOpgenomen(bc || { ok: true })]
    /* DEZELFDE POST TWEE KEER IS ÉÉN POST. `naarOfferteregels()` neemt
       `nietOpgenomen(businesscase)` zelf al op; wie hier de businesscase
       meegeeft, mag niet twee keer dezelfde regel krijgen. */
    .filter((x, i, rij) => rij.findIndex((y) => y.oplossing === x.oplossing
      && y.waarom === x.waarom) === i)
    .map((x) => [
      tekstOf(x.oplossing),
      zonderPunt(x.waarom || '—'),
      tekstOf(x.ontbreekt),
    ]);

  const omslag = omslagUit(rapport, {
    ondertitel: `Offerte ${overdracht.deal} · ${rapport.ondertitel}`,
  });

  const modules = [
    {
      naam: 'Wat wij voor u leveren',
      sleutel: 'offerte-regels',
      status: MODULESTATUS.GEREED,
      kern: true,
      bronnen: [BRON_AANGELEVERD],
      blokken: [
        {
          soort: 'tabel',
          kop: 'Offerteregels',
          kolommen: ['Omschrijving', 'Aantal', 'Eenheid', 'Prijs per eenheid', 'Totaal'],
          rijen: regelrijen,
          voet: `Alle bedragen zijn exclusief btw en zijn berekend met prijsversie ${
            overdracht.herkomst?.prijsversie}${
            overdracht.herkomst?.op_projectprijs ? ' (projectprijs)' : ''}. Controletotaal `
            + `${euro(overdracht.controletotaal_excl)} exclusief btw. Het btw-tarief en het `
            + 'eindtotaal worden vastgesteld in de offerteomgeving; dit document is de '
            + 'voorbereiding daarvan.',
        },
        /* HET CONTROLETOTAAL GAAT DOOR DE WITTE LIJST, net als elk ander bedrag
           in een klantdocument. Dat is geen dubbeling van de poort hierboven:
           die beoordeelt de VERSIE, deze beoordeelt de UITKOMST — de velden, de
           status en de aanwezigheid van een goedkeuring met een naam. Een
           SYNTHETISCHE status komt hier dus niet langs. */
        {
          soort: 'klantregel',
          kop: 'Controletotaal',
          regel: {
            toonbaar: true,
            /* DE STATUS VAN DE POST EN NIET VAN HET GEHEEL. `klant.status` is de
               samengestelde stand over zes uitkomsten; de witte lijst
               beoordeelt één regel. Gemeten: met `klant.status` kwam hier
               ONTBREEKT te staan op een document waarvan de
               investeringsindicatie wél was goedgekeurd. */
            status: klant.investeringsindicatie.status,
            prijsversie: klant.prijsversie,
            goedkeuring: klant.goedkeuring,
            herkomst: HERKOMSTKLASSE.BEREKEND,
            eenheid: 'euro',
            bedrag: overdracht.controletotaal_excl,
            stappen: (overdracht.regels || []).map((r) => ({
              wat: r.omschrijving,
              waarde: Number((r.aantal * r.prijs_excl * (1 - (r.korting_pct || 0) / 100)).toFixed(2)),
              eenheid: 'euro',
              getal: euro(r.aantal * r.prijs_excl * (1 - (r.korting_pct || 0) / 100)),
              bron: `${nf(r.aantal, Number.isInteger(r.aantal) ? 0 : 2)} ${r.eenheid} × ${
                euro(r.prijs_excl)}`,
            })),
            grondslag: 'De som van de offerteregels exclusief btw. Het btw-tarief en het eindtotaal '
              + 'worden in de offerteomgeving vastgesteld; dit getal is een controlegetal en niet '
              + 'het eindtotaal van de offerte.',
          },
        },
        {
          soort: 'kenmerken',
          kop: 'Wie deze offerte heeft goedgekeurd',
          /* HET VELD `bron` IS EEN BRONNAAM EN GEEN BIJSCHRIFT, en dat is op
             6 december 2026 gemeten in de portefeuillemodule: daar stond een
             NOEMER in `bron` en vuurde licentiepoort L1 twee keer BLOKKEREND —
             "deze bron staat niet in RECHTEN". `ontleed()` leest `r.bron` als
             de bron van het gegeven. Een datum hoort dus in de WAARDE.
             Hier stond die fout latent: dit document heeft nog geen route die
             de licentiepoort draait, dus hij zou pas vuren bij de eerste
             uitgifte. */
          regels: [
            {
              label: 'Technische goedkeuring',
              waarde: g.technisch?.door
                ? `${g.technisch.door}${g.technisch.op ? ` · ${g.technisch.op}` : ''}`
                : '—',
            },
            {
              label: 'Financiële goedkeuring',
              waarde: g.financieel?.door
                ? `${g.financieel.door}${g.financieel.op ? ` · ${g.financieel.op}` : ''}`
                : '—',
            },
            { label: 'Overdracht door', waarde: g.overdracht_door || '—' },
            { label: 'Deal', waarde: tekstOf(overdracht.deal) },
            { label: 'Regelkenmerk', waarde: tekstOf(overdracht.regelhash) },
          ],
          voet: 'Een offerte van Vibe Energy gaat uitsluitend uit nadat een mens de techniek en een '
            + 'mens de financiën heeft goedgekeurd. Beide namen staan hierboven; zonder beide '
            + 'bestaat dit document niet.',
        },
      ],
    },
    {
      naam: 'Wat er NIET in deze offerte zit',
      sleutel: 'offerte-niet-opgenomen',
      status: nietrijen.length ? MODULESTATUS.GEREED : MODULESTATUS.LEEG,
      kern: true,
      bronnen: [BRON_AANGELEVERD],
      waarom: nietrijen.length ? undefined
        : 'er is geen post die buiten deze offerte valt',
      blokken: nietrijen.length
        ? [{
          soort: 'tabel',
          kop: 'Niet opgenomen, met de reden',
          kolommen: ['Post', 'Waarom niet', 'Wat ervoor nodig is'],
          rijen: nietrijen,
          voet: 'Deze posten staan hier zodat niemand ze als inbegrepen leest. Een regel van € 0 zou '
            + 'als "gratis" lezen terwijl zij "nog niet vastgesteld" betekent.',
        }]
        : [],
    },
    {
      /* NAAR DE BIJLAGE OP FUNCTIE: de gronden per regel zijn
         BEREKENINGSVERANTWOORDING (§8), geen bronvermelding en geen voorbehoud. */
      naam: 'Waarop de hoeveelheden rusten',
      sleutel: 'offerte-gronden',
      status: MODULESTATUS.GEREED,
      kern: false,
      bronnen: [BRON_AANGELEVERD],
      blokken: grondrijen.length
        ? [{
          soort: 'tabel',
          kop: 'De grond per regel',
          kolommen: ['Regel', 'Waarop de hoeveelheid rust'],
          rijen: grondrijen,
        }]
        : [],
    },
  ].filter((m) => (m.blokken || []).length || m.status === MODULESTATUS.LEEG);

  const samen = metNetbeheerder(omslag, modules);
  return {
    ok: true,
    status: 'GEREED',
    documentsoort: DOCUMENTSOORT.OFFERTE,
    ...samen.rest,
    modules: samen.modules,
    bronnen: [...new Set(samen.modules.flatMap((m) => m.bronnen || []))],
    geweigerd: rapport.geweigerd || [],
    /* DE IDENTITEIT VAN DE OVERDRACHT REIST MEE. `regelhash` is het kenmerk
       waarop twee overdrachten met dezelfde regels dezelfde offerte zijn; hij
       hoort dus in het documentnummer én opvraagbaar te zijn. */
    deal: overdracht.deal,
    regelhash: overdracht.regelhash,
    financieel_klant: klant,
    ...(nu ? { opgemaakt_op: nu } : {}),
    dataversie: documentnummer(rapport.dataversie, DOCUMENTSOORT.OFFERTE, {
      deal: overdracht.deal,
      regelhash: overdracht.regelhash,
      prijsversie: overdracht.herkomst?.prijsversie || null,
    }),
  };
}
