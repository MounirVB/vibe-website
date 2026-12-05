/* ============================================================================
   GEBIEDSPROFIELEN · DE §16-KENMERKEN — WAT GEEN TELLING IS
   ----------------------------------------------------------------------------
   §16 vraagt veertien gegevensgroepen in een gebiedsprofiel. `VELDEN` in
   velden.mjs draagt er negen, en alle negen zijn een TELLING: een eindig getal
   met een noemer van dezelfde objectsoort. Vijf van de veertien zijn dat niet,
   en dat is geen gemak maar een eigenschap van het gegeven:

     een netbeheerdersnaam heeft geen noemer;
     een congestiestand is een KLEUR per netvlak en per richting;
     een netuitbreiding is een project met een jaar;
     een sectorverdeling is een verdeling met een locatiequotiënt;
     een bekendmaking is een publicatie met een identificatie.

   WAAROM ZE NIET IN `VELDEN` ZIJN GEDUWD. `maakVeld()` eist een getal en een
   noemer, en die eis is de hele waarde van die laag. Een kenmerk dat daar
   binnenkomt, moet die eis verzwakken — en dan verzwakt hij voor de negen
   tellingen mee. Daarom een TWEEDE boek met zijn EIGEN eisen, en die zijn niet
   losser maar anders:

     1. de sleutel staat in `KENMERKEN`, met zijn §16-veldnummer;
     2. er is een ROUTE uit bronmeting.mjs, dus er is een bronnaam die de
        licentiepoort kan plaatsen. Een kenmerk zonder route is net zo
        onnavolgbaar als een getal zonder route;
     3. er staat een METHODE in woorden bij;
     4. de herkomst is een waarde uit `HERKOMST` — §16 eist uitdrukkelijk
        onderscheid tussen feit, afgeleid gegeven, indicatieve berekening en
        ontbrekend gegeven, en een kenmerk zonder herkomstklasse maakt dat
        onderscheid onmogelijk;
     5. de waarde is een OBJECT of een niet-lege tekst, nooit een kaal getal.
        Een kaal getal hoort in `VELDEN`, met een noemer. Deze regel houdt de
        twee boeken gescheiden in plaats van ze te laten overlappen;
     6. `toetsGeenAansluituitspraak()` uit capaciteit/model.mjs loopt over de
        waarde. Dat is de harde grens van §11 en §17 — geen aansluitwaarde,
        geen gecontracteerd vermogen, geen wachtrijpositie, geen garantie — en
        zij wordt hier UITGEOEFEND en niet herhaald. Zonder deze stap kan een
        aanroeper een wachtrijpositie in een gebiedsprofiel zetten en komt er
        nergens een bevinding uit.

   ───────────────────── TWEE KENMERKEN DIE NIET TE VULLEN ZIJN ──────────────
   Zij staan hier WEL, en dat is het verschil tussen een gat en een stilte.
   §16 noemt ze, dus een profiel dat ze niet kent, kan ook niet melden dat ze
   ontbreken — en dan leest de lezer een profiel met twaalf groepen als een
   volledig profiel.

     energielabelverdeling (§16-veld 8)  EP-Online staat in RECHTEN op
       `klantrapport: false` en er is geen sleutel in de omgeving. Een
       labelverdeling per gebied is dus niet te vullen én niet te publiceren.
     elektrificatie (§16-veld 12)  er is in deze repository GEEN gemeten bron
       voor laadpunten, warmtepompen of EV-dichtheid per gebied. Gemeten met
       een grep over scripts/ en api/: het woord komt alleen voor als
       SEO-paginafamilie en als conversie-intentie, nergens als gebiedsgrootheid.

   Beide dragen `route: null`, en `maakKenmerk()` WEIGERT een kenmerk zonder
   route. Zij kunnen dus alleen vervallen, met hun reden — precies zolang er
   geen bron is.

   ─────────────────── WAAROM DIT NIET IN HET BESTAND WORDT BEWAARD ──────────
   De kenmerken worden bij het LEZEN van een profiel afgeleid en niet in
   `data/gebiedsprofielen/**` geschreven. Drie gemeten redenen:

     · alle vijf de bronnen zijn LOKAAL — data/bewijs/netbeheerders.json,
       data/bewijs/bedrijfstakken.json, data/initiatieven/initiatieven.json en
       de werkkopie in `.sync/capaciteit/` — dus de afleiding kost nul
       verzoeken en kan bij elke lezing opnieuw;
     · de klokken lopen ver uiteen. De capaciteitskaart heeft in
       integratiebeheer.mjs `actualisatie: {dagen: 1}`, het profiel zelf hangt
       aan bronnen van dagactueel tot twee keer per jaar. Een congestiestand
       die in een profiel wordt bevroren, is de dag erna een oud getal met een
       verse peildatum ernaast — en dat is erger dan geen getal;
     · een bewaard kenmerk zou `PROFIELVERSIE` verhogen en daarmee alle 342
       bestanden op reden VORM verouderen. Dat is een herschrijving van de
       profielmap en geen gegevenswinst.

   DE PRIJS DAARVAN STAAT HIER OOK: wie een profielbestand LOS leest, ziet de
   §16-kenmerken niet. `scope16.mjs` meet daarom op de afleiding en niet op het
   bestand, en zegt dat erbij.
   ========================================================================== */
