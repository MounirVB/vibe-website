/* ============================================================================
   DE COMMERCIËLE OPVOLGING — NEGEN ACTIES, HUN AANLEIDING EN HUN GRENS
   ----------------------------------------------------------------------------
   §12 van de Final Completion-opdracht noemt negen dingen die ondersteund
   moeten worden, en noemt ze bij naam:

     rapportageverstrekking · ontvangstbevestiging · uitnodiging voor
     aanvullende gegevens · interne leadtoewijzing · herinnering aan
     openstaande gegevens · uitnodiging voor een adviesgesprek · technische
     review · businesscasevoorbereiding · offertevoorbereiding

   plus vier eisen die bepalen hoe deze laag eruit mag zien: gebruik de
   BESTAANDE CRM- en e-mailadapters, ontwikkel en toets templates, triggers,
   wachtrijen en statusovergangen LOKAAL, gebruik een GEÏSOLEERDE mailomgeving,
   en benader GEEN echte klanten.

   ───────────────── WAT HIER NIET WORDT GEBOUWD ──────────────────────────────
   NIET: een tweede toestandsmachine. `api/rapport/niveaus.js` heeft de acht
   `GESPREK`-standen en de `OVERGANGEN`-tabel. Elke actie hieronder hangt aan
   één van die standen of aan één van die overgangen, en geen enkele actie
   verzint een eigen stand. De trigger van actie 9 gaat zelfs niet zelf na of
   de twee reviews er zijn: hij vraagt het aan `mag()`, zodat de voorwaarde op
   één plek staat en meebeweegt als de tabel verandert.

   NIET: een tweede mail- of CRM-adapter (§7). `voerUit()` doet niets zelf: hij
   geeft aan `mail.stuurRapportage`, `mail.stuurOpvolging` en `crm.zetStatus`.
   De verzendweg, de idempotentiesleutel naar de maildienst, de testmodus en de
   succesbepaling van de leadroute blijven waar ze stonden.

   NIET: een tweede wachtrij. `maakOpvolgwachtrij()` is de bestaande
   `Wachtrij` uit `api/rapport/wachtrij.js` met een werker die één geplande
   actie uitvoert.

   NIET: een tweede bewaarplek voor persoonsgegevens. Het opvolgGROOTBOEK in
   het dossier draagt WELKE actie bij WELKE aanleiding is afgegaan en of dat
   lukte — en nooit een naam, een e-mailadres of een telefoonnummer. Zou het
   die wel dragen, dan ontstond er een plek die `verwijderAanvrager()` in
   `scripts/qa/privacy/bewaarbeleid.mjs` niet kent, en dan is een
   verwijderingsverzoek stil onvolledig. De twee plekken die de opvolging WEL
   vult — `mail.verzonden` en `crm.geregistreerd` — staan al in `BEWAARPLEKKEN`
   van diezelfde laag.

   WAAR HET GROOTBOEK LANDT, gemeten in deze sessie: `bewaarDossier()` in
   `api/rapport/intern-niveaus.js` schrijft het niveaudossier met
   `opslag.werkBij(id, { dossier })`. Het grootboek erft daardoor de
   bewaartermijn en de opruimroutine van de rapportage zelf en wordt geen
   tweede termijn die niemand onderhoudt. Zonder die route staat het grootboek
   alleen in het geheugen en plant de volgende ronde precies wat nog open
   staat — ook dat is veilig, want de aanleidingen komen uit de historie en
   niet uit een teller.

   ───────────────── VIER METINGEN DIE DE TABEL HEBBEN BEPAALD ────────────────
   Gemeten in deze sessie, in deze werkboom, en elke meting noemt de regel:

   1. DE RAPPORTAGEMAIL WORDT AL VERSTUURD. `api/rapport/index.js:115` roept
      `mail.stuurRapportage()` aan en schrijft op regel 121 `geleverd` in de
      meta zodra dat lukte. Actie 1 mag dus niet blind opnieuw versturen; haar
      `nietAls` leest dat veld. Wat zij WEL doet, is de levering die MISLUKTE
      opnieuw aanbieden — gemeten gat: bij `mailUitkomst.ok === false` blijft
      `geleverd` op null en biedt niets in deze repository hem nog een keer aan.

      EN DAT BEZWAAR BLOKKEERDE TE VEEL, gemeten als bevinding B-03. Actie 1 is
      de ENIGE die de leadfasen RAPPORTAGE_GEGENEREERD en RAPPORTAGE_GELEVERD
      vastlegt, en `nietAls` is per actie alles-of-niets. Zodra `maakEnBewaar()`
      de mail had geleverd — dus bij ELKE geslaagde levering — viel met de mail
      ook de CRM-poot weg, bleef de lead op LEADSTATUS[0] staan, en weigerde
      `magOvergaan()` daarna de fasen 3, 4 en 5 die de acties 2, 6 en 8 willen.
      Elke succesvol geleverde lead bleef zo eeuwig op fase 0. Daarom kan een
      bezwaar nu tegen ÉÉN POOT gelden in plaats van tegen de hele actie: 'al
      geleverd' blokkeert de MAIL en niet de twee leadfasen. Zie `POOT` en
      `weegBezwaar()`.

   2. DE LEADSTATUS BEWEEGT NERGENS. `crm.zetStatus()` heeft in deze hele boom
      precies één aanroeper, en dat is `api/test/rapportketen.test.mjs:313`.
      Geen productieregel zet een lead ooit verder dan `LEADSTATUS[0]`. Vier
      acties hieronder zetten hem wel, elk één fase, en elke stap gaat door de
      bestaande `magOvergaan()`-poort.

   3. `toegewezen_aan` EN `vervolgactie` HEBBEN GEEN SCHRIJVER. Beide velden
      staan in `nieuwDossier()` (regel 142 en 143) en worden in
      `dossierstand()` (regel 290 en 291) gelezen, en nergens gezet. De
      kanalen INTERNE_TOEWIJZING en TAAK zijn die schrijvers. Zij raken de
      GESPREKSTAND niet: een toewijzing en een taak zijn geen statusovergang,
      en `verzet()` blijft de enige die `gesprek` verandert.

   4. ER IS GEEN MEDEWERKERSREGISTER. Niets in deze repository kent de namen
      van verkopers. Een toewijzing gaat daarom naar ÉÉN benoemde bestemming
      uit de configuratie en niet naar een persoon; een omslagbeurt over een
      verzonnen namenlijst zou precies het soort invulling zijn dat §12 niet
      vraagt. Dat is een grens en geen oplossing: zodra er een register is,
      hangt hij aan `TOEWIJZING_BESTEMMING`.

   ───────────────── DRIE REGELS DIE DEZE LAAG DRAGEN ─────────────────────────
   A. ÉÉN ACTIE PER DOSSIER PER AANLEIDING, ÉÉN KEER. De AANLEIDING is niet de
      actie en niet de stand, maar de GEBEURTENIS: de regel in `historie` die
      de stand of de overgang veroorzaakte, bij index. Daardoor is een tweede
      uitnodiging na een correctieronde een NIEUWE aanleiding en gaat de
      herinnering daar opnieuw bij af — terwijl dezelfde uitnodiging twee keer
      plannen niets doet. Dit leunt op regel 2 van `niveaus.js`: de historie
      gaat nooit weg, dus een index verschuift niet.

   B. EEN AFGEGANE ACTIE WORDT NIET HERKANST. Lukte de mail niet, dan staat dat
      in het grootboek mét de reden, en de actie gaat niet opnieuw af. Liever
      één bericht te weinig dan twee keer hetzelfde bericht naar dezelfde
      klant; §12 sluit af met "geen echte klanten benaderen" en een
      opvolgmotor die bij elke storing opnieuw begint, is precies de motor die
      dat op een dag wel doet. `openstaandeFouten()` maakt die mislukkingen
      zichtbaar voor een mens.

   C. EEN TOESTANDSACTIE VERVALT, EEN OVERGANGSACTIE NIET. Een herinnering voor
      gegevens die binnen zijn, moet niet meer afgaan: haar trigger is een
      TOESTAND en die geldt alleen zolang het dossier er staat. Een
      ontvangstbevestiging gaat over iets wat GEBEURD is; die trigger is een
      OVERGANG en verjaart niet met de volgende stap. Dat verschil is geen
      detail — het is waarom de ene wachttijd mag hebben en de andere niet.
   ========================================================================== */
import { createHash } from 'node:crypto';
import {
  GESPREK, OVERGANGEN, mag, verzet, dossierstand,
} from './niveaus.js';
import { Wachtrij, GRENZEN } from './wachtrij.js';
import { LEADSTATUS } from '../../scripts/rapport/contracten.mjs';
import { rapportageBericht, maakMailadapter } from '../adapters/mail.js';
import { maakCrmAdapter } from '../adapters/crm.js';
import { eisGeenLek } from '../../scripts/rapport/financieel/lekpoort.mjs';
import {
  transportvormenVoorGemeente, gegevensNogAanTeLeveren,
} from '../../scripts/rapport/netbeheerder-intelligence.mjs';

/* ============================================================================
   DE GEÏSOLEERDE MAILOMGEVING — EEN BESTEMMING DIE NIET BESTAAT
   ----------------------------------------------------------------------------
   `.test` is door RFC 2606 gereserveerd en wordt door geen enkele resolver
   naar een echte mailserver gebracht. Dat is het verschil tussen een adres
   waarvan wij DENKEN dat het van ons is en een adres dat aantoonbaar niemand
   kan bereiken. Alle standaardbestemmingen in dit bestand staan daarom onder
   een gereserveerd topniveaudomein, en `toetsBestemmingen()` meet dat.
   ========================================================================== */
export const GERESERVEERDE_DOMEINEN = Object.freeze(['.test', '.invalid', '.example', '.localhost']);

/** De bestemming waar een geïsoleerde omgeving ELK bericht naartoe stuurt. */
export const TESTBESTEMMING = 'opvolging@vibe-opvolging.test';

/** Waar een interne toewijzing of een intern bericht heen gaat. */
export const INTERNE_BESTEMMING = process.env.OPVOLGING_INTERN || 'opvolgdesk@vibe-opvolging.test';

/** Aan wie een lead wordt toegewezen wanneer er geen register is. Zie meting 4. */
export const TOEWIJZING_BESTEMMING = process.env.OPVOLGING_TOEWIJZING || 'Vibe Energy · opvolgdesk';

/* ============================================================================
   HET MEDEWERKERSREGISTER — DE GRENS VAN METING 4, NU MET EEN DEUR
   ----------------------------------------------------------------------------
   Meting 4 in de koptekst zei: er is geen medewerkersregister, dus gaat een
   toewijzing naar ÉÉN benoemde bestemming. Dat was juist, en het eindigde met
   "zodra er een register is, hangt hij aan TOEWIJZING_BESTEMMING". Deze laag is
   dat register — en zij verzint geen namenlijst.

   DE NAMEN KOMEN UIT DE OMGEVING EN STAAN NIET IN DEZE REPOSITORY. Een naam is
   een persoonsgegeven; die hoort niet in een bestand dat in de geschiedenis
   blijft staan. `OPVOLGING_MEDEWERKERS` draagt ze, en zolang die variabele
   leeg is, doet deze laag EXACT wat zij deed: terugvallen op
   `TOEWIJZING_BESTEMMING`, met de reden erbij.

   DE VORM, en zij is met opzet klein: `sleutel=naam` of `sleutel=naam=bestemming`,
   gescheiden door een puntkomma. De sleutel is wat in het dossier en in het CRM
   belandt naast de naam, zodat een toewijzing navraagbaar is ook nadat iemand
   van naam verandert.

   EEN MISVORMDE REGEL VERDWIJNT NIET STIL. Zou hij dat doen, dan krijgt een
   deel van de dossiers een andere toewijzing om een reden die niemand ziet.
   Hij wordt een BEVINDING, en de aanroeper kan die lezen.

   EEN DUBBELE SLEUTEL WORDT GEWEIGERD en overschrijft de eerste niet. In een
   objectliteral wint de LAATSTE — dat heeft deze repository al eenentwintig
   requirementblokken gekost — en bij een medewerkersregister zou dat betekenen
   dat de dossiers van de eerste persoon stil bij de tweede belanden.
   ========================================================================== */
export const MEDEWERKERSVARIABELE = 'OPVOLGING_MEDEWERKERS';

export const TOEWIJZINGSOORT = Object.freeze({
  /** Een persoon uit het register. */
  MEDEWERKER: 'MEDEWERKER',
  /** De configuratiebestemming, omdat er geen register is. */
  BESTEMMING: 'BESTEMMING',
  /** Het dossier was al toegewezen; er is niets veranderd. */
  ONVERANDERD: 'ONVERANDERD',
});

/**
 * Leest het medewerkersregister uit de omgeving.
 *
 * @returns {{medewerkers: Array<{sleutel: string, naam: string, bestemming: string|null}>,
 *            gevuld: boolean, waarom: string|null, bevindingen: Array<{regel: string, waarom: string}>}}
 */
