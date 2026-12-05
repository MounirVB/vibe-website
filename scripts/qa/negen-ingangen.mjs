#!/usr/bin/env node
/* ============================================================================
   DE NEGEN COMMERCIËLE INGANGEN, END-TO-END OVER DE GEÏNTEGREERDE OPSTELLING
   ----------------------------------------------------------------------------
     node scripts/qa/negen-ingangen.mjs [--poort 4480] [--ingang /netcongestie]
                                        [--json] [--geen-ledger]

   WAAROM DIT BESTAAT. `scripts/qa/negen-oplossingen.mjs` (§18) meet of de
   SCHAKELS van de negen oplossingspagina's er zijn en op elkaar passen; zij
   draait geen server. `scripts/demonstratie.mjs` (§76) doorloopt de hele keten
   wél, maar langs VIER KLANTTYPEN — en die vier raken samen één van de negen
   ingangen. Acht ingangen waren dus nooit end-to-end doorlopen, en dat is
   precies wat §18 vraagt.

   Dit harnas doorloopt ALLE NEGEN, elk over de draaiende opstelling van
   `scripts/dev-server.mjs` — de statische site, de API, de uitgifteroute en
   het beheerscherm op één poort. Per ingang per stap wordt de uitkomst
   vastgelegd, met het bewijs erbij.

   ────────────────────── DE REISURL KOMT UIT EEN REGISTER ────────────────────
   Niet uit een lijst hier. Twee bronnen, in deze volgorde:

     1. DE PAGINA ZELF. Vijf van de negen dragen een `a[data-conversie]` naar
        `/aanvraag` met `van=` en `rapportagetype=`. Die knop wordt gekozen met
        `kiesConversieknop()` uit `scripts/browsertest/conversiekeuze.mjs` —
        dezelfde functie die de browserreis gebruikt, zodat er geen tweede
        definitie van "de knop die een bezoeker volgt" ontstaat.
     2. DE CONVERSIEMATRIX. De andere vier dragen een Calendly-knop, en
        `integreer-conversie.mjs` laat die met opzet staan: "een bewuste
        commerciële keuze; vervangen door een formulier is een besluit voor
        directie". `data/seo/conversie-integratie.json` houdt voor diezelfde
        pagina's het veld `zouZijn` bij: de volledige /aanvraag-URL die zij
        zouden hebben. Dat is de reis die er WEL is, en zij staat vastgelegd —
        zij wordt hier dus gelezen en niet verzonnen.

   EN DE GRENS WORDT GEMETEN EN NIET AANGENOMEN: per Calendly-knop wordt
   nagekeken of haar href een herkomstparameter draagt. Draagt zij die niet,
   dan is de omzet uit die ingang niet langs de pagina te herleiden — ook niet
   nadat dit harnas de reis heeft doorlopen, want het harnas zet de herkomst
   dan ZELF. Dat verschil staat per ingang in de uitvoer als `herkomst_bron`.

   ──────────────────────── WAT SYNTHETISCH IS, EN WAT NIET ───────────────────
   DE ADRESSEN ZIJN ECHT en komen uit de Basisregistratie; dat moet, want de
   keten meet op het pand. DE CONTACTGEGEVENS zijn verzonnen en staan op
   `.invalid` (RFC 2606, kan niet bestaan). DE GEGEVENS VAN NIVEAU 2 zijn
   SYNTHETISCH — jaarnota, kwartierdata en transportvermogen heeft alleen de
   klant — en DE PRIJZEN zijn projectprijzen van dit harnas en geen prijzen van
   Vibe Energy.

   MAIL EN CRM STAAN IN TESTMODUS. Nul berichten naar buiten, nul echte
   CRM-records; `scripts/dev-server.mjs` dwingt dat af en dit harnas zet het er
   nog een keer bovenop.

   ────────────────────────── DE LEDGER EN DE KOPPELING ───────────────────────
   Na een volledige ronde schrijft dit harnas `uitvoer/ingangen/dekking.json`:
   per rapportagetype de gemeten uitkomst van de reis. De §18-poort LEEST dat
   bestand, zodat haar dekkingsvraag de werkelijke dekking meet in plaats van
   alleen de brontekst van `demonstratie.mjs`.

   Het bestand is GEEN voorraad die in de repository staat (zie .gitignore: het
   draagt pandadressen). Zonder bestand valt de poort terug op de demonstratie
   en meldt zij haar dekkingsgat; met bestand leest zij de meting. Die
   koppeling is wat `scripts/qa/test/negen-ingangen.test.mjs` toetst — met
   voorraad en zonder — en niet de inhoud van één ronde.
   ========================================================================== */
import { spawn } from 'node:child_process';
import {
  mkdtempSync, mkdirSync, existsSync, readFileSync, writeFileSync, rmSync,
} from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

import { kiesConversieknop, contextGebreken } from '../browsertest/conversiekeuze.mjs';
/* WIE WEET WAT EEN AFSPRAKENBOEKER TERUGMELDT. Zie `afspraakknoppen()`
   hieronder: dit harnas las `van=` en dat is een parameter die Calendly
   aantoonbaar weggooit. De gemeten waarheid staat op één plek. */
import { herkomstUit } from '../seo/lib/boekingsherkomst.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '../..');

/** Waar de ledger staat die de §18-poort leest. */
export const DEKKINGSBESTAND = 'uitvoer/ingangen/dekking.json';
/** Het volledige journaal van een ronde; naast de ledger en niet erin. */
export const REIZENBESTAND = 'uitvoer/ingangen/reizen.json';

const lees = (pad) => JSON.parse(readFileSync(resolve(WORTEL, pad), 'utf8'));

/* ============================================================================
   DE STAPPEN VAN DE REIS
   ----------------------------------------------------------------------------
   Twaalf, en zij komen uit de opdracht: landingspagina → contextspecifieke CTA
   → adres of gebied → klanttype → rapportage → CRM-TESTlead → commerciële
   kwalificatie → aanvullende gegevens → individuele energieanalyse →
   businesscase → offertevoorbereiding. De aanvraagreis staat er als eigen stap
   bij, want de knop wijst naar een PAGINA en niet naar de API: wie die stap
   weglaat, meet de API en niet de reis.
   ========================================================================== */
export const STAPPEN = Object.freeze([
  ['landingspagina', 'de organische landingspagina van deze ingang'],
  ['contextspecifieke_cta', 'de knop die de reis start, en de context die zij meegeeft'],
  ['aanvraagreis', 'het formulier waar die knop naartoe wijst'],
  ['adres_of_gebied', 'de locatiestap: een pand uit de Basisregistratie of een gebied'],
  ['klanttype', 'vastgoedtype en rol — wie er beslist'],
  ['rapportage', 'de rapportage zelf: modules, PDF, dataversie'],
  ['crm_testlead', 'de lead in de CRM-TESTadapter; nul echte records'],
  ['commerciele_kwalificatie', 'de assen van §11 op die lead'],
  ['aanvullende_gegevens', 'de gegevens die alleen de klant heeft (SYNTHETISCH)'],
  ['individuele_energieanalyse', 'het niveau waarop het dossier na die gegevens uitkomt'],
  ['businesscase', 'de businesscase, met projectprijzen van dit harnas'],
  ['offertevoorbereiding', 'de overdracht naar de offerte, na twee goedkeuringen'],
]);

/** De sleutels van STAPPEN, als grendel op `stap()` — zie daar. */
export const STAPSLEUTELS = Object.freeze(new Set(STAPPEN.map(([s]) => s)));

/* ============================================================================
   DE VIER UITKOMSTEN VAN EEN STAP
   ----------------------------------------------------------------------------
   VIER EN NIET TWEE. `GEWEIGERD_MET_REDEN` is geen storing: het is de poort
   die doet wat zij moet doen, en de reden ernaast is de vervolgstap voor een
   verkoper. `NIET_VAN_TOEPASSING` is iets anders: de stap bestaat voor deze
   ingang niet (een gebiedsrapportage heeft geen pandadres). Alleen `MISLUKT`
   is een defect. Wie die drie samenvoegt, meldt storingen die er niet zijn —
   en dat is in deze repository al drie keer de reden geweest dat een poort
   werd genegeerd.
   ========================================================================== */
export const STAPUITKOMST = Object.freeze({
  GEHAALD: 'GEHAALD',
  GEWEIGERD_MET_REDEN: 'GEWEIGERD_MET_REDEN',
  NIET_VAN_TOEPASSING: 'NIET_VAN_TOEPASSING',
  MISLUKT: 'MISLUKT',
});

/* ============================================================================
   HET KLANTTYPE PER INGANG — MET DE GROND ERBIJ
   ----------------------------------------------------------------------------
   WAAROM DIT HIER STAAT EN NIET IN DE CLASSIFICATIE. Gemeten over
   `data/seo/paginaclassificatie.json`: van de negen oplossingspagina's dragen
   er TWEE een `vastgoedcontext` (/energy-hubs `gebied`,
   /verduurzaming-bedrijfspanden `bedrijfspand`) en dragen er ZEVEN niets. En
   van de negen conversielinks draagt er ÉÉN een `type=`-parameter
   (/verduurzaming-bedrijfspanden) plus één in de matrix (/energy-hubs
   `type=gebied`). Voor de overige zeven kiest de BEZOEKER het vastgoedtype in
   het formulier, en dan moet een harnas dat ook doen.

   Elke keuze draagt daarom `grond`: de h1 of de doelgroep van de pagina zelf.
   Dat is geen meting en het doet ook niet alsof: het is een representatief
   klanttype met een herleidbare reden, net zoals `demonstratie.mjs` er vier
   kiest. `keurKlanttypen()` meet wél wat eroverheen te meten valt — dat het
   vastgoedtype en de rol in de registers bestaan en in de aanvraagreis zijn
   toegestaan, en dat elke kwalificatiesleutel een bestaande vraag is.

   DE ADRESSEN ZIJN OP 5 DECEMBER 2026 GEMETEN tegen
   `POST /api/public/site/adres`: acht van de acht kwamen terug uit de
   Basisregistratie (vijf EXACT, drie AMBIGU met een voorstel). Een adres dat
   niet terugkomt, laat de locatiestap op `MISLUKT` staan en dat is dan ook de
   uitkomst — er wordt geen tweede adres achteraan gestuurd.
   ========================================================================== */