import { HERKOMST, STATUS, netbeheerder as netbeheerderAdapter } from '../bronnen.mjs';
import { toetsGeenAansluituitspraak, GELDT_NIET_VOOR } from '../capaciteit/model.mjs';
import { ROUTES } from './bronmeting.mjs';

/* ====================================================== HET KENMERKENBOEK */
/**
 * De vijf §16-groepen die geen telling zijn, plus de twee die §16 noemt en
 * die vandaag niet te vullen zijn.
 *
 * `veld16` is het nummer van de opsomming in §16 van de opdracht, geteld in de
 * volgorde waarin zij daar staat. Dat nummer is het enige dat een lezer aan de
 * opdracht kan terugkoppelen; een naam verandert, een plaats in de opsomming
 * niet.
 *
 * `publiek` is dezelfde extra rem als in `VELDEN`: hij is nooit een vrijbrief.
 * Het echte recht komt uit `RECHTEN` via de route, en dat wordt in
 * `profiel.mjs` → `voorSeo()` uitgeoefend.
 */
export const KENMERKEN = Object.freeze({
  bedrijfssectoren: {
    titel: 'Bedrijfssectoren in dit gebied',
    veld16: 7,
    route: 'cbs_bedrijfstakken',
    publiek: true,
    /* Een vestigingsverdeling is een telling van het CBS en geen afleiding van
       ons; de locatiequotiënt die het register erbij zet, is dat wél. Daarom
       staat de herkomst per kenmerk bij de WAARDE en niet hier vast. */
  },
  energielabelverdeling: {
    titel: 'Energielabels in dit gebied',
    veld16: 8,
    route: null,
    publiek: false,
    niet_te_vullen:
      'EP-Online staat in RECHTEN op `klantrapport: false` met licentietitel "Geen open '
      + 'licentie", en er is geen sleutel in de omgeving. Een labelverdeling per gebied is dus '
      + 'niet op te halen en zou ook niet in een klantdocument mogen. Een ontbrekend label is '
      + 'bovendien geen slecht label — dat voorbehoud staat al in bronnen.mjs.',
  },
  netbeheerder: {
    titel: 'Netbeheerder van dit gebied',
    veld16: 9,
    route: 'netbeheerder_register',
    publiek: true,
  },
  netcongestie: {
    titel: 'Netcongestie in dit gebied',
    veld16: 10,
    route: 'capaciteitskaart_voorraad',
    /* NOOIT PUBLIEK. `PER_GEBRUIKSVORM.SEO_PAGINA` staat op GEWEIGERD en
       `RECHTEN.capaciteitskaart.publiek` op false. Deze vlag is de eerste van
       de twee remmen; de tweede is de echte. */
    publiek: false,
  },
  netuitbreidingen: {
    titel: 'Geplande netuitbreidingen in dit gebied',
    veld16: 11,
    route: 'capaciteitskaart_voorraad',
    publiek: false,
  },
  elektrificatie: {
    titel: 'Elektrificatie in dit gebied',
    veld16: 12,
    route: null,
    publiek: false,
    niet_te_vullen:
      'er is in deze repository geen gemeten bron voor laadpunten, warmtepompen of '
      + 'voertuigdichtheid per gebied. Zolang die er niet is, zou elk getal hier een schatting '
      + 'zijn die als gebiedsgrootheid leest, en §16 verbiedt een fictief gebiedsverbruik.',
  },
  lokale_initiatieven: {
    titel: 'Lokale energie-initiatieven',
    veld16: 13,
    route: 'initiatievenregister',
    publiek: true,
  },
  collectieve_oplossingen: {
    titel: 'Collectieve energieoplossingen die hier spelen',
    veld16: 14,
    route: 'initiatievenregister',
    publiek: true,
  },
});

/** De §16-veldnummers die dit boek dekt, voor `scope16.mjs`. */
export const KENMERK_VELD16 = Object.freeze(
  Object.fromEntries(Object.entries(KENMERKEN).map(([k, v]) => [k, v.veld16])),
);

const isTekst = (x) => typeof x === 'string' && x.trim() !== '';

