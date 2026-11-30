/* ============================================================================
   AUTHORITY ENGINE — DE OOGST: METADATA UIT SRU, TEKST UIT HET REPOSITORY
   ----------------------------------------------------------------------------
   Deze module haalt op. Zij oordeelt niet (dat doet `relevantie.mjs`) en zij
   schrijft niet (dat doet `bulletin.mjs`). Wat zij wél doet, is twee dingen uit
   elkaar houden die bij deze bron door elkaar lopen:

     EEN LEGE OOGST en EEN MISLUKTE OOGST.

   `zoekBesluiten()` in `adapters/koop-sru.mjs` doet dat onderscheid al bij de
   bron: STATUS.ONBEKEND bij nul treffers, STATUS.FOUT bij een diagnose of een
   verkeerd antwoordtype. Deze module houdt dat onderscheid vast tot bovenaan,
   want zodra het wegvalt leest "geen enkele publicatie" als "er is niets
   gewijzigd" — een bewering over de Staatscourant die niemand heeft gemeten.

   WAAROM ER TWEE KEER GEFILTERD WORDT, en dat is geen slordigheid.

   De SRU-respons draagt GEEN besluittekst. Gemeten, en de adapter schrijft het
   ook: er is geen `dcterms:description` en geen `dcterms:abstract`. Maar filter
   F4 — de doelgroep — kan alleen beslissen MET die tekst. Gemeten bewijs
   daarvoor: stcrt-2026-35262 en stcrt-2026-35263 hebben op de letter dezelfde
   titel ("Terinzagelegging van een ontwerpbesluit tot wijziging van de codes
   elektriciteit, ACM"), dezelfde dag en dezelfde bronhouder. In de tekst van de
   eerste staat "een grote aansluiting" en in de tweede "een kleine
   aansluiting". Op de titel zijn ze niet te scheiden; op de tekst wel.

   Dus: eerst filteren op metadata, dán de tekst halen van wat overblijft, dán
   opnieuw filteren. De besparing is niet theoretisch, maar de getallen staan
   hier MET OPZET NIET: ze horen in `RELEVANTIEMETING` in relevantie.mjs, één
   keer, met hun meetdatum en hun hermeetcommando erbij. Een tweede exemplaar
   in dit commentaar is precies hoe die telling eerder op vijf plekken belandde
   en op geen enkele meer klopte. Wat hier telt is de VERHOUDING, en die is bij
   elke meting dezelfde: vrijwel alles is lokaal of parlementair en slechts een
   handvol is landelijk. Wie eerst alle teksten haalt, doet dus ruim honderd
   verzoeken om er een paar te gebruiken.

   WAT DEZE MODULE NIET DOET. Zij bouwt geen tweede SRU-cliënt. `zoekBesluiten`
   komt uit de bestaande adapter, mét zijn gemeten vallen: een onbekende index
   geeft daar HTTP 200 met een diagnose, en dat wordt FOUT en geen nul.
   ========================================================================== */
import { STATUS, HERKOMST } from '../rapport/bronnen.mjs';
import { zoekBesluiten, ontXml, RECHTEN_KOOP_SRU, ACM_ENERGIETERMEN } from '../rapport/adapters/koop-sru.mjs';
import { filter } from './relevantie.mjs';
import { magOogsten } from './bronmeting.mjs';
import { MINIMUM_TEKSTLENGTE } from './vertaling.mjs';

export { STATUS, HERKOMST, RECHTEN_KOOP_SRU };

/* DE GEMETEN BRONHOUDERS. `bouwQuery()` in de adapter zet ALTIJD één
   `dt.creator`-term in de vraag; er is geen vorm zonder. Dat is hier geen
   beperking maar een voordeel: één vraag per bronhouder is een expliciete,
   uitlegbare lijst in plaats van een brede vraag waarvan niemand weet wat er
   in zit.

   Beide namen zijn LETTERLIJK uit een `dcterms:creator` van 30 november 2026
   overgenomen, niet van een organogram afgeleid. Dat telt: de ondertekenaar van
   stcrt-2026-37487 is "De Minister van Klimaat en Groene Groei", maar het
   creator-veld zegt "Ministerie van Economische Zaken en Klimaat". Wie de
   ministersnaam in de vraag zet, krijgt nul. */
