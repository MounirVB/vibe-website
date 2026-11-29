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
};

/** Standaard geldigheidsduur. Lang genoeg voor een e-mail, kort genoeg om te verlopen. */
export const GELDIG_SECONDEN = 7 * 24 * 60 * 60;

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

function handtekening(rapportId, vervalt, s) {
  return createHmac('sha256', s)
    .update(`v1.${rapportId}.${vervalt}`)
    .digest('base64url');
}

/**
 * Maakt een ondertekende verwijzing.
 * @returns {{pad: string, rapport_id: string, vervalt: number} | {fout: string}}
 */
export function maakVerwijzing(rapportId, { nu = Date.now(), geldigSeconden = GELDIG_SECONDEN, omgeving } = {}) {
  const s = sleutel(omgeving);
  if (!s) {
    return {
      fout: REDEN.GEEN_SLEUTEL,
      waarom: 'RAPPORT_UITGIFTE_SLEUTEL ontbreekt of is korter dan 32 tekens. ' +
        'Zet hem in de omgevingsconfiguratie van het dashboard, niet in de repository.',
    };
  }
  const vervalt = Math.floor(nu / 1000) + geldigSeconden;
  const sig = handtekening(rapportId, vervalt, s);
  return {
    rapport_id: rapportId,
    vervalt,
    pad: `/r/${rapportId}?t=${vervalt}&s=${sig}`,
  };
}

/**
 * Toetst een verwijzing.
 * @returns {{ok: boolean, reden: string, rapport_id?: string}}
 */
export function toetsVerwijzing({ rapportId, t, s: gegeven }, { nu = Date.now(), omgeving } = {}) {
  const k = sleutel(omgeving);
  if (!k) return { ok: false, reden: REDEN.GEEN_SLEUTEL };
  if (!rapportId || !t || !gegeven) return { ok: false, reden: REDEN.ONGELDIG };

  const vervalt = Number(t);
  if (!Number.isInteger(vervalt)) return { ok: false, reden: REDEN.ONGELDIG };

  /* EERST de handtekening, DAARNA de vervaltijd. Andersom zou een aanvaller
     met een willekeurige handtekening kunnen zien of een id nog geldig is. */
  const verwacht = handtekening(rapportId, vervalt, k);
  const a = Buffer.from(verwacht);
  const b = Buffer.from(String(gegeven));
  /* timingSafeEqual eist gelijke lengte; een lengteverschil is al ongeldig en
     dat mag je zonder risico direct afwijzen — de lengte is geen geheim. */
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false, reden: REDEN.ONGELDIG };
  }
  if (Math.floor(nu / 1000) > vervalt) return { ok: false, reden: REDEN.VERLOPEN };

  return { ok: true, reden: REDEN.GELDIG, rapport_id: rapportId };
}

/**
 * De tekst die een bezoeker te zien krijgt. Een verlopen link is geen fout van
 * de bezoeker, en de tekst hoort dat te weerspiegelen.
 */
export function meldingBij(reden) {
  switch (reden) {
    case REDEN.VERLOPEN:
      return {
        kop: 'Deze verwijzing is verlopen',
        tekst: 'Een rapportage blijft zeven dagen opvraagbaar. Daarna vervalt de verwijzing, ' +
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
    default:
      return {
        kop: 'Deze verwijzing klopt niet',
        tekst: 'Controleer of u de volledige verwijzing uit de e-mail hebt gebruikt. ' +
          'Knipt uw e-mailprogramma de link af, kopieer hem dan handmatig.',
        status: 404,
      };
  }
}
