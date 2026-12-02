/**
 * Cuánto puede pesar un elemento publicado, y qué significa que engorde.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * ESTO NO VIGILA BYTES. VIGILA EL CONTRATO DE EXTERNALS.
 *
 * Un elemento pesa ~2 KB porque Angular, RxJS, `@synergos/core` y
 * `@synergos/shared` quedan FUERA del bundle como bare imports y los resuelve
 * el import-map del `<head>` (ver `platforms/angular/cdn.config.mjs`). Es la
 * idea fundacional del repo: veinte elementos en una página comparten UN solo
 * Angular.
 *
 * Por eso un elemento que engorda 10× casi nunca es «un elemento pesado». Es
 * la señal de que **algo que debía quedar externo se empaquetó** — o sea, que
 * la arquitectura se rompió, en silencio, y el build salió verde.
 *
 * Y ya pasó. Durante la purga de Nx, `storefront` salió en 712 KB contra los
 * 287 KB del build anterior: al apuntar el alias a fuentes compiladas se perdía
 * el `sideEffects: false` que declaraba ng-packagr, y con él la poda. Se
 * arregló escribiendo ese campo en `.cdn-out/package.json` (build.mjs:201) y
 * quedó en 269 KB, mejor que con Nx.
 *
 *   > Lo importante no es que se arreglara. Es CÓMO se encontró: comparando
 *   > bytes a mano contra un build viejo. Si nadie hubiera mirado, se habría
 *   > publicado un elemento 2,6× más pesado y nada se habría puesto rojo.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * POR QUÉ UN UMBRAL POR TIER Y NO UN PRESUPUESTO POR ELEMENTO.
 *
 * 139 números a mano se abandonan: el primero que estorbe se sube, y a los tres
 * meses el fichero es una lista de permisos. Un umbral por tier son tres
 * números que alguien puede defender, más una tabla de excepciones donde cada
 * línea tuvo que justificarse para entrar.
 *
 * El registro por elemento existe igual —`tools/cdn-size-baseline.json`— pero
 * NO es el gate: es la memoria. Los números de la purga (`badge` = 1845 bytes,
 * `storefront` = 269 KB) vivían en la cabeza de quien la hizo y se iban con la
 * sesión.
 *
 * SIN COMPRIMIR, Y NO ES LO QUE PAGA EL VISITANTE. El gzip depende del
 * compresor y de su nivel, así que un cambio de infraestructura movería el
 * gate sin que cambiara una línea del repo. Se registran los dos y se juzga
 * por el estable.
 */

/** Un KiB, para que los límites se lean como se piensan. */
const KB = 1024;

/**
 * El techo por tier, sobre el bundle **publicado** y **sin comprimir**.
 *
 * Medidos contra el máximo real de cada tier el 2026-08-04, con ~20% de aire:
 * suficiente para que iterar sobre un elemento no moleste a nadie, muy lejos
 * de lo que cuesta empaquetar hasta el más pequeño de los externals.
 */
export const TECHO_POR_TIER = {
  primitive: 24 * KB, //  máx. real 20 041 (popover) · mín. 1 845 (badge)
  composition: 44 * KB, //  máx. real 35 445 (cart-item) · mín. 10 807 (faq-item)
  module: 72 * KB, //  máx. real sin excepción 62 476 (cart-summary)
};

/**
 * Los que pasan del techo de su tier, uno por uno y con motivo.
 *
 * Todos son la misma clase de cosa: un `module` que no es un elemento sino una
 * **aplicación entera** —un storefront completo, una historia clínica—, y que
 * empaqueta a propósito las libs de feature que `cdn.config.mjs` deja fuera de
 * EXTERNALS (`shop`, `transaction-engine`, `shells`, `rendering`). Compartirlas
 * por import-map acoplaría el despliegue de todos los elementos al de una lib.
 *
 * Entrar acá exige escribir la razón. Es el único trámite que impide que la
 * tabla se convierta en una lista de permisos.
 */
