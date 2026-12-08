#!/usr/bin/env node
/* ============================================================================
   DE OVERDRACHT VAN BUSINESSCASE NAAR OFFERTE
   ----------------------------------------------------------------------------
   §10 van de Final Completion-opdracht: "Ontwikkel een gestandaardiseerde
   overdracht van businesscase naar offerte. Voorkom dubbele gegevensinvoer.
   Behoud menselijke goedkeuring voor definitieve commerciële offertes.
   Verstuur geen echte offertes."

   ───────────── HET CONTRACT IS GEMETEN, NIET VERZONNEN ──────────────────────
   §10 vraagt eerst de BESTAANDE offertegenerator te onderzoeken. Die is
   toegankelijk: `~/projects/costa-select-dashboard` draagt de
   offerteconfigurator van Costa Select. Read-only gemeten op 3 december 2026,
   uit `supabase-offerte.sql` en `supabase-offerte-generaties.sql`:

     crm_deal_offerte_regels   per CRM-deal een reeks regels met
                               volgorde, soort ('catalogus' of 'handmatig'),
                               extern_product_id, product_code, omschrijving,
                               aantal, eenheid, prijs_excl, btw_tarief_id,
                               btw_percentage, korting_pct, grootboek_id
                               en een GEGENEREERDE regel_totaal

     offerte_generaties        per deal een genummerde generatie met de
                               momentopname van de regels, een regelhash,
                               de waarde, en de tijdstippen van aanmaken,
                               versturen, bekijken en accepteren

   TWEE DINGEN UIT DIE MEETING BEPALEN DIT CONTRACT:

   1. `soort` IS EEN HARDE KEUZE: 'catalogus' betekent dat er een
      controleerbare prijs achter zit, 'handmatig' dat er géén is. Het
      commentaar in dat schema zegt het letterlijk: "een vrije tekstregel is
      toegestaan, maar moet als zodanig herkenbaar zijn: dan weet je dat er
      geen catalogusprijs achter zit die iemand kan controleren."

      Een businesscase die op PROJECTPRIJZEN rust, levert dus regels van soort
      'handmatig' — want een projectprijs is per definitie geen catalogusprijs.
      Dat is geen beperking maar precies de juiste classificatie, en deze
      module dwingt hem af.

   2. `regel_totaal` IS GEGENEREERD in de database. Deze overdracht levert
      daarom NOOIT een totaal mee: twee plekken die hetzelfde totaal berekenen,
      lopen uiteen zonder dat iemand het ziet. Het totaal in de uitkomst
      hieronder is uitsluitend een CONTROLEgetal met die naam.

   ───────────── WAT DEZE MODULE NIET DOET ────────────────────────────────────
   Zij verstuurt niets, zij schrijft niets naar een database en zij maakt geen
   offerte. Zij LEVERT de regels in de vorm die de generator kent, met een
   hash waarmee twee overdrachten te vergelijken zijn, en zij weigert zodra er
   een menselijke goedkeuring ontbreekt.

   De echte database is vanuit deze repository niet bereikbaar — er is geen
   verbinding, geen sleutel en geen schema hier. Daarom staat er een
   TESTADAPTER naast (`adapter.mjs`) die precies dit contract aanneemt en de
   generatie in het geheugen bijhoudt, zodat de keten lokaal aantoonbaar werkt.
   ========================================================================== */
import { createHash } from 'node:crypto';
import { MARKERING_PROJECTPRIJS } from '../financieel/projectprijzen.mjs';

/** De twee soorten die het gemeten schema toestaat. Niet meer. */
export const REGELSOORT = Object.freeze({
  CATALOGUS: 'catalogus',
  HANDMATIG: 'handmatig',
});

/* De eenheden die bij de oplossingen horen. Een regel zonder eenheid is in een
   offerte een regel waarover je kunt twisten. */
