/* ============================================================================
   SCHEDULER — WIJZIGINGSDETECTIE OP INHOUD, PER ENTITEIT
   ----------------------------------------------------------------------------
   `actualisatie.mjs::isGewijzigd()` beantwoordt de JA/NEE-vraag al, en goed:
   hij hasht de inhoud met de vluchtige velden eruit, zodat een herhaalde
   ophaalronde met dezelfde gegevens niets invalideert. Dat is de kern en die
   wordt hier niet nagebouwd — `inhoudshash()` en `VLUCHTIGE_VELDEN` komen uit
   die module.

   WAT ERAAN ONTBRAK: ja/nee is te grof om op te handelen. Een beheerder die
   hoort "het gemeenteregister is gewijzigd" weet niet of er een gemeente is
   HERINDEELD, of er een naam is gecorrigeerd, of de bron een toelichting heeft
   herschreven. Het verschil bepaalt wat er moet gebeuren:

     - EEN VERDWENEN ENTITEIT is het zwaarste geval. Pagina's, profielen en
       routes kunnen eraan hangen; die vallen stil om. Daarom staat `verdwenen`
       hier apart en wordt het nooit samengevat als "gewijzigd".
     - EEN NIEUWE ENTITEIT kost werk maar breekt niets.
     - EEN GEWIJZIGDE ENTITEIT levert de VELDEN op die veranderden, want
       `provincie` van een gemeente is iets anders dan haar `naam`.
     - EEN ENVELOPWIJZIGING is een verandering buiten de entiteiten: een
       gewijzigde toelichting, een ander aantal in een kopveld. Die telt mee als
       inhoudelijk — zij zit in de inhoudshash — maar raakt geen enkele
       entiteit, en dat hoort apart te staan.

   DE VIERDE UITKOMST, EN DE REDEN DAT DEZE MODULE BESTAAT:

     TECHNISCH_IRRELEVANT — de bytes verschillen, de inhoud niet.

   Dat is het geval dat elke nacht voorkomt: de bron geeft dezelfde gegevens en
   een nieuwe `ophaaldatum`. Wie op bytes vergelijkt, hergenereert dan alles;
   wie op inhoud vergelijkt, doet niets. Hier wordt dat verschil GEMETEN en
   benoemd, in plaats van dat de ene hash de andere stil overschaduwt.
   ========================================================================== */
import { createHash } from 'node:crypto';
import { inhoudshash, VLUCHTIGE_VELDEN } from '../../rapport/actualisatie.mjs';

/** De vier aarden van een wijziging. Een vijfde bestaat niet. */
export const AARD = {
  ONGEWIJZIGD: 'ONGEWIJZIGD',                   // zelfde bytes, zelfde inhoud
  TECHNISCH_IRRELEVANT: 'TECHNISCH_IRRELEVANT',  // andere bytes, zelfde inhoud
  INHOUDELIJK: 'INHOUDELIJK',                    // andere inhoud
  NIEUW: 'NIEUW',                                // er was nog geen vorige versie
};

/* ============================================================================
   DE LICENTIE IS EEN EIGEN GEVAL EN GEEN ENVELOPVELD
   ----------------------------------------------------------------------------
   HET GEMETEN GAT. Alleen het ONTBREKEN van een licentie werd afgekeurd:
   `taken.mjs::valideer*()` toetst aanwezigheid en `haalBestuurlijkeGebieden()`
   geeft PERMANENT bij een ontbrekende licentieverwijzing. Een licentie die
   VERANDERT kwam uitsluitend uit `envelopverschillen()`, naast
   `aantal_gemeenten` en `ophaaldatum`, en er hing geen enkel gevolg aan.

   WAAROM DAT ERGER IS DAN EEN ONTBREKENDE LICENTIE. Een ontbrekende licentie
   valt op: de validatie keurt de bron af en de cyclus wordt rood. Een licentie
   die van CC BY naar een restrictievere voorwaarde gaat, levert een
   VOLWAARDIGE, geldige dataset op die stil in een klantdocument belandt onder
   een gebruiksrecht dat niemand heeft gelezen. De bron is dan niet kapot; het
   RECHT is veranderd, en dat is een besluit van een mens.

   DE VELDNAMEN ZIJN GEMETEN EN NIET BEDACHT. Op 4 december 2026 op de
   gecommitte registers:

     data/geo/bestuurlijke-gebieden.json   `licentie`, `licentie_url`
     data/bewijs/netbeheerders.json        `licentie_netbeheergebieden`
     data/bewijs/vestigingen.json          `licentie`
     data/bewijs/bedrijfstakken.json       `licentie`

   `data/geo/gemeenten.json` en `scripts/projecten.json` dragen er geen; dat is
   juist. De Locatieserver heeft geen licentieverklaring (daarom bestaat
   `bestuurlijke_gebieden` ernaast) en het projectenregister is van ons.
   ========================================================================== */

