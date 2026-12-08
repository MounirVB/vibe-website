/* ============================================================================
   GEBIEDSPROFIELEN · VOORAF BEREKENDE PROFIELEN VOOR MEER DAN ÉÉN SOORT
   ----------------------------------------------------------------------------
   DATA-02 (FC §14) vraagt: "Ondersteun vooraf berekende gebiedsprofielen" voor
   TIEN entiteitssoorten. Gemeten op 5 december 2026 in deze werkboom bestonden
   zij voor ÉÉN: `data/gebiedsprofielen/gemeente` droeg 342 bestanden en er was
   geen enkele andere soortmap.

   DEZE LAAG BOUWT DE PROFIELEN DIE UIT DE 342 GEMEENTEPROFIELEN TE MAKEN ZIJN,
   en zij raakt daarvoor GEEN NETWERK. Dat is de hele reden dat zij kan bestaan:
   een gemeenteprofiel draagt een AFGEROND GETAL MET ZIJN NOEMER, en een som
   over zulke getallen is geen tweede meting maar een optelling.

   ─────────────────────── WAT ZIJ WEL EN NIET KAN BOUWEN ────────────────────
   GEMETEN PER SOORT, en de reden is per soort ANDERS. Dat onderscheid is het
   product van deze module: vier verschillende redenen vragen vier
   verschillende vervolgstappen, en één woord "nog niet" zou dat wegpoetsen.

     provincie        TE BOUWEN. data/geo/gemeenten.json draagt per gemeente
                      precies één `provinciecode`, en alle 342 gemeenten hebben
                      een profiel. Een gemeente ligt heel in haar provincie,
                      dus `mogenSamen()` laat de som door.
     netgebied        TE BOUWEN, MAAR NIET VOOR ALLE ZES. Gemeten in
                      data/bewijs/netbeheerders.json: 311 van de 342 gemeenten
                      zijn EENDUIDIG (aandeel 100 %), 21 OVERWEGEND en 10
                      VERDEELD. Alleen een gemeente met aandeel 100 % mag in de
                      som — `mogenSamen()` weigert de rest, en terecht: een
                      gemeente die voor 46,5 % bij Stedin hoort, zou anders in
                      twee netgebiedsommen voluit meedoen. Per netbeheerder
                      gemeten EENDUIDIGE gemeenten: Enexis 123, Liander 121,
                      Stedin 66, Westland Infra 1, Coteq 0, Rendo 0. Coteq en
                      Rendo krijgen dus GEEN profiel, en dat is geen fout maar
                      de meting: zij hebben geen enkele gemeente die heel in
                      hun gebied ligt.
     woonplaats       NIET TE BOUWEN UIT DEZE PROFIELEN. Een woonplaats is
                      KLEINER dan een gemeente; een som over gemeenten levert
                      haar niet. De eigen telroute bestaat wél —
                      `telVerblijfsobjecten()` in bouw.mjs haalt woonplaats
                      'Arnhem' in één aanroep van 751 B — maar dat is een
                      BOUWSTAP met netwerk en geen samenstelling, en 2.503
                      woonplaatsen is een eigen uitgave-run.
     postcodegebied   IDEM, en kleiner nog: 474.676 PC6-gebieden gemeten.
     wijk / buurt     IDEM. Bovendien geeft de wijk- en buurtroute van CBS
                      Gebiedsindelingen 1.000 features met een next-link
                      (gemeten, zie gebieden/resolutie.mjs), dus is er geen
                      goedkope landelijke lijst.
     vastgoedobject   EEN PROFIEL PER PAND BESTAAT NIET. Een gebiedsprofiel is
                      een telling MET EEN NOEMER over objecten in een gebied;
                      voor één object is die noemer 1 en zegt elk aandeel
                      100 %. Dat is geen profiel maar een objectrecord, en dat
                      hoort in de rapportageketen en niet in deze map.
     congestiegebied  DE GEGEVENS ZIJN ER NIET. De capaciteitsvoorraad staat in
                      `.sync/` (genegeerd) en is in deze werkboom AFWEZIG;
                      alle vier de kanalen van de bron gaven op 5 december 2026
                      HTTP 401. Zonder de postcode-naar-gebiedkoppeling is er
                      geen ledenlijst om over te sommeren. Zie DATA-04.
     bedrijventerrein TE BOUWEN UIT EEN ANDER REGISTER en niet uit deze
                      profielen: data/bewijs/bedrijventerreinen.json draagt
                      3.646 terreinen met hun hectares. Dat is een
                      REGISTERafleiding per terrein en geen som over gemeenten;
                      `veldenUitMetingen()` draagt die velden al
                      (`terreinen`-blok). 3.646 bestanden in de repository is
                      een eigen afweging die deze module niet neemt.

   ──────────────────────── WAT ER GELEEND WORDT, EN WAAROM ──────────────────
   Deze module schrijft GEEN eigen optelregel en GEEN eigen overlaptoets.

     `voegProfielenSamen()`  uit profiel.mjs — de som zelf, inclusief de lijst
                             van wat NIET is samengevoegd (de verdelingen) en
                             het voorbehoud over geometrie.
     `mogenSamen()`          via die functie — de drie weigeringsgronden,
                             waaronder het netgebiedgeval (`aandeelVan`).
     `maakGebiedsprofiel()`  uit profiel.mjs — het profiel en zijn dekking.
     `bewaar()` / `bewaarIndex()` uit opslag.mjs — het pad en de index.

   WAT DEZE MODULE ZELF DOET, is precies één ding dat nergens anders staat: de
   uitkomst van `voegProfielenSamen()` (een VLAKKE metingvorm per veldsleutel)
   omzetten naar de GENESTE invoervorm die `maakGebiedsprofiel()` verwacht. Die
   twee vormen zijn verschillend en dat was tot nu toe niet zichtbaar, want er
   was geen enkele aanroeper die de ene in de andere stopte — `voegProfielen-
   Samen()` had buiten de toetsen geen gebruiker.
   ========================================================================== */
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { maakGebied } from '../gebieden/entiteiten.mjs';
import { SOORTEN_FC14 } from '../gebieden/stelsels.mjs';
import { voegProfielenSamen, maakGebiedsprofiel } from './profiel.mjs';
import { lees, bewaar, STANDAARDMAP } from './opslag.mjs';

