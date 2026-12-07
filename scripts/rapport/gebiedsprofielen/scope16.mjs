/* ============================================================================
   DE §16-SCOPEPOORT — EEN MEETLAT DIE OP INHOUD ROOD KAN WORDEN
   ----------------------------------------------------------------------------
   WAAROM DEZE POORT BESTAAT, en het is geen tweede boekhouding.

   De bestaande beoordeling van Area Intelligence in `scripts/start.mjs` kijkt
   of de modules `locatieprofiel` en `initiatieven` bestaan en geeft DRAAIT bij
   één van de twee. Zij telt geen §16-veld en zij kijkt niet in één profiel.
   Daardoor kan "DRAAIT" naast een profielmap staan waarin vier van de veertien
   gegevensgroepen van §16 iets dragen, en valt die meetlat nooit om op INHOUD.

   DEZE POORT TELT DE VEERTIEN GROEPEN VAN §16 en meet per groep of er in de
   gebiedsprofielen werkelijk iets staat. Zij kan daardoor rood worden zonder
   dat er één bestand verdwijnt.

   ───────────────── HOE ZIJ VOORKOMT DAT ZIJ EEN ANKER WORDT ────────────────
   Een poort die het huidige gat vastlegt als verwachte uitkomst, is binnen een
   ronde van vangnet tot anker verworden: dan houdt zij de reparatie tegen. Dat
   is in deze repository één keer gebeurd en het mag niet weer.

   Daarom werkt zij met TWEE regels die elkaars tegendeel zijn:

     S1  een groep die LEEG is en NIET in `BEKENDE_GATEN` staat → BLOKKEREND.
         Zo kan een gat niet stil ontstaan.
     S2  een groep die in `BEKENDE_GATEN` staat en WEL gevuld is → BLOKKEREND,
         met de opdracht hem uit dat register te halen. Zo kan een gat niet
         stil blijven staan nadat het is gedicht, en kan deze poort de
         reparatie niet tegenhouden.

   Dat is het verschil tussen een gatenregister en een gatenbestendiging.

   ───────────────────────── WAT ZIJ NIET MEET ───────────────────────────────
   Zij meet DEKKING en geen JUISTHEID. Dat een groep in 342 profielen een getal
   draagt, zegt niets over de vraag of dat getal klopt; daar zijn de
   dekkingsregel in velden.mjs en de licentiepoort voor. En zij meet de
   KENMERKEN op de afleiding uit `kenmerkregisters.mjs` en niet op het
   profielbestand, want de kenmerken worden met opzet niet bewaard — zie de kop
   van kenmerken.mjs. Dat staat in de uitkomst als `gemeten_op`.
   ========================================================================== */
import { VELDEN } from './velden.mjs';
import { KENMERKEN } from './kenmerken.mjs';

/* ============================================================================
   DE VEERTIEN GROEPEN VAN §16, IN DE VOLGORDE VAN DE OPDRACHT
   ----------------------------------------------------------------------------
   De nummering is de plaats in de opsomming van §16 ("Voeg waar betrouwbaar
   beschikbaar toe: …"). Een naam verandert, een plaats in die opsomming niet,
   en daarom is het nummer de sleutel naar de opdracht.

   `velden` noemt de sleutels uit VELDEN die deze groep vullen, `kenmerk` de
   sleutel uit KENMERKEN, en `sporten` de trappen van de zonladder. Een groep
   is GEVULD zodra ten minste één van haar dragers in ten minste één profiel
   iets draagt; de telling per drager staat er daarnaast, zodat 1 van 342 niet
   als volledig leest.
   ========================================================================== */
