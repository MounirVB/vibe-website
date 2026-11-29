/* ============================================================================
   ADRESMATCH — beoordeel of een geocodertreffer bij de vraag hoort
   ----------------------------------------------------------------------------
   Waarom dit bestand bestaat.

   De PDOK Locatieserver is een FUZZY zoekmachine en zegt nooit "niet
   gevonden". Gemeten op 29 november 2026 tegen `/free?q=…&fq=type:adres`:

     "Hazenweg 61 Amsterdam"                    -> numFound 635.227
                                                   beste treffer: Hazenweg 61,
                                                   2665CZ Bleiswijk (Lansingerland)
     "Dit Adres Bestaat Niet 999 Nergenshuizen" -> numFound 177
                                                   beste treffer: Vergeet mij
                                                   niet 9, Wijk en Aalburg

   Een onzinvraag levert dus een geldig ogend adres op, met HTTP 200. Wie
   `docs[0]` neemt, krijgt een willekeurig gebouw met de verkeerde gemeente en
   daarmee de verkeerde netbeheerder, en er is geen foutmelding waaraan je dat
   merkt.

   WAT ER AL GOED WAS, EN WAT NIET.
   haal-geo.mjs nam `docs[0]` niet blind: het telt de unieke gemeentecodes en
   geeft AMBIGU zodra er meer dan één is. Daardoor viel "Hazenweg 61 Amsterdam"
   al goed uit — drie gemeenten, dus AMBIGU. Maar die bescherming is
   TOEVALLIG: ze leunt erop dat fuzzy-treffers over gemeenten spreiden. Komen
   tien fuzzy-treffers uit één gemeente, dan is de uitkomst OPGELOST en staat
   er een adres dat niemand heeft gevraagd. Niets controleerde of de treffer
   bij de vraag hóórt.

   Dit bestand controleert dat wel, en het is met opzet een los, getoetst
   module: dezelfde beoordeling is nodig in de Report Engine, waar één
   verkeerde pandmatch een onjuist klantrapport oplevert.

   DE REGEL: ontbrekende of onzekere data is niet hetzelfde als negatieve data.
   Een vraag die niet eenduidig op te lossen is, krijgt geen antwoord — geen
   gokje met een voorbehoud eronder.
   ========================================================================== */

