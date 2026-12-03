/* ============================================================================
   DIGITALE PR — DE CONCRETE MATERIALEN (§28)
   ----------------------------------------------------------------------------
   Eén materiaal per informatieproduct, gebouwd UIT dat product en niet ernaast.
   Dat is de hele opzet: een persbericht dat zijn eigen getallen opschrijft, is
   een vijfde bron naast de vier die er al zijn, en die vijfde erft geen enkele
   verbetering — de val die in deze repository al drie keer is voorgekomen.

   DRIE DINGEN DIE EEN MATERIAAL ALTIJD DRAAGT, en waarop poort P1 tot P7
   toetsen:

     1. ELK GETAL MET ZIJN BRON EN MEETDATUM. De cijfers komen letterlijk uit
        `product.kerncijfers`; `cijfertekst()` en `bronregel()` uit
        producten/getal.mjs maken de tekst, dezelfde twee functies die de
        productpagina gebruikt.
     2. WAT HET NIET ZEGT. Uit `product.gaten`. Een persbericht zonder die
        helft is precies het soort stuk dat verkeerd wordt overgenomen.
     3. DE CREDITREGELS VAN DE BRON, letterlijk. Dat is een licentievoorwaarde
        en geen beleefdheid.

   DE RECHTENMETING BESLIST OF EEN MATERIAAL PUBLICEERBAAR MAG HETEN.
   `product.uitgifte.publicatie_mogelijk` komt uit de licentiepoort en niet uit
   een keuze hier. Gemeten op 4 december 2026: van de vier producten mag er één
   openbaar (de gemeentelijke energieprofielen); de andere drie dragen een bron
   met `publiek: false`. Hun materiaal bestaat wél — intern bruikbaar is niet
   hetzelfde als nutteloos — maar heet INTERN_ALLEEN en zegt waarom.

   ER WORDT NIETS VERZONDEN. Dit bestand kent geen adres, geen e-mailvorm, geen
   netwerkmodule en geen verzendfunctie. Dat is niet op te lossen met een vlag:
   er is er geen.
   ========================================================================== */
import { cijfertekst, bronregel, heeftWaarde } from '../producten/getal.mjs';

/** De twee standen die een materiaal kan hebben. */
export const MATERIAALSTAND = Object.freeze({
  PUBLICEERBAAR: 'PUBLICEERBAAR',
  INTERN_ALLEEN: 'INTERN_ALLEEN',
});

/** Hoeveel citeerbare feiten er in een materiaal gaan. */
export const CITEERBARE_FEITEN = 3;

/**
 * De kernbewering: het eerste kerncijfer MET een waarde, met bron en meetdatum.
 *
 * NIET HET EERSTE KERNCIJFER. Een product kan beginnen met een veld dat op
 * null staat — de netcongestiemonitor doet dat bij alle zes. Een kernbewering
 * zonder waarde is geen bewering, en `null` als kop zetten is precies de
 * afwezige waarde die als waarde gaat lezen.
 */
export function kernbewering(product) {
  const met = (product.kerncijfers || []).find(heeftWaarde);
  if (!met) {
    return {
      cijfer: null,
      tekst: null,
      waarom:
        `${product.titel} draagt geen enkel kerncijfer met een waarde. Dat is hier de uitkomst van `
        + 'een rechten- of bronmeting en niet van een lege rekenstap; zie het materiaal zelf.',
    };
  }
  return {
    cijfer: met,
    tekst: `${met.titel}: ${cijfertekst(met)}`,
    bronregel: bronregel(met),
    waarom: null,
  };
}

/** De citeerbare feiten: de kerncijfers met een waarde, met hun bronregel. */
export function citeerbareFeiten(product, maximum = CITEERBARE_FEITEN) {
  return (product.kerncijfers || [])
    .filter(heeftWaarde)
    .slice(0, maximum)
    .map((c) => ({
      sleutel: c.sleutel,
      titel: c.titel,
      waarde: cijfertekst(c),
      bron: c.bron || null,
      gemeten: c.gemeten || null,
      citeerregel: `${c.titel}: ${cijfertekst(c)} — ${bronregel(c) || 'zonder bronregel'}`,
    }));
}

/**
 * De publicatiekalender: uitsluitend data die in een register staan.
 *
 * GEEN VERZONNEN RITME. Een kalender met "elk kwartaal een persbericht" zou
 * een belofte zijn die niets draagt. Deze kalender bestaat uit de agendaposten
 * van de producten — data met een grondslag — en is daarmee leeg zodra de
 * registers geen toekomstige datum dragen. Dat is dan de juiste uitkomst.
 */
