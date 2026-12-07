/* ============================================================================
   DE PRODUCTIEGRENDEL — GEEN AANVRAAGBEVESTIGING ZONDER ESSENTIËLE VERWERKING
   ----------------------------------------------------------------------------
   §23 van docs/strategisch-dossier/04-opdracht-final-activation.md eist vijf
   dingen van de productieconfiguratie, en dit bestand bestaat voor de vierde:
   *"Geen stille fallbacks naar testconfiguraties."*

   DRIE TERUGVALLEN ZIJN GEMETEN, en alle drie dezelfde vorm:

     api/adapters/crm.js      `process.env.CRM_MODUS === 'live' ? 'live' : 'test'`
     api/adapters/mail.js     dezelfde regel met MAIL_MODUS
     api/rapport/opslag.js    `process.env.RAPPORT_OPSLAG || <repo>/.rapporten`

   ALLES behalve de letterlijke waarde `live` blijft test. Een productie-uitrol
   zonder die variabelen legt dus geen enkele lead vast, verstuurt geen enkele
   rapportagemail en schrijft de rapportages in een container die bij de
   volgende uitrol verdwijnt — en meldt geen van de drie als fout. De aanvrager
   krijgt HTTP 202 en een rapport-id, en niemand merkt dat er niets gebeurt.
   Dat is de duurste vorm van een stille terugval: zij lijkt te werken.

   WAT DEZE GRENDEL DOET. Hij geeft één uitspraak: mag de publieke
   aanvraagroute een aanvraag AANNEMEN? Is het antwoord nee, dan sluit de route
   met een reden die een bezoeker kan lezen, en met een interne reden voor de
   monitoring. Een aanvraag die niet kan worden verwerkt, wordt niet bevestigd.

   ────────────────── WAAROM DE STANDAARD OPEN IS, EN WAT DAT DEKT ────────────
   DIT IS DE GEVOELIGSTE KEUZE IN DIT BESTAND, DUS ZIJ STAAT UITGESCHREVEN.

   Een grendel die sluit zodra `VIBE_OMGEVING` ontbreekt, zou veilig lijken en
   onbruikbaar zijn. GEMETEN in deze boom: negentien bestanden rijden de
   aanvraagroute, en veertien daarvan liggen BUITEN het bezit van dit pakket —
   scripts/start.mjs, scripts/dev-server.mjs, scripts/belastingproef.mjs,
   scripts/demonstratie.mjs, scripts/qa/** en scripts/browsertest/**. Geen van
   die veertien zet `VIBE_OMGEVING`. Een dichte standaard maakt ze alle veertien
   rood, en dat zijn veertien ONWARE gebreken — de duurste soort, want een
   poort die valse gebreken meldt wordt binnen een week uitgezet.

   DE GRENDEL BIJT DAAROM OP EEN VERKLARING EN OP GEDRAG, niet op afwezigheid:

     1 · `VIBE_OMGEVING=productie`   de operator verklaart productie → alle
                                     eisen gelden.
     2 · `CRM_MODUS=live` of `MAIL_MODUS=live`   de code PRAAT met een echte
                                     buitenwereld, wat de omgeving ook zegt →
                                     alle eisen gelden. GEMETEN: geen enkele
                                     toets en geen enkel harnas in deze boom
                                     zet een van beide op `live`; zij zetten
                                     `test` of laten de variabele staan. Deze
                                     regel kan dus geen bestaand harnas raken.
                                     api/test/crm-naad.test.mjs:783 bewaakt dat
                                     zelfs met zoveel woorden.
     3 · `VIBE_OMGEVING` onleesbaar  een typefout als `prod` is geen omgeving.
                                     Niets legitiems zet een typefout, dus ook
                                     hier geen valse bevinding.
     4 · `ontwikkel` of `test`       verklaard géén productie → open, tenzij
                                     regel 2 toeslaat. Dat laatste is een
                                     CONFLICT en §23 vraagt daar een toets op.

   EN HET GAT DAT DAARMEE OPENBLIJFT, WORDT ELDERS GESLOTEN. Een uitrol die
   `VIBE_OMGEVING` én `CRM_MODUS` vergeet, komt langs regel 4 niet en langs
   regel 1 niet. Daarom staat `VIBE_OMGEVING` als VERPLICHTE waarde in
   scripts/release/productieconfiguratie.mjs: die poort meldt NIET GEREED
   zolang de variabele ontbreekt, en zij is de poort die vóór activering
   draait. De grendel hier en het register daar sluiten samen; één van de twee
   alleen is niet genoeg, en dat staat op beide plekken opgeschreven.

   ─────────────────────── EEN GEBREK IS NIET EEN BESLUIT ─────────────────────
   DRIETALLIG, met dezelfde discipline als `standVan()` in scripts/vlaggen.mjs.
   De route kan om twee verschillende redenen dicht zijn, en die mogen niet door
   elkaar lopen:

     gebrek   ontbrekende, ongeldige of CONFLICTERENDE configuratie. Dat is een
              inrichtingsFOUT, hij hoort in de interne monitoring en hij hoort
              te worden opgelost.
     besluit  een vlag uit scripts/vlaggen.mjs staat UIT. Dat is een KEUZE van
              de operator, al zichtbaar via `alleStanden()`, en geen storing.
              Hij sluit de route wél — een aanvrager hoort geen bevestiging te
              krijgen voor verwerking die bewust uit staat — maar hij alarmeert
              niet.

   DE VLAGSTAND HOORT ER ECHT BIJ EN IS GEEN EXTRA. `maakCrmAdapter()` doet
   `staatAan('crm') ? gevraagd : CRM_MODUS_UIT`: met de vlag uit legt ook
   `CRM_MODUS=live` geen enkele lead vast. Een grendel die alleen de modus
   bekijkt, zou de route dus openzetten terwijl er niets wordt vastgelegd — en
   dat is precies de sonde die niet onwaar kan worden.
   ========================================================================== */
