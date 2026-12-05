/* ============================================================================
   VEILIGE DOCUMENTUPLOADS — §46, de keuringslaag
   ----------------------------------------------------------------------------
   §46 somt elf technische voorzieningen op. Tien ervan bestonden; deze was de
   laatste die ontbrak, en zij ontbrak als FUNCTIONALITEIT en niet als
   classificatie. Gemeten op 5 december 2026 over de hele boom:

     · geen multipart-ontleder, geen `multer`, geen `req.files`;
     · `dossier.uploads` wordt in `api/rapport/niveaus.js::nieuwDossier()` op
       `[]` gezet en daarna door NIETS gevuld — nul schrijvers in api/ en
       scripts/;
     · `scripts/rapport/niveaus.mjs` keurt een upload wel, maar uitsluitend op
       wat de AANROEPER erover meldt. Dat bestand zegt dat zelf, letterlijk:
       *"Deze module leest geen bestand; zij beoordeelt wat de aanroeper erover
       meldt. Het inlezen van een door een gebruiker aangeleverd bestand is een
       aanvalsoppervlak en hoort op één plek te staan — in de route, met een
       omvanggrens en een tijdslimiet."*

   Die ene plek bestond niet. Dit bestand is haar keuringshelft; de opslaghelft
   staat in `api/rapport/opslag.js` en de route in `api/rapport/index.js`.

   ZEVEN GRENZEN, EN ELK VAN HEN BESTAAT OMDAT ZIJ APART KAN FALEN:

   1 · DE SOORT STAAT OP EEN WITTE LIJST, en die lijst is PROTOTYPELOOS.
       `TABEL[soort]` op een gewoon objectliteral geeft voor `constructor` een
       functie terug — in deze boom drie keer de oorzaak geweest, vanaf een
       publieke route. Daarom `witteLijst()` uit scripts/witte-lijst.mjs.

   2 · DE BYTES MOETEN BIJ DE SOORT PASSEN. Een opgegeven inhoudssoort is een
       BEWERING van de aanvrager. `application/pdf` zonder `%PDF-`-kop is geen
       PDF, en wie dat niet toetst, bewaart onder een PDF-naam wat de client
       verzint. Per soort staat er daarom een bytecontrole, en voor de
       tekstsoorten is dat een NUL-bytecontrole plus een echte UTF-8-toets.

   3 · DE NAAM VAN DE CLIENT WORDT NOOIT EEN PAD. De opgeslagen naam komt van
       de SERVER (`upload-<nummer>.<ext>`). De naam van de aanvrager blijft
       uitsluitend als metagegeven bestaan, geschoond en afgekapt. Een
       sanering die een naam REPAREERT is zwakker dan een naam die niet wordt
       gebruikt; hier gebeurt het tweede en de sanering is alleen voor de
       leesbaarheid van het dossier.

   4 · ER IS EEN BYTEPLAFOND MET EEN EIGEN ANTWOORD, en het komt uit
       `grensUitOmgeving()` en niet uit `Number(process.env.X || n)`. Gemeten
       in deze boom: die tweede vorm maakte van `=abc` een `NaN` en van
       `=1e99` een grens die er niet was.

   5 · ER IS EEN AANTALPLAFOND PER RAPPORTAGE. Een byteplafond zonder
       aantalplafond is geen plafond: duizend bestanden van net onder de grens
       is hetzelfde probleem.

   6 · EEN LEEG BESTAND IS GEEN BESTAND. Nul bytes doorlaten zet een rij in
       het dossier waar niets achter zit, en dat leest later als een
       aangeleverd document.

   7 · DE UITKOMST IS DRIETALLIG WAAR ZIJ DAT MOET ZIJN. `regels: null`
       betekent NIET GEMETEN (de soort kent geen regels), `regels: 0` betekent
       geteld en nul. Dat onderscheid is in deze boom vier keer de oorzaak
       geweest van een afwezige waarde die als waarde las.

   WAT HIER MET OPZET NIET GEBEURT: er wordt niets uitgevoerd, niets
   uitgepakt, niets omgezet en niets geïnterpreteerd. Een upload is bytes met
   een maat en een soort, en verder niets — tot een mens ernaar kijkt.
   ========================================================================== */
import { witteLijst } from '../../scripts/witte-lijst.mjs';
import { grensUitOmgeving } from './omgeving.js';

/* ----------------------------------------------------------------------------
   DE GRENZEN
---------------------------------------------------------------------------- */