const EENHEID = {
  zon: 'kWp',
  batterij: 'kWh',
  ems: 'locatie',
  laden: 'station',
  peakshaving: 'kW',
};

/* ============================================================================
   DE DEALAANDUIDING IS PRIMITIEF, EN DAT WAS EEN GEMETEN FOUT
   ----------------------------------------------------------------------------
   GEMETEN GEDRAG VAN DE VORIGE VERSIE. De controle hieronder luidde
   `!deal || String(deal).trim().length < 2`. Een OBJECT passeert die:
   `String({id: 42})` levert de letterlijke tekst `[object Object]`, vijftien
   tekens lang, en daarmee kwam de overdracht door met:

     deal: "[object Object]"

   Twee gevolgen, beide nagemeten op 3 december 2026 met twee verschillende
   deals ({id: 42} en {id: 99}):

     · de adapter houdt zijn generaties per deal bij in een kaart met de deal
       als sleutel. Beide deals vielen op ÉÉN sleutel samen: de adapter meldde
       één deal, en de tweede overdracht kreeg `nieuw: false` met generatie 1
       van de eerste terug — de offerte van de ene klant als de generatie van
       de andere;
     · het veld in de echte database is een bigint met een foreign key naar de
       deal. `[object Object]` is daar nooit een geldige waarde, dus de fout
       zou pas bij het wegschrijven blijken — buiten dit platform.

   DAAROM EEN EIGEN FUNCTIE EN GEEN REGEL IN DE CONTROLE. De route die een
   verzoek aanneemt moet DEZELFDE regel kennen, en twee plekken die hetzelfde
   zouden moeten afdwingen lopen uiteen. Deze functie is die ene plek.
   ========================================================================== */
export function dealaanduiding(deal) {
  if (deal === null || deal === undefined) {
    return { ok: false, waarom: 'een offerte hoort bij een CRM-deal; geef een dealaanduiding mee' };
  }
  if (typeof deal === 'object' || typeof deal === 'function') {
    /* GEEN `String(deal)`. Juist die conversie maakte van elk object dezelfde
       tekst. Wie een dealOBJECT heeft, leest er zelf de aanduiding uit en geeft
       die mee — dan staat er in de overdracht een waarde die naar één deal
       verwijst. */
    return {
      ok: false,
      waarom: 'de dealaanduiding is een object; het veld in de offerteomgeving is een enkele '
        + 'verwijzing naar één deal. Twee verschillende objecten leveren dezelfde tekst '
        + '"[object " + "Object]" op en vallen daardoor op één offerte samen. Geef de '
        + 'dealaanduiding zelf mee (bijvoorbeeld deal.id).',
    };
  }
  if (typeof deal === 'boolean') {
    return { ok: false, waarom: 'een ja/nee-waarde is geen dealaanduiding' };
  }
  if (typeof deal === 'number' && !Number.isFinite(deal)) {
    return { ok: false, waarom: `'${deal}' is geen bruikbare dealaanduiding` };
  }
  const tekst = String(deal).trim();
  if (tekst.length < 2) {
    return { ok: false, waarom: 'een offerte hoort bij een CRM-deal; geef een dealaanduiding mee' };
  }
  if (tekst.includes('[object ')) {
    /* EEN AL VERONGELUKTE CONVERSIE, verderop in de keten alsnog tegengehouden.
       Deze tekst kan nooit een deal aanwijzen. */
    return { ok: false, waarom: 'de dealaanduiding is een object dat al naar tekst is omgezet en wijst geen deal aan' };
  }
  return { ok: true, deal: tekst };
}

/**
 * Van een businesscase naar offerteregels.
 *
 * @param {object} businesscase  de uitkomst van scripts/rapport/businesscase.mjs
 * @param {object} opties
 * @param {string} opties.deal        de CRM-dealaanduiding
 * @param {string} opties.door        wie de overdracht doet — VERPLICHT
 * @param {object} opties.goedkeuring {technisch: {door}, financieel: {door}}
 * @param {object} [opties.catalogus] per oplossing `{product_code,
 *        extern_product_id}`; VERPLICHT zodra de prijs uit het vastgestelde
 *        register komt, want dan is de regel een catalogusregel
 */