/* ============================================================================
   DE SOORTEN DIE DEZE MODULE KAN SAMENSTELLEN, met hun ledenbron
   ========================================================================== */
export const SAMENSTELBAAR = Object.freeze(['provincie', 'netgebied']);

/**
 * Waarom een soort van §14 GEEN samengesteld profiel krijgt.
 *
 * DIT IS EEN WAARDE EN GEEN COMMENTAAR. Een poort of een verslag moet de reden
 * kunnen lezen zonder dit bestand te openen, en een reden in een comment is
 * geen reden die een meting kan noemen.
 */
export const NIET_SAMENSTELBAAR = Object.freeze({
  woonplaats: {
    soort: 'KLEINER_DAN_HET_LID',
    waarom:
      'een woonplaats is kleiner dan een gemeente; een som over gemeenteprofielen levert haar '
      + 'niet. De eigen telroute bestaat wel (telVerblijfsobjecten() haalt woonplaats Arnhem in '
      + 'één aanroep van 751 B), maar dat is een bouwstap met netwerk over 2.503 woonplaatsen.',
  },
  postcodegebied: {
    soort: 'KLEINER_DAN_HET_LID',
    waarom:
      'idem, en kleiner: gemeten 474.676 PC6-gebieden op de PDOK Locatieserver. Een som over '
      + 'gemeenten levert geen postcodegebied.',
  },
  wijk: {
    soort: 'KLEINER_DAN_HET_LID',
    waarom:
      'idem: een wijk is kleiner dan een gemeente en komt niet uit een som over '
      + 'gemeenteprofielen. ZIJ IS WEL TE BOUWEN, met een eigen meetroute: '
      + '`node scripts/rapport/gebiedsprofielen/cli.mjs --wijken <gemeentecodes>`. '
      + 'OP 6 DECEMBER 2026 IS DE OUDE REDEN SCHERPER GEWORDEN en niet zwakker. Hier stond '
      + '"er is geen goedkope landelijke lijst"; de LIJST is juist goedkoop — vier pagina\'s '
      + 'van samen 5.470.121 B leveren alle 3.423 wijken van jaargang 2025 — en wat kost, is '
      + 'de pandtelling PER wijk: gemeten 1.507 panden in 2,2 s voor WK020201. Over 3.423 '
      + 'wijken is dat ruim twee uur aan tellingen, en daarom bouwt die route een BATCH per '
      + 'gemeente (§27: geen automatische massapublicatie). TWEE GEMETEN VALLEN STAAN ERBIJ: '
      + 'jaarcode 2026 geeft op die collectie NUL features (de laag heeft die jaargang niet), '
      + 'en de 110 Amsterdamse wijkcodes van jaargang 2025 dragen LETTERS (WK0363AA…) terwijl '
      + 'STELSELS.CBS_STATCODE een wijkcode als "WK + zes cijfers" beschrijft — die worden '
      + 'overgeslagen met hun reden.',
  },
  buurt: {
    soort: 'KLEINER_DAN_HET_LID',
    waarom:
      'idem als wijk: een buurt is kleiner dan een gemeente en komt niet uit een som over '
      + 'gemeenteprofielen. De buurtroute van CBS Gebiedsindelingen draagt dezelfde gemeten '
      + 'paginering van 1.000 features met een next-link, dus is er ook geen goedkope landelijke '
      + 'lijst.',
  },
  vastgoedobject: {
    soort: 'GEEN_GEBIED',
    waarom:
      'een gebiedsprofiel is een telling MET EEN NOEMER over objecten in een gebied; voor één '
      + 'object is die noemer 1 en zegt elk aandeel 100 %. Dat is een objectrecord en geen '
      + 'profiel, en het hoort in de rapportageketen.',
  },
  congestiegebied: {
    soort: 'BRON_ONBEREIKBAAR',
    waarom:
      'de capaciteitsvoorraad staat in `.sync/` (genegeerd) en is in deze werkboom afwezig; alle '
      + 'vier de kanalen van de Capaciteitskaart gaven op 5 december 2026 HTTP 401. Zonder de '
      + 'postcode-naar-gebiedkoppeling is er geen ledenlijst om over te sommeren.',
  },
  bedrijventerrein: {
    soort: 'ANDERE_BRON',
    waarom:
      'te bouwen uit data/bewijs/bedrijventerreinen.json (3.646 terreinen met hectares) en niet '
      + 'uit een som over gemeenten. veldenUitMetingen() draagt die velden al; 3.646 bestanden in '
      + 'de repository is een afweging die deze module niet neemt.',
  },
  gemeente: {
    soort: 'BESTAAT_AL',
    waarom: 'de 342 gemeenteprofielen zijn de INVOER van deze module en niet haar uitvoer.',
  },
});

