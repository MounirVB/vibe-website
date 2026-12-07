/* ============================================================================
   POST /api/public/site/rapport — een rapportage aanvragen
   ----------------------------------------------------------------------------
   Deze route maakt GEEN rapportage. Hij accepteert er een, zet hem in de rij
   en geeft een id terug. Waarom dat zo is, staat in `wachtrij.js`.

   WAT DEZE ROUTE MOET TEGENHOUDEN, en wat elk een eigen test heeft:

     · een aanvraag met een veld dat wij NOOIT vragen (jaarverbruik,
       aansluitwaarde, kwartierdata). Dat is acceptatiecriterium A1.1, en de
       enige manier om het af te dwingen is bij de ingang weigeren;
     · een onbekend vastgoedtype. Een hoofdletter mag de weigering die het hele
       dak-toeschrijvingscriterium draagt niet uitschakelen — dat is op een
       echt adres gemeten: `--type Appartement` gaf het dak van een complex van
       69 woningen aan één appartement;
     · dezelfde aanvraag twee keer (idempotentie);
     · te veel aanvragen van hetzelfde adres of IP;
     · een body die te groot is;
     · een honeypotveld dat is ingevuld.

   WAT DEZE ROUTE NIET DOET: beoordelen of het adres klopt. Dat is de taak van
   `/adres`. Wie hier een vbo-id meestuurt zonder bevestiging, krijgt dezelfde
   adresketen als anders — inclusief de weigering.
   ========================================================================== */
import { createHash, randomUUID } from 'node:crypto';
import { VASTGOEDTYPEN, ROLLEN, VERBODEN_AANVRAAGVELDEN } from '../../scripts/rapport/contracten.mjs';
import { schoonKwalificatie } from '../../scripts/rapport/kwalificatie.mjs';
import { schoneNaam } from './uploads.js';
import { grensUitOmgeving } from './omgeving.js';

/* ============================================================================
   DE 8 kB — WAT ZIJ IS, WAAROM ZIJ BLIJFT, EN WAT ER WEL MOEST VERANDEREN
   ----------------------------------------------------------------------------
   Deze constante beschrijft `express.json({ limit: '8kb' })`. Die regel staat in
   `api/server.js` en in `scripts/dev-server.mjs`, VÓÓR deze router, en dat is
   de grens die een bezoeker werkelijk raakt. Zij staat hier als getal omdat
   deze module haar eigen plafond eruit afleidt; zij ZET haar niet. Verzet
   iemand de ontleder, dan hoort dit getal mee te verzetten — en dat is precies
   waarom de afleiding hieronder van deze naam uitgaat en niet van 8192.

   GEMETEN VOORDAT ER IETS IS VERHOOGD, 5 december 2026, op een aanvraagbody
   zoals `aanvraag/aanvraag.js` hem werkelijk stuurt (type, rol, naam, adres,
   gemeente, kwalificatie, intentie, herkomst, campagne) met de objectlijst van
   `data/voorbeeld/portefeuille-voorbeeld.csv` erin:

     body ZONDER objectlijst              519 bytes
     gemiddelde regel per pand             68 bytes
      20 panden                          2.076 bytes   onder de grens
      50 panden                          4.166 bytes   onder de grens
     100 panden                          7.625 bytes   onder de grens
     108 panden                          8.164 bytes   onder de grens  ← past
     109 panden                          8.229 bytes   BOVEN de grens  ← 413

   DE OPDRACHT NOEMDE TWINTIG PANDEN. Die kosten 2.076 bytes: een kwart van de
   grens. De 8 kB blokkeert een portefeuille van twintig panden dus NIET, en er
   is geen gemeten grond om haar te verhogen. Zij verhogen zou haar voor ELKE
   publieke JSON-route tegelijk verhogen — de ontleder staat vóór de hele
   router — en dat is een grens oprekken op een plek waar niets is gemeten.

   WAT ER WEL FOUT WAS. Bij 109 panden kreeg de aanvrager een 413 ZONDER REDEN:
   de ontleder weigert het lichaam voordat enige route het ziet, dus kwam er een
   antwoord uit de foutafhandelaar van de app en niet uit deze keten. Dat is
   woordelijk bevinding B4 van de schaalbaarheidsreview, die voor de INTERNE
   portefeuilleroute al tot `portefeuilleOntleedfout` heeft geleid. Deze route
   krijgt daarom hetzelfde: een EIGEN plafond, strikt onder dat van de ontleder,
   zodat de weigering een reden draagt en de aanvrager naar de ondertekende
   aanleverroute wijst — die geen 8 kB kent maar `MAX_UPLOAD_BYTES`.

   De grens is dus niet verhoogd en niet verplaatst; er is een reden bij gezet
   en een weg naast gelegd die al bestond.
   ========================================================================== */