export const KLANTTYPEN = Object.freeze({
  '/systeem-zonnepanelen': {
    vastgoedtype: 'bedrijfspand',
    rol: 'eigenaar',
    locatie: { straat: 'Ratio', huisnummer: 16, plaats: 'Duiven' },
    grond: 'h1 "Een dak levert pas rendement als de opwek ook benut wordt" — de dakeigenaar beslist',
    kwalificatie: { heeft_zonnepanelen: false, meer_eigen_opwek: true },
    piek_kw: 180,
  },
  '/systeem-energieopslag': {
    vastgoedtype: 'bedrijfspand',
    rol: 'eigenaar',
    locatie: { straat: 'Hazenweg', huisnummer: 61, plaats: 'Hengelo' },
    grond: 'h1 "Batterijopslag die capaciteit vrijspeelt op uw eigen aansluiting" — één eigen aansluiting',
    kwalificatie: { heeft_zonnepanelen: false, netbeperking: true },
    piek_kw: 240,
  },
  '/netcongestie': {
    vastgoedtype: 'kantoorpand',
    rol: 'eigenaar',
    locatie: { straat: 'Utrechtseweg', huisnummer: 310, plaats: 'Arnhem' },
    grond: 'doelgroep in de classificatie: "bedrijven met een eigen zakelijke aansluiting"',
    kwalificatie: { heeft_zonnepanelen: false, netbeperking: true },
    piek_kw: 310,
  },
  '/vibe-control': {
    vastgoedtype: 'kantoorpand',
    rol: 'eigenaar',
    locatie: { straat: 'Westblaak', huisnummer: 180, plaats: 'Rotterdam' },
    grond: 'h1 "Eén systeem. Volledige controle." — orkestratie op één locatie',
    kwalificatie: { heeft_zonnepanelen: false, minder_netafhankelijk: true },
    piek_kw: 150,
  },
  '/microgrids': {
    vastgoedtype: 'industrie',
    rol: 'eigenaar',
    locatie: { straat: 'Schouwburgring', huisnummer: 1, plaats: 'Tilburg' },
    grond: 'h1 "Losse assets naast elkaar. Of één systeem dat zichzelf in balans houdt." — assets op één terrein',
    kwalificatie: { heeft_zonnepanelen: false, continuiteit_belangrijk: true },
    piek_kw: 420,
  },
  '/systeem-laadpalen': {
    vastgoedtype: 'logistiek',
    rol: 'eigenaar',
    locatie: { straat: 'Havenstraat', huisnummer: 1, plaats: 'Zaandam' },
    grond: 'doelgroep in de classificatie: "transportbedrijven en wagenparkbeheerders"',
    kwalificatie: { heeft_zonnepanelen: false, elektrificatie_wagenpark: true },
    piek_kw: 260,
  },
  '/laadplein': {
    vastgoedtype: 'bedrijfspand',
    rol: 'eigenaar',
    locatie: { straat: 'Hogeweyselaan', huisnummer: 227, plaats: 'Weesp' },
    grond: 'h1 "Meer laadpunten op uw terrein, binnen dezelfde aansluiting" — eigen terrein, eigen aansluiting',
    kwalificatie: { heeft_zonnepanelen: false, elektrificatie_wagenpark: true },
    piek_kw: 200,
  },
  '/verduurzaming-bedrijfspanden': {
    vastgoedtype: 'bedrijfspand',
    rol: 'eigenaar',
    locatie: { straat: 'Burchtstraat', huisnummer: 1, plaats: 'Nijmegen' },
    grond: 'de conversieknop van deze pagina draagt zelf `type=bedrijfspand`',
    kwalificatie: { heeft_zonnepanelen: false, energiekosten_verlagen: true },
    piek_kw: 120,
  },
  '/energy-hubs': {
    vastgoedtype: 'bedrijventerrein',
    rol: 'parkmanager',
    locatie: { gemeente: 'Arnhem' },
    grond: 'vastgoedcontext_entiteit `gebied` in de classificatie, en `type=gebied` in de conversiematrix; '
      + 'h1 "Eén energiecentrale voor meerdere gebouwen"',
    kwalificatie: { collectief_onderzoeken: true },
    /* DE COLLECTIEVE AANSLUITING, en niet die van één pand. Een energy hub is
       volgens de pagina "één energiecentrale voor meerdere gebouwen"; het
       vermogen hieronder is dus de GEZAMENLIJKE piek en geen uitspraak over
       een individuele aansluiting (§11). Hij staat er omdat zonder
       niveau-2-gegevens de businesscase wordt geweigerd op "u hebt niets
       aangeleverd" — en dat is een weigering over het HARNAS en niet over de
       ingang. Met gegevens meet de reis de echte grens van deze ingang. */
    piek_kw: 900,
  },
});

/* DE GEGEVENS VAN NIVEAU 2, SYNTHETISCH, PER VASTGOEDTYPE GESCHAALD.
   Vijf sleutels, dezelfde vijf die `demonstratie.mjs` aanlevert, want dat zijn
   de sleutels die `NIVEAUVEREISTEN[2]` en `[3]` ontsluiten. De GETALLEN zijn
   geschaald naar de omvang van het klanttype, zodat negen reizen geen negen
   keer hetzelfde bedrag opleveren — een harnas waarin elke ingang hetzelfde
   antwoord geeft, is niet van een harnas te onderscheiden dat niets meet. */
export function niveau2Voor(klant) {
  if (klant.piek_kw === null) return [];
  const piek = klant.piek_kw;
  const jaar = Math.round(piek * 1600);
  return [
    ['aansluiting', piek > 300 ? 'grootverbruik_tot_1750kVA' : piek > 200 ? '3x80A' : '3x63A'],
    ['transportvermogen_kw', Math.round(piek * 0.8)],
    ['jaarverbruik_kwh', jaar],
    ['energiefacturen', { naam: 'jaarnota.pdf', bytes: 210000 }],
    ['kwartierdata', { naam: 'kwartier.csv', bytes: 1800000, regels: 35040 }],
  ];
}

/* De projectprijzen van dit harnas — identiek aan die van `demonstratie.mjs`,
   en om dezelfde reden: het prijsregister van Vibe Energy is niet vastgesteld,
   `projectregister()` vult alleen posten die op ONTBREEKT staan, en elke prijs
   hieronder is een projectprijs van deze meting. */
export const PROJECTPRIJZEN = Object.freeze({
  pv_investering_per_kwp: 620,
  onderhoud_pv_per_kwp_per_jaar: 9,
  verzekering_deel_van_investering_per_jaar: 0.004,
  elektriciteitstarief_afname_per_kwh: 0.19,
  teruglevertarief_per_kwh: 0.05,
  batterij_investering_per_kwh: 410,
  ems_investering_per_locatie: 8500,
  monitoring_per_locatie_per_jaar: 480,
});

/* ============================================================================
   DE NEGEN INGANGEN — UIT DE CLASSIFICATIE, GEKOPPELD AAN DE KLANTTYPEN
   ----------------------------------------------------------------------------
   DE LIJST KOMT UIT `data/seo/paginaclassificatie.json`, dezelfde bron die de
   §18-poort gebruikt. Komt er een oplossingspagina bij, dan STRANDT dit harnas
   met een reden in plaats van haar stil over te slaan — want een harnas dat
   negen ingangen belooft en er acht doorloopt, is erger dan geen harnas.
   ========================================================================== */
