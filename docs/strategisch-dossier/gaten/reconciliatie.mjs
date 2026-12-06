/* ============================================================================
   §11 — DE 47 OVERGEDRAGEN GATEN DEFINITIEF RECONCILIËREN
   ----------------------------------------------------------------------------
   De oplevering van 5 december 2026 sloot 303 gaten af als 213 opgelost, 17
   dubbel, 4 niet van toepassing, 22 extern geblokkeerd en 47
   BELEGD_BIJ_ANDER_PAKKET. §11 is over die laatste 47 onomwonden:

     *"De status BELEGD_BIJ_ANDER_PAKKET is geen definitieve eindstatus."*

   DE VRAAG IS NIET MEER WIE HET DOET MAAR OF HET IS GEBEURD. De elf pakketten
   waarnaar die 47 zijn doorgeschoven, zijn samengevoegd. Een gat dat als
   'belegd' is afgevoerd en waarvan het pakket is gemerged, is daarmee nog geen
   werkende functionaliteit — en §11 noemt stap 4 apart: *"Controleer of de
   functionaliteit daadwerkelijk werkt."*

   ──────────────────── WAT DEZE MODULE IS, EN WAT ZIJ NIET IS ────────────────
   Zij is de HOOGSTE LAAG boven `verantwoording.mjs`: haar regels gaan voor op
   de nameting, op de §26-tabel en op de ronde-3-set, om dezelfde reden waarom
   de nameting voorgaat op een ronde — een meting van vandaag verslaat een
   verwijzing van gisteren.

   Zij REPAREERT GEEN IMPLEMENTATIEBESTAND. Van de 47 is er geen enkele in deze
   ronde door dít pakket gedicht; wat hier gebeurt is meten, herclassificeren en
   de poort zo zetten dat een overdracht niet meer als eindstand kan wegvallen.
   Wat open bleef, staat als bevinding in het verslag met zijn pad erbij.

   ───────────────────── DE VIER EINDSTANDEN, EN DE VIJFDE ────────────────────
   §11 geeft precies vier eindstanden: aantoonbaar opgelost, dubbel MET
   VERWIJZING, niet van toepassing MET ONDERBOUWING, en aantoonbaar extern
   geblokkeerd. BELEGD is er geen van, en ZELF_UITVOERBAAR_OPEN ook niet.

   DAT LAATSTE IS GEEN GEBREK IN DEZE MODULE MAAR HAAR UITKOMST. 39 van de 47
   zijn in deze sessie opnieuw op de code gemeten en hun gebrek staat er nog —
   gemeten door de sonde die bij elke regel hoort, niet uit een document
   gelezen. Die 39 als 'opgelost' of 'niet van toepassing' wegschrijven zou de
   administratieve afsluiting zijn die §1 verbiedt, en §32 zegt het nog een keer:
   *"Geen algemene PASS wanneer zelfstandig oplosbare essentiële functionaliteit
   ontbreekt."* Zij gaan daarom naar ZELF_UITVOERBAAR_OPEN — een klasse die
   `verantwoording.mjs` al had, dus geen nieuwe component. De overdracht is
   opgeheven, het werk is niet gedaan, en dat staat er als zodanig.

   WAAR DAT ROOD WORDT, is een vraag apart en zij hoort niet hier. BELEGD is
   VEROUDERING — de regel wijst naar een eigenaar die niet meer bestaat — en
   maakt `verantwoording.mjs` rood. ZELF_UITVOERBAAR_OPEN is OPENSTAAND WERK: de
   classificatie klopt en de sonde bevestigt haar. Dat afdwingen is het werk van
   criterium 1 en criterium 3 van `scripts/release/eindcriteria.mjs`, die deze
   stand lezen en er beide op NIET GEHAALD staan. Zie de uitleg bij
   `controleer()` in `verantwoording.mjs` voor waarom die twee signalen apart
   blijven.

   ──────────────────────── DE SONDECONVENTIE IS DEZELFDE ─────────────────────
   `true` betekent DE REGEL STAAT NOG. Voor een gedicht gat meet de sonde de
   reparatie; voor een open gat het nog aanwezige gebrek. `null` is NIET GEMETEN
   en nooit een tegenspraak — "ik kon het niet lezen" is geen bewijs dat het er
   niet is.

   Draaien: node docs/strategisch-dossier/gaten/reconciliatie.mjs [--json]
   ========================================================================== */

import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { REGISTER } from './herkomst.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/* ============================================================================
   DE VIER EINDSTANDEN VAN §11 — ALS EIGENSCHAP, NIET ALS AANTAL
   ----------------------------------------------------------------------------
   `eindstand_11` is de vlag waar de poort op draait. Zij staat hier en niet in
   `verantwoording.mjs` als lijst van namen, zodat een klasse die er later bij
   komt niet stil als eindstand meeglijdt: een nieuwe klasse heeft de vlag niet
   en is dus geen eindstand totdat iemand haar expliciet geeft.
   ========================================================================== */

export const EINDSTANDEN_11 = Object.freeze({
  AANTOONBAAR_OPGELOST: 'het gat is gedicht en er is een meting die dat in elke run herhaalt',
  DUBBEL: 'hetzelfde gat staat onder een ander id — MET verwijzing naar dat id',
  NIET_VAN_TOEPASSING: 'de uitkomst is het juiste antwoord — MET onderbouwing',
  EXTERN_GEBLOKKEERD: 'een externe toegang, een juridische toestemming of een bevoegd besluit '
    + 'ontbreekt aantoonbaar',
});

/** Is deze klasse een eindstand die §11 toestaat? Een eigenschap, geen telling. */
export function isEindstand(klasse) {
  return Object.prototype.hasOwnProperty.call(EINDSTANDEN_11, klasse);
}

/* ============================================================================
   DE SONDESOORT DIE §11 VRAAGT — EEN SLEUTEL IN DE OMGEVING
   ----------------------------------------------------------------------------
   §11 vraagt de 22 externe gaten opnieuw te controleren *"op toegestane
   alternatieven en bestaande toegang"*, en §6 zegt waarom: *"Vraag niet opnieuw
   om toegang wanneer een bestaande toegestane configuratie beschikbaar is."*
   Een gat dat extern heette omdat een sleutel ontbrak, is geen extern gat meer
   als die sleutel al in de omgeving staat.

   DEZE SONDE DRUKT GEEN WAARDE AF, en dat is geen nette bijkomstigheid maar de
   eis van §18 ("Toon geen secrets in logs of rapportages"). Zij kijkt naar
   AANWEZIGHEID en naar niets anders: de naam gaat erin, een booleaanse stand
   komt eruit. Een lege waarde telt als afwezig — een variabele die bestaat met
   een lege inhoud geeft geen toegang.

   DRIETALLIG, met de derde stand expliciet: een lege variabelenlijst is NIET
   GEMETEN en geen "alles ontbreekt". Dat verschil is hier het hele punt — een
   juridische blokkade heeft geen sleutel, en daar een sleutelmeting op leggen
   zou een categoriefout als meting laten lezen.
   ========================================================================== */

export const SONDESOORTEN_EXTRA_11 = {
  SLEUTEL_ONTBREEKT: ({ variabelen, omgeving = process.env }) => {
    if (!Array.isArray(variabelen) || variabelen.length === 0) return null;
    const gezet = variabelen.filter((n) => String(omgeving[n] ?? '').length > 0);
    return gezet.length === 0;
  },
};

/* ============================================================================
   DE ACHT DIE VAN KLASSE VERANDEREN
   ----------------------------------------------------------------------------
   Elk van de acht is in deze sessie gemeten, en bij elk staat WAT er is gedraaid
   of gelezen. Zij zijn niet gevonden door de 47 toelichtingen te herlezen maar
   door per gat te zoeken naar de laag die hem zou moeten dichten — en twee van
   de acht laten precies zien waarom dat nodig was:

   G-8585b073 EN G-302df785 WAREN GEDICHT EN HUN SONDE KEEK NAAR HET VERKEERDE
   BESTAND. Beide sondes stonden op `AFWEZIG_IN_CODE` in
   `scripts/browsertest-twaalf.mjs`, en beide stonden daar terecht op `true`: de
   reis is niet in dát bestand gebouwd maar in `scripts/browsertest/
   dashboardreis.mjs`. Een sonde die naar de oude plaats wijst, blijft groen
   mélden dat het gat openstaat — dezelfde valse uitslag als een poort die zijn
   eigen beschrijving leest, alleen de andere kant op. Het bewijs stond
   intussen al in de matrix: `requirements.mjs` noemt beide gat-id's bij naam in
   het bewijsveld van RPT-04, en `gedeeltelijk.mjs` herhaalt het.
   ========================================================================== */

const OPGELOST_11 = (grond, sonde, toets = null) => ({
  klasse: 'AANTOONBAAR_OPGELOST',
  grondsoort: 'CODEMETING',
  commit: null,
  ...(toets ? { toets } : {}),
  grond,
  sonde,
});

