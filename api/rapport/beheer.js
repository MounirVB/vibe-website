/* ============================================================================
   BEHEERROUTES — het operationele scherm
   ----------------------------------------------------------------------------
   Wat een beheerder moet kunnen zien en doen zonder in de serveruitvoer te
   lezen: hoe diep de wachtrij is, welke rapportages zijn mislukt en waarom,
   welke bronnen verouderd zijn, en een mislukte rapportage opnieuw aanbieden.

   DRIE DINGEN DIE HIER ANDERS ZIJN DAN IN DE PUBLIEKE ROUTES.

   1. DICHT ZONDER SLEUTEL. Niet 'open omdat het toevallig localhost is'. Deze
      routes tonen bedrijfsvoering: hoeveel aanvragen er binnenkomen, hoeveel
      er mislukken, welke bronnen eruit liggen. Zonder `RAPPORT_BEHEER_SLEUTEL`
      in de omgeving antwoordt elke route 503 met de reden. Dat is een bewuste
      keuze boven een terugval op een ingebakken sleutel: een terugval maakt
      van een vergeten configuratie een stille publicatie.

   2. GEEN KLANTGEGEVENS. Niet omdat ze eruit gefilterd worden maar omdat ze
      er niet zijn: `opslag.schoonAanvraag()` haalt contactgegevens er al bij
      het aanmaken uit. Dit scherm kán geen e-mailadres tonen.

   3. ALLEEN LEZEN, OP TWEE UITZONDERINGEN NA. `herkans` biedt een mislukte
      rapportage opnieuw aan en `ruim-op` verwijdert wat verlopen is. Allebei
      zijn ze omkeerbaar of toch al onvermijdelijk; er zit geen route bij die
      een rapportage verwijdert die nog geldig is.
   ========================================================================== */
import { timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import * as opslag from './opslag.js';
import {
  BRONREGISTER, bronsleutels, overzicht as bronoverzicht, aandacht,
} from '../../scripts/rapport/integratiebeheer.mjs';
import { laad as laadIntegratiestaat } from './integratiestaat.js';
import { KLASSEVOLGORDE, KLASSELABEL } from '../../scripts/rapport/kansen/assen.mjs';
import * as netbeheerders from '../../scripts/rapport/netbeheerder-intelligence.mjs';
import { laadTerreinregister, samenvatting as terreinsamenvatting } from '../../scripts/rapport/bedrijventerreinen/index.mjs';
import { alleStanden, staatAan, weigering } from '../../scripts/vlaggen.mjs';
/* DE PRODUCTIEGRENDEL WORDT HIER GELEZEN EN NIET NAGEREKEND — dezelfde regel
   als voor de twee lagen hieronder. De grendel beslist of de aanvraagroute open
   is; dit scherm maakt die beslissing alleen zichtbaar (§23). */
import { keurAanvraagroute } from './productiegrendel.js';
import { OMGEVINGSVARIABELE } from './omgeving.js';
/* ============================================================================
   DE TWEE LAGEN DIE DE BEVEILIGINGSSTATUS AL METEN — §42
   ----------------------------------------------------------------------------
   `sleutel()` uit de uitgiftelaag zegt of een rapportagelink ondertekend KAN
   worden, en `toetsTermijnen()` beoordeelt de bewaartermijn tegen de vervaltijd
   van die link en tegen de klanttekst. Beide bestaan, beide zijn getoetst, en
   beide worden hier GELEZEN en niet nagerekend: een tweede beleid naast een
   bestaand beleid wordt de zwakste van de twee.

   GEEN VAN DE TWEE DOET IETS BIJ HET IMPORTEREN — gemeten: `bewaarbeleid.mjs`
   draagt geen uitvoer op modulehoogte. Een QA-module met een opstartlus zou
   hier niet thuishoren.
   ========================================================================== */
import { sleutel as uitgiftesleutel } from '../../scripts/rapport/uitgifte.mjs';
import { toetsTermijnen, SLEUTELVARIABELEN } from '../../scripts/qa/privacy/bewaarbeleid.mjs';
/* DE ALARMLAAG WORDT GELEZEN EN NIET NAGEBOUWD. `keurAlarm()` is het oordeel
   dat de alarmwacht in api/server.js gebruikt; deze route moet exact datzelfde
   oordeel tonen, anders ziet een beheerder een andere stand dan de laag die
   meldt. Twee tellingen die hetzelfde heten, is in deze boom drie keer de
   oorzaak geweest van een onverklaarbaar verschil. */
import {
  keurAlarm, GRENZEN as ALARMGRENZEN, ONTVANGERVARIABELE,
} from './alarm.js';

const HIER = dirname(fileURLToPath(import.meta.url));
/** De wortel van de repository, vanaf dit bestand geteld. */
const WORTEL = join(HIER, '..', '..');

/** Minimale sleutellengte. Korter telt als géén sleutel, niet als zwakke. */
export const MINIMALE_SLEUTEL = 24;

export function sleutelUitOmgeving(env = process.env) {
  const s = env.RAPPORT_BEHEER_SLEUTEL;
  if (typeof s !== 'string' || s.length < MINIMALE_SLEUTEL) return null;
  return s;
}

/**
 * Vergelijkt twee sleutels in CONSTANTE TIJD.
 * `a === b` stopt bij het eerste afwijkende teken en lekt daarmee hoeveel
 * tekens er klopten. Bij een sleutel van 48 tekens is dat genoeg om hem in
 * 48 × 64 pogingen te raden in plaats van in 64^48.
 */
export function sleutelKlopt(gegeven, verwacht) {
  if (typeof gegeven !== 'string' || typeof verwacht !== 'string') return false;
  const a = Buffer.from(gegeven, 'utf8');
  const b = Buffer.from(verwacht, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function leesSleutel(req) {
  const kop = req.get?.('authorization') || '';
  if (kop.startsWith('Bearer ')) return kop.slice(7);
  return req.get?.('x-beheer-sleutel') || '';
}

/**
 * DE GRENDEL, als losse middleware.
 *
 * WAAROM DIT EEN EIGEN EXPORT IS. Er hangt sinds §39 meer dan één router
 * achter `/api/intern/beheer`: dit bestand én `intern-niveaus.js`. Twee
 * routers op hetzelfde pad met elk hun eigen gekopieerde grendel is precies
 * de constructie waarin er op een dag één wordt aangepast en de andere niet.
 * De grendel staat daarom één keer, en iedere interne router gebruikt dezelfde.
 *
 * Zonder sleutel: 503, en niet 401. Er is niets mis met het verzoek — de
 * SERVER is niet ingericht, en dat moet een beheerder lezen als 'zet de
 * sleutel' en niet als 'je wachtwoord klopt niet'.
 */
export function sleutelgrendel(sleutel = sleutelUitOmgeving()) {
  return (req, res, next) => {
    /* ======================================================================
       DE VLAG `dashboardfunctionaliteit` — §57, ONDERDEEL TWAALF
       ----------------------------------------------------------------------
       HIER EN NIET BIJ ELKE ROUTE APART. Deze grendel is al de enige plek
       waarlangs élke interne beheerroute binnenkomt: dit bestand gebruikt
       hem op `routes.use()`, en `api/server.js` en `scripts/dev-server.mjs`
       zetten hem er apart voor `intern-niveaus.js` bij — want
       `app.use(pad, router)` neemt de middleware van een andere router op
       dat pad niet over, en dat gat is eerder gemeten en gedicht. Eén vlag
       op één grendel dekt daarmee alle elf interne paden.

       503 EN NIET 401, om dezelfde reden als bij een ontbrekende sleutel:
       er is niets mis met het verzoek, de opstelling is zo ingericht. En de
       melding noemt de variabele, zodat een beheerder niet hoeft te raden
       welke van de twee redenen het is. ============================== */
    if (!staatAan('dashboardfunctionaliteit')) {
      return res.status(503).json({ ok: false, waarom: weigering('dashboardfunctionaliteit') });
    }
    if (!sleutel) {
      return res.status(503).json({
        ok: false,
        waarom: `het beheerscherm is niet ingeschakeld: RAPPORT_BEHEER_SLEUTEL ontbreekt of is korter dan ${MINIMALE_SLEUTEL} tekens`,
      });
    }
    if (!sleutelKlopt(leesSleutel(req), sleutel)) {
      return res.status(401).json({ ok: false, waarom: 'geen geldige beheersleutel' });
    }
    /* Een beheerscherm hoort nooit in een cache of een zoekmachine. */
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    return next();
  };
}

/* ============================================================================
   DE PROJECTIE VAN ÉÉN UITZONDERING — §42
   ----------------------------------------------------------------------------
   DIT IS GEEN OPSMUK MAAR DE PRIVACYGRENS. `wachtrij.bied()` krijgt in
   productie `{ rapport_id, aanvraag, contact, correlatie }` mee
   (api/rapport/index.js:248), en die taak wordt bij een mislukking HEEL in de
   uitzonderingenrij bewaard. Wie die rij ruw doorgeeft, publiceert de
   contactgegevens op precies het scherm waarvan de kop belooft dat het er geen
   kán tonen. Daarom reist hier ALLEEN de identificatie, de reden, het tijdstip
   en het aantal pogingen mee.

   `stop()` ZET EEN REGEL ZONDER TAAK IN DE RIJ — een afgebroken herkansing.
   Zo'n regel heeft geen rapport_id en is dus niet opnieuw aan te bieden; hij
   draagt `herkansbaar: false`, zodat het scherm er geen knop bij zet die
   onvermijdelijk 404 geeft. `null` blijft `null` en wordt geen nul.
   ========================================================================== */
export function schoonUitzondering(u) {
  const id = u?.taak?.rapport_id;
  return {
    rapport_id: typeof id === 'string' && id ? id : null,
    waarom: u?.fout === undefined || u?.fout === null ? null : String(u.fout).slice(0, 300),
    tijd: u?.tijd || null,
    pogingen: typeof u?.pogingen === 'number' ? u.pogingen : null,
    herkansbaar: Boolean(typeof id === 'string' && id),
  };
}

/* ============================================================================
   DE STAND VAN EEN ADAPTER — §42, 'beveiligingsstatus' en de keten
   ----------------------------------------------------------------------------
   WAAROM DIT EEN BEOORDELING IS EN GEEN DOORGEEFLUIK. `/overzicht` gaf de
   modus van de mail- en CRM-adapter al mee, en het scherm gooide hem weg.
   Gevolg: het dashboard kon groene cijfers tonen boven een keten waarvan de
   verzending in testmodus stond — elke rapportage 'verstuurd', niets de deur
   uit.

   DRIE UITKOMSTEN EN NIET TWEE. Geen adapter is iets anders dan een adapter
   die niet verzendt: `verzendt: null` betekent dat deze server er geen heeft,
   en dat is geen waarschuwing maar een feit over de opstelling.
   ========================================================================== */
export const VERZENDMODI = Object.freeze(['live', 'productie']);

export function adapterstand(adapter) {
  const modus = adapter?.modus;
  if (typeof modus !== 'string' || !modus) {
    return {
      modus: modus ?? null, verzendt: null, aantal: null,
      waarschuwing: adapter ? 'deze adapter meldt geen modus' : null,
    };
  }
  const verzendt = VERZENDMODI.includes(modus);
  return {
    modus,
    verzendt,
    aantal: adapter.verzonden?.length ?? adapter.geregistreerd?.length ?? null,
    /* ========================================================================
       §21 · DE AFLEVERSTAND ERBIJ — BIJGESCHAKELD, NIET NAGEBOUWD
       ------------------------------------------------------------------------
       `aantal` hierboven telt BERICHTEN die zijn aangeboden, en dat was tot
       5 december 2026 de hele mailmonitoring van dit platform: een mislukte
       rapportagemail verdween in een `{ok: false}` en het dashboard telde
       onverstoord verder. De mailadapter draagt sinds §21 een eigen
       afleverboek met de stand per bericht, de foutklasse en de backlog.

       DIT VELD IS DAAROM GEEN TWEEDE TELLING MAAR DE ENIGE PLEK WAAR DE
       BESTAANDE wordt doorgegeven. Een adapter zonder `afleverstand()` — de
       CRM-adapter, of een vervangende mailadapter — levert `null`, en dat
       leest als NIET GEMETEN en niet als 'nul problemen'.
       ====================================================================== */
    aflevering: typeof adapter.afleverstand === 'function' ? adapter.afleverstand() : null,
    waarschuwing: verzendt
      ? null
      : `deze adapter staat op '${modus}' en stuurt niets naar buiten; wat het dashboard als `
        + 'afgehandeld meldt, is binnen deze machine gebleven',
  };
}

/* ============================================================================
   DE KANSENAGGREGATIE — Opportunity Intelligence, §40 en §41
   ----------------------------------------------------------------------------
   DE TELLERS STAAN OP EEN OBJECT ZONDER PROTOTYPE. Met een gewoon
   objectliteral levert `tellers['constructor']` de constructorFUNCTIE op, en
   `(functie || 0) + 1` is een STRING. Een kansklasse die toevallig zo heet,
   zou dan een tekst in een telling zetten.

   DE NOEMER REIST MEE. `met_kansenmodule` en `zonder_kansenmodule` staan erbij
   omdat een klassenverdeling zonder noemer geen meting is: twee concrete
   kansen over twee rapportages is iets anders dan twee over tweehonderd.
   ========================================================================== */
function tel(tellers, verdeling) {
  if (!verdeling || typeof verdeling !== 'object') return;
  for (const sleutel of Object.keys(verdeling)) {
    const n = verdeling[sleutel];
    if (typeof n !== 'number' || !Number.isFinite(n)) continue;
    tellers[sleutel] = (tellers[sleutel] || 0) + n;
  }
}

export function kansenAggregatie(rapporten = []) {
  const perKlasse = Object.create(null);
  const perCollectief = Object.create(null);
  const perUrgentie = Object.create(null);
  const perBewijs = Object.create(null);
  let metModule = 0;
  let zonderModule = 0;
  let kansenTotaal = 0;

  for (const rapport of rapporten) {
    const m = (rapport?.modules || []).find((x) => x?.sleutel === 'kansen');
    const t = m?.telling;
    if (!t || typeof t !== 'object') { zonderModule += 1; continue; }
    metModule += 1;
    if (typeof t.totaal === 'number' && Number.isFinite(t.totaal)) kansenTotaal += t.totaal;
    tel(perKlasse, t.perKlasse);
    tel(perCollectief, t.perCollectief);
    tel(perUrgentie, t.perUrgentie);
    tel(perBewijs, t.perBewijs);
  }

  return {
    met_kansenmodule: metModule,
    zonder_kansenmodule: zonderModule,
    kansen_totaal: kansenTotaal,
    per_klasse: { ...perKlasse },
    per_collectief: { ...perCollectief },
    per_urgentie: { ...perUrgentie },
    per_bewijs: { ...perBewijs },
    klassevolgorde: [...KLASSEVOLGORDE],
    klasselabel: { ...KLASSELABEL },
  };
}

/* ============================================================================
   ÉÉN ONDERDEEL VAN §40 DAT UIT EEN LOKAAL REGISTER KOMT
   ----------------------------------------------------------------------------
   §40 noemt negentien onderdelen die op het dashboard horen. Een deel ervan
   bestaat in deze repository als een bestand op schijf; een ander deel bestaat
   als een generator zonder register. Die twee moeten op het scherm te
   onderscheiden zijn, want 'nul initiatieven' en 'er is geen
   initiatievenregister' zijn twee verschillende mededelingen.

   DE KOPPELING WORDT GEMETEN EN NIET DE OMGEVING. Een verse werkboom kan een
   register missen — `.sync/` is bijvoorbeeld genegeerd. Dan hoort dit onderdeel
   `gemeten: false` te melden met het pad erbij, en NIET de hele route om te
   leggen. Een meting die gooit, doet hetzelfde: haar reden komt in `waarom`.
   ========================================================================== */
export function onderdeelUitBestand({ sleutel, naam, paragraaf, pad, meet }) {
  const basis = { sleutel, naam, paragraaf, bron: pad || null };
  if (pad) {
    const vol = join(WORTEL, pad);
    if (!existsSync(vol)) {
      return { ...basis, gemeten: false, stand: null, waarom: `'${pad}' staat niet in deze werkboom` };
    }
  }
  try {
    const stand = meet();
    return { ...basis, gemeten: true, stand, waarom: null };
  } catch (e) {
    return { ...basis, gemeten: false, stand: null, waarom: `het register is niet te lezen: ${e.message}` };
  }
}

/** Een JSON-bestand uit de repositorywortel lezen. */
function leesJson(pad) {
  return JSON.parse(readFileSync(join(WORTEL, pad), 'utf8'));
}

/* ============================================================================
   DE BEVEILIGINGSSTATUS — §42, EN HET GAT G-980d850b
   ----------------------------------------------------------------------------
   WAT ER STOND, EN WAAROM DAT GEEN GROOTHEID WAS. §42 noemt dertien zichtbare
   grootheden en 'Beveiligingsstatus' is er een van. Het woord `beveilig` kwam
   in dit bestand precies één keer voor: in de KOPTEKST boven `adapterstand()`.
   Het gatenregister meette dat met een sonde die het commentaar eerst
   wegsnijdt — `AFWEZIG_IN_CODE` op patroon `beveilig` — en die sonde had
   gelijk: een naam in een opmerking is geen koppeling. Dat is dezelfde val die
   `scripts/vlaggen.mjs` in eigenschap 1 van zijn kop beschrijft, en zij is in
   deze repository twaalf keer de oorzaak geweest.

   ───────────────── WAAROM DIT GEEN NIEUWE MEETLAAG IS ───────────────────────
   Elke post hieronder komt uit een meting die AL BESTAAT en wordt hier alleen
   samengebracht. Dat is §1 ("geen nieuwe componenten wanneer bestaande
   componenten kunnen worden hergebruikt") en het is ook de enige manier waarop
   deze grootheid betrouwbaar kan zijn: een tweede implementatie naast een
   bestaande wordt de zwakste van de twee.

     sleutelUitOmgeving()          dit bestand, de grendel van het scherm zelf
     uitgiftesleutel()             scripts/rapport/uitgifte.mjs · sleutel()
     adapterstand()                dit bestand, hierboven
     alleStanden()                 scripts/vlaggen.mjs · §57
     toetsTermijnen()              scripts/qa/privacy/bewaarbeleid.mjs · §22

   ──────────────────────── ER STAAT GEEN WAARDE IN ───────────────────────────
   §18 is daar hard over: *"Toon geen secrets in logs of rapportages."* Elke
   post draagt AANWEZIGHEID en nooit inhoud; van een sleutel reist alleen de
   NAAM van zijn omgevingsvariabele mee, zodat een beheerder weet wat hij moet
   zetten. `sleutelKlopt()` en de lengtegrens blijven waar ze staan — deze
   functie beoordeelt, zij vergelijkt niet.

   ───────────────────────────── DRIETALLIG ──────────────────────────────────
   `stand: null` is NIET GEMETEN en nooit 'fout'. Een server zonder
   mailadapter kan niet zeggen of er mail uit gaat, en dat als `false` noteren
   zou van een afwezige laag een storing maken. Daarom drie lijsten:
   `aandacht` (gemeten en niet in orde), `niet_gemeten` (geen uitspraak) en de
   rest. Het SAMENVATTENDE oordeel kent daarmee drie standen, en de middelste
   is de eerlijke: GEDEELTELIJK_GEMETEN betekent dat er posten open staan die
   deze opstelling niet kan beoordelen.

   ──────────────── DE ERNST IS EEN EIGENSCHAP, GEEN SORTEERGETAL ─────────────
   `blokkeert_uitgifte` zegt of een rapportage bij deze stand de deur NIET uit
   kan. Dat is geen opmaak maar het commerciële verschil: een keten waarin de
   verzending in testmodus staat, meldt elke rapportage als afgehandeld terwijl
   er niets bij een klant aankomt. Dat is het gat dat §13 en §42 samen willen
   zien, en het staat daarom in de samenvatting en niet onderin een lijst.
   ========================================================================== */

/** Alleen de AANWEZIGHEID van een variabele, nooit haar waarde (§18). */
function gezet(naam, env) {
  return String(env?.[naam] ?? '').length > 0;
}

export function beveiligingsstatus({
  omgeving = process.env, mail = null, crm = null, sleutel = sleutelUitOmgeving(omgeving),
} = {}) {
  const posten = [];
  const post = (p) => { posten.push(p); return p; };

  /* 1 · de grendel van dit scherm zelf */
  post({
    sleutel: 'beheersleutel',
    naam: 'Beheersleutel',
    stand: Boolean(sleutel),
    variabele: 'RAPPORT_BEHEER_SLEUTEL',
    blokkeert_uitgifte: false,
    waarom: sleutel
      ? `gezet en ten minste ${MINIMALE_SLEUTEL} tekens lang`
      : `ontbreekt of is korter dan ${MINIMALE_SLEUTEL} tekens; dan antwoordt elke interne `
        + 'beheerroute 503 en is dit scherm leeg',
  });

  /* 2 · de ondertekening van de rapportagelink. ZONDER DEZE SLEUTEL KOMT ER
     GEEN RAPPORTAGE BIJ EEN KLANT: `maakVerwijzing()` weigert en er is met
     opzet geen terugval op een vaste waarde. Dat maakt dit de enige post die
     de uitgifte werkelijk blokkeert. */
  const uitgifte = uitgiftesleutel(omgeving);
  post({
    sleutel: 'uitgiftesleutel',
    naam: 'Ondertekening van de rapportagelink',
    stand: Boolean(uitgifte),
    variabele: 'RAPPORT_UITGIFTE_SLEUTEL',
    blokkeert_uitgifte: !uitgifte,
    waarom: uitgifte
      ? 'gezet; elke rapportagelink wordt ondertekend en een link zonder geldige handtekening geeft 404'
      : 'ontbreekt of is te kort. Dan maakt de uitgifte GEEN verwijzing en komt er geen rapportage '
        + 'bij een aanvrager — er is met opzet geen terugval op een vaste sleutel',
  });

  /* 3 en 4 · gaat er werkelijk iets de deur uit? `adapterstand()` geeft hier
     drie standen, en de derde (`null`, deze server heeft die adapter niet) mag
     geen `false` worden. */
  for (const [slot, naam, adapter, wat] of [
    ['verzending_mail', 'Verzending van rapportages', mail, 'MAIL_MODUS'],
    ['registratie_crm', 'Registratie van leads', crm, 'CRM_MODUS'],
  ]) {
    const st = adapterstand(adapter);
    post({
      sleutel: slot,
      naam,
      stand: adapter ? st.verzendt : null,
      variabele: wat,
      blokkeert_uitgifte: false,
      waarom: adapter
        ? (st.waarschuwing || `de adapter staat op '${st.modus}' en levert werkelijk af`)
        : 'deze server draagt deze adapter niet; daarover is langs deze weg geen uitspraak te doen',
    });
  }

  /* 5 en 6 · de vlaggen. EEN PUBLIEKE VLAG DIE AAN STAAT IS EEN KEUZE en geen
     storing — maar wel een keuze die een beheerder hoort te zien, want §57
     vraagt om het voorkomen van onbedoelde publieke activering. Een ONLEESBARE
     waarde is iets anders: dat is een typefout in de inrichting, en `standVan()`
     houdt die stand apart juist omdat zij niet als 'uit' mag lezen. */
  const vlaggen = alleStanden({ omgeving });
  post({
    sleutel: 'publieke_vlaggen',
    naam: 'Publiek werkende vlaggen die aan staan',
    stand: vlaggen.publiek_en_aan.length === 0,
    variabele: null,
    blokkeert_uitgifte: false,
    lijst: [...vlaggen.publiek_en_aan],
    waarom: vlaggen.publiek_en_aan.length === 0
      ? 'geen enkele publiek werkende vlag staat aan; er gaat langs die weg niets onbedoeld naar buiten'
      : `deze vlaggen werken publiek en staan AAN: ${vlaggen.publiek_en_aan.join(', ')}. Dat kan een `
        + 'keuze zijn; staat het er niet met opzet, dan publiceert deze opstelling meer dan bedoeld',
  });
  post({
    sleutel: 'onleesbare_vlaggen',
    naam: 'Vlaggen met een onleesbare waarde',
    stand: vlaggen.onleesbaar.length === 0,
    variabele: null,
    blokkeert_uitgifte: false,
    lijst: [...vlaggen.onleesbaar],
    waarom: vlaggen.onleesbaar.length === 0
      ? 'elke gezette vlagwaarde is leesbaar als aan of als uit'
      : `in de omgeving staat voor ${vlaggen.onleesbaar.join(', ')} een waarde die geen 'aan' en `
        + "geen 'uit' is. Die vlag valt terug op zijn standaard — dat is een typefout en geen besluit",
  });

  /* 7 · de bewaartermijnen. `toetsTermijnen()` vergelijkt de termijn van de
     DATA met die van de ondertekende verwijzing en met de klanttekst; haar
     bevindingen dragen hun eigen code (BT1, BT2, BT3). Hier wordt niets
     nagerekend — dat zou een tweede beleid naast het bestaande zetten. */
  let termijn = null;
  try {
    termijn = toetsTermijnen({ omgeving });
  } catch {
    termijn = null;
  }
  post({
    sleutel: 'bewaartermijn',
    naam: 'Bewaartermijn en vervaltijd van de link',
    stand: termijn ? termijn.ok : null,
    variabele: 'RAPPORT_BEWAARTERMIJN_MS',
    blokkeert_uitgifte: false,
    lijst: termijn ? termijn.bevindingen.map((b) => b.code) : [],
    waarom: !termijn
      ? 'de bewaartermijnen zijn in deze opstelling niet te beoordelen'
      : (termijn.ok
        ? `de data vervalt na ${termijn.termijnen.data.dagen} dagen en de ondertekende verwijzing `
          + 'na dezelfde termijn'
        : termijn.bevindingen.map((b) => `${b.code}: ${b.waarom}`).join(' | ')),
  });

  /* 9 · DE PRODUCTIEGRENDEL. §23 verbiedt stille terugval naar een
     testconfiguratie, en deze post is de plek waar die eis ZICHTBAAR wordt —
     "de fout is zichtbaar in de interne monitoring" is de helft van de eis, en
     zonder deze regel bestond die helft niet.

     DE VRAAG VAN DEZE POST IS PRECIES AFGEBAKEND, en dat is met opzet: valt
     DEZE opstelling stil terug op een testconfiguratie waar dat niet mag? In
     een verklaarde ontwikkel- of testomgeving is testmodus de JUISTE stand, dus
     dan is het antwoord `true` en niet `null`. Een `null` zou van elke
     ontwikkeldraai een half gemeten opstelling maken, en dat is precies de
     onware bevinding die een grootheid onbruikbaar maakt.

     EEN BESLUIT IS GEEN GEBREK. Staat de route dicht doordat een vlag UIT
     staat, dan is er niets mis ingericht; `aanvraagroute_open` draagt die stand
     apart, net zoals `publieke_vlaggen` een keuze apart houdt van een storing. */
  const grendel = keurAanvraagroute({ omgeving });
  post({
    sleutel: 'productiegrendel',
    naam: 'Stille terugval naar een testconfiguratie',
    stand: grendel.gebreken.length === 0,
    variabele: OMGEVINGSVARIABELE,
    blokkeert_uitgifte: false,
    lijst: grendel.gebreken.map((g) => `${g.soort}:${g.variabele}`),
    aanvraagroute_open: grendel.open,
    grendel_geldt: grendel.geldt,
    besluiten: grendel.besluiten.map((b) => b.vlag),
    waarom: grendel.gebreken.length
      ? `de publieke aanvraagroute is GESLOTEN omdat ${grendel.grond}, en deze configuratie is niet `
        + `volledig: ${grendel.gebreken.map((g) => `${g.variabele} (${g.soort})`).join(', ')}. `
        + 'Zolang dit zo staat wordt geen enkele aanvraag bevestigd'
      : (grendel.geldt
        ? (grendel.open
          ? `${grendel.grond}, en CRM_MODUS, MAIL_MODUS en RAPPORT_OPSLAG staan alle drie goed; `
            + 'er is geen stille terugval naar een testconfiguratie'
          : `${grendel.grond}, de configuratie is in orde, maar de aanvraagroute staat dicht door `
            + `een BESLUIT: ${grendel.besluiten.map((b) => b.vlag).join(', ')} staat uit`)
        : `${grendel.grond}. In een niet-productieopstelling is testmodus de juiste stand, dus `
          + 'hier valt niets stil terug waar dat niet hoort'),
  });

  /* 8 · welke geheimen er in deze opstelling staan — ALLEEN DE NAAM. Dit is
     geen beoordeling: een omgeving zonder RESEND_API_KEY is in testmodus
     volkomen in orde. Het is de regel waarmee een beheerder de post hierboven
     kan verklaren zonder een sleutel te openen. */
  const geheimen = SLEUTELVARIABELEN.map((naam) => ({ naam, gezet: gezet(naam, omgeving) }));

  const aandacht = posten.filter((p) => p.stand === false);
  const nietGemeten = posten.filter((p) => p.stand === null);
  const blokkerend = posten.filter((p) => p.blokkeert_uitgifte === true);

  /* DRIE STANDEN, en de middelste is niet 'bijna goed'. Een opstelling met een
     post die niemand kan beoordelen, is niet GOED — maar ook geen AANDACHT,
     want er is niets gemeten dat niet in orde is. Die twee door elkaar halen
     zou of een echte bevinding verbergen of een afwezige adapter als storing
     melden; beide zijn hier eerder gebeurd. */
  let stand = 'GOED';
  if (aandacht.length > 0) stand = 'AANDACHT';
  else if (nietGemeten.length > 0) stand = 'GEDEELTELIJK_GEMETEN';

  return {
    stand,
    uitgifte_mogelijk: blokkerend.length === 0,
    posten,
    aandacht: aandacht.map((p) => p.sleutel),
    niet_gemeten: nietGemeten.map((p) => p.sleutel),
    blokkeert_uitgifte: blokkerend.map((p) => p.sleutel),
    geheimen,
    toelichting:
      'Elke post komt uit een bestaande meting en niet uit een aanname (DASH-03). Er staat geen '
      + 'sleutelWAARDE in dit antwoord — alleen of een variabele gezet is en hoe zij heet (§18). '
      + 'AANDACHT betekent dat er iets is gemeten dat niet in orde is; GEDEELTELIJK_GEMETEN dat '
      + 'deze opstelling een post niet kan beoordelen, en dat is geen storing.',
  };
}

export function maakBeheerRoutes({ wachtrij, mail, crm, verwerkOpnieuw, sleutel = sleutelUitOmgeving() } = {}) {
  const routes = express.Router();

  routes.use(sleutelgrendel(sleutel));

  /* ------------------------------------------------------------- overzicht */
  routes.get('/overzicht', (_req, res) => {
    const nu = Date.now();
    const lijst = opslag.lijst({ nu });

    const perStatus = {};
    for (const r of lijst.rapportages) perStatus[r.status] = (perStatus[r.status] || 0) + 1;

    /* De doorlooptijden. Alleen van wat werkelijk klaar is; een mislukking
       meetellen maakt het gemiddelde mooier naarmate er meer misgaat. */
    const duren = lijst.rapportages
      .filter((r) => r.status === opslag.STATUS.GEREED && typeof r.duur_ms === 'number')
      .map((r) => r.duur_ms)
      .sort((a, b) => a - b);
    const kwantiel = (q) => (duren.length ? duren[Math.min(duren.length - 1, Math.floor(duren.length * q))] : null);

    /* DE BEWAARDE STAAT, niet een koude start. Met `beginstaat()` meldde dit
       scherm dat alle 25 bronnen aandacht vroegen, omdat van geen enkele bron
       ooit een geslaagde synchronisatie was vastgelegd. Dat is waar en
       nutteloos: een lijst waarop alles rood staat, leest niemand meer. */
    const staat = laadIntegratiestaat();
    res.json({
      ok: true,
      gemeten_op: new Date(nu).toISOString(),
      wachtrij: wachtrij ? wachtrij.toestand() : null,
      rapportages: {
        ...lijst,
        per_status: perStatus,
        doorlooptijd_ms: duren.length
          ? { n: duren.length, p50: kwantiel(0.5), p90: kwantiel(0.9), hoogste: duren[duren.length - 1] }
          : null,
      },
      /* ====================================================================
         NETCONGESTIE OVER DE AANGEVRAAGDE RAPPORTAGES
         --------------------------------------------------------------------
         WAAROM DIT OP HET OVERZICHT HOORT. Dit scherm toont wat de keten DOET
         — diepte van de wachtrij, doorlooptijden, bronnen die aandacht vragen
         — en niets over wat er commercieel uit komt. Gemeten op de
         voorbeeldportefeuille staat de verhouding scherp: van 55 panden met
         een vastgestelde gebiedsstand knelt bij ALLE 55 de afname en bij 31 de
         teruglevering. Een verkoper die dat per rapportage moet opzoeken, ziet
         het patroon niet.

         HET IS EEN TELLING OVER GEBIEDEN. Dat staat ook in de uitkomst, want
         dit cijfer gaat naar een scherm en een scherm wordt gelezen zonder de
         toelichting erbij: dat een aanvraag in een gebied met een beperking
         valt, zegt niet dat die aansluiting niets meer kan — §11.

         DE TWEE RICHTINGEN BLIJVEN APART — §13. En `niet_vastgesteld` is een
         eigen bak: zonder capaciteitsvoorraad, of op de meerduidige
         gemeenteroute, is er geen stand, en dat is niet hetzelfde als geen
         beperking. */
      congestie: (() => {
        const rijen = lijst.rapportages || [];
        const bak = () => ({ beperkt: 0, ruimte: 0, niet_vastgesteld: 0 });
        const uit = { afname: bak(), teruglevering: bak(), meerduidig: 0, zonder_stand: 0 };
        for (const r of rijen) {
          const c = r.congestie;
          if (!c || c.vorm !== 'PER_RICHTING') {
            if (c?.vorm === 'MEERDUIDIG') uit.meerduidig += 1; else uit.zonder_stand += 1;
            uit.afname.niet_vastgesteld += 1;
            uit.teruglevering.niet_vastgesteld += 1;
            continue;
          }
          for (const [sleutel, b] of [['afname', c.beperkt_afname], ['teruglevering', c.beperkt_teruglevering]]) {
            if (b === null || b === undefined) uit[sleutel].niet_vastgesteld += 1;
            else if (b) uit[sleutel].beperkt += 1;
            else uit[sleutel].ruimte += 1;
          }
        }
        return {
          ...uit,
          over: rijen.length,
          voorbehoud:
            'Dit is een telling over GEBIEDEN en niet over aansluitingen. Dat een aanvraag in een '
            + 'gebied valt waar de netbeheerder een beperking meldt, zegt niet dat de aansluiting '
            + 'van dat pand niets meer kan. Afname en teruglevering staan apart omdat het twee '
            + 'verschillende gesprekken met de netbeheerder zijn.',
        };
      })(),
      bronnen: {
        overzicht: bronoverzicht(staat),
        aandacht: aandacht(staat),
        totaal: bronsleutels().length,
      },
      /* DE ADAPTERSTAND MET DE BEOORDELING EROP, en niet alleen de modus. De
         oude vorm (`{ modus, verzonden }`) werd door het scherm weggegooid;
         `adapterstand()` zegt in één veld of er werkelijk iets uit gaat. De
         oude sleutels blijven staan, zodat niets wat ze al leest, omvalt. */
      adapters: {
        mail: mail ? { modus: mail.modus, verzonden: mail.verzonden?.length ?? null, ...adapterstand(mail) } : null,
        crm: crm ? { modus: crm.modus, geregistreerd: crm.geregistreerd?.length ?? null, ...adapterstand(crm) } : null,
      },
    });
  });

  /* ========================================================================
     DE UITZONDERINGENRIJ — §42, 'ondersteun gecontroleerde handmatige
     herverwerking'
     ------------------------------------------------------------------------
     GEMETEN GAT. `wachtrij.herkansUitzondering()` droeg in zijn eigen JSDoc
     'Voor het beheerdashboard (§47)' en had NUL aanroepers. Het dashboard
     toonde de rij als één getal, en de enige herkansingsknop liep via
     `/herkans` — dat is `verwerkOpnieuw()` en draait de HELE keten opnieuw.

     DAT ZIJN TWEE VERSCHILLENDE DINGEN. `/herkans` maakt een nieuwe rapportage
     op basis van wat er op schijf staat; de uitzonderingenrij draagt de
     ORIGINELE taak, met de aanvraag zoals hij binnenkwam. Een rapportage die
     mislukte vóórdat er iets was weggeschreven, is alleen langs deze tweede
     weg nog te redden.
     ======================================================================== */
  routes.get('/uitzonderingen', (_req, res) => {
    if (!wachtrij) {
      return res.status(501).json({
        ok: false,
        waarom: 'deze server draait geen wachtrij; er is geen uitzonderingenrij om te tonen',
      });
    }
    const rij = wachtrij.uitzonderingen || [];
    return res.json({
      ok: true,
      aantal: rij.length,
      /* De nieuwste bovenaan: een beheerder kijkt naar wat er net misging. */
      uitzonderingen: [...rij].reverse().map(schoonUitzondering),
      grens: 200,
      toelichting:
        'De rij bewaart de laatste 200 mislukkingen in het geheugen van dit proces. Bij een '
        + 'herstart is zij leeg; dat is geen opruiming maar een grens van deze fase.',
    });
  });

  routes.post('/herkans-uitzondering', (req, res) => {
    const id = req.body?.rapport_id;
    if (!opslag.geldigId(id)) {
      return res.status(400).json({ ok: false, waarom: 'geen geldige rapportage-identificatie' });
    }
    if (!wachtrij) {
      return res.status(501).json({ ok: false, waarom: 'deze server draait geen wachtrij' });
    }
    const uit = wachtrij.herkansUitzondering(id);
    if (!uit?.ok) {
      /* TWEE WEIGERINGEN DIE NIET HETZELFDE ZIJN. 'niet in de rij' is 404 — er
         is niets om opnieuw aan te bieden. Een VOLLE rij is 503 met de wachttijd
         die `bied()` zelf schat: de taak is er nog, alleen nu niet. */
      if (typeof uit?.retryNa === 'number') {
        res.setHeader('Retry-After', String(uit.retryNa));
        return res.status(503).json({ ok: false, waarom: `de wachtrij is vol: ${uit.reden}`, retry_na: uit.retryNa });
      }
      return res.status(404).json({
        ok: false,
        waarom: uit?.reden || 'deze rapportage staat niet als uitzondering in de rij',
      });
    }
    return res.json({ ok: true, rapport_id: id, aangeboden: uit });
  });

  /* ========================================================================
     OPPORTUNITY INTELLIGENCE — §40 en §41 ('collectieve kansen')
     ------------------------------------------------------------------------
     WAAROM DEZE ROUTE HET VOLLEDIGE RAPPORT LEEST, en waarom dat een
     TIJDELIJKE vorm is. De kansentelling staat in `rapport.json` en niet in de
     meta: `opslag.bewaarResultaat()` houdt per module alleen naam, sleutel,
     status en reden over. De congestiestand heeft dat probleem al opgelost
     door drie velden IN de meta te bewaren; voor de kansenklassen is dat niet
     gedaan, en die wijziging ligt in api/rapport/opslag.js.

     Tot dat moment leest deze route per rapportage het rapport van schijf en
     houdt er UITSLUITEND tellingen uit over — geen kansnamen, geen signalen,
     geen adres. De leeskosten gaan in het antwoord mee, zodat het niet aan een
     aanname is of dit duur wordt.
     ======================================================================== */
  routes.get('/kansen', (_req, res) => {
    const LIMIET = 200;
    const begonnen = Date.now();
    const lijst = opslag.lijst({ limiet: LIMIET, nu: begonnen });
    const rapporten = [];
    let zonderRapportbestand = 0;
    for (const r of lijst.rapportages || []) {
      const rapport = opslag.leesRapport(r.rapport_id);
      if (!rapport) { zonderRapportbestand += 1; continue; }
      rapporten.push(rapport);
    }
    const uit = kansenAggregatie(rapporten);
    return res.json({
      ok: true,
      gemeten_op: new Date(begonnen).toISOString(),
      ...uit,
      over: lijst.rapportages?.length ?? 0,
      van_totaal: lijst.totaal ?? null,
      afgekapt: Boolean(lijst.afgekapt),
      limiet: LIMIET,
      zonder_rapportbestand: zonderRapportbestand,
      leeskosten: { gelezen: rapporten.length, duur_ms: Date.now() - begonnen },
      toelichting:
        'Een telling over KANSKLASSEN en niet over panden. Een concrete kans is een oplossing die '
        + 'door een gemeten gegeven wordt aangewezen; dat is geen opdracht en geen aanbod. '
        + 'AFHANKELIJK betekent dat wij wéten welk gegeven de doorslag geeft en het niet hebben.',
    });
  });

  /* ========================================================================
     NETBEHEERDER INTELLIGENCE — §40
     ------------------------------------------------------------------------
     Gemeten gat: §40 noemt dit onderdeel expliciet en het dashboard had nul
     treffers op 'transportvorm'. Het register staat lokaal op schijf, dus dit
     is ontsluitingswerk en geen externe blokkade.

     EEN VEROUDERDE VORM DRAAGT DE REDEN. `verouderdWaarom()` geeft terug
     WAAROM een vorm verouderd is — te lang niet opgehaald, of een brondatum
     die te oud is. Een vlag zonder reden levert een rode lijst op waar niemand
     iets mee kan.
     ======================================================================== */
  routes.get('/netbeheerders', (_req, res) => {
    let register;
    try {
      register = netbeheerders.laadRegister();
    } catch (e) {
      return res.status(503).json({ ok: false, waarom: `het transportvormregister is niet te lezen: ${e.message}` });
    }
    const vormen = register.transportvormen || [];
    const verouderd = [];
    const perNetbeheerder = Object.create(null);
    let aanvraagbaar = 0;
    for (const v of vormen) {
      if (netbeheerders.isVerouderd(v)) {
        verouderd.push({
          sleutel: v.sleutel,
          naam: v.naam,
          status: v.status,
          waarom: netbeheerders.verouderdWaarom(v) || 'verouderd zonder opgegeven reden',
        });
      }
      if (v.aanvraagbaar) aanvraagbaar += 1;
      const waar = v.netbeheerders;
      const namen = Array.isArray(waar) ? waar : [typeof waar === 'string' ? waar : 'onbekend'];
      for (const n of namen) perNetbeheerder[n] = (perNetbeheerder[n] || 0) + 1;
    }
    return res.json({
      ok: true,
      versie: register.versie ?? null,
      actualiteitsdatum: register.actualiteitsdatum || register.opgesteld || null,
      vormen_totaal: vormen.length,
      per_status: netbeheerders.tellingPerStatus(register),
      statussen: Object.values(netbeheerders.VORMSTATUS),
      per_netbeheerder: { ...perNetbeheerder },
      aanvraagbaar,
      verouderd,
      netbeheerders_in_register: Object.keys(register.netbeheerders || {}).length,
      toelichting:
        'Een transportvorm die BESCHIKBAAR heet, is beschikbaar bij de netbeheerder die hem '
        + 'aanbiedt — niet op elk adres. Of hij op een specifiek adres geldt, bepaalt de '
        + 'geografische beschikbaarheid per vorm.',
    });
  });

  /* ========================================================================
     DE OVERIGE ONDERDELEN VAN §40, UIT DE LOKALE REGISTERS
     ------------------------------------------------------------------------
     Elk onderdeel meldt OF het is gemeten. Is het dat niet, dan staat er een
     reden met het pad erbij en geen nul: 'nul gebiedsprofielen' en 'er is geen
     gebiedsprofielregister in deze werkboom' zijn twee verschillende
     mededelingen, en de tweede is de enige die een beheerder tot actie brengt.
     ======================================================================== */
  routes.get('/onderdelen', (_req, res) => {
    const onderdelen = [
      onderdeelUitBestand({
        sleutel: 'geografische_entiteiten',
        naam: 'Geografische entiteiten',
        paragraaf: '§40 · §41 geografische prioritering',
        pad: 'data/geo/gemeenten.json',
        meet: () => {
          const g = leesJson('data/geo/gemeenten.json');
          return {
            gemeenten: (g.gemeenten || []).length,
            bron: g.bron || null,
            ophaaldatum: g.ophaaldatum || null,
          };
        },
      }),
      onderdeelUitBestand({
        sleutel: 'gebiedsprofielen',
        naam: 'Gebiedsprofielen',
        paragraaf: '§40',
        pad: 'data/gebiedsprofielen/index.json',
        meet: () => {
          const idx = leesJson('data/gebiedsprofielen/index.json');
          const profielen = idx.profielen || [];
          const jaargangen = Object.create(null);
          let zonderVelden = 0;
          for (const p of profielen) {
            const j = p.jaargang ?? 'zonder jaargang';
            jaargangen[j] = (jaargangen[j] || 0) + 1;
            if (!p.velden_gevuld) zonderVelden += 1;
          }
          return {
            aantal: idx.aantal ?? profielen.length,
            opgebouwd: idx.opgebouwd || null,
            onleesbaar: idx.onleesbaar ?? null,
            per_jaargang: { ...jaargangen },
            zonder_gevuld_veld: zonderVelden,
          };
        },
      }),
      onderdeelUitBestand({
        sleutel: 'initiatieven',
        naam: 'Lokale initiatieven',
        paragraaf: '§40 · §41',
        pad: 'data/initiatieven/initiatieven.json',
        meet: () => {
          const i = leesJson('data/initiatieven/initiatieven.json');
          const perSoort = Object.create(null);
          const perStatus = Object.create(null);
          for (const x of i.initiatieven || []) {
            perSoort[x.soort || 'onbekend'] = (perSoort[x.soort || 'onbekend'] || 0) + 1;
            perStatus[x.status || 'ONBEKEND'] = (perStatus[x.status || 'ONBEKEND'] || 0) + 1;
          }
          return {
            aantal: (i.initiatieven || []).length,
            per_soort: { ...perSoort },
            per_status: { ...perStatus },
            geweigerd: Array.isArray(i.geweigerd) ? i.geweigerd.length : (i.geweigerd ?? null),
            licentie: i.licentie || null,
          };
        },
      }),
      /* ====================================================================
         RELEVANTE BEDRIJVENTERREINEN — §41
         --------------------------------------------------------------------
         GEEN HARDE PADPROEF HIER, EN DAT IS EEN GEMETEN KEUZE. Deze laag
         draagt ZELF een terugval: `laadTerreinregister()` leest
         data/bedrijventerreinen/ibis-kenmerken.json met 37 attributen, en
         valt op data/bewijs/bedrijventerreinen.json terug als het eerste er
         niet ligt — met `soort: BEWIJS_TERUGVAL` erbij
         (scripts/rapport/bedrijventerreinen/index.mjs:142-153).

         Stond hier `pad: 'data/bedrijventerreinen/ibis-kenmerken.json'`, dan
         meldde dit onderdeel 'niet gemeten' in precies de opstelling waar de
         laag nog wél een getal levert — en dat is de UITGELEVERDE API, want
         het kenmerkenbestand valt buiten de insluitlijst van het
         api-bouwcontract en het bewijsbestand niet. Een onderdeel dat
         'niet gemeten' meldt waar het register een telling mét herkomst
         geeft, meet minder dan de laag kan.

         DUS: geen padproef, en de HERKOMST in de stand. `soort` zegt uit
         welk van de twee registers het getal komt; een register dat
         werkelijk onbruikbaar is, gooit en komt via onderdeelUitBestand()
         alsnog op niet-gemeten mét de reden van de laag zelf.
         ================================================================== */
      onderdeelUitBestand({
        sleutel: 'bedrijventerreinen',
        naam: 'Relevante bedrijventerreinen',
        paragraaf: '§41',
        pad: null,
        meet: () => {
          const s = terreinsamenvatting(laadTerreinregister());
          if (!s.ok) throw new Error(s.waarom || 'het terreinregister is niet bruikbaar');
          return {
            terreinen: s.terreinen ?? null,
            gemeenten: s.gemeenten ?? null,
            peiljaren: s.peiljaren || null,
            soort: s.soort || null,
            register_pad: s.pad || null,
            rin_botsingen: s.rin_botsingen ?? null,
          };
        },
      }),
      /* ====================================================================
         SEO-PUBLICATIEKANDIDATEN — §40
         --------------------------------------------------------------------
         OPEN PUNT, EN HET STAAT HIER OMDAT HET GEMETEN IS. Dit is het enige
         onderdeel van deze lijst dat een register leest dat NIET in de
         insluitlijst van docs/strategisch-dossier/api-bouwcontract.md staat.
         Gemeten met node scripts/release/apibouwpoort.mjs:

           basislijn (zonder /onderdelen)  UITSLAG PASS, exit 0
           met /onderdelen                 FAIL — 'data/seo/publicatiebesluit.json'
                                           valt buiten de insluitlijst

         De poort heeft daarin GELIJK: in de uitgeleverde API-boom ligt dit
         bestand niet, en dan meldt dit onderdeel 'niet gemeten' met het pad
         in de reden. Dat is de bedoelde terugval en geen storing — maar het
         getal ontbreekt dan wel. Dicht wordt het met één regel in de
         `insluiten`-lijst van dat contract; dat bestand valt buiten het
         eigendom van deze stroom en is hier daarom NIET aangepast.
         ================================================================== */
      onderdeelUitBestand({
        sleutel: 'seo_publicatiekandidaten',
        naam: 'SEO-publicatiebeheer',
        paragraaf: '§40 · §57 SEO-publicatiebatches',
        pad: 'data/seo/publicatiebesluit.json',
        meet: () => {
          const b = leesJson('data/seo/publicatiebesluit.json');
          const vrij = b.vrijgegeven && typeof b.vrijgegeven === 'object' ? Object.keys(b.vrijgegeven) : [];
          /* ================================================================
             TWEE GETALLEN EN NIET EEN, EN DAT IS HET VERSCHIL TUSSEN
             BEREIKBAAR EN BRUIKBAAR.
             ----------------------------------------------------------------
             Dit onderdeel meldde alleen `vrijgegeven: 327` — het aantal
             BESLUITEN in het bestand. Dat is niet de vraag die een beheerder
             stelt. Die vraag is: hoeveel routes zijn er VANDAAG werkelijk
             vrij, en zo niet, waarom niet. Sinds de centrale vlag
             `seo_publicatiebatches` bestaat, kunnen die twee uiteenlopen — en
             een scherm dat alleen het eerste toont, meldt 327 vrijgegeven
             pagina's terwijl er geen enkele vrij is.

             EN HET IS DRIETALLIG, OM EEN GEMETEN REDEN. Vrijgave vraagt DRIE
             voorwaarden: een regel van een mens, de stand INDEX in
             data/seo/routes.json, en de centrale vlag. Deze route kan er twee
             van zien. `data/seo/routes.json` valt BUITEN de insluitlijst van
             docs/strategisch-dossier/api-bouwcontract.md, en gemeten met
             `node scripts/release/apibouwpoort.mjs` maakt het importeren van
             scripts/seo/pseo/besluit.mjs hier die poort ROOD op vijf
             datapaden: plaatsresolutie.json, provincies.json,
             paginaclassificatie.json, routes.json en vlaggen.json. Die poort
             heeft gelijk — in de uitgeleverde API-boom liggen die bestanden
             niet — en dat contract valt buiten het eigendom van deze stroom.

             DUS: `false` is ZEKER en `null` is NIET GEMETEN. Staat de vlag
             uit, dan is er geen enkele route vrij en dat is hier met
             zekerheid te zeggen: de vlag is de buitenste van de drie
             voorwaarden. Staat zij aan, dan hangt het antwoord aan een
             register dat deze route niet mag lezen, en dan staat er `null`
             met de reden erbij — niet 327, en niet 0.
             ============================================================== */
          const seoVlag = alleStanden().vlaggen.find((x) => x.sleutel === 'seo_publicatiebatches');
          const vlagAan = seoVlag ? seoVlag.aan : null;
          return {
            besluiten_in_bestand: vrij.length,
            vandaag_vrijgegeven: vlagAan === false ? 0 : null,
            centrale_vlag: seoVlag ? { sleutel: seoVlag.sleutel, aan: seoVlag.aan, omgeving: seoVlag.omgeving } : null,
            waarom_geblokkeerd: vlagAan === false ? weigering('seo_publicatiebatches') : null,
            vandaag_vrijgegeven_niet_gemeten: vlagAan === false ? null
              : 'de derde voorwaarde (stand INDEX in data/seo/routes.json) is in de uitgeleverde '
                + 'API-boom niet te lezen; dat bestand valt buiten de insluitlijst van het '
                + 'api-bouwcontract. Draai `node scripts/seo/pseo/cli.mjs` of lees '
                + '`isVrijgegeven()` in scripts/seo/pseo/besluit.mjs voor het volledige antwoord.',
            /* DE OUDE SLEUTEL BLIJFT STAAN. §5 verbiedt het weghalen van
               bestaande functionaliteit, en een lezer die op `vrijgegeven`
               telt hoort niet stil `undefined` te krijgen. Hij betekent wat
               hij altijd betekende: het aantal besluiten in het bestand. */
            vrijgegeven: vrij.length,
            vastgehouden_reden: typeof b.vastgehouden?.reden === 'string'
              ? b.vastgehouden.reden.slice(0, 200) : null,
            vastgesteld: b._vastgesteld || null,
            versie: b._versie ?? null,
          };
        },
      }),
      /* ====================================================================
         AUTHORITY-PRODUCTEN — §40
         --------------------------------------------------------------------
         WAT HIER WORDT GETELD, EN WAT NIET. De producten zelf zijn
         GENERATOREN (scripts/authority/producten/); zij schrijven pas een
         bestand als `npm run authority:producten -- --schrijf` draait, en die
         uitgifte hoort niet in een leesroute. Wat wél op schijf staat, is het
         VERTALINGENREGISTER waaruit zij hun uitspraken halen. Dat getal staat
         hier, met in de stand erbij wat het betekent — een voorraad uitgegeven
         producten voorspiegelen zou een cijfer opleveren dat niets over de
         uitgifte zegt.
         ================================================================== */
      onderdeelUitBestand({
        sleutel: 'authority_producten',
        naam: 'Authority-producten',
        paragraaf: '§40 · §57 Authority-producten',
        pad: 'scripts/authority/data/vertalingen.json',
        meet: () => {
          const v = leesJson('scripts/authority/data/vertalingen.json');
          /* ================================================================
             DE UITGIFTEBESLISSING ERBIJ, EN NIET DE UITGIFTE ZELF.
             ----------------------------------------------------------------
             Dit onderdeel meldde uitsluitend de grootte van het
             vertalingenregister, met de eerlijke aantekening dat dat geen
             voorraad uitgegeven producten is. Die aantekening blijft staan.
             Wat eraan ontbrak, is de vraag die een beheerder stelt: MAG er
             vandaag iets uitgegeven worden, en zo niet, waarom niet.

             DIE VRAAG IS NU TE BEANTWOORDEN ZONDER IETS UIT TE GEVEN, en dat
             is precies waarom de vlag `authority_producten` op het SCHRIJVEN
             zit en niet op het bouwen — zie de kop bij `draai()` in
             scripts/authority/maak-producten.mjs. Een leesroute die de
             poorten zou moeten draaien om dit te weten, zou de uitgifte
             moeten draaien, en dat mag een GET nooit.

             ER WORDT HIER DUS NIETS GEBOUWD. Alleen de vlagstand, die een
             besluit is en geen meting van de producten. Wie wil weten of de
             poorten groen staan, draait `npm run authority:producten` — dat
             bouwt, rendert en toetst zonder de schijf aan te raken.
             ============================================================== */
          const vlag = alleStanden().vlaggen.find((x) => x.sleutel === 'authority_producten');
          return {
            vertalingen: (v.vertalingen || []).length,
            versie: v.versie ?? null,
            opgehaald: v.opgehaald || null,
            periode: typeof v.periode === 'string' ? v.periode : null,
            uitgifte_toegestaan: vlag ? vlag.aan : null,
            uitgifte_vlag: vlag ? vlag.omgeving : null,
            uitgifte_waarom: vlag && !vlag.aan ? weigering('authority_producten') : null,
            dit_is: 'het vertalingenregister dat de producten voedt, niet een voorraad '
              + 'uitgegeven producten: die worden bij elke publicatie opnieuw gebouwd',
          };
        },
      }),
      /* ====================================================================
         DE PRODUCTIECONFIGURATIE — §40
         --------------------------------------------------------------------
         WAT HIER WEL IN GAAT: de grenzen waarmee deze server draait en of de
         verzendwegen werkelijk verzenden. Dat is de configuratie die het
         gedrag van de keten bepaalt en die bij een storing als eerste wordt
         gevraagd.

         WAT HIER NOOIT IN GAAT: een sleutelwaarde. De bronnentabel meldt per
         bron alleen OF het secret aanwezig is (`secret_aanwezig`), nooit wat
         er in staat. Hier gebeurt hetzelfde met één telling.
         ================================================================== */
      onderdeelUitBestand({
        sleutel: 'productieconfiguratie',
        naam: 'Productieconfiguratie',
        paragraaf: '§40 · §42 ontbrekende toegangen',
        pad: null,
        meet: () => {
          const staat = laadIntegratiestaat();
          const bronnen = bronoverzicht(staat);
          const metSecretnaam = bronnen.filter((b) => b.secretnaam);
          return {
            wachtrijgrenzen: wachtrij ? wachtrij.grenzen : null,
            mail: adapterstand(mail),
            crm: adapterstand(crm),
            bronnen_met_secret: metSecretnaam.length,
            secret_aanwezig: metSecretnaam.filter((b) => b.secret_aanwezig === true).length,
            secret_ontbreekt: metSecretnaam.filter((b) => b.secret_aanwezig === false).length,
            herverwerker_gekoppeld: typeof verwerkOpnieuw === 'function',
          };
        },
      }),
    ];

    return res.json({
      ok: true,
      gemeten_op: new Date().toISOString(),
      onderdelen,
      gemeten: onderdelen.filter((o) => o.gemeten).length,
      niet_gemeten: onderdelen.filter((o) => !o.gemeten).length,
      toelichting:
        'De onderdelen van §40 en §41 die uit een LOKAAL register komen. Wat hier op niet-gemeten '
        + 'staat, is daarmee niet afwezig in het platform: het heeft in deze werkboom geen register '
        + 'om uit te lezen, en de reden staat erbij.',
    });
  });

  /* ========================================================================
     DE TWAALF FEATURE FLAGS VAN §57 — PRODUCTIECONFIGURATIE OP HET SCHERM
     ------------------------------------------------------------------------
     WAAROM DIT OP HET DASHBOARD HOORT EN NIET ALLEEN IN DE OMGEVING. §40
     noemt 'Productieconfiguratie' als een van de negentien onderdelen, en §57
     maakt twaalf onderdelen onafhankelijk activeerbaar. Een schakelaar die
     alleen in de omgeving van een proces bestaat, is bij een storing niet te
     lezen: dan is de eerste vraag "staat dit onderdeel wel aan", en die hoort
     een beheerder te kunnen beantwoorden zonder op de machine te komen.

     ER GAAT GEEN SLEUTELWAARDE MEE. `alleStanden()` draagt per vlag de NAAM
     van de variabele en zijn STAND, nooit de waarde van iets anders. Dezelfde
     regel als in de bronnentabel, die per bron alleen meldt OF het secret
     aanwezig is.

     DRIE AFGELEIDE LIJSTEN, en elke lijst bestaat omdat zij een andere vraag
     beantwoordt. `afwijkend` is wat er in DEZE opstelling anders staat dan het
     register voorschrijft — bij een storing de eerste vraag. `publiek_en_aan`
     is de enige lijst die een WAARSCHUWING is: een publiek werkende vlag die
     aan staat, is een bewuste keuze en hoort als zodanig zichtbaar te zijn.
     `onleesbaar` zijn de variabelen waar een onleesbare waarde in stond; dat
     is een typefout in de inrichting en geen stand, en de twee mogen niet op
     één hoop.
     ======================================================================== */
  routes.get('/vlaggen', (_req, res) => {
    const standen = alleStanden();
    res.json({
      ok: true,
      gemeten_op: new Date().toISOString(),
      ...standen,
      toelichting:
        'De twaalf onafhankelijk activeerbare onderdelen van §57. `bron` zegt waar de stand vandaan '
        + 'komt: `omgeving` bij een leesbare waarde, `standaard` bij afwezigheid, en '
        + '`standaard_na_afwijzing` wanneer er een onleesbare waarde stond — dat laatste is een '
        + 'inrichtingsfout en geen besluit. Een publiek werkende vlag staat standaard UIT; dat is '
        + 'een invariant van het register en geen afspraak.',
    });
  });

  /* ========================================================================
     DE BEVEILIGINGSSTATUS — §42, HET GAT G-980d850b
     ------------------------------------------------------------------------
     EEN EIGEN ROUTE EN GEEN BLOK IN /overzicht, om dezelfde reden waarom
     /vlaggen en /synchronisaties er een hebben: dit scherm vult elk paneel met
     zijn eigen foutafhandeling, en een route die struikelt mag de andere
     dertien panelen niet meenemen. In /overzicht zou een gooiende
     `toetsTermijnen()` het hele dashboard leeg laten.

     ZIJ ZIT ACHTER DEZELFDE GRENDEL als de rest: `routes.use(sleutelgrendel())`
     staat bovenaan deze router, dus deze route erft hem. Dat is geen aanname —
     api/test/beheer.test.mjs meet van elk intern pad dat het zonder sleutel
     weigert en nooit 200 geeft.
     ======================================================================== */
  routes.get('/beveiliging', (_req, res) => {
    res.json({
      ok: true,
      gemeten_op: new Date().toISOString(),
      ...beveiligingsstatus({ mail, crm, sleutel }),
    });
  });

  /* ========================================================================
     DE ALARMSTAND — §9 'Monitoring', PROD-06
     ------------------------------------------------------------------------
     LEESBAAR OP HET SCHERM EN NIET ALLEEN IN EEN LOGBOEK. De alarmwacht in
     api/server.js meet elke vijf minuten en meldt alleen bij een alarm; een
     beheerder die zich afvraagt WAAROM er niets is gemeld, kan dat hier zien —
     met de grenzen erbij, want een alarm dat niet afgaat is pas te beoordelen
     als de grens bekend is.

     DEZE ROUTE VERSTUURT NIETS. Zij meet. Een GET die mail stuurt, is een
     route die door een browservoorlading een bericht de deur uit doet, en dat
     is in deze boom eerder gebeurd. Het versturen staat bij de wacht.
     ======================================================================== */
  routes.get('/alarm', (_req, res) => {
    let bronnen = null;
    try {
      /* `aandacht()` staat al bovenaan dit bestand geimporteerd — dezelfde
         functie waarmee /overzicht zijn aandachtslijst vult. */
      bronnen = aandacht(laadIntegratiestaat());
    } catch {
      /* NIET GEMETEN, en geen leeg lijstje: `keurAlarm()` leest `null` als
         'de integratiestaat is niet te lezen' en dat is iets anders dan
         'geen bron valt om'. */
      bronnen = null;
    }
    const uitslag = keurAlarm({
      toestand: wachtrij ? wachtrij.toestand() : null,
      bronnen,
    });
    res.json({
      ok: true,
      gemeten_op: new Date().toISOString(),
      ...uitslag,
      bestemming_gezet: String(process.env[ONTVANGERVARIABELE] ?? '').trim().length > 0,
      bestemmingsvariabele: ONTVANGERVARIABELE,
      grensgronden: ALARMGRENZEN.map((g) => ({ naam: g.naam, wat: g.wat, grond: g.grond })),
      toelichting:
        'De bewakingen van §9 "Monitoring": loopt de wachtrij vast, en valt er een bron uit met '
        + 'gevolg RAPPORT_VALT_OM. `null` is NIET GEMETEN en nooit "geen alarm" — een proces zonder '
        + 'wachtrij meldt niet dat de rij in orde is. Deze route meet; het versturen gebeurt door '
        + 'de alarmwacht, met demping per aanleiding.',
    });
  });

  /* ========================================================================
     DE SYNCHRONISATIELAAG — HET GAT G-4f531efe, GEMETEN EN GEDICHT
     ------------------------------------------------------------------------
     WAT ER STOND. `scripts/sync/scheduler/lagen.mjs` berekent per cyclus de
     volledige operationele staat en schrijft hem naar `dashboardstaat.json`
     naast `integratiestaat.json`. De kop van dat bestand zegt het zelf, op
     regel 440: "DIT BESTAND IS GEEN API-ROUTE, en dat is het overgebleven gat.
     Er wordt niets in `api/` geschreven: in deze werkboom werken meerdere
     sessies tegelijk en een route toevoegen is hun werk." Het gatenregister
     houdt dat vast als G-4f531efe: "geen route en geen scherm leest dat
     bestand". Dit is die route.

     ER WORDT NIETS OPNIEUW GEREKEND, en dat is de hele reden dat deze route
     zo kort is. De scheduler heeft de staat al bepaald op het moment dat hij
     hem kon bepalen — tijdens de cyclus, met de ladder en de integratiestaat
     in de hand. Een tweede telling hier zou van de stand NA de cyclus uitgaan
     en dus een ander moment meten; dat is in deze repository drie keer de
     oorzaak geweest van twee cijfers die hetzelfde heetten.

     DE KOPPELING WORDT GEMETEN EN NIET DE OMGEVING. `.sync/` staat in
     .gitignore, dus een verse werkboom heeft geen werkmap. Dan meldt deze
     route `gemeten: false` met het pad en de reden erbij — niet nul cycli, en
     niet een route die omvalt. 'er heeft nooit een cyclus gedraaid' en 'er is
     geen werkmap in deze werkboom' zijn twee verschillende mededelingen, en
     alleen de tweede vraagt een `grondleg`.

     DE WERKMAP KOMT UIT DEZELFDE VARIABELE ALS BIJ DE SCHEDULER.
     `SYNC_WERKMAP`, met `<wortel>/.sync` als standaard — letterlijk
     `STANDAARD_WERKMAP` uit scripts/sync/scheduler/opslag.mjs. Een eigen
     standaard hier zou een route opleveren die een andere map leest dan de
     laag die erin schrijft.
     ======================================================================== */
  routes.get('/synchronisaties', (_req, res) => {
    const werkmap = process.env.SYNC_WERKMAP || join(WORTEL, '.sync');
    const pad = join(werkmap, 'dashboardstaat.json');
    /* DE VLAG STAAT IN ELK ANTWOORD EN NIET ALLEEN IN HET GEMETEN GEVAL, en dat
       is geen opmaak. 'er is geen momentopname' en 'de automatische
       synchronisatie staat uit' zijn twee verschillende mededelingen, en in een
       verse opstelling zijn ze BEIDE waar — dan hoort een beheerder de tweede
       te zien, want die verklaart de eerste. Gemeten in een echte browser: zonder
       dit veld begon de sectie met 'niet gemeten' en stond de vlag er nergens. */
    const vlagstand = (() => {
      const v = alleStanden().vlaggen.find((x) => x.sleutel === 'automatische_synchronisatie');
      return v ? { sleutel: v.sleutel, aan: v.aan, bron: v.bron, omgeving: v.omgeving } : null;
    })();

    const antwoord = (extra) => res.json({
      ok: true,
      gemeten_op: new Date().toISOString(),
      werkmap,
      bron: pad,
      vlag: vlagstand,
      toelichting:
        'De momentopname die de scheduler per cyclus schrijft (scripts/sync/scheduler/lagen.mjs · '
        + 'werkDashboardstatussenBij). Deze route rekent niets opnieuw: een tweede telling zou een '
        + 'ander moment meten dan de cyclus zelf. `bevestigd` is het tijdstip van die cyclus en '
        + 'niet van dit verzoek.',
      ...extra,
    });

    if (!existsSync(pad)) {
      return antwoord({
        gemeten: false,
        staat: null,
        waarom: `'${pad}' bestaat niet. De synchronisatielaag heeft in deze opstelling nog geen `
          + 'cyclus geschreven, of de werkmap staat elders — `.sync/` valt buiten versiebeheer, dus '
          + 'een verse werkboom heeft er geen. Draai `node scripts/sync/scheduler/cli.mjs grondleg` '
          + 'en daarna een cyclus.',
      });
    }

    let staat;
    try {
      staat = JSON.parse(readFileSync(pad, 'utf8'));
    } catch (e) {
      return antwoord({
        gemeten: false,
        staat: null,
        waarom: `'${pad}' is niet te lezen: ${e.message}`,
      });
    }

    /* DE PROJECTIE IS SMAL EN MET OPZET. De momentopname draagt ook
       `bronversies` — een hash per bron — en die hoort niet op een scherm: hij
       is 25 regels lang en zegt een lezer niets. Wat hier doorkomt, is wat een
       beheerder tot actie brengt. */
    const s = staat.synchronisatie || {};
    return antwoord({
      gemeten: true,
      waarom: null,
      staat: {
        bevestigd: staat.bevestigd || null,
        hash: staat.hash || null,
        laatste_cyclus: s.laatste_cyclus || null,
        volgende_synchronisatie: s.volgende_synchronisatie || null,
        taken_per_status: s.taken_per_status || null,
        onderbroken: s.onderbroken ?? null,
        dode_letters: Array.isArray(s.dode_letters) ? s.dode_letters : null,
        bronnen: staat.bronnen || null,
        geografie: staat.geografie || null,
        seo_kandidaten: staat.seo_kandidaten || null,
        authority_producten: staat.authority_producten || null,
        rapportageprofielen: staat.rapportageprofielen || null,
      },
    });
  });

  /* ---------------------------------------------------------------- bronnen
     Het volledige register, zodat een beheerder kan zien wat een bron doet
     en wat er omvalt als hij wegvalt — zonder de code te openen. */
  routes.get('/bronnen', (_req, res) => {
    res.json({
      ok: true,
      bronnen: bronsleutels().map((s) => {
        const b = BRONREGISTER[s];
        return {
          sleutel: s, naam: b.naam, register: b.register, register_b: b.register_b,
          klasse: b.klasse, doel: b.doel, opslag: b.opslag, kosten: b.kosten,
          adapter: b.adapter, secretnaam: b.secretnaam,
          actualisatie: b.actualisatie, modules: b.modules, gevolg: b.gevolg,
          fallback: b.fallback, val: b.val,
        };
      }),
    });
  });

  /* --------------------------------------------------------------- één rapport */
  routes.get('/rapportage/:id', (req, res) => {
    if (!opslag.geldigId(req.params.id)) {
      return res.status(400).json({ ok: false, waarom: 'geen geldige rapportage-identificatie' });
    }
    const meta = opslag.lees(req.params.id);
    if (!meta) return res.status(404).json({ ok: false, waarom: 'onbekende rapportage' });
    /* De RUWE meta mag hier wel: contactgegevens staan er niet in. */
    return res.json({ ok: true, rapportage: meta });
  });

  /* ------------------------------------------------------------- herkansen */
  routes.post('/herkans', async (req, res) => {
    const id = req.body?.rapport_id;
    if (!opslag.geldigId(id)) {
      return res.status(400).json({ ok: false, waarom: 'geen geldige rapportage-identificatie' });
    }
    const meta = opslag.lees(id);
    if (!meta) return res.status(404).json({ ok: false, waarom: 'onbekende rapportage' });
    if (meta.status === opslag.STATUS.GEREED) {
      return res.status(409).json({ ok: false, waarom: 'deze rapportage is al gereed; een herkansing zou hem overschrijven' });
    }
    if (typeof verwerkOpnieuw !== 'function') {
      return res.status(501).json({ ok: false, waarom: 'deze server kan niet herkansen: er is geen verwerker gekoppeld' });
    }
    try {
      const uit = await verwerkOpnieuw(id);
      return res.json({ ok: true, rapport_id: id, uitkomst: uit || null });
    } catch (e) {
      return res.status(500).json({ ok: false, waarom: `de herkansing mislukte: ${e.message}` });
    }
  });

  /* ---------------------------------------------------------------- opruimen */
  routes.post('/ruim-op', (_req, res) => {
    const uit = opslag.ruimVerlopenOp();
    res.json({ ok: true, ...uit });
  });

  return routes;
}