/**
 * ⚠️ **LOS TECHOS DE LOS VERTICALES SE RESUBIERON EL 2026-09-16, Y LA RAZÓN IMPORTA
 * MÁS QUE LOS NÚMEROS.**
 *
 * Los de antes se fijaron el **2026-08-05** y seis verticales los pasaron: el build
 * del CDN llevaba semanas saliendo con 1 sin que nadie lo notara, porque este gate
 * **no corre en `npm test`** — vive dentro de `build:cdn`. Es la forma del CMS #128
 * y está abierto como **#68**.
 *
 * Antes de subir un número se midió QUÉ entró, porque subirlo sin eso es
 * exactamente cómo un presupuesto deja de serlo. Lo que entró es **`libs/shells`**,
 * y es el **38-65 % de cada bundle vertical**:
 *
 *     academy   449 KB · 257 de shells (57 %)    storefront    423 · 253 (60 %)
 *     realty    397 KB · 229 de shells (58 %)    travel-shell  408 · 263 (65 %)
 *     eventos   390 KB · 231 de shells (59 %)    gov           319 · 181 (57 %)
 *     blogs     329 KB · 142 de shells (43 %)    ehr           288 · 109 (38 %)
 *     seller    141 KB ·  71 de shells (50 %)    booking-wizard 89 ·  41 (46 %)
 *
 * **Y eso CONTESTA con datos la parte de #65 que preguntaba si `shells` debería ser
 * un external.** La respuesta es NO, y no por la razón que estaba escrita
 * —«acoplaría el despliegue de todos los elementos»—, que además es falsa: a
 * `shells` le hablan **diez** elementos y los diez son `elements/modules/*`, o sea
 * los verticales. La razón de verdad es aritmética:
 *
 *   · **empaquetado** (hoy), cada vertical carga **sólo lo que usa**: 109-263 KB;
 *   · **compartido**, una página cargaría **la unión de todos los shells** (~420 KB)
 *     aunque lleve un solo vertical.
 *
 * Una página del producto lleva UN vertical —el vertical *es* la página—, así que
 * compartir cambiaría 180 KB por 420 en el caso normal para ahorrar en uno que no
 * ocurre. Empaquetar es lo correcto, y ahora está medido en vez de supuesto.
 *
 * **El margen es ~8 % sobre lo medido, a propósito y no por tacañería**: el techo es
 * el tope ABSOLUTO y el trinquete de 2× es quien vigila el crecimiento. Un techo
 * holgado no vigila nada; uno justo vuelve a saltar pronto, y cuando salte habrá que
 * mirar otra vez qué entró — que es el trabajo que este gate existe para provocar.
 */