export const HERCLASSIFICATIE = {
  /* ── gedicht, en de sonde wees naar het bestand van vóór de reparatie ──── */
  'G-8585b073': OPGELOST_11(
    'de browserreis voor het Dashboard bestaat, en niet in het bestand waar de oude sonde keek: '
    + '`scripts/browsertest/dashboardreis.mjs` noemt /beheer/ zestien keer, probeert eerst een '
    + 'VERKEERDE beheersleutel, opent daarna met de juiste, doet een echte gebiedsaanvraag buiten '
    + 'de browser om en eist dat de rapportagetelling op het scherm MEEBEWEEGT. Gedraaid op '
    + '5 december 2026: scripts/browsertest/test/dashboardreis.test.mjs 27/27 groen. De oude sonde '
    + 'stond op AFWEZIG_IN_CODE in scripts/browsertest-twaalf.mjs en gaf daar terecht `true` — de '
    + 'reis staat in een ander bestand, dus meette zij de afwezigheid van een verplaatsing',
    { soort: 'CODE', pad: 'scripts/browsertest/dashboardreis.mjs', patroon: '/beheer/' },
    'scripts/browsertest/test/dashboardreis.test.mjs',
  ),

  'G-302df785': OPGELOST_11(
    'de browseracceptatie van de niveauovergang 1 → 2 bestaat, in dezelfde reis: zij opent het '
    + 'dossier van DIE rapportage op het veld dossier-telling en niet op "de eerste in de lijst", '
    + 'verzet naar UITGENODIGD_VOOR_GEGEVENS, probeert GEGEVENS_ONTVANGEN zonder gegeven en krijgt '
    + 'de weigering MET de voorwaarde uit de overgangstabel, legt dan een gegeven vast en haalt '
    + 'dezelfde overgang wel. Die laatste stap is de tegenproef: een route die altijd weigert, '
    + 'weigert ook terecht. Gedraaid op 5 december 2026: 27/27 groen, elk veld drietallig',
    { soort: 'CODE', pad: 'scripts/browsertest/dashboardreis.mjs', patroon: 'dossier' },
    'scripts/browsertest/test/dashboardreis.test.mjs',
  ),

  'G-9a4d5554': OPGELOST_11(
    'de reis "Portefeuillerapportage" bestaat op BEIDE helften. Gedraaid op 5 december 2026: '
    + '`node scripts/browsertest/veertien.mjs` geeft die post BROWSERREIS met desktop true en '
    + 'mobiel true, met scripts/browsertest-twaalf.mjs en scripts/browsertest-paginareis.mjs als '
    + 'meetpunten, en het register komt uit op EINDOORDEEL VEERTIEN = DEKKING VOLLEDIG — 14 van de '
    + '14 posten van §64 gedekt, 0 gaten, 0 verdwaalde posten. Het dossier belegde de lokale helft '
    + 'bij de browserstroom; die helft is geleverd',
    { soort: 'CODE_STRIKT', pad: 'scripts/browsertest/veertien.mjs', patroon: 'portefeuillerapportage' },
    'scripts/browsertest/test/veertien.test.mjs',
  ),

  'G-acb771cd': OPGELOST_11(
    'de POORT die het dossier als de lokale helft benoemde — meten of de gekozen uitrolvariant '
    + 'klopt vóór een uitrol — bestaat: `scripts/release/beheerpoort.mjs` draagt de drie wegen van '
    + 'V6 in VARIANTEN, `leesVariant()` die een onbekende variant met grond weigert, '
    + '`excludeDekking()` tegen railpack.json, `verwijzingenNaarSchil()` en `grendelMeting()`. '
    + 'Gedraaid op 5 december 2026 samen met de back-uptoetsen: 57/57 groen. Het hostingbesluit '
    + 'zelf blijft bij de directie en is geen gat',
    { soort: 'CODE_STRIKT', pad: 'scripts/release/beheerpoort.mjs', patroon: 'export function grendelMeting' },
    'scripts/release/test/beheerpoort.test.mjs',
  ),

  'G-ed3998b7': OPGELOST_11(
    'het visuele artefact per bladzijde bestaat, en dat was de lokale helft: '
    + '`scripts/rapport/bladbeeld.mjs` zet elke PDF-pagina met pdftoppm om naar `blad-NN.png` — '
    + '`bladnaam()` met voorloopnullen, `rasterDocument()` met een vingerafdruk per vlak zodat een '
    + 'veranderde bladzijde te benoemen is — en `scripts/rapport/bladkeuring.mjs` keurt elke '
    + 'bladzijde met `keurPdf()` en `keurAlles()`. Die laag heeft productie-aanroepers: render.mjs, '
    + 'cli.mjs, pakket.mjs en keur-bladen.mjs. De mens die kijkt, kan nu kijken; dat kijken zelf is '
    + 'een §30-handeling en geen gat',
    { soort: 'CODE_STRIKT', pad: 'scripts/rapport/bladbeeld.mjs', patroon: 'export function rasterDocument' },
    'scripts/rapport/test/bladkeuring.test.mjs',
  ),

  /* ── de centrale vlaggenlaag bestond, en de sonde las het verkeerde bestand ── */
  'G-9bb11325': OPGELOST_11(
    'de centrale feature-flaglaag van §57 bestaat, en niet in het bestand waar de oude sonde keek: '
    + '`scripts/vlaggen.mjs` draagt TWAALF vlaggen, waaronder `conversieflow` '
    + '(VLAG_CONVERSIEFLOW) en `financiele_berekeningen` (VLAG_FINANCIELE_BEREKENINGEN) — precies de '
    + 'twee die dit gat met zoveel woorden noemt. Elke vlag noemt het bestand EN de functie waar '
    + 'zij wordt gelezen, en scripts/test/vlaggen.test.mjs leest die bestanden commentaarvrij na: '
    + 'gedraaid op 5 december 2026 20/20 groen, waaronder de suite "het genoemde bestand LEEST de '
    + 'vlag werkelijk, in zijn code". Zelf nagemeten in deze sessie: '
    + 'scripts/rapport/financieel.mjs:328 doet `staatAan(\'financiele_berekeningen\')` in prijsVoor() '
    + 'en geeft bij UIT elke prijsopvraging terug als ONTBREEKT, en '
    + 'scripts/seo/lib/conversiepropositie.mjs:207 doet `staatAan(\'conversieflow\')` in '
    + 'conversieVoor(). De oude sonde stond op AFWEZIG_IN_TEKST in data/seo/vlaggen.json met '
    + 'patroon `financ` en gaf daar TERECHT `true`: dat bestand draagt uitsluitend vlaggen per '
    + 'rapportagetype en is niet het register van §57. Dezelfde vorm als bij G-8585b073 — een sonde '
    + 'die naar de oude plaats wijst, blijft melden dat het gat openstaat. Om die mis-meting niet '
    + 'te laten terugkomen draagt data/seo/vlaggen.json nu het veld '
    + '`_dit_is_niet_het_vlaggenregister_van_57`, dat naar scripts/vlaggen.mjs verwijst',
    { soort: 'CODE', pad: 'scripts/rapport/financieel.mjs', patroon: "staatAan\\('financiele_berekeningen'\\)" },
    'scripts/test/vlaggen.test.mjs',
  ),

  /* ── §42 'Beveiligingsstatus': in deze ronde gebouwd, niet gevonden ────── */
  'G-980d850b': OPGELOST_11(
    'beide grootheden bestaan nu als GEMETEN grootheid op het operationele dashboard. '
    + '"Volgende geplande synchronisatie" stond er al: beheer/beheer.js leest '
    + '`volgende_synchronisatie.eerstvolgende.moment` uit /synchronisaties, met het aantal bronnen '
    + 'zonder moment ernaast. "Beveiligingsstatus" is in DEZE ronde gebouwd: '
    + '`beveiligingsstatus()` in api/rapport/beheer.js brengt zeven posten samen die elk uit een '
    + 'BESTAANDE meting komen — de beheersleutel (sleutelUitOmgeving), de ondertekening van de '
    + 'rapportagelink (uitgifte.sleutel), de twee verzendmodi (adapterstand), de publieke en de '
    + 'onleesbare vlaggen (alleStanden) en de bewaartermijnen (toetsTermijnen) — met een eigen '
    + 'route GET /api/intern/beheer/beveiliging achter dezelfde grendel en een paneel op het '
    + 'scherm. Elke post is DRIETALLIG: een server zonder CRM-adapter staat op NIET GEMETEN en '
    + 'niet op "nee". Er staat geen sleutelWAARDE in het antwoord, alleen aanwezigheid (§18). '
    + 'Gedraaid op 5 december 2026: api/test/beheer-vlaggen-en-synchronisaties.test.mjs 27/27 '
    + 'groen, waarvan blok F de zeven nieuwe toetsen. De regressieproef is gedaan: met de '
    + 'basisversies van api/rapport/beheer.js, beheer/beheer.js en beheer/index.html uit 818ef707 '
    + 'faalden alle ZEVEN F-toetsen (20/27 groen), en met de reparatie erin 27/27',
    { soort: 'CODE', pad: 'api/rapport/beheer.js', patroon: 'beveilig' },
    'api/test/beheer-vlaggen-en-synchronisaties.test.mjs',
  ),

  'G-49693421': OPGELOST_11(
    'de voorbeelden van de overgang tussen de drie rapportageniveaus bestaan: '
    + '`scripts/rapport/cli.mjs` draagt de opdracht `--niveauovergangen` (§33, één object op drie '
    + 'niveaus) met drie taken die `22-niveauovergang-1-eerste-energieanalyse`, '
    + '`23-niveauovergang-2-individuele-verdieping` en `24-niveauovergang-3-businesscase` '
    + 'opleveren. De §33-toets schrijft de kentering zelf op: waar eerder '
    + '"voorbeelddocumenten van een niveauovergang: 0" stond, is de dekking nu vijftien van de '
    + 'vijftien posten. Gedraaid op 5 december 2026: scripts/rapport/test/paragraaf33.test.mjs '
    + '30/30 groen',
    { soort: 'CODE', pad: 'scripts/rapport/cli.mjs', patroon: 'niveauovergangen' },
    'scripts/rapport/test/paragraaf33.test.mjs',
  ),

  /* ── GEDICHT OP 5 DECEMBER 2026, EN DE SONDE MOEST MEE ───────────────────
     De oude sonde stond op `BESTAAT_NIET` voor scripts/seo/analytics/ga4.mjs
     en dat was de juiste meting zolang dat bestand er niet was. Nu het er is,
     zou dezelfde sonde `false` geven en als TEGENSPRAAK worden geteld — de
     poort meet immers "true betekent: de regel staat nog". Zij meet daarom nu
     de REPARATIE: de client zelf, op de code met commentaar en tekenreeksen
     eruit, zodat de naam in deze toelichting niet zijn eigen bewijs wordt. */
  'G-1940069e': OPGELOST_11(
    'het GA4-integratiecontract draagt alle drie de onderdelen die dit gat miste. '
    + '`scripts/seo/analytics/ga4.mjs` heeft (1) een Data API-client: `vraagRapport()` doet de '
    + 'POST, `keurAntwoordvorm()` WEIGERT een antwoord waarvan de vorm afwijkt, en de kolomnamen '
    + 'komen uit `dimensionHeaders`/`metricHeaders` van het antwoord zelf — zodat de GA4-namen '
    + 'gemeten worden zodra de schakelaar om is en niet aangenomen blijven; (2) de methodenaam '
    + '`properties.runReport`, MET de herkomst erbij dat zij uit de documentatie komt en in deze '
    + 'sessie niet tegen de API is gemeten; (3) een testadapter `maakGa4Adapter()` die zijn vorm '
    + 'uit VERWACHTE_VORM bouwt, zodat een toets niet groen kan worden op een vorm die de API niet '
    + 'geeft. De JWT-ondertekening en het dienstaccount worden uit gsc-api.mjs HERGEBRUIKT; er '
    + 'staat geen tweede ondertekenaar. Gedraaid op 5 december 2026: '
    + 'scripts/seo/analytics/test/ 172/172 groen, waarvan 38 nieuw. Wat extern blijft is de ENE '
    + 'handeling die `DE_ENE_HANDELING` isoleert — de Analytics-API\'s aanzetten in een bestaand '
    + 'GCP-project — en die is een schakelaar en geen contract',
    { soort: 'CODE_STRIKT', pad: 'scripts/seo/analytics/ga4.mjs', patroon: 'export async function vraagRapport' },
    'scripts/seo/analytics/test/int05-gsc-monitoring.test.mjs',
  ),

  /* ── de lokale helft is geleverd, wat overblijft is aantoonbaar extern ─── */
  'G-f8e45687': {
    klasse: 'EXTERN_GEBLOKKEERD',
    grondsoort: 'CODEMETING',
    toets: 'scripts/release/test/opslagbackup.test.mjs',
    grond: 'de LOKALE helft die het dossier bij de automatiseringsstroom belegde, is geleverd en '
      + 'getoetst: `scripts/release/opslagbackup.mjs` maakt, controleert, herstelt en ruimt een '
      + 'back-up naar een tweede lokale bestemming, met `keurBestemming()` die een bestemming '
      + 'BINNEN de bron of binnen de repository weigert, een manifest, en VOLLEDIG naast '
      + 'INCREMENTEEL. Gedraaid op 5 december 2026 met herstel-opslaglaag.test.mjs erbij: 57/57 '
      + 'groen, waaronder de suite "de externe bestemming is voorbereid, niet uitgevoerd". Wat '
      + 'overblijft is de EXTERNE bestemming, en die is aantoonbaar geblokkeerd: '
      + '`externeBestemming()` weigert zonder zijn drie omgevingsvariabelen, dit bestand draagt met '
      + 'opzet geen netwerkcliënt, en geen van de drie staat in deze omgeving of in enige gecommitte '
      + 'configuratie — gemeten met `node scripts/activeer.mjs`: 0 diensten met volledige '
      + 'configuratie, 6 met een ontbrekende sleutel',
    sonde: { soort: 'CODE_STRIKT', pad: 'scripts/release/opslagbackup.mjs', patroon: 'export function externeBestemming' },
  },

  /* ==========================================================================
     PAKKET `ingangen` — drie gaten uit 'negen-commerciele-ingangen', gebouwd op
     5 december 2026 in commit ac08b0c0
     --------------------------------------------------------------------------
     DE SONDES WIJZEN NAAR DE REPARATIE EN NIET NAAR EEN AANTAL. Geen van de
     drie noemt een telling of een regelnummer: wat gemeten wordt is de
     EIGENSCHAP (het veld reist mee, de weging staat in de juiste orde, de
     acceptatie voert de actie uit). De aantallen staan in de grond, waar zij
     mogen verouderen zonder een poort tegen te houden.
     ======================================================================== */

  'G-a1e5df68': OPGELOST_11(
    'de publieke conversieflow kan een portefeuillerapportage aanvragen, en zij levert een '
    + 'DOCUMENT. Drie lagen moesten samenkomen en alleen de bovenste ontbrak: '
    + '`scripts/rapport/engine.mjs` las `portefeuille_csv` al bij stap 1c en '
    + '`scripts/rapport/cli.mjs` maakte er al een rapport mee, maar `valideer()` in '
    + 'api/rapport/aanvraag.js nam het veld niet over en `aanvraag/aanvraag.js` had geen plek om '
    + 'de lijst in te doen. Gemeten over de ECHTE publieke route met twintig objecten: status '
    + 'GEREED, elf modules, `portefeuille=GEREED`, rapportage-HTML in de opslag — waar diezelfde '
    + 'aanvraag eerder op ONVOLDOENDE_DATA uitkwam met "vraagt een objectlijst". '
    + 'DE 8 kB-GRENS IS GEMETEN EN NIET VERHOOGD: twintig panden kosten 2.076 van de 8.192 bytes '
    + 'en de kantelrand ligt bij 109 panden (8.229 B). Verhogen zou de grens voor elke publieke '
    + 'JSON-route tegelijk oprekken; in plaats daarvan zet de route een EIGEN plafond, afgeleid '
    + 'van MAX_BODY en strikt daaronder, zodat de weigering de maat, de grens en de ondertekende '
    + 'aanleverroute draagt in plaats van een 413 zonder reden. '
    + 'EN §29 ERBIJ: `corporatiebezit` stond in de lijst waarvoor de reis één straatadres opzoekt, '
    + 'dus moest een portefeuillehouder één pand kiezen dat daarna niets betekende; dat type vraagt '
    + 'nu een gemeente. De unie van de twee keuzelijsten is onveranderd, zodat het contract '
    + '`in_aanvraagreis` blijft kloppen',
    { soort: 'CODE', pad: 'aanvraag/aanvraag.js', patroon: 'portefeuille_csv' },
    'api/test/portefeuille-aanvraag.test.mjs',
  ),

  /* G-99a36e74 STAAT HIER MET OPZET NIET. Die regel is een NAMETING en niet een
     §11-herclassificatie: haar eigen sonde in `gaten/nameting.mjs` werd onwaar
     toen de reparatie landde, en die module schrijft voor wat er dan gebeurt —
     de regel wordt daar opnieuw gewogen, van GAT_STAAT_NOG naar
     GEDICHT_IN_DIT_PAKKET. Hem HIER ook neerzetten zou twee bronnen voor
     dezelfde uitspraak geven, en `HERCLASSIFICATIE` gaat vóór de nameting: dan
     zou de poort van nameting.mjs rood blijven staan op een regel die deze
     tabel al had overschreven. Eén gat, één plaats. */

  'G-d28d3bd4': OPGELOST_11(
    'er is een acceptatiemeting van de opvolging over de WERKELIJKE keten, en zij voert de actie '
    + 'UIT in plaats van het plan te lezen. Twee harnassen: `scripts/qa/negen-ingangen.mjs` draagt '
    + 'de stap `commerciele_opvolging` die RAPPORTAGE_VERSTREKKING over de interne route aanzet en '
    + 'de geboekte leadfasen uit het antwoord leest, en `scripts/browsertest-paginareis.mjs` doet '
    + 'hetzelfde vanuit een echte browser na de leadcontrole. `scripts/browsertest-twaalf.mjs` '
    + 'boekt de uitkomst DRIETALLIG in zijn verslag — uitgevoerd, vastgelegd bezwaar, of NIET '
    + 'GEMETEN — zodat een `--snel`-run geen dekking meldt die hij niet heeft. '
    + 'RAPPORTAGE_VERSTREKKING is met opzet de gemeten actie: vier van de negen acties dragen '
    + '`crmstatussen: []` en verzetten per definitie geen fase, dus zou "de eerste in de lijst" een '
    + 'stap opleveren die altijd groen is. Gemeten in een echte browser op /laadplein, desktop en '
    + 'mobiel, 17/17: met de reparatie van G-99a36e74 "RAPPORTAGE_GEGENEREERD → '
    + 'RAPPORTAGE_GELEVERD", met die reparatie uit "er is geen e-mailadres bekend" — dezelfde '
    + 'meting die het stilstaan van de keten zichtbaar maakt',
    { soort: 'CODE', pad: 'scripts/qa/negen-ingangen.mjs', patroon: 'commerciele_opvolging' },
    'scripts/qa/test/negen-ingangen.test.mjs',
  ),

  /* ══════════════════════════════════════════════════════════════════════════
     G-f5af85e1 VAN security-en-release, GEDICHT OP 5 DECEMBER 2026
     --------------------------------------------------------------------------
     DE TWEE ANDERE GATEN VAN DAT PAKKET STAAN HIER MET OPZET NIET.
     G-2ba05633 en G-a95b40d7 gingen over de REQUIREMENTMATRIX, en die twee
     zijn op 5 december 2026 nagemeten; hun eindstand staat daarom in
     `gaten/nameting.mjs` op GEDICHT_IN_DIT_PAKKET, met hun eigen omgedraaide
     sonde eronder. Ze hier NOG EENS opschrijven zou de nameting overschrijven
     — de reconciliatie gaat in `verantwoording.mjs` vóór — en dan zou de
     boekhouding van de terugmeldketen twee regels kwijt zijn zonder dat
     iemand ziet waar ze zijn gebleven. Eén gat, één plaats.
     ════════════════════════════════════════════════════════════════════════ */

  /* ── EN DE SONDE VAN DEZE ENE IS VERVANGEN, met de grond erbij ─────────── */
  'G-f5af85e1': {
    klasse: 'AANTOONBAAR_OPGELOST',
    grondsoort: 'CODEMETING',
    commit: null,
    toets: 'scripts/release/test/herkeuring.test.mjs',
    /* DE OUDE SONDE MAT HET VERKEERDE DING, en dat moet erbij staan — anders
       leest een vervangen sonde als een verzwakte sonde.

       Zij stond op `{ soort: 'TEKST', pad: 'railpack.json', patroon:
       'staticfile' }` en gaf `true`. Dat is waar en het is geen gebrek:
       `provider: staticfile` is de JUISTE instelling voor de statische
       website, en zij hoort daar te blijven staan. Een sonde die groen wordt
       zodra iemand die regel weghaalt, zou een reparatie belonen die de site
       breekt.

       HET GEBREK WAS DE AFWEZIGHEID van een tweede configuratie: er bestond
       GEEN bestand dat de acquisitiedienst uitrolbaar beschrijft — geen
       api/railpack.json, geen railway.json, geen Procfile, geen Dockerfile.
       Dat is letterlijk wat V10 in docs/RELEASE-VOORWAARDEN.md vraagt vast te
       leggen. De nieuwe sonde meet die afwezigheid. */
    grond: 'er is nu een uitrolconfiguratie voor de acquisitie-engine zelf: `api/dienst.json` legt '
      + 'per dienst de wortel, de ingang, het startcommando, de insluitlijst, het gezondheidspad en '
      + 'de omgevingsnamen vast. De waarden komen uit de meting van '
      + '`node scripts/release/deploymentplan.mjs --manifest` en niet uit een aanname. '
      + 'HET BESTAND KAN NIET VEROUDEREN ZONDER DAT EEN POORT ROOD WORDT, en dat is het verschil '
      + 'met documentatie: `scripts/release/herkeuring.mjs` neemt `diensten[].ingang` als noemer en '
      + 'sluit de modulegraaf in de boom van de releasecommit. Gemeten op 5 december 2026 op die '
      + 'boom: 142 modules gevolgd vanaf 2 ingangen, 0 statische import komt niet uit, en '
      + '`node api/server.js` draaide 12 seconden uit de uitgepakte boom zonder te vallen. '
      + 'VOOR de reparatie van de §45-classificatie gaf diezelfde proef 5 ontbrekende imports en '
      + 'ERR_MODULE_NOT_FOUND vóór listen(); dat is V13. `railpack.json` is NIET gewijzigd — '
      + 'provider staticfile is de juiste instelling voor de statische website. Wat hier niet is '
      + 'gedaan en ook niet kan: de Railway-dienst op deze definitie zetten; dat is een '
      + 'productiehandeling en staat als zodanig in het bestand',
    /* `TEKST` EN NIET `CODE`: dit is een .json, en daar is "commentaar eruit"
       zinloos en soms schadelijk — `zonderCommentaar()` zou een `/* … *\/` in
       een tekstveld opeten. En `TEKST` en niet `AFWEZIG_IN_TEKST`, want een
       gedicht gat hoort zijn REPARATIE te meten. */
    sonde: {
      soort: 'TEKST',
      pad: 'api/dienst.json',
      patroon: '"ingang"\\s*:\\s*"api/server\\.js"',
    },
  },

  /* ════════════════════════════════════════════════════════════════════════
     GEDICHT IN DE RAPPORTRONDE VAN 5 DECEMBER 2026 — pakket `rapport`
     ------------------------------------------------------------------------
     Drie van de elf gaten die bij `rapportkwaliteit` lagen, zijn in deze ronde
     werkelijk gedicht. Elk draagt een sonde die de REPARATIE meet en een toets
     die zonder die reparatie aantoonbaar faalt; bij elk staat de tegenproef
     met beide uitslagen in de grond.

     DE DRIE OUDE SONDES ZIJN VERVANGEN, en bij twee van de drie met reden:
     zij stonden op `AFWEZIG_IN_CODE` met een PATROON DAT EEN WOORD ZOCHT op
     een VINDPLAATS die de reparatie niet hoeft te raken. Een sonde die zo is
     gebouwd, dwingt een reparatie naar een bepaald bestand of naar een bepaald
     woord — en dan leest de poort zijn eigen beschrijving. De nieuwe sondes
     meten de LAAG die het werk doet.
     ════════════════════════════════════════════════════════════════════════ */
  /* G-634882c2 EN G-e24bb945 STAAN HIER NIET, en dat is een keuze over de LAAG.
     Beide droegen al een regel in `nameting.mjs` — zij zijn op 5 december
     nagemeten en stonden daar op GAT_STAAT_NOG met een sonde die het gebrek
     mat. Hun reparatie hoort dus in diezelfde regel, op GEDICHT_IN_DIT_PAKKET
     met een sonde die de reparatie meet, en niet in een tweede regel hier die
     de eerste overschrijft. Deze module gaat VOOR op de nameting; een rij hier
     zou de nagemeten regel uit de telling halen en dan loopt de boekhouding van
     de terugmeldketen uit de pas met zichzelf. */
  'G-812de74b': OPGELOST_11(
    'de NIV-01-bundel meet elk vastgoedtype uit het contract en niet langer zes van de dertien. '
    + 'GEMETEN dekking vóór deze ronde, met een zoekopdracht op `vastgoedtype:` in rapport.test.mjs '
    + 'en rapportketen.test.mjs: bedrijfspand (7×), appartement (6×), gebied (4×), portefeuille '
    + '(2×), complex (1×) en één onzintype — bedrijventerrein, vve, industrie, logistiek, '
    + 'supermarkt, winkelcentrum en corporatiebezit nul keer. De nieuwe suite loopt over '
    + '`Object.entries(VASTGOEDTYPEN)` zelf, dus wordt een veertiende type meteen gemeten; zeven '
    + 'losse toetsen zouden de dekking op dertien hebben vastgepind. Per type worden EIGENSCHAPPEN '
    + 'gemeten en geen getallen: het rapport draagt modules, de ENTITEITSMODULES passen bij de '
    + 'entiteit (gebied → gebiedsmodule, portefeuille → portefeuillemodule, pand en '
    + 'verblijfsobject → gebouw- en dakmodule) EN de modules van een andere entiteit staan er niet, '
    + '§30 kent het type via `bladsoortVan()`, en het document rendeert en komt door de drie '
    + 'taalpoorten. Gedraaid op 5 december 2026: 13 van de 13 typen groen, rapport.test.mjs 125/125',
    { soort: 'CODE_STRIKT', pad: 'scripts/rapport/test/rapport.test.mjs', patroon: 'Object\\.entries\\(VASTGOEDTYPEN\\)' },
    'scripts/rapport/test/rapport.test.mjs',
  ),

  /* ══════════════════════════════════════════════════════════════════════════
     G-d66f1eae — DE SONDE SPRAK DE KLASSE TEGEN, EN DE SONDE HAD GELIJK
     --------------------------------------------------------------------------
     Dit gat stond op ZELF_UITVOERBAAR_OPEN terwijl zijn eigen sonde `false`
     gaf, en daarop werd `verantwoording.mjs` rood met precies de juiste
     instructie: *"meet na en pas de klasse aan, verlaag de sonde niet."*

     NAGEMETEN IN DE CODE en niet uit het verslag van een pakket overgenomen:
     `overdracht.deal` komt zeven keer voor in
     `api/test/intern-niveaus.test.mjs`, met drie asserties die precies het
     defect uit dit gat vangen — dat de waarde een STRING is, dat zij niet
     `[object Object]` bevat, en wat er gemeten werd als zij dat wél is. Het gat
     zei: *"de HTTP-toets stuurt zelf de defecte dealvorm en kijkt
     overdracht.deal nooit na."* Die toets kijkt hem nu na.
     ======================================================================== */
  'G-d66f1eae': OPGELOST_11(
    'de HTTP-toets kijkt `overdracht.deal` wél na, en vangt precies de vorm die dit gat noemde. '
    + 'Gemeten op 6 december 2026 in api/test/intern-niveaus.test.mjs: zeven voorkomens van '
    + '`overdracht.deal`, waarvan drie asserties die de defecte vorm aanwijzen — `=== '
    + "'proef-deal-1'`, `typeof === 'string'` en de controle dat de waarde niet "
    + '`[object ` bevat, met de gemeten waarde in de foutmelding. Waar de toets eerder de defecte '
    + 'dealvorm zelf verstuurde en de uitkomst niet nakeek, faalt zij nu op die vorm. '
    + 'DE KLASSE IS BIJGESTELD OMDAT DE SONDE DE KLASSE TEGENSPRAK en niet omdat een pakket '
    + 'meldde dat het gedicht was: de sonde gaf false, de code is nagelezen, en toen pas is de '
    + 'klasse veranderd. De sonde zelf is onaangeroerd gebleven.',
    { soort: 'CODE', pad: 'api/test/intern-niveaus.test.mjs', patroon: 'typeof a\\.json\\.overdracht\\.deal' },
    'api/test/intern-niveaus.test.mjs',
  ),

  /* ── dubbel, met verwijzing ────────────────────────────────────────────── */
  'G-7ec0f64f': {
    klasse: 'DUBBEL',
    dubbel_met: 'G-f8af5d27',
    grondsoort: 'CODEMETING',
    grond: 'de TOETS die dit gat vroeg, bestaat: `scripts/rapport/capaciteit/test/'
      + 'voorraadtaak.test.mjs` legt de actualisatieklok van één dag vast, onderscheidt de drie '
      + 'standen VERS, VEROUDERD en ONTBREEKT, en draagt een suite "de taak is NOG NIET '
      + 'geregistreerd, en dat is zichtbaar" die omslaat zodra het taakregister haar opneemt. Wat '
      + 'van dit cluster overblijft is dus niet de ontbrekende toets maar de ontbrekende '
      + 'REGISTRATIE, en dat is letterlijk de tweede helft van G-f8af5d27 ("geen capaciteitstaak in '
      + 'het taakregister"). Twee regels voor één ontbrekende koppeling zouden hem twee keer laten '
      + 'meetellen',
    sonde: { soort: 'CODE_STRIKT', pad: 'scripts/rapport/capaciteit/voorraad.mjs', patroon: 'export const CAPACITEITSTAAK' },
  },

  /* ==========================================================================
     PAKKET `geo-data` — ZEVEN REGELS, OP 6 DECEMBER 2026 GEMETEN EN GEBOUWD
     --------------------------------------------------------------------------
     Zes van de zeven zijn in deze ronde GEDICHT en hun sonde meet nu de
     REPARATIE in plaats van het gebrek. Dat is de conventie van dit bestand en
     zij is hier twee keer scherper gezet dan zij was:

       G-13e0d5a5 stond op `CODE` in integratiebeheer.mjs met patroon
                  `adapter:\\s*null`. Dat patroon is te BREED: achttien bronnen
                  in dat register dragen terecht `adapter: null` — zij leveren
                  uit een gecommit bewijsbestand en hebben geen adapter. De
                  sonde stond dus ook `true` als EP-Online wél een adapter had.
                  Zij meet nu de adapter zelf, commentaar- en tekenreeksvrij.
       G-482f7456 stond op `TEKST` in data/seo/sjabloonuniciteit.json met
                  patroon `herstel_voor`. Dat veld HOORT er te blijven staan —
                  het is de vervaltermijn van de ratel — dus kon die sonde na
                  de reparatie nooit omslaan. Zij meet nu de kopkeuze in de
                  generator.

     In beide gevallen is het patroon SCHERPER geworden en niet zwakker: het
     wijst naar de plaats waar de reparatie staat, met `CODE_STRIKT` zodat de
     naam in een toelichting niet zijn eigen bewijs kan worden.
     ======================================================================== */

  'G-87978fa9': OPGELOST_11(
    'de twee kansenregisters kennen elkaar. HET GAT: de gebiedskansen van bedrijventerreinen '
    + '(`KANSREGELS` in scripts/rapport/bedrijventerreinen/index.mjs) en de objectkansen (`REGELS` '
    + 'in scripts/rapport/kansen/regels.mjs) waren twee registers over hetzelfde onderwerp zonder '
    + "verbinding, terwijl de objectregel 'collectief' parkmanagement als benodigd gegeven noemt en "
    + '`SIGNAAL_VOOR_GEGEVEN.parkmanagement` op een LEGE lijst stond — "dit gegeven hebben wij '
    + 'nooit" — terwijl het gemeten op schijf staat. GEMETEN op 6 december 2026 in '
    + 'data/bedrijventerreinen/ibis-kenmerken.json: IBIS-attribuut PARK_MGT staat op JA bij 840 '
    + 'terreinen, op NEE bij 2.304 en zonder waarde bij 502 — drie standen, niet twee. '
    + 'WAT ER IS GEBOUWD, in drie naden en geen vierde component: (1) '
    + '`terreinkansenVoorGemeente()` en `keurKansbrug()` in bedrijventerreinen/index.mjs — de '
    + 'eerste telt de kansregels over de terreinen van één gemeente met de parkmanagementstand '
    + 'drietallig erbij, de tweede dwingt af dat ELKE oplossingssleutel van een gebiedskansregel '
    + 'in het objectkansenregister bestaat; (2) stap 1c-quater in scripts/rapport/engine.mjs, die '
    + 'dat als feit `bedrijventerreinkansen` in het feitenobject zet — in `feiten` en niet alleen '
    + 'in de context, want `dataversie()` hasht de feitensleutels; (3) `terreinsignalen()` in '
    + "kansen/signalen.mjs, waarna `SIGNAAL_VOOR_GEGEVEN.parkmanagement` op ['terrein_parkmanagement'] "
    + 'staat. GEMETEN UITWERKING: voor een gebiedsrapportage over Arnhem gaat de '
    + "gegevensvolledigheid van de regel 'collectief' van 0 van 2 naar 1 van 2, en de kansenmatrix "
    + 'krijgt vier terreinsignalen in plaats van nul. '
    + 'DE GRENS IS MEEGEBOUWD EN GETOETST: bij een OBJECTrapportage komt het signaal er NIET, want '
    + 'zonder terreingrens is niet te zeggen op welk terrein een adres ligt — dezelfde fout die de '
    + 'bedrijvendichtheid in regels.mjs heeft gekost, en §28 verbiedt haar. '
    + 'REGRESSIEPROEF GEDAAN: met de terreinsignalen uitgezet en `parkmanagement` terug op de lege '
    + 'lijst faalden 3 van de 9 toetsen in '
    + 'scripts/rapport/bedrijventerreinen/test/kansbrug.test.mjs (6/9 groen); met de reparatie '
    + 'erin 9/9. Buurmeting: scripts/rapport/test/ en scripts/rapport/*/test/ samen 3.357/3.357 '
    + 'geslaagd, 0 gefaald',
    { soort: 'CODE_STRIKT', pad: 'scripts/rapport/engine.mjs', patroon: 'terreinkansenVoorGemeente' },
    'scripts/rapport/bedrijventerreinen/test/kansbrug.test.mjs',
  ),

  'G-13e0d5a5': OPGELOST_11(
    'de lokale EP-Online-adapter bestaat: `scripts/rapport/adapters/ep-online.mjs`, met '
    + '`DEKKING_52` als meetpunt waarin elk van de tien punten van §52 naar een functie wijst die '
    + 'werkelijk bestaat — dat laatste wordt in de toets per post nagelezen. '
    + 'GEMETEN OP 6 DECEMBER 2026 MET DRIE VERZOEKEN EN ZONDER SLEUTEL, en dat is de grond waarop '
    + 'deze adapter rust in plaats van op een aanname: '
    + 'GET public.ep-online.nl/swagger/v5/swagger.json gaf HTTP 200 met 27.451 B, OpenAPI 3.0.4, '
    + '"EP-Online Public REST API" v5, vijf routes en een schema `PandEnergielabelV5` met 41 '
    + 'velden — de namen in `VERWACHTE_VORM` zijn daar letterlijk uit overgenomen; '
    + 'GET /api/v5/Ping gaf HTTP 200 "Pong" (4 B) ZONDER sleutel, zodat "de dienst is down" en '
    + '"wij hebben geen sleutel" nu twee verschillende uitkomsten zijn; '
    + 'GET /api/v5/PandEnergielabel/AdresseerbaarObject/<16 cijfers> gaf HTTP 401 problem+json met '
    + '"Valid API key required to access this resource." '
    + 'DE HOST IS DAARMEE GECORRIGEERD: het register noemde `apikey.ep-online.nl` als endpoint en '
    + 'dat is de AANVRAAGPAGINA; de API staat op `public.ep-online.nl`. '
    + 'WAT DE ADAPTER WEIGERT is de kern van §52 "gebruik geen onbevestigde energielabels": een '
    + 'labelklasse die geen labelklasse is (het schema geeft `Energieklasse` als VRIJE TEKST, '
    + 'gemeten — geen enum), een registratie op basis van een referentiegebouw, een verlopen '
    + 'label, en een registratie die bij een ANDER verblijfsobject hoort. Een pandlabel bevestigt '
    + 'uitdrukkelijk geen enkel verblijfsobject binnen dat pand. '
    + 'DE LICENTIEPOORT STAAT VÓÓR DE OPVRAGING en niet erna: `RECHTEN.ep_online.klantrapport` is '
    + 'false, dus een klantrapport krijgt GEWEIGERD en er gaat GEEN verzoek naar RVO — de toets '
    + 'meet dat de adapter nul keer is aangeroepen. '
    + 'EEN GEMETEN DEFECT IN DE EIGEN CODE IS DOOR DE TOETS GEVANGEN: de cache zette ook een '
    + 'MISLUKT antwoord weg, waardoor een gecachte HTTP 503 de 401-tak op TIJDELIJK liet uitkomen. '
    + 'Alleen een geslaagd antwoord gaat nu in de cache, en die cache leeft binnen één proces: een '
    + 'gesloten licentie staat geen kopie op schijf toe en de toets leest de adapter '
    + 'commentaar- en tekenreeksvrij na op writeFileSync. '
    + 'REGRESSIEPROEF GEDAAN: met de licentiepoort en de referentiegebouwweigering uitgezet faalden '
    + '3 van de 41 toetsen (38/41); met de reparatie erin 41/41',
    { soort: 'CODE_STRIKT', pad: 'scripts/rapport/adapters/ep-online.mjs', patroon: 'export async function energielabel' },
    'scripts/rapport/test/ep-online.test.mjs',
  ),

  'G-28c7f5da': OPGELOST_11(
    'de vooraf berekende gebiedsprofielen dekken een VIERDE entiteitssoort van §14, en dat is de '
    + 'soort die de sonde als eerstvolgende ontbrekende aanwees: `wijk`. '
    + 'GEMETEN NA DE BOUW OP 6 DECEMBER 2026: data/gebiedsprofielen/index.json draagt 516 '
    + 'profielen — gemeente 342, '
    + 'wijk 158, provincie 12, netgebied 4 — en `node scripts/rapport/gebiedsprofielen/cli.mjs '
    + '--dekking14` komt uit op 4 van de 10 soorten. '
    + 'DE ROUTE IS NIEUW EN DE SAMENSTELLING NIET: `wijk` staat terecht in NIET_SAMENSTELBAAR, '
    + 'want een wijk is KLEINER dan een gemeente en komt niet uit een som over gemeenteprofielen. '
    + 'Zij heeft een eigen MEETroute gekregen (`--wijken <gemeentecodes>`), die `gebiedsaggregatie()`, '
    + '`maakGebied()`, `maakGebiedsprofiel()` en `bewaar()` leent en niets nabouwt. '
    + 'DRIE METINGEN DIE DE OUDE REDEN SCHERPER MAKEN, niet zwakker. (1) De reden zei "er is geen '
    + 'goedkope landelijke lijst"; de LIJST is juist goedkoop — vier paginas van samen 5.470.121 B '
    + 'leveren alle 3.423 wijken van jaargang 2025 — en wat kost is de pandtelling PER wijk: '
    + 'gemeten 1.507 panden in 2,2 s voor WK020201. Over 3.423 wijken is dat ruim twee uur, en '
    + 'daarom bouwt de route een BATCH per gemeente (§27: geen automatische massapublicatie). '
    + 'De batch is de 11 gemeenten waar Vibe een eigen project heeft, uit '
    + 'data/bewijs/projecten-geo.json. (2) jaarcode 2026 geeft op die collectie NUL features — de '
    + 'laag heeft die jaargang niet — dus meet `meetWijkjaargang()` de jaargang in plaats van hem '
    + 'uit de klok te nemen; met `new Date().getFullYear()` zou de route stil nul wijken vinden. '
    + '(3) de 110 Amsterdamse wijkcodes van jaargang 2025 dragen LETTERS (WK0363AA…) terwijl '
    + '`STELSELS.CBS_STATCODE` een wijkcode als "WK + zes cijfers" beschrijft; alle 110 worden '
    + 'daarom OVERGESLAGEN met hun reden. Dat is een bevinding in het stelsel en die is NIET hier '
    + 'gerepareerd: welke codes een wijk identificeren is een contract dat de hele repository '
    + 'draagt. Wat hier WEL is gerepareerd, is dat de codevorm de BRON-stopgrens niet meer '
    + 'aftrapt: de eerste run stopte met "5 tellingen op rij mislukt" zonder dat er één verzoek '
    + 'was gedaan',
    { soort: 'TEKST', pad: 'data/gebiedsprofielen/index.json', patroon: '"soort": "wijk"' },
    'scripts/rapport/gebiedsprofielen/test/samenstelling.test.mjs',
  ),

  'G-8abea20e': OPGELOST_11(
    'het gebiedsprofiel voedt de kwalificatielaag — de Commercial-Intelligence-helft die DATA-02 '
    + 'eist en die naast de al gedichte SEO-helft openstond. '
    + 'WAT ER IS GEBOUWD: `profielsignalen()` en `profielvoorkeur()` in '
    + 'scripts/rapport/kwalificatie.mjs leiden uit een profielprojectie DRIETALLIGE signalen af — '
    + 'het aandeel panden van vóór de eerste isolatie-eisen, de zoninstallatiedichtheid per pand, '
    + 'en de congestiestand van §16-10 — en `vragenVoor()` neemt die mee in de VOLGORDE van de '
    + 'vragen. Het register `PROFIELVOORKEUR` noemt per signaal welke vragen het naar voren haalt '
    + 'en waarom. De productieroute staat in '
    + '`scripts/rapport/gebiedsprofielen/cli.mjs --kwalificatie`, naast de bestaande '
    + '`--seo-uitvoer`: zonder aanroeper zou dit dezelfde dode laag zijn die `voorSeo()` een ronde '
    + 'lang was. '
    + 'DE GRENS IS STRUCTUREEL EN NIET ALLEEN BELOOFD: deze laag kan uitsluitend SORTEREN. Zij '
    + 'verandert geen selectie en doet geen uitspraak over een pand; het antwoord komt van de '
    + 'aanvrager. De zoekintentie gaat vóór het profiel, want een klik van de bezoeker is sterker '
    + 'bewijs dan een gemeentelijk gemiddelde. En zonder profiel is de uitkomst ONVERANDERD — daar '
    + 'staat een eigen toets op, over vijf vastgoedtypen en drie intenties. '
    + 'GEMETEN op het bewaarde profiel van GM0202: 60.189 van 93.196 panden van vóór 1992 (65 %), '
    + 'signalen oude_voorraad=true, lage_zondichtheid=true, netcongestie_gemeten=NIET GEMETEN; de '
    + "vraagvolgorde gaat van 'heeft_zonnepanelen → netbeperking → uitbreidingsplannen → "
    + "elektrificatie_wagenpark' naar 'energiekosten_verlagen → netbeperking → heeft_zonnepanelen "
    + "→ meer_eigen_opwek'. Over drie gemeenten verschoof de volgorde 3 van 3 keer. "
    + 'EEN EIGEN DEFECT IS DOOR DE EIGEN METING GEVANGEN: een profiel dat nooit met '
    + '`leesVerrijkt()` is opgehaald draagt `kenmerken: []` MET `kenmerken_gelezen: false`, en '
    + '`kenmerken_waarom_leeg` zegt er letterlijk bij "er is hier niets gelezen". Op die lege LIJST '
    + 'sorteren maakte daarvan een gemeten "geen congestie"; `kenmerken_gelezen` is nu de '
    + 'voorwaarde. '
    + 'REGRESSIEPROEF GEDAAN: met de profielhaak uit `vragenVoor()` en de oude kenmerkenvoorwaarde '
    + 'faalden 2 van de 20 toetsen (18/20); met de reparatie erin 20/20',
    { soort: 'CODE_STRIKT', pad: 'scripts/rapport/kwalificatie.mjs', patroon: 'export function profielvoorkeur' },
    'scripts/rapport/test/kwalificatie-gebiedsprofiel.test.mjs',
  ),

  'G-482f7456': OPGELOST_11(
    'de §23-afwijking op titel- en H1-niveau wordt niet meer VASTGEHOUDEN: de ratel is één keer '
    + 'omlaag gegaan en de reparatie is de inhoud en niet de poort. '
    + 'GEMETEN VOOR EN NA OP 6 DECEMBER 2026, met dezelfde skeletnormalisatie die poort 18 '
    + 'gebruikt, over de 436 '
    + "INDEX-routes: de grootste titelgroep ging van 339 naar 54 en de grootste H1-groep van 343 "
    + 'naar 12. '
    + 'WAARDOOR: de kop van een gemeentepagina rust niet meer op een plaatsnaamslot in een '
    + 'generieke tekst maar op een GEMETEN lokaal feit. Het register staat in '
    + '`scripts/seo/lib/gemeentekop.mjs` — per vorm het feit waarop zij rust — en `genereer.mjs` '
    + 'leest het. Drie feiten, elk met zijn bron: de bedrijfstak met het hoogste locatiequotient '
    + 'uit data/bewijs/bedrijfstakken.json, alleen boven LQ_STERK = 1,25 (gemeten 282 van de 342 '
    + 'gemeenten, verdeeld over zeven takken: industrie 101, bouwnijverheid 41, vastgoed 32, '
    + 'horeca 30, vervoer en opslag 28, zorg 27, handel 23); de netbeheerder uit '
    + 'data/bewijs/netbeheerders.json, alleen bij zekerheid EENDUIDIG (gemeten 311 van 342, tegen '
    + '21 OVERWEGEND en 10 VERDEELD); en het bedrijventerrein met het grootste NETTO oppervlak uit '
    + 'data/bewijs/bedrijventerreinen.json, dat per gemeente vrijwel altijd een eigen naam is. '
    + 'DE POORT HEEFT ZIJN EIGEN TWEEDE REGEL AANGETOOND: hij BLOKKEERDE op de verbetering met '
    + '"de grootste titel-groep is 54 en de erkende stand staat nog op 339. Doen: zet 54 in '
    + 'data/seo/sjabloonuniciteit.json". Die nieuwe stand is daar verwerkt en niet omzeild, met de '
    + 'oude waarden ernaast in `_de_ratel_is_een_keer_omlaag_gegaan`. '
    + 'HET MERKACHTERVOEGSEL IS VOORWAARDELIJK GEWORDEN: een onderscheidend feit kost tekens en '
    + 'Google kapt boven circa 60 af, dus wijkt " | Vibe Energy" waar de titel anders te lang '
    + 'wordt. Gemeten: 1 van de 342 titels komt nog boven 60, en dat is de gemeente "Nuenen, '
    + 'Gerwen en Nederwetten". '
    + 'WAT ER OVERBLIJFT, met zijn grond in het register: 101 gemeenten hebben werkelijk industrie '
    + 'als sterkste tak en delen dus een titelVORM met hun eigen plaatsnaam erin. Een vierde '
    + 'woordas erbij verzinnen om dat getal te verlagen zou de poort dienen en niet de lezer; de '
    + 'volgende echte stap is het commerciële besluit over de regio-as, en dat is van de directie. '
    + 'KETEN EN POORTEN: `node scripts/seo/bouw.mjs --offline` volledig gedraaid met EINDOORDEEL '
    + 'POORT = PASS, en scripts/seo/test/ 453/453 geslaagd',
    { soort: 'CODE_STRIKT', pad: 'scripts/seo/genereer.mjs', patroon: 'kopVoorGemeente' },
    'scripts/seo/test/gemeentekop.test.mjs',
  ),

  'G-2ba3e154': OPGELOST_11(
    'er IS een Search Console-export, en zij is langs de API gehaald met de toegang die al in de '
    + 'bestaande infrastructuur staat. '
    + 'GEMETEN OP 6 DECEMBER 2026: `railway run --service vibe-intel-worker -- node '
    + 'scripts/seo/gsc-import.mjs --api` gaf searchAnalytics.query met dimensions=[page] 414 rijen '
    + 'in ÉÉN vraag, waarvan 392 unieke genormaliseerde URL\'s, over 2025-08-11 tot 2026-12-03 — '
    + 'bladering afgerond, dus VOLLEDIG en geen ONDERGRENS. `gsc_inventaris` in '
    + 'data/seo/historische-urls.json staat daarmee op GEIMPORTEERD met bron API_PRESTATIES in '
    + 'plaats van op NOT_AVAILABLE met 0 URL\'s, en `node scripts/seo/historische-urls.mjs` '
    + "classificeert 633 URL's met hun gemeten zoekprestatie erbij. "
    + 'DE OUDE GROND IS IN HET DATACONTRACT ZELF WEERLEGD en niet alleen hier: `dekking.gsc_api` '
    + 'stond op NOT_AVAILABLE met de reden "geen GSC-credentials lokaal, geen op de vier '
    + 'Railway-services, en geen GSC-API-client in de code". Beide helften zijn onwaar: de client '
    + 'is scripts/seo/analytics/gsc-api.mjs en de sleutel staat als INTEL_GCS_SLEUTEL in de '
    + 'bestaande servicevariabelen. '
    + 'DE CLIENT IS GELEEND EN NIET NAGEBOUWD (§1): de JWT-ondertekening, de bladering en de '
    + 'vormcontrole komen uit die module; `haalViaApi()` zet de rijen in dezelfde rijvorm die '
    + '`leesExport()` levert, zodat er ÉÉN weg naar het datacontract blijft en geen tweede '
    + 'schrijver. De CSV-weg staat onveranderd en blijft de enige weg naar de '
    + 'INDEXERINGSredenen — dat staat als `wat_dit_niet_is` IN de inventaris, want '
    + 'searchAnalytics.query levert zoekdata en geen dekkingsrapportage, en de 7.728 komen hier '
    + 'dus niet uit. '
    + 'TWEE VORMFOUTEN ZIJN GEMETEN EN NIET AANGENOMEN, en beide staan als eigen toets vast: '
    + '`vraagToken()` geeft `{status, token, heeft_token, fout}` en GEEN `ok`, waardoor de eerste '
    + 'versie "de token-uitgifte weigerde: HTTP 200" meldde op een GESLAAGDE uitgifte; en '
    + '`periode()` geeft `startDate`/`endDate` en niet `start`/`eind`, waarop de API antwoordde met '
    + '"startDate field is required." '
    + 'ER STAAT GEEN SLEUTELWAARDE EN GEEN TOKEN in de uitvoer, in het datacontract of in de '
    + 'toets — daar staat een eigen assertie op (§18), en de toets ondertekent met een '
    + 'WEGWERPsleutelpaar dat hij zelf genereert. '
    + 'Gedraaid: scripts/seo/test/ 453/453 geslaagd, waarvan 14 nieuw',
    { soort: 'CODE_STRIKT', pad: 'scripts/seo/gsc-import.mjs', patroon: 'export async function haalViaApi' },
    'scripts/seo/test/gsc-import-api.test.mjs',
  ),

  /* ── extern geblokkeerd: een bevoegd besluit ontbreekt aantoonbaar ─────── */
  'G-bb39b86f': {
    klasse: 'EXTERN_GEBLOKKEERD',
    grondsoort: 'CODEMETING',
    commit: null,
    toets: 'scripts/seo/analytics/test/int05-gsc-monitoring.test.mjs',
    grond:
      'ÉÉN IMPLEMENTATIE WAAR BEIDE LAGEN UIT LEZEN KAN NIET ZONDER EEN BESLUIT DAT HIER NIET '
      + 'GENOMEN MAG WORDEN, en dat is op 6 december 2026 gemeten en niet aangenomen. '
      + '`intelligence/deploy/railway.md:49` zegt het letterlijk: alle drie de Node-services '
      + '(vibe-intel-api, vibe-intel-worker, vibe-intel-planner) bouwen met '
      + '`rootDirectory: intelligence`. `scripts/` zit dus NIET in die containers, en een import '
      + 'van `intelligence/src/**` naar `../../scripts/**` werpt daar ERR_MODULE_NOT_FOUND. '
      + 'GEMETEN BEVESTIGING: nul bestanden onder `intelligence/src` steken die grens over, en de '
      + 'enige overstap in de hele repository staat in `intelligence/test/generatorbrug.ts` — een '
      + 'toetsbestand dat nooit wordt uitgerold, en dat in zijn eigen koptekst uitlegt dat de grens '
      + 'daar met een handgeschreven contract wordt overgestoken omdat TypeScript een losse .mjs '
      + 'niet kan typeren. '
      + 'DAARMEE BLIJVEN ER DRIE WEGEN, en elk vraagt een bevoegd besluit: de afhankelijkheid '
      + 'OMKEREN zodat de repo-scripts uit het intelligence-deployable lezen (een fundamentele '
      + 'architectuurwijziging tussen twee deployables, en §1 verbiedt die hier), de client als '
      + 'gedeeld PAKKET uitgeven (een nieuwe afhankelijkheid en een bouwstap), of '
      + '`rootDirectory` op drie Railway-services wijzigen (productiebevoegdheid, §4 en §38). '
      + '§11 noemt een ontbrekend bevoegd besluit uitdrukkelijk als grond voor deze eindstand; dit '
      + 'is er een, en het is géén eigendomsgrens die met een andere pakketindeling zou verdwijnen. '
      + 'WAT ER WEL IS GEMETEN EN WAT ER AL VAST STAAT: de mjs-laag werkt end-to-end — in deze '
      + 'ronde gebruikt voor een echte export (HTTP 200, 414 rijen, 392 URL\'s) — en het verschil '
      + 'tussen de twee hosts kan niet ongemerkt groeien: `BASIS` in '
      + 'scripts/seo/analytics/gsc-api.mjs noemt de tweede host MET bestand en regel '
      + '(intelligence/src/analytics/gsc.ts:113-114), en '
      + 'scripts/seo/analytics/test/int05-gsc-monitoring.test.mjs wordt rood zodra die verwijzing '
      + 'onwaar wordt. '
      + 'WAT DE BLOKKADE OPHEFT, in één handeling: een besluit over WELKE van de drie wegen, '
      + 'waarna het samenvoegen van de tokenuitgifte, de propertyontdekking, de query en de '
      + 'veldnamen in één module valt — ongeveer vijf functies aan weerszijden, met de twee '
      + 'migraties van het TypeScript-schema erin meegenomen',
    sonde: { soort: 'BESTAAT', pad: 'intelligence/src/analytics/gsc.ts' },
  },
};

