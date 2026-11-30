/* ============================================================================
   CAPACITEITSKAART — DE ADAPTER DIE WERKELIJK OPHAALT
   ----------------------------------------------------------------------------
   Eén kanaal: de brondata-export die de bron zelf aanbiedt op
   `https://capaciteitskaart.netbeheernederland.nl/api/download/<naam>`.
   Geen ander kanaal — zie `bron.mjs`, NIET_GEBRUIKTE_KANALEN, met de reden per
   stuk.

   Dezelfde vorm als de vier bestaande adapters onder `adapters/`: één
   `omhulsel` met status, waarde, herkomst, bron, bron_url, opgehaald en `mag`,
   een eigen timeout met retry, en één injectiepunt voor tests.

   ──────────────────────── VIJF GEMETEN VALLEN, 30 NOV 2026 ─────────────────
   1 · DE REDIRECT. `/api/download/<naam>` geeft HTTP 302 naar een
       voorgetekende S3-URL met `X-Amz-Expires=10800`. Die URL mag nooit worden
       bewaard; hij verloopt. Daarom staat hier altijd het `/api/download/`-pad
       en volgt `fetch` de redirect zelf.

   2 · HTTP 400 ACHTER EEN 302. `voedingsgebieden.csv` en `tennetgebieden.csv`
       geven na de redirect HTTP 400 met `application/xml` en
       `<Code>ExpiredToken</Code>` — de redirect komt uit de Cloudflare-cache
       (`cf-cache-status: HIT`) en draagt een STS-token dat al verlopen is,
       ONAFHANKELIJK van X-Amz-Expires. Drie pogingen, drie keer 400. Een
       adapter die hier "geen gegevens" van maakt, zet een lege staat in een
       klantdocument. Daarom `foutcodeUitS3()` en status FOUT.

   3 · HET ANTWOORD IS GEEN JSON. Deze bron levert CSV met content-type
       `binary/octet-stream`. De JSON-controle uit `bronnen.mjs` zou hier dus
       elke geldige respons afkeuren. De controle hier is de omgekeerde: een
       respons die naar HTML of XML riekt, is GEEN CSV en wordt geweigerd.

   4 · AANHALINGSTEKENS MET PUNTKOMMA'S ERIN. GEMETEN: 330 rijen in
       `congestie_pc6.csv` dragen een veld als
       `"Berkel en Rodenrijs; Kleihoogt; Centrum Noord"`. Een kale
       `split(';')` geeft daar twaalf velden in plaats van tien en schuift
       gemeentecode, gemeentenaam en provincie één of meer plaatsen op —
       stil, met HTTP 200 en zonder enige foutmelding. `splitsRegel()` kent
       daarom aanhalingstekens.

   5 · DE KOMMA IS HET DECIMAALTEKEN. '78,49' is 78,49 en niet 78. Dat wordt
       hier niet omgerekend: de adapter levert de CELTEKST en `model.mjs`
       maakt er met `getalUitCel()` één getal van, op één plek.

   ──────────────────────────── DE BRONVERSIE ────────────────────────────────
   Deze bron draagt geen versienummer en geen Last-Modified die wij kunnen
   vertrouwen. Daarom hashen wij de BYTES: `bronversie` is de SHA-256 van het
   volledige antwoord. Dat is de enige manier om te zien DAT een bestand is
   veranderd, en het is de sleutel waarop een momentopname vergelijkbaar wordt.
   ========================================================================== */
import { createHash } from 'node:crypto';
import { STATUS, HERKOMST } from '../bronnen.mjs';
import { KANALEN, RECHTEN_CAPACITEITSKAART, DISCLAIMER_BRON } from './bron.mjs';

const BASIS = 'https://capaciteitskaart.netbeheernederland.nl';
const UA = 'vibe-report-engine/0.1 (capaciteitskaart; read-only)';
const TIMEOUT_MS = Number(process.env.RAPPORT_CAPACITEIT_TIMEOUT_MS || 120000);

/** De bestanden die deze adapter kent, met hun pad. */
export const BESTANDEN = Object.freeze({
  congestie_pc6: 'congestie_pc6.csv',
  voedingsgebieden: 'voedingsgebieden.csv',
  voedingsgebieden_year_granularity: 'voedingsgebieden_year_granularity.csv',
  tennetgebieden: 'tennetgebieden.csv',
  tennetcongestie: 'tennetcongestie.csv',
  projecten: 'projecten.csv',
  brondata_documentatie: 'brondata_documentatie.txt',
});

/* ------------------------------------------------------------ HET INJECTIEPUNT
   Eigen punt, want deze adapter leest een STROOM en geen JSON-document. De
   vervanger krijgt de URL en geeft `{ok, status, ct, tekst}` terug; dat is
   genoeg om elke gemeten val na te spelen zonder netwerk. */
