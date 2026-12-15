/* ============================================================================
   DE GEBIEDSPROFIELEN OP EEN REGIOPAGINA — SEO-03 (FC §23)
   ----------------------------------------------------------------------------
   SEO-03 vraagt "datagedreven geografische SEO met unieke lokale gegevens per
   pagina". GEMETEN OP 5 DECEMBER 2026, met `zonderCommentaar()` en
   `zonderTekenreeksen()` over de CODE van de vier generatorbestanden:

     scripts/seo/genereer.mjs            'gebiedsprofielen' in code: false
     scripts/seo/bouw-routes.mjs         false
     scripts/seo/lib/regio-inhoud.mjs    false
     scripts/seo/genereer-nationaal.mjs  false

   De 342 vooraf berekende gebiedsprofielen werden door de generator dus NIET
   gelezen. De lokale gegevens op een regiopagina kwamen uit de bewijsregisters
   — vestigingen, bedrijventerreinen, netbeheerder, bedrijfstakken — en de
   geografische database die §14 en §16 opbouwen stond ernaast zonder afnemer.

   DIT BESTAND IS DE AANSLUITING. Het leest `data/gebiedsprofielen/` via de
   SEO-PROJECTIE van de profielenlaag zelf en bouwt er één sectie van. Twee
   dingen doet het met opzet NIET:

     1. HET MAAKT GEEN EIGEN PROJECTIE. `voorSeo()` in
        scripts/rapport/gebiedsprofielen/profiel.mjs draagt TWEE poorten die
        een eigen projectie hier zou missen: `publiek: true` in het veldenboek
        ÉN `publiek: true` in RECHTEN voor de bron van dat veld. De
        capaciteitskaart staat daar op false — `PER_GEBRUIKSVORM.SEO_PAGINA`
        is GEWEIGERD — en EP-Online ook. Een congestiestand of een
        labelverdeling hoort nooit op een openbare pagina, en die weigering
        moet uit het RECHT komen en niet uit een vlag hier.
     2. HET VERZINT GEEN BRONREGEL. Elk getal op een regiopagina moet een
        zichtbare bron met datum dragen (poort 10 en poort 16 van
        scripts/seo/audit.mjs). Die bron en die peildatum staan PER VELD in het
        profiel; dit bestand geeft ze door en bedenkt er geen.

   ─────────────── WAAROM DIT UNIEKE LOKALE GEGEVENS OPLEVERT ────────────────
   GEMETEN over de 342 profielen: elk draagt vier gevulde velden, waarvan één
   een VERDELING over zes bouwjaarklassen. Arnhem: 20.152 panden van vóór 1945
   en 13.098 van 2015 of later. Die verhouding is per gemeente anders en zij is
   commercieel het meest zeggende gegeven dat deze repository per gebied heeft:
   een pand van vóór 1992 heeft een ander dak en een andere aansluiting dan een
   pand van na 2015.

   EN ZIJ IS NIET AL OP DE PAGINA. De bestaande regiopagina draagt vestigingen,
   bedrijventerreinen, netbeheerder en bedrijfstakken; een pandtelling, een
   bouwjaarverdeling en het opgestelde zonvermogen stonden er niet.

   ──────────────────────── DE EERLIJKHEID PER GETAL ─────────────────────────
   HET ZONVERMOGEN IS OP TWEE MANIEREN BEPAALD, en dat verschil staat op de
   pagina en niet in een voetnoot. Gemeten over de 342 profielen:

     102x  post E007161 MINUS A050178 — het vermogen op VELDEN is eraf
     240x  post E007161 — het vermogen op velden zit er NOG IN

   Een pagina die in beide gevallen "op daken" schrijft, liegt 240 keer. Deze
   module leest de METHODE van het veld en schrijft de juiste van de twee.
   ========================================================================== */
import { esc, bronregel } from './sjabloon.mjs';
import { lees as leesProfiel, STANDAARDMAP } from '../../rapport/gebiedsprofielen/opslag.mjs';
import { voorSeo } from '../../rapport/gebiedsprofielen/profiel.mjs';