/* ============================================================================
   DE DRIE DIE GEEN SONDE HADDEN, EN NU WEL
   ----------------------------------------------------------------------------
   Vijf van de 47 droegen helemaal geen sonde: hun grond kwam uit de terugmelding
   van ronde 3 en was door niemand nagemeten. Dat is een classificatie in proza,
   en precies wat `verantwoording.mjs` in zijn eigen koptekst verbiedt.

   Twee van die vijf bleken bij meting van klasse te veranderen (G-7ec0f64f en
   G-49693421, hierboven). De drie andere staan nog open — en krijgen hier de
   meting die eronder hoorde, zodat een volgende ronde niet opnieuw een tekst
   hoeft te vertrouwen.

   GEEN VAN DE DRIE SONDES PINT EEN AANTAL, en bij één is dat met reden:
   G-482f7456 gaat over een ratel die op 339 staat. De sonde meet dat de RATEL
   BESTAAT en niet dat hij op 339 staat — zodra iemand de titels werkelijk
   ontdubbelt zakt dat getal, en een sonde op `= 339` zou dan rood worden op de
   reparatie die zij moet bewaken. Dat is in deze repository acht keer gebeurd.
   ========================================================================== */

/**
 * De vijf gaten van de 47 die hun grond uit de TERUGMELDKETEN hadden.
 *
 * Zij zijn te herkennen aan het ontbreken van een sonde: `BELEGD()` in
 * `verantwoording.mjs` zet `grondsoort` op TERUGMELDKETEN zodra er geen sonde
 * is, juist omdat die twee gronden niet dezelfde stevigheid hebben.
 *
 * ALLE VIJF VERLATEN DIE KETEN IN DEZE RONDE: twee bleken bij meting van klasse
 * te veranderen en drie krijgen een sonde. Deze lijst staat er omdat
 * `test/nameting.test.mjs` de boekhouding van de terugmeldketen bijhoudt — 209
 * regels vóór de nameting — en die som alleen klopt als te zien is WIE haar
 * heeft verlaten en waarom. Een getal bijstellen zou de controle zinloos maken;
 * de regels noemen is de meting.
 */