export function naarOfferteregels(businesscase, {
  deal, door, goedkeuring = null, catalogus = null,
} = {}) {
  if (!businesscase?.ok) {
    return { ok: false, waarom: 'er is geen bruikbare businesscase om over te dragen' };
  }
  const dealnaam = dealaanduiding(deal);
  if (!dealnaam.ok) return { ok: false, waarom: dealnaam.waarom };
  if (!door || String(door).trim().length < 2) {
    return { ok: false, waarom: 'een overdracht hoort een naam te dragen: wie doet hem? `door` is verplicht' };
  }

  /* MENSELIJKE GOEDKEURING BLIJFT — §10 is daarover expliciet. Twee reviews,
     elk met een naam, en zonder beide gebeurt er niets. */
  const t = goedkeuring?.technisch?.door;
  const f = goedkeuring?.financieel?.door;
  if (!t || !f) {
    return {
      ok: false,
      waarom: 'een offerte vraagt een technische EN een financiële goedkeuring, elk met de naam van '
        + `wie hem gaf. Nu: technisch ${t ? `'${t}'` : 'ONTBREEKT'}, financieel ${f ? `'${f}'` : 'ONTBREEKT'}`,
    };
  }

  const fin = businesscase.financieel;
  if (!fin?.toonbaar) {
    return {
      ok: false,
      waarom: `er staat geen bedrag in deze businesscase: ${fin?.waarom || 'onbekend'}. `
        + 'Een offerteregel zonder prijs is geen offerteregel.',
    };
  }

  /* DE HERKOMST VAN DE PRIJS BEPAALT DE SOORT. Een projectprijs is geen
     catalogusprijs: het schema eist dat dat herkenbaar is. */
  const opProjectprijs = String(fin.prijsversie || '').startsWith('projectprijs-');
  const soort = opProjectprijs ? REGELSOORT.HANDMATIG : REGELSOORT.CATALOGUS;

  /* ==========================================================================
     SOORT 'CATALOGUS' ZONDER PRODUCTVERWIJZING SPREEKT ZICHZELF TEGEN
     --------------------------------------------------------------------------
     GEMETEN: `extern_product_id` en `product_code` stonden bij ELKE regel hard
     op null. Zolang het prijsregister van Vibe Energy niets vastgesteld heeft,
     rust elke businesscase op projectprijzen en is elke regel dus 'handmatig' —
     en dan valt het niet op. De fout slaat toe op het moment dat de directie
     het register vaststelt: dan wordt `soort` 'catalogus' terwijl er geen
     enkele productverwijzing in de regel staat.

     Het gemeten schema zegt daarover: 'catalogus' betekent dat er een
     CONTROLEERBARE prijs achter zit. Een catalogusregel zonder product_code is
     niet controleerbaar — hij leest als een catalogusprijs en is er geen. Dat
     is precies de verwisseling die het schemacommentaar wil voorkomen.

     DAAROM EEN GRENDEL EN GEEN STILLE TERUGVAL NAAR 'handmatig'. Zou deze laag
     de soort stil omzetten, dan verdwijnt een vastgestelde catalogusprijs
     ongemerkt in de categorie 'geen prijs om te controleren'. De aanroeper die
     op een vastgesteld register rekent, levert daarom de catalogusverwijzing
     mee: `catalogus: {zonnestroom: {product_code, extern_product_id}}`.
     ======================================================================== */
  const catalogusverwijzing = (naam) => {
    const c = catalogus?.[naam] || null;
    const code = c?.product_code ?? null;
    const extern = c?.extern_product_id ?? null;
    return { product_code: code, extern_product_id: extern, bruikbaar: Boolean(code || extern) };
  };

  const regels = [];
  const zonderProduct = [];
  let volgorde = 0;
  const voeg = (omschrijving, aantal, eenheid, prijsExcl, grond, naam) => {
    const verwijzing = catalogusverwijzing(naam);
    if (soort === REGELSOORT.CATALOGUS && !verwijzing.bruikbaar) {
      zonderProduct.push({
        oplossing: naam,
        waarom: `deze regel krijgt soort '${REGELSOORT.CATALOGUS}' omdat de prijs uit het `
          + `vastgestelde register ${fin.prijsversie} komt, maar er is geen product_code en geen `
          + 'extern_product_id. Een catalogusregel zonder productverwijzing is niet controleerbaar.',
        ontbreekt: [`een product_code of extern_product_id voor '${naam}' uit de productcatalogus`],
      });
      return;
    }
    regels.push({
      volgorde: volgorde += 10,
      soort,
      extern_product_id: verwijzing.extern_product_id,
      product_code: verwijzing.product_code,
      omschrijving,
      aantal: Number(Number(aantal).toFixed(4)),
      eenheid,
      prijs_excl: Number(Number(prijsExcl).toFixed(2)),
      btw_tarief_id: null,
      btw_percentage: null,
      korting_pct: 0,
      grootboek_id: null,
      /* GEEN regel_totaal: dat veld is in de database GEGENEREERD. Twee
         plekken die hetzelfde totaal berekenen, lopen uiteen. */
      _grond: grond,
    });
  };

  /* De dimensies die werkelijk zijn vastgesteld, elk met zijn grond. Een
     dimensie die niet kon worden bepaald, komt NIET als nul mee. */
  const d = businesscase.dimensies || {};
  const inv = fin.investeringsindicatie;

  /* GEEN REGEL ZONDER PRIJS. Een offerteregel van € 0 is erger dan een
     ontbrekende regel: zij leest als "gratis" terwijl zij betekent "wij weten
     het niet". Kan de prijs per eenheid niet uit de investeringsindicatie
     worden gehaald, dan komt de oplossing in `niet_opgenomen` met de reden. */
  const zonderPrijs = [];
  const voegAls = (patroon, omschrijving, aantal, eenheid, grond, naam) => {
    const per = prijsPerEenheidUit(inv, patroon, aantal);
    if (per === null || !(per > 0)) {
      zonderPrijs.push({
        oplossing: naam,
        waarom: `de investeringsindicatie draagt geen stap voor ${naam}, dus er is geen prijs per `
          + `${eenheid} vast te stellen. Een regel van € 0 zou als 'gratis' lezen.`,
        ontbreekt: ['een prijspost voor deze oplossing in het prijsregister of als projectprijs'],
      });
      return;
    }
    voeg(omschrijving, aantal, eenheid, per, grond, naam);
  };

  if (d.pv?.ok && d.pv.kwp_nieuw > 0) {
    /* DIT GETAL IS GEEN EIGEN BEREKENING, en dat was het verwijt van bevinding
       15 niet: deze functie interpoleerde al `d.pv.kwp_nieuw` ongewijzigd. De
       fout zat een laag eerder, in `businesscase.mjs`, die het getal uit de
       gedrukte tekst van blad 4 herrekende — en daardoor Kerkstraat 1 Cuijk op
       13,9 kWp prijsde waar het rapport 7,5 kWp afdrukte.

       WAT HIER WEL IS BIJGEKOMEN: de rekenversie reist mee in de grond van de
       regel en in `herkomst`. Zonder die versie is van een uitgegeven offerte
       niet na te gaan onder welke berekening haar vermogen tot stand kwam, en
       dat is precies wat §8 eist van elk afgeleid resultaat. */
    voegAls(/zonnestroom|zonne|pv/i,
      `Zonnestroominstallatie, ${d.pv.kwp_nieuw} kWp opgesteld vermogen`,
      d.pv.kwp_nieuw, EENHEID.zon, d.pv.grond, 'zonnestroom');
  }
  if (d.batterij?.ok && d.batterij.kwh > 0) {
    voegAls(/batterij/i,
      `Batterijopslag, ${d.batterij.kwh} kWh${d.batterij.kw ? ` / ${d.batterij.kw} kW` : ''}`,
      d.batterij.kwh, EENHEID.batterij, d.batterij.grond, 'batterijopslag');
  }
  if (businesscase.invoer?.ems === true) {
    voegAls(/energiemanagement|ems/i,
      'Energiemanagementsysteem, per locatie',
      1, EENHEID.ems, ['uit de investeringsindicatie'], 'energiemanagement');
  }
  /* LAADINFRASTRUCTUUR, en zij kon tot nu toe NOOIT in een offerte komen.
     GEMETEN, 3 december 2026: bij een dossier met laadinfrastructuur leverde
     deze overdracht drie regels — zon, batterij, EMS — zonder laadregel EN
     zonder vermelding in `niet_opgenomen`. `EENHEID.laden` werd nergens
     gebruikt. Stille weglating is hier het ergste van de twee: een offerte
     zonder laadregel leest als 'laden hoort niet bij dit project', terwijl de
     klant het gegeven juist had aangeleverd.

     De hoeveelheid is het AANTAL STATIONS uit de dimensionering en niet het
     aantal laadpunten: een duopaal is één station met twee punten, en het
     prijsregister houdt die soorten daarom apart. De dimensionering levert dat
     getal; deze laag rekent het niet zelf uit. */
  if (d.laden?.ok && d.laden.stations > 0) {
    voegAls(/laadstation|laadstations|DC-laden/i,
      `Laadinfrastructuur, ${d.laden.stations} station(s)`,
      d.laden.stations, EENHEID.laden, d.laden.grond, 'laadinfrastructuur');
  }

  if (!regels.length) {
    return {
      ok: false,
      waarom: zonderProduct.length
        ? 'elke regel zou een CATALOGUSregel zijn — de prijs komt uit het vastgestelde register — '
          + 'maar er is geen productverwijzing meegegeven. Een catalogusprijs zonder product_code is '
          + 'niet te controleren, en dat is precies wat de soort moet aangeven.'
        : 'er is geen enkele oplossing gedimensioneerd met een prijs erbij, dus er zijn geen '
          + 'offerteregels. Wat er nog nodig is, staat in de businesscase onder `nog_nodig`.',
      zonder_productverwijzing: zonderProduct,
      nog_nodig: businesscase.nog_nodig || [],
    };
  }

  /* DE HASH IS DE IDENTITEIT VAN DEZE OVERDRACHT, en hij komt overeen met
     `offerte_regelhash` in het gemeten schema: twee overdrachten met dezelfde
     regels geven dezelfde hash, en één gewijzigd bedrag geeft een andere. */
  const kaal = regels.map(({ _grond, ...r }) => r);
  const regelhash = createHash('sha256').update(JSON.stringify(kaal)).digest('hex').slice(0, 16);

  return {
    ok: true,
    deal: dealnaam.deal,
    regels: kaal,
    /* Een CONTROLEgetal met die naam, uitdrukkelijk niet het totaal van de
       offerte: dat rekent de database uit haar eigen gegenereerde kolom. */
    controletotaal_excl: Number(kaal.reduce(
      (n, r) => n + r.aantal * r.prijs_excl * (1 - r.korting_pct / 100), 0,
    ).toFixed(2)),
    regelhash,
    herkomst: {
      prijsversie: fin.prijsversie,
      op_projectprijs: opProjectprijs,
      soort,
      markering: opProjectprijs ? MARKERING_PROJECTPRIJS : null,
      businesscase_niveau: businesscase.niveau,
      /* DE REKENVERSIE VAN HET ZONVERMOGEN. Zij komt uit de dimensionering en
         wordt hier niet opnieuw bepaald; is zij er niet, dan staat er null en
         niet een aangenomen versie. */
      berekeningsversie_zon: d.pv?.berekeningsversie || null,
    },
    goedkeuring: {
      technisch: { door: t, op: goedkeuring.technisch.op || null },
      financieel: { door: f, op: goedkeuring.financieel.op || null },
      overdracht_door: door,
    },
    /* WAT ER NIET IN DE OFFERTE KOMT, en waarom. Deze lijst voorkomt dat
       iemand de ontbrekende posten als nul inboekt. */
    niet_opgenomen: [
      ...nietOpgenomen(businesscase), ...zonderPrijs, ...zonderProduct,
      /* DE WERKZAAMHEDEN. Zij komen er pas bij zodra er werkelijk een
         installatieregel staat: zonder installatie is er niets te monteren. */
      ...WERKZAAMHEDEN.map((w) => ({
        oplossing: w.naam,
        soort: 'werkzaamheden',
        waarom: `§10 noemt werkzaamheden als onderdeel van een offerte, en er is geen vastgestelde `
          + `prijs voor ${w.naam}. Daarom staat er geen regel en ook geen nul: een offerte zonder `
          + `${w.naam} leest anders als "inbegrepen".`,
        ontbreekt: [w.nodig],
      })),
    ],
    gronden: regels.map((r) => ({ omschrijving: r.omschrijving, grond: r._grond })),
  };
}

