/* ============================================================================
   CENTRALE FEATURE FLAGS — §57, TWAALF ONAFHANKELIJK ACTIVEERBARE ONDERDELEN
   ----------------------------------------------------------------------------
   §57 van de opdracht somt twaalf onderdelen op die onafhankelijk van elkaar
   moeten kunnen worden geactiveerd, en sluit af met één eis:
   "Voorkom onbedoelde publieke activering."

   WAT ER WAS, GEMETEN OP 5 DECEMBER 2026 IN DEZE WERKBOOM.

     data/seo/vlaggen.json    veertien sleutels, alle veertien een
                              RAPPORTAGETYPE. Dat dekt één van de twaalf
                              onderdelen (Rapportageproducten), en dan op een
                              fijner niveau dan §57 vraagt.
     CRM_MODUS                'live' of niet-'live' in api/adapters/crm.js:582
     MAIL_MODUS               'live' of niet-'live' in api/adapters/mail.js:134

   Dat zijn drie van de twaalf. De negen andere hadden niets: de conversieflow
   niet, Capacity Intelligence niet, de financiële berekeningen niet, niveau 2
   en 3 niet, de Authority-producten niet, de SEO-publicatiebatches niet, de
   automatische synchronisatie niet en de dashboardfunctionaliteit niet. Het
   gatenregister noemt er twee met zoveel woorden (G-9bb11325 voor de
   financiële laag, en het gat "Geen eigen vlag voor de conversieflow").

   DRIE EIGENSCHAPPEN, EN ELK VAN DE DRIE IS EEN GEMETEN LES.

   1 · EEN VLAG ZET WERKELIJK IETS OM. Elke vlag hieronder noemt in
       `aangrijppunt` het bestand en de functie waar zij wordt gelezen, en
       `scripts/test/vlaggen-grijpen-aan.test.mjs` leest die bestanden
       COMMENTAARVRIJ en TEKENREEKSVRIJ na. Een naam in een opmerking is geen
       koppeling; dat is in deze repository twaalf keer de oorzaak geweest.
       Een vlag die niets omzet, is erger dan geen vlag: hij wekt de indruk van
       een schakelaar.

   2 · EEN ONLEESBARE WAARDE ZET NIETS AAN. Dit is dezelfde les als in
       `api/rapport/omgeving.js`, en die staat één map verderop met de uitleg
       erbij: `||` vangt alleen leeg of ontbrekend, en een onleesbare waarde is
       waarheidswaar. `VLAG_SEO_PUBLICATIEBATCHES=misschien` mag nooit 'aan'
       betekenen. Alleen de woorden in AAN en UIT worden gelezen; al het andere
       valt terug op de standaard van de vlag MET één waarschuwing naar
       `console.warn`. Een stille terugval is hoe vier omgevingsfouten hier
       maanden konden bestaan.

   3 · EEN PUBLIEK WERKENDE VLAG STAAT STANDAARD UIT. Dat is de acceptatie van
       PROD-02 — "onbedoelde publieke activering is niet mogelijk" — en zij is
       hier een INVARIANT en geen afspraak: `valideerRegister()` weigert een
       vlag met `publiek: true` én `standaard: true`, en de toets draait die
       validatie over het echte register. Wie zo'n vlag standaard aan zou
       zetten, maakt de suite rood in plaats van de site.

   WAT DEZE LAAG NIET DOET. Zij vervangt `MAIL_MODUS` en `CRM_MODUS` niet en
   `data/seo/vlaggen.json` niet. Die drie bestaan, werken en zijn getoetst; een
   tweede schakelaar ernaast zou de zwakste van de twee worden — dat is in deze
   repository al drie keer gebeurd. De vlaggen `email`, `crm` en
   `rapportageproducten` staan VOOR die bestaande poorten: eerst de vlag, dan
   de modus. Twee poorten in serie, en de buitenste is centraal te lezen.

   DRIETALLIG WAAR HET OVER METEN GAAT. `staatAan()` geeft `true` of `false` —
   een vlag is een BESLUIT en heeft geen derde stand. Maar `bron` zegt waar dat
   besluit vandaan komt: `'omgeving'` wanneer er een leesbare waarde stond,
   `'standaard'` wanneer er niets stond, en `'standaard_na_afwijzing'` wanneer
   er iets onleesbaars stond. Dat laatste is géén `false`-meting maar een
   inrichtingsfout, en de drie zijn niet door elkaar te halen.
   ========================================================================== */

