/* ============================================================================
   DE FOUTMUUR — HET LAATSTE VANGNET VAN ELKE EXPRESS-SERVER IN DEZE BOOM
   ----------------------------------------------------------------------------
   §47 noemt "Onveilige foutmeldingen" en "Gegevenslekken" als twee van zijn
   veertien punten. Dit bestand is de voorziening die beide dicht houdt op de
   plek waar zij het vaakst openstaan: de fout die GEEN route heeft gehaald.

   HET GEMETEN GAT, 5 december 2026, tegen de echte `api/server.js`:

     GET /r/%ZZ          → HTTP 400, Content-Type text/html
                           <pre>URIError: Failed to decode param '%ZZ'
                             at decode_param (/Users/<naam>/projects/…/api/
                               node_modules/express/lib/router/index.js:…)
     GET /r/%ZZ/inzage   → idem
     GET /r/%ZZ/gegeven  → idem

   Niemand hoeft daarvoor een sleutel, een handtekening of een geldig
   rapport-id te hebben. Eén procentteken met twee niet-hexadecimale tekens
   erachter — op ELKE route met een `:parameter` — en het antwoord draagt de
   gebruikersnaam van de machine, de volledige mappenstructuur, de
   bibliotheekindeling en de regelnummers van express.

   WAAROM DE BESTAANDE AFHANDELAARS DIT NIET VINGEN. Er waren er twee, en
   beide zitten te diep:

     · `api/rapport/index.js` hangt een `r.use(fout, …)` op de router van
       `/api/public/site`. Die ziet niets van `/r/:id`, `/r/:id/inzage`,
       `/api/brochure` of `/api/intern/**`.
     · `api/server.js` hangt een foutafhandelaar direct NA `express.json()`.
       Een foutafhandelaar vangt alleen wat VOOR hem in de stapel is
       ingehangen; alle routes staan erna. Hij vangt dus precies één ding —
       de ontleedfout van de JSON-body — en niets anders.

   En een URIError uit `decode_param` ontstaat in de ROUTER van express, dus
   vóór élke eigen route. Alleen een afhandelaar op app-niveau, helemaal
   onderaan, kan hem zien.

   DIT STOND AL GOED IN DE ANDERE SERVER, EN DAT IS DE ECHTE LES.
   `scripts/dev-server.mjs` droeg sinds 3 december een eigen vangnet met in
   zijn eigen toelichting: *"het vervangt de standaardpagina van express, die
   een stacktrace met absolute paden afdrukt"*. De ONTWIKKELserver was dus
   beschermd en de PRODUCTIEserver niet — en het is de productieserver die de
   publieke routes van §47 draagt. Dat is dezelfde vorm die deze week zes keer
   is gevonden: twee implementaties van één ding, waarvan er één achterloopt.
   Daarom staat de muur nu één keer in dit bestand en wordt hij door beide
   servers HERGEBRUIKT in plaats van nagemaakt.

   WAT ER NOOIT IN HET ANTWOORD KOMT, en het is een gesloten lijst omdat een
   open lijst stil groeit: geen stacktrace, geen bestandspad, geen
   bibliotheeknaam, geen versienummer, geen foutmelding van de onderliggende
   laag. De bezoeker krijgt een reden in gewone taal en een correlatienummer.

   WAT ER WEL NAAR HET LOGBOEK GAAT: de correlatie, de status, de naam en de
   boodschap van de fout, en het PAD — met de query eraf. Die laatste twee
   woorden zijn de hele reden dat dit bestand een eigen functie voor het pad
   heeft: `scripts/rapport/uitgifte.mjs` legt in zijn kop vast dat er NIETS
   mag worden gelogd wat in de ondertekende verwijzing staat, want een
   ondertekende link in een serverlog is een link die iedereen met logtoegang
   kan gebruiken. `/r/<id>?t=…&s=…` is precies zo'n link.
   ========================================================================== */

