/* ============================================================================
   MAILADAPTER — echte verzendlogica, vervangbare dienst
   ----------------------------------------------------------------------------
   §16 van de opdracht is hier scherp: "Implementeer de daadwerkelijke
   integratielogica, niet uitsluitend een interfacebeschrijving. Een mock is
   uitsluitend toegestaan als vervanging van een externe dienst tijdens tests."

   Dus: de opbouw van het bericht, de idempotentie, de foutafhandeling en de
   beslissing wat een mislukking betekent, staan HIER en worden in tests
   gedraaid. Alleen de HTTP-aanroep naar Resend is vervangbaar.

   DRIE BESLISSINGEN DIE ERTOE DOEN:

   1. EEN MISLUKTE MAIL MAAKT DE RAPPORTAGE NIET ONGEDAAN. De rapportage is
      gemaakt en opgeslagen; de bezoeker kan hem via zijn link ophalen. Een
      harde fout hier zou een geslaagde rapportage weggooien.

   2. GEEN BIJLAGE. De PDF gaat niet mee in de mail maar achter een
      ondertekende, verlopende link. Een PDF met het adres van een pand in een
      mailbox blijft daar jaren staan; een link verloopt na zeven dagen.

   3. DE TESTADAPTER VERSTUURT NIETS EN LEGT ALLES VAST. Hij is herkenbaar aan
      `adapter: 'test'` in elke uitkomst, zodat een rapportage nooit per
      ongeluk als 'geleverd' geldt terwijl er niets is verzonden.
   ========================================================================== */
import { createHash } from 'node:crypto';
import { staatAan, weigering } from '../../scripts/vlaggen.mjs';
/* DE BESTAANDE GRENSLEZER, en geen tweede. `Number(process.env.X || n)` heeft
   deze repository al drie keer een stille grens gekost — zie de koptekst van
   api/rapport/wachtrij.js. Hij valt bij een onleesbare waarde terug op de
   standaard en zet de grens niet uit. */
import { grensUitOmgeving } from '../rapport/omgeving.js';

/* DE STANDAARDAFZENDER IS HET GEMETEN ACTIEVE KANAAL. Hier stond
   `no-reply@vibeenergy.nl`, met een streepje dat het echte kanaal niet heeft;
   zie de meting in api/server.js bij FROM. Een afzender die in geen enkele
   kanaalconfiguratie voorkomt, is een verzonnen adres — en §5 verbiedt dat
   met zoveel woorden. */
const VAN = process.env.MAIL_VAN || 'Vibe Energy <noreply@vibeenergy.nl>';
const SALES = 'sales@vibeenergy.nl'; // vast, niet overschrijfbaar vanuit een verzoek
const BASIS = process.env.PUBLIEKE_BASIS || 'https://www.vibeenergy.nl';

/* ══ WAAR DE ONDERTEKENDE RAPPORTAGELINK WERKELIJK WOONT ════════════════════
   GEMETEN DEFECT, 8 december 2026, en het stond al in productie — dit is geen
   gevolg van een wijziging maar iets wat nooit was nagemeten.

   `rapportageBericht()` bouwde zijn knop als `PUBLIEKE_BASIS + link`, en
   `link` is het pad uit `maakVerwijzing()`: `/r/<id>?t=<vervalt>&s=<sig>`.
   PUBLIEKE_BASIS staat op de dienst op https://www.vibeenergy.nl — de
   STATISCHE host. Daar hangt de uitgifteroute niet: zij staat in
   api/server.js onder `app.use("/", uitgifteRoutes)`, dus op de API-dienst.
   Read-only nagemeten op diezelfde dag:

     https://www.vibeenergy.nl/r/proef                           404, text/html
     https://vibe-website-api-production.up.railway.app/r/proef  404, maar MET
       het eigen antwoord van de route ("Deze verwijzing klopt niet")

   De eerste 404 is de statische host, die nul bestanden onder api/ uitlevert;
   de tweede bewijst dat de route op de API-origin leeft. Elke verstuurde
   rapportagemail wees dus naar een dode link, en de ontvanger kreeg de
   404-pagina van de website te zien in plaats van zijn rapportage.

   DRIE DINGEN DIE HIER MET OPZET ZO ZIJN:

     1 EEN EIGEN VARIABELE EN NIET PUBLIEKE_BASIS OMZETTEN. PUBLIEKE_BASIS
       wordt ook gebruikt voor `page_url` van de lead (api/adapters/crm.js:584)
       en voor de beheer-URL in een alarm (api/rapport/alarm.js:312); die horen
       naar de WEBSITE te wijzen. Eén variabele voor twee verschillende hosts
       zou één van de twee altijd fout maken.
     2 DE TERUGVAL IS PUBLIEKE_BASIS EN NIET EEN VASTE HOST. Staat
       UITGIFTE_BASIS niet gezet, dan gedraagt deze laag zich precies zoals
       vóór deze wijziging — zichtbaar hetzelfde, dus geen stille gedragsgolf
       op een omgeving die de variabele nog niet kent.
     3 ZONDER AFSLUITENDE SLASH, want het pad begint er zelf met één. Een
       dubbele slash maakt van `/r/<id>` een ander pad en de handtekening is
       over het id gezet, niet over het pad — de route zou dan weigeren met
       een melding over de verwijzing en niemand zou zien dat het de slash was.
   ═══════════════════════════════════════════════════════════════════════ */
const UITGIFTE_BASIS = String(process.env.UITGIFTE_BASIS || BASIS).replace(/\/+$/, '');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

/**
 * Platte tekst als HTML-alinea's. Hiermee hoeft een sjabloon dat alleen een
 * ONDERWERP en een TEKST levert — zoals de negen in `api/rapport/opvolging.js`
 * — geen tweede, HTML-vormige kopie van dezelfde tekst te onderhouden. Twee
 * kopieën van één bericht lopen uiteen, en dan leest de ene helft van de
 * ontvangers iets anders dan de andere.
 */
