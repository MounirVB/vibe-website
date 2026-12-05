/* ============================================================================
   WAS DE OPHAALRONDE WERKELIJK EXTERN? — GEMETEN, NIET AANGENOMEN
   ----------------------------------------------------------------------------
   HET DEFECT DAT DEZE MODULE WEGNEEMT, en het stond in de code zelf. In
   `echte-keten.mjs` was de echtheid van de ronde een ECHO VAN EEN PARAMETER:

       const echt = haal === null;
       ...
       grond: echt
         ? 'de ophaalfunctie is het globale `fetch`; deze twee verzoeken zijn
            werkelijk de deur uit'
         : ...

   en de samenvatting zei erover, letterlijk: "`opnemer()` weet hoeveel
   aanroepen hij heeft gedaan, maar niet of zijn eigen `haal` het echte `fetch`
   was; dat weet alleen deze functie, via `echt`." Dat is geen meting. Wie
   `globalThis.fetch` vervangt — een proef die hem afvangt, een proxy, een
   offline kas — krijgt een uitslag die `echt: true` draagt en in proza beweert
   dat twee verzoeken de deur uit gingen, terwijl er niets de deur uit ging.

   EN JUIST DAT IS HET ACCEPTATIECRITERIUM VAN AUT-02: "gemeten met synthetische
   én echte toegestane bronactualisaties". Een ketenproef die zijn eigen ronde
   niet van een surrogaat kan onderscheiden, kan dat criterium niet aantonen.

   ───────────────── WAT HIER WORDT GEMETEN, EN WAAROM JUIST DAT ──────────────
   NIET de identiteit van de ophaalfunctie. Dat was de eerste gedachte en zij is
   NAGEMETEN EN VERWORPEN: op node v24.14.1 is `globalThis.fetch` géén inheemse
   functie — `Function.prototype.toString.call(globalThis.fetch)` levert 317
   tekens JavaScript op met `// eslint-disable-line` erin en zonder
   `[native code]`. Een `[native code]`-controle zou de ECHTE fetch als
   surrogaat aanmerken. Identiteitsvergelijking met een ongerept exemplaar kan
   ook niet: een vervanging die vóór deze module wordt geïnstalleerd, is niet
   meer te onderscheiden van het origineel.

   WEL het ANTWOORD, want daar staat het bewijs in. De webstandaard zegt twee
   dingen die een plaatselijk gebouwd antwoord niet kan nabootsen:

     1 een antwoord van het netwerk is een `Response` VAN DE UITVOEROMGEVING
       ZELF. Een surrogaat dat `{ ok, status, json }` teruggeeft, is dat niet.
     2 `Response.url` is LEEG bij een met `new Response()` gebouwd antwoord en
       gevuld met de uiteindelijke URL bij een antwoord van het netwerk.

   Daarbovenop wordt de BESTEMMING gemeten: elke opgenomen URL moet `https` zijn,
   geen lusadres of privé-adres dragen, en onder de herkomst vallen die de bron
   ZELF aankondigt. Die herkomst wordt niet hier opgeschreven maar meegegeven
   uit het journaal (`regel.herkomst`), zodat er één plek is waar de bron zijn
   adres declareert en deze module geen host vastpint.

   DE OPTIONELE KOPTEKSTEN ZIJN GEEN VOORWAARDE. `date` en `content-type` worden
   GEMELD omdat zij van de server komen, maar de uitspraak hangt er niet van af:
   een bron die geen `Date` meestuurt zou anders een echte ronde als surrogaat
   laten lezen, en dan meet de poort het gedrag van een derde in plaats van het
   onze.

   DRIETALLIG: `true` / `false` / `null`, waar `null` NIET GEMETEN betekent —
   geen opgenomen antwoord, of geen aangekondigde herkomst om tegen te houden.
   `false` betekent GEMETEN NIET-EXTERN en is dus de juiste uitslag voor het
   surrogaat.

   NUL VERZOEKEN. Deze module leest alleen wat `opnemer()` al heeft opgeschreven.
   ========================================================================== */

