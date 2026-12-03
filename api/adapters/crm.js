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

/**
 * Bouwt het verzoeklichaam dat de leadroute verwacht.
 *
 * De volgorde van de velden volgt de gedocumenteerde routevolgorde:
 * herkomst, testcontext, bodygrens, honeypot (`metadata.company`),
 * tijdsdrempel (`elapsed_ms`), snelheidslimiet, validatie, opslag, melding.
 */
export function naarVerzoek(lead, { lead_type = 'contact', pagina, elapsedMs = 4200 } = {}) {
  const v = lead.velden || {};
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
      /* De herkomstklasse per veld reist mee. Een verkoper die niet ziet of
         een getal gemeten of afgeleid is, gaat het verkeerd gebruiken. */
      herkomst: Object.fromEntries(
        Object.entries(v).map(([k, x]) => [k, x.herkomst])
      ),
    },
  };
}

/**
 * De succesbepaling. Dit is het hele contract.
 * @returns {{ok: boolean, leadId?: string, waarom?: string}}
 */
export function beoordeelAntwoord(httpOk, body) {
  if (!httpOk) return { ok: false, waarom: 'de leadroute gaf geen 2xx' };
  if (!body || typeof body !== 'object') return { ok: false, waarom: 'de leadroute gaf geen leesbaar antwoord' };
  if (body.ok !== true) return { ok: false, waarom: 'de leadroute antwoordde met ok !== true' };
  if (!body.leadId) return { ok: false, waarom: 'de leadroute gaf geen leadId; de lead is niet duurzaam opgeslagen' };
  return { ok: true, leadId: String(body.leadId) };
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
  const geregistreerd = [];
  const statussen = new Map(); // rapport_id -> status
  const versturen = verstuur || verstuurEcht;

  return {
    modus: gekozen,
    get geregistreerd() { return geregistreerd; },
    leeg() { geregistreerd.length = 0; statussen.clear(); },

    async registreer(lead, opties = {}) {
      const verzoek = naarVerzoek(lead, opties);
      const idem = `lead-${createHash('sha256').update(String(lead.rapport_id)).digest('hex').slice(0, 24)}`;

      if (gekozen !== 'live') {
        /* De testadapter voert DEZELFDE logica uit. Hij bouwt het verzoek, hij
           beoordeelt een antwoord, hij houdt de status bij — hij verstuurt
           alleen niets. Dat is het verschil tussen een testadapter en een mock
           die alleen `{ok:true}` teruggeeft. */
        const nagebootst = beoordeelAntwoord(true, { ok: true, leadId: `test-${geregistreerd.length + 1}` });
        geregistreerd.push({ lead, verzoek, idempotentie: idem, uitkomst: nagebootst, tijd: new Date().toISOString() });
        statussen.set(lead.rapport_id, LEADSTATUS[0]);
        return { ...nagebootst, adapter: 'test', id: nagebootst.leadId };
      }

      try {
        const uit = await versturen(verzoek, idem);
        geregistreerd.push({ lead, verzoek, idempotentie: idem, uitkomst: uit, tijd: new Date().toISOString() });
        if (uit.ok) statussen.set(lead.rapport_id, LEADSTATUS[0]);
        return { ...uit, adapter: 'live', id: uit.leadId };
      } catch (e) {
        return { ok: false, adapter: 'live', waarom: String(e?.message || e) };
      }
    },

    /** Een statusovergang. Een lead springt geen fasen over. */
    zetStatus(rapport_id, naar) {
      const van = statussen.get(rapport_id) || LEADSTATUS[0];
      if (!magOvergaan(van, naar)) {
        return { ok: false, waarom: `overgang van ${van} naar ${naar} is niet toegestaan` };
      }
      statussen.set(rapport_id, naar);
      return { ok: true, van, naar };
    },

    status(rapport_id) { return statussen.get(rapport_id) || null; },
  };
}
