/* ============================================================================
   GEBIEDEN · DE CODESTELSELS — EEN ONBEKENDE VORM WORDT GEWEIGERD
   ----------------------------------------------------------------------------
   AREA-04. Deze laag doet één ding: zij zegt bij een stuk tekst uit wélk
   codestelsel het komt en voor wélke soort gebied het geldt, of zij weigert.
   Zij raakt geen netwerk en leest geen bestand.

   WAAROM ZIJ BESTAAT. De engine draagt de gemeentecode zoals de PDOK
   Locatieserver hem levert — vier cijfers, '0202' — en CBS Gebiedsindelingen
   kent alleen 'GM0202'. Dat kostte een lege gebiedsmodule tot het werd
   gevonden; `engine.mjs` repareert het nu met een regexp op de aanroepplek
   (regel 292-294, gemeten). Zodra wijk, buurt, provincie en bedrijventerrein
   erbij komen, is één regexp per aanroepplek niet meer houdbaar: er zijn dan
   vier stelsels en zes soorten.

   ────────────────────── GEMETEN OP 30 NOVEMBER 2026 ────────────────────────
   Bron van de metingen: de dienst zelf en de registers in deze repo.

   1. CBS-STATCODE, gemeten in `gemeente_gegeneraliseerd` en
      `provincie_gegeneraliseerd` (jaarcode 2024, 2025 en 2026) en in de
      puntroute op wijk en buurt (jaarcode 2025):
          GM0202     gemeente   · GM + vier cijfers, altijd met voorloopnul
          PV25       provincie  · PV + twee cijfers
          WK020216   wijk       · WK + zes cijfers  (gemeente + twee)
          BU02021682 buurt      · BU + acht cijfers (wijk + twee)
      Laagste en hoogste gemeentecode in jaargang 2026: GM0014 en GM1992.
      De twaalf provincies zijn PV20 tot en met PV31.

   2. CBS-JRSTATCODE: het jaar vóór de statcode, gemeten `2026GM0202`,
      `2025PV25`. Dit is de sleutel van het gebied IN DIE JAARGANG en dus
      iets anders dan de identificatie van het gebied zelf.

   3. KALE GEMEENTECODE, vier tekens met voorloopnul. Gemeten als SLEUTEL in
      data/geo/gemeenten.json (342), data/geo/bestuurlijke-gebieden.json (342),
      data/bewijs/netbeheerders.json (342) en data/bewijs/bedrijventerreinen.json
      (338). Dit is het stelsel waarin de hele eigen keten rekent.

   4. IBIS-RIN voor bedrijventerreinen, gemeten in
      data/bewijs/bedrijventerreinen.json: 3.646 terreinen, 3.646 unieke
      RIN-waarden, lengte 1 tot 9 cijfers, GEEN ENKELE met een voorloopnul.

   5. DE BOTSING, en dit is de reden dat deze laag mag weigeren: 1.100 van die
      RIN-waarden zijn exact vier cijfers lang, en 20 daarvan zijn ÓÓK een
      geldige gemeentecode in jaargang 2026 — onder meer 1525, 1581, 1586,
      1598 en 1640. Een kale cijfercode is dus niet te herleiden zonder de
      soort erbij. Hij wordt daarom geweigerd en niet geraden.

   6. LAND BESTAAT IN DEZE DIENST NIET. `/collections` geeft 63 collecties
      (gemeten), en geen daarvan is een landlaag; de hoogste indeling is
      landsdeel/NUTS1. 'NL' is in deze laag dus een VASTGELEGDE entiteit met
      een eigen stelsel (ISO 3166-1 alfa-2) en geen gemeten gebied.

   ───────── DE VIJF SOORTEN DIE FC §14 NOEMT EN DIE HIER ONTBRAKEN ──────────
   GEMETEN OP 5 DECEMBER 2026. §14 vraagt tien entiteitssoorten: provincie,
   gemeente, woonplaats, wijk, buurt, postcodegebied, bedrijventerrein,
   netgebied, congestiegebied en vastgoedobject. Deze tabel kende er vijf van
   (plus `land`, dat §14 niet noemt). De vijf die erbij komen, met het
   codestelsel waarin zij werkelijk zijn gemeten:

   7. BAG-WOONPLAATSCODE. Gemeten op de PDOK Locatieserver v3_1,
      `fq=type:woonplaats`: 2.503 woonplaatsen, 2.503 UNIEKE codes, alle vier
      cijfers lang, bereik 1000 tot 3636, GEEN ENKELE met een voorloopnul, en
      alle 2.503 dragen een `gemeentecode`. Voorbeeld: woonplaats Arnhem is
      '1296' in gemeente '0202' — de woonplaatscode is dus NIET de
      gemeentecode, ook niet waar de namen gelijk zijn.
      EEN TWEEDE BOTSING, en zij is groter dan die van de RIN: 82 van de 2.503
      woonplaatscodes zijn — op vier tekens — ÓÓK een geldige gemeentecode in
      het eigen register (onder meer 1659, 1674, 1690, 1711, 1721, 1783, 1895,
      1924, 1926, 1940, 1950, 1980).

   8. NEDERLANDSE POSTCODE. Gemeten op dezelfde dienst, `fq=type:postcode`:
      474.676 postcodegebieden op PC6-niveau, geschreven als vier cijfers plus
      twee hoofdletters ZONDER spatie ('6821AB'). Het PC4-gebied is de eerste
      vier cijfers; gemeten op 1424, 6821, 3077, 7678 en 1096 draagt een PC4
      72 tot 287 PC6-gebieden. Postcodes beginnen bij 1000, dus een voorloopnul
      bestaat niet.
      NIET GEMETEN, en daarom hier ook niet beweerd: of een PC4-gebied ooit een
      gemeentegrens oversteekt. In de vijf gemeten gevallen lag elk PC4 in één
      gemeente, maar vijf gevallen zijn geen uitspraak over 4.000. De gemeente
      van een postcode wordt daarom NIET uit de code afgeleid.

   9. MIJNAANSLUITING-NETBEHEERDERCODE. Gemeten op de WFS-laag
      `mijnaansluiting_open:netbeheergebieden_elektriciteit`: 6 features, alle
      met `disciplineCode: 'E'`, elk met een `netbeheerderCode` en een
      `netbeheergebiedId` (een UUID). De zes codes: 'rendo', '002Liander',
      'coteq', 'stedin', 'ENX', 'Westland'. Dezelfde zes staan als `code` in
      data/bewijs/netbeheerders.json, en dat is het stelsel waarin de eigen
      keten het netgebied al sleutelt.
      EEN NETGEBIED NEST NIET. Gemeten in datzelfde register: 31 van de 342
      gemeenten liggen over meer dan één netbeheergebied (21 OVERWEGEND, 10
      VERDEELD). Een netgebied is dus geen verzameling gemeenten en ligt ook
      niet in één provincie; zijn bovenliggende gebied is het land.

  10. CAPACITEITSKAART-GEBIED. Gemeten in de meegecommitte brondatarijen
      (scripts/rapport/capaciteit/test/data/congestie_pc6.fixture.csv, die
      letterlijk uit de export van de Capaciteitskaart komen): een
      voedingsgebied draagt `voedingsgebied_id` 'GO' met `voedingsgebied_naam`
      'GO - Goor', een TenneT-station draagt `tennet_id` 'Station Goor 110 kV'.
      DIT IS GEEN REGISTERCODE. Het is de identificatie die de bron zelf
      gebruikt, en bij TenneT is dat een stationsnaam MET SPATIES. Gemeten op
      5 december 2026 geven alle vier de kanalen van die bron HTTP 401, dus de
      volledige codelijst is in deze sessie niet te meten; wat hier staat, komt
      uit de rijen die wél in de repository staan.

  11. BAG-OBJECTIDENTIFICATIE. Gemeten op de PDOK BAG WFS v2_0: een
      `bag:pand` draagt `identificatie` van 16 cijfers ('0202100000207664'),
      een `bag:verblijfsobject` eveneens 16 ('0756010000000718'). De posities
      5 en 6 zijn het objecttype: '10' bij alle vijf gemeten panden, '01' bij
      alle drie gemeten verblijfsobjecten.
      DE EERSTE VIER CIJFERS ZIJN NIET DE GEMEENTE, en dat is hier BEWEZEN en
      niet aangenomen: vijf panden binnen de gemeentegrens van Land van Cuijk
      (GM1982, gevormd in 2022) dragen alle vijf een identificatie die met
      '0756' begint — de code van de opgeheven gemeente Boxmeer. Wie de
      gemeente uit een BAG-identificatie leest, noemt bij elke samengevoegde
      gemeente de verkeerde. Deze laag weigert dat daarom, net zoals zij
      weigert '0202' uit 'WK020216' te snijden.
   ========================================================================== */

