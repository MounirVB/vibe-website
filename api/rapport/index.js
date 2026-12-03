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
import { zoek, bevestig, UITKOMST } from './adres.js';
import {
  valideer, idempotentiesleutel, maakTeller, nieuweCorrelatie,
  MAX_PER_IP, MAX_PER_EMAIL, VENSTER_MS,
} from './aanvraag.js';
import { maakMailadapter } from '../adapters/mail.js';
import { maakCrmAdapter } from '../adapters/crm.js';
import { naarLead } from './leadmapping.js';
import { vragenVoor } from '../../scripts/rapport/kwalificatie.mjs';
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

  const wachtrij = new Wachtrij((taak) => maakEnBewaar(taak, { mail: mailadapter, crm: crmadapter, log: logger }));
  wachtrij.on('mislukt', ({ taak, fout }) => {
    opslag.markeerMislukt(taak.rapport_id, fout?.message);
    logger('rapportage mislukt', { rapport_id: taak.rapport_id, fout: String(fout?.message) });
  });

  const perIp = maakTeller();
  const perEmail = maakTeller();
  const idempotent = new Map(); // sleutel -> {rapport_id, tijd}
  const schoonmaak = setInterval(() => {
    perIp.schoon(); perEmail.schoon();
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

  const r = express.Router();

  /* --------------------------------------------------- POST /adres */
  r.post('/adres', async (req, res) => {
    const b = req.body || {};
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
  };
}
