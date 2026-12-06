/* ============================================================================
   INTERNE ROUTES — de commerciële keten na de rapportage
   ----------------------------------------------------------------------------
   §39 t/m §42: integreer in het BESTAANDE beveiligde Vibe-dashboard, en maak
   geen apart publiek beheerscherm. Deze router hangt daarom onder dezelfde
   `/api/intern/beheer`-grendel als `beheer.js` en heeft geen eigen poort, geen
   eigen sleutel en geen eigen scherm.

   WAAROM DIT BESTAAT, en dat is een meting en geen voornemen. De startprocedure
   (`scripts/start.mjs --controleer`) vroeg de negentien onderdelen van §73 na
   bij de DRAAIENDE opstelling. Vier onderdelen kwamen uit op
   AANWEZIG_NIET_ONTSLOTEN: niveau 2, niveau 3, offertevoorbereiding en
   Portfolio Intelligence. Alle vier hadden modules met groene toetsen en nul
   aanroepers in de server — `/api/intern/beheer/niveaus` gaf 404. Een laag die
   alleen uit een toets of de CLI te bereiken is, zit niet in het platform.

   WAT HIER NIET STAAT, met opzet:

   1. GEEN TWEEDE TOESTANDSMACHINE. De acht gesprekstoestanden, de overgangen
      en hun voorwaarden staan in `niveaus.js`; deze router roept `mag()`,
      `verzet()`, `leverAan()` en `legReviewVast()` aan en schrijft zelf geen
      enkel toestandsveld. Een route die `dossier.gesprek = ...` zet, omzeilt
      de voorwaarden en dat is precies wat een overgangstabel moet voorkomen.

   2. GEEN TWEEDE OPSLAG. Het dossier woont IN de meta van de rapportage, via
      `opslag.werkBij()`. Dat is geen gemak maar een privacykeuze: zo erft het
      dossier de bewaartermijn en de opruimroutine van de rapportage. Een
      eigen dossieropslag zou zeven dagen na het verlopen van de rapportage
      nog aansluitwaarden en verbruiken van een klant dragen.

   3. GEEN VERZENDING. Deze router levert gegevens, verzet toestanden en bouwt
      een offerte-overdracht. Hij verstuurt geen e-mail en schrijft niets naar
      een CRM. Dat is de taak van de opvolglaag, en wat er wél naar buiten mag
      is een besluit van de directie (§5).

   4. GEEN OFFERTE-UITGIFTE. `/offerte` bouwt de overdracht en geeft hem terug.
      Hij zet hem niet in een CRM-deal en kent geen `verstuur()` — de adapter
      in `scripts/rapport/offerte/adapter.mjs` heeft die functie met opzet niet.
   ========================================================================== */
import express from 'express';
import * as opslag from './opslag.js';
import {
  GESPREK, OVERGANGEN, nieuwDossier, mag, verzet, leverAan, dossierstand, legReviewVast,
  legUitkomstVast,
  voorwaardeTekst, GEGEVENSSLEUTELS,
} from './niveaus.js';
import { GEGEVENS, NIVEAU, NIVEAULABEL } from '../../scripts/rapport/niveaus.mjs';
import {
  COLLECTIEVE_NIVEAUVEREISTEN, sleutelsVoorVereiste, vereistenaamAlsSleutel,
} from '../../scripts/rapport/collectief.mjs';
import { businesscase } from '../../scripts/rapport/businesscase.mjs';
import { naarOfferteregels, nietOpgenomen, dealaanduiding } from '../../scripts/rapport/offerte/contract.mjs';
import { maakOfferteadapter } from '../../scripts/rapport/offerte/adapter.mjs';
import { verwerkPortefeuille } from '../../scripts/rapport/portefeuille.mjs';
import {
  projectregister, watOntbreekt, eisProjectcontext, CONTEXT, MARKERING_PROJECTPRIJS,
} from '../../scripts/rapport/financieel/projectprijzen.mjs';
import { eisGeenLek } from '../../scripts/rapport/financieel/lekpoort.mjs';
import {
  ACTIES, plan as opvolgplan, voerUit as voerOpvolgingUit, openstaandeFouten,
} from './opvolging.js';
import { alleStanden, staatAan, weigering } from '../../scripts/vlaggen.mjs';

/* Hoe groot een geüploade objectlijst mag zijn. Niet 'zo groot als het
   geheugen toelaat': de ontleder leest de hele tekst in, en een verzoek van
   tientallen megabytes legt de server om terwijl de klant denkt dat hij een
   lijst heeft aangeleverd. Gemeten op de voorbeeldportefeuille: 55 panden
   beslaan 6,4 kB, dus twee megabyte is ruim duizend panden. */
export const MAX_PORTEFEUILLE_BYTES = 2 * 1024 * 1024;

/* ============================================================================
   DE INHOUDSSOORT VAN EEN OBJECTLIJST — `text/csv` EN NIET JSON
   ----------------------------------------------------------------------------
   DEZE ROUTE ADVERTEERDE EEN GRENS DIE 256× ONBEREIKBAAR WAS, en dat was geen
   rekenfout maar een laag die de andere niet kende.

   GEMETEN, 3 december 2026, op de ontwikkelserver die de schaalbaarheidsproef
   zelf start, met oplopende lijsten in het JSON-veld `csv`:

     185 rijen · csv  7.951 B · body  8.146 B → HTTP 200
     190 rijen · csv  8.162 B · body  8.362 B → HTTP 413
     500 rijen · csv 21.607 B               → HTTP 413
     geadverteerd: 2.097.152 B → factor 256 onbereikbaar

   De 413 kwam NIET van de controle hieronder maar van `express.json({ limit:
   '8kb' })`, die in `scripts/dev-server.mjs` en `api/server.js` VÓÓR deze
   router staat. Die middleware leest het lichaam en weigert het voordat de
   router aan bod komt; een route-eigen plafond komt dan niet aan de beurt. En
   het antwoord was ook niet de eigen tekst van deze route maar
   `{"fout":"onverwacht"}` uit de foutafhandeling.

   DE OORZAAK WORDT WEGGENOMEN DOOR DE LIJST NIET ALS JSON AAN TE NEMEN.
   `express.json()` ontleedt alleen een lichaam met inhoudssoort
   `application/json`; een lichaam met `text/csv` laat hij ongemoeid. Deze route
   krijgt daarom haar EIGEN ontleder op haar EIGEN inhoudssoort, met haar eigen
   plafond — en dan is het geadverteerde getal ook het afgedwongen getal.

   DE JSON-WEG BLIJFT BESTAAN voor een kleine lijst, maar het plafond daarvan
   wordt NIET door deze route gezet. De droogloop zegt dat per weg; een getal
   voorspiegelen dat een andere laag weerlegt, is precies hoe deze bevinding is
   ontstaan.
   ========================================================================== */
export const PORTEFEUILLE_INHOUDSSOORT = 'text/csv';

/* `express.text()` en niet `express.raw()`: wat hier binnenkomt is tekst met
   een tekenset, en de route rekent in `Buffer.byteLength(csv, 'utf8')`.

   EXACT ÉÉN INHOUDSSOORT, en `text/plain` staat er met opzet NIET bij. Mijn
   eerste versie nam die er wel in, en dan neemt de route iets aan wat de
   droogloop niet adverteert — precies de vorm van bevinding B4, alleen de
   andere kant op. Wat hier wordt aangenomen, is wat de droogloop noemt. */
const portefeuilleOntleder = express.text({
  type: PORTEFEUILLE_INHOUDSSOORT,
  limit: MAX_PORTEFEUILLE_BYTES,
});

/* DE WEIGERING VAN DE ONTLEDER KRIJGT HET ANTWOORD VAN DEZE ROUTE.
   Een vier-argumentsfunctie in de keten van één route is in express een
   foutafhandelaar voor JUIST die route. Zo blijft de 413 met de eigen tekst van
   deze route erbij, en gaat elke andere fout ongemoeid naar de app door — een
   brede foutafhandelaar op de hele router zou ook echte 500'en opvangen. */
// eslint-disable-next-line no-unused-vars
function portefeuilleOntleedfout(fout, req, res, next) {
  if (fout?.type === 'entity.too.large') {
    return res.status(413).json({
      ok: false,
      waarom: `de lijst is groter dan ${MAX_PORTEFEUILLE_BYTES} bytes`,
      max_bytes: MAX_PORTEFEUILLE_BYTES,
      inhoudssoort: PORTEFEUILLE_INHOUDSSOORT,
    });
  }
  return next(fout);
}

/* DE GEGEVENSSLEUTELS ZIJN VERHUISD NAAR `niveaus.js`, en hier doorgevoerd.
   Sinds er ook een PUBLIEKE schrijfingang bestaat (`POST /r/:id/gegeven` in
   `index.js`) hebben twee routers deze verzameling nodig. Zij staat daarom bij
   de gedeelde niveaulaag; twee lijsten lopen uiteen zodra er een gegeven
   bijkomt, en dan neemt de ene weg iets aan wat de andere weigert. Deze
   doorvoer houdt bestaande lezers van dit bestand werkend. */
export { GEGEVENSSLEUTELS } from './niveaus.js';

/* ============================================================================
   §41 — DE TWAALF INGANGEN VAN DE COMMERCIËLE OMGEVING, MET HUN VINDPLAATS
   ----------------------------------------------------------------------------
   HET GEMETEN GAT (G-32f725dd). §41 somt twaalf dingen op die de commerciële
   omgeving moet ondersteunen, en sluit af met: "Maak duidelijk onderscheid
   tussen openbare commerciële signalen en daadwerkelijke klantleads." Geen
   enkele toets raakte een van die twaalf, en het antwoord van deze route
   noemde ze niet — dus was 'niet gebouwd' niet te onderscheiden van
   'vergeten'.

   DIT REGISTER IS EEN KAART EN GEEN TWEEDE KOPIE. Per ingang staat er WAAR
   hij wordt ontsloten: een pad in dit antwoord, of een andere interne route.
   Dat laatste is geen bijzaak maar de reparatie van een bijna-fout: de
   congestieaggregatie bestond al in `api/rapport/beheer.js` · `/overzicht`.
   Hier een tweede optellen zou de zwakste van de twee worden — dat is in deze
   repository al drie keer gebeurd.

   DRIE INGANGEN STONDEN HIER OP `ontsloten: false` EN DAT WAS NIET MEER WAAR.
   ----------------------------------------------------------------------------
   HERMETEN OP 5 DECEMBER 2026, op de draaiende opstelling, met de beheersleutel
   in de kop. De drie openbare signalen — relevante bedrijventerreinen,
   collectieve kansen en lokale initiatieven — stonden hier als 'geen interne
   route', en bij bedrijventerreinen stond dat er letterlijk: "er is geen
   interne route die bedrijventerreinen ontsluit". Gemeten antwoord van het
   DASHBOARD van vandaag:

     GET /api/intern/beheer/onderdelen   bedrijventerreinen   3.646 terreinen
                                                              over 338 gemeenten,
                                                              register KENMERKEN
     GET /api/intern/beheer/onderdelen   initiatieven         10 initiatieven,
                                                              per soort en per status
     GET /api/intern/beheer/kansen       per_collectief       de collectieve as,
                                                              apart geteld

   Alle drie dus wél, en alle drie achter DEZELFDE grendel als deze route. Een
   verkoper die dit antwoord leest, las 'niet ontsloten' bij drie ingangen die
   twee secties hoger op zijn scherm staan — dat is de duurste leesfout die een
   kaart kan veroorzaken, want hij brengt iemand tot niets doen.

   WAAROM HET BEWIJSVELD KON VEROUDEREN. De uitspraak ging over DEZE route en is
   in die lezing nog steeds juist: `/niveaus` telt uitsluitend over bestaande
   dossiers en kan een gebiedssignaal niet weten. Maar de vraag van §41 is niet
   "ontsluit deze route het" — het is "ondersteunt de commerciële omgeving het".
   Daarom staat er nu `elders:` met de route en het veld erbij, net zoals bij
   Congestiesignalen, en meet `api/test/beheer-dashboard-ontsluiting.test.mjs`
   elke `elders`-verwijzing na op de draaiende routerset. Een kaart die zijn
   eigen verwijzing niet laat meten, veroudert opnieuw.

   WAT NIET WORDT ONTSLOTEN, ZOU ER MET DE LAAG ERBIJ STAAN. Dat is nu geen
   enkele ingang. §27 verbiedt dashboards met uitsluitend placeholders, en een
   ingang die stil ontbreekt is erger dan een ingang die zegt dat hij ontbreekt
   — maar een ingang die zegt dat hij ontbreekt terwijl hij bestaat, is het
   ergste van de drie.

   DE ZIJDE IS ONDERDEEL VAN DE INGANG. Negen van de twaalf gaan over een
   KLANTLEAD: er is een aanvraag met contactgegevens geweest. Drie gaan over
   een OPENBAAR SIGNAAL: een uitspraak over een gebied, waar niemand om heeft
   gevraagd. Die twee door elkaar tellen is precies wat de slotregel van §41
   verbiedt — een gebiedssignaal is geen lead.
   ========================================================================== */