import { resolve, sep, dirname } from 'node:path';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { staatAan, weigering } from '../../scripts/vlaggen.mjs';
import { omgevingsnaam, OMGEVINGSVARIABELE, OMGEVINGEN } from './omgeving.js';

const HIER = dirname(fileURLToPath(import.meta.url));
/* Vanuit api/rapport/ is dit de repowortel — dezelfde rekenwijze als de
   standaard in api/rapport/opslag.js, want dat is precies de map die hier moet
   worden afgekeurd. */
export const REPOWORTEL = resolve(HIER, '..', '..');
/** De standaard waar opslag.js zonder RAPPORT_OPSLAG op uitkomt. */
export const OPSLAG_STANDAARD = resolve(REPOWORTEL, '.rapporten');

/** De soorten gebrek die §23 noemt: ontbrekend, ongeldig en conflicterend. */
export const GEBREKSOORT = Object.freeze({
  ONTBREEKT: 'ontbreekt',
  ONGELDIG: 'ongeldig',
  CONFLICT: 'conflict',
});

/* Variabelen die in productie NIET mogen bestaan: elk is een testconfiguratie
   in een productieveld, en §23 verbiedt testklanten en testmailadressen daar
   met zoveel woorden. Dezelfde drie staan als `mag_niet_bestaan` in
   scripts/release/productieconfiguratie.mjs; dit is de runtimekant ervan. */
export const VERBODEN_IN_PRODUCTIE = Object.freeze([
  { naam: 'RESEND_STUB', waarom: 'de stubstand vangt elke e-mail af, dus de aanvrager krijgt niets' },
  { naam: 'RESEND_STUB_FAIL', waarom: 'de stubstand laat elke e-mail mislukken' },
  { naam: 'LEAD_QA_HEADER', waarom: 'de kopregel X-Vibe-Qa merkt elke lead als proefverzoek, dus als TESTKLANT' },
]);

