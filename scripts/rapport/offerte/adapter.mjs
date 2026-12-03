/* ============================================================================
   DE OFFERTE-TESTADAPTER — HET CONTRACT AANNEMEN ZONDER IETS TE VERSTUREN
   ----------------------------------------------------------------------------
   §10: "Wanneer de daadwerkelijke offerteomgeving niet toegankelijk is,
   ontwikkel dan het volledige overdrachtscontract, een werkende testadapter en
   een reproduceerbare integratietest."

   WAT ER GEMETEN IS, EN WAAROM DIT EEN ADAPTER IS EN GEEN KOPPELING. De echte
   offerteconfigurator staat in `~/projects/costa-select-dashboard` en bewaart
   zijn regels in Supabase (`crm_deal_offerte_regels`, `offerte_generaties`).
   Vanuit DEZE repository is die database niet bereikbaar: er is geen
   verbindings-URL, geen sleutel en geen schema. Een koppeling bouwen die
   nergens verbinding mee maakt, is geen koppeling.

   DEZE ADAPTER DOET WAT DE DATABASE DOET, in het geheugen, en met dezelfde
   regels:

     · een GENERATIE per deal, genummerd vanaf 1 — zoals
       `offerte_generaties.generatie` met zijn `unique (entiteit, deal,
       generatie)`;
     · de REGELHASH bepaalt of er een nieuwe generatie komt. Dezelfde regels
       opnieuw aanbieden levert GEEN nieuwe generatie op, want dan is er niets
       veranderd;
     · `regel_totaal` wordt HIER berekend, net als de gegenereerde kolom in de
       database, en het controletotaal van de overdracht wordt ertegen
       gelegd. Lopen die twee uiteen, dan weigert de adapter.

   WAT ZIJ NOOIT DOET: versturen. Er is geen `verstuur()`, geen mailadres en
   geen externe aanroep, en die komen er ook niet. `offerte_verstuurd_op`
   blijft daarom altijd null — en dat is zichtbaar in de uitkomst in plaats van
   stil.
   ========================================================================== */
import { createHash } from 'node:crypto';

