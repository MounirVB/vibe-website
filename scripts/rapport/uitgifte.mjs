/* ============================================================================
   REPORT ENGINE — UITGIFTE VAN DE PDF
   ----------------------------------------------------------------------------
   Acceptatiecriterium A1.9: de PDF mag NIET op een voorspelbaar pad bereikbaar
   zijn. Een rapport draagt het adres van een pand, de naam van een gemeente en
   straks een energielabel; wie het pad kan raden, kan het rapport van een
   ander lezen.

   De oplossing is een ondertekende, verlopende verwijzing:

     /r/<rapport_id>?t=<vervaltijd>&s=<handtekening>

   De handtekening is HMAC-SHA256 over rapport_id en vervaltijd, met een sleutel
   die UITSLUITEND uit de omgeving komt. Er staat geen sleutel in deze
   repository en die komt er ook niet.

   VIJF DINGEN DIE HIER MET OPZET ZO ZIJN:

   1. De vergelijking van handtekeningen gaat via `timingSafeEqual`. Een gewone
      `===` lekt via de looptijd hoeveel tekens klopten, en dan is een
      handtekening in duizenden pogingen te raden in plaats van nooit.
   2. Het rapport-id is 128 bits uit `randomBytes`, niet een volgnummer en niet
      de dataversie. Een dataversie is een hash van de INHOUD: twee aanvragen
      voor hetzelfde pand geven dezelfde dataversie, en dan zou de een het
      rapport van de ander kunnen opvragen.
   3. De vervaltijd staat IN de ondertekende tekst. Buiten de handtekening zou
      een ontvanger hem zelf kunnen oprekken.
   4. Een verlopen link geeft dezelfde foutvorm als een ongeldige handtekening,
      maar met een eigen reden. Dat onderscheid is veilig: het verraadt niets
      over het bestaan van het rapport.
   5. Er wordt NIETS gelogd wat in de verwijzing staat. Een ondertekende link in
      een serverlog is een ondertekende link die iedereen met logtoegang kan
      gebruiken.
   ========================================================================== */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const REDEN = {
  GELDIG: 'GELDIG',
  VERLOPEN: 'VERLOPEN',
  ONGELDIG: 'ONGELDIG',
  GEEN_SLEUTEL: 'GEEN_SLEUTEL',
  /* Een OFFERTE zonder de twee menselijke goedkeuringen. Zie `DOCUMENTSOORT`
     hieronder: dit is geen technische fout maar een geweigerde uitgifte. */
  GEEN_GOEDKEURING: 'GEEN_GOEDKEURING',
};

/* ============================================================================
   TWEE SOORTEN DOCUMENT OP ÉÉN UITGIFTEROUTE — EN DAT IS NIET VANZELF VEILIG
   ----------------------------------------------------------------------------
   G-2a00ccd8 vroeg een OFFERTEDOCUMENT, en dat bestaat sinds 6 december 2026:
   `scripts/rapport/niveaudocument.mjs · offertedocument()` stelt hem samen en
   `render.mjs` maakt er dezelfde PDF van als van een rapportage. Daarmee komt er
   een tweede soort document op deze uitgifteroute, en dat brengt twee eisen mee
   die een rapportage niet heeft.

   EIS 1 · DE SOORT ZIT IN DE HANDTEKENING.
   Zonder dat zou een ontvanger van een RAPPORTAGElink diezelfde link kunnen
   gebruiken om de OFFERTE op te halen, zodra beide onder hetzelfde id worden
   uitgegeven. Dat is precies het gat waarvoor punt 2 van de koptekst hierboven
   bestaat — "twee aanvragen voor hetzelfde pand geven dezelfde dataversie" —
   maar dan tussen twee documenten van hetzelfde dossier in plaats van tussen
   twee aanvragers.

   ZIJ IS ACHTERWAARTS COMPATIBEL, en dat is gemeten en geen aanname: voor
   `RAPPORT` is de ondertekende tekst LETTERLIJK dezelfde als vóór deze
   wijziging (`v1.<id>.<vervalt>`). Elke link die nu in een mailbox staat,
   blijft dus geldig. Alleen een OFFERTE krijgt een eigen voorvoegsel, en een
   rapportagehandtekening valideert daarom nooit als offerte.

   EIS 2 · EEN OFFERTE GAAT NIET UIT ZONDER TWEE MENSEN.
   §3 van de activeringsopdracht: *"Behoud menselijke goedkeuring voor
   definitieve commerciële offertes."* `naarOfferteregels()` weigert al zonder
   een technische ÉN een financiële goedkeuring met naam, en
   `offertedocument()` drukt beide namen af. Die twee poorten staan vóór het
   DOCUMENT; deze staat vóór de LINK. Dat is geen dubbeling maar de laatste
   deur: een document kan op schijf staan en alsnog niet uitgegeven worden.

   WAT DEZE LAAG NIET DOET: beoordelen of de goedkeuringen ECHT zijn. Zij
   controleert dat er twee namen staan. Wie die namen vastlegt is de
   offerteketen, en die kent deze module niet — zij geeft een link uit en
   verstuurt niets.
   ========================================================================== */
