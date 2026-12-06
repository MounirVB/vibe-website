/* ============================================================
   ANALYTICS — DE ENE SEARCH CONSOLE-CLIENT, WAAR BEIDE LAGEN UIT LEZEN
   ------------------------------------------------------------
   WAAROM DIT BESTAND BESTAAT.

   Tot 7 december 2026 riepen TWEE lagen in deze repository dezelfde
   Search Console-API aan, elk met een eigen JWT-ondertekenaar, een eigen
   basis-URL, een eigen tijdslimiet en een eigen URL-opbouw:

     intelligence/src/analytics/gsc.ts     searchconsole.googleapis.com
     scripts/seo/analytics/gsc-api.mjs     www.googleapis.com

   Een GEDEELDE CONSTANTE is daarvoor eerder geprobeerd en zij was niet
   genoeg: `BASIS` in gsc-api.mjs benoemde de tweede host met bestand en
   regelnummer, en maakte de naad daarmee ZICHTBAAR in plaats van dicht.
   Er bleven twee ondertekenaars, twee URL-opbouwen en twee tijdslimieten.

   Dit bestand is die ene implementatie. De drie aanroepen die de API
   heeft — de tokenwissel, `sites.list` en `searchAnalytics.query` —
   staan hier één keer, en beide lagen lezen hier uit.

   ------------------------------------------------------------
   DE RICHTING VAN DE AFHANKELIJKHEID IS GEMETEN, NIET GEKOZEN

   De client moet onder `intelligence/` leven en niet onder `scripts/`.
   Vier onafhankelijke metingen van 7 december 2026 wijzen dezelfde kant
   op, en alle vier zeggen: `scripts/` zit NIET in de uitrolboom van de
   intelligence-diensten.

     1 `intelligence/railpack.json` bestaat en draagt `provider: node`.
       Een railpack-bestand in een submap wordt alleen gelezen wanneer
       dat de bouwwortel van de dienst is.
     2 `scripts/release/deploymentplan.mjs` legt voor de AL DRAAIENDE
       dienst `vibe-intel-worker` vast: `root: 'intelligence'`,
       `installeren: '(intelligence/railpack.json)'`,
       `starten: 'npm run worker'`, `bestaat_al: true`.
     3 `data/infrastructuur/railway-productie.json` meet per dienst het
       startcommando: `npm run worker`, `npm run dashboard` en
       `npm run planner`. Geen van die drie scripts staat in de
       `package.json` van de WORTEL; ze staan uitsluitend in
       `intelligence/package.json`. Vanuit de wortel zou `npm run worker`
       dus falen op "Missing script".
     4 De wortel-`railpack.json` draagt `provider: staticfile` en sluit
       `scripts/**` EN `intelligence/**` beide uit, dus de statische host
       draagt geen van beide.

   WAT NIET IS GEMETEN: de Railway-instelling `rootDirectory` zelf. De
   inventaris draagt dat veld niet. De vier metingen hierboven zijn
   afgeleid uit deze boom en niet uit het platform.

   DAARMEE IS DE RICHTING EENZIJDIG VEILIG. Een client die in `scripts/`
   leeft en door `intelligence/` wordt geïmporteerd, breekt zodra die
   dienst vanuit `intelligence/` uitrolt. Omgekeerd kan het niet breken:
   `scripts/` draait uitsluitend lokaal — ook zijn eigen kop zegt
   `railway run --service vibe-intel-worker -- node scripts/...`, en
   `railway run` draait LOKAAL met de variabelen van die dienst.

   EN DE OVERSTEEK BESTAAT: Node 24 streept types weg zonder loader, dus
   een `.mjs` mag een `.ts` importeren. GEMETEN op node v24.14.1 met een
   module met typeannotaties: geïmporteerd uit een `.mjs`, exitcode 0,
   zonder vlag en zonder waarschuwing. `intelligence/tsconfig.json` houdt
   dat afdwingbaar met `erasableSyntaxOnly`.

   ------------------------------------------------------------
   DE HOSTKEUZE IS CONFIGUREERBAAR, MET PER LAAG DE HUIDIGE WAARDE

   DIT IS DE KERN VAN DE EENMAKING EN HET IS GEEN VOORBEHOUD. De twee
   hosts zijn geen smaakverschil: zij horen bij twee standen van een
   EXTERNE configuratie.

     www.googleapis.com/webmasters/v3
       GEMETEN 5 december 2026 vanuit deze boom: token HTTP 200,
       GET /sites HTTP 200, searchAnalytics/query HTTP 200.
     searchconsole.googleapis.com/webmasters/v3
       De kop van gsc.ts legt de meting van 1 november 2026 vast: HTTP
       403 "Google Search Console API has not been used in project
       982954656950 before or it is disabled".

   OF DE PRODUCTIEDIENST DIE API INTUSSEN WÉL HEEFT INGESCHAKELD, IS NIET
   GEMETEN — daar is een meting binnen die container voor nodig. Werkt de
   TS-host daar, dan zou omschakelen naar de andere een REGRESSIE IN
   PRODUCTIE zijn. Een stille gedragswijziging in een uitgerolde dienst
   is erger dan een gat dat open blijft.

   Daarom verandert deze eenmaking GEEN gedrag. Elke laag houdt zijn
   eigen profiel met zijn HUIDIGE host en zijn HUIDIGE tijdslimieten; het
   omzetten is een expliciete handeling met een eigen variabele, en zonder
   die variabele is de uitkomst byte-identiek aan wat er stond.
   ============================================================ */

