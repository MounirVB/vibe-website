/* ============================================================================
   DE DIENSTENTABEL VAN DE ACTIVERINGSPROCEDURE — EN HAAR BEOORDELING
   ----------------------------------------------------------------------------
   Deze module bestaat omdat `scripts/activeer.mjs` een SCRIPT is: zij meet bij
   het laden en sluit af met `process.exit(0)`. Een toets die haar tabel wil
   nameten, kan haar daarom niet importeren. De tabel en de beoordeling staan
   hier, zodat beide één bron hebben en toetsbaar zijn.

   GEMETEN GAT (C39 / G-d2420756): de activeringsprocedure keurde de CRM-dienst
   op `INTEL_CRM_TOKEN` en `INTEL_CRM_SOORT`. `api/adapters/crm.js` leest die
   twee nergens — gemeten met `process.env.`-treffers op de code met het
   commentaar eruit. De variabelen die het live-pad WEL leest, stonden niet in
   de procedure en in geen document. Stap 2 van de uitvoeringsstappen in
   `docs/strategisch-dossier/directie-actielijst.md` keurde daarmee een dienst
   op de verkeerde namen: `node scripts/activeer.mjs` kon "configuratie
   volledig" zeggen terwijl het leadeindpunt niet was ingesteld, en kon
   "ONTBREEKT" zeggen over twee namen die voor de leadoverdracht niets doen.

   DE REPARATIE IS GEEN TWEEDE LIJST. De CRM-dienst LEEST
   `CONFIGURATIEVARIABELEN` uit de adapter zelf. Komt er daar een variabele bij,
   dan draagt deze procedure hem meteen, en
   `api/adapters/test/crm-projectie.test.mjs` houdt die tabel op zijn beurt
   gelijk aan de code. De koppeling is daarmee gesloten in plaats van
   overgeschreven.
   ========================================================================== */
import { CONFIGURATIEVARIABELEN } from '../api/adapters/crm.js';

/* ============================================================================
   WAT DE VELDEN BETEKENEN — en waarom `variabelen` en `instelbaar` twee dingen
   zijn
   ----------------------------------------------------------------------------
   `variabelen`  HARDE EIS. Zonder deze naam in de omgeving kan de dienst niet
                 worden bevraagd. Ontbreekt er één, dan is de configuratie
                 onvolledig en wordt er geen proef gedaan.
   `instelbaar`  DE VARIABELEN DIE DE IMPLEMENTATIE LEEST EN DIE EEN TERUGVAL
                 HEBBEN. Afwezigheid is hier geen defect, maar zij is ook niet
                 niets: de terugval bepaalt dan waar het verkeer heen gaat, en
                 dat hoort een mens te zien vóór hij livemodus aanzet.
   `niet_gelezen` NAMEN DIE BIJ DEZE DIENST HOREN IN EEN ANDERE LAAG en die de
                 adapter van deze keten niet leest. Zij staan erbij omdat zij
                 ergens anders wél iets doen; zij bepalen de gradatie niet.
   ========================================================================== */

/** De twee namen waarop deze procedure de CRM-dienst tot ronde 3 keurde. */
export const INTEL_CRM_NAMEN = Object.freeze(['INTEL_CRM_SOORT', 'INTEL_CRM_TOKEN']);

