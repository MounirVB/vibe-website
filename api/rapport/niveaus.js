/* ============================================================================
   DE NIVEAUKETEN — VAN RAPPORTAGE NAAR LEAD NAAR ANALYSE NAAR BUSINESSCASE
   ----------------------------------------------------------------------------
   §9 van de Final Completion-opdracht vraagt deze keten letterlijk:

     "Niveau 1 → commerciële lead → uitnodiging voor aanvullende gegevens →
      niveau 2 → technische analyse → niveau 3 → offertevoorbereiding."

   met elf dingen die ondersteund moeten worden: unieke leadidentificatie,
   rapportagehistorie, versiebeheer, aanvullende gegevensverzameling,
   commerciële status, toegewezen medewerker, vervolgacties, documentuploads,
   technische review, financiële review en offertevoorbereiding.

   ───────────────── WAT HIER WEL EN NIET WORDT GEBOUWD ───────────────────────
   NIET: een tweede opslag. `api/rapport/opslag.js` bewaart al een dossier per
   `rapport_id`, met een status, een vervaldatum, de aanvraag, de modules en de
   dataversie. Deze laag hangt het niveauDOSSIER aan dat bestaande dossier.

   NIET: een tweede statusmachine voor de rapportage. `opslag.STATUS` gaat over
   de RAPPORTAGE (in behandeling, gereed, onvoldoende data, mislukt). De
   commerciële status gaat over het GESPREK, en dat is iets anders — een
   rapportage kan GEREED zijn terwijl het gesprek nog op WACHT_OP_GEGEVENS
   staat. Twee statussen die je in één veld propt, verliezen beide hun
   betekenis.

   NIET: een eigen validatie van de gegevens. `scripts/rapport/niveaus.mjs`
   doet dat, en die laag is 23 keer getoetst.

   WEL: de overgangen, de historie en de onomkeerbaarheid.

   ───────────────── DE DRIE REGELS VAN DEZE LAAG ─────────────────────────────
   1. EEN OVERGANG DIE NIET MAG, GEBEURT NIET. `mag()` is de enige poort en
      hij weigert met de reden. Geen enkele route zet een status rechtstreeks.

   2. DE HISTORIE GAAT NOOIT WEG. Elke overgang komt in `historie` met tijd,
      van, naar en door wie. Een dossier dat zijn verloop weggooit, is bij een
      klacht niets waard — en het is precies het dossier dat je dan nodig hebt.

   3. EEN AANGELEVERD GEGEVEN WORDT NOOIT OVERSCHREVEN. Een tweede opgave komt
      als NIEUWE VERSIE naast de eerste, met beide tijden. Gemeten belang: wie
      zijn jaarverbruik corrigeert van 48.000 naar 480.000 verandert de hele
      businesscase, en dan moet navraagbaar zijn welke versie onder welk
      bedrag lag.
   ========================================================================== */
import { stand, voortgang, valideer, NIVEAU, NIVEAULABEL } from '../../scripts/rapport/niveaus.mjs';

/* ============================================================================
   DE COMMERCIËLE STATUS — OVER HET GESPREK, NIET OVER DE RAPPORTAGE
   ========================================================================== */
export const GESPREK = Object.freeze({
  RAPPORTAGE_VERSTREKT: 'RAPPORTAGE_VERSTREKT',
  UITGENODIGD_VOOR_GEGEVENS: 'UITGENODIGD_VOOR_GEGEVENS',
  GEGEVENS_ONTVANGEN: 'GEGEVENS_ONTVANGEN',
  ANALYSE_GEREED: 'ANALYSE_GEREED',
  BUSINESSCASE_GEREED: 'BUSINESSCASE_GEREED',
  OFFERTE_IN_VOORBEREIDING: 'OFFERTE_IN_VOORBEREIDING',
  AFGEROND: 'AFGEROND',
  AFGEWEZEN: 'AFGEWEZEN',
});