/** Het byteplafond per document. Plafond 25 MB; daarboven is geen grens meer. */
export const MAX_UPLOAD_BYTES = grensUitOmgeving(
  'RAPPORT_UPLOAD_MAX_BYTES', 5 * 1024 * 1024, { max: 25 * 1024 * 1024 },
);

/** Hoeveel documenten één rapportage mag dragen. Plafond 50. */
export const MAX_UPLOADS_PER_RAPPORT = grensUitOmgeving(
  'RAPPORT_UPLOAD_MAX_AANTAL', 10, { max: 50 },
);

/** Hoeveel tekens van de naam van de aanvrager wij bewaren. */
export const MAX_NAAMLENGTE = 120;

/* ----------------------------------------------------------------------------
   DE TOEGESTANE SOORTEN
   ----------------------------------------------------------------------------
   §8 niveau 2 en 3 vragen om een energienota, een kwartierdatabestand en een
   installatieschema. Dat zijn in de praktijk drie vormen: een PDF, een
   CSV/tekstbestand en een afbeelding van een schema. Meer soorten is meer
   aanvalsoppervlak zonder dat de reis er iets aan heeft.

   GEEN ZIP, GEEN XLSX, GEEN SVG, en elk met zijn eigen grond:
     · een ZIP vraagt uitpakken, en uitpakken is een bom;
     · een XLSX is een ZIP met formules en externe verwijzingen erin;
     · een SVG is uitvoerbare opmaak in een afbeeldingsjas.
---------------------------------------------------------------------------- */
export const SOORTEN = witteLijst({
  'application/pdf': {
    extensie: 'pdf',
    /* %PDF- */
    kop: [0x25, 0x50, 0x44, 0x46, 0x2d],
    tekst: false,
    waarvoor: 'een energienota, een offerte of een installatieschema als PDF',
  },
  'text/csv': {
    extensie: 'csv',
    kop: null,
    tekst: true,
    regels: true,
    waarvoor: 'kwartier- of uurdata uit de meter',
  },
  'text/plain': {
    extensie: 'txt',
    kop: null,
    tekst: true,
    regels: true,
    waarvoor: 'een uitdraai die geen CSV-kop draagt',
  },
  'image/png': {
    extensie: 'png',
    /* \x89PNG\r\n\x1a\n */
    kop: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    tekst: false,
    waarvoor: 'een foto of schermafdruk van een schema of een meterkast',
  },
  'image/jpeg': {
    extensie: 'jpg',
    /* JPEG SOI */
    kop: [0xff, 0xd8, 0xff],
    tekst: false,
    waarvoor: 'een foto van een schema of een meterkast',
  },
});

/** De namen van de toegestane soorten, als lijst voor een foutmelding. */
export const SOORTNAMEN = Object.freeze(Object.keys(SOORTEN));

/**
 * De regel bij een inhoudssoort, of `null`.
 *
 * DE KOPREGEL WORDT GESCHOOND. Een `Content-Type` draagt vaak een parameter
 * (`text/csv; charset=utf-8`), en die hoort niet bij de sleutel. Hoofdletters
 * zijn in een mediatype niet betekenisvol.
 */
export function soortregel(soort) {
  if (typeof soort !== 'string') return null;
  const schoon = soort.split(';')[0].trim().toLowerCase();
  if (!schoon) return null;
  /* PROTOTYPELOOS, dus `constructor` en `__proto__` geven hier `undefined` en
     geen functie. Zie de kop. */
  return SOORTEN[schoon] ?? null;
}

/* ----------------------------------------------------------------------------
   DE NAAM VAN DE AANVRAGER
---------------------------------------------------------------------------- */

/**
 * De naam zoals wij hem in het dossier bewaren — een METAGEGEVEN en nooit een
 * pad.
 *
 * Geeft `null` als er niets bruikbaars overblijft. `null` en niet `''`: een
 * lege tekenreeks leest als "een naam die leeg is", en dat is iets anders dan
 * "er was geen naam".
 */
export function schoneNaam(ruw) {
  if (typeof ruw !== 'string') return null;
  const zonderPad = ruw.split(/[/\\]/).pop() ?? '';
  const schoon = zonderPad
    /* STUURTEKENS ERUIT, met codepunten genoteerd en niet als letterlijk
       teken: een stuurteken in een reguliere expressie is in een diff
       onzichtbaar, en die val staat in deze boom op naam. */
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\.{2,}/g, '.')
    .replace(/[^A-Za-z0-9_ .()+-]/g, '_')
    .trim()
    .slice(0, MAX_NAAMLENGTE);
  if (!schoon || schoon === '.' || /^_+$/.test(schoon)) return null;
  return schoon;
}

