/* ============================================================================
   TOEREKENING — PROP-01
   ----------------------------------------------------------------------------
   Eén vraag, drie antwoorden: mag HET DAK, mag HET OPPERVLAK en mag HET
   POTENTIEEL aan de entiteit worden toegerekend waar deze rapportage over gaat?

   Deze regel stond tot nu toe binnen `dakEnOpbrengst()` in modules.mjs en gold
   daar voor twee vastgoedtypen (`appartement` tegenover de rest). Met twaalf
   typen uit `VASTGOEDTYPEN` — waaronder drie collectieve en twee
   portefeuilletypen — is dat niet houdbaar: een winkelcentrum bestaat uit
   meerdere panden, een corporatiebezit uit meerdere adressen in hetzélfde pand.
   Zonder deze module wordt één dak dan twee keer toegerekend, en dat is precies
   de fout die een portefeuilleoverzicht onbruikbaar maakt: de som is hoger dan
   het vastgoed.

   DE ZEVEN REGELS die hier worden afgedwongen, elk met een test:

     1. Een dak hoort bij een PAND. Nooit bij een verblijfsobject in een pand
        met meer dan één verblijfsobject.
     2. Een ONBEKEND aantal verblijfsobjecten weigert ook. Niet weten is geen
        reden om aan te nemen dat het dak van deze ene bewoner is.
     3. Het aantal ZOEKTREFFERS van de geocoder is NOOIT de complexindicatie.
        Gemeten: Utrechtseweg 310 Arnhem geeft 20 treffers terwijl `bag:pand`
        voor het gevonden pand één verblijfsobject geeft.
     4. Bij een VvE of een complex hoort het dak WEL bij de entiteit: daar IS
        het pand de entiteit.
     5. In een portefeuille telt hetzelfde pand één keer. Twee adressen in
        hetzelfde pand leveren één dak.
     6. Bij meerdere panden is het potentieel de SOM over de panden, elk pand
        één keer — zie `somPotentieel()`.
     7. Een rol die niet over het dak beschikt, krijgt het potentieel wél te
        zien, maar met een expliciete besluitvormingsstap erbij.

   WAT DEZE MODULE NIET DOET. Zij rekent niets uit en haalt niets op. Zij
   beantwoordt uitsluitend de toerekeningsvraag, zodat de module die wél rekent
   geen tweede keer over complexen hoeft na te denken. Een weigering is hier een
   GELDIGE uitkomst met een reden, nooit een schatting.
   ========================================================================== */
import { STATUS } from './bronnen.mjs';
import { VASTGOEDTYPEN, ROLLEN, beslissingsgebieden } from './contracten.mjs';

/** Waaraan iets wordt toegerekend. `null` betekent: aan niets. */
export const AAN = {
  VERBLIJFSOBJECT: 'verblijfsobject',
  PAND: 'pand',
  PANDEN: 'panden',
  PORTEFEUILLE: 'portefeuille',
  GEBIED: 'gebied',
};

/** Waar een oppervlak VANDAAN komt. Iets anders dan waaraan het toehoort. */
export const BASIS = {
  VERBLIJFSOBJECT: 'verblijfsobject',
  PAND: 'pand',
  PAND_PER_EENHEID: 'pand_per_eenheid',
};

/** Hoe een pand in de toerekening is binnengekomen. */
export const VIA = {
  PAND: 'pand',                    // als pandgegeven aangedragen: het pand is het object
  VERBLIJFSOBJECT: 'verblijfsobject', // alleen via een adres: dekking moet blijken
};

/* ------------------------------------------------------------------ gereedschap */

function lijst(x) {
  if (x === null || x === undefined) return [];
  return (Array.isArray(x) ? x : [x]).filter(Boolean);
}

/** De waarde van een bronomhulsel, of null bij elke andere status. */
function gemeten(omhulsel) {
  return omhulsel?.status === STATUS.GEMETEN && omhulsel.waarde ? omhulsel.waarde : null;
}

/* De WFS levert getallen soms als string. `aantal_verblijfsobjecten > 1` werkt
   op '12' bij toeval en leest '' als 0 — en dan zou een leeg veld "één
   verblijfsobject" betekenen en het dak van een complex aan één bewoner
   toevallen. Daarom expliciet omzetten en alleen een eindig getal vertrouwen. */
function getalOf(x) {
  if (x === null || x === undefined || x === '') return null;
  const n = Number(x);
  return Number.isFinite(n) ? n : null;
}

function weiger(waarom, aan = null) {
  return { magToerekenen: false, aan, waarom };
}

/* REGEL 3. Het aantal zoektreffers reist mee in de uitkomst, uitdrukkelijk als
   GENEGEERD signaal. Niet omdat de volgende module het nodig heeft, maar omdat
   een beoordelaar dan in de uitkomst ziet dat het getal bekend was en bewust
   niet is gebruikt. Stond dit alleen in een commentaarregel, dan was de regel
   niet te meten. */
function genegeerdeSignalen(adres) {
  const w = gemeten(adres);
  const n = getalOf(w?.adressen_met_dit_huisnummer);
  if (n === null) return null;
  return {
    zoektreffers: n,
    waarom:
      'een telling van zoektreffers is geen telling van verblijfsobjecten in een pand. ' +
      'Gemeten op Utrechtseweg 310 Arnhem: 20 treffers, terwijl het gevonden pand één ' +
      'verblijfsobject heeft. De complexvraag wordt uitsluitend op bag:pand beantwoord.',
  };
}