/** De woorden die 'aan' betekenen. Niets anders. */
export const AAN = Object.freeze(['aan', 'true', '1', 'ja', 'on', 'yes']);
/** De woorden die 'uit' betekenen. Niets anders. */
export const UIT = Object.freeze(['uit', 'false', '0', 'nee', 'off', 'no']);

/* ============================================================================
   HET REGISTER — TWAALF VLAGGEN, IN DE VOLGORDE VAN §57
   ----------------------------------------------------------------------------
   Per vlag:
     sleutel        de naam waarmee de code hem leest
     onderdeel      de regel uit §57, letterlijk
     omgeving       de omgevingsvariabele
     standaard      de stand zonder omgevingsvariabele. GEMETEN gedrag van
                    vandaag, zodat het aanzetten van deze laag niets verandert
                    tot iemand een vlag omzet.
     publiek        of AANZETTEN iets naar buiten brengt of houdt: een pagina,
                    een bericht, een record bij een derde. Zo'n vlag MOET
                    standaard uit staan — zie eigenschap 3 in de kop.
     aangrijppunt   bestand en functie waar de vlag wordt gelezen. De toets
                    leest dat bestand commentaarvrij na.
     wat_uit_doet   wat er meetbaar anders gebeurt met de vlag UIT.
   ========================================================================== */