export const EXCEPCIONES = {
  academy: { techo: 484 * KB, razon: 'vertical completa: cursos, matrícula, progreso. 449 KB medidos, 257 de shells (57 %)' },
  // Resubido el 2026-10-22 (008-propiedades-visita): 428,7 KB medidos, contra 402,3 del realty de master (85a5115, el
  // mismo día): +26,4 KB de la línea. Lo que entró es la visita por la PUERTA, que en master no está: el coordinador y el
  // transporte de los flujos de vitals-core, los envoltorios generados de propiedades.visita y de su cancelación, las
  // franjas de la agenda (la lectura sin saga), «Mis visitas» de la puerta y cancelar una confirmada con su pregunta:
  // funcionalidad, no código muerto. El margen, el ~8 % de la regla de arriba.
  realty: { techo: 463 * KB, razon: 'vertical completa: fichas, mapa, agenda de visitas y la visita por la puerta con su cancelación. 429 KB medidos el 2026-10-22' },
  // Resubido el 2026-10-14 (ADR 0140, CMS#201): 423,1 KB medidos, 233 de shells (55 %) y 144 del
  // propio componente. Lo que entró desde los 390 es la compra por la PUERTA (F4: abrir/cerrar,
  // asistentes y entradas por el artefacto, la sesión que vence), el cupón de verdad y su
  // endurecimiento (la compra pendiente que se resuelve antes de elegir otra vez, la fase D y sus
  // frases): funcionalidad, no código muerto. Se miró qué reducir antes de subirlo: ninguna
  // duplicación de más de 1,2 KB, y el grueso evitable NO es de eventos sino del build —26 KB de
  // los 423 son escapes `\uXXXX` de los `ɵɵ` de Angular (esbuild sale en ASCII), que `charset:
  // 'utf8'` quitaría a TODOS los elementos—; eso es otra decisión, no un recorte de este vertical.
  eventos: { techo: 440 * KB, razon: 'vertical completa: agenda, artistas, sesiones, seat-map, compra por la puerta, cupón y compra pendiente. 423 KB medidos el 2026-10-14, 233 de shells (55 %)' },
  blogs: { techo: 356 * KB, razon: 'vertical completa: índice, artículo, comentarios. 329 KB medidos, 142 de shells (43 %)' },
  // Resubido el 2026-10-26 (ADR 0140, línea 009): 347,8 KB medidos (356 167 B), reempaquetando la entrada AOT con las
  // opciones de build.mjs y metafile: 181,2 de shells (52 %), 152,0 del propio componente (gov.js 123,4 con su
  // plantilla), 8,0 de la puerta común (vitals/core/flujos 7,4 y el envoltorio generado de gobierno.radicacion 0,6) y 5,0
  // de contratos. Lo que entró desde los 319 es la v2 del trámite (las acciones que sirve el proceso, la aceptación de la
  // notificación, la subsanación) y la radicación por la PUERTA (abrir con la tasa del servidor, las respuestas en el CMS,
  // cerrar, el comprobante, los rechazos por código y el enlace del aviso); el camino directo sigue vivo al lado.
  // Saltaba por 1 %. Lo evitable no es del vertical: 5 523 escapes `ɵ` (32,4 KB), la decisión de `charset` que anotó eventos.
  gov: { techo: 376 * KB, razon: 'vertical completa: trámites, formularios, expediente y la radicación por la puerta con «Mis solicitudes». 348 KB medidos el 2026-10-26, 181 de shells (52 %) y 8 de la puerta' },
  // Resubido el 2026-10-30 (director, al integrar T034 de 003): 328,3 KB medidos sobre la mezcla con master, que daba
  // 327,0 (UI `1270bfb`) con el techo al 99,7 %. Lo que entró en T034 (+1,3 KB) es «Mis citas» por `listar` de la
  // puerta, el profesional en el enlace del correo y el rechazo de cotizar que ya no se queda en caché: funcionalidad,
  // no código muerto. El margen, el ~8 % de la regla de arriba.
  // Resubido el 2026-11-13 (003-salud-cita, I2 T062–T063): 395,0 KB medidos, contra 345,4 de la misma línea sin I2 (UI
  // `1979116`, medido con `build --solo=ehr` las dos veces): +49,6 KB. Lo que entró son cuatro vistas —«Mi salud» y el
  // pre-registro desde la historia de producción, y recepción y el médico en el consultorio, ~35 KB de plantillas—, sus
  // textos de `Health.Record` (~7,5 KB) y la fachada de la historia (~5 KB): funcionalidad, no código muerto. Las vistas
  // de demostración se quedan como vuelta atrás con `HistoriaBase` vacía. El margen, el ~8 % de la regla de arriba.
  // Resubido el 2026-11-14 (003-salud-cita, I5): 432,9 KB medidos con build --solo=ehr sobre la mezcla con master. Entre I3 e
  // I4 la hoja raíz pasó a scss/sin-temas (−46 KB); lo que suma de I3 a I5 es la consulta (agenda, notas firmadas),
  // órdenes y resultados, y recetas y medicación: funcionalidad, no código muerto. Las vistas de demostración se quedan
  // como vuelta atrás con HistoriaBase vacía (SUPERSET). El margen, el ~8 % de la regla de arriba.
  // Resubido el 2026-11-14 (003-salud-cita, I7): 477,5 KB medidos con build --solo=ehr (488 930 bytes), contra los 455 960
  // de la 0.1.19 publicada con I6 sobre el mismo master: +33 KB, que son «Mensajes» y «Estado de cuenta» del paciente, la
  // bandeja del consultorio, su fachada y sus 36 textos. I6 (la cancelación) cupo sin subirlo. El margen, el ~8 %.
  ehr: { techo: 516 * KB, razon: 'vertical completa: historia clínica de producción (Mi salud, pre-registro, consultorio, agenda del día y notas firmadas, órdenes y resultados, recetas y medicación, mensajes, bandeja y estado de cuenta) y la cita por la puerta con «Mis citas» y su cancelación. 477,5 KB medidos el 2026-11-14' },
  // Resubido el 2026-10-22 (ADR 0140, 004-tienda-compra): 459,1 KB medidos en el CI de master
  // `87724914`, 459,5 (470 570 bytes) sobre el merge con 003, que le suma 424 de `salud.cita`, y 254
  // de shells (55 %). Lo que entró desde los 426 que daba el mismo build justo antes de la línea es
  // la compra por la PUERTA (US 1–8): +22,7 KB del propio componente (la compra con sus fallos y sus
  // inciertos, la sesión que vence, la compra pendiente, el cupón y «Mis compras» con su devolución),
  // +8,5 del cliente genérico de la puerta (`vitals/core/src/flujos`, que el storefront carga por
  // primera vez) y +1,8 de las tablas del contrato HTTP; el camino directo sigue vivo al lado.
  // Funcionalidad, no código muerto. Se miró qué reducir antes de subirlo: los literales repetidos
  // suman 666 bytes, y el grueso evitable vuelve a ser del build —7 033 escapes `\uXXXX` de los `ɵɵ`,
  // 42 KB de los 459—, que es la decisión de `charset` que ya anotó eventos, no un recorte de este
  // vertical.
  // Resubido el 2026-11-01 (014-despiece-tienda, I5): 480,7 KB medidos (492 250 B), reempaquetando la entrada AOT con
  // las opciones de build.mjs y metafile: 254,6 de shells (53 %), 139,5 del app y 60,9 de la lib de dominio de la tienda
  // (los adaptadores por capacidad y sus fachadas, que en I2 salieron del componente), 10,9 de vitals/core, 8,5 de
  // transaction-engine y 6,3 de contratos. Lo que entró desde los 459 del 2026-10-22 es el despiece (I1-I3: las piezas
  // del design system en vez de los controles a mano, la navegación por páginas), las lecturas genéricas de I4 con la
  // interina al lado, que es la vuelta atrás sin desplegar, y los filtros fijos de «Ofertas» (I5): funcionalidad y la
  // vuelta atrás, no código muerto. Lo evitable vuelve a ser del build: 7 004 escapes `\uXXXX` (41 KB), la decisión de
  // `charset` que anotó eventos. Se sube con ~8 % de aire.
  storefront: { techo: 519 * KB, razon: 'tienda entera: catálogo con ofertas, carrito, checkout, compra por la puerta, compra pendiente, cupón, devoluciones y las lecturas genéricas con su vuelta atrás. 481 KB medidos el 2026-11-01, 255 de shells (53 %)' },
  // Resubido el 2026-10-24 (ADR 0140, línea 006): 436,3 KB medidos (446 773 B), reempaquetando la entrada AOT con las
  // opciones de build.mjs y metafile: 264,9 de shells (61 %), 148,4 del propio componente, 8,9 de la puerta común
  // (vitals/core/flujos, que el portal carga por primera vez), 8,5 del motor de transacción y 4,0 de contratos. Lo que
  // entró desde los 408 es la reserva por la PUERTA (abrir, cerrar, consultar, cancelar lo no confirmado, el total
  // cotizado, «Mis viajes» por listar y el enlace del aviso) y las líneas del carrito con su periodo; el camino directo
  // sigue vivo al lado. No saltaba (99 % del techo); se sube con ~8 % de aire para que el siguiente cambio no lo haga por
  // nada. Lo evitable no es del vertical: 6 559 escapes `ɵ` (38 KB), la decisión de `charset` que anotó eventos.
  'travel-shell': { techo: 470 * KB, razon: 'vertical completa: búsqueda, pax, itinerario y reserva por la puerta con «Mis viajes». 436 KB medidos el 2026-10-24, 265 de shells (61 %)' },
  // Resubido el 2026-10-31 (ADR 0140, línea 013): 173,2 KB medidos (177 396 B) desde los 141 de la línea base del
  // 2026-09-22. Lo que entró es la consola del personal sobre la tienda de verdad: la bandeja de la tienda entera con
  // sus filtros, su página y su detalle; el despacho con la guía; la cola de devoluciones con el reembolso confirmado;
  // los cinco estados de cada lectura y las fechas en la hora del sitio. Ninguna lib de feature nueva (`vitals-core` se
  // empaqueta en cada elemento, como en los demás) y los externals universales siguen ahí. Por el superset se conservan
  // cuatro métodos desconectados del cliente y las muestras detrás de su marca. Lo evitable no es del vertical: 2 496
  // escapes `\uXXXX` (~14,6 KB), la decisión de `charset` que anotó eventos. Se sube con ~8 % de aire.
  seller: { techo: 187 * KB, razon: 'consola del vendedor: la bandeja con su detalle, el despacho con la guía y la cola de devoluciones. 173 KB medidos el 2026-10-31' },
  // Resubido el 2026-10-24 (ADR 0140, línea 006): 111,5 KB medidos (114 179 B) desde los 89,4 de antes de la puerta,
  // reempaquetando la entrada AOT con metafile: 42,4 de shells (37 %), 50,5 del propio componente, 8,3 de la puerta común
  // (vitals/core/flujos, que el asistente carga por primera vez), 5,2 del motor de transacción y 4,0 de contratos. Lo que
  // entró es la estadía por la PUERTA (abrir y cerrar sobre el envoltorio generado, consultar ante lo ilegible, cancelar
  // lo no confirmado, los avisos por `code`); el camino directo sigue vivo al lado. Ninguna lib de feature nueva y los
  // externals universales siguen ahí. Lo evitable no es del vertical: 1 279 escapes `ɵ` (7,5 KB).
  'booking-wizard': { techo: 120 * KB, razon: 'asistente de reserva: pasos, cobro, acuse y estadía por la puerta. 111,5 KB medidos el 2026-10-24, 42 de shells (37 %) y 8,3 de la puerta' },
  // Entró el 2026-10-22 (línea 005, ADR 0140): 87,0 KB medidos (89 129 B) desde los 49,6 de antes de la puerta. Medido
  // qué entró, reempaquetando la entrada AOT con metafile: 0 de shells; 68 KB del propio componente con su plantilla
  // —el catálogo, la renta por la puerta (cotizar, apartar, retomar, confirmar), «mis alquileres» con sus estados y la
  // cara del personal— y 8,6 de la puerta común (vitals/core/flujos: coordinador, transporte, rechazos). Lo evitable no
  // es de este vertical: 6,3 KB son escapes `ɵ` de Angular, lo mismo que en eventos (`charset: 'utf8'` es del build).
  // Subido el 2026-11-15 (016, C7: Alquiler se abre en su raíz): 94,7 KB medidos. Entraron «Iniciar sesión» bajo el aviso
  // de cotizar sin sesión y, en la ficha, el precio por día y la garantía. El margen, el ~5 %.
  alquiler: { techo: 100 * KB, razon: 'vertical completa: catálogo, renta por la puerta, mis alquileres, la cara del personal y, desde C7 (2026-11-15), entrar desde el aviso de cotizar y el precio y la garantía en la ficha. 94,7 KB medidos el 2026-11-15' },
  'product-detail': { techo: 104 * KB, razon: 'ficha con galería, variantes y motor de precio' },
  // Entra el 2026-12-02 (011-booking-reserva, D-011-R2, decisión (a) del director): reserva dejó de ser un elemento y es
  // una app —reservar con la franja y el cobro por la puerta, «Mis reservas» y cancelar con el plazo de la ficha—. 76,2 KB
  // medidos con build --solo=reserva (78 066 B), contra los 68,6 KB (70 287 B) de la 0.1.15 de la vuelta 1: +7,6 KB que
  // son la cancelación (su dominio, el envoltorio generado de reservas.cancelacion, la pregunta con lo que se devuelve y
  // el átomo syn-button en vez de controles a mano). Sin shells. El margen, el ~8 % de la regla de arriba.
  reserva: { techo: 82 * KB, razon: 'app de reserva: la franja y el cobro por la puerta, «Mis reservas» y cancelar con el plazo de la ficha. 76,2 KB medidos el 2026-12-02' },
};