/** De licentievelden die de registers werkelijk dragen. */
export const LICENTIEVELDEN = Object.freeze([
  'licentie',
  'licentie_url',
  'licentie_netbeheergebieden',
]);

/** De vier standen van een licentie tussen twee versies. */
export const LICENTIE = {
  ONGEWIJZIGD: 'ONGEWIJZIGD',
  GEWIJZIGD: 'GEWIJZIGD',
  VERDWENEN: 'VERDWENEN',
  /* GEEN VIJFDE STAND VOOR 'ERBIJ GEKOMEN'. Een bron die een licentie KRIJGT
     waar er geen was, is een verruiming van het recht en geen beperking; die
     komt als GEWIJZIGD langs met `was: null`. */
  NIEUW: 'NIEUW',
};

/**
 * De licentie van een waarde, uit de velden die de registers dragen.
 *
 * `aanwezig` is een EIGEN veld en niet `Boolean(licentie)`: een lege string is
 * geen licentie, en een afwezige waarde die als waarde leest, is valkuil 4.
 */
export function licentiestand(waarde) {
  const velden = {};
  for (const veld of LICENTIEVELDEN) {
    const v = waarde && typeof waarde === 'object' ? waarde[veld] : undefined;
    if (typeof v === 'string' && v.trim()) velden[veld] = v.trim();
  }
  const namen = Object.keys(velden);
  return {
    aanwezig: namen.length > 0,
    velden,
    /* DE EERSTE GEVULDE UIT `LICENTIEVELDEN`, in de orde van die lijst. Zo is
       `licentie` de naam en `licentie_url` de terugval, en niet andersom. */
    licentie: namen.length ? velden[LICENTIEVELDEN.find((v) => velden[v])] : null,
  };
}

/**
 * Het licentieoordeel tussen twee versies van dezelfde bron.
 *
 * Er is geen vorige versie → NIEUW, en dat is uitdrukkelijk GEEN wijziging:
 * anders zou elke grondlegging een licentiewijziging melden en de eerste
 * cyclus van elke verse werkmap rood zijn.
 */
export function licentieoordeel(vorige, nieuwe) {
  const toen = licentiestand(vorige);
  const nu = licentiestand(nieuwe);
  if (vorige === null || vorige === undefined) {
    return {
      stand: LICENTIE.NIEUW, was: toen.licentie, nu: nu.licentie, velden: nu.velden,
      waarom: 'er was nog geen vorige versie van deze bron; de licentie is daarmee niet veranderd',
    };
  }
  if (toen.aanwezig && !nu.aanwezig) {
    return {
      stand: LICENTIE.VERDWENEN, was: toen.licentie, nu: null, velden: nu.velden,
      waarom: `de bron droeg '${toen.licentie}' en draagt nu geen licentieveld meer; zonder `
        + 'aantoonbaar gebruiksrecht mag geen veld van deze bron in een klantdocument',
    };
  }
  const zelfde = JSON.stringify(toen.velden) === JSON.stringify(nu.velden);
  if (zelfde) {
    return {
      stand: LICENTIE.ONGEWIJZIGD, was: toen.licentie, nu: nu.licentie, velden: nu.velden,
      waarom: 'de licentievelden zijn onveranderd',
    };
  }
  return {
    stand: LICENTIE.GEWIJZIGD, was: toen.licentie, nu: nu.licentie, velden: nu.velden,
    waarom: `het gebruiksrecht van deze bron is veranderd van '${toen.licentie}' naar `
      + `'${nu.licentie}'; wat er onder de oude voorwaarde is uitgegeven, valt daar niet onder`,
  };
}