/** De codestelsels die deze repo werkelijk gebruikt. */
export const STELSELS = {
  CBS_STATCODE: 'CBS_STATCODE',
  CBS_JRSTATCODE: 'CBS_JRSTATCODE',
  GEMEENTECODE_KAAL: 'GEMEENTECODE_KAAL',
  IBIS_RIN: 'IBIS_RIN',
  ISO_3166_1_ALFA2: 'ISO_3166_1_ALFA2',
  BAG_WOONPLAATS: 'BAG_WOONPLAATS',
  NL_POSTCODE_PC4: 'NL_POSTCODE_PC4',
  NL_POSTCODE_PC6: 'NL_POSTCODE_PC6',
  MIJNAANSLUITING_NETBEHEERDERCODE: 'MIJNAANSLUITING_NETBEHEERDERCODE',
  CAPACITEITSKAART_GEBIED: 'CAPACITEITSKAART_GEBIED',
  BAG_OBJECT: 'BAG_OBJECT',
};

/* De soorten, van groot naar klein. `niveau` is de nestdiepte en wordt
   gebruikt om te zien of twee gebieden in elkaar liggen; `nest` zegt of de
   soort TOT de statistische nestketen behoort. Een bedrijventerrein ligt wél
   in een gemeente maar is geen onderdeel van de CBS-indeling: het is geen
   verzameling buurten en twee terreinen vullen een gemeente niet. */
