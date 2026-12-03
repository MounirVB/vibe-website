/* ============================================================================
   CRM-ADAPTER — echte koppellogica, vervangbare dienst
   ----------------------------------------------------------------------------
   Het leadeindpunt staat op `dashboard.vibeenergy.nl` en daar is geen toegang
   toe. Dat mag de ontwikkeling niet blokkeren (§1), dus staat hier ALLE
   logica die wij zelf kunnen bouwen en toetsen:

     · de vertaling van een lead naar het verzoeklichaam dat de route verwacht;
     · de SUCCESBEPALING, en dat is het belangrijkste deel;
     · de idempotentie;
     · de statusovergangen;
     · de foutafhandeling.

   Alleen de HTTP-aanroep is vervangbaar. De testadapter voert exact dezelfde
   logica uit en legt het verzoek vast in plaats van het te versturen.

   DE SUCCESBEPALING IS DE KERN. `contact.html:278` doet dit sinds september
   2026 en draagt de aantekening "bewust ongewijzigd":

       if (!res.r.ok || !res.j || res.j.ok !== true || !res.j.leadId)
         throw new Error('niet bevestigd');

   HTTP 200 is GEEN succes. Alleen een door het platform duurzaam opgeslagen
   lead telt: `ok === true` EN een `leadId`. In fase 0 is die helft van het
   contract een keer overgenomen zonder de andere helft, met als gevolg dat een
   verdwenen lead als conversie werd geteld. Daarom staat hij hier met een test
   die beide gevallen afdwingt.
   ========================================================================== */
import { createHash } from 'node:crypto';
import { LEADSTATUS, HERKOMSTKLASSE } from '../../scripts/rapport/contracten.mjs';
import { magOvergaan } from '../rapport/leadmapping.js';

const EINDPUNT = process.env.LEAD_EINDPUNT || 'https://dashboard.vibeenergy.nl/api/public/site/lead';
const SITE = process.env.LEAD_SITE || 'vibe';

/** De lead_types die de route voor merk `vibe` accepteert. */
export const TOEGESTANE_SOORTEN = ['netcongestie', 'contact', 'brochure'];

/* ============================================================================
   DE VELDEN DIE AL EEN EIGEN PLEK IN HET VERZOEK HEBBEN
   ----------------------------------------------------------------------------
   Gemeten gat (B-07): de lead draagt 23 velden, `metadata.herkomst` droeg alle
   23 KLASSEN, en het verzoek droeg maar VIJF WAARDEN. Achttien velden —
   waaronder campagne, herkomst_url, adres, bouwjaar en netbeheerder — reisden
   dus mee als klasse zonder feit: een verkoper zag dat er een GEMETEN campagne
   was en niet WELKE.

   Die achttien gaan nu mee in `metadata.velden`, met waarde, klasse en bron
   bij elkaar. Deze vijf staan daar met opzet NIET in: zij hebben hun eigen
   plek al, en een veld twee keer als waarde meesturen levert twee waarheden op
   die uiteen kunnen lopen. Dat argument stond al in dit bestand, en het gold
   altijd alleen voor een veld dat ÉRGENS ANDERS zijn waarde heeft.
   ========================================================================== */
export const VELDEN_MET_EIGEN_PLEK = Object.freeze({
  naam: 'verzoek.naam',
  email: 'verzoek.email',
  telefoon: 'verzoek.telefoon',
  rapportagetype: 'verzoek.metadata.propositie',
  rapportnummer: 'verzoek.metadata.rapportnummer',
});

/**
 * Bouwt het verzoeklichaam dat de leadroute verwacht.
 *
 * De volgorde van de velden volgt de gedocumenteerde routevolgorde:
 * herkomst, testcontext, bodygrens, honeypot (`metadata.company`),
 * tijdsdrempel (`elapsed_ms`), snelheidslimiet, validatie, opslag, melding.
 */