export const BRONHOUDERS = Object.freeze([
  {
    creator: 'Autoriteit Consument en Markt',
    rol: 'toezichthouder — codebesluiten, tarievenbesluiten, ontheffingen',
    gemeten: '5.209 publicaties totaal, 977 met een energieterm in de titel (30 november 2026)',
  },
  {
    creator: 'Ministerie van Economische Zaken en Klimaat',
    rol: 'regelgever — ministeriële regelingen, subsidieplafonds, openstellingen',
    gemeten: '1 energiepublicatie in oktober en november 2026: stcrt-2026-37487',
  },
]);

const UA = 'vibe-authority/0.1 (fase 1 lokaal; read-only)';
const TIMEOUT_MS = Number(process.env.AUTHORITY_TIMEOUT_MS || 20000);

/* De ondergrens komt UIT `vertaling.mjs`, waar poort B1 erop valt. Eén grens op
   twee plekken loopt uit de pas: dan weigert de oogst een tekst die de poort
   goed vindt, of erger, omgekeerd. */
export { MINIMUM_TEKSTLENGTE };

/* ------------------------------------------------- HET INJECTIEPUNT VOOR TESTS
   Dezelfde naam en vorm als `_zetHaalVoorTests` in de adapter, en om dezelfde
   reden: de hele testsuite van deze module draait offline, zodat een slechte
   dag bij KOOP geen rode poort geeft. */
let tekstHaalVervanger = null;

/** Alleen voor tests. Geef null mee om het echte netwerk terug te zetten. */
export function _zetTekstHaalVoorTests(fn) {
  tekstHaalVervanger = fn;
}

async function haalTekstEcht(url) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: ac.signal });
    const ct = r.headers.get('content-type') || '';
    const body = await r.text();
    return { ok: r.ok, status: r.status, ct, body };
  } catch (e) {
    return { ok: false, status: 0, fout: e.name === 'AbortError' ? 'timeout' : String(e.message) };
  } finally {
    clearTimeout(t);
  }
}

async function haalTekst(url) {
  if (tekstHaalVervanger) return tekstHaalVervanger(url);
  return haalTekstEcht(url);
}

/* --------------------------------------------------------------- HTML → TEKST
   `<script>` en `<style>` ERUIT VOORDAT de tags worden gestript. Doe je het
   andersom, dan belandt de inhoud van een script als zin in de besluittekst, en
   dan kan poort B5 een "citaat" bevestigen dat uit een stuk JavaScript komt.
   Gemeten: de html-manifestatie van stcrt-2026-37487 draagt één script-blok.

   DE ENTITEITEN GAAN DOOR `ontXml()` UIT DE ADAPTER en niet door een eigen
   decoder. Dat bestand draagt de gemeten val dat `&amp;` als LAATSTE moet
   worden ontdaan; een tweede decoder hier zou die val opnieuw moeten kennen, en
   dat is precies hoe twee decoders uit elkaar gaan lopen. Gemeten: in
   stcrt-2026-37487 staan zeven `&amp;` en geen andere benoemde entiteit. */
export function naarPlatteTekst(html) {
  const zonderCode = String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  /* `&nbsp;` is geen van de entiteiten die `ontXml` kent en komt in deze bron
     niet voor; hij wordt hier vóór de tags weggehaald zodat een latere
     manifestatie die hem wél draagt geen letterlijke "&nbsp;" in een citaat
     oplevert. */
  const zonderTags = zonderCode.replace(/&nbsp;/gi, ' ').replace(/<[^>]+>/g, ' ');
  return ontXml(zonderTags) || '';
}

function omhulsel(status, waarde, extra = {}) {
  return { status, waarde, opgehaald: new Date().toISOString().slice(0, 10), ...extra };
}

/**
 * Haalt één besluittekst op.
 *
 * @returns {{status, waarde: {tekst, lengte, url}|null, waarom?, opgehaald}}
 */