import { createSign } from "node:crypto";

/* ------------------------------------------------------------------ */
/* WAT VAN DE TWEE LAGEN AL GELIJK WAS, en dat is niet niets: beide
   lagen gebruikten letterlijk dezelfde token-URL en dezelfde scope. Dat
   maakte de naad precies één basis-URL en twee tijdslimieten groot. */

export const GSC_TOKEN_URL = "https://oauth2.googleapis.com/token";

/** Alleen lezen. Geen laag schrijft ooit naar Search Console. */
export const GSC_SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";

/* ------------------------------------------------------------------ */
/* DE TWEE HOSTEN, als DATA en niet als keuze. Beide namen staan hier
   één keer, zodat er geen derde bij kan komen zonder dat het opvalt. */

export const GSC_HOSTEN = Object.freeze({
  /** GEMETEN werkend op 5 december 2026 vanuit deze boom. */
  WWW: "https://www.googleapis.com/webmasters/v3",
  /** HTTP 403 gemeten op 1 november 2026 tenzij de API in GCP aanstaat. */
  SEARCHCONSOLE: "https://searchconsole.googleapis.com/webmasters/v3",
});

export type GscLaag = "intelligence" | "scripts";

export type GscProfiel = {
  readonly laag: GscLaag;
  /** De host die DEZE laag vandaag gebruikt. Standaard, geen voorschrift. */
  readonly basis: string;
  /** De tijdslimieten die DEZE laag vandaag gebruikt, in milliseconden. */
  readonly tijdslimiet: { readonly token: number; readonly sites: number; readonly query: number };
  /** De variabele die alleen DEZE laag omzet. */
  readonly sleutel: string;
  readonly herkomst: string;
};

/**
 * Per laag wat die laag VANDAAG doet.
 *
 * ELK GETAL HIER IS OVERGENOMEN UIT DE LAAG ZELF en niet gelijkgetrokken.
 * De tijdslimieten liepen uiteen — token 20s tegen 25s, sites 30s tegen
 * 25s — en ze samenvoegen op één waarde zou in de ene richting een
 * langzame aanroep laten afbreken die vandaag nog slaagt. Dat is precies
 * de stille gedragswijziging die deze eenmaking niet mag maken.
 */
export const GSC_PROFIELEN: Readonly<Record<GscLaag, GscProfiel>> = Object.freeze({
  intelligence: Object.freeze({
    laag: "intelligence" as const,
    basis: GSC_HOSTEN.SEARCHCONSOLE,
    tijdslimiet: Object.freeze({ token: 20_000, sites: 30_000, query: 60_000 }),
    sleutel: "INTEL_GSC_BASIS_URL",
    herkomst:
      "de waarden van intelligence/src/analytics/gsc.ts zoals die er op 7 december 2026 " +
      "stonden: SITES_URL en ZOEK_URL op searchconsole.googleapis.com, token 20s, sites 30s, " +
      "query 60s",
  }),
  scripts: Object.freeze({
    laag: "scripts" as const,
    basis: GSC_HOSTEN.WWW,
    tijdslimiet: Object.freeze({ token: 25_000, sites: 25_000, query: 60_000 }),
    sleutel: "SEO_GSC_BASIS_URL",
    herkomst:
      "de waarden van scripts/seo/analytics/gsc-api.mjs zoals die er op 7 december 2026 " +
      "stonden: BASIS.gebruikt op www.googleapis.com, token 25s, sites 25s, query 60s",
  }),
});