export const VLAGGEN = Object.freeze([
  {
    sleutel: 'conversieflow',
    onderdeel: 'Conversieflow',
    omgeving: 'VLAG_CONVERSIEFLOW',
    standaard: true,
    publiek: false,
    aangrijppunt: 'scripts/seo/lib/conversiepropositie.mjs · conversieVoor()',
    tweede_aangrijppunt: 'scripts/seo/conversie.mjs · conversieVoor()',
    wat_uit_doet:
      'de conversiesectie op een gegenereerde pagina belooft geen rapportage meer en wijst naar '
      + '/contact in plaats van naar /aanvraag; de herkomstparameters `van` en `p` vallen weg. '
      + 'Wie dan klikt, krijgt menselijke opvolging en geen document. Op de tweede conversieweg '
      + '(conversie.mjs) valt het blok helemaal weg: `conversieVoor()` geeft null, wat die laag al '
      + 'teruggeeft voor een doorverwijsstub of een juridische pagina.',
  },
  {
    sleutel: 'rapportageproducten',
    onderdeel: 'Rapportageproducten',
    omgeving: 'VLAG_RAPPORTAGEPRODUCTEN',
    standaard: true,
    publiek: false,
    aangrijppunt: 'scripts/seo/conversie.mjs · vlagVoor()',
    wat_uit_doet:
      'elke vlag uit data/seo/vlaggen.json komt terug met `aan: false`, dus geen enkel '
      + 'rapportagetype wordt bij naam belooft. De veertien besluiten blijven staan en zijn naast '
      + 'de centrale stand leesbaar in `aan_volgens_beleid`. Deze vlag staat VOOR dat bestand en '
      + 'vervangt het niet.',
  },
  {
    sleutel: 'capacity_intelligence',
    onderdeel: 'Capacity Intelligence',
    omgeving: 'VLAG_CAPACITY_INTELLIGENCE',
    standaard: true,
    publiek: false,
    aangrijppunt: 'scripts/rapport/capaciteit/index.mjs · laadBestanden()',
    wat_uit_doet:
      'er wordt geen enkel bestand van de Capaciteitskaart opgehaald; alle zes bestanden komen '
      + 'terug met status FOUT en de reden dat de vlag uit staat. De netbeheerdermodule valt '
      + 'daarmee langs haar bestaande pad terug en zegt dat er niets is gemeten — wat iets anders '
      + 'is dan dat er geen congestie is.',
  },
  {
    sleutel: 'crm',
    onderdeel: 'CRM',
    omgeving: 'VLAG_CRM',
    standaard: true,
    publiek: false,
    aangrijppunt: 'api/adapters/crm.js · maakCrmAdapter()',
    wat_uit_doet:
      'de adapter komt in modus `uit`. Elke registratie en elke statusdoorgifte wordt geweigerd '
      + 'met reden `vlag_uit`; er wordt niets vastgelegd en niets verstuurd, ook niet in testmodus.',
  },
  {
    sleutel: 'email',
    onderdeel: 'E-mail',
    omgeving: 'VLAG_EMAIL',
    standaard: true,
    publiek: false,
    aangrijppunt: 'api/adapters/mail.js · maakMailadapter()',
    wat_uit_doet:
      'de adapter komt in modus `uit`. Elk bericht wordt geweigerd met reden `vlag_uit` en komt '
      + 'ook niet in `verzonden` terecht. MAIL_MODUS=live haalt deze vlag niet weg: de vlag staat '
      + 'ervoor.',
  },
  {
    sleutel: 'financiele_berekeningen',
    onderdeel: 'Financiële berekeningen',
    omgeving: 'VLAG_FINANCIELE_BEREKENINGEN',
    standaard: true,
    publiek: false,
    aangrijppunt: 'scripts/rapport/financieel.mjs · prijsVoor()',
    wat_uit_doet:
      'elke prijsopvraging komt terug als onbruikbaar met status ONTBREEKT, dus elke uitkomst van '
      + '`bereken()` en `berekenIntern()` komt op `toonbaar: false` en de rapportage verschijnt '
      + 'zonder bedragen. Dat is de bestaande terugval van deze laag en geen tweede weg.',
  },
  {
    sleutel: 'niveau_2',
    onderdeel: 'Niveau 2',
    omgeving: 'VLAG_NIVEAU_2',
    standaard: true,
    publiek: false,
    aangrijppunt: 'api/rapport/niveaus.js · mag()',
    wat_uit_doet:
      'de overgangen die niveau 2 ontsluiten — UITGENODIGD_VOOR_GEGEVENS, GEGEVENS_ONTVANGEN en '
      + 'ANALYSE_GEREED — worden geweigerd met de vlag als reden. Het dashboard toont die reden '
      + 'bij de knop, want `mag()` is de enige poort en het scherm leest haar antwoord.',
  },
  {
    sleutel: 'niveau_3',
    onderdeel: 'Niveau 3',
    omgeving: 'VLAG_NIVEAU_3',
    standaard: true,
    publiek: false,
    aangrijppunt: 'api/rapport/niveaus.js · mag()',
    tweede_aangrijppunt: 'api/rapport/intern-niveaus.js · bouwBusinesscase()',
    wat_uit_doet:
      'de overgangen BUSINESSCASE_GEREED en OFFERTE_IN_VOORBEREIDING worden geweigerd met de vlag '
      + 'als reden, en de drie interne wegen die een businesscase of een offerte-overdracht bouwen '
      + 'weigeren met HTTP 409. Twee aangrijppunten, omdat een businesscase ook te BOUWEN is '
      + 'zonder de stand te verzetten.',
  },
  {
    sleutel: 'authority_producten',
    onderdeel: 'Authority-producten',
    omgeving: 'VLAG_AUTHORITY_PRODUCTEN',
    standaard: false,
    publiek: true,
    aangrijppunt: 'scripts/authority/maak-producten.mjs · draai()',
    wat_uit_doet:
      'er wordt geen enkel Authority-product naar schijf geschreven. Bouwen en toetsen blijft '
      + 'werken — dat brengt niets naar buiten — maar de uitgifte weigert met de vlag als reden. '
      + 'PUBLIEK, dus standaard uit: §57 vraagt om het voorkomen van onbedoelde publieke '
      + 'activering en een uitgifte is precies dat.',
  },
  {
    sleutel: 'seo_publicatiebatches',
    onderdeel: 'SEO-publicatiebatches',
    omgeving: 'VLAG_SEO_PUBLICATIEBATCHES',
    standaard: false,
    publiek: true,
    aangrijppunt: 'scripts/seo/pseo/besluit.mjs · isVrijgegeven()',
    wat_uit_doet:
      'geen enkele route geldt als vrijgegeven, ongeacht wat data/seo/publicatiebesluit.json zegt. '
      + 'Gemeten in deze werkboom: 327 vrijgegeven routes worden 0. PUBLIEK, dus standaard uit.',
  },
  {
    sleutel: 'automatische_synchronisatie',
    onderdeel: 'Automatische synchronisatie',
    omgeving: 'VLAG_AUTOMATISCHE_SYNCHRONISATIE',
    standaard: false,
    publiek: true,
    aangrijppunt: 'scripts/sync/scheduler/scheduler.mjs · draaiCyclus()',
    wat_uit_doet:
      'een cyclus met `echt: true` wordt geweigerd voordat er één verzoek naar buiten gaat; de '
      + 'uitkomst draagt oordeel NIET_GEDRAAID met de vlag als reden. Een droge cyclus '
      + '(`echt: false`) blijft werken, want die bevraagt geen enkele derde. PUBLIEK: deze vlag '
      + 'aanzetten zet verkeer naar bronnen van derden aan, en dat is standaard uit.',
  },
  {
    sleutel: 'dashboardfunctionaliteit',
    onderdeel: 'Dashboardfunctionaliteit',
    omgeving: 'VLAG_DASHBOARDFUNCTIONALITEIT',
    standaard: true,
    publiek: false,
    aangrijppunt: 'api/rapport/beheer.js · sleutelgrendel()',
    wat_uit_doet:
      'elke interne beheerroute antwoordt 503 met de vlag als reden, net zoals zij dat al doet '
      + 'wanneer RAPPORT_BEHEER_SLEUTEL ontbreekt. Het scherm blijft bereikbaar en meldt dat het '
      + 'uit staat; dat is iets anders dan een scherm dat laadt en leeg blijft.',
  },
]);