export const SOORTEN = {
  land: {
    label: 'land', niveau: 0, ouder_soort: null, nest: true,
    stelsel: STELSELS.ISO_3166_1_ALFA2, cijfers: null, voorvoegsel: null,
  },
  provincie: {
    label: 'provincie', niveau: 1, ouder_soort: 'land', nest: true,
    stelsel: STELSELS.CBS_STATCODE, voorvoegsel: 'PV', cijfers: 2,
  },
  gemeente: {
    label: 'gemeente', niveau: 2, ouder_soort: 'provincie', nest: true,
    stelsel: STELSELS.CBS_STATCODE, voorvoegsel: 'GM', cijfers: 4,
  },
  wijk: {
    label: 'wijk', niveau: 3, ouder_soort: 'gemeente', nest: true,
    stelsel: STELSELS.CBS_STATCODE, voorvoegsel: 'WK', cijfers: 6,
  },
  buurt: {
    label: 'buurt', niveau: 4, ouder_soort: 'wijk', nest: true,
    stelsel: STELSELS.CBS_STATCODE, voorvoegsel: 'BU', cijfers: 8,
  },
  bedrijventerrein: {
    label: 'bedrijventerrein', niveau: 3, ouder_soort: 'gemeente', nest: false,
    stelsel: STELSELS.IBIS_RIN, voorvoegsel: null, cijfers: null,
  },
  /* ---- de vijf soorten van §14 die hier ontbraken; zie punt 7 t/m 11 ---- */
  woonplaats: {
    label: 'woonplaats', niveau: 3, ouder_soort: 'gemeente', nest: false,
    stelsel: STELSELS.BAG_WOONPLAATS, voorvoegsel: null, cijfers: 4,
    veld16: null, fc14: true,
  },
  postcodegebied: {
    label: 'postcodegebied', niveau: 3, ouder_soort: 'gemeente', nest: false,
    stelsel: STELSELS.NL_POSTCODE_PC4, voorvoegsel: null, cijfers: null,
    fc14: true,
  },
  /* Een netgebied ligt NIET in een provincie: 31 van de 342 gemeenten zijn
     over meer dan één netbeheergebied verdeeld (gemeten). Zijn ouder is
     daarom het land, en `nest: false` zegt dat hij geen onderdeel van de
     CBS-indeling is. */
  netgebied: {
    label: 'netgebied', niveau: 1, ouder_soort: 'land', nest: false,
    stelsel: STELSELS.MIJNAANSLUITING_NETBEHEERDERCODE, voorvoegsel: null, cijfers: null,
    fc14: true,
  },
  /* Hetzelfde geldt voor een congestiegebied, en de bron zegt het zelf:
     "Binnen een voedingsgebied kunnen zich meerdere congestiegebieden
     bevinden." Een gemeente wordt door meer dan één gebied bediend; het
     omgekeerde geldt ook. */
  congestiegebied: {
    label: 'congestiegebied', niveau: 2, ouder_soort: 'land', nest: false,
    stelsel: STELSELS.CAPACITEITSKAART_GEBIED, voorvoegsel: null, cijfers: null,
    fc14: true,
  },
  vastgoedobject: {
    label: 'vastgoedobject', niveau: 5, ouder_soort: 'gemeente', nest: false,
    stelsel: STELSELS.BAG_OBJECT, voorvoegsel: null, cijfers: 16,
    fc14: true,
  },
};

/* ============================================================================
   DE TIEN SOORTEN VAN FC §14, IN DE VOLGORDE VAN DE OPDRACHT
   ----------------------------------------------------------------------------
   De plaats in die opsomming is de sleutel naar de opdracht; een naam
   verandert, een plaats niet. `land` staat hier MET OPZET NIET in: §14 noemt
   hem niet, en deze laag draagt hem omdat de ouderketen moet kunnen sluiten.
   Wie de dekking van §14 telt, telt tegen deze lijst en niet tegen
   `Object.keys(SOORTEN)`.
   ========================================================================== */
export const SOORTEN_FC14 = Object.freeze([
  'provincie', 'gemeente', 'woonplaats', 'wijk', 'buurt', 'postcodegebied',
  'bedrijventerrein', 'netgebied', 'congestiegebied', 'vastgoedobject',
]);

/** Soort per CBS-voorvoegsel; de enige richting die zonder context klopt. */
export const SOORT_PER_VOORVOEGSEL = { PV: 'provincie', GM: 'gemeente', WK: 'wijk', BU: 'buurt' };

/* De zes netbeheerderscodes van de WFS-laag, gemeten op 5 december 2026. Zij
   staan hier zodat een onbekende code wordt GEWEIGERD en niet stil als
   netgebied doorgaat: een netgebied dat de bron niet kent, is geen netgebied.
   Dezelfde zes staan als `code` in data/bewijs/netbeheerders.json. */
export const NETBEHEERDERCODES = Object.freeze([
  '002Liander', 'coteq', 'ENX', 'rendo', 'stedin', 'Westland',
]);

/* De 82 gemeten botsingen tussen een BAG-woonplaatscode en een gemeentecode.
   Zij maken de weigering van een kale viercijferige code strenger dan zij was:
   met de RIN erbij past '1690' op vier soorten. */
export const BOTSENDE_WOONPLAATSCODES = Object.freeze([
  '1507', '1581', '1586', '1598', '1621', '1640', '1641', '1652', '1655',
  '1658', '1659', '1667', '1669', '1674', '1676', '1680', '1681', '1690',
  '1695', '1696', '1699', '1700', '1701', '1705', '1708', '1709', '1711',
  '1714', '1719', '1721', '1723', '1724', '1728', '1729', '1730', '1731',
  '1734', '1735', '1740', '1742', '1771', '1773', '1774', '1783', '1842',
  '1859', '1876', '1883', '1884', '1891', '1892', '1894', '1895', '1896',
  '1900', '1903', '1911', '1916', '1924', '1926', '1931', '1940', '1942',
  '1945', '1948', '1949', '1950', '1952', '1954', '1955', '1959', '1960',
  '1961', '1963', '1966', '1969', '1970', '1978', '1979', '1980', '1991',
  '1992',
]);