export const UIT_DE_TERUGMELDKETEN = Object.freeze([
  'G-7ec0f64f', 'G-28c7f5da', 'G-49693421', 'G-482f7456', 'G-fe1d023f',
]);

export const SONDE_ERBIJ = {
  'G-28c7f5da': {
    sonde: { soort: 'AFWEZIG_IN_TEKST', pad: 'data/gebiedsprofielen/index.json', patroon: '"soort": "wijk"' },
    bijstelling: 'de grond noemt "1 van de 10 entiteitssoorten" en dat is op 5 december 2026 '
      + 'onjuist geworden, in twee richtingen. De SOORTENtabel dekt er inmiddels tien van de tien: '
      + '`scripts/rapport/gebieden/stelsels.mjs` draagt elf soorten en `SOORTEN_FC14` laat er geen '
      + 'enkele van de tien ongedekt. De vooraf berekende PROFIELEN bestaan voor drie soorten, niet '
      + 'voor één: data/gebiedsprofielen draagt gemeente (342), provincie (12) en netgebied (4), '
      + 'samen 358 in de index. Het gat staat dus nog, met een kleinere rest dan zijn tekst zegt — '
      + 'en de sonde meet de eerstvolgende ontbrekende soort in plaats van een telling',
  },
  'G-482f7456': {
    sonde: { soort: 'CODE', pad: 'scripts/seo/audit.mjs', patroon: 'MAX_TITEL_SKELETTEN' },
    bijstelling: 'de ratel staat er nog: `scripts/seo/audit.mjs` draagt MAX_TITEL_SKELETTEN en '
      + 'MAX_H1_SKELETTEN als TOLERANTIE in plaats van als eis, en blokkeert alleen wat er '
      + 'bovenuit komt. Daarmee blijft de §23-afwijking gehouden en niet opgelost',
  },
  'G-fe1d023f': {
    sonde: { soort: 'AFWEZIG_IN_CODE', pad: 'scripts/seo/pseo/pilot.mjs', patroon: "from '[^']*audit\\.mjs'" },
    bijstelling: 'gemeten op 5 december 2026: `scripts/seo/pseo/pilot.mjs` importeert '
      + 'scripts/seo/audit.mjs niet en haalt zijn POORTEN uit het eigen ./besluit.mjs. De eigen '
      + 'poorten staan dus nog NAAST de bestaande publicatiepoorten in plaats van erop, en §24 '
      + 'vraagt letterlijk de bestaande poorten te gebruiken',
  },

  /* ==========================================================================
     PAKKET `ingangen` — de twee die OPEN blijven, met wat er nog nodig is
     --------------------------------------------------------------------------
     Beide gaten houden hun klasse. Wat hier bij komt is de helft die op
     5 december 2026 in commit ac08b0c0 WEL is gebouwd, en de precieze rest —
     zodat de volgende lezer niet opnieuw hoeft vast te stellen waar de scheiding
     ligt. Geen van beide rest is "nog niet gebouwd": de ene is een bestand
     buiten dit pakket, de andere is een WAARDE die niemand mag verzinnen.
     ======================================================================== */

  'G-4ceabb9d': {
    /* DE SONDE BLIJFT OP DE ARTEFACTEN STAAN, en dat is met opzet. De
       CODEketen is compleet, maar het gat zoals het is opgeschreven gaat over
       de uitgeleverde pagina's; die sonde vervangen door een codemeting zou
       de regel groen maken op werk dat de meting niet dekt. */
    sonde: { soort: 'AFWEZIG_IN_ARTEFACTEN', patroon: 'campagne=' },
    bijstelling: 'DE CODEKETEN IS IN DIT PAKKET AFGEMAAKT EN GEMETEN, de artefacten niet. '
      + 'Gemeten gebrek: `valideer()` accepteerde `campagne`, `opslag.schoonAanvraag()` bewaarde '
      + 'hem en `naarLead()` droeg hem — maar `aanvraag/aanvraag.js` las de sleutel niet uit de '
      + 'querystring en stuurde hem dus nooit mee. Wie uit een advertentie of een nieuwsbrief kwam, '
      + 'verloor zijn herkomst bij het formulier. De reis leest hem nu, keurt hem op dezelfde vorm '
      + 'als de route (zodat een waarde die daar stil zou wegvallen hier al afvalt) en stuurt hem '
      + 'mee; de vijf schakels URL → body → route → bewaarde aanvraag → lead staan achter elkaar in '
      + 'api/test/portefeuille-aanvraag.test.mjs. '
      + 'WAT ER OVERBLIJFT IS GEEN CODE MAAR EEN WAARDE. De generator kan `campagne=` al in elke '
      + 'conversielink zetten: `scripts/seo/integreer-conversie.mjs` draagt de vlag `--campagne` en '
      + 'geeft die door aan `conversieVoor()`. Hij is nooit met een waarde aangeroepen, en dat is '
      + 'juist: er is geen campagneregister, conversie.mjs schrijft zelf op dat een campagne "nooit '
      + 'wordt verzonnen", en §28 verbiedt het verzinnen van verkeersgegevens. Een campagnenaam in '
      + '423 statische pagina\'s zetten zonder lopende campagne zou dus een verzinsel publiceren. '
      + 'NODIG OM DE SONDE TE SLUITEN: één campagnenaam uit een werkelijk lopende uitgave, en dan '
      + '`node scripts/seo/integreer-conversie.mjs --campagne <naam>`. Dat bestand valt onder '
      + 'scripts/seo/** en daarmee buiten dit pakket',
  },

  'G-daef74dd': {
    sonde: { soort: 'CODE', pad: 'scripts/seo/integreer-conversie.mjs', patroon: 'laatsteKnop' },
    bijstelling: 'NAGEMETEN OP 5 DECEMBER 2026 EN DE PLAATS IS SCHERPER DAN DE GROND ZEI. '
      + '`laatsteKnop()` wordt op twee plekken aangeroepen: in de terugdraaipas en — dat is de '
      + 'plek die telt — in de AANSLUITpas, waar zij de enige knop kiest die een conversieweg '
      + 'krijgt. Daardoor blijft een eerdere primaire knop hoger op de pagina naar /energieadvies '
      + 'of /contact wijzen, en §21 vraagt beoordeling van de primaire ÉN de secundaire CTA. '
      + 'WAAROM HET HIER NIET IS GEDAAN: `scripts/seo/**` staat uitdrukkelijk buiten het pakket '
      + '`ingangen`. Het is dus geen externe blokkade en geen omvangskwestie — het is een '
      + 'eigendomsgrens, en daarom blijft deze regel ZELF_UITVOERBAAR_OPEN in plaats van '
      + 'EXTERN_GEBLOKKEERD. '
      + 'DAT DE BROWSERACCEPTATIE DE EIS AL DRAAGT, maakt de reparatie meetbaar zodra zij komt: '
      + '`scripts/browsertest-paginareis.mjs` meldt per reis "de gevolgde knop is de EERSTE in '
      + 'documentorde, niet de laatste" en keurt daarnaast ELKE conversieknop op de '
      + 'contextparameters. Een pas die alle primaire knoppen aansluit, wordt daar dus zichtbaar en '
      + 'niet alleen in deze tekst',
  },
};