/* ============================================================================
   DE TOEGESTANE OVERGANGEN
   ----------------------------------------------------------------------------
   Als tabel en niet als reeks ifs, want een tabel is te lezen en een reeks ifs
   is te vergeten. Elke overgang draagt zijn VOORWAARDE: wat er waar moet zijn
   voordat hij mag.

   TERUGGAAN MAG, en dat is met opzet. Een lead die gegevens aanlevert en
   daarna een correctie stuurt, gaat van GEGEVENS_ONTVANGEN terug naar
   UITGENODIGD_VOOR_GEGEVENS — en een keten die alleen vooruit kan, dwingt een
   verkoper om een tweede dossier aan te maken. Dan is de attributie weg.
   ========================================================================== */
export const OVERGANGEN = {
  [GESPREK.RAPPORTAGE_VERSTREKT]: [
    { naar: GESPREK.UITGENODIGD_VOOR_GEGEVENS, voorwaarde: null },
    { naar: GESPREK.AFGEWEZEN, voorwaarde: null },
  ],
  [GESPREK.UITGENODIGD_VOOR_GEGEVENS]: [
    {
      naar: GESPREK.GEGEVENS_ONTVANGEN,
      voorwaarde: (d) => (Object.keys(d.gegevens || {}).length > 0
        ? null
        : 'er is nog geen enkel gegeven aangeleverd'),
    },
    { naar: GESPREK.AFGEWEZEN, voorwaarde: null },
  ],
  [GESPREK.GEGEVENS_ONTVANGEN]: [
    { naar: GESPREK.UITGENODIGD_VOOR_GEGEVENS, voorwaarde: null },
    {
      naar: GESPREK.ANALYSE_GEREED,
      voorwaarde: (d) => (d.hoogste_niveau >= NIVEAU.VERDIEPING
        ? null
        : `niveau ${NIVEAU.VERDIEPING} is nog niet haalbaar; er ontbreken nog gegevens`),
    },
    { naar: GESPREK.AFGEWEZEN, voorwaarde: null },
  ],
  [GESPREK.ANALYSE_GEREED]: [
    { naar: GESPREK.UITGENODIGD_VOOR_GEGEVENS, voorwaarde: null },
    {
      naar: GESPREK.BUSINESSCASE_GEREED,
      voorwaarde: (d) => (d.businesscase ? null : 'er is nog geen businesscase vastgelegd'),
    },
    { naar: GESPREK.AFGEWEZEN, voorwaarde: null },
  ],
  [GESPREK.BUSINESSCASE_GEREED]: [
    {
      naar: GESPREK.OFFERTE_IN_VOORBEREIDING,
      /* MENSELIJKE GOEDKEURING BLIJFT — §10 is daarover expliciet. Een
         businesscase wordt nooit automatisch een offerte: er moet een naam
         aan hangen van wie dat besluit neemt. */
      voorwaarde: (d) => (d.technische_review?.door && d.financiele_review?.door
        ? null
        : 'een offerte vraagt een technische EN een financiële review, elk met de naam van wie hem deed'),
    },
    { naar: GESPREK.ANALYSE_GEREED, voorwaarde: null },
    { naar: GESPREK.AFGEWEZEN, voorwaarde: null },
  ],
  [GESPREK.OFFERTE_IN_VOORBEREIDING]: [
    { naar: GESPREK.AFGEROND, voorwaarde: null },
    { naar: GESPREK.BUSINESSCASE_GEREED, voorwaarde: null },
    { naar: GESPREK.AFGEWEZEN, voorwaarde: null },
  ],
  /* EINDSTANDEN. Een afgerond of afgewezen gesprek gaat niet verder; wie
     opnieuw begint, begint een nieuw dossier — en dat is de bedoeling, want
     anders is niet te zien hoeveel gesprekken er werkelijk zijn geweest. */
  [GESPREK.AFGEROND]: [],
  [GESPREK.AFGEWEZEN]: [],
};

/** Een leeg niveaudossier, zoals het bij een nieuwe rapportage hoort. */
export function nieuwDossier({ rapport_id, nu = Date.now() } = {}) {
  return {
    rapport_id,
    gesprek: GESPREK.RAPPORTAGE_VERSTREKT,
    niveau: NIVEAU.EERSTE_ANALYSE,
    gegevens: {},
    versies: {},
    uploads: [],
    businesscase: null,
    technische_review: null,
    financiele_review: null,
    toegewezen_aan: null,
    vervolgactie: null,
    historie: [{
      op: new Date(nu).toISOString(),
      naar: GESPREK.RAPPORTAGE_VERSTREKT,
      door: 'de keten',
      waarom: 'de rapportage is verstrekt',
    }],
  };
}

