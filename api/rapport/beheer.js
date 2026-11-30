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
import express from 'express';
import * as opslag from './opslag.js';
import {
  BRONREGISTER, bronsleutels, overzicht as bronoverzicht, aandacht,
} from '../../scripts/rapport/integratiebeheer.mjs';
import { laad as laadIntegratiestaat } from './integratiestaat.js';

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

export function maakBeheerRoutes({ wachtrij, mail, crm, verwerkOpnieuw, sleutel = sleutelUitOmgeving() } = {}) {
  const routes = express.Router();

  routes.use((req, res, next) => {
    if (!sleutel) {
      /* 503 en niet 401: er is niets mis met het verzoek. De SERVER is niet
         ingericht, en dat moet een beheerder lezen als 'zet de sleutel' en
         niet als 'je wachtwoord klopt niet'. */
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
  });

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
      bronnen: {
        overzicht: bronoverzicht(staat),
        aandacht: aandacht(staat),
        totaal: bronsleutels().length,
      },
      adapters: {
        mail: mail ? { modus: mail.modus, verzonden: mail.verzonden?.length ?? null } : null,
        crm: crm ? { modus: crm.modus, geregistreerd: crm.geregistreerd?.length ?? null } : null,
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