/**
 * Cuánto puede crecer UN elemento respecto de la última medida antes de que
 * eso, por sí solo, sea sospechoso.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * POR QUÉ EL TECHO POR TIER NO ALCANZA, Y LO DESCUBRIÓ UN TEST.
 *
 * Escribiendo el spec de este gate salió el caso «un primitivo que engorda 10×
 * NO pasa»… y pasaba. `badge` publica 1 845 bytes; diez veces son 18 450, y el
 * techo de `primitive` está en 24 KB porque tiene que dejar vivir a `popover`,
 * que pesa 20 041.
 *
 *   > Un umbral por tier lo fija el elemento MÁS GRANDE del tier. Para el más
 *   > pequeño, eso no es un presupuesto: es un permiso para decuplicarse.
 *
 * Y «un elemento que engorde 10× rompe el build» es literalmente lo que la
 * épica #6 pide. Así que el techo por tier se queda —es el tope absoluto que
 * pedía el ticket— y se le suma un trinquete contra la última medida.
 *
 * ESTO NO SON 139 NÚMEROS QUE MANTENER, que es lo que el ticket temía con
 * razón. `tools/cdn-size-baseline.json` se GENERA (`npm run size:baseline`),
 * no se escribe a mano; lo único que hace falta de una persona es mirar el
 * diff, que es justo la revisión que este gate quiere provocar.
 *
 * El factor es 2 y no 1,2 a propósito: tiene que estar muy por encima de
 * cualquier cambio legítimo de un elemento —añadir una vista, un formulario— y
 * muy por debajo de lo que cuesta empaquetar hasta el más pequeño de los
 * externals. Un gate que salta cada vez que alguien trabaja se apaga.
 * ─────────────────────────────────────────────────────────────────────────────
 */
