/* ============================================================================
   PROJECTPRIJZEN — EEN PRIJS VOOR ÉÉN PROJECT, EN NOOIT EEN PRIJSLIJST
   ----------------------------------------------------------------------------
   §8 niveau 3 van de Final Completion-opdracht:

     "Gebruik uitsluitend goedgekeurde financiële parameters. Waar
      prijsconfiguratie ontbreekt, ondersteun berekeningen met expliciet
      ingevoerde projectprijzen of gemarkeerde testconfiguraties. Gebruik
      testprijzen nooit als publieke commerciële prijzen."

   GEMETEN AANLEIDING. `data/prijzen/prijsstaffels.json` draagt 32 posten
   waarvan ZESTIEN op status ONTBREEKT staan — waaronder alle vier de posten
   die een investeringsindicatie nodig heeft (pv per kWp, batterij per kWh,
   laadstation AC per stuk, laadstation DC per kW). Gevolg, gemeten op een
   volledig gedimensioneerde businesscase van een kantoorpand: 100,8 kWp,
   310 kW gemeten piek, 124 kWh batterij — en `toonbaar: false` met de reden
   "de prijsstaffel van Vibe Energy is nog niet vastgesteld".

   Die weigering is JUIST en blijft staan. Een rapportage die een bedrag
   verzint, is precies wat deze laag nergens doet. Maar een
   projectcalculatie waarin een accountmanager de werkelijke
   projectprijzen invoert, moet wél kunnen rekenen — anders is niveau 3
   onbruikbaar tot de directie een landelijke staffel vaststelt.

   ───────────── WAAROM DIT GEEN NIEUWE PRIJSSTATUS IS ────────────────────────
   De eerste opzet was een twintigste statuswaarde, `PROJECTPRIJS`, naast
   GOEDGEKEURD en SYNTHETISCH. Gemeten met een zoekopdracht over
   `financieel.mjs`: het woord SYNTHETISCH komt daar op TWEEËNTWINTIG plaatsen
   voor — in `prijsVoor()`, in vier samenstellende functies, in de
   statusbepaling, in de stempel, en vijf keer in de lekpoort. Een nieuwe
   status die op één van die plaatsen wordt vergeten, levert een bedrag op dat
   als goedgekeurd leest. Dat risico landt in een klantdocument en is daar
   onomkeerbaar.

   Daarom werkt deze module als REGISTER-OVERLAY. Zij levert een afgeleid
   prijsregister waarin de ontbrekende posten zijn gevuld, en de bestaande
   rekenkern rekent er ongewijzigd mee. De herkomst reist mee via één veld dat
   de kern al overal doorgeeft: `reg.versie`, dat in elke uitkomst als
   `prijsversie` terechtkomt. Een projectregister heet
   `projectprijs-<project>-<hash>`, en dat is in elk bedrag terug te vinden.

   ───────────── DE VIER GRENZEN ──────────────────────────────────────────────
   1. ELKE PROJECTPRIJS NOEMT WIE HEM HEEFT INGEVOERD. `door` is verplicht en
      wordt niet geraden. Een bedrag zonder naam is niet te verantwoorden als
      een klant ernaar vraagt.
   2. ALLEEN POSTEN DIE ONTBREKEN. Een projectprijs mag een GOEDGEKEURDE
      landelijke prijs niet overschrijven; dan zou een project stil onder de
      vastgestelde staffel kunnen duiken. Een poging daartoe is een FOUT.
   3. NOOIT OP EEN PUBLIEKE PAGINA OF IN EEN GENERIEKE RAPPORTAGE.
      `eisProjectcontext()` is de poort; zij weigert een projectregister in
      elke context die niet uitdrukkelijk een projectcalculatie is.
   4. HET DOCUMENT DRAAGT DE MARKERING. Net als bij een synthetische prijs:
      wie het bedrag ziet, ziet waar het op rust.
   ========================================================================== */
import { createHash } from 'node:crypto';
import { laadPrijzen, valideerRegister, vandaag } from '../financieel.mjs';
import { PRIJSSTATUS, PRIJSZICHTBAARHEID } from '../contracten.mjs';

export const MARKERING_PROJECTPRIJS =
  'PROJECTPRIJZEN — deze bedragen zijn voor dit project opgegeven en vastgelegd met naam en datum. '
  + 'Zij zijn geen prijslijst van Vibe Energy en gelden niet voor een ander project.';

/** De contexten waarin een projectregister mag worden gebruikt. */
export const CONTEXT = Object.freeze({
  PROJECTCALCULATIE: 'PROJECTCALCULATIE',
  OFFERTEVOORBEREIDING: 'OFFERTEVOORBEREIDING',
});