/* ============================================================================
   DE GATEN BUITEN DE 47 DIE HIER TOCH EEN EINDSTAND KRIJGEN — MET REDEN
   ----------------------------------------------------------------------------
   WAAROM DEZE LIJST ER IS. De controle `buiten_de_overdracht` eiste dat elke
   regel in `HERCLASSIFICATIE` op de overdracht van 47 stond. Die eis was juist
   zolang deze module uitsluitend over die 47 ging. Zij is dat niet meer: §11
   staat ZELF_UITVOERBAAR_OPEN als eindstand niet toe, en die klasse is BREDER
   dan de 47 — `verantwoording.mjs` meldt zelf dat twee clusters eerder bij geen
   pakket vielen en in een eerdere ronde alsnog zijn gebouwd (G-88b54e9d en
   G-87cb2fd4). Een gat dat nooit is overgedragen maar wél op
   ZELF_UITVOERBAAR_OPEN staat, moet dus ook ergens op een van de vier landen —
   anders verplaatst het probleem zich van de 47 naar de rest.

   DE CONTROLE BLIJFT STAAN EN WORDT NIET VERZWAKT. Zij blijft rood op een
   herclassificatie die NIET is aangemeld; wat hier staat, is per id aangemeld
   MET de reden waarom het buiten de overdracht viel. Een id hier zetten is dus
   een uitspraak die iemand heeft opgeschreven, en geen uitzondering die stil
   door de controle glipt. ER STAAT GEEN AANTAL: de lijst noemt namen, en de
   telling komt uit de lijst.
   ========================================================================== */
