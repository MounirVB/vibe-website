/* ============================================================================
   WITTE LIJST — een opzoektabel die GEEN prototypeketen heeft
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAAT. Op 3 december 2026 vond een onafhankelijke review dit,
   op de PUBLIEKE aanvraagroute, zonder sleutel:

       api/rapport/aanvraag.js:62   return VASTGOEDTYPEN[s] ? s : null;

   `VASTGOEDTYPEN` is een objectliteraal, en een objectliteraal erft van
   `Object.prototype`. Dus:

       VASTGOEDTYPEN['appartement']  → undefined   (terecht geweigerd)
       VASTGOEDTYPEN['onbekendtype'] → undefined   (terecht geweigerd)
       VASTGOEDTYPEN['constructor']  → een FUNCTIE → waarheidswaar → TOEGELATEN
       VASTGOEDTYPEN['__proto__']    → een OBJECT  → waarheidswaar → TOEGELATEN

   De witte lijst liet dus twee waarden door die er niet in staan. Gemeten
   gevolg: `valideer({vastgoedtype:'constructor'})` gaf `ok:true`, en
   `bepaalToerekening()` sloeg daarmee zijn weigering over en kwam uit op
   `magToerekenen:true, aan:'pand'` voor een pand met 69 verblijfsobjecten.

   Dat is precies het incident dat `scripts/rapport/engine.mjs` zelf als
   GEMETEN FOUT heeft vastgelegd: het dak van een complex toerekenen aan één
   appartement. Het was gedicht voor de weg die erheen leidde, en stond via de
   prototypeketen weer open.

   DE REPARATIE ZIT HIER EN NIET BIJ DE OPZOEKINGEN. Er zijn in deze repo meer
   dan twintig plekken die `TABEL[variabele]` doen, en een nieuwe komt er
   morgen bij. Een tabel zonder prototype dicht ze alle in één keer, ook die
   nog niet bestaan:

       const T = witteLijst({ a: 1 });
       T['constructor']  → undefined
       T['__proto__']    → undefined
       Object.keys(T)    → ['a']        (ongewijzigd)
       { ...T }          → { a: 1 }     (ongewijzigd)
       JSON.stringify(T) → '{"a":1}'    (ongewijzigd)

   WAT ER STUK VAN KAN GAAN: `T.hasOwnProperty(...)`, `T.toString()` en
   `T instanceof Object` werken niet meer op zo'n tabel. Nagemeten op 3
   december 2026: geen enkele plek in `scripts/` of `api/` roept een
   objectmethode op een van deze tabellen aan. Gebruik `Object.hasOwn(T, k)`
   als je het ooit nodig hebt; die staat op `Object` en niet op de instantie.
   ========================================================================== */

/**
 * Maakt van een objectliteraal een bevroren opzoektabel zonder prototype.
 *
 * @template T
 * @param {T} tabel  het literaal met de toegestane sleutels
 * @returns {T}  dezelfde inhoud, zonder prototypeketen en bevroren
 */
export function witteLijst(tabel) {
  return Object.freeze(Object.assign(Object.create(null), tabel));
}

/**
 * De sleutel terug als hij in de tabel staat, anders `null`.
 *
 * Deze vorm staat er voor de aanroepers die `TABEL[s] ? s : null` schreven:
 * met een `witteLijst()` is dat al veilig, maar `uitWitteLijst()` zegt wat het
 * doet en is niet per ongeluk terug te schrijven naar de onveilige vorm.
 *
 * `Object.hasOwn` en niet `in`: `in` volgt de prototypeketen wél, en op een
 * gewone tabel zou deze functie dan hetzelfde gat hebben als wat zij dicht.
 */
export function uitWitteLijst(tabel, sleutel) {
  return typeof sleutel === 'string' && Object.hasOwn(tabel, sleutel) ? sleutel : null;
}