/** Normaliseer naar vergelijkbare tokens: diakrieten en leestekens eruit. */
export function normaliseer(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** De huisnummers uit een reeks: 61, 14-T001, 3-T01. */
export function huisnummers(s) {
  return [...String(s || '').matchAll(/\b(\d{1,5})(?:\s*[-\/]?\s*[a-zA-Z]{0,2}\d{0,4})?\b/g)].map((m) => m[1]);
}

/** De straatnaam uit een vraag of weergavenaam: alles vóór het eerste getal. */
export function straatdeel(s) {
  const n = normaliseer(s);
  const i = n.search(/\s\d/);
  return (i >= 0 ? n.slice(0, i) : n).trim();
}

/**
 * Komt `naald` als heel woord (of hele woordreeks) voor in `hooiberg`?
 *
 * Dit was `hooiberg.includes(naald)` en dat is fout: `'heemstede'.includes('ede')`
 * is waar, dus een vraag om **Ede** kreeg EXACT op een adres in **Heemstede** —
 * andere provincie, andere netbeheerder. Een enumeratie over de 342
 * registernamen gaf 48 zulke paren, waarvan 30 over een provinciegrens.
 * Gemeten gevallen: Ede/Heemstede, Oss/Losser.
 *
 * Woordgrens is hier het juiste criterium en niet een minimumlengte: 'Oss' is
 * een echte gemeentenaam van drie letters en moet matchen op 'Oss', maar niet
 * op 'Losser'.
 */
export function heelWoord(hooiberg, naald) {
  if (!naald) return false;
  const h = ` ${hooiberg} `;
  const n = ` ${naald} `;
  return h.includes(n);
}

export const UITKOMST = {
  EXACT: 'EXACT',
  AMBIGU: 'AMBIGU',
  GEEN: 'GEEN',
  ONVOLDOENDE_ZEKER: 'ONVOLDOENDE_ZEKER',
};

/**
 * Beoordeel een lijst geocodertreffers tegen de oorspronkelijke vraag.
 *
 * @param {object} vraag
 * @param {string} vraag.plaats       de gevraagde plaats of gemeente
 * @param {string} [vraag.straat]     de gevraagde straat, indien bekend
 * @param {string} [vraag.huisnummer] het gevraagde huisnummer, indien bekend
 * @param {Array<object>} docs        treffers met `weergavenaam`, `gemeentecode`
 *                                    en `gemeentenaam`
 * @param {object} [opt]
 * @param {number} [opt.numFound]     wat de geocoder als totaal meldde
 * @returns {{uitkomst: string, treffer?: object, kandidaten?: Array, waarom: string}}
 */
export function beoordeelTreffer({ plaats, straat, huisnummer }, docs, opt = {}) {
  const geldig = (docs || []).filter((d) => d && d.gemeentecode);
  if (!geldig.length) {
    return { uitkomst: UITKOMST.GEEN, waarom: 'de geocoder gaf geen enkele treffer met een gemeentecode' };
  }

  const gevraagdeStraat = straat ? normaliseer(straat) : straatdeel(plaats ? `${straat || ''} ${plaats}` : straat || '');
  const gevraagdNr = huisnummer ? String(huisnummer).match(/\d+/)?.[0] : null;
  const gevraagdePlaats = normaliseer(plaats);

  /* Houd alleen treffers die AANTOONBAAR bij de vraag horen. Dit is de stap
     die ontbrak: zonder hem is elke fuzzy-treffer even geldig. */
  const passend = geldig.filter((d) => {
    const naam = normaliseer(d.weergavenaam);
    const gemeente = normaliseer(d.gemeentenaam);

    /* De plaats of de gemeente moet in de treffer voorkomen. "Hengelo (O)" en
       "Hengelo" horen bij elkaar; "Bleiswijk" en "Amsterdam" niet. */
    /* Woordgrens, niet substring. Zie heelWoord() voor wat er anders fout gaat.
       De derde tak (gemeente binnen de vraag) blijft nodig voor 'Hengelo' in de
       vraag tegen 'Hengelo (O)' in het register, en gaat nu ook over een
       woordgrens. */
    const plaatsKlopt =
      !gevraagdePlaats ||
      heelWoord(naam, gevraagdePlaats) ||
      heelWoord(gemeente, gevraagdePlaats) ||
      heelWoord(gevraagdePlaats, gemeente);
    if (!plaatsKlopt) return false;

    /* Is er een straat gevraagd, dan moet die erin staan. Een geocoder die
       "Vergeet mij niet 9" teruggeeft op "Dit Adres Bestaat Niet 999" faalt
       hier, en dat is precies de bedoeling. */
    if (gevraagdeStraat && gevraagdeStraat.length >= 3 && !heelWoord(naam, gevraagdeStraat)) return false;

    /* Is er een huisnummer gevraagd, dan moet dat er exact in staan. Zonder
       deze controle levert huisnummer 61 een treffer op huisnummer 3 op. */
    if (gevraagdNr && !huisnummers(d.weergavenaam).includes(gevraagdNr)) return false;

    return true;
  });

  if (!passend.length) {
    return {
      uitkomst: UITKOMST.GEEN,
      waarom:
        `de geocoder gaf ${geldig.length} treffer(s), maar geen enkele past bij de vraag ` +
        `(beste: '${geldig[0].weergavenaam}')`,
      afgewezen: geldig.slice(0, 3).map((d) => d.weergavenaam),
    };
  }

  const codes = [...new Set(passend.map((d) => d.gemeentecode))];
  if (codes.length > 1) {
    return {
      uitkomst: UITKOMST.AMBIGU,
      kandidaten: codes.map((c) => {
        const d = passend.find((x) => x.gemeentecode === c);
        return { gemeentecode: c, gemeentenaam: d.gemeentenaam, weergavenaam: d.weergavenaam };
      }),
      waarom: `${codes.length} verschillende gemeenten passen bij de vraag`,
    };
  }

  /* Eén gemeente, maar meerdere adressen binnen die gemeente: dat is nog geen
     eenduidig pand. Voor een gemeenteuitspraak volstaat het; voor een
     pandrapport niet. Het onderscheid staat in de uitkomst zodat de aanroeper
     kan beslissen, in plaats van dat deze module dat voor hem doet. */
  if (gevraagdNr && passend.length > 1) {
    const unieke = [...new Set(passend.map((d) => normaliseer(d.weergavenaam)))];
    if (unieke.length > 1) {
      return {
        uitkomst: UITKOMST.ONVOLDOENDE_ZEKER,
        treffer: passend[0],
        kandidaten: passend.slice(0, 5).map((d) => ({ weergavenaam: d.weergavenaam, gemeentecode: d.gemeentecode })),
        waarom: `${unieke.length} verschillende adressen in dezelfde gemeente passen bij de vraag`,
      };
    }
  }

  return {
    uitkomst: UITKOMST.EXACT,
    treffer: passend[0],
    waarom:
      `één passende treffer in gemeente ${passend[0].gemeentenaam}` +
      (opt.numFound ? ` (de geocoder meldde ${opt.numFound} treffers in totaal; ${geldig.length} beoordeeld)` : ''),
  };
}
