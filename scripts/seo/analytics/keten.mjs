#!/usr/bin/env node
/* ============================================================================
   DE ATTRIBUTIEKETEN — PER SCHAKEL HET VELD, EN OF HIJ WERKELIJK SLUIT
   ----------------------------------------------------------------------------
     node scripts/seo/analytics/keten.mjs --opslag <pad> [--json]

   §54 vraagt één ding van deze laag: een volledige attributieketen van
   organisch bezoek tot gewonnen opdracht. Dit bestand MEET die keten op
   opgeslagen rapportages in plaats van hem te beschrijven. Per schakel staat
   er welk VELD de verbinding draagt, uit welk bestand dat veld komt, en of het
   veld de schakel werkelijk overleeft.

   DE ZES SCHAKELS, EN HET VELD DAT ELK VAN HEN DRAAGT

     1 landingspagina  -> aanvraag        `aanvraag.herkomst_url`
     2 aanvraag        -> rapportage      `meta.rapport_id`
     3 rapportage      -> lead            `lead.velden.herkomst_url`
     4 rapportage      -> dossier         `meta.dossier.rapport_id`
     5 dossier         -> businesscase    `meta.dossier.businesscase`
     6 dossier         -> offerte-overdracht   GEEN VELD — zie hieronder

   SCHAKEL 6 SLUIT NIET, EN DAT IS DE KERN VAN DEZE OPLEVERING

   GEMETEN op 3 december 2026, op een eigen opstelling op poort 4281 met een
   eigen `RAPPORT_OPSLAG`. De volledige keten is doorlopen tot en met
   `POST /api/intern/beheer/niveaus/:id/offerte`. Die route antwoordde HTTP 200
   met twee offerteregels. Daarna stond er in `meta.json`:

       gesprek                        BUSINESSCASE_GEREED
       sleutels in dossier            rapport_id, gesprek, niveau, gegevens,
                                      versies, uploads, businesscase,
                                      technische_review, financiele_review,
                                      toegewezen_aan, vervolgactie, historie
       offerte-overdracht in dossier  NEE

   De route BOUWT de overdracht en geeft hem terug; zij roept `bewaarDossier()`
   niet aan en `verzet()` niet. Dat is een bewuste keuze van die laag — haar
   kop zegt letterlijk "GEEN OFFERTE-UITGIFTE" — maar het GEVOLG voor de
   attributie is dat een offerte-overdracht geen spoor in de opslag achterlaat.
   Een vraag als "hoeveel offertes zijn er voortgekomen uit /netcongestie" is
   uit de opslag dus NIET te beantwoorden op grond van de overdracht zelf.

   WAT ER WEL IS, EN WAAROM HET EEN ANDER FEIT IS. De gesprekstoestand
   `OFFERTE_IN_VOORBEREIDING` wordt wél bewaard, maar door een ANDERE route
   (`/niveaus/:id/verzet`). Gemeten op dezelfde rapportage: na twee verzetten
   stond de historie op

       RAPPORTAGE_VERSTREKT -> UITGENODIGD_VOOR_GEGEVENS -> GEGEVENS_ONTVANGEN
       -> ANALYSE_GEREED -> BUSINESSCASE_GEREED -> OFFERTE_IN_VOORBEREIDING
       -> AFGEROND

   Die historie is dus de enige navraagbare bron voor schakel 6, en zij meet
   iets anders: dat IEMAND het gesprek op offertevoorbereiding heeft gezet, niet
   dat er een overdracht is gebouwd. Deze laag rapporteert daarom beide apart en
   voegt ze niet samen.

   TWEEDE GEMETEN BREUK — `dossier.niveau` IS EEN DOOD VELD

   `nieuwDossier()` zet `niveau: NIVEAU.EERSTE_ANALYSE` en geen enkele functie
   werkt dat veld bij: `niveaus.js` REKENT het niveau bewust af uit de
   aangeleverde gegevens (`metAfgeleidNiveau`), juist omdat een veld dat de
   aanroeper moet onderhouden op een dag stil verkeerd staat. Gemeten gevolg:
   op een dossier dat aantoonbaar niveau 3 haalde stond na AFGEROND nog
   `dossier.niveau = 1`, en `GET /api/intern/beheer/niveaus` meldde die 1 in
   zijn dossierrij (`{"niveau":1,"gegevens_gereed":5}`).

   Deze laag leest `dossier.niveau` daarom NIET. Zij roept `stand()` aan — de
   enige bron die het niveau kan weten — precies zoals `niveaus.js` zelf doet.

   WAT DEZE LAAG NIET DOET: zij schrijft nergens. Geen enkele functie hier
   opent een bestand om te schrijven, en er is geen reparatie van `api/`
   doorgevoerd: de twee breuken hierboven zijn bevindingen voor de directie en
   geen stille wijziging in een laag waar een andere sessie aan werkt.
   ============================================================================ */