/** De variabele die BEIDE lagen tegelijk omzet. Een bewuste convergentie. */
export const GSC_BASIS_SLEUTEL_BEIDE = "GSC_BASIS_URL";

export type BasisKeuze = {
  readonly basis: string;
  /** Waar deze waarde vandaan komt; hij staat in elke uitkomst. */
  readonly herkomst: "PROFIEL_STANDAARD" | "EIGEN_VARIABELE" | "GEDEELDE_VARIABELE";
  /** `null` wanneer er niets is geweigerd. */
  readonly geweigerd: string | null;
};

/**
 * De basis-URL van een laag. Zonder variabele is dat de HUIDIGE waarde.
 *
 * DE PRECEDENTIE IS EIGEN BOVEN GEDEELD, en dat is met reden: `scripts/`
 * draait langs `railway run --service vibe-intel-worker`, dus met de
 * variabelen VAN DIE DIENST. Eén gedeelde variabele zonder eigen
 * variabele erboven zou daarmee geen keuze zijn maar een koppeling.
 *
 * EEN ONBRUIKBARE WAARDE WORDT GEWEIGERD EN NIET GEBRUIKT. Een lege of
 * niet-https waarde valt terug op de standaard MET de reden erbij; stil
 * doorgaan zou van een typefout een stille hostwissel maken.
 */
export function kiesBasis(
  laag: GscLaag,
  omgeving: Record<string, string | undefined> = process.env,
): BasisKeuze {
  const profiel = GSC_PROFIELEN[laag];
  const kandidaten: readonly { readonly waarde: string; readonly herkomst: BasisKeuze["herkomst"] }[] = [
    { waarde: (omgeving[profiel.sleutel] ?? "").trim(), herkomst: "EIGEN_VARIABELE" },
    { waarde: (omgeving[GSC_BASIS_SLEUTEL_BEIDE] ?? "").trim(), herkomst: "GEDEELDE_VARIABELE" },
  ];
  for (const k of kandidaten) {
    if (k.waarde === "") continue;
    if (!k.waarde.startsWith("https://")) {
      return {
        basis: profiel.basis,
        herkomst: "PROFIEL_STANDAARD",
        geweigerd:
          `${k.herkomst === "EIGEN_VARIABELE" ? profiel.sleutel : GSC_BASIS_SLEUTEL_BEIDE} is ` +
          `gezet op een waarde die niet met https:// begint; de laag houdt zijn eigen host ` +
          `(${profiel.basis}) in plaats van een halve URL aan te roepen`,
      };
    }
    return { basis: k.waarde.replace(/\/+$/, ""), herkomst: k.herkomst, geweigerd: null };
  }
  return { basis: profiel.basis, herkomst: "PROFIEL_STANDAARD", geweigerd: null };
}

/* ------------------------------------------------------------------ */
/* DE URL-OPBOUW, één keer. Twee lagen die hem zelf samenstelden, is twee
   plaatsen waar `encodeURIComponent` kan worden vergeten. */

export function sitesUrl(basis: string): string {
  return `${basis}/sites`;
}

export function queryUrl(basis: string, property: string): string {
  return `${basis}/sites/${encodeURIComponent(property)}/searchAnalytics/query`;
}