/* Alleen Nederland. Een tweede land zou een bron vragen die hier niet gemeten
   is, en een ISO-code zonder bron is een lege belofte. */
export const LANDEN = { NL: 'Nederland' };

/* De jaargangen van CBS Gebiedsindelingen beginnen in 2016 — gemeten: zonder
   `jaarcode` is de eerste feature GM0003 Appingedam met jaarcode 2016. Een
   jaargang buiten dit bereik is geen vraag die de dienst kan beantwoorden. */
export const JAARGANG_ONDERGRENS = 2016;
export const JAARGANG_BOVENGRENS = 2100;

/** De 20 gemeten botsingen tussen een gemeentecode en een IBIS-RIN. */
export const BOTSENDE_VIERCIJFERIGE_CODES = [
  '1525', '1581', '1586', '1598', '1640', '1652', '1655', '1658', '1690',
  '1706', '1709', '1711', '1719', '1721', '1729', '1730', '1773', '1774',
  '1783', '1900',
];

function weiger(waarom, extra = {}) {
  return { ok: false, waarom, ...extra };
}

/**
 * Welk stelsel en welke soort hoort bij deze tekst?
 *
 * @param {string} ruw        de code zoals de aanroeper hem heeft
 * @param {object} [opties]
 * @param {string} [opties.soort]  verplicht bij een kale cijfercode
 * @returns {{ok:true, stelsel:string, soort:string, code:string, jaargang:number|null}
 *          |{ok:false, waarom:string}}
 */