/**
 * REGEL 5. De panden, elk één keer, in de volgorde waarin zij zijn aangedragen.
 * Een pand mag twee keer binnenkomen — als pandgegeven én via twee adressen in
 * datzelfde pand — en komt er één keer uit.
 */
function uniekePanden(panden, vbos) {
  const rij = [];
  const perId = new Map();
  let aangedragen = 0;

  for (const p of panden) {
    const w = gemeten(p);
    const id = w?.identificatie;
    if (!id) continue;
    aangedragen += 1;
    if (!perId.has(id)) {
      const regel = { pand_id: id, via: VIA.PAND, pand: w, eigen_verblijfsobjecten: 0 };
      perId.set(id, regel);
      rij.push(regel);
    } else {
      perId.get(id).via = VIA.PAND;
      perId.get(id).pand = perId.get(id).pand || w;
    }
  }

  for (const v of vbos) {
    const w = gemeten(v);
    const id = w?.pand_id;
    if (!id) continue;
    aangedragen += 1;
    if (!perId.has(id)) {
      const regel = { pand_id: id, via: VIA.VERBLIJFSOBJECT, pand: null, eigen_verblijfsobjecten: 0 };
      perId.set(id, regel);
      rij.push(regel);
    }
    perId.get(id).eigen_verblijfsobjecten += 1;
  }

  return { rij, perId, aangedragen, dubbel_overgeslagen: aangedragen - rij.length };
}

/**
 * De unieke verblijfsobjecten. Een verblijfsobject ZONDER identificatie is niet
 * op dubbeling te toetsen; in een som is dat onveilig, want het kan hetzelfde
 * object twee keer zijn. Zo'n object komt daarom in `zonder_id` terecht en niet
 * in de optelling.
 */
function uniekeVbos(vbos) {
  const perId = new Map();
  const zonderId = [];
  for (const v of vbos) {
    const w = gemeten(v);
    if (!w) continue;
    if (!w.identificatie) { zonderId.push(w); continue; }
    if (!perId.has(w.identificatie)) perId.set(w.identificatie, w);
  }
  return { waarden: [...perId.values()], zonder_id: zonderId };
}

/* REGEL 7. De rol bepaalt niet WELKE getallen eruit komen, alleen of er een
   besluitvormingsstap bij hoort. `beslist_over` uit het rollenregister is de
   enige bron van die vraag; hier staat geen tweede lijst rollen. */
function besluitstap({ rol, rolInfo, beschiktOverDak, dakElders, meerEigenaren }) {
  const naam = rolInfo ? rolInfo.label.toLowerCase() : null;
  if (dakElders) {
    return {
      nodig: true, rol: rol ?? null, beschikt_over_dak: false,
      stap:
        'Het dak hoort bij het gebouw en niet bij deze eenheid. Het besluit ligt bij de ' +
        'vereniging van eigenaars of de verhuurder; leg deze rapportage daar neer en vraag ' +
        'een rapportage op complexniveau aan.',
    };
  }
  if (meerEigenaren) {
    return {
      nodig: true, rol: rol ?? null, beschikt_over_dak: beschiktOverDak,
      stap:
        'Dit potentieel loopt over meerdere panden en die hebben niet één eigenaar. Per pand ' +
        'is een eigen besluit nodig; het totaal is een gespreksopening, geen opdracht.',
    };
  }
  if (!beschiktOverDak) {
    return {
      nodig: true, rol: rol ?? null, beschikt_over_dak: false,
      stap: naam
        /* TWEE DINGEN GEMETEN AAN DEZE ENE ZIN.
           1. Hier stond `rolInfo.beslist_over.join(', ')`, en dat zette
              "eigen_installatie, eigen_aansluiting" letterlijk op het blad.
           2. Na het vertalen botste de persoon: "Een ondernemer beslist over
              UW eigen installaties" — derde persoon in de eerste helft, tweede
              persoon in de tweede. De rest van de rapportage spreekt de lezer
              aan met u, dus doet deze zin dat ook. */
        ? `U beslist als ${naam} over ${beslissingsgebieden(rolInfo.beslist_over)}, en niet over het dak. ` +
          'Het potentieel staat hier om het gesprek te openen; het besluit vraagt de eigenaar.'
        : 'De rol van de aanvrager is niet opgegeven. Wij nemen niet aan dat de lezer over het ' +
          'dak beschikt: het potentieel staat hier onder voorbehoud van instemming van de eigenaar.',
    };
  }
  return null;
}

/**
 * De potentieelkop: waaraan, over welke panden, en of er gesommeerd wordt.
 *
 * GEËXPORTEERD, en dat is geen vooruitziendheid maar een gemeten noodzaak.
 * `somPotentieel()` hieronder leest uitsluitend dit object, en een aanroeper die
 * de vorm met de hand nabouwt, bouwt een TWEEDE vorm naast deze — precies de
 * dubbeling waar G-bba68675 over gaat. Wie wil sommeren over een verzameling
 * die niet uit `bepaalToerekening()` komt (de objectlijst van een portefeuille
 * bijvoorbeeld), bouwt zijn kop dus HIER en niet zelf.
 */
export function maakPotentieel({
  magToerekenen, aan, waarom, panden = [], panden_met_besluit = [], besluit = null,
}) {
  return {
    magToerekenen, aan, waarom,
    panden,
    panden_met_besluit,
    sommeren: panden.length > 1,
    besluit,
  };
}