/**
 * De prijs per eenheid uit de STAPPEN van de investeringsindicatie.
 *
 * GEMETEN VORM, en mijn eerste versie raadde hem fout. De rekenkern levert per
 * oplossing één stap:
 *
 *   {wat: 'Zonnestroom, 100,8 kWp bij € 620 per kWp', waarde: 62496,
 *    eenheid: 'euro', getal: '€ 62.496', bron: '…'}
 *
 * Er is dus GEEN veld `per_eenheid` en geen veld `hoeveelheid` — die zocht de
 * eerste versie, vond niets, en viel terug op nul. Gevolg: drie offerteregels
 * van € 0, en dat is precies het soort verzonnen getal dat deze laag nergens
 * maakt.
 *
 * De prijs per eenheid is de WAARDE VAN DIE STAP gedeeld door de hoeveelheid
 * van DIE oplossing: 62.496 ÷ 100,8 = 620,00 exact. Niet het TOTAAL van de
 * investering gedeeld door het aantal — dat zou een gemiddelde over alle
 * oplossingen zijn, en dan staat er in de offerte een prijs per kWp waarin de
 * batterij is meegerekend.
 *
 * Het bedrag uit de prozatekst halen zou ook kunnen, maar dat is proza parsen
 * voor een getal dat er machineleesbaar naast staat.
 */
