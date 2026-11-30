/* ============================================================================
   GEBIEDEN · HISTORIE — EEN VERLOPEN JAARGANG IS GEEN OPGEHEVEN GEBIED
   ----------------------------------------------------------------------------
   AREA-04. Deze laag maakt één onderscheid dat de bron zelf niet maakt, en dat
   onderscheid is de hele reden dat zij bestaat.

   ────────────────────── GEMETEN OP 30 NOVEMBER 2026 ────────────────────────
   1. ELKE JAARGANG DRAAGT EEN EINDDATUM VAN 31 DECEMBER VAN DAT JAAR. Gemeten
      op GM0202 Arnhem, drie jaargangen op één dag:
          jaarcode 2024 → startdatum 2024-01-01, einddatum 2024-12-31
          jaarcode 2025 → startdatum 2025-01-01, einddatum 2025-12-31
          jaarcode 2026 → startdatum 2026-01-01, einddatum 2026-12-31
      Hetzelfde patroon bij PV25 Gelderland (2025, 2026), bij WK020216 en bij
      BU02021682 (2025). Arnhem is niet opgeheven; de JAARGANG is afgesloten.

      De adapter meldt daarom vandaag voor GM0202 met jaarcode 2025 én 2024:
      "is dus een opgeheven of gewijzigd gebied". Dat is als waarschuwing
      juist — die indeling mag niet als huidig in een rapport — maar als
      diagnose onvolledig. Daarom twee verschillende uitkomsten hieronder.

   2. OPHEFFING IS AFWEZIGHEID IN EEN LATERE JAARGANG, en niets anders.
      Gemeten tussen jaargang 2016 en 2026: 390 gemeenten tegen 342, 66 codes
      verdwenen, 18 codes nieuw. GM0003 Appingedam zit in 2016 en NIET in 2026
      — dat is het bewijs van opheffing. Voor GM0202 Arnhem bestaat dat bewijs
      niet: die staat in 2024, 2025 én 2026.
      Tussen jaargang 2024 en 2026 is er GEEN enkele mutatie: dezelfde 342
      codes en dezelfde 342 namen.

   3. NAMEN ZIJN NIET STABIEL, CODES WEL. Gemeten tussen 2016 en 2026 kregen
      ZEVEN gemeenten een andere naam bij een ongewijzigde code, waaronder
      GM0164 'Hengelo' → 'Hengelo (O.)' en GM0888 'Beek' → 'Beek (L.)'. Een
      rapport dat op naam sleutelt, verliest die zeven stil.

      `vergelijkJaargangen()` meldt er ZES, en dat is geen fout maar een
      definitie: de zevende is GM0820 'Nuenen. Gerwen en Nederwetten' →
      'Nuenen, Gerwen en Nederwetten', waar alleen een punt een komma werd. Op
      de platte vorm (zonder leestekens) is dat dezelfde naam, en zo wordt hij
      hier ook vergeleken — anders zou elke leestekencorrectie bij de bron als
      een naamswijziging in een rapport belanden.

   4. DE BRON DRAAGT GEEN OPVOLGER. De kenmerken per feature zijn exact
      einddatum, id, jaarcode, jrstatcode, rubriek, startdatum, statcode,
      statnaam. Er is geen 'opgevolgd_door'. De opvolger is daarom AFGELEID,
      en wel zo: neem het labelpunt van het oude gebied en vraag welk gebied
      er in de nieuwe jaargang op dat punt ligt. Gemeten, met jaargang 2016 →
      2026 en labelpunten uit `gemeente_labelpoint` in RD:
          GM0003 Appingedam    → GM1979 Eemsdelta
          GM0007 Bellingwedde  → GM1950 Westerwolde
          GM0005 Bedum         → GM1966 Het Hogeland
      ÉÉN PUNT LEVERT ÉÉN OPVOLGER. Een gemeente die over meer dan één
      opvolger is verdeeld, is hiermee niet te zien; dat voorbehoud reist mee
      in het antwoord en mag niet worden weggelaten.
   ========================================================================== */