export function herkenCode(ruw, { soort = null } = {}) {
  if (typeof ruw !== 'string' && typeof ruw !== 'number') {
    return weiger(`een code moet tekst of een getal zijn, niet ${ruw === null ? 'null' : typeof ruw}`);
  }
  const tekst = String(ruw).trim();
  if (!tekst) return weiger('een lege code is geen code');
  if (soort !== null && !SOORTEN[soort]) {
    return weiger(`'${soort}' is geen bekende gebiedssoort; bekend zijn: ${Object.keys(SOORTEN).join(', ')}`);
  }
  /* ---------------------------------------------------------------------------
     EEN CONGESTIEGEBIED WORDT HIER AFGEHANDELD, VÓÓR DE SCHEIDINGSTEKENREGEL.
     Gemeten in de meegecommitte brondatarijen draagt een TenneT-gebied de
     identificatie 'Station Goor 110 kV' — MET SPATIES. Die regel hieronder zou
     hem weigeren, en dan zou de enige identificatie die deze bron levert in
     deze laag niet bestaan. Dat is geen versoepeling van de regel: zij blijft
     gelden voor elk stelsel dat een REGISTERCODE draagt, en een
     capaciteitskaartgebied is dat niet.
     ------------------------------------------------------------------------ */
  if (soort === 'congestiegebied') return herkenCongestiegebied(tekst);

  /* Geen ruimte voor opmaak: 'GM 0202', 'gm-0202' en '0202 ' zijn geen codes
     uit een register maar typwerk, en wie ze stil opschoont, schoont ook
     'GM0202/GM0203' stil op. Trimmen doen wij hierboven, de rest niet. */
  if (/[\s/,;]/.test(tekst)) {
    return weiger(
      `'${tekst}' draagt een scheidingsteken; een code uit een register doet dat niet`
      + (soort === 'postcodegebied'
        ? ". Een postcode met een spatie ('6821 AB') is wél de gangbare schrijfwijze; "
          + 'normaliseer hem eerst met `normaliseerPostcode()` uit '
          + 'scripts/rapport/capaciteit/koppeling.mjs, die daar al voor bestaat'
        : ''),
    );
  }

  const groot = tekst.toUpperCase();

  /* 0 · DE VIER OVERIGE SOORTEN VAN §14 DIE EEN EXPLICIETE SOORT EISEN, en zij
     staan VÓÓR de statcode- en landbranches met opzet. Een netbeheerdercode
     als 'ENX' of 'Westland' zou anders langs de voorvoegsel- en landbranche
     gaan, en een viercijferige woonplaatscode zou in de kale-cijferbranche
     belanden waar hij als gemeente of RIN wordt geweigerd. Een aanroeper die
     om deze soorten vraagt, hééft de soort gegeven; dan is er niets te raden
     en hoort zijn vraag niet eerst langs een ander stelsel. */
  if (soort === 'netgebied') return herkenNetgebied(tekst);
  if (soort === 'vastgoedobject') return herkenVastgoedobject(tekst);
  if (soort === 'postcodegebied') return herkenPostcodegebied(groot);
  if (soort === 'woonplaats') return herkenWoonplaats(tekst);

  /* 1 · jrstatcode: vier cijfers jaar, dan een statcode */
  const jr = groot.match(/^(\d{4})(PV|GM|WK|BU)(\d+)$/);
  if (jr) {
    const [, jaar, voorvoegsel, cijfers] = jr;
    const soortVanCode = SOORT_PER_VOORVOEGSEL[voorvoegsel];
    const eis = SOORTEN[soortVanCode].cijfers;
    if (cijfers.length !== eis) {
      return weiger(
        `'${tekst}' leest als een jrstatcode voor ${soortVanCode}, maar draagt ${cijfers.length} ` +
        `cijfers achter '${voorvoegsel}' in plaats van ${eis} (gemeten: ${voorbeeld(soortVanCode)})`
      );
    }
    const jaargang = Number(jaar);
    if (jaargang < JAARGANG_ONDERGRENS || jaargang > JAARGANG_BOVENGRENS) {
      return weiger(
        `jaargang ${jaargang} valt buiten het bereik van deze bron; CBS Gebiedsindelingen begint ` +
        `bij ${JAARGANG_ONDERGRENS} (gemeten)`
      );
    }
    if (soort && soort !== soortVanCode) {
      return weiger(botsingstekst(tekst, soortVanCode, soort));
    }
    return {
      ok: true, stelsel: STELSELS.CBS_JRSTATCODE, soort: soortVanCode,
      code: `${voorvoegsel}${cijfers}`, jaargang,
    };
  }

  /* 2 · statcode */
  const st = groot.match(/^(PV|GM|WK|BU)(\d+)$/);
  if (st) {
    const [, voorvoegsel, cijfers] = st;
    const soortVanCode = SOORT_PER_VOORVOEGSEL[voorvoegsel];
    const eis = SOORTEN[soortVanCode].cijfers;
    if (cijfers.length !== eis) {
      return weiger(
        `'${tekst}' draagt ${cijfers.length} cijfers achter '${voorvoegsel}' in plaats van ${eis}; ` +
        `een ${soortVanCode}statcode is ${voorbeeld(soortVanCode)}` +
        (cijfers.length < eis ? ` — '${voorvoegsel}${cijfers.padStart(eis, '0')}' is wat u mogelijk bedoelt, maar dat is uw keuze en niet de mijne` : '')
      );
    }
    if (soort && soort !== soortVanCode) {
      return weiger(botsingstekst(tekst, soortVanCode, soort));
    }
    return { ok: true, stelsel: STELSELS.CBS_STATCODE, soort: soortVanCode, code: `${voorvoegsel}${cijfers}`, jaargang: null };
  }

  /* 3 · een voorvoegsel zonder cijfers is geen code, ook al lijkt het op een
     landcode van twee letters */
  if (SOORT_PER_VOORVOEGSEL[groot]) {
    return weiger(`'${tekst}' is het voorvoegsel van een ${SOORT_PER_VOORVOEGSEL[groot]}code, niet een code`);
  }

  /* 4 · landcode */
  if (/^[A-Z]{2}$/.test(groot)) {
    if (!LANDEN[groot]) {
      return weiger(
        `'${groot}' leest als een ISO-landcode, maar deze laag kent alleen ${Object.keys(LANDEN).join(', ')}; ` +
        'voor een ander land is in deze repo geen gebiedsbron gemeten'
      );
    }
    if (soort && soort !== 'land') return weiger(botsingstekst(tekst, 'land', soort));
    return { ok: true, stelsel: STELSELS.ISO_3166_1_ALFA2, soort: 'land', code: groot, jaargang: null };
  }

  /* 5 · kale cijfers. Hier wordt geweigerd, en dat is het hele punt. */
  if (/^\d+$/.test(tekst)) {
    if (!soort) {
      /* DE KANDIDATENLIJST IS VORMBEWUST EN GEEN VASTE LIJST, en dat is sinds
         §14's tien soorten nodig. Vier stelsels sleutelen met kale cijfers, en
         zij overlappen gedeeltelijk:
           gemeente          vier cijfers, MET voorloopnul toegestaan
           bedrijventerrein  1 tot 9 cijfers, nooit een voorloopnul
           woonplaats        vier cijfers, nooit een voorloopnul (1000–3636)
           postcodegebied    vier cijfers, nooit een voorloopnul (vanaf 1000)
           vastgoedobject    exact 16 cijfers
         Een vaste lijst zou bij '0202' twee soorten noemen waarvan één
         onmogelijk is (een RIN draagt geen voorloopnul) en bij '1690' er twee
         verzwijgen. Beide zijn een onjuist antwoord op dezelfde vraag.
         DE WEIGERING ZELF BLIJFT ONVOORWAARDELIJK: ook wanneer er maar één
         soort past, wordt hier niet gekozen. Deze laag raadt niet. */
      const kandidaten = kandidaatSoortenVoorCijfers(tekst);
      return weiger(
        `'${tekst}' is een kale cijfercode en past zonder soort op geen enkel stelsel met zekerheid. `
        + `Op deze VORM passen: ${kandidaten.join(', ') || 'geen van de bekende stelsels'}. `
        + 'Gemeten: 1.100 IBIS-RIN-waarden zijn vier cijfers lang en 20 daarvan zijn óók een geldige '
        + 'gemeentecode; en 82 van de 2.503 BAG-woonplaatscodes zijn op vier tekens óók een geldige '
        + 'gemeentecode. Geef de soort mee; ik raad niet.',
        { kandidaat_soorten: kandidaten }
      );
    }
    if (soort === 'gemeente') {
      if (!/^\d{4}$/.test(tekst)) {
        return weiger(
          `'${tekst}' is geen kale gemeentecode: die draagt altijd vier tekens met voorloopnul ` +
          `(gemeten: GM0014 tot GM1992 in jaargang 2026)` +
          (tekst.length < 4 ? `. '${tekst.padStart(4, '0')}' is wat u mogelijk bedoelt; vul dat zelf in.` : '')
        );
      }
      return { ok: true, stelsel: STELSELS.GEMEENTECODE_KAAL, soort: 'gemeente', code: tekst, jaargang: null };
    }
    if (soort === 'bedrijventerrein') {
      if (/^0/.test(tekst)) {
        return weiger(
          `'${tekst}' begint met een nul en is daarom geen IBIS-RIN; gemeten in ` +
          'data/bewijs/bedrijventerreinen.json: geen van de 3.646 RIN-waarden draagt een voorloopnul'
        );
      }
      return { ok: true, stelsel: STELSELS.IBIS_RIN, soort: 'bedrijventerrein', code: tekst, jaargang: null };
    }
    return weiger(
      `voor ${soort} gebruikt deze repo uitsluitend de CBS-statcode ` +
      `(${voorbeeld(soort)}); een kale cijfercode voor deze soort is hier niet gemeten`
    );
  }

  return weiger(`'${tekst}' past op geen van de stelsels die deze repo gebruikt: ${Object.values(STELSELS).join(', ')}`);
}