/**
 * Een kenmerk dat vervalt, met de reden. Dit is een WAARDE en geen fout.
 *
 * `register_niet_gelezen` IS EEN EIGEN STAND EN GEEN NUANCE. Er zijn twee
 * redenen waarom een kenmerk leeg is en zij vragen een andere vervolgstap:
 *
 *   het register IS gelezen en dit gebied staat er niet in  → een gat in de
 *     dekking van de bron, en daar is niets aan te doen zonder een andere bron;
 *   het register is NIET gelezen                            → er is hier
 *     helemaal niets gemeten, en dat is een operationele toestand.
 *
 * Zonder dat onderscheid leest de tweede als de eerste, en dan meldt de
 * §16-scopepoort een ontbrekende werkkopie als een ontbrekend gegeven. Dat is
 * dezelfde fout als een afwezige waarde die als waarde leest.
 */
export function vervallenKenmerk(waarom, { register_niet_gelezen: registerNietGelezen = false } = {}) {
  return Object.freeze({
    vervallen: true,
    waarde: null,
    waarom: String(waarom || 'geen reden opgegeven'),
    register_niet_gelezen: Boolean(registerNietGelezen),
  });
}

/**
 * Bouwt één §16-kenmerk, of laat het vervallen met de reden.
 *
 * De zes eisen uit de kop van dit bestand staan hieronder in dezelfde orde.
 * Elke weigering noemt de sleutel, zodat een profiel met tien kenmerken te
 * herleiden is zonder de aanroep ernaast te leggen.
 */
export function maakKenmerk(sleutel, {
  waarde, route = null, methode = null, herkomst = null, peildatum = null, let_op = null,
} = {}) {
  const def = KENMERKEN[sleutel];
  if (!def) {
    return vervallenKenmerk(`'${sleutel}' staat niet in het kenmerkenboek van een gebiedsprofiel`);
  }
  if (def.niet_te_vullen) {
    return vervallenKenmerk(`${def.titel}: ${def.niet_te_vullen}`);
  }
  const gekozenRoute = route || def.route;
  if (!gekozenRoute || !ROUTES[gekozenRoute]) {
    return vervallenKenmerk(
      `${def.titel}: '${gekozenRoute}' is geen gemeten route uit bronmeting.mjs. Zonder route is `
      + 'er geen bronnaam die de licentiepoort kan plaatsen, en dan weigert L1 het hele document.',
    );
  }
  if (!isTekst(methode)) {
    return vervallenKenmerk(
      `${def.titel}: er staat geen methode bij, en dan zegt het kenmerk niet waarover het gaat`,
    );
  }
  if (!herkomst || !Object.values(HERKOMST).includes(herkomst)) {
    return vervallenKenmerk(
      `${def.titel}: '${herkomst}' is geen herkomstklasse uit HERKOMST. §16 eist onderscheid `
      + 'tussen een feit, een afgeleid gegeven, een indicatieve berekening en een ontbrekend '
      + 'gegeven; zonder klasse is dat onderscheid er niet.',
    );
  }
  /* EEN KAAL GETAL HOORT IN `VELDEN`. Deze regel is er niet om streng te doen:
     zij houdt de twee boeken gescheiden. Een getal zonder noemer is in een
     gebiedsprofiel het gat dat `velden.mjs` juist dichtzet. */
  if (typeof waarde === 'number') {
    return vervallenKenmerk(
      `${def.titel}: een kaal getal is geen kenmerk maar een telling. Zet het met `
      + '`maakVeld()` in VELDEN, zodat het een noemer en een dekkingsregel krijgt.',
    );
  }
  const heeftInhoud = isTekst(waarde)
    || (waarde && typeof waarde === 'object' && Object.keys(waarde).length > 0);
  if (!heeftInhoud) {
    return vervallenKenmerk(`${def.titel}: er is niets gemeten (${JSON.stringify(waarde ?? null)})`);
  }
  const grens = toetsGeenAansluituitspraak({ waarde }, sleutel);
  if (!grens.ok) {
    /* DIT IS DE ENIGE WEIGERING DIE OVER ONS GAAT EN NIET OVER DE BRON. §11 en
       §17 verbieden een uitspraak over een individuele aansluiting; komt die
       toch binnen, dan vervalt het kenmerk mét de vindplaats, zodat de
       aanroeper weet welk veld hij moet weghalen. */
    return vervallenKenmerk(
      `${def.titel}: dit kenmerk draagt een verboden aansluituitspraak — `
      + grens.bevindingen.map((b) => `${b.pad} (${b.waarom})`).join('; '),
    );
  }

  const r = ROUTES[gekozenRoute];
  return Object.freeze({
    vervallen: false,
    sleutel,
    titel: def.titel,
    veld16: def.veld16,
    waarde,
    route: gekozenRoute,
    bron: r.bronnaam,
    methode: String(methode).trim(),
    herkomst,
    peildatum: peildatum || null,
    publiek: Boolean(def.publiek),
    /* HET VOORBEHOUD REIST MEE IN DE WAARDE EN NIET IN DE OPMAAK. Een
       gebiedskenmerk is nooit een uitspraak over één aansluiting; die lijst
       staat op één plek (capaciteit/model.mjs) en wordt hier geleend. */
    geldt_voor: 'GEBIED',
    geldt_niet_voor: GELDT_NIET_VOOR,
    let_op: let_op || null,
  });
}