/**
 * De RUWE hash: alles mee, inclusief de vluchtige velden en de sleutelorde.
 *
 * Deze hash heeft maar één taak: het verschil aantonen tussen "de bron gaf
 * exact hetzelfde terug" en "de bron gaf andere bytes met dezelfde inhoud".
 * Zonder hem zijn die twee niet te onderscheiden, en dan kan niemand nameten of
 * de vluchtige-veldenlijst zijn werk doet.
 */
export function ruwehash(waarde) {
  return `rh1-${createHash('sha256').update(JSON.stringify(waarde ?? null)).digest('hex').slice(0, 16)}`;
}

/**
 * De entiteiten uit een dataset, als Map van id naar waarde.
 *
 * Twee vormen, want de datasets in deze repository gebruiken ze beide:
 *   - `{ pad: 'per_gemeente' }` — een object waarvan de SLEUTELS de id's zijn.
 *   - `{ pad: 'gemeenten', sleutelveld: 'gemeentecode' }` — een array waarin
 *     elk element zijn eigen id draagt.
 *
 * Een element zonder id wordt NIET overgeslagen maar gemeld in `zonder_id`. Een
 * entiteit zonder sleutel kan nooit als gewijzigd of verdwenen worden herkend;
 * stil weglaten betekent dat zo'n rij voor altijd buiten elke detectie valt.
 */
export function entiteitenUit(waarde, { pad, sleutelveld = null } = {}) {
  if (!pad) throw new Error('entiteitenUit() heeft een `pad` nodig: zonder pad is er geen entiteitenlijst');
  let knoop = waarde;
  for (const deel of String(pad).split('.')) {
    if (knoop === null || typeof knoop !== 'object') {
      return { entiteiten: new Map(), zonder_id: [], waarom: `het pad '${pad}' bestaat niet in deze dataset` };
    }
    knoop = knoop[deel];
  }
  const uit = new Map();
  const zonderId = [];
  if (Array.isArray(knoop)) {
    if (!sleutelveld) {
      throw new Error(`'${pad}' is een array; geef `
        + '`sleutelveld` mee, anders is er geen id om entiteiten op te volgen');
    }
    for (const [i, el] of knoop.entries()) {
      const id = el && typeof el === 'object' ? el[sleutelveld] : null;
      if (id === undefined || id === null || id === '') { zonderId.push(i); continue; }
      uit.set(String(id), el);
    }
  } else if (knoop && typeof knoop === 'object') {
    for (const [k, v] of Object.entries(knoop)) uit.set(String(k), v);
  } else {
    return { entiteiten: new Map(), zonder_id: [], waarom: `'${pad}' is geen object en geen array` };
  }
  return { entiteiten: uit, zonder_id: zonderId, waarom: null };
}

/* De velden die per entiteit buiten de vergelijking blijven. Dezelfde lijst als
   in de hash — één lijst, op één plek. */
const VLUCHTIG = new Set(VLUCHTIGE_VELDEN);

/** Welke velden van deze entiteit verschillen? Vluchtige velden tellen niet. */
function veldverschillen(voor, na) {
  const uit = [];
  const beide = new Set([
    ...(voor && typeof voor === 'object' ? Object.keys(voor) : []),
    ...(na && typeof na === 'object' ? Object.keys(na) : []),
  ]);
  if (!beide.size) {
    if (JSON.stringify(voor ?? null) !== JSON.stringify(na ?? null)) {
      uit.push({ veld: '(waarde)', van: voor ?? null, naar: na ?? null });
    }
    return uit;
  }
  for (const veld of [...beide].sort()) {
    if (VLUCHTIG.has(veld)) continue;
    const a = JSON.stringify(voor?.[veld] ?? null);
    const b = JSON.stringify(na?.[veld] ?? null);
    if (a !== b) uit.push({ veld, van: voor?.[veld] ?? null, naar: na?.[veld] ?? null });
  }
  return uit;
}

