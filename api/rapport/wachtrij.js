/* ============================================================================
   WACHTRIJ — rapportages worden niet in het verzoek gemaakt
   ----------------------------------------------------------------------------
   Een rapportage kost vijf externe aanroepen plus een browser die een PDF
   drukt: twee tot vijf seconden. Dat in het HTTP-verzoek doen betekent dat
   tien gelijktijdige aanvragen tien verbindingen openhouden en dat een trage
   bron de hele site traag maakt.

   Dus: de route accepteert, zet het werk in de rij en geeft direct een
   rapport-id terug. De aanvrager vraagt de status op.

   VIER DINGEN DIE HIER MET OPZET ZO ZIJN:

   1. EEN HARDE GELIJKTIJDIGHEIDSGRENS. Chrome start per PDF een proces. Zonder
      grens draait een drukke minuut de machine vast. De grens is een getal in
      één omgevingsvariabele, niet een architectuur.

   2. EEN WACHTRIJLENGTE MET AFWIJZING. Een rij die oneindig groeit, vertelt de
      aanvrager niets en valt uiteindelijk alsnog om. Vol is vol, met een
      eerlijke 503 en een `Retry-After`.

   3. RETRY MET OPLOPENDE WACHTTIJD, en daarna een UITZONDERINGENWACHTRIJ. Een
      mislukte rapportage verdwijnt niet: hij wordt bewaard met zijn fout,
      zodat een beheerder hem handmatig opnieuw kan aanbieden (§47).

   4. DE RIJ VOLHARDT, EN DE TAKEN NIET. Dit punt zei tot 5 december 2026 dat
      er GEEN persistente rij was, en beloofde in dezelfde adem dat
      `herstelOnderbroken()` de openstaande rapportages bij het opstarten op
      MISLUKT zette. Gemeten: die functie bestond nergens in de code. Een
      herstart gooide de rij weg en liet elke openstaande rapportage voor
      altijd op IN_BEHANDELING staan — geen mail, geen fout, geen eindstatus.

      Wat er nu gebeurt: `volhard` krijgt na elke verandering de TOESTAND van
      de rij — rapport-id's, diepte en grenzen — en schrijft die weg via
      `wachtrijstaat.js`. Bij het opstarten leest `herstelOnderbroken()` haar
      terug en zet de onderbroken rapportages op MISLUKT met een reden.

      DE TAKEN ZELF GAAN NIET MEE, en dat is geen tekortkoming maar een
      privacygrens: een taak draagt de contactgegevens van de aanvrager en die
      horen niet op schijf (zie de kop van `wachtrijstaat.js`). Een onderbroken
      rapportage wordt dus niet afgemaakt; zij krijgt een eindstatus, zodat
      niemand eeuwig wacht op iets wat nooit komt.
   ========================================================================== */
import { EventEmitter } from 'node:events';

import { grensUitOmgeving } from './omgeving.js';

/* ============================================================================
   DE GRENZEN — gelezen met ÉÉN lezer, niet met `Number(x || y)`
   ----------------------------------------------------------------------------
   Hier stond vier keer `Number(process.env.X || standaard)`. Dat vangt alleen
   een LEGE of ONTBREKENDE waarde: een onleesbare waarde is waarheidswaar, dus
   `'abc' || 2` is `'abc'` en `Number('abc')` is `NaN`.

   Gemeten door de onafhankelijke schaalbaarheidsreview op 3 december 2026,
   stil en zonder alarm:

     RAPPORT_RIJLENGTE=abc       → 300 aangenomen, dashboard `rijlengte: null`
     RAPPORT_GELIJKTIJDIG=abc    → actief 0, 250× HTTP 503, `Retry-After: NaN`
     RAPPORT_TIJDSLIMIET_MS=abc  → timeout 1 ms, en ELKE taak MISLUKT

   De derde is de ergste: één typefout in een omgevingsvariabele laat niet één
   rapportage mislukken maar alle, en de keten meldt per stuk netjes MISLUKT.

   DE JUISTE LEZER STOND ÉÉN BESTAND VERDEROP. `api/rapport/aanvraag.js` had
   hem al, mét de toelichting: *"Een onleesbare waarde valt terug op de
   standaard en zet de grens NIET uit."* Dit bestand bouwde zijn eigen, en die
   deed het fout — net als de tweede sleutelgrendel en de tweede statustabel
   die deze ronde zijn gevonden. Een tweede implementatie naast een bestaande
   wordt de zwakste, want hij erft geen verbetering.

   ELKE GRENS DRAAGT NU OOK EEN PLAFOND. Zonder plafond is een grens met een
   groot getal uit te zetten; dat is apart gemeten op
   `RAPPORT_MAX_PER_IP=1e99`. De plafonds hieronder zijn ruim — zij zijn er om
   "geen grens" onmogelijk te maken, niet om iemand te beperken.
   ========================================================================== */