/** Een correlatienummer. Genoeg om een logregel bij een antwoord te vinden. */
function nieuweCorrelatie() {
  return `f-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Het pad zoals het in het logboek mag staan: zonder querystring.
 *
 * NIET "zonder s en t" MAAR ZONDER DE HELE QUERY. Een lijst van te schrappen
 * parameters is een lijst die stil veroudert zodra er een parameter bijkomt;
 * en in een foutpad is geen enkele queryparameter nodig om de fout te vinden.
 */
export function padZonderQuery(url) {
  const s = String(url ?? '');
  const vraag = s.indexOf('?');
  const pad = vraag === -1 ? s : s.slice(0, vraag);
  const afgekapt = pad.slice(0, 200);
  return vraag === -1 ? afgekapt : `${afgekapt}?<query weggelaten>`;
}

/**
 * De statuscode die bij deze fout hoort.
 *
 * EEN FOUT VAN DE AANVRAGER IS GEEN SERVERFOUT. `express.json()` zet 400 of
 * 413, de router van express zet 400 op een onleesbare parameter. Die codes
 * zijn een uitspraak over het VERZOEK en worden overgenomen. Alles zonder
 * code, en alles van 500 en hoger, wordt 500 — want dan weten wij het niet.
 */
export function statusVan(fout) {
  const ruw = fout?.status ?? fout?.statusCode;
  const n = Number(ruw);
  if (Number.isInteger(n) && n >= 400 && n < 500) return n;
  return 500;
}

/**
 * De reden die de bezoeker te zien krijgt.
 *
 * PER STATUS ÉÉN TEKST, EN GEEN DOORGEGEVEN FOUTMELDING. De boodschap van de
 * onderliggende laag is de plek waar een pad, een bibliotheeknaam of een
 * waarde uit het verzoek in zit; die hoort in het logboek en niet in het
 * antwoord.
 */
export function veiligeMelding(status) {
  if (status === 413) {
    return { fout: 'te_groot', waarom: 'het verzoek is te groot' };
  }
  if (status === 404) {
    return { fout: 'niet_gevonden', waarom: 'dit pad bestaat niet' };
  }
  if (status >= 400 && status < 500) {
    return {
      fout: 'onleesbaar_verzoek',
      waarom: 'het verzoek is niet te lezen; controleer de verwijzing of het verzonden lichaam',
    };
  }
  return {
    fout: 'onverwachte_fout',
    waarom: 'er is iets misgegaan aan onze kant. Dit ligt niet aan uw verzoek.',
  };
}

/**
 * De foutmuur zelf.
 *
 * MOET VIER PARAMETERS HOUDEN. Express herkent een foutafhandelaar aan de
 * ARITEIT van de functie; met drie parameters wordt dit stil een gewone
 * middleware die nooit wordt aangeroepen. Dat is geen stijlregel maar het
 * verschil tussen een muur en geen muur, en het is in dit bestand getoetst.
 *
 * MOET ALS LAATSTE WORDEN INGEHANGEN, na de 404-afsluiter. Een
 * foutafhandelaar ziet uitsluitend wat ervóór in de stapel staat.
 *
 * @param {{log?: (bericht: string, context: object) => void}} opties
 */
export function foutmuur({ log } = {}) {
  // eslint-disable-next-line no-unused-vars
  return function muur(fout, req, res, _next) {
    const correlatie = nieuweCorrelatie();
    const status = statusVan(fout);
    const melder = log || ((bericht, ctx) => console.error(`[foutmuur] ${bericht}`, JSON.stringify(ctx)));
    melder('verzoek liep vast buiten elke route', {
      correlatie,
      status,
      soort: fout?.name || fout?.type || null,
      /* AFGEKAPT, want een foutmelding kan de hele body dragen. */
      bericht: String(fout?.message ?? fout ?? '').slice(0, 200),
      methode: req?.method || null,
      pad: padZonderQuery(req?.originalUrl ?? req?.url),
    });

    /* IS ER AL EEN ANTWOORD BEGONNEN, dan kan er niets meer bij. Doorschrijven
       zou de bestaande kopregels breken en het antwoord onleesbaar maken; dat
       is erger dan een afgebroken verbinding. */
    if (res.headersSent) {
      try { res.end(); } catch { /* de verbinding was al weg */ }
      return;
    }

    /* EEN FOUTANTWOORD HOORT NERGENS IN EEN CACHE. Een 500 die door een
       tussenliggende partij wordt vastgehouden, maakt van een eenmalige
       storing een permanente. */
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const m = veiligeMelding(status);
    res.status(status).json({ ok: false, ...m, correlatie });
  };
}

export default foutmuur;