/* ============================================================================
   DE LEDEN PER SAMENGESTELD GEBIED
   ========================================================================== */

/**
 * De provincies met hun gemeenten, uit het eigen geo-register.
 *
 * EEN GEMEENTE LIGT HEEL IN ÉÉN PROVINCIE, en dat is hier geen aanname maar
 * een eigenschap van het register: elke rij draagt precies één
 * `provinciecode`. Deze functie meldt het als een gemeente er geen draagt, in
 * plaats van haar stil weg te laten.
 */
export function provinciegroepen(gemeentenJson) {
  const lijst = gemeentenJson?.gemeenten || gemeentenJson || [];
  const op = new Map();
  const zonderProvincie = [];
  for (const g of lijst) {
    if (!g?.gemeentecode) continue;
    if (!g.provinciecode) {
      zonderProvincie.push(String(g.gemeentecode));
      continue;
    }
    const code = String(g.provinciecode);
    if (!op.has(code)) op.set(code, { identificatie: code, naam: g.provincie || null, leden: [] });
    op.get(code).leden.push({
      gemeentecode: String(g.gemeentecode),
      naam: g.naam || null,
      /* EEN GEMEENTE LIGT VOOR 100 % IN HAAR PROVINCIE. Dat getal gaat als
         `aandeel` mee naar `mogenSamen()`, die het echt gebruikt. */
      aandeel: 100,
    });
  }
  return { groepen: [...op.values()], zonder_provincie: zonderProvincie };
}

/**
 * De netgebieden met hun gemeenten, uit het eigen bewijsregister.
 *
 * HET AANDEEL IS HIER DE DRAGENDE WAARDE. `aandeel_grootste` staat op 100 bij
 * EENDUIDIG en lager bij OVERWEGEND en VERDEELD; `mogenSamen()` weigert elke
 * som waarin een lid onder 100 % zit. Deze functie kiest dus NIET welke
 * gemeenten meegaan — zij levert ze alle, met hun aandeel, en de weigering
 * komt uit de geleende regel.
 */