export const MAX_BODY = 8 * 1024;

/* Hoeveel van het lichaam NIET de objectlijst is. Gemeten 519 bytes; hier staat
   het dubbele, zodat een aanvraag met een lange doelstelling en een volledige
   kwalificatie niet alsnog bij de ontleder strandt. */
export const RUIMTE_NAAST_DE_OBJECTLIJST = 1024;

/**
 * Het plafond dat DEZE route op een meegestuurde objectlijst zet.
 *
 * AFGELEID EN NIET GEPIND. Het getal volgt uit `MAX_BODY`; een lijst die er
 * net onder blijft, past met de rest van het lichaam bij de ontleder. Zou hier
 * een vast aantal panden of een vast aantal bytes staan, dan loopt dit plafond
 * uit elkaar met de ontleder zodra iemand die verzet — en dan weigert deze
 * route iets wat erdoor zou komen, of belooft zij iets wat erbuiten valt.
 */
export const MAX_OBJECTLIJST_IN_AANVRAAG = Math.max(0, MAX_BODY - RUIMTE_NAAST_DE_OBJECTLIJST);

/* DE TEMPOGRENZEN, instelbaar via de omgeving.
   Zij stonden hard in deze regel. Dat is om twee redenen onhandig.

   PRODUCTIE: acht aanvragen per IP per tien minuten klinkt ruim tot een
   kantoor achter één NAT-adres de negende doet. Welke grens juist is, hangt
   af van het verkeer dat er werkelijk komt, en dat weten wij pas als het er
   is. Een grens die alleen met een softwarewijziging te verzetten is, wordt
   in de praktijk niet verzet maar uitgezet.

   METEN: een belastingproef tegen de wachtrij liep op de achtste aanvraag
   vast op de begrenzer. Dan meet je de begrenzer, en die werkte al.

   DE STANDAARDWAARDEN BLIJVEN WAT ZE WAREN. Niets wordt ruimer zonder dat
   iemand het opschrijft. */
/* DEZE LEZER WAS AL GOED, en is nu de GEDEELDE lezer — zie `omgeving.js`.
   De toelichting die hier stond, klopte: *"Een onleesbare waarde valt terug op
   de standaard en zet de grens NIET uit. MAX_PER_IP=veel mag nooit 'geen
   grens' betekenen."* Twee andere bestanden bouwden hun eigen variant en die
   deden het fout; de les staat in `omgeving.js`.

   WAT ER IS BIJGEKOMEN: een PLAFOND. `MAX_PER_IP=1e99` is eindig en groter dan
   nul, dus de oude lezer liet hem door — en daarmee was de begrenzer
   effectief uit. Dat is apart gemeten door de schaalbaarheidsreview. */
export const VENSTER_MS = grensUitOmgeving('RAPPORT_TEMPO_VENSTER_MS', 10 * 60 * 1000, { max: 24 * 3600 * 1000 });
export const MAX_PER_IP = grensUitOmgeving('RAPPORT_MAX_PER_IP', 8, { max: 1000 });
export const MAX_PER_EMAIL = grensUitOmgeving('RAPPORT_MAX_PER_EMAIL', 4, { max: 1000 });

