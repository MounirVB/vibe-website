#!/usr/bin/env node
/* ============================================================================
   GEBIEDSPROFIELEN BOUWEN — naar data/gebiedsprofielen/
   ----------------------------------------------------------------------------
   Gebruik:
     node scripts/rapport/gebiedsprofielen/cli.mjs --gemeenten GM0202,GM0293
     node scripts/rapport/gebiedsprofielen/cli.mjs --provincie Gelderland
     node scripts/rapport/gebiedsprofielen/cli.mjs --alles [--vanaf N] [--aantal N]
     node scripts/rapport/gebiedsprofielen/cli.mjs --lijst        wat staat er al
     node scripts/rapport/gebiedsprofielen/cli.mjs --verouderd    wat moet opnieuw
     node scripts/rapport/gebiedsprofielen/cli.mjs --verouderd --vernieuwen
     node scripts/rapport/gebiedsprofielen/cli.mjs --scope16      de §16-poort
     node scripts/rapport/gebiedsprofielen/cli.mjs --seo-uitvoer [--uit pad]
     node scripts/rapport/gebiedsprofielen/cli.mjs --samenstellen [--soort provincie]
     node scripts/rapport/gebiedsprofielen/cli.mjs --dekking14    §14 per soort
     node scripts/rapport/gebiedsprofielen/cli.mjs ... --werkmap <pad>
     node scripts/rapport/gebiedsprofielen/cli.mjs ... --droog     niets schrijven

   DE LAATSTE VIJF TAKKEN DOEN NUL VERZOEKEN. `--lijst`, `--migreer`,
   `--scope16`, `--seo-uitvoer`, `--samenstellen` en `--dekking14` staan daarom
   VOOR `haalGrenzen()`: zij lezen de profielmap en de vijf lokale registers,
   en niets anders.

   WAAROM DIT BESTAAT, en waarom het niet `meet.mjs` is.

   `meet.mjs` is het MEETHARNAS van §24: het legt de oude en de nieuwe weg naast
   elkaar, meet verzoeken en tijd, en schrijft met opzet NIETS in `data/`. Het
   bewijst dat de aanpak werkt. Het levert geen voorraad.

   Gemeten op 30 november 2026: de hele laag `gebiedsprofielen/` werd door GEEN
   enkel bestand buiten zijn eigen map geïmporteerd, en `data/gebiedsprofielen/`
   bestond niet. Negen modules en 136 toetsen zonder één afnemer en zonder één
   profiel. Dit bestand is de ontbrekende helft: het bouwt de voorraad die
   `scripts/rapport/engine.mjs` leest.

   WAT EEN PROFIEL KOST, en waarom dat de hele reden is dat het vooraf gebeurt.
   Gemeten met het harnas van deze laag:

     Arnhem (93.277 panden)          8 verzoeken, 89,2 s
     Westervoort (11.997 panden)     8 verzoeken,  6,4 s
     Reusel-De Mierden (12.467)      8 verzoeken,  6,7 s

   Die 89 seconden mag een bezoeker die een rapportage aanvraagt niet betalen.
   Eén keer per uitgave van de bron wél.

   DE GRENZEN KOSTEN ÉÉN VERZOEK VOOR ALLE 342 GEMEENTEN (1.736.233 B gemeten),
   en de zonbulk één voor alle 361 (964.609 B). Die twee worden dus één keer
   gehaald, ongeacht hoeveel gemeenten er volgen.
   ========================================================================== */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { naarStatcode } from '../gebieden/stelsels.mjs';
import { maakGebied } from '../gebieden/entiteiten.mjs';
import { gebiedsaggregatie } from '../adapters/bag-aggregatie.mjs';
import { haalZonbulk, zonUitBulk, nieuweTeller } from './bouw.mjs';
import {
  maakGebiedsprofiel, PROFIELVERSIE, migreerVorm, metKenmerken, voorSeo, voorRapportage,
} from './profiel.mjs';
import { kenmerkenUitRegisters, leesVerrijkt } from './kenmerkregisters.mjs';
/* DE ANDERE HELFT VAN DATA-02: het profiel voedt niet alleen SEO maar ook de
   kwalificatielaag. Zie de tak `--kwalificatie`. */
import { profielvoorkeur, vragenVoor } from '../kwalificatie.mjs';
import { meetScope16, toetsScope16, scope16Regels } from './scope16.mjs';
import {
  SAMENSTELBAAR, NIET_SAMENSTELBAAR, stelSoortSamen, dekking14,
} from './samenstelling.mjs';
import {
  bewaar, bouwIndex, bewaarIndex, lees as leesProfiel, schrijfAtomair,
  WORTEL, STANDAARDMAP, INDEXBESTAND,
} from './opslag.mjs';
import { MOMENT } from './bronmeting.mjs';

const argv = process.argv.slice(2);
/* DE STANDAARDWAARDE IS EEN ECHTE PARAMETER, en dat was zij niet.
   `vlag(n)` nam één argument, dus `vlag('max-mislukt', 5)` gaf `null` en
   `Number(null)` is 0 — waarmee de stopgrens na de EERSTE mislukking toesloeg
   in plaats van na vijf. Gemeten: de blokbouw stopte elke ronde met
   "GESTOPT 1 tellingen op rij mislukt". Een tweede argument dat stil wordt
   genegeerd, is erger dan geen tweede argument. */
const vlag = (n, standaard = null) => {
  const i = argv.indexOf(`--${n}`);
  return i === -1 ? standaard : argv[i + 1];
};
const heeft = (n) => argv.includes(`--${n}`);

const DROOG = heeft('droog');
const JAAR = Number(vlag('jaar') || new Date().getFullYear());

/* ============================================================================
   `--werkmap` — DE SEAM DIE DE CAPACITEITSKANT MEETBAAR MAAKT
   ----------------------------------------------------------------------------
   GEMETEN GAT, 5 december 2026. `kenmerkenUitRegisters()` neemt een `werkmap`
   en geeft hem door tot `bestandenUitVoorraad({ werkmap })`; de hele keten
   draagt die parameter. Deze CLI riep hem op twee plekken ZONDER werkmap aan,
   dus de productieroute las altijd de vaste `.sync/`-map.

   WAAROM DAT EEN GAT IS EN GEEN SMAAKKWESTIE. `.sync/` staat in `.gitignore`,
   dus in een verse werkboom is er geen capaciteitsvoorraad. De velden 10 en 11
   (congestiestand en netuitbreidingen) vervallen daar dus altijd, en de helft
   van de publieke scheiding die CAP-01 vraagt — WAT er gebeurt als die velden
   WEL gevuld zijn — was op geen enkele machine te meten behalve op die ene
   waar de voorraad van 123 MB stond. `test/cli-scope-en-seo.test.mjs` zegt dat
   zelf: de toets neemt de ene of de andere tak, afhankelijk van de omgeving.

   Met deze vlag is de koppeling in elke checkout te meten:
     zonder voorraad              velden 10 en 11 vervallen met de reden
     met --werkmap <acceptatie>   zij zijn gevuld, en `voorSeo()` weert ze

   DE VLAG OPENT NIETS. Zij wijst alleen een andere map aan om uit te LEZEN; het
   publicatierecht blijft waar het staat (`RECHTEN.capaciteitskaart.publiek ===
   false`), en de weigering in `voorSeo()` hangt daaraan en niet hieraan. */
const WERKMAP = vlag('werkmap');

/* De grenzenbron. Dezelfde aanroep die meet.mjs doet, met dezelfde parameters,
   zodat de uitkomst vergelijkbaar blijft met het meetverslag. */
const GRENZEN_URL = 'https://api.pdok.nl/cbs/gebiedsindelingen/ogc/v1/collections/'
  + 'gemeente_gegeneraliseerd/items'
  + `?jaarcode=${JAAR}&limit=400&f=json&crs=http%3A%2F%2Fwww.opengis.net%2Fdef%2Fcrs%2FEPSG%2F0%2F28992`;

async function haalGrenzen() {
  const pad = vlag('grenzen');
  if (pad) {
    return { bron: `bestand ${pad}', verzoeken: 0`, verzoeken: 0, geo: JSON.parse(readFileSync(pad, 'utf8')) };
  }
  const r = await fetch(GRENZEN_URL, { headers: { accept: 'application/geo+json' } });
  if (!r.ok) throw new Error(`grenzen: HTTP ${r.status}`);
  const tekst = await r.text();
  return { bron: GRENZEN_URL, verzoeken: 1, bytes: tekst.length, geo: JSON.parse(tekst) };
}