export function leesMedewerkers({ omgeving = process.env } = {}) {
  const ruw = typeof omgeving[MEDEWERKERSVARIABELE] === 'string'
    ? omgeving[MEDEWERKERSVARIABELE]
    : '';
  const bevindingen = [];
  const medewerkers = [];
  const gezien = new Set();

  for (const regel of ruw.split(';')) {
    const tekst = regel.trim();
    if (!tekst) continue;
    const delen = tekst.split('=').map((d) => d.trim());
    const [sleutel, naam, bestemming] = delen;
    if (delen.length < 2 || !sleutel || !naam) {
      bevindingen.push({
        regel: tekst,
        waarom: `'${tekst}' is geen regel van de vorm sleutel=naam (of sleutel=naam=bestemming); `
          + 'deze regel is niet in het register opgenomen',
      });
      continue;
    }
    if (gezien.has(sleutel)) {
      bevindingen.push({
        regel: tekst,
        waarom: `sleutel '${sleutel}' staat twee keer in het register; de tweede regel is geweigerd, `
          + 'want een sleutel die zich laat overschrijven legt de dossiers van de eerste persoon '
          + 'stil bij de tweede',
      });
      continue;
    }
    gezien.add(sleutel);
    medewerkers.push({ sleutel, naam, bestemming: bestemming || null });
  }

  return {
    medewerkers,
    gevuld: medewerkers.length > 0,
    waarom: medewerkers.length > 0
      ? null
      : `${MEDEWERKERSVARIABELE} is leeg of ontbreekt, dus er is geen medewerkersregister. `
        + 'Een toewijzing gaat daarom naar de configuratiebestemming en niet naar een persoon; '
        + 'de namenlijst is een invoer van de directie en wordt hier niet verzonnen.',
    bevindingen,
  };
}

/**
 * Wijst dit dossier toe: aan een medewerker uit het register, of — zonder
 * register — aan de configuratiebestemming.
 *
 * DE KEUZE IS DETERMINISTISCH EN GEEN OMSLAGBEURT. Een teller in dit proces zou
 * bij een herstart opnieuw beginnen en hetzelfde dossier aan iemand anders
 * geven; dan is de toewijzing niet navraagbaar. De sleutel van het dossier
 * bepaalt de index, dus hetzelfde dossier krijgt altijd dezelfde persoon en
 * verschillende dossiers verdelen zich over het register.
 *
 * @returns {{aan: string, soort: string, sleutel: string|null, op: string|null, waarom: string|null}}
 */
export function wijsToe(dossier, {
  register = leesMedewerkers(), bestemming = TOEWIJZING_BESTEMMING, nu = Date.now(),
} = {}) {
  if (dossier?.toegewezen_aan) {
    /* AL TOEGEWEZEN IS AL TOEGEWEZEN. Opnieuw toewijzen maakt onduidelijk wie
       het oppakt; dat bezwaar staat ook in `nietAls` van actie 4. */
    return {
      aan: dossier.toegewezen_aan,
      soort: TOEWIJZINGSOORT.ONVERANDERD,
      sleutel: dossier.toewijzing?.sleutel ?? null,
      op: dossier.toewijzing?.op ?? null,
      waarom: `dit dossier is al toegewezen aan ${dossier.toegewezen_aan}`,
    };
  }
  const lijst = register?.medewerkers || [];
  if (!lijst.length) {
    return {
      aan: bestemming,
      soort: TOEWIJZINGSOORT.BESTEMMING,
      sleutel: null,
      op: new Date(nu).toISOString(),
      waarom: register?.waarom
        || `er is geen medewerkersregister; de toewijzing gaat naar ${bestemming}`,
    };
  }
  const sleutel = String(dossier?.rapport_id ?? '');
  const getal = parseInt(createHash('sha256').update(sleutel).digest('hex').slice(0, 8), 16);
  const gekozen = lijst[getal % lijst.length];
  return {
    aan: gekozen.naam,
    soort: TOEWIJZINGSOORT.MEDEWERKER,
    sleutel: gekozen.sleutel,
    bestemming: gekozen.bestemming ?? null,
    op: new Date(nu).toISOString(),
    waarom: null,
  };
}

/* ============================================================================
   HET §18-KANAAL — WAT DE NETBEHEERDER HIER BIEDT, IN DE OPVOLGING
   ----------------------------------------------------------------------------
   Gemeten gat (G-c77f8ad0). §18 sluit af met: "Maak deze informatie
   daadwerkelijk beschikbaar in relevante rapportages, commerciële opvolging en
   SEO-pagina's", en vraagt per mogelijkheid de status, voorwaarden, doelgroep,
   geografische beschikbaarheid en officiële bron.

   IN DE RAPPORTAGE STOND ZIJ AL — `scripts/rapport/module-infrastructuur.mjs`
   bouwt er twee tabellen van. IN DE OPVOLGING NIET: dit bestand had nul
   treffers op transportvorm, netbeheerder en infrastructuur. De enige brug was
   het SIGNAAL `transportvormen_bekend` uit `leadmapping.js`, dat als los woord
   in de interne mail belandde. Een verkoper zag dus DAT er transportvormen
   bekend waren, en niet WELKE, met welke status of met welke voorwaarde.

   EN `gegevensNogAanTeLeveren()` HAD NUL PRODUCTIE-AANROEPERS. Dat is precies
   de functie die §18 in de opvolging wil zien: wat moet deze klant nog
   aanleveren voordat een vorm te beoordelen is. Zij wordt hier aangeroepen en
   niet nagemaakt.

   DE MODULE WORDT NIET GELEZEN MAAR HET REGISTER. `module-infrastructuur.mjs`
   levert gerenderde tabellen — rijen met tekst — en geen machineleesbare
   vormen; gemeten op haar uitkomst, die `blokken` en `bijlage` draagt. Een
   opvolging die uit tabelrijen terugleest, leest de OPMAAK. Daarom komt deze
   laag langs dezelfde weg als die module zelf: `transportvormenVoorGemeente()`.

   NIET GEMETEN IS GEEN LEGE LIJST. Zonder gemeentecode, zonder vastgestelde
   netbeheerder of met een onleesbaar register staat er `gemeten: false` met de
   reden. Een lege lijst leest als "er valt hier niets te halen", en dat is een
   andere uitspraak.
   ========================================================================== */
export function netbeheerderOpvolging({
  gemeentecode = null, aangeleverd = [], register = null, nu = null,
} = {}) {
  const leeg = (waarom) => ({
    gemeten: false, waarom, netbeheerder: null, gemeentecode: gemeentecode ?? null,
    vormen: [], telling: { vormen: 0, hier_aantoonbaar: 0, verouderd: 0, met_ontbrekende_gegevens: 0 },
  });
  if (!gemeentecode) {
    return leeg('er is geen gemeentecode bekend voor dit dossier, dus is er geen netbeheerder '
      + 'vastgesteld en zijn er geen transportvormen gemeten');
  }
  let uit;
  try {
    uit = transportvormenVoorGemeente(gemeentecode, {
      ...(register ? { register } : {}),
      ...(nu ? { nu } : {}),
    });
  } catch (e) {
    return leeg(`het transportvormenregister is niet te lezen: ${e.message}`);
  }
  if (!uit.netbeheerder?.sleutel) {
    return leeg(uit.waarschuwingen?.[0]
      || `voor gemeentecode '${gemeentecode}' is geen netbeheerder vastgesteld; `
        + 'landelijke regelingen zijn geen lokale beschikbaarheid');
  }

  /* DE DRIE EMMERS KOMEN SAMEN MÉT HUN HERKOMST. `lokaal` is aantoonbaar hier,
     `mogelijk` is niet uitgesloten en `landelijk` is een kader — en die drie
     mogen in een gesprek niet door elkaar lopen. `geldt_hier` draagt dat
     onderscheid al per vorm; `emmer` maakt het leesbaar zonder een tweede
     waarheid te maken. UITGESLOTEN vormen gaan NIET mee: daarover is al
     vastgesteld dat zij hier niet gelden. */
  const vormen = [
    ...uit.lokaal.map((v) => ({ v, emmer: 'LOKAAL' })),
    ...uit.mogelijk.map((v) => ({ v, emmer: 'MOGELIJK' })),
    ...uit.landelijk.map((v) => ({ v, emmer: 'LANDELIJK' })),
  ].map(({ v, emmer }) => ({
    sleutel: v.sleutel,
    naam: v.naam,
    emmer,
    status: v.status,
    status_reden: v.status_reden ?? null,
    voorwaarden: Array.isArray(v.voorwaarden) ? v.voorwaarden : [],
    doelgroep: v.doelgroep ?? null,
    geografische_beschikbaarheid: v.geografische_beschikbaarheid ?? null,
    bron: v.bron ?? null,
    landelijk: v.landelijk === true,
    aanvraagbaar: v.aanvraagbaar === true,
    geldt_hier: v.geldt_hier ?? null,
    geldt_hier_waarom: v.geldt_hier_waarom ?? null,
    verouderd: v.verouderd === true,
    /* DE FUNCTIE DIE GEEN PRODUCTIE-AANROEPER HAD. */
    nog_aan_te_leveren: gegevensNogAanTeLeveren(v, { aangeleverd }),
  }));

  return {
    gemeten: true,
    waarom: null,
    netbeheerder: uit.netbeheerder.sleutel,
    netbeheerdernaam: uit.netbeheerder.naam ?? null,
    gemeentecode: uit.gemeentecode ?? gemeentecode,
    vormen,
    waarschuwingen: uit.waarschuwingen || [],
    telling: {
      vormen: vormen.length,
      hier_aantoonbaar: vormen.filter((v) => v.emmer === 'LOKAAL').length,
      verouderd: vormen.filter((v) => v.verouderd).length,
      met_ontbrekende_gegevens: vormen.filter((v) => v.nog_aan_te_leveren.aantal_ontbrekend > 0).length,
    },
  };
}

/* ============================================================================
   DE ONTVANGERPOORT — DE DOMEINGRENS IN HET UITVOERPAD ZELF
   ----------------------------------------------------------------------------
   GEMETEN GAT (G-b70fa699). De domeingrens hierboven gold alleen voor de
   STANDAARDBESTEMMINGEN van dit bestand en voor `maakGeisoleerdeOmgeving()`, en
   die functie heeft buiten de toetsen geen aanroeper: `api/server.js` en
   `scripts/dev-server.mjs` geven de gewone adapterfabriek mee. In het
   uitvoerpad kwam de ontvanger daarmee rechtstreeks uit het verzoeklichaam —
   `POST /niveaus/:id/opvolging` neemt `contact`, geeft het aan `maakContext()`
   en daar wordt `contact.email` de ontvanger. De enige grens die er dan nog
   stond, was de STANDAARDWAARDE van een omgevingsvariabele: zolang
   `MAIL_MODUS` niet op `live` staat, verstuurt de mailadapter niets.

   §12 eist een geïsoleerde mailomgeving en geen echte klanten. Die eis rustte
   dus op een gewoonte en niet op code. Deze poort zet hem in code.

   DE REGEL, en zij is met opzet niet strenger dan zij kan verantwoorden:
     · een adres onder een GERESERVEERD domein mag altijd — dat kan niemand
       bereiken, en dat is precies de bedoeling;
     · elk ANDER adres mag alleen wanneer de omgeving aantoonbaar naar buiten
       wijst, dus `MAIL_MODUS === 'live'`. Dan is het versturen naar een echte
       klant een BESLUIT dat iemand heeft genomen, en niet een gevolg van een
       standaardwaarde.

   WAT ER NIET WORDT GEDAAN: het adres repareren, vervangen of stil omleiden.
   Een poort die een bestemming verandert, levert een bericht af waarvan de
   afzender denkt dat het ergens anders heen ging. Deze poort WEIGERT, en de
   actie meldt dat er niets is uitgegaan.

   DIT IS GEEN TWEEDE OMGEVING. `maakGeisoleerdeOmgeving()` blijft wat zij was —
   drie grendels, en deze poort is er geen van. Zij leest dezelfde
   `GERESERVEERDE_DOMEINEN` en dezelfde variabele, zodat er niet twee lijsten
   bestaan die uiteen kunnen lopen.
   ========================================================================== */
export function keurOntvanger(adres, { omgeving = process.env } = {}) {
  const tekst = typeof adres === 'string' ? adres.trim() : '';
  if (!tekst) {
    /* AFWEZIG IS AFWEZIG, en geen bevinding van deze poort: een actie zonder
       ontvanger wordt elders al tegengehouden. Zou hier `ok: false` staan, dan
       zou een actie die met opzet geen mail stuurt een poortweigering krijgen. */
    return { ok: true, poort: 'niet van toepassing', waarom: null };
  }
  if (GERESERVEERDE_DOMEINEN.some((d) => tekst.toLowerCase().endsWith(d))) {
    return { ok: true, poort: 'gereserveerd domein', waarom: null };
  }
  if (omgeving.MAIL_MODUS === 'live') {
    return { ok: true, poort: 'MAIL_MODUS=live', waarom: null };
  }
  return {
    ok: false,
    poort: 'ontvangerpoort',
    waarom: 'de ontvanger staat niet onder een gereserveerd domein '
      + `(${GERESERVEERDE_DOMEINEN.join(', ')}) en MAIL_MODUS staat niet op 'live'. `
      + '§12 eist een geïsoleerde mailomgeving en geen echte klanten, dus gaat er niets uit. '
      + 'Lever een bestemming onder een gereserveerd domein mee, of zet de modus bewust om.',
  };
}

/* ========================================================== soorten en kanalen */