export function netgebiedgroepen(netbeheerdersJson) {
  const perGemeente = netbeheerdersJson?.per_gemeente || {};
  const codeVanLabel = new Map(
    (netbeheerdersJson?.netbeheerders || []).map((n) => [n.label, { code: n.code, naam: n.naam }]),
  );
  const op = new Map();
  const zonderCode = [];
  for (const [gemeentecode, rij] of Object.entries(perGemeente)) {
    for (const deel of rij?.verdeling || []) {
      const nb = codeVanLabel.get(deel.label);
      if (!nb) { zonderCode.push({ gemeentecode, label: deel.label }); continue; }
      if (!op.has(nb.code)) op.set(nb.code, { identificatie: nb.code, naam: nb.naam, leden: [] });
      op.get(nb.code).leden.push({
        gemeentecode: String(gemeentecode),
        naam: rij.netbeheerder_naam ? null : null,
        aandeel: Number(deel.aandeel),
        zekerheid: rij.zekerheid || null,
      });
    }
  }
  return { groepen: [...op.values()], zonder_code: zonderCode };
}

/* ============================================================================
   DE OMZETTING DIE NERGENS ANDERS STAAT
   ----------------------------------------------------------------------------
   `voegProfielenSamen()` levert per VELDSLEUTEL een vlakke meting:
       { panden_totaal: {waarde, geteld, van, route, methode}, … }
   `maakGebiedsprofiel()` verwacht de GENESTE bouwvorm:
       { panden_totaal: {waarde, route, methode},
         grondvlak: {som_m2, panden_gemeten, …}, zon: {totaal_kwp, …}, … }
   Die twee zijn verschillend, en dat was onzichtbaar omdat de eerste functie
   buiten de toetsen geen enkele aanroeper had.

   WAT HIER NIET GEBEURT: een veld dat de som NIET heeft, wordt niet alsnog
   gevuld. `maakGebiedsprofiel()` laat het dan vervallen met zijn eigen reden,
   en die reden is juist — er is voor dit gebied niets geteld.
   ========================================================================== */
export function somNaarMetingen(som, { peildatum = null } = {}) {
  const v = som?.velden || {};
  const m = {};
  const neem = (sleutel) => (v[sleutel] && Number.isFinite(v[sleutel].waarde) ? v[sleutel] : null);

  const panden = neem('panden_totaal');
  if (panden) {
    m.panden_totaal = { waarde: panden.waarde, route: panden.route, methode: panden.methode, peildatum };
  }
  const vbo = neem('verblijfsobjecten_totaal');
  if (vbo) {
    m.verblijfsobjecten_totaal = { waarde: vbo.waarde, route: vbo.route, methode: vbo.methode, peildatum };
  }
  const grond = neem('grondvlak_som_m2');
  if (grond) {
    m.grondvlak = {
      som_m2: grond.waarde, panden_gemeten: grond.geteld, route: grond.route,
      methode: grond.methode, peildatum,
    };
  }
  const plat = neem('dakoppervlak_plat_m2');
  const schuin = neem('dakoppervlak_schuin_m2');
  if (plat && schuin) {
    const vlakken = neem('dakvlakken_aantal');
    m.dak = {
      plat_m2: plat.waarde, schuin_m2: schuin.waarde,
      panden_met_dakmeting: plat.geteld,
      dakvlakken: vlakken ? vlakken.waarde : null,
      route: plat.route, methode: plat.methode, peildatum,
    };
  }
  const kwp = neem('zon_geinstalleerd_kwp');
  const inst = neem('zon_installaties');
  if (kwp && inst) {
    /* ========================================================================
       HET VELDVERMOGEN IS IN SOMMIGE DELEN AFGETROKKEN EN IN ANDERE NIET
       ------------------------------------------------------------------------
       GEMETEN op 5 december 2026 over de 342 gemeenteprofielen: 102 dragen
       "post E007161 minus A050178 (groot op veld)" en 240 dragen alleen "post
       E007161". In die 240 zit vermogen op VELDEN er dus nog in.

       EEN SOM KAN DAAROM NIET ÉÉN VAN DE TWEE VOORBEHOUDEN DRAGEN. "Het is
       eruit" is onwaar voor 240 delen; "het zit er nog in" is onwaar voor 102.
       Deze lus telt daarom per methode hoeveel delen er zijn en schrijft dat
       op. Dat is het verschil tussen een voorbehoud en een gok.
       ====================================================================== */
    const metAftrek = (kwp.methoden || [])
      .filter((x) => /minus A050178/.test(x.methode))
      .reduce((s, x) => s + x.aantal, 0);
    const zonderAftrek = (kwp.methoden || [])
      .filter((x) => !/minus A050178/.test(x.methode))
      .reduce((s, x) => s + x.aantal, 0);
    const alle = metAftrek + zonderAftrek;
    m.zon = {
      totaal_kwp: kwp.waarde,
      installaties: inst.waarde,
      /* ALLEEN WANNEER ELK DEEL HET HEEFT AFGETROKKEN. Zie de derde stand in
         `veldenUitMetingen()`; zonder deze voorwaarde zou het profiel voor 240
         delen beloven dat het veldvermogen eruit is. */
      veld_al_afgetrokken: alle > 0 && zonderAftrek === 0,
      methode: kwp.methode,
      methode_installaties: inst.methode,
      let_op: zonderAftrek === 0
        ? null
        : `LET OP: in ${zonderAftrek} van de ${alle} deelgebieden zit vermogen op VELDEN nog in dit `
          + `getal, en in ${metAftrek} is het eraf. De bron levert het veldvermogen (post A050178) `
          + 'niet voor elk gebied, en een deel dat het niet heeft, kan het niet aftrekken. Dit '
          + 'getal is dus een BOVENgrens voor het vermogen op daken.',
      peildatum,
    };
  }
  const terreinen = neem('terreinen_aantal');
  if (terreinen) {
    const bruto = neem('terrein_ha_bruto');
    const netto = neem('terrein_ha_netto');
    const uitgeefbaar = neem('terrein_ha_uitgeefbaar');
    m.terreinen = {
      aantal: terreinen.waarde,
      ha_bruto: bruto ? bruto.waarde : null,
      ha_netto: netto ? netto.waarde : null,
      ha_uitgeefbaar: uitgeefbaar ? uitgeefbaar.waarde : null,
      peildatum,
    };
  }
  return m;
}

