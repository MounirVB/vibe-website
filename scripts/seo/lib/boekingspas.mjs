/* ============================================================================
   DE AFSPRAAKKNOP IN DE HTML — DE HERKOMST ERBIJ, DE BESTEMMING ONGEMOEID
   ----------------------------------------------------------------------------
   WAT ER GEMETEN LAG op 5 december 2026 op commit a536e1c1:

     grep -rho 'https://calendly.com[^"]*' --include='*.html' . | sort | uniq -c
       40  https://calendly.com/vibeenergy-sales/30min?hide_gdpr_banner=1

   Dertig pagina's, veertig links, alle veertig letterlijk dezelfde URL, en nul
   van de veertig draagt een herkomstparameter. §14 van de opdracht noemt vier
   pagina's; het zijn dertig. De verdeling is gemeten: project 16, sector 5,
   oplossing 4, overig 2, home 1, contact 1, overzicht 1.

   DIT IS GEEN COMMERCIEEL BESLUIT, en dat onderscheid is het hele verschil met
   de NEVENROUTE in integreer-conversie.mjs. Daar gaat het over WELKE route
   primair is — een besluit voor directie. Hier verandert er niets aan de
   bestemming, de knoptekst, de klasse of de positie: er komen uitsluitend
   meetparameters bij een link die er al staat. Een pagina met een
   Calendly-knop houdt zijn Calendly-knop.

   WAT HET OPLEVERT, EN WAT NIET. De boeking is daarna in Calendly aan een
   bronpagina toerekenbaar — `Invitee.tracking` draagt de vijf utm-velden; zie
   boekingsherkomst.mjs voor de gemeten bron. Het levert GEEN herkomst in de
   eigen lead, businesscase of offerte op: er is in deze repository geen
   Calendly-webhook en geen Calendly-import. Gemeten: `grep -rl calendly api/`
   geeft nul bestanden. Die kant van §14 loopt langs de EIGEN aanvraagreis, en
   de NEVENROUTE is daar de brug.

   DRIE EIGENSCHAPPEN, dezelfde drie als de hoofdpas.
   1. IDEMPOTENT. `boekingsUrl()` haalt bestaande utm-parameters eerst weg, dus
      twee keer draaien levert dezelfde URL. De markering is
      `data-boekingsherkomst`.
   2. TERUGDRAAIBAAR. De oorspronkelijke href staat in
      `data-boeking-origineel`; `--terug --schrijf` zet hem terug.
   3. ALLE KNOPPEN OP DE PAGINA EN NIET DE LAATSTE. De hoofdpas neemt met opzet
      de laatste primaire knop (dat is de afsluitende conversiesectie). Hier
      zou dat fout zijn: tien van de dertig pagina's dragen TWEE
      afspraakknoppen — één in de hero en één onderaan — en een bezoeker die
      bovenaan klikt, hoort even goed toerekenbaar te zijn.

   EEN EIGEN MARKERING EN NIET `data-conversie`. De hoofdpas herkent zijn eigen
   werk aan dat attribuut en zet het alleen op een knop waarvan hij de
   BESTEMMING heeft vervangen. Deze pas vervangt geen bestemming. Ze op één
   merk laten rusten zou de terugdraai van de een het werk van de ander laten
   weggooien — en `data-conversie-neven` bestaat om precies dezelfde reden
   apart.

   WAAROM DIT EEN EIGEN BESTAND IS EN NIET EEN BLOK IN integreer-conversie.mjs.
   Dat bestand is een CLI met uitvoerende code op het hoogste niveau: wie het
   importeert om één functie te gebruiken, draait de hele pas over 450
   pagina's. Een toets die deze drie functies wil meten, kan dat dus niet uit
   dat bestand halen. Hier staan zij los en zonder bijwerking.
   ========================================================================== */
import { esc } from './sjabloon.mjs';
import { boekingsherkomst, boekingsUrl } from './boekingsherkomst.mjs';
import { routeVan } from '../conversie.mjs';

/* DE WITRUIMTE NA `<a` WORDT APART GEVANGEN, en dat is geen kleinigheid: de
   terugdraai moet het bestand BYTE-IDENTIEK achterlaten. Zou de witruimte in
   de reconstructie een vaste spatie worden, dan verschilt elk bestand waarin
   de knop over twee regels staat na `--terug` van het origineel — precies de
   val die de hoofdpas eerder op 377 bestanden heeft gemeten. Daarom wordt de
   href OP ZIJN PLEK vervangen en worden de twee attributen er ACHTER gezet;
   de rest van de attribuutstring blijft letterlijk staan. */