const potentieel = maakPotentieel;

/* ----------------------------------------------------------------- de beslissing */

/**
 * @param {object} invoer
 * @param {object|object[]} [invoer.pand]            bronomhulsel(s) van `pand()`
 * @param {object|object[]} [invoer.verblijfsobject] bronomhulsel(s) van `verblijfsobject()`
 * @param {object} [invoer.adres]                    bronomhulsel van `adres()`
 * @param {string} invoer.vastgoedtype               sleutel uit VASTGOEDTYPEN
 * @param {string} [invoer.rol]                      sleutel uit ROLLEN
 * @returns {{dak: object, oppervlak: object, potentieel: object}}
 */
export function bepaalToerekening({ pand, verblijfsobject, adres, vastgoedtype, rol } = {}) {
  const type = VASTGOEDTYPEN[vastgoedtype];
  const rolInfo = ROLLEN[rol] || null;
  /* Een rol die niet in het register staat, is GEEN rol. Hem als "beschikt over
     het dak" behandelen zou een typefout tot een bevoegdheid maken. */
  const beschiktOverDak = !!rolInfo?.beslist_over?.includes('dak');
  const genegeerd = genegeerdeSignalen(adres);

  const kop = (extra) => ({
    vastgoedtype: vastgoedtype ?? null,
    entiteit: type?.entiteit ?? null,
    collectief: type?.collectief ?? null,
    rol: rol ?? null,
    ...extra,
  });

  if (!type) {
    /* Een onbekend type is geen reden om het vriendelijkste geval te kiezen. */
    const waarom =
      `'${vastgoedtype ?? 'niet opgegeven'}' is geen vastgoedtype uit het contract. Zonder ` +
      'vastgoedtype is niet bekend waar deze rapportage over gaat, en dan is er niets toe te rekenen.';
    return kop({
      panden: [],
      dak: { ...weiger(waarom), panden: [], dubbel_overgeslagen: 0, aantal_verblijfsobjecten: null, genegeerd },
      oppervlak: { ...weiger(waarom), basis: null, m2: null, m2_min: null, m2_max: null },
      potentieel: potentieel({ magToerekenen: false, aan: null, waarom }),
    });
  }

  const panden = lijst(pand);
  const vbos = lijst(verblijfsobject);
  const { rij, dubbel_overgeslagen } = uniekePanden(panden, vbos);
  const uniek = uniekeVbos(vbos);
  const eersteVbo = uniek.waarden[0] || null;

  /* IDENTITEITSBREUK. Het verblijfsobject noemt zelf zijn pand. Wijkt dat af van
     het pand dat is meegegeven, dan zou het dak van het ene pand aan een object
     in het andere worden toegerekend. Gemeten geval uit fase 1 waar dit op
     uitdraaide: een woning van 198 m² met twee bouwlagen kreeg een grondvlak van
     8,2 m² omdat het adres aan het verkeerde van twee naburige panden hing —
     1,0 kWp, 995 kWh in een klantdocument. */
  const eenPandVerwacht = type.entiteit === 'pand' || type.entiteit === 'verblijfsobject';
  const pw0 = gemeten(panden[0]);
  if (eenPandVerwacht && pw0?.identificatie && eersteVbo?.pand_id
      && pw0.identificatie !== eersteVbo.pand_id) {
    const waarom =
      'het verblijfsobject hoort volgens de Basisregistratie bij een ander pand dan het pand ' +
      'waarover deze rapportage gaat. Zolang die twee niet dezelfde zijn, is elke toerekening ' +
      'van dak, oppervlak of opbrengst aan één van beide onjuist.';
    return kop({
      panden: rij.map(({ pand: _p, ...r }) => r),
      dak: { ...weiger(waarom), panden: [], dubbel_overgeslagen, aantal_verblijfsobjecten: null, genegeerd },
      oppervlak: { ...weiger(waarom), basis: null, m2: null, m2_min: null, m2_max: null },
      potentieel: potentieel({ magToerekenen: false, aan: null, waarom }),
    });
  }

  /* Een individuele rapportage gaat over ÉÉN pand. Twee panden aandragen is dan
     geen collectief geval maar een invoerfout, en stil het eerste pakken zou het
     tweede dak laten verdwijnen. Alleen een collectief type (winkelcentrum,
     complex, VvE, portefeuille, gebied) mag meer panden hebben. */
  if (eenPandVerwacht && !type.collectief && rij.length > 1) {
    const waarom =
      `een rapportage over het type '${vastgoedtype}' gaat over één pand, en er zijn ` +
      `${rij.length} panden aangedragen. Wij kiezen er niet stil één uit.`;
    return kop({
      panden: rij.map(({ pand: _p, ...r }) => r),
      dak: { ...weiger(waarom), panden: [], dubbel_overgeslagen, aantal_verblijfsobjecten: null, genegeerd },
      oppervlak: { ...weiger(waarom), basis: null, m2: null, m2_min: null, m2_max: null },
      potentieel: potentieel({ magToerekenen: false, aan: null, waarom }),
    });
  }

  if (type.entiteit === 'gebied') return gebied({ kop, rij, dubbel_overgeslagen, genegeerd, rol, rolInfo, beschiktOverDak });
  if (type.entiteit === 'portefeuille' || rij.length > 1) {
    return meerderePanden({ kop, rij, dubbel_overgeslagen, genegeerd, uniek, rol, rolInfo, beschiktOverDak, type });
  }
  if (type.entiteit === 'verblijfsobject') {
    return eenVerblijfsobject({ kop, rij, dubbel_overgeslagen, genegeerd, panden, eersteVbo, rol, rolInfo, beschiktOverDak });
  }
  return eenPand({ kop, rij, dubbel_overgeslagen, genegeerd, panden, eersteVbo, rol, rolInfo, beschiktOverDak, vastgoedtype });
}