export const GRENZEN = {
  gelijktijdig: grensUitOmgeving('RAPPORT_GELIJKTIJDIG', 2, { max: 64 }),
  rijlengte: grensUitOmgeving('RAPPORT_RIJLENGTE', 50, { max: 10000 }),
  pogingen: grensUitOmgeving('RAPPORT_POGINGEN', 2, { max: 10 }),
  /* Een uur is ruim voor een rapportage die normaal in seconden klaar is; een
     tijdslimiet die er effectief niet is, laat een vastgelopen taak een slot
     voor altijd bezet houden. */
  tijdslimietMs: grensUitOmgeving('RAPPORT_TIJDSLIMIET_MS', 120000, { max: 3600000 }),
};

export class Wachtrij extends EventEmitter {
  /**
   * @param werker de functie die één taak uitvoert
   * @param grenzen de vier grenzen hierboven
   * @param volhard optioneel: krijgt na elke verandering `{wachtend,
   *   inUitvoering, grenzen}` en bewaart die. `null` betekent een rij die
   *   niets wegschrijft — dat is wat elke toets wil die alleen de rij meet.
   *   De PRODUCTIEKETEN geeft hem wél mee; zie `maakRapportRoutes()`.
   */
  constructor(werker, grenzen = GRENZEN, { volhard = null } = {}) {
    super();
    this.werker = werker;
    this.grenzen = { ...GRENZEN, ...grenzen };
    this.volhard = volhard;
    this.rij = [];
    /* DE RAPPORT-ID'S DIE NU WORDEN UITGEVOERD. `bezig` is een getal en dat is
       genoeg om de gelijktijdigheidsgrens te handhaven, maar niet om te zeggen
       WELKE rapportage bij een herstart midden in het werk is afgebroken — en
       dat is juist degene die nooit meer afkomt. */
    this.inUitvoering = new Set();
    /* DE HERKANSINGEN DIE NOG IN DE WACHT STAAN. Zij staan hier zodat
       `toestand()` ze kan tellen én zodat `stop()` ze kan opruimen: een
       wachtende herkansing houdt de gebeurtenislus open, en dat is precies de
       bedoeling — maar wie de rij bewust afsluit, moet dat kunnen. */
    this.herkansingsklokken = new Set();
    this.bezig = 0;
    this.uitzonderingen = [];
    this.statistiek = { aangeboden: 0, geslaagd: 0, mislukt: 0, afgewezen: 0, herkansingen: 0 };
  }