export const GROEPEN16 = Object.freeze([
  { nr: 1, naam: 'Vastgoedvoorraad', velden: ['panden_totaal', 'verblijfsobjecten_totaal'] },
  { nr: 2, naam: 'Gebruiksfuncties', velden: ['gebruiksdoel_posten'] },
  { nr: 3, naam: 'Bouwjaren', velden: ['bouwjaar_klassen'] },
  { nr: 4, naam: 'Gebouwoppervlakten', velden: ['grondvlak_som_m2'] },
  {
    nr: 5,
    naam: 'Dakoppervlakten',
    velden: ['dakoppervlak_som_m2', 'dakoppervlak_plat_m2', 'dakoppervlak_schuin_m2', 'dakvlakken_aantal'],
  },
  {
    nr: 6,
    naam: 'Indicatief zonnepotentieel',
    /* HET OPGESTELDE VERMOGEN IS GEEN POTENTIEEL, en dat onderscheid is de
       hele reden dat deze groep op de SPORTEN wordt gemeten en niet op
       `zon_geinstalleerd_kwp`. Dat veld zegt wat er STAAT; §16 vraagt wat er
       KAN. Een groep die op het opgestelde vermogen groen wordt, meldt een
       potentieel dat nergens is berekend. */
    sporten: ['THEORETISCH_DAKOPPERVLAK', 'GEOMETRISCH_BRUIKBAAR', 'TECHNISCH_TE_ONDERZOEKEN'],
  },
  { nr: 7, naam: 'Bedrijfssectoren', kenmerk: 'bedrijfssectoren' },
  { nr: 8, naam: 'Energielabelverdeling', kenmerk: 'energielabelverdeling' },
  { nr: 9, naam: 'Netbeheerder', kenmerk: 'netbeheerder' },
  { nr: 10, naam: 'Lokale netcongestie', kenmerk: 'netcongestie' },
  { nr: 11, naam: 'Netuitbreidingen', kenmerk: 'netuitbreidingen' },
  { nr: 12, naam: 'Elektrificatie-indicatoren', kenmerk: 'elektrificatie' },
  { nr: 13, naam: 'Lokale initiatieven', kenmerk: 'lokale_initiatieven' },
  { nr: 14, naam: 'Collectieve energieoplossingen', kenmerk: 'collectieve_oplossingen' },
]);

/* ============================================================================
   DE BEKENDE GATEN, MET HUN GEMETEN GROND
   ----------------------------------------------------------------------------
   Elk gat hieronder is in deze werkboom gemeten en NIET overgenomen uit een
   verslag. Staat een gat hier, dan is S1 tevreden en S2 waakzaam: zodra de
   groep gevuld raakt, wordt deze poort rood met de opdracht de regel te
   verwijderen.

   `waarom` zegt WAAROM de groep leeg is, en dat is bij alle zes iets anders.
   Dat onderscheid is het product van dit register: een budgetkeuze, een
   ontbrekende lezer, een ontbrekend recht en een ontbrekende bron vragen vier
   verschillende vervolgstappen.
   ========================================================================== */
export const BEKENDE_GATEN = Object.freeze({
  2: {
    waarom:
      'de gebruiksfunctie staat in `bag:pand`, maar op de TELROUTE worden de panden niet '
      + 'opgehaald. Die route is `bag_wfs_panden` en die staat op MOMENT.PROFIELBOUW met '
      + 'kostenklasse PER_OBJECT: 639 gemeten bytes per pand. Een budget- en looptijdkeuze, geen '
      + 'ontbrekende bron.',
    soort: 'BUDGETKEUZE',
  },
  4: {
    waarom:
      'het grondvlak vraagt de pandcontouren zelf, dezelfde PER_OBJECT-route als groep 2. De '
      + 'profielbouw heeft die route voor de 342 gemeenten niet gedraaid.',
    soort: 'BUDGETKEUZE',
  },
  5: {
    waarom:
      'het dakoppervlak staat niet in de BAG maar in de 3DBAG. `dakUitTegels()` bestaat en is '
      + 'getoetst, maar WELKE tegels een gemeente dekken staat in `tile_index.fgb` '
      + '(FlatGeobuf, 3.330.872 B gemeten) en er is geen FGB-lezer gebouwd. Zonder tegelselectie '
      + 'is er geen bouwstap.',
    soort: 'ONTBREKENDE_LEZER',
  },
  6: {
    waarom:
      'de drie potentieelsporten hangen alle drie aan een dakoppervlak per pand, en dat is '
      + 'groep 5. `GEOMETRISCH_BRUIKBAAR` vraagt daarbovenop een meting per dakvlak die deze '
      + 'repository voor een gebied niet heeft, en `TECHNISCH_TE_ONDERZOEKEN` een expliciet '
      + 'gekozen drempel. Het opgestelde vermogen is wél gevuld, maar dat is geen potentieel.',
    soort: 'VOLGT_UIT_EEN_ANDER_GAT',
  },
  8: {
    waarom:
      'EP-Online staat in RECHTEN op `klantrapport: false` en er is geen sleutel in de omgeving. '
      + 'Een labelverdeling per gebied is dus niet op te halen en zou ook niet in een '
      + 'klantdocument mogen.',
    soort: 'ONTBREKEND_RECHT',
  },
  12: {
    waarom:
      'er is geen gemeten bron voor laadpunten, warmtepompen of voertuigdichtheid per gebied. '
      + 'Een getal zonder bron zou hier een fictief gebiedsverbruik zijn, en dat verbiedt §16.',
    soort: 'ONTBREKENDE_BRON',
  },
});