export const PROFIELENMAP = STANDAARDMAP;

const nf = new Intl.NumberFormat('nl-NL');
const getal = (n) => nf.format(n);

/**
 * De SEO-projectie van het gebiedsprofiel van één gebied, of de reden dat er
 * geen is.
 *
 * EEN ONTBREKEND PROFIEL IS NOOIT EEN LEGE UITKOMST DIE ALS NUL LEEST. De
 * uitkomst draagt `ok: false` met de reden, en de aanroeper laat de sectie dan
 * weg in plaats van een sectie met nullen te plaatsen.
 */
export function profielVoor({
  soort, identificatie, jaargang = null, profielenmap = PROFIELENMAP,
} = {}) {
  if (!soort || !identificatie) {
    return { ok: false, waarom: 'geef soort en identificatie mee', velden: [] };
  }
  let r;
  try {
    r = leesProfiel({ soort, identificatie, jaargang }, { wortel: profielenmap });
  } catch (e) {
    return { ok: false, waarom: `het gebiedsprofiel is niet te lezen: ${e.message}`, velden: [] };
  }
  if (!r?.ok || !r.profiel) {
    return {
      ok: false,
      waarom: `voor ${soort} ${identificatie} staat geen profiel in ${profielenmap}`
        + `${r?.waarom ? `: ${r.waarom}` : ''}`,
      velden: [],
    };
  }
  const seo = voorSeo(r.profiel);
  if (!seo.ok) return { ok: false, waarom: seo.waarom, velden: [] };
  return {
    ok: true,
    pad: r.pad,
    gebied: seo.gebied,
    peildatum: seo.peildatum,
    dataversie: seo.dataversie,
    velden: seo.velden,
    geweerd: seo.geweerd,
    credits: seo.credits,
    samenstelling: r.profiel.samenstelling || null,
  };
}

/**
 * Eén veld uit de PROJECTIE, of null.
 *
 * LET OP DE NAAM. Alles wat hieronder `profiel` heet, is de uitkomst van
 * `profielVoor()` — dus de SEO-PROJECTIE en niet het bewaarde profielbestand.
 * Die twee hebben beide een `velden`, en dat is het enige verwarrende punt in
 * dit bestand: de projectie draagt een ARRAY van toegestane velden, het
 * bestand een OBJECT met alle negen. Deze laag raakt dat object nooit aan;
 * zodra zij dat doet, zijn de twee rechtenpoorten overgeslagen.
 */
export function veld(profiel, sleutel) {
  if (!profiel?.ok) return null;
  return (profiel.velden || []).find((v) => v.sleutel === sleutel) || null;
}

/** De bronregel van de velden die werkelijk op de pagina staan. */
function bronnenVan(velden) {
  const op = new Map();
  for (const v of velden) {
    if (!v) continue;
    if (!op.has(v.bron)) {
      op.set(v.bron, {
        naam: v.credit || v.bron,
        /* ====================================================================
           DE BRONREGEL OP EEN OPENBARE PAGINA DRAAGT GEEN LINK, EN DAT IS EEN
           GEMETEN KEUZE EN GEEN NALATIGHEID.
           --------------------------------------------------------------------
           De SEO-projectie draagt sinds 5 december 2026 `bron_url`, afgeleid
           uit het gemeten ENDPOINT van de route. Die URL is hier één ronde
           WEL gerenderd, en dat gaf een regressie die de poort vond:

             node scripts/seo/gemeentepoort.mjs
               vóór   337 PUBLICATIEKLAAR · licentiepoort 337 goed
               met link  337 GEBLOKKEERD · licentiepoort 337 FOUT

           DE REDEN IS JUIST. Het aspect `licentiepoort` eist dat elke bron die
           een pagina ZICHTBAAR AANHAALT een vastgelegde licentie heeft, en het
           zoekt die op het DATASETKENMERK in vijf bewijsregisters
           (data/bewijs/*.json en data/geo/bron.json). CBS-tabel 85005NED —
           het opgestelde zonvermogen — staat in geen van die vijf; haar
           licentie staat in `RECHTEN.cbs` in scripts/rapport/bronnen.mjs, en
           dat bestand leest die poort niet. Het endpoint van de BAG WFS levert
           helemaal geen datasetkenmerk.

           EEN LINK ZETTEN IS DUS EEN LICENTIEVERPLICHTING AANGAAN die hier nog
           niet is vastgelegd. De weg daarheen is die licentie in een register
           zetten dat de poort leest — en dat is een wijziging in een POORT en
           in een bewijsregister, geen bijvangst van deze aansluiting. Tot die
           tijd draagt de bronregel de CREDITREGEL met de peildatum, en dat is
           precies wat poort 10 eist: een zichtbare bron met datum, geen link.

           `bron_url` blijft in de projectie staan: `scripts/seo/pseo/` heeft
           hem nodig, want poort P2_EIGEN_INHOUD eist een bron met zowel een
           url als een ophaaldatum. Dat is een INTERNE beoordeling en geen
           openbare pagina. */
        url: null,
        datum: v.peildatum || null,
      });
    }
  }
  return [...op.values()];
}

