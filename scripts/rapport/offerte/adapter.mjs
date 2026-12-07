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

/* ============================================================================
   DE GELDIGHEIDSDUUR EN DE VOORWAARDEN — EEN VELD IS GEEN BESLUIT
   ----------------------------------------------------------------------------
   GEMETEN: `offerte_geldig_tot`, `offerte_nummer`, een betalingstermijn en
   leveringsvoorwaarden bleven leeg of bestonden hier niet, terwijl §10 de
   offertevoorwaarden als hergebruikonderdeel noemt.

   WAT HIER WEL KAN EN WAT NIET. De TEKST van de voorwaarden en de LENGTE van
   de geldigheidsduur zijn commerciële besluiten: dertig dagen is geen
   technische constante. Deze adapter kent daarom geen standaardduur — zonder
   opgaaf blijft `offerte_geldig_tot` null, met de reden ernaast in plaats van
   stil. MET opgaaf rekent hij de datum uit, en die reist mee in de generatie.

   `offerte_nummer` BLIJFT ALTIJD NULL, en dat is geen gat: in het gemeten
   schema wordt dat nummer door de boekhoudkoppeling toegekend, naast
   `boekhoud_provider` en `boekhoud_offerte_id`. Een nummer verzinnen zou een
   administratie nabootsen die deze repository niet heeft.
   ========================================================================== */
export function maakOfferteadapter({
  nu = () => new Date().toISOString(),
  geldigheidsduur_dagen = null,
  voorwaarden = null,
} = {}) {
  /** deal → lijst generaties */
  const perDeal = new Map();

  const duur = Number(geldigheidsduur_dagen);
  const duurOk = Number.isInteger(duur) && duur > 0 && duur <= 365;

  /** De uiterste geldigheidsdatum, of null met de reden. */
  const geldigTot = (aangemaaktOp) => {
    if (!duurOk) return null;
    const d = new Date(aangemaaktOp);
    if (Number.isNaN(d.getTime())) return null;
    d.setUTCDate(d.getUTCDate() + duur);
    return d.toISOString();
  };

  /* De voorwaarden zoals zij in de generatie komen: wat is opgegeven, en wat
     er ontbreekt. Een offerte zonder betalingstermijn is geen fout van deze
     adapter, maar zij hoort zichtbaar te zijn. */
  const voorwaardenblok = () => {
    const betalingstermijn = voorwaarden?.betalingstermijn ?? null;
    const levering = voorwaarden?.leveringsvoorwaarden ?? null;
    const mist = [
      duurOk ? null : 'een geldigheidsduur in dagen (`geldigheidsduur_dagen`)',
      betalingstermijn ? null : 'een betalingstermijn',
      levering ? null : 'de leveringsvoorwaarden',
    ].filter(Boolean);
    return {
      betalingstermijn,
      leveringsvoorwaarden: levering,
      geldigheidsduur_dagen: duurOk ? duur : null,
      ontbreekt: mist,
      waarom_onvolledig: mist.length
        ? 'deze velden zijn een commercieel besluit en worden hier niet aangenomen; geef ze mee aan '
          + 'maakOfferteadapter({geldigheidsduur_dagen, voorwaarden})'
        : null,
    };
  };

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

      const aangemaaktOp = nu();
      const generatie = {
        crm_deal_id: deal,
        generatie: bestaand.length + 1,
        boekhoud_provider: null,
        boekhoud_offerte_id: null,
        offerte_referentie: `${deal}-${bestaand.length + 1}`,
        /* Door de boekhoudkoppeling toegekend; deze repository heeft die niet,
           en een nummer verzinnen zou een administratie nabootsen. */
        offerte_nummer: null,
        offerte_status: 'CONCEPT',
        offerte_aangemaakt_op: aangemaaktOp,
        /* NOOIT GEVULD. Deze adapter verstuurt niet, en dat is zichtbaar in
           plaats van stil. */
        offerte_verstuurd_op: null,
        offerte_bekeken_op: null,
        offerte_geaccepteerd_op: null,
        offerte_geldig_tot: geldigTot(aangemaaktOp),
        voorwaarden: voorwaardenblok(),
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

    /* ======================================================================
       DE GENERATIEHISTORIE HERSTELLEN — ZONDER DIT IS HET NUMMER EEN LEUGEN
       ----------------------------------------------------------------------
       WAAROM DIT ERBIJ MOEST. Deze adapter houdt zijn generaties in het
       GEHEUGEN; de echte tabel houdt ze op schijf, met `unique (entiteit,
       deal, generatie)`. Een route die bij elk verzoek een nieuwe adapter
       maakt, begint dus elke keer op generatie 1 — en dan betekent het nummer
       in een antwoord niets.

       De route bewaart de historie in het dossier en geeft hem hier terug.
       Zo blijft het NUMMEREN op één plek: deze adapter. Twee plekken die een
       generatienummer bepalen, lopen uiteen zodra er één wordt gewijzigd.

       WAT ER WORDT HERSTELD, is uitsluitend de IDENTITEIT van elke generatie —
       haar nummer en haar regelhash. Niet de regels: die staan met opzet niet
       in het dossier (dat zou de bedragen van een klant in de opslag leggen,
       en de regels zijn uit de businesscase opnieuw te bouwen). Een herstelde
       generatie is dus genoeg om te weten DAT zij er was en WAT er in stond,
       en niet om haar opnieuw uit te leveren.
       ==================================================================== */
    herstel(deal, generaties = []) {
      if (!deal || !Array.isArray(generaties) || !generaties.length) {
        return { ok: true, herstelde: 0 };
      }
      const schoon = [];
      for (const g of generaties) {
        const nummer = Number(g?.generatie);
        const hash = g?.offerte_regelhash ?? g?.regelhash ?? null;
        if (!Number.isInteger(nummer) || nummer < 1 || !hash) {
          return {
            ok: false,
            waarom: 'een herstelde generatie hoort een nummer en een regelhash te dragen; zonder '
              + 'die twee is niet vast te stellen of een nieuwe overdracht iets verandert',
          };
        }
        schoon.push({ ...g, generatie: nummer, offerte_regelhash: hash, hersteld: true });
      }
      schoon.sort((a, b) => a.generatie - b.generatie);
      /* HET NUMMER VAN DE VOLGENDE GENERATIE IS DE LENGTE PLUS ÉÉN, en dat is
         alleen waar als de nummers aansluiten. Een gat in de reeks (1, 3) zou
         anders generatie 3 opnieuw uitgeven. */
      for (const [i, g] of schoon.entries()) {
        if (g.generatie !== i + 1) {
          return {
            ok: false,
            waarom: `de herstelde generaties sluiten niet aan: op plek ${i + 1} staat generatie `
              + `${g.generatie}. Dan zou een nieuwe overdracht een bestaand nummer opnieuw uitgeven.`,
          };
        }
      }
      perDeal.set(deal, schoon);
      return { ok: true, herstelde: schoon.length };
    },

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