/* ============================================================================
   DE METING
   ========================================================================== */
const isGevuldVeld = (v) => Boolean(v) && v.vervallen === false;
/* EEN NIET GELEZEN REGISTER IS GEEN LEEG GEBIED. `vervallenKenmerk()` zet deze
   vlag; zonder haar zou een ontbrekende capaciteitswerkkopie als een
   ontbrekend §16-gegeven worden gemeld, en dan is deze poort rood om een
   reden die niet over haar onderwerp gaat. */
const isNietGelezen = (v) => Boolean(v) && v.vervallen === true && v.register_niet_gelezen === true;

function gevuldeSport(profiel, trap) {
  const s = (profiel?.zon?.sporten || []).find((x) => x && x.trap === trap);
  return Boolean(s) && s.waarde !== null && s.waarde !== undefined;
}

/**
 * Meet de veertien groepen over een verzameling profielen en kenmerken.
 *
 * @param {object} opties
 * @param {Array<object>} opties.profielen   gelezen profielbestanden
 * @param {Array<object>} [opties.kenmerken] de afgeleide kenmerkobjecten, één
 *   per gebied. Wordt deze lijst NIET meegegeven, dan is dat geen nul: de
 *   groepen 7 tot 14 krijgen dan `gemeten: false` en de poort meldt dat er
 *   niets over hen te zeggen valt.
 */
export function meetScope16({ profielen = [], kenmerken = null } = {}) {
  const n = profielen.length;
  const nK = Array.isArray(kenmerken) ? kenmerken.length : 0;

  const groepen = GROEPEN16.map((g) => {
    if (g.velden) {
      const perDrager = g.velden.map((sleutel) => ({
        drager: sleutel,
        bestaat_in_veldenboek: Boolean(VELDEN[sleutel]),
        gevuld: profielen.filter((p) => isGevuldVeld(p?.velden?.[sleutel])).length,
      }));
      return {
        ...g, soort: 'VELD', gemeten: true, noemer: n, per_drager: perDrager,
        gevuld: Math.max(0, ...perDrager.map((d) => d.gevuld)),
      };
    }
    if (g.sporten) {
      const perDrager = g.sporten.map((trap) => ({
        drager: trap,
        bestaat_in_veldenboek: true,
        gevuld: profielen.filter((p) => gevuldeSport(p, trap)).length,
      }));
      return {
        ...g, soort: 'SPORT', gemeten: true, noemer: n, per_drager: perDrager,
        gevuld: Math.max(0, ...perDrager.map((d) => d.gevuld)),
      };
    }
    const bestaat = Boolean(KENMERKEN[g.kenmerk]);
    const gevuld = nK ? kenmerken.filter((k) => isGevuldVeld(k?.[g.kenmerk])).length : 0;
    const nietGelezen = nK ? kenmerken.filter((k) => isNietGelezen(k?.[g.kenmerk])).length : 0;
    return {
      ...g,
      soort: 'KENMERK',
      /* `gemeten` is false zodra er geen kenmerklijst is, EN zodra het register
         van deze groep in GEEN ENKEL gebied is gelezen. In dat tweede geval is
         er niets over de dekking te zeggen — niet "nul". */
      gemeten: nK > 0 && nietGelezen < nK,
      noemer: nK,
      niet_gelezen: nietGelezen,
      per_drager: [{ drager: g.kenmerk, bestaat_in_veldenboek: bestaat, gevuld }],
      gevuld,
    };
  });

  return {
    profielen: n,
    kenmerksets: nK,
    gemeten_op: {
      velden: 'de bewaarde profielbestanden',
      kenmerken: nK
        ? 'de afleiding uit kenmerkregisters.mjs; de kenmerken worden met opzet niet bewaard'
        : 'NIET GEMETEN — er is geen kenmerklijst meegegeven',
    },
    groepen,
    groepen_gevuld: groepen.filter((g) => g.gemeten && g.gevuld > 0).length,
    groepen_leeg: groepen.filter((g) => g.gemeten && g.gevuld === 0).length,
    groepen_niet_gemeten: groepen.filter((g) => !g.gemeten).length,
  };
}

/* ============================================================================
   DE POORT
   ========================================================================== */
/**
 * Toetst een meting tegen de §16-scope en tegen het register van bekende gaten.
 *
 * @returns {{ok: boolean, bevindingen: Array<{code,groep,naam,waarom}>, meting}}
 */