import { HERKOMST, STATUS } from '../bronnen.mjs';
import { SOORTEN, herkenCode, JAARGANG_ONDERGRENS } from './stelsels.mjs';
import { plat } from './entiteiten.mjs';

export const GELDIGHEID = {
  LOPEND: 'LOPEND',
  JAARGANG_AFGESLOTEN: 'JAARGANG_AFGESLOTEN',
  OPGEHEVEN: 'OPGEHEVEN',
  ONBEKEND: 'ONBEKEND',
};

export const LABELPUNT_COLLECTIES = {
  provincie: 'provincie_labelpoint',
  gemeente: 'gemeente_labelpoint',
  wijk: 'wijk_labelpoint',
  buurt: 'buurt_labelpoint',
};

const BASIS = 'https://api.pdok.nl/cbs/gebiedsindelingen/ogc/v1';
const RD_URI = 'http://www.opengis.net/def/crs/EPSG/0/28992';

/**
 * De URL van de labelpunten van een rubriek en jaargang.
 *
 * Deze laag haalt zelf niets op — het netwerk zit in de adapter, en één plek
 * met een timeout en een retry is genoeg. Wat hier staat is de URL die in de
 * meting is gebruikt, zodat de aanroeper hem niet hoeft te raden.
 * Gemeten: `gemeente_labelpoint?jaarcode=2016&limit=1000` geeft 390 punten,
 * en het punt van GM0003 is RD [252204, 593329].
 */
export function labelpuntUrl({ soort, jaargang, limiet = 1000, stelsel = 'RD' }) {
  const collectie = LABELPUNT_COLLECTIES[soort];
  if (!collectie) return { ok: false, waarom: `voor ${soort} bestaat geen labelpuntcollectie bij deze dienst` };
  const crs = stelsel === 'RD' ? `&crs=${encodeURIComponent(RD_URI)}` : '';
  return {
    ok: true,
    url: `${BASIS}/collections/${collectie}/items?jaarcode=${Number(jaargang)}&limit=${Number(limiet)}&f=json${crs}`,
    collectie,
  };
}

/** Labelpunten uit een FeatureCollection: statcode → [x, y]. */
export function labelpuntenUitFeatures(features) {
  const op = new Map();
  for (const f of features || []) {
    const code = f?.properties?.statcode;
    const c = f?.geometry?.coordinates;
    if (code && Array.isArray(c) && c.length >= 2 && c.every((n) => Number.isFinite(Number(n)))) {
      op.set(code, [Number(c[0]), Number(c[1])]);
    }
  }
  return op;
}

/**
 * Wat betekent de geldigheid van dit gebied vandaag?
 *
 * @param {object} gebiedOfKenmerken  een entiteit of de ruwe kenmerken
 * @param {object} [opties]
 * @param {Date}   [opties.nu]
 * @param {number} [opties.jaargangNu]        de jaargang die nu geldt
 * @param {Set|Array} [opties.codesInJaargangNu]  de codes van die jaargang —
 *        het ENIGE bewijs waarmee 'opgeheven' mag worden gezegd
 */