export const BUITEN_DE_OVERDRACHT_MET_REDEN = Object.freeze({
  'G-2ba3e154': 'dit gat stond in het register op `zelfstandig: false` en droeg soort '
    + 'EXTERNE_TOEGANG, dus is het bij de oplevering niet aan een pakket OVERGEDRAGEN maar als '
    + 'externe afhankelijkheid afgevoerd. Die grond is op 5 december 2026 weerlegd — de '
    + 'GSC-toegang bestaat en staat gemeten in data/infrastructuur/railway-productie.json — '
    + 'waarna de regel op ZELF_UITVOERBAAR_OPEN kwam. Die stand staat §11 niet toe, en de regel '
    + 'is in deze ronde gedicht met een echte export. Hem buiten deze module houden zou betekenen '
    + 'dat een gedicht gat op een verboden eindstand blijft staan',
});

/* ============================================================================
   DE 47, ALS GEMETEN INVOER
   ----------------------------------------------------------------------------
   Deze lijst is de uitkomst van de vorige oplevering en wordt hier als DATA
   gedragen, niet uit `verantwoording.mjs` opgehaald. Dat is met opzet: die
   module importeert dit bestand, dus zou de andere richting een kring maken.
   Dat de twee lijsten gelijk zijn, is daarom een EIGENSCHAP die aan de kant van
   `verantwoording.mjs` wordt getoetst — `niet_gereconcilieerd` en
   `buiten_de_overdracht` worden rood zodra zij uit elkaar lopen.
   ========================================================================== */

