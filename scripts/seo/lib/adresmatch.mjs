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

   TWEE ZEEFSTAPPEN, EN WAAROM DAT TWEE MOETEN ZIJN.
   Een treffer wordt tegen de vraag gelegd in twee stappen:

     1 · DE HARDE IDENTITEIT — plaats, straat, huisnummer. Klopt die niet, dan
         is het een ANDER adres en valt de treffer af.
     2 · DE NADERE AANDUIDING — postcode en huisnummertoevoeging. Klopt die
         niet, dan is de treffer geen ANTWOORD, maar wel een KEUZE: hij gaat
         als kandidaat terug zodat de aanvrager zijn eigen typefout kan
         herstellen. Hem weggooien zou een geldig adres als onbekend afwijzen,
         en dat is precies wat §10 verbiedt.

   HET VOCABULAIRE VAN DE KETEN STAAT HIER OOK (`REDEN`), op één plek. De
   bronadapter, de route en de voorkant moeten dezelfde zeven gevallen uit
   elkaar kunnen houden, en een vrij tekstveld is daar geen middel voor: die
   tekst is voor een mens en verandert.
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

/* Een postcode in een vrije tekst: vier cijfers en twee letters, niet
   voorafgegaan door een cijfer en niet gevolgd door een letter. Zonder die
   twee grenzen leest '1104 Amsterdam' als postcode '1104 Am'. */
const POSTCODE = /(?<!\d)(\d{4})\s?([A-Za-z]{2})(?![A-Za-z])/;
const POSTCODES = new RegExp(POSTCODE.source, 'g');

/** Een postcode in registervorm (1012AB), of null als er geen in staat. */
export function postcodevorm(s) {
  const m = String(s || '').match(POSTCODE);
  return m ? `${m[1]}${m[2].toUpperCase()}` : null;
}