export const FACTOR_TRINQUETE = 2;

/**
 * Los externals que TODO elemento de un framework importa, sin excepción.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * ESTA LISTA SIGUIÓ A UNA IMPLEMENTACIÓN Y CADUCÓ CON ELLA (#64).
 *
 * Decía tres para Angular y su razón era exacta: salían del patrón de arranque
 * que cada `src/main.ts` copiaba — `createApplication`
 * (`@angular/platform-browser`), `createCustomElement` (`@angular/elements`) y
 * el `appConfig` (`@angular/core`)—. **#62 se llevó ese patrón**: hoy lo hace
 * `registrarElementoAngular`, que vive en `@synergos/core`, o sea en el runtime
 * compartido. Medido sobre los 127 bundles: `@angular/core` sigue en 127,
 * `@angular/platform-browser` en 4 y **`@angular/elements` en CERO**.
 *
 * O sea que el gate llevaba desde #62 diciendo «se lo empaquetó» de 127
 * elementos que no habían empaquetado nada — el badge pasó de 1.845 a 1.675 B—.
 * No lo vio nadie porque **este gate no corre en `npm test`**: corre dentro de
 * `build:cdn`, y entre #62 y #64 nadie lo corrió. Es la forma del CMS #128: un
 * gate que no se dispara en el cambio que lo necesita no falla, se salta.
 *
 * La lección es la del defecto #120 del repo hermano: **el gate seguía a un
 * FICHERO en vez de a una PROPIEDAD**. La propiedad es «el elemento no
 * empaqueta su framework», y sigue valiendo; lo que cambió es dónde está la
 * llamada. Por eso lo que se movió no se deja de vigilar: pasa a
 * `MIGRADOS_AL_RUNTIME`, abajo.
 * ─────────────────────────────────────────────────────────────────────────────
 */