export const DIENSTEN = Object.freeze([
  {
    sleutel: 'crm',
    naam: 'CRM',
    eis: 'INT-01',
    /* GEEN HARDE EIS, EN DAT IS DE MEETUITKOMST ZELF. De leadadapter leest
       geen geheim: de leadroute wordt bereikt zonder sleutel, met hoogstens een
       optionele kopregel voor proefverkeer. Hier een naam neerzetten die wél
       verplicht klinkt, zou een eis verzinnen die de code niet stelt. */
    variabelen: [],
    /* DE ZES NAMEN KOMEN UIT DE ADAPTER. Zie de kop van dit bestand. */
    instelbaar: CONFIGURATIEVARIABELEN,
    niet_gelezen: INTEL_CRM_NAMEN,
    waarom_niet_gelezen:
      'Deze twee horen bij de statusrapporteur van de intelligencelaag '
      + '(intelligence/src/kern/config.ts · KOPPELING_EIS.crm). Die draagt voor `crm` `routes: []` en '
      + 'heeft dus geen client; wat zij doen is de funnelstappen aanvraag, afspraak, voorstel en '
      + 'gewonnen op ONBEKEND zetten (intelligence/src/analytics/koppelingen.ts · funnelBeeld). '
      + 'api/adapters/crm.js leest ze nergens, dus bepalen zij de gradatie van de leadoverdracht niet.',
    adapter: 'api/adapters/crm.js',
    modusvariabele: 'CRM_MODUS',
    afhankelijk: 'de leadoverdracht en de herleidbaarheid van omzet naar acquisitiebron',
    /* GEEN LEESPROEF, EN DE REDEN IS VERANDERD. Tot ronde 3 stond hier dat het
       endpoint onbekend was. Dat is niet meer waar: `LEAD_EINDPUNT` noemt het,
       met een terugval op de leadroute van het dashboard. Wat er NIET is, is
       een LEESverzoek: die route is een POST-route, en een proef die haar
       bereikbaarheid meet door er iets naartoe te sturen, maakt het live record
       dat §50 uitsluit. */
    proef: null,
    waarom_geen_proef:
      'de leadroute is een SCHRIJFroute (POST); er is geen leesverzoek dat haar bereikbaarheid meet '
      + 'zonder een record aan te maken, en §50 sluit af met "maak geen live records aan". Wat hier '
      + 'wel wordt gemeten is de configuratie: welke variabelen de adapter leest en welke daarvan gezet zijn',
  },
  {
    sleutel: 'mail',
    naam: 'E-maildienst',
    eis: 'INT-02',
    variabelen: ['RESEND_API_KEY'],
    adapter: 'api/adapters/mail.js',
    modusvariabele: 'MAIL_MODUS',
    afhankelijk: 'zeven van de negen opvolgacties van §12 zijn mailacties',
    /* HET ACCOUNT WORDT BEVRAAGD, NIET EEN VERZENDING GEDAAN. Dit endpoint
       geeft de geverifieerde afzenderdomeinen terug; dat is precies wat er voor
       activering moet kloppen, en er gaat geen bericht naar iemand. */
    proef: (env, { leesproef }) => leesproef('https://api.resend.com/domains', {
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}` },
    }),
    proeftekst: 'GET /domains bij de maildienst — de geverifieerde afzenderdomeinen, geen verzending',
  },
  {
    sleutel: 'ep_online',
    naam: 'EP-Online (energielabels)',
    eis: 'INT-03',
    variabelen: ['RAPPORT_EP_ONLINE_SLEUTEL'],
    adapter: null,
    afhankelijk: 'het energielabelveld in de rapportage',
    proef: null,
    waarom_geen_proef:
      'dit is geen sleutelvraag maar een LICENTIEvraag: RECHTEN.ep_online staat op '
      + 'klantrapport:false, en de licentiepoort weigert het veld met de reden erbij. Een sleutel '
      + 'verandert dat recht niet',
  },
  {
    sleutel: 'gsc',
    naam: 'Google Search Console',
    eis: 'INT-05',
    variabelen: ['INTEL_GSC_CLIENT_EMAIL', 'INTEL_GSC_PRIVATE_KEY', 'INTEL_GSC_SITE_URL'],
    adapter: null,
    afhankelijk: 'elke uitspraak over vindbaarheid',
    proef: null,
    waarom_geen_proef:
      'Search Console vraagt een OAuth-ondertekening met een servicesleutel; dat is geen '
      + 'leesverzoek met een kop erin en het hoort niet in een bereikbaarheidsproef',
  },
  {
    sleutel: 'ga4',
    naam: 'Google Analytics 4',
    eis: 'INT-05',
    variabelen: ['INTEL_GA4_PROPERTY_ID', 'INTEL_GA4_CLIENT_EMAIL', 'INTEL_GA4_PRIVATE_KEY'],
    adapter: null,
    afhankelijk: 'elke uitspraak over conversie',
    proef: null,
    waarom_geen_proef: 'zelfde grond als Search Console: een OAuth-ondertekening',
  },
  {
    sleutel: 'kvk',
    naam: 'KVK',
    eis: null,
    variabelen: ['RAPPORT_KVK_SLEUTEL'],
    adapter: null,
    afhankelijk: 'organisatiegegevens bij een aanvraag',
    proef: null,
    waarom_geen_proef: 'in deze sessie is geen KVK-endpoint gemeten',
  },
  {
    sleutel: 'dso',
    naam: 'DSO / Ozon (omgevingswet)',
    eis: null,
    variabelen: ['RAPPORT_DSO_SLEUTEL'],
    adapter: null,
    afhankelijk: 'de wetgevingsmodule',
    proef: null,
    waarom_geen_proef: 'in deze sessie is geen DSO-endpoint gemeten',
  },
]);

/** Aanwezig of afwezig — nooit de waarde, nooit een deel ervan. */
export function staatErIn(naam, env = process.env) {
  const v = env[naam];
  return typeof v === 'string' && v.trim().length > 0;
}

/* ============================================================================
   DE BEOORDELING VAN ÉÉN DIENST
   ----------------------------------------------------------------------------
   EEN LEGE EISENLIJST IS GEEN VOLLEDIGE CONFIGURATIE. `[].filter(...)` geeft
   een lege lijst en `ontbreekt.length === 0` leest dan als "alles staat er" —
   precies de val waarin een afwezige waarde als waarde leest. De CRM-dienst
   heeft met opzet een lege eisenlijst, en zou daarmee zonder deze grendel
   "configuratie volledig" melden en op gradatie B uitkomen zonder dat er iets
   is gemeten.

   DE GRADATIE VOLGT WAT ER IS GEMETEN en nooit "de sleutel staat er". Een
   sleutel die er staat maar waarmee de dienst 401 geeft, is geen gereedheid.
   ========================================================================== */
export function beoordeelDienst(dienst, env = process.env, proef = null) {
  const eisen = Array.isArray(dienst.variabelen) ? dienst.variabelen : [];
  const ontbreekt = eisen.filter((v) => !staatErIn(v, env));
  const volledig = eisen.length > 0 && ontbreekt.length === 0;

  const instelbaar = (dienst.instelbaar || []).map((v) => ({
    naam: v.naam,
    waarvoor: v.waarvoor,
    verplicht: v.verplicht === true,
    terugval: v.terugval ?? null,
    gezet: staatErIn(v.naam, env),
  }));
  const gezet = instelbaar.filter((v) => v.gezet).length;

  let gradatie;
  let grond;
  if (eisen.length === 0) {
    /* GEEN HARDE EIS: de gradatie hangt dan niet aan een sleutel. Wat er te
       zeggen valt, is of de implementatie op haar terugval loopt. */
    gradatie = dienst.adapter ? 'A' : '—';
    grond = instelbaar.length === 0
      ? 'deze dienst stelt geen enkele eis en leest geen instelbare variabele; er is hier niets gemeten'
      : `deze dienst vraagt geen geheim. De implementatie leest ${instelbaar.length} instelbare `
        + `variabelen en ${gezet} daarvan ${gezet === 1 ? 'is' : 'zijn'} gezet; voor de rest geldt de `
        + 'terugval. Dat is een configuratiemeting en geen bereikbaarheidsproef';
  } else if (!volledig) {
    gradatie = dienst.adapter ? 'A' : '—';
    grond = dienst.adapter
      ? `de adapter bestaat en is getoetst; de sleutel ontbreekt (${ontbreekt.join(', ')})`
      : `er is geen adapter en geen sleutel (${ontbreekt.join(', ')})`;
  } else if (!proef) {
    gradatie = dienst.adapter ? 'A' : '—';
    grond = `de configuratie is volledig, maar er is geen proef gedaan: ${dienst.waarom_geen_proef}`;
  } else if (proef.ok && proef.status >= 200 && proef.status < 300) {
    gradatie = 'B';
    grond = `de dienst antwoordde ${proef.status} op een leesverzoek`;
  } else if (proef.ok && (proef.status === 401 || proef.status === 403)) {
    gradatie = 'A';
    grond = `de dienst is bereikbaar maar WEIGERT de sleutel (${proef.status}); de sleutel is onjuist of mist een recht`;
  } else {
    gradatie = 'A';
    grond = proef.ok ? `de dienst antwoordde ${proef.status}` : `de dienst antwoordde niet: ${proef.waarom}`;
  }

  return {
    ontbreekt,
    volledig,
    instelbaar,
    instelbaar_gezet: gezet,
    niet_gelezen: dienst.niet_gelezen ? [...dienst.niet_gelezen] : [],
    gradatie,
    grond,
  };
}