export function ingangen({ klanttypen = KLANTTYPEN } = {}) {
  const k = lees('data/seo/paginaclassificatie.json');
  const lijst = k.paginas
    .filter((p) => p.paginatype === 'oplossing')
    .map((p) => ({
      url: p.url,
      route: p.url.replace(/^\//, ''),
      bestand: `${p.url.replace(/^\//, '')}.html`,
      rapportagetype: p.rapportagetype ?? null,
      vastgoedcontext: p.vastgoedcontext ?? null,
      h1: p.h1 ?? null,
      doelgroep: p.doelgroep ?? null,
    }))
    .sort((a, b) => a.url.localeCompare(b.url));

  const zonder = lijst.filter((o) => !klanttypen[o.url]).map((o) => o.url);
  const over = Object.keys(klanttypen).filter((u) => !lijst.some((o) => o.url === u));
  if (zonder.length || over.length) {
    throw new Error(
      'de klanttypetabel van dit harnas loopt niet gelijk met de classificatie. '
      + `Zonder klanttype: ${zonder.join(', ') || 'geen'}. `
      + `Een klanttype voor een pagina die geen oplossing (meer) is: ${over.join(', ') || 'geen'}. `
      + 'Werk KLANTTYPEN bij MET een grond uit de pagina zelf; een reis zonder klanttype is geen reis.',
    );
  }
  return lijst.map((o) => ({ ...o, klant: klanttypen[o.url] }));
}

/* ============================================================================
   KEUR DE KLANTTYPETABEL TEGEN DE REGISTERS
   ----------------------------------------------------------------------------
   Het KIEZEN van een klanttype is een keuze; dat de keuze BESTAAT is een
   meting. Deze functie doet het tweede: elk vastgoedtype staat in
   `VASTGOEDTYPEN` en is in de aanvraagreis toegestaan, elke rol staat in
   `ROLLEN`, en elke kwalificatiesleutel is een bestaande vraag. Zonder deze
   keuring zou een tikfout in de tabel pas negen reizen later opvallen, als een
   HTTP 400 die op een netwerkfout lijkt.
   ========================================================================== */
export async function keurKlanttypen({ klanttypen = KLANTTYPEN } = {}) {
  const { VASTGOEDTYPEN, ROLLEN } = await import('../rapport/contracten.mjs');
  const { VRAGEN } = await import('../rapport/kwalificatie.mjs');
  const vraagsleutels = new Set((VRAGEN || []).map((v) => v.sleutel));
  const gebreken = [];
  for (const [url, k] of Object.entries(klanttypen)) {
    const t = VASTGOEDTYPEN[k.vastgoedtype];
    if (!t) gebreken.push(`${url}: vastgoedtype '${k.vastgoedtype}' staat niet in VASTGOEDTYPEN`);
    else if (t.in_aanvraagreis === false) {
      gebreken.push(`${url}: vastgoedtype '${k.vastgoedtype}' is in_aanvraagreis: false — een publieke reis kan hem niet kiezen`);
    }
    if (!ROLLEN[k.rol]) gebreken.push(`${url}: rol '${k.rol}' staat niet in ROLLEN`);
    if (!k.grond || k.grond.length < 25) gebreken.push(`${url}: het klanttype draagt geen grond uit de pagina`);
    for (const s of Object.keys(k.kwalificatie || {})) {
      if (!vraagsleutels.has(s)) gebreken.push(`${url}: kwalificatiesleutel '${s}' is geen bestaande vraag`);
    }
  }
  return { ok: gebreken.length === 0, gebreken, gekeurd: Object.keys(klanttypen).length };
}

/* ============================================================================
   DE CONVERSIEKNOPPEN UIT DE GESERVEERDE HTML
   ----------------------------------------------------------------------------
   Dezelfde afbakening als de browserreis: `a[data-conversie]`, in
   DOCUMENTORDE. De browser doet dat met `querySelectorAll`; hier gebeurt het
   met één reguliere expressie over de HTML die de opstelling teruggaf, en de
   uitkomst gaat daarna door `kiesConversieknop()` — precies dezelfde functie,
   zodat "de knop die een bezoeker volgt" één definitie houdt.
   ========================================================================== */
export function conversieknoppen(html) {
  const uit = [];
  for (const m of String(html).matchAll(/<a\s([^>]*\bdata-conversie=[^>]*)>/g)) {
    const attr = m[1];
    const pak = (naam) => {
      const t = new RegExp(`\\b${naam}="([^"]*)"`).exec(attr);
      return t ? t[1].replace(/&amp;/g, '&') : null;
    };
    uit.push({
      index: uit.length,
      href: pak('href'),
      type: pak('data-conversie'),
      origineel: pak('data-cta-origineel'),
      tekst: pak('data-cta-tekst-origineel'),
    });
  }
  return uit;
}

/* ============================================================================
   DE AFSPRAAKKNOPPEN — EN WAAROM `van=` HIER HET VERKEERDE VELD WAS
   ----------------------------------------------------------------------------
   DEZE MEETREGEL WAS AANTOONBAAR ONJUIST, en dat is op 5 december 2026
   gemeten in Calendly's eigen OpenAPI-schema (gedownload van
   developer.calendly.com/openapi/calendly-api.yaml, HTTP 200, 759.134 bytes).
   Het schema `InviteeTracking`, waarnaar het `Invitee`-object verwijst, draagt
   precies zes velden: utm_campaign, utm_source, utm_medium, utm_content,
   utm_term en salesforce_uuid. `van` staat er NIET bij.

   Deze functie las `van=` en zette daarop `draagt_herkomst: true`. Dat is
   tweemaal fout, en de tweede fout is de duurdere:

     VALS NEGATIEF  een knop met een utm_content die Calendly WEL terugmeldt,
                    werd als "zonder herkomst" gelezen. Na de reparatie van
                    deze ronde geldt dat voor alle veertig afspraakknoppen op
                    de site.
     VALS POSITIEF  een knop met `van=` werd als dragend gelezen, terwijl die
                    parameter in de boeking nooit aankomt. Een poort die groen
                    wordt op een parameter die de dienst weggooit, maakt elke
                    andere uitslag onbetrouwbaar.

   DE WAARHEID WOONT OP ÉÉN PLEK: `draagtHerkomst()` in
   scripts/seo/lib/boekingsherkomst.mjs, met de gemeten bron in zijn kop.
   Deze functie leent hem in plaats van een tweede regel te schrijven.

   DRIETALLIG, want `null` is hier een echte uitkomst: de href is wel absoluut
   en wel naar calendly, maar niet te lezen als URL. "Ik kon het niet lezen" is
   geen bewijs dat er geen herkomst op staat.
   ========================================================================== */
export function afspraakknoppen(html) {
  const uit = [];
  for (const m of String(html).matchAll(/<a\s[^>]*href="(https?:\/\/[^"]*calendly[^"]*)"/g)) {
    const href = m[1].replace(/&amp;/g, '&');
    const h = herkomstUit(href);
    uit.push({
      href,
      draagt_herkomst: h.draagt,
      bronpagina: h.bronpagina,
      campagne: h.campagne,
      rapportagetype: h.rapportagetype,
      /* DE REDEN HOORT ERBIJ. Een `false` zonder grond laat de lezer gokken of
         de parameter ontbreekt of de meting faalde. */
      grond: h.grond,
      /* Parameters die deze dienst aantoonbaar niet terugmeldt. Zij staan hier
         zodat een `van=` op zo'n link opvalt in plaats van stil goed te lijken. */
      vreemde_parameters: h.vreemde_parameters,
    });
  }
  return uit;
}

/* ============================================================================
   DE REISURL — UIT DE PAGINA, OF UIT DE CONVERSIEMATRIX
   ----------------------------------------------------------------------------
   Zie de kop. `herkomst_bron` is het veld dat het verschil vasthoudt:

     PAGINAKNOP              de bezoeker draagt de herkomst zelf mee
     CONVERSIEMATRIX_ZOUZIJN de pagina draagt haar niet; dit harnas gebruikt de
                             vastgelegde `zouZijn`-URL van het directiebesluit

   Een reis langs de tweede bron bewijst dat de KETEN werkt en NIET dat de
   attributie vanaf die pagina sluit. Dat onderscheid hoort in de uitvoer en
   niet in een voetnoot.
   ========================================================================== */
export function reisurl(ingang, html, matrix) {
  const knoppen = conversieknoppen(html);
  const keuze = kiesConversieknop(knoppen);
  const context = contextGebreken(knoppen, 'http://127.0.0.1');
  const afspraken = afspraakknoppen(html);

  if (keuze.ok && keuze.knop?.href) {
    return {
      herkomst_bron: 'PAGINAKNOP',
      url: keuze.knop.href,
      knop: keuze.knop,
      aantal_knoppen: keuze.aantal,
      waarom: keuze.waarom,
      contextgebreken: context.gebreken,
      afspraakknoppen: afspraken,
      uitzondering: null,
    };
  }

  /* ══════════ DE NEVENROUTE — DE TWEEDE BRON, EN ZIJ IS BETER DAN DE DERDE ══
     Toegevoegd op 5 december 2026 bij de samenvoeging. Twee pakketten liepen
     parallel: dit harnas las de pagina (`data-conversie`) en anders de
     `zouZijn` uit de conversiematrix. Het andere pakket gaf de vier
     Calendly-pagina's een NEVENROUTE — een tweede knop naar `/aanvraag` met de
     volledige context — en zette hun matrixstand van BEWUSTE_UITZONDERING naar
     NEVENROUTE_ONGEWIJZIGD. Die nieuwe stand draagt geen `zouZijn`, want er is
     geen hypothetische URL meer: de echte knop staat op de pagina.

     Gevolg bij het samenvoegen: vier van de negen ingangen hadden plotseling
     geen reis. Beide kanten waren juist; wat ontbrak was deze derde bron.

     WAAROM `data-conversie-neven` EN NIET `data-conversie`. Die twee namen zijn
     met opzet verschillend. `data-conversie` betekent "dit is de primaire
     aangesloten knop", en `integreer-conversie.mjs` herkent daarmee zijn eigen
     werk; een nevenroute zou dan als primaire aansluiting lezen en de pas zou
     de Calendly-knop alsnog gaan vervangen. De naam scheidt de twee gevallen.

     DEZE BRON IS BETER DAN DE MATRIX en slechter dan de primaire knop. Hij is
     een ECHTE knop op de pagina, dus de reis bestaat werkelijk — maar hij is
     niet de knop die een bezoeker als eerste ziet. Dat onderscheid staat in
     `herkomst_bron` en komt in de uitvoer terecht. */
  const neven = [...html.matchAll(/<a\s+[^>]*href="([^"]*\/aanvraag[^"]*)"[^>]*data-conversie-neven="([^"]*)"[^>]*>/g)]
    .map((m) => ({ href: m[1].replace(/&amp;/g, '&'), type: m[2] }));
  if (neven.length) {
    const eerste = neven[0];
    return {
      herkomst_bron: 'PAGINAKNOP_NEVENROUTE',
      url: eerste.href,
      knop: { href: eerste.href, rapportagetype: eerste.type },
      aantal_knoppen: neven.length,
      waarom: `${keuze.waarom}. Deze pagina draagt een NEVENROUTE: een tweede knop naar /aanvraag `
        + `met rapportagetype ${eerste.type}, naast een primaire knop die een afspraak boekt. De `
        + 'reis bestaat dus werkelijk en wordt langs die nevenroute gelopen; de primaire knop is '
        + 'onaangeroerd en welke van de twee primair hoort te zijn, is een commercieel besluit.',
      contextgebreken: context.gebreken,
      afspraakknoppen: afspraken,
      uitzondering: null,
    };
  }

  const rij = (matrix?.paginas || []).find((p) => p.url === ingang.url) || null;
  if (rij?.uitkomst === 'BEWUSTE_UITZONDERING' && rij.zouZijn) {
    return {
      herkomst_bron: 'CONVERSIEMATRIX_ZOUZIJN',
      url: rij.zouZijn,
      knop: null,
      aantal_knoppen: 0,
      waarom: `${keuze.waarom}. De conversiematrix houdt voor deze pagina de vastgelegde `
        + `zouZijn-URL bij; die wordt gevolgd. Reden van de uitzondering: ${rij.waarom}`,
      contextgebreken: [],
      afspraakknoppen: afspraken,
      uitzondering: rij.waarom,
    };
  }

  return {
    herkomst_bron: null,
    url: null,
    knop: null,
    aantal_knoppen: knoppen.length,
    waarom: `${keuze.waarom}. En de conversiematrix draagt voor ${ingang.url} geen vastgelegde `
      + 'zouZijn-URL, dus er is geen reis om te doorlopen.',
    contextgebreken: context.gebreken,
    afspraakknoppen: afspraken,
    uitzondering: null,
  };
}

/* ============================================================================
   DE DRIE ANDERE REIZEN DIE DE OPDRACHT NOEMT
   ----------------------------------------------------------------------------
   'Klimaat', 'Solar carports' en 'Vastgoedportefeuilles' staan in de opdracht
   als reizen. Of zij een EIGEN INGANG hebben, is een meting en geen aanname —
   en het antwoord mag ook "nee" zijn. Gemeten wordt over twee registers: de
   routelijst (bestaat er een pad voor) en de classificatie (is er een pagina
   met dit onderwerp, en van welk paginatype).

   Een naam die GEEN eigen oplossingspagina heeft, is daarmee geen ingang; dat
   is de uitkomst en er wordt er geen verzonnen.
   ========================================================================== */
export const OVERIGE_REIZEN = Object.freeze([
  { naam: 'Klimaat', woorden: ['klimaat'] },
  { naam: 'Solar carports', woorden: ['carport', 'zonnecarport'] },
  { naam: 'Vastgoedportefeuilles', woorden: ['portefeuille', 'vastgoedportefeuille'] },
]);

export function meetOverigeReizen({ namen = OVERIGE_REIZEN } = {}) {
  const klass = lees('data/seo/paginaclassificatie.json');
  const routes = lees('data/seo/routes.json');
  const routelijst = (Array.isArray(routes) ? routes : routes.routes || [])
    .map((r) => String(typeof r === 'string' ? r : (r.pad || r.url || r.route || '')).toLowerCase());

  return namen.map(({ naam, woorden }) => {
    const inRoute = routelijst.filter((p) => woorden.some((w) => p.includes(w)));
    /* ALLEEN DE VELDEN DIE EEN INGANG BEPALEN: pad, titel, h1 en de primaire
       intentie. Niet de hele pagina — `klimaatinstallaties` staat in de body
       van elf pagina's en dat maakt van geen enkele een klimaatingang. */
    const treffers = klass.paginas.filter((p) => {
      const veld = `${p.url} ${p.titel || ''} ${p.h1 || ''} ${p.intentie_primair || ''}`.toLowerCase();
      return woorden.some((w) => veld.includes(w));
    });
    const oplossingen = treffers.filter((p) => p.paginatype === 'oplossing');
    return {
      naam,
      woorden,
      eigen_ingang: oplossingen.length > 0,
      routes_met_dit_woord: inRoute.length,
      paginas_met_dit_woord: treffers.length,
      oplossingspaginas: oplossingen.map((p) => p.url),
      andere_paginatypen: [...new Set(treffers.map((p) => `${p.url} (${p.paginatype})`))].slice(0, 6),
      rapportagetypen: [...new Set(treffers.map((p) => p.rapportagetype).filter(Boolean))],
      bewijs: `gemeten over ${routelijst.length} routes in data/seo/routes.json en `
        + `${klass.paginas.length} pagina's in data/seo/paginaclassificatie.json, op pad, titel, h1 en `
        + 'primaire intentie',
    };
  });
}

/* ============================================================================
   DE DEKKING DIE DIT HARNAS HEEFT GEMETEN
   ----------------------------------------------------------------------------
   `leesDekking()` is de lezer die de §18-poort gebruikt. Zij geeft een Map op
   RAPPORTAGETYPE, want dat is de sleutel waarop §18 haar dekkingsvraag stelt.

   TWEE INGANGEN KUNNEN HETZELFDE TYPE DRAGEN (/microgrids en /vibe-control
   dragen beide `ems-verkenning`; /laadplein en /systeem-laadpalen beide
   `laadpleinanalyse`). Dan wint de VERSTE doorloop, dezelfde regel die
   `demonstratiedekking()` gebruikt — en de andere ingang blijft in `ingangen`
   staan, zodat de uitvoer kan laten zien wie er heeft gelopen.

   DE LEDGER KAN VEROUDEREN, en dat wordt GEMETEN en niet gehoopt: elke rij
   draagt de ingang-URL en het rapportagetype van het moment van meten. Wijkt
   het rapportagetype van de classificatie daar nu van af, dan is de rij
   VEROUDERD en telt zij niet mee. Een ledger die stil dekking belooft voor een
   pagina die inmiddels een ander product draagt, is erger dan geen ledger.
   ========================================================================== */
export function leesDekking({ bestand = DEKKINGSBESTAND, wortel = WORTEL } = {}) {
  const uit = new Map();
  /* PER INGANG ÉN PER TYPE, en dat is geen dubbeling. §18 stelt haar vraag per
     PAGINA; twee pagina's kunnen hetzelfde type dragen. Een lezer die alleen
     per type teruggeeft, antwoordt /systeem-laadpalen met de reis van
     /laadplein — hetzelfde product, maar een andere ingang en een ander adres.
     Met beide kaarten krijgt elke pagina haar EIGEN reis als die er is, en
     anders de verste reis op haar type. */
  const perIngang = new Map();
  const vervallen = [];
  const leeg = {
    aanwezig: false, bestand: null, gemeten_op: null, dekking: uit, perIngang, vervallen,
  };
  if (!bestand) return leeg;
  const pad = resolve(wortel, bestand);
  if (!existsSync(pad)) return { ...leeg, bestand: pad };

  let doc;
  try { doc = JSON.parse(readFileSync(pad, 'utf8')); } catch (e) {
    return { ...leeg, bestand: pad, onleesbaar: e.message };
  }

  /* De classificatie van NU, als ijkpunt tegen een verouderde rij. */
  let huidig = new Map();
  try {
    const k = JSON.parse(readFileSync(resolve(wortel, 'data/seo/paginaclassificatie.json'), 'utf8'));
    huidig = new Map(k.paginas.filter((p) => p.paginatype === 'oplossing').map((p) => [p.url, p.rapportagetype ?? null]));
  } catch { /* zonder ijkpunt wordt er niets afgekeurd, en dat staat in de uitkomst */ }

  for (const rij of (doc.ingangen || [])) {
    if (!rij?.rapportagetype) continue;
    if (huidig.size && huidig.has(rij.url) && huidig.get(rij.url) !== rij.rapportagetype) {
      vervallen.push({
        url: rij.url, gemeten_als: rij.rapportagetype, nu: huidig.get(rij.url),
        waarom: 'de classificatie draagt voor deze ingang een ander rapportagetype dan toen de reis '
          + 'werd gelopen; de gemeten uitkomst zegt dus niets over het product dat de pagina nu belooft',
      });
      continue;
    }
    const stand = {
      bron: 'HARNAS',
      ingang: rij.url,
      uitkomst: rij.uitkomst,
      volledig: rij.uitkomst === 'KETEN_VOLLEDIG_DOORLOPEN',
      businesscase: rij.businesscase === true,
      offerte: rij.offerte === true,
      niveau: rij.niveau ?? null,
      herkomst_bron: rij.herkomst_bron ?? null,
      waarom_niet_verder: rij.waarom_niet_verder ?? null,
      gemeten_op: doc.gemeten_op ?? null,
    };
    perIngang.set(rij.url, stand);
    const bestaand = uit.get(rij.rapportagetype);
    if (bestaand && bestaand.uitkomst === 'KETEN_VOLLEDIG_DOORLOPEN') continue;
    uit.set(rij.rapportagetype, stand);
  }
  return {
    aanwezig: true,
    bestand: pad,
    gemeten_op: doc.gemeten_op ?? null,
    dekking: uit,
    perIngang,
    vervallen,
  };
}

/* ============================================================================
   DE OPSTELLING
   ========================================================================== */
function omgeving(opslag) {
  return {
    ...process.env,
    RAPPORT_OPSLAG: opslag,
    MAIL_MODUS: 'test',
    CRM_MODUS: 'test',
    /* Negen reizen vanaf één IP met negen e-mailadressen: de standaardgrenzen
       zijn voor een bezoeker gemaakt en niet voor een harnas. */
    RAPPORT_MAX_PER_IP: '400',
    RAPPORT_MAX_PER_EMAIL: '40',
    RAPPORT_MAX_ADRES_PER_IP: '400',
  };
}

async function wachtTotLuistert(basis, ms = 30000) {
  const eind = Date.now() + ms;
  while (Date.now() < eind) {
    try {
      const a = await fetch(`${basis}/`, { signal: AbortSignal.timeout(2000) });
      if (a.status) return true;
    } catch { /* nog niet */ }
    await new Promise((k) => { setTimeout(k, 200); });
  }
  return false;
}

const AFGEROND = new Set(['GEREED', 'ONVOLDOENDE_DATA', 'MISLUKT']);

function maakHaal(basis) {
  return async function haal(pad, opties = {}) {
    try {
      const a = await fetch(`${basis}${pad}`, { signal: AbortSignal.timeout(60000), ...opties });
      const tekst = await a.text();
      let json = null;
      try { json = JSON.parse(tekst); } catch { /* geen json */ }
      return { status: a.status, json, tekst, bytes: Buffer.byteLength(tekst) };
    } catch (e) {
      return { status: 0, json: null, tekst: '', bytes: 0, fout: e.message };
    }
  };
}

/* ============================================================================
   DE REIS VAN ÉÉN INGANG
   ========================================================================== */
export async function doorloopIngang(ingang, ctx) {
  const { haal, beheerkop, matrix, meld, intenties } = ctx;
  const stappen = [];
  /* BEVINDINGEN ZIJN GEEN DEFECTEN EN GEEN NIETS. Een gemeten feit dat de reis
     niet tegenhoudt en ook niet is opgelost — een Calendly-knop zonder
     herkomstparameter, een rapportagetype dat de intentielaag niet kent —
     hoort in de uitvoer en niet in een commentaar. */
  const bevindingen = [];
  /* De modulestanden van de rapportage van DEZE reis. Zij staan hier en niet
     alleen in de stap, omdat de ronde ze na afloop over de negen reizen
     vergelijkt — zie `moduleverschillen()`. */
  let modulestanden = [];
  const stap = (sleutel, uitkomst, bewijs, extra = {}) => {
    /* EEN STAP DIE NIET IN `STAPPEN` STAAT, IS GEEN STAP. Zonder deze grendel
       zou een tikfout in een sleutel stil in de uitvoer en in de ledger landen
       zonder dat enige tabel hem kent — en dan belooft dit harnas twaalf
       stappen en legt het er elf vast. Hetzelfde voor een uitkomst buiten de
       vier: `STAPUITKOMST` bestaat juist om een weigering van een storing te
       onderscheiden, en een vijfde waarde zou aan beide kanten wegvallen. */
    if (!STAPSLEUTELS.has(sleutel)) {
      throw new Error(`stap '${sleutel}' staat niet in STAPPEN; voeg hem daar toe met een beschrijving`);
    }
    if (!Object.values(STAPUITKOMST).includes(uitkomst)) {
      throw new Error(`stap '${sleutel}' kreeg uitkomst '${uitkomst}', en die staat niet in STAPUITKOMST`);
    }
    const nr = stappen.length + 1;
    const rij = { nr, sleutel, uitkomst, bewijs, ...extra };
    stappen.push(rij);
    meld(`    ${String(nr).padStart(2)} ${sleutel.padEnd(28)} ${uitkomst}`);
    meld(`       ${bewijs}`);
    return rij;
  };
  const klaar = (uitkomst, extra = {}) => ({
    url: ingang.url,
    rapportagetype: ingang.rapportagetype,
    klanttype: `${ingang.klant.vastgoedtype}/${ingang.klant.rol}`,
    klanttype_grond: ingang.klant.grond,
    stappen,
    bevindingen,
    modules: modulestanden,
    uitkomst,
    ...extra,
  });

  /* 1 · DE LANDINGSPAGINA, uit de draaiende opstelling en niet van schijf. */
  const pagina = await haal(ingang.url);
  if (pagina.status !== 200) {
    stap('landingspagina', STAPUITKOMST.MISLUKT,
      `${ingang.url} gaf HTTP ${pagina.status}${pagina.fout ? ` (${pagina.fout})` : ''}`);
    return klaar('GESTRAND', { gestrand: `de landingspagina gaf HTTP ${pagina.status}` });
  }
  stap('landingspagina', STAPUITKOMST.GEHAALD,
    `${ingang.url} → HTTP 200, ${pagina.bytes} bytes, rapportagetype ${ingang.rapportagetype}`);

  /* 2 · DE CONTEXTSPECIFIEKE CTA. */
  const reis = reisurl(ingang, pagina.tekst, matrix);
  if (!reis.url) {
    stap('contextspecifieke_cta', STAPUITKOMST.MISLUKT, reis.waarom, { herkomst_bron: null });
    return klaar('GESTRAND', { gestrand: 'er is geen reis vanaf deze ingang', waarom_niet_verder: reis.waarom });
  }
  /* `=== false` EN NIET `!a.draagt_herkomst`. Het veld is drietallig sinds de
     meetregel uit lib/boekingsherkomst.mjs komt; met `!` zou `null` — niet te
     lezen — als "zonder herkomst" worden geteld, en dat is een gat melden waar
     een onbekende staat. */
  const afspraakZonderHerkomst = reis.afspraakknoppen.filter((a) => a.draagt_herkomst === false).length;
  if (reis.herkomst_bron !== 'PAGINAKNOP') {
    bevindingen.push({
      soort: 'HERKOMST_NIET_DOOR_DE_PAGINA',
      wat: `de ${reis.afspraakknoppen.length} afspraakknop(pen) van ${ingang.url} dragen `
        + `${afspraakZonderHerkomst === reis.afspraakknoppen.length ? 'geen van alle' : `${afspraakZonderHerkomst} keer geen`} `
        + 'herkomstparameter; de omzet uit deze ingang is langs die knop niet aan de pagina toe te '
        + 'rekenen. Dit harnas volgt de vastgelegde zouZijn-URL van de conversiematrix en zet de '
        + 'herkomst dus ZELF — de reis bewijst dat de keten werkt en niet dat de attributie sluit.',
      waarom_blijft_het_zo: reis.uitzondering,
    });
  }
  stap('contextspecifieke_cta',
    reis.herkomst_bron === 'PAGINAKNOP' ? STAPUITKOMST.GEHAALD : STAPUITKOMST.GEWEIGERD_MET_REDEN,
    `${reis.herkomst_bron} → ${reis.url.slice(0, 120)}`
    + (reis.contextgebreken.length ? ` · ${reis.contextgebreken.length} knop(pen) missen context` : '')
    + (reis.afspraakknoppen.length
      ? ` · ${reis.afspraakknoppen.length} afspraakknop(pen), waarvan ${afspraakZonderHerkomst} ZONDER herkomstparameter`
      : ''),
    {
      herkomst_bron: reis.herkomst_bron,
      waarom: reis.waarom,
      uitzondering: reis.uitzondering,
      afspraakknoppen_zonder_herkomst: afspraakZonderHerkomst,
    });

  /* 3 · DE AANVRAAGREIS waar die knop naartoe wijst. */
  const reisPad = reis.url.startsWith('/') ? reis.url : `/${reis.url}`;
  const formulier = await haal(reisPad);
  const params = new URL(reisPad, 'http://127.0.0.1').searchParams;
  if (formulier.status !== 200) {
    stap('aanvraagreis', STAPUITKOMST.MISLUKT, `${reisPad} gaf HTTP ${formulier.status}`);
    return klaar('GESTRAND', { gestrand: `de aanvraagreis gaf HTTP ${formulier.status}` });
  }
  stap('aanvraagreis', STAPUITKOMST.GEHAALD,
    `${reisPad.split('?')[0]} → HTTP 200, ${formulier.bytes} bytes; de URL draagt `
    + `${[...params.keys()].join(', ')}`);

  /* 4 · ADRES OF GEBIED. */
  const klant = ingang.klant;
  let locatie = { ...klant.locatie };
  if (klant.locatie.straat) {
    const a = await haal('/api/public/site/adres', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(klant.locatie),
    });
    const treffer = a.json?.treffer || a.json?.voorstel || null;
    if (!treffer) {
      stap('adres_of_gebied', STAPUITKOMST.MISLUKT,
        `${klant.locatie.straat} ${klant.locatie.huisnummer}, ${klant.locatie.plaats} → `
        + `${a.json?.uitkomst || `HTTP ${a.status}`}: ${a.json?.waarom || 'geen treffer'}`);
      return klaar('GESTRAND', { gestrand: 'het adres kwam niet terug uit de Basisregistratie' });
    }
    const toev = a.json?.kandidaten?.find((k) => k.vbo_id === treffer.vbo_id)?.toevoeging;
    locatie = { ...klant.locatie, ...treffer, ...(toev ? { toevoeging: toev } : {}) };
    stap('adres_of_gebied', STAPUITKOMST.GEHAALD,
      `${a.json.uitkomst} op ${a.json?.kandidaten?.length ?? 0} kandidaten → vbo ${treffer.vbo_id}, `
      + `${treffer.postcode} ${treffer.plaats} (ECHT adres uit de Basisregistratie)`);
  } else {
    stap('adres_of_gebied', STAPUITKOMST.GEHAALD,
      `gebiedsroute: gemeente ${klant.locatie.gemeente}; deze ingang belooft een gebiedsrapportage en `
      + 'vraagt dus geen pandadres');
  }

  /* 5 · KLANTTYPE. */
  const typeUitUrl = params.get('type');
  stap('klanttype', STAPUITKOMST.GEHAALD,
    `vastgoedtype ${klant.vastgoedtype}, rol ${klant.rol}`
    + (typeUitUrl
      ? ` · de knop draagt zelf type=${typeUitUrl}`
      : ' · de knop draagt GEEN type; de bezoeker kiest het in het formulier, dit harnas dus ook')
    + ` · grond: ${klant.grond}`,
    { type_uit_url: typeUitUrl });

  /* 6 · DE RAPPORTAGE. De herkomst en de intentie komen uit de REISURL en niet
     uit de klanttypetabel: `van` wordt een pad, `rapportagetype` wordt de
     intentie. Dat is de afspraak die `aanvraag/aanvraag.js` uitvoert, en wat
     hier wordt gemeten is het GEVOLG — zie stap 8. */
  const van = params.get('van');
  const herkomstUrl = van ? (van.startsWith('/') ? van : `/${van}`) : null;
  const intentie = params.get('rapportagetype') || null;
  const merk = `ingang-${ingang.route.replace(/[^a-z0-9]+/gi, '-')}-${Date.now().toString(36)}`;
  const aanvraag = await haal('/api/public/site/rapport', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'Idempotency-Key': merk },
    body: JSON.stringify({
      ...locatie,
      vastgoedtype: klant.vastgoedtype,
      rol: klant.rol,
      naam: 'Negen ingangen (synthetisch)',
      email: `${merk}@voorbeeld.invalid`,
      organisatie: 'Vibe Energy — harnas negen ingangen',
      ...(herkomstUrl ? { herkomst_url: herkomstUrl } : {}),
      campagne: 'negen-ingangen',
      ...(intentie ? { intentie } : {}),
      ...(klant.kwalificatie ? { kwalificatie: klant.kwalificatie } : {}),
    }),
  });
  const id = aanvraag.json?.rapport_id || null;
  if (!id) {
    stap('rapportage', STAPUITKOMST.MISLUKT,
      `de aanvraag werd geweigerd: HTTP ${aanvraag.status} — `
      + `${aanvraag.json?.fout || aanvraag.tekst.slice(0, 160)}`);
    return klaar('GESTRAND', { gestrand: 'de aanvraag werd niet aangenomen' });
  }

  let publiek = null;
  const eind = Date.now() + ctx.geduldMs;
  while (Date.now() < eind) {
    publiek = await haal(`/api/public/site/rapport/${id}`);
    if (AFGEROND.has(publiek.json?.status)) break;
    await new Promise((k) => { setTimeout(k, 1000); });
  }
  const intern = await haal(`/api/intern/beheer/rapportage/${id}`, { headers: beheerkop });
  const meta = intern.json?.rapportage || null;
  const modules = meta?.modules || [];
  const gereed = modules.filter((m) => m.status === 'GEREED').length;
  if (publiek.json?.status !== 'GEREED') {
    stap('rapportage', STAPUITKOMST.GEWEIGERD_MET_REDEN,
      `status ${publiek.json?.status || 'onbekend'}: ${meta?.waarom || publiek.json?.waarom || 'geen reden vastgelegd'}`,
      { rapport_id: id });
    return klaar('GESTOPT_MET_REDEN', {
      rapport_id: id,
      waarom_niet_verder: `de rapportage kwam uit op ${publiek.json?.status}: `
        + `${meta?.waarom || publiek.json?.waarom || 'geen reden vastgelegd'}`,
    });
  }
  modulestanden = modules.map((m) => ({ sleutel: m.sleutel, status: m.status }));
  stap('rapportage', STAPUITKOMST.GEHAALD,
    `GEREED — ${modules.length} modules, ${gereed} gereed; PDF ${meta?.pdf_bytes ?? '—'} bytes in `
    + `${meta?.duur_ms ?? '—'} ms; dataversie ${meta?.dataversie || '—'}; titel "${meta?.titel || '—'}"`,
    { rapport_id: id, modules: modules.map((m) => `${m.sleutel}=${m.status}`) });

  /* 7 · DE CRM-TESTLEAD. */
  const adapters = await haal('/api/intern/rapportage/testadapters', { headers: beheerkop });
  const bevestigd = (adapters.json?.crm || []).filter((l) => l?.uitkomst?.ok === true);
  const lead = bevestigd.find((l) => l.rapport_id === id) || null;
  const afgekeurd = (adapters.json?.afgekeurd || []).filter((a) => a.rapport_id === id);
  if (!lead) {
    stap('crm_testlead', STAPUITKOMST.MISLUKT,
      afgekeurd.length
        ? `geen bevestigde lead; ${afgekeurd.length} poging(en) afgekeurd — ${afgekeurd.slice(-1)[0].waarom}`
        : `geen bevestigde lead voor rapport ${id} tussen de ${bevestigd.length} bevestigde registraties`);
    return klaar('GESTRAND', { rapport_id: id, gestrand: 'er kwam geen bevestigde CRM-testlead' });
  }
  const verzonden = (adapters.json?.mail || []).length;
  stap('crm_testlead', STAPUITKOMST.GEHAALD,
    `TESTADAPTER: ${Object.keys(lead.velden || {}).length} velden, ${(lead.signalen || []).length} signalen; `
    + `${verzonden} bericht(en) VASTGELEGD, NUL verzonden; nul echte CRM-records`,
    { lead_velden: Object.keys(lead.velden || {}).length });

  /* 8 · DE COMMERCIËLE KWALIFICATIE, en de attributie die erin hoort te staan.
     DIT IS DE MEETSTAP VAN DE HELE REIS: de knop BELOOFDE een herkomst en een
     rapportagetype; de lead moet ze DRAGEN. Twee onafhankelijk ontstane
     waarden naast elkaar, en geen tweede uitvoering van dezelfde regel. */
  const assen = lead.assen || {};
  const leadHerkomst = lead.velden?.herkomst_url?.waarde ?? null;
  const leadIntentie = assen.klantintentie?.waarde ?? null;
  const assenAantal = Object.keys(assen).length;
  const keuring = keurAttributie({
    herkomstBelofte: herkomstUrl,
    herkomstLead: leadHerkomst,
    intentieBelofte: intentie,
    intentieLead: leadIntentie,
    assenAantal,
    intenties,
  });

  /* DE INTENTIE WORDT TEGEN HET REGISTER GEMETEN EN NIET TEGEN DE KNOP ALLEEN.
     ----------------------------------------------------------------------------
     GEMETEN, EN DIT WAS EERST EEN VALSE ROOD. Dit harnas eiste dat de
     `klantintentie` van de lead gelijk was aan het `rapportagetype` van de knop.
     /verduurzaming-bedrijfspanden strandde daarop: de knop draagt
     `vastgoedenergieanalyse` en de lead `ONBEKEND`.

     Nagemeten in `scripts/rapport/intentie.mjs`: `INTENTIES` kent tien
     sleutels en `vastgoedenergieanalyse` is er geen van. `aanvraag/aanvraag.js`
     zegt daarover met zoveel woorden: "die staan met opzet niet in INTENTIES
     omdat zij geen smalle vraag hebben, en dan is 'geen intentie' het juiste
     antwoord." Mijn eis vroeg de keten dus iets wat het register niet kent.

     De eis is daarom: STAAT het rapportagetype in INTENTIES, dan MOET de lead
     hem dragen — dat is een echte attributiemeting. Staat hij er niet in, dan
     is ONBEKEND het juiste antwoord en wordt dat als BEVINDING vastgelegd: de
     lead van deze ingang draagt geen klantintentie, en dat is iets om te weten
     en geen defect om te melden. */
  const intentieBekend = keuring.intentie_in_register;
  if (!intentieBekend) {
    bevindingen.push({
      soort: 'RAPPORTAGETYPE_BUITEN_INTENTIES',
      wat: `de knop van ${ingang.url} draagt rapportagetype '${intentie}', en dat is geen sleutel in `
        + `INTENTIES (scripts/rapport/intentie.mjs kent ${Object.keys(intenties || {}).length} sleutels). `
        + `De lead draagt daarom klantintentie '${leadIntentie}': de intentielaag sorteert de kansen van `
        + 'deze ingang niet naar de vraag waarmee de bezoeker binnenkwam.',
      waarom_blijft_het_zo: 'aanvraag/aanvraag.js legt vast dat deze typen met opzet buiten INTENTIES '
        + "staan omdat zij geen smalle vraag hebben, en dat 'geen intentie' dan het juiste antwoord is",
    });
  }
  if (!keuring.ok) {
    stap('commerciele_kwalificatie', STAPUITKOMST.MISLUKT,
      `${assenAantal} assen; de knop beloofde van=${herkomstUrl} en rapportagetype=${intentie}, `
      + `de lead draagt herkomst_url=${leadHerkomst} en klantintentie=${leadIntentie}`,
      { assen: Object.keys(assen) });
    return klaar('GESTRAND', {
      rapport_id: id,
      gestrand: 'de context van de knop komt niet terug in de lead; de attributieketen is hier open',
    });
  }
  stap('commerciele_kwalificatie', STAPUITKOMST.GEHAALD,
    `${assenAantal} assen (${Object.keys(assen).join(', ')}); herkomst_url=${leadHerkomst} — gelijk aan `
    + `wat de knop meegaf. klantintentie=${leadIntentie}`
    + (intentieBekend
      ? ` — gelijk aan het rapportagetype van de knop`
      : ` — '${intentie}' staat met opzet niet in INTENTIES, dus ONBEKEND is hier het juiste antwoord`),
    { assen: Object.keys(assen), herkomst_url: leadHerkomst, klantintentie: leadIntentie, intentie_in_register: intentieBekend });

  /* 9 · AANVULLENDE GEGEVENS. */
  const niveau2 = niveau2Voor(klant);
  if (!niveau2.length) {
    stap('aanvullende_gegevens', STAPUITKOMST.NIET_VAN_TOEPASSING,
      'dit klanttype draagt geen piekvermogen en daarmee geen synthetische niveau-2-gegevens; '
      + 'een gebiedsrapportage gaat niet over één aansluiting (§11)');
  } else {
    const uitnodiging = await haal(`/api/intern/beheer/niveaus/${id}/verzet`, {
      method: 'POST',
      headers: beheerkop,
      body: JSON.stringify({ naar: 'UITGENODIGD_VOOR_GEGEVENS', waarom: 'harnas negen ingangen', door: 'het harnas' }),
    });
    let geleverd = 0;
    const geweigerd = [];
    for (const [sleutel, waarde] of niveau2) {
      const r = await haal(`/api/intern/beheer/niveaus/${id}/gegeven`, {
        method: 'POST', headers: beheerkop,
        body: JSON.stringify({ sleutel, waarde, door: 'de aanvrager (SYNTHETISCH)' }),
      });
      if (r.status === 200) geleverd += 1;
      else geweigerd.push(`${sleutel}: HTTP ${r.status} ${r.json?.waarom || r.json?.fout || ''}`);
    }
    await haal(`/api/intern/beheer/niveaus/${id}/verzet`, {
      method: 'POST', headers: beheerkop,
      body: JSON.stringify({ naar: 'GEGEVENS_ONTVANGEN', door: 'het harnas' }),
    });
    const stand = await haal(`/api/intern/beheer/niveaus/${id}`, { headers: beheerkop });
    stap('aanvullende_gegevens',
      geleverd === niveau2.length ? STAPUITKOMST.GEHAALD : STAPUITKOMST.MISLUKT,
      `${geleverd}/${niveau2.length} aangeleverd (SYNTHETISCH); uitnodiging HTTP ${uitnodiging.status}; `
      + `voortgang: ${stand.json?.stand?.voortgang?.tekst || '—'}`
      + (geweigerd.length ? ` · geweigerd: ${geweigerd.join(' | ')}` : ''),
      { geleverd, van: niveau2.length });
  }

  /* 10 · DE INDIVIDUELE ENERGIEANALYSE. */
  await haal(`/api/intern/beheer/niveaus/${id}/verzet`, {
    method: 'POST', headers: beheerkop,
    body: JSON.stringify({ naar: 'ANALYSE_GEREED', door: 'het harnas' }),
  });
  const naAnalyse = await haal(`/api/intern/beheer/niveaus/${id}`, { headers: beheerkop });
  const niveau = naAnalyse.json?.stand?.niveau ?? null;
  stap('individuele_energieanalyse',
    niveau === null ? STAPUITKOMST.MISLUKT : STAPUITKOMST.GEHAALD,
    `niveau ${niveau ?? '—'} — ${naAnalyse.json?.stand?.niveaulabel || '—'}; `
    + `gesprek ${naAnalyse.json?.stand?.gesprek || '—'}; nog nodig: `
    + `${(naAnalyse.json?.stand?.nog_nodig || []).map((x) => x.sleutel || x).join(', ') || 'niets'}`,
    { niveau });

  /* 11 · DE BUSINESSCASE. Eerst zonder projectprijzen — dat is de eerlijke
     stand van het prijsregister — en daarna met. */
  const zonderPrijs = await haal(`/api/intern/beheer/niveaus/${id}/businesscase`
    + (klant.piek_kw ? `?piek_kw=${klant.piek_kw}` : ''), { headers: beheerkop });
  const metPrijs = await haal(`/api/intern/beheer/niveaus/${id}/businesscase`, {
    method: 'POST', headers: beheerkop,
    body: JSON.stringify({
      door: 'Harnas negen ingangen (synthetisch)',
      project: `ingang-${ingang.route}`,
      projectprijzen: PROJECTPRIJZEN,
      ...(klant.piek_kw ? { analyse: { piek_kw: klant.piek_kw } } : {}),
    }),
  });
  const bc = metPrijs.json?.businesscase || null;
  if (metPrijs.status !== 200 || !bc) {
    const waarom = metPrijs.json?.waarom || `HTTP ${metPrijs.status}`;
    const nogNodig = (metPrijs.json?.nog_nodig || []).map((x) => x.sleutel || x);
    stap('businesscase', STAPUITKOMST.GEWEIGERD_MET_REDEN,
      `${waarom}${nogNodig.length ? ` · nog nodig: ${nogNodig.join(', ')}` : ''}`,
      { geweigerd: true, nog_nodig: nogNodig });
    stap('offertevoorbereiding', STAPUITKOMST.NIET_VAN_TOEPASSING,
      'een offerte vraagt een bruikbare businesscase (naarOfferteregels in offerte/contract.mjs); '
      + 'zonder businesscase is er niets om over te dragen');
    return klaar('GESTOPT_MET_REDEN', {
      rapport_id: id,
      niveau,
      businesscase: false,
      offerte: false,
      waarom_niet_verder: `de businesscase is GEWEIGERD met een vastgelegde reden: ${waarom}`
        + `${nogNodig.length ? ` (nog nodig: ${nogNodig.join(', ')})` : ''}`,
    });
  }
  stap('businesscase', STAPUITKOMST.GEHAALD,
    `VASTGELEGD op niveau ${bc.niveau} — investering ${bc.investering ?? '—'}, besparing `
    + `${bc.besparing_per_jaar ?? '—'}/jaar, tvt ${bc.terugverdientijd_jaar ?? '—'} jaar, NCW `
    + `${bc.netto_contante_waarde ?? '—'}; prijsbron ${bc.prijsbron || '—'}; ZONDER projectprijzen was `
    + `financieel toonbaar: ${zonderPrijs.json?.businesscase?.financieel?.toonbaar === true ? 'ja' : 'NEE'}`,
    { businesscase: true, prijsbron: bc.prijsbron || null, voorbehouden: (bc.voorbehouden || []).length });

  /* 12 · DE OFFERTEVOORBEREIDING, met de twee menselijke goedkeuringen. */
  for (const soort of ['technisch', 'financieel']) {
    await haal(`/api/intern/beheer/niveaus/${id}/review`, {
      method: 'POST', headers: beheerkop,
      body: JSON.stringify({
        soort,
        door: soort === 'technisch' ? 'T. Techniek (harnas)' : 'F. Financieel (harnas)',
        akkoord: true,
        bevinding: 'binnen de bandbreedte van dit harnas',
      }),
    });
  }
  await haal(`/api/intern/beheer/niveaus/${id}/verzet`, {
    method: 'POST', headers: beheerkop,
    body: JSON.stringify({ naar: 'BUSINESSCASE_GEREED', door: 'het harnas' }),
  });
  const offerte = await haal(`/api/intern/beheer/niveaus/${id}/offerte`, {
    method: 'POST', headers: beheerkop,
    body: JSON.stringify({
      door: 'A. Accountmanager (harnas)',
      deal: { id: `INGANG-${ingang.route}`, naam: `Reis ${ingang.url}` },
      project: `ingang-${ingang.route}`,
      projectprijzen: PROJECTPRIJZEN,
      ...(klant.piek_kw ? { analyse: { piek_kw: klant.piek_kw } } : {}),
    }),
  });
  const o = offerte.json?.overdracht || null;
  if (offerte.status !== 200 || !o) {
    const waarom = offerte.json?.waarom || `HTTP ${offerte.status}`;
    stap('offertevoorbereiding', STAPUITKOMST.GEWEIGERD_MET_REDEN, waarom, { geweigerd: true });
    return klaar('GESTOPT_MET_REDEN', {
      rapport_id: id, niveau, businesscase: true, offerte: false,
      waarom_niet_verder: `de offerte-overdracht is GEWEIGERD met een vastgelegde reden: ${waarom}`,
    });
  }
  stap('offertevoorbereiding', STAPUITKOMST.GEHAALD,
    `OVERDRACHT GEREED — ${o.regels.length} offerteregels, controletotaal ${o.controletotaal_excl ?? '—'}; `
    + `goedkeuring door ${o.goedkeuring?.technisch?.door} en ${o.goedkeuring?.financieel?.door}; `
    + `VERSTUURD: ${offerte.json.verstuurd ? 'ja' : 'nee'} · IN CRM: ${offerte.json.in_crm ? 'ja' : 'nee'}; `
    + `vastgelegde herkomst ${offerte.json.vastgelegd?.herkomst_url || 'ONTBREEKT'}`,
    {
      offerte: true,
      regels: o.regels.length,
      controletotaal_excl: o.controletotaal_excl ?? null,
      vastgelegde_herkomst: offerte.json.vastgelegd?.herkomst_url || null,
    });

  return klaar('KETEN_VOLLEDIG_DOORLOPEN', {
    rapport_id: id, niveau, businesscase: true, offerte: true,
    herkomst_bron: reis.herkomst_bron,
  });
}

