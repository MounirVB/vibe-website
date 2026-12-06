/* ============================================================================
   PORTEFEUILLE-INTELLIGENCE — van een geüploade lijst naar panden
   ----------------------------------------------------------------------------
   PROP-02. Een eigenaar, corporatie of beheerder levert zijn bezit aan als
   CSV uit Excel. Deze laag maakt daar panden van: lezen, valideren,
   ontdubbelen, optellen en prioriteren. Daarna kan de engine er rapportages
   over maken.

   De vorm die hieruit komt sluit aan op contracten.mjs: elk getal draagt zijn
   HERKOMSTKLASSE, en alles wat uit het bestand van de klant komt is
   DOOR_GEBRUIKER_VERSTREKT — nooit VASTGESTELD_FEIT. Wij hebben het niet
   gemeten, de klant heeft het opgeschreven.

   ZEVEN DINGEN DIE HIER MET OPZET ZO ZIJN:

   1. EIGEN CSV-PARSER, geen bibliotheek. Niet uit principe, maar omdat de
      vallen die wij moeten vangen (BOM, CRLF, puntkomma, komma binnen
      aanhalingstekens, een regelovergang binnen een veld) precies de vallen
      zijn waarin een los gekozen pakket per versie anders beslist. En elke
      fout moet een REGELNUMMER dragen dat naar het bestand van de klant
      verwijst; een parser die regels stil overslaat kan dat niet.

   2. EEN RIJ ZONDER HERKENBAAR ADRES IS EEN FOUT, geen stille overslag. Wie
      37 van de 40 panden rapporteert en de andere drie weglaat, levert een
      totaal dat de klant niet kan controleren.

   3. EEN TOTAAL DRAAGT ZIJN NOEMER. Een som over 3 van de 50 objecten is
      misleidend zonder "3 van de 50". Onder DEKKINGSDREMPEL geeft deze
      module het getal HELEMAAL NIET — net zoals een financiële uitkomst in
      contracten.mjs geen `bedrag` krijgt wanneer `toonbaar` false is. Een
      renderer die per ongeluk toch optelt, heeft dan niets om af te drukken.

   4. TWEE ADRESSEN IN HETZELFDE PAND ZIJN ÉÉN PAND voor het dak. Daarom wordt
      dakoppervlak bij samenvoegen GEMAXIMEERD en niet opgeteld: twee huurders
      die elk "het dak" van 1.200 m² opgeven, leveren anders 2.400 m² dak dat
      niet bestaat. Vloeroppervlak wordt wél opgeteld — dat is per eenheid.

   5. CSV-INJECTIE. Een veld dat met = + - of @ begint, wordt door Excel en
      LibreOffice als formule uitgevoerd zodra de uitvoer wordt geopend. Dat
      is de uitvoerkant van een invoerprobleem, dus het staat op BEIDE plekken:
      `valideerRij` haalt het teken uit tekstvelden en meldt het, en
      `schrijfCsv` neutraliseert nog een keer, want dat is de grens waar het
      bestand de deur uit gaat.

   6. GEEN VERBRUIKSGEGEVENS. `VERBODEN_AANVRAAGVELDEN` in contracten.mjs
      verbiedt jaarverbruik, EAN, meterstand en contractvermogen in een
      aanvraag. Deze laag voedt aanvragen, dus een bestand met zo'n kolom
      wordt niet half gelezen: de kolom wordt GEWEIGERD en haar waarden
      bestaan nergens in de uitvoer. Persoonsgegevens (contactpersoon,
      e-mail, telefoon) gaan om dezelfde reden het bestand niet in.

   7. 10.000 RIJEN. De ontleder is incrementeel: hij draagt nooit meer dan het
      record waar hij aan werkt. `verwerkPortefeuille` leest in brokken en
      ontdubbelt onderweg, zodat het bestand, de rijen en de objecten niet
      alle drie tegelijk in het geheugen staan.
   ========================================================================== */
import { HERKOMSTKLASSE, VASTGOEDTYPEN, VERBODEN_AANVRAAGVELDEN } from './contracten.mjs';
/* DE TOEREKENINGSREGEL WORDT GEBRUIKT EN NIET NAGEBOUWD — zie `zonpotentieel()`
   onderaan dit bestand voor wat er vóór deze import stond en waarom dat fout
   was. `somPotentieel()` is de enige optelling in deze repository die "elk pand
   één keer" als EIGENSCHAP van haar uitkomst afgeeft. */
import { AAN, maakPotentieel, somPotentieel } from './toerekening.mjs';
import {
  rekenZonOpTotaal, vermogenUit, opbrengstUit, BEREKENINGSVERSIE as BEREKENINGSVERSIE_ZON,
} from './zon/kern.mjs';

export const PORTEFEUILLESTATUS = {
  GEREED: 'GEREED',
  LEEG: 'LEEG',          // een geldige uitkomst, met de reden erbij
  GEWEIGERD: 'GEWEIGERD', // dit bestand kan geen portefeuille zijn
};

export const FOUTCODE = {
  /* blokkerend — de rij levert geen object op */
  GEEN_ADRES: 'GEEN_ADRES',
  HUISNUMMER_ONGELDIG: 'HUISNUMMER_ONGELDIG',
  /* niet blokkerend — de rij blijft bruikbaar, het veld niet */
  POSTCODE_ONGELDIG: 'POSTCODE_ONGELDIG',
  NUMMERREEKS: 'NUMMERREEKS',
  GETAL_ONLEESBAAR: 'GETAL_ONLEESBAAR',
  LABEL_ONLEESBAAR: 'LABEL_ONLEESBAAR',
  TYPE_ONBEKEND: 'TYPE_ONBEKEND',
  FORMULETEKEN: 'FORMULETEKEN',
  BAG_ID_VORM: 'BAG_ID_VORM',
  ALLEEN_PANDID: 'ALLEEN_PANDID',
  /* bestandsniveau */
  VELDAANTAL: 'VELDAANTAL',
  AANHALING_NIET_GESLOTEN: 'AANHALING_NIET_GESLOTEN',
  AANHALING_RESIDU: 'AANHALING_RESIDU',
};

/* Onder deze dekking geeft `aggregeer` het getal niet. Een gekozen grens, geen
   gemeten: de helft is de plek waar een som meer verzwijgt dan hij zegt. */
export const DEKKINGSDREMPEL = 0.5;

/* Onder dit aandeel van de gewichten is een score geen rangorde maar een
   gokje, en dan zegt deze module dat in plaats van een rang te geven. */
export const RANGSCHIKDREMPEL = 0.5;

/* ======================================================================== 1
   CSV-ONTLEDER
   De kandidaten voor het scheidingsteken. Puntkomma eerst: een Nederlandse
   Excel exporteert met puntkomma, omdat de komma hier het decimaalteken is.
   ====================================================================== */
const KANDIDAATSCHEIDERS = [';', ',', '\t', '|'];
const BOM = '\ufeff';

/**
 * Kiest het scheidingsteken op de eerste echte regel (commentaar en lege
 * regels overgeslagen) en telt daarbij alleen BUITEN aanhalingstekens.
 *
 * GEMETEN VAL. Zonder die voorwaarde kiest een puntkomma-bestand met één veld
 * `"Ratio 16, Duiven"` de komma, en dan is elke rij één kolom te lang en staat
 * het huisnummer in de plaatskolom.
 *
 * @returns {{klaar: boolean, scheider: string}} klaar is false zolang er nog
 *   geen volledige regel is binnengekomen; dan zijn de tellingen onbetrouwbaar.
 */
export function verkenScheider(tekst, commentaarteken = '#') {
  let inAanhaling = false;
  let begin = 0;
  const telling = new Map(KANDIDAATSCHEIDERS.map((k) => [k, 0]));

  for (let i = 0; i < tekst.length; i += 1) {
    const c = tekst[i];
    if (c === '"') { inAanhaling = !inAanhaling; continue; }
    if (inAanhaling) continue;
    if (c !== '\n' && c !== '\r') {
      if (telling.has(c)) telling.set(c, telling.get(c) + 1);
      continue;
    }
    /* Einde van een regel. Is dit een regel die meetelt? */
    const regel = tekst.slice(begin, i);
    const telt = regel.trim() !== '' && !regel.trimStart().startsWith(commentaarteken);
    if (telt) return { klaar: true, scheider: besteScheider(telling) };
    for (const k of telling.keys()) telling.set(k, 0);
    begin = i + 1;
    if (c === '\r' && tekst[i + 1] === '\n') { i += 1; begin = i + 1; }
  }
  return { klaar: false, scheider: besteScheider(telling) };
}

function besteScheider(telling) {
  let keus = ',';
  let meeste = 0;
  for (const k of KANDIDAATSCHEIDERS) {
    const n = telling.get(k) || 0;
    if (n > meeste) { meeste = n; keus = k; }
  }
  return keus;
}

/**
 * De incrementele ontleder. Voer brokken in, krijg records terug.
 *
 * Hij draagt nooit meer dan het record waar hij aan werkt; `diagnostiek()`
 * geeft dat terug als `grootste_record_tekens`, zodat een test kan BEWIJZEN
 * dat een bestand van 10.000 rijen niet in het geheugen staat in plaats van
 * dat te hopen.
 */
