/* ============================================================================
   DIGITALE PR — DE POORTEN OP DE MATERIALEN
   ----------------------------------------------------------------------------
   DEZELFDE DOCTRINE ALS IN producten/poort.mjs: toets de TEKST en niet het
   model. Een regel die alleen op het model geldt, wordt een keer
   weggerenderd — dat is daar gemeten en het geldt hier even hard, want een
   persbericht is de vorm die buiten de deur zou gaan.

     P1  elk getal in een materiaal draagt bron én meetdatum, in de tekst
     P2  geen e-mailadres en geen telefoonnummer, in geen enkel materiaal en
         in geen doellijstregel
     P3  geen interne prijspost
     P4  geen verboden nalevingsbewering (de zes patronen uit
         rapport/wetgeving.mjs, over onze eigen tekst)
     P5  een materiaal heet alleen PUBLICEERBAAR als de rechtenmeting van het
         product dat toestaat
     P6  elke voorgeschreven creditregel van het product staat letterlijk in
         het materiaal
     P7  elk materiaal draagt een 'wat dit niet zegt' en een voorbehoud

   WAAROM P2 BESTAAT TERWIJL HIJ VANDAAG NIETS VINDT. Precies dezelfde reden
   die boven Q5 staat: de besluitteksten die de bulletinketen ophaalt dragen
   een e-mailadres en een telefoonnummer letterlijk, en PR-materiaal is nu juist
   de plek waar iemand een contactregel zou willen toevoegen. Een poort die pas
   wordt gebouwd nadat er iets is verstuurd, is een verklaring.
   ========================================================================== */
import { scanVerbodenBeweringen } from '../../rapport/wetgeving.mjs';
import { EMAILPATROON, TELEFOONPATROON } from '../bulletin.mjs';
import { toetsCijfer, heeftWaarde } from '../producten/getal.mjs';
import { interneSleutels } from '../producten/poort.mjs';
import { MATERIAALSTAND } from './materialen.mjs';
import { keurDoellijstregel, DOELLIJSTEN } from './proces.mjs';

/** HTML en opmaak weg, zodat een controle niet op een accolade struikelt. */
function platte(tekst) {
  return String(tekst || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
}

/**
 * De poort over één materiaal en zijn tekst.
 *
 * @param {object} materiaal
 * @param {object} product    het product waaruit het materiaal is gebouwd
 * @param {string} tekst      de GERENDEERDE tekst van het materiaal
 */
export function toetsMateriaal(materiaal, product, tekst, opties = {}) {
  const bevindingen = [];
  const bev = (code, waarom) => bevindingen.push({ code, materiaal: materiaal.sleutel, waarom });
  const t = platte(tekst);

  /* ------------------------------------------------------------------- P1 */
  for (const f of materiaal.citeerbare_feiten || []) {
    if (!f.bron) bev('P1', `het feit '${f.sleutel}' draagt geen bron`);
    if (!f.gemeten) bev('P1', `het feit '${f.sleutel}' draagt geen meetdatum`);
    if (f.bron && !t.includes(f.bron)) bev('P1', `de bron van '${f.sleutel}' staat niet in de tekst: "${f.bron}"`);
    if (f.gemeten && !t.includes(f.gemeten)) bev('P1', `de meetdatum van '${f.sleutel}' (${f.gemeten}) staat niet in de tekst`);
  }
  if (materiaal.kernbewering) {
    const kern = (product.kerncijfers || []).find(heeftWaarde);
    for (const b of toetsCijfer(kern, `${materiaal.sleutel}.kernbewering`)) {
      bev('P1', `${b.code}: ${b.waarom}`);
    }
  }
  for (const k of materiaal.kalender || []) {
    if (!k.bron) bev('P1', `de agendapost ${k.datum} draagt geen bron`);
  }

  /* ------------------------------------------------------------------- P2 */
  const e = t.match(EMAILPATROON);
  if (e) bev('P2', `er staat een e-mailadres in het materiaal — "${e[0]}"`);
  const tel = t.match(TELEFOONPATROON);
  if (tel) bev('P2', `er staat een telefoonnummer in het materiaal — "${tel[0]}"`);

  /* ------------------------------------------------------------------- P3 */
  for (const sleutel of interneSleutels(opties.prijzen || null)) {
    if (t.includes(sleutel)) bev('P3', `er staat een interne prijspost in het materiaal — "${sleutel}"`);
  }

  /* ------------------------------------------------------------------- P4 */
  for (const w of scanVerbodenBeweringen(t, materiaal.sleutel)) {
    bev('P4', `verboden bewering ${w.code} — "${w.tekst}"`);
  }

  /* ------------------------------------------------------------------- P5 */
  if (materiaal.stand === MATERIAALSTAND.PUBLICEERBAAR && product.uitgifte?.publicatie_mogelijk !== true) {
    bev('P5', 'het materiaal heet PUBLICEERBAAR terwijl de rechtenmeting van het product dat niet toestaat');
  }
  if (materiaal.stand === MATERIAALSTAND.INTERN_ALLEEN && product.uitgifte?.publicatie_mogelijk === true) {
    bev('P5', 'het materiaal heet INTERN_ALLEEN terwijl elke bron van het product openbaar mag; zeg dan waarom');
  }
  if (materiaal.verzonden !== false || materiaal.verzendbaar !== false) {
    bev('P5', 'een materiaal mag nooit op verzonden of verzendbaar staan; paragraaf 28 verbiedt outreach');
  }

  /* ------------------------------------------------------------------- P6 */
  for (const c of product.uitgifte?.credits || []) {
    if (!t.includes(c)) bev('P6', `de voorgeschreven bronvermelding staat niet in het materiaal: "${c}"`);
  }

  /* ------------------------------------------------------------------- P7 */
  if (!(materiaal.wat_dit_niet_zegt || []).length) {
    bev('P7', 'het materiaal zegt niet wat het NIET zegt');
  }
  if (!(materiaal.voorbehoud || []).length) {
    bev('P7', 'het materiaal draagt geen voorbehoud');
  }

  return { ok: bevindingen.length === 0, bevindingen };
}

/** De poort over de doellijsten: elke regel keuren, hoeveel het er ook zijn. */
export function toetsDoellijsten(lijsten = DOELLIJSTEN) {
  const bevindingen = [];
  for (const [naam, lijst] of Object.entries(lijsten)) {
    for (const [i, regel] of (lijst.regels || []).entries()) {
      for (const b of keurDoellijstregel(regel, `${naam}[${i}]`)) {
        bevindingen.push({ code: `P2:${b.code}`, materiaal: naam, waarom: b.waarom });
      }
    }
  }
  return { ok: bevindingen.length === 0, bevindingen };
}
