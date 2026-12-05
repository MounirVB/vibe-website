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

const VAN = process.env.MAIL_VAN || 'Vibe Energy <no-reply@vibeenergy.nl>';
const SALES = 'sales@vibeenergy.nl'; // vast, niet overschrijfbaar vanuit een verzoek
const BASIS = process.env.PUBLIEKE_BASIS || 'https://www.vibeenergy.nl';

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

/* ---------------------------------------------------------- berichtopbouw */

export function rapportageBericht({ naam, titel, link, vervalt, rapport_id, status }) {
  const tot = vervalt ? new Date(vervalt).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' }) : null;
  const url = link ? `${BASIS}${link}` : null;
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

export function maakMailadapter({ modus, verstuur } = {}) {
  const gevraagd = modus || (process.env.MAIL_MODUS === 'live' ? 'live' : 'test');
  const gekozen = staatAan('email') ? gevraagd : MODUS_UIT;
  const verzonden = [];
  const versturen = verstuur || (gekozen === 'live' ? verstuurViaResend : null);

  async function doe(bericht, ontvanger, idempotentie) {
    if (gekozen === MODUS_UIT) {
      return { ok: false, adapter: MODUS_UIT, fout: 'vlag_uit', waarom: weigering('email') };
    }
    if (gekozen !== 'live') {
      verzonden.push({ ...bericht, aan: ontvanger, idempotentie, tijd: new Date().toISOString() });
      return { ok: true, adapter: 'test', id: `test-${verzonden.length}` };
    }
    const uit = await versturen({
      aan: ontvanger, van: VAN, antwoordNaar: SALES,
      onderwerp: bericht.onderwerp, html: bericht.html, tekst: bericht.tekst,
    }, idempotentie);
    return { ...uit, adapter: 'live' };
  }

  return {
    modus: gekozen,
    get verzonden() { return verzonden; },
    leegVerzonden() { verzonden.length = 0; },

    async stuurRapportage({ aan, naam, titel, link, vervalt, rapport_id, status }) {
      if (!aan) return { ok: false, adapter: gekozen, fout: 'geen_ontvanger' };
      const bericht = rapportageBericht({ naam, titel, link, vervalt, rapport_id, status });
      const idem = `rapportage-${createHash('sha256').update(`${rapport_id}|${aan}`).digest('hex').slice(0, 24)}`;
      try {
        return await doe(bericht, aan, idem);
      } catch (e) {
        /* Een mislukte mail maakt de rapportage niet ongedaan. */
        return { ok: false, adapter: gekozen, fout: String(e?.message || e) };
      }
    },

    async stuurSales({ lead }) {
      const bericht = salesBericht({ lead });
      const idem = `sales-${createHash('sha256').update(String(lead.rapport_id)).digest('hex').slice(0, 24)}`;
      try { return await doe(bericht, SALES, idem); }
      catch (e) { return { ok: false, adapter: gekozen, fout: String(e?.message || e) }; }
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
        return await doe(bericht, aan, idem);
      } catch (e) {
        return { ok: false, adapter: gekozen, fout: String(e?.message || e) };
      }
    },
  };
}