export function maakCsvOntleder({ scheidingsteken = null, commentaarteken = '#' } = {}) {
  let scheider = scheidingsteken;
  let aanloop = '';            // tekst die wacht tot het scheidingsteken vaststaat
  let staat = 'start';         // start | plat | aanhaling | na_aanhaling | commentaar
  let veld = '';
  let record = [];
  let regel = 1;               // fysieke regel in het bestand
  let recordRegel = 1;         // de regel waarop het huidige record BEGON
  let ietsGezien = false;
  let grootsteRecord = 0;
  let eersteBrok = true;
  const fouten = [];

  function sluitRecord(uit) {
    record.push(veld);
    const tekens = record.reduce((n, v) => n + v.length, 0);
    if (tekens > grootsteRecord) grootsteRecord = tekens;
    uit.push({
      regelnummer: recordRegel,
      velden: record,
      leeg: record.length === 1 && record[0].trim() === '',
    });
    record = [];
    veld = '';
    staat = 'start';
    ietsGezien = false;
  }

  function nieuweRegel() {
    regel += 1;
    recordRegel = regel;
  }

  function hoofdlus(tekst) {
    const uit = [];
    for (let i = 0; i < tekst.length; i += 1) {
      const c = tekst[i];

      if (staat === 'commentaar') {
        if (c === '\n' || c === '\r') {
          if (c === '\r' && tekst[i + 1] === '\n') i += 1;
          uit.push({ regelnummer: recordRegel, velden: [], commentaar: true });
          staat = 'start';
          ietsGezien = false;
          nieuweRegel();
        }
        continue;
      }

      if (staat === 'aanhaling') {
        if (c === '"') { staat = 'na_aanhaling'; continue; }
        /* Een regelovergang BINNEN een veld hoort bij de waarde. Wij
           normaliseren hem naar \n, zodat een Excel-export (CRLF) en een
           Unix-export hetzelfde veld opleveren — anders verschilt de
           ontdubbelsleutel van twee identieke bestanden. */
        if (c === '\r') {
          if (tekst[i + 1] === '\n') i += 1;
          veld += '\n';
          regel += 1;
          continue;
        }
        if (c === '\n') { veld += '\n'; regel += 1; continue; }
        veld += c;
        continue;
      }

      if (staat === 'na_aanhaling') {
        if (c === '"') { veld += '"'; staat = 'aanhaling'; continue; }
        staat = 'plat';
        /* Tekst NA het sluitende aanhalingsteken (`"a"b`) is geen geldige CSV.
           Wij gooien hem niet weg — dan verdwijnt data zonder spoor — maar
           melden hem met het regelnummer erbij. */
        if (c !== scheider && c !== '\n' && c !== '\r') {
          fouten.push({
            regel: recordRegel, code: FOUTCODE.AANHALING_RESIDU, blokkerend: false,
            melding: 'er staat tekst achter een sluitend aanhalingsteken; die is aan de waarde geplakt',
          });
        }
      }

      if (c === scheider) { record.push(veld); veld = ''; staat = 'start'; ietsGezien = true; continue; }

      if (c === '\r' || c === '\n') {
        if (c === '\r' && tekst[i + 1] === '\n') i += 1;
        sluitRecord(uit);
        nieuweRegel();
        continue;
      }

      if (staat === 'start') {
        ietsGezien = true;
        if (c === '"') { staat = 'aanhaling'; continue; }
        if (c === commentaarteken && record.length === 0) { staat = 'commentaar'; continue; }
        veld += c;
        staat = 'plat';
        continue;
      }

      veld += c;
    }
    return uit;
  }

  return {
    /** @returns {Array<{regelnummer:number, velden:string[], leeg?:boolean, commentaar?:boolean}>} */
    voer(brok) {
      let tekst = String(brok);
      /* De BOM staat alleen vooraan het BESTAND. Hem overal weghalen zou een
         geldig teken uit een veld slopen. */
      if (eersteBrok) { if (tekst.startsWith(BOM)) tekst = tekst.slice(BOM.length); eersteBrok = false; }
      if (!scheider) {
        aanloop += tekst;
        const v = verkenScheider(aanloop, commentaarteken);
        if (!v.klaar) return [];
        scheider = v.scheider;
        const alles = aanloop;
        aanloop = '';
        return hoofdlus(alles);
      }
      return hoofdlus(tekst);
    },
    sluit() {
      const uit = [];
      if (!scheider) {
        /* Een bestand van één regel zonder regelovergang. Nu pas valt de keuze. */
        scheider = verkenScheider(`${aanloop}\n`, commentaarteken).scheider;
        const alles = aanloop;
        aanloop = '';
        uit.push(...hoofdlus(alles));
      }
      if (staat === 'aanhaling') {
        fouten.push({
          regel: recordRegel, code: FOUTCODE.AANHALING_NIET_GESLOTEN, blokkerend: true,
          melding: `het aanhalingsteken dat op regel ${recordRegel} opent, wordt in het hele bestand niet gesloten; ` +
            'alles daarachter is als één veld gelezen',
        });
      }
      if (staat === 'commentaar') uit.push({ regelnummer: recordRegel, velden: [], commentaar: true });
      else if (ietsGezien || record.length) sluitRecord(uit);
      return uit;
    },
    fouten,
    diagnostiek() {
      return { scheidingsteken: scheider, grootste_record_tekens: grootsteRecord, laatste_regel: regel };
    },
  };
}

/* ======================================================================== 2
   KOLOMMEN
   ====================================================================== */

/** Kopteksten vergelijken we zonder accenten, hoofdletters en leestekens:
    `Dak (m²)`, `dak_m2` en `DAKOPPERVLAK M2` zijn dezelfde kolom. */
export function kopsleutel(ruw) {
  return String(ruw ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/²/g, '2').replace(/³/g, '3')
    .replace(/[^a-z0-9]/g, '');
}

export const KOLOMSYNONIEMEN = {
  referentie: ['referentie', 'ref', 'objectnummer', 'objectcode', 'complexnummer', 'intern nummer', 'code'],
  straat: ['straat', 'straatnaam', 'openbare ruimte', 'adres', 'adresregel', 'straat en huisnummer'],
  huisnummer: ['huisnummer', 'huisnr', 'nummer', 'nr'],
  toevoeging: ['toevoeging', 'huisletter', 'huisnummertoevoeging', 'toev'],
  postcode: ['postcode', 'pc', 'pc6'],
  plaats: ['plaats', 'woonplaats', 'stad', 'woonplaatsnaam'],
  gemeente: ['gemeente', 'gemeentenaam'],
  bag_pand_id: ['bag pand id', 'pandid', 'pand id', 'pandidentificatie', 'bag', 'bag id', 'pand'],
  bag_vbo_id: ['vbo id', 'vboid', 'verblijfsobject', 'adresseerbaarobject id'],
  vastgoedtype: ['type', 'vastgoedtype', 'objecttype', 'soort', 'gebruiksdoel', 'functie', 'categorie'],
  dakoppervlak_m2: ['dakoppervlak', 'dakoppervlakte', 'dak m2', 'dakoppervlak m2', 'dak'],
  vloeroppervlak_m2: ['vloeroppervlak', 'vloeroppervlakte', 'oppervlakte', 'oppervlak', 'bvo', 'vvo', 'm2'],
  bouwjaar: ['bouwjaar', 'bouwjaar pand', 'jaar'],
  energielabel: ['energielabel', 'label', 'epclabel'],
};

const SYNONIEM = new Map();
for (const [sleutel, lijst] of Object.entries(KOLOMSYNONIEMEN)) {
  SYNONIEM.set(kopsleutel(sleutel), sleutel);
  for (const s of lijst) SYNONIEM.set(kopsleutel(s), sleutel);
}

/* Stammen die een kolom WEIGEREN. De eerste groep komt rechtstreeks uit
   VERBODEN_AANVRAAGVELDEN in contracten.mjs; de tweede is §13 ("vraag
   uitsluitend gegevens die noodzakelijk zijn") — een portefeuillerapportage
   heeft geen contactpersoon nodig om een dak te beoordelen. */
const VERBRUIKSTAMMEN = [...new Set([...VERBODEN_AANVRAAGVELDEN.map(kopsleutel), 'kwh', 'kwartierwaarden', 'profiel'])];
const PERSOONSSTAMMEN = ['contactpersoon', 'email', 'mail', 'telefoon', 'mobiel', 'huurder', 'bewoner', 'iban', 'bsn'];

function weigerreden(n) {
  if (VERBRUIKSTAMMEN.some((s) => n.includes(s))) {
    return 'verbruiksgegevens staan op VERBODEN_AANVRAAGVELDEN (contracten.mjs): deze keten vraagt ze niet en draagt ze niet';
  }
  if (PERSOONSSTAMMEN.some((s) => n.includes(s))) {
    return 'persoonsgegeven; voor een beoordeling van vastgoed is het niet nodig en dus nemen wij het niet over (§13)';
  }
  return null;
}

/**
 * Maakt van een kopregel een kolomkaart.
 *
 * DE SYNONIEMEN GAAN VÓÓR DE WEIGERSTAMMEN, en dat is geen detail: `mail` zit
 * in `gemail...` maar ook in niets wat wij kennen, terwijl `plaats` in
 * `woonplaatsnaam` zit. Door eerst te herkennen wat wij kennen, verliest een
 * bestand geen adreskolom aan een te brede stam.
 */
export function kolomkaart(kopvelden) {
  const kolommen = [];
  const geweigerd = [];
  const genegeerd = [];
  const gezien = new Set();

  (kopvelden || []).forEach((ruw, index) => {
    const n = kopsleutel(ruw);
    if (!n) { genegeerd.push({ index, ruw, waarom: 'kolom zonder kop' }); return; }
    const sleutel = SYNONIEM.get(n) || null;
    if (sleutel) {
      if (gezien.has(sleutel)) {
        genegeerd.push({ index, ruw, waarom: `de kolom '${sleutel}' staat eerder in dit bestand; de eerste geldt` });
        return;
      }
      gezien.add(sleutel);
      kolommen.push({ index, ruw, sleutel });
      return;
    }
    const waarom = weigerreden(n);
    if (waarom) { geweigerd.push({ index, ruw, waarom }); return; }
    genegeerd.push({ index, ruw, waarom: 'onbekende kolom; niet overgenomen, zodat er niets meereist wat wij niet kunnen verantwoorden' });
  });

  return { kolommen, geweigerd, genegeerd };
}

/* De kolommen waarmee een bestand überhaupt een portefeuille kan zijn. Zonder
   één hiervan is er niets te identificeren en is GEWEIGERD eerlijker dan een
   lijst van nul panden. */
const IDENTIFICERENDE_KOLOMMEN = ['straat', 'postcode', 'bag_pand_id'];