import { pathToFileURL } from 'node:url';
import { resolve, dirname, join } from 'node:path';

import { naarLead } from '../../../api/rapport/leadmapping.js';
import { stand, NIVEAU, NIVEAULABEL } from '../../rapport/niveaus.mjs';
import { GESPREK } from '../../../api/rapport/niveaus.js';
import { normaliseerUrl } from '../gsc-import.mjs';

const HIER = dirname(new URL(import.meta.url).pathname);
export const PROJECTWORTEL = resolve(HIER, '..', '..', '..');

/* ============================================================================
   DE OPSLAG LEZEN ZONDER EEN TWEEDE LEZER TE BOUWEN
   ----------------------------------------------------------------------------
   `api/rapport/opslag.js` is het enige bestand dat weet waar een rapportage
   staat; dat zegt zijn eigen kop. Zijn `WORTEL` wordt echter op importmoment
   uit `RAPPORT_OPSLAG` vastgelegd, en deze laag moet meerdere wortels kunnen
   bekijken (een proefopstelling, een demonstratiemap).

   Zelf `meta.json` openen zou een TWEEDE lezer zijn — precies wat §7 verbiedt.
   Daarom wordt dezelfde module opnieuw geladen met een cache-brekende query in
   de modulespecificatie: ESM beschouwt `opslag.js?w=<pad>` als een andere
   module, dus hij leest `RAPPORT_OPSLAG` opnieuw. GEMETEN: twee imports met
   verschillende wortels geven twee verschillende `WORTEL`-waarden en twee
   verschillende tellingen (3 en 0).

   DE PRIJS, en die staat hier zodat niemand erin loopt: elke andere wortel
   kost een nieuwe module-instantie in het geheugen van dit proces. Dat is voor
   een CLI en een toetsbestand niets; voor een langlopende server zou het een
   lek zijn. Deze laag hoort daarom niet in een server te worden aangeroepen.
   ========================================================================== */
const opslagCache = new Map();

export async function laadOpslag(wortel) {
  const pad = resolve(wortel);
  if (opslagCache.has(pad)) return opslagCache.get(pad);
  const eerder = process.env.RAPPORT_OPSLAG;
  process.env.RAPPORT_OPSLAG = pad;
  try {
    const bestand = pathToFileURL(join(PROJECTWORTEL, 'api', 'rapport', 'opslag.js')).href;
    const mod = await import(`${bestand}?w=${encodeURIComponent(pad)}`);
    opslagCache.set(pad, mod);
    return mod;
  } finally {
    if (eerder === undefined) delete process.env.RAPPORT_OPSLAG;
    else process.env.RAPPORT_OPSLAG = eerder;
  }
}

/* ============================================================================
   DE SCHAKELS — ALS TABEL, ZODAT ELKE SCHAKEL ZIJN VELD BIJ ZICH DRAAGT
   ----------------------------------------------------------------------------
   Een tabel en niet een reeks ifs, om dezelfde reden als in `niveaus.js`: een
   tabel is te lezen en een reeks ifs is te vergeten. `veld` is het pad in de
   opgeslagen meta waar de verbinding werkelijk zit; `bewijs` noemt het bestand
   en de regel waar dat veld wordt gezet of bewaard.
   ========================================================================== */