/* ------------------------------------------------------------------- gebied
   Een gebiedsrapportage heeft geen eigen dak en geen eigen oppervlak: elk dak
   ligt op een pand met een eigen eigenaar. Het potentieel mág wel, als som over
   de panden — en nooit zonder pandenlijst. */
function gebied({ kop, rij, dubbel_overgeslagen, genegeerd, rol, rolInfo, beschiktOverDak }) {
  const geenDak =
    'een gebied heeft geen eigen dak: elk dak hoort bij het pand waarop het ligt. Een ' +
    'gebiedsrapportage rekent daarom nooit een dak aan het gebied toe.';
  const ids = rij.map((r) => r.pand_id);
  return kop({
    panden: rij.map(({ pand: _p, ...r }) => r),
    dak: { ...weiger(geenDak, AAN.PAND), panden: [], dubbel_overgeslagen, aantal_verblijfsobjecten: null, genegeerd },
    oppervlak: {
      ...weiger(
        'het oppervlak van een gebied is niet de som van BAG-oppervlakken: de BAG geeft per pand ' +
        'een band per eenheid en geen pandtotaal. Een som daarvan zou een verzonnen getal zijn.',
        AAN.PAND,
      ),
      basis: null, m2: null, m2_min: null, m2_max: null,
    },
    potentieel: ids.length
      ? potentieel({
        magToerekenen: true, aan: AAN.GEBIED, panden: ids,
        waarom: 'het gebiedspotentieel is de som over de panden, elk pand één keer.',
        besluit: besluitstap({ rol, rolInfo, beschiktOverDak, meerEigenaren: true }),
      })
      : potentieel({
        magToerekenen: false, aan: AAN.GEBIED,
        waarom:
          'zonder pandenlijst is er geen gebiedspotentieel. Wij leiden het niet af uit één adres ' +
          'en vermenigvuldigen niet met een aantal panden dat wij niet hebben gemeten.',
      }),
  });
}

/* ------------------------------------------------- één verblijfsobject (REGEL 1 EN 2)
   Hier valt de keuze die eerder in `dakEnOpbrengst()` stond. */