/* ============================================================================
   HET SAMENSTELLEN ZELF
   ========================================================================== */

/** Leest de gemeenteprofielen van een ledenlijst, of zegt welke ontbreken. */
export function leesLeden(leden, { wortel = STANDAARDMAP, jaargang = null } = {}) {
  const gevonden = [];
  const ontbreekt = [];
  for (const lid of leden || []) {
    const gebied = { soort: 'gemeente', identificatie: `GM${lid.gemeentecode}`, jaargang };
    const r = lees(gebied, { wortel });
    if (!r.ok || !r.profiel) {
      ontbreekt.push({ gemeentecode: lid.gemeentecode, waarom: r.waarom || 'onbekend' });
      continue;
    }
    gevonden.push({ lid, profiel: r.profiel });
  }
  return { gevonden, ontbreekt };
}

/**
 * Stelt één profiel samen uit de gemeenteprofielen van zijn leden.
 *
 * @param {object} opties
 * @param {string} opties.soort          'provincie' of 'netgebied'
 * @param {object} opties.groep          {identificatie, naam, leden[]}
 * @param {string} [opties.wortel]       de profielmap
 * @param {number|null} [opties.jaargang] de jaargang van de GEMEENTEprofielen
 */
export function stelSamen({ soort, groep, wortel = STANDAARDMAP, jaargang = 2026, peildatum = null } = {}) {
  if (!SAMENSTELBAAR.includes(soort)) {
    const reden = NIET_SAMENSTELBAAR[soort];
    return {
      ok: false,
      waarom: reden
        ? `${soort} is niet samen te stellen uit gemeenteprofielen (${reden.soort}): ${reden.waarom}`
        : `'${soort}' is geen soort die deze module samenstelt; dat zijn ${SAMENSTELBAAR.join(' en ')}`,
      niet_samenstelbaar: reden || null,
    };
  }
  if (!groep?.identificatie || !groep?.leden?.length) {
    return { ok: false, waarom: 'deze groep draagt geen identificatie of geen enkel lid' };
  }

  /* DE ENTITEIT EERST. Een profiel hangt aan een gebiedsentiteit met een
     stabiele identificatie; `maakGebied()` weigert een code die niet in het
     stelsel van deze soort past, en dat is de poort die hier hoort. */
  const ent = maakGebied({
    soort,
    identificatie: groep.identificatie,
    naam: groep.naam || groep.identificatie,
    /* GEEN JAARGANG OP EEN NETGEBIED. De WFS-laag publiceert geen jaargang
       (gemeten kenmerken: netbeheergebiedId, netbeheerderCode,
       netbeheerderName, netbeheerderLabel, disciplineCode, website,
       lastUpdated), en een verzonnen jaargang zou de profielnaam
       `ENX@2026.json` geven voor een gebied dat geen jaargangen kent. Een
       provincie kent ze wél: CBS publiceert `provincie_gegeneraliseerd` per
       jaarcode. */
    jaargang: soort === 'provincie' ? jaargang : null,
  });
  if (!ent.ok) return { ok: false, waarom: `de entiteit is niet te maken: ${ent.waarom}` };

  const { gevonden, ontbreekt } = leesLeden(groep.leden, { wortel, jaargang });
  if (!gevonden.length) {
    return {
      ok: false,
      waarom:
        `geen van de ${groep.leden.length} gemeenten van ${ent.gebied.sleutel} draagt een profiel`,
      ontbreekt,
    };
  }

  /* HET AANDEEL REIST MEE NAAR DE GELEENDE WEIGERING. `mogenSamen()` weigert
     elke som waarin een lid onder 100 % zit; die regel staat in
     ontdubbeling.mjs en wordt hier niet nagebouwd. */
  const aandeelPerSleutel = new Map(
    gevonden.map(({ lid, profiel }) => [profiel.gebied.sleutel, lid.aandeel]),
  );
  const heel = gevonden.filter(({ lid }) => Number(lid.aandeel) === 100);
  const gedeeld = gevonden
    .filter(({ lid }) => Number(lid.aandeel) !== 100)
    .map(({ lid }) => ({ gemeentecode: lid.gemeentecode, aandeel: lid.aandeel, zekerheid: lid.zekerheid || null }));

  if (!heel.length) {
    return {
      ok: false,
      waarom:
        `geen van de ${gevonden.length} gemeenten van ${ent.gebied.sleutel} ligt er HEEL in `
        + `(aandelen: ${gedeeld.map((g) => `${g.gemeentecode} ${g.aandeel} %`).join(', ')}). Een `
        + 'gedeelde gemeente voluit meenemen zou haar telling in twee sommen laten meedoen.',
      gedeeld,
      ontbreekt,
    };
  }

  const som = voegProfielenSamen(heel.map((x) => x.profiel), {
    gebied: ent.gebied,
    aandeelVan: (g) => aandeelPerSleutel.get(g.sleutel) ?? null,
    peildatum,
  });
  if (!som.ok) return { ok: false, waarom: som.waarom, overlap: som.overlap, gedeeld: som.gedeeld };

  /* DE PEILDATUM VAN EEN SOM IS DE OUDSTE VAN ZIJN DELEN en niet vandaag. Wie
     de nieuwste neemt, belooft een versheid die één deel niet heeft; wie
     vandaag neemt, belooft een meting die vandaag niet is gedaan. */
  const peildata = heel.map((x) => x.profiel.peildatum).filter(Boolean).sort();
  const peil = peildatum || peildata[0] || null;

  const metingen = somNaarMetingen(som, { peildatum: peil });
  const gemaakt = maakGebiedsprofiel({ gebied: ent.gebied, metingen, peildatum: peil });
  if (!gemaakt.ok) return gemaakt;

  /* DE SAMENSTELLING STAAT IN HET BESTAND, en dat is geen administratie. Een
     lezer van `netgebied/ENX.json` moet kunnen zien dat er 123 gemeenten in
     zitten en welke er met hun aandeel BUITEN zijn gelaten — anders leest een
     som over 123 gemeenten als een som over het hele netgebied. */
  const profiel = {
    ...gemaakt.profiel,
    samenstelling: {
      wijze: 'SOM_OVER_GEMEENTEPROFIELEN',
      lid_soort: 'gemeente',
      leden_meegeteld: heel.length,
      leden_aangeboden: groep.leden.length,
      leden: som.leden,
      niet_meegeteld_gedeeld: gedeeld,
      niet_meegeteld_zonder_profiel: ontbreekt,
      niet_samengevoegd: som.niet_samengevoegd,
      peildatum_oudste_deel: peildata[0] || null,
      peildatum_nieuwste_deel: peildata[peildata.length - 1] || null,
      voorbehoud_overlap: som.voorbehoud_overlap,
      waarschuwing: gedeeld.length || ontbreekt.length
        ? `deze som loopt over ${heel.length} van de ${groep.leden.length} gemeenten die dit gebied `
          + `raken: ${gedeeld.length} liggen er maar gedeeltelijk in en ${ontbreekt.length} dragen `
          + 'geen profiel. De getallen zijn dus een ONDERGRENS voor dit gebied en geen totaal.'
        : null,
    },
  };
  return { ok: true, profiel, gedeeld, ontbreekt };
}