export const KANAAL = Object.freeze({
  /** Een bericht naar buiten, via de bestaande mailadapter. */
  MAIL: 'MAIL',
  /** Een lead aan een interne bestemming toewijzen, plus een intern bericht. */
  INTERNE_TOEWIJZING: 'INTERNE_TOEWIJZING',
  /** Een interne taak op het dossier. Geen bericht, geen CRM-aanroep. */
  TAAK: 'TAAK',
});

export const BESTEMMINGSOORT = Object.freeze({
  AANVRAGER: 'AANVRAGER',
  INTERN: 'INTERN',
  GEEN: 'GEEN',
});

export const TRIGGERSOORT = Object.freeze({
  /** Geldt zolang het dossier in die stand staat. Vervalt bij de volgende stap. */
  TOESTAND: 'TOESTAND',
  /** Gaat over een overgang die heeft PLAATSGEVONDEN. Vervalt niet. */
  OVERGANG: 'OVERGANG',
});

/* ============================================================================
   DE POTEN VAN EEN ACTIE — WAARTEGEN EEN BEZWAAR KAN GELDEN
   ----------------------------------------------------------------------------
   Eén actie kan twee dingen doen: een bericht sturen EN een leadfase
   vastleggen. Actie 1 doet dat beide. Zolang `nietAls` alleen de HELE actie
   kon blokkeren, nam één bezwaar tegen het bericht de leadfase mee — zie
   meting 1 in de koptekst. Een poot is daarom geen extra kanaal maar de
   kleinste eenheid waartegen een bezwaar nog iets betekent.

   GEEN TIENDE ACTIE EN GEEN TWEEDE TABEL. §12 noemt negen dingen, en
   `api/test/opvolging.test.mjs` eist dat ACTIES 1-op-1 op die negen
   opsommingsregels staat. Een leadfase in een eigen rij zetten zou daar
   omvallen, en terecht: het vastleggen van een fase is geen tiende eis maar
   een poot van de actie die haar waar maakt.
   ========================================================================== */
export const POOT = Object.freeze({
  /** Het bericht naar buiten of naar intern, plus de toewijzing die eraan hangt. */
  MAIL: 'MAIL',
  /** De leadfasen uit `crmstatussen`. */
  CRM: 'CRM',
  /** De interne taak op het dossier. */
  TAAK: 'TAAK',
});

/* DE EINDSTANDEN WORDEN AFGELEID EN NIET OPGESCHREVEN. Een stand zonder
   uitgaande overgang is een eindstand; dat staat in `OVERGANGEN` en hoort hier
   niet nog een keer te staan. Zou iemand AFGEROND een uitgang geven, dan
   beweegt deze lijst mee in plaats van stil te verouderen. */
export const EINDSTANDEN = Object.freeze(
  Object.entries(OVERGANGEN).filter(([, naar]) => naar.length === 0).map(([van]) => van),
);

/* ============================================================================
   DE NEGEN SJABLONEN
   ----------------------------------------------------------------------------
   Elk sjabloon levert een ONDERWERPREGEL en een TEKST, en geen HTML. De
   HTML-vorm maakt `alsParagrafen()` in de mailadapter; twee kopieën van
   hetzelfde bericht lopen uiteen en dan leest de ene helft van de ontvangers
   iets anders dan de andere.

   GEEN BEDRAGEN, EN DAT IS AFGEDWONGEN EN NIET AFGESPROKEN. `bouwSjabloon()`
   laat elke gerenderde tekst door `eisGeenLek()` uit
   `scripts/rapport/financieel/lekpoort.mjs`. Die poort kent de zes interne
   prijspostnamen uit het register, de woordenschat van de inkoopkant en de
   markeringen voor vertrouwelijk en synthetisch, en hij WEIGERT — hij
   waarschuwt niet. Een sjabloon dat een bedrag zou gaan dragen, gaat niet weg.

   HET EERSTE SJABLOON IS ER AL. `rapportageBericht()` in de mailadapter maakt
   de rapportagemail sinds de keten bestaat, inclusief de aparte tekst voor
   ONVOLDOENDE_DATA en de vervaldatum van de link. Dat sjabloon wordt hier
   AANGEROEPEN en niet nagemaakt.
   ========================================================================== */

/** Een opsomming van wat er nog aan gegevens open staat, met het gevolg erbij. */
function opsommingNogNodig(nogNodig, max = 6) {
  const lijst = (nogNodig || []).slice(0, max);
  if (!lijst.length) return '';
  return lijst.map((g) => `- ${g.label}${g.waarom ? ` — ${g.waarom}` : ''}`).join('\n');
}

function aanhef(voornaam) {
  return voornaam ? `Beste ${voornaam},` : 'Goedendag,';
}

/* ============================================================================
   HET §18-BLOK IN DE INTERNE TOEWIJZING
   ----------------------------------------------------------------------------
   WAT ER WEL IN STAAT: per vorm de naam, onze classificatie, of hij hier
   aantoonbaar geldt, hoeveel gegevens de klant nog moet aanleveren en de
   pagina waar wij het hebben gemeten. Dat is wat §18 per mogelijkheid vraagt,
   in de vorm waarin een verkoper er iets mee kan.

   WAT ER NIET IN STAAT: de volledige voorwaardenlijst. Die loopt per vorm op
   tot drie alinea's en staat volledig in de rapportage; een interne mail met
   negen keer drie alinea's wordt niet gelezen. Het AANTAL voorwaarden staat er
   wel, zodat te zien is dat er iets te lezen valt.

   EN HIJ ZEGT HET WANNEER ER NIETS IS GEMETEN. Een leeg blok leest als "er
   valt hier niets te halen", en dat is een andere uitspraak dan "wij hebben
   het niet vastgesteld".
   ========================================================================== */
const VORMEN_IN_DE_MAIL = 5;

function netbeheerderBlok(nb) {
  if (!nb || nb.gemeten !== true) {
    return [
      'Netbeheerder: NIET GEMETEN.',
      `Reden: ${nb?.waarom || 'er is voor dit dossier geen netbeheerdermeting meegegeven'}.`,
      'Dat is iets anders dan "er valt hier niets te halen" — er is niet gekeken.',
    ].join('\n');
  }
  const regels = nb.vormen.slice(0, VORMEN_IN_DE_MAIL).map((v) => {
    const nog = v.nog_aan_te_leveren;
    const gegevens = nog.niets_gemeten
      ? 'benodigde gegevens niet gemeten'
      : (nog.aantal_ontbrekend === 0
        ? 'alle benodigde gegevens zijn binnen'
        : `${nog.aantal_ontbrekend} van de ${nog.nodig.length} gegevens nog op te halen: ${nog.ontbrekend.join('; ')}`);
    return [
      `- ${v.naam}`,
      `  classificatie: ${v.status}${v.verouderd ? ' (VEROUDERD — opnieuw meten)' : ''}`,
      `  geldt hier: ${v.geldt_hier}${v.landelijk ? ' (landelijk kader, geen lokale toezegging)' : ''}`,
      `  doelgroep: ${v.doelgroep || 'niet vastgelegd'}`,
      `  voorwaarden: ${v.voorwaarden.length} vastgelegd — volledig in de rapportage`,
      `  ${gegevens}`,
      `  gemeten op: ${v.bron?.url || 'geen bron vastgelegd'}`,
    ].join('\n');
  });
  return [
    `Netbeheerder: ${nb.netbeheerdernaam || nb.netbeheerder} (gemeentecode ${nb.gemeentecode}).`,
    `Transportvormen: ${nb.telling.vormen} in beeld, ${nb.telling.hier_aantoonbaar} hier aantoonbaar, `
    + `${nb.telling.met_ontbrekende_gegevens} met gegevens die de klant nog moet aanleveren.`,
    nb.vormen.length > VORMEN_IN_DE_MAIL
      ? `De ${VORMEN_IN_DE_MAIL} meest relevante staan hieronder; de rest staat in de rapportage.`
      : '',
    ...regels,
  ].filter((r) => r !== '').join('\n');
}

const AFSLUITING = 'Met vriendelijke groet,\nVibe Energy';