  /** @returns {{ok: true} | {ok: false, reden: string, retryNa: number}} */
  bied(taak) {
    if (this.rij.length >= this.grenzen.rijlengte) {
      this.statistiek.afgewezen += 1;
      /* Een schatting van de wachttijd op basis van de huidige rij. Liever een
         ruwe schatting die klopt in orde van grootte dan geen antwoord. */
      const schatting = Math.ceil((this.rij.length / Math.max(this.grenzen.gelijktijdig, 1)) * 5);
      return { ok: false, reden: 'wachtrij vol', retryNa: Math.min(schatting, 120) };
    }
    this.statistiek.aangeboden += 1;
    this.rij.push({ ...taak, poging: 0 });
    this.#volhardNu();
    queueMicrotask(() => this.#pomp());
    return { ok: true, positie: this.rij.length };
  }

  get diepte() { return this.rij.length; }
  get actief() { return this.bezig; }

  /**
   * Geeft de toestand aan `volhard`, en GOOIT NOOIT.
   *
   * Een rij die niet kan volharden, mag het verzoekpad niet breken: dan zou een
   * volle schijf een aanvraag laten mislukken die zonder deze voorziening
   * gewoon was gelukt. De reden gaat als `volharden mislukt` naar de
   * gebeurtenissen, zodat zij niet stil verdwijnt.
   */
  #volhardNu() {
    if (!this.volhard) return;
    try {
      this.volhard({
        wachtend: this.rij.map((t) => t?.rapport_id).filter(Boolean),
        inUitvoering: [...this.inUitvoering],
        grenzen: this.grenzen,
      });
    } catch (e) {
      this.emit('volharden mislukt', { fout: e });
    }
  }