export const INGANGEN_41 = Object.freeze([
  {
    eis: 'Geografische prioritering',
    zijde: 'KLANTLEAD',
    ontsloten: true,
    in_dit_antwoord: 'commercieel.geografische_prioritering.per_gemeente',
  },
  {
    eis: 'Relevante bedrijventerreinen',
    zijde: 'OPENBAAR_SIGNAAL',
    ontsloten: true,
    /* ELDERS EN MET OPZET NIET HIER — dezelfde vorm als bij Congestiesignalen.
       Gemeten op 5 december 2026: 3.646 terreinen over 338 gemeenten, met de
       herkomst van het register (KENMERKEN of BEWIJS_TERUGVAL) erbij. */
    elders: 'GET /api/intern/beheer/onderdelen · bedrijventerreinen',
    waarom: 'een bedrijventerrein is een openbaar signaal over een GEBIED en hangt niet aan een '
      + 'rapportage; deze route telt uitsluitend over bestaande dossiers en kan het dus niet weten. '
      + 'Het dashboard ontsluit het langs de registerroute, achter dezelfde grendel',
  },
  {
    eis: 'Vastgoedtypen',
    zijde: 'KLANTLEAD',
    ontsloten: true,
    in_dit_antwoord: 'commercieel.vastgoedtypen.per_type',
  },
  {
    eis: 'Congestiesignalen',
    zijde: 'KLANTLEAD',
    ontsloten: true,
    /* ELDERS EN MET OPZET NIET HIER. Zie de kop: de aggregatie per richting
       staat in api/rapport/beheer.js en is daar getoetst. */
    elders: 'GET /api/intern/beheer/overzicht · congestie',
  },
  {
    eis: 'Collectieve kansen',
    zijde: 'OPENBAAR_SIGNAAL',
    ontsloten: true,
    /* `per_collectief` IS DE COLLECTIEVE AS, APART GETELD. Die staat er met
       opzet naast de klassen en niet erin: bij een collectieve kans ligt het
       besluit niet bij één eigenaar, en dat is een ander gesprek. */
    elders: 'GET /api/intern/beheer/kansen · per_collectief',
    waarom: 'de opslag houdt per module alleen naam, sleutel, status en reden over; of er '
      + 'werkelijk een collectieve kans IS gevonden, staat niet in een machineleesbaar veld van '
      + 'DEZE route. De kansenroute telt over kansKLASSEN en houdt de collectieve as apart',
  },
  {
    eis: 'Lokale initiatieven',
    zijde: 'OPENBAAR_SIGNAAL',
    ontsloten: true,
    /* UIT HET REGISTER EN NIET UIT DE MODULESTATUS. De oude reden hieronder
       blijft onverkort gelden en is precies waarom de ontsluiting langs het
       REGISTER loopt: een telling op modulestatus zou een getal opleveren dat
       iets anders betekent dan het lijkt. Gemeten: 10 initiatieven, met de
       verdeling per soort en per status en het aantal geweigerde erbij. */
    elders: 'GET /api/intern/beheer/onderdelen · initiatieven',
    waarom: 'de modulestatus GEREED zegt dat de module heeft gedraaid en niet dat er een '
      + 'initiatief is gevonden; een telling op status zou een getal opleveren dat iets anders '
      + 'betekent dan het lijkt. Het dashboard telt daarom uit het initiatievenregister',
  },
  {
    eis: 'Openstaande leads',
    zijde: 'KLANTLEAD',
    ontsloten: true,
    in_dit_antwoord: 'verdeling.per_toestand',
  },
  {
    eis: 'Rapportagestatus',
    zijde: 'KLANTLEAD',
    ontsloten: true,
    in_dit_antwoord: 'per_status_over_alles',
  },
  {
    eis: 'Gegevensvolledigheid',
    zijde: 'KLANTLEAD',
    ontsloten: true,
    in_dit_antwoord: 'commercieel.gegevensvolledigheid',
  },
  {
    eis: 'Technische vervolgstappen',
    zijde: 'KLANTLEAD',
    ontsloten: true,
    in_dit_antwoord: 'commercieel.technische_vervolgstappen',
  },
  {
    eis: 'Businesscasestatus',
    zijde: 'KLANTLEAD',
    ontsloten: true,
    in_dit_antwoord: 'commercieel.businesscasestatus',
  },
  {
    eis: 'Offertestatus',
    zijde: 'KLANTLEAD',
    ontsloten: true,
    in_dit_antwoord: 'commercieel.offertestatus',
  },
]);

/* ============================================================================
   DE COMMERCIËLE VERDELINGEN — ÉÉN FUNCTIE, EN ZIJ IS LEEG TE METEN
   ----------------------------------------------------------------------------
   WAAROM EEN APARTE FUNCTIE EN NIET IN DE ROUTE. Een verdeling die alleen via
   HTTP te meten is, is alleen te meten op een opstelling die dossiers op
   schijf heeft — en een verse werkboom heeft die niet. Dan pint een toets zijn
   OMGEVING vast in plaats van de koppeling. Zo is het wél te zeggen: zonder
   rijen dit, met rijen dat.

   DE SYNTHETISCHE RIJEN GAAN ERUIT, en dat is de slotregel van §41 in code.
   Een proefrapportage is geen klantlead; haar meetellen blaast elke
   commerciële telling op met het aantal keer dat iemand de keten heeft
   geprobeerd. Zij worden wel GETELD, apart, want stil weglaten is net zo
   misleidend als meetellen.

   EEN ONTBREKENDE GEMEENTE IS EEN EIGEN BAK. `(per[g] || 0) + 1` op `null`
   zou de rij laten verdwijnen, en dan telt de verdeling minder rijen dan er
   zijn zonder dat iemand dat ziet.

   DE TELLING GAAT VIA `Object.hasOwn` EN EEN SCHOON OBJECT. Een gemeente die
   'constructor' of '__proto__' heet, geeft op een gewoon objectliteral een
   bestaande WAARDE terug; `|| 0` vangt dat niet want een functie is waar.
   ========================================================================== */
function teller() {
  const per = Object.create(null);
  return {
    tel(sleutel) {
      const s = String(sleutel);
      per[s] = (Object.hasOwn(per, s) ? per[s] : 0) + 1;
    },
    /* Een schoon object naar buiten: `Object.create(null)` serialiseert wel,
       maar een lezer die er `Object.keys()` op doet, hoort een gewoon object te
       krijgen. */
    get waarde() { return { ...per }; },
  };
}

export function commercieleStaat(rijen = []) {
  const klant = rijen.filter((r) => !r.synthetisch);
  const synthetisch = rijen.length - klant.length;
  const over = klant.length;

  const gemeenten = teller();
  const typen = teller();
  let zonderGemeente = 0;
  let zonderType = 0;
  let metBusinesscase = 0;
  let metOverdracht = 0;
  let gereviewd = 0;
  let nogGegevensNodig = 0;
  let volledigVoorNiveau = 0;

  for (const r of klant) {
    if (r.gemeente) gemeenten.tel(r.gemeente); else zonderGemeente += 1;
    if (r.vastgoedtype) typen.tel(r.vastgoedtype); else zonderType += 1;
    if (r.heeft_businesscase) metBusinesscase += 1;
    if (r.heeft_overdracht) metOverdracht += 1;
    if (r.technisch_gereviewd) gereviewd += 1;
    /* NUL IS EEN WAARDE EN GEEN AFWEZIGHEID. `nog_nodig` is het AANTAL
       openstaande gegevens; `0` betekent volledig en niet 'niet gemeten'. */
    if (typeof r.nog_nodig === 'number' && r.nog_nodig > 0) nogGegevensNodig += 1;
    else if (r.nog_nodig === 0) volledigVoorNiveau += 1;
  }

  const noemer = {
    gaat_over: over,
    waarover:
      'uitsluitend daadwerkelijke klantleads uit deze afgekapte lijst; synthetische rapportages '
      + 'staan apart in `scheiding.synthetisch`',
  };

  return {
    bron: '§41 Commercial Intelligence Dashboard',
    ingangen: INGANGEN_41,
    scheiding: {
      klantleads: {
        aantal: over,
        waaruit:
          'een rapportage waar een aanvrager om heeft gevraagd; de contactgegevens staan in het '
          + 'CRM en niet in deze opslag (schoonAanvraag() laat ze vallen)',
      },
      synthetisch: {
        aantal: synthetisch,
        waarom_apart:
          'een proefrapportage draagt `synthetisch: true` en is geen lead; meetellen zou elke '
          + 'commerciële telling opblazen met het aantal keer dat de keten is geprobeerd',
      },
      openbare_signalen: {
        /* `ontsloten: false` GAAT OVER DEZE ROUTE EN NIET OVER HET DASHBOARD,
           en dat onderscheid stond er niet — waardoor drie ingangen in
           INGANGEN_41 jarenlang 'niet ontsloten' heetten terwijl twee andere
           routes van hetzelfde scherm ze wel gaven. De uitspraak hieronder is
           in haar eigen lezing juist en blijft daarom staan; wat erbij komt,
           is waar een lezer dan WEL moet kijken. */
        ontsloten: false,
        woont_in:
          'de capaciteits-, geografische-, kansen- en initiatievenlaag; die leveren uitspraken over '
          + 'een GEBIED en hangen niet aan een rapportage',
        waarom:
          'deze route telt over bestaande dossiers. Een gebiedssignaal zonder aanvraag komt hier '
          + 'dus niet voor, en dat is het onderscheid dat §41 vraagt — geen gemis dat wordt verzwegen',
        ontsloten_door_het_dashboard: true,
        elders: [
          'GET /api/intern/beheer/onderdelen · bedrijventerreinen, initiatieven, '
          + 'geografische_entiteiten, gebiedsprofielen',
          'GET /api/intern/beheer/kansen · per_collectief',
        ],
        let_op:
          'die routes hangen achter DEZELFDE grendel als deze, maar de cijfers gaan over een '
          + 'GEBIED en niet over een lead. Ze bij de klantleads optellen is precies wat de '
          + 'slotregel van §41 verbiedt',
      },
    },
    geografische_prioritering: {
      per_gemeente: gemeenten.waarde,
      zonder_gemeente: zonderGemeente,
      ...noemer,
    },
    vastgoedtypen: { per_type: typen.waarde, zonder_type: zonderType, ...noemer },
    gegevensvolledigheid: {
      nog_gegevens_nodig: nogGegevensNodig,
      volledig_voor_het_haalbare_niveau: volledigVoorNiveau,
      ...noemer,
    },
    technische_vervolgstappen: {
      technisch_gereviewd: gereviewd,
      wacht_op_review: over - gereviewd,
      ...noemer,
    },
    businesscasestatus: {
      met_businesscase: metBusinesscase,
      zonder_businesscase: over - metBusinesscase,
      ...noemer,
    },
    offertestatus: {
      met_overdracht: metOverdracht,
      zonder_overdracht: over - metOverdracht,
      ...noemer,
    },
  };
}