export function publicatiekalender(producten) {
  const posten = [];
  for (const p of producten) {
    for (const a of p.agenda || []) {
      posten.push({
        datum: a.datum,
        dagen: a.dagen ?? null,
        aanleiding: a.wat,
        product: p.sleutel,
        bron: a.bron || null,
        gemeten: a.gemeten || null,
        waarom: a.waarom || null,
      });
    }
  }
  return posten.sort((a, b) => String(a.datum).localeCompare(String(b.datum)));
}

/** Eén materiaal voor één product. */
export function materiaalVoor(product, { peildatum }) {
  const mag = product.uitgifte?.publicatie_mogelijk === true;
  const kern = kernbewering(product);
  const nietPubliek = (product.uitgifte?.posten || []).filter((x) => x.publiek === false);

  return {
    sleutel: `pr-${product.sleutel}`,
    product: product.sleutel,
    titel: product.titel,
    peildatum,
    stand: mag ? MATERIAALSTAND.PUBLICEERBAAR : MATERIAALSTAND.INTERN_ALLEEN,
    stand_waarom: mag
      ? 'elke bron van dit product staat in RECHTEN op publiek: true. Het publicatiebesluit zelf is '
        + 'daarmee niet genomen — dat blijft voorbehouden.'
      : `dit product gebruikt ${nietPubliek.length} bron(nen) die in RECHTEN op publiek: false staan`
        + `${nietPubliek.length ? ` (${nietPubliek.map((x) => x.sleutel).join(', ')})` : ''}. `
        + 'Eén zo\'n bron sluit het hele materiaal, want een lezer scheidt velden niet.',
    kernbewering: kern.tekst,
    kernbewering_bronregel: kern.bronregel || null,
    kernbewering_waarom: kern.waarom,
    citeerbare_feiten: citeerbareFeiten(product),
    methodologie: [...(product.methodologie || [])],
    wat_dit_niet_zegt: (product.gaten || []).slice(0, 5).map((g) => `${g.wat} — ${g.waarom}`),
    voorbehoud: [...(product.voorbehoud || [])],
    credits: [...(product.uitgifte?.credits || [])],
    /* GEEN DOELGROEP EN GEEN VERZENDLIJST IN HET MATERIAAL ZELF. De doellijsten
       staan in proces.mjs, zijn leeg, en dragen per vorm geen contactgegeven. */
    verzonden: false,
    verzendbaar: false,
    verzendbaar_waarom:
      'paragraaf 28 verbiedt outreach. Deze laag kent geen adres, geen netwerkmodule en geen '
      + 'verzendfunctie; er is geen vlag die dat verandert.',
  };
}

/** De platte tekst van één materiaal — de vorm die iemand overneemt. */
export function materiaalTekst(m) {
  const r = [];
  r.push(`# ${m.titel}`);
  r.push('');
  r.push(`Peildatum ${m.peildatum}. Stand: ${m.stand}. ${m.stand_waarom}`);
  r.push('');
  r.push('## De kernbewering');
  r.push('');
  if (m.kernbewering) {
    r.push(m.kernbewering);
    if (m.kernbewering_bronregel) r.push(`_${m.kernbewering_bronregel}_`);
  } else {
    r.push(m.kernbewering_waarom);
  }
  r.push('');
  r.push('## Citeerbare feiten');
  r.push('');
  if (m.citeerbare_feiten.length) {
    for (const f of m.citeerbare_feiten) r.push(`- ${f.citeerregel}`);
  } else {
    r.push('Dit product draagt geen enkel getal met een waarde; er is dus niets te citeren.');
  }
  r.push('');
  r.push('## Hoe dit is gemeten');
  r.push('');
  for (const x of m.methodologie) r.push(`- ${x}`);
  r.push('');
  r.push('## Wat dit NIET zegt');
  r.push('');
  for (const x of m.wat_dit_niet_zegt) r.push(`- ${x}`);
  r.push('');
  r.push('## Voorbehoud');
  r.push('');
  for (const x of m.voorbehoud) r.push(`> ${x}`);
  r.push('');
  if (m.credits.length) {
    r.push('## Bronvermelding, letterlijk zoals voorgeschreven');
    r.push('');
    for (const c of m.credits) r.push(c);
    r.push('');
  }
  r.push(`_Niet verzonden en niet gepubliceerd. ${m.verzendbaar_waarom}_`);
  r.push('');
  return r.join('\n');
}

/** Alle materialen plus de kalender. */
export function bouwMaterialen(producten, { peildatum }) {
  const materialen = producten.map((p) => materiaalVoor(p, { peildatum }));
  return {
    peildatum,
    materialen,
    kalender: publicatiekalender(producten),
    bestanden: [
      ...materialen.map((m) => ({ pad: `${m.sleutel}.md`, inhoud: materiaalTekst(m) })),
    ],
  };
}