/* ======================================================================== 3
   leesCsv — het hele bestand in één keer
   ====================================================================== */

/**
 * @param {string} tekst
 * @returns {{status:string, waarom?:string, scheidingsteken:string,
 *   kolommen:Array, rijen:Array, geweigerde_kolommen:Array,
 *   genegeerde_kolommen:Array, fouten:Array, telling:object, diagnostiek:object}}
 */
export function leesCsv(tekst, opties = {}) {
  const stroom = leesCsvRijen(tekst, opties);
  const rijen = [];
  for (const rij of stroom) rijen.push(rij);
  return { ...stroom.kop(), rijen };
}

/**
 * Dezelfde lezer, lui. Neemt een string of een iterable van brokken en geeft
 * rij voor rij terug, zodat een bestand van 10.000 rijen nooit als 10.000
 * rijobjecten in het geheugen staat.
 *
 * De teruggegeven iterator draagt `kop()`: kolomkaart, status en tellingen.
 * Die is pas volledig ná de laatste rij (de tellingen lopen mee), maar de
 * kolommen staan er zodra de eerste rij is geleverd.
 */
export function leesCsvRijen(bron, opties = {}) {
  const brokken = typeof bron === 'string' ? [bron] : bron;
  const ontleder = maakCsvOntleder(opties);
  const staat = nieuweLeesstaat();

  function* loop() {
    for (const brok of brokken) {
      for (const record of ontleder.voer(brok)) {
        const rij = verwerkRecord(record, staat, ontleder);
        if (rij) yield rij;
      }
    }
    for (const record of ontleder.sluit()) {
      const rij = verwerkRecord(record, staat, ontleder);
      if (rij) yield rij;
    }
    rondAf(staat, ontleder);
  }

  const it = loop();
  it.kop = () => kopUit(staat, ontleder);
  return it;
}

/** De asynchrone variant, voor een leesstroom van schijf. */
export async function* leesCsvRijenAsync(bron, opties = {}) {
  const ontleder = maakCsvOntleder(opties);
  const staat = nieuweLeesstaat();
  for await (const brok of bron) {
    for (const record of ontleder.voer(brok)) {
      const rij = verwerkRecord(record, staat, ontleder);
      if (rij) yield rij;
    }
  }
  for (const record of ontleder.sluit()) {
    const rij = verwerkRecord(record, staat, ontleder);
    if (rij) yield rij;
  }
  rondAf(staat, ontleder);
  /* De kop hoort bij de stroom, niet bij een rij; een async generator kan geen
     eigenschappen dragen die de consument vóór het einde leest. Daarom geeft
     deze variant hem als laatste waarde mee onder `_kop`. */
  yield { _kop: kopUit(staat, ontleder) };
}

function nieuweLeesstaat() {
  return {
    kolommen: null, geweigerd: [], genegeerd: [], fouten: [],
    telling: { regels: 0, commentaar: 0, leeg: 0, data: 0 },
    status: null, waarom: null,
  };
}

function verwerkRecord(record, staat, ontleder) {
  staat.telling.regels += 1;
  if (record.commentaar) { staat.telling.commentaar += 1; return null; }
  if (record.leeg) { staat.telling.leeg += 1; return null; }

  if (!staat.kolommen) {
    const kaart = kolomkaart(record.velden);
    staat.kolommen = kaart.kolommen;
    staat.geweigerd = kaart.geweigerd;
    staat.genegeerd = kaart.genegeerd;
    staat.kopregel = record.regelnummer;
    staat.kopbreedte = record.velden.length;
    return null;
  }

  staat.telling.data += 1;
  if (record.velden.length !== staat.kopbreedte) {
    staat.fouten.push({
      regel: record.regelnummer, code: FOUTCODE.VELDAANTAL, blokkerend: false,
      melding: `deze regel heeft ${record.velden.length} velden en de kopregel ${staat.kopbreedte}; ` +
        'de velden zijn op positie gekoppeld',
    });
  }

  const velden = {};
  for (const k of staat.kolommen) {
    const w = record.velden[k.index];
    if (w !== undefined && String(w).trim() !== '') velden[k.sleutel] = String(w).trim();
  }
  return { regelnummer: record.regelnummer, velden };
}

function rondAf(staat, ontleder) {
  staat.fouten.push(...ontleder.fouten);
  if (!staat.kolommen) {
    staat.status = PORTEFEUILLESTATUS.GEWEIGERD;
    staat.waarom = 'dit bestand heeft geen kopregel; er is niets te koppelen';
    return;
  }
  const heeft = staat.kolommen.some((k) => IDENTIFICERENDE_KOLOMMEN.includes(k.sleutel));
  if (!heeft) {
    staat.status = PORTEFEUILLESTATUS.GEWEIGERD;
    staat.waarom = 'geen van de kolommen identificeert een pand. Een portefeuille heeft minstens ' +
      'een straat, een postcode of een BAG-pandidentificatie nodig; de gevonden koppen waren: ' +
      `${staat.kolommen.map((k) => k.ruw).concat(staat.genegeerd.map((g) => g.ruw)).join(', ') || 'geen'}`;
    return;
  }
  if (staat.telling.data === 0) {
    staat.status = PORTEFEUILLESTATUS.LEEG;
    staat.waarom = 'het bestand heeft een kopregel maar geen enkele gegevensregel';
    return;
  }
  staat.status = PORTEFEUILLESTATUS.GEREED;
}

function kopUit(staat, ontleder) {
  const d = ontleder.diagnostiek();
  return {
    status: staat.status,
    waarom: staat.waarom,
    scheidingsteken: d.scheidingsteken,
    kolommen: staat.kolommen || [],
    geweigerde_kolommen: staat.geweigerd,
    genegeerde_kolommen: staat.genegeerd,
    fouten: staat.fouten,
    telling: staat.telling,
    diagnostiek: d,
  };
}

/* ======================================================================== 4
   VELDEN LEZEN
   ====================================================================== */

/* De tekens waarmee Excel en LibreOffice een veld als formule UITVOEREN, en de
   C0-stuurtekens waarmee je zo'n teken ervoor kunt verstoppen. Die stuurtekens
   gaan er als eerste uit: een stille NUL of een backspace in een veld maakt een
   bestand onvergelijkbaar en kan een `=` aan het oog onttrekken. */
const STUURTEKENS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const FORMULETEKENS = /^[=+\-@\t\r]+/;

/** Haalt een formule-aanhef uit een TEKSTveld. Getallen gaan hier niet langs. */
export function schoonTekst(ruw) {
  const t = String(ruw ?? '').replace(STUURTEKENS, '').trim();
  const schoon = t.replace(FORMULETEKENS, '').trim();
  return { tekst: schoon, aangepast: schoon !== t };
}

/**
 * Een getal in Nederlandse notatie.
 *
 * GEMETEN VAL. `1.234` is in dit land duizendtweehonderdvierendertig en niet
 * 1,234. `Number('1.234')` geeft 1.234, en dan staat er in het rapport een dak
 * van één vierkante meter. Daarom: een punt met precies drie cijfers erachter
 * en geen komma in het getal is een duizendscheiding.
 *
 * Onleesbaar geeft NULL en nooit 0. Een nul is een bewering ("dit pand heeft
 * geen dak"); null is de waarheid ("wij weten het niet").
 */
export function getalNl(ruw) {
  const t = String(ruw ?? '').trim();
  if (!t) return { waarde: null, fout: null };
  /* Eenheden die mensen in een cel zetten: `1.200 m2`, `12,5 m²`, `1200m2`. */
  const zonderEenheid = t.replace(/\s*(m2|m²|m3|m³|kwp|st|stuks)\s*$/i, '').trim();
  let s = zonderEenheid.replace(/\s/g, '');
  if (s.includes(',')) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  }
  if (!/^-?\d+(\.\d+)?$/.test(s)) {
    return { waarde: null, fout: `'${t}' is geen getal` };
  }
  return { waarde: Number(s), fout: null };
}

/** `6812 ar` wordt `6812AR`. Een postcode buiten 1000–9999 bestaat hier niet. */
export function postcodeNl(ruw) {
  const t = String(ruw ?? '').trim().toUpperCase().replace(/\s|-/g, '');
  if (!t) return { waarde: null, fout: null };
  const m = t.match(/^([1-9]\d{3})([A-Z]{2})$/);
  if (!m) return { waarde: null, fout: `'${ruw}' is geen Nederlandse postcode` };
  return { waarde: `${m[1]}${m[2]}`, fout: null };
}

/**
 * Een huisnummer met toevoeging, of een reeks.
 *
 * TWEE ECHTE GEVALLEN DIE OP ELKAAR LIJKEN:
 *   `Piersonstraat 75-77`  — twee huisnummers, een reeks
 *   `Utrechtseweg 310-B01` — één huisnummer met een eenheidaanduiding
 * De regel die ze scheidt: het tweede getal is hoger én even lang. Een reeks
 * wordt NIET uitgeklapt naar losse adressen — dat zou panden verzinnen — maar
 * gemeld, zodat de aanvrager hem zelf kan splitsen.
 */
export function ontleedHuisnummer(ruw) {
  const t = String(ruw ?? '').trim();
  if (!t) return { huisnummer: null, toevoeging: null, reeks: null, fout: null };
  const m = t.match(/^(\d{1,5})\s*(.*)$/);
  if (!m) return { huisnummer: null, toevoeging: null, reeks: null, fout: `'${t}' begint niet met een huisnummer` };

  const huisnummer = Number(m[1]);
  const rest = m[2].trim();
  if (!rest) return { huisnummer, toevoeging: null, reeks: null, fout: null };

  const tweede = rest.match(/^(?:-|–|\/|t\/m|tot)\s*(\d{1,5})$/i);
  if (tweede) {
    const eind = Number(tweede[1]);
    if (eind > huisnummer && tweede[1].length === m[1].length) {
      return { huisnummer, toevoeging: null, reeks: [huisnummer, eind], fout: null };
    }
  }
  const toev = rest.replace(/^[-–\/\s]+/, '').trim();
  return { huisnummer, toevoeging: toev || null, reeks: null, fout: null };
}