export const DOCUMENTSOORT = Object.freeze({
  RAPPORT: 'RAPPORT',
  OFFERTE: 'OFFERTE',
});

/* Het voorvoegsel in de ondertekende tekst, per soort. RAPPORT draagt een LEGE
   tekst en dus exact de oude handtekening; zie EIS 1 hierboven. */
const SOORTVOORVOEGSEL = Object.freeze({
  [DOCUMENTSOORT.RAPPORT]: '',
  [DOCUMENTSOORT.OFFERTE]: 'offerte.',
});

/** Standaard geldigheidsduur. Lang genoeg voor een e-mail, kort genoeg om te verlopen. */
export const GELDIG_SECONDEN = 7 * 24 * 60 * 60;

/* ============================================================================
   DE VERWIJZING VERVALT MET DE DATA — BESLUIT V11.2, 5 DECEMBER 2026
   ----------------------------------------------------------------------------
   V11 vroeg de directie: *"Of `GELDIG_SECONDEN` dezelfde instelbare bron krijgt
   als de data."* §8 van de opdracht zegt dat een VEILIGE, OMKEERBARE technische
   keuze zelf genomen hoort te worden, en deze is dat: zij voegt geen bron toe,
   zij koppelt een bestaande constante aan een bestaande instelling, en zij maakt
   de link nooit LANGER geldig dan de gegevens waarnaar hij wijst.

   WAT ER ZONDER DE KOPPELING GEBEURDE, gemeten op 5 december 2026 met
   `toetsTermijnen()` uit scripts/qa/privacy/bewaarbeleid.mjs:

     RAPPORT_BEWAARTERMIJN_MS niet gezet   → bevinding BT2
     RAPPORT_BEWAARTERMIJN_MS = 3 dagen    → bevindingen BT1, BT2, BT3
                                             data 3 dagen · link 7 dagen

   Die drie dagen zijn geen bedachte waarde: de bewaartermijn is met opzet
   instelbaar, en wie hem verkort, verwacht dat de hele keten meebeweegt. In de
   oude stand bleef de handtekening vier dagen geldig op een rapportage die al
   was opgeruimd. De bezoeker kreeg dan VERLOPEN van de OPSLAGLAAG in plaats van
   van de uitgifte: dezelfde tekst, een andere oorzaak, en dus een verkeerde
   diagnose bij elke klacht erover.

   DRIE EIGENSCHAPPEN DIE DEZE KOPPELING MOET HEBBEN.

   1. GEEN TWEEDE PARSER. `api/rapport/opslag.js` leest dezelfde variabele via
      `grensUitOmgeving()` en kapt af op een jaar. Die functie leest
      `process.env` rechtstreeks en is dus niet te gebruiken voor een
      meegegeven omgeving — en api/ mag hier niet geïmporteerd worden, want
      api/ importeert dít bestand. De regels staan daarom hieronder NA en
      verwijzen naar hun bron, met hetzelfde plafond en dezelfde terugval.
   2. EEN ONLEESBARE WAARDE VERKORT NIETS. `abc`, een lege string, nul of een
      negatief getal vallen terug op zeven dagen. Een configuratiefout die
      stilletjes elke link direct laat verlopen, is erger dan geen koppeling.
   3. DE STANDAARD BLIJFT DE STANDAARD. Zonder de variabele is de uitkomst
      exact `GELDIG_SECONDEN`, dus alle bestaande aanroepers en toetsen houden
      hetzelfde antwoord. De constante blijft bestaan en blijft geëxporteerd;
      zij is nu de TERUGVAL en niet meer het enige antwoord.

   TERUGDRAAIEN is één regel: geef `maakVerwijzing()` zijn oude standaard
   `GELDIG_SECONDEN` terug. Dat is de omkeerbaarheid waarop §8 doelt.
   ========================================================================== */