/* ============================================================================
   DE VIJF HERKENNERS VAN §14, ELK MET DE MEETWAARDE DIE HEM BEGRENST
   ----------------------------------------------------------------------------
   Zij zijn klein en zij weigeren meer dan zij toestaan. Dat is dezelfde keuze
   als bij `naarKaleGemeentecode()`: een code die niet past, is geen code die
   je bijsnijdt.
   ========================================================================== */

/** Vier cijfers, nooit een voorloopnul. Gemeten bereik 1000–3636. */
function herkenWoonplaats(tekst) {
  if (!/^\d{4}$/.test(tekst)) {
    return weiger(
      `'${tekst}' is geen BAG-woonplaatscode: die draagt exact vier cijfers. Gemeten op de PDOK `
      + 'Locatieserver: 2.503 woonplaatsen, alle vier cijfers, bereik 1000 tot 3636',
    );
  }
  if (/^0/.test(tekst)) {
    return weiger(
      `'${tekst}' begint met een nul en is daarom geen BAG-woonplaatscode; gemeten: geen van de `
      + '2.503 woonplaatscodes draagt een voorloopnul. Een viercijferige code MET voorloopnul is in '
      + 'deze repo een GEMEENTEcode — vraag daar expliciet om',
    );
  }
  return { ok: true, stelsel: STELSELS.BAG_WOONPLAATS, soort: 'woonplaats', code: tekst, jaargang: null };
}

/** PC4 (vier cijfers) of PC6 (vier cijfers plus twee hoofdletters). */
function herkenPostcodegebied(groot) {
  if (/^[1-9]\d{3}$/.test(groot)) {
    return { ok: true, stelsel: STELSELS.NL_POSTCODE_PC4, soort: 'postcodegebied', code: groot, jaargang: null };
  }
  if (/^[1-9]\d{3}[A-Z]{2}$/.test(groot)) {
    return { ok: true, stelsel: STELSELS.NL_POSTCODE_PC6, soort: 'postcodegebied', code: groot, jaargang: null };
  }
  return weiger(
    `'${groot}' is geen Nederlands postcodegebied. Gemeten op de PDOK Locatieserver: 474.676 `
    + "PC6-gebieden, geschreven als vier cijfers plus twee hoofdletters zonder spatie ('6821AB'); "
    + "het PC4-gebied is de eerste vier cijfers ('6821'). Postcodes beginnen bij 1000, dus een "
    + 'voorloopnul bestaat niet',
  );
}

/** Een van de zes gemeten netbeheerderscodes. Een onbekende wordt geweigerd. */
function herkenNetgebied(tekst) {
  const treffer = NETBEHEERDERCODES.find((c) => c.toLowerCase() === tekst.toLowerCase());
  if (!treffer) {
    return weiger(
      `'${tekst}' is geen gemeten netbeheerdercode. De WFS-laag `
      + 'mijnaansluiting_open:netbeheergebieden_elektriciteit levert er zes, gemeten op 5 december '
      + `2026: ${NETBEHEERDERCODES.join(', ')}. Een netgebied dat de bron niet kent, bestaat hier `
      + 'niet; wij verzinnen er geen',
    );
  }
  /* De code wordt teruggegeven zoals de BRON hem schrijft en niet zoals de
     aanroeper hem typte: '002liander' is de code van de aanroeper, '002Liander'
     die van het register, en een sleutel die per aanroeper verschilt is geen
     sleutel. */
  return { ok: true, stelsel: STELSELS.MIJNAANSLUITING_NETBEHEERDERCODE, soort: 'netgebied', code: treffer, jaargang: null };
}

/**
 * Een gebiedsidentificatie van de Capaciteitskaart.
 *
 * GEEN REGISTERCODE EN DAAROM EEN ANDERE REGEL.
 *
 * GEMETEN OP 5 DECEMBER 2026 over alle 106 meegecommitte brondatarijen
 * (scripts/rapport/capaciteit/test/data/congestie_pc6.fixture.csv, letterlijk
 * uit de export van de Capaciteitskaart):
 *
 *   voedingsgebied_id  8 verschillende: 'GO', 'AMLU', 'ESDV', 'TRBK', 'WW',
 *                      'CM19/30', 'CM43', 'TH002_10'
 *   tennet_id          'Station Goor 110 kV' tot 'Station Enschede
 *                      Vechtstraat 110 kV', plus ' Kleihoogt' MET een
 *                      voorloopspatie
 *   lengte             2 tot 35 tekens
 *   tekens buiten      exact twee: de SCHUINE STREEP en de SPATIE
 *   [A-Za-z0-9_-]
 *
 * DIE EERSTE METING HEEFT DEZE FUNCTIE VERANDERD. Zij weigerde eerst de
 * schuine streep als padscheider, en daarmee weigerde zij 'CM19/30' — een
 * identificatie die werkelijk in de brondata staat. Een laag die echte
 * brongegevens weigert omdat zij op een pad lijken, lost het padprobleem op de
 * verkeerde plaats op: `padVan()` in gebiedsprofielen/opslag.mjs eist
 * [A-Za-z0-9_-] en houdt het daar tegen, en `bestandsnaamveilig` hieronder
 * zegt het van tevoren. Wat hier wél wordt geweigerd, is een stuurcode of een
 * onzichtbaar teken: dat is geen identificatie van deze bron en wel een
 * sleutel die niemand kan zien.
 */