/**
 * De volle vergelijking van twee bronversies.
 *
 * `vorige` mag null zijn — dat is de eerste synchronisatie, en dan is de aard
 * NIEUW. Dat is met opzet niet hetzelfde als INHOUDELIJK: bij een eerste
 * synchronisatie is er niets geïnvalideerd, er is iets ontstaan.
 *
 * `entiteiten` is de beschrijving uit het taakregister (`{pad, sleutelveld}`).
 * Zonder die beschrijving wordt alleen de datasetvergelijking gedaan en staat
 * in `entiteitsdetectie` dat zij NIET IS GEDAAN — niet "0 wijzigingen", want
 * dat is een bewering over iets wat niet is gemeten.
 */
export function vergelijk(vorige, nieuwe, { entiteiten = null } = {}) {
  const nieuweInhoud = inhoudshash(nieuwe);
  const nieuweRuw = ruwehash(nieuwe);
  const vorigeInhoud = vorige === null || vorige === undefined ? null : inhoudshash(vorige);
  const vorigeRuw = vorige === null || vorige === undefined ? null : ruwehash(vorige);

  let aard;
  if (vorigeInhoud === null) aard = AARD.NIEUW;
  else if (vorigeInhoud !== nieuweInhoud) aard = AARD.INHOUDELIJK;
  else if (vorigeRuw !== nieuweRuw) aard = AARD.TECHNISCH_IRRELEVANT;
  else aard = AARD.ONGEWIJZIGD;

  const basis = {
    aard,
    gewijzigd: aard === AARD.INHOUDELIJK || aard === AARD.NIEUW,
    inhoudshash: nieuweInhoud,
    vorige_inhoudshash: vorigeInhoud,
    ruwehash: nieuweRuw,
    vorige_ruwehash: vorigeRuw,
    /* DE REGEL DIE DEZE MODULE DRAAGT. Hij staat in de uitkomst en niet alleen
       in een toets, zodat een beheerder die het journaal leest ziet WAAROM er
       niets is hergenereerd. */
    waarom: aard === AARD.TECHNISCH_IRRELEVANT
      ? 'de bytes verschillen maar de inhoud niet: alleen een vluchtig veld of de sleutelorde is '
        + `veranderd (${VLUCHTIGE_VELDEN.join(', ')} blijven buiten de hash). Er wordt niets hergenereerd.`
      : aard === AARD.ONGEWIJZIGD
        ? 'de bron gaf exact dezelfde bytes terug'
        : aard === AARD.NIEUW
          ? 'er was nog geen vorige versie van deze bron in de opslag'
          : 'de inhoudshash verschilt: dit is een echte wijziging',
    /* HET LICENTIEOORDEEL STAAT IN DE BASIS en niet in `entiteitsdetectie`: een
       licentie is geen entiteit en hij hoort ook te worden gemeld voor een bron
       waarvoor het register geen entiteitenpad beschrijft. Zie de kop van
       `licentieoordeel()`. */
    licentie: licentieoordeel(vorige, nieuwe),
  };

  if (!entiteiten) {
    return {
      ...basis,
      entiteitsdetectie: {
        gedaan: false,
        waarom: 'het taakregister beschrijft voor deze bron geen entiteitenpad; welke entiteiten zijn '
          + 'gewijzigd, verdwenen of nieuw is daarmee NIET GEMETEN',
      },
      nieuw: null,
      veranderd: null,
      verdwenen: null,
    };
  }

  const nu = entiteitenUit(nieuwe, entiteiten);
  const toen = vorige === null || vorige === undefined
    ? { entiteiten: new Map(), zonder_id: [], waarom: null }
    : entiteitenUit(vorige, entiteiten);

  const nieuwLijst = [];
  const veranderdLijst = [];
  const verdwenenLijst = [];
  let ongewijzigd = 0;
  let alleenVluchtig = 0;

  for (const [id, waarde] of nu.entiteiten) {
    if (!toen.entiteiten.has(id)) { nieuwLijst.push({ id, waarde }); continue; }
    const voor = toen.entiteiten.get(id);
    /* DE VERGELIJKING PER ENTITEIT GAAT OOK OVER DE INHOUDSHASH en niet over de
       bytes. Anders is een entiteit waarvan alleen `gemeten_op` schoof, een
       gewijzigde entiteit — en dan is de hele vluchtige-veldenlijst één niveau
       lager weer uitgeschakeld. */
    if (inhoudshash(voor) === inhoudshash(waarde)) {
      if (JSON.stringify(voor) !== JSON.stringify(waarde)) alleenVluchtig += 1;
      ongewijzigd += 1;
      continue;
    }
    veranderdLijst.push({ id, velden: veldverschillen(voor, waarde) });
  }
  for (const [id, waarde] of toen.entiteiten) {
    if (!nu.entiteiten.has(id)) verdwenenLijst.push({ id, waarde });
  }

  /* De ENVELOPWIJZIGING: de inhoud is gewijzigd terwijl geen enkele entiteit
     veranderde. Dan zit het verschil in de velden rondom de entiteitenlijst.
     Zonder deze regel leest zo'n cyclus als "gewijzigd, 0 wijzigingen", en dat
     is precies het soort uitvoer waar niemand iets mee kan. */
  const entiteitenGeraakt = nieuwLijst.length + veranderdLijst.length + verdwenenLijst.length;
  const envelop = basis.aard === AARD.INHOUDELIJK && entiteitenGeraakt === 0
    ? envelopverschillen(vorige, nieuwe, entiteiten.pad)
    : [];

  return {
    ...basis,
    entiteitsdetectie: {
      gedaan: true,
      pad: entiteiten.pad,
      sleutelveld: entiteiten.sleutelveld || null,
      totaal_nu: nu.entiteiten.size,
      totaal_voor: toen.entiteiten.size,
      zonder_id_nu: nu.zonder_id.length,
      zonder_id_voor: toen.zonder_id.length,
      ongewijzigd,
      /* Hoeveel entiteiten alleen een vluchtig veld zagen schuiven. Dit getal
         is het bewijs dat de detectie op inhoud werkt en niet op tijdstempels. */
      alleen_vluchtig_veld: alleenVluchtig,
      envelop_velden: envelop,
      waarom: nu.waarom || toen.waarom || null,
    },
    nieuw: nieuwLijst,
    veranderd: veranderdLijst,
    verdwenen: verdwenenLijst,
  };
}