/* DE GRENS OP DE PUBLIEKE VERVOLGFLOW (§8 niveau 2, §9).
   Een ondertekende verwijzing mag gegevens AANLEVEREN, en dat is een
   SCHRIJFactie. Zonder grens is die link een ongegrensde schrijfingang: elke
   opgave komt als nieuwe versie naast de vorige, dus kan één link de meta van
   een rapportage laten groeien tot de schijf vol is.

   VEERTIG PER VENSTER, en dat getal is niet willekeurig: niveau 2 vraagt
   zeventien gegevens, en wie zich vergist en corrigeert heeft er ruim twee keer
   zoveel nodig. Hoger zetten mag met `RAPPORT_MAX_VERVOLG`; het plafond van
   `grensUitOmgeving()` voorkomt dat 1e99 de grens stil uitzet. */
export const MAX_VERVOLG_PER_RAPPORT = grensUitOmgeving('RAPPORT_MAX_VERVOLG', 40, { max: 1000 });

/* DE GRENS OP DE ADRESZOEKROUTE — bevinding 28, tweede helft.

   Bevinding 18 en 28 noemden twee dingen over `POST /api/public/site/adres`.
   Het eerste — een bevestiging zonder oorspronkelijke vraag gaf EXACT met het
   adres, de postcode, het gebruiksdoel en het oppervlak van een WILLEKEURIG
   BAG-object — is gerepareerd: `bevestig()` weigert nu vóór de bronaanroep.
   Het tweede, "zonder tempogrens", stond nog open; nagemeten op 5 december
   2026 draagt die route geen enkele begrenzing.

   WAT DAT KOST. De route bevraagt de Basisregistratie. Zonder grens is zij een
   ongegrensde doorgeefluik naar een externe bron: wie haar in een lus aanroept,
   stuurt onze naam naar die bron met een tempo dat wij niet kiezen. Dat is geen
   gegevenslek — er komt niets uit wat niet openbaar is — maar het is wel ons
   verkeer op andermans endpoint.

   RUIMER DAN DE AANVRAAGGRENS, en dat is geen slordigheid. Een bezoeker die
   een adres zoekt, typt, corrigeert, kiest uit een lijst en bevestigt; acht
   verzoeken zoals bij een rapportageaanvraag zou een normale reis afbreken.
   Zestig per tien minuten is ruim voor één mens en smal voor een lus.

   PER IP EN NIET PER ADRES. Een grens per gezocht adres is te omzeilen door een
   letter te veranderen, en zou bovendien twee mensen achter hetzelfde
   kantoor-NAT die hetzelfde pand zoeken tegen elkaar laten werken. Het IP is
   hier het enige wat de aanroeper kenmerkt; het wordt nergens bewaard, net als
   bij de aanvraagroute. */
export const MAX_ADRES_PER_IP = grensUitOmgeving('RAPPORT_MAX_ADRES_PER_IP', 60, { max: 10000 });

/** Genormaliseerd vastgoedtype, of null bij onbekend. */
export function leesType(ruw) {
  if (ruw === undefined || ruw === null || ruw === '') return 'bedrijfspand';
  const s = String(ruw).toLowerCase().trim();
  return VASTGOEDTYPEN[s] ? s : null;
}

