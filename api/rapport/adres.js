/* ============================================================================
   POST /api/public/site/adres — zoeken en bevestigen
   ----------------------------------------------------------------------------
   Twee verzoeken op één route:

     { query: "Utrechtseweg 310 Arnhem" }   zoeken
     { bevestig: { vbo_id, query } }        een kandidaat bevestigen

   DE KERN VAN DEZE ROUTE IS DE WEIGERING. De geocoder is fuzzy: hij zegt nooit
   "niet gevonden" en gaf op een onzinvraag 635.227 treffers. Een route die
   gewoon de eerste treffer teruggeeft, levert een rapport over het pand van
   een vreemde — dat is op echte adressen gemeten.

   Daarom vier uitkomsten, en bij AMBIGU kiest de SERVER niet. De kandidaten
   gaan terug naar de voorkant en de gebruiker wijst aan.

   EN DE BEVESTIGING WORDT OPNIEUW GEVALIDEERD. Een voorkant die een vbo-id
   terugstuurt, is geen bewijs: dat id kan uit een ander verzoek komen, met de
   hand zijn aangepast, of bij een heel ander pand horen. De server haalt het
   object opnieuw op en controleert dat het werkelijk bij de oorspronkelijke
   vraag hoort (§14).

   ZONDER VRAAG IS ER NIETS OM TEGEN TE TOETSEN. Die regel stond hier als
   TOELICHTING en niet als code: beide bezwaren hingen aan een gevraagde plaats
   of straat, en een verzoek met alleen een vbo-id liet die leeg. Gemeten
   gevolg: `{"bevestig":{"vbo_id":"…"}}` zonder `query` gaf EXACT met
   `bevestigd: true` en de adresregel, de postcode, het gebruiksdoel en de
   oppervlakte van een verblijfsobject waar de aanvrager nooit om had gevraagd.
   De weigering staat nu vóór de bronaanroep, dus er gaat geen enkel
   registerveld meer de deur uit zonder vraag.

   DE ZEVEN GEVALLEN VAN §10 dragen elk een eigen `reden`. Het vocabulaire
   staat in `adresmatch.mjs` en nergens anders; deze route vertaalt het niet
   opnieuw.
   ========================================================================== */
import { adres as zoekAdres, verblijfsobject, STATUS } from '../../scripts/rapport/bronnen.mjs';
import { ontleedAdres } from '../../scripts/rapport/cli.mjs';
import { normaliseer, heelWoord, UITKOMST, REDEN } from '../../scripts/seo/lib/adresmatch.mjs';

/* ÉÉN LIJST UITKOMSTEN VOOR DE HELE KETEN. Hier stond een tweede, eigen kopie
   met dezelfde vier waarden — en de vierde (ONVOLDOENDE_ZEKER) werd door geen
   enkel pad in dit bestand ooit teruggegeven. Een tweede lijst naast een
   bestaande loopt uit de pas zodra er één waarde bijkomt. */
export { UITKOMST, REDEN };

const MAX_QUERY = 200;
const MAX_KANDIDATEN = 12;

/** Alleen de velden die de voorkant nodig heeft om een keuze te tonen. */
function kandidaatVoorVoorkant(k) {
  return {
    vbo_id: k.vbo_id || k.adresseerbaarobject_id || null,
    straat: k.straatnaam || null,
    huisnummer: k.huisnummer ?? null,
    toevoeging: [k.huisletter, k.huisnummertoevoeging].filter(Boolean).join('') || null,
    postcode: k.postcode || null,
    plaats: k.woonplaatsnaam || null,
    gemeente: k.gemeentenaam || null,
  };
}

/** Een leesbare regel uit kandidaatvelden, zonder de weergavenaam van de geocoder. */
export function kandidaatRegel(k) {
  const nummer = [k.huisnummer, k.toevoeging].filter((x) => x !== null && x !== undefined && x !== '').join('');
  const links = [k.straat, nummer].filter(Boolean).join(' ');
  const rechts = [k.postcode, k.plaats].filter(Boolean).join(' ');
  return [links, rechts].filter(Boolean).join(', ');
}