function herkenCongestiegebied(tekst) {
  if (tekst.length > 120) {
    return weiger(
      `deze identificatie is ${tekst.length} tekens lang; de gemeten identificaties van deze bron `
      + "zijn 2 tot 35 tekens ('GO', 'Station Enschede Vechtstraat 110 kV'). Dit is geen "
      + 'identificatie maar een tekst',
    );
  }
  /* DE SPATIE EN DE SCHUINE STREEP MOGEN HIER, want de bron levert ze — zie de
     meting hierboven. De tekens hieronder staan als ESCAPE en niet als byte,
     want een onzichtbaar teken in de broncode is precies de val die hij moet
     tegenhouden. */
  if (/[\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028\u2029\u202a-\u202e\u2060\ufeff\\]/.test(tekst)) {
    return weiger(
      'deze identificatie draagt een stuurcode, een onzichtbaar teken of een padscheider; daarmee '
      + 'is zij niet als sleutel en niet als bestandsnaam te gebruiken',
    );
  }
  return {
    ok: true, stelsel: STELSELS.CAPACITEITSKAART_GEBIED, soort: 'congestiegebied',
    code: tekst, jaargang: null,
    /* HET VERSCHIL TUSSEN EEN IDENTIFICATIE EN EEN BESTANDSNAAM REIST MEE.
       `padVan()` in gebiedsprofielen/opslag.mjs eist [A-Za-z0-9_-]; een
       TenneT-stationsnaam haalt die eis niet. Dat is geen fout van deze laag,
       maar de aanroeper moet het kunnen zien zonder het zelf na te rekenen. */
    bestandsnaamveilig: /^[A-Za-z0-9_-]{1,32}$/.test(tekst),
  };
}

/** Exact 16 cijfers. De posities 5 en 6 zijn het objecttype. */
function herkenVastgoedobject(tekst) {
  if (!/^\d{16}$/.test(tekst)) {
    return weiger(
      `'${tekst}' is geen BAG-objectidentificatie: die draagt exact 16 cijfers. Gemeten op de PDOK `
      + "BAG WFS v2_0: pand '0202100000207664', verblijfsobject '0756010000000718'"
      + (/^\d+$/.test(tekst) ? ` — deze code draagt er ${tekst.length}` : ''),
    );
  }
  const type = tekst.slice(4, 6);
  return {
    ok: true, stelsel: STELSELS.BAG_OBJECT, soort: 'vastgoedobject', code: tekst, jaargang: null,
    /* Gemeten op vijf panden en drie verblijfsobjecten: '10' is een pand en
       '01' een verblijfsobject. Een ander type is NIET gemeten en wordt dus
       ook niet benoemd — `objecttype_bekend` zegt dat erbij. */
    objecttype: type,
    objecttype_bekend: type === '10' ? 'pand' : (type === '01' ? 'verblijfsobject' : null),
  };
}

/**
 * Welke soorten passen op de VORM van een kale cijfercode?
 *
 * Dit is geen keuze maar een vormtoets, en hij bepaalt alleen de inhoud van de
 * weigering. De weigering zelf staat vast.
 */
export function kandidaatSoortenVoorCijfers(tekst) {
  const t = String(tekst);
  const uit = [];
  if (/^\d{4}$/.test(t)) uit.push('gemeente');
  if (/^[1-9]\d{0,8}$/.test(t)) uit.push('bedrijventerrein');
  if (/^[1-9]\d{3}$/.test(t)) uit.push('woonplaats', 'postcodegebied');
  if (/^\d{16}$/.test(t)) uit.push('vastgoedobject');
  return uit;
}

function voorbeeld(soort) {
  return {
    provincie: 'PV25', gemeente: 'GM0202', wijk: 'WK020216', buurt: 'BU02021682',
    land: 'NL', bedrijventerrein: '812', woonplaats: '1296', postcodegebied: '6821AB',
    netgebied: 'ENX', congestiegebied: 'GO', vastgoedobject: '0202100000207664',
  }[soort] || '?';
}

function botsingstekst(tekst, soortVanCode, gevraagd) {
  return (
    `'${tekst}' is een ${soortVanCode}code en u vraagt om een ${gevraagd}. Een ${soortVanCode}code ` +
    `is geen ${gevraagd}code; ${voorbeeld(gevraagd)} is de vorm die u zoekt`
  );
}

/**
 * Naar de CBS-statcode, het stelsel waarin de gebiedsdienst antwoordt.
 *
 * Dit is de vertaling die `engine.mjs` vandaag inline doet. Zij staat hier
 * omdat zij voor vier soorten moet werken en niet alleen voor gemeente.
 */
