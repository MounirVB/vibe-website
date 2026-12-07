/* ============================================================================
   DE MANIFESTCONTROLE — TWEE RICHTINGEN, EN DE TWEEDE IS DE VEILIGHEIDSKANT
   ----------------------------------------------------------------------------
   §20 vraagt een opleverpakket met een SHA-256-manifest dat "in beide
   richtingen" is nagerekend. `scripts/pakket.mjs` deed er tot 5 december 2026
   maar één: hij liep over zijn eigen manifestregels en keek of elk beloofd
   bestand in de ZIP zat met de juiste hash.

   DAT IS EEN INVENTARIS ZONDER SLUITPOST. Een lus over `regels` kan per
   definitie niets zien wat BUITEN die lijst in de ZIP is beland — en juist die
   vorm is de gevaarlijke. Een bestand dat het manifest niet noemt, is ook een
   bestand dat de geheimen-, adres- en persoonsgegevenscontrole van `pakket.mjs`
   niet heeft gezien. De toelichting bij die controle noemt het geval waarin de
   ZIP-generatie een pakket met een sleutel erin goedkeurde; precies zo'n sleutel
   zou langs een eenrichtingscontrole glippen.

   WAAROM DIT EEN EIGEN MODULE IS, en niet een paar regels in `pakket.mjs`:
   dat script heeft geen main guard. Importeren voert het uit, inclusief het
   maken van een ZIP op het bureaublad. Een controle die daar woont, is niet te
   toetsen — en een controle die niet te toetsen is, is in deze repository
   precies de vorm die stilletjes niets meet. Daarom neemt deze functie geen
   bestandssysteem aan: zij krijgt de manifestregels, de padenlijst uit de ZIP en
   een `hashVan`-functie, en is daarmee met pure data te meten.
   ========================================================================== */

/** De soorten afwijking. Een eigen soort per richting, zodat uit de uitslag
 *  blijkt WELKE kant sluit en welke niet. */
export const AFWIJKING = Object.freeze({
  /* richting 1 — het manifest belooft iets dat er niet is */
  ONTBREEKT_IN_ZIP: 'ONTBREEKT_IN_ZIP',
  HASH_WIJKT_AF: 'HASH_WIJKT_AF',
  /* §35 vraagt het manifest MET bestandsgroottes, en dan hoort die kolom ook
     te kloppen. Cryptografisch voegt zij niets toe — de hash dekt de inhoud al
     — maar zij is wél wat een lezer gebruikt, en een onjuist getal in een
     opleverpakket is een onware uitspraak ongeacht of de hash klopt. */
  BYTES_WIJKEN_AF: 'BYTES_WIJKEN_AF',
  /* richting 2 — de ZIP draagt iets dat het manifest niet noemt */
  NIET_IN_HET_MANIFEST: 'NIET_IN_HET_MANIFEST',
  TELLING_SLUIT_NIET: 'TELLING_SLUIT_NIET',
});

/**
 * Rekent een manifest in BEIDE richtingen na tegen de werkelijke inhoud van een
 * uitgepakte ZIP.
 *
 * @param {object} o
 * @param {Array<{pad: string, sha256: string}>} o.regels  de manifestregels
 * @param {string[]} o.inZip      alle paden die werkelijk in de ZIP zitten,
 *                                relatief, inclusief het manifest zelf
 * @param {(pad: string) => (string|null)} o.hashVan  de hash van een pad in de
 *                                uitgepakte ZIP, of null als het pad er niet is
 * @param {string} [o.manifestnaam]  het manifest staat niet in zichzelf
 * @returns {{afwijkingen: Array, richting1: number, richting2: number, sluit: boolean}}
 */
