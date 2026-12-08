/* ============================================================================
   DE RAPPORTAGEROUTES — drie publieke endpoints plus de uitgifte
   ----------------------------------------------------------------------------
     POST /api/public/site/adres            zoeken en bevestigen
     POST /api/public/site/rapport          aanvragen
     GET  /api/public/site/rapport/:id      status opvragen
     GET  /r/:id?t=&s=                      de PDF, achter een handtekening

   Dit bestand is de ENIGE plek waar de routes, de wachtrij, de opslag, de
   mailadapter en de CRM-adapter elkaar raken. Dat is met opzet: §41 verbiedt
   losse deelproducten, en een tweede plek waar een rapportage ontstaat, is
   precies hoe een tweede rapportagegenerator ontstaat.

   WAT HIER NIET IN ZIT: de inhoud van een rapportage. Die komt uit
   `scripts/rapport/engine.mjs`, ongewijzigd. Deze laag voegt niets toe aan wat
   er in een rapport staat — hij bepaalt alleen wie het wanneer krijgt.
   ========================================================================== */
import express from 'express';
import { resolve, join } from 'node:path';
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { maakRapport } from '../../scripts/rapport/engine.mjs';
import { renderHtml, meetHtml } from '../../scripts/rapport/render.mjs';
import { meetSectiehoogtes } from '../../scripts/rapport/meet.mjs';
import { naarPdf, vindBrowser } from '../../scripts/rapport/pdf.mjs';
import { toets } from '../../scripts/rapport/taalpoorten.mjs';
import { toetsLicenties } from '../../scripts/rapport/licentiepoort.mjs';
import { maakVerwijzing, toetsVerwijzing, meldingBij, REDEN } from '../../scripts/rapport/uitgifte.mjs';

import * as opslag from './opslag.js';
import { Wachtrij } from './wachtrij.js';
import { bewaarStaat, staatUitToestand, herstelOnderbroken } from './wachtrijstaat.js';
import { zoek, bevestig, UITKOMST } from './adres.js';
import {
  valideer, idempotentiesleutel, maakTeller, nieuweCorrelatie,
  MAX_PER_IP, MAX_PER_EMAIL, MAX_VERVOLG_PER_RAPPORT, MAX_ADRES_PER_IP, VENSTER_MS,
} from './aanvraag.js';
import {
  nieuwDossier, leverAan, publiekeStand, GEGEVENSSLEUTELS,
} from './niveaus.js';
import {
  keurUpload, SOORTEN, SOORTNAMEN, MAX_UPLOAD_BYTES, MAX_UPLOADS_PER_RAPPORT,
} from './uploads.js';
import { maakMailadapter } from '../adapters/mail.js';
import { maakCrmAdapter } from '../adapters/crm.js';
import { naarLead } from './leadmapping.js';
/* DE OPVOLGRONDE EN DE BESTAANDE GRENSLEZER. Zie de registratie van de
   opvolgklok in `maakRapportRoutes()`: zonder aanroeper gingen de negen
   opvolgacties van §12 alleen met de hand af. */
import { opvolgronde } from './opvolgronde.js';
import { grensUitOmgeving } from './omgeving.js';
/* DE PRODUCTIEGRENDEL — §23, "geen stille fallbacks naar testconfiguraties".
   Zonder hem bevestigt POST /rapport een aanvraag die niemand verwerkt. */
import { keurAanvraagroute } from './productiegrendel.js';
import { vragenVoor } from '../../scripts/rapport/kwalificatie.mjs';
/* DEZELFDE WEGWIJZER ALS DE INTERNE SCHRIJFROUTE, uit dezelfde ene plek. Zie
   `vereistenaamAlsSleutel()` in `scripts/rapport/collectief.mjs`: twee routes
   die elk hun eigen tekst zouden formuleren, zijn opnieuw twee waarheden. */
import { vereistenaamAlsSleutel } from '../../scripts/rapport/collectief.mjs';
import { aanvragerSleutel } from '../../scripts/qa/privacy/bewaarbeleid.mjs';
import * as integratiestaat from './integratiestaat.js';

/* ------------------------------------------------------------------ de werker
   Van een aanvraag naar een opgeslagen rapportage. Dit is de enige functie die
   de engine aanroept. */
async function maakEnBewaar({ rapport_id, aanvraag, contact, correlatie }, { mail, crm, log }) {
  const begonnenOp = Date.now();
  const { rapport, feiten, bewaarMomentopname } = await maakRapport(aanvraag, {});

  /* De hoogtemeting en de PDF vragen een browser. Zonder browser leveren wij
     de HTML — een rapportage zonder PDF is minder, maar geen mislukking. */
  let gemeten = null;
  let pdf = null;
  const heeftBrowser = Boolean(vindBrowser());
  /* EEN STILLE DEGRADATIE IS GEEN DEGRADATIE MAAR EEN RAADSEL. Zonder deze
     regel stond er bij een rapportage zonder PDF niets in de log, niets in de
     meta en niets in het beheerscherm — en de bezoeker las "uw rapportage is
     klaar" met een knop naar `#`. Gemeten op 8 december 2026 op de echte
     productiedienst: rapport VB9LYjExjw66ZhingYd5WA, GEREED met elf modules,
     `heeftPdf: false`, en geen enkele logregel die zei waarom. */
  if (!heeftBrowser) {
    log?.('GEEN BROWSER: de rapportage komt zonder PDF en dus zonder ondertekende link', {
      correlatie,
      gevolg: 'de statusroute laat `pdf` weg, de pagina krijgt geen link en de e-mail geen knop',
      oplossing: 'zet CHROME_PAD naar het uitvoerbare bestand, of voeg chromium aan het '
        + 'bouwproces van deze dienst toe',
    });
  }
  if (heeftBrowser) {
    try { gemeten = await meetSectiehoogtes(meetHtml(rapport)); }
    catch (e) { log?.('meting mislukt, schatting gebruikt', { fout: String(e.message), correlatie }); }
  }
  bewaarMomentopname(gemeten);

  const { html, bladen } = renderHtml(rapport, { metTelling: true, gemeten });

  const taal = toets(rapport, [platteTekst(html)]);
  const lic = toetsLicenties(rapport, html);

  if (heeftBrowser) {
    const werkmap = mkdtempSync(join(tmpdir(), 'vibe-rapport-api-'));
    try {
      const htmlPad = join(werkmap, 'rapport.html');
      const pdfPad = join(werkmap, 'rapport.pdf');
      const { writeFileSync } = await import('node:fs');
      writeFileSync(htmlPad, html);
      const { bevindingen } = await naarPdf(resolve(htmlPad), resolve(pdfPad), { verwachteBladen: bladen });
      if (bevindingen.length) log?.('pdf-keuring meldde bevindingen', { bevindingen, correlatie });
      if (existsSync(pdfPad)) pdf = readFileSync(pdfPad);
    } finally {
      try { rmSync(werkmap, { recursive: true, force: true }); } catch { /* laat staan */ }
    }
  }

  const meta = opslag.bewaarResultaat(rapport_id, {
    rapport, html, pdf,
    momentopname: { feiten, aanvraag, gemeten, generatiedatum: rapport.generatiedatum },
    duurMs: Date.now() - begonnenOp,
  });

  /* WAT DE BRONNEN DEDEN, vastgelegd uit de feiten die wij toch al hebben.
     Dit mag nooit de rapportage laten mislukken: het is bedrijfsinformatie
     voor het beheerscherm en geen onderdeel van het document. */
  integratiestaat.noteer(feiten, { dataversie: rapport.dataversie, rapport, log });

  /* DE POORTEN BLOKKEREN DE UITGIFTE. Een rapportage die een taal- of
     licentiebevinding draagt, gaat niet naar een klant. Dat is dezelfde regel
     die de opdrachtregel hanteert; hij hoort ook hier te gelden, want dit is
     het pad waarlangs een echte klant hem krijgt. */
  if (!taal.ok || !lic.ok) {
    opslag.werkBij(rapport_id, {
      status: opslag.STATUS.MISLUKT,
      waarom: 'de rapportage kwam niet door de kwaliteitspoorten',
      poortbevindingen: [...taal.bevindingen, ...lic.bevindingen],
    });
    log?.('rapportage geweigerd door een poort', {
      correlatie, taal: taal.bevindingen.length, licentie: lic.bevindingen.length,
    });
    return { geweigerd: true, taal, lic };
  }

  const verwijzing = maakVerwijzing(rapport_id);
  const link = verwijzing.pad || null;

  const lead = naarLead({ rapport_id, aanvraag, contact, rapport, correlatie });
  const crmUitkomst = await crm.registreer(lead);

  const mailUitkomst = await mail.stuurRapportage({
    aan: contact.email, naam: contact.naam, titel: rapport.titel,
    rapport_id, link, vervalt: meta.vervalt, status: rapport.status,
  });

  opslag.werkBij(rapport_id, {
    geleverd: mailUitkomst.ok ? new Date().toISOString() : null,
    crm: { ok: crmUitkomst.ok, id: crmUitkomst.id || null, adapter: crmUitkomst.adapter },
    mail: { ok: mailUitkomst.ok, adapter: mailUitkomst.adapter },
  });

  return { rapport_id, status: meta.status, mail: mailUitkomst, crm: crmUitkomst };
}