export const BELEGD_BIJ_OPLEVERING = Object.freeze([
  'G-03325e4d', 'G-0f9bad77', 'G-1259d19d', 'G-13b4726d', 'G-13e0d5a5', 'G-1940069e',
  'G-28c7f5da', 'G-2a00ccd8', 'G-2ba05633', 'G-302df785', 'G-384d9d78', 'G-45e6ee0e',
  'G-482f7456', 'G-49693421', 'G-4ceabb9d', 'G-577352c5', 'G-634882c2', 'G-7ec0f64f',
  'G-812de74b', 'G-8585b073', 'G-87978fa9', 'G-8abea20e', 'G-94df4e71', 'G-980d850b',
  'G-99a36e74', 'G-9a4d5554', 'G-9630a74b', 'G-9bb11325', 'G-a1e5df68', 'G-a95b40d7',
  'G-acb771cd', 'G-b1b4f005', 'G-bb39b86f', 'G-bba68675', 'G-bcde8858', 'G-c37d9474',
  'G-d28d3bd4', 'G-d66f1eae', 'G-d9b84a50', 'G-daef74dd', 'G-e24bb945', 'G-e5e7a550',
  'G-ed3998b7', 'G-f5af85e1', 'G-f8af5d27', 'G-f8e45687', 'G-fe1d023f',
]);

/**
 * De grond waarop een overdracht WORDT OPGEHEVEN zonder dat het werk is gedaan.
 *
 * Eén afgeleide zin per gat, met de pakketnaam erin, en geen tweede tabel met
 * 39 keer hetzelfde in andere woorden. Dat is geen bezuiniging op de
 * verantwoording: de INHOUDELIJKE grond van zo'n gat staat al in zijn eigen
 * regel in `verantwoording.mjs`, met zijn eigen sonde eronder, en die blijft
 * daar staan. Wat hier bijkomt is uitsluitend waarom BELEGD niet langer de
 * uitkomst mag zijn.
 */
export function grondVanOpheffing(pakket) {
  return `het pakket ${pakket} is samengevoegd, dus is er geen pakket meer dat dit gat bezit — `
    + 'de overdracht is daarmee opgeheven zoals §11 eist. De eigen sonde van deze regel is in deze '
    + 'sessie opnieuw uitgevoerd en meet het gebrek nog, dus is de functionaliteit niet geleverd '
    + '(§11 stap 4). Het gat is zelfstandig uitvoerbaar en staat open; het als opgelost of als niet '
    + 'van toepassing wegschrijven zou de administratieve afsluiting zijn die §1 verbiedt';
}

/* ============================================================================
   DE HERCONTROLE VAN DE 22 EXTERNE GATEN — §11, LAATSTE REGEL
   ----------------------------------------------------------------------------
   §11 vraagt de 22 opnieuw te controleren *"op toegestane alternatieven en
   bestaande toegang"*. Dat is niet voor alle 22 dezelfde vraag, en ze door één
   sleutelmeting halen zou een geloofwaardig fout antwoord geven — de vorm die
   in deze repository vijf keer een valse uitslag heeft opgeleverd.

   VIER SOORTEN BLOKKADE, en alleen bij de eerste zegt `process.env` iets:

     SLEUTEL      een ontbrekende sleutel of accounttoegang. HIER is de meting
                  van §6 van toepassing: staat de sleutel al in de omgeving of
                  in een bestaande toegestane configuratie, dan is het gat niet
                  extern meer.
     JURIDISCH    een ontbrekende toestemming. Een sleutel geeft geen
                  toestemming, dus is een sleutelmeting hier een categoriefout.
                  De stand is NIET GEMETEN langs deze weg — niet "ontbreekt".
     STRUCTUREEL  de bron antwoordt niet of staat achter een WAF. Geen sleutel
                  in het spel.
     BESLUIT      een keuze die alleen de directie kan maken.

   DE UITKOMST VAN DE METING, op 5 december 2026 in deze werkboom: geen van de
   gemeten sleutelnamen staat in de omgeving, en `node scripts/activeer.mjs`
   komt uit op 0 diensten met een volledige configuratie tegen 6 met een
   ontbrekende sleutel. De zes SLEUTEL-blokkades staan dus alle zes nog. Dat is
   een gemeten uitkomst en geen aanname — en zij kan omslaan: zet iemand de
   sleutel, dan wordt de sonde van die regel onwaar en meldt de poort hem als
   tegenstrijdig.

   WAT HIER UITDRUKKELIJK NIET GEBEURT. De twee BESLUIT-gaten raken A1, en DEEL
   A van deze opdracht neemt A1. Of §3 die twee posten laat vervallen is een
   uitspraak over een directiebesluit en niet over code; zij staan daarom met
   `besluit_nu_genomen_in` gemarkeerd en ONGEWIJZIGD, zodat het pakket dat DEEL
   A bezit erover beslist. Zelf herclassificeren zou hier een gok als meting
   laten lezen.
   ========================================================================== */

export const BLOKKADESOORTEN = Object.freeze({
  SLEUTEL: { sleutel: 'SLEUTEL', meet_de_omgeving: true },
  JURIDISCH: { sleutel: 'JURIDISCH', meet_de_omgeving: false },
  STRUCTUREEL: { sleutel: 'STRUCTUREEL', meet_de_omgeving: false },
  BESLUIT: { sleutel: 'BESLUIT', meet_de_omgeving: false },
});

export const EXTERN_HERCONTROLE = {
  /* ── de zes waar §6 werkelijk iets te zeggen heeft ─────────────────────── */
  'G-6c382d4b': { soort: 'SLEUTEL', variabelen: ['RAPPORT_EP_ONLINE_SLEUTEL'] },
  'G-af4edfb2': { soort: 'SLEUTEL', variabelen: ['RESEND_API_KEY'] },
  'G-928e2b06': {
    /* DE NAMEN ZIJN GEMETEN EN NIET GERADEN, en de eerste poging was fout. Ik
       schreef hier `CRM_LEAD_URL` en `CRM_API_SLEUTEL` op; gemeten in
       api/adapters/crm.js staan er `LEAD_EINDPUNT`, `LEAD_STATUS_EINDPUNT`,
       `LEAD_SITE`, `LEAD_QA_HEADER`, `CRM_MODUS` en `PUBLIEKE_BASIS`. Met de
       geraden namen had deze sonde "blokkade staat" gemeld op twee variabelen
       die niemand ooit zet — een geloofwaardig fout antwoord, en precies de
       val die in deze repository vijf keer een veldnaam heeft gekost. */
    soort: 'SLEUTEL',
    variabelen: ['LEAD_EINDPUNT', 'LEAD_STATUS_EINDPUNT'],
    alternatief: 'de testadapter van api/adapters/crm.js is de voorgeschreven werkwijze zolang '
      + 'CRM_MODUS niet op live mag; dat is een toegestaan alternatief voor de keten, niet voor de '
      + 'lees- en verwijderroutes die dit gat vraagt',
  },
  'G-2ba3e154': { soort: 'SLEUTEL', variabelen: ['INTEL_GSC_CLIENT_EMAIL', 'INTEL_GSC_PRIVATE_KEY', 'INTEL_GSC_SITE_URL'] },
  'G-d573064f': { soort: 'SLEUTEL', variabelen: ['INTEL_GA4_PROPERTY_ID', 'INTEL_GA4_CLIENT_EMAIL', 'INTEL_GA4_PRIVATE_KEY'] },
  'G-482ef1a1': {
    soort: 'SLEUTEL',
    variabelen: ['CRM_MODUS'],
    omgekeerd: true,
    alternatief: 'deze variabele MAG niet op live staan. De meting is hier dus omgekeerd: de '
      + 'blokkade staat zolang hij NIET gezet is, en zou hij gezet zijn dan is dat een overtreding '
      + 'en geen opgeheven blokkade',
  },

  /* ── de rotatie: geen sleutel maar een bevoegdheid ─────────────────────── */
  'G-85313b6c': {
    soort: 'BESLUIT',
    variabelen: [],
    grond: 'de oude sleutel intrekken vraagt productiebevoegdheid; het runbook '
      + '(scripts/release/rotatie.mjs) bestaat en de handeling is uitgesloten. §37C noemt dit '
      + 'letterlijk als geldige stopgrond',
  },

  /* ── tien juridische: een sleutel geeft geen toestemming ───────────────── */
  'G-fa98f951': { soort: 'JURIDISCH', variabelen: [] },
  'G-73f10fd4': { soort: 'JURIDISCH', variabelen: [] },
  'G-e5dbf0c4': { soort: 'JURIDISCH', variabelen: [] },
  'G-83154abb': { soort: 'JURIDISCH', variabelen: [] },
  'G-916e0009': { soort: 'JURIDISCH', variabelen: [] },
  'G-88ac259d': { soort: 'JURIDISCH', variabelen: [] },
  'G-ef0cf441': { soort: 'JURIDISCH', variabelen: [] },
  'G-47eebacd': { soort: 'JURIDISCH', variabelen: [] },
  'G-a1ef9e4d': { soort: 'JURIDISCH', variabelen: [] },
  'G-b56f2cc8': { soort: 'JURIDISCH', variabelen: [] },

  /* ── drie structureel onbereikbaar ─────────────────────────────────────── */
  'G-ed41bc5e': { soort: 'STRUCTUREEL', variabelen: [] },
  'G-0a8beace': { soort: 'STRUCTUREEL', variabelen: [] },
  'G-b1341325': { soort: 'STRUCTUREEL', variabelen: [] },

  /* ── twee besluiten, en DEEL A neemt A1 ────────────────────────────────── */
  'G-fa3833fe': {
    soort: 'BESLUIT',
    variabelen: [],
    besluit_nu_genomen_in: '§3 A1',
    grond: '§3 kiest projectspecifieke prijzen en verbiedt het publiceren van interne prijsstaffels '
      + 'en het introduceren van onbevestigde landelijke standaardprijzen. Of de zestien posten op '
      + 'ONTBREEKT daarmee VERVALLEN of juist als "goedgekeurde interne calculatieparameters" van '
      + '§3 niveau 3 moeten worden vastgesteld, is een uitspraak over dat besluit. Dit pakket meet '
      + 'gaten; het pakket dat DEEL A bezit beslist dit',
  },
  'G-a31824b2': {
    soort: 'BESLUIT',
    variabelen: [],
    besluit_nu_genomen_in: '§5 A3',
    grond: 'de 349 hero-CTA\'s van de regio-as naar /aanvraag verleggen is een commercieel besluit '
      + 'over de conversieroute van een hele as. §5 vraagt per pagina "een contextspecifieke '
      + 'commerciële vervolgstap" en verbiedt massale publicatie van dunne pagina\'s, wat op die '
      + 'as raakt; de routekeuze zelf staat er niet in. Ongewijzigd, met de verwijzing erbij',
  },
};