/* ------------------------------------------------------------------ */
/* HET VERZOEK EN HET ANTWOORD, ZO SMAL GETYPEERD DAT BEIDE LAGEN HUN
   EIGEN TESTADAPTER HOUDEN.

   DE VORM VAN DE BESTAANDE ADAPTERS IS OPGEVRAAGD VOORDAT DIT TYPE IS
   GESCHREVEN, en dat was nodig. `scripts/seo/test/gsc-import-api.test.mjs`
   bouwt antwoorden met UITSLUITEND `json: async () => …` en zonder
   `text()`; `intelligence/src/analytics/gsc.ts` leest juist `text()` om
   een 403 van Google op zijn tekst te kunnen classificeren. Een client
   die alleen `text()` aanroept, zou die eerste toets omverhalen — en dat
   bestand ligt buiten deze reparatie. Daarom leest `leesLijf()` het
   antwoord via `text()` wanneer dat bestaat en via `json()` wanneer niet,
   en geeft hij BEIDE vormen terug. */

export type GscVerzoek = {
  readonly method?: string;
  readonly headers?: Record<string, string>;
  readonly body?: string | URLSearchParams;
  readonly signal?: AbortSignal;
};

export type GscRuwAntwoord = {
  readonly status: number;
  readonly text?: () => Promise<string>;
  readonly json?: () => Promise<unknown>;
};

export type GscFetch = (url: string, opties: GscVerzoek) => Promise<GscRuwAntwoord>;

export type GscAntwoord = {
  readonly status: number;
  readonly ok: boolean;
  /** De ruwe tekst, voor wie een foutmelding van Google moet classificeren. */
  readonly tekst: string;
  /** Het ontlede lijf, of `null` als het niet te ontleden was. NULL IS GEEN {}. */
  readonly lijf: unknown;
};

async function leesLijf(r: GscRuwAntwoord): Promise<{ tekst: string; lijf: unknown }> {
  if (typeof r.text === "function") {
    const tekst = await r.text();
    try {
      return { tekst, lijf: JSON.parse(tekst) };
    } catch {
      return { tekst, lijf: null };
    }
  }
  if (typeof r.json === "function") {
    let lijf: unknown = null;
    try {
      lijf = await r.json();
    } catch {
      lijf = null;
    }
    return { tekst: lijf === null ? "" : JSON.stringify(lijf), lijf };
  }
  return { tekst: "", lijf: null };
}

/* ------------------------------------------------------------------ */
/* DE TOKENWISSEL — ÉÉN ONDERTEKENAAR */

export type GscSleutel = {
  readonly clientEmail: string;
  readonly privateKey: string;
};

const b64url = (b: Buffer | string): string => Buffer.from(b).toString("base64url");

/**
 * Het ondertekende JWT. Apart van de aanroep, zodat de ondertekening zelf
 * zonder netwerk te toetsen is.
 *
 * `nu` IS IN SECONDEN en niet in milliseconden. De twee lagen gaven hem
 * verschillend aan — gsc.ts in seconden, gsc-api.mjs in milliseconden —
 * en die twee hier samenvoegen op één parameter zonder de eenheid in de
 * naam te zetten, is een factor duizend die niemand aan een token ziet.
 */
export function maakJwt(
  sleutel: GscSleutel,
  { scope = GSC_SCOPE, nuSeconden }: { readonly scope?: string; readonly nuSeconden: number },
): string {
  const kop = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const lading = b64url(
    JSON.stringify({
      iss: sleutel.clientEmail,
      scope,
      aud: GSC_TOKEN_URL,
      iat: nuSeconden,
      exp: nuSeconden + 3600,
    }),
  );
  const tekenaar = createSign("RSA-SHA256");
  tekenaar.update(`${kop}.${lading}`);
  return `${kop}.${lading}.${b64url(tekenaar.sign(sleutel.privateKey))}`;
}

export type TokenUitkomst = {
  readonly status: number;
  readonly ok: boolean;
  /** `null` betekent: geen token. Nooit een lege tekenreeks. */
  readonly token: string | null;
  /** Wat een logregel nodig heeft zonder de tokenwaarde te lezen. */
  readonly heeftToken: boolean;
  readonly tekst: string;
  readonly fout: string | null;
};