/** Eén gemeente: de telling, de zon, en het profiel. */
async function bouwGemeente(feature, bulkZon) {
  const p = feature.properties;
  const s = naarStatcode(p.statcode, { soort: 'gemeente' });
  if (!s.ok) return { ok: false, code: p.statcode, waarom: s.waarom };

  const ent = maakGebied({
    soort: 'gemeente', identificatie: s.statcode, naam: p.statnaam, jaargang: p.jaarcode,
  });
  if (!ent.ok) return { ok: false, code: s.statcode, waarom: ent.waarom };

  const t0 = Date.now();
  const agg = await gebiedsaggregatie({
    gebied: { soort: 'gemeente', naam: p.statnaam, code: s.statcode },
    polygoon: feature.geometry,
    /* max_panden 0: de TELROUTE en niet de pandroute. De volledige pandroute
       kost voor heel Nederland 95 verzoeken en 59.603.364 B per gemeente-orde
       en levert het grondvlak; die staat op MOMENT.PROFIELBOUW en is een eigen
       keuze met `--diep`. */
    max_panden: heeft('diep') ? 500000 : 0,
  });
  const ms = Date.now() - t0;

  const metingen = {};
  if (agg.status === 'GEMETEN' && agg.waarde) {
    metingen.panden_totaal = {
      waarde: agg.waarde.panden_totaal ?? null,
      route: heeft('diep') ? 'bag_wfs_panden' : 'bag_wfs_telling',
      methode: 'fes:Intersects op bag:pand, geteld met resultType=hits',
      peildatum: agg.waarde.peildatum,
    };
    metingen.bouwjaar = {
      klassen: (agg.waarde.bouwjaar?.klassen || [])
        .map((k) => ({ sleutel: k.sleutel, label: k.label, panden: k.panden })),
      na_peiljaar: agg.waarde.bouwjaar?.na_peiljaar,
      onbekend: agg.waarde.bouwjaar?.onbekend,
      peiljaar: agg.waarde.peiljaar,
      route: heeft('diep') ? 'bag_wfs_panden' : 'bag_wfs_telling',
      methode: agg.waarde.bouwjaar?.methode === 'UIT_FEATURES'
        ? 'pand voor pand geteld uit de opgehaalde panden'
        : 'één telling per klasse bij de bron',
    };
    metingen.grondvlak = agg.waarde.grondvlak?.som_m2 != null
      ? {
        som_m2: agg.waarde.grondvlak.som_m2,
        panden_gemeten: agg.waarde.grondvlak.panden_gemeten,
        route: 'bag_wfs_panden',
        methode: agg.waarde.grondvlak.methode,
      }
      : { som_m2: null, waarom: agg.waarde.grondvlak?.waarom };
  }

  if (bulkZon) {
    const z = zonUitBulk(bulkZon, s.statcode);
    metingen.zon = z.ok
      ? { totaal_kwp: z.totaal_kwp, veld_kwp: z.veld_kwp, installaties: z.installaties, periode: z.periode }
      : { waarom: z.waarom };
  }

  const uit = maakGebiedsprofiel({ gebied: ent.gebied, metingen });
  return {
    ok: uit.ok, code: s.statcode, naam: p.statnaam, ms,
    panden: agg.waarde?.panden_totaal ?? null,
    /* DE TELLING APART VAN HET PROFIEL. `maakGebiedsprofiel()` lukt ook zonder
       pandtelling — het profiel draagt dan de zonbulk uit de landelijke tabel
       en verder redenen — en `bewaar()` laat dat door, want één gevuld veld is
       genoeg. Dat is voor de opslag een juiste regel en voor deze CLI niet:
       zonder noemer heeft geen enkel ander getal in het profiel betekenis, en
       de engine valt dan terug op de telling per rapportage. Zie de twee
       grenzen bij de bouwlus. */
    telling_ok: agg.status === 'GEMETEN' && (agg.waarde?.panden_totaal ?? null) != null,
    profiel: uit.ok ? uit.profiel : null,
    waarom: uit.ok ? null : uit.waarom,
    agg_status: agg.status, agg_waarom: agg.waarom || null,
  };
}

/* ============================================================================
   DE WIJKROUTE — EEN SOORT DIE NIET SAMEN TE STELLEN IS (DATA-02, FC §14)
   ----------------------------------------------------------------------------
   §14 vraagt vooraf berekende gebiedsprofielen voor tien entiteitssoorten. Er
   waren er drie: gemeente (342), provincie (12) en netgebied (4). `wijk` staat
   in `NIET_SAMENSTELBAAR` en terecht — een wijk is KLEINER dan een gemeente,
   dus een som over gemeenteprofielen levert haar niet. Dat betekent niet dat
   zij niet te BOUWEN is; het betekent dat zij een eigen meetroute vraagt, en
   die staat hier.

   ───────────────────────── GEMETEN OP 6 DECEMBER 2026 ──────────────────────
   Collectie `wijk_gegeneraliseerd` op api.pdok.nl/cbs/gebiedsindelingen/ogc/v1:

     jaarcode=2026, limit=5     HTTP 200, 922 B, numberReturned 0
                                DE LAAG HEEFT GEEN JAARGANG 2026. De
                                gemeentelaag wél, en `haalGrenzen()` vult de
                                jaarcode daarom met `new Date().getFullYear()`.
                                Die aanname ZWIJGT hier: nul features leest als
                                "geen wijken", niet als "verkeerde jaargang".
                                `meetWijkjaargang()` zoekt daarom terug tot hij
                                features ziet, en drukt af welke jaargang het
                                werd.
     jaarcode=2025, limit=1000  HTTP 200, 1.581.113 B, 2,25 s, 1000 features
                                MET een `next`-link. Elke feature draagt
                                `gm_code` ("GM0014"), `statcode` ("WK001400"),
                                `statnaam` en `jaarcode`.
     ?gm_code=GM0202            HTTP 400: "unknown query parameter(s) found:
                                gm_code". De `queryables` van de collectie
                                noemen ÉÉN filter: `jaarcode`. Er is dus geen
                                gemeentefilter bij de bron, en de selectie
                                gebeurt hier op de binnengehaalde pagina's.

   DAARMEE IS DE REDEN IN `NIET_SAMENSTELBAAR.wijk` SCHERPER GEWORDEN en niet
   zwakker: zij zei "er is geen goedkope landelijke lijst". De LIJST is wel
   goedkoop — vier pagina's van 1,6 MB — en wat kost, is de pandtelling PER
   wijk. Gemeten: WK020201 (Arnhem-Centrum) 1.507 panden in 2,2 s. Over alle
   ~3.400 wijken is dat ruim twee uur aan tellingen, en dat is de reden dat
   deze route een BATCH per gemeente bouwt en niet het hele land.

   GEEN ZONBULK. `haalZonbulk()` levert per GEMEENTEstatcode; een wijkaandeel
   daaruit afleiden zou een gemeentegetal over een wijk uitsmeren. Het veld
   blijft dus leeg met zijn reden, en dat is de eerlijke stand.
   ========================================================================== */
const WIJKCOLLECTIE = 'https://api.pdok.nl/cbs/gebiedsindelingen/ogc/v1/collections/'
  + 'wijk_gegeneraliseerd/items';
const WIJK_CRS = 'http%3A%2F%2Fwww.opengis.net%2Fdef%2Fcrs%2FEPSG%2F0%2F28992';

/**
 * Welke jaargang draagt de wijklaag werkelijk?
 *
 * DRIETALLIG. Een jaargang met features is een meting; geen enkele jaargang met
 * features is `null` en betekent NIET GEMETEN — niet "geen wijken".
 *
 * @param {object} [opties]
 * @param {number} [opties.vanaf]   het jaar waar de zoektocht begint
 * @param {number} [opties.stappen] hoeveel jaargangen terug maximaal
 */
export async function meetWijkjaargang({ vanaf = JAAR, stappen = 3, ophalen = fetch } = {}) {
  const gezien = [];
  for (let jaar = vanaf; jaar > vanaf - stappen; jaar -= 1) {
    const url = `${WIJKCOLLECTIE}?jaarcode=${jaar}&limit=1&f=json`;
    /* eslint-disable-next-line no-await-in-loop */
    const r = await ophalen(url, { headers: { accept: 'application/geo+json' } });
    if (!r.ok) { gezien.push({ jaar, http: r.status }); continue; }
    /* eslint-disable-next-line no-await-in-loop */
    const d = await r.json();
    const n = Array.isArray(d.features) ? d.features.length : 0;
    gezien.push({ jaar, http: r.status, features: n });
    if (n > 0) return { ok: true, jaargang: jaar, gezien };
  }
  return {
    ok: false,
    jaargang: null,
    gezien,
    waarom: `geen van de jaargangen ${vanaf}…${vanaf - stappen + 1} draagt een wijkfeature. `
      + 'Dat is NIET GEMETEN en geen uitspraak dat er geen wijken zijn.',
  };
}

/**
 * De wijkgrenzen van de gevraagde gemeenten.
 *
 * DE SELECTIE GEBEURT HIER EN NIET BIJ DE BRON, want de collectie kent alleen
 * `jaarcode` als filter (gemeten HTTP 400 op `gm_code`). Alle pagina's worden
 * doorlopen en per feature wordt `gm_code` tegen de gevraagde set gelegd.
 *
 * @param {string[]} gemeentecodes  'GM0202' of '0202'
 */