export const SJABLONEN = Object.freeze({
  /* 1 — rapportageverstrekking. Bestaand sjabloon, hier aangeroepen. */
  RAPPORTAGE_VERSTREKKING: {
    bron: 'api/adapters/mail.js · rapportageBericht()',
    bouw: (ctx) => {
      const b = rapportageBericht({
        naam: ctx.naam, titel: ctx.titel, link: ctx.link,
        vervalt: ctx.vervalt, rapport_id: ctx.rapport_id, status: ctx.rapportstatus,
      });
      return { onderwerp: b.onderwerp, tekst: b.tekst };
    },
  },

  /* 2 — ontvangstbevestiging. */
  ONTVANGSTBEVESTIGING: {
    bron: 'dit bestand',
    bouw: (ctx) => ({
      onderwerp: `Wij hebben uw gegevens ontvangen${ctx.titel ? ` — ${ctx.titel}` : ''}`,
      tekst: [
        aanhef(ctx.voornaam), '',
        'Uw gegevens zijn binnen. Wij gebruiken ze voor de individuele energieanalyse',
        `van ${ctx.titel || 'uw pand'}.`, '',
        ctx.nog_nodig.length
          ? `Hier staat nog wat open — ${ctx.voortgangstekst}:\n${opsommingNogNodig(ctx.nog_nodig)}`
          : 'Alles wat wij voor de analyse nodig hebben, is nu compleet.',
        '',
        'Wij nemen contact met u op zodra de analyse klaar is. Hebt u iets verkeerd',
        'opgegeven? Stuurt u het gerust opnieuw; een correctie komt als nieuwe versie',
        'naast de eerste te staan en gaat niet verloren.', '',
        `Rapportnummer: ${ctx.rapport_id}`, '',
        AFSLUITING,
      ].join('\n'),
    }),
  },

  /* 3 — uitnodiging voor aanvullende gegevens. */
  UITNODIGING_GEGEVENS: {
    bron: 'dit bestand',
    bouw: (ctx) => ({
      onderwerp: `Aanvullende gegevens voor uw energieanalyse${ctx.titel ? ` — ${ctx.titel}` : ''}`,
      tekst: [
        aanhef(ctx.voornaam), '',
        `U hebt een ${ctx.niveaulabel ? ctx.niveaulabel.toLowerCase() : 'eerste energieanalyse'} ontvangen.`,
        'Die is opgemaakt uit openbare registers, met de bron per gegeven — en daar houdt',
        'het op. Wat er niet in staat, kunnen wij uit registers niet weten.', '',
        'Wilt u weten wat er bij ú te halen valt, dan hebben wij dit van u nodig:',
        opsommingNogNodig(ctx.nog_nodig),
        '',
        'U bepaalt zelf hoeveel u aanlevert. Elk gegeven ontsluit een stuk van de analyse;',
        'geen enkel gegeven is verplicht, en wij vragen niets wat wij zelf kunnen opzoeken.',
        '',
        ctx.link ? `U kunt ze aanleveren via uw rapportage: ${ctx.link}` : 'Antwoordt u gerust op deze mail.',
        '',
        `Rapportnummer: ${ctx.rapport_id}`, '',
        AFSLUITING,
      ].filter((r) => r !== null).join('\n'),
    }),
  },

  /* 4 — interne leadtoewijzing. Draagt met opzet GEEN contactgegevens:
         zie de koptekst, "niet: een tweede bewaarplek". */
  INTERNE_LEADTOEWIJZING: {
    bron: 'dit bestand',
    bouw: (ctx) => ({
      onderwerp: `Toegewezen — ${ctx.titel || 'rapportageaanvraag'} (${ctx.rapport_id})`,
      tekst: [
        `Dossier ${ctx.rapport_id} is toegewezen aan ${ctx.toewijzing}.`,
        /* DE SOORT VAN DE TOEWIJZING STAAT ERBIJ. Zonder die regel leest een
           configuratiebestemming als een persoon, en dan wacht iedereen op
           iemand die niet bestaat. */
        `Soort toewijzing: ${ctx.toewijzingsoort}${
          ctx.toewijzingsoort === 'BESTEMMING' ? ' — er is geen medewerkersregister ingesteld' : ''}.`,
        '',
        `Stand van het gesprek: ${ctx.gesprek}.`,
        `Haalbaar niveau nu: ${ctx.niveaulabel || 'onbekend'}.`,
        `Gegevens: ${ctx.voortgangstekst}.`,
        ctx.signalen.length ? `Signalen: ${ctx.signalen.join(', ')}.` : 'Signalen: geen.',
        '',
        ctx.nog_nodig.length
          ? `Nog op te halen:\n${opsommingNogNodig(ctx.nog_nodig)}`
          : 'Er staan geen gegevens meer open.',
        '',
        /* §18 — de netbeheerderinformatie, in het kanaal 'commerciële
           opvolging' dat zij volgens die paragraaf hoort te bereiken. */
        'WAT DE NETBEHEERDER HIER BIEDT',
        netbeheerderBlok(ctx.netbeheerder),
        '',
        'DIT BERICHT DRAAGT GEEN CONTACTGEGEVENS. Naam, e-mailadres en telefoonnummer',
        'staan bij de lead in het CRM; ze hier herhalen zou een tweede plek maken waar',
        'ze bewaard worden, buiten het bewaarbeleid.',
      ].join('\n'),
    }),
  },

  /* 5 — herinnering aan openstaande gegevens. */
  HERINNERING_GEGEVENS: {
    bron: 'dit bestand',
    bouw: (ctx) => ({
      onderwerp: 'Herinnering — er staan nog gegevens open voor uw analyse',
      tekst: [
        aanhef(ctx.voornaam), '',
        `Wij vroegen u ${ctx.dagenSindsAanleiding} dagen geleden een aantal gegevens over`,
        `${ctx.titel || 'uw pand'}. Die zijn nog niet binnen, en zonder die gegevens blijft uw`,
        'analyse op het niveau dat uit openbare registers haalbaar is.', '',
        `Dit staat nog open — ${ctx.voortgangstekst}:`,
        opsommingNogNodig(ctx.nog_nodig),
        '',
        'Wilt u er niet verder mee, dan is dat ook een antwoord: laat het ons weten en wij',
        'laten het hierbij. U krijgt van ons geen tweede herinnering voor dezelfde vraag.',
        '',
        `Rapportnummer: ${ctx.rapport_id}`, '',
        AFSLUITING,
      ].join('\n'),
    }),
  },

  /* 6 — uitnodiging voor een adviesgesprek. */
  UITNODIGING_ADVIESGESPREK: {
    bron: 'dit bestand',
    bouw: (ctx) => ({
      onderwerp: `Uitnodiging voor een adviesgesprek${ctx.titel ? ` over ${ctx.titel}` : ''}`,
      tekst: [
        aanhef(ctx.voornaam), '',
        'Uw gegevens zijn verwerkt en de individuele analyse staat klaar. Wat daarin',
        'opvalt, bespreken wij liever in een gesprek dan in een document: welke stappen',
        'bij uw aansluiting passen, welke orde van grootte realistisch is en wat er',
        'eerst moet gebeuren.', '',
        'Dat gesprek kost een halfuur en verplicht u tot niets. Antwoordt u op deze mail',
        'met twee momenten die u schikken, dan plannen wij het in.', '',
        `Rapportnummer: ${ctx.rapport_id}`, '',
        AFSLUITING,
      ].join('\n'),
    }),
  },

  /* 7 — technische review. Interne taak. */
  TECHNISCHE_REVIEW: {
    bron: 'dit bestand',
    bouw: (ctx) => ({
      onderwerp: `Technische review — ${ctx.titel || ctx.rapport_id}`,
      tekst: [
        `Dossier ${ctx.rapport_id} staat op ${ctx.gesprek} en vraagt een technische review.`,
        '',
        'Te beoordelen: de aansluiting en het transportvermogen tegen wat er fysiek bij kan,',
        'de dakconclusie, en of de aangeleverde gegevens elkaar niet tegenspreken.',
        '',
        `Gegevens: ${ctx.voortgangstekst}.`,
        ctx.markeringen.length ? `Markeringen uit de gegevens: ${ctx.markeringen.join('; ')}.` : 'Geen markeringen op de gegevens.',
        '',
        'Leg de uitkomst vast met legReviewVast(dossier, \'technisch\', { door, bevinding }).',
        'Zonder naam is er geen review — dat weigert die functie, en terecht: bij een klacht',
        'is de eerste vraag wie wat heeft beoordeeld.',
      ].join('\n'),
    }),
  },

  /* 8 — businesscasevoorbereiding. Interne taak. */
  BUSINESSCASEVOORBEREIDING: {
    bron: 'dit bestand',
    bouw: (ctx) => ({
      onderwerp: `Businesscase voorbereiden — ${ctx.titel || ctx.rapport_id}`,
      tekst: [
        `De technische review van dossier ${ctx.rapport_id} is vastgelegd. Daarmee kan de`,
        'businesscase worden voorbereid.', '',
        'Wat deze taak WEL is: de aannames klaarzetten en vastleggen welke prijsversie',
        'eronder hangt, zodat elke uitkomst herleidbaar blijft.',
        '',
        'Wat deze taak NIET is: bedragen in dit bericht zetten. Een businesscase draagt',
        'bedragen en hoort daarom door de lekpoort voordat hij iemand bereikt; een taak',
        'die de getallen alvast rondstuurt, loopt om die poort heen.',
        '',
        `Stand: ${ctx.gesprek}. Haalbaar niveau: ${ctx.niveaulabel || 'onbekend'}.`,
      ].join('\n'),
    }),
  },

  /* 9 — offertevoorbereiding. Interne taak, en met opzet GEEN overgang. */
  OFFERTEVOORBEREIDING: {
    bron: 'dit bestand',
    bouw: (ctx) => ({
      onderwerp: `Offerte voorbereiden — ${ctx.titel || ctx.rapport_id}`,
      tekst: [
        `Dossier ${ctx.rapport_id} heeft een businesscase en twee vastgelegde reviews:`,
        `technisch door ${ctx.reviewTechnisch || 'onbekend'}, financieel door ${ctx.reviewFinancieel || 'onbekend'}.`,
        'Daarmee mag de offertevoorbereiding beginnen.', '',
        'DEZE TAAK ZET DE STAND NIET VERDER. §10 houdt menselijke goedkeuring voor een',
        'definitieve commerciële offerte, en de overgang naar OFFERTE_IN_VOORBEREIDING',
        'draagt in de historie de naam van wie hem zette. Een motor die dat zelf doet,',
        'zet daar zijn eigen naam — en dan is er niemand die het besloot.',
        '',
        'Zet de overgang met verzet(dossier, \'OFFERTE_IN_VOORBEREIDING\', { door: <uw naam> }).',
      ].join('\n'),
    }),
  },
});

/* ============================================================================
   DE ACTIETABEL
   ----------------------------------------------------------------------------
   Als tabel en niet als reeks ifs, om dezelfde reden als `OVERGANGEN` in
   `niveaus.js`: een tabel is te lezen en een reeks ifs is te vergeten.

   De volgorde is die van §12, letterlijk. Dat is geen opmaak: `werkAf()`
   voert een plan in tabelvolgorde uit, en actie 3 verzet de stand. Stond zij
   voor actie 1, dan zou de rapportagemail in dezelfde ronde zijn aanleiding
   verliezen.

   ELKE KOLOM BESTAAT OM EEN REDEN:
     eis          de letterlijke term uit §12, zodat te zien is dat er negen zijn
     kanaal       mail, interne toewijzing of taak
     bestemming   wie het bericht krijgt — de aanvrager, intern, of niemand
     trigger      de TOESTAND of de OVERGANG die hem aanzet
     sjabloon     de sleutel in SJABLONEN
     wachttijdMs  hoe lang na de aanleiding hij mag afgaan
     crmstatussen welke leadfasen hij vastlegt, in deze volgorde, één fase per stap
     gevolg       de gespreksovergang die hij ZELF zet, via verzet()
     nietAls      de voorwaarde waaronder hij NIET afgaat, met de reden

   WAT `nietAls` MAG TERUGGEVEN, en dat zijn precies drie dingen:
     · `null`                       — geen bezwaar, de actie gaat volledig af;
     · een TEKST                    — de HELE actie gaat niet af, met die reden;
     · `{ poot, waarom }`           — alleen die POOT gaat niet af.
   Blijft er na een pootbezwaar geen enkele poot over, dan is het alsnog een
   bezwaar tegen de hele actie; `weegBezwaar()` rekent dat uit op één plek,
   zodat `plan()` en `voerUit()` niet elk hun eigen som maken.
   ========================================================================== */

const DAG = 24 * 60 * 60 * 1000;

/** Een ontvanger ontbreekt: dan is er geen bericht om te sturen. */
function geenOntvanger(ctx) {
  return ctx.ontvanger ? null : 'er is geen e-mailadres bekend; een bericht zonder ontvanger is geen opvolging';
}

