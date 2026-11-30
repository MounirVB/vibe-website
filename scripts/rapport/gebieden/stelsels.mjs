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
   ========================================================================== */

/** De codestelsels die deze repo werkelijk gebruikt. */
export const STELSELS = {
  CBS_STATCODE: 'CBS_STATCODE',
  CBS_JRSTATCODE: 'CBS_JRSTATCODE',
  GEMEENTECODE_KAAL: 'GEMEENTECODE_KAAL',
  IBIS_RIN: 'IBIS_RIN',
  ISO_3166_1_ALFA2: 'ISO_3166_1_ALFA2',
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
};

/** Soort per CBS-voorvoegsel; de enige richting die zonder context klopt. */
export const SOORT_PER_VOORVOEGSEL = { PV: 'provincie', GM: 'gemeente', WK: 'wijk', BU: 'buurt' };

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
  /* Geen ruimte voor opmaak: 'GM 0202', 'gm-0202' en '0202 ' zijn geen codes
     uit een register maar typwerk, en wie ze stil opschoont, schoont ook
     'GM0202/GM0203' stil op. Trimmen doen wij hierboven, de rest niet. */
  if (/[\s/,;]/.test(tekst)) {
    return weiger(`'${tekst}' draagt een scheidingsteken; een code uit een register doet dat niet`);
  }

  const groot = tekst.toUpperCase();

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
      return weiger(
        `'${tekst}' is een kale cijfercode en past op meer dan één stelsel: een gemeentecode ` +
        "(vier tekens, zoals '0202' in data/geo/gemeenten.json) en een IBIS-RIN van een " +
        'bedrijventerrein. Gemeten: 1.100 RIN-waarden zijn vier cijfers lang en 20 daarvan zijn ' +
        'óók een geldige gemeentecode. Geef de soort mee; ik raad niet.',
        { kandidaat_soorten: ['gemeente', 'bedrijventerrein'] }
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

function voorbeeld(soort) {
  return { provincie: 'PV25', gemeente: 'GM0202', wijk: 'WK020216', buurt: 'BU02021682', land: 'NL', bedrijventerrein: '812' }[soort] || '?';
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