export async function haalBesluittekst(url) {
  const poort = magOogsten('koop_frbr_tekst');
  if (!poort.mag) {
    return omhulsel(STATUS.GEWEIGERD, null, { bron_url: url, waarom: poort.waarom });
  }
  if (!url || typeof url !== 'string' || !/^https:\/\//.test(url)) {
    return omhulsel(STATUS.FOUT, null, { bron_url: url || null, waarom: 'geen https-adres voor de besluittekst' });
  }

  const r = await haalTekst(url);
  if (!r.ok) {
    return omhulsel(STATUS.FOUT, null, { bron_url: url, waarom: `de bron gaf ${r.status || r.fout}` });
  }
  /* EEN ANTWOORD DAT GEEN HTML IS, IS EEN STORING EN GEEN LEGE TEKST. Dezelfde
     val als in de adapter, omgedraaid: daar is XML het goede antwoord. Een
     proxy of onderhoudspagina die JSON of platte tekst teruggeeft, zou hier
     anders een tekst van nul zinnen opleveren. */
  if (r.ct && !/html|xml/i.test(r.ct)) {
    return omhulsel(STATUS.FOUT, null, {
      bron_url: url,
      waarom: `de bron antwoordde met ${r.ct} in plaats van html`,
    });
  }

  const tekst = naarPlatteTekst(r.body);
  if (tekst.length < MINIMUM_TEKSTLENGTE) {
    return omhulsel(STATUS.FOUT, null, {
      bron_url: url,
      waarom: `de opgehaalde tekst is ${tekst.length} tekens; onder de ondergrens van ${MINIMUM_TEKSTLENGTE}`,
    });
  }

  return omhulsel(STATUS.GEMETEN, { tekst, lengte: tekst.length, url }, {
    bron: 'KOOP FRBR-repository (html-manifestatie)',
    bron_url: url,
    herkomst: HERKOMST.VASTGESTELD_FEIT,
    mag: RECHTEN_KOOP_SRU,
  });
}

/**
 * Haalt de metadata van alle bronhouders op.
 *
 * EEN BRONHOUDER DIE FAALT MAAKT DE HELE OOGST FOUT, en dat is een keuze. Een
 * deeloogst is niet te onderscheiden van een volledige oogst zodra hij ergens
 * als lijst terechtkomt, en "dit is wat er veranderde" zeggen terwijl één
 * bronhouder niet is beantwoord, is een bewering over een bron die niet heeft
 * geantwoord. Liever één keer niets dan één keer een halve waarheid.
 */