function alsParagrafen(tekst) {
  return String(tekst ?? '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`)
    .join('\n');
}

/* ============================================================================
   §21 · AFLEVERSTATUS, RETRIES EN MONITORING — DE DRIE DIE ONTBRAKEN
   ----------------------------------------------------------------------------
   §21 vraagt tien dingen van de e-mailinfrastructuur. Zeven stonden hier al:
   rapportageverstrekking, beveiligde rapportagelinks (de link verloopt, de PDF
   gaat niet mee), ontvangstbevestiging en aanvullende gegevensaanvragen (twee
   van de negen sjablonen in api/rapport/opvolging.js), interne notificaties,
   commerciële opvolging en foutafhandeling.

   DRIE NIET, en dat is gemeten op 5 december 2026 en niet aangenomen: een grep
   op `aflever`, `bezorg`, `herkans`, `retry` en `webhook` over api/adapters/
   gaf NUL treffers, en de enige monitoring was `adapterstand()` in
   api/rapport/beheer.js — die de MODUS en de LENGTE van `verzonden` afdrukt.
   Een mislukte rapportagemail verdween daarmee in een `{ok: false}` die
   niemand opnieuw aanbood en nergens werd geteld: de aanvrager kreeg zijn
   rapportage niet en geen enkel scherm wist dat.

   ───────────────────── DRIE BESLISSINGEN DIE ERTOE DOEN ─────────────────────

   1. EEN GEACCEPTEERD BERICHT IS GEEN BEZORGD BERICHT. Resend antwoordt met
      een id zodra zij het bericht AANNEEMT; of het in een mailbox aankomt,
      weet zij pas later en vertelt zij via een webhook die hier niet bestaat.
      `bezorging.gemeten` is daarom `null` — NIET GEMETEN — en nooit `true`.
      Een afleverstand die 'bezorgd' meldt op een acceptatie, is precies de
      valse groene meting die deze repository zes keer heeft betaald.

   2. EEN FOUT IS DRIETALLIG. TIJDELIJK mag opnieuw (429, een 5xx, een
      netwerkcode); DEFINITIEF nooit (een geweigerd adres komt na vijf
      pogingen ook niet aan, en vijf pogingen op een 403 zijn vijf verzoeken
      met een verkeerde sleutel); en wat in geen van beide valt is ONBEKEND.
      ONBEKEND wordt NIET automatisch herkanst — een poort die niet weet wat
      er is gebeurd, handelt niet — maar is wel met een benoemde opdracht
      opnieuw aan te bieden, zoals de acceptatieproef van de CRM-adapter.

   3. EEN OPGELOSTE REGEL DRAAGT GEEN PERSOONSGEGEVEN MEER. Het afleverboek
      bewaart de ontvanger en het bericht zolang er nog een poging mogelijk is,
      want zonder die twee is er niets om opnieuw aan te bieden. Zodra de regel
      GESLAAGD of MISLUKT_DEFINITIEF is, gaan ze eruit en blijft de sleutel,
      de klasse en de tijd over. Dat is dataminimalisatie die je kunt meten
      (`met_persoonsgegeven` in `afleverstand()`) in plaats van beloven, en het
      houdt de monitoring vrij van adressen.

   WAT DIT NIET IS: een tweede wachtrij. `api/rapport/wachtrij.js` herkanst
   RAPPORTAGES; dit boek herkanst BERICHTEN, en de twee hebben een andere
   eenheid, een andere grens en een andere eigenaar. Wat wel wordt hergebruikt
   is de grenslezer en de idempotentiesleutel: een herkansing gaat met DEZELFDE
   `Idempotency-Key` naar buiten, dus ontdubbelt de dienst zelf wanneer de
   eerste poging in werkelijkheid wél was aangenomen.
   ========================================================================== */

/** De standen die één aangeboden bericht kan hebben. */
export const AFLEVERSTAND = Object.freeze({
  /** Aangeboden en nog geen uitspraak — alleen tijdens de aanroep. */
  AANGEBODEN: 'AANGEBODEN',
  /** De dienst heeft hem AANGENOMEN. Niet: bezorgd. Zie beslissing 1. */
  GEACCEPTEERD: 'GEACCEPTEERD',
  MISLUKT_TIJDELIJK: 'MISLUKT_TIJDELIJK',
  MISLUKT_DEFINITIEF: 'MISLUKT_DEFINITIEF',
  MISLUKT_ONBEKEND: 'MISLUKT_ONBEKEND',
});

export const FOUTKLASSE = Object.freeze({
  TIJDELIJK: 'TIJDELIJK',
  DEFINITIEF: 'DEFINITIEF',
  ONBEKEND: 'ONBEKEND',
});

/** HTTP-statussen onder de 500 die wél opnieuw mogen. */
export const TIJDELIJKE_STATUS = Object.freeze([408, 409, 423, 425, 429]);

/** Netwerkfouten van undici en node; een verbinding die wegvalt, mag opnieuw. */
export const NETWERKCODES = Object.freeze([
  'ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN', 'EPIPE',
  'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_SOCKET', 'UND_ERR_HEADERS_TIMEOUT',
  'ERR_SOCKET_CONNECTION_TIMEOUT',
]);

/** De eigen weigering van deze adapter die na configuratie wél zou werken. */
export const HERSTELBARE_FOUTEN = Object.freeze(['niet_geconfigureerd']);

/**
 * Welke soort fout dit is, in drie standen.
 *
 * DE STATUS WEEGT ZWAARDER DAN DE TEKST, want een tekst is vrij en een status
 * komt van de dienst. `niet_geconfigureerd` is de uitzondering en staat apart:
 * die weigering komt van deze adapter zelf en verdwijnt zodra er een sleutel
 * is, dus hoort het bericht in de wachtstand te blijven in plaats van als
 * definitief verloren te gelden.
 *
 * @returns {{klasse: string, waarom: string, mag_automatisch: boolean}}
 */
export function klasseerFout({ status = null, fout = null, code = null } = {}) {
  if (fout !== null && HERSTELBARE_FOUTEN.includes(String(fout))) {
    return {
      klasse: FOUTKLASSE.TIJDELIJK,
      waarom: `'${fout}' is een configuratiegebrek van deze kant en geen weigering van de dienst; `
        + 'zodra RESEND_API_KEY er is, gaat hetzelfde bericht wél uit',
      mag_automatisch: true,
    };
  }
  if (code !== null && NETWERKCODES.includes(String(code))) {
    return {
      klasse: FOUTKLASSE.TIJDELIJK,
      waarom: `netwerkcode ${code}: de verbinding is niet tot stand gekomen of viel weg, dus is er `
        + 'geen uitspraak van de dienst',
      mag_automatisch: true,
    };
  }
  const n = Number(status);
  if (Number.isFinite(n) && n > 0) {
    if (n >= 500) {
      return {
        klasse: FOUTKLASSE.TIJDELIJK,
        waarom: `HTTP ${n}: de dienst meldt een storing aan haar kant`,
        mag_automatisch: true,
      };
    }
    if (TIJDELIJKE_STATUS.includes(n)) {
      return {
        klasse: FOUTKLASSE.TIJDELIJK,
        waarom: `HTTP ${n}: een tempo- of slotgrens, en die gaat voorbij`,
        mag_automatisch: true,
      };
    }
    if (n >= 400) {
      return {
        klasse: FOUTKLASSE.DEFINITIEF,
        waarom: `HTTP ${n}: de dienst weigert dit verzoek inhoudelijk. Een geweigerd adres komt na `
          + 'vijf pogingen ook niet aan, en vijf pogingen op een 401 of 403 zijn vijf verzoeken met '
          + 'een verkeerde sleutel',
        mag_automatisch: false,
      };
    }
  }
  /* DE DERDE STAND. Geen status, geen bekende netwerkcode: dan is er geen
     uitspraak om op te varen, en dat is iets anders dan 'tijdelijk'. */
  return {
    klasse: FOUTKLASSE.ONBEKEND,
    waarom: `er is geen HTTP-status en geen bekende netwerkcode${fout ? ` (fout: ${fout})` : ''}; `
      + 'deze mislukking is NIET GEMETEN en wordt daarom niet automatisch herkanst',
    mag_automatisch: false,
  };
}

/** Welke standen nog een poging toestaan. */
const ONOPGELOST = Object.freeze([
  AFLEVERSTAND.AANGEBODEN, AFLEVERSTAND.MISLUKT_TIJDELIJK, AFLEVERSTAND.MISLUKT_ONBEKEND,
]);

/** Welke standen geen persoonsgegeven meer hoeven te dragen. */
const AFGEHANDELD = Object.freeze([AFLEVERSTAND.GEACCEPTEERD, AFLEVERSTAND.MISLUKT_DEFINITIEF]);

/* ---------------------------------------------------------- berichtopbouw */

export function rapportageBericht({ naam, titel, link, vervalt, rapport_id, status }) {
  const tot = vervalt ? new Date(vervalt).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' }) : null;
  /* UITGIFTE_BASIS en niet BASIS; zie het blok bij de verklaring hierboven. */
  const url = link ? `${UITGIFTE_BASIS}${link}` : null;
  const aanhef = naam ? `Beste ${esc(naam.split(' ')[0])},` : 'Goedendag,';

  if (status === 'ONVOLDOENDE_DATA') {
    return {
      onderwerp: 'Over uw aanvraag bij Vibe Energy',
      html: `<p>${aanhef}</p>
<p>U vroeg een energierapportage aan. Wij konden er geen opmaken die iets zegt, en dan sturen wij
liever niets dan een document met lege velden.</p>
<p>Meestal komt dat doordat het adres niet eenduidig in de Basisregistratie staat. Belt u ons
gerust — dan zoeken wij het samen uit: <strong>+31 85 060 0489</strong>.</p>
<p>Met vriendelijke groet,<br>Vibe Energy</p>`,
      tekst: `${naam ? `Beste ${naam.split(' ')[0]},` : 'Goedendag,'}\n\nWij konden geen rapportage opmaken die iets zegt. Belt u gerust: +31 85 060 0489.\n\nVibe Energy`,
    };
  }

  return {
    onderwerp: `Uw energierapportage — ${titel || 'Vibe Energy'}`,
    html: `<p>${aanhef}</p>
<p>Uw rapportage is klaar${titel ? ` voor <strong>${esc(titel)}</strong>` : ''}.</p>
${url ? `<p><a href="${esc(url)}" style="display:inline-block;padding:12px 20px;background:#0052ff;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">Open uw rapportage</a></p>` : ''}
<p>De rapportage is opgemaakt uit openbare registers, met de bron per gegeven. U hoefde er geen
verbruiksgegevens voor aan te leveren — die vragen wij pas als er iets te rekenen valt.</p>
${tot ? `<p style="color:#434656;font-size:14px">De link blijft werken tot <strong>${esc(tot)}</strong>. Daarna vervalt hij, omdat de rapportage gegevens over een specifiek pand bevat. Vraagt u daarna gerust een nieuwe aan; die is dan ook actueler.</p>` : ''}
<p style="color:#434656;font-size:14px">Rapportnummer: ${esc(rapport_id)}</p>
<p>Vragen? Bel <strong>+31 85 060 0489</strong> of antwoord op deze mail.</p>
<p>Met vriendelijke groet,<br>Vibe Energy</p>`,
    tekst: [
      naam ? `Beste ${naam.split(' ')[0]},` : 'Goedendag,', '',
      `Uw rapportage is klaar${titel ? ` voor ${titel}` : ''}.`,
      url ? `Openen: ${url}` : '',
      tot ? `De link blijft werken tot ${tot}.` : '',
      `Rapportnummer: ${rapport_id}`, '',
      'Vragen? Bel +31 85 060 0489.', '', 'Vibe Energy',
    ].filter(Boolean).join('\n'),
  };
}

export function salesBericht({ lead }) {
  const rijen = Object.entries(lead.velden || {})
    .filter(([, v]) => v && v.waarde !== null && v.waarde !== undefined && v.waarde !== '')
    .map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#434656">${esc(k)}</td><td style="padding:4px 0"><strong>${esc(v.waarde)}</strong> <span style="color:#737688;font-size:12px">${esc(v.herkomst)}</span></td></tr>`)
    .join('');
  return {
    onderwerp: `Nieuwe rapportageaanvraag — ${lead.titel || lead.velden?.adres?.waarde || 'onbekend adres'}`,
    html: `<h2>Nieuwe rapportageaanvraag</h2><table>${rijen}</table>
<p style="color:#737688;font-size:12px">Elk veld draagt zijn herkomstklasse: vastgesteld feit, afgeleid, berekend of door de aanvrager verstrekt.</p>`,
    tekst: Object.entries(lead.velden || {}).map(([k, v]) => `${k}: ${v?.waarde} [${v?.herkomst}]`).join('\n'),
  };
}

/* --------------------------------------------------------------- adapters */

/** De echte dienst. Wordt alleen aangeroepen als er een sleutel is. */
async function verstuurViaResend({ aan, van, antwoordNaar, onderwerp, html, tekst }, idempotentie) {
  const sleutel = process.env.RESEND_API_KEY;
  if (!sleutel) return { ok: false, status: 503, fout: 'niet_geconfigureerd' };
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${sleutel}`,
      'Content-Type': 'application/json',
      ...(idempotentie ? { 'Idempotency-Key': idempotentie } : {}),
    },
    body: JSON.stringify({
      from: van, to: [aan], reply_to: antwoordNaar, subject: onderwerp, html, text: tekst,
    }),
  });
  if (!r.ok) return { ok: false, status: r.status, fout: 'verzending_mislukt' };
  const body = await r.json().catch(() => ({}));
  return { ok: true, id: body.id || null };
}

/**
 * De foutcode van een geworpen fout, uit de fout zelf of uit zijn oorzaak.
 * `fetch()` verpakt een netwerkfout in een TypeError met de echte code in
 * `cause`; wie alleen `e.code` leest, ziet daar `undefined` en noemt een
 * wegvallende verbinding dan ONBEKEND in plaats van TIJDELIJK.
 */
function foutcodeVan(e) {
  return e?.code ?? e?.cause?.code ?? e?.errno ?? null;
}

/**
 * @param {{modus?: 'test'|'live', verstuur?: Function}} opties
 *   modus 'test' verstuurt NIETS en legt alles vast in `verzonden`.
 */
/* ============================================================================
   DE VLAG `email` — §57, ONDERDEEL VIJF
   ----------------------------------------------------------------------------
   DRIE MODI EN NIET TWEE. `test` legt vast en verstuurt niets; `live`
   verstuurt; en `uit` doet geen van beide. Dat derde is wat §57 vraagt: een
   onderdeel dat onafhankelijk te DEACTIVEREN is. Zonder die stand was de
   enige manier om e-mail uit te zetten `MAIL_MODUS` níet op live zetten — en
   dat is de standaard, dus geen schakelaar maar een afwezigheid.

   DE VLAG STAAT VÓÓR DE MODUS EN VERVANGT HAAR NIET. `MAIL_MODUS=live` met
   `VLAG_EMAIL=uit` verstuurt niets. Omgekeerd verstuurt `VLAG_EMAIL=aan`
   zonder `MAIL_MODUS=live` ook niets: twee poorten in serie, en de buitenste
   is centraal te lezen. Dat is met opzet, want een vlag die een bestaande,
   getoetste poort vervangt zou de zwakste van de twee worden.

   `uit` LEGT OOK NIETS VAST, en dat is het verschil met `test`. Een bericht
   in `verzonden` is bewijs dat de keten hem heeft aangeboden; een
   uitgeschakelde adapter heeft nooit iets aangeboden gekregen om vast te
   leggen. Een lijst die wel vult, zou een keten die niets doet laten lijken
   op een keten die alles doet behalve versturen.
   ========================================================================== */
export const MODUS_UIT = 'uit';

export function maakMailadapter({ modus, verstuur, nu = () => Date.now() } = {}) {
  const gevraagd = modus || (process.env.MAIL_MODUS === 'live' ? 'live' : 'test');
  const gekozen = staatAan('email') ? gevraagd : MODUS_UIT;
  const verzonden = [];
  const versturen = verstuur || (gekozen === 'live' ? verstuurViaResend : null);

  /* ==========================================================================
     DE GRENZEN VAN HET AFLEVERBOEK — ÉÉN LEZER, EN HIER EN NIET BIJ DE IMPORT
     --------------------------------------------------------------------------
     Binnen de functie, zodat een toets een grens kan zetten zonder de module
     opnieuw te hoeven laden. `GRENZEN` in api/rapport/wachtrij.js staat op
     moduleniveau en is daardoor bij een import vastgelegd; dat is daar goed
     (één rij per proces) en hier niet (één boek per adapter).
     ======================================================================== */
  const grenzen = Object.freeze({
    pogingen: grensUitOmgeving('MAIL_POGINGEN', 3, { max: 10 }),
    herkanswachtMs: grensUitOmgeving('MAIL_HERKANSWACHT_MS', 60_000, { max: 24 * 3600 * 1000 }),
    boeklengte: grensUitOmgeving('MAIL_AFLEVERBOEK', 500, { max: 10_000 }),
  });

  /** idempotentiesleutel → afleverregel. Eén regel per bericht, niet per poging. */
  const afleverboek = new Map();
  /** Regels die de boeklengte heeft verdrongen terwijl ze nog ONOPGELOST waren. */
  let verdrongenOnopgelost = 0;

  const iso = (t) => new Date(t).toISOString();

  /* ==========================================================================
     DE BOEKLENGTE — EN WAT ER ALS EERSTE UITGAAT
     --------------------------------------------------------------------------
     AFGEHANDELDE REGELS EERST, en dat is geen voorkeur maar het verschil
     tussen een geheugengrens en gegevensverlies: een verdrongen GEACCEPTEERDE
     regel kost een teller, een verdrongen MISLUKT_TIJDELIJKE regel kost een
     bericht dat nooit meer wordt aangeboden. Moet er alsnog een onopgeloste
     weg, dan wordt dat GETELD en in `afleverstand()` afgedrukt — een stille
     verdringing zou een backlog laten krimpen zonder dat er iets is opgelost.
     ======================================================================== */
  function houdBoeklengte() {
    if (afleverboek.size <= grenzen.boeklengte) return;
    const opVolgorde = [...afleverboek.values()].sort((a, b) => a.aangeboden_op - b.aangeboden_op);
    const eerst = opVolgorde.filter((r) => AFGEHANDELD.includes(r.stand));
    const daarna = opVolgorde.filter((r) => !AFGEHANDELD.includes(r.stand));
    for (const regel of [...eerst, ...daarna]) {
      if (afleverboek.size <= grenzen.boeklengte) break;
      if (!AFGEHANDELD.includes(regel.stand)) verdrongenOnopgelost += 1;
      afleverboek.delete(regel.idempotentie);
    }
  }

  /** Haalt de ontvanger en het bericht uit een regel die niets meer nodig heeft. */
  function minimaliseer(regel) {
    regel.aan = null;
    regel.bericht = null;
    regel.geminimaliseerd = true;
  }

  function boekAanbieding({ idempotentie, soort, onderwerp, aan, bericht, aanleiding }) {
    const t = nu();
    const bestaand = afleverboek.get(idempotentie);
    if (bestaand) {
      bestaand.stand = AFLEVERSTAND.AANGEBODEN;
      bestaand.aan = aan;
      bestaand.bericht = bericht;
      bestaand.geminimaliseerd = false;
      return bestaand;
    }
    const regel = {
      idempotentie,
      soort,
      onderwerp,
      aanleiding: aanleiding ?? null,
      /* DE ONTVANGER EN HET BERICHT, zolang er een poging mogelijk is. Zie
         beslissing 3 in de koptekst van §21. */
      aan,
      bericht,
      geminimaliseerd: false,
      stand: AFLEVERSTAND.AANGEBODEN,
      pogingen: [],
      aangeboden_op: t,
      laatste_poging_op: null,
      foutklasse: null,
      waarom: null,
      /* WAT DE DIENST ERVAN ZEI, en niet wat wij hopen. */
      dienst_id: null,
      naar_buiten: false,
    };
    afleverboek.set(idempotentie, regel);
    houdBoeklengte();
    return regel;
  }

  function boekUitkomst(regel, uit, { naarBuiten }) {
    const t = nu();
    regel.laatste_poging_op = t;
    regel.naar_buiten = regel.naar_buiten || naarBuiten;
    if (uit.ok === true) {
      regel.stand = AFLEVERSTAND.GEACCEPTEERD;
      regel.foutklasse = null;
      regel.waarom = null;
      regel.dienst_id = uit.id ?? null;
      regel.pogingen.push({ op: iso(t), ok: true, status: uit.status ?? null, naar_buiten: naarBuiten });
      minimaliseer(regel);
      return regel;
    }
    const k = klasseerFout({ status: uit.status ?? null, fout: uit.fout ?? null, code: uit.code ?? null });
    regel.foutklasse = k.klasse;
    regel.waarom = k.waarom;
    regel.stand = k.klasse === FOUTKLASSE.TIJDELIJK
      ? AFLEVERSTAND.MISLUKT_TIJDELIJK
      : (k.klasse === FOUTKLASSE.DEFINITIEF
        ? AFLEVERSTAND.MISLUKT_DEFINITIEF
        : AFLEVERSTAND.MISLUKT_ONBEKEND);
    regel.pogingen.push({
      op: iso(t), ok: false, status: uit.status ?? null, fout: uit.fout ?? null,
      klasse: k.klasse, naar_buiten: naarBuiten,
    });
    /* EEN DEFINITIEVE MISLUKKING HOUDT NIETS VAST. Er komt geen poging meer,
       dus is de ontvanger een gegeven zonder doel. */
    if (regel.stand === AFLEVERSTAND.MISLUKT_DEFINITIEF) minimaliseer(regel);
    return regel;
  }

  /** Mag deze regel nog een keer, en zo niet: waarom niet. */
  function herkansbaarheid(regel, { tijd = nu(), automatisch = true } = {}) {
    if (!regel) return { mag: false, waarom: 'deze afleverregel bestaat niet (meer)' };
    if (regel.stand === AFLEVERSTAND.GEACCEPTEERD) {
      return { mag: false, waarom: 'de dienst heeft dit bericht aangenomen; opnieuw aanbieden is hetzelfde bericht twee keer' };
    }
    if (regel.stand === AFLEVERSTAND.MISLUKT_DEFINITIEF) {
      return { mag: false, waarom: `definitief mislukt: ${regel.waarom}` };
    }
    if (regel.geminimaliseerd || !regel.aan || !regel.bericht) {
      return { mag: false, waarom: 'deze regel draagt geen ontvanger en geen bericht meer; er is niets om aan te bieden' };
    }
    if (regel.pogingen.length >= grenzen.pogingen) {
      return {
        mag: false,
        uitgeput: true,
        waarom: `de pogingengrens ${grenzen.pogingen} (MAIL_POGINGEN) is bereikt na ${regel.pogingen.length} pogingen`,
      };
    }
    if (automatisch && regel.stand === AFLEVERSTAND.MISLUKT_ONBEKEND) {
      return {
        mag: false,
        waarom: 'deze mislukking is NIET GEMETEN; zij wordt niet automatisch herkanst. Geef `ondanks` '
          + 'mee met de naam van wie de herkansing opdraagt.',
      };
    }
    const sinds = regel.laatste_poging_op === null ? Infinity : tijd - regel.laatste_poging_op;
    if (sinds < grenzen.herkanswachtMs) {
      return {
        mag: false,
        wacht: true,
        klaarOp: iso(regel.laatste_poging_op + grenzen.herkanswachtMs),
        waarom: `de wachttijd ${grenzen.herkanswachtMs} ms (MAIL_HERKANSWACHT_MS) is nog niet om`,
      };
    }
    return { mag: true, waarom: null };
  }

  async function bied(regel) {
    const naarBuiten = gekozen === 'live';
    if (!naarBuiten) {
      verzonden.push({
        ...regel.bericht, aan: regel.aan, idempotentie: regel.idempotentie, tijd: iso(nu()),
      });
      const uit = { ok: true, adapter: 'test', id: `test-${verzonden.length}` };
      boekUitkomst(regel, uit, { naarBuiten });
      return uit;
    }
    let uit;
    try {
      uit = { ...(await versturen({
        aan: regel.aan, van: VAN, antwoordNaar: SALES,
        onderwerp: regel.bericht.onderwerp, html: regel.bericht.html, tekst: regel.bericht.tekst,
      }, regel.idempotentie)), adapter: 'live' };
    } catch (e) {
      /* Een geworpen fout is een MISLUKKING met een code, en geen reden om de
         hele keten te laten vallen: beslissing 1 van de koptekst. */
      uit = {
        ok: false, adapter: 'live', status: null,
        fout: String(e?.message || e), code: foutcodeVan(e),
      };
    }
    boekUitkomst(regel, uit, { naarBuiten });
    return uit;
  }

  async function doe(bericht, ontvanger, idempotentie, { soort = 'onbekend', aanleiding = null } = {}) {
    if (gekozen === MODUS_UIT) {
      /* `uit` BOEKT NIETS, en dat is dezelfde keuze als bij `verzonden`: een
         adapter die niets heeft aangeboden gekregen, heeft geen afleverregel. */
      return { ok: false, adapter: MODUS_UIT, fout: 'vlag_uit', waarom: weigering('email') };
    }
    const regel = boekAanbieding({
      idempotentie, soort, onderwerp: bericht.onderwerp, aan: ontvanger, bericht, aanleiding,
    });
    const uit = await bied(regel);
    return { ...uit, afleverstand: regel.stand, foutklasse: regel.foutklasse };
  }

  return {
    modus: gekozen,
    grenzen,
    get verzonden() { return verzonden; },
    leegVerzonden() { verzonden.length = 0; },

    /* ========================================================================
       HET AFLEVERBOEK, ALS LEESBARE REGELS — ZONDER HET BERICHT
       ------------------------------------------------------------------------
       De uitkomst draagt WEL de ontvanger zolang die er is, want een beheerder
       die een vastgelopen bericht moet beoordelen, heeft hem nodig. Zij draagt
       NIET de inhoud: die hoort in de mailbox en niet in een beheerscherm.
       ====================================================================== */
    afleverboek(filter = {}) {
      const { stand = null, soort = null } = filter;
      return [...afleverboek.values()]
        .filter((r) => (stand === null || r.stand === stand) && (soort === null || r.soort === soort))
        .sort((a, b) => a.aangeboden_op - b.aangeboden_op)
        .map((r) => ({
          idempotentie: r.idempotentie,
          soort: r.soort,
          onderwerp: r.onderwerp,
          aanleiding: r.aanleiding,
          aan: r.aan,
          stand: r.stand,
          foutklasse: r.foutklasse,
          waarom: r.waarom,
          pogingen: r.pogingen.length,
          poginghistorie: r.pogingen.map((p) => ({ ...p })),
          aangeboden_op: iso(r.aangeboden_op),
          laatste_poging_op: r.laatste_poging_op === null ? null : iso(r.laatste_poging_op),
          dienst_id: r.dienst_id,
          naar_buiten: r.naar_buiten,
          geminimaliseerd: r.geminimaliseerd,
          herkansbaar: herkansbaarheid(r),
        }));
    },

    /* ========================================================================
       §21 · DE AFLEVERSTAND — DE MONITORING, EN WAT ZIJ NIET WEET
       ====================================================================== */
    afleverstand() {
      const regels = [...afleverboek.values()];
      const perStand = Object.create(null);
      for (const s of Object.values(AFLEVERSTAND)) perStand[s] = 0;
      let herkansbaar = 0;
      let wacht = 0;
      let uitgeput = 0;
      let metPersoonsgegeven = 0;
      let naarBuiten = 0;
      let oudsteOnopgelost = null;
      for (const r of regels) {
        perStand[r.stand] = (perStand[r.stand] || 0) + 1;
        if (r.aan !== null) metPersoonsgegeven += 1;
        if (r.naar_buiten) naarBuiten += 1;
        if (ONOPGELOST.includes(r.stand)) {
          if (oudsteOnopgelost === null || r.aangeboden_op < oudsteOnopgelost) {
            oudsteOnopgelost = r.aangeboden_op;
          }
          const h = herkansbaarheid(r);
          if (h.mag) herkansbaar += 1;
          else if (h.wacht) wacht += 1;
          else if (h.uitgeput) uitgeput += 1;
        }
      }
      return {
        modus: gekozen,
        grenzen,
        regels: regels.length,
        per_stand: perStand,
        herkansbaar,
        wacht,
        uitgeput,
        verdrongen_onopgelost: verdrongenOnopgelost,
        oudste_onopgelost: oudsteOnopgelost === null ? null : iso(oudsteOnopgelost),
        met_persoonsgegeven: metPersoonsgegeven,
        /* ==================================================================
           DE DERDE STAND, EN ZIJ IS HIER HET BELANGRIJKSTE VELD
           ------------------------------------------------------------------
           `null` is NIET GEMETEN. Deze adapter weet of de dienst een bericht
           heeft AANGENOMEN; of het in een mailbox is aangekomen, weet zij
           niet, want er is geen webhook en geen afleverrapport. Zou dit veld
           `true` zijn bij een GEACCEPTEERD bericht, dan leest een beheerder
           'bezorgd' op een acceptatie — en dat is een valse bevinding.
           ================================================================== */
        bezorging: {
          gemeten: null,
          waarom: 'deze adapter meet ACCEPTATIE door de maildienst en geen bezorging. Resend meldt '
            + 'bezorging, bounce en klacht via een webhook; die bestaat in deze repository niet, dus '
            + 'is de bezorgstatus NIET GEMETEN en niet onbekend-maar-waarschijnlijk-goed.',
          benodigd: 'een webhook-eindpunt met de Resend-ondertekening (svix) en een afnemer die de '
            + 'gebeurtenis aan `idempotentie` koppelt',
        },
        waarschuwing: gekozen === 'live'
          ? (perStand[AFLEVERSTAND.MISLUKT_TIJDELIJK] || uitgeput
            ? `${perStand[AFLEVERSTAND.MISLUKT_TIJDELIJK]} bericht(en) staan op een tijdelijke `
              + `mislukking en ${uitgeput} heeft/hebben de pogingengrens bereikt`
            : null)
          : `deze adapter staat op '${gekozen}' en heeft ${naarBuiten} bericht(en) naar buiten `
            + 'gestuurd; wat hier als GEACCEPTEERD staat, is binnen deze machine gebleven',
      };
    },

    /* ========================================================================
       §21 · DE RETRY — ÉÉN REGEL, MET DEZELFDE IDEMPOTENTIESLEUTEL
       ------------------------------------------------------------------------
       `ondanks` is een TEKST en geen vlag, net als `opdracht` bij de
       acceptatieproef van de CRM-adapter: een herkansing van een NIET GEMETEN
       mislukking is een besluit, en er hoort te staan wie het nam.
       ====================================================================== */
    async herkans({ idempotentie, ondanks = null } = {}) {
      const regel = afleverboek.get(idempotentie);
      if (!regel) {
        return { ok: false, waarom: `het afleverboek kent geen bericht met sleutel '${String(idempotentie)}'` };
      }
      const automatisch = !(typeof ondanks === 'string' && ondanks.trim().length >= 2);
      const h = herkansbaarheid(regel, { automatisch });
      if (!h.mag) return { ok: false, idempotentie, ...h, stand: regel.stand };
      const uit = await bied(regel);
      return {
        ...uit, idempotentie, herkansing: true, poging: regel.pogingen.length,
        afleverstand: regel.stand, foutklasse: regel.foutklasse, ondanks: ondanks || null,
      };
    },

    /* ========================================================================
       ALLES WAT MAG, IN DE ORDE WAARIN HET IS AANGEBODEN
       ------------------------------------------------------------------------
       DEZE FUNCTIE IS DE AANJAGER DIE EEN SCHEDULER AANROEPT. Zij neemt
       uitsluitend wat `herkansbaarheid()` automatisch toestaat, dus nooit een
       NIET GEMETEN mislukking en nooit iets binnen de wachttijd.
       ====================================================================== */
    async herkansAlles({ max = null } = {}) {
      const kandidaten = [...afleverboek.values()]
        .sort((a, b) => a.aangeboden_op - b.aangeboden_op)
        .filter((r) => herkansbaarheid(r).mag);
      const grens = max === null ? kandidaten.length : Math.max(0, Number(max) || 0);
      const uit = [];
      for (const regel of kandidaten.slice(0, grens)) {
        const u = await bied(regel);
        uit.push({
          idempotentie: regel.idempotentie, soort: regel.soort, ok: u.ok === true,
          stand: regel.stand, poging: regel.pogingen.length, waarom: regel.waarom,
        });
      }
      return {
        bekeken: kandidaten.length,
        herkanst: uit.length,
        geslaagd: uit.filter((u) => u.ok).length,
        regels: uit,
        /* WAT ER IS OVERGEBLEVEN, en niet alleen wat er is gedaan. */
        resterend: [...afleverboek.values()].filter((r) => herkansbaarheid(r).mag).length,
      };
    },

    async stuurRapportage({ aan, naam, titel, link, vervalt, rapport_id, status }) {
      if (!aan) return { ok: false, adapter: gekozen, fout: 'geen_ontvanger' };
      const bericht = rapportageBericht({ naam, titel, link, vervalt, rapport_id, status });
      const idem = `rapportage-${createHash('sha256').update(`${rapport_id}|${aan}`).digest('hex').slice(0, 24)}`;
      try {
        return await doe(bericht, aan, idem, { soort: 'rapportage', aanleiding: rapport_id ?? null });
      } catch (e) {
        /* Een mislukte mail maakt de rapportage niet ongedaan. */
        return { ok: false, adapter: gekozen, fout: String(e?.message || e) };
      }
    },

    async stuurSales({ lead }) {
      const bericht = salesBericht({ lead });
      const idem = `sales-${createHash('sha256').update(String(lead.rapport_id)).digest('hex').slice(0, 24)}`;
      try {
        return await doe(bericht, SALES, idem, { soort: 'sales', aanleiding: lead?.rapport_id ?? null });
      } catch (e) { return { ok: false, adapter: gekozen, fout: String(e?.message || e) }; }
    },

    /* ========================================================================
       EEN VIERDE WEG, EN GEEN TWEEDE ADAPTER (§7)
       ------------------------------------------------------------------------
       `api/rapport/opvolging.js` heeft negen berichten nodig (§12) en niet
       twee. De berichtOPBOUW hoort daar: de sjablonen gaan over het
       commerciële gesprek en niet over de maildienst. Maar de VERZENDWEG hoort
       hier, want alles wat deze adapter om de verzending heen doet — de
       testmodus die niets verstuurt, de idempotentiesleutel, de
       foutafhandeling, het `adapter`-merk in elke uitkomst — moet voor die
       negen net zo gelden als voor de rapportagemail.

       Daarom deze ENE toevoeging in plaats van een tweede adapter. De drie
       bestaande wegen zijn niet aangeraakt: `rapportageBericht`,
       `salesBericht`, `stuurRapportage` en `stuurSales` doen letterlijk wat ze
       deden.

       DE IDEMPOTENTIESLEUTEL KOMT VAN DE AANROEPER en wordt hier niet verzonnen.
       Bij `stuurRapportage` is `rapport_id|aan` de natuurlijke sleutel; bij een
       opvolgactie is dat de AANLEIDING (welke actie, welk dossier, welke
       gebeurtenis), en die kent alleen de opvolglaag. Een sleutel die hier uit
       het bericht zou worden gerekend, zou twee herinneringen met dezelfde
       tekst als één bericht behandelen — en dat zijn ze niet.
       ====================================================================== */
    async stuurOpvolging({ aan, onderwerp, html, tekst, aanleiding }) {
      if (!aan) return { ok: false, adapter: gekozen, fout: 'geen_ontvanger' };
      if (!onderwerp || !tekst) return { ok: false, adapter: gekozen, fout: 'geen_bericht' };
      const bericht = { onderwerp, html: html || alsParagrafen(tekst), tekst };
      const idem = `opvolging-${createHash('sha256').update(String(aanleiding || `${onderwerp}|${aan}`)).digest('hex').slice(0, 24)}`;
      try {
        return await doe(bericht, aan, idem, { soort: 'opvolging', aanleiding: aanleiding ?? null });
      } catch (e) {
        return { ok: false, adapter: gekozen, fout: String(e?.message || e) };
      }
    },

    /* ========================================================================
       §22 · ÉÉN PERSOON UIT ALLE PLEKKEN VAN DEZE ADAPTER
       ------------------------------------------------------------------------
       `scripts/qa/privacy/bewaarbeleid.mjs` kon dit tot 5 december 2026 alleen
       door `verzonden` van buiten te SPLICEN — de getter geeft de levende array
       terug — en schreef dat zelf op als naad: *"dat is geen nette koppeling en
       daarom staat de naad in ONBEREIKBAAR: mail.js en crm.js horen een eigen
       vergeet(email) te krijgen."* Dit is die functie.

       WAAROM HET ERTOE DOET DAT ZIJ HIER STAAT en niet daar: `verzonden` was de
       enige plek die van buiten te zien was. Het afleverboek is er sinds §21 de
       tweede, en een verwijdering die alleen de eerste leegt, laat het
       e-mailadres in de tweede staan. Een laag die een adapter van buiten
       uitkleedt, kan dat niet weten; de adapter zelf wel, want zijn plekken
       staan hier bij elkaar.

       DRIE NAALDEN EN NIET ÉÉN. Het e-mailadres staat in `aan`; de naam staat
       in de AANHEF van het bericht ("Beste Mounir,"). Een verwijdering op
       alleen het adres laat die aanhef staan, en dat is hetzelfde
       persoonsgegeven in een ander veld. `naalden` is daarom een lijst, en zij
       wordt op de hele regel gezocht.

       EEN LEGE OPDRACHT WIST NIETS. Zonder naald zou `naalden.some()` op alles
       waar zijn of op niets, en beide zijn fout: liever een weigering met de
       reden dan een verwijdering die alles of niets meeneemt.

       EN DE NAMETING ZIT ERIN. `resterend` zoekt na het wissen OPNIEUW, over
       beide plekken, zodat 'gewist' geen belofte is. Zie regel 3 van de
       koptekst van bewaarbeleid.mjs.
       ====================================================================== */
    vergeetOntvanger({ email = null, naalden = [] } = {}) {
      const zoek = [email, ...(Array.isArray(naalden) ? naalden : [naalden])]
        .filter((n) => typeof n === 'string' && n.trim().length > 0)
        .map((n) => n.trim().toLowerCase());
      if (zoek.length === 0) {
        return {
          ok: false,
          waarom: 'er is geen e-mailadres en geen naald meegegeven; een verwijdering zonder zoekterm '
            + 'wist alles of niets, en beide zijn fout',
          verzonden: 0, afleverregels: 0, resterend: null,
        };
      }
      const raakt = (waarde) => {
        let tekst;
        try { tekst = JSON.stringify(waarde ?? null).toLowerCase(); } catch { return false; }
        return zoek.some((n) => tekst.includes(n));
      };

      let uitVerzonden = 0;
      for (let i = verzonden.length - 1; i >= 0; i -= 1) {
        if (raakt(verzonden[i])) { verzonden.splice(i, 1); uitVerzonden += 1; }
      }

      /* HET AFLEVERBOEK: DE REGEL BLIJFT, HET PERSOONSGEGEVEN GAAT ERUIT.
         Een regel weggooien zou de monitoring laten liegen — dan krimpt een
         backlog doordat iemand zijn gegevens liet wissen. Wat eruit gaat is de
         ontvanger en het bericht; wat blijft is de sleutel, de stand en de
         klasse, en daar staat geen persoon in. Een regel die daarmee niet meer
         te herkansen is, zegt dat zelf via `herkansbaarheid()`. */
      let geminimaliseerd = 0;
      for (const regel of [...afleverboek.values()]) {
        if (!raakt({ aan: regel.aan, bericht: regel.bericht })) continue;
        if (regel.aan === null && regel.bericht === null) continue;
        minimaliseer(regel);
        regel.vergeten_op = iso(nu());
        geminimaliseerd += 1;
      }

      /* DE NAMETING, over beide plekken en op de volle inhoud. */
      const resterend = [];
      for (const [i, m] of verzonden.entries()) {
        if (raakt(m)) resterend.push({ waar: 'mail.verzonden', index: i });
      }
      for (const regel of afleverboek.values()) {
        if (raakt({ aan: regel.aan, bericht: regel.bericht, onderwerp: regel.onderwerp })) {
          resterend.push({ waar: 'mail.afleverboek', idempotentie: regel.idempotentie });
        }
      }
      return {
        ok: resterend.length === 0,
        naalden: zoek.length,
        verzonden: uitVerzonden,
        afleverregels: geminimaliseerd,
        resterend,
        waarom: resterend.length === 0 ? null
          : `${resterend.length} plek(ken) dragen de zoekterm nog na het wissen`,
      };
    },
  };
}