/**
 * Splitst een adresregel. Komt voor wanneer de klant één kolom `Adres` levert.
 *
 * GEMETEN VAL. Het huisnummer is de LAATSTE cijfergroep, niet de eerste:
 * `1e Constantijn Huygensstraat 12` heeft een straatnaam die met een cijfer
 * begint. Met de eerste cijfergroep zou de straat `e Constantijn
 * Huygensstraat` heten en het huisnummer 1 zijn.
 */
export function ontleedAdresregel(ruw) {
  const t = String(ruw ?? '').trim();
  if (!t) return { straat: null, huisnummer: null, toevoeging: null, postcode: null, plaats: null, reeks: null };

  /* Van achter naar voren: plaats en postcode staan achter de laatste komma. */
  let rest = t;
  let postcode = null;
  let plaats = null;
  const pc = rest.match(/\b([1-9]\d{3})\s*([A-Za-z]{2})\b/);
  if (pc) {
    postcode = `${pc[1]}${pc[2].toUpperCase()}`;
    const na = rest.slice(pc.index + pc[0].length).replace(/^[,\s]+/, '').trim();
    if (na) plaats = na;
    rest = rest.slice(0, pc.index).replace(/[,\s]+$/, '');
  } else if (rest.includes(',')) {
    const stukken = rest.split(',');
    plaats = stukken.pop().trim() || null;
    rest = stukken.join(',').trim();
  }

  /* De LAATSTE cijfergroep, en alles daarachter hoort bij het nummer. Zo
     vallen `Utrechtseweg 310-B01`, `Utrechtseweg 310 B01` en
     `Piersonstraat 75-77` allemaal goed uiteen, en houdt
     `1e Constantijn Huygensstraat 12` zijn straatnaam. */
  let laatste = null;
  /* Een cijfergroep die een NIEUW woord begint: `(?<![^\s])` is "vooraf
     gegaan door witruimte of door niets".

     TWEE GEMETEN VALLEN. Zonder die voorwaarde is de laatste cijfergroep van
     `Utrechtseweg 310-B01` de `01` uit B01 — straat `Utrechtseweg 310-B`,
     huisnummer 1. En met alleen "niet achter een letter" wordt het de `77` van
     `Piersonstraat 75-77`, en dan heet de straat `Piersonstraat 75-`.
     `Plein 1944 12` in Nijmegen gaat hiermee wel goed: 1944 hoort bij de naam
     omdat er een nummer achter staat. */
  const cijfers = /(?<![^\s])\d{1,5}/g;
  for (let m = cijfers.exec(rest); m; m = cijfers.exec(rest)) laatste = m;
  if (!laatste) return { straat: rest || null, huisnummer: null, toevoeging: null, postcode, plaats, reeks: null };
  const h = ontleedHuisnummer(rest.slice(laatste.index));
  return {
    straat: rest.slice(0, laatste.index).trim() || null,
    huisnummer: h.huisnummer,
    toevoeging: h.toevoeging,
    reeks: h.reeks,
    postcode,
    plaats,
  };
}

/* GEËXPORTEERD sinds `module-labelverdeling.mjs` bestaat. Eén ladder, want twee
   ladders lopen uit elkaar en dan scoort hetzelfde label op twee bladen
   anders — de val die in dit bestand al bij de kolomsynoniemen beschreven
   staat. */
export const LABELLADDER = ['A++++', 'A+++', 'A++', 'A+', 'A', 'B', 'C', 'D', 'E', 'F', 'G'];

export function energielabelNl(ruw) {
  const t = String(ruw ?? '').trim().toUpperCase().replace(/\s/g, '');
  if (!t) return { waarde: null, fout: null };
  const m = t.match(/^(A\+{0,4}|[B-G])$/);
  if (!m) return { waarde: null, fout: `'${ruw}' is geen energielabel` };
  return { waarde: m[1], fout: null };
}

/* Wat klanten in een typekolom zetten, en waar dat in VASTGOEDTYPEN hoort. Een
   type dat wij niet kennen wordt NIET gegokt: het blijft ruw staan en de rij
   draagt TYPE_ONBEKEND, zodat een renderer niet per ongeluk een woning als
   bedrijfspand afdrukt. */
const TYPEWOORDEN = {
  kantoorpand: ['kantoor', 'kantoorpand', 'kantoorgebouw', 'office'],
  bedrijfspand: ['bedrijfspand', 'bedrijfsruimte', 'bedrijfsgebouw', 'loods', 'werkplaats', 'garage'],
  industrie: ['industrie', 'industrieel', 'productie', 'fabriek'],
  logistiek: ['logistiek', 'distributiecentrum', 'dc', 'opslag', 'warehouse'],
  supermarkt: ['supermarkt'],
  winkelcentrum: ['winkelcentrum', 'winkel', 'retail'],
  appartement: ['appartement', 'woning', 'eengezinswoning', 'studio'],
  complex: ['complex', 'wooncomplex', 'appartementencomplex', 'flat'],
  vve: ['vve'],
  portefeuille: ['portefeuille'],
};
const TYPEKAART = new Map();
for (const [sleutel, woorden] of Object.entries(TYPEWOORDEN)) {
  for (const w of woorden) TYPEKAART.set(kopsleutel(w), sleutel);
}

export function vastgoedtypeUit(ruw) {
  const n = kopsleutel(ruw);
  if (!n) return { waarde: null, fout: null };
  const s = TYPEKAART.get(n) || (VASTGOEDTYPEN[n] ? n : null);
  if (!s) return { waarde: null, fout: `'${ruw}' is geen vastgoedtype dat wij kennen` };
  return { waarde: s, fout: null };
}

/** `NL.IMBAG.Pand.0202100000000001` en `0202100000000001` zijn hetzelfde pand. */
export function bagPandId(ruw) {
  const t = String(ruw ?? '').trim().replace(/\s/g, '').toUpperCase();
  if (!t) return { waarde: null, fout: null };
  const kaal = t.replace(/^NL\.IMBAG\.PAND\./, '');
  if (!/^\d{16}$/.test(kaal)) {
    return {
      waarde: kaal,
      fout: `'${ruw}' heeft niet de vorm van een BAG-pandidentificatie (16 cijfers); ` +
        'wij gebruiken hem wel om te ontdubbelen, maar niet om de BAG te bevragen',
    };
  }
  return { waarde: kaal, fout: null };
}

/* ======================================================================== 5
   valideerRij
   ====================================================================== */

/**
 * @param {{regelnummer:number, velden:object}} rij
 * @returns {{geldig:boolean, adres:object|null, kenmerken:object, fouten:Array,
 *   regelnummer:number, bag_pand_id:string|null, referentie:string|null, sleutel:string|null}}
 */