/* ============================================================================
   DE AFLEIDING — DE ZES STAPPEN VAN §11, PER GAT
   ========================================================================== */

/** Draait een sonde van deze module. Alleen voor de eigen afdruk en toets. */
export function draaiEigenSonde(sonde, omgeving = process.env) {
  if (!sonde) return null;
  const fn = SONDESOORTEN_EXTRA_11[sonde.soort];
  if (!fn) return undefined; /* `undefined` = deze module kent de soort niet */
  try { return fn({ ...sonde, omgeving }); } catch { return null; }
}

/**
 * De zes stappen die §11 opsomt, per gat, met een drietallige uitslag per stap.
 *
 * `functionaliteit` is de stap waar dit misgaat en zij is AFGELEID uit de
 * klasse én de sonde, niet uit de sonde alleen. De sondeconventie zegt `true` =
 * de regel staat nog; voor een AANTOONBAAR_OPGELOST betekent dat WERKT en voor
 * een open regel juist WERKT_NIET. Eén van die twee lezingen weglaten zou de
 * helft van de 47 omdraaien.
 */
export function stappen({ gat, klasse, pakket, sonde, sonde_uitslag, toets, dubbel_met }) {
  const g = REGISTER.gaten.find((x) => x.id === gat) ?? null;
  const padBestaat = sonde && sonde.pad ? existsSync(resolve(WORTEL, sonde.pad)) : null;

  let functionaliteit = 'NIET_GEMETEN';
  if (sonde_uitslag !== null && sonde_uitslag !== undefined) {
    const positief = klasse === 'AANTOONBAAR_OPGELOST';
    functionaliteit = (positief ? sonde_uitslag : !sonde_uitslag) ? 'WERKT' : 'WERKT_NIET';
  }

  return {
    /* 1 · de oorspronkelijke requirement */
    requirement: g ? g.requirements : null,
    /* 2 · het implementatiepakket waaraan hij was overgedragen */
    pakket: pakket ?? null,
    /* 3 · is de wijziging geïntegreerd? Gemeten aan het bestand waarin de
       meting kijkt: bestaat het in deze boom, dan is er iets om te meten. */
    geintegreerd: padBestaat,
    /* 4 · werkt de functionaliteit? */
    functionaliteit,
    /* 5 · het acceptatiebewijs, en of het bestaat */
    acceptatiebewijs: toets ?? null,
    acceptatiebewijs_bestaat: toets ? existsSync(resolve(WORTEL, toets)) : null,
    /* 6 · is er in DIT pakket iets hersteld? Nee, en dat hoort er te staan. */
    hersteld_in_dit_pakket: false,
    verwijzing: dubbel_met ?? null,
  };
}

export function reconcilieer({ omgeving = process.env } = {}) {
  const extern = Object.entries(EXTERN_HERCONTROLE).map(([gat, r]) => {
    const soort = BLOKKADESOORTEN[r.soort] ?? null;
    const sonde = r.variabelen.length ? { soort: 'SLEUTEL_ONTBREEKT', variabelen: r.variabelen } : null;
    const gemeten = draaiEigenSonde(sonde, omgeving);
    /* DE OMGEKEERDE LEZING STAAT APART. Bij G-482ef1a1 is "de variabele staat
       er niet" juist de blokkade die moet blijven staan; bij de andere vijf is
       het de blokkade die kan vervallen. Dezelfde meting, twee betekenissen —
       en zij door elkaar halen zou een overtreding als vooruitgang laten lezen. */
    let stand;
    if (gemeten === null || gemeten === undefined) stand = 'NIET_GEMETEN_LANGS_DEZE_WEG';
    else if (r.omgekeerd) stand = gemeten ? 'BLOKKADE_STAAT' : 'OVERTREDING_GEMETEN';
    else stand = gemeten ? 'BLOKKADE_STAAT' : 'TOEGANG_BESTAAT_AL';
    return {
      gat,
      soort: r.soort,
      meet_de_omgeving: soort ? soort.meet_de_omgeving : null,
      aantal_variabelen: r.variabelen.length,
      stand,
      ...(r.alternatief ? { alternatief: r.alternatief } : {}),
      ...(r.besluit_nu_genomen_in ? { besluit_nu_genomen_in: r.besluit_nu_genomen_in } : {}),
    };
  });

  const herclassificeerd = Object.entries(HERCLASSIFICATIE).map(([gat, r]) => ({ gat, naar: r.klasse }));

  const perStand = Object.create(null);
  for (const r of extern) perStand[r.stand] = (perStand[r.stand] || 0) + 1;
  const perSoort = Object.create(null);
  for (const r of extern) perSoort[r.soort] = (perSoort[r.soort] || 0) + 1;

  /* ── de controles die DEZE module verouderd maken ──────────────────────── */

  /* Een herclassificatie naar een stand die §11 niet kent, zou het hele punt
     van deze module ongedaan maken. */
  const geen_eindstand = herclassificeerd
    .filter((r) => !isEindstand(r.naar))
    .map((r) => `${r.gat} → ${r.naar}`);

  /* Een herclassificatie van een gat dat niet was overgedragen, en NIET met
     reden is aangemeld. Zie `BUITEN_DE_OVERDRACHT_MET_REDEN` voor waarom die
     uitzondering bestaat en waarom zij geen gat in de controle maakt. */
  const magBuiten = (g) => BELEGD_BIJ_OPLEVERING.includes(g)
    || Object.hasOwn(BUITEN_DE_OVERDRACHT_MET_REDEN, g);
  const buiten_de_overdracht = [
    ...Object.keys(HERCLASSIFICATIE).filter((g) => !magBuiten(g))
      .map((g) => `${g} is geherclassificeerd en stond niet op de overdracht`),
    ...Object.keys(SONDE_ERBIJ).filter((g) => !magBuiten(g))
      .map((g) => `${g} krijgt een sonde en stond niet op de overdracht`),
  ];

  /* Een id dat in het gatenregister niet bestaat. */
  const alleIds = new Set(REGISTER.gaten.map((g) => g.id));
  const onbekend_gat = [
    ...BELEGD_BIJ_OPLEVERING, ...Object.keys(EXTERN_HERCONTROLE),
  ].filter((g) => !alleIds.has(g));

  /* Een DUBBEL zonder verwijzing is wat §11 uitdrukkelijk niet toestaat. */
  const dubbel_zonder_verwijzing = Object.entries(HERCLASSIFICATIE)
    .filter(([, r]) => r.klasse === 'DUBBEL' && !alleIds.has(r.dubbel_met))
    .map(([g, r]) => `${g} → ${r.dubbel_met ?? 'GEEN'}`);

  /* Een sleutelmeting op een blokkade die geen sleutel heeft, of omgekeerd. */
  const soortdrift = extern
    .filter((r) => (r.aantal_variabelen > 0) !== (BLOKKADESOORTEN[r.soort]?.meet_de_omgeving === true))
    .map((r) => `${r.gat}: soort ${r.soort} met ${r.aantal_variabelen} variabele(n)`);

  /* Een blokkade die bij meting is VERVALLEN hoort niet stil extern te blijven
     heten. Dit is de lijst die §11 wil zien, en op 5 december is zij leeg. */
  const toegang_bestaat_al = extern
    .filter((r) => r.stand === 'TOEGANG_BESTAAT_AL')
    .map((r) => `${r.gat} — de sleutel staat in de omgeving; dit gat is niet extern meer`);

  /* En de andere kant: een variabele die gezet is terwijl zij dat niet mag. */
  const overtreding = extern
    .filter((r) => r.stand === 'OVERTREDING_GEMETEN')
    .map((r) => `${r.gat} — een variabele staat gezet die niet gezet mag worden`);

  return {
    overgedragen: BELEGD_BIJ_OPLEVERING.length,
    herclassificeerd: herclassificeerd.length,
    sonde_erbij: Object.keys(SONDE_ERBIJ).length,
    naar_eindstand: herclassificeerd.filter((r) => isEindstand(r.naar)).length,
    extern_hercontroleerd: extern.length,
    per_blokkadesoort: perSoort,
    per_stand: perStand,
    eindstanden_11: Object.keys(EINDSTANDEN_11),
    geen_eindstand,
    buiten_de_overdracht,
    onbekend_gat,
    dubbel_zonder_verwijzing,
    soortdrift,
    toegang_bestaat_al,
    overtreding,
    extern,
    rijen: Object.entries(HERCLASSIFICATIE).map(([gat, r]) => ({ gat, ...r })),
  };
}

export const FOUTLIJSTEN = Object.freeze([
  'geen_eindstand', 'buiten_de_overdracht', 'onbekend_gat',
  'dubbel_zonder_verwijzing', 'soortdrift', 'toegang_bestaat_al', 'overtreding',
]);

export function verouderd(uitslag) {
  return FOUTLIJSTEN.some((k) => (uitslag[k] ?? []).length > 0);
}

/* ───────────────────────────────── stand ───────────────────────────────── */

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const u = reconcilieer();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(u, null, 2));
  } else {
    console.log(`§11 · ${u.overgedragen} overgedragen gaten, ${u.herclassificeerd} van klasse `
      + `veranderd op een meting van deze sessie\n`);
    console.log('DE VIER EINDSTANDEN DIE §11 TOESTAAT');
    for (const [k, wat] of Object.entries(EINDSTANDEN_11)) console.log(`  ${k.padEnd(22)} ${wat}`);
    console.log('\nHERCLASSIFICEERD — met de stappen die DIT bestand kan meten');
    /* STAP 4 STAAT HIER NIET, en dat is geen weglating maar een grens. De
       sondesoorten CODE, CODE_STRIKT, TEKST en de rest horen bij
       `../verantwoording.mjs`, en die module importeert deze — de andere
       richting zou een kring maken. Stap 4 wordt daar dus uitgevoerd, voor alle
       303 regels tegelijk, en niet hier half nagebouwd. Een tweede
       implementatie naast een bestaande wordt de zwakste. */
    for (const r of u.rijen) {
      const s = stappen({ ...r, sonde_uitslag: undefined });
      const bewijs = s.acceptatiebewijs
        ? `${s.acceptatiebewijs}${s.acceptatiebewijs_bestaat ? '' : '  ← BESTAAT NIET'}`
        : 'de sonde zelf';
      console.log(`  ${r.gat}  →  ${r.klasse.padEnd(22)} ${(r.sonde?.pad ?? '').padEnd(46)}`
        + `${s.geintegreerd === false ? ' PAD BESTAAT NIET' : ''}`);
      console.log(`              req ${(s.requirement ?? []).join(', ')}`);
      console.log(`              bewijs ${bewijs}`);
    }
    console.log('\n  Stap 4 ("werkt de functionaliteit?") wordt voor alle 303 regels tegelijk');
    console.log('  uitgevoerd in docs/strategisch-dossier/verantwoording.mjs, waar de sondesoorten');
    console.log('  staan. Hier nabouwen zou een tweede meting naast een bestaande zetten.');
    console.log(`\n  ${u.sonde_erbij} gaten droegen geen sonde en hebben er nu een:`);
    for (const g of Object.keys(SONDE_ERBIJ)) console.log(`   · ${g}`);
    console.log(`\nDE 22 EXTERNE, HERCONTROLEERD (§11 laatste regel, §6)`);
    for (const [k, n] of Object.entries(u.per_blokkadesoort)) console.log(`  ${String(n).padStart(3)}  ${k}`);
    console.log('  per uitkomst:');
    for (const [k, n] of Object.entries(u.per_stand)) console.log(`   ${String(n).padStart(3)}  ${k}`);
    for (const r of u.extern.filter((x) => x.besluit_nu_genomen_in)) {
      console.log(`  ${r.gat} raakt een besluit dat DEEL A nu neemt (${r.besluit_nu_genomen_in}) — ONGEWIJZIGD gelaten`);
    }
    for (const naam of FOUTLIJSTEN) {
      const lijst = u[naam] ?? [];
      if (!lijst.length) continue;
      console.log(`\n${naam.replace(/_/g, ' ').toUpperCase()} (${lijst.length}):`);
      for (const x of lijst) console.log(`   ${x}`);
    }
    console.log(`\nEINDOORDEEL RECONCILIATIE = ${verouderd(u) ? 'VEROUDERD' : 'PASS'}`);
  }
  if (verouderd(u)) process.exitCode = 1;
}