export async function haalWijkgrenzen(gemeentecodes, { jaargang = null, ophalen = fetch } = {}) {
  const gevraagd = new Set(
    gemeentecodes.map((c) => {
      const s = naarStatcode(c, { soort: 'gemeente' });
      return s.ok ? s.statcode : String(c).trim();
    }),
  );
  let jaar = jaargang;
  const meting = jaar ? { ok: true, jaargang: jaar, gezien: [] } : await meetWijkjaargang({ ophalen });
  if (!meting.ok) return { ok: false, waarom: meting.waarom, jaargangmeting: meting };
  jaar = meting.jaargang;

  let url = `${WIJKCOLLECTIE}?jaarcode=${jaar}&limit=1000&f=json&crs=${WIJK_CRS}`;
  const features = [];
  let verzoeken = 0;
  let bytes = 0;
  let gezien = 0;
  /* EEN HARDE PAGINAGRENS. Zonder haar is een bron die altijd een `next`-link
     geeft een oneindige lus, en dat is geen theoretisch geval: de gemeten laag
     draagt er één op elke pagina. */
  for (let pagina = 0; pagina < 12 && url; pagina += 1) {
    /* eslint-disable-next-line no-await-in-loop */
    const r = await ophalen(url, { headers: { accept: 'application/geo+json' } });
    verzoeken += 1;
    if (!r.ok) return { ok: false, waarom: `wijkgrenzen: HTTP ${r.status} op pagina ${pagina + 1}`, verzoeken };
    /* eslint-disable-next-line no-await-in-loop */
    const tekst = await r.text();
    bytes += tekst.length;
    const d = JSON.parse(tekst);
    const rij = Array.isArray(d.features) ? d.features : [];
    gezien += rij.length;
    for (const f of rij) {
      if (gevraagd.has(String(f.properties?.gm_code || ''))) features.push(f);
    }
    url = (d.links || []).find((l) => l.rel === 'next')?.href || null;
  }
  return {
    ok: true, jaargang: jaar, features, verzoeken, bytes, features_gezien: gezien,
    jaargangmeting: meting,
  };
}

/** Eén wijk: de telling en het profiel. Geen zon — zie de toelichting hierboven. */
async function bouwWijk(feature) {
  const p = feature.properties;
  const s = naarStatcode(p.statcode, { soort: 'wijk' });
  if (!s.ok) return { ok: false, code: p.statcode, waarom: s.waarom };

  const ent = maakGebied({
    soort: 'wijk', identificatie: s.statcode, naam: p.statnaam, jaargang: p.jaarcode,
  });
  if (!ent.ok) return { ok: false, code: s.statcode, waarom: ent.waarom };

  const t0 = Date.now();
  const agg = await gebiedsaggregatie({
    gebied: { soort: 'wijk', naam: p.statnaam, code: s.statcode },
    polygoon: feature.geometry,
    max_panden: heeft('diep') ? 500000 : 0,
  });
  const ms = Date.now() - t0;

  const metingen = {};
  if (agg.status === 'GEMETEN' && agg.waarde) {
    metingen.panden_totaal = {
      waarde: agg.waarde.panden_totaal ?? null,
      route: heeft('diep') ? 'bag_wfs_panden' : 'bag_wfs_telling',
      methode: 'fes:Intersects op bag:pand, geteld met resultType=hits',
      peildatum: agg.waarde.peildatum,
    };
    metingen.bouwjaar = {
      klassen: (agg.waarde.bouwjaar?.klassen || [])
        .map((k) => ({ sleutel: k.sleutel, label: k.label, panden: k.panden })),
      na_peiljaar: agg.waarde.bouwjaar?.na_peiljaar,
      onbekend: agg.waarde.bouwjaar?.onbekend,
      peiljaar: agg.waarde.peiljaar,
      route: heeft('diep') ? 'bag_wfs_panden' : 'bag_wfs_telling',
      methode: agg.waarde.bouwjaar?.methode === 'UIT_FEATURES'
        ? 'pand voor pand geteld uit de opgehaalde panden'
        : 'één telling per klasse bij de bron',
    };
    if (agg.waarde.grondvlak?.som_m2 != null) {
      metingen.grondvlak = {
        som_m2: agg.waarde.grondvlak.som_m2,
        panden_gemeten: agg.waarde.grondvlak.panden_gemeten,
        route: 'bag_wfs_panden',
        methode: agg.waarde.grondvlak.methode,
      };
    }
  }

  const uit = maakGebiedsprofiel({ gebied: ent.gebied, metingen });
  return {
    ok: uit.ok,
    code: s.statcode,
    naam: p.statnaam,
    gemeente: p.gm_code || null,
    ms,
    panden: agg.waarde?.panden_totaal ?? null,
    telling_ok: agg.status === 'GEMETEN' && (agg.waarde?.panden_totaal ?? null) != null,
    profiel: uit.ok ? uit.profiel : null,
    waarom: uit.ok ? null : uit.waarom,
    agg_status: agg.status,
    agg_waarom: agg.waarom || null,
  };
}

/* ============================================================================
   VEROUDERING — welke profielen moeten opnieuw, en waarom precies die
   ----------------------------------------------------------------------------
   DE SCHEDULER HAD HIER GEEN ANTWOORD OP. Hij ziet per entiteit dat een bron
   is veranderd — gemeten: "342 nieuw van 342 entiteiten" voor
   bestuurlijke_gebieden — en herberekent daarna de PROFIELEN die bij die
   entiteiten horen. Maar dat zijn `scheduler/profielen.mjs`-profielen: staande
   rapportage-abonnementen. Gebiedsprofielen staan daar niet in, en de cyclus
   meldde dus trouw "0 van 0 profielen herberekend".

   VIER REDENEN OM OPNIEUW TE BOUWEN, en alle vier zonder netwerk vast te
   stellen uit wat het profiel zelf draagt:

     ONTBREEKT     de gemeente staat in het register en heeft geen profiel
     JAARGANG      het profiel is van een andere jaargang dan het register
     OPGEHEVEN     er ligt een profiel voor een gemeente die niet meer bestaat
     ONVOLLEDIG    het profiel draagt minder velden dan de drempel

   DE VIJFDE REDEN IS ER MET OPZET NIET: ouderdom in dagen. Een profiel is niet
   verouderd omdat er tijd is verstreken maar omdat zijn INVOER is veranderd.
   Een klok zou elke nacht 342 gemeenten herbouwen voor niets; gemeten kost dat
   alleen voor Groningen al 218 s.
   ========================================================================== */
export const VEROUDERING = Object.freeze({
  ONTBREEKT: 'ONTBREEKT',
  JAARGANG: 'JAARGANG',
  OPGEHEVEN: 'OPGEHEVEN',
  ONVOLLEDIG: 'ONVOLLEDIG',
  /* DE VORM, EN NIET DE GEGEVENS. Een profiel kan kloppen en toch opnieuw
     moeten, omdat het bestand een veld mist dat de huidige vorm voorschrijft.
     Gemeten aanleiding: de verplichte creditregels kwamen erbij, en de
     inhoudshash gaat met opzet niet over de vorm — dus zonder deze reden
     bleven 181 profielen in de oude vorm liggen en was er geen enkel
     commando dat ze eruit haalde. */
  VORM: 'VORM',
});

/**
 * Welke profielen opnieuw moeten, gegeven het register.
 *
 * `register` is een lijst `{statcode, naam, jaarcode}` — dat is wat de
 * grenzencollectie levert. Geen netwerk: deze functie leest alleen de map.
 */
export function verouderd(register, { wortel = undefined, drempel = 1 } = {}) {
  const opties = wortel ? { wortel } : {};
  const uit = [];
  const inRegister = new Set();

  for (const r of register) {
    const s = naarStatcode(r.statcode, { soort: 'gemeente' });
    if (!s.ok) continue;
    inRegister.add(s.statcode);
    const ent = maakGebied({
      soort: 'gemeente', identificatie: s.statcode, naam: r.naam || s.statcode, jaargang: r.jaarcode,
    });
    if (!ent.ok) continue;
    const gelezen = leesProfiel(ent.gebied, opties);
    if (!gelezen.ok) {
      uit.push({ statcode: s.statcode, naam: r.naam, reden: VEROUDERING.ONTBREEKT, waarom: gelezen.waarom });
      continue;
    }
    if (Number(gelezen.profiel?.gebied?.jaargang) !== Number(r.jaarcode)) {
      uit.push({
        statcode: s.statcode, naam: r.naam, reden: VEROUDERING.JAARGANG,
        waarom: `het profiel is van jaargang ${gelezen.profiel?.gebied?.jaargang}, het register van ${r.jaarcode}`,
      });
      continue;
    }
    if (Number(gelezen.profiel?.dekking?.velden_gevuld || 0) < drempel) {
      uit.push({
        statcode: s.statcode, naam: r.naam, reden: VEROUDERING.ONVOLLEDIG,
        waarom: `${gelezen.profiel?.dekking?.velden_gevuld || 0} velden gevuld, drempel is ${drempel}`,
      });
      continue;
    }
    if (Number(gelezen.profiel?.profielversie) !== Number(PROFIELVERSIE)) {
      uit.push({
        statcode: s.statcode, naam: r.naam, reden: VEROUDERING.VORM,
        waarom: `het bestand is profielversie ${gelezen.profiel?.profielversie ?? 'onbekend'}, `
          + `de huidige vorm is ${PROFIELVERSIE}`,
      });
    }
  }

  /* OPGEHEVEN GEMEENTEN. Een profiel dat blijft liggen voor een gemeente die
     is samengevoegd, levert bij een rapportage een telling over een gebied dat
     niet meer bestaat — en die rapportage zou GEMETEN zeggen. */
  for (const bestaand of bestaandeProfielen({ wortel })) {
    if (!inRegister.has(bestaand)) {
      uit.push({
        statcode: bestaand, naam: null, reden: VEROUDERING.OPGEHEVEN,
        waarom: 'deze code staat niet in het huidige register; de gemeente is opgeheven of hernoemd',
      });
    }
  }
  return uit;
}