/** Alle gevulde kenmerken. */
export function gevuldeKenmerken(kenmerken) {
  return Object.entries(kenmerken || {}).filter(([, v]) => v && v.vervallen === false);
}

/**
 * Alle vervallen kenmerken, met hun reden.
 *
 * `register_niet_gelezen` REIST MEE, en dat is geen uitbreiding maar een
 * reparatie. Deze functie liet de vlag vallen die `vervallenKenmerk()` juist
 * zet, en daarmee werd de DRIETALLIGHEID bij de eerste doorgeefstap plat:
 * een lezer van deze lijst kon niet meer zien of een kenmerk leeg is omdat het
 * register is gelezen en dit gebied er niet in staat, of omdat er niets is
 * gelezen. Gemeten gevolg: de congestieroute van de CLI meldde Arnhem als
 * "niet gemeten" terwijl de voorraad wél was gelezen en Arnhem er alleen niet
 * in stond — twee verschillende uitkomsten die als één lazen.
 */
export function vervallenKenmerken(kenmerken) {
  return Object.entries(kenmerken || {})
    .filter(([, v]) => v && v.vervallen === true)
    .map(([sleutel, v]) => ({
      sleutel,
      waarom: v.waarom,
      register_niet_gelezen: Boolean(v.register_niet_gelezen),
    }));
}

/* ============================================================================
   DE VIJF AFLEIDINGEN
   ----------------------------------------------------------------------------
   Elke functie hieronder is SYNCHROON, raakt geen netwerk en krijgt haar
   register als gewone invoer. Dat is dezelfde keuze als in profiel.mjs en om
   dezelfde reden: wie ophaalt, is de aanroeper, en een afleiding moet
   toetsbaar zijn zonder bron.
   ========================================================================== */

/**
 * §16-veld 9 — de netbeheerder van een gemeente.
 *
 * LEENT `netbeheerder()` UIT bronnen.mjs en bouwt de afleiding niet opnieuw.
 * Die adapter kent de val die hier al een ronde heeft gekost: het register
 * draagt `verdeling` en niet `alternatieven`, en bij 31 van de 342 gemeenten
 * is de toewijzing niet heel.
 *
 * BIJ `VERDEELD` KOMT ER GEEN NAAM UIT. Het register zegt dat zelf, in
 * transportvormen.json: "Bij VERDEELD mag geen enkele netbeheerder als DE
 * netbeheerder van die gemeente worden genoemd." Gemeten: gemeente 1696 is
 * 53,5 % Liander en 46,5 % Stedin. Wie daar 'Liander' afdrukt, noemt voor bijna
 * de helft van het gebied de verkeerde partij.
 */
export function kenmerkNetbeheerder(gemeentecode, register, { peildatum = null } = {}) {
  const uit = netbeheerderAdapter(gemeentecode, register);
  if (uit.status !== STATUS.GEMETEN) {
    return vervallenKenmerk(`${KENMERKEN.netbeheerder.titel}: ${uit.waarom || 'niet gemeten'}`);
  }
  const w = uit.waarde;
  if (w.zekerheid === 'VERDEELD') {
    return vervallenKenmerk(
      `${KENMERKEN.netbeheerder.titel}: deze gemeente is over meer dan één netbeheerder verdeeld `
      + `(${w.verdeling.map((v) => `${v.label} ${v.aandeel} %`).join(', ')}). Het register schrijft `
      + 'voor dat er dan geen enkele als DE netbeheerder wordt genoemd.',
    );
  }
  return maakKenmerk('netbeheerder', {
    waarde: {
      netbeheerder: w.netbeheerder,
      zekerheid: w.zekerheid,
      aandeel_grootste_pct: w.aandeel_grootste,
      verdeling: w.verdeling,
      ook_actief: w.alternatieven.map((a) => a.label),
    },
    methode:
      'steekproefpunten in het netbeheergebied per gemeentegrens, met de zekerheidsklasse van het '
      + 'register (EENDUIDIG, OVERWEGEND, VERDEELD)',
    herkomst: HERKOMST.AFGELEID,
    peildatum: register?.bron_datum || peildatum,
    let_op: w.zekerheid === 'OVERWEGEND'
      ? `${w.aandeel_grootste} % van de steekproefpunten valt in dit netgebied; in de rest van de `
        + 'gemeente is een andere netbeheerder actief'
      : null,
  });
}

