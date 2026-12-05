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
import { stand, voortgang, valideer, ALLE_GEGEVENS, NIVEAU } from '../../scripts/rapport/niveaus.mjs';
import { staatAan, weigering, vlagdefinitie } from '../../scripts/vlaggen.mjs';

/* ============================================================================
   DE GEGEVENSSLEUTELS, ÉÉN KEER AFGELEID UIT HET REGISTER
   ----------------------------------------------------------------------------
   GEMETEN VAL, en een eerdere ronde liep er zelf in: `GEGEVENS` is een ARRAY
   van zeventien objecten met een `sleutel`, geen object dat op die sleutel is
   geïndexeerd. `sleutel in GEGEVENS` is bij een array een INDEX-test, dus
   'aansluiting' kwam er nooit door en de foutmelding bood de lezer de keuze
   uit "0" tot "16".

   DEZE VERZAMELING STOND IN `intern-niveaus.js`, en sinds er ook een PUBLIEKE
   schrijfingang is (`POST /r/:id/gegeven`) hebben twee routers hem nodig. Hij
   staat daarom hier, bij de gedeelde niveaulaag, in plaats van dat de publieke
   router de interne importeert of — erger — zijn eigen lijst aflegt. Twee
   lijsten lopen uiteen zodra er een gegeven bijkomt, en dan neemt de ene weg
   iets aan wat de andere weigert. `intern-niveaus.js` voert hem door, zodat
   bestaande lezers niets merken.

   EN DAT IS PRECIES GEBEURD, GEMETEN OP 5 DECEMBER 2026 (FA §15). Hier stond
   `GEGEVENS` — de zeventien INDIVIDUELE posten van §8. Met de collectieve
   gegevensset erbij weigerden beide schrijfroutes elk collectief gegeven met
   HTTP 422 en "'deelnemers' is geen bekende gegevenssoort", terwijl
   `valideer()` hem wél kent. De waarschuwing in de alinea hierboven is dus
   geen hypothese: zij is één keer in vervulling gegaan, in dezelfde ronde
   waarin zij werd geschreven.

   `ALLE_GEGEVENS` IS DE UNIE en niet de collectieve set. Een pandaanvraag kan
   daarmee ook een collectieve sleutel AANLEVEREN; die vervult vervolgens niets,
   want `stand()` rekent alleen met de set van de entiteit. Dat is met opzet de
   slappere grendel van de twee: zou deze route op de entiteit filteren, dan
   viel een correctie om op een dossier waarvan het vastgoedtype niet te lezen
   is — en dan verliest de aanvrager zijn opgave door een leesprobleem aan onze
   kant. De grendel die ertoe doet, zit in de niveaubepaling.
   ========================================================================== */
export const GEGEVENSSLEUTELS = new Set(ALLE_GEGEVENS.map((g) => g.sleutel));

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
  /* DE TWEE COMMERCIËLE UITKOMSTEN, en zij zijn niet hetzelfde als AFGEROND.
     GEMETEN GAT (G-231c2ac1): §54 eindigt de keten bij GEWONNEN OPDRACHTEN, en
     die stand bestond niet. `scripts/seo/analytics/keten.mjs` noemde AFGEROND
     zelf "de dichtstbijzijnde stand bij gewonnen opdracht" en
     `samenvoeging.mjs` telde het als `afgeronde_gesprekken`. Dat was eerlijk
     benoemd en toch het verkeerde getal: een gesprek dat netjes is dichtgezet
     zonder dat er iets is verkocht, is óók afgerond.

     GEWONNEN draagt een OPDRACHTWAARDE. Zonder bedrag is 'gewonnen' een vinkje
     en niet de meting waar §54 om vraagt. */
  GEWONNEN: 'GEWONNEN',
  VERLOREN: 'VERLOREN',
  /* AFGEROND BLIJFT BESTAAN. §5 verbiedt het weghalen van bestaande
     functionaliteit, en opgeslagen dossiers staan erop. Hij betekent wat hij
     altijd betekende: het gesprek is dichtgezet. Wat hij NIET meer hoeft te
     betekenen, is 'gewonnen'. */
  AFGEROND: 'AFGEROND',
  AFGEWEZEN: 'AFGEWEZEN',
});

/* ============================================================================
   DE TWEE UITKOMSTSOORTEN — AFGELEID UIT GESPREK EN NIET ERNAAST OPGESCHREVEN
   ----------------------------------------------------------------------------
   Een tweede lijst met dezelfde namen loopt uiteen zodra er een uitkomst
   bijkomt, en dan aanvaardt `legUitkomstVast()` iets waar de overgangstabel
   geen stand voor heeft.
   ========================================================================== */