/** Hetzelfde plafond als `api/rapport/opslag.js · BEWAARTERMIJN_MS`: een jaar. */
export const GELDIG_SECONDEN_MAX = 365 * 24 * 60 * 60;

/**
 * De geldigheidsduur van een verwijzing, afgeleid van de bewaartermijn van de
 * data. Zonder `RAPPORT_BEWAARTERMIJN_MS` is dit `GELDIG_SECONDEN`.
 *
 * @param {Record<string,string|undefined>} [omgeving]
 * @returns {number} seconden, altijd een positief geheel getal
 */
export function geldigSecondenVoor(omgeving = process.env) {
  const ruw = omgeving?.RAPPORT_BEWAARTERMIJN_MS;
  if (ruw === undefined || ruw === '') return GELDIG_SECONDEN;
  const ms = Number(ruw);
  if (!Number.isFinite(ms) || ms <= 0) return GELDIG_SECONDEN;
  /* Naar boven afronden, niet naar beneden: bij een bewaartermijn van 1.500 ms
     zou `Math.floor` nul seconden geven, en een verwijzing die bij het maken al
     verlopen is, is geen korte termijn maar een storing. */
  const sec = Math.min(Math.ceil(ms / 1000), GELDIG_SECONDEN_MAX);
  return sec > 0 ? sec : GELDIG_SECONDEN;
}

/**
 * De ondertekeningssleutel. Uitsluitend uit de omgeving — er is met opzet geen
 * terugval op een vaste waarde. Een ingebakken standaardsleutel is erger dan
 * geen sleutel: hij werkt, dus niemand merkt dat hij er is.
 */
export function sleutel(omgeving = process.env) {
  const s = omgeving.RAPPORT_UITGIFTE_SLEUTEL;
  if (!s || s.length < 32) return null;
  return s;
}

/** Een nieuw rapport-id. 128 bits toeval, url-veilig. */
export function nieuwRapportId() {
  return randomBytes(16).toString('base64url');
}

function handtekening(rapportId, vervalt, s, soort = DOCUMENTSOORT.RAPPORT) {
  const voorvoegsel = SOORTVOORVOEGSEL[soort];
  if (voorvoegsel === undefined) {
    /* EEN ONBEKENDE SOORT KRIJGT GEEN TERUGVAL. Zou hij op RAPPORT vallen, dan
       zou een typefout in de soort een offerte als rapportage ondertekenen —
       en dan is de scheiding uit EIS 1 weg zonder dat iemand het merkt. */
    throw new TypeError(
      `uitgifte: '${soort}' is geen documentsoort. Bekend: ${Object.keys(SOORTVOORVOEGSEL).join(', ')}.`,
    );
  }
  return createHmac('sha256', s)
    .update(`v1.${voorvoegsel}${rapportId}.${vervalt}`)
    .digest('base64url');
}

/**
 * Draagt deze offerte de twee menselijke goedkeuringen die §3 eist?
 *
 * Een NAAM en niet een vinkje: `naarOfferteregels()` weigert om dezelfde reden
 * zonder naam, en `offertedocument()` drukt beide namen op het blad af.
 */
export function goedkeuringCompleet(goedkeuring) {
  const naam = (x) => typeof x === 'string' && x.trim().length >= 2;
  return Boolean(naam(goedkeuring?.technisch?.door) && naam(goedkeuring?.financieel?.door));
}