/**
 * §16-veld 7 — de sectorverdeling van een gemeente.
 *
 * DRIE DINGEN DIE HIER ZIJN GEMETEN EN DIE DE UITKOMST BEPALEN:
 *
 *   1. de noemer is `totaal_secties` en niet `totaal_cbs`. Het CBS rondt per
 *      sectie af, dus de secties tellen niet altijd op tot het gemeentetotaal;
 *      het register houdt het verschil bij in `afronding_verschil`. Een
 *      aandeel tegen het CBS-totaal sluit daardoor niet op 100 %;
 *   2. een locatiequotiënt gaat alleen mee wanneer het register hem
 *      publiceerbaar noemt. Onder 50 vestigingen staat `lq_publiceerbaar` op
 *      false, en dan is het quotiënt ruis;
 *   3. de verdeling wordt NIET afgekapt op een top-n hier. Afkappen is een
 *      opmaakkeuze en hoort bij de lezer, niet bij het gegeven.
 */
export function kenmerkBedrijfssectoren(gemeentecode, register, { peildatum = null } = {}) {
  const titel = KENMERKEN.bedrijfssectoren.titel;
  const g = register?.per_gemeente?.[String(gemeentecode)];
  if (!g) {
    return vervallenKenmerk(
      `${titel}: gemeentecode ${gemeentecode} staat niet in het bedrijfstakkenregister`,
    );
  }
  const takken = Array.isArray(g.takken) ? g.takken : [];
  if (!takken.length) {
    return vervallenKenmerk(`${titel}: het register draagt voor deze gemeente geen enkele tak`);
  }
  const noemer = Number(g.totaal_secties);
  if (!Number.isFinite(noemer) || noemer <= 0) {
    return vervallenKenmerk(
      `${titel}: het register draagt geen bruikbaar sectietotaal (${JSON.stringify(g.totaal_secties)}), `
      + 'en zonder noemer is een aandeel geen aandeel',
    );
  }
  return maakKenmerk('bedrijfssectoren', {
    waarde: {
      vestigingen_totaal: noemer,
      vestigingen_totaal_cbs: Number.isFinite(Number(g.totaal_cbs)) ? Number(g.totaal_cbs) : null,
      afronding_verschil: Number.isFinite(Number(g.afronding_verschil)) ? Number(g.afronding_verschil) : null,
      periode: register.periode || null,
      sectoren: takken.map((t) => ({
        letter: t.letter,
        naam: t.naam,
        vestigingen: t.vestigingen,
        aandeel_pct: t.aandeel_pct,
        /* `lq` wordt null zodra het register hem niet publiceerbaar noemt, en
           `lq_publiceerbaar` reist mee zodat het verschil tussen "geen
           quotiënt" en "quotiënt onder de drempel" leesbaar blijft. */
        locatiequotient: t.lq_publiceerbaar === true ? t.lq : null,
        locatiequotient_publiceerbaar: t.lq_publiceerbaar === true,
      })),
    },
    methode:
      'vestigingen per SBI-sectie uit het eigen CBS-register, afgezet tegen het sectietotaal van '
      + 'deze gemeente; de locatiequotiënt alleen waar het register hem publiceerbaar noemt '
      + `(drempel ${register.min_vestigingen_voor_lq ?? 'onbekend'} vestigingen)`,
    herkomst: HERKOMST.VASTGESTELD_FEIT,
    peildatum: register.bron_datum || peildatum,
    let_op: Number(g.afronding_verschil) !== 0
      ? `de secties tellen op tot ${noemer} terwijl het CBS voor deze gemeente ${g.totaal_cbs} `
        + `meldt (verschil ${g.afronding_verschil}); dat is afronding per sectie bij de bron`
      : null,
  });
}

/**
 * §16-veld 10 — de netcongestie in een gemeente.
 *
 * WAT HIER UITDRUKKELIJK NIET GEBEURT, en het is de hele reden dat deze
 * functie bestaat in plaats van een regel bij de aanroeper:
 *
 *   · er komt GEEN gemeentelijke congestiekleur uit. Een gemeente wordt door
 *     meer dan één voedingsgebied bediend en de stand kan per gebied
 *     verschillen; één kleur maken is de samenvoeging die §17 verbiedt;
 *   · de twee richtingen en de netvlakken blijven apart, per gebied;
 *   · een ontbrekende voorraad is ONBEKEND met de reden en nooit "geen
 *     congestie".
 *
 * @param {object} stand de uitkomst van `gebiedsstatusVoorGemeente()`
 */