function eenVerblijfsobject({ kop, rij, dubbel_overgeslagen, genegeerd, panden, eersteVbo, rol, rolInfo, beschiktOverDak }) {
  const pw = gemeten(panden[0]) || rij[0]?.pand || null;
  const aantal = getalOf(pw?.aantal_verblijfsobjecten);
  const ids = rij.map((r) => r.pand_id);

  const oppervlak = eersteVbo?.oppervlakte_m2 != null
    ? {
      magToerekenen: true, aan: AAN.VERBLIJFSOBJECT, basis: BASIS.VERBLIJFSOBJECT,
      m2: getalOf(eersteVbo.oppervlakte_m2), m2_min: null, m2_max: null,
      waarom:
        'het oppervlak van het verblijfsobject is wat deze eenheid werkelijk groot is. Het ' +
        'oppervlak van het pand is de som over alle eenheden en hoort niet bij dit ene adres.',
    }
    : {
      ...weiger(
        'de Basisregistratie geeft voor dit verblijfsobject geen oppervlakte. Wij vullen dat niet ' +
        'met het oppervlak van het pand: dat is de som over alle eenheden.',
        AAN.VERBLIJFSOBJECT,
      ),
      basis: null, m2: null, m2_min: null, m2_max: null,
    };

  if (!pw) {
    /* REGEL 2 in zijn strengste vorm: geen pand, dus ook geen aantal. */
    const waarom =
      'er is geen pandgegeven vastgesteld voor dit adres, en dus is niet bekend of dit ' +
      'verblijfsobject alleen op het dak zit of met tientallen andere. Niet weten is geen reden ' +
      'om aan te nemen dat het dak van deze ene eenheid is.';
    return kop({
      panden: rij.map(({ pand: _p, ...r }) => r),
      dak: { ...weiger(waarom, AAN.PAND), panden: [], dubbel_overgeslagen, aantal_verblijfsobjecten: null, genegeerd },
      oppervlak,
      potentieel: potentieel({
        magToerekenen: false, aan: AAN.PAND,
        waarom: 'zonder pandidentiteit is er geen dak waar een potentieel op gebaseerd kan worden.',
      }),
    });
  }

  if (aantal === null || aantal < 1) {
    /* REGEL 2. En `aantal < 1`: een verblijfsobject met een adres in een pand
       met nul verblijfsobjecten is een tegenspraak, geen leeg pand. */
    const waarom = aantal === null
      ? 'de Basisregistratie geeft voor dit pand geen aantal verblijfsobjecten. Dan is niet ' +
        'vastgesteld of dit de enige eenheid onder dit dak is, en nemen wij dat ook niet aan: ' +
        'een dak toerekenen op grond van onwetendheid is de fout die deze regel moet voorkomen.'
      : `de Basisregistratie geeft voor dit pand ${aantal} verblijfsobjecten, terwijl dit adres ` +
        'er zelf één is. Die twee kunnen niet allebei waar zijn; wij rekenen op zo\'n gegeven geen dak toe.';
    return kop({
      panden: rij.map(({ pand: _p, ...r }) => r),
      dak: { ...weiger(waarom, AAN.PAND), panden: [], dubbel_overgeslagen, aantal_verblijfsobjecten: aantal, genegeerd },
      oppervlak,
      potentieel: potentieel({
        magToerekenen: true, aan: AAN.PAND, panden: ids,
        waarom:
          'het dakpotentieel van dit pand bestaat wel, maar het hoort bij het gebouw. Het is ' +
          'openbare gebouwdata en geen gegeven van deze bewoner; wat niet mag, is het aan dit ' +
          'ene adres toeschrijven.',
        besluit: besluitstap({ rol, rolInfo, beschiktOverDak, dakElders: true }),
      }),
    });
  }

  if (aantal > 1) {
    /* REGEL 1. Dit is de kern: niet een tekortkoming maar de juiste uitkomst. */
    const waarom =
      `dit pand telt ${aantal} verblijfsobjecten. Het dak hoort bij het gebouw en niet bij één ` +
      'eenheid, dus een opbrengst "voor deze woning" bestaat niet — die zou een eigen dak ' +
      'suggereren dat er niet is.';
    return kop({
      panden: rij.map(({ pand: _p, ...r }) => r),
      dak: { ...weiger(waarom, AAN.PAND), panden: [], dubbel_overgeslagen, aantal_verblijfsobjecten: aantal, genegeerd },
      oppervlak,
      potentieel: potentieel({
        magToerekenen: true, aan: AAN.PAND, panden: ids,
        waarom:
          'het potentieel van dit dak hoort bij het hele gebouw en is een zaak van de vereniging ' +
          'van eigenaars of de verhuurder.',
        besluit: besluitstap({ rol, rolInfo, beschiktOverDak, dakElders: true }),
      }),
    });
  }

  /* Eén verblijfsobject in het pand: het dak hoort bij het pand, en dat pand is
     dit adres. Het dak gaat dus NIET naar het verblijfsobject maar naar het
     pand — die twee vallen hier samen, en dat verschil blijft zichtbaar in
     `aan` zodat een optelling over een portefeuille later per pand kan dedupen. */
  return kop({
    panden: rij.map(({ pand: _p, ...r }) => r),
    dak: {
      magToerekenen: true, aan: AAN.PAND, panden: ids, dubbel_overgeslagen,
      aantal_verblijfsobjecten: aantal, genegeerd,
      waarom: 'dit pand telt één verblijfsobject en dat is dit adres; het dak van het pand hoort dus bij dit adres.',
    },
    oppervlak,
    potentieel: potentieel({
      magToerekenen: true, aan: AAN.PAND, panden: ids,
      waarom: 'het pand heeft één verblijfsobject, dus het dakpotentieel van het pand is dat van dit adres.',
      besluit: besluitstap({ rol, rolInfo, beschiktOverDak }),
    }),
  });
}

/* --------------------------------------------------------- één pand (REGEL 4)
   Bij `bedrijfspand`, `kantoorpand`, `complex`, `vve` en de rest met entiteit
   `pand` IS het pand de entiteit. Het aantal verblijfsobjecten doet er voor de
   dakvraag dan niet toe: een kantoorpand met twaalf units heeft één dak en dat
   hoort bij het pand. Daarom weigert REGEL 2 hier NIET — zij geldt alleen waar
   een verblijfsobject de entiteit is. */