/**
 * Zoekt een adres en geeft een uitkomst die NOOIT stil kiest.
 * @param {{query?: string, straat?: string, huisnummer?: string, postcode?: string, plaats?: string}} vraag
 */
export async function zoek(vraag) {
  const velden = vraag.query ? ontleedAdres(String(vraag.query).slice(0, MAX_QUERY)) : vraag;
  const heeftIets = ['straat', 'huisnummer', 'postcode', 'plaats', 'gemeente']
    .some((k) => velden[k] !== undefined && velden[k] !== null && String(velden[k]).trim() !== '');
  if (!heeftIets) {
    return {
      uitkomst: UITKOMST.GEEN,
      reden: REDEN.ADRES_NIET_OPGEGEVEN,
      waarom: 'er is geen adres opgegeven',
      kandidaten: [],
    };
  }

  let a;
  try {
    a = await zoekAdres(velden);
  } catch (e) {
    /* §10-geval 6. Een afgebroken keten is geen uitspraak over het adres en
       ook geen bronstoring; zonder eigen code viel hij samen met elke andere
       onverwachte fout. De oorzaak reist mee in `cause`. */
    const fout = new Error(`de adresketen brak af: ${e?.message || 'onbekende oorzaak'}`);
    fout.code = 'INTERNE_FOUT';
    fout.reden = REDEN.INTERNE_FOUT;
    fout.cause = e;
    throw fout;
  }

  if (a.status === STATUS.FOUT) {
    /* Een storing is GEEN "niet gevonden". Dat onderscheid moet tot in de
       voorkant doorwerken, anders leest een bezoeker een bronstoring als een
       uitspraak over zijn adres.

       `code` bepaalt de HTTP-klasse en blijft voor elke bronuitslag gelijk —
       geen van de vier is een uitspraak over het adres van de bezoeker.
       `reden` zegt WELK van de vier het is, en die hoort in het antwoord
       terecht te komen. */
    const fout = new Error(a.waarom || 'de adresbron is niet bereikbaar');
    fout.code = 'BRON_ONBEREIKBAAR';
    fout.reden = a.reden || REDEN.BRON_ONBEREIKBAAR;
    throw fout;
  }

  if (a.status === STATUS.GEMETEN && a.matchkwaliteit === 'A') {
    return {
      uitkomst: UITKOMST.EXACT,
      treffer: {
        vbo_id: a.waarde.vbo_id,
        gemeentecode: a.waarde.gemeentecode,
        gemeente: a.waarde.gemeentenaam,
        provincie: a.waarde.provincienaam,
        straat: a.waarde.straat,
        huisnummer: a.waarde.huisnummer,
        postcode: a.waarde.postcode,
        plaats: a.waarde.woonplaats,
      },
      waarom: a.waarom || 'eenduidig teruggevonden in de Basisregistratie',
      ...(a.voorbehouden?.length ? { voorbehouden: a.voorbehouden } : {}),
      kandidaten: [],
    };
  }

  if (a.status === STATUS.GEMETEN) {
    /* Klasse B: er IS een treffer, maar er zijn er meer die bij de vraag
       passen. De voorkant moet laten kiezen. Wij geven de treffer mee als
       voorstel, nooit als beslissing. */
    /* De kandidaten staan in de WAARDE van de adapter, niet ernaast. */
    const kandidaten = (a.waarde.kandidaten || []).slice(0, MAX_KANDIDATEN).map(kandidaatVoorVoorkant);
    return {
      uitkomst: UITKOMST.AMBIGU,
      reden: a.reden || REDEN.MEERDERE_RESULTATEN,
      ...(a.conflict?.length ? { conflict: a.conflict } : {}),
      ...(a.voorbehouden?.length ? { voorbehouden: a.voorbehouden } : {}),
      voorstel: {
        vbo_id: a.waarde.vbo_id,
        straat: a.waarde.straat,
        huisnummer: a.waarde.huisnummer,
        postcode: a.waarde.postcode,
        plaats: a.waarde.woonplaats,
      },
      kandidaten: kandidaten.length ? kandidaten : [kandidaatVoorVoorkant({
        vbo_id: a.waarde.vbo_id, straatnaam: a.waarde.straat, huisnummer: a.waarde.huisnummer,
        postcode: a.waarde.postcode, woonplaatsnaam: a.waarde.woonplaats, gemeentenaam: a.waarde.gemeentenaam,
      })],
      waarom: a.waarom || 'meer dan één adres past bij deze vraag',
    };
  }

  if (a.bevestiging_nodig || a.kandidaten?.length) {
    return {
      uitkomst: UITKOMST.AMBIGU,
      reden: a.reden || REDEN.MEERDERE_RESULTATEN,
      kandidaten: (a.kandidaten || []).slice(0, MAX_KANDIDATEN).map(kandidaatVoorVoorkant),
      waarom: a.waarom || 'er zijn meerdere mogelijkheden',
    };
  }

  return {
    uitkomst: UITKOMST.GEEN,
    reden: a.reden || REDEN.GEEN_RESULTAAT,
    kandidaten: [],
    waarom: a.waarom || 'dit adres is niet teruggevonden in de Basisregistratie',
    ...(a.afgewezen?.length ? { afgewezen: a.afgewezen.slice(0, 5) } : {}),
  };
}