export const UITKOMST = Object.freeze({
  GEWONNEN: GESPREK.GEWONNEN,
  VERLOREN: GESPREK.VERLOREN,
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
    /* DE TWEE COMMERCIËLE UITKOMSTEN EISEN EEN VASTGELEGDE UITKOMST, en langs
       dezelfde vorm als de offerte zijn twee reviews eist: eerst vastleggen
       (`legUitkomstVast()`), dan verzetten. Een route die de stand rechtstreeks
       zou zetten, zou de enige poort omzeilen. */
    {
      naar: GESPREK.GEWONNEN,
      voorwaarde: (d) => {
        const u = d.uitkomst;
        if (!u || u.soort !== UITKOMST.GEWONNEN) {
          return 'een gewonnen opdracht vraagt een vastgelegde uitkomst met een opdrachtwaarde; '
            + 'leg hem eerst vast met legUitkomstVast()';
        }
        if (!Number.isFinite(u.opdrachtwaarde_excl) || u.opdrachtwaarde_excl <= 0) {
          return 'de vastgelegde uitkomst draagt geen bruikbare opdrachtwaarde';
        }
        return null;
      },
    },
    {
      naar: GESPREK.VERLOREN,
      voorwaarde: (d) => (d.uitkomst?.soort === UITKOMST.VERLOREN
        ? null
        : 'een verloren opdracht vraagt een vastgelegde uitkomst met een reden; '
          + 'zonder reden is de trechter niet te verklaren'),
    },
    { naar: GESPREK.AFGEROND, voorwaarde: null },
    { naar: GESPREK.BUSINESSCASE_GEREED, voorwaarde: null },
    { naar: GESPREK.AFGEWEZEN, voorwaarde: null },
  ],
  /* EINDSTANDEN. Een gewonnen, verloren, afgerond of afgewezen gesprek gaat
     niet verder; wie opnieuw begint, begint een nieuw dossier — en dat is de
     bedoeling, want anders is niet te zien hoeveel gesprekken er werkelijk
     zijn geweest. */
  [GESPREK.GEWONNEN]: [],
  [GESPREK.VERLOREN]: [],
  [GESPREK.AFGEROND]: [],
  [GESPREK.AFGEWEZEN]: [],
};

/* ============================================================================
   DE VOORWAARDE IN WOORDEN — EN DE VOORWAARDE ZEGT HET ZELF
   ----------------------------------------------------------------------------
   GEMETEN GAT (G-1d702c1d). De overgangstabel gaat over HTTP naar het
   beheerscherm, en `res.json()` laat een functie stil vallen. Vier van de
   zestien overgangen dragen hun voorwaarde als FUNCTIE; die vier kwamen op het
   scherm dus terecht als 'geen voorwaarde' — bij precies de vier overgangen
   die er wél een hebben. Gemeten op de oude code: zestien overgangen, vier
   voorwaardefuncties in de bron, NUL voorwaarden na serialisatie.

   WAAROM HIER GEEN TWEEDE BESCHRIJVING STAAT. De makkelijke reparatie is een
   `eis: '…'` naast de functie. Dat is een toelichting die binnen één wijziging
   gaat afwijken van wat de functie werkelijk weigert — en een tabel die het
   verkeerde belooft, is erger dan een tabel die niets belooft.

   DE VOORWAARDE WORDT DAAROM GEËVALUEERD OP EEN LEEG DOSSIER, en haar eigen
   bezwaartekst IS de tekst. Alle vier voorwaarden zijn zo gebouwd dat zij op
   een leeg dossier precies hun eis uitspreken ('er is nog geen enkel gegeven
   aangeleverd', 'er is nog geen businesscase vastgelegd', …). Dat is geen
   toeval maar de vorm die `mag()` al afdwingt: een voorwaarde geeft `null` of
   een reden.

   EEN VOORWAARDE DIE OMVALT GEEFT GEEN `null`. Zou een toekomstige voorwaarde
   op een leeg dossier gooien, dan is het antwoord een zichtbare melding en niet
   'geen voorwaarde': een afwezige waarde mag nooit als waarde lezen.
   ========================================================================== */