export function controleerManifest({
  regels, inZip, hashVan, bytesVan = null, manifestnaam = 'MANIFEST.txt',
}) {
  if (!Array.isArray(regels)) throw new TypeError('regels is geen lijst');
  if (!Array.isArray(inZip)) throw new TypeError('inZip is geen lijst');
  if (typeof hashVan !== 'function') throw new TypeError('hashVan is geen functie');
  if (bytesVan !== null && typeof bytesVan !== 'function') {
    throw new TypeError('bytesVan is geen functie');
  }

  const afwijkingen = [];

  /* ---------------------------------------------- RICHTING 1 · MANIFEST → ZIP
     Is alles wat belooft is er werkelijk, met de beloofde hash? Dit vangt een
     bestand dat tijdens het inpakken wegviel of onderweg veranderde. */
  for (const r of regels) {
    const werkelijk = hashVan(r.pad);
    if (werkelijk === null || werkelijk === undefined) {
      afwijkingen.push({
        soort: AFWIJKING.ONTBREEKT_IN_ZIP,
        pad: r.pad,
        melding: `ONTBREEKT in de ZIP: ${r.pad}`,
      });
      continue;
    }
    if (werkelijk !== r.sha256) {
      afwijkingen.push({
        soort: AFWIJKING.HASH_WIJKT_AF,
        pad: r.pad,
        melding: `HASH WIJKT AF: ${r.pad}`,
      });
    }
    /* DE BYTEKOLOM, EN ALLEEN ALS ZIJ TE METEN IS. `bytesVan` is optioneel en
       `null` betekent NIET GEMETEN — geen stille terugval op "dus goed". Een
       manifestregel zonder bytes wordt overgeslagen in plaats van als nul
       gelezen: dat laatste zou elke regel zonder die kolom afkeuren. */
    if (bytesVan && Number.isFinite(Number(r.bytes))) {
      const gemeten = bytesVan(r.pad);
      if (Number.isFinite(Number(gemeten)) && Number(gemeten) !== Number(r.bytes)) {
        afwijkingen.push({
          soort: AFWIJKING.BYTES_WIJKEN_AF,
          pad: r.pad,
          melding: `BYTES WIJKEN AF: ${r.pad} — manifest ${r.bytes}, werkelijk ${gemeten}`,
        });
      }
    }
  }

  /* ---------------------------------------------- RICHTING 2 · ZIP → MANIFEST
     Draagt de ZIP iets dat het manifest niet noemt? Zie de toelichting boven:
     dit is de kant waarlangs ongekeurd materiaal binnenkomt. */
  const belooft = new Set(regels.map((r) => r.pad));
  for (const pad of inZip) {
    if (pad === manifestnaam) continue;
    if (belooft.has(pad)) continue;
    afwijkingen.push({
      soort: AFWIJKING.NIET_IN_HET_MANIFEST,
      pad,
      melding: `NIET IN HET MANIFEST, maar wel in de ZIP: ${pad}`,
    });
  }

  /* ------------------------------------------------------------- DE SLUITPOST
     Twee lijsten die elkaar dekken kunnen nog steeds verschillend lang zijn: een
     dubbel pad in `regels`, of een manifest dat twee keer in de ZIP staat. De
     telling maakt er een gesloten rekening van, en zij is opzettelijk GEEN
     vervanging van de twee lussen hierboven — zij vangt wat die twee als paar
     niet kunnen zien. */
  const verwacht = regels.length + (inZip.includes(manifestnaam) ? 1 : 0);
  if (inZip.length !== verwacht) {
    afwijkingen.push({
      soort: AFWIJKING.TELLING_SLUIT_NIET,
      pad: null,
      melding: `TELLING SLUIT NIET: ${inZip.length} bestanden in de ZIP, ${verwacht} verwacht `
        + `(${regels.length} manifestregels${inZip.includes(manifestnaam) ? ` + ${manifestnaam}` : ''})`,
    });
  }

  return {
    afwijkingen,
    richting1: regels.length,
    richting2: inZip.length,
    sluit: afwijkingen.length === 0,
  };
}