/* De toestanden waarin de overgangstabel een vastgelegde businesscase EIST.
   Afgeleid uit `OVERGANGEN` in api/rapport/niveaus.js en niet uit het hoofd
   opgeschreven: AFGEWEZEN staat er met opzet NIET bij, want een gesprek kan
   vanuit elke stand worden afgewezen zonder ooit een businesscase te hebben. */
export const NA_BUSINESSCASE = Object.freeze(new Set([
  GESPREK.BUSINESSCASE_GEREED,
  GESPREK.OFFERTE_IN_VOORBEREIDING,
  GESPREK.AFGEROND,
]));

export const SCHAKELS = Object.freeze([
  {
    nr: 1,
    van: 'landingspagina',
    naar: 'aanvraag',
    veld: 'aanvraag.herkomst_url',
    bewijs: 'api/rapport/aanvraag.js:147-148 leest hem in; api/rapport/opslag.js:94 houdt hem over',
    toelichting:
      'De aanvraagroute aanvaardt alleen een PAD: de controle is /^\\/[\\w\\-./?=&%]{0,299}$/, dus '
      + 'een volledige URL wordt niet overgenomen. `schoonAanvraag()` houdt het veld met opzet over, '
      + 'met de reden dat een pad op de eigen site geen persoonsgegeven is.',
    lees: ({ meta }) => meta?.aanvraag?.herkomst_url ?? null,
  },
  {
    nr: 2,
    van: 'aanvraag',
    naar: 'rapportage',
    veld: 'meta.rapport_id',
    bewijs: 'api/rapport/opslag.js:66-75 schrijft hem in meta.json bij maakAan()',
    toelichting:
      'Het rapport-id is 128 bits uit randomBytes en met opzet NIET de dataversie; twee aanvragen '
      + 'voor hetzelfde pand leveren dezelfde dataversie en moeten toch twee rapportages zijn.',
    lees: ({ meta }) => meta?.rapport_id ?? null,
  },
  {
    nr: 3,
    van: 'rapportage',
    naar: 'lead',
    veld: 'lead.velden.herkomst_url',
    bewijs: 'api/rapport/leadmapping.js:76 — naarLead() zet herkomst_url (en campagne op 77) op de lead',
    toelichting:
      'De lead draagt per veld de waarde, de herkomstklasse en de bron. GEMETEN op een echte '
      + 'rapportage: herkomst_url komt door als DOOR_GEBRUIKER_VERSTREKT.',
    lees: ({ lead }) => lead?.velden?.herkomst_url?.waarde ?? null,
    /* ZONDER SCHAKEL 1 IS SCHAKEL 3 NIET VAN TOEPASSING. Dat onderscheid is
       nodig, want anders meldt deze meting twee breuken waar er één is: een
       aanvraag zonder herkomst_url levert vanzelf een lead zonder
       herkomst_url, en dat is geen defect van de leadmapping. */
    voorwaarde: ({ meta }) => (meta?.aanvraag?.herkomst_url
      ? null
      : 'de aanvraag draagt geen herkomst_url; er is niets om door te geven (zie schakel 1)'),
  },
  {
    nr: 4,
    van: 'rapportage',
    naar: 'dossier',
    veld: 'meta.dossier.rapport_id',
    bewijs: 'api/rapport/niveaus.js:131-151 (nieuwDossier) en api/rapport/intern-niveaus.js:82-85 (bewaarDossier)',
    toelichting:
      'Het dossier woont IN de meta van de rapportage en niet in een eigen opslag, zodat het de '
      + 'bewaartermijn van de rapportage erft. Het wordt LUI aangelegd: zolang niemand een gegeven '
      + 'aanlevert of een toestand verzet, is de verstrekte rapportage het hele dossier.',
    lees: ({ meta }) => meta?.dossier?.rapport_id ?? null,
    /* EEN RAPPORTAGE ZONDER DOSSIER IS GEEN BREUK. Het dossier wordt lui
       aangelegd: zolang niemand een gegeven aanlevert of een toestand verzet,
       is er niets om te bewaren. `/niveaus` zegt dat zelf in zijn toelichting.
       Een meting die dit als breuk telt, maakt van een ontwerpkeuze een
       storing. */
    voorwaarde: ({ meta }) => (meta?.dossier
      ? null
      : 'er is nog geen dossier vastgelegd; het dossier wordt lui aangelegd bij het eerste gegeven of de eerste overgang'),
  },
  {
    nr: 5,
    van: 'dossier',
    naar: 'businesscase',
    veld: 'meta.dossier.businesscase',
    bewijs: 'api/rapport/intern-niveaus.js:562 bewaart hem via bewaarDossier()',
    toelichting:
      'De businesscase draagt zelf `niveau`, en dat getal is wel bijgewerkt — in tegenstelling tot '
      + '`dossier.niveau`.',
    lees: ({ meta }) => (meta?.dossier?.businesscase ? `niveau ${meta.dossier.businesscase.niveau}` : null),
    /* WANNEER IS HET ONTBREKEN VAN EEN BUSINESSCASE EEN BREUK, EN WANNEER NIET.
       De grens komt niet uit een aanname maar uit de overgangstabel zelf: de
       overgang naar BUSINESSCASE_GEREED heeft als voorwaarde
       `d.businesscase ? null : 'er is nog geen businesscase vastgelegd'`
       (api/rapport/niveaus.js:101). Staat het gesprek dus OP of NA
       BUSINESSCASE_GEREED, dan MOET er een businesscase zijn — ontbreekt hij
       daar, dan is dat een echte breuk. Staat het gesprek ervoor, dan heeft
       niemand beweerd dat er een businesscase is, en dan is deze schakel niet
       van toepassing.

       GEMETEN WAAROM DIT NODIG WAS: een dossier op GEGEVENS_ONTVANGEN haalde
       afgeleid niveau 3 (kwartierdata aangeleverd) maar had geen businesscase.
       Een niveaugrens alleen zou dat als breuk hebben gemeld, terwijl er
       simpelweg nog niemand op de knop had gedrukt. */
    voorwaarde: ({ meta, niveau }) => {
      if (!meta?.dossier) return 'er is nog geen dossier vastgelegd';
      if ((niveau?.niveau ?? 1) < NIVEAU.BUSINESSCASE) {
        return `het dossier staat op niveau ${niveau?.niveau ?? 1}; een businesscase vraagt niveau ${NIVEAU.BUSINESSCASE}`;
      }
      if (!NA_BUSINESSCASE.has(meta.dossier.gesprek)) {
        return `het gesprek staat op ${meta.dossier.gesprek}; niemand heeft een businesscase vastgelegd en de overgangstabel eist er pas een bij BUSINESSCASE_GEREED`;
      }
      return null;
    },
  },
  {
    nr: 6,
    van: 'dossier',
    naar: 'offerte-overdracht',
    veld: null,
    sluit_niet: true,
    bewijs:
      'api/rapport/intern-niveaus.js:575-655 — de route POST /niveaus/:id/offerte roept '
      + 'bewaarDossier() niet aan en verzet() niet; gemeten: na HTTP 200 met 2 offerteregels stond '
      + 'het dossier nog op BUSINESSCASE_GEREED en droeg het geen offerte- of overdrachtsleutel',
    toelichting:
      'De overdracht wordt gebouwd en teruggegeven, niet bewaard. Het dichtstbijzijnde navraagbare '
      + 'feit is de gesprekstoestand OFFERTE_IN_VOORBEREIDING in `dossier.historie`, maar die meet '
      + 'iets anders: dat iemand het gesprek heeft verzet, niet dat er een overdracht is gebouwd.',
    lees: () => null,
  },
]);