export function naarVerzoek(lead, { lead_type = 'contact', pagina, elapsedMs = 4200 } = {}) {
  const v = lead.velden || {};
  /* ÉÉN BRON VOOR BEIDE PROJECTIES. `metadata.velden` en `metadata.herkomst`
     worden hieronder uit DEZELFDE invoer gemaakt, zodat de klasse in de ene
     niet iets anders kan zeggen dan de klasse in de andere. */
  const perVeld = Object.entries(v).map(([k, x]) => [k, {
    waarde: x?.waarde ?? null,
    herkomst: x?.herkomst ?? null,
    bron: x?.bron ?? null,
  }]);
  return {
    lead_type: TOEGESTANE_SOORTEN.includes(lead_type) ? lead_type : 'contact',
    site: SITE,
    page_url: pagina || `${process.env.PUBLIEKE_BASIS || 'https://www.vibeenergy.nl'}/aanvraag`,
    referrer: null,
    naam: v.naam?.waarde || null,
    email: v.email?.waarde || null,
    telefoon: v.telefoon?.waarde || null,
    metadata: {
      form_id: 'rapportage-aanvraag',
      propositie: v.rapportagetype?.waarde || null,
      herkomst_route: 'report-engine',
      elapsed_ms: elapsedMs,
      /* De honeypot. Leeg betekent: geen bot. Dit veld MOET meegestuurd worden
         en MOET leeg zijn; de route leest hem vóór de validatie. */
      company: '',
      rapport_id: lead.rapport_id,
      rapportnummer: v.rapportnummer?.waarde || null,
      signalen: lead.signalen || [],
      /* ======================================================================
         DE ZES ASSEN VAN §11 REIZEN MEE, en dat was een gat van dezelfde soort
         als de signalen eerder.
         ----------------------------------------------------------------------
         De lead DRAAGT de zes assen — commerciële relevantie, technische en
         financiële haalbaarheid, klantintentie, urgentie en datakwaliteit, elk
         met een eigen uitleg — en deze projectie liet ze vallen. Een verkoper
         die de lead in het CRM openslaat, zag dan de signalen wel en de
         kwalificatie niet, terwijl §11 juist die zes apart eist.

         ALLEEN DE WAARDE EN DE UITLEG GAAN MEE, niet het hele asobject: de
         herkomstklasse per as staat al in `herkomst` hieronder en een veld
         twee keer meesturen levert twee waarheden op die uiteen kunnen lopen.
         ==================================================================== */
      assen: lead.assen
        ? Object.fromEntries(Object.entries(lead.assen).map(([k, a]) => [k, {
          waarde: a.waarde,
          uitleg: a.uitleg,
        }]))
        : null,
      /* DE VELDEN MET HUN WAARDE, hun klasse EN hun bron. Zie
         VELDEN_MET_EIGEN_PLEK hierboven: de vijf die elders al hun waarde
         dragen, staan hier niet nog een keer. */
      velden: Object.fromEntries(
        perVeld.filter(([k]) => !Object.hasOwn(VELDEN_MET_EIGEN_PLEK, k))
      ),
      /* De herkomstklasse per veld reist mee. Een verkoper die niet ziet of
         een getal gemeten of afgeleid is, gaat het verkeerd gebruiken. Deze
         projectie draagt ALLE velden, ook de vijf hierboven: voor hen is dit
         de enige plek waar hun klasse staat. */
      herkomst: Object.fromEntries(perVeld.map(([k, x]) => [k, x.herkomst])),
    },
  };
}