export function beoordeelGeldigheid(gebiedOfKenmerken, {
  nu = new Date(), jaargangNu = null, codesInJaargangNu = null,
} = {}) {
  const g = gebiedOfKenmerken || {};
  const code = g.identificatie || g.statcode || null;
  const van = g.geldigheid?.van ?? g.startdatum ?? null;
  const tot = g.geldigheid?.tot ?? g.einddatum ?? null;
  const jaargang = g.jaargang ?? g.jaarcode ?? null;

  if (!code) {
    return { status: GELDIGHEID.ONBEKEND, waarom: 'zonder identificatie is er niets te beoordelen' };
  }
  const codes = codesInJaargangNu
    ? (codesInJaargangNu instanceof Set ? codesInJaargangNu : new Set(codesInJaargangNu))
    : null;

  /* Het bewijs van opheffing komt ALTIJD uit een latere jaargang en nooit uit
     een datum. Dit staat vóór de datumtoets, want het is het hardere bewijs. */
  if (codes) {
    if (codes.has(code)) {
      const zelfdeJaargang = jaargangNu !== null && Number(jaargang) === Number(jaargangNu);
      return {
        status: zelfdeJaargang ? GELDIGHEID.LOPEND : GELDIGHEID.JAARGANG_AFGESLOTEN,
        bestaat_nog: true,
        jaargang, jaargang_nu: jaargangNu,
        waarom: zelfdeJaargang
          ? null
          : `${code} bestaat in jaargang ${jaargangNu} nog, maar deze gegevens komen uit jaargang ` +
            `${jaargang}. Vraag de lopende jaargang op; dit is geen opheffing.`,
        opheffing_bewezen: false,
      };
    }
    return {
      status: GELDIGHEID.OPGEHEVEN,
      bestaat_nog: false,
      jaargang, jaargang_nu: jaargangNu,
      opheffing_bewezen: true,
      waarom:
        `${code} staat niet in de ${codes.size} codes van jaargang ${jaargangNu} en bestaat daar dus ` +
        'niet meer. Dat is het bewijs van een opheffing of herindeling; de einddatum van een ' +
        'jaargang is dat niet.',
    };
  }

  /* Zonder een latere jaargang kan er GEEN opheffing worden vastgesteld. Wat
     dan rest is de datum, en die zegt alleen iets over de jaargang. */
  if (!tot) {
    return {
      status: GELDIGHEID.ONBEKEND,
      waarom: `${code} draagt geen einddatum; zonder einddatum en zonder latere jaargang is de geldigheid niet te beoordelen`,
      opheffing_bewezen: false,
    };
  }
  const d = new Date(tot);
  if (Number.isNaN(d.getTime())) {
    return { status: GELDIGHEID.ONBEKEND, waarom: `'${tot}' is geen leesbare einddatum`, opheffing_bewezen: false };
  }
  if (d.getTime() >= nu.getTime()) {
    return {
      status: GELDIGHEID.LOPEND, bestaat_nog: true, jaargang,
      waarom: null, opheffing_bewezen: false, geldig_tot: tot, geldig_van: van,
    };
  }
  return {
    status: GELDIGHEID.JAARGANG_AFGESLOTEN,
    bestaat_nog: null,
    jaargang,
    geldig_tot: tot,
    opheffing_bewezen: false,
    waarom:
      `jaargang ${jaargang ?? '(onbekend)'} van ${code} is afgesloten op ${tot}. Dat is de einddatum ` +
      'van DE JAARGANG en niet van het gebied: gemeten op GM0202 Arnhem dragen de jaargangen 2024, ' +
      '2025 en 2026 elk een einddatum van 31 december van dat jaar, terwijl Arnhem in alle drie ' +
      'bestaat. Of dit gebied is opgeheven, is alleen te zeggen door de codes van de lopende ' +
      'jaargang erbij te halen (`codesInJaargangNu`).',
  };
}

/**
 * Twee jaargangen naast elkaar. Puur; de lijsten komen van de aanroeper.
 *
 * `verdwenen` is de enige lijst waaruit een opheffing volgt, en `toegevoegd`
 * de enige waaruit een nieuw gebied volgt. `naam_gewijzigd` is apart, want een
 * andere naam bij dezelfde code is géén nieuw gebied — gemeten: zeven
 * gemeenten tussen 2016 en 2026.
 */