/* De vervangende waarneming voor schakel 6: wat er WEL navraagbaar is. */
export const SCHAKEL6_VERVANGING = Object.freeze({
  veld: 'meta.dossier.historie[].naar === OFFERTE_IN_VOORBEREIDING',
  bewijs: 'api/rapport/niveaus.js:217-225 (verzet) schrijft elke overgang in historie',
  meet: 'dat het gesprek op offertevoorbereiding is gezet, met de naam van wie dat deed en wanneer',
  meet_niet: 'dat er een offerte-overdracht is gebouwd of uitgegeven',
});

/* ============================================================================
   HET NIVEAU WORDT GEREKEND EN NIET GELEZEN
   ----------------------------------------------------------------------------
   Zie de kop: `dossier.niveau` staat na een volledige keten nog op 1. Deze
   functie roept daarom `stand()` aan, dezelfde bron die `niveaus.js` gebruikt.
   ========================================================================== */
export function afgeleidNiveau({ meta, rapport }) {
  const dossier = meta?.dossier;
  if (!dossier) return { niveau: NIVEAU.EERSTE_ANALYSE, label: NIVEAULABEL[NIVEAU.EERSTE_ANALYSE], bron: 'geen dossier; de verstrekte rapportage is het dossier' };
  const s = stand({
    aangeleverd: dossier.gegevens || {},
    rapport,
    kwalificatie: meta?.aanvraag?.kwalificatie ?? null,
    doelniveau: NIVEAU.BUSINESSCASE,
  });
  return {
    niveau: s.hoogste_niveau,
    label: NIVEAULABEL[s.hoogste_niveau],
    bron: 'scripts/rapport/niveaus.mjs stand().hoogste_niveau — NIET dossier.niveau, dat veld wordt nooit bijgewerkt',
    dossier_niveau_veld: dossier.niveau ?? null,
  };
}