let haalVervanger = null;

/** Alleen voor tests. Geef null mee om het echte netwerk terug te zetten. */
export function _zetHaalVoorTests(fn) {
  haalVervanger = fn;
}

async function haal(url, opties) {
  if (haalVervanger) return haalVervanger(url, opties);
  return haalEcht(url, opties);
}

/** Leest de hele respons als tekst, met de hash van de bytes erbij. */
async function haalEcht(url, { pogingen = 2 } = {}) {
  let laatste = null;
  for (let i = 1; i <= pogingen; i += 1) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), TIMEOUT_MS);
    try {
      const r = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'text/csv,text/plain,*/*' },
        signal: ac.signal,
        redirect: 'follow',
      });
      const ct = r.headers.get('content-type') || '';
      const buf = Buffer.from(await r.arrayBuffer());
      const tekst = buf.toString('utf8');
      /* Een 5xx verdient de tweede poging. Een 400 niet: die is hier
         gemeten als een STRUCTURELE fout van het kanaal (ExpiredToken) en
         drie pogingen gaven drie keer hetzelfde. */
      if (!r.ok && r.status >= 500 && i < pogingen) {
        laatste = `HTTP ${r.status}`;
        continue;
      }
      return {
        ok: r.ok,
        status: r.status,
        ct,
        tekst,
        bytes: buf.length,
        bronversie: createHash('sha256').update(buf).digest('hex'),
        eind_url: r.url || url,
      };
    } catch (e) {
      laatste = e.name === 'AbortError' ? 'timeout' : String(e.message);
    } finally {
      clearTimeout(t);
    }
  }
  return { ok: false, status: 0, fout: laatste };
}

function omhulsel(status, waarde, extra = {}) {
  return { status, waarde, opgehaald: new Date().toISOString().slice(0, 10), ...extra };
}

/** De foutcode uit een S3-foutdocument. Geeft null als het er geen is. */
export function foutcodeUitS3(tekst) {
  const t = String(tekst || '');
  if (!/<Error>/.test(t)) return null;
  const code = t.match(/<Code>([^<]*)<\/Code>/);
  const bericht = t.match(/<Message>([^<]*)<\/Message>/);
  return {
    code: code ? code[1] : 'onbekend',
    bericht: bericht ? bericht[1] : null,
  };
}

/**
 * Splitst één CSV-regel op de puntkomma, met aanhalingstekens.
 *
 * GEMETEN REDEN: 330 rijen dragen `"... ; ... ; ..."` als één veld. Zie de
 * kopregel van dit bestand, val 4.
 */
export function splitsRegel(regel, scheider = ';') {
  const uit = [];
  let huidig = '';
  let inAanhaling = false;
  const s = String(regel ?? '');
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (inAanhaling) {
      if (c === '"') {
        /* Twee aanhalingstekens achter elkaar zijn één letterlijk teken —
           RFC 4180. Zonder deze tak eindigt een veld met een citaat erin
           halverwege. */
        if (s[i + 1] === '"') { huidig += '"'; i += 1; } else { inAanhaling = false; }
      } else {
        huidig += c;
      }
    } else if (c === '"' && huidig === '') {
      inAanhaling = true;
    } else if (c === scheider) {
      uit.push(huidig);
      huidig = '';
    } else {
      huidig += c;
    }
  }
  uit.push(huidig);
  return uit;
}

/**
 * Parseert CSV-tekst naar rijen, met een filter dat per rij beslist.
 *
 * Het filter bestaat zodat `congestie_pc6.csv` (47 MB, 462.935 rijen) niet in
 * zijn geheel in een rapportageproces hoeft te blijven staan. Het krijgt het
 * rij-object en geeft true als de rij bewaard moet worden.
 *
 * @returns {{kolommen: string[], rijen: object[], gelezen: number, bewaard: number,
 *            misvormd: {regelnummer: number, velden: number}[]}}
 */