export function voorwaardeTekst(overgang) {
  const v = overgang?.voorwaarde;
  if (v === null || v === undefined) return null;
  if (typeof v === 'string') return v.trim() ? v : null;
  if (typeof v !== 'function') return null;
  try {
    /* HET LEGE DOSSIER EN NIET EEN VERZONNEN DOSSIER. Wie hier een gevulde
       nabootsing zou meegeven, krijgt `null` terug — en dan adverteert de tabel
       'geen voorwaarde' bij een overgang die er een heeft. */
    const bezwaar = v({});
    if (typeof bezwaar === 'string' && bezwaar.trim()) return bezwaar;
    /* `null` op een LEEG dossier betekent: deze voorwaarde eist niets wat op
       een leeg dossier ontbreekt. Dat is iets anders dan geen voorwaarde, en
       het hoort te worden gezegd in plaats van weggelaten. */
    return 'deze overgang draagt een voorwaarde die op een leeg dossier niets '
      + 'tegenhoudt; zij is pas op een gevuld dossier te beoordelen';
  } catch (e) {
    return `de voorwaarde van deze overgang is niet uit te drukken zonder dossier: ${e.message}`;
  }
}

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
    /* DE COMMERCIËLE UITKOMST, en haar historie ernaast. `null` en niet een
       leeg object: een leeg object leest als 'er is een uitkomst zonder
       bedrag'. */
    uitkomst: null,
    uitkomsten: [],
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

/* ============================================================================
   DE VLAGGEN `niveau_2` EN `niveau_3` — §57, ONDERDELEN ZEVEN EN ACHT
   ----------------------------------------------------------------------------
   WELKE STAND BIJ WELK NIVEAU HOORT, en dit is geen etiket maar de keten uit
   §8: niveau 1 is de verstrekte rapportage, niveau 2 is de individuele
   verdieping waarvoor de klant gegevens aanlevert, en niveau 3 is de
   technische en financiële businesscase met de offerte erachter.

   WAAROM DE VLAG IN `mag()` ZIT EN NIET IN DE ROUTES. `mag()` is de ENIGE
   poort: `verzet()` gaat erlangs, de interne route gaat erlangs, en het
   beheerscherm toont haar antwoord letterlijk bij de knop die grijs blijft.
   Een vlag in de route zou de reden alleen op één van die drie wegen laten
   zien, en de andere twee stil open laten.

   WAT EEN UITGEZETTE VLAG NIET DOET: een bestaand dossier terugzetten. Een
   dossier dat al op ANALYSE_GEREED staat, blijft daar staan; alleen de
   OVERGANG ERNAARTOE wordt geweigerd. Een vlag die geschiedenis herschrijft is
   geen schakelaar maar gegevensverlies.
   ========================================================================== */
export const VLAG_NIVEAU_2 = 'niveau_2';
export const VLAG_NIVEAU_3 = 'niveau_3';

export const STAND_PER_NIVEAUVLAG = Object.freeze({
  [VLAG_NIVEAU_2]: Object.freeze([
    GESPREK.UITGENODIGD_VOOR_GEGEVENS,
    GESPREK.GEGEVENS_ONTVANGEN,
    GESPREK.ANALYSE_GEREED,
  ]),
  [VLAG_NIVEAU_3]: Object.freeze([
    GESPREK.BUSINESSCASE_GEREED,
    GESPREK.OFFERTE_IN_VOORBEREIDING,
  ]),
});

/* ============================================================================
   DE TABEL WORDT BIJ HET LADEN TEGEN HET REGISTER GEHOUDEN
   ----------------------------------------------------------------------------
   WAAROM DIT HIER STAAT EN NIET IN EEN TOETS. Een sleutel die niet in
   `scripts/vlaggen.mjs` bestaat, levert `staatAan('typefout') === false` op —
   want een onbekende vlag geeft geen toestemming — en dan zou ELKE overgang
   naar niveau 2 of 3 stil worden geweigerd. Dat is de ergste soort fout die
   deze constructie kan maken: zij lijkt op een besluit. Een laag die zichzelf
   pas in een toets afkeurt, draait tot die toets een keer wordt gedraaid.
   ========================================================================== */
for (const sleutel of Object.keys(STAND_PER_NIVEAUVLAG)) {
  if (!vlagdefinitie(sleutel)) {
    throw new Error(
      `'${sleutel}' staat in STAND_PER_NIVEAUVLAG maar is geen vlag in scripts/vlaggen.mjs; `
      + 'een onbekende vlag geeft geen toestemming en zou elke overgang stil weigeren',
    );
  }
}

/**
 * Welke niveauvlag deze doelstand beheerst, of `null` als geen enkele dat doet.
 * De eindstanden (GEWONNEN, VERLOREN, AFGEROND, AFGEWEZEN) horen bij geen
 * niveau: een gesprek dichtzetten moet altijd kunnen, ook met een vlag uit.
 */
