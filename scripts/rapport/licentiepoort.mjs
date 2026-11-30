/* ============================================================================
   REPORT ENGINE — LICENTIEPOORT OP HET GERENDERDE DOCUMENT
   ----------------------------------------------------------------------------
   WAAROM DEZE POORT BESTAAT. Een onafhankelijke beoordelaar vond vijf
   licentiefouten in een rapport waarvan de keten PASS gaf: een ontbrekende
   3DBAG-credit, een bron die als klantrapport-verboden staat maar toch
   rendert, een CC BY-bron zonder naamsvermelding, een herpublicatie onder de
   naam van de bron, en een verkeerd toegeschreven veld.

   Alle vier de taalpoorten (T1–T4) stonden groen, want die toetsen CLAIMS. De
   eindoordeelregel van de CLI keek alleen naar taalpoorten en de PDF-keuring.
   **Er was niets dat een ontbrekende bronvermelding tegenhield.**

   Dat is de klasse fout die zich herhaalt: een regel die alleen in een
   document staat, wordt een keer vergeten. Deze poort zet hem in code.

   DE DRIE CONTROLES

     L1  elke bron die in het document GEBRUIKT wordt, moet in RECHTEN staan
     L2  een bron met `klantrapport: false` mag nergens een waarde dragen
     L3  een bron met een verplichte `credit` moet die credit in het
         DOCUMENT hebben — niet in RECHTEN, niet in een register, maar in de
         tekst die de klant leest

   L3 is de controle die de gevonden fout had gevangen: `RECHTEN.drie_d_bag`
   had zijn creditveld, de dakmodule rendeerde hem, en de gebouwkenmerkenmodule
   gebruikte 3DBAG-data zonder hem.
   ========================================================================== */
import { RECHTEN } from './bronnen.mjs';
import { MODULESTATUS } from './modules.mjs';

/**
 * Van een bronnaam zoals hij in het rapport staat naar zijn sleutel in RECHTEN.
 * De namen in het rapport zijn leesbaar ('PDOK BAG WFS (bag:pand)'); RECHTEN
 * is per bron gesleuteld. Deze tabel is de enige plek waar die twee elkaar
 * raken, en een onbekende bronnaam is een BEVINDING en geen stilte.
 */
