/* ============================================================================
   RAPPORTOPSLAG — het enige bestand dat weet waar een rapportage staat
   ----------------------------------------------------------------------------
   Eén laag tussen de API en de schijf. Dat lijkt overbodig in een lokale
   opstelling, maar het is precies wat later de overstap naar objectopslag
   mogelijk maakt zonder dat de routes veranderen (§49).

   DRIE DINGEN DIE HIER MET OPZET ZO ZIJN:

   1. Het rapport-id is 128 bits uit `randomBytes` en NOOIT de dataversie.
      Een dataversie is een hash van de INHOUD: twee aanvragen voor hetzelfde
      pand leveren dezelfde dataversie, en dan zou de een het rapport van de
      ander kunnen opvragen.

   2. Het pad op schijf is afgeleid van het id, maar de PDF is nooit via een
      voorspelbaar pad te benaderen: de route eist een handtekening (zie
      `uitgifte.js`). Het pad is een implementatiedetail, geen toegangssleutel.

   3. Elke rapportage draagt een `vervalt`-tijdstip. Dat is geen opruimgemak
      maar het begin van het bewaarbeleid: een rapportage bevat het adres van
      een pand, en bij een woonadres is dat een persoonsgegeven.
   ========================================================================== */
import { randomBytes } from 'node:crypto';
import {
  mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, readdirSync, statSync,
} from 'node:fs';
import { join, dirname } from 'node:path';
import { grensUitOmgeving } from './omgeving.js';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));

/* ============================================================================
   WAAR DE RAPPORTAGES STAAN
   ----------------------------------------------------------------------------
   Hier stond een regel die beweerde dat deze map buiten de repository lag en
   daarom niet in git kon komen. Dat was ONWAAR — de letterlijke tekst staat
   bewust niet meer in dit bestand, zodat een toets die op die bewering zoekt
   niet op een citaat valt. `join(HIER, '..', '..')` is vanuit `api/rapport/`
   precies de repowortel, dus de standaard was `<repo>/.rapporten` — en een
   onafhankelijke privacyreview mat op 3 december 2026 dat
   `git check-ignore .rapporten` met exitcode 1 antwoordde: niet genegeerd.

   WAT DAT BETEKENT. Een server die zonder `RAPPORT_OPSLAG` draait, schrijft
   daar PDF's, HTML en JSON weg met het adres van een pand erin. Bij een
   woonadres is dat een persoonsgegeven. Eén `git add -A` zet het dan in de
   geschiedenis, en daar geldt geen bewaartermijn: een verwijderde map is in
   git nog steeds te lezen. Dat is in commit 23def60 al één keer gebeurd, via
   een ander pad — 243 bestanden, waaronder 48 reisrapporten en een
   beheersleutel.

   HET PAD BLIJFT STAAN, de belofte wordt waargemaakt met `.gitignore`. Het
   verplaatsen van de standaard zou elke lokale draai en elk harnas raken dat
   `<repo>/.rapporten` aanneemt, en dat is een zwaardere ingreep dan de
   bevinding vraagt. Wat moest kloppen, is dat het niet in git kan belanden.

   DRIE LAGEN, en de derde is de enige die iets meet:
     1 · `RAPPORT_OPSLAG` zetten — wat elk harnas doet
     2 · `.gitignore` draagt `.rapporten/`
     3 · `scripts/test/opslagpad.test.mjs` toetst laag 2 met `git check-ignore`

   Laag 2 zonder laag 3 is een belofte in een bestand dat niemand naleest; dat
   is precies hoe de onware regel hier twee rondes heeft overleefd.
   ========================================================================== */
export const WORTEL = process.env.RAPPORT_OPSLAG
  || join(HIER, '..', '..', '.rapporten');

/* Hoe lang een rapportage opvraagbaar blijft. Zeven dagen, net als de link.

   `Number(process.env.X || standaard)` stond hier en vangt alleen een lege of
   ontbrekende waarde. Gemeten: `RAPPORT_BEWAARTERMIJN_MS=abc` gaf `NaN`, en
   een `NaN` in `new Date(nu + NaN)` gooit een RangeError — elke POST gaf 500.
   Zie de toelichting in `omgeving.js`. Het plafond is een jaar: een
   bewaartermijn die er effectief niet is, maakt het bewaarbeleid leeg. */
export const BEWAARTERMIJN_MS = grensUitOmgeving(
  'RAPPORT_BEWAARTERMIJN_MS', 7 * 24 * 3600 * 1000, { max: 365 * 24 * 3600 * 1000 },
);

