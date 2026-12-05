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
import { grensUitOmgeving } from './omgeving.js';

export const MAX_BODY = 8 * 1024;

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
 */
export function idempotentiesleutel(aanvraag, contact, meegestuurd) {
  if (meegestuurd && /^[\w.-]{8,128}$/.test(meegestuurd)) return `k:${meegestuurd}`;
  const kern = JSON.stringify({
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