/** De velden die `opnemer()` per antwoord vastlegt voor deze meting. */
export const ANTWOORDVELDEN = Object.freeze([
  'is_uitvoeromgeving_response', 'antwoord_url', 'koptekstsoort', 'server_datum', 'inhoudssoort',
]);

/**
 * Het bewijs dat op een antwoord van `fetch` te meten valt.
 *
 * Wordt door `opnemer()` aangeroepen vóór het lichaam wordt uitgelezen, want
 * daarna is het antwoord verbruikt. Hij gooit nooit: een surrogaat dat een
 * plat object teruggeeft, hoort een gemeten `false` op te leveren en geen
 * uitzondering die de hele ronde omlegt.
 */
export function antwoordbewijs(r) {
  /* ELKE LEZING STAAT IN EEN EIGEN `probeer()`, en dat is NAGEMETEN en niet
     voorzichtigheid. De toets 'een antwoord dat bij zijn koptekst gooit laat de
     meting niet omvallen' liep rood op `r.url`: een object met een gooiende
     getter legde de hele ophaalronde om op een pad dat alleen over METEN gaat.
     Een meter mag de meting nooit kunnen breken. */
  const probeer = (f) => { try { return f(); } catch { return null; } };
  const kop = (naam) => probeer(() => {
    const v = r?.headers?.get?.(naam);
    return typeof v === 'string' && v ? v : null;
  });
  return {
    is_uitvoeromgeving_response: probeer(
      () => (typeof Response === 'function' ? r instanceof Response : null),
    ),
    antwoord_url: probeer(() => (typeof r?.url === 'string' && r.url ? r.url : null)),
    koptekstsoort: probeer(() => r?.headers?.constructor?.name ?? null),
    server_datum: kop('date'),
    inhoudssoort: kop('content-type'),
  };
}

/* ====================================================== de bestemming */

/**
 * Adressen die binnen deze machine of binnen een privénetwerk liggen.
 *
 * Een ronde die naar een lusadres gaat, gaat niet naar een dienst van een
 * derde; dan is "extern" het verkeerde woord ook als er werkelijk een socket
 * open is gegaan.
 */