export const ACTIES = Object.freeze([
  {
    sleutel: 'RAPPORTAGE_VERSTREKKING',
    nummer: 1,
    eis: 'Rapportageverstrekking',
    kanaal: KANAAL.MAIL,
    bestemming: BESTEMMINGSOORT.AANVRAGER,
    trigger: { soort: TRIGGERSOORT.TOESTAND, toestand: GESPREK.RAPPORTAGE_VERSTREKT },
    sjabloon: 'RAPPORTAGE_VERSTREKKING',
    wachttijdMs: 0,
    /* De rapportage is gemaakt EN geleverd; beide feiten zijn op dit moment
       waar en worden elk als eigen fase vastgelegd. Dat is geen sprong: de
       bestaande magOvergaan() keurt elke stap apart. */
    crmstatussen: ['RAPPORTAGE_GEGENEREERD', 'RAPPORTAGE_GELEVERD'],
    gevolg: null,
    /* HET BEZWAAR 'AL GELEVERD' GELDT TEGEN DE MAIL EN NIET TEGEN DE LEADFASEN.
       Zie meting 1 en bevinding B-03: het omgekeerde liet elke geleverde lead
       eeuwig op fase 0 staan. Dat de rapportage is GEGENEREERD en GELEVERD is
       juist dan waar — `geleverd` is het bewijs ervan.

       GEEN ONTVANGER BLOKKEERT WEL DE HELE ACTIE, en dat is geen inconsequentie:
       zonder adres is er geen levering, en dan is RAPPORTAGE_GELEVERD een fase
       die niets beschrijft.

       EN DE VOLGORDE VAN DIE TWEE BEZWAREN WAS DE HELE COMMERCIËLE STAART.
       Hier stond het adres EERST. In de productiestand van
       GET/POST /niveaus/:id/opvolging is er geen contact —
       `opslag.schoonAanvraag()` haalt het e-mailadres er bij het aanmaken uit,
       en dat hoort zo: contactgegevens gaan naar het CRM en niet naar de
       rapportopslag. Met het adres vooraan blokkeerde `geenOntvanger()` dus de
       HELE actie, inclusief haar twee leadfasen, terwijl `geleverd` gevuld was.

       GEMETEN GEVOLG, op een dossier met een bevestigde lead, `geleverd` gezet
       en geen contact: de leadstand bleef op RAPPORTAGE_AANGEVRAAGD, ook na
       drie rondes; omdat `volgendeStatussen()` maar één fase vooruit toestaat
       waren de fasen van actie 2, 6 en 8 daarna onbereikbaar; en actie 8 — die
       geen mail heeft en dus wél afging — boekte zichzelf als mislukt met
       'overgang van RAPPORTAGE_AANGEVRAAGD naar GEKWALIFICEERDE_LEAD is niet
       toegestaan' en ging volgens regel B nooit meer af. De hele keten van §29
       vanaf 'kwalificatie' stond daarmee in productie stil.

       `geleverd` WORDT NU EERST GEWOGEN, en de grond is dat het een FEIT is:
       `api/rapport/index.js` regel 129 zet het veld uitsluitend bij
       `mailUitkomst.ok` — dus alleen wanneer de mail werkelijk is uitgegaan.
       Is de rapportage geleverd, dan beschrijft RAPPORTAGE_GELEVERD iets, ook
       als dit proces het adres niet meer kan zien. Het bezwaar gaat dan tegen
       de MAIL (een tweede levering is dezelfde mail twee keer) en niet tegen de
       leadfasen.

       IS ER GEEN LEVERING EN GEEN ADRES, dan blokkeert de HELE actie nog
       steeds, en dat is onveranderd: zonder levering beschrijft
       RAPPORTAGE_GELEVERD niets. Dat geval heeft zijn eigen toets.

       DE TWEE TOETSEN DIE DEZE REPARATIE TEGENHIELDEN, zijn meegegaan en niet
       weggehaald. `api/test/crm-naad.test.mjs` pinde het oude gedrag vast op
       een opstelling die `geleverd` WEL gezet had — zijn eigen grond ("zonder
       adres is er geen levering") gold daar dus niet; die toets meet nu beide
       standen apart. Dat is in deze boom les nummer twaalf van dezelfde soort:
       een toets die het defect als gemeten gedrag vastlegt, houdt de reparatie
       tegen die hij moest bewaken.

       TWEE PAKKETTEN VONDEN DEZE OMKERING ONAFHANKELIJK VAN ELKAAR, in
       dezelfde ronde en elk in hun eigen werkboom: `ingangen` via de
       portefeuillereis en `crm-email-avg` via §20. Beide schreven dezelfde
       gemeten gevolgen op — de leadstand die op RAPPORTAGE_AANGEVRAAGD bleef,
       actie 8 die zichzelf als mislukt boekte en volgens regel B nooit meer
       afging. Dat is geen toeval maar een eigenschap van het defect: wie de
       keten vanaf welke kant ook uitvoert, komt op dezelfde volgorde uit. */
    nietAls: (ctx) => (ctx.geleverd
      ? {
        poot: POOT.MAIL,
        waarom: `de rapportage is op ${ctx.geleverd} al geleverd door api/rapport/index.js · maakEnBewaar(); `
          + 'een tweede levering is dezelfde mail twee keer'
          /* EN WAT ER ZONDER ADRES NOG WEL GEBEURT, want anders leest deze
             reden als een volledige blokkade. De mailpoot staat stil, de twee
             leadfasen niet — dat verschil is de hele reparatie hierboven, en
             een operator die alleen "dezelfde mail twee keer" ziet, kan niet
             weten of de commerciële staart doorloopt. */
          + (ctx.ontvanger ? '' : '. Er is bovendien geen e-mailadres bekend; de twee leadfasen '
            + 'leggen wél vast wat er is gebeurd'),
      }
      : geenOntvanger(ctx)),
  },
  {
    sleutel: 'ONTVANGSTBEVESTIGING',
    nummer: 2,
    eis: 'Ontvangstbevestiging',
    kanaal: KANAAL.MAIL,
    bestemming: BESTEMMINGSOORT.AANVRAGER,
    trigger: {
      soort: TRIGGERSOORT.OVERGANG,
      van: GESPREK.UITGENODIGD_VOOR_GEGEVENS,
      naar: GESPREK.GEGEVENS_ONTVANGEN,
    },
    sjabloon: 'ONTVANGSTBEVESTIGING',
    wachttijdMs: 0,
    crmstatussen: ['ADVIES_AANGEVRAAGD'],
    gevolg: null,
    nietAls: (ctx) => geenOntvanger(ctx),
  },
  {
    sleutel: 'UITNODIGING_GEGEVENS',
    nummer: 3,
    eis: 'Uitnodiging voor aanvullende gegevens',
    kanaal: KANAAL.MAIL,
    bestemming: BESTEMMINGSOORT.AANVRAGER,
    trigger: { soort: TRIGGERSOORT.TOESTAND, toestand: GESPREK.RAPPORTAGE_VERSTREKT },
    sjabloon: 'UITNODIGING_GEGEVENS',
    wachttijdMs: 0,
    crmstatussen: [],
    /* DE ENIGE ACTIE DIE DE STAND VERZET, en zij doet dat omdat de uitnodiging
       de stand MAAKT: een dossier is uitgenodigd zodra de uitnodiging eruit
       is, niet een stap eerder. De overgang gaat door `verzet()`, dus door
       dezelfde poort en met dezelfde historieregel als elke andere. */
    gevolg: { naar: GESPREK.UITGENODIGD_VOOR_GEGEVENS, waarom: 'de uitnodiging voor aanvullende gegevens is verstuurd' },
    nietAls: (ctx) => geenOntvanger(ctx)
      || (ctx.nog_nodig.length === 0
        ? 'er staat geen gegeven meer open om te vragen; een uitnodiging zonder vraag is ruis'
        : null),
  },
  {
    sleutel: 'INTERNE_LEADTOEWIJZING',
    nummer: 4,
    eis: 'Interne leadtoewijzing',
    kanaal: KANAAL.INTERNE_TOEWIJZING,
    bestemming: BESTEMMINGSOORT.INTERN,
    trigger: { soort: TRIGGERSOORT.TOESTAND, toestand: GESPREK.RAPPORTAGE_VERSTREKT },
    sjabloon: 'INTERNE_LEADTOEWIJZING',
    wachttijdMs: 0,
    crmstatussen: [],
    gevolg: null,
    nietAls: (ctx) => (ctx.dossier.toegewezen_aan
      ? `het dossier is al toegewezen aan ${ctx.dossier.toegewezen_aan}; een tweede toewijzing maakt onduidelijk wie het oppakt`
      : null),
  },
  {
    sleutel: 'HERINNERING_GEGEVENS',
    nummer: 5,
    eis: 'Herinnering aan openstaande gegevens',
    kanaal: KANAAL.MAIL,
    bestemming: BESTEMMINGSOORT.AANVRAGER,
    trigger: { soort: TRIGGERSOORT.TOESTAND, toestand: GESPREK.UITGENODIGD_VOOR_GEGEVENS },
    sjabloon: 'HERINNERING_GEGEVENS',
    /* VIJF DAGEN, en de reden dat het een getal in de tabel is en geen
       verborgen constante: dit is de enige actie die met opzet LATER afgaat.
       Korter dan de bewaartermijn van de rapportage (zeven dagen in
       api/rapport/opslag.js), want een herinnering naar een link die al
       vervalt, stuurt iemand naar een verlooppagina. */
    wachttijdMs: 5 * DAG,
    crmstatussen: [],
    gevolg: null,
    nietAls: (ctx) => geenOntvanger(ctx)
      || (ctx.nog_nodig.length === 0
        ? 'er staat geen gegeven meer open; een herinnering voor gegevens die binnen zijn, is een fout bericht'
        : null),
  },
  {
    sleutel: 'UITNODIGING_ADVIESGESPREK',
    nummer: 6,
    eis: 'Uitnodiging voor een adviesgesprek',
    kanaal: KANAAL.MAIL,
    bestemming: BESTEMMINGSOORT.AANVRAGER,
    trigger: {
      soort: TRIGGERSOORT.OVERGANG,
      van: GESPREK.GEGEVENS_ONTVANGEN,
      naar: GESPREK.ANALYSE_GEREED,
    },
    sjabloon: 'UITNODIGING_ADVIESGESPREK',
    wachttijdMs: 0,
    crmstatussen: ['TECHNISCHE_VERDIEPING'],
    gevolg: null,
    nietAls: (ctx) => geenOntvanger(ctx),
  },
  {
    sleutel: 'TECHNISCHE_REVIEW',
    nummer: 7,
    eis: 'Technische review',
    kanaal: KANAAL.TAAK,
    bestemming: BESTEMMINGSOORT.GEEN,
    trigger: { soort: TRIGGERSOORT.TOESTAND, toestand: GESPREK.ANALYSE_GEREED },
    sjabloon: 'TECHNISCHE_REVIEW',
    wachttijdMs: 0,
    crmstatussen: [],
    gevolg: null,
    nietAls: (ctx) => (ctx.dossier.technische_review?.door
      ? `de technische review is al vastgelegd door ${ctx.dossier.technische_review.door}`
      : null),
  },
  {
    sleutel: 'BUSINESSCASEVOORBEREIDING',
    nummer: 8,
    eis: 'Businesscasevoorbereiding',
    kanaal: KANAAL.TAAK,
    bestemming: BESTEMMINGSOORT.GEEN,
    trigger: { soort: TRIGGERSOORT.TOESTAND, toestand: GESPREK.ANALYSE_GEREED },
    sjabloon: 'BUSINESSCASEVOORBEREIDING',
    wachttijdMs: 0,
    crmstatussen: ['GEKWALIFICEERDE_LEAD'],
    gevolg: null,
    /* DE VOLGORDE BINNEN ÉÉN STAND. Actie 7 en 8 hangen aan dezelfde
       toestand, en 8 mag niet eerst: een businesscase op een analyse die
       technisch niet is nagekeken, rekent door op een aanname. */
    nietAls: (ctx) => {
      if (!ctx.dossier.technische_review?.door) {
        return 'de technische review is nog niet vastgelegd; een businesscase op een niet-nagekeken analyse rekent door op een aanname';
      }
      if (ctx.dossier.businesscase) return 'er is al een businesscase vastgelegd';
      return null;
    },
  },
  {
    sleutel: 'OFFERTEVOORBEREIDING',
    nummer: 9,
    eis: 'Offertevoorbereiding',
    kanaal: KANAAL.TAAK,
    bestemming: BESTEMMINGSOORT.GEEN,
    trigger: { soort: TRIGGERSOORT.TOESTAND, toestand: GESPREK.BUSINESSCASE_GEREED },
    sjabloon: 'OFFERTEVOORBEREIDING',
    wachttijdMs: 0,
    /* GEEN CRM-FASE. 'OFFERTE' betekent dat er een offerte is, en die is er
       pas als een mens hem uitbrengt (§10). Voorbereiding is geen offerte. */
    crmstatussen: [],
    gevolg: null,
    /* DE VOORWAARDE WORDT NIET HERHAALD MAAR GEVRAAGD. `OVERGANGEN` eist voor
       BUSINESSCASE_GEREED → OFFERTE_IN_VOORBEREIDING een technische EN een
       financiële review, elk met een naam. Zou die eis hier ook staan, dan
       zijn er twee lijsten die uiteen kunnen lopen — en dan nodigt deze laag
       uit voor een offerte die de tabel weigert. */
    nietAls: (ctx) => {
      const p = mag(ctx.dossier, GESPREK.OFFERTE_IN_VOORBEREIDING, {
        rapport: ctx.rapport, kwalificatie: ctx.kwalificatie,
      });
      return p.ok ? null : p.waarom;
    },
  },
]);

export const ACTIE = Object.freeze(
  Object.fromEntries(ACTIES.map((a) => [a.sleutel, a])),
);

/* ============================================================================
   ZELFCONTROLE BIJ IMPORT — EEN VERWIJZING DIE NIET BESTAAT, VALT HIER OM
   ----------------------------------------------------------------------------
   Een trigger die naar een stand verwijst die `niveaus.js` niet kent, of een
   leadfase die het contract niet kent, is een typefout die anders pas opvalt
   bij een klant die geen bericht krijgt. Daarom faalt de IMPORT. De toets in
   `api/test/opvolging.test.mjs` meet hetzelfde nog een keer, maar vanuit de
   bronbestanden — want een module die zichzelf goedkeurt, keurt ook een
   verkeerde tabel goed.
   ========================================================================== */
for (const a of ACTIES) {
  const t = a.trigger;
  if (t.soort === TRIGGERSOORT.TOESTAND) {
    if (!Object.hasOwn(GESPREK, t.toestand)) {
      throw new Error(`opvolging: actie ${a.sleutel} hangt aan '${t.toestand}', en dat is geen GESPREK-stand uit niveaus.js`);
    }
  } else if (t.soort === TRIGGERSOORT.OVERGANG) {
    const toegestaan = (OVERGANGEN[t.van] || []).some((o) => o.naar === t.naar);
    if (!toegestaan) {
      throw new Error(`opvolging: actie ${a.sleutel} hangt aan de overgang ${t.van} → ${t.naar}, en die staat niet in OVERGANGEN van niveaus.js`);
    }
  } else {
    throw new Error(`opvolging: actie ${a.sleutel} heeft triggersoort '${t.soort}', en die bestaat niet`);
  }
  for (const s of a.crmstatussen) {
    if (!LEADSTATUS.includes(s)) {
      throw new Error(`opvolging: actie ${a.sleutel} zet leadfase '${s}', en die staat niet in LEADSTATUS van contracten.mjs`);
    }
  }
  if (!Object.hasOwn(SJABLONEN, a.sjabloon)) {
    throw new Error(`opvolging: actie ${a.sleutel} verwijst naar sjabloon '${a.sjabloon}', en dat bestaat niet`);
  }
  if (a.gevolg && !Object.hasOwn(GESPREK, a.gevolg.naar)) {
    throw new Error(`opvolging: actie ${a.sleutel} wil verzetten naar '${a.gevolg.naar}', en dat is geen GESPREK-stand`);
  }
}

/* ============================================================================
   DE AANLEIDING — WELKE GEBEURTENIS, EN NIET WELKE STAND
   ========================================================================== */

/** De sleutel van één aanleiding. Zie regel A in de koptekst. */
export function aanleidingSleutel(actie, index, beschrijving) {
  return `${actie.sleutel}@${index}:${beschrijving}`;
}

/**
 * Alle gebeurtenissen in de historie waarbij deze actie hoort, oudste eerst.
 *
 * @returns {Array<{index: number, op: string, beschrijving: string, aanleiding: string, geldigNu: boolean}>}
 */
export function aanleidingenVoor(dossier, actie) {
  const historie = dossier?.historie || [];
  const t = actie.trigger;
  const uit = [];
  historie.forEach((h, index) => {
    if (t.soort === TRIGGERSOORT.TOESTAND) {
      if (h.naar !== t.toestand) return;
      const beschrijving = t.toestand;
      uit.push({
        index,
        op: h.op,
        beschrijving,
        aanleiding: aanleidingSleutel(actie, index, beschrijving),
        /* Regel C: een toestandsactie geldt alleen zolang het dossier er staat
           EN alleen voor de laatste keer dat hij er kwam. */
        geldigNu: dossier.gesprek === t.toestand,
      });
      return;
    }
    if (h.van !== t.van || h.naar !== t.naar) return;
    const beschrijving = `${t.van}>${t.naar}`;
    uit.push({
      index,
      op: h.op,
      beschrijving,
      aanleiding: aanleidingSleutel(actie, index, beschrijving),
      /* Regel C: een overgang is een feit en verjaart niet met de volgende stap. */
      geldigNu: true,
    });
  });
  return uit;
}

/** Het opvolggrootboek van een dossier. Leeg als er nog niets is afgegaan. */
export function grootboek(dossier) {
  return Array.isArray(dossier?.opvolging) ? dossier.opvolging : [];
}

/** Is deze aanleiding al afgegaan? */
export function alAfgegaan(dossier, aanleiding) {
  return grootboek(dossier).some((r) => r.aanleiding === aanleiding);
}

/** De acties die wel afgingen maar niet lukten — voor een mens, niet voor de motor. */
export function openstaandeFouten(dossier) {
  return grootboek(dossier).filter((r) => r.ok !== true);
}

/* ============================================================================
   DE CONTEXT — ALLES WAT EEN SJABLOON EN EEN VOORWAARDE NODIG HEBBEN
   ----------------------------------------------------------------------------
   De stand komt uit `dossierstand()` en wordt hier niet nagerekend. Dat is
   dezelfde uitkomst die de aanvrager en de verkoper te zien krijgen, en een
   opvolgbericht dat iets anders zegt dan het statusscherm, maakt ruzie met
   zijn eigen keten.
   ========================================================================== */