  async #pomp() {
    while (this.bezig < this.grenzen.gelijktijdig && this.rij.length) {
      const taak = this.rij.shift();
      this.bezig += 1;
      if (taak?.rapport_id) this.inUitvoering.add(taak.rapport_id);
      this.#volhardNu();
      this.#voerUit(taak).finally(() => {
        this.bezig -= 1;
        if (taak?.rapport_id) this.inUitvoering.delete(taak.rapport_id);
        this.#volhardNu();
        if (this.rij.length) queueMicrotask(() => this.#pomp());
      });
    }
  }

  async #voerUit(taak) {
    taak.poging += 1;
    try {
      const uitkomst = await this.#metTijdslimiet(this.werker(taak), this.grenzen.tijdslimietMs);
      this.statistiek.geslaagd += 1;
      this.emit('klaar', { taak, uitkomst });
    } catch (e) {
      const nogEenKeer = taak.poging < this.grenzen.pogingen;
      if (nogEenKeer) {
        this.statistiek.herkansingen += 1;
        /* Oplopende wachttijd. Een bron die net 503 gaf, is 200 ms later
           meestal nog steeds stuk. */
        const wacht = 500 * 2 ** (taak.poging - 1);
        /* ====================================================================
           GEEN `unref()` OP DE HERKANSINGSKLOK — en dit was een echte,
           onzichtbare fout.
           --------------------------------------------------------------------
           Hier stond `klok.unref?.()`. In een SERVER valt dat niet op: de
           luisterende socket houdt de gebeurtenislus open, dus de herkansing
           gaat na de wachttijd gewoon af.

           In een EENMALIG PROCES — een CLI, een proef, een cyclus — is het
           fataal en STIL. Een ge-unref'te timer houdt de lus niet open, dus
           zodra er niets anders te doen is, eindigt het proces TERWIJL er een
           herkansing in de wacht staat. Gemeten uitkomst van
           `scripts/sync/scheduler/cli.mjs acceptatie`: exitcode 13 met
           "Detected unsettled top-level await", zonder enige uitvoer. Het werk
           verdween en er stond geen fout.

           Geen van de 105 toetsen die er toen waren, vond dit: de
           node:test-runner houdt de lus zelf open, dus daar gedraagt een
           ge-unref'te timer zich als een gewone.

           EEN WACHTENDE HERKANSING IS WERK, en een proces met werk mag niet
           eindigen. De tijdslimietklok hieronder blijft wél ge-unref'd: die
           races tegen een belofte die zelf de lus openhoudt, en hij bestaat
           juist om een hang te breken.
           ================================================================== */
        const klok = setTimeout(() => {
          this.herkansingsklokken.delete(klok);
          this.rij.unshift(taak);
          /* EXPLICIET VOLHARDEN, en niet op `#pomp()` vertrouwen: staat de rij
             vol aan het werk, dan doet die lus niets en zou deze herkansing
             niet in de bewaarde toestand staan. Een taak die wacht en nergens
             staat, is precies het verlies dat punt 4 beschrijft. */
          this.#volhardNu();
          this.#pomp();
        }, wacht);
        this.herkansingsklokken.add(klok);
        this.emit('herkansing', { taak, fout: e, overNaMs: wacht });
        return;
      }
      this.statistiek.mislukt += 1;
      this.uitzonderingen.push({
        taak, fout: String(e?.message || e), tijd: new Date().toISOString(), pogingen: taak.poging,
      });
      if (this.uitzonderingen.length > 200) this.uitzonderingen.shift();
      this.emit('mislukt', { taak, fout: e });
    }
  }

  #metTijdslimiet(belofte, ms) {
    return new Promise((klaar, mis) => {
      const klok = setTimeout(() => mis(new Error(`tijdslimiet van ${ms} ms overschreden`)), ms);
      klok.unref?.();
      belofte.then((v) => { clearTimeout(klok); klaar(v); }, (e) => { clearTimeout(klok); mis(e); });
    });
  }

  /** Voor het beheerdashboard (§47): opnieuw aanbieden vanuit de uitzonderingen. */
  herkansUitzondering(rapportId) {
    const i = this.uitzonderingen.findIndex((u) => u.taak?.rapport_id === rapportId);
    if (i === -1) return { ok: false, reden: 'niet in de uitzonderingenwachtrij' };
    const [u] = this.uitzonderingen.splice(i, 1);
    return this.bied({ ...u.taak, poging: 0 });
  }

  toestand() {
    return {
      diepte: this.rij.length,
      actief: this.bezig,
      /* WACHTENDE HERKANSINGEN ZIJN GEEN DIEPTE EN GEEN ACTIVITEIT, en toch
         zijn zij werk. Zonder dit getal leest een beheerscherm een rij van nul
         met nul actief, terwijl er drie taken over een paar seconden terugkomen. */
      herkansingen_in_de_wacht: this.herkansingsklokken.size,
      /* De id's die NU worden uitgevoerd. Het beheerscherm (§47) kan daarmee
         zeggen wélke rapportage hangt, in plaats van alleen dat er één hangt. */
      in_uitvoering: [...this.inUitvoering],
      volhardt: Boolean(this.volhard),
      uitzonderingen: this.uitzonderingen.length,
      ...this.statistiek,
      grenzen: this.grenzen,
    };
  }

  /**
   * Ruimt wachtende herkansingen op.
   *
   * WAAROM DIT BESTAAT. Sinds de herkansingsklok niet meer ge-unref'd is, houdt
   * zij de gebeurtenislus open — en dat is de bedoeling, want een wachtende
   * herkansing is werk. Maar wie een proces bewust afsluit terwijl er nog
   * herkansingen staan, moet dat kunnen zonder op ze te wachten.
   *
   * De taken die nog in de wacht stonden, worden NIET stil weggegooid: zij
   * komen in de uitzonderingenlijst, zodat een beheerder ze opnieuw kan
   * aanbieden (§47). Stil verdwijnen is precies de fout die hierboven is
   * hersteld.
   */
  stop() {
    const gestopt = this.herkansingsklokken.size;
    for (const klok of this.herkansingsklokken) clearTimeout(klok);
    this.herkansingsklokken.clear();
    /* DE BEWAARDE TOESTAND MOET DE STOP MEEMAKEN. Zonder deze regel blijft er
       een bestand staan dat zegt dat er nog taken wachten, terwijl zij zojuist
       in de uitzonderingenlijst zijn gezet — en dan verklaart het herstel bij
       de volgende start rapportages dood die al een eindstatus hebben. */
    this.#volhardNu();
    if (gestopt) {
      this.uitzonderingen.push({
        taak: null,
        fout: `${gestopt} herkansing(en) afgebroken doordat de wachtrij is gestopt`,
        tijd: new Date().toISOString(),
        pogingen: null,
      });
    }
    return { gestopt };
  }
}