/** De sleutels, in registervolgorde. */
export const SLEUTELS = Object.freeze(VLAGGEN.map((v) => v.sleutel));

const PER_SLEUTEL = new Map(VLAGGEN.map((v) => [v.sleutel, v]));

/** De definitie van één vlag, of `null` als die sleutel niet bestaat. */
export function vlagdefinitie(sleutel) {
  return PER_SLEUTEL.get(String(sleutel)) || null;
}

/* ============================================================================
   DE INVARIANT — EEN PUBLIEK WERKENDE VLAG STAAT STANDAARD UIT
   ----------------------------------------------------------------------------
   Dit is de acceptatie van PROD-02 als CODE en niet als afspraak. Zij draait
   hieronder bij het laden van deze module, zodat een register dat haar schendt
   niet eens te importeren is: een laag die zichzelf pas in een toets afkeurt,
   draait tot die toets een keer wordt gedraaid.
   ========================================================================== */
export function valideerRegister(lijst = VLAGGEN) {
  const bezwaren = [];
  const gezien = new Set();
  for (const v of lijst) {
    if (!v.sleutel || typeof v.sleutel !== 'string') { bezwaren.push('een vlag zonder sleutel'); continue; }
    if (gezien.has(v.sleutel)) bezwaren.push(`'${v.sleutel}' staat twee keer in het register`);
    gezien.add(v.sleutel);
    if (typeof v.standaard !== 'boolean') bezwaren.push(`'${v.sleutel}' heeft geen booleaanse standaard`);
    if (typeof v.publiek !== 'boolean') bezwaren.push(`'${v.sleutel}' zegt niet of hij publiek werkt`);
    if (!v.omgeving || !/^VLAG_[A-Z0-9_]+$/.test(v.omgeving)) {
      bezwaren.push(`'${v.sleutel}' heeft geen omgevingsnaam van de vorm VLAG_…`);
    }
    if (!v.aangrijppunt || !v.aangrijppunt.includes('·')) {
      bezwaren.push(`'${v.sleutel}' noemt geen aangrijppunt in de vorm 'bestand · functie()'`);
    }
    if (!v.wat_uit_doet) bezwaren.push(`'${v.sleutel}' zegt niet wat UIT meetbaar verandert`);
    if (v.publiek === true && v.standaard === true) {
      bezwaren.push(
        `'${v.sleutel}' werkt publiek EN staat standaard aan. Dat is precies de onbedoelde `
        + 'publieke activering die §57 verbiedt.',
      );
    }
  }
  return { ok: bezwaren.length === 0, bezwaren };
}