/* ============================================================================
   DE ALINEA'S
   ----------------------------------------------------------------------------
   Kort met opzet. De sectie moet CIJFERS dragen en geen proza: poort 11 meet
   duplicaatinhoud tussen gepubliceerde pagina's met een jaccard over woorden,
   en negentig woorden die op 337 zusterpagina's gelijk zijn, tillen juist de
   paren omhoog die al het dichtst bij elkaar liggen. Dat is op 4 december 2026
   gemeten toen het methodologieblok op elke gemeentepagina stond: de hoogste
   jaccard ging van 0,5588 naar 0,6306 met een drempel van 0,60.

   Daarom: per alinea één of twee zinnen, en de getallen doen het werk.
   ========================================================================== */

/** De pandvoorraad van het gebied. */
export function pandenAlinea(gebiedsnaam, profiel) {
  const p = veld(profiel, 'panden_totaal');
  if (!p) return '';
  return (
    `<p>In ${esc(gebiedsnaam)} staan <strong>${getal(p.waarde)} panden</strong> in de `
    + `Basisregistratie Adressen en Gebouwen. Dat is de voorraad waarop elk dak, elke aansluiting `
    + `en elke verzwaring in dit gebied betrekking heeft.</p>`
  );
}

/**
 * De bouwjaarverdeling: het rijkste unieke gegeven per gebied.
 *
 * DE RESTPOSTEN GAAN ER NIET IN. 'bouwjaar na <peiljaar>' en 'bouwjaar niet in
 * de bron' zijn administratie van de telling en geen bouwjaarklasse; wie ze
 * als klasse toont, suggereert een indeling die de bron niet maakt. Het aantal
 * panden ZONDER bouwjaar staat er wél bij als dat niet nul is, want anders
 * sluit de verdeling niet op het totaal en is dat niet te zien.
 */
export function bouwjaarAlinea(gebiedsnaam, profiel) {
  const b = veld(profiel, 'bouwjaar_klassen');
  const klassen = bouwjaarklassen(profiel);
  if (!b || !klassen.length) return '';

  /* De twee uiteinden van de verdeling zijn commercieel het meest zeggend, en
     zij verschillen per gebied het sterkst. De volledige indeling staat in de
     specificatierijen. */
  const oudste = klassen[0];
  const nieuwste = klassen[klassen.length - 1];
  return (
    `<p>Van de panden in ${esc(gebiedsnaam)} dateren <strong>${getal(oudste.aantal)}</strong> uit `
    + `de klasse ${esc(oudste.label)} en <strong>${getal(nieuwste.aantal)}</strong> uit `
    + `${esc(nieuwste.label)}. Hoe ouder de voorraad, hoe vaker een dak en een aansluiting op een `
    + `ander verbruik zijn gedimensioneerd dan het verbruik van vandaag.</p>`
  );
}

