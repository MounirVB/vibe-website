/* ============================================================================
   LEADMAPPING — van een rapportage naar een lead met herkomst per veld
   ----------------------------------------------------------------------------
   Requirement CRM-02 vraagt zestien verrijkingskenmerken; CRM-03 vraagt dat
   ELK leadveld zijn herkomstklasse draagt. Die twee horen bij elkaar: een
   verrijkt veld zonder herkomst is een bewering, en een verkoper die niet ziet
   of een getal gemeten of afgeleid is, gaat het verkeerd gebruiken.

   DAAROM DRAAGT ELK VELD DRIE DINGEN: de waarde, de herkomstklasse en de bron.
   Dat is precies hetzelfde contract als in een rapportage — het is dezelfde
   waarheid, alleen voor een ander publiek.

   WAT HIER NIET IN ZIT: een score. Leadscoring is CRM-04 en vraagt een
   transparant model dat de directie moet vaststellen; een score verzinnen zou
   precies het soort zwarte doos zijn dat die requirement verbiedt. Wat hier
   wél staat, is de SIGNAALLIJST waarop een score later gebouwd kan worden.
   ========================================================================== */
import { HERKOMSTKLASSE, LEADSTATUS } from '../../scripts/rapport/contracten.mjs';

const V = (waarde, herkomst, bron) => (
  waarde === null || waarde === undefined || waarde === ''
    ? null
    : { waarde, herkomst, bron: bron || null }
);

/**
 * Bouwt een lead uit een rapportage.
 * @returns {{rapport_id, status, titel, velden: Record<string, {waarde, herkomst, bron}>, signalen: string[]}}
 */
export function naarLead({ rapport_id, aanvraag, contact, rapport, correlatie }) {
  const F = HERKOMSTKLASSE.VASTGESTELD_FEIT;
  const G = HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT;
  const A = HERKOMSTKLASSE.AFGELEID;
  const B = HERKOMSTKLASSE.BEREKEND;
  const I = HERKOMSTKLASSE.INDICATIEVE_SCHATTING;

  const mod = (sleutel) => (rapport?.modules || []).find((m) => m.sleutel === sleutel);
  const regelsVan = (sleutel) => (mod(sleutel)?.blokken || []).flatMap((b) => b.regels || []);
  const regel = (sleutel, patroon) => regelsVan(sleutel).find((r) => patroon.test(r.label || ''));

  const gebouw = regel('gebouwkenmerken', /bouwjaar/i);
  const doel = regel('gebouwkenmerken', /gebruiksdoel/i);
  const opp = regel('gebouwkenmerken', /^oppervlakte/i);
  const dak = regel('dak', /dakoppervlak totaal|plat dakdeel/i);
  const nb = regelsVan('netbeheerder')[0];

  const rekenstap = (mod('dak')?.blokken || []).find((b) => b.soort === 'rekenstap');
  const opbrengst = rekenstap?.stappen?.[rekenstap.stappen.length - 1];

  const velden = {
    /* 1–4 · wie en waarvandaan */
    naam: V(contact?.naam, G),
    email: V(contact?.email, G),
    telefoon: V(contact?.telefoon, G),
    organisatie: V(contact?.organisatie, G),

    /* 5–8 · wat is aangevraagd */
    rapportagetype: V(aanvraag?.vastgoedtype, G),
    aanvragersrol: V(aanvraag?.rol, G),
    doelstelling: V(aanvraag?.doelstelling, G),
    rapportnummer: V(rapport?.dataversie, F, 'Vibe Report Engine'),

    /* 9–12 · waar gaat het over */
    adres: V(rapport?.adres?.adresregel, F, 'BAG'),
    gemeente: V(rapport?.gemeente?.naam, F, 'Bestuurlijke Gebieden, Kadaster'),
    provincie: V(rapport?.gemeente?.provincie, F, 'Bestuurlijke Gebieden, Kadaster'),
    bag_pand: V(rapport?.pand_id, F, 'BAG'),

    /* 13–16 · wat weten wij van het object */
    bouwjaar: V(gebouw?.waarde, F, gebouw?.bron),
    gebruiksdoel: V(doel?.waarde, F, doel?.bron),
    oppervlakte: V(opp?.waarde, F, opp?.bron),
    netbeheerder: V(nb?.waarde, A, nb?.bron),

    /* aanvullend — alleen wanneer de rapportage ze werkelijk draagt */
    dakoppervlak: V(dak?.waarde, F, dak?.bron),
    opbrengstindicatie: V(opbrengst?.getal, I, 'eigen berekening op basis van PVGIS'),
    matchkwaliteit: V(rapport?.matchkwaliteit, B, 'adresmatch'),
    correlatie: V(correlatie, F, 'API'),
  };

  /* De SIGNALEN waarop later een transparante score gebouwd kan worden. Elk
     signaal is een vaststelling, geen gewicht — het gewicht is een
     directiebesluit (CRM-04). */
  const signalen = [];
  const m = (s) => mod(s)?.status;
  if (m('dak') === 'GEREED') signalen.push('dak_toerekenbaar');
  if (m('dak') === 'GEWEIGERD') signalen.push('dak_niet_toerekenbaar_collectief');
  if (opbrengst?.getal) signalen.push('opbrengstindicatie_beschikbaar');
  if (/kantoor/i.test(String(doel?.waarde || ''))) signalen.push('kantoorfunctie_labelplicht');
  if (rapport?.matchkwaliteit === 'B') signalen.push('adres_niet_eenduidig');
  if (m('praktijkcases') === 'GEREED') signalen.push('referentie_in_de_buurt');
  if (aanvraag?.rol && ['vve_bestuurder', 'corporatie', 'parkmanager', 'gemeente'].includes(aanvraag.rol)) {
    signalen.push('collectieve_beslisser');
  }
  if (rapport?.status === 'ONVOLDOENDE_DATA') signalen.push('onvoldoende_data');

  return {
    rapport_id,
    status: LEADSTATUS[0], // RAPPORTAGE_AANGEVRAAGD
    titel: rapport?.titel || null,
    velden: Object.fromEntries(Object.entries(velden).filter(([, v]) => v !== null)),
    signalen,
    bron: 'rapportage-aanvraag',
  };
}

/** De volgende geldige statusovergangen. Een lead springt geen fasen over. */
export function volgendeStatussen(huidig) {
  const i = LEADSTATUS.indexOf(huidig);
  if (i === -1) return [];
  /* Vooruit naar de volgende fase, of blijven staan. Teruggaan mag ook: een
     gekwalificeerde lead die afhaakt, is geen gewonnen opdracht. */
  return LEADSTATUS.filter((_, j) => j <= i + 1);
}

export function magOvergaan(van, naar) {
  return volgendeStatussen(van).includes(naar);
}