/* ============================================================================
   DE ATTRIBUTIEKEURING — DE MEETSTAP VAN DE HELE REIS
   ----------------------------------------------------------------------------
   De knop BELOOFT een herkomst en een rapportagetype; de lead moet ze DRAGEN.
   Twee waarden die onafhankelijk van elkaar zijn ontstaan — de een staat in de
   HTML van de pagina, de ander komt uit `naarLead()` — en hier naast elkaar
   gelegd. Dat is iets anders dan de regel van `aanvraag/aanvraag.js` nog een
   keer uitvoeren: dan zou dit harnas zijn eigen uitkomst goedkeuren.

   DEZE FUNCTIE STAAT APART ZODAT ZIJ TE TOETSEN IS ZONDER SERVER. Zij heeft
   zich één keer vergist en dat is precies de reden: zij eiste de intentie ook
   van typen die `INTENTIES` met opzet niet kent, en strandde daarop op
   /verduurzaming-bedrijfspanden. Zie de toelichting bij `intentie_in_register`.
   ========================================================================== */
export function keurAttributie({
  herkomstBelofte = null, herkomstLead = null,
  intentieBelofte = null, intentieLead = null,
  assenAantal = 0, intenties = {},
} = {}) {
  const herkomstKlopt = herkomstBelofte === null || herkomstLead === herkomstBelofte;
  /* STAAT HET TYPE IN HET REGISTER? `INTENTIES` kent tien sleutels.
     `vastgoedenergieanalyse`, `gebiedsrapportage` en `subsidieverkenning`
     staan er met opzet NIET in — `aanvraag/aanvraag.js` legt vast dat die
     "geen smalle vraag" hebben en dat 'geen intentie' dan het juiste antwoord
     is. Een eis die dat negeert, vraagt de keten iets wat zij niet kan weten. */
  const intentieInRegister = intentieBelofte === null || Boolean(intenties?.[intentieBelofte]);
  const intentieKlopt = intentieBelofte === null || !intentieInRegister
    || intentieLead === intentieBelofte;
  return {
    ok: herkomstKlopt && intentieKlopt && assenAantal > 0,
    herkomst_klopt: herkomstKlopt,
    intentie_klopt: intentieKlopt,
    intentie_in_register: intentieInRegister,
    assen_aanwezig: assenAantal > 0,
  };
}