export function valideerRij(rij) {
  const v = rij?.velden || {};
  const regel = rij?.regelnummer ?? null;
  const fouten = [];
  const fout = (code, melding, veld, blokkerend = true) => fouten.push({ regel, code, veld, melding, blokkerend });

  /* 1 · tekstvelden, inclusief de formule-aanhef eruit */
  const tekst = {};
  for (const sleutel of ['referentie', 'straat', 'toevoeging', 'plaats', 'gemeente', 'vastgoedtype']) {
    const s = schoonTekst(v[sleutel]);
    if (s.aangepast) {
      fout(FOUTCODE.FORMULETEKEN,
        `het veld '${sleutel}' begon met een teken waarmee een rekenblad het als formule uitvoert; ` +
        'dat teken is verwijderd', sleutel, false);
    }
    tekst[sleutel] = s.tekst || null;
  }

  /* 2 · adres */
  let straat = tekst.straat;
  let huisnummer = null;
  let toevoeging = tekst.toevoeging;
  let reeks = null;
  let postcode = null;
  let plaats = tekst.plaats;

  const pcRuw = schoonTekst(v.postcode).tekst;
  if (pcRuw) {
    const pc = postcodeNl(pcRuw);
    if (pc.fout) fout(FOUTCODE.POSTCODE_ONGELDIG, `${pc.fout}; het veld is niet overgenomen`, 'postcode', false);
    postcode = pc.waarde;
  }

  const hRuw = schoonTekst(v.huisnummer).tekst;
  if (hRuw) {
    const h = ontleedHuisnummer(hRuw);
    if (h.fout) fout(FOUTCODE.HUISNUMMER_ONGELDIG, h.fout, 'huisnummer', false);
    huisnummer = h.huisnummer;
    toevoeging = toevoeging || h.toevoeging;
    reeks = h.reeks;
  }

  /* Eén kolom `Adres` met alles erin. Alleen aanvullen, nooit overschrijven:
     een aparte postcodekolom is specifieker dan wat er in de adresregel staat. */
  if (straat && /\d/.test(straat) && huisnummer === null) {
    const a = ontleedAdresregel(straat);
    straat = a.straat || straat;
    huisnummer = a.huisnummer;
    toevoeging = toevoeging || a.toevoeging;
    reeks = reeks || a.reeks;
    postcode = postcode || a.postcode;
    plaats = plaats || a.plaats;
  }

  if (reeks) {
    fout(FOUTCODE.NUMMERREEKS,
      `'${hRuw || tekst.straat}' is een reeks van ${reeks[0]} tot en met ${reeks[1]}. Wij rapporteren ` +
      `over huisnummer ${reeks[0]}; zet de overige nummers op eigen regels als u ze alle wilt meenemen`,
      'huisnummer', false);
  }

  const pand = bagPandId(v.bag_pand_id);
  if (pand.fout) fout(FOUTCODE.BAG_ID_VORM, pand.fout, 'bag_pand_id', false);

  const metPostcode = Boolean(postcode && huisnummer !== null);
  const metStraat = Boolean(straat && huisnummer !== null && (plaats || tekst.gemeente));
  if (!metPostcode && !metStraat) {
    if (pand.waarde) {
      fout(FOUTCODE.ALLEEN_PANDID,
        'deze regel draagt geen volledig adres, alleen een pandidentificatie; het rapport kan ' +
        'daarmee wel het pand aanwijzen maar geen adres afdrukken', 'straat', false);
    } else {
      /* Het blokkerende geval. Expliciet mét regelnummer, want de aanvrager
         moet de regel in zijn eigen bestand kunnen terugvinden. */
      fout(FOUTCODE.GEEN_ADRES,
        `regel ${regel} levert geen herkenbaar adres: nodig is een postcode met huisnummer, ` +
        'of een straat met huisnummer en een plaats' +
        `${straat ? ` (gevonden: '${straat}'${huisnummer === null ? ' zonder huisnummer' : ''})` : ''}`,
        'straat', true);
    }
  }

  /* 3 · kenmerken */
  const kenmerken = {};
  for (const sleutel of ['dakoppervlak_m2', 'vloeroppervlak_m2', 'bouwjaar']) {
    /* GEEN `schoonTekst` op een getalkolom, en dat is met opzet twee kanten op.
       `getalNl` laat een formule nooit door — er komt alleen een getal uit —
       dus hier is niets te verstoppen. En zou de formulewas hier wél langs
       komen, dan werd `-5` het getal 5: een stil omgeklapt teken is erger dan
       een afgewezen veld.
       Een cel met inhoud die geen getal oplevert, MELDT dat altijd. Zonder die
       melding verdwijnt een `-` of een `n.v.t.` spoorloos. */
    const ruw = String(v[sleutel] ?? '').trim();
    if (!ruw) { kenmerken[sleutel] = null; continue; }
    const g = getalNl(ruw);
    /* GEEN NUL. Zie getalNl(). */
    if (g.waarde === null) {
      fout(FOUTCODE.GETAL_ONLEESBAAR,
        `'${ruw}' is geen getal (kolom ${sleutel}); het veld blijft leeg en wordt geen nul`, sleutel, false);
    } else if (sleutel !== 'bouwjaar' && g.waarde < 0) {
      fout(FOUTCODE.GETAL_ONLEESBAAR,
        `'${ruw}': een oppervlakte kan niet negatief zijn (kolom ${sleutel}); het veld blijft leeg`, sleutel, false);
      g.waarde = null;
    }
    kenmerken[sleutel] = g.waarde;
  }
  if (kenmerken.bouwjaar !== null && (kenmerken.bouwjaar < 1000 || kenmerken.bouwjaar > new Date().getFullYear() + 5)) {
    fout(FOUTCODE.GETAL_ONLEESBAAR, `${kenmerken.bouwjaar} is geen bouwjaar`, 'bouwjaar', false);
    kenmerken.bouwjaar = null;
  }

  const label = energielabelNl(v.energielabel);
  if (label.fout) fout(FOUTCODE.LABEL_ONLEESBAAR, `${label.fout}; het veld is niet overgenomen`, 'energielabel', false);
  kenmerken.energielabel = label.waarde;

  const type = vastgoedtypeUit(tekst.vastgoedtype);
  if (type.fout) fout(FOUTCODE.TYPE_ONBEKEND, `${type.fout}; de ruwe waarde blijft staan`, 'vastgoedtype', false);
  kenmerken.vastgoedtype = type.waarde;
  kenmerken.vastgoedtype_ruw = tekst.vastgoedtype;

  const adres = {
    straat, huisnummer, toevoeging: toevoeging || null, postcode,
    plaats: plaats || null, gemeente: tekst.gemeente || null,
  };
  const blokkerend = fouten.some((f) => f.blokkerend);

  return {
    geldig: !blokkerend,
    regelnummer: regel,
    adres: blokkerend ? null : adres,
    kenmerken,
    bag_pand_id: pand.waarde || null,
    bag_vbo_id: schoonTekst(v.bag_vbo_id).tekst || null,
    referentie: tekst.referentie,
    sleutel: blokkerend ? null : adressleutel(adres),
    fouten,
    herkomst: HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT,
  };
}

/* ======================================================================== 6
   ONTDUBBELEN
   ====================================================================== */

/* Afkortingen die mensen in een straatnaam schrijven. Klein gehouden en met
   opzet niet slim: wie `ln` naar `laan` vertaalt, voegt straks `Lindenlaan` en
   `Lindenln` samen én `Ln. Hoek` met iets anders. Alleen vormen die in deze
   portefeuilles zijn voorgekomen. */
const STRAATAFKORTINGEN = [
  [/\bstr\.?$/, 'straat'],
  [/\bdr\.?$/, 'dreef'],
  [/\bpl\.?$/, 'plein'],
  [/^st\.?\s/, 'sint '],
];