export function toetsScope16(meting) {
  const bevindingen = [];
  const bev = (code, g, waarom) => bevindingen.push({
    code, groep: g.nr, naam: g.naam, waarom,
  });

  if (!meting?.groepen?.length) {
    return {
      ok: false,
      bevindingen: [{ code: 'S0', groep: null, naam: null, waarom: 'er is geen meting meegegeven' }],
      meting: meting || null,
    };
  }
  if (meting.groepen.length !== 14) {
    bevindingen.push({
      code: 'S3', groep: null, naam: null,
      waarom:
        `de scope telt ${meting.groepen.length} groepen en §16 noemt er veertien. Een groep die `
        + 'hier niet staat, kan ook niet als gat worden gemeld.',
    });
  }

  for (const g of meting.groepen) {
    /* S3 — een drager die in geen enkel boek bestaat. Dan meet deze poort een
       naam in plaats van een gegeven, en dat is valkuil nummer acht: een toets
       die nul keer treft, meet niets. */
    for (const d of g.per_drager || []) {
      if (!d.bestaat_in_veldenboek) {
        bev('S3', g, `'${d.drager}' staat in geen enkel veld- of kenmerkenboek; deze groep meet een naam en geen gegeven`);
      }
    }

    if (!g.gemeten) {
      /* S5 — NIET GEMETEN, met de reden. Dit is GEEN blokkerende bevinding en
         dat is een bewuste grens: een ontbrekende werkkopie van de
         capaciteitskaart is een operationele toestand en geen gat in de
         §16-scope. Zou S5 blokkeren, dan was deze poort rood op elke machine
         zonder `.sync/`-map — ook wanneer de laag werkt — en dan wordt zij
         genegeerd. Dat de laag werkt, bewijst een toets met een werkkopie en
         niet deze telling. */
      bev('S5', g,
        g.niet_gelezen === g.noemer && g.noemer > 0
          ? `het register achter deze groep is in geen van de ${g.noemer} gebieden gelezen; `
            + 'daarom is er geen uitspraak over haar dekking — en dat is niet "nul"'
          : 'deze groep is niet gemeten; zonder meting is er geen uitspraak over haar dekking');
      continue;
    }

    const bekend = BEKENDE_GATEN[g.nr];
    if (g.gevuld === 0 && !bekend) {
      /* S1 — een gat dat niet is aangemeld. */
      bev('S1', g,
        `geen enkel van de ${g.noemer} gemeten gebieden draagt deze §16-groep, en zij staat niet `
        + 'in BEKENDE_GATEN. Een leeg gegeven zonder reden is een gat dat stil is ontstaan: zet de '
        + 'reden in dat register of vul de groep.');
    }
    if (g.gevuld > 0 && bekend) {
      /* S2 — een gat dat is gedicht maar nog als gat staat aangemeld. DIT IS DE
         REGEL DIE VOORKOMT DAT DEZE POORT EEN ANKER WORDT. */
      bev('S2', g,
        `deze groep draagt in ${g.gevuld} van de ${g.noemer} gemeten gebieden een waarde, maar `
        + 'staat nog in BEKENDE_GATEN met de reden: ' + bekend.waarom
        + ' — haal die regel weg, anders blijft een gedicht gat als gat gemeld.');
    }
  }

  /* S5 IS DE ENIGE NIET-BLOKKERENDE CODE. Zie de toelichting bij haar
     vindplaats hierboven; zij staat wél in de bevindingenlijst, want een
     niet-gemeten groep moet zichtbaar zijn. */
  const blokkerend = bevindingen.filter((b) => b.code !== 'S5');
  return {
    ok: blokkerend.length === 0,
    bevindingen,
    blokkerend: blokkerend.length,
    niet_gemeten: bevindingen.filter((b) => b.code === 'S5').length,
    meting,
  };
}

/** Een leesbare regel per groep, voor een poortuitvoer op de terminal. */
export function scope16Regels(meting) {
  return (meting?.groepen || []).map((g) => {
    const staat = !g.gemeten
      ? (g.niet_gelezen ? `NIET GELEZEN (${g.niet_gelezen})` : 'NIET GEMETEN')
      : (g.gevuld === 0 ? 'LEEG' : `${g.gevuld}/${g.noemer}`);
    const gat = BEKENDE_GATEN[g.nr] ? ` · bekend gat (${BEKENDE_GATEN[g.nr].soort})` : '';
    return `§16-${String(g.nr).padStart(2, ' ')} ${g.naam.padEnd(32)} ${staat.padEnd(12)}${gat}`;
  });
}
