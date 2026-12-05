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
        naam: 'SEO-publicatiekandidaten',
        paragraaf: '§40',
        pad: 'data/seo/publicatiebesluit.json',
        meet: () => {
          const b = leesJson('data/seo/publicatiebesluit.json');
          const vrij = b.vrijgegeven && typeof b.vrijgegeven === 'object' ? Object.keys(b.vrijgegeven) : [];
          return {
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
        paragraaf: '§40',
        pad: 'scripts/authority/data/vertalingen.json',
        meet: () => {
          const v = leesJson('scripts/authority/data/vertalingen.json');
          return {
            vertalingen: (v.vertalingen || []).length,
            versie: v.versie ?? null,
            opgehaald: v.opgehaald || null,
            periode: typeof v.periode === 'string' ? v.periode : null,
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