/* ============================================================================
   HET AFGELEIDE NIVEAU HOORT NIET IN HET DOSSIER
   ----------------------------------------------------------------------------
   GEMETEN VAL, in mijn eigen eerste versie. De voorwaarde van
   GEGEVENS_ONTVANGEN → ANALYSE_GEREED las `d.hoogste_niveau`, en dat veld
   staat NIET in het dossier: het volgt uit de aangeleverde gegevens. In de
   proefloop moest ik het met de hand zetten (`d.hoogste_niveau = s.niveau`),
   en een aanroeper die dat vergeet, krijgt `undefined >= 2` — dus `false` —
   en daarmee een weigering met een reden die niet klopt.

   Een voorwaarde die van een veld afhangt dat de aanroeper moet onderhouden,
   is een voorwaarde die op een dag stil het verkeerde antwoord geeft. Daarom
   REKENT deze laag het niveau zelf uit, uit de enige bron die het kan weten:
   de aangeleverde gegevens.
   ========================================================================== */
function metAfgeleidNiveau(dossier, { rapport = null, kwalificatie = null } = {}) {
  const s = stand({
    aangeleverd: dossier.gegevens || {},
    rapport, kwalificatie,
    doelniveau: NIVEAU.BUSINESSCASE,
  });
  return { ...dossier, hoogste_niveau: s.hoogste_niveau, _stand: s };
}

/** Mag deze overgang, en zo niet: waarom niet. */
export function mag(ruwDossier, naar, { rapport = null, kwalificatie = null } = {}) {
  const dossier = metAfgeleidNiveau(ruwDossier, { rapport, kwalificatie });
  const van = dossier?.gesprek;
  if (!Object.hasOwn(GESPREK, String(naar))) {
    return { ok: false, waarom: `'${naar}' is geen bekende gesprekstatus` };
  }
  if (!van || !Object.hasOwn(OVERGANGEN, van)) {
    return { ok: false, waarom: `het dossier staat op '${van}', en dat is geen bekende stand` };
  }
  const toegestaan = OVERGANGEN[van] || [];
  if (!toegestaan.length) {
    return { ok: false, waarom: `'${van}' is een eindstand; een nieuw gesprek is een nieuw dossier` };
  }
  const regel = toegestaan.find((t) => t.naar === naar);
  if (!regel) {
    return {
      ok: false,
      waarom: `van '${van}' kan het gesprek naar ${toegestaan.map((t) => t.naar).join(' of ')}, niet naar '${naar}'`,
    };
  }
  if (regel.voorwaarde) {
    const bezwaar = regel.voorwaarde(dossier);
    if (bezwaar) return { ok: false, waarom: bezwaar };
  }
  return { ok: true };
}

/** Zet het gesprek een stap verder, of weiger met de reden. */
export function verzet(dossier, naar, {
  door, waarom = null, nu = Date.now(), rapport = null, kwalificatie = null,
} = {}) {
  if (!door || String(door).trim().length < 2) {
    /* EEN OVERGANG ZONDER NAAM IS NIET TE VERANTWOORDEN. Bij een klacht is de
       eerste vraag wie wat wanneer heeft besloten. */
    return { ok: false, waarom: 'een overgang hoort een naam te dragen: wie zet hem? `door` is verplicht' };
  }
  const p = mag(dossier, naar, { rapport, kwalificatie });
  if (!p.ok) return p;

  const uit = {
    ...dossier,
    gesprek: naar,
    historie: [...(dossier.historie || []), {
      op: new Date(nu).toISOString(),
      van: dossier.gesprek, naar, door, waarom,
    }],
  };
  return { ok: true, dossier: uit };
}