export const BRONSLEUTEL = [
  [/3dbag/i, 'drie_d_bag'],
  [/pvgis/i, 'pvgis'],
  [/bag wfs|bag:pand|bag:verblijfsobject|basisregistratie adressen/i, 'pdok_bag_wfs'],
  [/locatieserver/i, 'pdok_locatieserver'],
  [/bestuurlijke gebieden/i, 'bestuurlijke_gebieden'],
  /* VOOR de algemene cbs-regel. 'CBS Gebiedsindelingen' zou anders op `cbs`
     uitkomen — de OData-statistiektabellen — en dan stond er de verkeerde
     licentie onder een kaartlaag. Volgorde is hier betekenis. */
  [/gebiedsindelingen/i, 'cbs_gebiedsindelingen'],
  [/\bcbs\b/i, 'cbs'],
  [/netbeheerder/i, 'netbeheerder_register'],
  [/projectregister/i, 'projecten_eigen'],
  /* De wetgevingsmodule noemt de regeling bij naam met het achtervoegsel
     '(wetgeving, …)'. Dat achtervoegsel is de sleutel: zonder vaste vorm zou
     elke nieuwe regeling een eigen patroon vragen. */
  [/\(wetgeving,/i, 'wetten_overheid'],
  /* NA de wetgevingsregel, en dat is geen smaakkwestie.
     De initiatievenmodule noemt haar bron per publicatie: 'KOOP SRU
     (officiële publicaties, Gemeenteblad)'. Zonder dit patroon herkent L1 die
     naam niet en weigert hij ELK document waarin een initiatief staat —
     gemeten op Twenterand.

     Maar de wetgevingsmodule schrijft 'Besluit activiteiten leefomgeving
     (wetgeving, geraadpleegd via KOOP)', en daar staat het woord KOOP óók in.
     Stond dit patroon ervóór, dan kreeg de wettekst de licentie van de
     bekendmakingen in plaats van die van wetten.overheid.nl. Dat is precies
     gebeurd toen dit patroon werd toegevoegd, en het is hier gemeten: vijf
     wetgevingsbronnen in 23 rapportages sloegen om naar koop_sru.

     BRONSLEUTEL wordt op volgorde doorlopen en de eerste treffer wint. Een
     specifieker patroon hoort dus eerder. */
  [/\bkoop\b|repository\.overheid\.nl|officiële (publicaties|bekendmakingen)/i, 'koop_sru'],
  [/\brvo\b|sprila/i, 'rvo_subsidies'],
  [/ep-online/i, 'ep_online'],
  [/capaciteitskaart/i, 'capaciteitskaart'],
  [/ibis/i, 'ibis'],
  /* Gegevens die de AANVRAGER zelf heeft aangeleverd. Die horen niet in
     RECHTEN: het gebruiksrecht volgt uit het aanleveren zelf en niet uit een
     licentie van een registerhouder, en een post in RECHTEN zou dode
     configuratie zijn — wie daar `klantrapport: false` zet, verandert niets,
     want L1 slaat elke sleutel met een onderstreep over.

     De objectlijst van een portefeuillerapportage valt hieronder. Wat NIET
     hieronder valt, is een gegeven dat wij bij een register hebben opgehaald
     omdat de klant ons het adres gaf: dat is een registergegeven en draagt de
     licentie van dat register. */
  [/door u opgegeven|door de aanvrager|uw objectlijst|objectlijst van/i, '_gebruiker'],
  /* EIGEN REDENERING. Een aanname, een berekening of een BEOORDELING van
     Vibe Energy zelf. Daar rust geen recht van een derde op, en de bron is
     navolgbaar omdat de redenering in het document staat.
     `eigen beoordeling` is er bijgekomen toen de kansenmatrix uitsluitingen
     ging tonen: "dit hoeft u niet" is geen meting en geen berekening maar
     ons oordeel, en dat hoort als zodanig benoemd te worden. */
  [/aanname van vibe|berekend uit de stappen|eigen berekening|eigen beoordeling van vibe/i, '_eigen'],
];

export function sleutelVoor(bronnaam) {
  const n = String(bronnaam || '');
  for (const [patroon, sleutel] of BRONSLEUTEL) if (patroon.test(n)) return sleutel;
  return null;
}

/** Elke bronnaam die in het rapportobject een WAARDE draagt, met vindplaats. */
export function gebruikteBronnen(rapport) {
  const uit = [];
  const duw = (bron, waar) => { if (bron) uit.push({ bron: String(bron), waar }); };
  for (const m of rapport.modules || []) {
    if (m.status === MODULESTATUS.LEEG) continue; // een lege module draagt geen waarde
    for (const [i, b] of (m.blokken || []).entries()) {
      for (const r of b.regels || []) duw(r.bron, `${m.sleutel}.blok${i}.${r.label}`);
      for (const s of b.stappen || []) if (s.getal != null) duw(s.bron, `${m.sleutel}.blok${i}.${s.wat}`);
      /* Een tabelvoet of een cases-blok draagt zijn bron in de modulelijst;
         die nemen wij mee via `m.bronnen`. */
    }
    for (const b of m.bronnen || []) duw(b, `${m.sleutel}.bronnen`);
  }
  return uit;
}

/** Alle tekst van het gerenderde document, voor de creditcontrole. */
function documenttekst(html) {
  return String(html || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ');
}

/**
 * Toetst een rapportobject plus het gerenderde document.
 * @param {object} rapport
 * @param {string} html  het gerenderde document; zonder dit kan L3 niet draaien
 * @returns {{ok: boolean, bevindingen: Array, bronnen: string[]}}
 */
export function toetsLicenties(rapport, html = null) {
  const bevindingen = [];
  const gebruikt = gebruikteBronnen(rapport);
  const perSleutel = new Map();

  /* ---- L1 · kent RECHTEN deze bron? ---- */
  for (const { bron, waar } of gebruikt) {
    const sleutel = sleutelVoor(bron);
    if (!sleutel) {
      bevindingen.push({
        code: 'L1', ernst: 'BLOKKEREND', bron, waar,
        waarom: 'deze bron staat niet in RECHTEN, dus zijn gebruiksrecht is niet vastgelegd',
      });
      continue;
    }
    if (sleutel.startsWith('_')) continue; // eigen gegeven of gebruikersinvoer
    if (!perSleutel.has(sleutel)) perSleutel.set(sleutel, []);
    perSleutel.get(sleutel).push(waar);
  }

  /* ---- L2 · mag deze bron in een klantrapport? ---- */
  for (const [sleutel, plekken] of perSleutel) {
    const r = RECHTEN[sleutel];
    if (!r) {
      bevindingen.push({
        code: 'L1', ernst: 'BLOKKEREND', bron: sleutel, waar: plekken[0],
        waarom: `BRONSLEUTEL wijst naar '${sleutel}' maar dat staat niet in RECHTEN`,
      });
      continue;
    }
    if (!r.klantrapport) {
      bevindingen.push({
        code: 'L2', ernst: 'BLOKKEREND', bron: sleutel, waar: plekken.join(', '),
        waarom: `deze bron staat op klantrapport: false — ${r.licentie}`,
      });
    }
  }

  /* ---- L3 · staat de verplichte bronvermelding in het DOCUMENT? ---- */
  if (html !== null) {
    const tekst = documenttekst(html);
    for (const [sleutel, plekken] of perSleutel) {
      const r = RECHTEN[sleutel];
      const credit = r?.credit_print || r?.credit;
      if (!credit) continue;
      /* De kern van de creditregel, zonder leestekens die in HTML anders
         kunnen zijn gecodeerd. Een credit die half klopt is geen credit. */
      const kern = credit.split(/\s+[—-]\s+/)[0].trim();
      if (!tekst.includes(kern)) {
        bevindingen.push({
          code: 'L3', ernst: 'BLOKKEREND', bron: sleutel, waar: plekken.join(', '),
          waarom: `de verplichte bronvermelding "${kern}" staat niet in het document, ` +
            'terwijl gegevens van deze bron er wel in staan',
        });
      }
    }
  }

  return {
    ok: bevindingen.length === 0,
    bevindingen,
    bronnen: [...perSleutel.keys()].sort(),
    getoetst: gebruikt.length,
  };
}