/**
 * Maakt een ondertekende verwijzing.
 *
 * @param {string} rapportId
 * @param {object} [opties]
 * @param {string} [opties.soort]       uit DOCUMENTSOORT; standaard RAPPORT
 * @param {object} [opties.goedkeuring] VERPLICHT bij soort OFFERTE:
 *        `{technisch: {door}, financieel: {door}}`
 * @returns {{pad: string, rapport_id: string, vervalt: number, soort: string} | {fout: string}}
 */
export function maakVerwijzing(rapportId, {
  nu = Date.now(), geldigSeconden = null, omgeving,
  soort = DOCUMENTSOORT.RAPPORT, goedkeuring = null,
} = {}) {
  const s = sleutel(omgeving);
  /* De standaard komt uit de BEWAARTERMIJN en niet meer uit de constante; een
     aanroeper die zelf een duur meegeeft, houdt die duur. Zie besluit V11.2. */
  const duur = geldigSeconden == null ? geldigSecondenVoor(omgeving) : geldigSeconden;
  if (!s) {
    return {
      fout: REDEN.GEEN_SLEUTEL,
      waarom: 'RAPPORT_UITGIFTE_SLEUTEL ontbreekt of is korter dan 32 tekens. ' +
        'Zet hem in de omgevingsconfiguratie van het dashboard, niet in de repository.',
    };
  }
  /* EIS 2 · een offerte gaat niet uit zonder twee mensen. Zie de koptekst bij
     DOCUMENTSOORT; deze poort staat vóór de LINK en niet vóór het document. */
  if (soort === DOCUMENTSOORT.OFFERTE && !goedkeuringCompleet(goedkeuring)) {
    return {
      fout: REDEN.GEEN_GOEDKEURING,
      waarom: 'een offerte wordt niet uitgegeven zonder een technische EN een financiële '
        + 'goedkeuring, elk met de naam van wie hem gaf. Nu: technisch '
        + `${goedkeuring?.technisch?.door ? `'${goedkeuring.technisch.door}'` : 'ONTBREEKT'}, `
        + `financieel ${goedkeuring?.financieel?.door ? `'${goedkeuring.financieel.door}'` : 'ONTBREEKT'}.`,
    };
  }
  const vervalt = Math.floor(nu / 1000) + duur;
  const sig = handtekening(rapportId, vervalt, s, soort);
  return {
    rapport_id: rapportId,
    soort,
    vervalt,
    pad: `/r/${rapportId}?t=${vervalt}&s=${sig}`,
  };
}

/**
 * Toetst een verwijzing.
 * @returns {{ok: boolean, reden: string, rapport_id?: string}}
 */
export function toetsVerwijzing({ rapportId, t, s: gegeven }, {
  nu = Date.now(), omgeving, soort = DOCUMENTSOORT.RAPPORT,
} = {}) {
  const k = sleutel(omgeving);
  if (!k) return { ok: false, reden: REDEN.GEEN_SLEUTEL };
  if (!rapportId || !t || !gegeven) return { ok: false, reden: REDEN.ONGELDIG };

  const vervalt = Number(t);
  if (!Number.isInteger(vervalt)) return { ok: false, reden: REDEN.ONGELDIG };

  /* DE SOORT WORDT HIER GEËIST EN NIET AFGELEID. Een route die een OFFERTE
     uitserveert, geeft `soort: OFFERTE` mee; een handtekening op een
     rapportage valideert daar dan niet, en omgekeerd. Zou deze functie de soort
     zelf proberen te raden — "probeer beide" — dan was de scheiding uit EIS 1
     weer weg. */
  let verwacht;
  try {
    verwacht = handtekening(rapportId, vervalt, k, soort);
  } catch {
    /* Een onbekende soort is geen geldige verwijzing. De melding van
       `handtekening()` hoort bij de UITGIFTE en niet bij een bezoeker. */
    return { ok: false, reden: REDEN.ONGELDIG };
  }
  /* EERST de handtekening, DAARNA de vervaltijd. Andersom zou een aanvaller
     met een willekeurige handtekening kunnen zien of een id nog geldig is. */
  const a = Buffer.from(verwacht);
  const b = Buffer.from(String(gegeven));
  /* timingSafeEqual eist gelijke lengte; een lengteverschil is al ongeldig en
     dat mag je zonder risico direct afwijzen — de lengte is geen geheim. */
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false, reden: REDEN.ONGELDIG };
  }
  if (Math.floor(nu / 1000) > vervalt) return { ok: false, reden: REDEN.VERLOPEN };

  return { ok: true, reden: REDEN.GELDIG, rapport_id: rapportId, soort };
}