function eenPand({ kop, rij, dubbel_overgeslagen, genegeerd, panden, eersteVbo, rol, rolInfo, beschiktOverDak, vastgoedtype }) {
  const pw = gemeten(panden[0]) || rij[0]?.pand || null;
  const ids = rij.map((r) => r.pand_id);

  if (!ids.length) {
    const bron = panden[0];
    const waarom =
      (bron?.waarom ? `${bron.waarom}. ` : '') +
      'Zonder pandidentiteit uit de Basisregistratie is er geen pand om het dak aan toe te ' +
      'rekenen. Wij vullen dat niet in met het adres.';
    return kop({
      panden: [],
      dak: { ...weiger(waarom, AAN.PAND), panden: [], dubbel_overgeslagen, aantal_verblijfsobjecten: null, genegeerd },
      oppervlak: { ...weiger(waarom, AAN.PAND), basis: null, m2: null, m2_min: null, m2_max: null },
      potentieel: potentieel({
        magToerekenen: false, aan: AAN.PAND,
        waarom: 'zonder pandidentiteit is er geen dak waar een potentieel op gebaseerd kan worden.',
      }),
    });
  }

  const aantal = getalOf(pw?.aantal_verblijfsobjecten);
  const min = getalOf(pw?.oppervlakte_min);
  const max = getalOf(pw?.oppervlakte_max);

  let oppervlak;
  if (aantal === 1) {
    /* Eén eenheid: het oppervlak van de eenheid en dat van het pand vallen
       samen. Het getal van het verblijfsobject gaat voor, want dat is gemeten
       op het object zelf. Utrechtseweg 310 Arnhem: 1.741 m², één
       verblijfsobject. */
    const m2 = getalOf(eersteVbo?.oppervlakte_m2) ?? (min !== null && min === max ? min : null);
    oppervlak = m2 !== null
      ? {
        magToerekenen: true, aan: AAN.PAND,
        basis: eersteVbo?.oppervlakte_m2 != null ? BASIS.VERBLIJFSOBJECT : BASIS.PAND,
        m2, m2_min: min, m2_max: max,
        waarom: 'dit pand heeft één verblijfsobject, dus het oppervlak van de eenheid en dat van het pand vallen samen.',
      }
      : {
        ...weiger('de Basisregistratie geeft voor dit pand geen oppervlakte.', AAN.PAND),
        basis: null, m2: null, m2_min: min, m2_max: max,
      };
  } else if (min !== null) {
    /* Meer dan één eenheid, of een onbekend aantal: de BAG geeft dan een band
       PER EENHEID en geen pandtotaal. Die band optellen tot een pandoppervlak
       zou een verzonnen getal zijn, en het oppervlak van één eenheid aan het
       pand toerekenen is de dubbele toerekening in spiegelvorm: in een
       rapportage over een complex heeft "deze eenheid" geen betekenis, want de
       lezer is de vereniging of de verhuurder. */
    oppervlak = {
      magToerekenen: true, aan: AAN.PAND, basis: BASIS.PAND_PER_EENHEID,
      m2: null, m2_min: min, m2_max: max,
      waarom:
        'de Basisregistratie geeft hier een oppervlakteband per eenheid en geen pandtotaal. ' +
        'Wij tellen die band niet op tot één getal en rekenen het oppervlak van één eenheid ' +
        'niet aan het hele pand toe.',
    };
  } else {
    oppervlak = {
      ...weiger(
        'de Basisregistratie geeft voor dit pand geen oppervlakte per eenheid, en het oppervlak ' +
        'van één verblijfsobject is niet het oppervlak van het pand.',
        AAN.PAND,
      ),
      basis: null, m2: null, m2_min: null, m2_max: null,
    };
  }

  /* REGEL 4. Bij een VvE of een complex is het pand de entiteit; het dak hoort
     dan bij precies de lezer van het rapport. Bij een individueel pandtype geldt
     hetzelfde om een andere reden: het dak is van het pand, en meer eenheden
     onder dat dak verandert daar niets aan. */
  const dakWaarom = VASTGOEDTYPEN[vastgoedtype]?.collectief
    ? 'deze rapportage gaat over het pand zelf — de vereniging of het complex — en het dak ' +
      'hoort bij het pand. Er is hier geen eenheid waaraan het dak ten onrechte zou kunnen toevallen.'
    : 'het dak hoort bij het pand, en deze rapportage gaat over dat pand.'
      + (aantal !== null && aantal > 1
        ? ` Het pand telt ${aantal} verblijfsobjecten; dat verandert niets aan de dakvraag, want het dak is van het pand en niet van een eenheid.`
        : '');

  return kop({
    panden: rij.map(({ pand: _p, ...r }) => r),
    dak: {
      magToerekenen: true, aan: AAN.PAND, panden: ids, dubbel_overgeslagen,
      aantal_verblijfsobjecten: aantal, genegeerd, waarom: dakWaarom,
    },
    oppervlak,
    potentieel: potentieel({
      magToerekenen: true, aan: AAN.PAND, panden: ids,
      waarom: 'het dakpotentieel hoort bij het pand waar deze rapportage over gaat.',
      besluit: besluitstap({ rol, rolInfo, beschiktOverDak }),
    }),
  });
}

/* ------------------------------------------- meerdere panden (REGEL 5 EN 6)
   Portefeuille, winkelcentrum, corporatiebezit: meerdere panden, en soms
   meerdere adressen in hetzelfde pand. Twee dingen moeten hier kloppen:

     a. elk pand telt één keer — ook als het via drie adressen binnenkomt;
     b. een pand waarvan de portefeuille maar een deel van de eenheden bezit,
        levert GEEN dak. Anders krijgt een corporatie met twee van de veertig
        appartementen het hele complexdak in haar portefeuilleoverzicht, en
        krijgt de VvE hetzelfde dak nog een keer. Dát is de dubbele toerekening
        die PROP-01 uitsluit. */