/* ============================================================================
   DE NAAM VAN HET WACHTRIJBESTAND STAAT HIER, EN NIET IN DE WACHTRIJ
   ----------------------------------------------------------------------------
   `api/rapport/wachtrijstaat.js` schrijft de wachtrijtoestand in DEZE map, want
   zij hoort bij dezelfde draai als de rapportages zelf. De naam staat hier
   omdat dit bestand de map bezit: `ruimVerlopenOp()` hieronder telt de namen in
   de map, en zonder deze constante zou dat ene bestand als rapportage worden
   meegeteld. Een telling die 1 te hoog staat, is een telling die niemand meer
   vertrouwt.

   Hij staat hier ook om een cirkel te vermijden: `wachtrijstaat.js` leest
   `WORTEL`, `STATUS` en `markeerMislukt()` uit dit bestand, dus mag dit bestand
   niets uit dat bestand lezen.
   ========================================================================== */
export const WACHTRIJSTAAT = 'wachtrij.json';

export const STATUS = {
  IN_BEHANDELING: 'IN_BEHANDELING',
  GEREED: 'GEREED',
  ONVOLDOENDE_DATA: 'ONVOLDOENDE_DATA',
  MISLUKT: 'MISLUKT',
};

/** 128 bits toeval, url-veilig. Niet de dataversie — zie de kop. */
export function nieuwId() {
  return randomBytes(16).toString('base64url');
}

/* Een id uit een verzoek mag nooit rechtstreeks een pad worden. */
const VEILIG_ID = /^[A-Za-z0-9_-]{16,64}$/;
export function geldigId(id) {
  return typeof id === 'string' && VEILIG_ID.test(id);
}

function mapVoor(id) {
  if (!geldigId(id)) throw new Error('ongeldig rapport-id');
  return join(WORTEL, id);
}

/* ============================================================================
   EEN LEESVRAAG OVER EEN ONMOGELIJK ID IS "BESTAAT NIET", GEEN UITZONDERING
   ----------------------------------------------------------------------------
   GEMETEN GAT, 5 december 2026, op de echte `api/server.js`:

     GET /r/<id-van-4-tekens>?t=…&s=<geldige handtekening>
       → HTTP 500, text/html
         Error: ongeldig rapport-id
           at mapVoor (file:///Users/<naam>/projects/…/api/rapport/opslag.js:98)
           at Module.lees (…/api/rapport/opslag.js:142)
           at …/api/rapport/index.js:441

   Hetzelfde op `/r/<id>/inzage`. `mapVoor()` gooit — met recht, want een
   SCHRIJFactie op een id dat de vorm niet heeft, is een padaanval en moet
   hard afbreken. Maar de drie LEESroutes vroegen hem zonder vooraf `geldigId()`
   te stellen, en dan is de uitzondering het antwoord geworden.

   DRIE AANROEPERS, WAARVAN ÉÉN HET AL GOED DEED. `vervolgcontext()` in
   api/rapport/index.js schrijft `opslag.geldigId(id) ? opslag.lees(id) : null`;
   `GET /r/:id` en `GET /r/:id/inzage` doen dat niet. Eén van de drie had de
   controle — de bekendste vorm waarin een gat in deze boom bestaat.

   DE CONTROLE HOORT DUS IN DE LEZER EN NIET BIJ DE AANROEPER. Drie aanroepers
   die elk zelf moeten onthouden dat zij eerst de vorm toetsen, is drie kansen
   om het te vergeten; en de vierde aanroeper die er morgen bijkomt, weet het
   niet. De schrijvers blijven gooien — daar is een onmogelijk id een
   programmeerfout en geen verzoek.

   HET ANTWOORD IS DAARDOOR GELIJK AAN DAT VAN EEN ONBEKEND ID, en dat is geen
   bijkomstigheid. Een eigen fout voor "deze vorm kan niet" zou verraden welke
   vorm wél kan.
========================================================================== */
function leespad(id, bestand) {
  if (!geldigId(id)) return null;
  return join(WORTEL, id, bestand);
}