/* ============================================================================
   WAAROM DE ENE REIS VERDER KOMT DAN DE ANDERE — GEMETEN, NIET BEWEERD
   ----------------------------------------------------------------------------
   Een reis die op niveau 1 blijft staan, krijgt van de niveauroute een
   `nog_nodig`-lijst terug. Die lijst noemt VRAAGVELDEN, en dat is hier
   misleidend: het harnas heeft de vijf kerngegevens wél aangeleverd. Wat
   werkelijk ontbreekt, is iets wat de AANVRAGER niet kan leveren — een module
   van de eerste rapportage die bij deze entiteit niet draait.

   Deze functie meet dat zonder een interne regel na te schrijven: zij
   vergelijkt de GEREDE modules van de reizen die niveau 3 haalden met die van
   de reizen die dat niet haalden. Wat bij ALLE geslaagde reizen gereed is en
   bij een gestrande reis ontbreekt, is de kandidaat-oorzaak — en dat is een
   waarneming over deze ronde, geen bewering over de code.
   ========================================================================== */
export function moduleverschillen(reizen) {
  const gereedVan = (r) => new Set((r.modules || []).filter((m) => m.status === 'GEREED').map((m) => m.sleutel));
  const gehaald = reizen.filter((r) => (r.niveau ?? 0) >= 3 && (r.modules || []).length);
  const niet = reizen.filter((r) => (r.niveau ?? 0) < 3 && (r.modules || []).length);
  if (!gehaald.length || !niet.length) return [];

  /* De modules die bij ELKE geslaagde reis gereed zijn. Niet "bij een van de" —
     dan zou een module die één keer toevallig gereed was de oorzaak heten. */
  let overal = null;
  for (const r of gehaald) {
    const s = gereedVan(r);
    overal = overal === null ? s : new Set([...overal].filter((x) => s.has(x)));
  }
  return niet.map((r) => {
    const eigen = gereedVan(r);
    const mist = [...overal].filter((m) => !eigen.has(m));
    return {
      url: r.url,
      niveau: r.niveau ?? null,
      mist_modules: mist,
      vergeleken_met: gehaald.map((g) => g.url),
      wat: mist.length
        ? `deze reis bleef op niveau ${r.niveau ?? '—'} staan. Van de modules die bij alle `
          + `${gehaald.length} reizen die niveau 3 haalden GEREED zijn, ontbreken hier: ${mist.join(', ')}. `
          + 'De vijf kerngegevens van niveau 2 zijn wél aangeleverd, dus wat hier ontbreekt kan de '
          + 'aanvrager niet leveren — het is een module die bij deze entiteit niet draait.'
        : `deze reis bleef op niveau ${r.niveau ?? '—'} staan terwijl zij dezelfde gerede modules `
          + 'draagt als de reizen die niveau 3 haalden; de oorzaak zit dus niet in de modules.',
    };
  });
}