/**
 * Ligt `kind` binnen `ouder`? Met de symlinkval erin verdisconteerd.
 *
 * WAAROM NIET KAAL `resolve()`. Een hoofdmodulegrendel in deze boom leverde
 * zeventien valse bevindingen op één `resolve()` die geen symlink volgt. Hier
 * kan dat echt gebeuren: `api/node_modules` IS in elke werkboom een symlink, en
 * een opslagpad op macOS loopt via `/var` → `/private/var`. Daarom eerst
 * `realpathSync`, en alleen bij een pad dat (nog) niet bestaat de kale vorm.
 */
function echtPad(pad) {
  try {
    return realpathSync(pad);
  } catch {
    return resolve(pad);
  }
}

export function ligtBinnen(kind, ouder) {
  const k = echtPad(kind);
  const o = echtPad(ouder);
  if (k === o) return true;
  return k.startsWith(o.endsWith(sep) ? o : o + sep);
}

/**
 * Geldt de productiegrendel in deze omgeving, en waarom?
 *
 * @returns {{geldt: boolean, grond: string, omgeving: object, handelt_live: boolean}}
 */
export function grendelGeldt({ omgeving = process.env } = {}) {
  const omg = omgevingsnaam({ omgeving });
  const crm = String(omgeving?.CRM_MODUS ?? '').trim().toLowerCase();
  const mail = String(omgeving?.MAIL_MODUS ?? '').trim().toLowerCase();
  const handelt_live = crm === 'live' || mail === 'live';

  if (omg.productie) {
    return { geldt: true, grond: `${OMGEVINGSVARIABELE}=productie`, omgeving: omg, handelt_live };
  }
  if (omg.bron === 'onleesbaar') {
    return {
      geldt: true,
      grond: `${OMGEVINGSVARIABELE} draagt een waarde die geen van de erkende namen `
        + `${OMGEVINGEN.join(', ')} is, dus de omgeving is NIET GEMETEN`,
      omgeving: omg,
      handelt_live,
    };
  }
  if (handelt_live) {
    return {
      geldt: true,
      grond: crm === 'live' && mail === 'live'
        ? 'CRM_MODUS en MAIL_MODUS staan beide op live, dus deze opstelling praat met echte diensten'
        : `${crm === 'live' ? 'CRM_MODUS' : 'MAIL_MODUS'} staat op live, dus deze opstelling praat `
          + 'met een echte dienst',
      omgeving: omg,
      handelt_live,
    };
  }
  return {
    geldt: false,
    grond: omg.zeker
      ? `${OMGEVINGSVARIABELE}=${omg.naam} en geen enkele modus staat op live`
      : `${OMGEVINGSVARIABELE} is niet gezet en geen enkele modus staat op live; dit is geen `
        + 'productieopstelling en de grendel laat haar ongemoeid',
    omgeving: omg,
    handelt_live,
  };
}

/**
 * Mag de publieke aanvraagroute nu een aanvraag aannemen?
 *
 * @param {{omgeving?: object}} [opties]
 * @returns {{open: boolean, geldt: boolean, grond: string, omgeving: object,
 *   gebreken: Array, besluiten: Array, publieke_reden: string|null,
 *   interne_reden: string|null}}
 */
