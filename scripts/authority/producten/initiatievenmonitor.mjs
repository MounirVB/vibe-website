/* ============================================================================
   AUTHORITY-PRODUCT 4 — MONITOR COLLECTIEVE ENERGIEPROJECTEN
   ----------------------------------------------------------------------------
   §26 noemt zeven mogelijke informatieproducten. Nummer 5 is "Monitor
   collectieve energieprojecten", en tot deze ronde was dat het enige register
   uit de opdracht dat GEEN product had: `data/initiatieven/initiatieven.json`
   werd alleen door de rapportagelaag gelezen (scripts/rapport/initiatieven.mjs)
   en door geen enkel Authority-product.

   WAT HET REGISTER DRAAGT, gemeten op 5 december 2026 door dit bestand zelf te
   laten tellen (zie `scripts/authority/test/initiatievenmonitor.test.mjs`):

     versie 1.0.0
     10 PUBLICATIES, afgeleid uit 12 kandidaten; 2 zijn bij het laden geweigerd
      3 soorten: energy-hub, warmteprogramma, regionaal-programma
      6 gemeenten met ten minste één publicatie
      2 groepen met een verdenking van dubbeling (Twenterand, Veendam)
      2 vastgelegde SRU-zoekvragen met samen 205 treffers in de bron
     licentie CC0 1.0, met een creditregel en een voorwaarde

   WAAROM DIT PRODUCT ERBIJ HOORT EN DE ANDERE DRIE NIET VERVANGT. De drie
   bestaande gevulde producten staan op registers waarvan de rechtspositie
   ofwel ONBEVESTIGD is (het transportvormenregister) ofwel op `publiek: false`
   staat (rvo_subsidies in de gecombineerde wetgevingsmonitor). Dit register is
   het eerste waarvan de bron zijn licentie ZELF draagt — `licentie`, `credit`
   en `voorwaarde` staan in het registerbestand en in RECHTEN onder
   `koop_sru` — en het is daarmee het duidelijkste antwoord op de eis van §26:
   "rechtmatig beschikbare echte gegevens".

   ───────────────────── WAT DIT PRODUCT NIET ZELF BESLIST ───────────────────
   Niets. Elke uitspraak komt uit `scripts/rapport/initiatieven.mjs`:

     laadInitiatieven()    leest én keurt bij het laden, met acht poorten
     valideerRegister()    dezelfde keuring op een meegegeven register
     keurLijst()           de poortuitslag per publicatie, voor `registerpoort`
     mogelijkeDubbelingen() de verdenking dat twee publicaties één project zijn
     statusLabel()         de klantvriendelijke tekst per status
     OPLOSSINGEN_PER_SOORT de koppeling soort → Vibe-oplossing
     UITVOERENDE_STATUSSEN welke statussen betekenen dat er werkelijk iets staat

   Er wordt hier GEEN status afgeleid, GEEN soort bedacht en GEEN oplossing
   toegewezen. Dat gebeurt één laag lager, bij het vullen van het register, en
   dit product telt alleen wat daar door de poorten is gekomen.

   ──────────────────────── DRIE DINGEN DIE HIER EERLIJK MOETEN ──────────────
   A  DIT IS EEN STEEKPROEF EN GEEN LANDELIJK BEELD. De twee vastgelegde
      zoekvragen gaven samen 205 treffers (`numberOfRecords` 49 en 156); er zijn
      10 publicaties vastgelegd. Een product dat "10 collectieve projecten in
      Nederland" zou zeggen, zou liegen met een juist getal. Daarom staat de
      noemer in de dekking van het kerncijfer én als gat.
   B  HET REGISTER ZEGT ZELF DAT NIEMAND DE PUBLICATIES HEEFT GELEZEN.
      `_tier` luidt: "MACHINAAL AFGELEIDE KANDIDATEN. Geen van deze regels is
      door een mens tegen de publicatie zelf gelezen." Dat is geen voetnoot maar
      de kwaliteit van het hele product, en het staat daarom in het voorbehoud,
      in de methodologie én als ontbrekend kerncijfer (`niet gemeten`, met de
      reden) in plaats van als nul.
   C  PUBLICATIES ZIJN GEEN INITIATIEVEN. Twenterand en Veendam publiceerden elk
      twee keer over hetzelfde initiatief. Elke telling in dit product telt
      PUBLICATIES, en de verdenking staat erbij — anders is "vier energy
      hub-initiatieven" een getal waarvan niemand merkt dat het dubbel telt.
   ========================================================================== */
import { witteLijst } from '../../witte-lijst.mjs';
import { HERKOMST } from '../../rapport/bronnen.mjs';
import { OPLOSSINGEN } from '../../rapport/contracten.mjs';
import {
  laadInitiatieven, valideerRegister, keurLijst, mogelijkeDubbelingen,
  statusLabel, STATUSLABEL, SOORTEN, OPLOSSINGEN_PER_SOORT, UITVOERENDE_STATUSSEN,
} from '../../rapport/initiatieven.mjs';
import { laadGemeenten, normaliseerGemeentecode } from '../../rapport/netbeheerder-intelligence.mjs';
import { cijfer, ontbreekt } from './getal.mjs';
import { poortVoor } from './licentiepoort.mjs';
import { slug } from './render.mjs';