function meerderePanden({ kop, rij, dubbel_overgeslagen, genegeerd, uniek, rol, rolInfo, beschiktOverDak, type }) {
  const metDak = [];
  const metBesluit = [];
  const details = rij.map((r) => {
    const aantal = getalOf(r.pand?.aantal_verblijfsobjecten);
    let dakrecht = false;
    let waarom;
    if (r.eigen_verblijfsobjecten === 0) {
      /* Er zijn voor dit pand geen losse eenheden aangedragen: het PAND is het
         object in deze verzameling, en het dak hoort bij het pand.

         Dat de aanvrager pandgegevens heeft meegestuurd, is hier géén argument:
         die staan er bij elk adres bij. Alleen de afwezigheid van eenheden zegt
         dat het pand zelf het object is. */
      dakrecht = true;
      waarom = 'dit pand hoort als geheel tot deze verzameling, dus het dak hoort bij deze entiteit.';
    } else if (aantal === null) {
      /* REGEL 2, opnieuw en nu per pand: niet weten hoeveel eenheden er onder
         dit dak zitten is geen reden om het hele dak aan deze verzameling toe te
         rekenen. */
      waarom =
        `van dit pand zitten ${r.eigen_verblijfsobjecten} eenheid(en) in deze verzameling, en de ` +
        'Basisregistratie geeft geen aantal verblijfsobjecten voor het pand. Dan is niet ' +
        'vastgesteld of de verzameling het hele pand omvat, en rekenen wij het dak niet toe.';
    } else if (aantal > r.eigen_verblijfsobjecten) {
      waarom =
        `deze verzameling bevat ${r.eigen_verblijfsobjecten} van de ${aantal} verblijfsobjecten in ` +
        'dit pand. Het dak hoort bij het hele pand en is dus niet van deze verzameling alleen.';
    } else {
      dakrecht = true;
      waarom =
        `deze verzameling bevat alle ${aantal} verblijfsobjecten in dit pand, dus het dak hoort bij deze entiteit.`;
    }
    (dakrecht ? metDak : metBesluit).push(r.pand_id);
    return {
      pand_id: r.pand_id, via: r.via, aantal_verblijfsobjecten: aantal,
      eigen_verblijfsobjecten: r.eigen_verblijfsobjecten, dakrecht, waarom,
    };
  });

  const aan = type.entiteit === 'portefeuille'
    ? AAN.PORTEFEUILLE
    : (rij.length > 1 ? AAN.PANDEN : AAN.PAND);

  /* REGEL 5 in één getal: hoeveel keer is er een pand aangedragen dat al in de
     lijst stond? Dat getal hoort in de uitkomst, want anders is "elk pand één
     keer" niet te meten. */
  const dakWaarom = metDak.length
    ? `${metDak.length} ${metDak.length === 1 ? 'pand' : 'panden'} met dakrecht, elk pand één keer geteld` +
      (dubbel_overgeslagen > 0
        ? `; ${dubbel_overgeslagen} keer is hetzelfde pand opnieuw aangedragen en niet opnieuw meegeteld.`
        : '.')
    : rij.length === 0
      ? 'er is geen pand aangedragen. Een lege verzameling levert geen dak; wij leiden er ook geen uit af.'
      : 'geen enkel pand in deze verzameling levert een dak dat aan deze entiteit toehoort: ' +
        'overal gaat het om een deel van de eenheden onder een gedeeld dak, of het aantal ' +
        'eenheden onder dat dak is niet vastgesteld.';

  /* Oppervlak over meerdere panden: optellen over de UNIEKE verblijfsobjecten.
     Dat is het enige oppervlak dat echt van deze verzameling is. De pandband
     uit de BAG is een band per eenheid en mag nooit worden opgeteld. */
  const metOpp = uniek.waarden.filter((v) => getalOf(v.oppervlakte_m2) !== null);
  const somOpp = metOpp.reduce((t, v) => t + getalOf(v.oppervlakte_m2), 0);
  const oppervlak = metOpp.length && !uniek.zonder_id.length
    ? {
      magToerekenen: true, aan, basis: BASIS.VERBLIJFSOBJECT,
      m2: Math.round(somOpp * 10) / 10,
      m2_min: null, m2_max: null,
      volledig: metOpp.length === uniek.waarden.length,
      waarom:
        `som over ${metOpp.length} ${metOpp.length === 1 ? 'verblijfsobject' : 'verblijfsobjecten'}, ` +
        'elk object één keer' +
        (metOpp.length === uniek.waarden.length
          ? '.'
          : `; voor ${uniek.waarden.length - metOpp.length} object(en) geeft de Basisregistratie geen oppervlakte en die zijn niet geschat.`),
    }
    : {
      ...weiger(
        uniek.zonder_id.length
          ? 'een van de verblijfsobjecten heeft geen identificatie en is daardoor niet op dubbeling ' +
            'te toetsen. Een som waarin hetzelfde object twee keer kan zitten, drukken wij niet af.'
          : uniek.waarden.length === 0
            ? 'er zijn geen verblijfsobjecten aangedragen, en het oppervlak van deze verzameling is ' +
              'niet uit de panden af te leiden: de BAG geeft per pand een band per eenheid en geen pandtotaal.'
            : 'geen van de aangedragen verblijfsobjecten heeft een oppervlakte in de Basisregistratie. ' +
              'De oppervlakteband van een pand is een band per eenheid en mag niet worden opgeteld.',
        aan,
      ),
      basis: null, m2: null, m2_min: null, m2_max: null, volledig: false,
    };

  return kop({
    panden: details,
    dak: {
      magToerekenen: metDak.length > 0, aan, panden: metDak, dubbel_overgeslagen,
      aantal_verblijfsobjecten: null, genegeerd, waarom: dakWaarom,
    },
    oppervlak,
    potentieel: potentieel({
      magToerekenen: metDak.length > 0 || metBesluit.length > 0,
      aan,
      panden: metDak,
      panden_met_besluit: metBesluit,
      /* REGEL 6. Het potentieel is de som over de panden met dakrecht, elk pand
         één keer. De panden zonder dakrecht verdwijnen niet uit het rapport —
         zij staan apart, met een besluitvormingsstap, want daar is het dak van
         de vereniging of de verhuurder. */
      waarom: metDak.length
        ? `het potentieel is de som over ${metDak.length} ${metDak.length === 1 ? 'pand' : 'panden'}, elk pand één keer` +
          (metBesluit.length
            ? `. ${metBesluit.length} pand(en) staan apart: daar bezit deze entiteit niet het hele pand.`
            : '.')
        : 'er is geen pand in deze verzameling waarvan het dak aan deze entiteit toehoort; het ' +
          'potentieel van de gedeelde daken staat apart, met een besluit per gebouw.',
      besluit: besluitstap({
        rol, rolInfo, beschiktOverDak,
        dakElders: metDak.length === 0 && metBesluit.length > 0,
        meerEigenaren: metBesluit.length > 0,
      }),
    }),
  });
}