/* ============================================================================
   DE PSEUDONIEME AANVRAGERSSLEUTEL, OP DE PLEK WAAR DE RAPPORTAGE ONTSTAAT
   ----------------------------------------------------------------------------
   GEMETEN GAT. `aanvragerSleutel()` bestond en werd nergens geschreven: de
   bewaarbeleidslaag meldde van zichzelf "GEMETEN VANDAAG: nul, altijd", en
   `vindVoorSleutel()` gaf daarom altijd `vindbaar: false`. Een
   verwijderingsverzoek op E-MAILADRES — de vorm waarin zo'n verzoek binnenkomt
   — was niet uit te voeren; het moest op rapport_id, en dat nummer heeft een
   aanvrager zelden bij de hand.

   DIT IS DE ENIGE PLEK WAAR HET ADRES NOG IN HANDEN IS. `opslag.maakAan()`
   roept `schoonAanvraag()` aan, en die laat naam, e-mailadres en telefoonnummer
   vallen. Daarna is er niets meer om een sleutel uit te rekenen. De sleutel
   hoort dus hier, direct na het aanmaken, en nergens anders.

   HET ADRES ZELF GAAT NIET MEE. De sleutel is een HMAC-SHA256 met een peper
   uit de omgeving; zonder die peper is hij niet na te rekenen uit een
   adressenlijst. De functie komt uit `bewaarbeleid.mjs` en wordt hier NIET
   nagebouwd: een tweede implementatie naast een bestaande wordt de zwakste.

   ZONDER PEPER GEBEURT ER NIETS, en dat is de bedoeling van die laag: er is met
   opzet geen terugval op een vaste waarde, want dan zou niemand merken dat de
   peper ontbreekt. De reden gaat naar het logboek en komt in de uitkomst te
   staan; de rapportage loopt gewoon door.

   TWEE VELDNAMEN, UIT ÉÉN BEREKENING. `scripts/qa/privacy/bewaarbeleid.mjs`
   leest `aanvrager_sleutel` (de canonieke naam) en
   `api/rapport/opslag.js::verwijderVoorSleutel()` zoekt op `meta.sleutel`.
   Zolang die twee lagen het niet eens zijn, zou één naam betekenen dat ofwel
   het OPZOEKEN ofwel het VERWIJDEREN niet werkt. Beide velden worden daarom
   hier gezet, uit dezelfde ene berekening — zo kunnen zij niet uiteenlopen.
   Het samenvoegen tot één naam hoort bij de eigenaar van `opslag.js`.
   ========================================================================== */
export function noteerAanvragerSleutel(rapport_id, email, { log, omgeving = process.env } = {}) {
  const uit = aanvragerSleutel(email, { omgeving });
  if (!uit.ok) {
    /* DE REDEN, NOOIT HET ADRES. Een logregel met het e-mailadres erin zou de
       pseudonimisering op dezelfde regel weer ongedaan maken. */
    log?.('geen pseudonieme aanvragerssleutel vastgelegd', { rapport_id, waarom: uit.waarom });
    return uit;
  }
  const meta = opslag.werkBij(rapport_id, {
    aanvrager_sleutel: uit.sleutel,
    sleutel: uit.sleutel,
  });
  if (!meta) return { ok: false, waarom: `rapportage ${rapport_id} bestaat niet (meer)` };
  return { ok: true };
}

function platteTekst(html) {
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ');
}