export const SLEUTEL = 'collectieve-energieprojecten';
export const TITEL = 'Monitor collectieve energieprojecten';

/** Wat een lezer bij een soort moet begrijpen. */
export const SOORTLABEL = witteLijst({
  'energy-hub': 'Energy hub — meerdere partijen achter één aansluiting',
  'collectief-project': 'Collectief project van meerdere eigenaren',
  netuitbreiding: 'Netuitbreiding of verzwaring door de netbeheerder',
  'bedrijventerrein-verduurzaming': 'Verduurzaming van een bedrijventerrein',
  'gemeentelijk-programma': 'Gemeentelijk programma of beleidsstuk',
  warmteprogramma: 'Warmteprogramma — de gemeentelijke warmtekeuze per wijk',
  laadinfrastructuur: 'Laadinfrastructuur',
  elektrificatie: 'Elektrificatie van een proces of een vloot',
  aanbesteding: 'Aanbesteding of inkooptraject',
  vastgoedontwikkeling: 'Vastgoedontwikkeling',
  'regionaal-programma': 'Regionaal of provinciaal programma',
});

/** De leesbare naam per oplossingssleutel, uit het contract van §7. */
const OPLOSSINGSNAAM = new Map(OPLOSSINGEN.map((o) => [o.sleutel, o.naam]));

/**
 * De bronnen van dit product, voor de licentiepoort.
 *
 * TWEE BRONNEN EN NIET DRIE. De centroïde voor de kaart komt uit hetzelfde
 * gemeenteregister als de provincienaam; die staat dus onder
 * `cbs_gebiedsindelingen`, net als in gemeenteprofielen.mjs. Een derde post
 * voor hetzelfde bestand zou twee plekken opleveren waar één recht staat.
 */
export const BRONNEN = Object.freeze([
  Object.freeze({
    sleutel: 'koop_sru',
    waarvoor: 'de bekendmakingen zelf: de titel, de publicatiedatum, het publicatiekenmerk en de URL',
  }),
  Object.freeze({
    sleutel: 'cbs_gebiedsindelingen',
    waarvoor: 'de provincie en de centroïde bij de gemeentecode uit de bekendmaking',
  }),
]);

function vandaag() {
  return new Date().toISOString().slice(0, 10);
}

/** De laatste ophaaldatum die het register zelf draagt, of null. */
export function ophaaldatumVan(register) {
  const datums = [
    ...(register.initiatieven || []).map((i) => i.bron?.opgehaald),
    ...(register.metingen || []).map((m) => m.opgehaald),
  ].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')));
  if (!datums.length) return null;
  return datums.sort()[datums.length - 1];
}

/**
 * De treffers die de bron zelf meldde op de vastgelegde zoekvragen.
 *
 * DIT IS DE NOEMER VAN HET HELE PRODUCT. `numberOfRecords` is wat de SRU-dienst
 * antwoordde op de vraag; het aantal vastgelegde publicaties is wat ervan is
 * overgenomen. Zonder dit getal leest elke telling hieronder als een landelijk
 * totaal.
 */
export function trefferTotaal(register) {
  const n = (register.metingen || [])
    .map((m) => Number(m.numberOfRecords))
    .filter((x) => Number.isFinite(x));
  return n.length ? n.reduce((a, b) => a + b, 0) : null;
}

/* ====================================================== ÉÉN PUBLICATIE */

/**
 * Eén publicatie als item.
 *
 * DE TITEL IS SAMENGESTELD EN GEEN INGEKORTE BRONTITEL, en dat is een gemeten
 * keuze. Het register draagt `naam` als de ONGEWIJZIGDE titel van de
 * bekendmaking — bij de eerste publicatie is dat 271 tekens met een postadres
 * en een kadastraal nummer erin. Die titel inkorten zou betekenen dat iemand
 * besluit wat de kern is, en precies dat staat in `redactie` als werk dat nog
 * MOET gebeuren: "kort de titel in aan de hand van de publicatie zelf, en neem
 * geen woord op dat er niet staat". Dus: de paginatitel is een LABEL uit drie
 * gemeten velden (soort, gebied, kenmerk), en de onverkorte brontitel staat
 * voluit op de pagina met de herkomst erbij.
 */