{
  const uit = valideerRegister();
  if (!uit.ok) {
    throw new Error(`het vlaggenregister is ongeldig: ${uit.bezwaren.join('; ')}`);
  }
}

/* ============================================================================
   LEZEN — DE ENIGE LEZER
   ========================================================================== */

/* Welke namen al zijn gemeld, zodat een lus geen logboek volschrijft. Dezelfde
   vorm als `gemeld` in api/rapport/omgeving.js; die laag kon hier niet worden
   hergebruikt omdat zij een GETALSGRENS leest en geen schakelaar. */
const gemeld = new Set();

function waarschuw(naam, ruw, gekozen) {
  if (gemeld.has(naam)) return;
  gemeld.add(naam);
  console.warn(
    `[vlaggen] ${naam}=${JSON.stringify(ruw)} is geen 'aan' en geen 'uit'; `
    + `de standaard ${gekozen ? 'aan' : 'uit'} blijft gelden. Gebruik ${AAN[0]} of ${UIT[0]}.`,
  );
}

/** Alleen voor toetsen: de meldstand leegmaken. */
export function _vergeetMeldingen() {
  gemeld.clear();
}

/**
 * De stand van één vlag, met de herkomst van die stand erbij.
 *
 * @param {string} sleutel
 * @param {{omgeving?: object}} [opties] `omgeving` vervangt `process.env`, zodat
 *   een toets de KOPPELING kan meten in plaats van zijn eigen proces vast te
 *   pinnen. Zonder voorraad X, met voorraad Y.
 * @returns {{sleutel: string, aan: boolean, bron: 'omgeving'|'standaard'|'standaard_na_afwijzing',
 *   ruw: string|null, publiek: boolean}}
 */
