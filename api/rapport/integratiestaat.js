/* ============================================================================
   DE INTEGRATIESTAAT — wat elke bron de laatste keer deed
   ----------------------------------------------------------------------------
   `integratiebeheer.mjs` kent het REGISTER: welke bronnen er zijn, wat ze
   kosten, wat er omvalt als er een wegvalt. Wat het niet kent is de
   WERKELIJKHEID: heeft de 3DBAG vanochtend geantwoord, en zo nee, waarom niet.

   Die werkelijkheid stond nergens. `beginstaat()` is een koude start, en het
   beheerscherm meldde daardoor dat alle 25 bronnen aandacht vroegen — letterlijk
   waar (van geen enkele bron was ooit een geslaagde synchronisatie vastgelegd)
   en als signaal waardeloos. Een lijst waarop alles rood staat, leest niemand
   meer.

   DE STAAT WORDT NIET APART OPGEHAALD. Hij komt uit de rapportages die toch al
   gemaakt worden: elke aanvraag raakt zeven adapters, en wat die teruggaven
   staat in `feiten`. Een aparte gezondheidscontrole zou extra verkeer naar
   bronnen van derden sturen om iets te meten wat wij al weten.

   GEVOLG, en dat hoort erbij: een bron die in geen enkele recente rapportage
   voorkwam, blijft op zijn oude stand staan. Een gebiedsrapportage raakt de
   3DBAG niet. Daarom draagt elke regel een TIJDSTEMPEL — 'actief sinds
   gisteren' is iets anders dan 'actief, laatst gezien drie weken geleden'.
   ========================================================================== */
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { WORTEL as OPSLAGWORTEL } from './opslag.js';
import {
  beginstaat, meldGeslaagd, meldFout, bronsleutels,
} from '../../scripts/rapport/integratiebeheer.mjs';

/** Welke sleutel in `feiten` hoort bij welke bron uit het register. */
export const FEITSLEUTELS = {
  adres: 'pdok_locatieserver',
  verblijfsobject: 'pdok_bag_wfs',
  pand: 'pdok_bag_wfs',
  dak: 'drie_d_bag',
  opbrengst: 'pvgis',
  netbeheerder: 'netbeheerder_register',
  projecten: 'projecten_eigen',
  congestie: 'capaciteitskaart',
  vestigingen: 'cbs',
  bedrijfstakken: 'cbs',
};

/* BRONNEN DIE NIET VIA EEN ADAPTER KOMEN maar via een bestand in de
   repository. Zij hebben geen `status` in `feiten` en zouden dus eeuwig op
   NIET_GECONFIGUREERD blijven staan — terwijl zij wél leveren. Op het
   beheerscherm stond daardoor dat PDOK Bestuurlijke Gebieden niet was
   ingericht, naast een rapportage die zijn gemeentenaam gebruikte.

   Elk van deze twee wordt herkend aan iets wat in de UITKOMST te zien is, en
   niet aan het bestaan van een bestand: een bestand dat er staat maar niet
   gelezen wordt, is geen werkende bron. */
function statischeBronnen(feiten, rapport) {
  const uit = [];
  /* De formele gemeentenaam komt uit bestuurlijke-gebieden.json; de engine
     zet `gemeenteNaamGelicentieerd` op true zodra zij die heeft gebruikt. */
  if (feiten?.gemeenteNaamGelicentieerd) {
    uit.push({ bron: 'bestuurlijke_gebieden', via: 'gemeenteNaamGelicentieerd' });
  }
  /* De subsidiemodule staat alleen op GEREED als er goedgekeurde bedragen uit
     het prijsregister kwamen. */
  const sub = (rapport?.modules || []).find((m) => m.sleutel === 'subsidies');
  if (sub && sub.status === 'GEREED') {
    uit.push({ bron: 'rvo_subsidies', via: 'module subsidies' });
  }
  return uit;
}

/* Statussen uit bronnen.mjs. Hier met de hand opgeschreven en niet
   geïmporteerd: dit bestand hoort bij de API-laag en mag niet afhangen van de
   interne vorm van de rapportmotor. Wijkt de motor af, dan valt dat op in de
   toets die beide lijsten vergelijkt. */
const GOED = new Set(['GEMETEN']);
const FOUT = new Set(['FOUT']);
/* ONBEKEND en GEWEIGERD zijn géén storing: de eerste betekent dat er niets te
   halen viel (een gebiedsrapportage heeft geen pand), de tweede dat wij het
   met opzet niet hebben opgevraagd. Die als fout tellen zou het scherm
   opnieuw roodkleuren om iets wat goed gaat. */

export const BESTANDSNAAM = 'integratiestaat.json';

export function padVoor(wortel = OPSLAGWORTEL) {
  return join(wortel, BESTANDSNAAM);
}