/* ----------------------------------------------------------------------------
   DE KEURING
---------------------------------------------------------------------------- */

/** Beginnen deze bytes met deze kop? */
function heeftKop(buf, kop) {
  if (!Array.isArray(kop)) return true;
  if (buf.length < kop.length) return false;
  return kop.every((b, i) => buf[i] === b);
}

/**
 * Is dit geldige UTF-8 zonder NUL-bytes?
 *
 * WAAROM NIET `buf.toString('utf8')` EN KLAAR. Die functie faalt niet: zij
 * vervangt onleesbare bytes stil door U+FFFD. Een bestand dat als tekst wordt
 * aangeboden en binair materiaal draagt, zou daar dus doorheen komen. De
 * heen-en-terugvergelijking is de enige toets die dat ziet.
 */
function isTekst(buf) {
  if (buf.includes(0)) return false;
  return Buffer.compare(Buffer.from(buf.toString('utf8'), 'utf8'), buf) === 0;
}

/**
 * Keurt een aangeboden document.
 *
 * @param {{inhoud: Buffer, soort: string, naam?: string, alAanwezig?: number}} aanbod
 * @returns {{ok: true, soort, extensie, bytes, naam, regels}
 *          |{ok: false, status: number, fout: string, waarom: string}}
 */
export function keurUpload({ inhoud, soort, naam = null, alAanwezig = 0 } = {}) {
  if (!Buffer.isBuffer(inhoud)) {
    return {
      ok: false, status: 400, fout: 'geen_inhoud',
      waarom: 'er is geen document meegestuurd',
    };
  }
  /* GRENS 6 · een leeg bestand is geen bestand. */
  if (inhoud.length === 0) {
    return {
      ok: false, status: 422, fout: 'leeg_document',
      waarom: 'het meegestuurde document is nul bytes groot',
    };
  }
  /* GRENS 4 · het byteplafond. Eigen antwoord: 413 en niet 422, want het
     verzoek is goed gevormd en alleen te groot. */
  if (inhoud.length > MAX_UPLOAD_BYTES) {
    return {
      ok: false, status: 413, fout: 'document_te_groot',
      waarom: `het document is ${inhoud.length} bytes; de grens is ${MAX_UPLOAD_BYTES}`,
      max_bytes: MAX_UPLOAD_BYTES,
    };
  }
  /* GRENS 5 · het aantalplafond per rapportage. */
  if (Number(alAanwezig) >= MAX_UPLOADS_PER_RAPPORT) {
    return {
      ok: false, status: 409, fout: 'te_veel_documenten',
      waarom: `er staan al ${alAanwezig} documenten bij deze rapportage; de grens is `
        + `${MAX_UPLOADS_PER_RAPPORT}`,
      max_aantal: MAX_UPLOADS_PER_RAPPORT,
    };
  }
  /* GRENS 1 · de witte lijst. */
  const regel = soortregel(soort);
  if (!regel) {
    return {
      ok: false, status: 415, fout: 'soort_niet_toegestaan',
      waarom: `'${String(soort).slice(0, 60)}' is geen toegestane inhoudssoort`,
      toegestaan: SOORTNAMEN,
    };
  }
  /* GRENS 2 · de bytes moeten bij de bewering passen. */
  if (regel.tekst) {
    if (!isTekst(inhoud)) {
      return {
        ok: false, status: 422, fout: 'inhoud_past_niet_bij_soort',
        waarom: 'het document is als tekst aangeboden maar draagt bytes die geen tekst zijn',
      };
    }
  } else if (!heeftKop(inhoud, regel.kop)) {
    return {
      ok: false, status: 422, fout: 'inhoud_past_niet_bij_soort',
      waarom: `het document is als ${soortregel(soort) && String(soort).split(';')[0].trim().toLowerCase()} `
        + 'aangeboden maar begint niet met de kenmerkende bytes van die soort',
    };
  }

  /* GRENS 7 · drietallig. `regels` is `null` waar de soort geen regels kent. */
  const regels = regel.regels
    ? inhoud.toString('utf8').split('\n').filter((r) => r.trim() !== '').length
    : null;

  return {
    ok: true,
    soort: String(soort).split(';')[0].trim().toLowerCase(),
    extensie: regel.extensie,
    bytes: inhoud.length,
    /* GRENS 3 · de naam van de client is een metagegeven. */
    naam: schoneNaam(naam),
    regels,
  };
}

export default keurUpload;