/** De echte bouwjaarklassen, zonder de twee restposten en zonder de nullen. */
export function bouwjaarklassen(profiel) {
  const b = veld(profiel, 'bouwjaar_klassen');
  if (!b || !Array.isArray(b.posten)) return [];
  return b.posten.filter((x) => !/^bouwjaar (na|niet)/.test(x.label) && x.aantal > 0);
}

/**
 * De rijen voor `specs()`: de volledige bouwjaarverdeling van dit gebied.
 *
 * `specs()` RENDERT ZIJN RIJEN ONGEËSCAPEERD (gemeten in lib/sjabloon.mjs:
 * `rijen.map(([t, w]) => ...)` zonder `esc`), dus escapen gebeurt HIER. Het
 * label komt uit het profiel en dus uit onze eigen klassenindeling, maar een
 * bouwsteen die zijn invoer niet escapet, mag dat niet vooronderstellen.
 */
export function bouwjaarRijen(profiel) {
  const klassen = bouwjaarklassen(profiel);
  if (!klassen.length) return [];
  /* Het derde element tekent een staafje per klasse, relatief aan de grootste
     klasse: de verdeling in één oogopslag. Het is presentatie; de tekst van
     elke rij blijft exact zoals hij was. */
  const max = Math.max(...klassen.map((k) => k.aantal));
  return klassen.map((k) => [esc(k.label), `${getal(k.aantal)} panden`, { aandeel: max ? k.aantal / max : 0 }]);
}

/**
 * De noot onder de verdeling: wat er NIET in de klassen zit, plus de bron.
 *
 * ZONDER DEZE NOOT SLUIT DE VERDELING NIET OP HET TOTAAL EN IS DAT NIET TE
 * ZIEN. Gemeten op Arnhem: 93.277 panden, 93.196 met een bouwjaar, dus 81
 * panden zonder. Die 81 horen genoemd te worden; anders leest de som van de
 * klassen als de hele voorraad.
 */
export function bouwjaarNoot(profiel) {
  const b = veld(profiel, 'bouwjaar_klassen');
  if (!b) return '';
  const zonderJaar = (b.posten || []).find((x) => /^bouwjaar niet/.test(x.label))?.aantal || 0;
  const naPeiljaar = (b.posten || []).find((x) => /^bouwjaar na/.test(x.label))?.aantal || 0;
  const delen = [];
  if (zonderJaar) {
    delen.push(`Bij ${getal(zonderJaar)} pand${zonderJaar === 1 ? '' : 'en'} staat in de bron geen bouwjaar.`);
  }
  if (naPeiljaar) {
    delen.push(`${getal(naPeiljaar)} pand${naPeiljaar === 1 ? '' : 'en'} dragen een bouwjaar na het peiljaar.`);
  }
  if (b.dekking) delen.push(`De verdeling loopt ${esc(b.dekking)}.`);
  return `${delen.join(' ')} ${bronregelInline(bronnenVan([b]))}`.trim();
}

/**
 * Dezelfde bronregel als `bronregel()`, maar INLINE.
 *
 * WAAROM DIT BESTAAT EN GEEN TWEEDE BRONREGEL IS. `specs()` wikkelt zijn
 * `noot` zelf in `<p class="ve-small">`; een `bronregel()` daarin levert een
 * `<p>` BINNEN een `<p>`, en dat is ongeldige HTML die een browser stil
 * repareert door de buitenste te sluiten. Dat zou op 350 pagina's staan.
 *
 * HET KENMERK DAT DE POORT MEET BLIJFT GELIJK: poort 10 van
 * scripts/seo/audit.mjs zoekt `data-bron` in de HTML van de sectie, niet een
 * `<p>`. Dat attribuut staat hier dus net zo goed, en de tekst is woord voor
 * woord dezelfde vorm — bronnaam, en de peildatum tussen haakjes.
 */
export function bronregelInline(bronnen) {
  if (!bronnen || !bronnen.length) return '';
  const items = bronnen
    .map((b) => (b.url
      ? `<a class="ve-link" href="${esc(b.url)}" rel="nofollow noopener" target="_blank">${esc(b.naam)}</a>${b.datum ? ` (${esc(b.datum)})` : ''}`
      : `${esc(b.naam)}${b.datum ? ` (${esc(b.datum)})` : ''}`))
    .join(' &middot; ');
  return `<span data-bron>Bron: ${items}</span>`;
}