/** Huisletter en huisnummertoevoeging als één vergelijkbare aanduiding. */
export function toevoegingvorm(...delen) {
  return delen
    .filter((x) => x !== null && x !== undefined)
    .join('')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

/**
 * Het huisnummer van een treffer, als lijst.
 *
 * HET GEREGISTREERDE VELD GAAT VOOR DE WEERGAVENAAM. Dat was omgedraaid, en
 * daarmee gaf een vraag om "Damstraat 1012" het pand op nummer 5: in
 * 'Damstraat 5, 1012AB Amsterdam' leest `huisnummers()` óók de vier cijfers
 * van de postcode als huisnummer. De weergavenaam is vrije tekst van de
 * geocoder; `huisnummer` is een veld uit het register.
 *
 * De terugval blijft bestaan voor aanroepers die een kleinere `fl` opvragen —
 * `haal-geo.mjs` doet dat — en haalt nu eerst de postcode uit de tekst.
 */
export function huisnummerVan(d) {
  const veld = d ? d.huisnummer : null;
  if (veld !== null && veld !== undefined && String(veld).trim() !== '') {
    const m = String(veld).match(/\d+/);
    return m ? [m[0]] : [];
  }
  return huisnummers(String((d && d.weergavenaam) || '').replace(POSTCODES, ' '));
}

/** De nadere aanduiding uit een weergavenaam: wat er achter het huisnummer staat. */
export function toevoegingUitNaam(weergavenaam, nummer) {
  /* Alleen cijfers gaan de patroonbouwer in. Een huisnummer is een cijferreeks
     en alles anders hoort hier niet te komen; het is geen plek om een vrije
     reeks van een aanroeper tot patroon te verheffen. */
  if (!nummer || !/^\d+$/.test(String(nummer))) return null;
  const links = String(weergavenaam || '').split(',')[0];
  const m = links.match(new RegExp(`(?:^|\\s)${nummer}([A-Za-z0-9\\s-]*)$`));
  return m ? toevoegingvorm(m[1]) : null;
}

/**
 * De nadere aanduiding van een treffer, of null als die niet te lezen is.
 *
 * null is GEEN lege toevoeging. Het verschil is dragend: een treffer waarvan
 * wij de toevoeging niet kunnen lezen, wijzen wij niet af — wij melden dat de
 * toevoeging ongetoetst bleef.
 */
export function toevoegingVan(d) {
  if (!d) return null;
  const heeftVeld = (d.huisletter !== undefined && d.huisletter !== null)
    || (d.huisnummertoevoeging !== undefined && d.huisnummertoevoeging !== null);
  if (heeftVeld) return toevoegingvorm(d.huisletter, d.huisnummertoevoeging);
  return toevoegingUitNaam(d.weergavenaam, huisnummerVan(d)[0]);
}

/**
 * De identiteit van een treffer: het ADRESSEERBARE OBJECT en niet zijn naam.
 *
 * Twee verblijfsobjecten kunnen dezelfde adresregel dragen. Wie identiteit op
 * de genormaliseerde weergavenaam meet, telt die twee als één adres en kiest
 * daarna alsnog stil voor de aanvrager.
 */
export function identiteitVan(d) {
  if (!d) return 'leeg';
  if (d.adresseerbaarobject_id) return `vbo:${d.adresseerbaarobject_id}`;
  if (d.nummeraanduiding_id) return `na:${d.nummeraanduiding_id}`;
  const delen = [d.postcode, d.huisnummer, d.huisletter, d.huisnummertoevoeging]
    .map((x) => (x === null || x === undefined ? '' : String(x).trim().toLowerCase()));
  if (delen.some((x) => x !== '')) return `adres:${delen.join('|')}`;
  return `naam:${normaliseer(d.weergavenaam)}`;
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
 * HET VOCABULAIRE VAN DE ADRESKETEN.
 *
 * De eerste zeven zijn de gevallen die §10 uit elkaar wil houden. Ze vielen
 * samen op vier waarden: 'niets gevonden' en 'wel treffers, geen passende'
 * waren allebei GEEN, en een storing, een 401 en een timeout waren allemaal
 * BRON_ONBEREIKBAAR. Het verschil stond alleen in een vrij tekstveld, en
 * daarop kan geen voorkant en geen toets staan.
 *
 * De laatste drie zijn verzoekfouten: er is niets om een uitspraak over te
 * doen. Ze zijn met opzet GEEN adresuitspraak.
 */
export const REDEN = {
  /* 1 · de bron gaf niets bruikbaars terug */
  GEEN_RESULTAAT: 'GEEN_RESULTAAT',
  /* 2 · meer dan één mogelijkheid, of één die niet eenduidig te bevestigen is */
  MEERDERE_RESULTATEN: 'MEERDERE_RESULTATEN',
  /* 3 · wel treffers, maar geen enkele die bij de vraag hoort */
  ADRES_ONGELDIG: 'ADRES_ONGELDIG',
  /* 4 · de bron antwoordde dat hij niet kan leveren (5xx) */
  BRON_ONBEREIKBAAR: 'BRON_ONBEREIKBAAR',
  /* 5 · sleutel, recht of endpoint ontbreekt — onze kant, niet die van de bezoeker */
  BRON_NIET_GECONFIGUREERD: 'BRON_NIET_GECONFIGUREERD',
  /* 6 · de keten zelf brak af */
  INTERNE_FOUT: 'INTERNE_FOUT',
  /* 7 · er kwam helemaal geen antwoord: timeout, transportfout, tempogrens */
  BRON_TIJDELIJK_ONBEREIKBAAR: 'BRON_TIJDELIJK_ONBEREIKBAAR',

  /* verzoekfouten */
  ADRES_NIET_OPGEGEVEN: 'ADRES_NIET_OPGEGEVEN',
  VRAAG_ONTBREEKT: 'VRAAG_ONTBREEKT',
  KEUZE_ONGELDIG: 'KEUZE_ONGELDIG',
};

/**
 * Welke van de zeven gevallen is een mislukte bronuitslag?
 *
 * Eén plek voor die vertaling, zodat elke adapter dezelfde codes geeft. De
 * vorm van `r` is die van `haal()` in bronnen.mjs: `{ok, status, fout}`, met
 * status 0 als er geen antwoord kwam.
 */
export function redenVanBronuitslag(r = {}) {
  const status = Number(r.status) || 0;
  if (!status) return REDEN.BRON_TIJDELIJK_ONBEREIKBAAR;
  if (status === 408 || status === 429) return REDEN.BRON_TIJDELIJK_ONBEREIKBAAR;
  /* 401 en 403 zijn een ontbrekende sleutel of een ontbrekend recht. Een 404
     op een VAST endpoint betekent dat dat endpoint niet meer bestaat — ook een
     configuratiekwestie, en in geen van de drie gevallen een uitspraak over
     het adres van de bezoeker. */
  if (status === 401 || status === 403 || status === 404) return REDEN.BRON_NIET_GECONFIGUREERD;
  if (status >= 500) return REDEN.BRON_ONBEREIKBAAR;
  /* Een andere 4xx betekent dat WIJ een vraag stelden die de bron niet
     accepteert. Dat is onze fout en geen storing bij de bron. */
  return REDEN.INTERNE_FOUT;
}

/** De vorm waarin een kandidaat terugreist: genoeg om hem te kunnen kiezen. */
function kandidaatvorm(d) {
  return { weergavenaam: d.weergavenaam, gemeentecode: d.gemeentecode };
}

/**
 * Beoordeel een lijst geocodertreffers tegen de oorspronkelijke vraag.
 *
 * @param {object} vraag
 * @param {string} vraag.plaats        de gevraagde plaats of gemeente
 * @param {string} [vraag.straat]      de gevraagde straat, indien bekend
 * @param {string} [vraag.huisnummer]  het gevraagde huisnummer, indien bekend
 * @param {string} [vraag.toevoeging]  de gevraagde huisletter/toevoeging
 * @param {string} [vraag.postcode]    de gevraagde postcode, indien bekend
 * @param {Array<object>} docs         treffers met `weergavenaam`, `gemeentecode`
 *                                     en `gemeentenaam`
 * @param {object} [opt]
 * @param {number} [opt.numFound]      wat de geocoder als totaal meldde
 * @returns {{uitkomst: string, reden?: string, treffer?: object, kandidaten?: Array,
 *            conflict?: Array<string>, voorbehouden?: Array<string>, waarom: string}}
 */
export function beoordeelTreffer({ plaats, straat, huisnummer, toevoeging, postcode }, docs, opt = {}) {
  const geldig = (docs || []).filter((d) => d && d.gemeentecode);
  if (!geldig.length) {
    return {
      uitkomst: UITKOMST.GEEN,
      reden: REDEN.GEEN_RESULTAAT,
      waarom: 'de geocoder gaf geen enkele treffer met een gemeentecode',
    };
  }

  /* DE STRAAT KOMT ALLEEN UIT DE GEVRAAGDE STRAAT. Hij werd bij een ontbrekende
     straat uit de PLAATS afgeleid — `straatdeel(' Hengelo (O)')` gaf
     'hengelo o' — en de straatfilter werd daarmee een tweede plaatscontrole op
     de weergavenaam. Die kon niets versmallen, maar wél een treffer afwijzen
     die via de gemeentenaam bij de vraag hoorde. Een vraag zonder straat heeft
     geen straat. */
  const gevraagdeStraat = straat ? normaliseer(straat) : '';
  const gevraagdNr = huisnummer ? String(huisnummer).match(/\d+/)?.[0] : null;
  const gevraagdePlaats = normaliseer(plaats);
  const gevraagdePostcode = postcodevorm(postcode);
  const gevraagdeToevoeging = toevoeging ? toevoegingvorm(toevoeging) : '';

  /* EERSTE ZEEF — de harde identiteit. Houd alleen treffers die AANTOONBAAR
     bij de vraag horen. Dit is de stap die ontbrak: zonder hem is elke
     fuzzy-treffer even geldig. */
  const kandidaat = geldig.filter((d) => {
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

    /* Is er een huisnummer gevraagd, dan moet dat van de treffer hetzelfde
       zijn. Zonder deze controle levert huisnummer 61 een treffer op
       huisnummer 3 op. `huisnummerVan()` leest het GEREGISTREERDE veld; stond
       hier de weergavenaam, dan gold ook de postcode als huisnummer. */
    if (gevraagdNr && !huisnummerVan(d).includes(gevraagdNr)) return false;

    return true;
  });

  if (!kandidaat.length) {
    return {
      uitkomst: UITKOMST.GEEN,
      reden: REDEN.ADRES_ONGELDIG,
      waarom:
        `de geocoder gaf ${geldig.length} treffer(s), maar geen enkele past bij de vraag ` +
        `(beste: '${geldig[0].weergavenaam}')`,
      afgewezen: geldig.slice(0, 3).map((d) => d.weergavenaam),
    };
  }

  /* TWEEDE ZEEF — de nadere aanduiding. Een postcode of toevoeging die niet
     klopt maakt de treffer geen ander adres, maar wel een onzekere. Wat niet
     te vergelijken was, is ONGETOETST en geen vrijbrief: het reist mee als
     voorbehoud. */
  const conflict = new Set();
  const voorbehouden = new Set();
  const passend = kandidaat.filter((d) => {
    if (gevraagdePostcode) {
      const eigen = postcodevorm(d.postcode) || postcodevorm(d.weergavenaam);
      if (!eigen) voorbehouden.add('postcode');
      else if (eigen !== gevraagdePostcode) { conflict.add('postcode'); return false; }
    }
    if (gevraagdeToevoeging) {
      const eigen = toevoegingVan(d);
      if (eigen === null) voorbehouden.add('toevoeging');
      else if (eigen !== gevraagdeToevoeging) { conflict.add('toevoeging'); return false; }
    }
    return true;
  });

  /* De gemeentevraag gaat vóór de adresvraag: welke gemeente het is, bepaalt
     de netbeheerder. Blijft er na de tweede zeef niets over, dan beoordelen
     wij de gemeentespreiding over de treffers die er wél bij de vraag horen. */
  const basis = passend.length ? passend : kandidaat;
  const codes = [...new Set(basis.map((d) => d.gemeentecode))];
  if (codes.length > 1) {
    return {
      uitkomst: UITKOMST.AMBIGU,
      reden: REDEN.MEERDERE_RESULTATEN,
      kandidaten: codes.map((c) => {
        const d = basis.find((x) => x.gemeentecode === c);
        return { gemeentecode: c, gemeentenaam: d.gemeentenaam, weergavenaam: d.weergavenaam };
      }),
      waarom: `${codes.length} verschillende gemeenten passen bij de vraag`,
    };
  }

  if (!passend.length) {
    /* De straat, het nummer en de plaats kloppen; de nadere aanduiding niet.
       Dit mag geen afwijzing worden — dan verdwijnt een geldig adres omdat de
       aanvrager één teken verkeerd typte. Het wordt een KEUZE. */
    const velden = [...conflict];
    return {
      uitkomst: UITKOMST.ONVOLDOENDE_ZEKER,
      reden: REDEN.MEERDERE_RESULTATEN,
      treffer: kandidaat[0],
      kandidaten: kandidaat.slice(0, 5).map(kandidaatvorm),
      conflict: velden,
      waarom:
        `de ${velden.join(' en ')} in de vraag ${velden.length > 1 ? 'horen' : 'hoort'} niet bij de `
        + `${kandidaat.length} treffer(s) die wel bij de vraag passen; de keuze is aan de aanvrager`,
    };
  }

  /* Eén gemeente, maar meerdere adressen binnen die gemeente: dat is nog geen
     eenduidig pand. Voor een gemeenteuitspraak volstaat het; voor een
     pandrapport niet. Het onderscheid staat in de uitkomst zodat de aanroeper
     kan beslissen, in plaats van dat deze module dat voor hem doet.

     DE WACHT HING ACHTER `gevraagdNr &&`. Een vraag zonder huisnummer — een
     postcode, een plaats — sloeg hem daarmee over en viel door naar de
     EXACT-terugval, die `passend[0]` nam. Gemeten: vier adressen op één
     postcode gaven EXACT op het eerste, met een lege kandidatenlijst. De
     server koos. Een huisnummer in de vraag is geen voorwaarde voor
     dubbelzinnigheid; meer dan één onderscheiden adres is dat. */
  const identiteiten = [...new Set(passend.map(identiteitVan))];
  if (identiteiten.length > 1) {
    return {
      uitkomst: UITKOMST.ONVOLDOENDE_ZEKER,
      reden: REDEN.MEERDERE_RESULTATEN,
      treffer: passend[0],
      kandidaten: passend.slice(0, 5).map(kandidaatvorm),
      ...(voorbehouden.size ? { voorbehouden: [...voorbehouden] } : {}),
      waarom: `${identiteiten.length} verschillende adressen in dezelfde gemeente passen bij de vraag`,
    };
  }

  return {
    uitkomst: UITKOMST.EXACT,
    treffer: passend[0],
    ...(voorbehouden.size ? { voorbehouden: [...voorbehouden] } : {}),
    waarom:
      `één passende treffer in gemeente ${passend[0].gemeentenaam}` +
      (opt.numFound ? ` (de geocoder meldde ${opt.numFound} treffers in totaal; ${geldig.length} beoordeeld)` : ''),
  };
}