/* De termijn in woorden. Op de standaard geeft dit letterlijk 'zeven dagen',
   zodat de tekst leest zoals hij altijd las; bij een andere instelling noemt hij
   het werkelijke aantal in plaats van een getal dat niet meer klopt. Dat is
   bevinding BT3 uit scripts/qa/privacy/bewaarbeleid.mjs voor de pagina die hem
   WEL kan afleiden — de statische teksten in aanvraag/index.html en in de
   mailadapter kunnen dat niet, en die blijven dus onder BT3 staan. */
const WOORD = ['nul', 'één', 'twee', 'drie', 'vier', 'vijf', 'zes', 'zeven',
  'acht', 'negen', 'tien', 'elf', 'twaalf', 'dertien', 'veertien'];

export function termijnInWoorden(omgeving = process.env) {
  const sec = geldigSecondenVoor(omgeving);
  const dagen = sec / 86_400;
  if (Number.isInteger(dagen) && dagen >= 1 && dagen < WOORD.length) {
    return `${WOORD[dagen]} ${dagen === 1 ? 'dag' : 'dagen'}`;
  }
  if (sec < 3600) {
    const min = Math.max(1, Math.round(sec / 60));
    return `${min} ${min === 1 ? 'minuut' : 'minuten'}`;
  }
  if (sec < 86_400) return `${Math.max(1, Math.round(sec / 3600))} uur`;
  return `${Math.round(dagen)} dagen`;
}

/**
 * De tekst die een bezoeker te zien krijgt. Een verlopen link is geen fout van
 * de bezoeker, en de tekst hoort dat te weerspiegelen.
 */
export function meldingBij(reden, { omgeving } = {}) {
  switch (reden) {
    case REDEN.VERLOPEN:
      return {
        kop: 'Deze verwijzing is verlopen',
        tekst: `Een rapportage blijft ${termijnInWoorden(omgeving)} opvraagbaar. Daarna vervalt de verwijzing, ` +
          'omdat zij gegevens over een specifiek pand bevat. Vraag gerust een nieuwe aan; ' +
          'de gegevens worden dan opnieuw opgehaald en zijn dus ook actueler.',
        status: 410,
      };
    case REDEN.GEEN_SLEUTEL:
      return {
        kop: 'Deze dienst is niet beschikbaar',
        tekst: 'Door een configuratiefout kunnen wij uw rapportage nu niet uitgeven. ' +
          'Dit ligt aan ons en niet aan uw verwijzing.',
        status: 503,
      };
    case REDEN.GEEN_GOEDKEURING:
      /* 409 EN GEEN 404: er is wél een document, het mag alleen nog niet
         uitgegeven. Een 404 zou de ontvanger laten zoeken naar een link die
         klopt, terwijl er binnen nog een handtekening moet worden gezet. */
      return {
        kop: 'Deze offerte is nog niet vrijgegeven',
        tekst: 'Een offerte van Vibe Energy gaat pas uit nadat een collega de techniek en een '
          + 'collega de financiën heeft goedgekeurd. Dat is bij deze offerte nog niet gebeurd. '
          + 'Wij nemen contact met u op zodra dat wel zo is.',
        status: 409,
      };
    default:
      return {
        kop: 'Deze verwijzing klopt niet',
        tekst: 'Controleer of u de volledige verwijzing uit de e-mail hebt gebruikt. ' +
          'Knipt uw e-mailprogramma de link af, kopieer hem dan handmatig.',
        status: 404,
      };
  }
}