export const BOEKINGSLINK = /<a(\s+)([^>]*?)href="(https?:\/\/(?:www\.)?calendly\.com[^"]*)"([^>]*)>/g;

/* Mijn twee attributen weg, met de witruimte ervoor. Niet die van de hoofdpas
   en niet die van de nevenroute: elke pas draait zijn eigen werk terug. */
const zonderBoekingsmerk = (s) => s
  .replace(/\s*data-boekingsherkomst="[^"]*"/, '')
  .replace(/\s*data-boeking-origineel="[^"]*"/, '');

/* EEN WAARDE DIE WIJ UIT HET BESTAND HEBBEN GELEZEN, is daar al geëscaped.
   Haar nog eens door `esc()` halen maakt van `&amp;` een `&amp;amp;` — dat is
   hoe de hoofdpas eerder 349 regiopagina's niet meer gelijk aan hun origineel
   kreeg. Binnen een attribuut hoeft alleen het aanhalingsteken nog weg. */
const bewaarAttribuut = (s) => String(s == null ? '' : s).replace(/"/g, '&quot;');

/** De context die een afspraakknop op DEZE pagina mee hoort te dragen. */
export function boekingscontext(p, { campagne = null } = {}) {
  return {
    route: routeVan(p.url),
    paginatype: p.paginatype || null,
    rapportagetype: p.rapportagetype || null,
    zoekintentie: p.intentie_primair || null,
    campagne: campagne || null,
  };
}

/**
 * Zet de herkomst op elke afspraakknop van deze pagina.
 *
 * @param {string} html   de pagina zoals zij op schijf staat
 * @param {object} p      het paginarecord uit data/seo/paginaclassificatie.json
 * @returns {{html: string, gewijzigd: number, ongewijzigd: number, urls: string[]}}
 */
export function verrijkBoekingen(html, p, { campagne = null } = {}) {
  const prm = boekingsherkomst(boekingscontext(p, { campagne }));
  /* ZONDER BRONPAGINA GEEN HALVE HERKOMST. `boekingsherkomst()` geeft dan
     `null`, en een knop met alleen utm_source=vibeenergy.nl zegt niets wat de
     referrer niet al zegt. */
  if (!prm) return { html, gewijzigd: 0, ongewijzigd: 0, urls: [] };

  let gewijzigd = 0;
  let ongewijzigd = 0;
  const urls = [];
  const nieuw = html.replace(BOEKINGSLINK, (heel, ws, voor, href, na) => {
    /* DE OORSPRONKELIJKE HREF KOMT UIT HET BEWAARVELD ALS DAT ER STAAT. Zonder
       deze regel zou een tweede run de al verrijkte URL als basis nemen; die
       is dankzij `zonderUtm()` gelijk aan de oorspronkelijke, maar erop
       vertrouwen zou betekenen dat de idempotentie van deze pas afhangt van
       een eigenschap van een ÁNDER bestand. */
    const al = /data-boeking-origineel="([^"]*)"/.exec(voor + na);
    const basis = al ? al[1] : href;
    const url = esc(boekingsUrl(basis.replace(/&amp;/g, '&'), prm));
    urls.push(url);
    const herbouwd = `<a${ws}${zonderBoekingsmerk(voor)}href="${url}"${zonderBoekingsmerk(na)}`
      + ` data-boekingsherkomst="${esc(prm.utm_content)}"`
      + ` data-boeking-origineel="${bewaarAttribuut(basis)}">`;
    if (herbouwd === heel) { ongewijzigd += 1; return heel; }
    gewijzigd += 1;
    return herbouwd;
  });
  return { html: nieuw, gewijzigd, ongewijzigd, urls };
}

/** Zet elke verrijkte afspraakknop terug naar zijn oorspronkelijke href. */
export function draaiBoekingenTerug(html) {
  let aantal = 0;
  const nieuw = html.replace(BOEKINGSLINK, (heel, ws, voor, href, na) => {
    const al = /data-boeking-origineel="([^"]*)"/.exec(voor + na);
    if (!al) return heel;
    aantal += 1;
    return `<a${ws}${zonderBoekingsmerk(voor)}href="${al[1]}"${zonderBoekingsmerk(na)}>`;
  });
  return { html: nieuw, aantal };
}