/** Het dossier van een rapportage, of een nieuw dossier als er nog geen is. */
function leesDossier(id, { nu = Date.now() } = {}) {
  const meta = opslag.lees(id);
  if (!meta) return { meta: null, dossier: null };
  return { meta, dossier: meta.dossier || nieuwDossier({ rapport_id: id, nu }) };
}

function bewaarDossier(id, dossier) {
  opslag.werkBij(id, { dossier });
  return dossier;
}

/* Het rapport zoals de niveaulaag het wil lezen.
                                                                     ·
   HET VOLLEDIGE RAPPORT EERST, EN DE META ALS TERUGVAL — en dat verschil is
   gemeten. `opslag.lees()` geeft de meta, en die houdt per module alleen naam,
   sleutel, status en reden over. De businesscase van niveau 3 heeft het
   DAKOPPERVLAK uit de dakmodule nodig, en dat getal staat niet in de meta.
   Werkte deze projectie alleen op de meta, dan kwam `dimensioneerPv()` op elke
   opgeslagen rapportage uit op 'geen bovengrens voor zonnestroom' — ook als het
   dak gewoon was gemeten — en was er dus nooit een investering en nooit een
   offerteregel. Een laag die stil met minder gegevens rekent dan er zijn, geeft
   geen fout; hij geeft een slechter antwoord.
                                                                     ·
   DE TERUGVAL OP DE META IS GEEN GEMAK. Een rapportage die MISLUKT is of nog
   IN_BEHANDELING, heeft geen `rapport.json`; dan is de meta alles wat er is, en
   dan hoort de niveaulaag te zien dat de modules er niet zijn. */
export function rapportUit(meta) {
  if (!meta) return null;
  const vol = opslag.leesRapport(meta.rapport_id);
  if (vol) return vol;
  return {
    rapport_id: meta.rapport_id,
    aanvraag: meta.aanvraag || null,
    modules: meta.modules || [],
    congestie: meta.congestie || null,
    dataversie: meta.dataversie || null,
    generatiedatum: meta.generatiedatum || null,
    titel: meta.titel || null,
  };
}

/* DE KWALIFICATIE HOORT ERBIJ, en dat is geen detail. `mag()`, `verzet()` en
   `dossierstand()` nemen alle drie een `kwalificatie`, en `beoordeelNiveau()`
   vinkt daarmee gegevens af die de aanvrager al bij de aanvraag heeft
   beantwoord — wie 'geen zonnepanelen' heeft aangekruist, hoeft
   `bestaande_zonnepanelen` niet nog eens aan te leveren.

   GEMETEN GEVOLG VAN HET WEGLATEN. Zonder deze projectie bleef een dossier met
   alle vijf kerngegevens op niveau 1 staan en gaf de route
   'niveau 2 is nog niet haalbaar; er ontbreken nog gegevens' — voor gegevens
   die de klant al had gegeven. De eigen toets van deze router vond dat.

   De kwalificatie staat in `meta.aanvraag.kwalificatie`: `schoonAanvraag()`
   bewaart haar met opzet, omdat het geen contactgegeven is. */
export function kwalificatieUit(meta) {
  return meta?.aanvraag?.kwalificatie ?? null;
}

/* ============================================================================
   WAT DE BUSINESSCASE UIT DE EERSTE RAPPORTAGE HAALT
   ----------------------------------------------------------------------------
   Twee getallen, en beide staan in de dakmodule van niveau 1. Ze worden hier
   OPGEZOCHT OP LABEL en niet op positie: een blok dat verschuift mag geen
   ander getal opleveren.

   GEMETEN OP EEN ECHTE RAPPORTAGE (Utrechtseweg 310-B01, 3 december 2026):
     blok 'kenmerken'  → regel 'Dakoppervlak totaal'  = "800,3 m²"
     blok 'rekenstap'  → stap  'Opbrengst bij 12° …'  = "938 kWh per kWp per jaar"

   De opbrengst staat in een REKENSTAP met de velden `wat` en `getal`, en de
   oppervlakte in een KENMERK met `label` en `waarde`. Twee vormen in dezelfde
   module; wie er één van aanneemt, vindt de helft niet. `dakUit()` in
   `businesscase.mjs` leest de kenmerken; deze functie leest de rekenstap.

   DE SCHEIDINGSTEKENS ZIJN NEDERLANDS en de spaties zijn deels harde spaties
   (U+00A0). Een getalparser die daar geen rekening mee houdt, leest "938" uit
   "938 kWh" wel en uit "1.250 kWh" níet. Vandaar de expliciete opschoning.
   ========================================================================== */
export function opbrengstPerKwpUit(rapport) {
  const dak = (rapport?.modules || []).find((m) => m?.sleutel === 'dak');
  if (!dak || dak.status !== 'GEREED') return null;
  for (const b of dak.blokken || []) {
    for (const stap of b.stappen || []) {
      if (!/opbrengst/i.test(String(stap.wat || ''))) continue;
      const tekst = String(stap.getal || '').replace(/\u00a0/g, ' ');
      const m = /([0-9][0-9.,]*)\s*kWh\s*per\s*kWp/i.exec(tekst);
      if (!m) continue;
      const n = Number(m[1].replace(/\./g, '').replace(',', '.'));
      if (Number.isFinite(n) && n > 0) return n;
    }
  }
  return null;
}

/* ============================================================================
   DE BUSINESSCASE OP ÉÉN PLEK GEBOUWD
   ----------------------------------------------------------------------------
   Drie routes hebben hem nodig: hem lezen, hem vastleggen, en hem overdragen
   naar een offerte. Drie keer dezelfde aanroep uitschrijven is drie keer de
   kans dat er één een parameter mist — en dat is precies hoe er stil met
   minder gegevens wordt gerekend dan er zijn.

   DE DRIE INGANGEN DIE UIT HET VERZOEK KOMEN, en waarom elk ervan daar hoort:

   1. `analyse.piek_kw` — DE GEMETEN PIEK. Deze keten neemt van kwartierdata
      alleen de METADATA aan (naam, omvang, aantal regels); zij leest het
      bestand niet. Dat is met opzet: het inlezen van een door een gebruiker
      aangeleverd bestand is een aanvalsoppervlak. De piek komt dus van degene
      die de technische review doet, en hij reist mee als AFGELEID en niet als
      gemeten door dit platform.

   2. `projectprijzen` — DE PROJECTPRIJZEN. Het prijsregister van Vibe Energy
      kent op dit moment geen vastgestelde staffel: `bereken()` antwoordt
      letterlijk dat een investeringsbedrag verzinnen het enige is wat deze
      rapportage nergens doet. Zonder prijzen is er dus geen bedrag en geen
      offerteregel — correct, en voor een offerte onbruikbaar. `projectregister()`
      is precies daarvoor gemaakt: een overlay met projectprijzen, met de naam
      van wie ze heeft vastgesteld, uitsluitend in een offertecontext.

   3. Niets anders. De gegevens komen uit het dossier, het dakoppervlak en de
      opbrengst uit de rapportage. Wie hier een vierde ingang bij wil, voegt
      een getal toe dat niet navraagbaar is.
   ========================================================================== */
function bouwBusinesscase({ meta, dossier, body = {}, nu }) {
  /* ========================================================================
     DE VLAG `niveau_3` — §57, ONDERDEEL ACHT, OP DE TWEEDE WEG
     ------------------------------------------------------------------------
     `mag()` in niveaus.js dekt de OVERGANG naar BUSINESSCASE_GEREED. Deze
     functie is de andere weg naar niveau 3: zij bouwt de businesscase, en
     zowel `POST /niveaus/:id/businesscase` als `POST /niveaus/:id/offerte`
     gaat erlangs. Een vlag die alleen de overgang dekte, zou een
     businesscase laten bouwen en afgeven terwijl het onderdeel uit staat —
     en dan is het antwoord van de route de levering.

     409 EN NIET 503: de SERVER is ingericht, de opstelling heeft dit
     onderdeel uitgezet. Dezelfde code als een geweigerde overgang, zodat
     het beheerscherm hem langs `muteer()` op dezelfde plek toont.
     ==================================================================== */
  if (!staatAan('niveau_3')) {
    return { ok: false, status: 409, antwoord: { ok: false, waarom: weigering('niveau_3'), vlag: 'niveau_3' } };
  }
  const rapport = rapportUit(meta);
  const kwalificatie = kwalificatieUit(meta);

  const analyse = body.analyse?.piek_kw
    ? { piek_kw: Number(body.analyse.piek_kw) }
    : (dossier.analyse || null);

  /* De configuratie uit het verzoek. Alle vier zijn optioneel; `businesscase()`
     keurt ze zelf en WEIGERT bij een onbekende sleutel in plaats van hem stil
     te laten vallen. Wat hier gebeurt is uitsluitend doorgeven. */
  const configuratie = {
    parameters: body.parameters || null,
    parameters_door: body.parameters_door || body.door || null,
    scenarios: body.scenarios ?? null,
    gevoeligheid: body.gevoeligheid ?? null,
    bedrijfsgrootte: body.bedrijfsgrootte || null,
    laadplan: body.laadplan || null,
    financieringsvoorwaarden: body.financiering || null,
    netbeheertarief: body.netbeheertarief || null,
  };

  /* De projectprijzen, als ze zijn meegegeven. `projectregister()` weigert
     zelf buiten een offertecontext, bij een ontbrekende naam, en op een post
     die niet ONTBREEKT is of intern is. Die weigeringen worden hier
     doorgegeven en niet opgevangen. */
  let register = null;
  let prijsbron = 'het vastgestelde prijsregister';
  let markering = null;
  if (body.projectprijzen) {
    const project = String(body.project || meta.rapport_id);
    const r = projectregister({
      prijzen: body.projectprijzen,
      project,
      door: String(body.door || '').trim(),
      op: new Date(nu()).toISOString().slice(0, 10),
    });
    if (!r.ok) {
      /* ====================================================================
         DE ONTBREKENDE POSTEN VAN DÍT DOSSIER, EN NIET EEN LEGE LIJST
         --------------------------------------------------------------------
         GEMETEN GEDRAG VAN DE VORIGE VERSIE. Hier stond `watOntbreekt()`,
         zonder argument. Die functie leidt haar lijst af uit de parameter
         `invoer` (financieel/projectprijzen.mjs:198-228); bij een leeg object
         is `nodig` leeg en komt er `{ontbreekt: [], volledig: true}` terug.

         Nagemeten op een volledig gedimensioneerd dossier, 3 december 2026:

           watOntbreekt()                  → ontbreekt 0, volledig true
           watOntbreekt({invoer: bc.invoer}) → ontbreekt 10, volledig false

         Het enige antwoord dat een accountmanager vertelt WELKE projectprijzen
         hij moet invoeren, meldde dus dat alles volledig was — terwijl tien
         posten op ONTBREEKT stonden.

         DE INVOER KOMT UIT DEZELFDE BOUWER en niet uit een eigen aftakking
         van de gegevens. `businesscase()` ZONDER register levert de
         dimensionering en daarmee `invoer`; er is geen bedrag, want zonder
         register weigert de rekenkern — en dat is hier precies goed. Een
         tweede afleiding van dezelfde invoer zou binnen één wijziging
         uiteenlopen met de eerste. */
      const voorlopig = businesscase({
        rapport, gegevens: dossier.gegevens || {}, analyse, kwalificatie,
        opbrengstPerKwp: opbrengstPerKwpUit(rapport), register: null,
        ...configuratie,
      });
      const posten = watOntbreekt({ invoer: voorlopig.ok ? voorlopig.invoer : {} });
      return {
        ok: false,
        status: 422,
        antwoord: {
          ok: false,
          waarom: `de projectprijzen zijn niet aanvaard: ${r.waarom}`,
          fouten: r.fouten || null,
          ontbrekende_posten: posten,
          /* WAAROM DE LIJST LEEG KAN ZIJN. Zonder bruikbare dimensionering is
             er niets om prijzen voor te vragen, en dat is iets anders dan
             'alles is volledig'. */
          ...(voorlopig.ok ? {} : {
            waarom_geen_posten: 'dit dossier levert nog geen dimensionering op, dus er is ook niet '
              + 'vast te stellen welke prijsposten het nodig heeft',
          }),
        },
      };
    }

    /* DE CONTEXTGRENDEL WORDT ECHT AANGEROEPEN, en dat is een correctie op
       mijn eigen eerste versie: die gaf `context: 'OFFERTEVOORBEREIDING'` mee
       aan `projectregister()`. Dat is GEEN parameter van die functie — hij
       werd stil genegeerd, en de grendel die een projectprijs buiten een
       calculatiecontext tegenhoudt, draaide dus nooit. Een genegeerde
       parameter leest als een afdwinging en is er geen.

       `eisProjectcontext()` GOOIT buiten een toegestane context; dat is de
       bedoeling. Hier is de context altijd OFFERTEVOORBEREIDING, dus hij hoort
       door te laten — en zodra iemand deze bouwer vanuit een andere plek
       gebruikt, valt het meteen om. */
    const grendel = eisProjectcontext(r.register, CONTEXT.OFFERTEVOORBEREIDING);
    register = r.register;
    markering = grendel.markering || MARKERING_PROJECTPRIJS;
    prijsbron = `projectprijzen voor '${project}', vastgesteld door ${String(body.door).trim()}`;
  }

  const bc = businesscase({
    rapport,
    gegevens: dossier.gegevens || {},
    analyse,
    kwalificatie,
    opbrengstPerKwp: opbrengstPerKwpUit(rapport),
    register,
    ...configuratie,
  });

  if (bc.ok === false) {
    return { ok: false, status: 422, antwoord: { ok: false, waarom: bc.waarom, fouten: bc.fouten || null } };
  }
  if (bc.niveau < NIVEAU.BUSINESSCASE) {
    return {
      ok: false,
      status: 409,
      antwoord: {
        ok: false,
        waarom: `dit dossier staat op niveau ${bc.niveau} (${bc.niveaulabel}); een businesscase vraagt niveau ${NIVEAU.BUSINESSCASE}`,
        nog_nodig: bc.nog_nodig || null,
        ontbreekt: bc.ontbreekt || null,
        ontsluit_nog: bc.ontsluit_nog || null,
      },
    };
  }

  /* DE LEKPOORT OP WAT ER WERKELIJK UITGAAT. De kop van `lekpoort.mjs` legt de
     bindende voorwaarde vast: wie een businesscase RENDERT, haalt
     `eisGeenLek()` erbij. Het antwoordlichaam van deze routes IS wat er
     uitgaat, dus dat is het document dat langs de poort moet — vandaar `json:`,
     de ingang die de poort zelf voor een object biedt.

     `eisGeenLek()` GOOIT bij een bevinding; hij antwoordt niet. De
     foutmelding is met opzet geredigeerd en noemt geen bedrag. */
  try {
    eisGeenLek({ json: bc, naam: `businesscase ${meta.rapport_id}` });
  } catch (e) {
    return {
      ok: false,
      status: 500,
      antwoord: {
        ok: false,
        waarom: 'de businesscase draagt een bedrag dat niet naar buiten mag; hij wordt niet uitgeleverd',
        bevindingen: (e.uitslag?.bevindingen || []).map((b) => ({ code: b.code, zone: b.zone, waarom: b.waarom })),
      },
    };
  }

  return { ok: true, bc, prijsbron, markering };
}