/**
 * De delen van een BAG-adresregel: 'Utrechtseweg 310-B01, 6812AR Arnhem'.
 *
 * GULZIG NAAR DE STRAATNAAM, zodat het LAATSTE nummer vóór de komma het
 * huisnummer is. Lui matchen gaf bij 'Plein 1944 12, 6511JA Nijmegen' straat
 * 'Plein' en huisnummer 1944 — en dan wijst een huisnummervergelijking een
 * eigen, kloppende keuze af. Dezelfde val staat in `ontleedAdres()`.
 */
export function deelAdresregel(adresregel) {
  const links = String(adresregel || '').split(',')[0];
  const m = links.match(/(\d+)\s*([A-Za-z](?![A-Za-z]))?(?:\s*[-/]\s*([A-Za-z0-9]+))?\s*$/);
  if (!m) return { straat: links.trim() || null, huisnummer: null, toevoeging: null };
  return {
    straat: links.slice(0, m.index).trim() || null,
    huisnummer: m[1],
    toevoeging: [m[2], m[3]].filter(Boolean).join('-') || null,
  };
}

/**
 * Bevestigt een door de gebruiker gekozen kandidaat — en controleert dat
 * opnieuw bij de bron.
 *
 * DIT IS DE BEVEILIGINGSSTAP. De voorkant stuurt een vbo-id terug; dat id is
 * een bewering van de client. Wij halen het object op bij de BAG en toetsen:
 *
 *   0. is er een VRAAG om tegen te toetsen? zo niet, dan geen bevestiging —
 *      en dan wordt de bron ook niet bevraagd;
 *   1. bestaat het verblijfsobject werkelijk?
 *   2. hoort het bij de plaats die de gebruiker vroeg?
 *   3. hoort het bij de straat die de gebruiker vroeg, op woordgrens?
 *   4. hoort het bij het huisnummer dat de gebruiker vroeg?
 *
 * TWEE SOORTEN AFWIJKING. Plaats, straat en huisnummer zijn de identiteit: wie
 * daar niet op uitkomt, heeft een ANDER pand gekozen en krijgt een weigering.
 * De postcode en de toevoeging zijn een nadere aanduiding: de aanvrager heeft
 * déze kandidaat zelf uit de lijst gekozen en corrigeert daarmee zijn eigen
 * typefout. Die afwijking blokkeert niet, maar wordt gemeld — weggepoetst is
 * ze een stille correctie van iets wat de aanvrager zelf moet zien.
 *
 * En een vergelijking die aan één kant geen waarde heeft, is ONGETOETST. Dat
 * is geen vrijbrief: is er niets gelukt om te vergelijken, dan is er ook geen
 * bevestiging.
 */