export function leesRol(ruw) {
  if (!ruw) return null;
  const s = String(ruw).toLowerCase().trim();
  return ROLLEN[s] ? s : undefined; // undefined = opgegeven maar onbekend
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Gaat een rapportage van dit type over een PORTEFEUILLE en niet over één object? */
export function isPortefeuilletype(type) {
  return VASTGOEDTYPEN[type]?.entiteit === 'portefeuille';
}

/* ============================================================================
   DE OBJECTLIJST — §29, de laatste schakel van /vastgoedportefeuille
   ----------------------------------------------------------------------------
   GEMETEN GEBREK, 5 december 2026. `valideer()` nam `portefeuille_csv` en
   `portefeuille_naam` niet over. Beide velden staan WEL in `AANVRAAGVELDEN`,
   `scripts/rapport/engine.mjs` leest ze (stap 1c, entiteit `portefeuille`) en
   `scripts/rapport/cli.mjs` maakt er al een document mee. De hele motor kon het
   dus; alleen de publieke deur liet het veld vallen. Gevolg: elke publieke
   aanvraag met entiteit `portefeuille` kwam uit op ONVOLDOENDE_DATA met de
   reden "vraagt een objectlijst", en /vastgoedportefeuille leverde een
   gekwalificeerde lead maar nooit een portefeuillescan.

   DRIE GRENZEN, EN ELK VAN HEN KAN APART FALEN.

   1 · ALLEEN BIJ EEN PORTEFEUILLETYPE. Bij een bedrijfspand betekent een
       objectlijst niets; zij zou in de bewaarde aanvraag staan en nergens
       worden gelezen. De weigering is STIL en geen 422, om dezelfde grond als
       bij `bedrijventerrein` hierboven: het veld is optioneel en wie het type
       wijzigt, hoort geen fout te krijgen voor een veld dat hij niet meer
       ziet.

   2 · INHOUD EN NOOIT EEN PAD. `portefeuille_bestand`, `bestandspad`, `pad` en
       `bestand` staan in `VERBODEN_AANVRAAGVELDEN` en worden hierboven al met
       422 geweigerd. De engine schrijft bij stap 1c zelf op waarom: een
       padveld op een publieke route is een willekeurige bestandslezing met een
       formulier ervoor. Deze functie leest daarom UITSLUITEND tekst.

   3 · EEN EIGEN PLAFOND MET EEN EIGEN ANTWOORD. Zie de kop van dit bestand:
       zonder dit plafond geeft de JSON-ontleder een 413 zonder reden. Met dit
       plafond draagt de weigering de maat, de grens en de weg die wél werkt.

   GEEN NUL-BYTES EN GEEN STUURTEKENS IN DE LIJST. De tekst komt uit
   `JSON.parse`, en die functie zet een JSON-escape voor een stuurteken om in
   het stuurteken zelf. `verwerkPortefeuille()` splitst op regeleinden en zou
   zo'n byte doorgeven aan een straatnaam in het rapport. Een lijst met
   stuurtekens is geen lijst; dat is dezelfde keuring die `uploads.js` op een
   tekstupload doet.
   ========================================================================== */

/* Alle stuurtekens BEHALVE tab, regelinvoer en regelterugloop — die drie horen
   in een CSV. MET CODEPUNTEN GENOTEERD en niet als letterlijk teken: een
   stuurteken in een reguliere expressie is in een diff onzichtbaar, en die val
   staat in deze boom op naam (zie `schoneNaam()` in uploads.js). Dit bestand
   is er bij het schrijven van deze regel zelf nog ingelopen: de eerste versie
   droeg zeven letterlijke stuurbytes en `file` noemde de module daarna `data`
   in plaats van tekst. */
const STUURTEKENS = new RegExp(`[\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f]`);

export function leesObjectlijst(body = {}, type) {
  const ruw = body.portefeuille_csv;
  if (ruw === undefined || ruw === null || ruw === '') return { ok: true };

  /* GRENS 1 · hoort dit veld bij dit type? */
  if (!isPortefeuilletype(type)) return { ok: true };

  if (typeof ruw !== 'string') {
    return {
      ok: false,
      fout: {
        ok: false, status: 422, veld: 'portefeuille_csv',
        fout: 'de objectlijst hoort als tekst te worden meegestuurd, niet als object of getal',
      },
    };
  }

  /* GRENS 3 · het plafond van DEZE route, met de reden en de weg erbij. */
  const bytes = Buffer.byteLength(ruw, 'utf8');
  if (bytes > MAX_OBJECTLIJST_IN_AANVRAAG) {
    return {
      ok: false,
      fout: {
        ok: false, status: 413, veld: 'portefeuille_csv',
        fout: `de objectlijst is ${bytes} bytes; in de aanvraag zelf is de grens `
          + `${MAX_OBJECTLIJST_IN_AANVRAAG} bytes. Vraagt u de rapportage aan zonder lijst en levert u `
          + 'hem daarna aan via de ondertekende documentroute die u bij uw aanvraag krijgt; '
          + 'daar geldt een ruimer plafond',
        max_bytes: MAX_OBJECTLIJST_IN_AANVRAAG,
        /* WAT DE AANVRAGER MOET DOEN, machineleesbaar. Een reis die op tekst
           moet matchen om te weten dat er een andere weg is, gaat die weg niet
           vinden. */
        anders: 'aanleveren via de ondertekende documentroute',
      },
    };
  }

  if (STUURTEKENS.test(ruw)) {
    return {
      ok: false,
      fout: {
        ok: false, status: 422, veld: 'portefeuille_csv',
        fout: 'de objectlijst draagt stuurtekens; een lijst hoort gewone tekst te zijn met '
          + 'één regel per object',
      },
    };
  }

  const uit = { ok: true, csv: ruw };
  /* DE NAAM IS EEN METAGEGEVEN EN NOOIT EEN PAD, en de schoonmaker die dat
     afdwingt bestaat al in `uploads.js`. Een tweede sanering ernaast zou een
     tweede plek zijn waar dezelfde regel kan gaan afwijken. */
  const naam = schoneNaam(body.portefeuille_naam);
  if (naam) uit.naam = naam;
  return uit;
}

/**
 * Valideert een aanvraag.
 * @returns {{ok: true, aanvraag: object, contact: object} | {ok: false, fout: string, status: number, veld?: string}}
 */
export function valideer(body = {}) {
  /* Honeypot. Een bot die dit veld invult, krijgt een nep-succes — dezelfde
     vorm die de bestaande brochure-API al gebruikt. */
  if (typeof body.website === 'string' && body.website.trim() !== '') {
    return { ok: false, fout: 'honeypot', status: 200, stil: true };
  }

  for (const verboden of VERBODEN_AANVRAAGVELDEN) {
    if (body[verboden] !== undefined) {
      return {
        ok: false, status: 422, veld: verboden,
        fout: `het veld '${verboden}' wordt bij een eerste rapportage niet gevraagd en niet verwerkt`,
      };
    }
  }

  const type = leesType(body.vastgoedtype);
  if (type === null) {
    return {
      ok: false, status: 422, veld: 'vastgoedtype',
      fout: `'${String(body.vastgoedtype).slice(0, 40)}' is geen bekend vastgoedtype`,
      bekend: Object.keys(VASTGOEDTYPEN),
    };
  }

  const rol = leesRol(body.rol);
  if (rol === undefined) {
    return {
      ok: false, status: 422, veld: 'rol',
      fout: `'${String(body.rol).slice(0, 40)}' is geen bekende aanvragersrol`,
      bekend: Object.keys(ROLLEN),
    };
  }

  const email = String(body.email || '').trim().slice(0, 254);
  if (!EMAIL.test(email)) {
    return { ok: false, status: 422, veld: 'email', fout: 'geen geldig e-mailadres' };
  }

  const tekst = (v, max) => (v === undefined || v === null ? undefined : String(v).trim().slice(0, max) || undefined);

  const aanvraag = {
    vastgoedtype: type,
    ...(rol ? { rol } : {}),
    straat: tekst(body.straat, 120),
    huisnummer: tekst(body.huisnummer, 20),
    toevoeging: tekst(body.toevoeging, 20),
    postcode: tekst(body.postcode, 10)?.toUpperCase().replace(/\s/g, ''),
    plaats: tekst(body.plaats, 80),
    gemeente: tekst(body.gemeente, 80),
    vbo_id: /^[0-9]{16}$/.test(String(body.vbo_id || '')) ? String(body.vbo_id) : undefined,
    pand_id: /^[0-9]{16}$/.test(String(body.pand_id || '')) ? String(body.pand_id) : undefined,
    doelstelling: tekst(body.doelstelling, 400),
  };

  /* ==========================================================================
     HET BEDRIJVENTERREIN — §64, het veld dat de reis onmogelijk maakte
     --------------------------------------------------------------------------
     GEMETEN, 5 december 2026. Een aanvraag met `bedrijventerrein: 'Kleefse
     Waard'` kwam hier binnen, werd stil weggelaten, en de lead die eruit
     volgde droeg negen velden zonder terrein. De aanvraagreis van §64 voor de
     bedrijventerreinrapportage was daarmee niet te lopen: er was geen plek
     waar het terrein bleef staan.

     HET IS GEEN LOCATIE EN MAG DAT NIET WORDEN. `heeftLocatie` hieronder
     blijft ongewijzigd: een terreinnaam is geen adres en geen gemeente, en zou
     een aanvraag zonder locatie door de poort laten. Het terrein staat naast
     de locatie, niet in plaats daarvan.

     EN HET VERANDERT GEEN BEREKENING. `bedrijventerrein` is in
     scripts/rapport/contracten.mjs een vastgoedtype met `entiteit: 'gebied'`;
     de rapportage gaat over de gemeente. Dit veld noteert waar de aanvrager
     het over heeft, zodat de opvolging dat weet — het rekent niets om. Het
     terreinregister waarschuwt zelf dat een gemeentegetal geen terreingetal
     is.

     ALLEEN BIJ HET TYPE WAAR HET BIJ HOORT. Zou een terreinnaam bij een
     appartementencomplex worden bewaard, dan staat er in de lead een terrein
     dat bij de aanvraag niets betekent. De weigering is STIL en geen 422: het
     veld is optioneel en een aanvrager die het type wijzigt, hoort geen fout
     te krijgen voor een veld dat hij niet meer ziet. */
  const terrein = tekst(body.bedrijventerrein, 120);
  if (terrein && type === 'bedrijventerrein') aanvraag.bedrijventerrein = terrein;

  /* DE OBJECTLIJST. Zie `leesObjectlijst()` hierboven voor de drie grenzen en
     voor wat er gemeten is. Hij staat HIER en niet verder naar beneden, want een
     lijst die te groot is hoort geweigerd te worden voordat deze functie een
     contactobject opbouwt. */
  const lijst = leesObjectlijst(body, type);
  if (!lijst.ok) return lijst.fout;
  if (lijst.csv) {
    aanvraag.portefeuille_csv = lijst.csv;
    if (lijst.naam) aanvraag.portefeuille_naam = lijst.naam;
  }

  /* DE OPTIONELE KWALIFICATIE. `schoonKwalificatie()` weigert hard op een
     verboden veld — dat is het punt: wie jaarverbruik hierin smokkelt, krijgt
     422 met de reden, niet een stille verwijdering. Onbekende sleutels en
     niet-booleanwaarden verdwijnen wél stil; die zijn hooguit rommel. */
  const kw = schoonKwalificatie(body.kwalificatie);
  if (!kw.ok) {
    return { ok: false, status: 422, veld: kw.veld || 'kwalificatie', fout: kw.waarom };
  }
  if (kw.kwalificatie) aanvraag.kwalificatie = kw.kwalificatie;

  /* DE HERKOMST. Stuurt welke vragen verschijnen en welke modules de nadruk
     krijgen; verandert geen enkel gemeten gegeven. Daarom mag hij ruim zijn,
     maar wel begrensd: een intentie is een sleutel en geen vrije tekst. */
  const intentie = tekst(body.intentie, 60);
  if (intentie && /^[a-z0-9-]{3,60}$/.test(intentie)) aanvraag.intentie = intentie;
  const herkomst = tekst(body.herkomst_url, 300);
  if (herkomst && /^\/[\w\-./?=&%]{0,299}$/.test(herkomst)) aanvraag.herkomst_url = herkomst;
  const campagne = tekst(body.campagne, 80);
  if (campagne && /^[\w.-]{1,80}$/.test(campagne)) aanvraag.campagne = campagne;

  const heeftLocatie = aanvraag.vbo_id || aanvraag.pand_id
    || (aanvraag.straat && aanvraag.huisnummer) || aanvraag.postcode
    || aanvraag.gemeente || aanvraag.plaats;
  if (!heeftLocatie) {
    return { ok: false, status: 422, veld: 'adres', fout: 'er is geen locatie opgegeven' };
  }

  const contact = {
    naam: tekst(body.naam, 200),
    email,
    telefoon: tekst(body.telefoon, 40),
    organisatie: tekst(body.organisatie, 200),
  };

  return { ok: true, aanvraag, contact };
}

/**
 * De idempotentiesleutel. Twee keer dezelfde aanvraag van hetzelfde adres
 * binnen het venster levert hetzelfde rapport-id — en dus niet twee
 * rapportages, twee mails en twee leads.
 *
 * Een meegestuurde `Idempotency-Key` wint, want dan weet de client zelf dat
 * het een herhaling is (bijvoorbeeld na een netwerkfout).
 *
 * DE OBJECTLIJST HOORT IN DEZE SLEUTEL, en zonder deze regel zou de
 * portefeuilleschakel een gat hebben gemaakt in plaats van gedicht. De kern
 * bestond uit type, rol, adres en e-mailadres — en een portefeuilleaanvraag
 * draagt van die vijf alleen een gemeente. Twee aanvragen van dezelfde
 * beheerder met TWEE VERSCHILLENDE objectlijsten binnen hetzelfde venster
 * zouden dus dezelfde sleutel krijgen, en de tweede zou het rapport van de
 * eerste terugkrijgen: een portefeuillescan over een lijst die de aanvrager
 * niet heeft gestuurd. Dat is geen dubbele rapportage maar een verwisselde.
 *
 * ALLEEN DE HASH, en nooit de lijst zelf: deze sleutel staat in een kaart in
 * het geheugen van het proces, en daar hoort geen adressenlijst van een klant
 * in te liggen. `null` wanneer er geen lijst is, zodat een aanvraag zonder
 * lijst exact dezelfde sleutel houdt als voorheen.
 */
export function idempotentiesleutel(aanvraag, contact, meegestuurd) {
  if (meegestuurd && /^[\w.-]{8,128}$/.test(meegestuurd)) return `k:${meegestuurd}`;
  const lijst = typeof aanvraag.portefeuille_csv === 'string'
    ? createHash('sha256').update(aanvraag.portefeuille_csv).digest('hex').slice(0, 16)
    : null;
  const kern = JSON.stringify({
    /* ALLEEN AANWEZIG WANNEER ER EEN LIJST IS. Zou hier onvoorwaardelijk
       `l: null` staan, dan verandert de sleutel van ELKE bestaande aanvraag —
       functioneel onschuldig, maar het is een wijziging aan een weg die niets
       met een portefeuille te maken heeft, en dat soort wijziging hoort niet
       als bijproduct langs te komen. */
    ...(lijst ? { l: lijst } : {}),
    t: aanvraag.vastgoedtype, r: aanvraag.rol || null,
    s: aanvraag.straat || null, h: aanvraag.huisnummer || null,
    p: aanvraag.postcode || null, pl: aanvraag.plaats || null,
    g: aanvraag.gemeente || null, v: aanvraag.vbo_id || null,
    e: (contact.email || '').toLowerCase(),
  });
  return `h:${createHash('sha256').update(kern).digest('hex').slice(0, 32)}`;
}

/** Een eenvoudige vensterteller — dezelfde vorm als de bestaande brochure-API. */
export function maakTeller() {
  const treffers = new Map();
  return {
    raak(sleutel, max, nu = Date.now()) {
      const lijst = (treffers.get(sleutel) || []).filter((t) => t > nu - VENSTER_MS);
      if (lijst.length >= max) return false;
      lijst.push(nu);
      treffers.set(sleutel, lijst);
      return true;
    },
    schoon(nu = Date.now()) {
      for (const [k, v] of treffers) {
        const over = v.filter((t) => t > nu - VENSTER_MS);
        if (over.length) treffers.set(k, over); else treffers.delete(k);
      }
    },
    get omvang() { return treffers.size; },
  };
}

export function nieuweCorrelatie() {
  return randomUUID();
}