export function kenmerkNetcongestie(stand, { peildatum = null } = {}) {
  const titel = KENMERKEN.netcongestie.titel;
  if (!stand) {
    return vervallenKenmerk(
      `${titel}: er is geen capaciteitsvoorraad gelezen. Draai `
      + '`node scripts/sync/cli.mjs capaciteit-vernieuwen`. Zolang die er niet is, doen wij geen '
      + 'uitspraak — en een ontbrekende voorraad is GEEN gebied zonder congestie.',
      { register_niet_gelezen: true },
    );
  }
  if (stand.status !== STATUS.GEMETEN) {
    return vervallenKenmerk(
      `${titel}: ${stand.waarom || 'niet gemeten'}`
      + (stand.wat_dit_niet_betekent ? ` ${stand.wat_dit_niet_betekent}` : ''),
    );
  }
  const w = stand.waarde;
  const gebieden = Array.isArray(w?.voedingsgebieden) ? w.voedingsgebieden : [];
  const stations = Array.isArray(w?.tennetstations) ? w.tennetstations : [];
  if (!gebieden.length && !stations.length) {
    return vervallenKenmerk(`${titel}: ${w?.waarom || 'de voorraad kent voor deze gemeente geen gebied'}`);
  }
  return maakKenmerk('netcongestie', {
    waarde: {
      zekerheid: w.zekerheid,
      postcodes_gevonden: w.postcodes_gevonden ?? null,
      /* PER GEBIED EN PER RICHTING. De kleurcodes komen onbewerkt uit de
         koppeling mee; `meer_dan_een_kleur` staat erbij omdat de bron zelf
         meldt dat één voedingsgebied meer congestiegebieden kan bevatten. */
      voedingsgebieden: gebieden.map((v) => ({
        identificatie: v.identificatie,
        naam: v.naam,
        beheerder: v.beheerder,
        postcodes_in_gemeente: v.postcodes_in_gemeente,
        kleurcodes_afname: v.kleurcodes_afname,
        kleurcodes_teruglevering: v.kleurcodes_teruglevering,
        meer_dan_een_kleur: v.meer_dan_een_kleur,
      })),
      tennetstations: stations.map((t) => ({
        identificatie: t.identificatie,
        postcodes_in_gemeente: t.postcodes_in_gemeente,
      })),
      /* GEEN SAMENVATTING. Dit veld zegt alleen DAT er niet één gebied is, en
         niet welke kleur er dan geldt. */
      een_gebied: Boolean(w.gebied),
      bronversie: w.bronversie || null,
    },
    methode:
      'de postcodes die de capaciteitskaart aan een voedingsgebied of TenneT-station hangt, '
      + 'gegroepeerd per gebied binnen deze gemeente; afname en teruglevering apart en de '
      + 'netvlakken nooit samengevoegd',
    herkomst: HERKOMST.VASTGESTELD_FEIT,
    peildatum: peildatum,
    let_op: w.gebied
      ? null
      : 'deze gemeente wordt door meer dan één capaciteitsgebied bediend; er wordt er geen '
        + 'gekozen, want de stand kan per gebied verschillen',
  });
}

/**
 * §16-veld 11 — de geplande netuitbreidingen in een gemeente.
 *
 * @param {object} uitbreidingen de uitkomst van `uitbreidingenVoorGebied()`
 * @param {object} [voorbehoud]  de uitkomst van `dekkingsvoorbehoud()`
 */