export function vergelijkJaargangen(oud, nieuw) {
  const mk = (lijst) => {
    const op = new Map();
    for (const r of lijst || []) {
      const code = r?.statcode || r?.identificatie;
      if (!code) continue;
      op.set(code, r?.statnaam || r?.naam || null);
    }
    return op;
  };
  const a = mk(oud);
  const b = mk(nieuw);
  const verdwenen = [];
  const toegevoegd = [];
  const naam_gewijzigd = [];
  const ongewijzigd = [];
  for (const [code, naam] of a) {
    if (!b.has(code)) { verdwenen.push({ identificatie: code, naam }); continue; }
    const nieuwenaam = b.get(code);
    if (plat(naam) !== plat(nieuwenaam)) naam_gewijzigd.push({ identificatie: code, van: naam, naar: nieuwenaam });
    else ongewijzigd.push({ identificatie: code, naam });
  }
  for (const [code, naam] of b) if (!a.has(code)) toegevoegd.push({ identificatie: code, naam });
  return {
    aantallen: { oud: a.size, nieuw: b.size, verdwenen: verdwenen.length, toegevoegd: toegevoegd.length, naam_gewijzigd: naam_gewijzigd.length, ongewijzigd: ongewijzigd.length },
    verdwenen, toegevoegd, naam_gewijzigd, ongewijzigd,
    voorbehoud:
      'Verdwenen betekent: deze code zit niet in de nieuwe jaargang. Waar het gebied naartoe is ' +
      'gegaan, staat NIET in deze bron en moet worden afgeleid — zie leidOpvolgerAf().',
  };
}

/**
 * De levensloop van één code over meerdere jaargangen.
 *
 * @param {string} ruweCode
 * @param {object} jaargangen  { 2016: [kenmerken...], 2026: [...] }
 */
export function historieVanCode(ruweCode, jaargangen = {}) {
  const h = herkenCode(ruweCode, { soort: null });
  if (!h.ok) return { ok: false, waarom: h.waarom };
  const jaren = Object.keys(jaargangen)
    .map(Number).filter((j) => Number.isInteger(j) && j >= JAARGANG_ONDERGRENS)
    .sort((x, y) => x - y);
  if (!jaren.length) return { ok: false, waarom: 'er zijn geen jaargangen meegegeven om in te kijken' };

  const per_jaargang = [];
  for (const jr of jaren) {
    const lijst = jaargangen[jr] || jaargangen[String(jr)] || [];
    const treffer = lijst.find((r) => (r?.statcode || r?.identificatie) === h.code) || null;
    per_jaargang.push({
      jaargang: jr,
      aanwezig: Boolean(treffer),
      naam: treffer ? (treffer.statnaam || treffer.naam || null) : null,
      geldig_tot: treffer ? (treffer.einddatum || treffer.geldigheid?.tot || null) : null,
    });
  }
  const aanwezig = per_jaargang.filter((p) => p.aanwezig);
  if (!aanwezig.length) {
    return {
      ok: true, identificatie: h.code, soort: h.soort, per_jaargang,
      status: GELDIGHEID.ONBEKEND,
      waarom: `${h.code} komt in geen van de meegegeven jaargangen (${jaren.join(', ')}) voor`,
    };
  }
  const eerste = aanwezig[0];
  const laatste = aanwezig.at(-1);
  const laatsteJaargang = jaren.at(-1);
  const namen = [...new Set(aanwezig.map((p) => p.naam).filter(Boolean))];
  const status = laatste.jaargang === laatsteJaargang ? GELDIGHEID.LOPEND : GELDIGHEID.OPGEHEVEN;
  return {
    ok: true,
    identificatie: h.code,
    soort: h.soort,
    per_jaargang,
    eerst_gezien: eerste.jaargang,
    laatst_gezien: laatste.jaargang,
    namen,
    naam_gewijzigd: namen.length > 1,
    status,
    waarom: status === GELDIGHEID.OPGEHEVEN
      ? `${h.code} is voor het laatst gezien in jaargang ${laatste.jaargang} en staat niet in ` +
        `jaargang ${laatsteJaargang}; dat is een opheffing of herindeling`
      : null,
    herkomst: HERKOMST.VASTGESTELD_FEIT,
  };
}