export const EXTERNALS_UNIVERSALES_POR_FRAMEWORK = {
  // `appConfig` sigue en cada elemento y sigue importando `@angular/core`.
  angular: ['@angular/core'],
  // El JSX de cualquier elemento compila a `jsx(...)`, y registrar el tag es
  // `registrarElementoPreact`. `preact` a secas NO es universal: lo importa el
  // adaptador, no el elemento.
  preact: ['preact/jsx-runtime', '@synergos/preact-core'],
};

/**
 * Lo que DEJÓ de estar en cada elemento porque se mudó al runtime compartido.
 *
 * Es la otra mitad del cambio de arriba, y sin ella el gate se habría vuelto
 * más débil en vez de más correcto: quitar `@angular/elements` de la lista de
 * universales, a secas, deja de vigilar que NADIE lo empaquete. Acá se declara
 * quién lo importa ahora, y el gate lo comprueba sobre ESE fichero.
 *
 * Entrar exige escribir la razón; salir es automático, porque si el fichero
 * deja de importarlo el gate lo dice.
 */
export const MIGRADOS_AL_RUNTIME = {
  angular: {
    fichero: 'sg-core.js',
    externals: ['@angular/elements', '@angular/platform-browser'],
    razon:
      'Los dos los usaba el patrón de arranque de cada `main.ts`. #62 lo movió a ' +
      '`registrarElementoAngular`, dentro de `@synergos/core`, para honrar `ElementProtocol`. ' +
      'Que estén acá y no en cada elemento es el resultado que se buscaba; lo que hay que ' +
      'seguir vigilando es que estén EN ALGÚN sitio y como import, no empaquetados.',
  },
};

/**
 * Los universales de un framework. Sin default: una plataforma sin declararlos
 * no tendría vigilancia de externals y el gate informaría «✓» sobre ella, que
 * es la regla 25 otra vez.
 */
export function externalsUniversales(framework) {
  const lista = EXTERNALS_UNIVERSALES_POR_FRAMEWORK[framework];
  if (!lista) {
    throw new Error(
      `No hay externals universales declarados para "${framework}". Declaralos en ` +
        `EXTERNALS_UNIVERSALES_POR_FRAMEWORK (tools/lib/cdn-size-budget.mjs): sin ellos este ` +
        `gate no comprueba nada sobre esa plataforma y lo informa como si estuviera bien.`,
    );
  }
  return lista;
}

/**
 * El techo que le toca a un elemento: su excepción si la tiene, si no la de su tier.
 *
 * @param {string} nombre Nombre del elemento (la carpeta del CDN).
 * @param {string} tier `primitive` | `composition` | `module`.
 * @returns {{ techo: number, origen: string, razon?: string }}
 */
export function techoDe(nombre, tier) {
  const excepcion = EXCEPCIONES[nombre];
  if (excepcion) {
    return { techo: excepcion.techo, origen: 'excepción', razon: excepcion.razon };
  }

  const porTier = TECHO_POR_TIER[tier];
  if (porTier === undefined) {
    // Un tier que no conocemos NO se deja pasar en silencio. El día que se
    // añada un tier al registry, este gate tiene que ser de los que se enteran:
    // si no, los elementos nuevos nacen sin techo y nadie lo nota.
    return { techo: null, origen: 'tier desconocido' };
  }

  return { techo: porTier, origen: `tier ${tier}` };
}