export function itemVan(i, { gemeenten, dubbelgroepen, nu }) {
  const code = normaliseerGemeentecode(i.locatie?.gemeentecode || null);
  const gemeente = code ? gemeenten.get(code) || null : null;
  const gebied = i.locatie?.gemeentenaam || i.geografische_dekking?.gebied || 'gebied niet in de bron';
  const dubbel = dubbelgroepen.find((g) => g.publicaties.includes(i.sleutel)) || null;
  const oplossingen = (i.relevante_oplossingen || []).map((s) => ({
    sleutel: s,
    naam: OPLOSSINGSNAAM.get(s) || s,
  }));

  return {
    sleutel: i.sleutel,
    titel: `${SOORTLABEL[i.soort] ? SOORTLABEL[i.soort].split(' — ')[0] : i.soort} — ${gebied} (${i.sleutel})`,
    ok: true,
    /* `stand_label` EN NIET `status`. `status` is in render.mjs de schakelaar
       van de transportmonitor: zij zet een blok aan dat `item.geo`,
       `item.voorwaarden` en `item.bron.opgehaald` verwacht. Een veld hergebruiken
       omdat het dezelfde naam heeft, levert een halve pagina op. */
    stand_label: statusLabel(i.status),
    cijfers: [
      cijfer({
        sleutel: 'oplossingen_gekoppeld',
        titel: 'Gekoppelde Vibe-oplossingen',
        waarde: oplossingen.length,
        eenheid: 'oplossingen',
        bron: `OPLOSSINGEN_PER_SOORT voor soort '${i.soort}'`,
        gemeten: i.bron?.opgehaald || nu,
        herkomst: HERKOMST.AFGELEID,
        dekking: 'per SOORT vastgelegd en niet per publicatie bedacht',
        let_op: oplossingen.length === 0
          ? 'Nul is hier een vastlegging en geen leegte: voor deze soort is met opzet geen '
            + 'oplossing gekoppeld, omdat een programma geen installatie is.'
          : 'Dat een oplossing bij de soort hoort, zegt niets over deze locatie of deze aansluiting.',
      }),
    ],
    /* DE VOORWAARDE VAN DE BRON, ALS MEETBARE EIS EN NIET ALS AFGEDRUKTE ZIN.
       RECHTEN.koop_sru draagt: 'altijd met het publicatiekenmerk en de
       publicatiedatum erbij, en met een directe link naar de publicatie'. Dat
       zijn drie tekenreeksen die op DEZE pagina moeten staan, en poort Q10a
       meet of ze er staan. Zonder deze declaratie zou de voorwaarde onder een
       kopje op de productpagina staan terwijl de bekendmaking op honderd
       pagina's zonder kenmerk kon verschijnen. */
    licentieplicht: {
      bron: 'koop_sru',
      voorwaarde: 'altijd met het publicatiekenmerk en de publicatiedatum erbij, en met een directe '
        + 'link naar de publicatie',
      verplichte_tekst: [
        i.bron?.identificatie || '',
        i.publicatiedatum || '',
        i.bron?.url || '',
      ],
    },
    /* DE EIGEN SCHAKELAAR VAN DIT PRODUCT. render.mjs zet hierop het blok aan
       dat deze velden uitgeeft; zie `initiatiefregels()` daar. */
    initiatief: {
      naam: i.naam,
      naam_herkomst: 'de ongewijzigde titel van de bekendmaking',
      soort: i.soort,
      soort_label: SOORTLABEL[i.soort] || i.soort,
      soort_bewijs: (i.soort_bewijs?.woorden || []).join(', ') || null,
      status: i.status,
      status_label: statusLabel(i.status),
      status_bewijs: (i.status_bewijs?.woorden || []).join(', ') || null,
      /* DE BRONTEKST EN NIET HET FRAGMENT. `status_bewijs.fragment` is de
         kleineletterversie van dezelfde tekst, en hij is LEEG bij de drie
         publicaties met stand ONBEKEND — juist de publicaties waarbij een
         lezer wil zien waarop niets is gevonden. `brontekst` draagt het
         register bij alle tien, in de oorspronkelijke schrijfwijze. */
      brontekst: i.brontekst || null,
      gemeentecode: code,
      gemeentenaam: i.locatie?.gemeentenaam || null,
      provincie: gemeente?.provincie || null,
      provincie_waarom: gemeente?.provincie
        ? null
        : 'deze bekendmaking draagt geen gemeentecode; de dekking is het gebied dat de bron noemt',
      plaats: i.locatie?.plaats || null,
      terrein: i.locatie?.terrein || null,
      dekkingsniveau: i.geografische_dekking?.niveau || 'ONBEKEND',
      dekkingsgebied: i.geografische_dekking?.gebied || null,
      publicatiedatum: i.publicatiedatum || null,
      organisaties: [...(i.betrokken_organisaties || [])],
      oplossingen,
      doelgroep: i.potentiele_doelgroep || null,
      vervolgstap: i.mogelijke_vervolgstap || null,
      bron: {
        naam: i.bron?.naam || null,
        url: i.bron?.url || null,
        opgehaald: i.bron?.opgehaald || null,
        http_status: i.bron?.http_status ?? null,
        identificatie: i.bron?.identificatie || null,
      },
      redactie: [...(i.redactie || [])],
      dubbeling: dubbel
        ? {
          met: dubbel.publicaties.filter((s) => s !== i.sleutel),
          waarom: dubbel.waarom,
        }
        : null,
    },
    gaten: [
      {
        wat: 'Een initiatiefnemer',
        waarom: 'het SRU-record draagt alleen de BEKENDMAKENDE organisatie. Wie het initiatief neemt, '
          + 'staat er niet in, en een naam die hier zonder bron zou staan is een bewering over een derde.',
      },
      ...(i.locatie?.plaats ? [] : [{
        wat: 'Plaats en bedrijventerrein',
        waarom: 'het record draagt ze niet. Zij staan mogelijk in de publicatie zelf; die is in deze '
          + 'ronde niet gelezen.',
      }]),
      ...(dubbel ? [{
        wat: 'Zekerheid dat dit een zelfstandig initiatief is',
        waarom: `${dubbel.waarom}. Mogelijk dezelfde zaak als ${dubbel.publicaties.filter((s) => s !== i.sleutel).join(', ')}.`,
      }] : []),
      ...((i.redactie || []).length ? [{
        wat: 'Een redactieronde door een mens',
        waarom: `het register noemt ${i.redactie.length} punten die nog aan de publicatie zelf moeten `
          + 'worden nagelezen; zij staan hieronder letterlijk.',
      }] : []),
    ],
    voorbehoud: 'Deze regel is machinaal afgeleid uit de metadata van één bekendmaking. De status en '
      + 'de soort komen uit woorden die letterlijk in de brontekst staan; de bewijswoorden staan '
      + 'erbij. Niemand heeft de publicatie zelf gelezen.',
    /* DE INTERNE LINK NAAR PRODUCT 2, maar alleen wanneer er een gemeente is.
       Een link naar een gemeenteprofiel bij een provinciale publicatie zou de
       provinciale dekking als een lokaal gegeven laten lezen — precies wat
       poort I8 één laag lager tegenhoudt. */
    links: code
      ? [{
        pad: `../gemeentelijke-energieprofielen/${slug(`GM${code}`)}.html`,
        titel: `Energieprofiel van ${i.locatie.gemeentenaam}`,
        waarom: 'de panden, de bouwjaren en het opgestelde zonvermogen van deze gemeente',
      }]
      : [{
        pad: '../transportvormen/index.html',
        titel: 'Monitor alternatieve transportmogelijkheden',
        waarom: 'wat er op deze schaal aan alternatief transport te regelen is',
      }],
  };
}