/* ============================================================================
   ALLE NEGEN, OVER ÉÉN OPSTELLING
   ========================================================================== */
export async function meetAlles({
  poort = 4480, alleen = null, stil = false, geduldMs = 180000, schrijfLedger = true,
} = {}) {
  const basis = `http://127.0.0.1:${poort}`;
  const meld = (s = '') => { if (!stil) console.log(s); };
  const opslag = mkdtempSync(join(tmpdir(), 'vibe-ingangen-'));
  const env = omgeving(opslag);
  const server = spawn('node', ['scripts/dev-server.mjs', '--poort', String(poort)], {
    cwd: WORTEL, env, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverfout = '';
  server.stderr?.on('data', (d) => { serverfout = `${serverfout}${d}`.slice(-4000); });
  server.stdout?.on('data', (d) => { serverfout = `${serverfout}${d}`.slice(-4000); });
  const opruimen = () => { try { server.kill('SIGTERM'); } catch { /* al weg */ } };
  process.on('SIGINT', () => { opruimen(); process.exit(130); });

  try {
    if (!await wachtTotLuistert(basis)) {
      opruimen();
      throw new Error(`de opstelling op ${basis} luistert niet binnen 30 seconden. `
        + `De server zei: ${serverfout.trim().slice(-400) || '(niets)'}`);
    }
    /* IS DE SERVER DIE ANTWOORDT ONZE EIGEN SERVER? Dezelfde controle als in
       `demonstratie.mjs`, en om dezelfde gemeten reden: op een bezette poort
       antwoordt een ander proces, en dan meet dit harnas negen keer niets en
       sluit het met 0 af. De opslagmap is deze ronde vers aangemaakt; alleen
       onze eigen server kent haar naam. */
    const sleutelbestand = join(opslag, 'beheersleutel.txt');
    const tot = Date.now() + 30000;
    while (!existsSync(sleutelbestand) && Date.now() < tot && server.exitCode === null) {
      await new Promise((k) => { setTimeout(k, 200); });
    }
    if (!existsSync(sleutelbestand)) {
      opruimen();
      throw new Error(
        `de opstelling op poort ${poort} is NIET de onze: er antwoordt wel iets, maar onze server `
        + 'heeft zijn beheersleutel niet in de verse opslagmap van deze ronde geschreven. Kies een '
        + `andere --poort. Eigen serverproces: ${server.exitCode === null ? 'draait nog' : `gestopt met code ${server.exitCode}`}. `
        + `De server zei: ${serverfout.trim().slice(-400) || '(niets)'}`,
      );
    }
    const sleutel = readFileSync(sleutelbestand, 'utf8').trim();
    const beheerkop = { 'x-beheer-sleutel': sleutel, 'content-type': 'application/json' };

    const keuring = await keurKlanttypen();
    if (!keuring.ok) {
      opruimen();
      throw new Error(`de klanttypetabel is niet geldig: ${keuring.gebreken.join(' | ')}`);
    }

    const matrix = lees('data/seo/conversie-integratie.json');
    /* HET INTENTIEREGISTER, uit de bron en niet uit een lijst hier; zie de
       toelichting bij stap 8. */
    const { INTENTIES } = await import('../rapport/intentie.mjs');
    const ctx = {
      haal: maakHaal(basis), beheerkop, matrix, meld, geduldMs, intenties: INTENTIES,
    };
    const lijst = ingangen().filter((o) => !alleen || o.url === alleen);

    meld('='.repeat(100));
    meld('DE NEGEN COMMERCIËLE INGANGEN — END-TO-END OVER DE GEÏNTEGREERDE OPSTELLING');
    meld('='.repeat(100));
    meld(`opstelling   ${basis} (website, API, uitgifte en beheer op één poort)`);
    meld(`opslag       ${opslag} (wegwerp, buiten de werkboom)`);
    meld('mail en CRM  TESTMODUS — nul berichten naar buiten, nul echte CRM-records');
    meld(`klanttypen   ${keuring.gekeurd} gekeurd tegen VASTGOEDTYPEN, ROLLEN en de kwalificatievragen`);
    meld('');

    const reizen = [];
    for (const ingang of lijst) {
      meld('-'.repeat(100));
      meld(`INGANG ${ingang.url}  →  ${ingang.rapportagetype}`);
      meld('-'.repeat(100));
      reizen.push(await doorloopIngang(ingang, ctx));
      meld('');
    }

    const overige = meetOverigeReizen();
    const uitkomst = {
      gemeten_op: new Date().toISOString(),
      basis,
      aantal: reizen.length,
      volledig: reizen.filter((r) => r.uitkomst === 'KETEN_VOLLEDIG_DOORLOPEN').length,
      gestopt_met_reden: reizen.filter((r) => r.uitkomst === 'GESTOPT_MET_REDEN').length,
      gestrand: reizen.filter((r) => r.uitkomst === 'GESTRAND').length,
      ingangen: reizen.map((r) => ({
        url: r.url,
        rapportagetype: r.rapportagetype,
        klanttype: r.klanttype,
        klanttype_grond: r.klanttype_grond,
        uitkomst: r.uitkomst,
        herkomst_bron: r.stappen.find((s) => s.sleutel === 'contextspecifieke_cta')?.herkomst_bron ?? null,
        niveau: r.niveau ?? null,
        businesscase: r.businesscase === true,
        offerte: r.offerte === true,
        waarom_niet_verder: r.waarom_niet_verder ?? null,
        gestrand: r.gestrand ?? null,
        bevindingen: r.bevindingen || [],
        stappen: r.stappen.map((s) => ({ nr: s.nr, sleutel: s.sleutel, uitkomst: s.uitkomst, bewijs: s.bewijs })),
      })),
      overige_genoemde_reizen: overige,
    };
    uitkomst.bevindingen = uitkomst.ingangen
      .flatMap((i) => i.bevindingen.map((b) => ({ url: i.url, ...b })));
    for (const v of moduleverschillen(reizen)) {
      uitkomst.bevindingen.push({
        url: v.url,
        soort: 'NIVEAU3_NIET_BEREIKT',
        wat: v.wat,
        waarom_blijft_het_zo: `vergeleken met de reizen die niveau 3 haalden: ${v.vergeleken_met.join(', ')}`,
      });
    }
    uitkomst.moduleverschillen = moduleverschillen(reizen);

    if (schrijfLedger) {
      const ledgerpad = resolve(WORTEL, DEKKINGSBESTAND);
      mkdirSync(dirname(ledgerpad), { recursive: true });
      /* DE LEDGER DRAAGT GEEN ADRES EN GEEN CONTACT. Hij is er voor de
         §18-poort en die stelt haar vraag op rapportagetype; een pandadres in
         een bestand dat een poort leest, is een persoonsgegeven zonder doel. */
      writeFileSync(ledgerpad, `${JSON.stringify({
        _toelichting: 'De gemeten dekking per commerciële ingang. Gegenereerd door '
          + 'scripts/qa/negen-ingangen.mjs en gelezen door scripts/qa/negen-oplossingen.mjs. '
          + 'Draagt met opzet geen adres en geen contactgegeven.',
        gemeten_op: uitkomst.gemeten_op,
        aantal: uitkomst.aantal,
        ingangen: uitkomst.ingangen.map((i) => ({
          url: i.url,
          rapportagetype: i.rapportagetype,
          klanttype: i.klanttype,
          uitkomst: i.uitkomst,
          herkomst_bron: i.herkomst_bron,
          niveau: i.niveau,
          businesscase: i.businesscase,
          offerte: i.offerte,
          waarom_niet_verder: i.waarom_niet_verder,
        })),
      }, null, 2)}\n`);
      const journaalpad = resolve(WORTEL, REIZENBESTAND);
      writeFileSync(journaalpad, `${JSON.stringify(uitkomst, null, 2)}\n`);
      uitkomst.ledger = ledgerpad;
      uitkomst.journaal = journaalpad;
    }
    return uitkomst;
  } finally {
    opruimen();
    try { rmSync(opslag, { recursive: true, force: true }); } catch { /* laat staan */ }
  }
}

/* ================================================================== CLI === */
function regels(r) {
  const uit = [];
  uit.push('='.repeat(100));
  uit.push('SAMENVATTING — DE NEGEN INGANGEN');
  uit.push('='.repeat(100));
  uit.push(`  ${r.volledig} van ${r.aantal} doorlopen tot en met de offertevoorbereiding`);
  uit.push(`  ${r.gestopt_met_reden} gestopt met een VASTGELEGDE reden (een geaccepteerde uitkomst)`);
  uit.push(`  ${r.gestrand} GESTRAND zonder vastgelegde reden (dat is een defect)`);
  uit.push('');
  for (const i of r.ingangen) {
    uit.push(`${i.uitkomst.padEnd(26)} ${i.url.padEnd(31)} ${String(i.rapportagetype).padEnd(23)} `
      + `${i.klanttype.padEnd(26)} ${i.herkomst_bron || '—'}`);
    if (i.waarom_niet_verder) uit.push(`${' '.repeat(27)} stopt: ${i.waarom_niet_verder}`);
    if (i.gestrand) uit.push(`${' '.repeat(27)} GESTRAND: ${i.gestrand}`);
  }
  uit.push('');
  uit.push('-'.repeat(100));
  uit.push(`BEVINDINGEN — ${(r.bevindingen || []).length} gemeten feiten die de reis niet tegenhouden`);
  uit.push('-'.repeat(100));
  if (!(r.bevindingen || []).length) {
    uit.push('  GEEN. Geteld en niet aangenomen: deze lijst is leeg omdat er niets te melden was.');
  }
  for (const b of (r.bevindingen || [])) {
    uit.push(`  ${b.url} · ${b.soort}`);
    uit.push(`      ${b.wat}`);
    if (b.waarom_blijft_het_zo) uit.push(`      vastgelegde grond: ${b.waarom_blijft_het_zo}`);
  }
  uit.push('');
  uit.push('-'.repeat(100));
  uit.push('DE DRIE ANDERE REIZEN DIE DE OPDRACHT NOEMT — BESTAAT ER EEN EIGEN INGANG?');
  uit.push('-'.repeat(100));
  for (const o of r.overige_genoemde_reizen) {
    uit.push(`${o.naam.padEnd(24)} eigen ingang: ${o.eigen_ingang ? 'JA' : 'NEE'}`
      + ` · ${o.routes_met_dit_woord} route(s), ${o.paginas_met_dit_woord} pagina('s) met dit woord in `
      + 'pad, titel, h1 of primaire intentie');
    if (o.andere_paginatypen.length) uit.push(`${' '.repeat(24)} wel: ${o.andere_paginatypen.join(', ')}`);
    if (o.rapportagetypen.length) uit.push(`${' '.repeat(24)} rapportagetypen: ${o.rapportagetypen.join(', ')}`);
  }
  if (r.ledger) {
    uit.push('');
    uit.push(`ledger   ${r.ledger}  (de §18-poort leest dit bestand)`);
    uit.push(`journaal ${r.journaal}`);
  }
  return uit;
}

const DIT_IS_HET_SCRIPT = process.argv[1]
  && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (DIT_IS_HET_SCRIPT) {
  const argv = process.argv.slice(2);
  const vlag = (n, d) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };
  const alsJson = argv.includes('--json');
  const r = await meetAlles({
    poort: Number(vlag('poort', 4480)),
    alleen: vlag('ingang', null),
    stil: alsJson,
    geduldMs: Number(vlag('geduld', 180000)),
    schrijfLedger: !argv.includes('--geen-ledger'),
  });
  if (alsJson) console.log(JSON.stringify(r, null, 2));
  else for (const regel of regels(r)) console.log(regel);
  /* ALLEEN EEN GESTRANDE REIS BLOKKEERT. Een reis die stopt met een
     vastgelegde reden is acceptatie — zie de kop van STAPUITKOMST. */
  if (r.gestrand > 0) process.exitCode = 1;
}