export function parseerCsv(tekst, { scheider = ';', filter = null, maxBewaard = null } = {}) {
  const regels = String(tekst || '').split(/\r?\n/);
  const kop = regels.shift();
  /* EEN LEGE EERSTE REGEL IS GEEN KOPREGEL. `splitsRegel('')` geeft `['']` en
     dat is een lijst van één kolom met een lege naam — waarmee een LEEG
     antwoord zou doorgaan voor een bestand met één kolom, en de aanroeper pas
     bij de rijentelling in de gaten krijgt dat er niets is. */
  const kolommen = (kop === undefined || String(kop).trim() === '')
    ? []
    : splitsRegel(kop, scheider).map((k) => k.trim());
  const rijen = [];
  const misvormd = [];
  let gelezen = 0;
  for (let i = 0; i < regels.length; i += 1) {
    const r = regels[i];
    if (r === '' ) continue;
    const velden = splitsRegel(r, scheider);
    gelezen += 1;
    if (velden.length !== kolommen.length) {
      /* EEN MISVORMDE RIJ WORDT GEMELD EN NIET STIL OVERGESLAGEN. Een rij met
         te veel velden is precies het gevolg van val 4, en als die rij
         verdwijnt zonder melding, lijkt het bestand een handvol postcodes
         minder te hebben in plaats van een parserfout te hebben. */
      misvormd.push({ regelnummer: i + 2, velden: velden.length });
      continue;
    }
    const rij = {};
    for (let k = 0; k < kolommen.length; k += 1) rij[kolommen[k]] = velden[k];
    if (filter && !filter(rij)) continue;
    /* `maxBewaard` BEGRENST WAT WIJ BEWAREN EN NIET WAT WIJ TELLEN.
       GEMETEN DEFECT: met een `break` hier stopte de lus bij de eerste rij, en
       dan gaf `gelezen` 1 — waarop de omvangstoets in `haalBestand()` een
       volkomen gezond antwoord van 937 rijen als "afgebroken" afkeurde. De
       meting van de kanalen zelf liep daarop vast. Doorlopen en alleen niet
       meer pushen kost één regexloze lus over de regels en houdt `gelezen`
       eerlijk. */
    if (maxBewaard === null || rijen.length < maxBewaard) rijen.push(rij);
  }
  return { kolommen, rijen, gelezen, bewaard: rijen.length, misvormd };
}

/**
 * Haalt één exportbestand op.
 *
 * @param {string} sleutel     sleutel uit BESTANDEN
 * @param {object} [opties]
 * @param {function} [opties.filter]     per rij: bewaren ja/nee
 * @param {number}   [opties.maxBewaard] harde bovengrens op het aantal bewaarde rijen
 * @returns {Promise<object>} het omhulsel
 */