export function maakContext({
  dossier, rapport = null, kwalificatie = null, contact = null,
  geleverd = null, bestemming = null, nu = Date.now(), aanleidingOp = null,
  /* HET MEDEWERKERSREGISTER EN DE NETBEHEERDERMETING, elk met een terugval die
     doet wat deze laag vóór hen deed. Zij staan in de OPTIES en niet in een
     modulevaste waarde, zodat een toets de koppeling kan meten in plaats van
     de omgeving van de machine (valkuil 10). */
  register = null,
  netbeheerder = null,
}) {
  const stand = dossierstand(dossier, { rapport, kwalificatie });
  const medewerkers = register || leesMedewerkers();
  const toewijzing = wijsToe(dossier, { register: medewerkers, nu });
  /* DE NETBEHEERDERMETING HANGT AAN DE GEMEENTECODE VAN HET RAPPORT. Zonder
     rapport is er geen code, en dan staat er `gemeten: false` — zie
     `netbeheerderOpvolging()`. De aanroeper mag haar ook meegeven; dat is wat
     een toets doet die niet van het register op schijf wil afhangen. */
  const nb = netbeheerder || netbeheerderOpvolging({
    gemeentecode: rapport?.gemeente?.gemeentecode ?? null,
  });
  const email = contact?.email || null;
  const voornaam = contact?.naam ? String(contact.naam).trim().split(/\s+/)[0] : null;
  const dagen = aanleidingOp ? Math.max(0, Math.round((nu - Date.parse(aanleidingOp)) / DAG)) : null;
  return {
    dossier,
    rapport,
    kwalificatie,
    contact,
    nu,
    /* De BESTEMMING overrulet het e-mailadres van de aanvrager. Zo kan een
       geïsoleerde omgeving elk bericht naar één onbereikbaar adres leiden
       zonder dat een sjabloon of een actie daar iets van hoeft te weten. */
    ontvanger: bestemming || email,
    eigenlijkeOntvanger: email,
    geleverd,
    naam: contact?.naam || null,
    voornaam,
    titel: rapport?.titel || dossier?.titel || null,
    link: dossier?.link || null,
    vervalt: dossier?.vervalt || null,
    rapportstatus: rapport?.status || null,
    rapport_id: dossier?.rapport_id || null,
    gesprek: stand.gesprek,
    niveaulabel: stand.niveaulabel,
    voortgangstekst: stand.voortgang?.tekst || 'geen gegevens geteld',
    nog_nodig: stand.nog_nodig || [],
    markeringen: stand.markeringen || [],
    signalen: Array.isArray(dossier?.signalen) ? dossier.signalen : [],
    /* `toewijzing` BLIJFT EEN TEKST. Het sjabloon zet hem in een zin
       ("toegewezen aan ..."), en `api/test/opvolging.test.mjs` leest die zin;
       er een object van maken zou daar '[object Object]' opleveren. Wie de
       SOORT nodig heeft, leest `toewijzingsoort` of `toewijzingstand`. */
    toewijzing: toewijzing.aan,
    toewijzingsoort: toewijzing.soort,
    toewijzingstand: toewijzing,
    medewerkersregister: medewerkers,
    /* DE NETBEHEERDERMETING VAN §18. */
    netbeheerder: nb,
    reviewTechnisch: dossier?.technische_review?.door || null,
    reviewFinancieel: dossier?.financiele_review?.door || null,
    dagenSindsAanleiding: dagen === null ? 'enkele' : dagen,
    stand,
  };
}

/* ============================================================================
   HET SJABLOON BOUWEN — EN DE LEKPOORT ERLANGS
   ========================================================================== */

/**
 * Rendert één sjabloon en laat het door `eisGeenLek()`.
 *
 * De poort krijgt ONDERWERP en TEKST samen, want een lek in een onderwerpregel
 * is een lek in een mailoverzicht — de plek waar het bij de meeste mensen het
 * eerst staat.
 *
 * @throws als de poort een bevinding heeft. Dan gaat het bericht NIET weg.
 */
export function bouwSjabloon(actie, ctx) {
  const sjabloon = SJABLONEN[actie.sjabloon];
  const b = sjabloon.bouw(ctx);
  const onderwerp = String(b.onderwerp || '').trim();
  const tekst = String(b.tekst || '').trim();
  if (!onderwerp || !tekst) {
    throw new Error(`opvolging: sjabloon ${actie.sjabloon} leverde geen onderwerp of geen tekst`);
  }
  eisGeenLek({ html: `${onderwerp}\n${tekst}`, naam: `sjabloon ${actie.sjabloon}` });
  return { onderwerp, tekst, bron: sjabloon.bron };
}

/* ============================================================================
   DE POTEN VAN ÉÉN ACTIE, EN HET WEGEN VAN HAAR BEZWAAR
   ========================================================================== */

/**
 * Welke poten heeft deze actie werkelijk? Afgeleid uit de tabel en niet nog
 * een keer opgeschreven; een tweede lijst zou uiteen gaan lopen met de eerste.
 *
 * @returns {string[]} sleutels uit POOT
 */
export function poten(actie) {
  const uit = [];
  if (actie.kanaal === KANAAL.MAIL || actie.kanaal === KANAAL.INTERNE_TOEWIJZING) uit.push(POOT.MAIL);
  if (actie.kanaal === KANAAL.TAAK) uit.push(POOT.TAAK);
  if (actie.crmstatussen.length) uit.push(POOT.CRM);
  return uit;
}

/**
 * Weegt het bezwaar van één actie: geldt het tegen de HELE actie of tegen één
 * POOT? Deze som staat op één plek, want `plan()` en `voerUit()` moeten
 * hetzelfde antwoord krijgen — anders staat een actie open die vervolgens
 * niets doet, of omgekeerd.
 *
 * @returns {{heleActie: string|null, overgeslagen: Record<string,string>}}
 */
export function weegBezwaar(actie, ctx) {
  const ruw = actie.nietAls ? actie.nietAls(ctx) : null;
  if (!ruw) return { heleActie: null, overgeslagen: {} };
  if (typeof ruw === 'string') return { heleActie: ruw, overgeslagen: {} };

  /* EEN BEZWAAR TEGEN EEN POOT DIE DEZE ACTIE NIET HEEFT, IS EEN TYPEFOUT die
     anders stil niets blokkeert. Daarom valt hij hier om en niet bij een klant. */
  if (!Object.hasOwn(POOT, ruw.poot) || !ruw.waarom) {
    throw new Error(
      `opvolging: nietAls van ${actie.sleutel} gaf ${JSON.stringify(ruw)} terug. Dat hoort null, `
      + 'een tekst, of { poot, waarom } met een poot uit POOT te zijn.',
    );
  }
  const aanwezig = poten(actie);
  if (!aanwezig.includes(ruw.poot)) {
    throw new Error(
      `opvolging: nietAls van ${actie.sleutel} maakt bezwaar tegen poot '${ruw.poot}', en die actie `
      + `heeft alleen ${aanwezig.join(', ') || 'geen enkele poot'}.`,
    );
  }

  /* BLIJFT ER NIETS OVER, DAN IS HET ALSNOG DE HELE ACTIE. Een actie die
     'open' heet en daarna nul dingen doet, is een lege boeking. */
  const over = aanwezig.filter((p) => p !== ruw.poot);
  if (!over.length) return { heleActie: ruw.waarom, overgeslagen: {} };
  return { heleActie: null, overgeslagen: { [ruw.poot]: ruw.waarom } };
}

/* ============================================================================
   PLAN — WAT STAAT ER NU OPEN
   ========================================================================== */

/**
 * Welke acties staan voor dit dossier open, welke wachten nog, welke zijn
 * geblokkeerd en welke zijn al afgegaan.
 *
 * @param {object} dossier het niveaudossier uit `niveaus.js`
 * @param {object} [opties] {nu, rapport, kwalificatie, contact, geleverd, bestemming}
 * @returns {{open: Array, wacht: Array, geblokkeerd: Array, gedaan: Array,
 *            gemist: Array, eindstand: string|null}}
 */
export function plan(dossier, opties = {}) {
  const nu = opties.nu ?? Date.now();
  const open = [];
  const wacht = [];
  const geblokkeerd = [];
  const gemist = [];
  const gedaan = grootboek(dossier).map((r) => ({ actie: r.actie, aanleiding: r.aanleiding, op: r.op, ok: r.ok }));

  /* EEN AFGEWEZEN OF AFGEROND GESPREK KRIJGT GEEN OPVOLGING, en dat staat niet
     negen keer in de tabel maar één keer hier. De lijst eindstanden komt uit
     `OVERGANGEN`; zie EINDSTANDEN. */
  if (EINDSTANDEN.includes(dossier?.gesprek)) {
    return {
      open: [],
      wacht: [],
      geblokkeerd: ACTIES.map((a) => ({
        actie: a.sleutel,
        waarom: `het gesprek staat op '${dossier.gesprek}', een eindstand; een nieuw gesprek is een nieuw dossier`,
      })),
      gedaan,
      gemist: [],
      eindstand: dossier.gesprek,
    };
  }

  for (const actie of ACTIES) {
    const aanleidingen = aanleidingenVoor(dossier, actie);
    if (!aanleidingen.length) continue;

    const laatste = aanleidingen[aanleidingen.length - 1];

    /* OUDERE AANLEIDINGEN WORDEN NIET INGEHAALD. Wie twee keer is uitgenodigd
       en de eerste keer geen herinnering kreeg, krijgt er nu geen twee. Dat
       verzwijgen zou wel makkelijk zijn, dus staat het in `gemist` — voor het
       beheerscherm en niet voor de motor. */
    for (const a of aanleidingen.slice(0, -1)) {
      if (!alAfgegaan(dossier, a.aanleiding)) {
        gemist.push({ actie: actie.sleutel, aanleiding: a.aanleiding, op: a.op });
      }
    }

    if (alAfgegaan(dossier, laatste.aanleiding)) continue;

    if (!laatste.geldigNu) {
      gemist.push({ actie: actie.sleutel, aanleiding: laatste.aanleiding, op: laatste.op });
      continue;
    }

    const ctx = maakContext({ ...opties, dossier, nu, aanleidingOp: laatste.op });
    const bezwaar = weegBezwaar(actie, ctx);
    if (bezwaar.heleActie) {
      geblokkeerd.push({ actie: actie.sleutel, aanleiding: laatste.aanleiding, waarom: bezwaar.heleActie });
      continue;
    }

    const klaarOp = Date.parse(laatste.op) + actie.wachttijdMs;
    const regel = {
      actie: actie.sleutel,
      nummer: actie.nummer,
      eis: actie.eis,
      kanaal: actie.kanaal,
      bestemming: actie.bestemming,
      aanleiding: laatste.aanleiding,
      aanleidingOp: laatste.op,
      klaarOp: new Date(klaarOp).toISOString(),
    };
    /* EEN OVERGESLAGEN POOT STAAT IN HET PLAN, zodat een beheerscherm kan zien
       dat deze actie wél afgaat maar niet alles doet. `voerUit()` leest hem
       niet uit de regel: hij weegt zelf opnieuw, want tussen plannen en
       uitvoeren kan het dossier veranderd zijn. */
    if (Object.keys(bezwaar.overgeslagen).length) regel.overgeslagen = bezwaar.overgeslagen;
    if (nu < klaarOp) {
      wacht.push({ ...regel, nogMs: klaarOp - nu });
      continue;
    }
    open.push(regel);
  }

  return { open, wacht, geblokkeerd, gedaan, gemist, eindstand: null };
}

/* ============================================================================
   VOERUIT — DE ENIGE PLEK DIE EEN ADAPTER AANROEPT
   ========================================================================== */

/**
 * Welke adapter heeft deze actie nodig?
 *
 * DIT WORDT VOORAF GEMETEN EN NIET ONDERWEG. Een ontbrekende adapter is geen
 * mislukte actie maar een actie die NIET IS UITGEVOERD, en dat verschil
 * bepaalt wat er daarna gebeurt: een mislukte actie staat in het grootboek en
 * gaat nooit meer af (regel B), een niet-uitgevoerde actie hoort opnieuw
 * aangeboden te kunnen worden. Gemeten in de wachtrijtoets: zonder deze
 * voorcontrole werd een actie zonder mailadapter geboekt als 'afgegaan,
 * mislukt' — en was zij daarmee voorgoed weg, terwijl er niets was gebeurd.
 */
export function benodigdeAdapters(actie, overgeslagen = {}) {
  const nodig = { [POOT.MAIL]: 'mail', [POOT.CRM]: 'crm' };
  /* EEN OVERGESLAGEN POOT VRAAGT GEEN ADAPTER. Zonder deze regel zou actie 1
     op een al geleverde rapportage een mailadapter blijven eisen voor een mail
     die zij met opzet niet meer stuurt — en dan staat zij op 'niet uitgevoerd'
     terwijl de leadfasen wél vastgelegd kunnen worden. */
  return poten(actie)
    .filter((p) => nodig[p] && !overgeslagen[p])
    .map((p) => nodig[p]);
}