/* ============================================================================
   WAT EEN leadId MAG ZIJN — EEN VORMTOETS EN GEEN WAARHEIDSTOETS
   ----------------------------------------------------------------------------
   Gemeten gat (B-10): `if (!body.leadId)` is een WAARHEIDSTOETS. Daardoor
   passeerde elke truthy waarde en maakte `String()` er daarna iets van dat
   geen identificatie is: `[]` werd de LEGE TEKST, `{}` werd '[object Object]',
   `true` werd 'true', `[1,2]` werd '1,2'. De lege tekst is het ergste geval,
   want precies die waarde werd geweigerd zodra de route hem zélf stuurde.

   WAT HIER NIET WORDT VERZONNEN: de vorm die de route werkelijk gebruikt. Er
   is geen toegang tot `dashboard.vibeenergy.nl`, dus is die ONGEMETEN. Deze
   poort weigert daarom wat aantoonbaar geen identificatie KAN zijn — een
   lijst, een object, een booleaanse waarde, niets, een lege tekst, een getal
   dat geen getal is — en schrijft geen formaat voor dat wij niet kennen.

   0 EN -1 PASSEREN, en dat is een keuze met een reden. Zij werden tot nu toe
   geweigerd omdat 0 FALSY is en niet omdat hij misvormd is; dat is precies de
   verwarring tussen 'afwezig' en 'de waarde nul' die deze repository al eerder
   heeft gekost. Een eindpunt dat een numerieke sleutel teruggeeft, mag bij 0
   beginnen.
   ========================================================================== */
export function leesLeadId(ruw) {
  if (typeof ruw === 'string') {
    const tekst = ruw.trim();
    return tekst
      ? { ok: true, leadId: tekst }
      : { ok: false, soort: ruw === '' ? 'een lege tekst' : 'een tekst met alleen witruimte' };
  }
  if (typeof ruw === 'number') {
    return Number.isFinite(ruw)
      ? { ok: true, leadId: String(ruw) }
      : { ok: false, soort: `het getal ${String(ruw)}` };
  }
  if (ruw === undefined) return { ok: false, soort: 'niets' };
  if (ruw === null) return { ok: false, soort: 'null' };
  if (Array.isArray(ruw)) return { ok: false, soort: 'een lijst' };
  return { ok: false, soort: `een waarde van het soort ${typeof ruw}` };
}

/**
 * De succesbepaling. Dit is het hele contract.
 * @returns {{ok: boolean, leadId?: string, waarom?: string}}
 */
export function beoordeelAntwoord(httpOk, body) {
  if (!httpOk) return { ok: false, waarom: 'de leadroute gaf geen 2xx' };
  if (!body || typeof body !== 'object') return { ok: false, waarom: 'de leadroute gaf geen leesbaar antwoord' };
  if (body.ok !== true) return { ok: false, waarom: 'de leadroute antwoordde met ok !== true' };
  const id = leesLeadId(body.leadId);
  if (!id.ok) {
    return {
      ok: false,
      waarom: `de leadroute gaf als leadId ${id.soort}; dat is geen identificatie, `
        + 'dus de lead is niet duurzaam opgeslagen',
    };
  }
  return { ok: true, leadId: id.leadId };
}

async function verstuurEcht(verzoek, idempotentie) {
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.LEAD_QA_HEADER) headers['X-Vibe-Qa'] = process.env.LEAD_QA_HEADER;
  if (idempotentie) headers['Idempotency-Key'] = idempotentie;
  const r = await fetch(EINDPUNT, { method: 'POST', headers, body: JSON.stringify(verzoek) });
  const body = await r.json().catch(() => null);
  return beoordeelAntwoord(r.ok, body);
}

/**
 * @param {{modus?: 'test'|'live', verstuur?: Function}} opties
 */