/**
 * Si el código publicado sigue importando un external en vez de haberlo comido.
 *
 * Se busca el bare import en la forma que emite esbuild (`from"@angular/core"`,
 * sin espacio) y en la relajada, para que el gate no dependa de cómo minifica
 * la herramienta de hoy.
 *
 * @param {string} codigo Contenido del bundle publicado.
 * @param {string} external Especificador del paquete.
 * @returns {boolean}
 */
export function importaExterno(codigo, external) {
  const esc = external.replace(/[/\\^$*+?.()|[\]{}]/g, '\\$&');
  return new RegExp(`from\\s*["']${esc}["']`).test(codigo);
}

/**
 * El veredicto de un elemento publicado.
 *
 * @param {{ nombre: string, framework?: string, tier: string, bytes: number,
 *            codigo?: string, base?: number }} bundle
 *        `base` es lo que pesaba en `cdn-size-baseline.json`. Un elemento nuevo
 *        no lo tiene: nace sin trinquete y sólo responde ante el techo del tier.
 *        `framework` era SÓLO para el mensaje (issue #44) y desde #64 **elige los
 *        externals universales**, así que es obligatorio. El
 *        techo es del elemento y de su tier, no del framework — un bundle de
 *        React que pese el triple que el de Angular es el mismo defecto de
 *        externals, no una plataforma con derecho a pesar más.
 * @returns {{ ok: boolean, nombre: string, framework: string|null, tier: string,
 *             bytes: number, techo: number|null, origen: string, razon?: string,
 *             veces: number|null, externalsAusentes: string[],
 *             base: number|null, crecimiento: number|null }}
 */
export function revisarBundle({ nombre, framework = null, tier, bytes, codigo = '', base = null }) {
  const { techo, origen, razon } = techoDe(nombre, tier);

  // Se mira SIEMPRE, pase o no pase el tamaño. Un external tragado que aún
  // quepa bajo el techo es el mismo defecto un poco antes — y es justo cuando
  // sale barato arreglarlo.
  // Los universales son del FRAMEWORK. Antes eran una lista única —la de
  // Angular— así que el primer bundle de otra plataforma habría salido rojo con
  // tres externals «ausentes» que esa plataforma no tiene.
  //
  // ⚠ Y si no viene, se LANZA en vez de saltarse la comprobación. El `framework`
  // era hasta #64 un dato para el mensaje, así que omitirlo no costaba nada;
  // ahora elige qué se vigila, y un `?? []` convertiría un olvido en «este
  // bundle no tiene externals ausentes» — verde por no haber mirado.
  if (!framework) {
    throw new Error(
      `revisarBundle("${nombre}") sin framework. Desde #64 el framework elige qué externals ` +
        `son universales, así que sin él este gate no comprobaría ninguno y lo diría en verde.`,
    );
  }
  const externalsAusentes = externalsUniversales(framework).filter(
    (e) => !importaExterno(codigo, e),
  );

  const cabe = techo !== null && bytes <= techo;
  const crecimiento = base ? Number((bytes / base).toFixed(2)) : null;
  const trinqueteRoto = crecimiento !== null && crecimiento > FACTOR_TRINQUETE;

  return {
    ok: cabe && !trinqueteRoto && externalsAusentes.length === 0,
    nombre,
    framework,
    tier,
    bytes,
    techo,
    origen,
    razon,
    veces: techo ? Number((bytes / techo).toFixed(2)) : null,
    externalsAusentes,
    base,
    crecimiento,
  };
}

/**
 * Qué decirle a quien acaba de ponerlo rojo.
 *
 * El mensaje habla de la CAUSA, no de los bytes. Quien lee «hero: 210 KB >
 * 72 KB» sube el número; quien lee «hero ya no importa @angular/core: se lo
 * empaquetó» va a mirar el sitio correcto.
 *
 * @param {ReturnType<typeof revisarBundle>} v
 * @returns {string[]} Líneas, sin prefijo de log.
 */
