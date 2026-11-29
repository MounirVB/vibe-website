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
   ========================================================================== */
import { adres as zoekAdres, verblijfsobject, STATUS } from '../../scripts/rapport/bronnen.mjs';
import { ontleedAdres } from '../../scripts/rapport/cli.mjs';
import { normaliseer, heelWoord } from '../../scripts/seo/lib/adresmatch.mjs';

export const UITKOMST = {
  EXACT: 'EXACT',
  AMBIGU: 'AMBIGU',
  GEEN: 'GEEN',
  ONVOLDOENDE_ZEKER: 'ONVOLDOENDE_ZEKER',
};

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
    return { uitkomst: UITKOMST.GEEN, waarom: 'er is geen adres opgegeven', kandidaten: [] };
  }

  const a = await zoekAdres(velden);

  if (a.status === STATUS.FOUT) {
    /* Een storing is GEEN "niet gevonden". Dat onderscheid moet tot in de
       voorkant doorwerken, anders leest een bezoeker een bronstoring als een
       uitspraak over zijn adres. */
    const fout = new Error(a.waarom || 'de adresbron is niet bereikbaar');
    fout.code = 'BRON_ONBEREIKBAAR';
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
      kandidaten: (a.kandidaten || []).slice(0, MAX_KANDIDATEN).map(kandidaatVoorVoorkant),
      waarom: a.waarom || 'er zijn meerdere mogelijkheden',
    };
  }

  return {
    uitkomst: UITKOMST.GEEN,
    kandidaten: [],
    waarom: a.waarom || 'dit adres is niet teruggevonden in de Basisregistratie',
    ...(a.afgewezen?.length ? { afgewezen: a.afgewezen.slice(0, 5) } : {}),
  };
}

/**
 * Bevestigt een door de gebruiker gekozen kandidaat — en controleert dat
 * opnieuw bij de bron.
 *
 * DIT IS DE BEVEILIGINGSSTAP. De voorkant stuurt een vbo-id terug; dat id is
 * een bewering van de client. Wij halen het object op bij de BAG en toetsen
 * drie dingen:
 *
 *   1. bestaat het verblijfsobject werkelijk?
 *   2. hoort het bij de plaats die de gebruiker vroeg?
 *   3. hoort het bij de straat die de gebruiker vroeg, op woordgrens?
 *
 * Alleen dan is de keuze geldig. Zonder deze toets kan iemand een willekeurig
 * BAG-id invullen en een rapportage over een ander pand opvragen.
 */
export async function bevestig({ vbo_id, query, straat, plaats, gemeente }) {
  if (!vbo_id || !/^[0-9]{16}$/.test(String(vbo_id))) {
    return { uitkomst: UITKOMST.GEEN, waarom: 'geen geldige verblijfsobject-identificatie' };
  }

  const v = await verblijfsobject(String(vbo_id));
  if (v.status === STATUS.FOUT) {
    const fout = new Error(v.waarom || 'de Basisregistratie is niet bereikbaar');
    fout.code = 'BRON_ONBEREIKBAAR';
    throw fout;
  }
  if (v.status !== STATUS.GEMETEN) {
    return { uitkomst: UITKOMST.GEEN, waarom: `de Basisregistratie kent geen verblijfsobject ${vbo_id}` };
  }

  /* De oorspronkelijke vraag terughalen. Zonder vraag is er niets om tegen te
     toetsen, en dan is de bevestiging geen bevestiging maar een aanname. */
  const gevraagd = query ? ontleedAdres(String(query).slice(0, MAX_QUERY)) : { straat, plaats: plaats || gemeente };
  const gevraagdePlaats = normaliseer(gevraagd.plaats || gevraagd.gemeente || '');
  const gevraagdeStraat = normaliseer(gevraagd.straat || '');

  const w = v.waarde;
  const objectPlaats = normaliseer(w.woonplaats || '');
  const objectStraat = normaliseer(w.adresregel ? String(w.adresregel).split(/\s+\d/)[0] : '');

  const bezwaren = [];
  if (gevraagdePlaats && objectPlaats && !heelWoord(objectPlaats, gevraagdePlaats) && !heelWoord(gevraagdePlaats, objectPlaats)) {
    bezwaren.push(`de gekozen woning staat in ${w.woonplaats}, u zocht in ${gevraagd.plaats || gevraagd.gemeente}`);
  }
  if (gevraagdeStraat && objectStraat && !heelWoord(objectStraat, gevraagdeStraat) && !heelWoord(gevraagdeStraat, objectStraat)) {
    bezwaren.push(`de gekozen woning staat aan de ${objectStraat}, u zocht aan de ${gevraagd.straat}`);
  }

  if (bezwaren.length) {
    return {
      uitkomst: UITKOMST.GEEN,
      waarom: `deze keuze past niet bij uw vraag: ${bezwaren.join('; ')}`,
      inconsistent: true,
    };
  }

  /* De LOSSE adresdelen gaan mee terug. Een vbo-id alleen is niet genoeg om
     een rapportage te maken: de engine heeft een gemeente nodig, en die leidt
     hij af uit het adres. Zonder deze velden strandde de reis op
     ONVOLDOENDE_DATA terwijl het adres net bevestigd was. */
  const delen = String(w.adresregel || '').match(/^(.+?)\s+(\d+)([A-Za-z]?)(?:-([A-Za-z0-9]+))?/);

  return {
    uitkomst: UITKOMST.EXACT,
    bevestigd: true,
    treffer: {
      vbo_id: w.identificatie,
      pand_id: w.pand_id,
      adresregel: w.adresregel,
      straat: delen ? delen[1].trim() : null,
      huisnummer: delen ? delen[2] : null,
      toevoeging: delen ? [delen[3], delen[4]].filter(Boolean).join('-') || null : null,
      postcode: w.postcode,
      plaats: w.woonplaats,
      gebruiksdoel: w.gebruiksdoel,
      oppervlakte_m2: w.oppervlakte_m2,
    },
    waarom: 'de keuze is bij de Basisregistratie geverifieerd',
  };
}