export function prijsPerEenheidUit(investering, patroon, aantal) {
  for (const s of investering?.stappen || []) {
    const tekst = `${s.wat || ''}`;
    if (!patroon.test(tekst)) continue;
    if (typeof s.waarde !== 'number' || !(Number(aantal) > 0)) return null;
    return Number((s.waarde / Number(aantal)).toFixed(2));
  }
  return null;
}

/* ============================================================================
   DE WERKZAAMHEDEN — §10 NOEMT ZE, EN ZE STONDEN NERGENS
   ----------------------------------------------------------------------------
   GEMETEN: de overdracht maakte uitsluitend regels voor zonnestroom,
   batterijopslag en EMS. Er was geen regel voor montage, installatie,
   aansluitwerk of meerwerk, terwijl §10 'werkzaamheden' uitdrukkelijk als
   hergebruikonderdeel van de bestaande offertegenerator noemt.

   WAAROM HIER GEEN REGEL MET EEN BEDRAG KOMT. Een montagetarief staat niet in
   het prijsregister: de enige post die erop lijkt is `montage_uurtarief_intern`
   en die is INTERN — `prijsVoor()` weigert hem in een publieke berekening, en
   `projectregister()` weigert een projectprijs op een interne post met zoveel
   woorden. Een regel met een verzonnen montagebedrag is precies wat deze laag
   nergens doet.

   WAT ER WEL GEBEURT: de vier werkzaamheden komen in `niet_opgenomen` met de
   post die ervoor nodig is, zodra er ten minste één installatieregel is. Dan
   leest een offerte niet meer als 'montage is inbegrepen' terwijl niemand dat
   heeft vastgesteld — en dat is het verschil tussen een weglating en een
   stille belofte.
   ========================================================================== */