export async function bevestig({ vbo_id, query, straat, huisnummer, postcode, toevoeging, plaats, gemeente }) {
  if (!vbo_id || !/^[0-9]{16}$/.test(String(vbo_id))) {
    return {
      uitkomst: UITKOMST.GEEN,
      reden: REDEN.KEUZE_ONGELDIG,
      waarom: 'geen geldige verblijfsobject-identificatie',
    };
  }

  /* De oorspronkelijke vraag terughalen. Zonder vraag is er niets om tegen te
     toetsen, en dan is de bevestiging geen bevestiging maar een aanname.
     DEZE WEIGERING STAAT VÓÓR DE BRONAANROEP: een verzoek zonder vraag mag
     niet eens een registerveld in beweging zetten. */
  const gevraagd = query
    ? ontleedAdres(String(query).slice(0, MAX_QUERY))
    : { straat, huisnummer, postcode, toevoeging, plaats: plaats || gemeente };
  /* `gevraagd.plaats` en niets anders: `ontleedAdres()` geeft geen `gemeente`
     terug en de losse-veldenvorm hierboven zet een meegegeven gemeente al in
     `plaats`. Een extra `|| gevraagd.gemeente` zou een tak zijn die nul keer
     treft en die een lezer op het verkeerde been zet. */
  const gevraagdePlaats = normaliseer(gevraagd.plaats || '');
  const gevraagdeStraat = normaliseer(gevraagd.straat || '');
  const gevraagdNummer = gevraagd.huisnummer ? String(gevraagd.huisnummer).match(/\d+/)?.[0] : null;

  /* Een postcode of een huisnummer alleen wijst geen adres aan; de identiteit
     hangt aan een straat of een plaats. Zonder één van die twee is er niets
     waartegen deze keuze te toetsen valt. */
  if (!gevraagdePlaats && !gevraagdeStraat) {
    return {
      uitkomst: UITKOMST.GEEN,
      reden: REDEN.VRAAG_ONTBREEKT,
      waarom:
        'de oorspronkelijke vraag ontbreekt; een keuze is alleen te bevestigen '
        + 'tegen het adres dat u zelf heeft gezocht',
    };
  }

  const v = await verblijfsobject(String(vbo_id));
  if (v.status === STATUS.FOUT) {
    const fout = new Error(v.waarom || 'de Basisregistratie is niet bereikbaar');
    fout.code = 'BRON_ONBEREIKBAAR';
    fout.reden = v.reden || REDEN.BRON_ONBEREIKBAAR;
    throw fout;
  }
  if (v.status !== STATUS.GEMETEN) {
    return {
      uitkomst: UITKOMST.GEEN,
      reden: REDEN.GEEN_RESULTAAT,
      waarom: `de Basisregistratie kent geen verblijfsobject ${vbo_id}`,
    };
  }

  const w = v.waarde;
  const delen = deelAdresregel(w.adresregel);
  const objectPlaats = normaliseer(w.woonplaats || '');
  const objectStraat = normaliseer(delen.straat || '');

  const bezwaren = [];
  const afwijkingen = [];
  const ongetoetst = [];
  const vergeleken = [];

  /* ---- de identiteit */
  if (gevraagdePlaats) {
    if (!objectPlaats) ongetoetst.push('plaats');
    else if (heelWoord(objectPlaats, gevraagdePlaats) || heelWoord(gevraagdePlaats, objectPlaats)) {
      vergeleken.push('plaats');
    } else {
      bezwaren.push(`de gekozen woning staat in ${w.woonplaats}, u zocht in ${gevraagd.plaats}`);
    }
  }
  if (gevraagdeStraat) {
    if (!objectStraat) ongetoetst.push('straat');
    else if (heelWoord(objectStraat, gevraagdeStraat) || heelWoord(gevraagdeStraat, objectStraat)) {
      vergeleken.push('straat');
    } else {
      bezwaren.push(`de gekozen woning staat aan de ${objectStraat}, u zocht aan de ${gevraagd.straat}`);
    }
  }
  if (gevraagdNummer) {
    if (!delen.huisnummer) ongetoetst.push('huisnummer');
    else if (String(delen.huisnummer) === gevraagdNummer) vergeleken.push('huisnummer');
    else bezwaren.push(`de gekozen woning staat op nummer ${delen.huisnummer}, u zocht nummer ${gevraagdNummer}`);
  }

  if (bezwaren.length) {
    return {
      uitkomst: UITKOMST.GEEN,
      reden: REDEN.KEUZE_ONGELDIG,
      waarom: `deze keuze past niet bij uw vraag: ${bezwaren.join('; ')}`,
      inconsistent: true,
    };
  }

  /* GEEN ENKELE GELUKTE VERGELIJKING IS GEEN BEVESTIGING. Dit is hetzelfde
     gat als een ontbrekende vraag: wel een vraag, maar niets erin dat tegen
     dit object te leggen viel. */
  if (!vergeleken.length) {
    return {
      uitkomst: UITKOMST.GEEN,
      reden: REDEN.VRAAG_ONTBREEKT,
      waarom: 'deze keuze is niet tegen uw vraag te toetsen; zoekt u het adres opnieuw',
      ongetoetst,
    };
  }

  /* ---- de nadere aanduiding: melden, niet blokkeren */
  const gevraagdePostcode = gevraagd.postcode ? String(gevraagd.postcode).toUpperCase().replace(/\s+/g, '') : '';
  if (gevraagdePostcode) {
    const eigen = String(w.postcode || '').toUpperCase().replace(/\s+/g, '');
    if (!eigen) ongetoetst.push('postcode');
    else if (eigen !== gevraagdePostcode) afwijkingen.push('postcode');
  }
  const gevraagdeToevoeging = gevraagd.toevoeging ? String(gevraagd.toevoeging).toLowerCase().replace(/[^a-z0-9]+/g, '') : '';
  if (gevraagdeToevoeging) {
    const eigen = String(delen.toevoeging || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
    if (eigen !== gevraagdeToevoeging) afwijkingen.push('toevoeging');
  }

  /* De LOSSE adresdelen gaan mee terug. Een vbo-id alleen is niet genoeg om
     een rapportage te maken: de engine heeft een gemeente nodig, en die leidt
     hij af uit het adres. Zonder deze velden strandde de reis op
     ONVOLDOENDE_DATA terwijl het adres net bevestigd was. */
  return {
    uitkomst: UITKOMST.EXACT,
    bevestigd: true,
    treffer: {
      vbo_id: w.identificatie,
      pand_id: w.pand_id,
      adresregel: w.adresregel,
      straat: delen.straat,
      huisnummer: delen.huisnummer,
      toevoeging: delen.toevoeging,
      postcode: w.postcode,
      plaats: w.woonplaats,
      gebruiksdoel: w.gebruiksdoel,
      oppervlakte_m2: w.oppervlakte_m2,
    },
    getoetst: vergeleken,
    ...(afwijkingen.length ? { afwijkingen } : {}),
    ...(ongetoetst.length ? { ongetoetst } : {}),
    waarom: afwijkingen.length
      ? `de keuze is bij de Basisregistratie geverifieerd; let op de afwijkende ${afwijkingen.join(' en ')}`
      : 'de keuze is bij de Basisregistratie geverifieerd',
  };
}