/** Welke velden BUITEN de entiteitenlijst verschillen? */
function envelopverschillen(vorige, nieuwe, pad) {
  const wortel = String(pad).split('.')[0];
  const velden = new Set([
    ...Object.keys(vorige && typeof vorige === 'object' ? vorige : {}),
    ...Object.keys(nieuwe && typeof nieuwe === 'object' ? nieuwe : {}),
  ]);
  const uit = [];
  for (const veld of [...velden].sort()) {
    if (veld === wortel || VLUCHTIG.has(veld)) continue;
    const a = JSON.stringify(vorige?.[veld] ?? null);
    const b = JSON.stringify(nieuwe?.[veld] ?? null);
    if (a !== b) uit.push(veld);
  }
  return uit;
}

/**
 * Een korte regel voor het journaal en het scherm.
 *
 * Verdwenen entiteiten worden EERST genoemd. Dat is geen stijl: zij zijn het
 * enige geval waarin bestaande pagina's en profielen zonder gegevens komen te
 * staan, en in een samenvatting die alfabetisch of op aantal sorteert, raken
 * zij ondergesneeuwd.
 */
export function samenvatting(v) {
  if (v.aard === AARD.ONGEWIJZIGD || v.aard === AARD.TECHNISCH_IRRELEVANT) {
    return `${v.aard}: ${v.waarom}`;
  }
  if (!v.entiteitsdetectie.gedaan) return `${v.aard}; entiteiten NIET GEMETEN`;
  const d = [];
  if (v.verdwenen.length) d.push(`${v.verdwenen.length} VERDWENEN (${v.verdwenen.slice(0, 5).map((x) => x.id).join(', ')})`);
  if (v.veranderd.length) d.push(`${v.veranderd.length} gewijzigd`);
  if (v.nieuw.length) d.push(`${v.nieuw.length} nieuw`);
  if (v.entiteitsdetectie.envelop_velden.length) d.push(`envelop: ${v.entiteitsdetectie.envelop_velden.join(', ')}`);
  return `${v.aard}: ${d.join(' · ') || 'geen entiteitswijziging'} van ${v.entiteitsdetectie.totaal_nu} entiteiten`;
}