/** De codes waarvoor er een profiel op schijf ligt. Geen netwerk. */
export function bestaandeProfielen({ wortel = undefined } = {}) {
  const map = join(wortel || STANDAARDMAP, 'gemeente');
  if (!existsSync(map)) return [];
  return readdirSync(map)
    .filter((n) => n.endsWith('.json'))
    .map((n) => n.replace(/@.*$/, '').replace(/\.json$/, ''));
}

/* ============================================================================
   DE OPDRACHTREGEL STAAT ACHTER EEN WACHT
   ----------------------------------------------------------------------------
   Zonder die wacht draait dit bestand zijn pas bij ELKE import. Dat is in deze
   ronde al twee keer misgegaan: `scripts/seo/integreer-conversie.mjs` heeft
   hetzelfde probleem, en daardoor kon een poort zijn beleid niet hergebruiken
   en moest die het naast zich neerleggen in een tweede kopie.

   `verouderd()` en `bestaandeProfielen()` hierboven zijn juist bedoeld om door
   de scheduler en door toetsen te worden aangeroepen. Die mogen geen
   netwerkverzoeken en geen grenzenophaling uitlokken.
   ========================================================================== */
const ALS_SCRIPT = import.meta.url === `file://${process.argv[1]}`;

if (ALS_SCRIPT) {
  await (async () => {
/* ============================================================== opdrachtregel */
  if (heeft('lijst')) {
    const pad = join(WORTEL, INDEXBESTAND);
    if (!existsSync(pad)) {
      console.log(`geen voorraad: ${join(WORTEL, INDEXBESTAND)} bestaat niet`);
      process.exit(0);
    }
    const idx = JSON.parse(readFileSync(pad, 'utf8'));
    const rijen = idx.gebieden || idx.profielen || [];
    console.log(`VOORRAAD  ${rijen.length} profiel(en) in ${WORTEL}`);
    for (const r of rijen.slice(0, 20)) {
      console.log(`  ${String(r.identificatie || r.id).padEnd(12)} ${String(r.naam || '').padEnd(28)} velden ${r.velden_gevuld ?? '?'}`);
    }
    process.exit(0);
  }

  /* ---- --migreer: de vorm bijwerken, zonder netwerk en zonder hermeten ----
     Deze tak staat VOOR `haalGrenzen()`, want een vormmigratie heeft het
     register niet nodig en hoort geen enkel verzoek te doen. */
  if (heeft('migreer')) {
    const map = join(WORTEL, 'gemeente');
    if (!existsSync(map)) {
      console.log(`geen profielen: ${map} bestaat niet`);
      process.exit(0);
    }
    const bestanden = readdirSync(map).filter((n) => n.endsWith('.json')).sort();
    console.log(`MIGRATIE  ${bestanden.length} bestand(en) in ${map}`);
    console.log(`          naar profielversie ${PROFIELVERSIE}${DROOG ? ' — DROOGLOOP, niets wordt geschreven' : ''}`);
    let bij = 0; let al = 0; const geweigerd = [];
    for (const naam of bestanden) {
      const pad = join(map, naam);
      let bestand;
      try {
        bestand = JSON.parse(readFileSync(pad, 'utf8'));
      } catch (e) {
        geweigerd.push({ naam, waarom: `onleesbaar: ${e.message}` });
        continue;
      }
      const m = migreerVorm(bestand);
      if (!m.ok) { geweigerd.push({ naam, waarom: m.waarom }); continue; }
      if (m.ongewijzigd) { al += 1; continue; }
      if (!DROOG) {
        /* De dataversie en het bewaardstempel blijven STAAN. De gegevens zijn
           niet veranderd en het bestand is niet opnieuw gemeten; een nieuw
           stempel zou suggereren dat dat wel zo was. */
        schrijfAtomair(pad, `${JSON.stringify(m.profiel, null, 1)}\n`);
      }
      bij += 1;
      if (bij <= 5) console.log(`  ${naam}  ${m.stappen.join('; ')}`);
    }
    if (bij > 5) console.log(`  … en nog ${bij - 5} op dezelfde manier`);
    console.log('');
    console.log(`BIJGEWERKT ${bij}`);
    console.log(`AL GOED    ${al}`);
    console.log(`GEWEIGERD  ${geweigerd.length}${geweigerd.length ? ' — deze hebben een echte herbouw nodig:' : ''}`);
    for (const w of geweigerd.slice(0, 10)) console.log(`  ${w.naam}: ${w.waarom}`);
    if (!DROOG && bij) {
      const bi = bewaarIndex(bouwIndex());
      console.log(`INDEX      ${bi.ok ? 'bijgewerkt' : `niet geschreven: ${bi.waarom}`}`);
    }
    process.exit(geweigerd.length ? 1 : 0);
  }

  /* ---- --scope16: de §16-scopepoort over de bewaarde profielen ------------
     STAAT VOOR `haalGrenzen()` EN DOET NUL VERZOEKEN. Zij leest de
     profielmap en leidt de kenmerken af uit de vijf lokale registers. Een
     poort die zelf bronnen bevraagt, is niet te draaien op een machine zonder
     netwerk — en dan wordt hij niet gedraaid. */
  if (heeft('scope16')) {
    const map = join(WORTEL, 'gemeente');
    if (!existsSync(map)) {
      console.log(`geen profielen: ${map} bestaat niet`);
      process.exit(1);
    }
    const bestanden = readdirSync(map).filter((n) => n.endsWith('.json')).sort();
    const profielen = [];
    const onleesbaar = [];
    for (const naam of bestanden) {
      try {
        profielen.push(JSON.parse(readFileSync(join(map, naam), 'utf8')));
      } catch (e) {
        onleesbaar.push({ naam, waarom: e.message });
      }
    }
    /* `--werkmap` MAAKT DE KOPPELING MEETBAAR, en dat was zij niet.
       De capaciteitsvoorraad staat standaard in `.sync/` en die map is
       genegeerd, dus in een verse werkboom is zij AFWEZIG — en dan staan
       §16-10 en §16-11 altijd op NIET GELEZEN. Dat is een juiste uitkomst over
       een niet-gemeten laag, maar het is geen uitspraak over de koppeling.
       Met `--werkmap <pad>` leest deze poort de voorraad uit een map die de
       aanroeper noemt, en dan is te zien wat de koppeling werkelijk oplevert.
       Zonder voorraad X, met voorraad Y: dat is de meting. */
    const werkmap = vlag('werkmap') || null;
    const kenmerken = [];
    for (const p of profielen) {
      const code = String(p.gebied?.identificatie || '').replace(/^GM/, '');
      /* eslint-disable-next-line no-await-in-loop */
      /* De LOKALE `werkmap` en niet de module-constante `WERKMAP`. Beide lezen
         dezelfde vlag, maar de lokale normaliseert een afwezige vlag naar
         `null` (`vlag('werkmap') || null`) en de constante laat haar
         `undefined`. In deze scope is de lokale in beeld; de constante gebruiken
         zou een tweede naam voor dezelfde waarde invoeren met een subtiel ander
         leeg-geval. */
      kenmerken.push((await kenmerkenUitRegisters(code, { werkmap })).kenmerken);
    }
    const meting = meetScope16({ profielen, kenmerken });
    const uit = toetsScope16(meting);
    console.log(`§16-SCOPE  ${profielen.length} profiel(en) in ${map}`);
    console.log(`WERKMAP    ${werkmap || '.sync (standaard)'} — de capaciteitsvoorraad van §16-10 en §16-11`);
    if (onleesbaar.length) console.log(`           ${onleesbaar.length} onleesbaar`);
    console.log('');
    for (const r of scope16Regels(meting)) console.log(`  ${r}`);
    console.log('');
    console.log(`GEVULD     ${meting.groepen_gevuld} van 14 §16-groepen`);
    console.log(`LEEG       ${meting.groepen_leeg}  (aangemeld in BEKENDE_GATEN)`);
    console.log(`NIET GEMETEN ${meting.groepen_niet_gemeten}`);
    if (uit.bevindingen.length) {
      console.log('');
      console.log('BEVINDINGEN:');
      for (const b of uit.bevindingen) {
        console.log(`  ${b.code} §16-${b.groep ?? '?'} ${b.naam ?? ''}`);
        console.log(`     ${b.waarom}`);
      }
    }
    console.log('');
    console.log(`POORT      ${uit.ok ? 'GOED' : `AFGEKEURD — ${uit.blokkerend} blokkerende bevinding(en)`}`);
    process.exit(uit.ok ? 0 : 1);
  }

  /* ---- --seo-uitvoer: de SEO-projectie van de bewaarde profielen ----------
     WAAROM DEZE TAK BESTAAT. `voorSeo()` had buiten de toetsen geen enkele
     aanroeper: de projectie bestond, werd getoetst, en werd nergens gebruikt.
     Deze tak is de productieroute die haar uitvoert, en zij schrijft ALLEEN
     naar een pad dat de aanroeper zelf noemt (`--uit <pad>`) of naar de
     uitvoer. Zij schrijft met opzet niet in `data/`: wat er met een
     SEO-voedingsbestand gebeurt, is een publicatiebesluit en geen gevolg van
     een profielafleiding.

     EN ZIJ DRAAGT DE WEIGERINGEN MEE. `geweerd` staat in de uitvoer, zodat
     zichtbaar is welk veld NIET openbaar mag en waarom — anders leest een
     kortere lijst als een kleiner gebied. */
  if (heeft('seo-uitvoer')) {
    const map = join(WORTEL, 'gemeente');
    if (!existsSync(map)) {
      console.log(`geen profielen: ${map} bestaat niet`);
      process.exit(1);
    }
    const gevraagd = (vlag('gemeenten') || '').split(',').map((s) => s.trim()).filter(Boolean);
    const bestanden = readdirSync(map).filter((n) => n.endsWith('.json')).sort()
      .filter((n) => !gevraagd.length || gevraagd.some((c) => n.startsWith(`${c}@`) || n.startsWith(`GM${c}@`)));
    const uit = [];
    let geweerd = 0;
    for (const naam of bestanden) {
      let p;
      try {
        p = JSON.parse(readFileSync(join(map, naam), 'utf8'));
      } catch (e) {
        console.error(`  ${naam}: onleesbaar — ${e.message}`);
        continue;
      }
      const code = String(p.gebied?.identificatie || '').replace(/^GM/, '');
      /* eslint-disable-next-line no-await-in-loop */
      const { kenmerken } = await kenmerkenUitRegisters(code, { werkmap: WERKMAP });
      const verrijkt = metKenmerken(p, kenmerken);
      const s = voorSeo(verrijkt.ok ? verrijkt.profiel : p);
      if (!s.ok) { console.error(`  ${naam}: ${s.waarom}`); continue; }
      geweerd += (s.geweerd || []).length;
      uit.push(s);
    }
    const doelpad = vlag('uit');
    const tekst = `${JSON.stringify({
      _wat: 'SEO-projectie van de gebiedsprofielen: uitsluitend velden en kenmerken die op een '
        + 'openbare pagina mogen. De weigeringen staan erbij, met hun reden.',
      opgebouwd: new Date().toISOString().slice(0, 10),
      aantal: uit.length,
      gebieden: uit,
    }, null, 1)}\n`;
    if (doelpad && !DROOG) {
      schrijfAtomair(doelpad, tekst);
      console.log(`SEO-UITVOER ${uit.length} gebied(en) → ${doelpad}`);
    } else if (doelpad) {
      console.log(`SEO-UITVOER ${uit.length} gebied(en) — DROOGLOOP, ${doelpad} is niet geschreven`);
    } else {
      process.stdout.write(tekst);
    }
    console.error(`GEWEERD    ${geweerd} veld/kenmerk-weigering(en) over ${uit.length} gebied(en)`);
    process.exit(0);
  }

  /* ---- --samenstellen: profielen voor de soorten die uit de 342 gemeente-
     profielen te maken zijn (DATA-02 / FC §14). NUL VERZOEKEN: deze tak leest
     de profielmap en twee gecommitte registers, en telt op. Zie
     samenstelling.mjs voor wat er per soort NIET te maken is, en waarom. */
  if (heeft('samenstellen')) {
    const gevraagd = (vlag('soort') || SAMENSTELBAAR.join(','))
      .split(',').map((s) => s.trim()).filter(Boolean);
    let fout = 0;
    for (const soort of gevraagd) {
      const uit = stelSoortSamen({
        soort, repowortel: join(STANDAARDMAP, '..', '..'), wortel: STANDAARDMAP, droog: DROOG, jaargang: JAAR,
      });
      if (!uit.ok) {
        console.log(`SAMENSTELLEN ${soort} — NIET GEDAAN`);
        console.log(`   ${uit.waarom}`);
        if (uit.niet_samenstelbaar) console.log(`   soort: ${uit.niet_samenstelbaar.soort}`);
        fout += 1;
        continue;
      }
      console.log(`SAMENSTELLEN ${soort} — ${uit.groepen} groep(en) uit ${uit.bron.bestand}`);
      for (const g of uit.gelukt) {
        console.log(
          `  ${DROOG ? 'DROOG' : (g.ongewijzigd ? 'GELIJK' : 'GESCHREVEN')} `
          + `${g.identificatie.padEnd(12)} ${String(g.naam || '').padEnd(30)} `
          + `${g.leden_meegeteld ?? '?'}/${g.leden_aangeboden ?? '?'} leden`,
        );
      }
      for (const g of uit.geweigerd) {
        console.log(`  GEWEIGERD ${g.identificatie.padEnd(12)} ${String(g.naam || '').padEnd(30)}`);
        console.log(`     ${g.waarom}`);
      }
      console.log(`  ${uit.gelukt.length} profiel(en), ${uit.geweigerd.length} geweigerd`);
    }
    if (!DROOG) {
      const idx = bewaarIndex({ wortel: STANDAARDMAP });
      console.log(idx.ok ? `INDEX      ${idx.aantal} profiel(en) → ${idx.pad}` : `INDEX NIET BIJGEWERKT: ${idx.waarom}`);
    }
    process.exit(fout ? 1 : 0);
  }

  /* ============================================================================
     --congestie: DE §16-10-KOPPELING ALS OPERATIONELE UITVOER
     ----------------------------------------------------------------------------
     DATA-04 noemde als openstaand punt: "congestie staat in de profielen nog
     niet". Gemeten op 5 december 2026 was dat op twee plekken waar, en beide
     zijn in deze ronde gerepareerd:

       1. `voorRapportage()` — de projectie die de KLANTRAPPORTAGE voedt — las
          `profiel.kenmerken` helemaal niet. Een verrijkt profiel verloor dus
          al zijn acht §16-kenmerken, waaronder de congestiestand, precies op
          de enige plek waar die stand mag staan;
       2. er was geen productieingang die een profiel MET zijn kenmerken las.
          `lees()` had twee aanroepers buiten de toetsen en beide kregen een
          bestand zonder kenmerken.

     DEZE TAK IS DE AFNEMER die de koppeling uitoefent. Zij leest elk
     gemeenteprofiel met `leesVerrijkt()`, projecteert het met
     `voorRapportage()` en drukt af WAT ER IN HET PROFIEL STAAT — per gemeente,
     per voedingsgebied, met de kleurcodes per richting. Zij kiest geen kleur
     per gemeente: §17 verbiedt die samenvatting, en `kenmerkNetcongestie()`
     levert hem daarom ook niet.

     NUL EXTERNE VERZOEKEN, en dat is de voorwaarde waaronder zij bestaat: de
     voorraad komt uit de werkmap en wordt nooit opgehaald.

     ZONDER VOORRAAD IS DE UITKOMST NIET NUL MAAR NIET GEMETEN. Dat staat in de
     uitvoer als eigen regel, want "0 gemeenten met congestie" zou een bewering
     zijn die niemand heeft gemeten.
     ========================================================================== */
  if (heeft('congestie')) {
    const map = join(WORTEL, 'gemeente');
    if (!existsSync(map)) {
      console.log(`geen profielen: ${map} bestaat niet`);
      process.exit(1);
    }
    const werkmap = vlag('werkmap') || null;
    const gevraagd = (vlag('gemeenten') || '').split(',').map((s) => s.trim()).filter(Boolean);
    const bestanden = readdirSync(map).filter((n) => n.endsWith('.json')).sort()
      .filter((n) => !gevraagd.length || gevraagd.some((c) => n.startsWith(`${c}@`) || n.startsWith(`GM${c}@`)));

    const rijen = [];
    let metStand = 0;
    let nietGelezen = 0;
    let geenGebied = 0;
    for (const naam of bestanden) {
      const identificatie = naam.replace(/@.*$/, '').replace(/\.json$/, '');
      const jaargang = /@(\d{4})\./.test(naam) ? Number(naam.match(/@(\d{4})\./)[1]) : null;
      /* eslint-disable-next-line no-await-in-loop */
      const r = await leesVerrijkt({ soort: 'gemeente', identificatie, jaargang }, { wortel: WORTEL, werkmap });
      if (!r.ok) { rijen.push({ identificatie, waarom: r.waarom }); continue; }
      const proj = voorRapportage(r.profiel);
      const k = (proj.waarde?.kenmerken || []).find((x) => x.veld16 === 10) || null;
      const vervallenK = (proj.waarde?.kenmerken_niet_gemeten || [])
        .find((x) => x.sleutel === 'netcongestie') || null;
      /* DE DRIE STANDEN KOMEN UIT HET KENMERK ZELF en niet uit de
         registerlijst. Gemeten val: `niet_gelezen` draagt ook de regel
         "zonder vastgestelde capaciteitsgebieden is er geen projectenlijst te
         filteren" — en die staat er óók wanneer de voorraad WEL is gelezen en
         deze gemeente er alleen niet in staat. Op die lijst sorteren maakte
         van Arnhem een "niet gemeten" terwijl de voorraad was gelezen.
         `register_niet_gelezen` is de vlag die `vervallenKenmerk()` zelf zet
         en is het enige drietallige antwoord hier. */
      const nietGelezenHier = vervallenK?.register_niet_gelezen === true;
      if (k) {
        metStand += 1;
        rijen.push({
          identificatie,
          naam: r.profiel.gebied.naam,
          zekerheid: k.waarde.zekerheid,
          postcodes: k.waarde.postcodes_gevonden,
          voedingsgebieden: (k.waarde.voedingsgebieden || []).map((v) => ({
            identificatie: v.identificatie, beheerder: v.beheerder,
            postcodes_in_gemeente: v.postcodes_in_gemeente,
            kleurcodes_afname: v.kleurcodes_afname,
            kleurcodes_teruglevering: v.kleurcodes_teruglevering,
          })),
          tennetstations: k.waarde.tennetstations || [],
          een_gebied: k.waarde.een_gebied,
          bron: k.bron,
          peildatum: k.peildatum,
        });
      } else if (nietGelezenHier) {
        nietGelezen += 1;
        rijen.push({ identificatie, naam: r.profiel.gebied.naam, niet_gemeten: true, waarom: vervallenK?.waarom || 'de capaciteitsvoorraad is niet gelezen' });
      } else {
        geenGebied += 1;
        rijen.push({ identificatie, naam: r.profiel.gebied.naam, geen_gebied: true, waarom: vervallenK?.waarom || 'onbekend' });
      }
    }

    console.log(`§16-10 CONGESTIE IN HET GEBIEDSPROFIEL — ${bestanden.length} gemeenteprofiel(en)`);
    console.log(`WERKMAP    ${werkmap || '.sync (standaard)'}`);
    console.log('');
    console.log(`MET STAND       ${metStand}`);
    console.log(`NIET GEMETEN    ${nietGelezen}  (geen capaciteitsvoorraad — dit is GEEN gebied zonder congestie)`);
    console.log(`GEEN GEBIED     ${geenGebied}  (de voorraad kent deze gemeente niet)`);
    console.log('');
    for (const r of rijen.filter((x) => x.voedingsgebieden)) {
      console.log(`  ${r.identificatie} ${String(r.naam).padEnd(24)} ${r.zekerheid} · ${r.postcodes} postcode(s) · ${r.een_gebied ? 'één gebied' : 'meer dan één gebied'}`);
      for (const v of r.voedingsgebieden) {
        console.log(
          `     voedingsgebied ${String(v.identificatie).padEnd(12)} ${String(v.beheerder || '?').padEnd(10)} `
          + `${v.postcodes_in_gemeente} pc · afname ${JSON.stringify(v.kleurcodes_afname)} · `
          + `teruglevering ${JSON.stringify(v.kleurcodes_teruglevering)}`,
        );
      }
      for (const t of r.tennetstations) {
        console.log(`     TenneT ${String(t.identificatie).padEnd(28)} ${t.postcodes_in_gemeente} pc`);
      }
    }
    const doelpad = vlag('uit');
    if (doelpad && !DROOG) {
      schrijfAtomair(doelpad, `${JSON.stringify({
        _wat: 'De §16-10-stand per gemeente, zoals zij in het gebiedsprofiel staat. INTERN: '
          + 'RECHTEN.capaciteitskaart staat op publiek: false en PER_GEBRUIKSVORM.SEO_PAGINA op '
          + 'GEWEIGERD. Niet herpubliceren.',
        opgebouwd: new Date().toISOString().slice(0, 10),
        werkmap: werkmap || '.sync',
        met_stand: metStand, niet_gemeten: nietGelezen, geen_gebied: geenGebied,
        gemeenten: rijen,
      }, null, 1)}\n`);
      console.log('');
      console.log(`UITVOER    ${rijen.length} gemeente(n) → ${doelpad}`);
    }
    process.exit(0);
  }

  /* ============================================================================
     --kwalificatie: HET PROFIEL VOEDT COMMERCIAL INTELLIGENCE (G-8abea20e)
     ----------------------------------------------------------------------------
     DATA-02 eist dat de gebiedsprofielen SEO ÉN Commercial Intelligence voeden.
     De SEO-kant heeft `--seo-uitvoer`; deze tak is de andere helft, en zij
     bestaat om dezelfde reden: `profielvoorkeur()` zonder aanroeper is een
     laag die getoetst wordt en niemand gebruikt — precies de vorm die
     `voorSeo()` een ronde lang had.

     ZIJ BESLIST NIETS EN BEWEERT NIETS. Zij drukt af welke vragen het profiel
     naar VOREN haalt en op welk gemeten getal dat rust. Een vraag is geen
     uitspraak over een pand; het antwoord komt van de aanvrager.

     NUL EXTERNE VERZOEKEN: zij leest de profielmap en, met `--werkmap`, de
     capaciteitsvoorraad die de scheduler bijhoudt.
     ========================================================================== */
  if (heeft('kwalificatie')) {
    const gevraagd = (vlag('gemeenten') || '').split(',').map((s) => s.trim()).filter(Boolean);
    const map = join(WORTEL, 'gemeente');
    if (!existsSync(map)) {
      console.log(`geen profielen: ${map} bestaat niet`);
      process.exit(1);
    }
    const werkmap = vlag('werkmap') || null;
    const type = vlag('type') || 'bedrijfspand';
    const intentie = vlag('intentie') || null;
    const bestanden = readdirSync(map).filter((n) => n.endsWith('.json')).sort()
      .filter((n) => !gevraagd.length || gevraagd.some((c) => n.startsWith(`${c}@`) || n.startsWith(`GM${c}@`)));

    console.log(`KWALIFICATIE ${bestanden.length} gemeenteprofiel(en) · type ${type}`
      + `${intentie ? ` · intentie ${intentie}` : ''}`);
    console.log(`WERKMAP    ${werkmap || '.sync (standaard)'} — §16-10 komt hieruit`);
    console.log('');

    const zonder = vragenVoor({ vastgoedtype: type, intentie });
    console.log(`ZONDER PROFIEL  ${zonder.map((v) => v.sleutel).join(' → ')}`);
    console.log('');

    const perSignaal = {};
    let verschoven = 0;
    const rijen = [];
    for (const naam of bestanden) {
      const identificatie = naam.replace(/@.*$/, '').replace(/\.json$/, '');
      const jaargang = /@(\d{4})\./.test(naam) ? Number(naam.match(/@(\d{4})\./)[1]) : null;
      /* eslint-disable-next-line no-await-in-loop */
      const r = await leesVerrijkt({ soort: 'gemeente', identificatie, jaargang }, { wortel: WORTEL, werkmap });
      if (!r.ok) { rijen.push({ identificatie, waarom: r.waarom }); continue; }
      const proj = voorRapportage(r.profiel);
      const vk = profielvoorkeur(proj);
      const met = vragenVoor({ vastgoedtype: type, intentie, gebiedsprofiel: proj });
      const anders = met.map((v) => v.sleutel).join(',') !== zonder.map((v) => v.sleutel).join(',');
      if (anders) verschoven += 1;
      for (const [s, u] of Object.entries(vk.signalen)) {
        perSignaal[s] = perSignaal[s] || { waar: 0, onwaar: 0, niet_gemeten: 0 };
        if (u === true) perSignaal[s].waar += 1;
        else if (u === false) perSignaal[s].onwaar += 1;
        else perSignaal[s].niet_gemeten += 1;
      }
      rijen.push({
        identificatie,
        naam: r.profiel.gebied.naam,
        signalen: vk.signalen,
        gemeten: vk.gemeten,
        vragen: met.map((v) => v.sleutel),
        verschoven: anders,
      });
    }

    for (const r of rijen.slice(0, Number(vlag('toon') || 12))) {
      if (r.waarom) { console.log(`  ${r.identificatie}  onleesbaar: ${r.waarom}`); continue; }
      const stand = Object.entries(r.signalen)
        .map(([s, u]) => `${s}=${u === null ? 'NIET GEMETEN' : u}`).join(' · ');
      console.log(`  ${r.identificatie} ${String(r.naam).padEnd(22)} ${r.verschoven ? 'VERSCHOVEN' : 'gelijk    '}`);
      console.log(`     ${stand}`);
      console.log(`     ${r.vragen.join(' → ')}`);
    }
    if (rijen.length > Number(vlag('toon') || 12)) {
      console.log(`  … en nog ${rijen.length - Number(vlag('toon') || 12)}`);
    }
    console.log('');
    console.log('PER SIGNAAL (drietallig):');
    for (const [s, t] of Object.entries(perSignaal)) {
      console.log(`  ${s.padEnd(22)} waar ${String(t.waar).padStart(4)} · onwaar ${String(t.onwaar).padStart(4)} · NIET GEMETEN ${String(t.niet_gemeten).padStart(4)}`);
    }
    console.log('');
    console.log(`VERSCHOVEN ${verschoven} van ${rijen.filter((r) => !r.waarom).length} profiel(en) geven een andere vraagvolgorde`);
    process.exit(0);
  }

  /* ---- --wijken <gemeentecodes>: een BATCH wijkprofielen ------------------
     STAAT VOOR `haalGrenzen()`: de gemeentegrenzen zijn hier niet nodig, en de
     zonbulk ook niet (een gemeentegetal over een wijk uitsmeren mag niet).

     EEN BATCH EN NIET HET HELE LAND, en dat is §27 letterlijk: "Maak concrete
     publicatiebatches. Geen automatische massapublicatie van alle beschikbare
     geografische entiteiten." Gemeten kost een wijktelling 2,2 s; over ~3.400
     wijken is dat ruim twee uur. Welke gemeenten de batch is, zegt de
     aanroeper — en `--projectgemeenten` levert de set waar wij werkelijk
     projecten hebben, uit data/bewijs/projecten-geo.json. */
  if (heeft('wijken')) {
    let codes = (vlag('wijken') || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (heeft('projectgemeenten')) {
      const pad = join(STANDAARDMAP, '..', 'bewijs', 'projecten-geo.json');
      const pg = JSON.parse(readFileSync(pad, 'utf8'));
      codes = Object.keys(pg.per_gemeente || {});
      console.log(`BATCH     ${codes.length} gemeente(n) met een eigen project, uit ${pad}`);
    }
    if (!codes.length) {
      console.error('geef --wijken <gemeentecodes> of --wijken --projectgemeenten. '
        + 'Zonder keuze bouwt dit script niets: een landelijke wijkbouw is ruim twee uur '
        + 'aan tellingen en is een eigen besluit (§27).');
      process.exit(1);
    }
    const g = await haalWijkgrenzen(codes, { jaargang: vlag('wijkjaar') ? Number(vlag('wijkjaar')) : null });
    if (!g.ok) {
      console.error(`WIJKGRENZEN niet gehaald: ${g.waarom}`);
      process.exit(1);
    }
    console.log(`WIJKGRENZEN jaargang ${g.jaargang} — ${g.features.length} wijk(en) in `
      + `${codes.length} gemeente(n), uit ${g.features_gezien} gezien, ${g.verzoeken} verzoek(en), `
      + `${g.bytes} B`);
    for (const r of g.jaargangmeting.gezien) {
      console.log(`            jaarcode ${r.jaar}: HTTP ${r.http}, ${r.features ?? '—'} feature(s)`);
    }
    const vanaf = Number(vlag('vanaf') || 0);
    const doelWijken = g.features.slice(vanaf, vanaf + Number(vlag('aantal') || g.features.length));
    console.log(`DOEL      ${doelWijken.length} wijk(en)${DROOG ? ' — DROOG, er wordt niets geschreven' : ''}`);

    /* ==========================================================================
       DE STOPGRENS GELDT VOOR DE BRON EN NIET VOOR DE CODEVORM
       --------------------------------------------------------------------------
       GEMETEN OP 6 DECEMBER 2026, en de eerste run liet het meteen zien. De
       batch stopte na Nijmegen met "5 tellingen op rij mislukt" terwijl er geen
       enkel verzoek was gedaan: ALLE 82 Amsterdamse wijkcodes van jaargang
       2025 dragen LETTERS — WK0363AA, WK0363AB, … — en
       `STELSELS.CBS_STATCODE` beschrijft een wijkcode als "WK + zes cijfers".
       `naarStatcode()` weigert ze dus, vóór de aggregatie.

       DAT IS EEN ANDERE SOORT UITKOMST dan een telling die mislukt. De
       stopgrens bestaat omdat de telroute na een tijdslimiet in hetzelfde
       proces instant blijft falen; een code die niet op een stelsel past, faalt
       niet in de bron en zal bij een herstart precies zo niet passen. Ze op één
       teller zetten laat een batch stoppen op een reden die stoppen niet
       oplost, en meldt bovendien "de bron is niet in orde" over een bron die
       niets is gevraagd.

       DE CODEVORM IS HIER EEN OVERSLAG MET ZIJN REDEN, en hij staat apart in de
       uitvoer. Het stelsel zelf WORDT HIER NIET VERRUIMD: welke codes een wijk
       identificeren, is een contract dat de hele repo draagt, en dat verbreden
       hoort niet in een profielbouwer.
       ====================================================================== */
    const MAX = Number(vlag('max-mislukt') || 5);
    let opRij = 0;
    let geslaagd = 0;
    let ms = 0;
    const mislukt = [];
    const overgeslagen = [];
    for (const [i, f] of doelWijken.entries()) {
      /* eslint-disable-next-line no-await-in-loop */
      const r = await bouwWijk(f);
      ms += r.ms || 0;
      /* `agg_status` ontbreekt precies dan wanneer de aggregatie niet is
         UITGEVOERD: `bouwWijk()` keert vóór die stap terug bij een code die op
         geen stelsel past of een entiteit die niet te maken is. */
      const voorDeBron = !r.ok && !r.agg_status;
      let bewaard = '(droog)';
      if (voorDeBron) {
        bewaard = `OVERGESLAGEN (codevorm): ${String(r.waarom).slice(0, 60)}`;
      } else if (!r.ok) {
        bewaard = `overgeslagen: ${r.waarom || r.agg_waarom}`;
      } else if (!r.telling_ok) {
        bewaard = `NIET bewaard: geen pandtelling (${String(r.agg_waarom || r.agg_status).slice(0, 50)})`;
      } else if (!DROOG && r.profiel) {
        const b = bewaar(r.profiel);
        bewaard = b.ok ? 'bewaard' : `NIET bewaard: ${b.waarom}`;
      }
      console.log(`  ${String(i + 1).padStart(4)}/${doelWijken.length}  ${r.code} `
        + `${String(r.naam || '').padEnd(30)} panden ${String(r.panden ?? '—').padStart(7)}  `
        + `${String(r.ms).padStart(6)} ms  ${bewaard}`);
      if (voorDeBron) { overgeslagen.push(r); continue; }
      if (r.telling_ok) { geslaagd += 1; opRij = 0; } else {
        mislukt.push(r);
        opRij += 1;
        if (opRij >= MAX) {
          console.log('');
          console.log(`GESTOPT   ${opRij} tellingen op rij mislukt; draai opnieuw in een VERS proces.`);
          process.exitCode = 1;
          break;
        }
      }
    }
    if (!DROOG) {
      const bi = bewaarIndex(bouwIndex());
      console.log(`INDEX     ${bi.ok ? `${bi.aantal} profiel(en) → ${bi.pad}` : `niet geschreven: ${bi.waarom}`}`);
    }
    console.log('');
    console.log(`GEBOUWD   ${geslaagd} van ${doelWijken.length} MET pandtelling`);
    console.log(`TIJD      ${Math.round(ms / 100) / 10} s aan tellingen`);
    if (overgeslagen.length) {
      console.log(`OVERGESLAGEN (${overgeslagen.length}) — de CODEVORM, niet de bron:`);
      const perGemeente = {};
      for (const r of overgeslagen) {
        const gm = String(r.code || '').slice(0, 6).replace(/^WK/, 'GM');
        perGemeente[gm] = (perGemeente[gm] || 0) + 1;
      }
      for (const [gm, n] of Object.entries(perGemeente)) {
        console.log(`  ${gm}  ${n} wijk(en)`);
      }
      console.log(`  voorbeeld: ${overgeslagen[0].code} — ${overgeslagen[0].waarom}`);
    }
    if (mislukt.length) {
      console.log(`NIET GEBOUWD (${mislukt.length}):`);
      for (const r of mislukt.slice(0, 10)) {
        console.log(`  ${r.code} — ${r.waarom || r.agg_waarom || 'geen pandtelling, geen reden gegeven'}`);
      }
    }
    process.exit(process.exitCode || 0);
  }

  /* ---- --dekking14: de dekking van FC §14 over de profielmap, als METING.
     Zij telt tegen de tien soorten van de opdracht en niet tegen de tabel —
     `land` staat in de tabel en niet in §14, en dat verschil heeft het
     bewijsveld van DATA-02 één keer de verkeerde telling gegeven. */
  if (heeft('dekking14')) {
    const d = dekking14({ wortel: STANDAARDMAP });
    console.log(`§14-DEKKING  ${d.soorten_met_profiel} van de ${d.soorten_gevraagd} soorten dragen een profiel`);
    console.log('');
    for (const [soort, r] of Object.entries(d.per_soort)) {
      const staat = r.profielen > 0 ? `${r.profielen} profiel(en)` : 'GEEN';
      const reden = r.profielen > 0
        ? ''
        : (r.samenstelbaar
          ? ' · samen te stellen, nog niet gedraaid'
          : ` · ${r.niet_samenstelbaar?.soort || 'geen reden vastgelegd'}`);
      console.log(`  ${soort.padEnd(18)} ${staat.padEnd(16)}${reden}`);
    }
    console.log('');
    console.log('WAAROM EEN SOORT GEEN SAMENGESTELD PROFIEL KRIJGT:');
    for (const [soort, r] of Object.entries(NIET_SAMENSTELBAAR)) {
      console.log(`  ${soort} (${r.soort})`);
      console.log(`     ${r.waarom}`);
    }
    process.exit(0);
  }

  const g = await haalGrenzen();
  const alle = (g.geo.features || []).filter((f) => f.properties?.statcode);
  console.log(`GRENZEN   ${alle.length} gemeenten, ${g.verzoeken} verzoek(en)`);

  const teller = nieuweTeller();
  let bulkZon = null;
  try {
    const b = await haalZonbulk({ teller, moment: MOMENT.PER_UITGAVE });
    bulkZon = b.ok ? b : null;
    console.log(`ZONBULK   ${bulkZon ? `${bulkZon.rijen?.length ?? '?'} rijen` : `niet gehaald: ${b.waarom}`}`);
  } catch (e) {
    console.log(`ZONBULK   niet gehaald: ${e.message}`);
  }

  /* ---- --verouderd: welke profielen moeten opnieuw, en waarom ---- */
  if (heeft('verouderd')) {
    const lijst = verouderd(
      alle.map((f) => ({
        statcode: f.properties.statcode,
        naam: f.properties.statnaam,
        jaarcode: f.properties.jaarcode,
      })),
      { drempel: Number(vlag('drempel') || 1) },
    );
    const per = {};
    for (const r of lijst) per[r.reden] = (per[r.reden] || 0) + 1;
    console.log(`VEROUDERD ${lijst.length} van ${alle.length}`);
    for (const [k, v] of Object.entries(per).sort((a, b) => b[1] - a[1])) {
      console.log(`  ${String(v).padStart(4)}  ${k}`);
    }
    for (const r of lijst.slice(0, 15)) {
      console.log(`    ${r.statcode} ${String(r.naam || '').padEnd(24)} ${r.reden} — ${String(r.waarom).slice(0, 80)}`);
    }
    if (lijst.length > 15) console.log(`    … en nog ${lijst.length - 15}`);
    if (!heeft('vernieuwen')) {
      console.log('');
      console.log('Draai met --verouderd --vernieuwen om precies deze opnieuw te bouwen.');
      process.exit(0);
    }
    /* --vernieuwen: alleen de verouderde, en niets anders. */
    const codes = new Set(lijst.filter((r) => r.reden !== VEROUDERING.OPGEHEVEN).map((r) => r.statcode));
    const teBouwen = alle.filter((f) => codes.has(
      naarStatcode(f.properties.statcode, { soort: 'gemeente' }).statcode,
    ));
    /* `--aantal` WERKT OOK HIER, en dat ontbrak. Hij stond alleen in de
       --alles-tak, dus `--verouderd --vernieuwen` probeerde er altijd ALLE in
       één proces. Juist dat is wat de eerste landelijke run de kop kostte:
       na twee tijdslimieten faalde de telling in hetzelfde proces instant.
       Met blokken draait elke groep in een vers proces. */
    const blok = Number(vlag('aantal') || teBouwen.length);
    const groep = teBouwen.slice(0, blok);
    console.log(`TE BOUWEN ${groep.length} van ${teBouwen.length} verouderd`
      + ' (opgeheven profielen worden NIET verwijderd; dat is een eigen handeling)');

    let opRij = 0;
    for (const [i, f] of groep.entries()) {
      const r = await bouwGemeente(f, bulkZon);
      let bewaard = '(droog)';
      if (!r.ok) {
        bewaard = `overgeslagen: ${r.waarom || r.agg_waarom}`;
      } else if (!r.telling_ok) {
        bewaard = `NIET bewaard: geen pandtelling (${String(r.agg_waarom || r.agg_status).slice(0, 50)})`;
      } else if (!DROOG && r.profiel) {
        const b = bewaar(r.profiel);
        bewaard = b.ok ? 'bewaard' : `NIET bewaard: ${b.waarom}`;
      }
      console.log(`  ${String(i + 1).padStart(4)}/${groep.length}  ${r.code} ${String(r.naam || '').padEnd(24)} `
        + `${String(r.ms).padStart(6)} ms  ${bewaard}`);

      if (r.telling_ok) { opRij = 0; } else {
        opRij += 1;
        if (opRij >= Number(vlag('max-mislukt') || 5)) {
          console.log('');
          console.log(`GESTOPT   ${opRij} tellingen op rij mislukt; draai opnieuw in een VERS proces.`);
          process.exitCode = 1;
          break;
        }
      }
    }
    if (!DROOG) bewaarIndex(bouwIndex());
    process.exit(0);
  }

  /* Welke gemeenten. Geen van de drie vlaggen = niets doen, met de uitleg. */
  let doel = [];
  if (vlag('gemeenten')) {
    const codes = new Set(vlag('gemeenten').split(',').map((s) => s.trim()).filter(Boolean));
    doel = alle.filter((f) => codes.has(f.properties.statcode)
      || codes.has(naarStatcode(f.properties.statcode, { soort: 'gemeente' }).statcode));
  } else if (vlag('provincie')) {
    console.error('--provincie is NIET gebouwd: de grenzencollectie draagt geen provincienaam per '
      + 'gemeente. Gebruik --gemeenten met de codes, of --alles.');
    process.exit(1);
  } else if (heeft('alles')) {
    const vanaf = Number(vlag('vanaf') || 0);
    const aantal = Number(vlag('aantal') || alle.length);
    doel = alle.slice(vanaf, vanaf + aantal);
  } else {
    console.error('geef --gemeenten <codes>, --alles, of --lijst. Zonder keuze bouwt dit script niets.');
    process.exit(1);
  }

  console.log(`DOEL      ${doel.length} gemeente(n)${DROOG ? ' — DROOG, er wordt niets geschreven' : ''}`);

  /* ==========================================================================
     TWEE GRENZEN DIE ER NIET WAREN, en de eerste run liet zien waarom
     --------------------------------------------------------------------------
     Gemeten op 1 december 2026 over alle 342 gemeenten: 342 "gebouwd", waarvan
     261 ZONDER pandtelling. De telroute liep bij Leeuwarden (188 s) en Dronten
     (178 s) in een tijdslimiet, en daarna faalde zij in hetzelfde proces
     INSTANT — 3 ms, zonder netwerkverzoek. In een vers proces werkte dezelfde
     gemeente wel (Amersfoort: 93.215 panden in 82 s). Het was dus
     procesinterne toestand, en de run heeft 259 keer doorgezet alsof er niets
     aan de hand was.

     GRENS 1 · GEEN PROFIEL ZONDER PANDTELLING. `bewaar()` laat zo'n profiel
     door omdat één gevuld veld genoeg is — juist voor de opslag, fout voor
     deze CLI. Zonder noemer heeft geen enkel ander getal betekenis, en de
     engine valt dan terug op de telling per rapportage.

     GRENS 2 · STOPPEN NA OPEENVOLGENDE MISLUKKINGEN. Vijf op rij is geen
     toeval meer; doorgaan kost uren en levert niets. De run stopt met een
     exitcode, zodat een scheduler het merkt.
     ========================================================================== */
  const MAX_OP_RIJ = Number(vlag('max-mislukt') || 5);
  const uitkomsten = [];
  let opRij = 0;
  let gestopt = null;

  for (const [i, f] of doel.entries()) {
    const r = await bouwGemeente(f, bulkZon);
    uitkomsten.push(r);
    const velden = r.profiel?.dekking?.velden_gevuld ?? 0;

    let bewaard = '(droog)';
    if (!r.ok) {
      bewaard = `overgeslagen: ${r.waarom || r.agg_waarom}`;
    } else if (!r.telling_ok) {
      bewaard = `NIET bewaard: geen pandtelling (${String(r.agg_waarom || r.agg_status).slice(0, 60)})`;
    } else if (!DROOG && r.profiel) {
      const b = bewaar(r.profiel);
      bewaard = b.ok ? 'bewaard' : `NIET bewaard: ${b.waarom}`;
    }

    console.log(`  ${String(i + 1).padStart(4)}/${doel.length}  ${r.code} ${String(r.naam || '').padEnd(26)} `
      + `panden ${String(r.panden ?? '—').padStart(7)}  velden ${velden}/9  ${String(r.ms).padStart(6)} ms  ${bewaard}`);

    if (r.telling_ok) {
      opRij = 0;
    } else {
      opRij += 1;
      if (opRij >= MAX_OP_RIJ) {
        gestopt = `${opRij} tellingen op rij mislukt; de bron of dit proces is niet in orde. `
          + 'Draai opnieuw in een VERS proces — gemeten: dezelfde gemeente lukt dan wel.';
        console.log('');
        console.log(`GESTOPT   ${gestopt}`);
        break;
      }
    }
  }

  if (!DROOG) {
    const idx = bouwIndex();
    const bi = bewaarIndex(idx);
    console.log(`INDEX     ${bi.ok ? bi.pad : `niet geschreven: ${bi.waarom}`}`);
  }

  const geslaagd = uitkomsten.filter((r) => r.ok && r.telling_ok).length;
  const ms = uitkomsten.reduce((a, r) => a + (r.ms || 0), 0);
  console.log('');
  console.log(`GEBOUWD   ${geslaagd} van ${doel.length} MET pandtelling`
    + `${uitkomsten.length < doel.length ? ` (${doel.length - uitkomsten.length} niet geprobeerd)` : ''}`);
  console.log(`VERZOEKEN bouwlaag ${teller.verzoeken} (grenzen ${g.verzoeken} apart geteld)`);
  console.log(`TIJD      ${Math.round(ms / 100) / 10} s aan tellingen`);
  const mislukt = uitkomsten.filter((x) => !x.ok || !x.telling_ok);
  if (mislukt.length) {
    console.log(`NIET GEBOUWD (${mislukt.length}):`);
    for (const r of mislukt.slice(0, 20)) {
      console.log(`  ${r.code} — ${r.waarom || r.agg_waarom || 'geen pandtelling, geen reden gegeven'}`);
    }
    if (mislukt.length > 20) console.log(`  … en nog ${mislukt.length - 20}`);
  }
  if (gestopt) process.exitCode = 1;
  })();
}