export function kenmerkNetuitbreidingen(uitbreidingen, { voorbehoud = null, peildatum = null } = {}) {
  const titel = KENMERKEN.netuitbreidingen.titel;
  if (!uitbreidingen) {
    return vervallenKenmerk(
      `${titel}: er is geen capaciteitsvoorraad gelezen, dus de projectenlijst is niet gelezen`,
      { register_niet_gelezen: true },
    );
  }
  if (!uitbreidingen.aantal) {
    /* EEN LEGE LIJST IS GEEN LEEG GEBIED, en het dekkingsvoorbehoud zegt
       waarom: Liander publiceert alleen uitbreidingen bij een BESTAAND
       knelpunt. Daarom vervalt dit kenmerk met die reden in plaats van met
       `aantal: 0` te blijven staan. */
    return vervallenKenmerk(
      `${titel}: ${uitbreidingen.leeg_waarom || 'in de brondata staat voor dit gebied geen netuitbreiding'}`
      + (voorbehoud?.waarom ? ` ${voorbehoud.waarom}` : ''),
    );
  }
  return maakKenmerk('netuitbreidingen', {
    waarde: {
      aantal: uitbreidingen.aantal,
      per_stand: uitbreidingen.per_stand,
      per_sleutelruimte: uitbreidingen.per_sleutelruimte,
      eerstvolgende: uitbreidingen.eerstvolgende
        ? {
          stand: uitbreidingen.eerstvolgende.stand,
          opleverjaar: uitbreidingen.eerstvolgende.opleverjaar,
          netbeheerder: uitbreidingen.eerstvolgende.netbeheerder,
        }
        : null,
      dekking: voorbehoud ? { dekking: voorbehoud.dekking, volledig: voorbehoud.volledig } : null,
    },
    methode:
      'de projectenlijst van de capaciteitskaart, gefilterd op de voedingsgebieden en '
      + 'TenneT-congestiegebieden van deze gemeente, met de hardheid van de bron per project',
    herkomst: HERKOMST.VASTGESTELD_FEIT,
    peildatum,
    let_op:
      'een beoogde inbedrijfname is een indicatie en geen garantie, en één verzwaring lost niet '
      + 'altijd de volledige congestie op'
      + (voorbehoud?.volledig === false ? `. ${voorbehoud.waarom}` : ''),
  });
}

/**
 * §16-velden 13 en 14 — de lokale initiatieven en de collectieve oplossingen.
 *
 * TWEE KENMERKEN UIT ÉÉN REGISTER, en dat is geen gemak. §16 noemt ze als
 * twee groepen omdat het twee vragen zijn: WAT speelt hier (een bekendmaking
 * met een datum en een link) en WELKE oplossing hoort daarbij (de verzameling
 * oplossingen die bij die soorten initiatief past). De tweede is een afleiding
 * van ons en draagt daarom `HERKOMST.AFGELEID`, de eerste is een feit uit een
 * publicatie.
 *
 * @param {object} uit de uitkomst van `initiatievenVoor()`
 * @param {object} oplossingenPerSoort `OPLOSSINGEN_PER_SOORT` uit initiatieven.mjs
 */
export function kenmerkenInitiatieven(uit, oplossingenPerSoort = {}, { peildatum = null } = {}) {
  const leeg = (titel) => vervallenKenmerk(
    `${titel}: ${uit?.waarom || 'het initiatievenregister is niet gelezen'}`,
  );
  if (!uit || uit.status !== STATUS.GEMETEN || !uit.waarde) {
    return {
      lokale_initiatieven: leeg(KENMERKEN.lokale_initiatieven.titel),
      collectieve_oplossingen: leeg(KENMERKEN.collectieve_oplossingen.titel),
    };
  }
  const treffers = Array.isArray(uit.waarde.treffers) ? uit.waarde.treffers : [];
  if (!treffers.length) {
    return {
      lokale_initiatieven: leeg(KENMERKEN.lokale_initiatieven.titel),
      collectieve_oplossingen: leeg(KENMERKEN.collectieve_oplossingen.titel),
    };
  }

  const publicaties = treffers.map((t) => ({
    sleutel: t.sleutel,
    naam: t.initiatief?.naam || null,
    soort: t.initiatief?.soort || null,
    status: t.initiatief?.status || null,
    niveau: t.niveau,
    waarom_hier: t.waarom,
    publicatiedatum: t.initiatief?.publicatiedatum || null,
    /* DE VOORWAARDE VAN DE LICENTIE IS EEN VELD EN GEEN OPMAAK: altijd met de
       publicatie-identificatie en een directe link. */
    identificatie: t.initiatief?.bron?.identificatie || null,
    url: t.initiatief?.bron?.url || null,
  }));

  const soorten = [...new Set(publicaties.map((p) => p.soort).filter(Boolean))];
  const oplossingen = [...new Set(soorten.flatMap((s) => oplossingenPerSoort[s] || []))].sort();

  const lokale = maakKenmerk('lokale_initiatieven', {
    waarde: {
      aantal_publicaties: uit.waarde.aantal_publicaties ?? publicaties.length,
      per_status: uit.waarde.per_status || null,
      publicaties,
    },
    methode:
      'bekendmakingen uit het eigen initiatievenregister die aan deze gemeente of haar provincie '
      + 'hangen, elk met publicatie-identificatie, datum en link',
    herkomst: HERKOMST.VASTGESTELD_FEIT,
    peildatum,
    let_op: publicaties.some((p) => p.niveau === 'PROVINCIE')
      ? 'een deel hiervan geldt voor de hele provincie en niet voor deze plek in het bijzonder'
      : null,
  });

  const collectief = oplossingen.length
    ? maakKenmerk('collectieve_oplossingen', {
      waarde: { oplossingen, uit_soorten: soorten },
      methode:
        'de oplossingen die bij de gevonden initiatiefsoorten horen, volgens '
        + 'OPLOSSINGEN_PER_SOORT in initiatieven.mjs',
      /* DIT IS ONZE AFLEIDING EN GEEN UITSPRAAK VAN DE BEKENDMAKING. De
         publicatie zegt wat er gebeurt; welke Vibe-oplossing daarbij past, is
         ons oordeel. */
      herkomst: HERKOMST.AFGELEID,
      peildatum,
    })
    : vervallenKenmerk(
      `${KENMERKEN.collectieve_oplossingen.titel}: de gevonden initiatiefsoorten `
      + `(${soorten.join(', ') || 'geen'}) hebben in OPLOSSINGEN_PER_SOORT geen enkele oplossing`,
    );

  return { lokale_initiatieven: lokale, collectieve_oplossingen: collectief };
}