export function naarStatcode(ruw, { soort = null } = {}) {
  const h = herkenCode(ruw, { soort });
  if (!h.ok) return h;
  if (h.stelsel === STELSELS.CBS_STATCODE) return { ok: true, statcode: h.code, soort: h.soort, jaargang: null };
  if (h.stelsel === STELSELS.CBS_JRSTATCODE) return { ok: true, statcode: h.code, soort: h.soort, jaargang: h.jaargang };
  if (h.stelsel === STELSELS.GEMEENTECODE_KAAL) {
    return { ok: true, statcode: `GM${h.code}`, soort: 'gemeente', jaargang: null };
  }
  return weiger(
    `${h.soort} wordt in deze repo gesleuteld met ${h.stelsel} en niet met een CBS-statcode; ` +
    'CBS Gebiedsindelingen kent deze soort niet'
  );
}

/**
 * Naar de kale gemeentecode, het stelsel waarin alle eigen registers rekenen.
 *
 * Weigert een wijk-, buurt-, provincie- of terreincode in plaats van er vier
 * cijfers uit te snijden: `'WK020216'.slice(2, 6)` geeft '0202' en dat is
 * precies de stille fout die deze laag moet voorkomen.
 */
export function naarKaleGemeentecode(ruw) {
  const h = herkenCode(ruw, { soort: null });
  if (!h.ok) {
    /* Een kale vier-cijfercode is zonder soort geweigerd, maar wie expliciet om
       een GEMEENTEcode vraagt, hééft de soort gegeven. */
    const alsGemeente = herkenCode(ruw, { soort: 'gemeente' });
    if (alsGemeente.ok) return { ok: true, gemeentecode: alsGemeente.code, jaargang: null };
    return h;
  }
  if (h.soort !== 'gemeente') {
    return weiger(
      `'${String(ruw).trim()}' hoort bij een ${h.soort} en niet bij een gemeente; ` +
      (h.soort === 'wijk' || h.soort === 'buurt'
        ? `de gemeente van deze code is '${h.code.replace(/^(WK|BU)/, '').slice(0, 4)}' — vraag daar expliciet om via gemeenteUitStatcode()`
        : 'een gemeentecode is hieruit niet af te leiden')
    );
  }
  if (h.stelsel === STELSELS.GEMEENTECODE_KAAL) return { ok: true, gemeentecode: h.code, jaargang: null };
  return { ok: true, gemeentecode: h.code.slice(2), jaargang: h.jaargang ?? null };
}

/**
 * De gemeente waarin een wijk- of buurtcode ligt, uit de code zelf.
 *
 * GEMETEN, 30 november 2026, op één punt in Arnhem (RD 190400, 442400) in
 * jaargang 2025: buurt BU02021682 'Malburgen-West', wijk WK020216
 * 'Malburgen-West', gemeente GM0202 'Arnhem'. De buurtcode draagt de wijkcode
 * en de wijkcode draagt de gemeentecode; dat is op dit gemeten geval te zien
 * en het is de documenteerde opbouw van het CBS.
 */
export function gemeenteUitStatcode(ruw) {
  const h = herkenCode(ruw, { soort: null });
  if (!h.ok) return h;
  if (h.soort === 'gemeente') return { ok: true, statcode: h.stelsel === STELSELS.GEMEENTECODE_KAAL ? `GM${h.code}` : h.code };
  if (h.soort === 'wijk' || h.soort === 'buurt') {
    return { ok: true, statcode: `GM${h.code.slice(2, 6)}` };
  }
  return weiger(`uit een ${h.soort}code is geen gemeente af te leiden`);
}

/** De wijk waarin een buurtcode ligt, uit de code zelf. */
export function wijkUitStatcode(ruw) {
  const h = herkenCode(ruw, { soort: null });
  if (!h.ok) return h;
  if (h.soort === 'wijk') return { ok: true, statcode: h.code };
  if (h.soort === 'buurt') return { ok: true, statcode: `WK${h.code.slice(2, 8)}` };
  return weiger(`uit een ${h.soort}code is geen wijk af te leiden`);
}

/** Splitst een jrstatcode in jaargang en statcode; weigert een statcode zonder jaar. */
export function splitsJrStatcode(ruw) {
  const h = herkenCode(ruw, { soort: null });
  if (!h.ok) return h;
  if (h.stelsel !== STELSELS.CBS_JRSTATCODE) {
    return weiger(`'${String(ruw).trim()}' draagt geen jaargang; een jrstatcode ziet uit als 2026GM0202`);
  }
  return { ok: true, jaargang: h.jaargang, statcode: h.code, soort: h.soort };
}

/** Bouwt een jrstatcode. Weigert een jaargang die de dienst niet kan hebben. */
export function maakJrStatcode(ruw, jaargang, { soort = null } = {}) {
  const s = naarStatcode(ruw, { soort });
  if (!s.ok) return s;
  const jr = Number(jaargang);
  if (!Number.isInteger(jr) || jr < JAARGANG_ONDERGRENS || jr > JAARGANG_BOVENGRENS) {
    return weiger(
      `'${jaargang}' is geen jaargang die deze bron kan dragen; CBS Gebiedsindelingen begint bij ` +
      `${JAARGANG_ONDERGRENS} (gemeten)`
    );
  }
  return { ok: true, jrstatcode: `${jr}${s.statcode}`, jaargang: jr, statcode: s.statcode, soort: s.soort };
}