export function keurAanvraagroute({ omgeving = process.env } = {}) {
  const g = grendelGeldt({ omgeving });
  const gebreken = [];
  const besluiten = [];

  if (!g.geldt) {
    return {
      open: true,
      geldt: false,
      grond: g.grond,
      omgeving: g.omgeving,
      gebreken,
      besluiten,
      publieke_reden: null,
      interne_reden: null,
    };
  }

  /* DE OMGEVINGSVERKLARING ZELF. Draait de opstelling live zonder dat iemand
     de omgeving heeft benoemd, dan is dat een ontbrekende waarde die §23
     exact benoemd wil hebben — en een verklaarde ontwikkel- of testomgeving
     die tóch live praat, is het CONFLICT waar §23 een toets op vraagt. */
  if (!g.omgeving.zeker) {
    gebreken.push({
      variabele: OMGEVINGSVARIABELE,
      soort: g.omgeving.bron === 'onleesbaar' ? GEBREKSOORT.ONGELDIG : GEBREKSOORT.ONTBREEKT,
      waarom: g.omgeving.bron === 'onleesbaar'
        ? `${OMGEVINGSVARIABELE} is geen van ${OMGEVINGEN.join(', ')}`
        : `${OMGEVINGSVARIABELE} is niet gezet terwijl deze opstelling met echte diensten praat`,
      dienst: 'vibe-website-api',
    });
  } else if (!g.omgeving.productie && g.handelt_live) {
    gebreken.push({
      variabele: OMGEVINGSVARIABELE,
      soort: GEBREKSOORT.CONFLICT,
      waarom: `${OMGEVINGSVARIABELE}=${g.omgeving.naam} verklaart geen productie, terwijl `
        + 'CRM_MODUS of MAIL_MODUS op live staat en er dus echte leads en echte e-mail omgaan',
      dienst: 'vibe-website-api',
    });
  }

  /* ── CRM. Eerst de vlag, dan de modus: twee poorten in serie, net als in
        api/adapters/crm.js zelf. */
  if (!staatAan('crm', { omgeving })) {
    besluiten.push({ onderdeel: 'CRM', vlag: 'crm', waarom: weigering('crm') });
  } else {
    const crm = String(omgeving?.CRM_MODUS ?? '').trim();
    if (crm === '') {
      gebreken.push({
        variabele: 'CRM_MODUS', soort: GEBREKSOORT.ONTBREEKT, dienst: 'vibe-website-api',
        waarom: 'zonder CRM_MODUS staat api/adapters/crm.js in testmodus en wordt er geen enkele '
          + 'lead vastgelegd; de aanvraag zou worden bevestigd zonder dat sales haar ooit ziet',
      });
    } else if (crm.toLowerCase() !== 'live') {
      gebreken.push({
        variabele: 'CRM_MODUS', soort: GEBREKSOORT.ONGELDIG, dienst: 'vibe-website-api',
        waarom: `CRM_MODUS=${JSON.stringify(crm)} is niet 'live', en alles behalve 'live' is `
          + 'testmodus; er wordt dan geen enkele lead vastgelegd',
      });
    }
  }

  /* ── E-MAIL. Dezelfde vorm. De SLEUTEL staat hier met opzet NIET bij:
        `klasseerFout()` in api/adapters/mail.js merkt `niet_geconfigureerd`
        als TIJDELIJK met `mag_automatisch: true`, dus een ontbrekende
        RESEND_API_KEY blijft in de wachtrij staan en gaat uit zodra de sleutel
        er is. Dat is een BESTAAND herstelpad en geen stil verlies, dus het is
        geen grond om de route te sluiten. */
  if (!staatAan('email', { omgeving })) {
    besluiten.push({ onderdeel: 'E-mail', vlag: 'email', waarom: weigering('email') });
  } else {
    const mail = String(omgeving?.MAIL_MODUS ?? '').trim();
    if (mail === '') {
      gebreken.push({
        variabele: 'MAIL_MODUS', soort: GEBREKSOORT.ONTBREEKT, dienst: 'vibe-website-api',
        waarom: 'zonder MAIL_MODUS staat api/adapters/mail.js in testmodus en verstuurt zij geen '
          + 'enkele rapportagemail; de aanvrager krijgt nooit iets',
      });
    } else if (mail.toLowerCase() !== 'live') {
      gebreken.push({
        variabele: 'MAIL_MODUS', soort: GEBREKSOORT.ONGELDIG, dienst: 'vibe-website-api',
        waarom: `MAIL_MODUS=${JSON.stringify(mail)} is niet 'live', en alles behalve 'live' is `
          + 'testmodus; de aanvrager krijgt dan nooit een rapportage',
      });
    }
  }

  /* ── RAPPORTAGEOPSLAG. Niet de map zelf verplaatsen — api/rapport/opslag.js
        schrijft met reden op waarom de standaard daar blijft staan — maar de
        terugval erop afkeuren zodra het om productie gaat. */
  const pad = String(omgeving?.RAPPORT_OPSLAG ?? '').trim();
  if (pad === '') {
    gebreken.push({
      variabele: 'RAPPORT_OPSLAG', soort: GEBREKSOORT.ONTBREEKT, dienst: 'vibe-website-api',
      waarom: 'zonder RAPPORT_OPSLAG valt api/rapport/opslag.js terug op een map BINNEN de '
        + 'repository; op Railway is dat de container, en die verdwijnt bij de volgende uitrol. '
        + 'De klant houdt dan een link naar een bestand dat niet meer bestaat',
    });
  } else if (ligtBinnen(pad, REPOWORTEL)) {
    gebreken.push({
      variabele: 'RAPPORT_OPSLAG', soort: GEBREKSOORT.CONFLICT, dienst: 'vibe-website-api',
      waarom: 'RAPPORT_OPSLAG wijst naar een pad BINNEN de repository. Dat is dezelfde vluchtige '
        + 'opslag als de terugval, en bij een `git add -A` komen er adresgegevens in de '
        + 'geschiedenis terecht. Hang een volume aan de dienst en wijs daarheen',
    });
  }

  /* ── TESTCONFIGURATIE IN EEN PRODUCTIEVELD. */
  for (const v of VERBODEN_IN_PRODUCTIE) {
    const ruw = omgeving?.[v.naam];
    if (ruw !== undefined && String(ruw).trim() !== '') {
      gebreken.push({
        variabele: v.naam, soort: GEBREKSOORT.CONFLICT, dienst: 'vibe-website-api',
        waarom: `${v.naam} is gezet terwijl deze opstelling als productie geldt: ${v.waarom}`,
      });
    }
  }

  const open = gebreken.length === 0 && besluiten.length === 0;
  return {
    open,
    geldt: true,
    grond: g.grond,
    omgeving: g.omgeving,
    gebreken,
    besluiten,
    publieke_reden: open ? null : publiekeReden({ gebreken, besluiten }),
    interne_reden: open ? null : interneReden({ grond: g.grond, gebreken, besluiten }),
  };
}