export function laad(wortel = OPSLAGWORTEL) {
  const pad = padVoor(wortel);
  if (!existsSync(pad)) return beginstaat();
  let ruw;
  try {
    ruw = JSON.parse(readFileSync(pad, 'utf8'));
  } catch {
    /* Een kapot staatsbestand is geen reden om de keten te stoppen. Wij
       beginnen koud en melden dat via de tijdstempels, die dan ontbreken. */
    return beginstaat();
  }
  /* Alleen sleutels die het register nog kent. Een bron die uit het register
     is gehaald, mag niet via een oud bestand terugkomen op een scherm. */
  const bekend = new Set(bronsleutels());
  const staat = beginstaat();
  for (const [s, v] of Object.entries(ruw || {})) {
    if (bekend.has(s) && v && typeof v === 'object') staat[s] = { ...staat[s], ...v };
  }
  return staat;
}

export function bewaar(staat, wortel = OPSLAGWORTEL) {
  const pad = padVoor(wortel);
  mkdirSync(dirname(pad), { recursive: true });
  /* Schrijven via een tijdelijk bestand en dan hernoemen. Een server die
     midden in het schrijven omvalt, laat anders een half bestand achter en
     dat leest de volgende start als 'geen staat'. */
  const tijdelijk = `${pad}.nieuw`;
  writeFileSync(tijdelijk, `${JSON.stringify(staat, null, 2)}\n`);
  renameSync(tijdelijk, pad);
  return pad;
}

/**
 * Werkt de staat bij met wat ÉÉN rapportage van de bronnen heeft gezien.
 *
 * Geeft terug welke bronnen geraakt zijn, zodat een aanroeper kan loggen wat
 * er is bijgewerkt — en zodat de toets kan controleren dat een
 * gebiedsrapportage de 3DBAG inderdaad niet aanraakt.
 */
export function werkBijUitFeiten(staat, feiten, { nu = Date.now(), dataversie = null, rapport = null } = {}) {
  const geraakt = [];
  if (!feiten || typeof feiten !== 'object') return geraakt;

  for (const { bron, via } of statischeBronnen(feiten, rapport)) {
    meldGeslaagd(staat, bron, { dataversie, nu });
    geraakt.push({ bron, via, uitkomst: 'geslaagd' });
  }

  for (const [feitsleutel, bronsleutel] of Object.entries(FEITSLEUTELS)) {
    const f = feiten[feitsleutel];
    if (!f || typeof f !== 'object' || !f.status) continue;

    if (GOED.has(f.status)) {
      meldGeslaagd(staat, bronsleutel, { dataversie, nu });
      geraakt.push({ bron: bronsleutel, via: feitsleutel, uitkomst: 'geslaagd' });
      continue;
    }
    if (FOUT.has(f.status)) {
      /* DE FOUTSOORT MOET UIT FOUTSOORT KOMEN. Hier stond `'ONBEKEND'` als
         terugval, en dat is geen geldige waarde: `meldFout()` gooide erop,
         de vangnet-catch in `noteer()` slikte het, en er werd dus NOOIT een
         storing vastgelegd. Een vangnet dat een programmeerfout onzichtbaar
         maakt, is erger dan geen vangnet.

         TIJDELIJK is de juiste terugval. Een adapter die FOUT teruggeeft
         heeft meestal een time-out of een 5xx gezien; dat als PERMANENT
         noteren zou een bron ten onrechte afschrijven. Alleen wat zich
         aantoonbaar niet vanzelf herstelt — 401, 403, 404 — is permanent. */
      const tekst = f.waarom || `de adapter ${feitsleutel} gaf FOUT terug`;
      const permanent = /\b(401|403|404|410)\b|niet gevonden|geen toegang|ongeldige sleutel/i.test(tekst);
      meldFout(staat, bronsleutel, {
        waarom: tekst,
        soort: permanent ? 'PERMANENT' : 'TIJDELIJK',
        nu,
      });
      geraakt.push({ bron: bronsleutel, via: feitsleutel, uitkomst: 'fout' });
    }
  }
  return geraakt;
}

/**
 * De staat lezen, bijwerken uit feiten en wegschrijven — in één aanroep.
 * Faalt dit, dan faalt de RAPPORTAGE niet: de staat is bedrijfsinformatie en
 * geen onderdeel van het document.
 */
export function noteer(feiten, { wortel = OPSLAGWORTEL, nu = Date.now(), dataversie = null, rapport = null, log } = {}) {
  try {
    const staat = laad(wortel);
    const geraakt = werkBijUitFeiten(staat, feiten, { nu, dataversie, rapport });
    if (geraakt.length) bewaar(staat, wortel);
    return geraakt;
  } catch (e) {
    log?.('de integratiestaat kon niet worden bijgewerkt', { fout: String(e.message) });
    return [];
  }
}