export const WERKZAAMHEDEN = Object.freeze([
  Object.freeze({
    naam: 'montage',
    nodig: 'een vastgesteld montagetarief per kWp of per uur als PUBLIEKE prijspost; '
      + '`montage_uurtarief_intern` is een interne post en komt nooit in een klantdocument',
  }),
  Object.freeze({
    naam: 'elektrotechnische installatie',
    nodig: 'een vastgestelde prijspost voor het installatiewerk (omvormers, bekabeling, beveiliging)',
  }),
  Object.freeze({
    naam: 'aansluitwerk',
    nodig: 'een vastgestelde prijspost voor het aansluitwerk, en de aansluitkosten van de '
      + 'netbeheerder voor deze locatie',
  }),
  Object.freeze({
    naam: 'meerwerk',
    nodig: 'een afspraak over meerwerk; dit is per definitie niet vooraf te prijzen en hoort als '
      + 'voorwaarde in de offerte te staan',
  }),
]);

/**
 * De oplossingen die GEEN offerteregel worden, elk met de reden.
 *
 * NIET VAN TOEPASSING IS GEEN WEGLATING. Een dimensie die zelf meldt dat zij
 * met de aangeleverde gegevens niet aan de orde is — geen wagenpark, dus geen
 * laadplein — hoort niet in deze lijst. Zou zij er wel in staan, dan leest
 * elke offerte een rij weglatingen die niemand heeft gevraagd, en dan valt de
 * ECHTE weglating daartussen niet meer op. Het verschil tussen 'ontbreekt' en
 * 'niet van toepassing' is precies waar deze lijst over gaat.
 */