/* ------------------------------------------------------------------- router */
export function maakRapportRoutes({ mail, crm, log } = {}) {
  const mailadapter = mail || maakMailadapter();
  const crmadapter = crm || maakCrmAdapter();
  const logger = log || (() => {});

  /* ==========================================================================
     QUEUEHERSTEL (§60, post 8) — EERST HERSTELLEN, DAN DE RIJ OPENEN
     --------------------------------------------------------------------------
     De orde is hier het hele mechanisme. `herstelOnderbroken()` leest de
     toestand van de VORIGE draai; zou hij ná de eerste `bied()` lopen, dan zou
     hij een rapportage van DEZE draai als onderbroken aanmerken en haar
     middenin het werk op MISLUKT zetten.

     DE UITKOMST GAAT NAAR HET LOGBOEK EN KOMT IN DE KETEN TE STAAN. Een
     herstart die stil drie rapportages doodverklaart, is net zo onbruikbaar als
     een herstart die ze stil laat hangen. `gemeten: null` betekent dat er geen
     toestand stond — dat is geen lege rij maar NIET GEMETEN.
     ======================================================================== */
  const wachtrijherstel = herstelOnderbroken({ log: logger });

  const wachtrij = new Wachtrij(
    (taak) => maakEnBewaar(taak, { mail: mailadapter, crm: crmadapter, log: logger }),
    undefined,
    { volhard: (toestand) => bewaarStaat(staatUitToestand(toestand)) },
  );
  wachtrij.on('volharden mislukt', ({ fout }) => {
    logger('de wachtrijtoestand kon niet worden bewaard', { fout: String(fout?.message || fout) });
  });
  wachtrij.on('mislukt', ({ taak, fout }) => {
    opslag.markeerMislukt(taak.rapport_id, fout?.message);
    logger('rapportage mislukt', { rapport_id: taak.rapport_id, fout: String(fout?.message) });
  });

  const perIp = maakTeller();
  const perEmail = maakTeller();
  /* De tempogrens van de adreszoekroute, apart van die van de aanvraag: zij
     heeft een eigen venster nodig omdat één adreszoektocht meer verzoeken kost
     dan één rapportageaanvraag. Zie MAX_ADRES_PER_IP in aanvraag.js. */
  const perAdresIp = maakTeller();
  /* De tempogrens van de publieke vervolgflow, PER RAPPORTAGE. Niet per IP: de
     aanvrager komt vaak achter hetzelfde kantoor-NAT vandaan als zijn collega,
     en een grens per IP zou dan de tweede lead raken. */
  const perVervolg = maakTeller();
  const idempotent = new Map(); // sleutel -> {rapport_id, tijd}
  /* De tempogrens op UPLOADPOGINGEN, per rapportage. Hij staat hier en niet
     bij de uploadroutes, omdat de opruiming hieronder hem moet kennen: een
     teller die nooit wordt geschoond, groeit mee met het aantal rapportages. */
  const perUpload = maakTeller();
  const schoonmaak = setInterval(() => {
    perIp.schoon(); perEmail.schoon(); perVervolg.schoon(); perAdresIp.schoon();
    perUpload.schoon();
    const grens = Date.now() - VENSTER_MS;
    for (const [k, v] of idempotent) if (v.tijd < grens) idempotent.delete(k);
    /* ======================================================================
       DE OPRUIMING IS BEGRENSD, want zij draait SYNCHROON in het proces dat
       hieronder de publieke routes bedient. Gemeten op 5.000 mappen blokkeerde
       één ongegrensde ronde de gebeurtenislus 1.306 ms koud en 200 tot 242 ms
       warm; elk verzoek dat in dat gat aankwam, wachtte. `ruimVerlopenOp()`
       bekijkt nu ten hoogste `RUIM_MAX_PER_RONDE` mappen per ronde en gaat de
       volgende ronde verder waar deze stopte.

       NIET KLAAR IS GEEN FOUT EN HOORT WEL IN HET LOGBOEK: een bewaarbeleid dat
       structureel niet rondkomt, is iets wat een beheerder moet kunnen zien. */
    const geruimd = opslag.ruimVerlopenOp();
    if (!geruimd.klaar) {
      logger('de opruimronde was begrensd en nog niet klaar', {
        bekeken: geruimd.bekeken, verwijderd: geruimd.verwijderd,
        resterend: geruimd.resterend, totaal: geruimd.totaal,
      });
    }
  }, 60_000);
  schoonmaak.unref?.();

  /* ==========================================================================
     DE OPVOLGRONDE — DE AANJAGER DIE G-d9b84a50 MISTE
     --------------------------------------------------------------------------
     GEMETEN (nagemeten 5 december 2026): `werkAf()` en `maakOpvolgwachtrij()`
     hadden buiten api/rapport/opvolging.js en de eigen toets NUL aanroepers.
     Gevolg: de negen opvolgacties van §12 gingen alleen af wanneer een
     beheerder ze per dossier met de hand aanzette, en actie 5 —
     HERINNERING_GEGEVENS, met een wachttijd van VIJF DAGEN — kon nooit afgaan,
     want niets kwam vijf dagen later terug om te kijken.

     DEZE REGISTRATIE STAAT HIER EN NIET IN HET SCHEDULERREGISTER, en dat is een
     gemeten keuze. `scripts/sync/scheduler/taken.mjs` is een register van
     DATABRONNEN: elke ingang heeft `bron`, `dataset`, `entiteiten`, `ophalen`
     en `valideren`. Een opvolgronde haalt geen bron op en heeft geen dataset;
     haar daar inpassen zou een taak opleveren waarvan de validatie niets kan
     zeggen. De precedent staat hierboven: `ruimVerlopenOp()` is ook een
     interval in dit proces en ook geen databron.

     EEN EIGEN INTERVAL EN NIET DE SCHOONMAAK HIERBOVEN. Die loopt elke minuut
     en doet synchroon werk; een opvolgronde doet NETWERKWERK bij een live
     adapter. Ze samenvoegen zou de opruiming laten wachten op een maildienst.

     VIJFTIEN MINUTEN, en de reden dat het een getal met een variabele is: de
     kortste wachttijd in de tabel is vijf dagen, dus is er geen enkele reden om
     vaker te kijken dan het beheerscherm verversbaar is. `0` zet de ronde UIT —
     dat is de stand voor een proces dat alleen rapportages moet bedienen.

     EN ZIJ OVERLAPT ZICHZELF NIET. `bezig` is de grendel: een ronde die langer
     duurt dan het interval, zou anders tegen zichzelf aan gaan lopen en
     dezelfde dossiers twee keer plannen. De idempotentiegrendel in het
     grootboek zou dat opvangen, maar pas NA de adapteraanroep.
     ======================================================================== */
  const opvolgIntervalMs = grensUitOmgeving('OPVOLGING_RONDE_MS', 15 * 60_000, { max: 24 * 3600 * 1000 });
  let opvolgbezig = false;
  const opvolgklok = process.env.OPVOLGING_RONDE_MS === '0' ? null : setInterval(() => {
    if (opvolgbezig) {
      logger('de opvolgronde is overgeslagen; de vorige liep nog', {});
      return;
    }
    opvolgbezig = true;
    opvolgronde({ adapters: { mail: mailadapter, crm: crmadapter }, door: 'de opvolgronde van de API' })
      .then((u) => {
        /* ALLEEN LOGGEN ALS ER IETS IS GEBEURD. Een regel per kwartier over nul
           dossiers maakt het logboek onleesbaar en verbergt de regel die telt. */
        if (u.ok && (u.dossiers.geraakt > 0 || (u.herkansingen?.herkanst ?? 0) > 0)) {
          logger('opvolgronde gelopen', {
            geraakt: u.dossiers.geraakt,
            afgegaan: u.acties.afgegaan,
            geweigerd: u.acties.geweigerd,
            resterend: u.dossiers.resterend,
            herkanst: u.herkansingen?.herkanst ?? null,
            mailmodus: u.adapterstand.mail.modus,
          });
        }
        if (!u.ok) logger('de opvolgronde is niet gelopen', { waarom: u.waarom });
      })
      .catch((e) => logger('de opvolgronde is gevallen', { fout: String(e?.message || e) }))
      .finally(() => { opvolgbezig = false; });
  }, opvolgIntervalMs);
  opvolgklok?.unref?.();

  const r = express.Router();

  /* --------------------------------------------------- POST /adres */
  r.post('/adres', async (req, res) => {
    const b = req.body || {};
    /* DE TEMPOGRENS STAAT VÓÓR ALLES — bevinding 28, tweede helft. Deze route
       bevraagt de Basisregistratie, dus hoort de grens te vallen voordat er
       iets wordt opgezocht en niet erna. Hetzelfde antwoord als de
       aanvraagroute geeft: 429 met een Retry-After, zodat een client weet dat
       hij het later mag proberen in plaats van te denken dat het adres niet
       bestaat. */
    const ip = req.ip || 'onbekend';
    if (!perAdresIp.raak(ip, MAX_ADRES_PER_IP)) {
      res.setHeader('Retry-After', String(Math.ceil(VENSTER_MS / 1000)));
      return res.status(429).json({ ok: false, fout: 'te_veel_adresverzoeken' });
    }
    try {
      if (b.bevestig) {
        const uit = await bevestig(b.bevestig);
        return res.json({ ok: uit.uitkomst === UITKOMST.EXACT, ...uit });
      }
      const uit = await zoek(b);
      return res.json({ ok: uit.uitkomst !== UITKOMST.GEEN, ...uit });
    } catch (e) {
      if (e.code === 'BRON_ONBEREIKBAAR') {
        /* Een bronstoring is GEEN uitspraak over het adres van de bezoeker. */
        return res.status(503).json({
          ok: false, uitkomst: null,
          fout: 'bron_onbereikbaar',
          waarom: 'de Basisregistratie is op dit moment niet bereikbaar. Dit zegt niets over uw adres.',
        });
      }
      logger('adresroute faalde', { fout: String(e?.message) });
      return res.status(500).json({ ok: false, fout: 'onverwachte_fout' });
    }
  });

  /* ---------------------------------------------- GET /kwalificatie
     WELKE OPTIONELE VRAGEN BIJ DEZE AANVRAAG HOREN.
     De vragen staan in `kwalificatie.mjs` en nergens anders. Zou de
     aanvraagpagina ze zelf dragen, dan lopen twee lijsten uiteen zodra er een
     vraag bijkomt — en dan stelt het formulier een vraag waarvan de
     signaallaag niets weet.

     Deze route LEEST alleen en raakt geen opslag; hij heeft daarom geen
     tempogrens nodig. Hij geeft ook geen enkel gegeven over een pand terug. */
  r.get('/kwalificatie', (req, res) => {
    const vragen = vragenVoor({
      vastgoedtype: typeof req.query.type === 'string' ? req.query.type : null,
      rol: typeof req.query.rol === 'string' ? req.query.rol : null,
      intentie: typeof req.query.intentie === 'string' ? req.query.intentie : null,
    });
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.json({ ok: true, vragen, optioneel: true });
  });

  /* ------------------------------------------------- POST /rapport */
  r.post('/rapport', async (req, res) => {
    const correlatie = nieuweCorrelatie();
    /* ========================================================================
       DE PRODUCTIEGRENDEL STAAT VÓÓR ALLES, EN DAT IS DE HELE BEDOELING
       ------------------------------------------------------------------------
       §23: geen stille terugval naar een testconfiguratie. Deze route gaf tot
       nu toe HTTP 202 met een rapport_id terwijl `CRM_MODUS` ontbrak — dus
       zonder dat er ook maar één lead werd vastgelegd, en zonder dat iemand
       dat als fout zag. Een aanvraag die niet kan worden verwerkt, wordt niet
       bevestigd.

       HIJ STAAT BOVEN `valideer()` EN BOVEN `opslag.maakAan()`. Een gesloten
       route moet gesloten ANTWOORDEN, wat er ook in de body staat, en zij mag
       niets achterlaten: `maakAan()` schrijft een meta.json met straat,
       huisnummer en plaats, en bij een woonadres is dat een persoonsgegeven.
       Dezelfde les als bij de volle wachtrij hieronder — een weigering laat
       niets achter.

       DE REDEN IS TWEEDELIG. De bezoeker krijgt een tekst zonder één
       variabelenaam; het logboek krijgt de namen en de soorten, nooit een
       waarde. Zie de kop van productiegrendel.js. */
    const grendel = keurAanvraagroute();
    if (!grendel.open) {
      logger('aanvraagroute GESLOTEN; de aanvraag is niet aangenomen', {
        correlatie,
        grond: grendel.grond,
        gebreken: grendel.gebreken.map((g) => ({ variabele: g.variabele, soort: g.soort })),
        besluiten: grendel.besluiten.map((b) => b.vlag),
        reden: grendel.interne_reden,
      });
      /* 503 EN NIET 500: er is niets stuk, de dienst is niet ingericht. Met een
         Retry-After, dezelfde vorm als de drukteweigering hieronder, zodat een
         client weet dat dit een tijdelijke stand is en geen afgewezen aanvraag. */
      res.setHeader('Retry-After', '3600');
      return res.status(503).json({
        ok: false,
        fout: 'aanvraagroute_gesloten',
        waarom: grendel.publieke_reden,
      });
    }
    const v = valideer(req.body || {});
    if (!v.ok) {
      if (v.stil) return res.json({ ok: true, rapport_id: null, status: 'IN_BEHANDELING' });
      return res.status(v.status).json({ ok: false, fout: v.fout, veld: v.veld, ...(v.bekend ? { bekend: v.bekend } : {}) });
    }

    const ip = req.ip || 'onbekend';
    if (!perIp.raak(ip, MAX_PER_IP) || !perEmail.raak(v.contact.email.toLowerCase(), MAX_PER_EMAIL)) {
      res.setHeader('Retry-After', '600');
      return res.status(429).json({ ok: false, fout: 'te_veel_aanvragen' });
    }

    const sleutel = idempotentiesleutel(v.aanvraag, v.contact, req.get('Idempotency-Key'));
    const eerder = idempotent.get(sleutel);
    if (eerder) {
      const meta = opslag.lees(eerder.rapport_id);
      return res.json({ ok: true, herhaling: true, ...opslag.publiekeStatus(meta) });
    }

    const rapport_id = opslag.nieuwId();
    opslag.maakAan(rapport_id, v.aanvraag);
    /* DE PSEUDONIEME SLEUTEL, HIER EN NERGENS ANDERS. `maakAan()` heeft het
       e-mailadres zojuist weggegooid (`schoonAanvraag()`); dit is het laatste
       moment waarop een verwijderingsverzoek op e-mailadres nog uitvoerbaar te
       maken is. Zonder peper gebeurt er niets en loopt de aanvraag gewoon
       door — zie `noteerAanvragerSleutel()`. */
    noteerAanvragerSleutel(rapport_id, v.contact.email, { log: logger });
    idempotent.set(sleutel, { rapport_id, tijd: Date.now() });

    const aangeboden = wachtrij.bied({ rapport_id, aanvraag: v.aanvraag, contact: v.contact, correlatie });
    if (!aangeboden.ok) {
      /* ======================================================================
         EEN WEIGERING LAAT NIETS ACHTER. Hier stond `markeerMislukt()`, en dat
         was op twee manieren onwaar.

         ER IS NIETS MISLUKT. De server heeft de aanvraag AFGEWEZEN omdat de rij
         vol was; dat is een grens die werkt. `MISLUKT` is de status van werk
         dat is geprobeerd en stukliep.

         EN HET LIET EEN PERSOONSGEGEVEN STAAN. `opslag.maakAan()` hierboven
         heeft al een map met een meta.json weggeschreven met de straat, het
         huisnummer en de plaats van de aanvraag erin. Bij een woonadres is dat
         een persoonsgegeven. De aanvrager kreeg daarbij `rapport_id: null`
         terug, dus hij kon die map niet opvragen en niet laten verwijderen.

         GEMETEN, 3 december 2026, zes aanvragen tegen een rij van één:
           HTTP 202 × 2, HTTP 503 × 4
           mappen op schijf: {"IN_BEHANDELING":2,"MISLUKT":4}
           wachtrij: mislukt 0, afgewezen 4
         Vier mappen met een adres, naast een wachtrij die zelf `mislukt: 0`
         meldde. De opslag en de teller spraken elkaar tegen.

         DE OPSLAG WORDT DUS OPGERUIMD en de idempotentiesleutel vrijgegeven,
         zodat een volgende poging een nieuwe aanvraag is en geen herhaling van
         iets wat nooit heeft bestaan. */
      opslag.verwijder(rapport_id);
      idempotent.delete(sleutel);
      logger('aanvraag afgewezen; de opslag is opgeruimd', { correlatie, reden: aangeboden.reden });
      res.setHeader('Retry-After', String(aangeboden.retryNa));
      return res.status(503).json({ ok: false, fout: 'druk', waarom: 'het is nu te druk; probeert u het over enkele minuten opnieuw' });
    }

    logger('rapportage aangevraagd', { rapport_id, correlatie, type: v.aanvraag.vastgoedtype });
    return res.status(202).json({
      ok: true, rapport_id, status: opslag.STATUS.IN_BEHANDELING,
      volgen: `/api/public/site/rapport/${rapport_id}`,
    });
  });

  /* -------------------------------------------- GET /rapport/:id */
  r.get('/rapport/:id', (req, res) => {
    const { id } = req.params;
    if (!opslag.geldigId(id)) return res.status(404).json({ ok: false, fout: 'niet_gevonden' });
    const meta = opslag.lees(id);
    /* Een onbekend id en een verlopen id geven dezelfde vorm. Een verschil zou
       verraden welke id's bestaan. */
    if (!meta || opslag.isVerlopen(meta)) return res.status(404).json({ ok: false, fout: 'niet_gevonden' });

    const status = opslag.publiekeStatus(meta);
    if (meta.status === opslag.STATUS.GEREED && meta.heeftPdf) {
      const v = maakVerwijzing(id);
      if (v.pad) status.pdf = v.pad;
    }
    /* ======================================================================
       HET VERVOLGPAD, ZODAT DE VERVOLGFLOW TE VINDEN IS.
       ----------------------------------------------------------------------
       §9 vraagt een uitnodiging voor aanvullende gegevens. De ONDERTEKENDE
       vervolgroute staat hieronder in de uitgifteroutes; zonder hem hier te
       noemen is hij alleen uit de broncode te kennen, en dan is er weer een
       laag met nul aanroepers.

       DEZELFDE HANDTEKENING ALS DE PDF — zij is over het id en de vervaltijd
       gezet, niet over het pad. Eén geheim dus, en geen tweede mechanisme dat
       op het eerste kan achterlopen.

       NIET BIJ IN_BEHANDELING EN NIET BIJ MISLUKT: zolang er geen rapportage
       is, is er geen vraaglijst om op te antwoorden. */
    if (MAG_AANLEVEREN.has(meta.status)) {
      const v = maakVerwijzing(id);
      if (v.pad) {
        status.vervolg = vervolgpadUit(v.pad);
        /* HET DOCUMENTENPAD ERBIJ, om dezelfde reden als het vervolgpad: een
           ingang die alleen uit de broncode te kennen is, is een laag met nul
           aanroepers. §46 vraagt veilige documentuploads; zonder dit veld weet
           geen enkele client dat zij bestaan. */
        status.documenten = String(v.pad).replace('?', '/upload?');
      }
    }
    return res.json({ ok: true, ...status });
  });

  /* ---------------------------------------- GET /r/:id (de PDF) */
  /* ---------------------------------------------- de foutafhandeling
     GEMETEN LEK. Een POST met kapotte JSON kwam nooit bij een eigen route
     aan: `express.json()` gooit ervoor, en zonder eigen foutafhandelaar
     antwoordt express met zijn standaard HTML-pagina — inclusief een
     volledige stacktrace met ABSOLUTE PADEN:

       at parse (/Users/…/api/node_modules/body-parser/lib/types/json.js:96:19)

     Dat verraadt de mappenstructuur van de server, de gebruikte
     bibliotheken en hun versies, aan iedereen die een accolade weglaat.

     Deze afhandelaar staat NA de routes en vóór de uitgifte, zodat elke
     fout die uit deze router komt hier langs moet. Hij geeft JSON terug
     met een reden en zonder enig detail over de binnenkant. De volledige
     fout gaat naar het logboek, want daar hoort hij. */
  // eslint-disable-next-line no-unused-vars
  r.use((fout, req, res, _next) => {
    const correlatie = nieuweCorrelatie();
    logger('verzoek liep vast', {
      correlatie, fout: String(fout?.message || fout), soort: fout?.type || fout?.name || null,
    });
    /* `entity.too.large` en `entity.parse.failed` komen van body-parser;
       allebei zijn het fouten van de AANVRAGER en geen serverfout. */
    const status = fout?.status && fout.status >= 400 && fout.status < 500 ? fout.status : 400;
    const waarom = status === 413
      ? 'het verzoek is te groot'
      : 'het verzoek is niet te lezen; verwacht wordt JSON';
    if (res.headersSent) return;
    res.status(status).json({ ok: false, fout: 'onleesbaar_verzoek', waarom, correlatie });
  });

  const uitgifte = express.Router();
  uitgifte.get('/r/:id', (req, res) => {
    const { id } = req.params;
    const u = toetsVerwijzing({ rapportId: id, t: req.query.t, s: req.query.s });
    if (!u.ok) {
      const m = meldingBij(u.reden);
      return res.status(m.status).json({ ok: false, fout: u.reden, kop: m.kop, waarom: m.tekst });
    }
    const meta = opslag.lees(id);
    if (!meta || opslag.isVerlopen(meta)) {
      const m = meldingBij(REDEN.VERLOPEN);
      return res.status(m.status).json({ ok: false, fout: REDEN.VERLOPEN, kop: m.kop, waarom: m.tekst });
    }
    /* ======================================================================
       DE STATUS MOET OOK KLOPPEN, EN DAT WERD HIER NIET GEVRAAGD.
       ----------------------------------------------------------------------
       Deze route toetste de handtekening en de vervaltijd, en daarna of er een
       PDF op schijf stond. Niet of die PDF MOCHT worden uitgeleverd. Gevonden
       door een onafhankelijke review op 3 december 2026: een rapportage met
       status `MISLUKT` gaf `HTTP 200 application/pdf`.

       WAAROM DAT KAN GEBEUREN, en niet alleen in theorie:
         · de artefacten worden weggeschreven en de status wordt gezet VOOR de
           poorten draaien, dus er staat een PDF op schijf van een document dat
           een taalpoort daarna afkeurt;
         · een herkansing uit het beheerscherm OVERSCHRIJFT `rapport.pdf`, en de
           eerder gemailde verwijzing blijft geldig — zij hangt aan het id, niet
           aan de inhoud.

       Een afgekeurd document uitleveren is erger dan een foutmelding: de
       ontvanger ziet een Vibe-rapportage en weet niet dat zij is afgekeurd.

       ALLEEN `GEREED` GAAT NAAR BUITEN. `ONVOLDOENDE_DATA` is met opzet óók
       geen uitgifte: dat is een rapportage die zichzelf heeft geweigerd met
       een reden, en die reden hoort via het beheerscherm te gaan en niet als
       PDF naar een klant. `IN_BEHANDELING` is nog niet klaar. */
    if (meta.status !== opslag.STATUS.GEREED) {
      const m = meldingBij(REDEN.ONGELDIG);
      return res.status(m.status).json({
        ok: false,
        fout: 'niet_uitgeefbaar',
        kop: m.kop,
        /* GEEN interne reden naar buiten: de ontvanger van een verwijzing is
           niet de beheerder. Welke status het is, staat in het beheerscherm. */
        waarom: m.tekst,
      });
    }
    const pdf = opslag.leesPdf(id);
    if (!pdf) {
      const m = meldingBij(REDEN.ONGELDIG);
      return res.status(m.status).json({ ok: false, fout: 'geen_pdf', kop: m.kop, waarom: m.tekst });
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="vibe-energie-rapportage.pdf"`);
    /* Een ondertekende, verlopende verwijzing hoort niet in een cache van een
       tussenliggende partij. */
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(pdf);
  });

  /* ==========================================================================
     DE PUBLIEKE VERVOLGFLOW — DE LEAD LEVERT ZELF AAN (§8 niveau 2, §9)
     --------------------------------------------------------------------------
     GEMETEN GAT. De enige schrijfingang voor de zeventien gegevens van niveau 2
     was `POST /niveaus/:id/gegeven`, en die hangt onder `/api/intern/beheer`
     achter `sleutelgrendel()`. Dat is een BEHEERDERSingang: een lead kon niets
     aanleveren zonder dat een medewerker het voor hem intypte. §8 vraagt
     letterlijk een geïntegreerde vervolgflow waarin de lead de gegevens
     aanlevert, en §9 een uitnodiging daarvoor.

     DRIE DINGEN DIE DEZE WEG MET OPZET NIET KAN, en elk is hieronder getoetst:
       · een TOESTAND verzetten — dat is een besluit met een naam eraan;
       · een REVIEW of een BUSINESSCASE vastleggen — §10 houdt menselijke
         goedkeuring, en die hoort niet bij de aanvrager;
       · iets INTERNS lezen. `publiekeStand()` laat `toegewezen_aan`, de
         historie en de reviewnamen weg.
     De route roept daarom alleen `leverAan()` aan en zet zelf geen enkel veld.

     DE HANDTEKENING IS DEZELFDE ALS VAN DE PDF EN VAN `/r/:id/inzage`, en dat
     is een bewuste keuze met de grond die in `api/server.js` staat: een inlog
     per aanvrager vraagt een NIEUW persoonsgegeven, en een ingang op
     e-mailadres laat iedereen het dossier van een ander openen.

     DAT DEZE LINK NU OOK MAG SCHRIJVEN, IS EEN VERRUIMING en zij staat hier
     hardop. Wie de verwijzing heeft — de aanvrager, of iemand aan wie hij zijn
     mail heeft doorgestuurd — kan gegevens AANLEVEREN. Dat weegt lichter dan
     wat dezelfde link al kon: de PDF openen en via `/inzage` alle bewaarde
     adresgegevens lezen. En aanleveren is onomkeerbaar-vrij: `leverAan()`
     overschrijft nooit, maar zet een nieuwe VERSIE naast de vorige, zodat
     navraagbaar blijft welke opgave onder welk antwoord lag.
     ======================================================================== */

  /** Welke rapportagestatussen gegevens mogen ontvangen. */
  const MAG_AANLEVEREN = new Set([opslag.STATUS.GEREED, opslag.STATUS.ONVOLDOENDE_DATA]);

  /** `/r/<id>?t=&s=` → `/r/<id>/gegeven?t=&s=`. */
  function vervolgpadUit(pad) {
    return String(pad).replace('?', '/gegeven?');
  }

  /* Eén plek die de verwijzing toetst, de rapportage ophaalt en het dossier
     erbij zoekt. Twee routes doen hetzelfde voorwerk; dat twee keer uitschrijven
     is twee keer de kans dat er één een controle mist. */
  function vervolgcontext(req, res) {
    const { id } = req.params;
    const u = toetsVerwijzing({ rapportId: id, t: req.query.t, s: req.query.s });
    if (!u.ok) {
      const m = meldingBij(u.reden);
      res.status(m.status).json({ ok: false, fout: u.reden, kop: m.kop, waarom: m.tekst });
      return null;
    }
    const meta = opslag.geldigId(id) ? opslag.lees(id) : null;
    if (!meta || opslag.isVerlopen(meta)) {
      /* Dezelfde vorm voor onbekend en verlopen: een verschil verraadt welke
         id's bestaan. */
      const m = meldingBij(REDEN.VERLOPEN);
      res.status(m.status).json({ ok: false, fout: REDEN.VERLOPEN, kop: m.kop, waarom: m.tekst });
      return null;
    }
    const dossier = meta.dossier || nieuwDossier({ rapport_id: id });
    return { id, meta, dossier };
  }

  /* Het rapport en de kwalificatie zoals de niveaulaag ze wil lezen. Dezelfde
     twee projecties als in `intern-niveaus.js`: zonder het volledige rapport
     rekent `stand()` het dak niet mee en vraagt de lijst gegevens die de
     rapportage al heeft. */
  function rapportVoorStand(meta) {
    const vol = opslag.leesRapport(meta.rapport_id);
    if (vol) return vol;
    return { rapport_id: meta.rapport_id, aanvraag: meta.aanvraag || null, modules: meta.modules || [] };
  }

  /* ------------------------------------- GET /r/:id/gegeven — de vraaglijst */
  uitgifte.get('/r/:id/gegeven', (req, res) => {
    const c = vervolgcontext(req, res);
    if (!c) return undefined;
    const stand = publiekeStand(c.dossier, {
      rapport: rapportVoorStand(c.meta),
      kwalificatie: c.meta.aanvraag?.kwalificatie ?? null,
    });
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    return res.json({
      ok: true,
      rapport_id: c.id,
      kan_aanleveren: MAG_AANLEVEREN.has(c.meta.status),
      /* WAT ER MET EEN AANGELEVERD GEGEVEN GEBEURT, in het antwoord en niet
         alleen in een toelichting: wie een formulier bouwt op deze route, hoort
         te weten dat er niets wordt overschreven. */
      hoe:
        'Stuur per gegeven een POST naar dit pad met {"sleutel", "waarde"}. Een tweede opgave van '
        + 'hetzelfde gegeven overschrijft de eerste niet maar komt als nieuwe versie ernaast.',
      ...stand,
    });
  });

  /* ------------------------------ POST /r/:id/gegeven — één gegeven aanleveren */
  uitgifte.post('/r/:id/gegeven', (req, res) => {
    const c = vervolgcontext(req, res);
    if (!c) return undefined;

    if (!MAG_AANLEVEREN.has(c.meta.status)) {
      /* 409 en niet 422: het verzoek is goed gevormd, de rapportage is er nog
         niet aan toe. */
      return res.status(409).json({
        ok: false,
        fout: 'nog_niet_aanleverbaar',
        waarom: 'deze rapportage is nog niet gereed; zodra zij klaar is, staat de vraaglijst klaar',
      });
    }

    /* DE TEMPOGRENS PER RAPPORTAGE. Zie `MAX_VERVOLG_PER_RAPPORT`: zonder
       grens is een ondertekende link een ongegrensde schrijfingang. */
    if (!perVervolg.raak(c.id, MAX_VERVOLG_PER_RAPPORT)) {
      res.setHeader('Retry-After', '600');
      return res.status(429).json({
        ok: false, fout: 'te_veel_opgaven',
        waarom: `er zijn binnen dit venster al ${MAX_VERVOLG_PER_RAPPORT} gegevens voor deze `
          + 'rapportage aangeleverd; probeert u het over enkele minuten opnieuw',
      });
    }

    const { sleutel, waarde } = req.body || {};
    if (!sleutel || !GEGEVENSSLEUTELS.has(sleutel)) {
      const wegwijzer = vereistenaamAlsSleutel(sleutel);
      return res.status(422).json({
        ok: false,
        fout: 'onbekend_gegeven',
        waarom: wegwijzer
          ? wegwijzer.waarom
          : `'${String(sleutel).slice(0, 40)}' is geen gegeven dat wij vragen`,
        ...(wegwijzer
          ? {
            vereiste: wegwijzer.vereiste,
            lever_in_plaats_daarvan: wegwijzer.lever_in_plaats_daarvan,
          }
          : {}),
        bekend: [...GEGEVENSSLEUTELS],
      });
    }

    /* `door` KOMT NIET UIT HET VERZOEK. Wie via deze weg aanlevert, IS de
       aanvrager; een meegestuurde naam zou het grootboek vervuilen met een
       naam die niemand heeft gecontroleerd. */
    const uit = leverAan(c.dossier, sleutel, waarde, { door: 'de aanvrager' });
    if (!uit.ok) {
      return res.status(422).json({ ok: false, fout: 'afgekeurd', waarom: uit.waarom, sleutel });
    }

    /* UITSLUITEND HET DOSSIER DAT `leverAan()` HEEFT GEBOUWD gaat naar de
       opslag. Een `...req.body` erbij zou van deze route een weg maken om
       `gesprek`, `businesscase` of `toegewezen_aan` te zetten. */
    opslag.werkBij(c.id, { dossier: uit.dossier });
    logger('een aanvrager heeft een gegeven aangeleverd', { rapport_id: c.id, sleutel });

    const stand = publiekeStand(uit.dossier, {
      rapport: rapportVoorStand(c.meta),
      kwalificatie: c.meta.aanvraag?.kwalificatie ?? null,
    });
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({
      ok: true, rapport_id: c.id, sleutel, versie: uit.dossier.versies[sleutel].length, ...stand,
    });
  });

  /* ==========================================================================
     §46 · VEILIGE DOCUMENTUPLOADS — DE ENE PLEK
     --------------------------------------------------------------------------
     GEMETEN GAT, 5 december 2026. Van de elf voorzieningen van §46 was dit de
     laatste die niet bestond, en zij bestond niet als FUNCTIONALITEIT:

       · geen multipart-ontleder, geen `multer`, geen `req.files`;
       · `dossier.uploads` werd op `[]` gezet en door niets gevuld — nul
         schrijvers over api/ en scripts/;
       · `scripts/rapport/niveaus.mjs` keurde een upload uitsluitend op de
         METADATA die de aanroeper meldde, en schreef in zijn eigen
         toelichting dat het inlezen van een aangeleverd bestand "op één plek
         [hoort] te staan — in de route, met een omvanggrens en een
         tijdslimiet". Die plek bestond niet.

     GEEN MULTIPART, EN DAT IS EEN KEUZE MET EEN GROND. Het document komt als
     RUW LICHAAM binnen met zijn inhoudssoort in de kopregel, en de naam van
     het bestand in `X-Bestandsnaam`. Een multipart-ontleder is een tweede
     tekstontleder op een aanvalsoppervlak, met grenzen (aantal velden, naam-
     lengte, geneste grenzen) die apart moeten worden gezet en apart kunnen
     ontbreken. `fetch(pad, {method:'POST', body: bestand})` stuurt precies dit
     en elke browser kan het. Minder laag is hier minder risico.

     DE GRENS STAAT OP TWEE PLEKKEN, en met opzet:
       · `express.raw({limit})` weigert het lichaam vóór het in het geheugen
         staat — dat is de grens die telt;
       · `keurUpload()` meet dezelfde grens nog eens op de bytes. Zonder die
         tweede meting zou een aanroeper die deze ontleder omzeilt (een toets,
         een ander harnas) ongegrensd zijn.

     WAT DEZE WEG NIET KAN, in dezelfde geest als `POST /r/:id/gegeven`: geen
     toestand verzetten, geen review of businesscase vastleggen, en niets
     interns lezen. Een upload wordt niet uitgepakt, niet omgezet en niet
     uitgevoerd.
     ======================================================================== */

  /* De ontleder. `type: () => true` want de soortkeuring is van
     `keurUpload()`: zou de ontleder op soort filteren, dan kreeg een
     verkeerde soort een LEEG lichaam en daarmee de melding "geen document"
     in plaats van "deze soort mag niet". Dat is een foutmelding die de
     aanvrager de verkeerde kant op stuurt. */
  const uploadOntleder = express.raw({ type: () => true, limit: MAX_UPLOAD_BYTES });

  /* DE WEIGERING VAN DE ONTLEDER KRIJGT HET ANTWOORD VAN DEZE ROUTE.
     Een vier-argumentsfunctie in de keten van één route is in express de
     foutafhandelaar van JUIST die route — dezelfde vorm als
     `portefeuilleOntleedfout` in intern-niveaus.js. Elke andere fout gaat
     ongemoeid door naar de foutmuur. */
  // eslint-disable-next-line no-unused-vars
  function uploadOntleedfout(fout, _req, res, next) {
    if (fout?.type === 'entity.too.large') {
      return res.status(413).json({
        ok: false,
        fout: 'document_te_groot',
        waarom: `het document is groter dan ${MAX_UPLOAD_BYTES} bytes`,
        max_bytes: MAX_UPLOAD_BYTES,
      });
    }
    return next(fout);
  }

  /** De dossierregels van de uploads, zoals de aanvrager ze mag zien. */
  function uploadlijst(dossier) {
    return (dossier?.uploads || []).map((u) => ({
      nummer: u.nummer,
      soort: u.soort,
      bytes: u.bytes,
      naam: u.naam ?? null,
      regels: u.regels ?? null,
      ontvangen: u.ontvangen,
      ophalen: `/r/${dossier.rapport_id}/upload/${u.nummer}`,
    }));
  }

  /* ------------------------------------- GET /r/:id/upload — wat is ontvangen */
  uitgifte.get('/r/:id/upload', (req, res) => {
    const c = vervolgcontext(req, res);
    if (!c) return undefined;
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    return res.json({
      ok: true,
      rapport_id: c.id,
      kan_aanleveren: MAG_AANLEVEREN.has(c.meta.status),
      uploads: uploadlijst({ ...c.dossier, rapport_id: c.id }),
      grenzen: {
        max_bytes: MAX_UPLOAD_BYTES,
        max_aantal: MAX_UPLOADS_PER_RAPPORT,
        toegestane_soorten: Object.fromEntries(
          SOORTNAMEN.map((s) => [s, SOORTEN[s].waarvoor]),
        ),
      },
      hoe:
        'Stuur het bestand als RUW lichaam met een POST naar dit pad, met de inhoudssoort in '
        + 'Content-Type en eventueel de bestandsnaam in X-Bestandsnaam. Geen multipart.',
    });
  });

  /* -------------------------- POST /r/:id/upload — één document aanleveren */
  uitgifte.post('/r/:id/upload', uploadOntleder, uploadOntleedfout, (req, res) => {
    const c = vervolgcontext(req, res);
    if (!c) return undefined;

    if (!MAG_AANLEVEREN.has(c.meta.status)) {
      return res.status(409).json({
        ok: false,
        fout: 'nog_niet_aanleverbaar',
        waarom: 'deze rapportage is nog niet gereed; zodra zij klaar is, kunt u documenten aanleveren',
      });
    }

    /* DE TEMPOGRENS GELDT OP POGINGEN EN NIET OP GESLAAGDE UPLOADS. Een grens
       die alleen geslaagde uploads telt, laat een ongegrensd aantal
       geweigerde pogingen toe — en elke poging kost het byteplafond aan
       geheugen. Drie pogingen per toegestaan document is ruim voor iemand die
       zich vergist en krap voor wie het automatiseert. */
    if (!perUpload.raak(c.id, MAX_UPLOADS_PER_RAPPORT * 3)) {
      res.setHeader('Retry-After', '600');
      return res.status(429).json({
        ok: false, fout: 'te_veel_uploadpogingen',
        waarom: 'er zijn binnen dit venster te veel documenten aangeboden voor deze rapportage; '
          + 'probeert u het over enkele minuten opnieuw',
      });
    }

    const al = (c.dossier.uploads || []).length;
    const keuring = keurUpload({
      inhoud: Buffer.isBuffer(req.body) ? req.body : null,
      soort: req.get('content-type'),
      naam: req.get('x-bestandsnaam'),
      alAanwezig: al,
    });
    if (!keuring.ok) {
      const { status, ...rest } = keuring;
      return res.status(status).json({ ok: false, ...rest });
    }

    const bewaard = opslag.bewaarUpload(c.id, {
      inhoud: req.body,
      extensie: keuring.extensie,
      soort: keuring.soort,
      naam: keuring.naam,
      regels: keuring.regels,
    });
    if (!bewaard.ok) {
      logger('een document kon niet worden bewaard', { rapport_id: c.id, waarom: bewaard.waarom });
      return res.status(500).json({
        ok: false, fout: 'niet_bewaard',
        waarom: 'het document kon niet worden bewaard. Dit ligt aan ons.',
      });
    }

    /* UITSLUITEND DE REGEL DIE DE KEURING HEEFT OPGELEVERD gaat het dossier
       in. Een `...req.body` of een veld uit een kopregel erbij zou van deze
       route een weg maken om `gesprek` of `toegewezen_aan` te zetten. */
    const regel = {
      nummer: bewaard.nummer,
      bestand: bewaard.bestand,
      soort: bewaard.soort,
      extensie: keuring.extensie,
      bytes: bewaard.bytes,
      naam: bewaard.naam,
      regels: bewaard.regels,
      ontvangen: bewaard.ontvangen,
      door: 'de aanvrager',
    };
    const dossier = { ...c.dossier, uploads: [...(c.dossier.uploads || []), regel] };
    opslag.werkBij(c.id, { dossier });
    /* DE NAAM VAN HET BESTAND GAAT NIET NAAR HET LOGBOEK. Een bestandsnaam van
       een aanvrager draagt vaak zijn eigen naam of adres. */
    logger('een aanvrager heeft een document aangeleverd', {
      rapport_id: c.id, nummer: regel.nummer, soort: regel.soort, bytes: regel.bytes,
    });

    res.setHeader('Cache-Control', 'private, no-store');
    return res.status(201).json({
      ok: true,
      rapport_id: c.id,
      upload: uploadlijst({ ...dossier, rapport_id: c.id }).at(-1),
      aantal: dossier.uploads.length,
      max_aantal: MAX_UPLOADS_PER_RAPPORT,
    });
  });

  /* ------------------- GET /r/:id/upload/:nummer — het eigen document terug */
  uitgifte.get('/r/:id/upload/:nummer', (req, res) => {
    const c = vervolgcontext(req, res);
    if (!c) return undefined;
    const nummer = Number(req.params.nummer);
    const regel = (c.dossier.uploads || []).find((u) => u.nummer === nummer);
    /* HETZELFDE ANTWOORD VOOR "BESTAAT NIET" EN "NIET VAN U". Wie de
       ondertekende verwijzing van deze rapportage heeft, kan uitsluitend de
       documenten van DEZE rapportage zien; een nummer dat hier niet staat, is
       niet gevonden — ook als het bij een andere rapportage wel bestaat. */
    if (!regel) return res.status(404).json({ ok: false, fout: 'niet_gevonden' });
    const bytes = opslag.leesUpload(c.id, nummer, regel.extensie);
    if (!bytes) return res.status(404).json({ ok: false, fout: 'niet_gevonden' });

    /* DE INHOUDSSOORT KOMT UIT DE KEURING EN NOOIT UIT HET VERZOEK, en het
       document gaat als BIJLAGE naar buiten met een naam van de server.
       `nosniff` erbij: zonder die kopregel mag een browser de soort zelf
       raden, en dan is een geweigerde soort alsnog uitvoerbaar. */
    res.setHeader('Content-Type', regel.soort);
    res.setHeader('Content-Disposition', `attachment; filename="${regel.bestand}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    return res.send(bytes);
  });

  /**
   * Een mislukte rapportage opnieuw aanbieden, vanuit het beheerscherm.
   *
   * ZONDER CONTACTGEGEVENS, en dat is geen tekortkoming maar de prijs van een
   * keuze die eerder is gemaakt: `opslag.schoonAanvraag()` haalt naam, adres
   * en e-mail er bij het aanmaken uit, zodat een opslagmap die uitlekt geen
   * klantenbestand is. Een herkansing kan dus geen mail sturen en geen lead
   * aanmaken — hij maakt de RAPPORTAGE opnieuw, en de beheerder ziet in het
   * antwoord dat hij de klant zelf moet benaderen.
   *
   * Dat hardop zeggen is belangrijker dan het oplossen. Een herkansing die
   * stil geen mail stuurt, laat een beheerder denken dat de klant bediend is.
   */
  async function verwerkOpnieuw(rapport_id) {
    const meta = opslag.lees(rapport_id);
    if (!meta) throw new Error('onbekende rapportage');
    /* ======================================================================
       `STATUS.BEZIG` BESTAAT NIET, en daarom schreef deze regel `undefined`.
       ----------------------------------------------------------------------
       `opslag.STATUS` kent vier waarden: IN_BEHANDELING, GEREED,
       ONVOLDOENDE_DATA en MISLUKT. `STATUS.BEZIG` is er geen van, dus
       `werkBij()` zette `status: undefined` — en een `undefined` in JSON
       betekent dat de sleutel VERDWIJNT. De rapportage had daarna geen status
       meer.

       Gemeten door de onafhankelijke dashboardreview op 3 december 2026, en
       het zet zich voort door de hele keten: `lijst()` geeft status
       `undefined`, `per_status` krijgt een bak met de naam "undefined",
       `publiekeStatus()` geeft de klant `undefined`, en het beheerscherm
       rendert een LEEG statusmerkje met opnieuw een Herkans-knop ernaast.

       Breekt de herkansing daarna af — en dat kan, want zij raakt externe
       bronnen — dan blijft die rij permanent zonder status staan. Niets ruimt
       hem op en niets meldt hem.

       IN_BEHANDELING is wat hier hoort: dat is precies wat een herkansing
       doet, en het is de status die `maakAan()` ook gebruikt. */
    opslag.werkBij(rapport_id, {
      status: opslag.STATUS.IN_BEHANDELING, waarom: null, poortbevindingen: [],
    });
    const uit = await maakEnBewaar(
      { rapport_id, aanvraag: meta.aanvraag || {}, contact: null, correlatie: `herkans-${rapport_id}` },
      { mail: mailadapter, crm: crmadapter, log: logger },
    );
    return {
      ...uit,
      mail: 'niet verstuurd: de contactgegevens zijn bij het aanmaken verwijderd',
      crm: 'geen lead aangemaakt, om dezelfde reden',
      actie_voor_beheerder: 'benader de aanvrager zelf; de rapportage staat klaar',
    };
  }

  return {
    routes: r, uitgifteRoutes: uitgifte, wachtrij, opslag,
    mail: mailadapter, crm: crmadapter, verwerkOpnieuw,
    /* WAT HET HERSTEL BIJ HET OPSTARTEN HEEFT GEVONDEN. Het staat in de keten
       en niet alleen in het logboek, zodat het beheerscherm en een toets
       dezelfde uitkomst kunnen lezen. */
    wachtrijherstel,
  };
}