/**
 * Wissel de sleutel om voor een toegangstoken.
 *
 * GOOIT NOOIT op een HTTP-status. De ene laag gooit een `IntelFout` en de
 * andere geeft een uitkomst terug; welke van die twee het is, hoort bij de
 * laag en niet bij de client. De client meet, de laag beslist.
 *
 * EN DE TOKENWAARDE WORDT NOOIT IN `tekst` MEEGEGEVEN WANNEER HET GOED
 * GING: `tekst` blijft leeg bij HTTP 200. Bij een fout is de tekst van
 * Google juist het enige dat de oorzaak noemt, en die bevat per definitie
 * geen token.
 */
export async function wisselToken(
  sleutel: GscSleutel,
  {
    scope = GSC_SCOPE,
    nuSeconden = Math.floor(Date.now() / 1000),
    fetchImpl = fetch as unknown as GscFetch,
    tijdslimietMs,
  }: {
    readonly scope?: string;
    readonly nuSeconden?: number;
    readonly fetchImpl?: GscFetch;
    readonly tijdslimietMs: number;
  },
): Promise<TokenUitkomst> {
  const jwt = maakJwt(sleutel, { scope, nuSeconden });
  const r = await fetchImpl(GSC_TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
    signal: AbortSignal.timeout(tijdslimietMs),
  });
  const { tekst, lijf } = await leesLijf(r);
  const o = (lijf ?? {}) as { access_token?: string; error?: string; error_description?: string };
  const token = typeof o.access_token === "string" && o.access_token !== "" ? o.access_token : null;
  return {
    status: r.status,
    ok: r.status === 200,
    token,
    heeftToken: token !== null,
    tekst: token === null ? tekst : "",
    fout: o.error_description ?? o.error ?? null,
  };
}

/* ------------------------------------------------------------------ */
/* sites.list EN searchAnalytics.query — ÉÉN AANROEP PER ENDPOINT */

export async function haalSites({
  token,
  basis,
  fetchImpl = fetch as unknown as GscFetch,
  tijdslimietMs,
}: {
  readonly token: string;
  readonly basis: string;
  readonly fetchImpl?: GscFetch;
  readonly tijdslimietMs: number;
}): Promise<GscAntwoord> {
  const r = await fetchImpl(sitesUrl(basis), {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(tijdslimietMs),
  });
  const { tekst, lijf } = await leesLijf(r);
  return { status: r.status, ok: r.status === 200, tekst, lijf };
}

/**
 * Eén vraag aan searchAnalytics.query.
 *
 * `vraag` GAAT ONGEWIJZIGD DOOR `JSON.stringify` HEEN en wordt hier niet
 * samengesteld. De twee lagen vragen verschillende dingen — de ene met
 * `dataState: "final"` en vijf dimensies, de andere met `type: "web"` en
 * `startRow` — en dat is geen naad maar hun eigen vraag. Zou deze client
 * het lichaam opbouwen, dan zou de eenmaking stil de vraag van een
 * uitgerolde dienst veranderen.
 */
export async function vraagSearchAnalytics({
  token,
  basis,
  property,
  vraag,
  fetchImpl = fetch as unknown as GscFetch,
  tijdslimietMs,
}: {
  readonly token: string;
  readonly basis: string;
  readonly property: string;
  readonly vraag: object;
  readonly fetchImpl?: GscFetch;
  readonly tijdslimietMs: number;
}): Promise<GscAntwoord> {
  if (property === "") {
    throw new Error(
      "vraagSearchAnalytics() vraagt een property; zonder property is er niets te vragen",
    );
  }
  const r = await fetchImpl(queryUrl(basis, property), {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(vraag),
    signal: AbortSignal.timeout(tijdslimietMs),
  });
  const { tekst, lijf } = await leesLijf(r);
  return { status: r.status, ok: r.status === 200, tekst, lijf };
}

/* ------------------------------------------------------------------ */
/**
 * WIE ER UIT DEZE CLIENT LEEST, als data en niet als commentaar.
 *
 * Dit veld bestaat zodat een toets de EIGENSCHAP kan meten in plaats van
 * een vindplaats: elke laag die hier staat, hoort dit bestand werkelijk
 * te importeren. Komt er een derde laag bij die zijn eigen ondertekenaar
 * meeneemt, dan staat hij hier niet en wordt de toets rood.
 */
export const GSC_AFNEMERS = Object.freeze([
  "intelligence/src/analytics/gsc.ts",
  "scripts/seo/analytics/gsc-api.mjs",
]);