/**
 * Het opgestelde zonvermogen, met de juiste van de twee methoden.
 *
 * WELKE ZIN ER STAAT, HANGT VAN DE METHODE VAN HET VELD AF. Gemeten over de
 * 342 profielen is het veldvermogen in 102 gevallen afgetrokken en in 240
 * niet; "op daken" is in die 240 gevallen onwaar.
 */
export function zonAlinea(gebiedsnaam, profiel) {
  const kwp = veld(profiel, 'zon_geinstalleerd_kwp');
  const inst = veld(profiel, 'zon_installaties');
  if (!kwp || !inst) return '';
  const veldAf = /minus A050178/.test(String(kwp.methode || ''))
    || /afgetrokken/.test(String(kwp.let_op || ''));
  const wat = veldAf
    ? 'op daken in'
    : 'in';
  const voorbehoud = veldAf
    ? ''
    : ` In dit cijfer zit ook vermogen dat op een VELD staat en niet op een dak; de bron levert die `
      + `splitsing voor ${esc(gebiedsnaam)} niet.`;
  return (
    `<p>In ${esc(gebiedsnaam)} staat <strong>${getal(kwp.waarde)} kWp</strong> aan zonvermogen `
    + `${wat} ${getal(inst.waarde)} installatie${inst.waarde === 1 ? '' : 's'}.${voorbehoud} `
    + `Dat vermogen is al gebouwd; wat er nog bij kan, hangt af van het dak en van de `
    + `aansluiting.</p>`
  );
}

/**
 * De volledige sectie, of een lege string wanneer er niets te melden is.
 *
 * DE BRONREGEL HOORT BIJ DE GETALLEN DIE ER WERKELIJK STAAN, en niet bij alle
 * velden van het profiel. Poort 10 meet per SECTIE of een cijfer een zichtbare
 * bron draagt; een bron onder een getal dat er niet staat, is net zo fout als
 * een getal zonder bron.
 */
export function profielProse(gebiedsnaam, profiel) {
  if (!profiel?.ok) return '';
  const delen = [
    pandenAlinea(gebiedsnaam, profiel),
    bouwjaarAlinea(gebiedsnaam, profiel),
    zonAlinea(gebiedsnaam, profiel),
  ].filter(Boolean);
  if (!delen.length) return '';
  const gebruikt = [
    veld(profiel, 'panden_totaal'),
    veld(profiel, 'bouwjaar_klassen'),
    veld(profiel, 'zon_geinstalleerd_kwp'),
    veld(profiel, 'zon_installaties'),
  ].filter(Boolean);
  return `${delen.join('\n      ')}\n      ${bronregel(bronnenVan(gebruikt))}`;
}

/** De lead boven de sectie. Kort, want de getallen doen het werk. */
export function profielLead(profiel) {
  const p = veld(profiel, 'panden_totaal');
  if (!p) return null;
  return `Uit de Basisregistratie Adressen en Gebouwen en de zonnestroomstatistiek van het CBS, `
    + `geteld binnen de officiële grens van dit gebied.`;
}

/**
 * De samenstellingsregel van een SAMENGESTELD profiel.
 *
 * Een provincieprofiel is een som over gemeenteprofielen. Loopt die som niet
 * over alle gemeenten die het gebied raken, dan zijn de getallen een
 * ONDERGRENS en hoort dat op de pagina te staan. Voor de twaalf provincies is
 * de som volledig (gemeten: 342 van 342 gemeenten), dus levert deze functie
 * daar een lege string — zij bestaat voor het geval dat verandert.
 */
export function samenstellingRegel(profiel) {
  const s = profiel?.samenstelling;
  if (!s || !s.waarschuwing) return '';
  return `<p class="ve-small">${esc(s.waarschuwing)}</p>`;
}