export async function haalRecords({
  vanaf = null, tot = null, maximum = 100, bronhouders = BRONHOUDERS,
  titelWoorden = ACM_ENERGIETERMEN,
} = {}) {
  const poort = magOogsten('koop_sru');
  if (!poort.mag) {
    return omhulsel(STATUS.GEWEIGERD, null, { waarom: poort.waarom });
  }

  const records = [];
  const gezien = new Set();
  const dubbel = [];
  const perBronhouder = [];
  for (const b of bronhouders) {
    /* DE ENERGIETERMEN HOREN IN DE VRAAG EN NIET ALLEEN IN FILTER F5.

       GEMETEN VAL, en een ernstige. Hier stond eerst geen `titelWoorden`, en
       `bouwQuery()` zet die term dan niet in de vraag — de vraag haalde dus
       ALLE publicaties van een bronhouder op en liet F5 plaatselijk filteren.
       Gemeten op 30 november 2026: het ministerie publiceerde in september tot
       november 184 stukken, waarvan 1 met een energieterm. Met `maximum: 100`
       viel die ene buiten de eerste pagina, en het bulletin miste de enige
       landelijke regeling die in die periode werkelijk gold — zonder één
       foutmelding. Het product zei PASS en liet de belangrijkste wijziging weg.

       Nu staat de term in de vraag: 184 wordt 1. F5 blijft bestaan als tweede
       lijn voor items die langs een andere weg binnenkomen. */
    const u = await zoekBesluiten({ creator: b.creator, vanaf, tot, maximum, titelWoorden });
    if (u.status === STATUS.FOUT) {
      return omhulsel(STATUS.FOUT, null, {
        waarom: `de bronhouder ${b.creator} is niet beantwoord: ${u.waarom}`,
        bron_url: u.bron_url || null,
      });
    }
    if (u.status === STATUS.ONBEKEND) {
      /* Nul treffers bij ÉÉN bronhouder is geen fout: die heeft deze periode
         niets gepubliceerd. Dat is een uitkomst en gaat als zodanig mee. */
      perBronhouder.push({ creator: b.creator, totaal: 0, teruggegeven: 0, waarom: u.waarom });
      continue;
    }
    /* AFGEKAPT IS NIET HETZELFDE ALS VOLLEDIG, EN WORDT HIER EEN FOUT.

       `zoekBesluiten()` geeft `totaal` (wat de bron heeft) naast
       `teruggegeven` (wat in dit antwoord zat). Zijn die niet gelijk, dan is
       deze oogst een eerste pagina en geen oogst. Een bulletin op een eerste
       pagina zegt "dit veranderde er" over een deel van de werkelijkheid, en
       dat is dezelfde klasse fout als een bronhouder die niet antwoordt. De
       adapter kan bladeren (`startRecord`), dus de reparatie is een hogere
       `maximum` of een bladlus — niet een stille afkapping. */
    if (u.waarde.totaal > u.waarde.teruggegeven) {
      return omhulsel(STATUS.FOUT, null, {
        waarom:
          `de oogst bij ${b.creator} is afgekapt: de bron heeft ${u.waarde.totaal} publicaties en `
          + `dit antwoord droeg er ${u.waarde.teruggegeven}. Verhoog maximum (nu ${maximum}) of blader `
          + 'met startRecord; een eerste pagina is geen oogst.',
        bron_url: u.bron_url || null,
      });
    }
    perBronhouder.push({
      creator: b.creator,
      totaal: u.waarde.totaal,
      teruggegeven: u.waarde.teruggegeven,
      volgende: u.waarde.volgende,
    });
    /* ONTDUBBELEN OP PUBLICATIE-ID, en de dubbelen tellen in plaats van ze
       stil weg te laten.

       WAAROM DIT NODIG IS. Eén vraag per bronhouder betekent dat dezelfde
       publicatie twee keer kan terugkomen zodra twee vragen overlappen — door
       een bronhouder die onder twee namen publiceert, of door een aanroeper die
       een naam dubbel in `bronhouders` zet. Een dubbel record wordt verderop
       een dubbel item in het bulletin, en dat ziet een lezer als twee
       wijzigingen. De publicatie-id is de identiteit van het stuk; twee keer
       hetzelfde id is één publicatie.

       Een record ZONDER id wordt niet ontdubbeld maar wel meegenomen: zonder
       identiteit is niet vast te stellen of het een dubbel is, en weglaten zou
       dan een publicatie laten verdwijnen. Filter F1 en F6 vangen zo'n record
       alsnog. */
    for (const r of u.waarde.records) {
      const id = r?.publicatie_id;
      if (id && gezien.has(id)) { dubbel.push({ id, creator: b.creator }); continue; }
      if (id) gezien.add(id);
      records.push(r);
    }
  }

  if (!records.length) {
    return omhulsel(STATUS.ONBEKEND, null, {
      waarom: `geen van de ${bronhouders.length} bronhouders publiceerde in deze periode een publicatie die aan de vraag voldoet`,
      per_bronhouder: perBronhouder,
      herkomst: HERKOMST.VASTGESTELD_FEIT,
    });
  }

  return omhulsel(STATUS.GEMETEN, { records, per_bronhouder: perBronhouder, dubbel }, {
    bron: 'KOOP SRU (officiële publicaties)',
    herkomst: HERKOMST.VASTGESTELD_FEIT,
    mag: RECHTEN_KOOP_SRU,
  });
}

/**
 * De volledige oogst: metadata, voorselectie, teksten, naselectie.
 *
 * `vanaf`/`tot` zijn verplicht in de PRAKTIJK en niet in de code: zonder
 * periode telt de vraag het hele bestand, en dat is een geldige meting maar
 * geen bulletin. Poort A3 in `acm-besluiten.mjs` valt op een item van vóór de
 * genoemde periode, dus de periode hoort mee te reizen naar de toetsing.
 *
 * @returns {{status, waarde: {items, voorselectie, naselectie, periode}|null, waarom?}}
 */