/* ============================================================================
   DE VIER STANDEN VAN EEN SCHAKEL
   ----------------------------------------------------------------------------
   Vier en niet twee, want "gebroken" en "niet van toepassing" zijn twee
   verschillende dingen en een rapport dat ze samenvoegt, meldt storingen die
   er niet zijn. SLUIT_NIET staat apart van GEBROKEN omdat de eerste een
   ONTWERPkeuze is (er is geen veld) en de tweede een uitkomst op data.
   ========================================================================== */
export const SCHAKELSTAND = Object.freeze({
  SLUIT: 'SLUIT',
  SLUIT_NIET: 'SLUIT NIET — er is geen veld',
  GEBROKEN: 'GEBROKEN',
  NIET_GEMETEN: 'NIET GEMETEN — geen rapportage waarop deze schakel van toepassing is',
});

export function standVanSchakel(s) {
  if (s.sluit_niet_door_ontwerp) return SCHAKELSTAND.SLUIT_NIET;
  if (s.niet_gedragen > 0) return `${SCHAKELSTAND.GEBROKEN} op ${s.niet_gedragen} van ${s.gedragen + s.niet_gedragen}`;
  if (s.gedragen > 0) return SCHAKELSTAND.SLUIT;
  return SCHAKELSTAND.NIET_GEMETEN;
}

/** Is het gesprek ooit op offertevoorbereiding gezet, en wanneer? */
export function offertevoorbereiding(meta) {
  const historie = meta?.dossier?.historie || [];
  const treffers = historie.filter((h) => h.naar === GESPREK.OFFERTE_IN_VOORBEREIDING);
  if (!treffers.length) return null;
  const eerste = treffers[0];
  return { op: eerste.op || null, door: eerste.door || null, waarom: eerste.waarom || null, aantal: treffers.length };
}

/** Is het gesprek AFGEROND — de dichtstbijzijnde stand bij 'gewonnen opdracht'? */
export function afgerond(meta) {
  const historie = meta?.dossier?.historie || [];
  const t = historie.find((h) => h.naar === GESPREK.AFGEROND);
  if (!t) return null;
  return { op: t.op || null, door: t.door || null, waarom: t.waarom || null };
}

/* ============================================================================
   DE METING
   ----------------------------------------------------------------------------
   Loopt elke opgeslagen rapportage langs en vult per schakel in of hij op DEZE
   rapportage sluit. De uitkomst bevat per schakel een telling EN de lijst
   rapportages waar hij breekt; een telling zonder de id's erbij is niet na te
   lopen.
   ========================================================================== */