export function nietOpgenomen(businesscase) {
  const uit = [];
  const d = businesscase.dimensies || {};
  for (const [naam, dim] of Object.entries(d)) {
    if (naam === 'eigengebruik' || naam === 'piek') continue;
    if (dim?.ok) continue;
    if (dim?.niet_van_toepassing) continue;
    uit.push({
      oplossing: naam,
      ...(dim?.onderwerp ? { onderwerp: dim.onderwerp } : {}),
      waarom: dim?.waarom || 'niet gedimensioneerd',
      ontbreekt: dim?.ontbreekt || [],
    });
  }
  const v = businesscase.vermogensbesparing;
  if (v?.toonbaar && v.bedrag === null) {
    uit.push({
      oplossing: 'vermogensbesparing',
      eenheid: EENHEID.peakshaving,
      waarom: v.waarom_geen_bedrag,
      ontbreekt: [v.benodigde_post],
    });
  }
  /* FINANCIERING. §10 noemt de offertevoorwaarden als hergebruikonderdeel en
     §8 noemt financiering als onderwerp; zolang er geen voorwaarden zijn
     vastgesteld, hoort dat in de offerte te staan in plaats van te ontbreken. */
  const g = businesscase.financiering;
  if (g && g.toonbaar === false) {
    uit.push({
      oplossing: 'financiering',
      waarom: g.waarom,
      ontbreekt: g.ontbreekt || (g.benodigde_post ? [g.benodigde_post] : []),
    });
  }
  return uit;
}