export function maakNiveauRoutes({ nu = () => Date.now(), mail = null, crm = null } = {}) {
  const routes = express.Router();
  const adapters = { ...(mail ? { mail } : {}), ...(crm ? { crm } : {}) };

  /* ------------------------------------------------------- de keten als geheel
     Wat een beheerder moet kunnen zien zonder een dossier te openen: welke
     toestanden er zijn, welke overgang vanaf welke toestand mag, en hoe de
     lopende dossiers erover verdeeld staan. */
  routes.get('/niveaus', (_req, res) => {
    /* DE LIMIET STAAT HIER EXPLICIET, en de afkapping gaat mee in het antwoord.
       Hier stond `opslag.lijst({ nu: nu() })`, dus de standaardlimiet van
       tweehonderd — en dit overzicht meldde daarna `verdeling` en `dossiers`
       over die tweehonderd zonder dat ergens stond dat er was afgekapt. Bij
       5.000 rapportages op schijf las een beheerder dus een verdeling over 4 %
       van zijn dossiers als de verdeling van zijn keten. */
    const LIMIET = 200;
    const lijst = opslag.lijst({ limiet: LIMIET, nu: nu() });
    const perToestand = {};
    const perNiveau = {};
    const dossiers = [];
    /* DE RIJEN VOOR DE COMMERCIËLE VERDELINGEN VAN §41, uit DEZELFDE lus en
       niet uit een tweede leesronde over de opslag. Een eigen aftakking van
       dezelfde gegevens loopt binnen één wijziging uiteen met de eerste. */
    const commercieelRijen = [];
    for (const r of lijst.rapportages || []) {
      const meta = opslag.lees(r.rapport_id);
      const d = meta?.dossier;
      const toestand = d?.gesprek || GESPREK.RAPPORTAGE_VERSTREKT;

      /* ====================================================================
         HET NIVEAU WORDT AFGELEID EN NIET UIT HET DOSSIER GELEZEN.
         --------------------------------------------------------------------
         `dossier.niveau` is een STARTWAARDE die `nieuwDossier()` op 1 zet, en
         geen enkele schrijver werkt hem bij — ook `leverAan()` niet. Hier
         stond `d?.niveau || 1`, en daarmee meldde dit overzicht ELK dossier op
         niveau 1.

         GEMETEN: een dossier met het gesprek op AFGEROND en een vastgelegde
         businesscase op niveau 3 kwam in dit overzicht als `niveau: 1` te
         staan. Dat is erger dan geen cijfer: een beheerder leest dat de keten
         niet vooruitkomt terwijl zij af is.

         `dossierstand()` rekent het niveau met `metAfgeleidNiveau()` uit de
         aangeleverde gegevens, de kwalificatie EN de rapportage — en dat
         laatste doet ertoe: `VERVULT.dakconstructie` wordt vervuld door de
         dakmodule, dus een meting die alleen de meta leest, rapporteert elk
         dossier een niveau te laag. Daarom gaat het VOLLEDIGE rapport mee. */
      const stand = d
        ? dossierstand(d, { rapport: rapportUit(meta), kwalificatie: kwalificatieUit(meta) })
        : null;
      const niveau = stand?.niveau ?? 1;

      perToestand[toestand] = (perToestand[toestand] || 0) + 1;
      perNiveau[niveau] = (perNiveau[niveau] || 0) + 1;
      dossiers.push({
        rapport_id: r.rapport_id,
        gesprek: toestand,
        niveau,
        niveaulabel: stand?.niveaulabel || null,
        aangelegd: Boolean(d),
        toegewezen_aan: d?.toegewezen_aan || null,
        gegevens_gereed: d ? Object.keys(d.gegevens || {}).length : 0,
        /* OF ER EEN OFFERTE-OVERDRACHT IS GEBOUWD. Dit is de schakel die de
           attributieketen sluit; zie de offerteroute. */
        offerte_overdracht: d?.offerte_overdracht
          ? {
            op: d.offerte_overdracht.op,
            door: d.offerte_overdracht.door,
            regels: d.offerte_overdracht.regels,
            herkomst_url: d.offerte_overdracht.herkomst_url || null,
          }
          : null,
        /* DE BUSINESSCASESTATUS PER DOSSIER — §41 noemt haar, en zij stond
           alleen in `/niveaus/:id`. Het hele dossier opvragen om te zien of er
           een businesscase ligt, is geen overzicht. Alleen DAT er een is en van
           wanneer; de bedragen blijven uit deze lijst (lekpoort). */
        businesscase: d?.businesscase
          ? { op: d.businesscase.op, door: d.businesscase.door, niveau: d.businesscase.niveau ?? null }
          : null,
        technisch_gereviewd: Boolean(d?.technische_review?.door),
      });

      commercieelRijen.push({
        rapport_id: r.rapport_id,
        gemeente: r.gemeente || null,
        vastgoedtype: r.vastgoedtype || null,
        synthetisch: Boolean(r.synthetisch),
        heeft_businesscase: Boolean(d?.businesscase),
        heeft_overdracht: Boolean(d?.offerte_overdracht),
        technisch_gereviewd: Boolean(d?.technische_review?.door),
        /* HET AANTAL OPENSTAANDE GEGEVENS en niet de gegevens zelf: die kunnen
           bedrijfsgevoelige getallen dragen. `null` bij een dossier dat nog
           niet is aangelegd — en dat is iets anders dan nul. */
        nog_nodig: stand ? (stand.nog_nodig || []).length : null,
        niveau,
      });
    }

    res.json({
      ok: true,
      gemeten_op: new Date(nu()).toISOString(),
      toestanden: Object.keys(GESPREK),
      niveaus: Object.fromEntries(Object.entries(NIVEAU).map(([k, v]) => [k, { nummer: v, label: NIVEAULABEL[v] }])),
      /* ====================================================================
         DE VOORWAARDE GAAT ALS TEKST MEE, EN DAT WAS DE REPARATIE.
         --------------------------------------------------------------------
         Hier stond `o.waarom || o.voorwaarde || null`. Twee dingen waren
         daaraan onwaar: `waarom` is geen sleutel van een overgang (nul van de
         zestien draagt hem), en `voorwaarde` is voor vier overgangen een
         FUNCTIE — die laat `res.json()` stil vallen. Gemeten op de oude code:
         zestien overgangen, vier voorwaardefuncties in de bron, NUL
         voorwaarden na serialisatie, en `beheer/beheer.js:291` rendeerde
         daarom zestien maal 'geen voorwaarde'.

         `voorwaardeTekst()` staat in `niveaus.js`, bij de tabel zelf, en laat
         de voorwaarde haar eigen bezwaar uitspreken. Geen tweede beschrijving
         naast de code dus; zie de toelichting daar. */
      overgangen: Object.fromEntries(Object.entries(OVERGANGEN).map(([van, naar]) => [
        van,
        Object.values(naar).map((o) => ({ naar: o.naar, voorwaarde: voorwaardeTekst(o) })),
      ])),
      gegevenssoorten: GEGEVENSSLEUTELS.size,
      gegevenssleutels: [...GEGEVENSSLEUTELS],
      /* ====================================================================
         DE COLLECTIEVE VEREISTEN MÉT DE SLEUTELS DIE ZE VERVULLEN
         --------------------------------------------------------------------
         GEMETEN NAAD, 6 december 2026. Dit antwoord droeg `gegevenssleutels`
         en nergens de vereistentabel; wie wilde weten WAT een collectief
         dossier naar niveau 2 of 3 brengt, moest de groepnamen uit
         `collectief.mjs` halen — en die weigert de schrijfroute, omdat zij
         velden aanneemt en geen groepen. Gemeten: nul van de zes groepnamen
         is ook een aanleversleutel.

         DE AFBEELDING WORDT HIER NIET HERHAALD. `sleutelsVoorVereiste()` is
         de enige plek waar groep naar veld gaat; dit veld leest haar. Een
         vereiste zonder vervuller zou hier als lege lijst verschijnen en niet
         stil wegvallen — dat is de stand waarop `vereistenZonderVervuller()`
         in diezelfde module afdwingt. */
      collectieve_vereisten: Object.fromEntries(
        Object.entries(COLLECTIEVE_NIVEAUVEREISTEN).map(([niveau, lijst]) => [
          niveau,
          lijst.map((vereiste) => ({
            vereiste,
            vervuld_door: sleutelsVoorVereiste(vereiste) || [],
          })),
        ]),
      ),
      /* WAAR DE VERDELING OVER GAAT. Vier velden, en zij horen bij elkaar: een
         percentage zonder noemer is geen meting. `rapportages_totaal` is het
         aantal op schijf, `dossiers_geteld` het aantal dat deze verdeling
         draagt. Zijn die niet gelijk, dan staat `afgekapt` op waar. */
      rapportages_totaal: lijst.totaal ?? null,
      dossiers_geteld: dossiers.length,
      limiet: lijst.limiet ?? LIMIET,
      afgekapt: Boolean(lijst.afgekapt),
      verdeling: {
        per_toestand: perToestand,
        per_niveau: perNiveau,
        gaat_over: dossiers.length,
        van_totaal: lijst.totaal ?? null,
        ...(lijst.afgekapt
          ? {
            waarschuwing:
              `deze verdeling gaat over de ${dossiers.length} NIEUWSTE rapportages van `
              + `${lijst.totaal} op schijf; zij is geen verdeling over de hele keten`,
          }
          : {}),
      },
      /* De statusverdeling over ALLE rapportages komt uit de opslaglaag en gaat
         wél over het geheel; zij staat hier zodat het verschil met de verdeling
         hierboven leesbaar is. */
      per_status_over_alles: lijst.per_status_over_alles ?? null,
      opslag_leeskosten: { gelezen: lijst.gelezen ?? null, duur_ms: lijst.duur_ms ?? null },
      /* DE TWAALF INGANGEN VAN §41 MET HUN VINDPLAATS, plus de verdelingen die
         hier horen. Zie de kop bij `INGANGEN_41`: dit is een kaart over de
         interne routes en geen tweede kopie van wat elders al wordt geteld. */
      commercieel: commercieleStaat(commercieelRijen),
      dossiers,
      /* EEN DOSSIER WORDT LUI AANGELEGD. `aangelegd: false` betekent niet dat
         er iets mis is: zolang niemand gegevens aanlevert of een toestand
         verzet, is de verstrekte rapportage het hele dossier. */
      toelichting:
        'Een dossier wordt pas vastgelegd zodra er een gegeven wordt aangeleverd of een toestand '
        + 'wordt verzet. Tot dat moment is de verstrekte rapportage het dossier, en staat het op '
        + 'RAPPORTAGE_VERSTREKT met niveau 1.',
    });
  });

  /* -------------------------------------------------------------- één dossier */
  routes.get('/niveaus/:id', (req, res) => {
    const { id } = req.params;
    if (!opslag.geldigId(id)) return res.status(400).json({ ok: false, waarom: 'geen geldige rapportage-identificatie' });
    const { meta, dossier } = leesDossier(id, { nu: nu() });
    if (!meta) return res.status(404).json({ ok: false, waarom: 'onbekende rapportage' });

    const rapport = rapportUit(meta);
    const kwalificatie = kwalificatieUit(meta);
    const stand = dossierstand(dossier, { rapport, kwalificatie });
    return res.json({
      ok: true,
      vastgelegd: Boolean(meta.dossier),
      stand,
      /* Welke overgang nu mag, met de reden bij een weigering. Dit is het
         scherm: een knop die grijs is hoort te zeggen waarom. */
      overgangen: Object.keys(GESPREK).map((naar) => {
        const m = mag(dossier, naar, { rapport, kwalificatie });
        return { naar, mag: m.ok, waarom: m.waarom || null };
      }),
    });
  });

  /* ------------------------------------------------------- een gegeven leveren
     §9: de klant vult aan wat niveau 2 nodig heeft. De validatie zit in
     `leverAan()`; deze route bewaart alleen de uitkomst. Versies worden nooit
     overschreven — dat regelt `leverAan()` zelf. */
  routes.post('/niveaus/:id/gegeven', (req, res) => {
    const { id } = req.params;
    if (!opslag.geldigId(id)) return res.status(400).json({ ok: false, waarom: 'geen geldige rapportage-identificatie' });
    const { meta, dossier } = leesDossier(id, { nu: nu() });
    if (!meta) return res.status(404).json({ ok: false, waarom: 'onbekende rapportage' });

    const { sleutel, waarde, door } = req.body || {};
    if (!sleutel || !GEGEVENSSLEUTELS.has(sleutel)) {
      /* DE WEGWIJZER BIJ EEN VEREISTENAAM. Zie `vereistenaamAlsSleutel()` in
         `scripts/rapport/collectief.mjs`: de vereistentabel noemt GROEPEN en
         deze route neemt VELDEN aan, en de twee lijsten delen geen naam. Een
         weigering die alleen 'onbekend' zegt met 27 sleutels erachter, laat de
         aanroeper zoeken naar een naam die hij in de tabel juist WEL las. */
      const wegwijzer = vereistenaamAlsSleutel(sleutel);
      return res.status(422).json({
        ok: false,
        waarom: wegwijzer
          ? wegwijzer.waarom
          : `'${String(sleutel).slice(0, 40)}' is geen bekende gegevenssoort`,
        ...(wegwijzer
          ? {
            vereiste: wegwijzer.vereiste,
            lever_in_plaats_daarvan: wegwijzer.lever_in_plaats_daarvan,
          }
          : {}),
        bekend: [...GEGEVENSSLEUTELS],
      });
    }

    /* GEMETEN: `leverAan()` gooit niet, hij antwoordt `{ok:false, waarom,
       sleutel}`. Een try/catch eromheen zou suggereren dat er een faalmodus is
       die er niet is, en zou een echte programmeerfout verbergen. */
    const uit = leverAan(dossier, sleutel, waarde, { door: door || 'de aanvrager', nu: nu() });
    if (!uit.ok) return res.status(422).json(uit);

    const { dossier: nieuw } = uit;
    bewaarDossier(id, nieuw);
    return res.json({
      ok: true,
      sleutel,
      stand: dossierstand(nieuw, { rapport: rapportUit(meta), kwalificatie: kwalificatieUit(meta) }),
    });
  });

  /* ------------------------------------------------------- een toestand verzetten */
  routes.post('/niveaus/:id/verzet', (req, res) => {
    const { id } = req.params;
    if (!opslag.geldigId(id)) return res.status(400).json({ ok: false, waarom: 'geen geldige rapportage-identificatie' });
    const { meta, dossier } = leesDossier(id, { nu: nu() });
    if (!meta) return res.status(404).json({ ok: false, waarom: 'onbekende rapportage' });

    const { naar, waarom, door, toegewezen_aan: toegewezen } = req.body || {};
    if (!naar || !(naar in GESPREK)) {
      return res.status(422).json({
        ok: false, waarom: `'${String(naar).slice(0, 40)}' is geen bekende gesprekstoestand`, bekend: Object.keys(GESPREK),
      });
    }

    const uit = verzet(dossier, naar, {
      waarom: waarom || null, door: door || 'het beheerscherm',
      toegewezen_aan: toegewezen || null,
      rapport: rapportUit(meta), kwalificatie: kwalificatieUit(meta), nu: nu(),
    });
    /* 409 en niet 422: het verzoek is goed gevormd, de TOESTAND staat het niet
       toe. Het antwoord draagt de reden die de overgangstabel zelf geeft —
       bijvoorbeeld dat het gesprek van RAPPORTAGE_VERSTREKT alleen naar
       UITGENODIGD_VOOR_GEGEVENS of AFGEWEZEN kan. */
    if (!uit.ok) return res.status(409).json(uit);

    const { dossier: nieuw } = uit;
    bewaarDossier(id, nieuw);
    return res.json({
      ok: true,
      gesprek: nieuw.gesprek,
      stand: dossierstand(nieuw, { rapport: rapportUit(meta), kwalificatie: kwalificatieUit(meta) }),
    });
  });

  /* ---------------------------------------------------------------- uitkomst
     §54, 'tot gewonnen opdracht'. Deze route LEGT DE UITKOMST VAST en verzet
     de stand NIET: dat doet `/verzet` langs de enige poort. Twee dingen in één
     route zouden de poort omzeilen, en §10 houdt de laatste commerciële stap
     bij een mens. */
  routes.post('/niveaus/:id/uitkomst', (req, res) => {
    const { id } = req.params;
    if (!opslag.geldigId(id)) return res.status(400).json({ ok: false, waarom: 'geen geldige rapportage-identificatie' });
    const { meta, dossier } = leesDossier(id, { nu: nu() });
    if (!meta) return res.status(404).json({ ok: false, waarom: 'onbekende rapportage' });

    const {
      soort, door, opdrachtwaarde_excl = null, valuta = 'EUR', reden = null,
    } = req.body || {};
    const uit = legUitkomstVast(dossier, soort, {
      door, opdrachtwaarde_excl, valuta, reden, nu: nu(),
    });
    if (!uit.ok) return res.status(422).json(uit);

    const { dossier: nieuw } = uit;
    bewaarDossier(id, nieuw);
    return res.json({
      ok: true,
      uitkomst: nieuw.uitkomst,
      /* WAT ER NU KAN. De vastgelegde uitkomst opent precies één eindstand, en
         het antwoord zegt welke — anders moet het scherm het raden. */
      kan_verzetten_naar: Object.values(GESPREK)
        .filter((s) => mag(nieuw, s, { rapport: rapportUit(meta), kwalificatie: kwalificatieUit(meta) }).ok),
    });
  });

  /* ------------------------------------------------------------------- review
     §10 en §12: een technische en een financiële review, elk met een NAAM.
     Een review zonder naam is geen review; dat dwingt `legReviewVast()` af. */
  routes.post('/niveaus/:id/review', (req, res) => {
    const { id } = req.params;
    if (!opslag.geldigId(id)) return res.status(400).json({ ok: false, waarom: 'geen geldige rapportage-identificatie' });
    const { meta, dossier } = leesDossier(id, { nu: nu() });
    if (!meta) return res.status(404).json({ ok: false, waarom: 'onbekende rapportage' });

    const {
      soort, door, bevinding = null, akkoord = false,
    } = req.body || {};
    const uit = legReviewVast(dossier, soort, {
      door, bevinding, akkoord: Boolean(akkoord), nu: nu(),
    });
    if (!uit.ok) return res.status(422).json(uit);

    const { dossier: nieuw } = uit;
    bewaarDossier(id, nieuw);
    return res.json({
      ok: true,
      technische_review: nieuw.technische_review,
      financiele_review: nieuw.financiele_review,
    });
  });

  /* ------------------------------------------------------------- businesscase
     §10 / niveau 3. De weigering is net zo belangrijk als de uitkomst: een
     businesscase op onvoldoende gegevens noemt wat er ontbreekt, en dat is de
     brug terug naar de vraaglijst van niveau 2.

     DE LEKPOORT STAAT HIER. De kop van `lekpoort.mjs` legt de bindende
     voorwaarde vast: wie een businesscase RENDERT, haalt `eisGeenLek()` erbij.
     Deze route is de eerste productieplek die een businesscase met bedragen
     uitlevert, dus hier gaat hij langs de poort. */
  routes.get('/niveaus/:id/businesscase', (req, res) => {
    const { id } = req.params;
    if (!opslag.geldigId(id)) return res.status(400).json({ ok: false, waarom: 'geen geldige rapportage-identificatie' });
    const { meta, dossier } = leesDossier(id, { nu: nu() });
    if (!meta) return res.status(404).json({ ok: false, waarom: 'onbekende rapportage' });

    /* EEN GET DRAAGT GEEN LICHAAM, dus de drie ingangen van `bouwBusinesscase`
       komen hier uit de QUERY — en dat kan maar één ervan zijn: de gemeten
       piek. Projectprijzen via een URL doorgeven zou betekenen dat zij in elk
       serverlog en in elke browsergeschiedenis belanden. Wie met
       projectprijzen wil rekenen, gebruikt de POST. */
    const uit = bouwBusinesscase({
      meta,
      dossier,
      body: req.query?.piek_kw ? { analyse: { piek_kw: req.query.piek_kw } } : {},
      nu,
    });
    if (!uit.ok) {
      return res.status(uit.status).json({
        ...uit.antwoord,
        stand: dossierstand(dossier, { rapport: rapportUit(meta), kwalificatie: kwalificatieUit(meta) }),
      });
    }
    return res.json({
      ok: true, businesscase: uit.bc, prijsbron: uit.prijsbron, markering: uit.markering, vastgelegd: false,
    });
  });

  /* ---------------------------------------------- de businesscase VASTLEGGEN
     WAAROM DIT EEN APARTE ROUTE IS EN GEEN BIJWERKING VAN DE GET. Rekenen is
     lezen: dezelfde vraag hoort hetzelfde antwoord te geven en niets te
     veranderen. Maar de overgang naar BUSINESSCASE_GEREED heeft als
     voorwaarde `d.businesscase ? null : 'er is nog geen businesscase
     vastgelegd'` — er moet dus een MOMENT zijn waarop iemand zegt: deze
     uitkomst is de businesscase van dit dossier.

     Dat moment is een handeling van een mens met een naam, en daarom een POST.
     Een GET die stil vastlegt, maakt van elke verversing van een scherm een
     besluit.

     WAT ER WORDT VASTGELEGD, is niet de hele uitkomst. Een businesscase van
     tientallen kilobytes in de meta van elke rapportage zetten, maakt de
     opslag traag en de uitkomst dubbel: hij is uit de gegevens opnieuw te
     rekenen. Vastgelegd wordt de SAMENVATTING met de prijsversie, zodat
     navraagbaar blijft onder welke prijzen welk bedrag is afgegeven. */
  routes.post('/niveaus/:id/businesscase', (req, res) => {
    const { id } = req.params;
    if (!opslag.geldigId(id)) return res.status(400).json({ ok: false, waarom: 'geen geldige rapportage-identificatie' });
    const { meta, dossier } = leesDossier(id, { nu: nu() });
    if (!meta) return res.status(404).json({ ok: false, waarom: 'onbekende rapportage' });

    /* DE VLAG `niveau_3` VÓÓR DE VELDCONTROLE — zie de toelichting bij
       `/niveaus/:id/offerte`. Zonder deze regel weigert de route met "draagt
       de naam van wie hem vaststelt" terwijl het hele onderdeel uit staat, en
       dat is een reden over het verkeerde ding. */
    if (!staatAan('niveau_3')) {
      return res.status(409).json({ ok: false, waarom: weigering('niveau_3'), vlag: 'niveau_3' });
    }

    const { door } = req.body || {};
    if (!door || String(door).trim().length < 2) {
      return res.status(422).json({ ok: false, waarom: 'een vastgelegde businesscase draagt de naam van wie hem vaststelt' });
    }

    const uit = bouwBusinesscase({ meta, dossier, body: req.body || {}, nu });
    if (!uit.ok) return res.status(uit.status).json(uit.antwoord);
    const { bc } = uit;

    /* WAT ER WORDT VASTGELEGD, is niet de hele uitkomst. Een businesscase van
       tientallen kilobytes in de meta van elke rapportage zetten, maakt de
       opslag traag en de uitkomst dubbel: hij is uit de gegevens opnieuw te
       rekenen. Vastgelegd wordt de SAMENVATTING met de PRIJSVERSIE, zodat
       navraagbaar blijft onder welke prijzen welk bedrag is afgegeven — en met
       de voorbehouden, zodat die niet onderweg verdwijnen. */
    const samenvatting = {
      op: new Date(nu()).toISOString(),
      door: String(door).trim(),
      niveau: bc.niveau,
      prijsbron: uit.prijsbron,
      markering: uit.markering,
      investering: bc.financieel?.investeringsindicatie?.bedrag ?? null,
      besparing_per_jaar: bc.financieel?.besparing?.bedrag ?? null,
      terugverdientijd_jaar: bc.financieel?.terugverdientijd?.bedrag ?? null,
      netto_contante_waarde: bc.netto_contante_waarde?.toonbaar ? bc.netto_contante_waarde.bedrag : null,
      /* ====================================================================
         DRIE BEDRAGEN DIE HIER NIET STONDEN, en elk ervan is een onderwerp
         van §8 niveau 3 dat uit de vastlegging wegviel.
         --------------------------------------------------------------------
         `subsidie` was tot deze ronde niet eens TE berekenen: de rekenkern
         weigert een subsidiebedrag zonder bedrijfsgrootte, en geen enkele
         laag gaf die mee. `vermogensbesparing_per_jaar` en
         `financiering_per_jaar` zijn er eveneens bijgekomen. Alle drie zijn
         `null` zolang het bedrag niet is vastgesteld — null en nul zijn hier
         niet hetzelfde: nul zou betekenen dat het niets oplevert.
         ================================================================== */
      subsidie: bc.financieel?.subsidiebedrag?.toonbaar ? bc.financieel.subsidiebedrag.bedrag : null,
      vermogensbesparing_per_jaar: bc.vermogensbesparing?.bedrag ?? null,
      financiering_per_jaar: bc.financiering?.toonbaar ? bc.financiering.bedrag : null,
      prijsversie: bc.financieel?.prijsversie ?? null,
      voorbehouden: bc.voorbehouden || [],
      /* DE DEKKING VAN §8 NIVEAU 3, in de KORTE vorm. De volledige tabel van
         twintig regels gaat in het ANTWOORD mee en niet in de opslag: het
         dossier hoort licht te blijven. Wat navraagbaar moet zijn, is hoeveel
         onderwerpen een bedrag opleverden en welke niet — want dat is de vraag
         die §22 bij elke vastgelegde businesscase stelt. */
      onderwerpen: bc.onderwerpen
        ? {
          van: bc.onderwerpen.van,
          telling: bc.onderwerpen.telling,
          zonder_waardering: bc.onderwerpen.zonder_waardering,
        }
        : null,
      /* ====================================================================
         DE ACQUISITIEBRON — GEMETEN GAT VAN 5 DECEMBER 2026
         --------------------------------------------------------------------
         §14 eist dat de oorspronkelijke acquisitiebron teruggevonden kan
         worden bij de LEAD, de BUSINESSCASE én de OFFERTE. Nagemeten op de
         vastgelegde samenvatting van een volledige keten:

           lead      `velden.herkomst_url` en `velden.campagne`   WEL
                     (api/rapport/leadmapping.js:76-77)
           offerte   `offerte_overdracht.herkomst_url`            WEL
                     (de offerteroute hieronder; die laag draagt ook
                     `campagne` en `intentie`)
           bc        —                                            NIET

         Twaalf velden in de vastlegging, geen enkele over herkomst. Gevolg:
         de vraag "welke landingspagina levert businesscases op" was uit de
         opslag niet te beantwoorden, terwijl zij één schakel eerder en één
         schakel later wél sluit. De schakel ERTUSSEN was de enige die hem
         liet vallen — en `keten.mjs` meldde schakel 5 als sluitend, want hij
         keek of er een businesscase WAS en niet of de bron er nog in zat.

         DRIE VELDEN EN NIET ÉÉN. Dezelfde drie als de offerte-overdracht, en
         met dezelfde namen: herkomst_url, campagne en intentie. Twee lagen die
         dezelfde drie feiten onder andere namen bewaren, zijn met een
         vertaaltabel te verbinden — en die tabel gaat een keer verkeerd staan.

         UIT `meta.aanvraag` EN NIET UIT HET VERZOEK. Een route die de herkomst
         uit het request-body zou lezen, laat een scherm de acquisitiebron
         kiezen. De bron is wat de bezoeker bij zijn AANVRAAG meebracht, en
         die staat in de meta van de rapportage.

         `null` BLIJFT `null`. Een directe aanvraag zonder landingspagina
         draagt geen herkomst, en dat is een geldige uitkomst — geen lege
         tekenreeks en geen 'onbekend' dat later als paginanaam wordt gelezen. */
      herkomst_url: meta.aanvraag?.herkomst_url || null,
      campagne: meta.aanvraag?.campagne || null,
      intentie: meta.aanvraag?.intentie || null,
    };
    const nieuw = { ...dossier, businesscase: samenvatting };
    bewaarDossier(id, nieuw);

    return res.json({
      ok: true,
      vastgelegd: true,
      businesscase: samenvatting,
      /* DE VOLLEDIGE DEKKINGSTABEL in het antwoord en niet in de opslag: een
         scherm kan er de twintig onderwerpen van §8 niveau 3 op afdrukken met
         per onderwerp wat er nog nodig is. */
      dekking: bc.onderwerpen || null,
      stand: dossierstand(nieuw, { rapport: rapportUit(meta), kwalificatie: kwalificatieUit(meta) }),
    });
  });

  /* ----------------------------------------------------------------- offerte
     §11: de overdracht naar de offerte. Hij BOUWT en geeft terug; hij zet
     niets in een CRM en verstuurt niets. */
  routes.post('/niveaus/:id/offerte', (req, res) => {
    const { id } = req.params;
    if (!opslag.geldigId(id)) return res.status(400).json({ ok: false, waarom: 'geen geldige rapportage-identificatie' });
    const { meta, dossier } = leesDossier(id, { nu: nu() });
    if (!meta) return res.status(404).json({ ok: false, waarom: 'onbekende rapportage' });

    /* ======================================================================
       DE VLAG `niveau_3` STAAT VÓÓR DE VELDCONTROLE, EN DAT IS EEN GEMETEN
       CORRECTIE.
       ----------------------------------------------------------------------
       Zij stond eerst alleen in `bouwBusinesscase()`, en dat is ná de
       controle op `door` hieronder. Gevolg, gemeten door de nieuwe toets E2:
       met het onderdeel UIT antwoordde deze route 422 "een offerte-overdracht
       draagt de naam van wie hem opstelt" — een reden over een ONTBREKEND
       VELD terwijl het hele onderdeel uit stond. Wie dan de naam invult,
       krijgt pas bij de tweede poging te horen dat het niet kan.

       EEN WEIGERING MOET DE BUITENSTE GRENS NOEMEN EN NIET DE BINNENSTE. De
       vlag is de buitenste: zonder haar valt er niets te valideren.
       ==================================================================== */
    if (!staatAan('niveau_3')) {
      return res.status(409).json({ ok: false, waarom: weigering('niveau_3'), vlag: 'niveau_3' });
    }

    const { deal, door } = req.body || {};
    if (!door || String(door).trim().length < 2) {
      return res.status(422).json({ ok: false, waarom: 'een offerte-overdracht draagt de naam van wie hem opstelt' });
    }

    /* ======================================================================
       DE DEALAANDUIDING WORDT HIER TOT ÉÉN WAARDE GEMAAKT
       ----------------------------------------------------------------------
       GEMETEN GAT. Een verzoek draagt de deal vaak als OBJECT — zoals een
       CRM hem teruggeeft: `{id: 'proef-deal-1', naam: 'Toetsdeal'}`. Die vorm
       ging ongewijzigd naar `naarOfferteregels()`, en daar werd hij met
       `String(deal)` de letterlijke tekst `[object Object]`. Twee
       verschillende deals vielen daarmee op één adaptersleutel samen: de
       tweede kreeg generatie 1 van de eerste terug.

       DE ROUTE IS DE LAAG DIE EEN VERZOEKVORM KENT, en dus de laag die hem
       uitleest. Het CONTRACT weigert een object — zie `dealaanduiding()` —
       en dat blijft zo; hier wordt `id` eruit gehaald voordat het contract
       hem ziet. Een object zonder bruikbare `id` is een 422 met de reden, en
       niet een overdracht onder een verzonnen sleutel. */
    let dealopgaaf = deal;
    if (deal !== null && typeof deal === 'object') {
      dealopgaaf = Array.isArray(deal) ? undefined : deal.id ?? deal.deal_id ?? deal.crm_deal_id;
      if (dealopgaaf === undefined || dealopgaaf === null) {
        return res.status(422).json({
          ok: false,
          waarom: 'de deal is als object meegegeven zonder bruikbare aanduiding. Geef `deal` als '
            + 'tekst of getal mee, of zet de aanduiding in `deal.id`: zonder één waarde vallen twee '
            + 'verschillende deals op dezelfde offerte samen.',
        });
      }
    }
    const dealnaam = dealaanduiding(dealopgaaf);
    if (!dealnaam.ok) return res.status(422).json({ ok: false, waarom: dealnaam.waarom });

    /* De overgang bepaalt of dit mag — niet deze route. §11 eist BEIDE
       reviews, met een naam; `mag()` weet dat, en die kennis hoort op één
       plek te staan. Een route die hier zelf op `technische_review` test,
       maakt een tweede regel die bij de eerste wijziging gaat afwijken. */
    const toegestaan = mag(dossier, GESPREK.OFFERTE_IN_VOORBEREIDING, {
      rapport: rapportUit(meta), kwalificatie: kwalificatieUit(meta),
    });
    if (!toegestaan.ok) {
      return res.status(409).json({ ok: false, waarom: toegestaan.waarom });
    }

    const gebouwd = bouwBusinesscase({ meta, dossier, body: req.body || {}, nu });
    if (!gebouwd.ok) return res.status(gebouwd.status).json(gebouwd.antwoord);
    const { bc } = gebouwd;

    /* ======================================================================
       DE GOEDKEURING KOMT UIT HET DOSSIER, NIET UIT HET VERZOEK
       ----------------------------------------------------------------------
       `naarOfferteregels()` eist een technische EN een financiële goedkeuring,
       elk met een naam. Die namen staan al in het dossier: `legReviewVast()`
       heeft ze vastgelegd, met datum, en weigert een review zonder naam.

       ZOU DE ROUTE DE GOEDKEURING UIT HET VERZOEK OVERNEMEN, dan kon iemand
       een offerte-overdracht maken met twee verzonnen namen zonder dat er ooit
       een review in het dossier stond. De namen die op de offerte komen te
       staan, zijn dan niet dezelfde als de namen die hebben goedgekeurd — en
       dat is precies het soort verschil dat pas bij een geschil opvalt.

       Een `goedkeuring` in het verzoek wordt daarom GENEGEERD. Het dossier is
       de bron. */
    const goedkeuringUitDossier = {
      technisch: dossier.technische_review?.akkoord
        ? { door: dossier.technische_review.door, op: dossier.technische_review.op || null }
        : null,
      financieel: dossier.financiele_review?.akkoord
        ? { door: dossier.financiele_review.door, op: dossier.financiele_review.op || null }
        : null,
    };

    /* GEMETEN: `naarOfferteregels()` ANTWOORDT `{ok:false, waarom}` — bij een
       ontbrekende deal, een ontbrekende goedkeuring, een regel zonder prijs of
       een post die niet mag worden geprijsd. Hij gooit niet. Een route die
       alleen een try/catch om deze aanroep zet, levert dus `{ok:false}` door
       als 200 met een overdracht die geen regels draagt, en een scherm dat
       'overdracht gereed' toont bij een lege lijst. De eigen toets van deze
       router vond dat. */
    const overdracht = naarOfferteregels(bc, {
      deal: dealnaam.deal, door: String(door).trim(), goedkeuring: goedkeuringUitDossier,
    });
    if (!overdracht.ok) {
      return res.status(422).json({ ok: false, waarom: overdracht.waarom, ...overdracht });
    }

    /* ======================================================================
       DE OVERDRACHT GAAT LANGS DE ADAPTER, EN DAARMEE KRIJGT ZIJ EEN GENERATIE
       ----------------------------------------------------------------------
       GEMETEN GAT. `maakOfferteadapter()` had buiten zijn eigen toets NUL
       aanroepers. Daardoor waren de drie dingen die de adapter afdwingt over
       HTTP niet te bereiken: de generatienummering, de ontdubbeling op
       regelhash, en de status CONCEPT. De 'reproduceerbare integratietest'
       van §10 was een moduletoets in plaats van een keten.

       EN HET ERGSTE GAT ZAT IN DE OPSLAG. Het dossier droeg ÉÉN sleutel
       `offerte_overdracht`, en een tweede overdracht overschreef de eerste.
       Het gemeten schema doet precies het omgekeerde: het houdt elke generatie
       apart en bevriest haar momentopname (supabase-offerte-generaties.sql).
       Een keten zonder historie kan de vraag "welke offerte lag er bij de
       klant" niet beantwoorden.

       WAT ER NU GEBEURT, in deze orde:
         1. de adapter krijgt de generaties uit het dossier terug — zonder dat
            begint elk verzoek weer op generatie 1, want hij houdt zijn stand
            in het geheugen van dit proces;
         2. hij neemt de overdracht aan en bepaalt het nummer. Dezelfde regels
            leveren GEEN nieuwe generatie op;
         3. de historie gaat als LIJST terug in het dossier.

       `offerte_overdracht` BLIJFT BESTAAN als de laatste overdracht. De
       attributielaag en het beheeroverzicht lezen dat veld; het weghalen zou
       een werkende schakel breken om een nieuwe toe te voegen. */
    const adapter = maakOfferteadapter({ nu: () => new Date(nu()).toISOString() });
    const historie = Array.isArray(dossier.offerte_overdrachten) ? dossier.offerte_overdrachten : [];
    const herstel = adapter.herstel(dealnaam.deal, historie.filter((g) => g.deal === dealnaam.deal));
    const aangenomen = herstel.ok ? adapter.neemAan(overdracht) : { ok: false, waarom: herstel.waarom };
    if (!aangenomen.ok) {
      /* DE ADAPTER WEIGERT OP HET CONTRACT — een onbekend veld, een aantal van
         nul, een controletotaal dat niet klopt. Dat is geen serverfout maar
         een onbruikbare overdracht, en de reden hoort in het antwoord. */
      return res.status(422).json({
        ok: false,
        waarom: `de offerteadapter neemt deze overdracht niet aan: ${aangenomen.waarom}`,
        overdracht,
      });
    }

    /* ======================================================================
       DE OVERDRACHT WORDT VASTGELEGD, en zonder dit sluit de attributieketen
       NIET.
       ----------------------------------------------------------------------
       GEMETEN GAT. Deze route gaf HTTP 200 met offerteregels, en daarna stond
       het dossier nog op BUSINESSCASE_GEREED met twaalf sleutels waarvan geen
       enkele een overdracht droeg. Gevolg: de vraag "hoeveel offertes komen
       uit /netcongestie" was uit de opslag niet te beantwoorden, terwijl elke
       andere schakel — landingspagina → aanvraag → rapportage → lead →
       dossier → businesscase — wél sluit.

       WAT ER WORDT VASTGELEGD, is de SAMENVATTING en niet de hele overdracht.
       De regels zijn uit de businesscase opnieuw te bouwen; wat navraagbaar
       moet blijven is DAT er een overdracht is gebouwd, door wie, voor welke
       deal, met welk controletotaal en onder welke prijsbron. Dat is precies
       wat een attributievraag nodig heeft.

       EN DE TOESTAND WORDT NIET VERZET. Dat blijft een eigen handeling met
       `verzet()`; een route die stil een gesprek verzet, omzeilt de
       voorwaarden van de overgangstabel. */
    const overdrachtsamenvatting = {
      op: new Date(nu()).toISOString(),
      door: String(door).trim(),
      /* DE PRIMITIEVE AANDUIDING en niet het ruwe object uit het verzoek. Hier
         stond `deal || null`, waardoor het dossier het hele dealobject
         bewaarde — inclusief velden die niemand had gevraagd. */
      deal: dealnaam.deal,
      regels: overdracht.regels.length,
      controletotaal_excl: overdracht.controletotaal_excl ?? null,
      prijsbron: gebouwd.prijsbron,
      goedkeuring: overdracht.goedkeuring || null,
      /* DE IDENTITEIT VAN DEZE GENERATIE, uit de adapter. `nieuw: false`
         betekent: dezelfde regels, dus dezelfde generatie. */
      generatie: aangenomen.generatie,
      nieuwe_generatie: aangenomen.nieuw === true,
      offerte_regelhash: overdracht.regelhash,
      offerte_status: aangenomen.offerte?.offerte_status || null,
      offerte_referentie: aangenomen.offerte?.offerte_referentie || null,
      /* De herkomst van de AANVRAAG reist mee naar de overdracht. Zo is de
         keten van landingspagina tot offerte in één leesactie te volgen. */
      herkomst_url: meta.aanvraag?.herkomst_url || null,
      campagne: meta.aanvraag?.campagne || null,
      intentie: meta.aanvraag?.intentie || null,
      verstuurd: false,
      in_crm: false,
    };
    /* DE HISTORIE. Een ongewijzigde overdracht levert geen tweede regel op —
       anders groeit de lijst bij elke klik en betekent een generatie niets
       meer. Wat er per generatie in staat, is haar IDENTITEIT: nummer, hash,
       deal, tijdstip, naam en controletotaal. Niet de regels: die staan met
       opzet niet in de opslag. */
    const bijgewerkt = aangenomen.nieuw === true
      ? [...historie, {
        generatie: aangenomen.generatie,
        deal: dealnaam.deal,
        offerte_regelhash: overdracht.regelhash,
        op: overdrachtsamenvatting.op,
        door: overdrachtsamenvatting.door,
        regels: overdracht.regels.length,
        controletotaal_excl: overdracht.controletotaal_excl ?? null,
        prijsbron: gebouwd.prijsbron,
        offerte_status: aangenomen.offerte?.offerte_status || null,
      }]
      : historie;
    bewaarDossier(id, {
      ...dossier,
      offerte_overdracht: overdrachtsamenvatting,
      offerte_overdrachten: bijgewerkt,
    });

    return res.json({
      ok: true,
      overdracht,
      vastgelegd: overdrachtsamenvatting,
      generatie: aangenomen.generatie,
      nieuwe_generatie: aangenomen.nieuw === true,
      generaties: bijgewerkt.filter((g) => g.deal === dealnaam.deal).length,
      offerte: {
        /* WAT DE ADAPTER ERVAN MAAKT, en wat zij uitdrukkelijk NIET doet. */
        status: aangenomen.offerte?.offerte_status || null,
        referentie: aangenomen.offerte?.offerte_referentie || null,
        nummer: aangenomen.offerte?.offerte_nummer ?? null,
        geldig_tot: aangenomen.offerte?.offerte_geldig_tot ?? null,
        voorwaarden: aangenomen.offerte?.voorwaarden || null,
        verstuurd_op: aangenomen.offerte?.offerte_verstuurd_op ?? null,
        modus: adapter.modus,
      },
      prijsbron: gebouwd.prijsbron,
      markering: gebouwd.markering,
      niet_opgenomen: nietOpgenomen(bc),
      /* Wat er NIET gebeurt. Dit staat in de uitkomst en niet alleen in een
         commentaar, omdat een scherm dat 'overdracht gereed' toont anders
         gelezen wordt als 'de offerte staat in het CRM'. */
      verstuurd: false,
      in_crm: false,
      waarom_niet:
        'Deze route bouwt de overdracht en levert hem terug. Hij schrijft niets naar een CRM en '
        + 'verstuurt niets. Het aanmaken van een echte deal is een handeling met gevolgen buiten '
        + 'dit platform en vraagt een expliciete opdracht.',
    });
  });

  /* ---------------------------------------------------------------- opvolging
     §12. De opvolgarchitectuur staat in `opvolging.js`: negen acties, elk met
     de toestand of overgang die hem aanzet, een sjabloon, een kanaal en een
     voorwaarde waaronder hij NIET afgaat. Die laag had geen aanroeper buiten
     haar eigen toets; deze twee routes zijn haar ontsluiting.

     WAT HET PLAN HIER NIET KAN, en dat is een ONTWERPKEUZE en geen gebrek.
     `opslag.schoonAanvraag()` haalt de contactgegevens er bij het aanmaken al
     uit: de opslag van een rapportage KAN geen e-mailadres dragen. Een
     mailactie zonder adres gaat dus niet af, en het plan zegt dat met de
     reden erbij. Wie een opvolgmail werkelijk wil versturen, levert het
     contact mee in het verzoek — en dat is een bewuste handeling van iemand
     met de beheersleutel, niet iets dat de opslag stil mogelijk maakt. */
  routes.get('/niveaus/:id/opvolging', (req, res) => {
    const { id } = req.params;
    if (!opslag.geldigId(id)) return res.status(400).json({ ok: false, waarom: 'geen geldige rapportage-identificatie' });
    const { meta, dossier } = leesDossier(id, { nu: nu() });
    if (!meta) return res.status(404).json({ ok: false, waarom: 'onbekende rapportage' });

    const p = opvolgplan(dossier, {
      rapport: rapportUit(meta),
      kwalificatie: kwalificatieUit(meta),
      geleverd: meta.geleverd || null,
      nu: nu(),
    });

    /* ======================================================================
       DE MISLUKKINGEN, VOOR EEN MENS — G-b6bdba8e
       ----------------------------------------------------------------------
       `openstaandeFouten()` had buiten zijn eigen toets geen aanroeper,
       terwijl de kop van `opvolging.js` hem opvoert als "de plek waar
       mislukkingen zichtbaar worden". Een mislukte mail of CRM-doorgifte
       stond daardoor in het grootboek op schijf en nergens op een scherm.

       EEN LEGE LIJST IS EEN MEETWAARDE EN GEEN ONTBREKENDE METING, en dat
       wordt gezegd in plaats van weggelaten: op een vers dossier is er nog
       niets afgegaan dat kon mislukken, en een leeg paneel zonder reden
       leest als een storing in de meting.
       ====================================================================== */
    const fouten = openstaandeFouten(dossier);
    return res.json({
      ok: true,
      acties: ACTIES.length,
      plan: p,
      openstaande_fouten: fouten,
      waarom_geen_openstaande_fouten: fouten.length
        ? null
        : 'er is op dit dossier nog geen opvolgactie afgegaan die kon mislukken; dit is een '
          + 'meetwaarde en niet een ontbrekende meting',
      adapters_aangesloten: Object.keys(adapters),
      waarom_mail_kan_ontbreken:
        'De opslag van een rapportage draagt geen contactgegevens: schoonAanvraag() haalt ze er bij '
        + 'het aanmaken uit. Een mailactie zonder adres gaat daarom niet af. Lever het contact mee '
        + 'in een POST om een bericht werkelijk klaar te zetten.',
    });
  });

  routes.post('/niveaus/:id/opvolging', async (req, res) => {
    const { id } = req.params;
    if (!opslag.geldigId(id)) return res.status(400).json({ ok: false, waarom: 'geen geldige rapportage-identificatie' });
    const { meta, dossier } = leesDossier(id, { nu: nu() });
    if (!meta) return res.status(404).json({ ok: false, waarom: 'onbekende rapportage' });

    /* 501 en niet 500: er is niets mis met het verzoek, deze SERVER heeft geen
       adapters gekoppeld. Dezelfde keuze als `herkans` in `beheer.js`. */
    if (!adapters.mail && !adapters.crm) {
      return res.status(501).json({
        ok: false,
        waarom: 'deze server kan geen opvolging uitvoeren: er is geen mail- of CRM-adapter gekoppeld',
      });
    }

    const { actie, door, contact = null } = req.body || {};
    if (!actie || !ACTIES.some((a) => a.sleutel === actie)) {
      return res.status(422).json({
        ok: false,
        waarom: `'${String(actie).slice(0, 40)}' is geen bekende opvolgactie`,
        bekend: ACTIES.map((a) => a.sleutel),
      });
    }
    if (!door || String(door).trim().length < 2) {
      return res.status(422).json({ ok: false, waarom: 'een uitgevoerde opvolgactie draagt de naam van wie hem aanzet' });
    }

    const uit = await voerOpvolgingUit(actie, {
      dossier,
      adapters,
      rapport: rapportUit(meta),
      kwalificatie: kwalificatieUit(meta),
      geleverd: meta.geleverd || null,
      contact,
      door: String(door).trim(),
      nu: nu(),
    });
    /* ======================================================================
       EERST BOEKEN, DAN ANTWOORDEN — OOK BIJ EEN 409.
       ----------------------------------------------------------------------
       GEMETEN GAT (G-99a36e74). Hier stond `if (!uit.ok) return res.status(409)`
       VÓÓR het bewaren. Een actie met twee poten waarvan de MAILPOOT slaagt en
       de CRM-POOT weigert, is dan het slechtste van twee werelden: het bericht
       is de deur uit en het grootboek is weg. De idempotentiegrendel van
       `voerUit()` leest `dossier.opvolging`; is dat bij het volgende verzoek
       weer leeg, dan gaat dezelfde actie opnieuw af.

       GEMETEN OP DE OUDE CODE, twee identieke verzoeken op een dossier met een
       geslaagde mailpoot en een CRM zonder bevestigde lead:
         verzoek 1 → HTTP 409, 1 bericht in de mailadapter, grootboek afwezig
         verzoek 2 → HTTP 409, 2 berichten in de mailadapter
       Dezelfde klant kreeg dezelfde ontvangstbevestiging twee keer.

       `uit.boeking` IS DE SCHEIDSLIJN, en met opzet dezelfde als die van
       `werkAf()` (`u.boeking ? uitgevoerd : geweigerd`). Een actie die op een
       bezwaar, een lekpoort of een geweigerde ontvanger strandt, heeft NIETS
       gedaan en krijgt geen boeking; die mag niet worden vastgelegd, want dan
       is haar aanleiding opgebruikt zonder dat zij heeft gedraaid.

       HET ANTWOORD ZEGT HET OOK. Een 409 zonder meer leest als 'er is niets
       gebeurd'; dat is bij een gedeeltelijk gelukte actie onwaar en het is
       precies wat een beheerder moet weten voordat hij nog eens klikt. */
    const geboekt = Boolean(uit.boeking) && Boolean(uit.dossier);
    if (geboekt) bewaarDossier(id, uit.dossier);

    if (!uit.ok) {
      return res.status(409).json({
        ...uit,
        geboekt,
        ...(geboekt
          ? {
            waarom_geboekt:
              'deze actie is gedeeltelijk uitgevoerd: wat er is uitgegaan, staat in het grootboek '
              + 'van het dossier. De grendel staat daarmee, dus dezelfde actie gaat niet opnieuw af. '
              + 'Zie `boeking` voor welke poot het wel en welke het niet deed.',
          }
          : {
            waarom_niet_geboekt:
              'er is niets uitgegaan, dus er is niets geboekt. Deze actie staat nog open en kan na '
              + 'het wegnemen van het bezwaar opnieuw worden aangezet.',
          }),
      });
    }

    return res.json({
      ok: true,
      actie,
      uitkomst: uit,
      /* Wat er WERKELIJK naar buiten is gegaan. De adapters staan in testmodus
         en leggen alleen vast; dat staat hier zodat een scherm niet 'verzonden'
         toont terwijl er niets is verzonden. */
      mailmodus: adapters.mail?.modus || null,
      crmmodus: adapters.crm?.modus || null,
    });
  });

  /* ------------------------------------------------------------ portefeuille
     §73 noemt Portfolio Intelligence als onderdeel van het platform, en de
     laag bestond met toetsen en nul aanroepers. Hij hoort ACHTER de sleutel:
     `VASTGOEDTYPEN.portefeuille` draagt `in_aanvraagreis: false` en
     `portefeuille_bestand` staat in `VERBODEN_AANVRAAGVELDEN` — een objectlijst
     van een klant is geen veld in een publiek formulier.

     DEZE ROUTE REKENT EN BEWAART NIET. Zij ontleedt de lijst, valideert,
     ontdubbelt en rangschikt, en geeft de uitkomst terug. Er wordt geen
     bestand op schijf gezet: wie een klantlijst bewaart, erft een
     bewaartermijn en een verwerkersovereenkomst, en dat is een besluit van de
     directie en niet van een route. */
  routes.post('/portefeuille', portefeuilleOntleder, portefeuilleOntleedfout, (req, res) => {
    /* TWEE WEGEN NAAR DEZELFDE VERWERKING. Komt het lichaam als `text/csv`
       binnen, dan IS het lichaam de lijst en heeft `express.text()` er een
       string van gemaakt. Komt het als JSON, dan staat de lijst in het veld
       `csv` — en dan geldt het plafond van de JSON-ontleder van de server, niet
       dat van deze route. */
    const alsTekst = typeof req.body === 'string' ? req.body : null;
    const alsJson = (alsTekst === null && req.body && typeof req.body === 'object') ? req.body : {};
    const csv = alsTekst !== null ? alsTekst : alsJson.csv;
    const droog = alsTekst !== null ? false : (alsJson.droog ?? false);
    const weg = alsTekst !== null ? PORTEFEUILLE_INHOUDSSOORT : 'application/json';

    if (droog === true && !csv) {
      /* De droogloop: wat deze route AAN zou nemen, zonder iets aan te nemen.
         Hiermee kan een nameting vaststellen dat de ontsluiting bestaat zonder
         een klantlijst te hoeven verzinnen.

         ZIJ ZEGT PER WEG WELK PLAFOND GELDT. Hier stond alleen `max_bytes: 2
         MiB`, en dat getal was op de JSON-weg onbereikbaar omdat een ontleder
         vóór deze router het lichaam al weigert. Een droogloop die een grens
         adverteert die een andere laag weerlegt, is een meetinstrument dat
         liegt — en de schaalbaarheidsproef heeft dat als 66,7 % FOUT
         gerapporteerd over verzoeken die deze route nooit heeft gezien. */
      return res.json({
        ok: true,
        droog: true,
        aanneemt: `een CSV-tekst: het hele lichaam bij ${PORTEFEUILLE_INHOUDSSOORT}, of het veld \`csv\` bij application/json`,
        max_bytes: MAX_PORTEFEUILLE_BYTES,
        inhoudssoort: PORTEFEUILLE_INHOUDSSOORT,
        wegen: [
          {
            inhoudssoort: PORTEFEUILLE_INHOUDSSOORT,
            lichaam: 'de CSV-tekst zelf',
            max_bytes: MAX_PORTEFEUILLE_BYTES,
            plafond_gezet_door: 'deze route',
            aanbevolen: true,
          },
          {
            inhoudssoort: 'application/json',
            lichaam: 'het veld `csv`',
            max_bytes: null,
            plafond_gezet_door: 'de JSON-ontleder van de server, vóór deze router',
            aanbevolen: false,
            waarschuwing:
              'Het plafond van de JSON-weg wordt NIET door deze route gezet en is hier dus niet '
              + 'bekend. Een lijst van betekenis hoort via ' + PORTEFEUILLE_INHOUDSSOORT
              + ' te komen; dan is het geadverteerde plafond ook het afgedwongen plafond.',
          },
        ],
        bewaart: false,
        waarom_niet_bewaard:
          'Een geüploade objectlijst van een klant wordt hier verwerkt en niet opgeslagen. Opslag '
          + 'brengt een bewaartermijn en een verwerkersgrondslag mee.',
      });
    }

    if (typeof csv !== 'string' || !csv.trim()) {
      return res.status(422).json({
        ok: false,
        waarom: `geef de objectlijst mee als CSV-tekst: het hele lichaam bij ${PORTEFEUILLE_INHOUDSSOORT}, of het veld \`csv\` bij application/json`,
        weg,
      });
    }
    /* DE TWEEDE GORDEL, en hij is niet overbodig: op de JSON-weg komt de tekst
       niet langs `portefeuilleOntleder`, dus daar is dit de enige controle van
       deze route. */
    if (Buffer.byteLength(csv, 'utf8') > MAX_PORTEFEUILLE_BYTES) {
      return res.status(413).json({
        ok: false,
        waarom: `de lijst is groter dan ${MAX_PORTEFEUILLE_BYTES} bytes`,
        max_bytes: MAX_PORTEFEUILLE_BYTES,
        weg,
      });
    }

    let uit;
    try {
      uit = verwerkPortefeuille(csv);
    } catch (e) {
      return res.status(422).json({ ok: false, waarom: `de lijst kon niet worden gelezen: ${e.message}` });
    }

    return res.json({
      ok: true, portefeuille: uit, bewaard: false, weg, bytes: Buffer.byteLength(csv, 'utf8'),
    });
  });

  return routes;
}