const DATUMVORM = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Bouwt een afgeleid prijsregister met de opgegeven projectprijzen erin.
 *
 * @param {object} opties
 * @param {Record<string, number>} opties.prijzen  sleutel → bedrag
 * @param {string} opties.project   de projectaanduiding; komt in de versie
 * @param {string} opties.door      wie de prijzen heeft ingevoerd — VERPLICHT
 * @param {string} [opties.op]      de datum; standaard vandaag
 * @param {object} [opties.basis]   het basisregister; standaard het echte
 */
export function projectregister({ prijzen, project, door, op = vandaag(), basis = null } = {}) {
  if (!prijzen || typeof prijzen !== 'object' || !Object.keys(prijzen).length) {
    return { ok: false, waarom: 'er zijn geen projectprijzen opgegeven' };
  }
  if (!project || typeof project !== 'string' || project.trim().length < 2) {
    return { ok: false, waarom: 'een projectprijs hoort bij een PROJECT; geef een projectaanduiding mee' };
  }
  if (!door || typeof door !== 'string' || door.trim().length < 2) {
    /* GRENS 1. Een bedrag zonder naam is niet te verantwoorden als een klant
       ernaar vraagt, en het is ook niet te intrekken als het fout blijkt. */
    return { ok: false, waarom: 'een projectprijs hoort een naam te dragen: wie heeft hem ingevoerd? `door` is verplicht' };
  }
  if (!DATUMVORM.test(String(op))) {
    return { ok: false, waarom: `'${op}' is geen datum in de vorm JJJJ-MM-DD` };
  }

  const reg = JSON.parse(JSON.stringify(basis || laadPrijzen()));
  const gevuld = [];
  const fouten = [];

  for (const [sleutel, waarde] of Object.entries(prijzen)) {
    const post = (reg.posten || []).find((p) => p.sleutel === sleutel);
    if (!post) {
      fouten.push(`'${sleutel}' is geen bekende prijspost; een projectprijs vult een BESTAANDE post en voegt er geen toe`);
      continue;
    }
    if (post.zichtbaarheid === PRIJSZICHTBAARHEID.INTERN) {
      fouten.push(`'${sleutel}' is een interne post; een projectprijs voor een klantdocument vult die nooit`);
      continue;
    }
    if (post.status !== PRIJSSTATUS.ONTBREEKT) {
      /* GRENS 2. Een vastgestelde landelijke prijs overschrijven betekent dat
         een project stil onder de staffel kan duiken. Dat is een
         commercieel besluit en geen calculatiehandeling. */
      fouten.push(
        `'${sleutel}' staat op ${post.status} en draagt dus al een vastgestelde prijs. `
        + 'Een projectprijs vult alleen wat ONTBREEKT; een vastgestelde prijs wijzigen is een besluit van de directie',
      );
      continue;
    }
    const n = Number(waarde);
    if (!Number.isFinite(n) || n <= 0) {
      fouten.push(`'${sleutel}': '${waarde}' is geen bruikbaar bedrag`);
      continue;
    }

    post.status = PRIJSSTATUS.GOEDGEKEURD;
    post.waarde = n;
    post.versie = `projectprijs-${project}`;
    post.geldig_van = op;
    post.geldig_tot = null;
    post.goedgekeurd_door = `${door} — projectprijs voor ${project}, ingevoerd op ${op}`;
    post.waarom = null;
    post.projectprijs = true;
    gevuld.push(sleutel);
  }

  if (fouten.length) return { ok: false, waarom: fouten.join(' | '), fouten };
  if (!gevuld.length) return { ok: false, waarom: 'geen enkele projectprijs kon worden toegepast' };

  /* DE VERSIE IS DE HERKOMST, en zij reist via `prijsversie` naar elke
     uitkomst die de rekenkern oplevert. Daarom staat de hash van de
     ingevoerde bedragen erin: twee calculaties met andere bedragen krijgen een
     andere versie, en een bedrag is dus altijd terug te leiden naar precies de
     invoer waarmee het is gemaakt. */
  const hash = createHash('sha256')
    .update(JSON.stringify({ project, door, op, prijzen: gevuld.map((s) => [s, prijzen[s]]) }))
    .digest('hex').slice(0, 10);
  reg.versie = `projectprijs-${project}-${hash}`;
  reg.projectprijs = {
    project, door, op, gevuld,
    markering: MARKERING_PROJECTPRIJS,
    basisversie: (basis || laadPrijzen()).versie,
  };

  /* HET AFGELEIDE REGISTER MOET DOOR DEZELFDE VALIDATIE. Een overlay die een
     kapot register oplevert, is erger dan geen overlay: hij knalt dan tijdens
     het opmaken van een klantrapport in plaats van hier. */
  try {
    valideerRegister(reg, `het projectregister van ${project}`);
  } catch (e) {
    return { ok: false, waarom: `het afgeleide register is ongeldig: ${e.message}` };
  }

  return { ok: true, register: reg, gevuld, versie: reg.versie, markering: MARKERING_PROJECTPRIJS };
}