export async function meetKeten({ wortel, nu = Date.now() } = {}) {
  if (!wortel) throw new Error('meetKeten() vraagt een opslagwortel; zonder wortel is er niets te meten');
  const opslag = await laadOpslag(wortel);
  const lijst = opslag.lijst({ limiet: 10000, nu });

  const perSchakel = SCHAKELS.map((s) => ({
    nr: s.nr,
    van: s.van,
    naar: s.naar,
    veld: s.veld,
    bewijs: s.bewijs,
    toelichting: s.toelichting,
    sluit_niet_door_ontwerp: Boolean(s.sluit_niet),
    gedragen: 0,
    niet_gedragen: 0,
    /* NIET VAN TOEPASSING IS GEEN BREUK, en dit derde vakje is er omdat de
       eerste versie van deze meting precies die fout maakte: zij telde een
       rapportage zonder dossier als een gebroken schakel 4 en meldde dus drie
       breuken waar er één was. Een meting die een ontwerpkeuze als storing
       rapporteert, kost het vertrouwen in de rest van de meting. */
    niet_van_toepassing: 0,
    voorbeelden: [],
    gebroken_op: [],
    nvt_redenen: [],
  }));

  const rapportages = [];
  for (const rij of lijst.rapportages) {
    const meta = opslag.lees(rij.rapport_id);
    if (!meta) continue;
    const rapport = opslag.leesRapport(rij.rapport_id) || null;

    /* De lead wordt GEBOUWD met dezelfde functie die de keten gebruikt, en
       zonder contact: `schoonAanvraag()` heeft de contactgegevens er al
       uitgehaald, dus die zijn hier eenvoudigweg niet beschikbaar. Dat is geen
       gebrek van deze meting maar de privacygrens van de opslag. */
    const lead = naarLead({
      rapport_id: meta.rapport_id,
      aanvraag: meta.aanvraag || {},
      contact: null,
      rapport: rapport || { modules: meta.modules || [], titel: meta.titel || null },
      correlatie: null,
    });

    const niveau = afgeleidNiveau({ meta, rapport });
    const ov = offertevoorbereiding(meta);
    const af = afgerond(meta);

    const schakelstand = {};
    for (let i = 0; i < SCHAKELS.length; i += 1) {
      const s = SCHAKELS[i];
      const nvt = s.voorwaarde ? s.voorwaarde({ meta, lead, rapport, niveau }) : null;
      const waarde = s.lees({ meta, lead, rapport });
      schakelstand[s.nr] = nvt ? { nvt } : waarde;
      if (nvt) {
        perSchakel[i].niet_van_toepassing += 1;
        if (!perSchakel[i].nvt_redenen.includes(nvt)) perSchakel[i].nvt_redenen.push(nvt);
      } else if (waarde === null || waarde === undefined || waarde === '') {
        perSchakel[i].niet_gedragen += 1;
        if (perSchakel[i].gebroken_op.length < 10) perSchakel[i].gebroken_op.push(meta.rapport_id);
      } else {
        perSchakel[i].gedragen += 1;
        if (perSchakel[i].voorbeelden.length < 3) perSchakel[i].voorbeelden.push(`${meta.rapport_id}: ${String(waarde).slice(0, 80)}`);
      }
    }

    /* De landingspagina als GENORMALISEERDE URL, zodat hij aan een
       prestatie-export te koppelen is. `herkomst_url` is een pad en een export
       draagt een volledige URL; `normaliseerUrl()` maakt van beide dezelfde
       sleutel — daarom wordt die functie geleend in plaats van nagebouwd. */
    const h = meta.aanvraag?.herkomst_url ?? null;
    const n = h ? normaliseerUrl(h) : { ok: false, fout: 'de aanvraag draagt geen herkomst_url' };

    rapportages.push({
      rapport_id: meta.rapport_id,
      status: meta.status,
      aangemaakt: meta.aangemaakt || null,
      herkomst_pad: h,
      herkomst_url: n.ok ? n.url : null,
      herkomst_waarom_niet: n.ok ? null : n.fout,
      campagne: meta.aanvraag?.campagne ?? null,
      intentie: meta.aanvraag?.intentie ?? null,
      lead_herkomst_url: lead?.velden?.herkomst_url?.waarde ?? null,
      lead_signalen: lead?.signalen?.length ?? 0,
      heeft_dossier: Boolean(meta.dossier),
      gesprek: meta.dossier?.gesprek || GESPREK.RAPPORTAGE_VERSTREKT,
      niveau: niveau.niveau,
      niveaulabel: niveau.label,
      niveau_bron: niveau.bron,
      dossier_niveau_veld: niveau.dossier_niveau_veld ?? null,
      heeft_businesscase: Boolean(meta.dossier?.businesscase),
      offertevoorbereiding: ov,
      afgerond: af,
      schakels: schakelstand,
    });
  }

  const zonderHerkomst = rapportages.filter((r) => !r.herkomst_url);

  return {
    gemeten_op: new Date(nu).toISOString(),
    wortel: resolve(wortel),
    opslag_wortel: opslag.WORTEL,
    aantal_rapportages: rapportages.length,
    overgeslagen: lijst.overgeslagen,
    schakels: perSchakel.map((s) => ({ ...s, stand: standVanSchakel(s) })),
    schakel6_vervanging: SCHAKEL6_VERVANGING,
    /* DE BREUKEN APART, want zij zijn de oplevering en niet een voetnoot. */
    breuken: [
      {
        schakel: 6,
        naam: 'dossier -> offerte-overdracht',
        waarom:
          'POST /api/intern/beheer/niveaus/:id/offerte bouwt de overdracht en bewaart hem niet. Er '
          + 'is geen veld in de opslag dat zegt dat er een overdracht is gebouwd.',
        gevolg:
          'de vraag "hoeveel offertes komen uit landingspagina X" is uit de opslag niet te '
          + 'beantwoorden; wat wel te meten is, is hoe vaak het GESPREK op OFFERTE_IN_VOORBEREIDING '
          + 'is gezet',
        bewijs: 'api/rapport/intern-niveaus.js:575-655 (geen bewaarDossier, geen verzet)',
      },
      {
        schakel: 'niveau',
        naam: 'dossier.niveau is een dood veld',
        waarom:
          'nieuwDossier() zet niveau op 1 en geen enkele functie werkt het bij; niveaus.js rekent '
          + 'het niveau bewust af met metAfgeleidNiveau()',
        gevolg:
          'GET /api/intern/beheer/niveaus meldt per dossier niveau 1, ook op een dossier dat '
          + 'aantoonbaar niveau 3 haalde. Deze laag rekent het niveau daarom zelf met stand().',
        bewijs: 'api/rapport/niveaus.js:135 en api/rapport/intern-niveaus.js:320',
      },
      ...(zonderHerkomst.length ? [{
        schakel: 1,
        naam: 'aanvragen zonder herkomst_url zijn niet toerekenbaar',
        waarom:
          'herkomst_url is optioneel in de aanvraagroute; een aanvraag zonder dat veld kan aan geen '
          + 'enkele landingspagina worden toegerekend',
        gevolg: `${zonderHerkomst.length} van de ${rapportages.length} opgeslagen rapportages in deze wortel dragen geen herkomst_url`,
        bewijs: 'api/rapport/aanvraag.js:147-148 — het veld wordt alleen overgenomen als het wordt meegestuurd',
        rapportages: zonderHerkomst.map((r) => r.rapport_id).slice(0, 10),
      }] : []),
    ],
    niet_toerekenbaar: zonderHerkomst.length,
    rapportages,
  };
}