/* ============================================================================
   DE AFLEIDING IN ÉÉN AANROEP
   ----------------------------------------------------------------------------
   Alle registers komen als invoer binnen. Een register dat NIET wordt
   meegegeven, levert een vervallen kenmerk met de reden "dit register is niet
   meegegeven" — en niet een stille afwezigheid. Dat onderscheid is dragend:
   een ontbrekend register is iets anders dan een gemeente zonder initiatief.
   ========================================================================== */
/**
 * De acht §16-kenmerken voor één gemeente.
 *
 * @param {object} opties
 * @param {string} opties.gemeentecode     kale code van vier tekens ('0202')
 * @param {object} [opties.netbeheerders]  data/bewijs/netbeheerders.json
 * @param {object} [opties.bedrijfstakken] data/bewijs/bedrijfstakken.json
 * @param {object} [opties.congestie]      uitkomst van gebiedsstatusVoorGemeente()
 * @param {object} [opties.uitbreidingen]  uitkomst van uitbreidingenVoorGebied()
 * @param {object} [opties.uitbreidingsdekking] uitkomst van dekkingsvoorbehoud()
 * @param {object} [opties.initiatieven]   uitkomst van initiatievenVoor()
 * @param {object} [opties.oplossingen_per_soort]
 * @param {string} [opties.peildatum]
 */
export function kenmerkenVoorGemeente({
  gemeentecode,
  netbeheerders = null,
  bedrijfstakken = null,
  congestie = null,
  uitbreidingen = null,
  uitbreidingsdekking = null,
  initiatieven = null,
  oplossingen_per_soort: oplossingenPerSoort = {},
  peildatum = null,
} = {}) {
  const zonderRegister = (sleutel, bestand) => vervallenKenmerk(
    `${KENMERKEN[sleutel].titel}: het register ${bestand} is niet meegegeven. Dat is iets anders `
    + 'dan een gebied zonder gegeven: er is hier niets gelezen.',
    { register_niet_gelezen: true },
  );

  const init = initiatieven
    ? kenmerkenInitiatieven(initiatieven, oplossingenPerSoort, { peildatum })
    : {
      lokale_initiatieven: zonderRegister('lokale_initiatieven', 'data/initiatieven/initiatieven.json'),
      collectieve_oplossingen: zonderRegister('collectieve_oplossingen', 'data/initiatieven/initiatieven.json'),
    };

  return {
    /* De volgorde is die van §16 zelf, zodat een lezer de opsomming kan
       naleggen. */
    bedrijfssectoren: bedrijfstakken
      ? kenmerkBedrijfssectoren(gemeentecode, bedrijfstakken, { peildatum })
      : zonderRegister('bedrijfssectoren', 'data/bewijs/bedrijfstakken.json'),
    energielabelverdeling: vervallenKenmerk(
      `${KENMERKEN.energielabelverdeling.titel}: ${KENMERKEN.energielabelverdeling.niet_te_vullen}`,
    ),
    netbeheerder: netbeheerders
      ? kenmerkNetbeheerder(gemeentecode, netbeheerders, { peildatum })
      : zonderRegister('netbeheerder', 'data/bewijs/netbeheerders.json'),
    netcongestie: kenmerkNetcongestie(congestie, { peildatum }),
    netuitbreidingen: kenmerkNetuitbreidingen(uitbreidingen, {
      voorbehoud: uitbreidingsdekking, peildatum,
    }),
    elektrificatie: vervallenKenmerk(
      `${KENMERKEN.elektrificatie.titel}: ${KENMERKEN.elektrificatie.niet_te_vullen}`,
    ),
    lokale_initiatieven: init.lokale_initiatieven,
    collectieve_oplossingen: init.collectieve_oplossingen,
  };
}