/**
 * Een gegeven aanleveren. Nooit overschrijven: een nieuwe versie ernaast.
 *
 * §9 vraagt versiebeheer, en dit is waar het toe doet. Wie zijn jaarverbruik
 * corrigeert van 48.000 naar 480.000 kWh verandert de hele businesscase, en
 * dan moet navraagbaar zijn welke versie onder welk bedrag lag.
 */
export function leverAan(dossier, sleutel, waarde, { door = 'de aanvrager', nu = Date.now() } = {}) {
  const v = valideer(sleutel, waarde);
  if (!v.ok) return { ok: false, waarom: v.waarom, sleutel };
  if (v.leeg) return { ok: false, waarom: 'een leeg gegeven aanleveren verandert niets', sleutel };

  const eerder = dossier.versies?.[sleutel] || [];
  const versie = {
    nummer: eerder.length + 1,
    op: new Date(nu).toISOString(),
    door,
    waarde: v.waarde,
    markering: v.markering || null,
  };
  return {
    ok: true,
    vervangt: eerder.length ? eerder[eerder.length - 1].nummer : null,
    dossier: {
      ...dossier,
      gegevens: { ...dossier.gegevens, [sleutel]: waarde },
      versies: { ...dossier.versies, [sleutel]: [...eerder, versie] },
    },
    uitkomst: v,
  };
}

/**
 * De volledige stand van dit dossier: wat is er, wat kan er, wat ontbreekt.
 *
 * Dit is het antwoord dat een verkoper en de aanvrager beide nodig hebben, en
 * met opzet hetzelfde antwoord: wat de klant ziet als "nog aan te leveren" is
 * wat de verkoper ziet als "nog op te halen".
 */
export function dossierstand(dossier, { rapport = null, kwalificatie = null } = {}) {
  const s = stand({
    aangeleverd: dossier.gegevens || {},
    rapport, kwalificatie,
    doelniveau: NIVEAU.BUSINESSCASE,
  });
  const vg = voortgang(s);
  const volgende = (OVERGANGEN[dossier.gesprek] || []).map((t) => {
    const p = mag(dossier, t.naar, { rapport, kwalificatie });
    return { naar: t.naar, kan: p.ok, waarom: p.ok ? null : p.waarom };
  });

  return {
    rapport_id: dossier.rapport_id,
    gesprek: dossier.gesprek,
    niveau: s.hoogste_niveau,
    niveaulabel: NIVEAULABEL[s.hoogste_niveau],
    voortgang: vg,
    nog_nodig: s.nog_nodig,
    aanvullend: s.aanvullend,
    ontsluit_nog: s.ontsluit_nog,
    fouten: s.fouten,
    markeringen: s.markeringen,
    toegewezen_aan: dossier.toegewezen_aan || null,
    vervolgactie: dossier.vervolgactie || null,
    heeft_businesscase: Boolean(dossier.businesscase),
    reviews: {
      technisch: dossier.technische_review || null,
      financieel: dossier.financiele_review || null,
    },
    volgende_stappen: volgende,
    historie: dossier.historie || [],
    /* HET AANTAL VERSIES PER GEGEVEN, niet de versies zelf: die kunnen
       bedrijfsgevoelige getallen dragen en horen niet in een overzicht dat
       breed wordt gelezen. */
    versies: Object.fromEntries(
      Object.entries(dossier.versies || {}).map(([k, v]) => [k, v.length]),
    ),
  };
}

/** Een review vastleggen. Zonder naam geen review. */
export function legReviewVast(dossier, soort, { door, bevinding = null, akkoord = false, nu = Date.now() } = {}) {
  if (!['technisch', 'financieel'].includes(soort)) {
    return { ok: false, waarom: `'${soort}' is geen reviewsoort; bekend zijn technisch en financieel` };
  }
  if (!door || String(door).trim().length < 2) {
    return { ok: false, waarom: 'een review hoort een naam te dragen; anders is hij niet te verantwoorden' };
  }
  const veld = soort === 'technisch' ? 'technische_review' : 'financiele_review';
  return {
    ok: true,
    dossier: {
      ...dossier,
      [veld]: { door, bevinding, akkoord: Boolean(akkoord), op: new Date(nu).toISOString() },
    },
  };
}