export function isBinnenwaarts(hostnaam) {
  const h = String(hostnaam || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local')) return true;
  if (h === '::1' || h === '0.0.0.0') return true;
  if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  if (/^169\.254\./.test(h)) return true;
  return false;
}

/**
 * Valt deze URL onder de herkomst die de bron zelf aankondigt?
 *
 * Op OORSPRONG én padvoorvoegsel, en niet op tekenreeksgelijkheid: de twee
 * verzoeken van PDOK hangen onder dezelfde collectiewortel maar hebben elk een
 * eigen pad en eigen zoekreeks.
 */
export function onderDeHerkomst(url, herkomst) {
  try {
    const u = new URL(String(url));
    const h = new URL(String(herkomst));
    if (u.origin !== h.origin) return false;
    const basis = h.pathname.replace(/\/+$/, '');
    return u.pathname === basis || u.pathname.startsWith(`${basis}/`);
  } catch { return false; }
}

/* ========================================================== de uitspraak */

/**
 * WAS DEZE RONDE EXTERN? Gemeten op de opname.
 *
 * @param {object} opties
 * @param {Array}  opties.opname    de opname van `opnemer()`
 * @param {string} [opties.herkomst] het adres dat de bron zelf aankondigt
 * @returns {{extern: boolean|null, reden: string, antwoorden: Array,
 *            opgenomen: number, extern_gemeten_aantal: number}}
 */
export function meetExterneRonde({ opname = [], herkomst = null } = {}) {
  const antwoorden = (opname || []).map((o) => ({
    url: o.url,
    status: o.status ?? null,
    duur_ms: o.duur_ms ?? null,
    is_uitvoeromgeving_response: o.is_uitvoeromgeving_response ?? null,
    antwoord_url_gevuld: Boolean(o.antwoord_url),
    antwoord_url_zelfde_oorsprong: o.antwoord_url ? zelfdeOorsprong(o.antwoord_url, o.url) : null,
    over_https: protocolVan(o.url) === 'https:',
    binnenwaarts: isBinnenwaarts(hostnaamVan(o.url)),
    onder_de_aangekondigde_herkomst: herkomst ? onderDeHerkomst(o.url, herkomst) : null,
    server_datum: o.server_datum ?? null,
    inhoudssoort: o.inhoudssoort ?? null,
  }));

  if (!antwoorden.length) {
    return {
      extern: null,
      reden: 'er is geen antwoord opgenomen; dan is er niets te meten en is de ronde NIET GEMETEN '
        + 'extern en ook niet gemeten intern',
      antwoorden,
      opgenomen: 0,
      extern_gemeten_aantal: 0,
      herkomst,
    };
  }
  if (!herkomst) {
    return {
      extern: null,
      reden: 'de bron kondigt in het journaal geen herkomst aan; zonder aangekondigd adres is niet te '
        + 'meten of deze bytes van de bedoelde dienst komen',
      antwoorden,
      opgenomen: antwoorden.length,
      extern_gemeten_aantal: 0,
      herkomst,
    };
  }

  const extern = antwoorden.filter((a) => a.is_uitvoeromgeving_response === true
    && a.antwoord_url_gevuld && a.antwoord_url_zelfde_oorsprong === true
    && a.over_https && !a.binnenwaarts && a.onder_de_aangekondigde_herkomst === true);

  if (extern.length === antwoorden.length) {
    return {
      extern: true,
      reden: `alle ${antwoorden.length} opgenomen antwoorden zijn een \`Response\` van de `
        + 'uitvoeromgeving zelf met een gevulde `Response.url` van dezelfde oorsprong — die is leeg '
        + `bij een plaatselijk gebouwd antwoord — over https, geen lusadres, en onder ${herkomst}. `
        + 'GEMETEN op de opname en niet afgeleid uit de gevraagde modus.',
      antwoorden,
      opgenomen: antwoorden.length,
      extern_gemeten_aantal: extern.length,
      herkomst,
    };
  }

  const eerste = antwoorden.find((a) => !extern.includes(a));
  const waarom = [];
  if (eerste.is_uitvoeromgeving_response !== true) {
    waarom.push('het antwoord is geen `Response` van de uitvoeromgeving maar een plaatselijk '
      + 'gebouwd object');
  }
  if (eerste.is_uitvoeromgeving_response === true && !eerste.antwoord_url_gevuld) {
    waarom.push('`Response.url` is leeg, en dat is wat een met `new Response()` gebouwd antwoord '
      + 'oplevert — een antwoord van het netwerk draagt daar zijn uiteindelijke URL');
  }
  if (eerste.antwoord_url_gevuld && eerste.antwoord_url_zelfde_oorsprong === false) {
    waarom.push('`Response.url` wijst naar een andere oorsprong dan de gevraagde URL');
  }
  if (!eerste.over_https) waarom.push('het verzoek ging niet over https');
  if (eerste.binnenwaarts) waarom.push(`${hostnaamVan(eerste.url)} is een lus- of privé-adres`);
  if (eerste.onder_de_aangekondigde_herkomst === false) {
    waarom.push(`de URL valt niet onder de aangekondigde herkomst ${herkomst}`);
  }

  return {
    extern: false,
    reden: `${extern.length} van de ${antwoorden.length} opgenomen antwoorden zijn gemeten extern. `
      + `Het eerste dat dat niet is: ${eerste.url} — ${waarom.join('; ')}.`,
    antwoorden,
    opgenomen: antwoorden.length,
    extern_gemeten_aantal: extern.length,
    herkomst,
  };
}

/* =========================================================== de kleine hulp */

function protocolVan(url) {
  try { return new URL(String(url)).protocol; } catch { return null; }
}

function hostnaamVan(url) {
  try { return new URL(String(url)).hostname; } catch { return null; }
}

function zelfdeOorsprong(a, b) {
  try { return new URL(String(a)).origin === new URL(String(b)).origin; } catch { return false; }
}