export async function oogst({ vanaf = null, tot = null, maximum = 100, bronhouders = BRONHOUDERS } = {}) {
  const meta = await haalRecords({ vanaf, tot, maximum, bronhouders });
  if (meta.status === STATUS.FOUT || meta.status === STATUS.GEWEIGERD) return meta;

  if (meta.status === STATUS.ONBEKEND) {
    /* LEGE OOGST, MET REDEN. Dit is de verwachte uitkomst in een stille maand,
       en het is geen fout. Gemeten: 3 landelijke energiepublicaties in twee
       maanden, dus een maand met nul is normaal. */
    return omhulsel(STATUS.ONBEKEND, null, {
      waarom: meta.waarom,
      per_bronhouder: meta.per_bronhouder,
      periode: { vanaf, tot },
      herkomst: HERKOMST.VASTGESTELD_FEIT,
    });
  }

  const voorselectie = filter(meta.waarde.records);

  /* DE TEKSTEN, alleen van wat de voorselectie overleefde. */
  /* GESLEUTELD OP HET OPHAALADRES EN NIET OP DE PUBLICATIE-ID.

     GEMETEN VAL, aan het licht gekomen door een test met records waaruit de
     `dcterms:identifier` was weggehaald: bij sleuteling op publicatie-id
     schrijven twee records zonder id naar dezelfde sleutel `undefined`, en dan
     krijgt het ene besluit de TEKST VAN HET ANDERE. Elk citaat in die vertaling
     wordt dan tegen de verkeerde bron bevestigd, en poort B5 zegt groen. Het
     adres is per record uniek en is bovendien precies wat is opgehaald.

     Filter F7 houdt zo'n record alsnog tegen; deze sleutelkeuze zorgt ervoor
     dat het ook zonder die filter geen verkeerde tekst kan krijgen. Twee
     onafhankelijke redenen om het goed te doen, want één ervan wordt een keer
     weggehaald. */
  const teksten = {};
  const tekstfouten = [];
  const mislukt = {};
  for (const r of voorselectie.door) {
    const adres = r.link_html || r.link_xml;
    const t = await haalBesluittekst(adres);
    if (t.status !== STATUS.GEMETEN) {
      /* EEN ONBEREIKBARE TEKST IS GEEN STILLE WEGLATING. Het record verdwijnt
         uit het bulletin — F6 vangt hem in de naselectie op `tekst_mislukt` —
         maar de reden reist mee, zodat de verantwoording kan zeggen dat er iets
         was dat wij niet hebben kunnen lezen. */
      tekstfouten.push({ id: r.publicatie_id, url: adres, waarom: t.waarom });
      mislukt[adres] = t.waarom;
      continue;
    }
    teksten[adres] = { tekst: t.waarde.tekst, url: adres, opgehaald: t.opgehaald };
  }

  const metTekst = voorselectie.door.map((r) => {
    const adres = r.link_html || r.link_xml;
    return {
      ...r,
      besluittekst: teksten[adres]?.tekst || null,
      tekst_mislukt: mislukt[adres] || null,
    };
  });
  const naselectie = filter(metTekst);

  if (!naselectie.door.length) {
    return omhulsel(STATUS.ONBEKEND, null, {
      waarom:
        `van de ${meta.waarde.records.length} geoogste publicaties bleef er na de filters geen over. `
        + `Dit is een uitkomst en geen storing: ${Object.entries(naselectie.per_code).map(([c, n]) => `${c} wees ${n} af`).join(', ') || 'alle records vielen in de voorselectie af'}.`,
      periode: { vanaf, tot },
      voorselectie, naselectie, tekstfouten,
      per_bronhouder: meta.waarde.per_bronhouder,
      herkomst: HERKOMST.VASTGESTELD_FEIT,
    });
  }

  return omhulsel(STATUS.GEMETEN, {
    items: naselectie.door.map((r) => ({
      ...r,
      _bron_ophaal: teksten[r.link_html || r.link_xml] || null,
    })),
    periode: { vanaf, tot },
    voorselectie, naselectie, tekstfouten,
    per_bronhouder: meta.waarde.per_bronhouder,
    dubbel: meta.waarde.dubbel,
  }, {
    bron: 'KOOP SRU + FRBR-repository (officiële publicaties)',
    herkomst: HERKOMST.VASTGESTELD_FEIT,
    mag: RECHTEN_KOOP_SRU,
  });
}