export function maakOfferteadapter({ nu = () => new Date().toISOString() } = {}) {
  /** deal → lijst generaties */
  const perDeal = new Map();

  /** Het totaal zoals de GEGENEREERDE kolom het zou berekenen. */
  const regelTotaal = (r) => Number(
    (Number(r.aantal) * Number(r.prijs_excl) * (1 - Number(r.korting_pct || 0) / 100)).toFixed(2),
  );

  return {
    modus: 'test',

    /** Neem een overdracht aan. Weigert bij een onvolledig contract. */
    neemAan(overdracht) {
      if (!overdracht?.ok) {
        return { ok: false, waarom: `de overdracht is niet bruikbaar: ${overdracht?.waarom || 'onbekend'}` };
      }
      const { deal, regels, regelhash } = overdracht;
      if (!deal || !Array.isArray(regels) || !regels.length) {
        return { ok: false, waarom: 'een overdracht zonder deal of zonder regels is geen offerte' };
      }
      if (!overdracht.goedkeuring?.technisch?.door || !overdracht.goedkeuring?.financieel?.door) {
        return { ok: false, waarom: 'deze adapter neemt geen overdracht aan zonder beide goedkeuringen' };
      }

      /* HET CONTRACT, VELD VOOR VELD. Een adapter die een onbekend veld
         doorlaat, verbergt een wijziging in het schema tot het moment dat de
         echte database hem weigert. */
      const VERPLICHT = ['volgorde', 'soort', 'omschrijving', 'aantal', 'eenheid', 'prijs_excl', 'korting_pct'];
      const TOEGESTAAN = new Set([...VERPLICHT,
        'extern_product_id', 'product_code', 'btw_tarief_id', 'btw_percentage', 'grootboek_id']);
      for (const [i, r] of regels.entries()) {
        for (const v of VERPLICHT) {
          if (r[v] === undefined || r[v] === null) {
            return { ok: false, waarom: `regel ${i + 1} mist het verplichte veld '${v}'` };
          }
        }
        for (const v of Object.keys(r)) {
          if (!TOEGESTAAN.has(v)) {
            return { ok: false, waarom: `regel ${i + 1} draagt het onbekende veld '${v}'; het gemeten schema kent dat niet` };
          }
        }
        if (!['catalogus', 'handmatig'].includes(r.soort)) {
          return { ok: false, waarom: `regel ${i + 1}: soort '${r.soort}' bestaat niet; het schema staat catalogus of handmatig toe` };
        }
        if (!(Number(r.aantal) > 0)) {
          return { ok: false, waarom: `regel ${i + 1}: aantal moet groter dan nul zijn, zoals de check in het schema eist` };
        }
        if (Number(r.korting_pct) < 0 || Number(r.korting_pct) > 100) {
          return { ok: false, waarom: `regel ${i + 1}: korting_pct valt buiten 0–100` };
        }
      }

      /* HET CONTROLETOTAAL TEGEN DE EIGEN BEREKENING. Lopen zij uiteen, dan
         rekent de overdracht anders dan de database, en dat is precies het
         soort verschil dat pas bij een klant opvalt. */
      const eigen = Number(regels.reduce((n, r) => n + regelTotaal(r), 0).toFixed(2));
      if (typeof overdracht.controletotaal_excl === 'number'
          && Math.abs(eigen - overdracht.controletotaal_excl) > 0.01) {
        return {
          ok: false,
          waarom: `het controletotaal van de overdracht (${overdracht.controletotaal_excl}) wijkt af van `
            + `wat de regels opleveren (${eigen}). Dan rekent de overdracht anders dan de offerte.`,
        };
      }

      const bestaand = perDeal.get(deal) || [];
      const laatste = bestaand[bestaand.length - 1] || null;
      if (laatste && laatste.offerte_regelhash === regelhash) {
        /* DEZELFDE REGELS LEVEREN GEEN NIEUWE GENERATIE OP. Anders groeit het
           generatienummer bij elke klik en betekent het niets meer. */
        return {
          ok: true, nieuw: false, generatie: laatste.generatie,
          waarom: 'de regels zijn ongewijzigd; dit is dezelfde generatie',
          offerte: laatste,
        };
      }

      const generatie = {
        crm_deal_id: deal,
        generatie: bestaand.length + 1,
        boekhoud_provider: null,
        boekhoud_offerte_id: null,
        offerte_referentie: `${deal}-${bestaand.length + 1}`,
        offerte_nummer: null,
        offerte_status: 'CONCEPT',
        offerte_aangemaakt_op: nu(),
        /* NOOIT GEVULD. Deze adapter verstuurt niet, en dat is zichtbaar in
           plaats van stil. */
        offerte_verstuurd_op: null,
        offerte_bekeken_op: null,
        offerte_geaccepteerd_op: null,
        offerte_geldig_tot: null,
        offerte_regelhash: regelhash,
        waarde: eigen,
        regels: regels.map((r) => ({ ...r, regel_totaal: regelTotaal(r) })),
        reden: null,
        herkomst: overdracht.herkomst,
        goedkeuring: overdracht.goedkeuring,
      };
      perDeal.set(deal, [...bestaand, generatie]);
      return { ok: true, nieuw: true, generatie: generatie.generatie, offerte: generatie };
    },

    /** Alle generaties van een deal, oudste eerst. */
    generaties(deal) { return [...(perDeal.get(deal) || [])]; },

    /** Wat er is aangenomen, voor een toets of een dashboard. */
    toestand() {
      return {
        modus: 'test',
        deals: perDeal.size,
        generaties: [...perDeal.values()].reduce((n, g) => n + g.length, 0),
        verstuurd: 0,
        waarom_nul_verstuurd: 'deze adapter heeft geen verstuurfunctie; er gaat niets naar buiten',
      };
    },

    /** Leegmaken tussen twee toetsen. */
    leeg() { perDeal.clear(); },
  };
}

/** De hash zoals het contract hem berekent, voor een onafhankelijke controle. */
export function regelhashVan(regels) {
  return createHash('sha256').update(JSON.stringify(regels)).digest('hex').slice(0, 16);
}