/* ------------------------------------------------------------------- REGEL 6
   De optelling zelf. Zij staat hier en niet in de rekenmodule, omdat de
   deduplicatie de rekenstap is die fout gaat: twee adressen in één pand gaven
   in fase 1 twee keer hetzelfde dak.

   `perPand` is een Map of een gewoon object, GESLEUTELD OP PAND-ID. Die vorm is
   geen stijlkeuze: een lijst met waarden kan hetzelfde pand twee keer bevatten,
   een sleutel niet. */
export function somPotentieel(toerekening, perPand) {
  const p = toerekening?.potentieel;
  /* Een lege pandenlijst is geen optelling van nul maar een weigering met een
     reden: er is geen pand waarvan het dak aan deze entiteit toehoort. */
  if (!p?.magToerekenen || !p.panden?.length) {
    return {
      toonbaar: false, volledig: false, kwp: null, kwh: null,
      panden_meegeteld: [], panden_zonder_waarde: [], genegeerd: [],
      waarom: p?.waarom || 'er is geen toerekening die een optelling toestaat.',
    };
  }
  const lees = (id) => (perPand instanceof Map ? perPand.get(id) : perPand?.[id]);
  const alleSleutels = perPand instanceof Map ? [...perPand.keys()] : Object.keys(perPand || {});

  const meegeteld = [];
  const zonder = [];
  let kwp = 0;
  let kwh = 0;
  /* ========================================================================
     TWEE TELLERS, OMDAT NUL EN NIET-GEMETEN NIET HETZELFDE ZIJN
     ------------------------------------------------------------------------
     GEMETEN BIJ HET AANSLUITEN VAN DE PORTEFEUILLEWEG (G-bba68675, 6 december
     2026): over twee panden met elk een dakoppervlak maar ZONDER specifieke
     opbrengst gaf deze functie `kwp: 1828.4` en `kwh: 0`. Het vermogen was
     juist; de nul was een verzinsel. `rekenZonOpTotaal()` levert zonder
     PVGIS-opbrengst status GEEN_OPBRENGST en `kwh_getoond: null`, en die drie
     nullen werden hier bij nul opgeteld en als nul afgedrukt — "deze
     portefeuille levert 0 kWh per jaar" op panden met samen 1.828 kWp.

     DAT GEBREK BESTOND AL EN WAS NIET TE MERKEN, want deze functie had geen
     productie-aanroeper. Vandaar twee tellers: `kwh` blijft null zolang geen
     enkel pand een opbrengst leverde, en wordt een getal zodra er één is. Het
     getal zelf is niet veranderd.
     ==================================================================== */
  let kwpGeteld = 0;
  let kwhGeteld = 0;
  for (const id of p.panden) {
    const w = lees(id);
    const vKwp = getalOf(w?.kwp);
    const vKwh = getalOf(w?.kwh);
    /* Een negatieve opbrengst is geen gegeven maar een storing. Een stub met een
       negatieve E_y leverde in fase 1 een negatieve jaaropbrengst in een
       klantdocument, met EINDOORDEEL PASS. */
    if ((vKwp === null || vKwp < 0) && (vKwh === null || vKwh < 0)) { zonder.push(id); continue; }
    if (vKwp !== null && vKwp >= 0) { kwp += vKwp; kwpGeteld += 1; }
    if (vKwh !== null && vKwh >= 0) { kwh += vKwh; kwhGeteld += 1; }
    meegeteld.push(id);
  }

  /* Een waarde voor een pand dat NIET in de toerekening zit, telt niet mee.
     Anders blaast een pand uit een andere portefeuille — of hetzelfde pand
     onder een tweede sleutel — het totaal op. */
  const genegeerd = alleSleutels.filter((id) => !p.panden.includes(id));

  return {
    toonbaar: meegeteld.length > 0,
    volledig: zonder.length === 0 && meegeteld.length === p.panden.length,
    /* Afronden NA het optellen. Gemeten in node 24: 100,9 + 30 + 12,3 geeft in
       binaire floats 143,20000000000002. Zonder deze afronding komt dat getal
       zo in een rapport te staan. */
    kwp: kwpGeteld ? Math.round(kwp * 10) / 10 : null,
    kwh: kwhGeteld ? Math.round(kwh) : null,
    panden_meegeteld: meegeteld,
    /* HOEVEEL PANDEN ER ACHTER ELK VAN DE TWEE GETALLEN ZITTEN. Zonder deze
       twee is `kwp: 1828.4` naast `kwh: null` niet te verklaren, en is ook niet
       te zien dat een vermogen over MEER panden gaat dan de opbrengst. */
    panden_met_vermogen: kwpGeteld,
    panden_met_opbrengst: kwhGeteld,
    panden_zonder_waarde: zonder,
    genegeerd,
    waarom: meegeteld.length
      ? `som over ${meegeteld.length} ${meegeteld.length === 1 ? 'pand' : 'panden'}, elk pand één keer` +
        (zonder.length ? `; voor ${zonder.length} pand(en) is geen bruikbare waarde geleverd en die zijn niet geschat.` : '.')
      : 'voor geen van de panden is een bruikbare waarde geleverd. Wij vullen dat niet met een schatting.',
  };
}