/**
 * DE POORT. Een projectregister mag niet in elke context.
 *
 * GRENS 3, en zij is de belangrijkste van de vier: een projectprijs is per
 * definitie niet de prijs van Vibe Energy, en een publieke pagina of een
 * generieke acquisitierapportage zou hem als zodanig laten lezen. Deze functie
 * weigert dus standaard, en laat alleen door wat uitdrukkelijk een
 * projectcalculatie is.
 */
export function eisProjectcontext(register, context) {
  const isProject = Boolean(register?.projectprijs);
  if (!isProject) return { ok: true, projectprijs: false };

  if (!Object.hasOwn(CONTEXT, String(context))) {
    throw new Error(
      `een projectregister (${register.versie}) is gebruikt in context '${context}'. `
      + `Een projectprijs mag alleen in ${Object.keys(CONTEXT).join(' of ')}: hij is voor één project `
      + 'opgegeven en is geen prijs van Vibe Energy.',
    );
  }
  return { ok: true, projectprijs: true, context, markering: MARKERING_PROJECTPRIJS };
}

/**
 * Welke posten een berekening nodig heeft en nog ontbreken.
 *
 * Dit is het antwoord op "waarom staat er geen bedrag", en tegelijk het
 * formulier dat een accountmanager moet invullen. Zonder deze functie moet
 * iemand het prijsregister openen om te zien welke vier posten hij mist.
 */
export function watOntbreekt({ invoer = {}, basis = null } = {}) {
  const reg = basis || laadPrijzen();
  const nodig = [];

  /* DE SLEUTELS ZIJN GEMETEN EN NIET GERADEN, en dat verschil was zichtbaar:
     een eerste versie noemde `opbrengst_per_kwh`, en die post bestaat niet.
     De lijst hieronder komt uit de literals in `financieel.mjs` zelf —
     gemeten met een zoekopdracht op de aangeroepen sleutels. Verzint iemand
     hier een sleutel, dan meldt `watOntbreekt()` een post die niemand kan
     vullen, en dat leest als een blokkade die er niet is. */
  if (invoer.pv?.kwp) {
    /* `verzekering_deel_van_investering_per_jaar` hoort erbij en is GEMETEN
       en niet beredeneerd: zonder die post weigert `exploitatiekosten()` met
       "niet alle benodigde prijzen zijn vastgesteld", en dan valt ook de
       besparing weg en daarmee de terugverdientijd. Eén ontbrekende post van
       de zeven blokkeert dus de hele businesscase, en dat is precies de soort
       afhankelijkheid die een invoerformulier moet kennen. */
    nodig.push('pv_investering_per_kwp', 'onderhoud_pv_per_kwp_per_jaar',
      'verzekering_deel_van_investering_per_jaar');
  }
  if (invoer.pv?.kwh_per_jaar) {
    /* De opbrengstwaarde rust op het AFNAMEtarief (wat je niet meer inkoopt)
       en op het TERUGLEVERtarief (wat je voor de rest krijgt). Twee posten,
       twee bedragen; de rekenkern vraagt ze afzonderlijk op. */
    nodig.push('elektriciteitstarief_afname_per_kwh', 'teruglevertarief_per_kwh');
  }
  if (invoer.batterij?.kwh) nodig.push('batterij_investering_per_kwh');
  if (invoer.ems === true) nodig.push('ems_investering_per_locatie', 'monitoring_per_locatie_per_jaar');
  if (invoer.laden) {
    nodig.push('laadstation_ac_investering_per_stuk', 'laadstation_dc_investering_per_kw');
  }

  const uit = [];
  for (const sleutel of [...new Set(nodig)]) {
    const post = (reg.posten || []).find((p) => p.sleutel === sleutel);
    if (!post) { uit.push({ sleutel, status: 'ONBEKEND', waarom: 'deze post staat niet in het register' }); continue; }
    if (post.status === PRIJSSTATUS.ONTBREEKT) {
      uit.push({
        sleutel, status: post.status, eenheid: post.eenheid,
        omschrijving: post.omschrijving,
        waarom: post.waarom || 'voor deze post is geen prijs vastgelegd',
      });
    }
  }
  return {
    ontbreekt: uit,
    volledig: uit.length === 0,
    basisversie: reg.versie,
    /* WAT DE AANROEPER MOET DOEN, in plaats van alleen wat er mis is. */
    hoe: uit.length
      ? 'Voer deze bedragen als projectprijs in met projectregister({prijzen, project, door}); '
        + 'de uitkomst draagt dan de versie projectprijs-<project>-<hash> en de markering.'
      : null,
  };
}