/**
 * Wat kwam er in de plaats van dit gebied?
 *
 * AFGELEID, en dat staat ook in het antwoord. De bron draagt geen opvolger
 * (gemeten: geen 'opgevolgd_door' in de kenmerken), dus wordt er gevraagd welk
 * gebied er vandaag op het labelpunt van het oude gebied ligt.
 *
 * @param {object} opties
 * @param {object} opties.gebiedOud      entiteit of {soort, identificatie, naam}
 * @param {number[]} opties.punt         een punt dat IN het oude gebied ligt
 * @param {number} opties.jaargangNieuw
 * @param {function} opties.zoeker       de CBS-adapter `gebied()`
 */
export async function leidOpvolgerAf({
  gebiedOud, punt, stelsel = 'RD', jaargangNieuw, zoeker,
} = {}) {
  const soort = gebiedOud?.soort;
  if (!SOORTEN[soort]) return { ok: false, waarom: 'het oude gebied draagt geen bekende soort' };
  if (!gebiedOud?.identificatie) return { ok: false, waarom: 'het oude gebied draagt geen identificatie' };
  if (!Array.isArray(punt) || punt.length !== 2 || !punt.every((n) => Number.isFinite(Number(n)))) {
    return {
      ok: false,
      waarom:
        'een opvolger is alleen af te leiden met een punt dat in het oude gebied ligt. Gebruik het ' +
        'labelpunt van de oude jaargang (zie labelpuntUrl()); het middelpunt van een bbox kan ' +
        'buiten een gebied vallen en levert dan de verkeerde opvolger.',
    };
  }
  if (typeof zoeker !== 'function') return { ok: false, waarom: 'er is geen zoeker meegegeven' };

  const a = await zoeker({ rubriek: soort, punt, stelsel, jaarcode: jaargangNieuw });
  if (a?.status === STATUS.FOUT) {
    return { ok: false, status: STATUS.FOUT, waarom: `de bron gaf een storing: ${a.waarom}` };
  }
  if (a?.status !== STATUS.GEMETEN || !a.waarde?.identificatie) {
    return {
      ok: false, status: a?.status || STATUS.ONBEKEND,
      waarom:
        `in jaargang ${jaargangNieuw} ligt op dat punt geen ${soort} die deze dienst kent` +
        (a?.waarom ? ` (${a.waarom})` : ''),
    };
  }
  const nieuweCode = a.waarde.identificatie;
  if (nieuweCode === gebiedOud.identificatie) {
    return {
      ok: true,
      opgeheven: false,
      opvolger: null,
      waarom:
        `${gebiedOud.identificatie} ligt in jaargang ${jaargangNieuw} nog op dezelfde plek onder ` +
        'dezelfde code; dit gebied is niet opgeheven',
      herkomst: HERKOMST.VASTGESTELD_FEIT,
    };
  }
  return {
    ok: true,
    opgeheven: true,
    opvolger: {
      soort, identificatie: nieuweCode, naam: a.waarde.naam || null,
      jaargang: a.waarde.jaarcode ?? jaargangNieuw,
    },
    herkomst: HERKOMST.AFGELEID,
    bron: a.bron,
    bron_url: a.bron_url,
    waarom:
      `op het punt van ${gebiedOud.naam || gebiedOud.identificatie} (${gebiedOud.identificatie}) ligt ` +
      `in jaargang ${jaargangNieuw} ${a.waarde.naam || nieuweCode} (${nieuweCode})`,
    voorbehoud:
      'AFGELEID, niet gemeten: deze bron draagt geen opvolgerverwijzing. Eén punt levert ÉÉN ' +
      'opvolger. Een gebied dat bij een herindeling over meer dan één opvolger is verdeeld, is ' +
      'hiermee niet te zien; deze uitkomst is dus "ten minste deze opvolger" en geen volledige ' +
      'herindelingshistorie.',
  };
}