/* ============================================================================
   DE HELE RONDE
   ========================================================================== */
/**
 * Stelt alle profielen van een soort samen en bewaart ze.
 *
 * @param {object} opties
 * @param {string} opties.soort
 * @param {string} opties.repowortel  de map waarin data/ staat
 * @param {boolean} [opties.droog]    niets schrijven
 */
export function stelSoortSamen({
  soort, repowortel, wortel = STANDAARDMAP, droog = false, jaargang = 2026,
} = {}) {
  const pad = (...p) => join(repowortel, ...p);
  const leesJson = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null);

  let groepen = [];
  let bron = null;
  if (soort === 'provincie') {
    const geo = leesJson(pad('data', 'geo', 'gemeenten.json'));
    if (!geo) return { ok: false, waarom: 'data/geo/gemeenten.json ontbreekt' };
    const g = provinciegroepen(geo);
    groepen = g.groepen;
    bron = { bestand: 'data/geo/gemeenten.json', zonder_provincie: g.zonder_provincie };
  } else if (soort === 'netgebied') {
    const nb = leesJson(pad('data', 'bewijs', 'netbeheerders.json'));
    if (!nb) return { ok: false, waarom: 'data/bewijs/netbeheerders.json ontbreekt' };
    const g = netgebiedgroepen(nb);
    groepen = g.groepen;
    bron = { bestand: 'data/bewijs/netbeheerders.json', zonder_code: g.zonder_code };
  } else {
    return stelSamen({ soort, groep: null });
  }

  const gelukt = [];
  const geweigerd = [];
  for (const groep of groepen.sort((a, b) => a.identificatie.localeCompare(b.identificatie))) {
    const uit = stelSamen({ soort, groep, wortel, jaargang });
    if (!uit.ok) {
      geweigerd.push({ identificatie: groep.identificatie, naam: groep.naam, waarom: uit.waarom });
      continue;
    }
    if (droog) {
      gelukt.push({
        identificatie: groep.identificatie, naam: groep.naam, geschreven: false, profiel: uit.profiel,
        velden_gevuld: uit.profiel.dekking.velden_gevuld,
        leden_meegeteld: uit.profiel.samenstelling.leden_meegeteld,
        leden_aangeboden: uit.profiel.samenstelling.leden_aangeboden,
      });
      continue;
    }
    const b = bewaar(uit.profiel, { wortel });
    if (!b.ok) {
      geweigerd.push({ identificatie: groep.identificatie, naam: groep.naam, waarom: `niet bewaard: ${b.waarom}` });
      continue;
    }
    gelukt.push({
      identificatie: groep.identificatie, naam: groep.naam, geschreven: true,
      pad: b.pad, ongewijzigd: Boolean(b.ongewijzigd), velden_gevuld: uit.profiel.dekking.velden_gevuld,
      leden_meegeteld: uit.profiel.samenstelling.leden_meegeteld,
      leden_aangeboden: uit.profiel.samenstelling.leden_aangeboden,
    });
  }
  return { ok: true, soort, bron, groepen: groepen.length, gelukt, geweigerd };
}

/** De dekking van §14 over de profielmap, als meting en niet als bewering. */
export function dekking14({ wortel = STANDAARDMAP } = {}) {
  const perSoort = {};
  for (const s of SOORTEN_FC14) {
    const map = join(wortel, s);
    perSoort[s] = {
      profielen: existsSync(map) ? readdirSync(map).filter((n) => n.endsWith('.json')).length : 0,
      samenstelbaar: SAMENSTELBAAR.includes(s),
      niet_samenstelbaar: NIET_SAMENSTELBAAR[s] || null,
    };
  }
  const metProfiel = SOORTEN_FC14.filter((s) => perSoort[s].profielen > 0);
  return {
    soorten_gevraagd: SOORTEN_FC14.length,
    soorten_met_profiel: metProfiel.length,
    met_profiel: metProfiel,
    per_soort: perSoort,
  };
}