export async function haalBestand(sleutel, { filter = null, maxBewaard = null } = {}) {
  const naam = BESTANDEN[sleutel];
  const basis = {
    bron: 'Capaciteitskaart elektriciteitsnet, Netbeheer Nederland (brondata-export)',
    herkomst: HERKOMST.VASTGESTELD_FEIT,
    mag: RECHTEN_CAPACITEITSKAART,
    disclaimer_bron: DISCLAIMER_BRON,
  };
  if (!naam) {
    return omhulsel(STATUS.ONBEKEND, null, {
      ...basis,
      waarom: `'${sleutel}' is geen bestand dat deze adapter kent; bekend zijn: ${Object.keys(BESTANDEN).join(', ')}`,
    });
  }
  /* DE OPLOSSING VOOR DE EXPIREDTOKEN-VAL, GEMETEN IN DEZE SESSIE.
     `tennetgebieden.csv` gaf vijf keer over vijftig minuten HTTP 400
     ExpiredToken; de redirect kwam steeds uit de Cloudflare-cache
     (`cf-cache-status: HIT`) met een STS-token dat al verlopen was. Een UNIEKE
     queryparameter maakt de cachesleutel anders: gemeten
     `cf-cache-status: MISS`, de backend tekent een VERSE URL, en hetzelfde
     bestand kwam binnen met HTTP 200 en 6.077 B.

     DIT IS GEEN OMZEILING VAN EEN TOEGANGSBEPERKING. Het is hetzelfde
     endpoint, hetzelfde publieke pad (`/public/` in de bucket), dezelfde
     rechten; alleen niet uit een verouderde tussencache. `Cache-Control:
     no-cache` als verzoekheader werkte NIET — gemeten, de cache gaf nog steeds
     HIT. De parameter heet `_` omdat die naam niets betekent voor de backend;
     een parameter die de backend wél kent, zou gedrag kunnen veranderen. */
  const url = `${BASIS}/api/download/${naam}?_=${Date.now()}`;
  const r = await haal(url, {});


  if (!r || typeof r !== 'object') {
    return omhulsel(STATUS.FOUT, null, { ...basis, bron_url: url, waarom: 'de vervanger gaf geen antwoord in de verwachte vorm' });
  }

  /* 1 · het S3-foutdocument, ook als de HTTP-code 200 zou zijn. Eerst, want
     het is de gemeten val en een XML-body is nooit een geldig antwoord. */
  const s3 = foutcodeUitS3(r.tekst);
  if (s3) {
    return omhulsel(STATUS.FOUT, null, {
      ...basis, bron_url: url,
      waarom:
        `het downloadkanaal gaf een S3-fout '${s3.code}'${s3.bericht ? `: ${s3.bericht}` : ''}. `
        + 'De voorgetekende URL achter de redirect was niet (meer) geldig. Dit is GEEN uitspraak '
        + 'over de inhoud: er is niets gemeten, en er is dus ook geen gebied zonder congestie.',
      foutcode: s3.code,
      herhaalbaar: s3.code === 'ExpiredToken',
    });
  }

  if (!r.ok) {
    return omhulsel(STATUS.FOUT, null, {
      ...basis, bron_url: url,
      waarom: `de bron gaf ${r.status || r.fout}`,
    });
  }

  /* 2 · is dit wel CSV? Een onderhoudspagina of een foutdocument komt met
     HTTP 200 en HTML, en dat zou hier als een leeg bestand eindigen. */
  if (/html/i.test(r.ct) || /^\s*</.test(String(r.tekst || ''))) {
    return omhulsel(STATUS.FOUT, null, {
      ...basis, bron_url: url,
      waarom: `de bron antwoordde met ${r.ct || 'een onbekend type'} en een document dat niet met een kopregel begint`,
    });
  }

  const verwacht = KANALEN[sleutel] || null;

  if (sleutel === 'brondata_documentatie') {
    return omhulsel(STATUS.GEMETEN, {
      tekst: r.tekst,
      versie: (String(r.tekst).match(/versie\s+([0-9.]+)/i) || [])[1] || null,
      datum: (String(r.tekst).match(/(\d{4}-\d{2}-\d{2})/) || [])[1] || null,
    }, {
      ...basis, bron_url: url, bronversie: r.bronversie, omvang_bytes: r.bytes,
    });
  }

  const p = parseerCsv(r.tekst, { filter, maxBewaard });
  if (!p.kolommen.length) {
    return omhulsel(STATUS.FOUT, null, {
      ...basis, bron_url: url, waarom: 'het antwoord draagt geen kopregel',
    });
  }

  /* 3 · EEN ONVOLLEDIG ANTWOORD IS GEEN LEEG BESTAND. Wij weten uit de meting
     hoeveel rijen een bestand draagt; wijkt dat sterk af, dan is de kans groot
     dat de verbinding halverwege is afgebroken. Dan liever FOUT dan een
     rapport over 3 % van Nederland. */
  if (verwacht?.rijen && p.gelezen < verwacht.rijen * 0.5) {
    return omhulsel(STATUS.FOUT, null, {
      ...basis, bron_url: url, bronversie: r.bronversie, omvang_bytes: r.bytes,
      waarom:
        `het antwoord draagt ${p.gelezen} rijen en bij de meting op ${verwacht.gemeten} waren het `
        + `${verwacht.rijen}. Minder dan de helft is geen krimpende dataset maar een afgebroken `
        + 'antwoord; er wordt niets gerapporteerd.',
      rijen_gelezen: p.gelezen,
      rijen_verwacht: verwacht.rijen,
    });
  }

  return omhulsel(STATUS.GEMETEN, {
    kolommen: p.kolommen,
    rijen: p.rijen,
    gelezen: p.gelezen,
    bewaard: p.bewaard,
    misvormd: p.misvormd,
  }, {
    ...basis,
    bron_url: url,
    bronversie: r.bronversie,
    omvang_bytes: r.bytes,
    /* WAT ER IS VERANDERD SINDS DE METING. Niet als waarschuwing maar als
       getal, zodat een poort erop kan staan. */
    afwijking_van_meting: verwacht?.rijen
      ? { rijen_nu: p.gelezen, rijen_bij_meting: verwacht.rijen, gemeten_op: verwacht.gemeten }
      : null,
    nieuwe_kolommen: verwacht?.kolommen
      ? p.kolommen.filter((k) => !verwacht.kolommen.includes(k))
      : null,
  });
}

/**
 * Bereikbaarheidsmeting van alle zeven bestanden, zonder de inhoud te bewaren.
 *
 * Hiermee is `bron.mjs::KANALEN` opnieuw te meten in plaats van te vertrouwen.
 * Bedoeld voor een handmatige meetronde en voor het bewijsblad — niet voor een
 * rapportage-run, want het haalt 47 MB op.
 */
export async function meetKanalen({ sleutels = Object.keys(BESTANDEN) } = {}) {
  const uit = [];
  for (const s of sleutels) {
    /* Serieel en niet parallel. Zeven gelijktijdige verzoeken waarvan één
       47 MB is, is geen rustig gebruik van een bron die ons niets verschuldigd
       is. */
    // eslint-disable-next-line no-await-in-loop
    const r = await haalBestand(s, { maxBewaard: 1 });
    uit.push({
      sleutel: s,
      pad: `/api/download/${BESTANDEN[s]}`,
      status: r.status,
      waarom: r.waarom || null,
      foutcode: r.foutcode || null,
      omvang_bytes: r.omvang_bytes ?? null,
      bronversie: r.bronversie || null,
      rijen: r.waarde?.gelezen ?? null,
      kolommen: r.waarde?.kolommen ?? null,
    });
  }
  return uit;
}