/** Maakt een nieuwe rapportage aan met status IN_BEHANDELING. */
export function maakAan(id, aanvraag, { nu = Date.now() } = {}) {
  const map = mapVoor(id);
  mkdirSync(map, { recursive: true });
  const meta = {
    rapport_id: id,
    status: STATUS.IN_BEHANDELING,
    aangemaakt: new Date(nu).toISOString(),
    vervalt: new Date(nu + BEWAARTERMIJN_MS).toISOString(),
    aanvraag: schoonAanvraag(aanvraag),
    modules: [],
    dataversie: null,
    generatiedatum: null,
  };
  writeFileSync(join(map, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`);
  return meta;
}

/**
 * De aanvraag zoals hij bewaard wordt. Hier wordt de eerste privacygrens
 * getrokken: contactgegevens gaan naar het CRM, niet naar de rapportopslag.
 * Wat hier staat is wat nodig is om het rapport te kunnen herbouwen.
 */
export function schoonAanvraag(a = {}) {
  const toegestaan = [
    'vastgoedtype', 'rol', 'straat', 'huisnummer', 'toevoeging', 'postcode',
    'plaats', 'gemeente', 'vbo_id', 'pand_id', 'synthetisch', 'doelstelling',
    /* De kwalificatie en de herkomst zijn GEEN contactgegevens: het zijn
       uitspraken over het pand en over waar de bezoeker vandaan kwam. Zij
       mogen bewaard blijven, want zonder hen is een herkansing een andere
       rapportage dan het origineel. `herkomst_url` is een pad op de eigen
       site en bevat per definitie geen persoonsgegeven. */
    'kwalificatie', 'intentie', 'herkomst_url', 'campagne',
    /* HET BEDRIJVENTERREIN hoort hier om dezelfde reden als `gemeente`: het is
       een GEBIEDSAANDUIDING en geen contactgegeven. Zonder deze regel staat
       het terrein wel in de lead en niet in de bewaarde aanvraag, en dan is
       een herbouw van het rapport een andere aanvraag dan het origineel. */
    'bedrijventerrein',
    /* ══════════ DE OBJECTLIJST, EN ZONDER HAAR LIEGT DE DOCSTRING ═══════════
       G-13b4726d: *"Een aangeleverde objectlijst wordt niet bewaard, dus er is
       geen portefeuillehistorie en geen versiebeheer per levering."*

       Dit veld stond hier niet, en daarmee sprak deze functie haar eigen regel
       tegen. De kop zegt: *"Wat hier staat is wat nodig is om het rapport te
       kunnen herbouwen."* Een portefeuillerapportage is zonder objectlijst niet
       te herbouwen — zij komt dan uit op ONVOLDOENDE_DATA met de vraag om een
       lijst. Een herkansing leverde dus niet "een andere rapportage dan het
       origineel", zoals de toelichting bij `kwalificatie` waarschuwt, maar
       GEEN rapportage.

       GEMETEN OP 6 DECEMBER 2026: `portefeuille_csv` komt in api/rapport/
       opslag.js niet voor, en de aanvraag met lijst levert wel een document —
       dus ging de lijst na de eerste bouw verloren.

       DE PRIVACYGRENS VAN DEZE FUNCTIE BLIJFT PRECIES WAAR ZIJ LAG:
       contactgegevens naar het CRM, pand- en gebiedsgegevens naar de
       rapportopslag. Een objectlijst draagt panden en geen personen — dezelfde
       klasse als `straat`, `huisnummer` en `postcode`, die hierboven al worden
       bewaard. De naam van het aangeleverde bestand gaat mee omdat een
       versiegeschiedenis zonder herkomst van de levering niet na te lopen is. */
    'portefeuille_csv', 'portefeuille_naam',
  ];
  const uit = {};
  for (const k of toegestaan) if (a[k] !== undefined && a[k] !== null && a[k] !== '') uit[k] = a[k];
  return uit;
}

export function lees(id) {
  const pad = leespad(id, 'meta.json');
  if (!pad || !existsSync(pad)) return null;
  try { return JSON.parse(readFileSync(pad, 'utf8')); } catch { return null; }
}

export function werkBij(id, velden) {
  const huidig = lees(id);
  if (!huidig) return null;
  const nieuw = { ...huidig, ...velden, bijgewerkt: new Date().toISOString() };
  writeFileSync(join(mapVoor(id), 'meta.json'), `${JSON.stringify(nieuw, null, 2)}\n`);
  return nieuw;
}

/** Legt de voltooide artefacten vast en zet de status op GEREED. */
export function bewaarResultaat(id, { rapport, html, pdf, momentopname, duurMs = null }) {
  const map = mapVoor(id);
  mkdirSync(map, { recursive: true });
  if (html) writeFileSync(join(map, 'rapport.html'), html);
  if (pdf) writeFileSync(join(map, 'rapport.pdf'), pdf);
  if (momentopname) writeFileSync(join(map, 'momentopname.json'), `${JSON.stringify(momentopname, null, 2)}\n`);
  if (rapport) writeFileSync(join(map, 'rapport.json'), `${JSON.stringify(rapport, null, 2)}\n`);
  return werkBij(id, {
    status: rapport?.status === 'ONVOLDOENDE_DATA' ? STATUS.ONVOLDOENDE_DATA : STATUS.GEREED,
    dataversie: rapport?.dataversie || null,
    generatiedatum: rapport?.generatiedatum || null,
    titel: rapport?.titel || null,
    /* DE REDEN VAN EEN WEIGERING HOORT BEWAARD TE BLIJVEN. Zonder deze regel
       stond er in het beheerscherm een rij ONVOLDOENDE_DATA zonder uitleg, en
       dan moet een beheerder de serveruitvoer in om te zien of het aan het
       adres lag of aan een bron die eruit lag. */
    waarom: rapport?.status === 'ONVOLDOENDE_DATA' ? (rapport.waarom || null) : null,
    modules: (rapport?.modules || []).map((m) => ({ naam: m.naam, sleutel: m.sleutel, status: m.status, waarom: m.waarom })),
    /* ====================================================================
       DE CONGESTIESTAND, TOT TWEE BOOLEANS TERUGGEBRACHT
       --------------------------------------------------------------------
       WAAROM DIT HIER STAAT. Het beheerscherm kan zonder dit veld niets over
       netcongestie zeggen: de regel hierboven houdt per module alleen naam,
       sleutel, status en reden over, en het machineleesbare `congestie`-veld
       van de netbeheerdermodule valt daarmee weg. Het volledige rapport staat
       er wel (`rapport.json`), maar dat voor elke rij openen is geen
       overzicht.

       WAT ER NIET IN GAAT, en dat is de hele reden dat dit veld zo klein is:
       geen kleur, geen MW, geen wachtrij, geen gebiedsnaam. Alleen de VORM en
       de twee booleans per richting. Zodra er een getal of een gebiedsnaam
       aan één rapport_id hangt, wordt een gebiedsstatus een uitspraak over een
       aansluiting — §11 — en dit veld wordt geaggregeerd over tientallen
       rapportages weergegeven.

       §13 BLIJFT GELDEN: afname en teruglevering staan apart. Eén samengevat
       'congestie: ja' zou in het dashboard de twee commercieel verschillende
       gesprekken op één hoop gooien.

       `null` IS NIET GEMETEN en niet 'geen beperking'. */
    congestie: (() => {
      const nb = (rapport?.modules || []).find((m) => m.sleutel === 'netbeheerder');
      const c = nb?.congestie;
      if (!c) return null;
      return {
        vorm: c.vorm || null,
        beperkt_afname: c.beperkt_afname ?? null,
        beperkt_teruglevering: c.beperkt_teruglevering ?? null,
      };
    })(),
    heeftPdf: Boolean(pdf),
    /* TWEE GETALLEN VOOR HET BEHEERSCHERM. Zonder deze twee kan een beheerder
       niet zien of de keten trager wordt of dat documenten uit hun maat
       lopen, en dan merkt hij het pas als een klant belt. */
    pdf_bytes: pdf ? pdf.length : null,
    duur_ms: typeof duurMs === 'number' ? Math.round(duurMs) : null,
  });
}

export function markeerMislukt(id, waarom) {
  return werkBij(id, { status: STATUS.MISLUKT, waarom: String(waarom || 'onbekende fout') });
}

/** De bytes van de PDF, of null. */
export function leesPdf(id) {
  const pad = leespad(id, 'rapport.pdf');
  if (!pad || !existsSync(pad)) return null;
  return readFileSync(pad);
}

export function leesHtml(id) {
  const pad = leespad(id, 'rapport.html');
  if (!pad || !existsSync(pad)) return null;
  return readFileSync(pad, 'utf8');
}

/**
 * Het VOLLEDIGE rapport, zoals `bewaarResultaat()` het heeft weggeschreven.
 *
 * WAAROM DIT BESTAAT, en het is een gemeten gat. `lees()` geeft de meta, en
 * die houdt per module alleen naam, sleutel, status en reden over. Dat is
 * precies genoeg voor het beheerscherm en te weinig voor de niveaulaag: de
 * businesscase van niveau 3 heeft het DAKOPPERVLAK uit de dakmodule nodig, en
 * dat getal staat niet in de meta. Zonder deze lezer kwam `dimensioneerPv()`
 * op een opgeslagen rapportage altijd uit op 'geen bovengrens voor
 * zonnestroom', ook als het dak gewoon was gemeten.
 *
 * NIET VOOR HET BEHEERSCHERM. Deze lezer geeft het hele rapport terug; het
 * beheerscherm hoort met de meta te werken, juist omdat die minder draagt.
 */
export function leesRapport(id) {
  const pad = leespad(id, 'rapport.json');
  if (!pad || !existsSync(pad)) return null;
  try { return JSON.parse(readFileSync(pad, 'utf8')); } catch { return null; }
}

/* ============================================================================
   DE DOCUMENTEN VAN DE AANVRAGER — §46 "Veilige documentuploads", opslaghelft
   ----------------------------------------------------------------------------
   DE MAP ZIT ÍN DE RAPPORTAGEMAP, en dat is de hele reden dat deze functies
   hier staan en niet in een eigen opslaglaag. Drie dingen volgen eruit, en
   geen van de drie hoeft apart te worden gebouwd:

     · `verwijder(id)` doet een `rmSync` op de HELE map, dus een
       verwijderingsverzoek neemt de documenten mee — §46
       "Gegevensverwijdering";
     · `ruimVerlopenOp()` verwijdert diezelfde map op de vervaldatum, dus de
       documenten vallen onder dezelfde bewaartermijn als de rapportage — §46
       "Bewaartermijnen";
     · een tweede opslagwortel voor uploads zou een tweede bewaarbeleid zijn,
       en dat is precies de vorm waarin in deze boom een voorziening
       achterloopt op haar tweelingbroer.

   Dat die twee werkelijk meenemen, wordt GEMETEN en niet aangenomen — zie
   `api/test/sec46-uploads.test.mjs`.

   DE NAAM OP SCHIJF KOMT VAN DE SERVER. `upload-<nummer>.<extensie>`, met het
   nummer uit de teller in de meta. De naam van de aanvrager is een
   metagegeven in `dossier.uploads` en raakt nooit een pad. Een gesaneerde
   clientnaam zou ook kunnen, maar "niet gebruiken" is sterker dan "repareren".

   `geldigId()` STAAT VOOR ELKE FUNCTIE HIERONDER, en het nummer moet een
   geheel getal boven nul zijn. Zonder die twee is `join(WORTEL, id, 'uploads',
   naam)` een pad uit een verzoek.
========================================================================== */

/** De map met de documenten van één rapportage, of `null` bij een onmogelijk id. */
function uploadmap(id) {
  if (!geldigId(id)) return null;
  return join(WORTEL, id, 'uploads');
}

/** Is dit een bruikbaar uploadnummer? Geen `0`, geen `1.5`, geen `'1'`. */
function geldigNummer(n) {
  return Number.isInteger(n) && n > 0 && n <= 10_000;
}

/**
 * Bewaart één gekeurd document.
 *
 * NEEMT DE UITKOMST VAN `keurUpload()` AAN EN KEURT NIET ZELF. Twee
 * keuringen naast elkaar lopen uiteen; de keuring staat in
 * `api/rapport/uploads.js` en deze functie weigert alleen wat zij niet kan
 * wegschrijven.
 *
 * @returns {{ok: true, nummer, bestand, bytes}|{ok: false, waarom: string}}
 */
export function bewaarUpload(id, { inhoud, extensie, soort, naam = null, regels = null } = {}) {
  const map = uploadmap(id);
  if (!map) return { ok: false, waarom: 'ongeldig rapport-id' };
  const meta = lees(id);
  if (!meta) return { ok: false, waarom: 'deze rapportage bestaat niet' };
  if (!Buffer.isBuffer(inhoud) || inhoud.length === 0) {
    return { ok: false, waarom: 'er is geen inhoud om te bewaren' };
  }
  if (typeof extensie !== 'string' || !/^[a-z0-9]{1,8}$/.test(extensie)) {
    return { ok: false, waarom: 'de extensie komt niet uit de keuring' };
  }

  /* DE TELLER STAAT IN DE META EN WORDT NIET UIT DE MAP GETELD. Een map
     tellen geeft na een verwijdering van upload 2 opnieuw nummer 2 voor het
     volgende document, en dan verwijst een eerder vastgelegd metagegeven naar
     andere bytes. */
  const nummer = Number(meta.upload_teller || 0) + 1;
  if (!geldigNummer(nummer)) return { ok: false, waarom: 'de uploadteller is onbruikbaar' };
  const bestand = `upload-${nummer}.${extensie}`;

  mkdirSync(map, { recursive: true });
  /* RECHTEN 0600: alleen het serverproces. Een document van een aanvrager
     hoort niet leesbaar te zijn voor elke andere gebruiker van de machine. */
  writeFileSync(join(map, bestand), inhoud, { mode: 0o600 });
  werkBij(id, { upload_teller: nummer });

  return {
    ok: true,
    nummer,
    bestand,
    bytes: inhoud.length,
    soort: soort ?? null,
    naam,
    /* DRIETALLIG: `null` is NIET GEMETEN (de soort kent geen regels), `0` is
       geteld en nul. */
    regels: regels === null || regels === undefined ? null : Number(regels),
    ontvangen: new Date().toISOString(),
  };
}

/**
 * De bytes van één bewaard document, of `null`.
 *
 * HET BESTAND WORDT UIT HET NUMMER OPGEBOUWD EN NIET UIT EEN NAAM. De
 * aanroeper geeft het nummer en de extensie zoals die in het dossier staan;
 * een naam uit een verzoek komt hier nooit langs.
 */
export function leesUpload(id, nummer, extensie) {
  const map = uploadmap(id);
  if (!map || !geldigNummer(Number(nummer))) return null;
  if (typeof extensie !== 'string' || !/^[a-z0-9]{1,8}$/.test(extensie)) return null;
  const pad = join(map, `upload-${Number(nummer)}.${extensie}`);
  if (!existsSync(pad)) return null;
  return readFileSync(pad);
}

/**
 * Wat er werkelijk op schijf staat, als bestandsnamen.
 *
 * DIT IS DE SCHIJF EN NIET HET DOSSIER, en het verschil is de bedoeling: een
 * dossierregel zonder bestand is een belofte, een bestand zonder dossierregel
 * is een wees. Beide zijn bevindingen en beide zijn alleen te zien door de
 * twee naast elkaar te leggen.
 */
export function uploadsOpSchijf(id) {
  const map = uploadmap(id);
  if (!map || !existsSync(map)) return [];
  return readdirSync(map)
    .filter((n) => /^upload-\d+\.[a-z0-9]{1,8}$/.test(n))
    .sort();
}

export function isVerlopen(meta, { nu = Date.now() } = {}) {
  if (!meta?.vervalt) return false;
  return new Date(meta.vervalt).getTime() < nu;
}

/**
 * Verwijdert één rapportage. Alleen een eigen map onder de opslagwortel, met
 * een id dat de vorm heeft doorstaan — nooit een pad uit een verzoek.
 */
export function verwijder(id) {
  const map = mapVoor(id);
  if (!existsSync(map)) return false;
  rmSync(map, { recursive: true, force: true });
  return true;
}

/* ============================================================================
   HOEVEEL MAPPEN ÉÉN OPRUIMRONDE MAG BEKIJKEN
   ----------------------------------------------------------------------------
   WAAROM HIER EEN GRENS OP STAAT. `ruimVerlopenOp()` is volledig SYNCHROON:
   één `readdirSync` plus per map een `statSync` en een `readFileSync` met
   `JSON.parse`. Hij wordt elke zestig seconden aangeroepen in het proces dat
   óók de publieke routes bedient (`api/rapport/index.js`), en een synchrone
   ronde blokkeert de gebeurtenislus van dat proces volledig.

   GEMETEN, 3 december 2026, met een lus die elke 10 ms hoort te tikken, vier
   aanroepen op 5.000 mappen (machine bezet met negen andere sessies):

     aanroep 1  1.306 ms, grootste gat in de 10ms-lus 1.296 ms
     aanroep 2    242 ms, gat 232 ms
     aanroep 3    200 ms, gat 190 ms
     aanroep 4    201 ms, gat 191 ms
     koud, in een vers proces: 3.742 ms met een gat van 3.732 ms (één meting)

   Elk verzoek dat in dat gat aankomt, wacht. Dat is niet op te lossen met een
   snellere lus: er is geen index en geen database (zie onderdeel 9 van de
   schaalbaarheidsproef), dus de gang over de schijf blijft O(n). Wat WEL kan,
   is de ronde BEGRENZEN en eerlijk melden dat zij niet klaar was.

   DE RONDE GAAT VERDER WAAR DE VORIGE STOPTE. Zonder die voortgangsmarkering
   zou een grens van 250 betekenen dat de 251e map nooit wordt bekeken — dan is
   het bewaarbeleid stilgezet in plaats van begrensd. De markering is de NAAM
   waar de vorige ronde stopte, in alfabetische orde, en bij het einde van de
   lijst begint de volgende ronde weer vooraan.
   ========================================================================== */
export const RUIM_MAX_PER_RONDE = grensUitOmgeving(
  'RAPPORT_RUIM_MAX_PER_RONDE', 250, { max: 100000 },
);

/* De naam waar de vorige ronde is gestopt. `null` betekent: vooraan beginnen. */
let ruimVoortgang = null;

/** Alleen voor toetsen: de voortgangsmarkering terugzetten. */
export function _zetRuimVoortgang(naam = null) {
  ruimVoortgang = naam;
}

/**
 * Ruimt verlopen rapportages op. Dit is het uitvoerende deel van het
 * bewaarbeleid; de termijn zelf is een directiebesluit en staat in één
 * omgevingsvariabele.
 *
 * @returns {{bekeken: number, verwijderd: number, totaal: number,
 *            resterend: number, klaar: boolean, max_per_ronde: number,
 *            voortgang: string|null}}
 *   `klaar` is `false` zodra deze ronde de grens heeft geraakt en er dus nog
 *   mappen over zijn. Een aanroeper die alles wil opruimen, roept door tot
 *   `klaar` waar is.
 */
export function ruimVerlopenOp({ nu = Date.now(), maxPerRonde = RUIM_MAX_PER_RONDE } = {}) {
  /* EEN ONBRUIKBARE GRENS IS GEEN GRENS, en `0` is iets anders dan
     `undefined`. `Math.max(1, ...)` maakt van een nul of een NaN geen stille
     ronde van nul mappen: dan zou het bewaarbeleid uitstaan zonder dat iemand
     het ziet. */
  const grens = Number.isFinite(maxPerRonde) && maxPerRonde > 0
    ? Math.floor(maxPerRonde) : RUIM_MAX_PER_RONDE;
  if (!existsSync(WORTEL)) {
    return {
      bekeken: 0, verwijderd: 0, totaal: 0, resterend: 0, klaar: true,
      max_per_ronde: grens, voortgang: null,
    };
  }
  /* GESORTEERD, want anders heeft 'verdergaan waar de vorige ronde stopte'
     geen betekenis: `readdirSync` belooft geen orde.

     HET WACHTRIJBESTAND IS GEEN RAPPORTAGE. Het staat in dezelfde map en zou
     anders in `totaal` en `resterend` meelopen — die twee getallen zeggen
     letterlijk "hoeveel mappen er in totaal staan". */
  const namen = readdirSync(WORTEL).filter((n) => n !== WACHTRIJSTAAT).sort();
  let begin = 0;
  if (ruimVoortgang !== null) {
    const i = namen.findIndex((n) => n > ruimVoortgang);
    begin = i === -1 ? 0 : i;
  }

  let bekeken = 0;
  let verwijderd = 0;
  let laatste = null;
  let index = begin;
  while (bekeken < grens && index < namen.length) {
    const naam = namen[index];
    index += 1;
    const map = join(WORTEL, naam);
    let isMap = false;
    try { isMap = statSync(map).isDirectory(); } catch { isMap = false; }
    if (!isMap) continue;
    bekeken += 1;
    laatste = naam;
    const meta = geldigId(naam) ? lees(naam) : null;
    /* Een map zonder leesbare meta is geen rapportage van deze engine. Die
       laten wij staan: iets stilzwijgend verwijderen wat wij niet herkennen,
       is gevaarlijker dan hem laten liggen. */
    if (!meta) continue;
    if (isVerlopen(meta, { nu })) { verwijder(naam); verwijderd += 1; }
  }

  const klaar = index >= namen.length;
  ruimVoortgang = klaar ? null : laatste;
  return {
    bekeken,
    verwijderd,
    /* HET TOTAAL EN HET BEKEKEN AANTAL ZIJN TWEE GROOTHEDEN, en zij staan hier
       naast elkaar zodat `verwijderd: 0` niet leest als 'er is niets verlopen'
       terwijl de ronde de helft niet heeft gezien. */
    totaal: namen.length,
    resterend: Math.max(0, namen.length - index),
    klaar,
    max_per_ronde: grens,
    voortgang: ruimVoortgang,
  };
}

/** Alles van één aanvrager verwijderen — een verwijderingsverzoek (AVG art. 17). */
export function verwijderVoorSleutel(zoeksleutel) {
  if (!existsSync(WORTEL)) return { verwijderd: 0 };
  let verwijderd = 0;
  for (const naam of readdirSync(WORTEL)) {
    if (!geldigId(naam)) continue;
    const meta = lees(naam);
    if (meta?.sleutel && meta.sleutel === zoeksleutel) { verwijder(naam); verwijderd += 1; }
  }
  return { verwijderd };
}

/** Het publieke statusobject — wat de API aan een aanvrager mag teruggeven. */
/**
 * Alle rapportages, nieuwste eerst — voor het beheerscherm.
 *
 * GEEN CONTACTGEGEVENS. Die staan er ook niet: `schoonAanvraag()` haalt ze er
 * bij het aanmaken al uit, en de postbus zit in de mailadapter. Een
 * beheerscherm dat per ongeluk een e-mailadres toont, is een beheerscherm dat
 * je niet kunt delen; dit scherm kan dat wel, omdat het die gegevens
 * eenvoudigweg niet heeft.
 *
 * Een map met een onleesbare of ontbrekende meta.json wordt OVERGESLAGEN en
 * niet als lege regel opgevoerd: een lijst met gaten erin leest als verlies.
 * Het aantal overgeslagen mappen komt wel mee, zodat het niet stil blijft.
 *
 * DE AFKAPPING WORDT GEMELD, en dat was de bevinding. Deze functie gaf
 * `totaal: rijen.length` over ALLE rijen naast `rapportages: rijen.slice(0,
 * limiet)` over de eerste tweehonderd, zonder één veld dat zei dat er was
 * afgekapt. Gemeten op 3 december 2026 met 5.000 rapportages op schijf gaf
 * `/api/intern/beheer/overzicht` dit:
 *
 *     totaal 5000
 *     per_status  {ONVOLDOENDE_DATA:50, IN_BEHANDELING:50, MISLUKT:50, GEREED:50}  som 200
 *     congestie.over 200 · afname.beperkt 100
 *     velden die een afkapping melden: GEEN
 *
 * Een totaal van vijfduizend naast een verdeling die optelt tot tweehonderd.
 * `overgeslagen` dekte dat niet: dat veld gaat over ONLEESBARE meta's en niet
 * over de limiet, en bleef dus nul.
 *
 * WAT ER NU BIJ KOMT: `afgekapt`, `limiet`, `geteld_over` en een statusverdeling
 * over het GEHELE bestand. Die verdeling heet met opzet
 * `per_status_over_alles` en niet `per_status`: `api/rapport/beheer.js` zet een
 * eigen `per_status` NA de spread van deze uitkomst, en in een objectliteral
 * wint de laatste sleutel — een gelijknamig veld zou daar stil worden
 * overschreven en dan zou deze reparatie onzichtbaar zijn.
 *
 * DE KOSTEN WORDEN GEMETEN EN NIET WEGGENOMEN. Deze functie leest per map een
 * meta.json; dat is O(n) en blijft O(n) zolang er geen index is. Gemeten,
 * zeven metingen per stap, machine bezet: mediaan 1 ms bij 0 rapportages,
 * 11 ms bij 200, 37 ms bij 1.000 en 163 ms bij 5.000. `duur_ms` en `gelezen`
 * staan daarom in de uitkomst, zodat die prijs in een dossier zichtbaar is in
 * plaats van verrassend.
 */
export function lijst({ limiet = 200, nu = Date.now() } = {}) {
  const begonnen = Date.now();
  let mappen;
  try {
    mappen = readdirSync(WORTEL, { withFileTypes: true })
      .filter((d) => d.isDirectory() && geldigId(d.name))
      .map((d) => d.name);
  } catch {
    return {
      rapportages: [], overgeslagen: 0, totaal: 0, geteld_over: 0,
      limiet, afgekapt: false, per_status_over_alles: {}, gelezen: 0, duur_ms: 0,
      telling_gaat_over: 'er is geen opslagmap; er valt niets te tellen',
    };
  }

  const rijen = [];
  let overgeslagen = 0;
  for (const id of mappen) {
    const meta = lees(id);
    if (!meta || !meta.rapport_id) { overgeslagen += 1; continue; }
    rijen.push({
      rapport_id: meta.rapport_id,
      status: meta.status,
      aangemaakt: meta.aangemaakt || null,
      bijgewerkt: meta.bijgewerkt || null,
      vervalt: meta.vervalt || null,
      verlopen: isVerlopen(meta, { nu }),
      titel: meta.titel || null,
      dataversie: meta.dataversie || null,
      vastgoedtype: meta.aanvraag?.vastgoedtype || null,
      rol: meta.aanvraag?.rol || null,
      gemeente: meta.aanvraag?.gemeente || meta.aanvraag?.plaats || null,
      synthetisch: Boolean(meta.aanvraag?.synthetisch),
      waarom: meta.waarom || null,
      poortbevindingen: meta.poortbevindingen || [],
      modules: meta.modules || [],
      heeft_pdf: Boolean(meta.pdf_bytes),
      pdf_bytes: meta.pdf_bytes || null,
      duur_ms: meta.duur_ms ?? null,
      congestie: meta.congestie || null,
    });
  }

  rijen.sort((a, b) => String(b.aangemaakt || '').localeCompare(String(a.aangemaakt || '')));

  /* DE VERDELING OVER ALLES, en niet over de eerste tweehonderd. Dit is de
     telling die bij `totaal` hoort; wie over de afgekapte verzameling telt,
     krijgt een som die niet op het totaal uitkomt. */
  const perStatusOverAlles = {};
  for (const r of rijen) {
    /* `undefined` is een eigen bak en geen 'onbekend'. Een rapportage zonder
       status is een defect en hoort niet samen te vallen met een status die
       toevallig zo heet. */
    const sleutel = r.status === undefined || r.status === null ? 'ZONDER_STATUS' : String(r.status);
    perStatusOverAlles[sleutel] = (perStatusOverAlles[sleutel] || 0) + 1;
  }

  const grens = Number.isFinite(limiet) && limiet > 0 ? Math.floor(limiet) : rijen.length;
  const afgekapt = rijen.length > grens;
  return {
    rapportages: rijen.slice(0, grens),
    overgeslagen,
    totaal: rijen.length,
    /* VIER VELDEN DIE DE AFKAPPING ZICHTBAAR MAKEN. */
    geteld_over: rijen.length,
    limiet: grens,
    afgekapt,
    per_status_over_alles: perStatusOverAlles,
    telling_gaat_over: afgekapt
      ? `er staan ${rijen.length} rapportages op schijf; dit antwoord draagt de ${grens} nieuwste. `
        + '`totaal`, `geteld_over` en `per_status_over_alles` gaan over ALLE rapportages; elke '
        + 'telling die over `rapportages` wordt gemaakt, gaat over de afgekapte verzameling.'
      : `alle ${rijen.length} rapportages staan in dit antwoord; er is niets afgekapt`,
    /* WAT DEZE AANROEP HEEFT GEKOST. */
    gelezen: mappen.length,
    duur_ms: Date.now() - begonnen,
  };
}

export function publiekeStatus(meta) {
  if (!meta) return null;
  return {
    rapport_id: meta.rapport_id,
    status: meta.status,
    modules: meta.modules || [],
    dataversie: meta.dataversie,
    generatiedatum: meta.generatiedatum,
    titel: meta.titel || null,
    vervalt: meta.vervalt,
    ...(meta.status === STATUS.ONVOLDOENDE_DATA && meta.waarom ? { waarom: meta.waarom } : {}),
    ...(meta.status === STATUS.MISLUKT ? { waarom: 'de rapportage kon niet worden opgemaakt' } : {}),
  };
}