async function doeMail(actie, ctx, bericht, aanleiding, adapters) {
  const mail = adapters.mail;

  /* ACTIE 1 GAAT VIA DE BESTAANDE, SPECIFIEKE WEG. `stuurRapportage()` draagt
     zijn eigen idempotentiesleutel (rapport_id + ontvanger) en zijn eigen
     terugval bij ONVOLDOENDE_DATA. Die hier nabouwen zou twee rapportagemails
     opleveren die bij de eerste wijziging uiteenlopen. */
  if (actie.sleutel === 'RAPPORTAGE_VERSTREKKING') {
    const u = await mail.stuurRapportage({
      aan: ctx.ontvanger, naam: ctx.naam, titel: ctx.titel, link: ctx.link,
      vervalt: ctx.vervalt, rapport_id: ctx.rapport_id, status: ctx.rapportstatus,
    });
    return { ok: u.ok === true, adapter: u.adapter || null, waarom: u.fout || null, via: 'stuurRapportage' };
  }

  const u = await mail.stuurOpvolging({
    aan: ctx.ontvanger,
    onderwerp: bericht.onderwerp,
    tekst: bericht.tekst,
    aanleiding,
  });
  return { ok: u.ok === true, adapter: u.adapter || null, waarom: u.fout || null, via: 'stuurOpvolging' };
}

/* ============================================================================
   DE CRM-POOT — DE LOKALE FASE EN HAAR DOORGIFTE, APART GEMETEN
   ----------------------------------------------------------------------------
   `zetStatus()` levert sinds G-0524f894 een `doorgifte` mee: het statusverzoek
   naar de ontvangende kant. Hier wordt daarop GEWACHT, want een fase die alleen
   in dit proces staat, is geen statusovergang in een CRM — en dat was precies
   het gat: vier statuszettende acties legden een commerciële fase vast die geen
   enkel systeem buiten dit proces ooit ontving.

   DE TWEE FEITEN STAAN APART IN DE STAP. `gezet` is de LOKALE overgang,
   `doorgifte` is wat er naar buiten ging. `ok` is de EN van beide, want een
   stap waarvan de doorgifte mislukte, is niet geslaagd — en dan hoort de hele
   actie in `openstaandeFouten()` te komen, net als bij een mislukte mail.

   EEN MISLUKTE DOORGIFTE STOPT DE REEKS, om dezelfde reden als een geweigerde
   overgang: fase n+1 doorgeven terwijl fase n niet is aangekomen, levert aan de
   andere kant een sprong op.
   ========================================================================== */
async function doeCrm(actie, ctx, adapters) {
  if (!actie.crmstatussen.length) return [];
  const crm = adapters.crm;
  const uit = [];
  for (const naar of actie.crmstatussen) {
    const u = crm.zetStatus(ctx.rapport_id, naar);
    /* AFWEZIG IS AFWEZIG. Een adapter zonder doorgifte (een oudere of een
       vervangende) levert `undefined`, en dat is géén mislukte doorgifte: dan
       is er niets om op te wachten en weegt deze stap alleen de lokale fase. */
    const dg = u.ok === true && u.doorgifte ? await u.doorgifte : null;
    if (dg) {
      uit.push({
        naar,
        gezet: true,
        ok: dg.ok === true,
        waarom: dg.ok === true ? null : (dg.waarom || 'de statusdoorgifte mislukte zonder reden'),
        van: u.van || null,
        doorgifte: { ok: dg.ok === true, adapter: dg.adapter || null, verstuurd: dg.verstuurd === true, waarom: dg.waarom || null },
      });
      if (dg.ok !== true) break;
      continue;
    }
    /* `onbekend` REIST MEE, want het is een ANDERE soort mislukking dan een
       geweigerde overgang: het CRM kent deze lead niet. Zie bevinding 20 — tot
       nu toe nam `zetStatus()` dan fase 0 aan en MELDDE HIJ SUCCES, waardoor
       een lead vooruitging die nergens bestond. Wie dit veld ziet, weet dat er
       een registratie ontbreekt en niet dat de keten in de verkeerde orde liep. */
    uit.push({
      naar, ok: u.ok === true, waarom: u.waarom || null, van: u.van || null,
      ...(u.onbekend ? { onbekend: true } : {}),
    });
    /* EEN GEWEIGERDE STAP STOPT DE REEKS. Doorlopen zou de volgende fase
       proberen vanaf een stand die er niet is, en dan staat er een tweede
       weigering met een reden die de eerste verbergt. */
    if (!u.ok) break;
  }
  return uit;
}

/**
 * Voert één geplande actie uit. De ENIGE weg naar buiten.
 *
 * @param {object|string} regel een regel uit `plan().open`, of een actiesleutel
 *   (dan wordt het plan zelf gemaakt en geweigerd als de actie niet open staat)
 * @param {object} opties {dossier, adapters, rapport, kwalificatie, contact,
 *   geleverd, bestemming, nu, door}
 * @returns {Promise<{ok: boolean, dossier: object, regel: object, uitkomst: object}>}
 */
export async function voerUit(regel, opties = {}) {
  const { dossier, adapters = {}, nu = Date.now(), door = 'de opvolging' } = opties;
  if (!dossier) return { ok: false, waarom: 'er is geen dossier meegegeven' };

  let planregel = regel;
  if (typeof regel === 'string') {
    const p = plan(dossier, opties);
    planregel = p.open.find((r) => r.actie === regel);
    if (!planregel) {
      const gb = p.geblokkeerd.find((r) => r.actie === regel);
      const w = p.wacht.find((r) => r.actie === regel);
      return {
        ok: false,
        dossier,
        waarom: gb
          ? `${regel} staat niet open: ${gb.waarom}`
          : w
            ? `${regel} wacht nog tot ${w.klaarOp}`
            : `${regel} staat niet open voor dit dossier`,
      };
    }
  }

  const actie = ACTIE[planregel.actie];
  if (!actie) return { ok: false, dossier, waarom: `'${planregel.actie}' is geen bekende opvolgactie` };

  /* DE IDEMPOTENTIEGRENDEL. Niet in `plan()` alleen: wie `voerUit()` twee keer
     met dezelfde regel aanroept, omzeilt het plan. Daarom staat de grendel
     hier, op de laatste plek voor de adapter. */
  if (alAfgegaan(dossier, planregel.aanleiding)) {
    return {
      ok: false,
      dossier,
      regel: planregel,
      waarom: `${actie.sleutel} is voor aanleiding ${planregel.aanleiding} al afgegaan; een tweede keer is een dubbel bericht`,
    };
  }

  const ctx = maakContext({ ...opties, dossier, nu, aanleidingOp: planregel.aanleidingOp });

  /* DE VOORWAARDE WORDT OPNIEUW GEMETEN. Tussen het plannen en het uitvoeren
     kan het dossier veranderd zijn — in `werkAf()` gebeurt dat zelfs binnen
     één ronde, want actie 3 verzet de stand. */
  const bezwaar = weegBezwaar(actie, ctx);
  if (bezwaar.heleActie) {
    return { ok: false, dossier, regel: planregel, waarom: `${actie.sleutel} gaat niet af: ${bezwaar.heleActie}` };
  }
  const overgeslagen = bezwaar.overgeslagen;

  /* DE ADAPTERS DAARNA, EN NIET ERVOOR. Zie `benodigdeAdapters()`: hier niets
     doen is beter dan half doen en boeken — maar welke adapter nodig is, hangt
     af van welke POTEN gaan draaien, en dat weet je pas na het bezwaar. */
  const ontbreekt = benodigdeAdapters(actie, overgeslagen).filter((naam) => !adapters?.[naam]);
  if (ontbreekt.length) {
    return {
      ok: false,
      dossier,
      regel: planregel,
      waarom: `${actie.sleutel} is niet uitgevoerd, want deze adapters zijn niet meegegeven: ${ontbreekt.join(', ')}. `
        + 'Er is niets uitgegaan, dus de actie staat nog open.',
      geweigerdDoor: 'ontbrekende adapter',
    };
  }

  /* ==========================================================================
     EEN ACTIE DIE ALLEEN NOG EEN LEADFASE DOET, OP EEN LEAD DIE NIET BESTAAT
     --------------------------------------------------------------------------
     Gemeten op 5 december 2026, en zij is de keerzijde van de reparatie in
     actie 1. Nu `geleverd` vóór het adres wordt gewogen, gaat
     RAPPORTAGE_VERSTREKKING in de productiestand open met ALLEEN de CRM-poot.
     Kent de adapter die lead niet — CRM_MODUS op `uit`, een registratie die de
     succesbepaling afkeurde, of een dossier dat nooit is aangeboden — dan
     levert `zetStatus()` `onbekend: true` met `ok: false`, en dan zou deze
     functie de actie BOEKEN als mislukt. Regel B zegt: een afgegane actie gaat
     niet opnieuw af. De lead zou daarmee ná zijn registratie alsnog voor altijd
     op fase 0 staan — precies de schade die de reparatie wegneemt.

     DUS WEIGEREN IN PLAATS VAN BOEKEN, en dat is geen nieuwe uitgang maar
     dezelfde als de lekpoort en de ontvangerpoort twintig regels hieronder: er
     is niets uitgegaan, dus de actie staat nog open en de aanleiding is niet
     opgebruikt.

     ZIJ GRIJPT ALLEEN WANNEER DE CRM-POOT DE ENIGE IS DIE DRAAIT. Gaat er ook
     een bericht of een taak uit, dan is er wél iets gebeurd en hoort de
     mislukte fase in het grootboek te staan; dan is `onbekend` het signaal aan
     een beheerder dat er een registratie ontbreekt en niet een reden om niets
     te doen.

     EEN ADAPTER ZONDER `lees()` LEVERT GEEN WEIGERING. Afwezig is niet
     onbekend: zo'n adapter kan deze vraag niet beantwoorden, en een poort die
     een onmeetbare vraag als 'nee' leest, blokkeert op wat zij niet weet. */
  const alleenCrm = poten(actie).filter((p) => !overgeslagen[p]);
  if (alleenCrm.length === 1 && alleenCrm[0] === POOT.CRM
      && typeof adapters.crm?.lees === 'function') {
    const gelezen = adapters.crm.lees(ctx.rapport_id);
    if (gelezen?.ok !== true) {
      return {
        ok: false,
        dossier,
        regel: planregel,
        waarom: `${actie.sleutel} legt alleen nog een leadfase vast, en dit CRM kent die lead niet: `
          + `${gelezen?.waarom || 'de leescontrole gaf geen reden'}. Er is niets geboekt, dus de actie `
          + 'staat nog open zodra de lead is geregistreerd.',
        geweigerdDoor: 'onbekende lead',
      };
    }
  }

  let bericht;
  try {
    bericht = bouwSjabloon(actie, ctx);
  } catch (e) {
    /* EEN SJABLOON DAT DE LEKPOORT NIET HAALT, GAAT NIET WEG — en de actie
       wordt ook niet als afgegaan geboekt, want er is niets gebeurd. Dit is
       de enige fout die wél opnieuw mag worden geprobeerd, namelijk nadat
       iemand het sjabloon of de invoer heeft gerepareerd. */
    return {
      ok: false, dossier, regel: planregel,
      waarom: `${actie.sleutel} is geweigerd voordat er iets uitging: ${e.message}`,
      geweigerdDoor: 'lekpoort',
    };
  }

  const uitkomst = { kanaal: actie.kanaal, onderwerp: bericht.onderwerp, sjabloonbron: bericht.bron };
  if (Object.keys(overgeslagen).length) uitkomst.overgeslagen = overgeslagen;
  const doetMail = (actie.kanaal === KANAAL.MAIL || actie.kanaal === KANAAL.INTERNE_TOEWIJZING)
    && !overgeslagen[POOT.MAIL];
  let volgend = dossier;

  /* DE ONTVANGER WORDT ÉÉN KEER BEPAALD EN DAARNA GEKEURD. Zie `keurOntvanger()`:
     de domeingrens stond tot nu toe alleen op de standaardbestemmingen van dit
     bestand en op `maakGeisoleerdeOmgeving()`, en niet op het adres dat
     werkelijk de ontvanger wordt. */
  const ontvanger = doetMail
    ? (actie.bestemming === BESTEMMINGSOORT.INTERN
      ? (opties.bestemming || INTERNE_BESTEMMING)
      : ctx.ontvanger)
    : null;

  if (doetMail) {
    const poort = keurOntvanger(ontvanger, { omgeving: opties.omgeving || process.env });
    if (!poort.ok) {
      /* ER IS NIETS UITGEGAAN, DUS ER WORDT NIETS GEBOEKT. Zou deze weigering
         als 'mailpoot overgeslagen' worden geboekt, dan was de aanleiding
         opgebruikt (regel B) en ging het bericht ook na het herstellen van de
         opstelling nooit meer weg. Dit is dezelfde keuze als bij de lekpoort. */
      return {
        ok: false,
        dossier,
        regel: planregel,
        waarom: `${actie.sleutel} is geweigerd voordat er iets uitging: ${poort.waarom}`,
        geweigerdDoor: 'ontvangerpoort',
      };
    }
    uitkomst.mail = await doeMail(actie, { ...ctx, ontvanger }, bericht, planregel.aanleiding, adapters);
  }

  /* DE TOEWIJZING HANGT AAN DE MAILPOOT en niet aan het kanaal: zij IS het
     interne bericht, in het dossier in plaats van in een mailbox. Gaat het
     bericht niet, dan is er ook niemand die weet dat hij is toegewezen. */
  if (actie.kanaal === KANAAL.INTERNE_TOEWIJZING && doetMail) {
    /* DE TOEWIJZING ZELF. Geen statusovergang, dus geen `verzet()`: dit is het
       veld dat `nieuwDossier()` aanmaakt en dat tot nu toe geen schrijver had.

       TWEE VELDEN EN GEEN TWEEDE WAARHEID. `toegewezen_aan` is de TEKST die
       `dossierstand()` al leest en die hier niet verdwijnt; `toewijzing` draagt
       de SOORT en de sleutel, zodat de CRM-projectie een persoon niet van een
       configuratiebestemming hoeft te raden. Zij komen uit DEZELFDE uitspraak
       van `wijsToe()`, dus kunnen ze niet uiteen lopen. */
    const gekozen = ctx.toewijzingstand;
    volgend = {
      ...volgend,
      toegewezen_aan: gekozen.aan,
      toewijzing: {
        aan: gekozen.aan, soort: gekozen.soort, sleutel: gekozen.sleutel, op: gekozen.op,
      },
    };
    uitkomst.toegewezen_aan = gekozen.aan;
    uitkomst.toewijzing = volgend.toewijzing;
  }

  if (actie.kanaal === KANAAL.TAAK) {
    /* DE TAAK LANDT OP `vervolgactie`, dat `dossierstand()` al leest. Zo wordt
       zij zichtbaar op het scherm dat er al is, in plaats van op een tweede
       takenlijst die niemand opent. Het grootboek houdt ze alle negen; het
       veld houdt de huidige. */
    volgend = {
      ...volgend,
      vervolgactie: {
        actie: actie.sleutel,
        wat: bericht.onderwerp,
        toelichting: bericht.tekst,
        voor: volgend.toegewezen_aan || TOEWIJZING_BESTEMMING,
        op: new Date(nu).toISOString(),
      },
    };
    uitkomst.taak = volgend.vervolgactie.wat;
  }

  const crmstappen = overgeslagen[POOT.CRM] ? [] : await doeCrm(actie, ctx, adapters);
  if (crmstappen.length) uitkomst.crm = crmstappen;

  /* DE GESPREKSOVERGANG GAAT ALTIJD DOOR `verzet()`. Niet omdat het netter is,
     maar omdat `verzet()` de poort EN de historieregel is: een veld dat hier
     rechtstreeks werd gezet, zou een stand opleveren waarvan niemand kan zien
     wie hem zette. */
  if (actie.gevolg) {
    const r = verzet(volgend, actie.gevolg.naar, {
      door, waarom: actie.gevolg.waarom, nu,
      rapport: ctx.rapport, kwalificatie: ctx.kwalificatie,
    });
    uitkomst.overgang = r.ok
      ? { naar: actie.gevolg.naar, ok: true }
      : { naar: actie.gevolg.naar, ok: false, waarom: r.waarom };
    if (r.ok) volgend = r.dossier;
  }

  const mailOk = uitkomst.mail ? uitkomst.mail.ok : true;
  const crmOk = crmstappen.every((s) => s.ok);
  const overgangOk = uitkomst.overgang ? uitkomst.overgang.ok : true;
  const ok = mailOk && crmOk && overgangOk;

  /* HET GROOTBOEK. Draagt met opzet geen naam, geen e-mailadres en geen
     telefoonnummer — zie de koptekst. `bestemming` is de SOORT en niet het
     adres. */
  const boeking = {
    actie: actie.sleutel,
    nummer: actie.nummer,
    aanleiding: planregel.aanleiding,
    kanaal: actie.kanaal,
    bestemming: actie.bestemming,
    sjabloon: actie.sjabloon,
    op: new Date(nu).toISOString(),
    ok,
    mail: uitkomst.mail ? { ok: uitkomst.mail.ok, adapter: uitkomst.mail.adapter, via: uitkomst.mail.via, waarom: uitkomst.mail.waarom } : null,
    crm: crmstappen.length ? crmstappen : null,
    overgang: uitkomst.overgang || null,
    /* WAT NIET IS GEDAAN STAAT ERBIJ, met de reden. Een boeking die alleen
       `ok: true` draagt, verzwijgt dat de mail is overgeslagen — en dan leest
       een beheerder 'rapportage verstrekt' terwijl er niets is verstuurd. */
    overgeslagen: Object.keys(overgeslagen).length ? overgeslagen : null,
  };
  volgend = { ...volgend, opvolging: [...grootboek(volgend), boeking] };

  return { ok, dossier: volgend, regel: planregel, uitkomst, boeking };
}