/* ============================================================================
   DE TWEE REDENEN, EN WAAROM ZE NIET DEZELFDE TEKST ZIJN
   ----------------------------------------------------------------------------
   DE PUBLIEKE REDEN NOEMT GEEN ENKELE VARIABELENAAM. Een bezoeker die een
   rapportage aanvraagt, hoort te lezen dat de aanvraag nú niet kan worden
   aangenomen en wat hij kan doen — niet welke omgevingsvariabele op welke
   dienst ontbreekt. Dat laatste is inrichtingsinformatie en hoort niet in een
   publiek antwoord; §22 noemt dat de scheiding van publieke en interne
   gegevens.

   DE INTERNE REDEN NOEMT ZE ALLE. Die gaat naar het logboek en naar de
   alarmwacht, en daar is de variabelenaam juist het enige dat helpt. Er staat
   nooit een WAARDE in — alleen namen en soorten.
   ========================================================================== */

export function publiekeReden({ gebreken = [], besluiten = [] } = {}) {
  if (gebreken.length) {
    return 'Wij kunnen uw aanvraag op dit moment niet aannemen: de rapportageverwerking is niet '
      + 'volledig ingericht, en wij bevestigen geen aanvraag die wij niet kunnen verwerken. '
      + 'Onze technische beheerder is hiervan op de hoogte. Neemt u gerust telefonisch contact '
      + 'op, dan pakken wij uw vraag met de hand op.';
  }
  return 'Het online aanvragen van een rapportage staat tijdelijk uit. Neemt u gerust '
    + 'telefonisch contact op, dan pakken wij uw vraag met de hand op.';
}

export function interneReden({ grond = '', gebreken = [], besluiten = [] } = {}) {
  const delen = [`de productiegrendel geldt (${grond})`];
  for (const g of gebreken) delen.push(`${g.soort.toUpperCase()} ${g.variabele}: ${g.waarom}`);
  for (const b of besluiten) delen.push(`VLAG UIT ${b.onderdeel}: ${b.waarom}`);
  return delen.join(' · ');
}