export function niveauvlagVoor(naar) {
  if (STAND_PER_NIVEAUVLAG[VLAG_NIVEAU_2].includes(naar)) return VLAG_NIVEAU_2;
  if (STAND_PER_NIVEAUVLAG[VLAG_NIVEAU_3].includes(naar)) return VLAG_NIVEAU_3;
  return null;
}

/** Mag deze overgang, en zo niet: waarom niet. */
export function mag(ruwDossier, naar, { rapport = null, kwalificatie = null } = {}) {
  const dossier = metAfgeleidNiveau(ruwDossier, { rapport, kwalificatie });
  const van = dossier?.gesprek;
  if (!Object.hasOwn(GESPREK, String(naar))) {
    return { ok: false, waarom: `'${naar}' is geen bekende gesprekstatus` };
  }
  const vlag = niveauvlagVoor(String(naar));
  if (vlag && !staatAan(vlag)) {
    return { ok: false, waarom: weigering(vlag), vlag };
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
    /* HET LABEL KOMT UIT DE STAND EN WORDT HIER NIET OPNIEUW OPGEZOCHT.
       GEMETEN OP 5 DECEMBER 2026 (FA §15): hier stond `NIVEAULABEL[...]`, en
       een collectief dossier op niveau 3 kreeg daarmee 'Technische en
       financiële businesscase' in plaats van de collectieve naam die §15 zelf
       noemt — terwijl `stand()` het juiste label al droeg. Twee bronnen voor
       hetzelfde label, en de tweede wist niets van de entiteit. */
    niveaulabel: s.hoogste_label,
    voortgang: vg,
    nog_nodig: s.nog_nodig,
    aanvullend: s.aanvullend,
    ontsluit_nog: s.ontsluit_nog,
    fouten: s.fouten,
    markeringen: s.markeringen,
    toegewezen_aan: dossier.toegewezen_aan || null,
    vervolgactie: dossier.vervolgactie || null,
    heeft_businesscase: Boolean(dossier.businesscase),
    /* DE COMMERCIËLE UITKOMST HOORT IN HET BEHEERSCHERM en niet in de publieke
       stand: een opdrachtwaarde is een intern bedrag. `publiekeStand()` laat
       hem daarom weg. */
    uitkomst: dossier.uitkomst || null,
    uitkomsten: (dossier.uitkomsten || []).length,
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

/* ============================================================================
   DE STAND ZOALS DE LEAD HEM MAG ZIEN
   ----------------------------------------------------------------------------
   `dossierstand()` is gebouwd voor het BEHEERSCHERM en draagt daarom dingen
   die een aanvrager niet hoort te lezen: `toegewezen_aan` (de naam van een
   medewerker), `historie` (wie wat wanneer besloot), `reviews` (de namen van
   de reviewers) en `heeft_businesscase`.

   DE PUBLIEKE VERVOLGFLOW VAN §8/§9 HEEFT DIE NIET NODIG. Wat een lead moet
   weten is: wat is er nog nodig, waarom, in welke vorm, en hoeveel staat er
   al. Dat is precies de vraaglijst die `stand()` levert.

   DIT IS EEN PROJECTIE EN GEEN TWEEDE STAND. Zij rekent niets zelf uit: één
   aanroep van `stand()`, en daarna uitsluitend WEGLATEN. Een eigen berekening
   hier zou binnen één wijziging een ander antwoord geven dan het beheerscherm,
   en dan ziet de klant iets anders dan de verkoper — precies wat
   `dossierstand()` in zijn kop belooft te voorkomen.
   ========================================================================== */
export function publiekeStand(dossier, { rapport = null, kwalificatie = null } = {}) {
  const s = stand({
    aangeleverd: dossier.gegevens || {},
    rapport, kwalificatie,
    doelniveau: NIVEAU.BUSINESSCASE,
  });
  return {
    niveau: s.hoogste_niveau,
    /* HET LABEL KOMT UIT DE STAND EN WORDT HIER NIET OPNIEUW OPGEZOCHT.
       GEMETEN OP 5 DECEMBER 2026 (FA §15): hier stond `NIVEAULABEL[...]`, en
       een collectief dossier op niveau 3 kreeg daarmee 'Technische en
       financiële businesscase' in plaats van de collectieve naam die §15 zelf
       noemt — terwijl `stand()` het juiste label al droeg. Twee bronnen voor
       hetzelfde label, en de tweede wist niets van de entiteit. */
    niveaulabel: s.hoogste_label,
    voortgang: voortgang(s),
    /* DE VRAAGLIJST ZELF. `nog_nodig` en `aanvullend` dragen label, vorm,
       keuzes, eenheid en de reden — alles wat een formulier nodig heeft en
       niets over de binnenkant. */
    nog_nodig: s.nog_nodig,
    aanvullend: s.aanvullend,
    ontsluit_nog: s.ontsluit_nog,
    /* WAT DE AANVRAGER ZELF HEEFT AANGELEVERD, als AANTAL versies per sleutel.
       Niet de waarden: die heeft hij zelf gestuurd, maar een antwoord dat ze
       alle terugspiegelt, maakt van een ondertekende link een leesbaar
       klantdossier. */
    aangeleverd: Object.fromEntries(
      Object.entries(dossier.versies || {}).map(([k, v]) => [k, v.length]),
    ),
    /* De markeringen horen er WEL bij: 'dit getal lijkt onwaarschijnlijk' is
       een opmerking over wat de aanvrager zojuist zelf opgaf. */
    markeringen: s.markeringen,
    fouten: s.fouten,
  };
}

/* ============================================================================
   DE COMMERCIËLE UITKOMST VASTLEGGEN — §54, 'TOT GEWONNEN OPDRACHT'
   ----------------------------------------------------------------------------
   DRIE DINGEN DIE HIER MET OPZET ZO STAAN:

   1. NUL EURO IS EEN EIGEN FOUT EN GEEN ONTBREKEND VELD. De dertien valkuilen
      van deze boom noemen dit letterlijk (`aantal: 0` → `|| 1`). Zou nul als
      'niet opgegeven' lezen, dan staat er een gewonnen opdracht zonder bedrag
      in de trechter, en een nul in een omzetkolom leest als een meting.

   2. EEN TWEEDE UITKOMST KOMT NAAST DE EERSTE, nooit eroverheen — dezelfde
      regel als bij een aangeleverd gegeven. Een opdrachtwaarde die van 184.500
      naar 1.845.000 wordt gecorrigeerd, verandert de hele attributie, en dan
      moet navraagbaar blijven welk bedrag wanneer gold.

   3. VERLOREN DRAAGT GEEN BEDRAG. `null` en niet `0`: nul euro omzet uit een
      verloren gesprek is een getal dat later wordt opgeteld.
   ========================================================================== */
export function legUitkomstVast(dossier, soort, {
  door, opdrachtwaarde_excl = null, valuta = 'EUR', reden = null, nu = Date.now(),
} = {}) {
  if (!Object.hasOwn(UITKOMST, String(soort))) {
    return {
      ok: false,
      waarom: `'${soort}' is geen uitkomstsoort; bekend zijn ${Object.keys(UITKOMST).join(' en ')}`,
    };
  }
  if (!door || String(door).trim().length < 2) {
    return { ok: false, waarom: 'een uitkomst hoort een naam te dragen: wie stelt hem vast? `door` is verplicht' };
  }

  let waarde = null;
  if (soort === UITKOMST.GEWONNEN) {
    if (opdrachtwaarde_excl === null || opdrachtwaarde_excl === undefined || opdrachtwaarde_excl === '') {
      return {
        ok: false,
        waarom: 'een gewonnen opdracht vraagt `opdrachtwaarde_excl`; zonder bedrag is gewonnen een '
          + 'vinkje en geen meting',
      };
    }
    const n = Number(opdrachtwaarde_excl);
    if (!Number.isFinite(n)) {
      return { ok: false, waarom: `'${String(opdrachtwaarde_excl).slice(0, 40)}' is geen opdrachtwaarde` };
    }
    if (n === 0) {
      return {
        ok: false,
        waarom: 'een opdrachtwaarde van nul euro is geen gewonnen opdracht; nul is hier een eigen '
          + 'fout en niet een ontbrekend veld',
      };
    }
    if (n < 0) return { ok: false, waarom: 'een opdrachtwaarde kan niet negatief zijn' };
    waarde = n;
  } else if (!reden || String(reden).trim().length < 3) {
    return {
      ok: false,
      waarom: 'een verloren opdracht vraagt een `reden`; zonder reden is de trechter niet te verklaren',
    };
  }

  const vastgelegd = {
    soort: UITKOMST[soort],
    op: new Date(nu).toISOString(),
    door,
    opdrachtwaarde_excl: waarde,
    valuta: waarde === null ? null : valuta,
    reden: reden || null,
    nummer: (dossier.uitkomsten || []).length + 1,
  };
  return {
    ok: true,
    dossier: {
      ...dossier,
      uitkomst: vastgelegd,
      uitkomsten: [...(dossier.uitkomsten || []), vastgelegd],
    },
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