export function maakCrmAdapter({ modus, verstuur } = {}) {
  const gekozen = modus || (process.env.CRM_MODUS === 'live' ? 'live' : 'test');
  /* ==========================================================================
     TWEE LIJSTEN, EN DAT IS DE HELE BEVINDING 19
     --------------------------------------------------------------------------
     `geregistreerd` droeg tot nu toe ELKE POGING, want de push stond VÓÓR de
     ok-controle. De succesbepaling keurde een HTTP 200 zonder leadId correct
     af, en de boekhouding negeerde haar uitspraak: er stond een rij in een
     lijst die `geregistreerd` heet terwijl er geen lead was. Vijf lezers
     tellen RIJEN in die lijst — scripts/start.mjs, de twee browsertests,
     scripts/dev-server.mjs en api/rapport/beheer.js — dus gaven beide
     faalgevallen "1 lead(s) vastgelegd" bij NUL leads.

     Daarom staan de afgekeurde pogingen in een EIGEN lijst. Dat neemt de
     oorzaak weg in plaats van vijf lezers te repareren: wie rijen telt, telt
     nu bevestigde leads.

     `afgekeurd` DRAAGT MET OPZET GEEN PERSOONSGEGEVEN — geen lead, geen
     verzoek, dus geen naam, e-mailadres of telefoonnummer. `verwijderAanvrager()`
     in scripts/qa/privacy/bewaarbeleid.mjs kent precies één CRM-bewaarplek
     (`crm.geregistreerd`); een tweede lijst met contactgegevens zou een plek
     maken die dat beleid niet kent, en dan is een verwijderingsverzoek stil
     onvolledig. Wat zij wel draagt is het rapport_id — dezelfde soort
     verwijzing als de statuskaart hieronder, en die staat al in BEWAARPLEKKEN.
     ======================================================================== */
  const geregistreerd = []; // ALLEEN bevestigde leads
  const afgekeurd = []; // pogingen die de succesbepaling afkeurde, zonder persoonsgegeven
  const statussen = new Map(); // rapport_id -> status
  /* De idempotentiesleutel die hieronder al werd BEREKEND, wordt nu ook
     GERAADPLEEGD. Zie de toelichting bij `registreer()`. */
  const bevestigdPerSleutel = new Map(); // idempotentiesleutel -> uitkomst
  const versturen = verstuur || verstuurEcht;

  /** De enige lezer van de statuskaart. Afwezig is afwezig, en niet fase 0. */
  function huidigeStand(rapport_id) {
    return statussen.has(rapport_id) ? statussen.get(rapport_id) : null;
  }

  function sleutelVoor(rapport_id) {
    return `lead-${createHash('sha256').update(String(rapport_id)).digest('hex').slice(0, 24)}`;
  }

  /* ==========================================================================
     ÉÉN PLEK DIE BOEKT, VOOR BEIDE MODI
     --------------------------------------------------------------------------
     De testtak en de livetak hadden elk hun eigen push. Daar hoort maar één
     beslissing te staan: een tweede boekhouding naast een bestaande wordt de
     zwakste, want zij erft geen verbetering. Deze functie is die ene plek, en
     zij boekt NA de uitspraak van de succesbepaling en niet ervoor.
     ======================================================================== */
  function boek(lead, verzoek, idem, uit, adapter) {
    if (!uit.ok) {
      afgekeurd.push({
        rapport_id: lead?.rapport_id ?? null,
        idempotentie: idem,
        waarom: uit.waarom || 'de succesbepaling keurde het antwoord af zonder reden',
        tijd: new Date().toISOString(),
      });
      return { ...uit, adapter };
    }
    geregistreerd.push({ lead, verzoek, idempotentie: idem, uitkomst: uit, tijd: new Date().toISOString() });
    bevestigdPerSleutel.set(idem, uit);
    statussen.set(lead?.rapport_id, LEADSTATUS[0]);
    return { ...uit, adapter, id: uit.leadId };
  }

  return {
    modus: gekozen,
    get geregistreerd() { return geregistreerd; },
    get afgekeurd() { return afgekeurd; },
    leeg() {
      geregistreerd.length = 0;
      afgekeurd.length = 0;
      statussen.clear();
      bevestigdPerSleutel.clear();
    },

    async registreer(lead, opties = {}) {
      const verzoek = naarVerzoek(lead, opties);
      const idem = sleutelVoor(lead?.rapport_id);

      /* ======================================================================
         DE IDEMPOTENTIE WORDT HIER GEBRUIKT EN NIET ALLEEN MEEGESTUURD
         ----------------------------------------------------------------------
         Gemeten gat (B-09): deze sleutel ging als `Idempotency-Key` mee naar
         de route, maar de adapter raadpleegde hem nooit zelf. Twee aanroepen
         voor hetzelfde rapport_id leverden twee rijen met DEZELFDE sleutel en
         twee verschillende leadId's op — de ontdubbeling was volledig
         uitbesteed aan een eindpunt waar deze repository geen toegang tot
         heeft, en in testmodus was zij daarmee aantoonbaar afwezig.

         EEN AFGEKEURDE POGING BLOKKEERT NIETS. Alleen een BEVESTIGDE lead
         wordt teruggegeven; anders was een herkansing na een storing voorgoed
         weg, en dat is geen ontdubbeling maar gegevensverlies.
         ==================================================================== */
      const eerder = bevestigdPerSleutel.get(idem);
      if (eerder) {
        return { ...eerder, adapter: gekozen, id: eerder.leadId, herhaling: true };
      }

      if (gekozen !== 'live') {
        /* De testadapter voert DEZELFDE logica uit. Hij bouwt het verzoek, hij
           beoordeelt een antwoord, hij houdt de status bij — hij verstuurt
           alleen niets. Dat is het verschil tussen een testadapter en een mock
           die alleen `{ok:true}` teruggeeft. En hij boekt langs DEZELFDE
           `boek()` als de livetak, dus de ok-controle staat ook hier vóór de
           push. */
        const nagebootst = beoordeelAntwoord(true, { ok: true, leadId: `test-${geregistreerd.length + 1}` });
        return boek(lead, verzoek, idem, nagebootst, 'test');
      }

      try {
        /* DE BOEKHOUDING VOLGT DE SUCCESBEPALING EN GAAT NIET VOOR HAAR UIT.
           Dit was regel 148: de push stond vóór de ok-controle. */
        return boek(lead, verzoek, idem, await versturen(verzoek, idem), 'live');
      } catch (e) {
        return boek(lead, verzoek, idem, { ok: false, waarom: String(e?.message || e) }, 'live');
      }
    },

    /* ========================================================================
       EEN STATUSOVERGANG — EN EEN AFWEZIGE STAND IS GEEN FASE 0
       ------------------------------------------------------------------------
       Gemeten gat (bevinding 20): hier stond `statussen.get(id) || LEADSTATUS[0]`.
       Een AFWEZIGE stand las daardoor als de EERSTE stand, en vanaf fase 0
       keurt `magOvergaan()` de stap naar fase 1 goed. Gevolg: een lead die
       nooit is geregistreerd ging vooruit, en ook een lead wiens registratie
       door de succesbepaling was AFGEKEURD — want dan wordt de stand met opzet
       niet gezet, en vulde deze regel het gat weer op. Gemeten uitkomst:
       `→RAPPORTAGE_GELEVERD` met nul geregistreerde leads.

       Twee lezers van dezelfde kaart spraken elkaar tegen: `status()` antwoordde
       eerlijk `null` en `zetStatus()` verzon fase 0. Nu leest één functie de
       kaart — `huidigeStand()` — en zegt afwezig ook afwezig.
       ====================================================================== */
    zetStatus(rapport_id, naar) {
      const van = huidigeStand(rapport_id);
      if (van === null) {
        const afgewezen = afgekeurd.find((a) => a.rapport_id === rapport_id);
        return {
          ok: false,
          onbekend: true,
          waarom: afgewezen
            ? `voor rapport_id '${String(rapport_id)}' is de registratie afgekeurd (${afgewezen.waarom}); `
              + 'er is geen lead om vooruit te zetten'
            : `dit CRM kent voor rapport_id '${String(rapport_id)}' geen bevestigde lead; `
              + 'een beginstand aannemen zou een lead vooruit zetten die hier niet bestaat',
        };
      }
      if (!magOvergaan(van, naar)) {
        return { ok: false, waarom: `overgang van ${van} naar ${naar} is niet toegestaan` };
      }
      statussen.set(rapport_id, naar);
      return { ok: true, van, naar };
    },

    status(rapport_id) { return huidigeStand(rapport_id); },
  };
}