/** De sleutel waarop twee adressen hetzelfde adres zijn. */
export function adressleutel(adres) {
  if (!adres) return null;
  let straat = String(adres.straat || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  for (const [patroon, vervang] of STRAATAFKORTINGEN) straat = straat.replace(patroon, vervang);
  straat = straat.replace(/\s/g, '');

  const toev = String(adres.toevoeging || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const plaats = String(adres.plaats || adres.gemeente || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]/g, '');
  /* De postcode is de harde identificatie; de plaats erbij vangt de rijen
     zonder postcode. Beide meenemen, want dezelfde straatnaam met hetzelfde
     nummer bestaat in tientallen gemeenten. */
  return [straat, adres.huisnummer ?? '', toev, adres.postcode || '', plaats].join('|');
}

/**
 * De accumulator achter `dedupeer`. Objecten gaan er één voor één in, zodat
 * `verwerkPortefeuille` nooit de hele lijst hoeft te bewaren.
 */
export function maakDedupeerder() {
  const panden = [];
  const perBag = new Map();
  const perAdres = new Map();
  const dubbelen = [];
  let ingelezen = 0;

  function nieuwPand(o) {
    return {
      regelnummer: o.regelnummer,
      regels: [o.regelnummer],
      referentie: o.referentie,
      adres: o.adres,
      adressen: o.adres ? [o.adres] : [],
      bag_pand_id: o.bag_pand_id,
      bag_vbo_ids: o.bag_vbo_id ? [o.bag_vbo_id] : [],
      kenmerken: { ...o.kenmerken, energielabels: o.kenmerken.energielabel ? [o.kenmerken.energielabel] : [] },
      samengevoegd_uit: 1,
      samenvoegingen: [],
      herkomst: HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT,
    };
  }

  function voegSamen(doel, o, soort) {
    doel.regels.push(o.regelnummer);
    doel.samengevoegd_uit += 1;
    const zelfdeAdres = soort === 'ADRES';
    if (o.adres && !doel.adressen.some((a) => adressleutel(a) === adressleutel(o.adres))) {
      doel.adressen.push(o.adres);
    }
    if (o.bag_vbo_id && !doel.bag_vbo_ids.includes(o.bag_vbo_id)) doel.bag_vbo_ids.push(o.bag_vbo_id);
    doel.bag_pand_id = doel.bag_pand_id || o.bag_pand_id;
    doel.referentie = doel.referentie || o.referentie;

    const k = doel.kenmerken;
    const n = o.kenmerken;

    /* HET DAK WORDT NOOIT OPGETELD. Twee verblijfsobjecten in één pand noemen
       beide HET DAK van dat pand. Optellen verdubbelt een dak dat niet bestaat
       en daarmee het hele dakpotentieel van de portefeuille. Maximum, want de
       een vult vaak 0 of niets in waar de ander het echte getal heeft. */
    if (n.dakoppervlak_m2 !== null) {
      k.dakoppervlak_m2 = k.dakoppervlak_m2 === null ? n.dakoppervlak_m2 : Math.max(k.dakoppervlak_m2, n.dakoppervlak_m2);
    }
    /* Vloeroppervlak IS per eenheid. Bij twee adressen in hetzelfde pand
       optellen; bij dezelfde regel twee keer in het bestand niet, dan is het
       dezelfde eenheid. */
    if (n.vloeroppervlak_m2 !== null) {
      if (zelfdeAdres) {
        k.vloeroppervlak_m2 = k.vloeroppervlak_m2 === null ? n.vloeroppervlak_m2 : Math.max(k.vloeroppervlak_m2, n.vloeroppervlak_m2);
      } else {
        k.vloeroppervlak_m2 = (k.vloeroppervlak_m2 || 0) + n.vloeroppervlak_m2;
      }
    }
    if (k.bouwjaar === null) k.bouwjaar = n.bouwjaar;
    else if (n.bouwjaar !== null && n.bouwjaar !== k.bouwjaar) {
      doel.samenvoegingen.push({
        soort: 'BOUWJAAR_CONFLICT', regel: o.regelnummer,
        waarom: `regel ${o.regelnummer} geeft bouwjaar ${n.bouwjaar} voor hetzelfde pand als ` +
          `${k.bouwjaar}; wij houden ${k.bouwjaar} aan en melden het verschil`,
      });
    }
    if (n.energielabel && !k.energielabels.includes(n.energielabel)) k.energielabels.push(n.energielabel);
    /* Eén pand met twee verschillende labels is geen pand met een label. */
    k.energielabel = k.energielabels.length === 1 ? k.energielabels[0] : null;
    if (!k.vastgoedtype) { k.vastgoedtype = n.vastgoedtype; k.vastgoedtype_ruw = k.vastgoedtype_ruw || n.vastgoedtype_ruw; }
  }

  return {
    voeg(o) {
      ingelezen += 1;
      const bag = o.bag_pand_id || null;
      const adres = o.sleutel || null;

      const bestaand = (bag && perBag.get(bag)) || (adres && perAdres.get(adres)) || null;
      if (bestaand) {
        /* HETZELFDE ADRES GAAT VOOR HETZELFDE PAND, en dat is geen smaak.
           Twee regels met dezelfde pandidentificatie ÉN hetzelfde adres zijn
           dezelfde eenheid die twee keer in het bestand staat; dan mag het
           vloeroppervlak niet worden opgeteld. Op de BAG-sleutel kijken en de
           adressen niet vergelijken, leverde in de proef een pand van 3.400 m²
           dat als 6.800 m² in het totaal stond.
           Een regel zonder adres (alleen een pandidentificatie) rekenen wij
           ook als dezelfde eenheid: of het een tweede eenheid is, weten wij
           niet, en optellen op een gok is erger dan niet optellen. */
        const zelfdeAdres = !adres || bestaand.adressen.some((a) => adressleutel(a) === adres);
        const soort = zelfdeAdres ? 'ADRES' : 'BAG_PAND';
        voegSamen(bestaand, o, soort);
        dubbelen.push({
          soort,
          sleutel: soort === 'BAG_PAND' ? bag : adres,
          behouden_regel: bestaand.regelnummer,
          samengevoegde_regel: o.regelnummer,
          waarom: soort === 'BAG_PAND'
            ? `regel ${o.regelnummer} heeft dezelfde BAG-pandidentificatie als regel ${bestaand.regelnummer}: ` +
              'twee adressen in hetzelfde pand. Voor het dak is dat één pand'
            : adres
              ? `regel ${o.regelnummer} is hetzelfde adres als regel ${bestaand.regelnummer}`
              : `regel ${o.regelnummer} draagt geen adres en dezelfde pandidentificatie als regel ` +
                `${bestaand.regelnummer}; wij rekenen hem als dezelfde eenheid`,
        });
        if (bag && !perBag.has(bag)) perBag.set(bag, bestaand);
        if (adres && !perAdres.has(adres)) perAdres.set(adres, bestaand);
        return bestaand;
      }

      const p = nieuwPand(o);
      panden.push(p);
      if (bag) perBag.set(bag, p);
      if (adres) perAdres.set(adres, p);
      return p;
    },
    resultaat() {
      return {
        panden,
        dubbelen,
        tellingen: {
          ingelezen,
          panden: panden.length,
          samengevoegd: ingelezen - panden.length,
          dubbel_op_pand: dubbelen.filter((d) => d.soort === 'BAG_PAND').length,
          dubbel_op_adres: dubbelen.filter((d) => d.soort === 'ADRES').length,
        },
      };
    },
  };
}

/**
 * Ontdubbelt op BAG-pandidentificatie EN op genormaliseerd adres.
 * Elke samenvoeging staat in `dubbelen` met beide regelnummers — een pand dat
 * stil verdwijnt, is een pand waarover de klant een vraag krijgt die niemand
 * kan beantwoorden.
 */
export function dedupeer(objecten) {
  const d = maakDedupeerder();
  for (const o of objecten || []) if (o && o.geldig !== false) d.voeg(o);
  return d.resultaat();
}

/* ======================================================================== 7
   AGGREGEREN
   ====================================================================== */

/* Een getal in een Nederlandse zin draagt een komma. `33.3 %` in een
   klantmelding is een lek uit JavaScript. */
function nlGetal(n, decimalen = 1) {
  return Number(n).toLocaleString('nl-NL', { minimumFractionDigits: decimalen, maximumFractionDigits: decimalen });
}

/**
 * Eén totaal met zijn noemer.
 *
 * `optelbaar: false` voor een grootheid die je niet mag optellen. Een som van
 * bouwjaren (5.964) is geen getal dat bestaat; die kolom krijgt alleen een
 * gemiddelde en een spreiding.
 */
function totaalUit(naam, waarden, van, eenheid, { optelbaar = true } = {}) {
  const gemeten = waarden.filter((w) => typeof w === 'number' && Number.isFinite(w));
  const n = gemeten.length;
  const dekking = van === 0 ? 0 : n / van;
  const basis = {
    naam, n, van,
    dekking_pct: van === 0 ? 0 : Number(((n / van) * 100).toFixed(1)),
    eenheid,
    herkomst: HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT,
  };
  if (n === 0) {
    return { ...basis, toonbaar: false, waarom: `geen van de ${van} panden draagt dit gegeven` };
  }
  if (dekking < DEKKINGSDREMPEL) {
    /* GEEN `som`. Net als een financiële uitkomst zonder goedgekeurde prijs:
       wat niet toonbaar is, bestaat niet in de uitvoer. Een renderer die het
       voorbehoud vergeet, heeft dan geen getal om af te drukken. */
    return {
      ...basis,
      toonbaar: false,
      waarom: `dit getal zou over ${n} van de ${van} panden gaan (${nlGetal(basis.dekking_pct)} %). ` +
        'Een som over een deel van de portefeuille leest als een som over het geheel, dus geven ' +
        'wij hem niet. Vul de ontbrekende regels aan of vraag een rapportage over de panden die ' +
        'wel volledig zijn',
    };
  }
  const som = gemeten.reduce((a, b) => a + b, 0);
  return {
    ...basis,
    toonbaar: true,
    ...(optelbaar ? { som: Number(som.toFixed(1)) } : { optelbaar: false }),
    gemiddelde: Number((som / n).toFixed(1)),
    laagste: Math.min(...gemeten),
    hoogste: Math.max(...gemeten),
  };
}

function verdeling(panden, lees) {
  const kaart = new Map();
  let zonder = 0;
  for (const p of panden) {
    const w = lees(p);
    if (w === null || w === undefined || w === '') { zonder += 1; continue; }
    kaart.set(w, (kaart.get(w) || 0) + 1);
  }
  return {
    reeksen: [...kaart.entries()].map(([waarde, n]) => ({ waarde, n })).sort((a, b) => b.n - a.n || String(a.waarde).localeCompare(String(b.waarde))),
    zonder_waarde: zonder,
    van: panden.length,
  };
}

/**
 * Totalen met per totaal de dekkingsgraad: over hoeveel van de panden is dit
 * getal berekend? Zonder die noemer is elke som een bewering over de hele
 * portefeuille.
 */
export function aggregeer(panden) {
  const lijst = Array.isArray(panden) ? panden : [];
  const van = lijst.length;
  if (van === 0) {
    return {
      status: PORTEFEUILLESTATUS.LEEG,
      waarom: 'er zijn geen panden om op te tellen',
      panden: 0, totalen: {}, verdelingen: {},
    };
  }
  return {
    status: PORTEFEUILLESTATUS.GEREED,
    panden: van,
    adressen: lijst.reduce((n, p) => n + (p.adressen?.length || 0), 0),
    totalen: {
      dakoppervlak_m2: totaalUit('Dakoppervlak', lijst.map((p) => p.kenmerken?.dakoppervlak_m2 ?? null), van, 'm²'),
      vloeroppervlak_m2: totaalUit('Vloeroppervlak', lijst.map((p) => p.kenmerken?.vloeroppervlak_m2 ?? null), van, 'm²'),
      bouwjaar: totaalUit('Bouwjaar', lijst.map((p) => p.kenmerken?.bouwjaar ?? null), van, 'jaar', { optelbaar: false }),
    },
    verdelingen: {
      vastgoedtype: verdeling(lijst, (p) => p.kenmerken?.vastgoedtype || null),
      /* Het label komt uit het bestand van de klant en NIET uit EP-Online: dat
         register staat in RECHTEN op `klantrapport: false`. Een door de klant
         aangeleverd label is zijn eigen gegeven en mag dus wel — met
         DOOR_GEBRUIKER_VERSTREKT erbij, want wij hebben het niet getoetst. */
      energielabel: verdeling(lijst, (p) => p.kenmerken?.energielabel || null),
      plaats: verdeling(lijst, (p) => p.adres?.plaats || p.adres?.gemeente || null),
    },
    herkomst: HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT,
  };
}

/* ==================================================================== 7b
   HET ZONPOTENTIEEL VAN DE HELE LIJST — EN DE OPTELLING KOMT UIT toerekening.mjs
   ----------------------------------------------------------------------------
   WAT ER ONTBRAK, EN HET WAS GEEN TEKST MAAR EEN GETAL. `aggregeer()` hierboven
   telt dakOPPERVLAK op. Dat is de vierkante meter en niet de opbrengst: een
   eigenaar van veertig panden vraagt niet "hoeveel dak heb ik" maar "hoeveel
   kan daar op". Dat getal stond in geen enkele portefeuillerapportage, terwijl
   de rekenregel (`rekenZon()`) en de optelregel (`somPotentieel()`) beide
   bestonden.

   EN DAAR ZAT HET TWEEDE, ZWAARDERE GEBREK. `somPotentieel()` — de functie die
   het criterium "geen dakoppervlak twee keer toegerekend" als eigenschap van
   haar uitkomst afgeeft — had NUL productie-aanroepers; alleen haar eigen
   toetsbestand riep haar aan. De portefeuilleweg ontdubbelde langs een tweede,
   eigen weg: `voegSamen()` maximeert `dakoppervlak_m2` bij een samenvoeging op
   BAG-pandidentificatie. Die weg is goed, maar hij werd door de toetsen van de
   andere weg niet bewaakt — en twee implementaties van dezelfde regel waarvan
   er één dood is, is precies de stand waarin de levende weg stil kan afwijken.

   DIT BLOK SLUIT DE TWEE OP ELKAAR AAN. De deduplicatie blijft waar zij is; de
   OPTELLING gaat door `somPotentieel()`. Daarmee draagt de uitkomst dezelfde
   drie eigenschappen die de pandroute al had: `panden_meegeteld`,
   `panden_zonder_waarde` en `genegeerd` — en `volledig` is alleen waar als elk
   pand uit de kop ook een waarde had.

   DRIE DINGEN DIE HIER MET OPZET ZO ZIJN.

   1. DE SLEUTEL IS DE PANDIDENTITEIT EN NIET DE LIJSTINDEX. `somPotentieel()`
      eist een gesleutelde verzameling, juist omdat een lijst hetzelfde pand
      twee keer kan bevatten. De sleutel is de BAG-pandidentificatie wanneer die
      er is, anders de genormaliseerde adressleutel, anders het regelnummer —
      dezelfde drie waarop de ontdubbelaar zijn panden al uniek houdt.
   2. ELK PAND KOMT IN DE KOP, ook een pand zonder dak. Alleen de panden MET dak
      meegeven zou `panden_zonder_waarde` leeg maken en `volledig: true` geven
      op een lijst waarin de helft geen dakoppervlak draagt — een uitkomst die
      haar eigen noemer wegpoetst.
   3. GEEN OPBRENGSTGETAL ZONDER SPECIFIEKE OPBRENGST. `rekenZonOpTotaal()`
      zonder `kwh_per_kwp_per_jaar` levert status GEEN_OPBRENGST: een vermogen
      wél, een jaaropbrengst niet. De PVGIS-opbrengst is per PAND en wordt niet
      uit een CSV afgeleid, dus staat `kwh` hier op null zolang die niet is
      opgehaald — en null is geen nul.
   ====================================================================== */

/** De sleutel waarop één pand uit een objectlijst uniek is. */
export function pandsleutel(pand) {
  if (!pand) return null;
  return pand.bag_pand_id
    || adressleutel(pand.adres)
    || (pand.regelnummer != null ? `regel-${pand.regelnummer}` : null);
}

/**
 * Het zonpotentieel van een objectlijst, opgeteld met `somPotentieel()`.
 *
 * @param {object[]} panden  de ONTDUBBELDE panden
 * @returns {{som: object, per_pand: object[], toerekening: object}}
 */
export function zonpotentieel(panden) {
  const lijst = Array.isArray(panden) ? panden : [];

  const perPand = new Map();
  const perPandUitleg = [];
  const sleutels = [];
  for (const p of lijst) {
    const sleutel = pandsleutel(p);
    if (!sleutel || perPand.has(sleutel)) continue;
    sleutels.push(sleutel);
    const m2 = p.kenmerken?.dakoppervlak_m2;
    const zon = typeof m2 === 'number' && Number.isFinite(m2) && m2 > 0
      ? rekenZonOpTotaal({ totaal_m2: m2 })
      : null;
    const kwp = vermogenUit(zon);
    const kwh = opbrengstUit(zon);
    perPand.set(sleutel, { kwp, kwh });
    perPandUitleg.push({
      sleutel,
      adres: p.adres || null,
      dakoppervlak_m2: typeof m2 === 'number' ? m2 : null,
      kwp,
      kwh,
      /* De reden staat erbij zodra er geen vermogen is. Een lege cel in een
         portefeuilletabel leest als nul. */
      waarom: kwp === null
        ? (zon?.waarom || 'in uw bestand staat voor dit pand geen dakoppervlak; wij schatten er geen')
        : null,
      status: zon?.status || null,
      samengevoegd_uit: p.samengevoegd_uit ?? 1,
    });
  }

  const kop = maakPotentieel({
    magToerekenen: sleutels.length > 0,
    aan: AAN.PORTEFEUILLE,
    panden: sleutels,
    waarom: sleutels.length
      ? `de objectlijst levert ${sleutels.length} ${sleutels.length === 1 ? 'uniek pand' : 'unieke panden'} `
        + 'na ontdubbeling op BAG-pandidentificatie en genormaliseerd adres; het potentieel is de som '
        + 'over die panden, elk pand één keer'
      : 'er is geen pand in deze objectlijst waarvan een identiteit is vast te stellen, dus er is '
        + 'niets om over op te tellen',
  });

  const som = somPotentieel({ potentieel: kop }, perPand);

  /* ==========================================================================
     HET MACHINELEESBARE VELD, IN DEZELFDE VORM ALS DAT VAN DE DAKMODULE
     --------------------------------------------------------------------------
     G-45e6ee0e: *"Er is geen niveau 2, geen niveau 3 en geen
     offertevoorbereiding over een portefeuille."* `businesscase.mjs · zonUit()`
     zoekt het veld `zon` op de DAKmodule, en die draait bij entiteit
     portefeuille niet — terecht: een portefeuille heeft geen één pand waarvan
     het dak gemeten kan worden.

     WAT ER WEL IS, is het dak dat de eigenaar ZELF heeft aangeleverd. Dat is
     precies het verschil met een GEBIEDSrapportage, waar `zonUit()` met zoveel
     woorden weigert: daar zijn de daken die van derden en is er niets gemeten.
     Hier staat het oppervlak per pand in het bestand van de aanvrager.

     HET OPPERVLAK IS DAT VAN DE MEEGETELDE PANDEN EN NIET VAN DE HELE LIJST.
     `somPotentieel()` heeft bepaald welke panden meetellen — elk pand één
     keer, zonder de panden zonder waarde — en die uitkomst stuurt dus ook
     welke oppervlakken worden opgeteld. Zo kunnen het vermogen en het
     oppervlak in het document niet uit elkaar lopen.

     EEN KERN EN GEEN TWEEDE REKENREGEL. `rekenZonOpTotaal()` roept `rekenZon()`
     aan; de uitkomst is per constructie gelijk aan de som van de panden, want
     de kern is lineair in het oppervlak. Dat is gemeten en niet aangenomen —
     zie de toets 'het vermogen uit het veld zon is gelijk aan de som over de
     panden' in scripts/rapport/test/portefeuille-potentieel.test.mjs.
     ====================================================================== */
  const meegeteld = new Set(som.panden_meegeteld || []);
  const oppervlak = perPandUitleg
    .filter((x) => meegeteld.has(x.sleutel) && typeof x.dakoppervlak_m2 === 'number')
    .reduce((n, x) => n + x.dakoppervlak_m2, 0);

  return {
    som,
    per_pand: perPandUitleg,
    toerekening: kop,
    oppervlak_m2: oppervlak > 0 ? Math.round(oppervlak * 10) / 10 : null,
    /* `null` zodra er niets is opgeteld: dan is er geen zonuitkomst en geen
       lege uitkomst die als nul leest. */
    zon: oppervlak > 0
      ? rekenZonOpTotaal({
        totaal_m2: oppervlak,
        waarom_vorm: `het dakoppervlak van ${som.panden_meegeteld.length} `
          + `${som.panden_meegeteld.length === 1 ? 'pand' : 'panden'} uit uw eigen objectlijst, `
          + 'elk pand één keer opgeteld. De verdeling tussen plat en schuin dakvlak staat niet in '
          + 'een objectlijst, dus rekent de kern met het totaal — zij markeert dat zelf als '
          + 'ALLEEN_TOTAAL.',
      })
      : null,
    herkomst: HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT,
    /* DE BEREKENING IS DEZELFDE ALS DIE VAN DE PANDROUTE, en de versie staat
       erbij zodat een uitgegeven totaal navraagbaar blijft. */
    berekeningsversie: BEREKENINGSVERSIE_ZON,
  };
}

/* ======================================================================== 8
   PRIORITEREN
   ====================================================================== */

/**
 * De gewichten. Samen 100. Elke bijdrage is afzonderlijk herleidbaar: de
 * ruwe waarde, de omrekening en het aantal punten staan in de uitkomst, en de
 * som van de punten IS de score. Er zit geen vermenigvuldiger achter die
 * niemand kan terugrekenen.
 */
export const GEWICHTEN = {
  dakoppervlak_m2: {
    gewicht: 40, plafond: 4000,
    waarom: 'het dakoppervlak bepaalt hoeveel opwek er fysiek op kan. Lineair tot 4.000 m²: ' +
      'daarboven is het dak zelden de beperking maar de aansluiting',
  },
  energielabel: {
    gewicht: 25,
    waarom: 'een laag label betekent een verduurzamingsopgave en vaak een verplichting; ' +
      'de ladder loopt van A++++ (0 punten) naar G (alle punten)',
  },
  vloeroppervlak_m2: {
    gewicht: 15, plafond: 10000,
    waarom: 'het vloeroppervlak is een maat voor de omvang van de energievraag',
  },
  bouwjaar: {
    gewicht: 10,
    waarom: 'ouder bezit draagt in de praktijk vaker een verouderde installatie. De grens 1992 is ' +
      'een GEKOZEN grens en geen wettelijke',
  },
  adressen: {
    gewicht: 10, plafond: 10,
    waarom: 'meer adressen in één pand maakt een collectieve oplossing mogelijk en verdeelt de ' +
      'investering over meer gebruikers',
  },
};

const BOUWJAARTRAP = [
  [1945, 1.0, 'gebouwd voor 1945'],
  [1991, 0.8, 'gebouwd tussen 1945 en 1992'],
  [2005, 0.5, 'gebouwd tussen 1992 en 2006'],
  [2014, 0.3, 'gebouwd tussen 2006 en 2015'],
  [9999, 0.1, 'gebouwd in 2015 of later'],
];

function bijdrage(naam, ruwe, fractie, toelichting) {
  const g = GEWICHTEN[naam];
  const gemeten = fractie !== null;
  return {
    naam,
    gewicht: g.gewicht,
    ruwe_waarde: ruwe,
    gemeten,
    punten: gemeten ? Math.round(g.gewicht * fractie) : 0,
    waarom: g.waarom,
    toelichting,
  };
}

/** De bijdragen van één pand, apart opvraagbaar zodat een rapport ze kan tonen. */
export function scoreVan(pand) {
  const k = pand?.kenmerken || {};
  const bijdragen = [];

  const dak = k.dakoppervlak_m2;
  bijdragen.push(bijdrage('dakoppervlak_m2', dak,
    dak === null || dak === undefined ? null : Math.min(1, Math.max(0, dak / GEWICHTEN.dakoppervlak_m2.plafond)),
    dak === null || dak === undefined ? 'geen dakoppervlak opgegeven' : `${dak} m² van de 4.000 m² waarop deze bijdrage volloopt`));

  const label = k.energielabel;
  const i = label ? LABELLADDER.indexOf(label) : -1;
  bijdragen.push(bijdrage('energielabel', label || null,
    i < 0 ? null : i / (LABELLADDER.length - 1),
    i < 0 ? 'geen leesbaar energielabel opgegeven' : `label ${label}, trede ${i + 1} van ${LABELLADDER.length}`));

  const vloer = k.vloeroppervlak_m2;
  bijdragen.push(bijdrage('vloeroppervlak_m2', vloer,
    vloer === null || vloer === undefined ? null : Math.min(1, Math.max(0, vloer / GEWICHTEN.vloeroppervlak_m2.plafond)),
    vloer === null || vloer === undefined ? 'geen vloeroppervlak opgegeven' : `${vloer} m² van de 10.000 m² waarop deze bijdrage volloopt`));

  const jaar = k.bouwjaar;
  const trap = jaar === null || jaar === undefined ? null : BOUWJAARTRAP.find(([grens]) => jaar <= grens);
  bijdragen.push(bijdrage('bouwjaar', jaar ?? null, trap ? trap[1] : null,
    trap ? trap[2] : 'geen bouwjaar opgegeven'));

  const adressen = pand?.adressen?.length || 0;
  bijdragen.push(bijdrage('adressen', adressen,
    Math.min(1, adressen <= 1 ? 0 : (adressen - 1) / (GEWICHTEN.adressen.plafond - 1)),
    adressen <= 1 ? 'één adres in dit pand' : `${adressen} adressen in dit pand`));

  const score = bijdragen.reduce((n, b) => n + b.punten, 0);
  const gewichtTotaal = Object.values(GEWICHTEN).reduce((n, g) => n + g.gewicht, 0);
  const gemetenGewicht = bijdragen.filter((b) => b.gemeten).reduce((n, b) => n + b.gewicht, 0);
  const basis = gemetenGewicht / gewichtTotaal;

  return {
    score,
    score_max: gewichtTotaal,
    bijdragen,
    basis_pct: Number((basis * 100).toFixed(1)),
    rangschikbaar: basis >= RANGSCHIKDREMPEL,
    waarom: basis >= RANGSCHIKDREMPEL ? null
      : `deze score is op ${nlGetal(basis * 100)} % van de gewichten berekend. ` +
        'Een pand waarover wij bijna niets weten, is niet laag scorend maar ongemeten; ' +
        'vul de ontbrekende kolommen aan voordat u hierop selecteert',
  };
}

/**
 * Rangschikt de panden. Niet-rangschikbare panden staan achteraan met hun
 * reden, in plaats van onderaan te verdwijnen alsof ze geen potentieel hebben.
 *
 * De volgorde is bij gelijke score bepaald door het dakoppervlak en daarna
 * door de adressleutel, zodat dezelfde portefeuille in een andere regelvolgorde
 * dezelfde rangschikking geeft.
 */
export function prioriteer(panden, { alleen_rangschikbaar = false } = {}) {
  const lijst = (Array.isArray(panden) ? panden : []).map((p) => ({ ...p, prioriteit: scoreVan(p) }));
  const gesorteerd = lijst.sort((a, b) => {
    if (a.prioriteit.rangschikbaar !== b.prioriteit.rangschikbaar) return a.prioriteit.rangschikbaar ? -1 : 1;
    if (b.prioriteit.score !== a.prioriteit.score) return b.prioriteit.score - a.prioriteit.score;
    const da = a.kenmerken?.dakoppervlak_m2 ?? -1;
    const db = b.kenmerken?.dakoppervlak_m2 ?? -1;
    if (db !== da) return db - da;
    return String(adressleutel(a.adres)).localeCompare(String(adressleutel(b.adres)));
  });
  const uit = alleen_rangschikbaar ? gesorteerd.filter((p) => p.prioriteit.rangschikbaar) : gesorteerd;
  return uit.map((p, n) => ({ ...p, rang: p.prioriteit.rangschikbaar ? n + 1 : null }));
}

/* ======================================================================== 9
   UITVOER — en de formule-injectie die daar hoort
   ====================================================================== */


/**
 * Maakt één waarde veilig voor een CSV die in Excel of LibreOffice wordt
 * geopend.
 *
 * TEKST die met = + - of @ begint, krijgt een apostrof. Dat is de hele reden
 * dat deze functie bestaat: `=HYPERLINK("http://...&"&A1)` in een cel is een
 * uitvoerende formule zodra de ontvanger het bestand opent.
 *
 * EEN GETAL krijgt die apostrof NIET. Een negatief getal begint met een min en
 * is geen formule; wie het toch voorziet van een apostrof, levert een kolom
 * waarop de ontvanger niet kan rekenen. Daarom gaat het onderscheid over het
 * TYPE: een JavaScript-getal formatteren wij zelf, tekst niet.
 */
export function veiligVoorCsv(waarde, { scheidingsteken = ';' } = {}) {
  if (waarde === null || waarde === undefined) return '';
  if (typeof waarde === 'number') {
    if (!Number.isFinite(waarde)) return '';
    /* Komma als decimaalteken hoort bij een puntkomma-bestand; met een komma
       als scheidingsteken zou dat het veld splitsen. */
    return scheidingsteken === ';' ? String(waarde).replace('.', ',') : String(waarde);
  }
  if (typeof waarde === 'boolean') return waarde ? 'ja' : 'nee';

  let t = String(waarde).replace(STUURTEKENS, '');
  if (FORMULETEKENS.test(t)) t = `'${t}`;
  if (t.includes('"') || t.includes('\n') || t.includes('\r') || t.includes(scheidingsteken)) {
    return `"${t.replace(/"/g, '""')}"`;
  }
  return t;
}

/** Een hele CSV. Elke waarde gaat langs `veiligVoorCsv`, zonder uitzondering. */
export function schrijfCsv(kolommen, rijen, { scheidingsteken = ';', bom = true } = {}) {
  const regels = [];
  regels.push(kolommen.map((k) => veiligVoorCsv(k, { scheidingsteken })).join(scheidingsteken));
  for (const rij of rijen) {
    const waarden = Array.isArray(rij) ? rij : kolommen.map((k) => rij[k]);
    regels.push(waarden.map((w) => veiligVoorCsv(w, { scheidingsteken })).join(scheidingsteken));
  }
  /* CRLF en een BOM, omdat de ontvanger dit in een Nederlandse Excel opent. */
  return `${bom ? BOM : ''}${regels.join('\r\n')}\r\n`;
}

/* ====================================================================== 10
   DE HELE KETEN
   ====================================================================== */

function bouwUitkomst(kop, dedupeerder, fouten, geldig) {
  const d = dedupeerder.resultaat();
  if (kop.status === PORTEFEUILLESTATUS.GEWEIGERD) {
    return { status: kop.status, waarom: kop.waarom, bestand: bestandsdeel(kop), panden: [], dubbelen: [], tellingen: d.tellingen, fouten };
  }
  if (d.panden.length === 0) {
    const waarom = kop.telling.data === 0
      ? 'het bestand heeft een kopregel maar geen enkele gegevensregel'
      : `geen van de ${kop.telling.data} gegevensregels leverde een herkenbaar adres op; ` +
        'de regelnummers en de reden staan in `fouten`';
    return { status: PORTEFEUILLESTATUS.LEEG, waarom, bestand: bestandsdeel(kop), panden: [], dubbelen: d.dubbelen, tellingen: d.tellingen, fouten };
  }
  const samen = aggregeer(d.panden);
  return {
    status: PORTEFEUILLESTATUS.GEREED,
    waarom: null,
    bestand: bestandsdeel(kop),
    panden: prioriteer(d.panden),
    dubbelen: d.dubbelen,
    tellingen: { ...d.tellingen, geldige_regels: geldig, afgewezen_regels: kop.telling.data - geldig },
    totalen: samen.totalen,
    verdelingen: samen.verdelingen,
    adressen: samen.adressen,
    /* HET ZONPOTENTIEEL VAN DE HELE LIJST. Dit is de PRODUCTIEAANROEPER van
       `somPotentieel()`: beide ingangen van deze module — `verwerkPortefeuille`
       en `verwerkPortefeuilleAsync` — komen hier uit, dus is er geen weg naar
       een portefeuille-uitkomst die de toerekeningsregel overslaat. */
    potentieel: zonpotentieel(d.panden),
    fouten,
    herkomst: HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT,
  };
}

function bestandsdeel(kop) {
  return {
    scheidingsteken: kop.scheidingsteken,
    kolommen: kop.kolommen.map((k) => ({ kop: k.ruw, sleutel: k.sleutel })),
    geweigerde_kolommen: kop.geweigerde_kolommen,
    genegeerde_kolommen: kop.genegeerde_kolommen,
    telling: kop.telling,
    diagnostiek: kop.diagnostiek,
  };
}

/**
 * Lezen, valideren, ontdubbelen, optellen en prioriteren in één gang.
 *
 * Bewust in deze vorm: de rijen gaan één voor één de ontdubbelaar in, dus het
 * bestand, de rijen en de objecten staan niet alle drie tegelijk in het
 * geheugen. Wat overblijft is één object per UNIEK pand, en dat is wat de
 * rapportage nodig heeft.
 */
export function verwerkPortefeuille(bron, opties = {}) {
  const stroom = leesCsvRijen(bron, opties);
  const dedupeerder = maakDedupeerder();
  const fouten = [];
  let geldig = 0;
  for (const rij of stroom) {
    const o = valideerRij(rij);
    fouten.push(...o.fouten);
    if (!o.geldig) continue;
    geldig += 1;
    dedupeerder.voeg(o);
  }
  const kop = stroom.kop();
  fouten.push(...kop.fouten);
  return bouwUitkomst(kop, dedupeerder, fouten, geldig);
}

/** Dezelfde keten op een asynchrone leesstroom (bijvoorbeeld `createReadStream`). */
export async function verwerkPortefeuilleAsync(bron, opties = {}) {
  const dedupeerder = maakDedupeerder();
  const fouten = [];
  let geldig = 0;
  let kop = null;
  for await (const rij of leesCsvRijenAsync(bron, opties)) {
    if (rij._kop) { kop = rij._kop; break; }
    const o = valideerRij(rij);
    fouten.push(...o.fouten);
    if (!o.geldig) continue;
    geldig += 1;
    dedupeerder.voeg(o);
  }
  fouten.push(...kop.fouten);
  return bouwUitkomst(kop, dedupeerder, fouten, geldig);
}