/* ========================================================== HET PRODUCT */

/**
 * Het hele product.
 *
 * @param {{peildatum?: string, register?: object, gemeenten?: object[]}} [opties]
 *   `register` en `gemeenten` bestaan voor de koppelingstoets: een MEEGEGEVEN
 *   register gaat door dezelfde acht poorten als een geladen register, zodat
 *   een toets die de voorraad varieert niet tegelijk de keuring omzeilt.
 */
export function maakProduct(opties = {}) {
  const nu = opties.peildatum || vandaag();
  const reg = opties.register
    ? valideerRegister(opties.register, 'het meegegeven initiatievenregister')
    : laadInitiatieven();
  const gemeentelijst = opties.gemeenten || laadGemeenten();
  const gemeenten = new Map(
    gemeentelijst.map((g) => [normaliseerGemeentecode(g.gemeentecode), g]),
  );

  /* DE REGISTERPOORT DRAAIT EERST EN BLOKKEERT, net als bij de
     transportmonitor. `laadInitiatieven()` gooit al bij een afgekeurde regel;
     deze uitslag maakt zichtbaar DAT er is gekeurd en hoeveel. Zonder dit veld
     zou een product op een ongekeurd register er precies zo uitzien. */
  const keuring = keurLijst(reg.initiatieven, {});
  const registerpoort = {
    ok: keuring.ok,
    getoetst: keuring.getoetst,
    afgekeurd: keuring.afgekeurd,
    bevindingen: keuring.per
      .filter((x) => !x.ok)
      .flatMap((x) => x.bevindingen.map((b) => ({ code: b.code, sleutel: x.sleutel, waarom: b.waarom }))),
  };

  const poort = poortVoor({ sleutel: SLEUTEL, bronnen: BRONNEN });
  const opgehaald = ophaaldatumVan(reg);
  const bronnaam = `Initiatievenregister ${reg.versie} (officiële bekendmakingen via KOOP SRU)`;
  const publicaties = [...reg.initiatieven].sort(
    (a, b) => String(b.publicatiedatum || '').localeCompare(String(a.publicatiedatum || ''))
      || String(a.sleutel).localeCompare(String(b.sleutel)),
  );
  const dubbelgroepen = mogelijkeDubbelingen(publicaties);
  const items = publicaties.map((i) => itemVan(i, { gemeenten, dubbelgroepen, nu }));

  const soortenAanwezig = [...new Set(publicaties.map((p) => p.soort))].sort();
  const statussenAanwezig = [...new Set(publicaties.map((p) => p.status))].sort();
  const niveausAanwezig = [...new Set(publicaties.map((p) => p.geografische_dekking?.niveau || 'ONBEKEND'))].sort();
  const codes = publicaties
    .map((p) => normaliseerGemeentecode(p.locatie?.gemeentecode || null))
    .filter(Boolean);
  const gemeentenMet = [...new Set(codes)];
  const treffers = trefferTotaal(reg);
  const dubbelPublicaties = dubbelgroepen.reduce((n, g) => n + g.publicaties.length, 0);
  const uitvoerend = publicaties.filter((p) => UITVOERENDE_STATUSSEN.includes(p.status));

  /* De provincie per publicatie: uit het gemeenteregister wanneer er een
     gemeentecode is, en anders het gebied dat de bron zelf noemt. */
  const provincieVan = (p) => {
    const code = normaliseerGemeentecode(p.locatie?.gemeentecode || null);
    if (code && gemeenten.get(code)?.provincie) return gemeenten.get(code).provincie;
    if (p.geografische_dekking?.niveau === 'PROVINCIE' && p.geografische_dekking?.gebied) {
      return p.geografische_dekking.gebied;
    }
    return null;
  };
  const provincies = [...new Set(publicaties.map(provincieVan).filter(Boolean))].sort();

  const kerncijfers = [
    cijfer({
      sleutel: 'publicaties_totaal',
      titel: 'Vastgelegde bekendmakingen',
      waarde: publicaties.length,
      eenheid: 'publicaties',
      bron: bronnaam,
      gemeten: opgehaald,
      dekking: `${reg.opgenomen} opgenomen van ${reg.afgeleid_totaal} afgeleide kandidaten; `
        + `${(reg.geweigerd || []).length} bij het laden geweigerd`,
      let_op: 'Dit is een telling van PUBLICATIES en niet van initiatieven. Eén initiatief kan twee '
        + 'keer worden bekendgemaakt: eerst de aanvraag, dan het besluit.',
    }),
    cijfer({
      sleutel: 'treffers_in_de_bron',
      titel: 'Treffers die de bron zelf meldde op de vastgelegde zoekvragen',
      waarde: treffers,
      eenheid: 'publicaties',
      bron: `KOOP SRU — ${(reg.metingen || []).length} vastgelegde zoekvragen`,
      gemeten: opgehaald,
      herkomst: HERKOMST.AFGELEID,
      dekking: `som van numberOfRecords over ${(reg.metingen || []).length} zoekvragen`,
      let_op: 'Dit is de noemer. Van deze treffers zijn er '
        + `${publicaties.length} vastgelegd, dus dit product is een steekproef en geen landelijk beeld.`,
    }),
    cijfer({
      sleutel: 'gemeenten_met_publicatie',
      titel: 'Gemeenten met ten minste één vastgelegde bekendmaking',
      waarde: gemeentenMet.length,
      eenheid: 'gemeenten',
      bron: `${bronnaam} en CBS Gebiedsindelingen`,
      gemeten: opgehaald,
      herkomst: HERKOMST.AFGELEID,
      dekking: `van de ${gemeentelijst.length} gemeenten in het gemeenteregister`,
      let_op: 'Een gemeente zonder publicatie in dit register is geen gemeente zonder initiatief; '
        + 'zie de noemer bij de treffers.',
    }),
    cijfer({
      sleutel: 'soorten',
      titel: 'Soorten initiatief in dit register',
      waarde: soortenAanwezig.length,
      eenheid: 'soorten',
      bron: bronnaam,
      gemeten: opgehaald,
      dekking: `van de ${SOORTEN.length} soorten die de afleidingsregels kennen`,
    }),
    cijfer({
      sleutel: 'mogelijke_dubbelingen',
      titel: 'Groepen publicaties die mogelijk één initiatief zijn',
      waarde: dubbelgroepen.length,
      eenheid: 'groepen',
      bron: 'mogelijkeDubbelingen() over het initiatievenregister',
      gemeten: opgehaald,
      herkomst: HERKOMST.AFGELEID,
      dekking: `${dubbelPublicaties} van de ${publicaties.length} publicaties zit in zo'n groep`,
      let_op: 'Gelijke soort in hetzelfde gebied is een VERDENKING en geen vaststelling. Het '
        + 'samenvoegen vraagt dat iemand de publicaties naast elkaar legt.',
    }),
    cijfer({
      sleutel: 'uitvoerend',
      titel: 'Publicaties waarbij er volgens de bron werkelijk iets staat of draait',
      waarde: uitvoerend.length,
      eenheid: 'publicaties',
      bron: `${bronnaam}, statussen ${UITVOERENDE_STATUSSEN.join(', ')}`,
      gemeten: opgehaald,
      herkomst: HERKOMST.AFGELEID,
      /* DE REDEN IS GETELD EN NIET BEWEERD. Hier stond "elke publicatie draagt
         een status met een bewijswoord uit de brontekst, dus er is niets
         ongetoetst gebleven", en dat was onwaar: de drie publicaties met stand
         ONBEKEND dragen juist GEEN bewijswoord. De telling is daarom een
         ondergrens, en dat hoort erbij te staan. */
      let_op: 'Nul is hier een meting en geen leegte: elke publicatie is op de uitvoeringswoorden '
        + `getoetst. Bij ${publicaties.filter((p) => p.status === 'ONBEKEND').length} van de `
        + `${publicaties.length} is geen enkel stand-bewijswoord in de brontekst gevonden; die staan `
        + 'op ONBEKEND, en voor die publicaties is dit getal een ondergrens.',
    }),
    ontbreekt({
      sleutel: 'menselijk_nagelezen',
      titel: 'Publicaties die een mens tegen de publicatie zelf heeft gelezen',
      waarom: 'het register zegt dit zelf in `_tier`: geen van deze regels is door een mens tegen de '
        + 'publicatie zelf gelezen. Een nul zou hier lezen als een meting met uitkomst nul, en dat is '
        + 'het niet — er is geen redactieronde geweest.',
      bron: bronnaam,
      gemeten: opgehaald,
    }),
  ];

  const perSoort = soortenAanwezig.map((s) => ({
    label: SOORTLABEL[s] || s,
    waarde: publicaties.filter((p) => p.soort === s).length,
  })).sort((a, b) => b.waarde - a.waarde);

  const perStatus = statussenAanwezig.map((s) => ({
    label: STATUSLABEL[s] || s,
    waarde: publicaties.filter((p) => p.status === s).length,
  })).sort((a, b) => b.waarde - a.waarde);

  const perProvincie = provincies.map((pv) => ({
    label: pv,
    waarde: publicaties.filter((p) => provincieVan(p) === pv).length,
  })).sort((a, b) => b.waarde - a.waarde);

  const jaren = [...new Set(publicaties.map((p) => String(p.publicatiedatum || '').slice(0, 4)).filter(Boolean))].sort();
  const perJaar = jaren.map((j) => ({
    label: j,
    waarde: publicaties.filter((p) => String(p.publicatiedatum || '').startsWith(j)).length,
  }));

  const grafieken = [
    {
      sleutel: 'per_soort',
      titel: 'Publicaties per soort initiatief',
      eenheid: 'publicaties',
      bron: bronnaam,
      gemeten: opgehaald,
      posten: perSoort,
      waarom_leeg: null,
      let_op: 'De soort is AFGELEID uit woorden die letterlijk in de brontekst staan; op elke '
        + 'itempagina staat welk woord dat was.',
    },
    {
      sleutel: 'per_status',
      titel: 'Publicaties per stand van zaken',
      eenheid: 'publicaties',
      bron: bronnaam,
      gemeten: opgehaald,
      posten: perStatus,
      waarom_leeg: null,
      let_op: 'Een stand is een uitspraak over de BEKENDMAKING en niet over een installatie.',
    },
    {
      sleutel: 'per_provincie',
      titel: 'Publicaties per provincie',
      eenheid: 'publicaties',
      bron: `${bronnaam} en CBS Gebiedsindelingen`,
      gemeten: opgehaald,
      dekking: 'gemeentelijke publicaties via de gemeentecode, provinciale via het gebied dat de bron noemt',
      posten: perProvincie,
      waarom_leeg: null,
    },
    {
      sleutel: 'per_jaar',
      titel: 'Publicaties per jaar van bekendmaking',
      eenheid: 'publicaties',
      bron: bronnaam,
      gemeten: opgehaald,
      posten: perJaar,
      waarom_leeg: null,
      let_op: 'Het jaar is het jaar van de PUBLICATIE. Een ouder besluit kan later bekend zijn gemaakt.',
    },
  ];

  /* ------------------------------------------------------------- DE FILTERS */
  const filterPosten = (waarden, labelVan, hoort) => waarden.map((w) => {
    const in_groep = publicaties.filter((p) => hoort(p, w));
    return {
      waarde: w,
      label: labelVan(w),
      aantal: in_groep.length,
      sleutels: in_groep.map((p) => p.sleutel),
      waarom: null,
    };
  }).filter((p) => p.aantal > 0);

  const filters = [
    {
      naam: 'soort',
      titel: 'Op soort initiatief',
      posten: filterPosten(soortenAanwezig, (s) => SOORTLABEL[s] || s, (p, s) => p.soort === s),
    },
    {
      naam: 'stand',
      titel: 'Op stand van zaken',
      posten: filterPosten(statussenAanwezig, (s) => STATUSLABEL[s] || s, (p, s) => p.status === s),
    },
    {
      naam: 'dekking',
      titel: 'Op geografische dekking',
      posten: filterPosten(
        niveausAanwezig,
        (n) => `Dekking ${n}`,
        (p, n) => (p.geografische_dekking?.niveau || 'ONBEKEND') === n,
      ),
    },
  ].filter((f) => f.posten.length);

  /* -------------------------------------------------------- DE VERGELIJKING */
  const oplossingsleutels = [...new Set(soortenAanwezig.flatMap((s) => OPLOSSINGEN_PER_SOORT[s] || []))].sort();
  const vergelijking = {
    titel: 'Welke Vibe-oplossing bij welke soort initiatief hoort',
    kolommen: soortenAanwezig.map((s) => ({ sleutel: s, label: SOORTLABEL[s] || s })),
    rijen: oplossingsleutels.map((o) => ({
      sleutel: o,
      label: OPLOSSINGSNAAM.get(o) || o,
      cellen: soortenAanwezig.map((s) => {
        const hoort = (OPLOSSINGEN_PER_SOORT[s] || []).includes(o);
        return {
          tekst: hoort ? 'hoort erbij' : '',
          leeg: !hoort,
          titel: hoort
            ? `${OPLOSSINGSNAAM.get(o) || o} is voor de soort ${s} vastgelegd in OPLOSSINGEN_PER_SOORT`
            : `voor de soort ${s} is deze oplossing niet vastgelegd`,
        };
      }),
    })),
    lege_cel_betekent: 'Een lege cel betekent dat deze oplossing voor die soort NIET is vastgelegd. '
      + 'Dat is geen uitspraak over een afzonderlijk project: een programma kan uitmonden in een '
      + 'installatie waarvoor hier niets staat.',
  };

  /* --------------------------------------------------------------- DE KAART */
  const kaartpunten = gemeentenMet.map((code) => {
    const g = gemeenten.get(code);
    if (!g?.centroide?.lon || !g?.centroide?.lat) return null;
    return {
      label: g.naam,
      lon: g.centroide.lon,
      lat: g.centroide.lat,
      waarde: publicaties.filter((p) => normaliseerGemeentecode(p.locatie?.gemeentecode || null) === code).length,
    };
  }).filter(Boolean);

  const zonderGemeente = publicaties.length - codes.length;

  return {
    sleutel: SLEUTEL,
    titel: TITEL,
    ondertitel:
      'Openbaar bekendgemaakte energy hubs, warmteprogramma\'s en regionale programma\'s van ANDERE '
      + 'organisaties, afgeleid uit officiële bekendmakingen. Een steekproef met de noemer erbij, geen '
      + 'landelijk register.',
    peildatum: nu,
    uitgifte: poort,
    registerpoort,
    actualiteit: {
      waarom: `Het register is op ${opgehaald} bij de bron opgehaald en draagt per publicatie de `
        + `ophaaldatum en de HTTP-status. De oudste vastgelegde bekendmaking is van `
        + `${publicaties[publicaties.length - 1]?.publicatiedatum || 'onbekend'}, de jongste van `
        + `${publicaties[0]?.publicatiedatum || 'onbekend'}.`,
      opgehaald,
      register_versie: reg.versie,
      oudste_publicatie: publicaties[publicaties.length - 1]?.publicatiedatum || null,
      jongste_publicatie: publicaties[0]?.publicatiedatum || null,
      let_op: 'Een bekendmaking vervalt niet. Dat een publicatie uit 2024 hier staat, zegt niets over '
        + 'wat er sindsdien met het initiatief is gebeurd; dat is in deze ronde niet nagegaan.',
    },
    kerncijfers,
    grafieken,
    kaart: kaartpunten.length
      ? {
        titel: 'Vastgelegde bekendmakingen per gemeente',
        eenheid: 'publicaties',
        bron: `${bronnaam} voor de telling; CBS Gebiedsindelingen voor de centroïde`,
        gemeten: opgehaald,
        dekking: `${kaartpunten.length} gemeenten met een centroïde; ${zonderGemeente} publicaties `
          + 'staan niet op de kaart omdat zij geen gemeentecode dragen',
        punten: kaartpunten,
        legenda: 'de oppervlakte van een cirkel is de wortel van de waarde, zodat een verschil niet '
          + 'wordt overdreven. Een gemeente zonder cirkel heeft geen vastgelegde bekendmaking in dit '
          + 'register — dat is niet hetzelfde als geen initiatief.',
        waarom_leeg: null,
      }
      : null,
    filters,
    vergelijking,
    items,
    gaten: [
      {
        wat: 'Een landelijk beeld',
        waarom: `de twee vastgelegde zoekvragen gaven samen ${treffers} treffers in de bron; `
          + `${publicaties.length} zijn vastgelegd. Dit product is een steekproef, en elk getal erin `
          + 'moet met die noemer worden gelezen.',
      },
      {
        wat: 'Een redactieronde door een mens',
        waarom: 'het register draagt in `_tier` dat geen van deze regels tegen de publicatie zelf is '
          + 'gelezen. Per publicatie staat in `redactie` wat daarvoor nog moet gebeuren.',
      },
      {
        wat: 'Samengevoegde initiatieven',
        waarom: `${dubbelgroepen.length} groepen met samen ${dubbelPublicaties} publicaties kunnen `
          + 'dezelfde zaak in twee publicatiestappen zijn. Het register bewaart publicaties, geen '
          + 'samengevoegde initiatieven.',
      },
      {
        wat: 'Initiatiefnemers',
        waarom: 'het SRU-record noemt uitsluitend de bekendmakende organisatie. Wie het initiatief '
          + 'neemt, staat er niet in.',
      },
      {
        wat: 'RES-regio\'s en waterschappen',
        waarom: 'er is in deze repository geen register dat zegt welke gemeenten in welke RES-regio of '
          + 'welk waterschap liggen. Een publicatie met dekking REGIO is daarom niet aan gemeenten toe '
          + 'te wijzen.',
      },
      {
        wat: 'Wat er met een initiatief is gebeurd na de bekendmaking',
        waarom: 'daarvoor zou de vervolgpublicatie moeten worden opgehaald. Dat is een ophaalronde en '
          + 'geen afleiding, en zij is in deze ronde niet gedraaid.',
      },
    ],
    methodologie: [
      'Elke regel komt uit `data/initiatieven/initiatieven.json` en gaat bij het LADEN door acht '
      + `poorten (I1 tot I8) in scripts/rapport/initiatieven.mjs. Gemeten: ${registerpoort.getoetst} `
      + `regels getoetst, ${registerpoort.afgekeurd} afgekeurd. Het register draagt daarnaast `
      + `${(reg.geweigerd || []).length} regels die de poorten NIET haalden; die staan apart met de `
      + 'bevinding erbij en komen in dit product niet voor.',
      'De status en de soort zijn AFGELEID uit woorden die letterlijk in de brontekst staan. Op elke '
      + 'itempagina staat welk woord dat was, met het fragment eronder. Er wordt geen status afgeleid '
      + 'uit een woord dat er niet staat.',
      'De gekoppelde Vibe-oplossingen, de doelgroep en de vervolgstap komen per SOORT uit een '
      + 'vastgelegde tabel en zijn niet per publicatie bedacht. Zij zeggen wat bij dat type hoort, '
      + 'niet wat op deze locatie nodig is.',
      'Elke telling telt PUBLICATIES. Waar twee publicaties dezelfde soort in hetzelfde gebied '
      + 'hebben, staat de verdenking van dubbeling erbij — op de itempagina en in de kerncijfers.',
      'De noemer staat in het product: de bron meldde op de vastgelegde zoekvragen meer treffers dan '
      + 'er zijn vastgelegd. Zonder die noemer zou een telling als een landelijk totaal lezen.',
      'Nul netwerkverzoeken. Dit product leest uitsluitend bestanden uit deze repository; de '
      + 'ophaalronde naar KOOP is een aparte stap die hier niet wordt gedraaid.',
    ],
    bronmeting: {
      register_versie: reg.versie,
      licentie: reg.licentie || null,
      credit: reg.credit || null,
      voorwaarde: reg.voorwaarde || null,
      opgehaald,
      zoekvragen: (reg.metingen || []).map((m) => ({
        bestand: m.bestand,
        url: m.url,
        cql: m.cql,
        treffers: m.numberOfRecords,
        opgehaald: m.opgehaald,
        http_status: m.http_status,
        bytes: m.bytes,
      })),
      geweigerd: (reg.geweigerd || []).map((g) => ({ sleutel: g.sleutel, bevindingen: [...(g.bevindingen || [])] })),
      herkomst_per_veld: reg.herkomst_per_veld || null,
    },
    voorbehoud: [
      'Dit product gaat over initiatieven van ANDERE organisaties. Vibe Energy is bij geen van deze '
      + 'bekendmakingen betrokken; het register toetst dat bij het laden.',
      'Geen van deze regels is door een mens tegen de publicatie zelf gelezen. Het zijn machinaal '
      + 'afgeleide kandidaten uit de metadata van een bekendmaking.',
      'Dit is een lokaal bestand. Er is niets gepubliceerd en niets verzonden.',
    ],
    cta: {
      kop: 'Wat Vibe Energy met een collectief initiatief in de buurt doet',
      tekst:
        'Een bekendmaking in uw gemeente is geen aanbod en geen toezegging. Wat Vibe Energy wel kan: '
        + 'uitzoeken wat er op uw eigen aansluiting mogelijk is, met bronvermelding en meetdatum, en '
        + 'zonder uitspraak namens de gemeente of de netbeheerder.',
      handelingen: [
        {
          pad: '/energy-hubs.html',
          label: 'Lezen wat een energy hub technisch inhoudt',
          waarom: 'de vorm waarin meerdere partijen één aansluiting delen',
          conversie: false,
        },
        {
          pad: '/regios.html',
          label: 'De regio-ingang van Vibe Energy',
          waarom: 'wat er per gebied bekend is',
          conversie: false,
        },
        {
          pad: '/aanvraag/index.html',
          label: 'Een rapportage aanvragen voor uw eigen locatie',
          waarom: 'de aanvraagreis van Vibe Energy',
          conversie: true,
        },
      ],
      waarmaakbaar_omdat:
        'de analyse per locatie rust op de registers die in deze repository staan en op een eigen '
        + 'berekening, niet op deze bekendmakingen. Over het initiatief van een derde doet Vibe Energy '
        + 'geen uitspraak.',
    },
    seo: {
      titel: `${TITEL} — Vibe Energy`,
      omschrijving:
        `${publicaties.length} openbaar bekendgemaakte collectieve energieprojecten uit officiële `
        + `bekendmakingen, in ${gemeentenMet.length} gemeenten, met per publicatie de bron, het `
        + 'publicatiekenmerk en de ophaaldatum.',
      robots: 'noindex, nofollow, noarchive',
      taal: 'nl',
    },
  };
}