/* ================================================================== CLI === */
function main() {
  const argv = process.argv.slice(2);
  const vlag = (n, d = null) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };
  const alsJson = argv.includes('--json');
  const wortel = vlag('opslag', process.env.RAPPORT_OPSLAG);

  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(`DE ATTRIBUTIEKETEN MEETBAAR MAKEN

  node scripts/seo/analytics/keten.mjs --opslag <pad> [--json]

  --opslag <pad>  de rapportopslag (standaard: RAPPORT_OPSLAG)
  --json          de volledige meting als JSON

Zonder opslag is er niets te meten. Een opslag maken met vier rapportages:
  node scripts/demonstratie.mjs --poort 4290     (gebruikt een eigen tijdelijke opslag)
Of een eigen opstelling:
  RAPPORT_OPSLAG=/tmp/mijn-opslag node scripts/dev-server.mjs --poort 4281`);
    process.exit(0);
  }

  if (!wortel) {
    console.error('FATAAL — geen opslagwortel. Geef --opslag <pad> mee of zet RAPPORT_OPSLAG.');
    console.error('Er wordt NIETS gerapporteerd zonder opslag: een attributieketen zonder rapportages');
    console.error('is geen meting maar een beschrijving, en §54 vraagt een meting.');
    process.exit(2);
  }

  meetKeten({ wortel }).then((m) => {
    if (alsJson) { console.log(JSON.stringify(m, null, 2)); process.exit(0); }

    console.log('='.repeat(78));
    console.log('DE ATTRIBUTIEKETEN — GEMETEN, NIET BESCHREVEN');
    console.log('='.repeat(78));
    console.log(`opslag             ${m.opslag_wortel}`);
    console.log(`rapportages        ${m.aantal_rapportages}${m.overgeslagen ? ` (${m.overgeslagen} overgeslagen: geen leesbare meta)` : ''}`);
    console.log(`niet toerekenbaar  ${m.niet_toerekenbaar} (geen herkomst_url)`);

    console.log(`\n${'-'.repeat(78)}`);
    console.log('SCHAKEL VOOR SCHAKEL');
    console.log('-'.repeat(78));
    for (const s of m.schakels) {
      console.log(`\n${s.nr}  ${s.van} -> ${s.naar}`);
      console.log(`   veld            ${s.veld ?? 'GEEN — er is geen veld dat deze schakel draagt'}`);
      console.log(`   stand           ${standVanSchakel(s)}  (${s.gedragen} gedragen, ${s.niet_gedragen} gebroken, ${s.niet_van_toepassing} n.v.t.)`);
      console.log(`   bewijs          ${s.bewijs}`);
      if (s.voorbeelden.length) console.log(`   voorbeeld       ${s.voorbeelden[0]}`);
      if (s.gebroken_op.length) console.log(`   breekt op       ${s.gebroken_op.join(', ')}`);
      for (const r of s.nvt_redenen) console.log(`   n.v.t. omdat    ${r}`);
    }

    console.log(`\n${'-'.repeat(78)}`);
    console.log('WAT ER NAAST SCHAKEL 6 WEL NAVRAAGBAAR IS');
    console.log('-'.repeat(78));
    console.log(`   veld            ${m.schakel6_vervanging.veld}`);
    console.log(`   meet            ${m.schakel6_vervanging.meet}`);
    console.log(`   meet NIET       ${m.schakel6_vervanging.meet_niet}`);

    console.log(`\n${'-'.repeat(78)}`);
    console.log(`DE BREUKEN — ${m.breuken.length}`);
    console.log('-'.repeat(78));
    for (const b of m.breuken) {
      console.log(`\n   schakel ${b.schakel}: ${b.naam}`);
      console.log(`     waarom        ${b.waarom}`);
      console.log(`     gevolg        ${b.gevolg}`);
      console.log(`     bewijs        ${b.bewijs}`);
    }

    console.log(`\n${'-'.repeat(78)}`);
    console.log('PER RAPPORTAGE');
    console.log('-'.repeat(78));
    console.log(`${'rapport_id'.padEnd(24)}${'herkomst'.padEnd(26)}${'gesprek'.padEnd(26)}niv  bc  offertevoorb.`);
    for (const r of m.rapportages) {
      console.log(
        `${r.rapport_id.padEnd(24)}${String(r.herkomst_pad ?? 'ONTBREEKT').padEnd(26)}`
        + `${r.gesprek.padEnd(26)}${String(r.niveau).padEnd(5)}${(r.heeft_businesscase ? 'ja' : '-').padEnd(4)}`
        + `${r.offertevoorbereiding ? `ja (${r.offertevoorbereiding.door})` : '-'}`,
      );
    }
    process.exit(0);
  }).catch((e) => {
    console.error(`FATAAL — ${e.message}`);
    process.exit(2);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