export function standVan(sleutel, { omgeving = process.env } = {}) {
  const def = vlagdefinitie(sleutel);
  if (!def) {
    /* EEN ONBEKENDE SLEUTEL IS GEEN TOESTEMMING. Dezelfde regel als `mag()` in
       scripts/rapport/capaciteit/bron.mjs: een typefout in een sleutel mag
       nooit als 'aan' lezen, en een aanroeper die `.aan` uitleest op undefined
       crasht. Liever een eerlijk `false` met de reden erbij. */
    return {
      sleutel: String(sleutel),
      aan: false,
      bron: 'standaard',
      ruw: null,
      publiek: true,
      waarom: `'${sleutel}' is geen bekende vlag; bekend zijn: ${SLEUTELS.join(', ')}`,
    };
  }

  const ruw = omgeving?.[def.omgeving];
  if (ruw === undefined || ruw === null || String(ruw).trim() === '') {
    return { sleutel: def.sleutel, aan: def.standaard, bron: 'standaard', ruw: null, publiek: def.publiek };
  }

  const genormaliseerd = String(ruw).trim().toLowerCase();
  if (AAN.includes(genormaliseerd)) {
    return { sleutel: def.sleutel, aan: true, bron: 'omgeving', ruw: String(ruw), publiek: def.publiek };
  }
  if (UIT.includes(genormaliseerd)) {
    return { sleutel: def.sleutel, aan: false, bron: 'omgeving', ruw: String(ruw), publiek: def.publiek };
  }

  /* ONLEESBAAR. Niet 'aan', en ook niet stil. Zie eigenschap 2 in de kop. */
  waarschuw(def.omgeving, ruw, def.standaard);
  return {
    sleutel: def.sleutel,
    aan: def.standaard,
    bron: 'standaard_na_afwijzing',
    ruw: String(ruw),
    publiek: def.publiek,
  };
}

/**
 * Staat deze vlag aan? De vorm die elk aangrijppunt gebruikt.
 *
 * @param {string} sleutel
 * @param {{omgeving?: object}} [opties]
 * @returns {boolean}
 */
export function staatAan(sleutel, opties = {}) {
  return standVan(sleutel, opties).aan === true;
}

/**
 * De reden die een aangrijppunt teruggeeft wanneer het weigert. Één formulering
 * voor alle twaalf, zodat een lezer van een weigering altijd dezelfde vorm
 * ziet en de omgevingsvariabele in het antwoord staat.
 */
export function weigering(sleutel) {
  const def = vlagdefinitie(sleutel);
  if (!def) return `de vlag '${sleutel}' bestaat niet, en een onbekende vlag geeft geen toestemming`;
  return `de vlag '${def.sleutel}' (${def.onderdeel}) staat UIT. Zet ${def.omgeving}=aan om hem te activeren.`;
}

/**
 * De hele stand, voor het beheerscherm en voor `scripts/activeer.mjs`.
 *
 * ER STAAT GEEN SLEUTELWAARDE IN. Een vlag is geen geheim, maar deze uitkomst
 * gaat naar een scherm en naar een logboek; `ruw` draagt daarom alleen de
 * waarde van een VLAG en nooit iets uit een andere variabele.
 */
export function alleStanden({ omgeving = process.env } = {}) {
  const standen = VLAGGEN.map((v) => {
    const s = standVan(v.sleutel, { omgeving });
    return {
      sleutel: v.sleutel,
      onderdeel: v.onderdeel,
      omgeving: v.omgeving,
      aan: s.aan,
      bron: s.bron,
      standaard: v.standaard,
      publiek: v.publiek,
      aangrijppunt: v.aangrijppunt,
      wat_uit_doet: v.wat_uit_doet,
    };
  });
  return {
    bron: '§57 · scripts/vlaggen.mjs',
    aantal: standen.length,
    aan: standen.filter((s) => s.aan).length,
    uit: standen.filter((s) => !s.aan).length,
    publiek_en_aan: standen.filter((s) => s.publiek && s.aan).map((s) => s.sleutel),
    /* AFWIJKINGEN VAN DE STANDAARD APART. Een beheerder die een storing
       onderzoekt, wil als eerste weten wat er in DEZE opstelling anders staat
       dan het register voorschrijft — niet twaalf regels waarvan tien
       voorspelbaar zijn. */
    afwijkend: standen.filter((s) => s.aan !== s.standaard).map((s) => s.sleutel),
    /* INRICHTINGSFOUTEN APART. `standaard_na_afwijzing` betekent dat er een
       onleesbare waarde in de omgeving stond. Dat is geen stand maar een
       typefout, en hij hoort niet als gewone `uit` te lezen. */
    onleesbaar: standen.filter((s) => s.bron === 'standaard_na_afwijzing').map((s) => s.sleutel),
    vlaggen: standen,
  };
}