/**
 * Plan en voer alles uit wat nu open staat, in tabelvolgorde.
 *
 * Het plan wordt ÉÉN keer gemaakt en daarna uitgevoerd. Opnieuw plannen na
 * elke actie zou actie 1 en 4 hun aanleiding afnemen zodra actie 3 de stand
 * heeft verzet; zij stonden op het moment van plannen wél open, en dat moment
 * is wat telt.
 */
export async function werkAf(dossier, opties = {}) {
  const p = plan(dossier, opties);
  let huidig = dossier;
  const uitgevoerd = [];
  const geweigerd = [];
  for (const regel of p.open) {
    const u = await voerUit(regel, { ...opties, dossier: huidig });
    if (u.dossier) huidig = u.dossier;
    (u.boeking ? uitgevoerd : geweigerd).push({ actie: regel.actie, ok: u.ok, waarom: u.waarom || null });
  }
  return { dossier: huidig, plan: p, uitgevoerd, geweigerd };
}

/* ============================================================================
   DE WACHTRIJ — DE BESTAANDE, MET EEN ANDERE WERKER
   ----------------------------------------------------------------------------
   Waarom een wachtrij voor iets wat geen PDF drukt: een ronde over de
   openstaande dossiers levert per dossier tot vier adapteraanroepen op, en
   die gaan bij een live adapter over het netwerk. `GRENZEN.gelijktijdig`
   houdt dat begrensd en `uitzonderingen` bewaart wat niet lukte, met dezelfde
   grenzen en hetzelfde beheerpad als de rapportagewachtrij.

   DEZE WACHTRIJ HERKANST NIET OP EEN MISLUKTE MAIL, en dat wijkt af van de
   rapportagewachtrij. Regel B: een afgegane actie gaat niet opnieuw af. Wat
   hier in `uitzonderingen` belandt, is dus alleen het geval waarin `voerUit()`
   WEIGERDE — een geweigerd sjabloon, een ontbrekende adapter — en daar is
   opnieuw aanbieden wel zinvol, want er is niets uitgegaan.

   DEZE RIJ VOLHARDT NIET, EN DE RAPPORTAGEWACHTRIJ SINDS 5 DECEMBER 2026 WEL.
   Deze regel zei "niet persistent, net als de rapportagewachtrij"; dat laatste
   is niet meer waar — `maakRapportRoutes()` geeft de rij een `volhard` mee en
   herstelt bij het opstarten (zie `wachtrijstaat.js`).

   HIER IS DAT NIET NODIG, en dat is een gemeten verschil en geen nalatigheid:
   het grootboek staat in het DOSSIER, dus de volgende ronde plant precies wat
   nog open staat. Een verloren opvolgactie is uitgesteld, niet verdwenen. Bij
   een rapportage is dat anders: daar is de wachtende taak het enige spoor dat
   er werk was, en zonder herstel blijft zij voor altijd op IN_BEHANDELING.
   ========================================================================== */
export function maakOpvolgwachtrij({ adapters, grenzen = GRENZEN, bewaar = null, basis = {} } = {}) {
  const wachtrij = new Wachtrij(async (taak) => {
    const u = await voerUit(taak.regel, { ...basis, ...taak, adapters });
    if (!u.boeking) {
      /* Er is niets uitgegaan. Dit mag in de uitzonderingenwachtrij. */
      throw new Error(u.waarom || 'de opvolgactie is geweigerd');
    }
    if (bewaar) await bewaar(u.dossier, u);
    return u;
  }, grenzen);
  return wachtrij;
}

/* ============================================================================
   DE GEÏSOLEERDE MAILOMGEVING
   ----------------------------------------------------------------------------
   §12 vraagt er één, en het woord dat telt is GEÏSOLEERD en niet 'test'. Drie
   grendels, en elk is apart te meten:

     1. DE ADAPTERS STAAN IN TESTMODUS. Dan verstuurt `doe()` in mail.js niets
        en legt alles vast in `verzonden`; elke uitkomst draagt
        `adapter: 'test'`, zodat een bericht nooit per ongeluk als verzonden
        geldt.
     2. DE VERZENDWEG WEIGERT. Beide adapters krijgen een `verstuur` die GOOIT
        en zijn aanroep eerst optelt. In testmodus wordt hij nooit bereikt —
        en dat is precies de meting: `naarBuiten()` blijft nul. Zou iemand de
        modus omzetten, dan gaat er nog steeds niets uit; dan valt het om.
     3. ELK BERICHT GAAT NAAR ÉÉN ONBEREIKBAAR ADRES. `bestemming` overrulet
        het e-mailadres van de aanvrager, dus zelfs een echt adres in een
        fixture wordt nooit aan de verzendweg aangeboden.

   EN HIJ KLAPT NIET STIL OM. Staat `MAIL_MODUS` of `CRM_MODUS` op live, dan
   weigert deze functie te bouwen. Een geïsoleerde omgeving die zich door een
   omgevingsvariabele laat openzetten, is geen isolatie maar een gewoonte.
   ========================================================================== */
export function maakGeisoleerdeOmgeving({
  bestemming = TESTBESTEMMING, omgeving = process.env,
} = {}) {
  for (const naam of ['MAIL_MODUS', 'CRM_MODUS']) {
    if (omgeving[naam] === 'live') {
      throw new Error(
        `maakGeisoleerdeOmgeving(): ${naam} staat op 'live'. Een geïsoleerde omgeving `
        + 'bouwen terwijl de omgeving naar buiten wijst, is geen isolatie. Zet de variabele uit.'
      );
    }
  }
  if (!GERESERVEERDE_DOMEINEN.some((d) => String(bestemming).endsWith(d))) {
    throw new Error(
      `maakGeisoleerdeOmgeving(): '${bestemming}' staat niet onder een gereserveerd domein `
      + `(${GERESERVEERDE_DOMEINEN.join(', ')}). Een bestemming die zou kunnen bestaan, is geen testbestemming.`
    );
  }

  const pogingen = [];
  const weigerendeVerzendweg = async (verzoek) => {
    pogingen.push({ tijd: new Date().toISOString(), aan: verzoek?.aan ?? null });
    throw new Error('de geïsoleerde mailomgeving heeft geen verzendweg naar buiten');
  };

  const mail = maakMailadapter({ modus: 'test', verstuur: weigerendeVerzendweg });
  const crm = maakCrmAdapter({ modus: 'test', verstuur: weigerendeVerzendweg });

  return {
    mail,
    crm,
    adapters: { mail, crm },
    bestemming,
    /* Hoeveel keer er iets is aangeboden aan een weg naar buiten. Hoort nul te
       blijven; is hij niet nul, dan is de isolatie doorbroken en niet 'bijna'. */
    naarBuiten: () => pogingen.length,
    pogingen,
    /* DE BARRIÈRE ZELF, NAAR BUITEN GEBRACHT OM HEM TE KUNNEN METEN. Zonder
       deze verwijzing is `naarBuiten() === 0` niet te onderscheiden van een
       barrière die stilletjes zou slagen — en dan meet de toets de verwachting
       in plaats van de werkelijkheid. Zie 'die verzendweg is een echte
       barrière' in api/test/opvolging.test.mjs. */
    verzendweg: weigerendeVerzendweg,
    leeg() { mail.leegVerzonden(); crm.leeg(); pogingen.length = 0; },
  };
}

/* ============================================================================
   TOETSBARE VASTSTELLINGEN OVER DE TABEL ZELF
   ========================================================================== */

/** Elke bestemming die in dit bestand als standaard staat, met zijn domein. */
export function bestemmingen() {
  return [
    { naam: 'TESTBESTEMMING', adres: TESTBESTEMMING },
    { naam: 'INTERNE_BESTEMMING', adres: INTERNE_BESTEMMING },
  ];
}

/**
 * Staat elke standaardbestemming onder een gereserveerd domein?
 * Gemeten en niet aangenomen: `INTERNE_BESTEMMING` is via
 * `OPVOLGING_INTERN` overschrijfbaar, en dan kan er een echt adres staan.
 */
export function toetsBestemmingen() {
  const bevindingen = [];
  for (const b of bestemmingen()) {
    if (!GERESERVEERDE_DOMEINEN.some((d) => b.adres.endsWith(d))) {
      bevindingen.push({
        naam: b.naam,
        waarom: `'${b.adres}' staat niet onder een gereserveerd domein (${GERESERVEERDE_DOMEINEN.join(', ')}); `
          + 'dit adres kan bestaan en dan is de omgeving niet geïsoleerd',
      });
    }
  }
  return { ok: bevindingen.length === 0, bevindingen, gemeten: bestemmingen().length };
}

/** De negen eisen uit §12, in de volgorde waarin ze daar staan. */
export function eisen() {
  return ACTIES.map((a) => ({ nummer: a.nummer, eis: a.eis, actie: a.sleutel, kanaal: a.kanaal }));
}