export function explicar(v) {
  const lineas = [];
  const kb = (n) => `${(n / KB).toFixed(1)} KB`;
  // Sin el framework en el rótulo, «storefront: 412 KB > 304 KB» no dice cuál
  // de los dos bundles hay que mirar. Se omite cuando no lo hay para que los
  // mensajes de siempre no cambien de forma sin motivo.
  const quien = v.framework ? `${v.nombre} [${v.framework}]` : v.nombre;

  if (v.techo === null) {
    lineas.push(`${quien}: tier "${v.tier}" sin techo definido (${kb(v.bytes)}).`);
    lineas.push(`  Añadí el tier a TECHO_POR_TIER en tools/lib/cdn-size-budget.mjs.`);
    return lineas;
  }

  if (v.externalsAusentes.length > 0) {
    lineas.push(
      `${quien}: el bundle ya NO importa ${v.externalsAusentes.join(', ')} — se lo empaquetó.`,
    );
    lineas.push(`  Eso rompe el contrato de externals: este elemento ya no comparte el runtime.`);
    lineas.push(`  Mirá platforms/angular/cdn.config.mjs (EXTERNALS) y cómo lo consume build.mjs.`);
  }

  if (v.crecimiento !== null && v.crecimiento > FACTOR_TRINQUETE) {
    lineas.push(
      `${quien}: ${kb(v.base)} → ${kb(v.bytes)} — ${v.crecimiento}× la última medida.`,
    );
    // OJO con afirmar que cabe: cuando el crecimiento es tan bruto que además
    // rompe el techo, decirlo sería mentira — y una mentira en el mensaje de un
    // gate es cómo empezó el issue #7.
    if (v.bytes <= v.techo) {
      lineas.push(`  Cabe bajo el techo de su tier, pero crecer ${v.crecimiento}× de una vez`);
      lineas.push(`  no es un cambio de feature. Si lo es, regenerá la línea base con`);
    } else {
      lineas.push(`  Crecer ${v.crecimiento}× de una vez no es un cambio de feature.`);
      lineas.push(`  Si de verdad lo es, regenerá la línea base con`);
    }
    lineas.push(`  \`npm run size:baseline\` y que el diff quede en el commit que lo causó.`);
  }

  if (v.bytes > v.techo) {
    lineas.push(
      `${quien}: ${kb(v.bytes)} > ${kb(v.techo)} (${v.origen}) — ${v.veces}× el techo.`,
    );
    if (v.externalsAusentes.length === 0) {
      // Sin external ausente el diagnóstico no está cerrado, y decirlo importa:
      // el gate acusa un síntoma y quien lo lee tiene que buscar la causa.
      lineas.push(`  Los externals universales siguen ahí, así que no es el caso típico.`);
      lineas.push(`  Sospechá de una lib de feature nueva, o de que se perdió el`);
      lineas.push(`  \`sideEffects: false\` de .cdn-out/package.json (build.mjs:201) — ese`);
      lineas.push(`  exacto defecto dejó storefront en 712 KB durante la purga.`);
    }
    if (v.razon) lineas.push(`  Excepción vigente: "${v.razon}".`);
  }

  return lineas;
}

/**
 * Los externals migrados que el fichero de runtime declarado ya NO importa.
 *
 * Es el complemento de `EXTERNALS_UNIVERSALES_POR_FRAMEWORK`: al sacar
 * `@angular/elements` de lo que se le exige a cada elemento, **alguien tiene que
 * seguir mirando que nadie se lo empaquete**. Sin esto, el gate habría quedado
 * más débil que antes de #64 y con mejor cara.
 *
 * @param {(fichero: string) => string|null} leerRuntime Devuelve el código del
 *   fichero de runtime de ese framework, o `null` si no está publicado.
 * @returns {string[]} Líneas de error. Vacío es que cuadra.
 */
export function revisarMigradosAlRuntime(framework, leerRuntime) {
  const migrado = MIGRADOS_AL_RUNTIME[framework];
  if (!migrado) return [];

  const codigo = leerRuntime(migrado.fichero);
  if (codigo === null) {
    // NO se salta: un runtime que falta es exactamente cuando esto importa.
    return [
      `${framework}: no se encuentra ${migrado.fichero}, que es quien tiene que importar ` +
        `${migrado.externals.join(', ')} desde que #62 los sacó de cada elemento.`,
    ];
  }

  const ausentes = migrado.externals.filter((e) => !importaExterno(codigo, e));
  if (ausentes.length === 0) return [];

  return [
    `${framework}: ${migrado.fichero} ya NO importa ${ausentes.join(', ')} — se lo empaquetó.`,
    `  Esos externals salieron de cada elemento a propósito (${migrado.razon})`,
    `  Si de verdad ya no hacen falta, sacalos de MIGRADOS_AL_RUNTIME con su razón; ` +
      `dejarlos declarados y sin importar es un external tragado que nadie mira.`,
  ];
}
