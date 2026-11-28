import {
  CUSTOM_ELEMENTS_SCHEMA,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  type OnInit,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  AccountShellComponent,
  ConfirmationShellComponent,
  type ConfirmationAction,
  type ConfirmationFact,
  type ConfirmationShellConfig,
  type ConfirmationStep,
  ConsoleShellComponent,
  DiscoveryShellComponent,
  DynamicFormShellComponent,
  MessageCenterComponent,
  TrackingTimelineComponent,
  type AccountShellConfig,
  type DiscoveryCriteria,
  type ConsoleColumn,
  type ConsoleSort,
  type ConsoleKpi,
  type ConsoleRowAction,
  type ConsoleRowActionEvent,
  type ConsoleShellConfig,
  type DynamicFormConfig,
  type DynamicFormSubmit,
  type FormSchema,
  type MessageCenterConfig,
  type TrackingStage,
} from '@synergos/shells';
import {
  LiveAnnouncerService,
  coerceModoDeCabecera,
  coerceTrimmedStringInput,
  createConfigInputTransform,
  omitUndefinedProperties,
  resolveConfigValue,
} from '@synergos/shared';
import type { GovProps } from '@synergos/contracts';
import { GovApiClient, isGovForbidden, isGovRechazoDeLaRadicacion, isGovRechazoDelActo, isGovUnauthorized } from './gov-api.client';
import {
  abrirRadicacion,
  caminoDeLaRadicacion,
  cerrarRadicacion,
  consumirRadicacionDelEnlace,
  nuevaLlaveDeLaRadicacion,
  nuevaLlaveDelActo,
  radicacionDelEnlace,
  type Importe,
} from './gov-radicacion';
import {
  OUTCOME_LABELS,
  STATUS_HINTS,
  STATUS_LABELS,
  isClosedStatus,
  type ApplicationDetail,
  type ApplicationStatus,
  type ApplicationSummary,
  type GovActNotification,
  type GovCase,
  type CaseAction,
  type DecisionOutcome,
  type GovForm,
  type GovRole,
  type GovService,
  type GovServiceDetail,
  type GovView,
  type NotificationConsentState,
  type QueueCase,
} from './gov.model';
import {
  baseDeRuta,
  mismaRuta,
  segmentosDeRuta,
  formatearImporte,
  desdeMenores,
  aMenores,
  t,
  type RechazoDelFlujo,
} from '@synergos/vitals-core';

/**
 * Runtime config for the CMS element <c>elementSynGov</c>.
 *
 * Gobierno **v2** — the GOV.CO/GOV.UK dual-face app (doc 21 §2.8 +
 * `deep-research/gobierno.md`) rebuilt as a **role-switch, hash-routed SPA**
 * (`#/gov/...`) and the Ola-8 consumer of the reusable shell catalogue
 * `@synergos/shells`:
 *
 *  - **CIUDADANO:** home discovery (SH-1) → ficha del trámite (task-list: pasos,
 *    elegibilidad, requisitos, fee) → iniciar solicitud (**SH-9** dynamic form +
 *    check-answers) → mis solicitudes (**SH-4** + timeline) → detalle de la
 *    solicitud (timeline + documentos + correspondencia **SH-7**) → subir doc.
 *  - **FUNCIONARIO:** cola de casos (**SH-5**: filtros por agencia/estado, SLA,
 *    prioridad) → revisar caso → decisión (aprobar/rechazar/pedir info + nota).
 *
 * El `config` que manda el CMS tiene la forma de `GovProps`, GENERADO del record C# (ADR 0135):
 * lo del editor y dónde vive la API para el sitio, que sale de `Synergos:Features:Gov` y el
 * editor no ve (ADR 0137, CMS#196). La moneda no es configuración: llega con cada precio. Lo que
 * sólo entraba por el JSON libre queda como atributo del tag crudo con su valor del componente.
 */
export type GovConfig = Partial<GovProps>;

const DEFAULT_ROLE: GovRole = 'citizen';
const DEFAULT_AGENCY = '';
const DEFAULT_SCOPE = 'gov';
const DEFAULT_HEADING = '¿Qué trámite necesita hacer?';
const DEFAULT_SUBHEADING = 'Busque por nombre, entidad o palabra clave. Sin filas ni papeleo.';
/** Autoservicio de members del CMS (ADR 0034). Acepta un `returnUrl` relativo. */
const LOGIN_PATH = '/account/login';

const ROLES: readonly { key: GovRole; label: string }[] = [
  { key: 'citizen', label: 'Ciudadano' },
  { key: 'officer', label: 'Funcionario' },
];


/**
 * Los filtros de la cola.
 *
 * Los seis primeros son por ESTADO y son los de siempre. Los dos últimos son por
 * PLAZO, y son los que faltaban (#21): el dato legal llegaba a la pantalla como
 * columna y no había forma de filtrar por él — un funcionario con doscientos
 * expedientes tenía que recorrer la lista con el ojo.
 *
 * Se evalúan sobre `slaDaysLeft`, que es negativo cuando el término ya venció.
 */
const QUEUE_FILTERS: readonly { key: string; label: string }[] = [
  { key: '', label: 'Todos' },
  { key: 'submitted', label: 'Radicadas' },
  { key: 'in-review', label: 'En revisión' },
  { key: 'info-requested', label: 'Requieren info' },
  { key: 'approved', label: 'Aprobadas' },
  { key: 'rejected', label: 'Rechazadas' },
  { key: 'overdue', label: 'Vencidas' },
  { key: 'due-soon', label: 'Vencen esta semana' },
];

/** Las claves que filtran por PLAZO y no por estado: el backend no las conoce. */
const SLA_FILTERS: ReadonlySet<string> = new Set(['overdue', 'due-soon']);

/** Views that belong to the officer face (used to align role on deep-link). */
const OFFICER_VIEWS: readonly GovView[] = ['queue', 'case'];

/** Las acciones servidas que son una decisión del funcionario (las otras: tomar y subsanar). */
const DECISIONES: readonly CaseAction[] = ['approve', 'reject', 'request-info'];

function esDecision(accion: CaseAction): accion is DecisionOutcome {
  return DECISIONES.includes(accion);
}

/**
 * Los textos nuevos del trámite, de la sección `Gov.Tramite` que declara `GovProps` (ADR 0136; 009).
 * El respaldo es el es-CO de uSync: es lo que se ve standalone, o si la página no publicó la sección.
 */
function textosDelTramite() {
  return {
    tomar: t('Gov.Tramite.Action.Take', 'Tomar el expediente'),
    aprobar: t('Gov.Tramite.Action.Approve', 'Aprobar'),
    rechazar: t('Gov.Tramite.Action.Reject', 'Rechazar'),
    pedirInformacion: t('Gov.Tramite.Action.RequestInfo', 'Pedir información'),
    tomarAyuda: t('Gov.Tramite.Take.Hint', 'Tómelo para revisarlo: queda a su nombre y el ciudadano ve que está en revisión.'),
    tomado: t('Gov.Tramite.Take.Done', 'Expediente tomado: está en revisión a su nombre.'),
    tomarFallo: t('Gov.Tramite.Take.Failed', 'No pudimos tomar el expediente. Intente de nuevo.'),
    accionesAyuda: t('Gov.Tramite.Actions.Hint', 'Solo se muestran las acciones que el trámite permite ahora. Cada una queda registrada.'),
    esperandoCiudadano: t(
      'Gov.Tramite.Actions.Waiting',
      'Esperando la respuesta del ciudadano: el expediente vuelve a revisión cuando envíe la información.',
    ),
    sinEstado: t(
      'Gov.Tramite.Actions.Stale',
      'No pudimos consultar el estado del trámite. Las acciones no están disponibles ahora; inténtelo más tarde.',
    ),
    subsanar: t('Gov.Tramite.Action.Resubmit', 'Enviar la subsanación'),
    subsanarTitulo: t('Gov.Tramite.Resubmit.Title', 'La entidad le pidió información'),
    subsanarNota: t('Gov.Tramite.Resubmit.Note', 'Mensaje para la entidad (opcional)'),
    sinAdjuntos: t('Gov.Tramite.Resubmit.NoDocuments', 'No ha adjuntado documentos desde que se le pidió información.'),
    subsanado: t('Gov.Tramite.Resubmit.Done', 'Subsanación enviada: su solicitud vuelve a revisión.'),
    subsanarFallo: t('Gov.Tramite.Resubmit.Failed', 'No pudimos enviar la subsanación. Intente de nuevo.'),
    aceptacion: t(
      'Gov.Tramite.Consent.Text',
      'Acepto que la entidad me notifique electrónicamente las decisiones de este trámite en mi carpeta ciudadana.',
    ),
    versionDeLaAceptacion: t('Gov.Tramite.Consent.Version', '2026-10-v1'),
    aceptada: t('Gov.Tramite.Consent.Accepted', 'Aceptó la notificación electrónica.'),
    noAceptada: t('Gov.Tramite.Consent.Declined', 'No aceptó la notificación electrónica: se notifica por otro medio.'),
    noConsta: t(
      'Gov.Tramite.Consent.Unknown',
      'No consta la aceptación de la notificación electrónica: se notifica por otro medio.',
    ),
    notificarSinAceptacion: t('Gov.Tramite.Notify.NeedsConsent', 'Sin la aceptación del ciudadano no se notifica por aquí.'),
    // La radicación por la puerta (009, T031): un texto por cada «no», por su código.
    inicieSesion: t('Gov.Tramite.SignIn', 'Inicie sesión para radicar.'),
    radicacionNoDisponible: t('Gov.Tramite.Unavailable', 'La radicación en línea no está disponible ahora.'),
    sinOferta: t('Gov.Tramite.Error.NoOffer', 'Este trámite no se puede radicar en línea ahora.'),
    tasaNoCobrada: t('Gov.Tramite.Error.Payment', 'No se pudo cobrar la tasa; no se radicó nada.'),
    solicitudNoExiste: t('Gov.Tramite.Error.NotFound', 'La solicitud no existe.'),
    // Cerrar no terminó por una caída (001-P10): la radicación queda en duda y repetirla la termina con el mismo cobro.
    radicacionSinTerminar: t(
      'Gov.Tramite.Error.Unfinished',
      'No pudimos terminar la radicación. Vuelva a intentarlo: no se le cobra dos veces y, si no se completa, se le devuelve lo que se le haya cobrado.',
    ),
    // Los «no» de un acto sobre el expediente, por su código (009, T039).
    expedienteCambio: t('Gov.Tramite.Error.Changed', 'El expediente ya cambió.'),
    expedienteCerrado: t('Gov.Tramite.Error.Closed', 'El expediente está cerrado.'),
  };
}

/** Un «no» de la ruta del CMS (las respuestas de la radicación) con la forma de los de la puerta, para decirlo igual. */
function delCms(code: string, status: number, transient: boolean): RechazoDelFlujo {
  return { code, status, transient, detail: '', origen: 'servidor', extra: {} };
}

/** Lo que se dice cuando no se pudo radicar y no hay un código que diga por qué: el mismo en los dos caminos. */
const NO_SE_PUDO_RADICAR = 'No pudimos radicar la solicitud. Intente de nuevo.';

function coerceRole(value: unknown): GovRole | undefined {
  const raw = coerceTrimmedStringInput(value)?.toLowerCase();
  return raw === 'citizen' || raw === 'officer' ? raw : undefined;
}

/**
 * Lo que llega en `config`, saneado. Exportado: `contrato-synhost.spec.ts` lo ejecuta con el
 * `config` real de la vista.
 */
export function sanitizeGovConfig(value: GovConfig): GovConfig {
  return omitUndefinedProperties<GovProps>({
    heading: coerceTrimmedStringInput(value.heading),
    subheading: coerceTrimmedStringInput(value.subheading),
    apiBase: coerceTrimmedStringInput(value.apiBase),
    camino: coerceTrimmedStringInput(value.camino),
    cabecera: coerceModoDeCabecera(value.cabecera),
  });
}

let govInstanceId = 0;

@Component({
  selector: 'sg-gov',
  standalone: true,
  imports: [
    AccountShellComponent,
    ConfirmationShellComponent,
    ConsoleShellComponent,
    DiscoveryShellComponent,
    DynamicFormShellComponent,
    MessageCenterComponent,
    TrackingTimelineComponent,
  ],
  templateUrl: './gov.html',
  styleUrl: './gov.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Reuses published registry elements (qr-code) hydrated by the CMS shell.
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  host: { class: 'sg-gov' },
})
export class GovElementComponent implements OnInit {
  readonly #api = inject(GovApiClient);
  readonly #destroyRef = inject(DestroyRef);
  /**
   * Región `aria-live` COMPARTIDA del design system. Reemplaza al `signal` + `<p role=status>`
   * que vivía en esta plantilla: una señal usa igualdad `Object.is`, así que re-anunciar el
   * MISMO texto (dos 403 seguidos: "Esa solicitud no es suya") no mutaba el DOM y el lector
   * de pantalla callaba (GOV-BL-A11Y-05). El servicio hace las dos escrituras ('' → mensaje)
   * separadas por un `setTimeout`, FUERA del sistema de señales, que es lo único que fuerza
   * al lector a repetir. No se duplica aquí: es el único mecanismo (ver `announce`).
   */
  readonly #announcer = inject(LiveAnnouncerService);

  /** El `<synergos-gov>` de esta página: desde él se encuentra, por ancestro, su `<synergos-flujo>`. */
  readonly #host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  // ─── Config inputs (object + flat aliases) ─────────────────────────────────
  readonly config = input<GovConfig | undefined, unknown>(undefined, {
    transform: createConfigInputTransform<GovProps>(sanitizeGovConfig),
  });

  /**
   * Dentro de un sitio que ya pinta su cabecera, la app no repite su marca y su menú queda como barra secundaria
   * (D-016-V2). Lo decide el CMS por sitio; sin el dato —servida sola— pinta la completa, la de siempre.
   */
  readonly cabeceraSecundaria = computed(() => this.config()?.cabecera === 'secundaria');

  readonly apiBaseInput = input<string | undefined>(undefined, { alias: 'apiBase' });
  readonly roleInput = input<string | undefined>(undefined, { alias: 'role' });
  readonly agencyInput = input<string | undefined>(undefined, { alias: 'agency' });
  readonly scopeInput = input<string | undefined>(undefined, { alias: 'scope' });
  readonly headingInput = input<string | undefined>(undefined, { alias: 'heading' });
  readonly subheadingInput = input<string | undefined>(undefined, { alias: 'subheading' });

  /**
   * Dónde vive la API. Sin ella no se llama a nada y cada vista degrada a su muestra, visible:
   * no hay una base de respaldo compilada (ADR 0137).
   */
  readonly apiBase = computed(() =>
    resolveConfigValue(coerceTrimmedStringInput(this.apiBaseInput()), this.config()?.apiBase, '').replace(
      /\/+$/,
      '',
    ),
  );
  readonly initialRole = computed<GovRole>(() =>
    resolveConfigValue(coerceRole(this.roleInput()), undefined, DEFAULT_ROLE),
  );
  readonly agency = computed(() =>
    resolveConfigValue(
      coerceTrimmedStringInput(this.agencyInput()),
      undefined,
      DEFAULT_AGENCY,
    ),
  );
  readonly scope = computed(() =>
    resolveConfigValue(coerceTrimmedStringInput(this.scopeInput()), undefined, DEFAULT_SCOPE),
  );
  readonly heading = computed(() =>
    resolveConfigValue(
      coerceTrimmedStringInput(this.headingInput()),
      this.config()?.heading,
      DEFAULT_HEADING,
    ),
  );
  readonly subheading = computed(() =>
    resolveConfigValue(
      coerceTrimmedStringInput(this.subheadingInput()),
      this.config()?.subheading,
      DEFAULT_SUBHEADING,
    ),
  );

  /**
   * Por dónde radica ESTA página, como lo DECLARA el CMS (`camino`, 009 T030/T033): la puerta, la ruta directa o «no
   * disponible» (el sitio declaró la puerta y no hay orquestador). Sin declaración, la directa de siempre. **Nunca se
   * cae de un camino al otro** —ni ante un 503 de la puerta—: dos caminos para la misma intención cobrarían dos veces.
   */
  readonly camino = computed(() => caminoDeLaRadicacion(this.config()?.camino));

  readonly instanceId = (govInstanceId += 1);
  readonly fieldId = `syn-gov-${this.instanceId}`;
  readonly roles = ROLES;
  /**
   * Las categorías del catálogo, tal como las trae (D-VERT-2.1): las de la primera carga sin búsqueda ni filtro. Antes
   * eran una lista de la app, y se desalineaba con el catálogo («Tributario» sin trámites, «Subsidios» sin filtro).
   */
  readonly #categoriasDelCatalogo = signal<readonly string[]>([]);
  /** La faceta «Categoría»: una por categoría del catálogo. Sin categorías no se pinta (por ausencia, no por lista fija). */
  readonly categoryFacets = computed(() => {
    const valores = this.#categoriasDelCatalogo().map((categoria) => ({ value: categoria, label: categoria }));
    return valores.length > 0
      ? [{ key: 'category', label: 'Categoría', kind: 'SingleSelect' as const, values: valores }]
      : [];
  });

  // ─── Outputs ───────────────────────────────────────────────────────────────
  readonly viewchange = output<GovView>();
  readonly rolechange = output<GovRole>();
  readonly applicationsubmitted = output<{ id: string; reference: string }>();
  readonly casedecided = output<{ caseId: string; outcome: DecisionOutcome }>();

  // ─── Shell state ───────────────────────────────────────────────────────────
  readonly role = signal<GovRole>(DEFAULT_ROLE);
  readonly view = signal<GovView>('catalog');
  readonly loading = signal(false);
  readonly errorMessage = signal('');
  /**
   * Acceso a la CARPETA DEL CIUDADANO (mis solicitudes / expediente / adjuntar). Calca el
   * tri-estado del funcionario porque el backend ya responde las dos cosas:
   * - `'ok'`: hay sesión y la carpeta es suya.
   * - `'anon'` (401): no hay sesión → ofrecer login.
   * - `'forbidden'` (403): hay sesión, pero esta carpeta no le corresponde. El login NO
   *   ayuda, así que no se ofrece.
   * NO es `degraded`: ahí no hay nada que degradar. El aviso de "datos de ejemplo" y el de
   * "inicie sesión" son verdades distintas y no pueden convivir.
   */
  readonly citizenAccess = signal<'ok' | 'anon' | 'forbidden'>('ok');

  /**
   * Alias histórico de `citizenAccess() === 'anon'`. Se conserva porque "unauthenticated"
   * significa exactamente eso —falta sesión— y un 403 NUNCA debe encenderlo: quien tiene
   * sesión y pide un expediente ajeno no necesita loguearse, necesita que le digan que no
   * es suyo.
   */
  readonly unauthenticated = computed(() => this.citizenAccess() === 'anon');

  /**
   * Aviso puntual sobre la carpeta: "esa solicitud no es suya". Va aparte de
   * `errorMessage` (que es "no pudimos", una caída) porque esto NO es un fallo del
   * sistema — es el sistema funcionando y negando el acceso. Se limpia en cada
   * navegación del usuario.
   */
  readonly accessNotice = signal('');
  /**
   * Acceso a la CONSOLA DEL FUNCIONARIO (cola/expediente/decisión), que ahora exige rol.
   * - `'ok'`: hay funcionario, se muestra la consola.
   * - `'anon'` (401): no hay sesión → ofrecer login.
   * - `'forbidden'` (403): hay sesión pero sin el rol → "no autorizado" (login NO ayuda,
   *   hace falta que un admin le dé el permiso).
   * Es distinto de `unauthenticated` (carpeta del ciudadano): son dos caras y dos verdades.
   */
  readonly officerAccess = signal<'ok' | 'anon' | 'forbidden'>('ok');
  /**
   * Contenedor del panel de acceso ("Inicie sesión" del ciudadano / "no autorizado" del
   * funcionario). Los dos paneles declaran la MISMA ref `#signinPanel` y viven en vistas
   * mutuamente excluyentes (`applications` vs `queue`), así que a lo sumo uno existe: la
   * query resuelve siempre al que está pintado.
   */
  readonly signinPanel = viewChild<ElementRef<HTMLElement>>('signinPanel');
  /**
   * "El usuario acaba de recibir una negativa; en cuanto el panel exista, enfócalo."
   * Es un latch de UNA sola vez y no un `effect()` que mire el estado de acceso: ese
   * correría en CADA re-render con el panel puesto y le arrancaría el foco al usuario
   * mientras tabula dentro del propio panel.
   */
  readonly #panelFocusPending = signal(false);
  #suppressedHash = '';
  /**
   * The scope (`role`/`agency`/`apiBase`) the current data was last loaded for. In
   * Angular Elements the attr→input lands AFTER the constructor, so the first read
   * is the default; the identity `effect()` re-loads the CURRENT view once the real
   * config arrives. `''` = "nothing loaded yet" (never equals a real value).
   */
  #lastIdentity = '';

  // ─── Catálogo (CIUDADANO — SH-1 discovery) ─────────────────────────────────
  readonly searchTerm = signal('');
  readonly category = signal('');
  readonly services = signal<readonly GovService[]>([]);
  readonly servicesLoaded = signal(false);

  // ─── Ficha del trámite ──────────────────────────────────────────────────────
  readonly service = signal<GovServiceDetail | null>(null);

  // ─── Iniciar solicitud (SH-9 dynamic form) ──────────────────────────────────
  readonly form = signal<GovForm | null>(null);
  /** De qué trámite es el formulario cargado: el `id` del formulario es suyo (`form-mercantil`), no el del trámite. */
  #formularioDe = '';
  readonly submitting = signal(false);
  readonly confirmedApplication = signal<ApplicationSummary | null>(null);
  /** La tasa que cobró el SERVIDOR en una radicación por la puerta: la que dice el comprobante, nunca la de la ficha. */
  readonly tasaCobrada = signal<Importe | null>(null);
  /** La llave de la intención de radicar en curso: una por formulario empezado (SC-006). */
  #llaveDeLaRadicacion: string | null = null;
  /**
   * La llave de la intención del acto en curso sobre el expediente abierto (009, T039), con el acto al que pertenece: la
   * misma en el reintento tras un corte, nueva para otro acto —rechazar después de un «aprobar» que no salió es otra
   * intención—, al abrir otro expediente o cuando el acto terminó (bien, o porque el expediente ya cambió).
   */
  #llaveDelActo: { readonly acto: string; readonly llave: string } | null = null;

  #llavePara(acto: string): string {
    if (this.#llaveDelActo?.acto !== acto) {
      this.#llaveDelActo = { acto, llave: nuevaLlaveDelActo(acto) };
    }
    return this.#llaveDelActo.llave;
  }

  // ─── Actos notificados (HU CMS#62 · #20) ────────────────────────────────────
  readonly notifications = signal<readonly GovActNotification[]>([]);
  readonly notificationsLoaded = signal(false);
  readonly openingId = signal('');
  /** El acto abierto en el panel de detalle. */
  readonly openedAct = signal<GovActNotification | null>(null);
  /**
   * Falló ABRIR. Es su propio estado y no el `errorMessage` general a propósito:
   * lo que se rompió no es la pantalla, es el acto de acusar recibo — y de eso
   * depende un plazo legal, así que se dice donde la persona lo va a leer.
   */
  readonly openError = signal('');

  /** Actos que todavía no ha abierto: es el número que importa en la bandeja. */
  readonly unopenedCount = computed(
    () => this.notifications().filter((act) => !act.opened).length,
  );

  readonly notificationsConfig = computed<AccountShellConfig>(() => ({
    heading: 'Mis notificaciones',
    navLabel: 'Secciones de notificaciones',
    sections: [
      {
        id: 'actos',
        label: 'Actos administrativos',
        kind: 'inbox',
        badge: this.unopenedCount() || undefined,
      },
    ],
    inboxEmptyTitle: 'No tiene actos notificados',
    inboxEmptyMessage:
      'Cuando una entidad le ponga en conocimiento una decisión, aparecerá aquí.',
    inboxLoadingMessage: 'Cargando sus notificaciones…',
    detailPlaceholder: 'Elija un acto para abrirlo.',
  }));

  // ─── Comprobante de radicación (SH-11) ──────────────────────────────────────
  // El rótulo es del dominio —acá el número se llama RADICADO, y llamarlo
  // «referencia» delante de un ciudadano es perder la palabra con la que va a
  // reclamar—. La estructura la pone la pieza.
  readonly receiptConfig = computed<ConfirmationShellConfig>(() => ({
    heading: 'Solicitud radicada',
    summary: 'Guarde su número de radicado: es con lo que puede reclamar y consultar.',
    referenceLabel: 'Número de radicado',
    stepsLabel: '¿Qué sigue?',
    copyLabel: 'Copiar radicado',
    copiedLabel: 'Radicado copiado',
  }));

  readonly receiptFacts = computed<readonly ConfirmationFact[]>(() => {
    const app = this.confirmedApplication();
    if (!app) {
      return [];
    }
    const tasa = this.tasaCobrada();
    return [
      { id: 'tramite', label: 'Trámite', value: app.serviceName },
      { id: 'estado', label: 'Estado', value: this.statusLabel(app.status) },
      { id: 'etapa', label: 'Etapa actual', value: app.currentStage },
      ...(tasa && tasa.amount > 0
        ? [{ id: 'tasa', label: this.feeStatusLabel('captured', aMenores(tasa.amount, tasa.currency)), value: this.formatMoney(tasa.amount, tasa.currency) }]
        : []),
    ];
  });

  readonly receiptSteps = computed<readonly ConfirmationStep[]>(() => {
    const app = this.confirmedApplication();
    if (!app) {
      return [];
    }
    return [
      { id: 'radicada', label: 'Su solicitud quedó radicada', done: true },
      {
        id: 'revision',
        label: 'La entidad la revisa',
        detail: 'Le avisamos por correo cuando cambie el estado.',
      },
      {
        id: 'seguimiento',
        label: 'Puede seguirla cuando quiera',
        detail: 'Desde «Mis solicitudes», con su número de radicado.',
      },
    ];
  });

  readonly receiptActions: readonly ConfirmationAction[] = [
    { id: 'ver', label: 'Ver mi solicitud', kind: 'primary' },
    { id: 'catalogo', label: 'Volver al catálogo' },
  ];

  // ─── Ventanilla: poner un acto en conocimiento ──────────────────────────────
  readonly notifyTitle = signal('');
  readonly notifyBody = signal('');
  readonly notifying = signal(false);
  readonly notifyDone = signal(false);
  readonly notifyError = signal('');

  readonly canNotify = computed(() => this.notifyTitle().trim().length >= 3);

  /**
   * Notificar NO se degrada, al revés que la bandeja del ciudadano.
   *
   * Decirle a un funcionario que el acto salió cuando no salió deja a la entidad
   * creyendo que un término corre. Cuando no se puede probar quién notifica, es
   * mejor que falle a la vista — es la misma razón por la que `Api.Messaging` no
   * reintenta sin firmar mientras la bitácora sí.
   */
  async onNotifyAct(kase: GovCase): Promise<void> {
    // Sin la aceptación no se notifica por aquí (009, S-7): el servidor lo rechazaría igual.
    if (!this.canNotify() || this.notifying() || kase.notificationConsent !== 'accepted') {
      return;
    }
    this.notifyError.set('');
    this.notifying.set(true);
    try {
      await this.#api.notifyAct(this.apiBase(), {
        caseId: kase.application.id,
        title: this.notifyTitle().trim(),
        body: this.notifyBody(),
      });
      this.notifyDone.set(true);
      this.notifyTitle.set('');
      this.notifyBody.set('');
    } catch (error) {
      // El 409 del backend es el caso que hay que explicar, no esconder: un
      // expediente sin Member detrás no se puede notificar electrónicamente,
      // porque dejaría escrito un término que nadie puede empezar a contar.
      this.notifyError.set(
        'No se pudo notificar. Si el expediente no tiene un ciudadano con sesión, ' +
          'no admite notificación electrónica y hay que hacerlo por el canal físico.',
      );
      void error;
    } finally {
      this.notifying.set(false);
    }
  }

  // ─── Bandeja de actos ───────────────────────────────────────────────────────

  async goToNotifications(): Promise<void> {
    this.navigate('notifications');
    await this.loadNotifications();
  }

  async loadNotifications(): Promise<void> {
    this.loading.set(true);
    try {
      const list = await this.#api.notifications(this.apiBase());
      this.notifications.set(list);
      this.notificationsLoaded.set(true);
    } catch (error) {
      if (
        this.handleCitizenDenied(error, {
          scope: 'folder',
          anonAnnouncement: 'Inicie sesión para ver sus notificaciones.',
        })
      ) {
        return;
      }
      this.errorMessage.set('No pudimos cargar sus notificaciones.');
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Abrir un acto. **Aquí empieza a correr el término.**
   *
   * Tres reglas que vienen de la HU y no se negocian:
   *
   * 1. Sólo por gesto explícito de la persona. Nada de abrir al renderizar ni al
   *    pasar el ratón: un acceso que la persona no pidió le arranca un plazo que
   *    no sabe que empezó.
   * 2. **El primer acceso es el que cuenta.** Si ya está abierto no se vuelve a
   *    pedir — dos fechas para un acto le dan un argumento a quien recurre tarde.
   * 3. Si falla, **falla a la vista**. Pintar el cuerpo igual le diría que ya
   *    acusó recibo cuando la entidad no registró nada.
   */
  async onOpenAct(act: GovActNotification): Promise<void> {
    this.openError.set('');

    if (act.opened) {
      // Ya tiene su fecha: se muestra la que hay, no se pide otra.
      this.openedAct.set(act);
      return;
    }
    if (this.openingId()) {
      return;
    }

    this.openingId.set(act.id);
    try {
      const opened = await this.#api.openNotification(this.apiBase(), act.id);
      this.openedAct.set(opened);
      this.notifications.update((list) =>
        list.map((entry) => (entry.id === opened.id ? opened : entry)),
      );
    } catch (error) {
      if (this.handleCitizenDenied(error, { scope: 'record' })) {
        return;
      }
      this.openError.set(
        'No pudimos registrar la apertura de este acto. No se abrió y el término no ha empezado: intente de nuevo.',
      );
      void error;
    } finally {
      this.openingId.set('');
    }
  }

  /** Selección en la bandeja: mostrar sin abrir. Abrir es un gesto aparte. */
  onActSelect(act: GovActNotification): void {
    this.openError.set('');
    this.openedAct.set(act.opened ? act : null);
    this.selectedAct.set(act);
  }

  readonly selectedAct = signal<GovActNotification | null>(null);

  actDeadlineLabel(act: GovActNotification): string {
    if (!act.acknowledgeBefore) {
      return '';
    }
    return `Acuse antes de ${this.formatDate(act.acknowledgeBefore)}`;
  }

  onReceiptAction(id: string): void {
    const app = this.confirmedApplication();
    if (id === 'ver' && app) {
      this.openApplication(app);
      return;
    }
    this.backToCatalog();
  }

  // ─── Mis solicitudes (SH-4) + detalle ───────────────────────────────────────
  readonly applications = signal<readonly ApplicationSummary[]>([]);
  readonly applicationsLoaded = signal(false);
  readonly activeApplication = signal<ApplicationDetail | null>(null);
  readonly uploadName = signal('');
  /** El fichero elegido (T6). Es lo que se sube; `uploadName` es solo para mostrarlo. */
  readonly uploadFile = signal<File | null>(null);
  // SH-7 correspondence (from the active application/case).
  readonly activeThreadId = signal<string | null>(null);
  readonly sendingMessage = signal(false);

  // ─── Funcionario (SH-5 console) ─────────────────────────────────────────────
  readonly queueCases = signal<readonly QueueCase[]>([]);
  readonly queueLoaded = signal(false);
  readonly queueFilter = signal('');
  readonly activeCase = signal<GovCase | null>(null);
  readonly decisionNote = signal('');

  /** Los textos de la sección `Gov.Tramite` del diccionario (ADR 0136). */
  readonly txt = textosDelTramite();

  // ─── Derived ────────────────────────────────────────────────────────────────
  readonly degraded = computed(() => {
    void this.servicesLoaded();
    void this.service();
    void this.confirmedApplication();
    void this.applicationsLoaded();
    void this.activeApplication();
    void this.queueLoaded();
    void this.activeCase();
    return this.#api.degraded;
  });

  readonly hasFee = computed(() => (this.service()?.feeMinor ?? 0) > 0);

  // ─── SH-9 dynamic-form schema + config ──────────────────────────────────────
  readonly formSchema = computed<FormSchema>(() => {
    const form = this.form();
    return form ? { title: form.title, sections: form.sections } : { sections: [] };
  });

  readonly formConfig: DynamicFormConfig = {
    submitLabel: 'Radicar solicitud',
    submittingLabel: 'Radicando…',
    reviewLabel: 'Revisar y enviar',
    checkAnswersTitle: 'Revise sus respuestas antes de radicar',
  };

  // ─── SH-4 account config (mis solicitudes) ──────────────────────────────────
  readonly accountConfig = computed<AccountShellConfig>(() => ({
    heading: 'Mis solicitudes',
    navLabel: 'Secciones de mi carpeta',
    inboxEmptyMessage: 'Aún no tiene solicitudes radicadas. Empiece por el catálogo.',
    inboxLoadingMessage: 'Cargando sus solicitudes…',
    detailPlaceholder: 'Seleccione una solicitud para ver su seguimiento.',
    sections: [
      { id: 'all', label: 'Todas', kind: 'inbox', badge: this.applications().length || undefined },
    ],
  }));

  /** El mensaje opcional que acompaña la subsanación. */
  readonly resubmitNote = signal('');

  /** El paso del formulario que está en pantalla (lo avisa el shell): la casilla va en «Revise sus respuestas». */
  readonly formStep = signal('');

  /**
   * Si acepta la notificación electrónica (009, S-7). Empieza SIN marcar: la aceptación tiene que
   * ser expresa, y no marcarla también es una respuesta, que viaja.
   */
  readonly aceptaNotificacion = signal(false);

  /** La casilla de la aceptación, que vive tras el `@if` de «Revise sus respuestas». */
  readonly casillaDeAceptacion = viewChild<ElementRef<HTMLInputElement>>('casillaDeAceptacion');
  /**
   * "El ciudadano acaba de entrar a «Revise sus respuestas»; en cuanto la casilla exista, llévale la
   * vista y el foco." De UNA vez y sólo por su navegación (el aviso del shell), como el del panel de
   * acceso: que la casilla aparezca por otra vía no le mueve el foco.
   */
  readonly #casillaPendiente = signal(false);

  /**
   * Si el proceso le permite al dueño subsanar ahora (009, D-2): de las acciones servidas, que
   * sólo la traen en «información solicitada». El elemento no lo deduce del estado.
   */
  readonly canResubmit = computed(() => this.activeApplication()?.actions.includes('resubmit') ?? false);

  /**
   * Si no adjuntó ningún documento desde que se le pidió información: los adjuntos con fecha
   * posterior al hito de la petición. Es un aviso, no un bloqueo —puede que lo pedido no fuera un
   * documento—, y sin el hito no se afirma nada.
   */
  readonly sinAdjuntosDesdeLaPeticion = computed(() => {
    const app = this.activeApplication();
    if (!app || !app.actions.includes('resubmit')) {
      return false;
    }
    const hito = Date.parse(app.timeline.find((entry) => entry.id === 'subsanacion')?.date ?? '');
    if (Number.isNaN(hito)) {
      return false;
    }
    return !app.documents.some((doc) => {
      const subido = Date.parse(doc.uploadedAt);
      return !Number.isNaN(subido) && subido > hito;
    });
  });

  /** Tracking-timeline stages for the active application (SH-4 detail). */
  readonly applicationStages = computed<readonly TrackingStage[]>(() =>
    (this.activeApplication()?.timeline ?? []).map((entry) => ({
      id: entry.id,
      label: entry.label,
      date: entry.date ? this.formatDate(entry.date) : undefined,
      description: entry.note,
      state: entry.state,
    })),
  );

  // ─── SH-7 message config ─────────────────────────────────────────────────────
  readonly messageConfig: MessageCenterConfig = {
    heading: 'Correspondencia',
    listLabel: 'Mensajes de la solicitud',
    emptyMessage: 'No hay mensajes en esta solicitud.',
    detailPlaceholder: 'Seleccione un mensaje para leerlo.',
    composerLabel: 'Escribir a la agencia',
    composerPlaceholder: 'Escriba un mensaje a la agencia…',
    sendLabel: 'Enviar',
    sendingLabel: 'Enviando…',
  };

  /** Correspondence messages of the active application (SH-7 threads). */
  readonly correspondence = computed(() => this.activeApplication()?.messages ?? []);
  readonly activeMessage = computed(() => {
    const id = this.activeThreadId();
    return id ? (this.correspondence().find((msg) => msg.id === id) ?? null) : null;
  });

  // ─── SH-5 console config (cola del funcionario) ─────────────────────────────
  readonly consoleConfig = computed<ConsoleShellConfig>(() => ({
    heading: 'Cola de casos',
    navLabel: 'Secciones de la consola',
    kpisLabel: 'Indicadores de la cola',
    filtersLabel: 'Filtrar por estado',
    actionsLabel: 'Acciones',
    emptyMessage: 'No hay casos con ese filtro.',
    loadingMessage: 'Cargando la cola…',
    sections: [
      { id: 'queue', label: 'Casos asignados', kind: 'table', badge: this.queueCases().length || undefined },
    ],
  }));

  readonly consoleKpis = computed<readonly ConsoleKpi[]>(() => {
    const cases = this.queueCases();
    const count = (status: ApplicationStatus): number =>
      cases.filter((kase) => kase.status === status).length;
    const overdue = cases.filter((kase) => kase.slaDaysLeft < 0 && !isClosedStatus(kase.status)).length;
    return [
      { id: 'pending', label: 'Por revisar', value: String(count('submitted')) },
      { id: 'reviewing', label: 'En revisión', value: String(count('in-review')) },
      { id: 'info', label: 'Requieren info', value: String(count('info-requested')) },
      { id: 'overdue', label: 'Vencidos', value: String(overdue) },
    ];
  });

  // El tipo de orden lo declara el dominio; el shell no lo adivina por la clave
  // (#21). `slaDaysLeft` es número y NEGATIVO cuando ya venció, así que orden
  // ascendente pone lo vencido primero — que es exactamente lo que hay que ver.
  readonly consoleColumns: readonly ConsoleColumn[] = [
    { key: 'reference', label: 'Radicado', sortable: 'text' },
    { key: 'serviceName', label: 'Trámite', sortable: 'text' },
    { key: 'citizenName', label: 'Solicitante', sortable: 'text' },
    { key: 'status', label: 'Estado', sortable: 'text' },
    { key: 'priority', label: 'Prioridad' },
    { key: 'slaDaysLeft', label: 'SLA', align: 'end', sortable: 'number' },
    // La tasa entra en la COLA y no sólo en el detalle: perseguir un cobro que no
    // salió abriendo los expedientes de uno en uno no lo hace nadie (CMS#116).
    { key: 'feeStatus', label: 'Tasa' },
  ];

  /**
   * La cola abre ordenada por plazo, ascendente. No es una preferencia: en PQRSD
   * el plazo ES el producto, y abrir por orden de llegada deja lo vencido en
   * cualquier parte de la lista. Lo que se vence primero, primero.
   */
  readonly consoleDefaultSort: ConsoleSort = { key: 'slaDaysLeft', direction: 'asc' };

  readonly consolePageSize = 25;

  readonly consoleActions: readonly ConsoleRowAction[] = [
    { id: 'open', label: 'Revisar', kind: 'primary' },
  ];

  readonly consoleFilters = computed(() => QUEUE_FILTERS.map((f) => ({ key: f.key, label: f.label })));

  /**
   * Las decisiones que el proceso permite AHORA al funcionario: las acciones que sirvió el CMS
   * (009, D-3). Antes era una lista fija para todo expediente abierto, y con la capacidad
   * conectada tres de esas ofertas acababan en un rechazo y una en nada (SC-002).
   */
  readonly caseOutcomes = computed<readonly DecisionOutcome[]>(() =>
    (this.activeCase()?.actions ?? []).filter(esDecision),
  );

  /** Si el proceso permite tomar el expediente ahora (D-1): de las acciones servidas, no del estado. */
  readonly canTake = computed(() => this.activeCase()?.actions.includes('take') ?? false);

  /** Officer case timeline as SH-4 tracking stages (reused in the case view). */
  readonly caseStages = computed<readonly TrackingStage[]>(() =>
    (this.activeCase()?.timeline ?? []).map((entry) => ({
      id: entry.id,
      label: entry.label,
      date: entry.date ? this.formatDate(entry.date) : undefined,
      description: entry.note,
      state: entry.state,
    })),
  );

  constructor() {
    const onHashChange = (): void => this.applyHash();
    if (typeof window !== 'undefined') {
      window.addEventListener('hashchange', onHashChange);
    }
    this.#destroyRef.onDestroy(() => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('hashchange', onHashChange);
      }
    });

    // Identity effect: fires with the default first, then again once the CMS-supplied
    // `agency`/`role` land after construction (Angular Elements lifecycle),
    // re-fetching against the real scope. Guarded by `#lastIdentity` so it never
    // loops. This is the fix that avoids the constructor-fetch anti-pattern.
    effect(() => {
      const identity = `${this.initialRole()}|${this.agency()}|${this.apiBase()}`;
      if (identity === this.#lastIdentity) {
        return;
      }
      this.#lastIdentity = identity;
      untracked(() => this.reloadForIdentity());
    });

    // WCAG 2.4.3 (Focus Order). El panel de acceso está tras un `@if`, así que en el
    // instante en que `handleCitizenDenied`/`handleOfficerDenied` piden el foco el <div>
    // TODAVÍA no existe en el DOM. Este effect es el punto de reunión de las dos señales:
    // corre cuando se enciende el latch Y otra vez cuando la query de vista resuelve al
    // elemento recién pintado. El latch se apaga al enfocar, de modo que los re-renders
    // posteriores entran aquí y salen por el early-return sin tocar el foco.
    effect(() => {
      const panel = this.signinPanel();
      if (!this.#panelFocusPending() || !panel) {
        return;
      }
      this.#panelFocusPending.set(false);
      // El CONTENEDOR, no el botón "Iniciar sesión": enfocando el contenedor el lector lee
      // el título y el texto ("por qué no ve nada") ANTES que las acciones. Por eso el
      // markup lleva `tabindex="-1"` (enfocable por código) y no `0` (que además lo metería
      // en el orden de tabulación, donde un contenedor no pinta nada).
      panel.nativeElement.focus();
    });

    // La casilla de la aceptación va ANTES del shell del formulario, y el shell no mueve la vista al
    // cambiar de paso: en móvil quedaba 891 px por encima de «Radicar solicitud» (medido en vivo, T018)
    // y, en el orden del documento, detrás del lector de pantalla. Al entrar a la revisión se la trae
    // al centro (no bajo la cabecera fija) y recibe el foco: lo primero que lee es la pregunta.
    // Instantáneo, no con el `scroll-behavior: smooth` del sitio: es un cambio de paso, y el suave
    // —que avanza con los cuadros que pinta el navegador— quedaba en la posición del botón cuando
    // la página no pintaba (medido en vivo: ni un evento de scroll, la casilla a -252 px).
    effect(() => {
      const casilla = this.casillaDeAceptacion();
      if (!this.#casillaPendiente() || !casilla) {
        return;
      }
      this.#casillaPendiente.set(false);
      casilla.nativeElement.scrollIntoView?.({ block: 'center', behavior: 'instant' });
      casilla.nativeElement.focus({ preventScroll: true });
    });
  }


  /**
   * La cara inicial y la ruta del hash (deep-link), ANTES de que el effect de identidad cargue,
   * para que recargue la vista CORRECTA.
   *
   * No va en el constructor: en un custom element los inputs —el `config` del CMS con la base de
   * la API, el `role` y el `scope` del tag— se aplican DESPUÉS de crear el componente y ANTES del
   * primer ciclo. Resolver el hash ahí CARGABA sin base: la carga caía a la muestra y su respuesta
   * pisaba la del borde (el defecto que el piloto de la ADR 0137 encontró en `eventos`, CMS#194).
   */
  ngOnInit(): void {
    const initialRole = this.initialRole();
    this.role.set(initialRole);
    this.view.set(initialRole === 'officer' ? 'queue' : 'catalog');
    // El enlace del aviso de la radicación (FR-019) remite a «Mis solicitudes», que es además donde el CMS confirma
    // el expediente con lo que dice el orquestador. Sin sesión, el parámetro se queda: el login vuelve aquí.
    if (initialRole === 'citizen' && radicacionDelEnlace()) {
      this.navigate('applications');
      return;
    }
    this.applyHash();
  }

  /**
   * Pide mover el foco al panel de acceso. Se llama SOLO desde los traductores de 401/403,
   * es decir cuando la negativa es consecuencia de una acción del usuario — nunca desde un
   * effect de render. Si el panel ya está en pantalla el foco se mueve en el mismo ciclo;
   * si aún no se ha pintado, el effect de arriba lo hace en cuanto aparezca.
   */
  private requestAccessPanelFocus(): void {
    this.#panelFocusPending.set(true);
  }

  /** Reset caches for the new identity and reload the current view. */
  private reloadForIdentity(): void {
    this.#api.resetDegraded();
    // Align the role to the CMS-supplied one if it changed.
    if (this.role() !== this.initialRole()) {
      this.role.set(this.initialRole());
      if (!OFFICER_VIEWS.includes(this.view()) && this.initialRole() === 'officer') {
        this.view.set('queue');
      } else if (OFFICER_VIEWS.includes(this.view()) && this.initialRole() === 'citizen') {
        this.view.set('catalog');
      }
    }
    this.servicesLoaded.set(false);
    this.applicationsLoaded.set(false);
    this.queueLoaded.set(false);
    this.activeApplication.set(null);
    this.activeCase.set(null);
    // El 401/403 se vuelve a preguntar contra el nuevo apiBase; no se arrastran.
    this.citizenAccess.set('ok');
    this.accessNotice.set('');
    this.officerAccess.set('ok');
    this.loadForView(this.view());
  }

  // ─── Native input bindings ─────────────────────────────────────────────────
  bind(setter: (value: string) => void): (event: Event) => void {
    return (event: Event) =>
      setter((event.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null)?.value ?? '');
  }

  // ─── Role switch (navegación entre journeys: citizen ↔ officer) ─────────────
  // No es un tablist: cada perfil abre un portal completo distinto. La UI lo
  // trata como <nav aria-current>; aquí se anuncia el cambio en la región
  // aria-live para lectores de pantalla (WCAG: estado sin recarga).
  setRole(role: GovRole): void {
    if (this.role() === role) {
      return;
    }
    this.role.set(role);
    this.errorMessage.set('');
    this.rolechange.emit(role);
    this.navigate(role === 'officer' ? 'queue' : 'catalog');
    this.announce(`Cambió al perfil ${ROLES.find((r) => r.key === role)?.label ?? ''}.`);
  }

  /**
   * Salida del panel "no autorizado" del funcionario hacia el portal ciudadano. NO puede ser
   * `setRole('citizen')` a secas: si se llegó por deep-link a `#/gov/gestion`, el `role()` ya
   * es 'citizen' (el toggle nunca se pulsó) y `setRole` haría early-return dejando el botón
   * MUERTO en el panel. Aquí se navega SIEMPRE al catálogo, alineando el rol de paso.
   */
  goToCitizenPortal(): void {
    this.officerAccess.set('ok');
    if (this.role() === 'officer') {
      this.setRole('citizen');
      return;
    }
    this.role.set('citizen');
    this.navigate('catalog');
  }

  // ─── Router (signals + hash deep-links) ────────────────────────────────────
  navigate(view: GovView, param = ''): void {
    this.applyRoute(view, param);
    this.writeHash(view, param);
  }

  private applyRoute(view: GovView, param: string): void {
    this.view.set(view);
    this.errorMessage.set('');
    // El aviso NO se limpia aquí a propósito. `applyRoute` se re-ejecuta solo, por los ecos
    // asíncronos del `hashchange` que dispara el propio `navigate('applications')` del
    // rechazo, y borraba el aviso justo después de ponerlo (lo cazó el test del 403). Se
    // limpia en las entradas con INTENCIÓN del usuario: goToApplications/openApplication.
    this.viewchange.emit(view);
    this.loadForView(view, param);
  }

  /** Data dispatch by view (respects deep-links; cached views skip re-fetch). */
  private loadForView(view: GovView, param = ''): void {
    switch (view) {
      case 'catalog':
        if (!this.servicesLoaded()) {
          void this.runSearch();
        }
        return;
      case 'service':
        if (param && this.service()?.id !== param) {
          void this.loadService(param);
        }
        return;
      case 'applications':
        if (!this.applicationsLoaded()) {
          void this.loadApplications();
        }
        return;
      case 'notifications':
        // Cargar la BANDEJA no abre nada: el listado no trae el cuerpo y abrir es
        // un POST explícito. Por eso sí se puede disparar desde el router.
        if (!this.notificationsLoaded()) {
          void this.loadNotifications();
        }
        return;
      case 'application':
        if (param) {
          void this.loadApplication(param);
        }
        return;
      case 'queue':
        if (!this.queueLoaded()) {
          void this.loadQueue();
        }
        return;
      case 'case':
        if (param) {
          void this.loadCase(param);
        }
        return;
      default:
        return;
    }
  }

  private routeHash(view: GovView, param: string): string {
    const base = baseDeRuta(this.scope());
    switch (view) {
      case 'catalog':
        return base;
      case 'service':
        return `${base}/tramite/${encodeURIComponent(param)}`;
      case 'apply':
        return `${base}/tramite/${encodeURIComponent(param || this.service()?.id || '')}/radicar`;
      case 'receipt':
        return `${base}/radicado`;
      case 'applications':
        return `${base}/mis-solicitudes`;
      case 'notifications':
        return `${base}/mis-notificaciones`;
      case 'application':
        return `${base}/solicitud/${encodeURIComponent(param)}`;
      case 'queue':
        return `${base}/gestion`;
      case 'case':
        return `${base}/gestion/${encodeURIComponent(param)}`;
      default:
        return base;
    }
  }

  private writeHash(view: GovView, param: string): void {
    if (typeof window === 'undefined') {
      return;
    }
    const hash = this.routeHash(view, param);
    if (!mismaRuta(window.location.hash, hash)) {
      this.#suppressedHash = hash;
      window.location.hash = hash;
    }
  }

  private applyHash(): void {
    if (typeof window === 'undefined') {
      return;
    }
    const hash = window.location.hash;
    if (mismaRuta(hash, this.#suppressedHash)) {
      this.#suppressedHash = '';
      return;
    }
    const segments = segmentosDeRuta(hash, this.scope());
    if (!segments) {
      return;
    }
    const [head = '', tail = '', sub = ''] = segments;
    let target: GovView = this.role() === 'officer' ? 'queue' : 'catalog';
    let param = '';
    switch (head) {
      case '':
        target = 'catalog';
        break;
      case 'tramite':
        target = sub === 'radicar' ? 'apply' : 'service';
        param = tail;
        break;
      case 'mis-solicitudes':
        target = 'applications';
        break;
      case 'solicitud':
        target = 'application';
        param = tail;
        break;
      case 'gestion':
        target = tail ? 'case' : 'queue';
        param = tail;
        break;
      default:
        break;
    }
    // Align the role with the face the target belongs to.
    if (OFFICER_VIEWS.includes(target) && this.role() !== 'officer') {
      this.role.set('officer');
    } else if (!OFFICER_VIEWS.includes(target) && this.role() === 'officer') {
      this.role.set('citizen');
    }
    // For `apply` we need the service loaded first; route to service if missing.
    if (target === 'apply' && this.service()?.id !== param) {
      void this.loadService(param, true);
      return;
    }
    this.applyRoute(target, param);
  }

  // ─── Catálogo (SH-1 discovery) ──────────────────────────────────────────────
  /** SH-1 `criteriachange`: re-query with the term + the `category` facet. */
  onDiscoveryChange(criteria: DiscoveryCriteria): void {
    this.searchTerm.set(criteria.term);
    this.category.set(criteria.facets['category']?.[0] ?? '');
    void this.runSearch();
  }

  private async runSearch(): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set('');
    try {
      const term = this.searchTerm().trim();
      const category = this.category();
      const services = await this.#api.services(this.apiBase(), term, category);
      this.services.set(services);
      this.servicesLoaded.set(true);
      if (!term && !category) {
        this.#categoriasDelCatalogo.set(categoriasDe(services));
      }
    } catch (error) {
      this.errorMessage.set('No pudimos cargar los trámites. Intente de nuevo.');
      void error;
    } finally {
      this.loading.set(false);
    }
  }

  // ─── Ficha ──────────────────────────────────────────────────────────────────
  openService(service: GovService): void {
    this.navigate('service', service.id);
  }

  backToCatalog(): void {
    // Salir por aquí también cierra el aviso de acceso: sin esto, "Esa solicitud no
    // es suya" reaparecía al volver a la carpeta por Atrás o por deep-link, sin que
    // nadie le acabara de negar nada.
    this.accessNotice.set('');
    this.navigate('catalog');
  }

  private async loadService(id: string, thenApply = false): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set('');
    try {
      const detail = await this.#api.service(this.apiBase(), id);
      this.service.set(detail);
      if (thenApply) {
        await this.ensureForm(id);
        this.navigate('apply', id);
      }
      // Non-apply: the view was already set by `applyRoute` before dispatch.
    } catch (error) {
      this.errorMessage.set('No pudimos abrir el trámite. Intente de nuevo.');
      void error;
    } finally {
      this.loading.set(false);
    }
  }

  // ─── Iniciar solicitud (SH-9) ───────────────────────────────────────────────
  startApplication(): void {
    const service = this.service();
    if (!service) {
      return;
    }
    void this.beginApplication(service.id);
  }

  private async ensureForm(serviceId: string): Promise<void> {
    if (this.form() && this.#formularioDe === serviceId) {
      return;
    }
    const form = await this.#api.form(this.apiBase(), serviceId);
    this.form.set(form);
    this.#formularioDe = serviceId;
  }

  private async beginApplication(serviceId: string): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set('');
    this.formStep.set('');
    this.aceptaNotificacion.set(false);
    this.#llaveDeLaRadicacion = null;
    try {
      await this.ensureForm(serviceId);
      this.navigate('apply', serviceId);
      this.announce('Empezó la solicitud. Complete las tareas del formulario.');
    } catch (error) {
      this.errorMessage.set('No pudimos abrir el formulario. Intente de nuevo.');
      void error;
    } finally {
      this.loading.set(false);
    }
  }

  /** SH-9 (submit) — radica la solicitud contra el contrato. */
  onFormSubmit(event: DynamicFormSubmit): void {
    const service = this.service();
    if (!service || this.submitting()) {
      return;
    }
    if (this.camino() === 'no-disponible') {
      // El sitio declaró la puerta y no hay orquestador: se dice, y no se cae a la directa.
      this.errorMessage.set(this.txt.radicacionNoDisponible);
      this.announce(this.txt.radicacionNoDisponible);
      return;
    }
    this.submitting.set(true);
    this.errorMessage.set('');
    void (this.camino() === 'puerta' ? this.#radicarPorLaPuerta(service, event.answers) : this.#radicar(service, event.answers));
  }

  /**
   * La radicación por la puerta (009, T031): abrir —autoriza la tasa que cotiza el SERVIDOR— → guardar las respuestas
   * en el CMS, que acuña el radicado → cerrar —captura, hace nacer el expediente y avisa—. La aceptación viaja al abrir.
   * El comprobante dice el radicado del CMS y la tasa que contestó el servidor al cerrar.
   */
  async #radicarPorLaPuerta(service: GovServiceDetail, answers: Readonly<Record<string, string>>): Promise<void> {
    const llave = (this.#llaveDeLaRadicacion ??= nuevaLlaveDeLaRadicacion(service.key));
    try {
      const abierta = await abrirRadicacion(
        this.#host, service.key, this.aceptaNotificacion(), this.txt.versionDeLaAceptacion, llave);
      if (!abierta.ok) {
        this.#rechazoDeLaPuerta(abierta.rechazo);
        return;
      }

      let guardado;
      try {
        guardado = await this.#api.respuestasDeLaRadicacion(this.apiBase(), abierta.valor.id, answers);
      } catch (error) {
        if (isGovUnauthorized(error)) {
          this.#rechazoDeLaPuerta(delCms('puerta.sesion_requerida', 401, false));
          return;
        }
        if (isGovRechazoDeLaRadicacion(error)) {
          this.#rechazoDeLaPuerta(delCms(error.code, error.status, error.transient));
          return;
        }
        throw error;
      }

      const cerrada = await cerrarRadicacion(this.#host, abierta.valor.id);
      if (!cerrada.ok) {
        // Cerrar no terminó por una caída: la radicación queda en duda (001-P10), la tasa pudo cobrarse, y repetir con la
        // misma llave la termina con el mismo cobro. Decir sólo «no disponible» callaría lo que pudo pasar con la plata.
        if (cerrada.rechazo.transient || cerrada.rechazo.origen === 'red') {
          this.errorMessage.set(this.txt.radicacionSinTerminar);
          this.announce(this.txt.radicacionSinTerminar);
          return;
        }
        this.#rechazoDeLaPuerta(cerrada.rechazo);
        return;
      }

      const total = cerrada.valor.total;
      this.tasaCobrada.set(total);
      this.#llaveDeLaRadicacion = null;
      const summary: ApplicationSummary = {
        id: guardado.caseId,
        reference: guardado.radicado,
        serviceId: service.id,
        serviceName: service.name,
        status: 'submitted',
        submittedAt: new Date().toISOString(),
        currentStage: this.statusLabel('submitted'),
        feeMinor: total ? aMenores(total.amount, total.currency) : 0,
        feeStatus: total && total.amount > 0 ? 'captured' : null,
      };
      this.#radicada(summary);
    } catch (error) {
      this.errorMessage.set(NO_SE_PUDO_RADICAR);
      void error;
    } finally {
      this.submitting.set(false);
    }
  }

  /**
   * Un «no» de la puerta, del orquestador o del CMS, dicho con el texto de su código (la sección `Gov.Tramite`). Se
   * queda en el formulario con sus respuestas: nada quedó radicado.
   */
  #rechazoDeLaPuerta(rechazo: RechazoDelFlujo): void {
    const codigo = rechazo.code;
    if (codigo === 'puerta.sesion_requerida' || rechazo.status === 401) {
      this.errorMessage.set(this.txt.inicieSesion);
      this.announce(this.txt.inicieSesion);
      return;
    }
    let mensaje = NO_SE_PUDO_RADICAR;
    if (codigo === 'pricing.price_not_found' || codigo === 'pricing.price_not_in_effect') {
      mensaje = this.txt.sinOferta;
    } else if (codigo.startsWith('payments.')) {
      mensaje = this.txt.tasaNoCobrada;
    } else if (codigo === 'gobierno.saga_not_found') {
      mensaje = this.txt.solicitudNoExiste;
      this.#llaveDeLaRadicacion = null;
    } else if (
      codigo === 'puerta.flujo_no_disponible' || codigo === 'gov.radicacion_no_disponible' || rechazo.transient || rechazo.origen === 'red'
    ) {
      mensaje = this.txt.radicacionNoDisponible;
    } else if (codigo === 'gov.radicacion_cerrada') {
      // La radicación de esta intención ya terminó (otra pestaña la cerró o se deshizo): la próxima es otra.
      this.#llaveDeLaRadicacion = null;
    }
    this.errorMessage.set(mensaje);
    this.announce(mensaje);
  }

  /** Radicada, por el camino que sea: el comprobante, la carpeta por releer, el aviso y el evento. */
  #radicada(summary: ApplicationSummary): void {
    this.confirmedApplication.set(summary);
    this.applicationsLoaded.set(false); // folder must refetch to include the new one
    this.navigate('receipt');
    this.announce(`Su solicitud quedó radicada con el número ${summary.reference}.`);
    this.applicationsubmitted.emit({ id: summary.id, reference: summary.reference });
  }

  async #radicar(service: GovServiceDetail, answers: Readonly<Record<string, string>>): Promise<void> {
    try {
      const summary = await this.#api.createApplication(this.apiBase(), {
        serviceId: service.id,
        answers,
        notificationConsent: { accepted: this.aceptaNotificacion(), textVersion: this.txt.versionDeLaAceptacion },
      });
      this.tasaCobrada.set(null);
      this.#radicada(summary);
    } catch (error) {
      // Radicar ya no degrada: fabricar un radicado local le daría al ciudadano un número
      // que no existe en ninguna agencia. Un 403 es "hay sesión pero no puede radicar":
      // se dice y se le deja EN EL FORMULARIO, con sus respuestas intactas — mandarlo a
      // la carpeta con "no es suya" sería responder otra pregunta.
      if (isGovForbidden(error)) {
        const message = 'Su cuenta no tiene permiso para radicar este trámite.';
        this.errorMessage.set(message);
        this.announce(message);
        return;
      }
      // Un 401 sí manda al panel de login: sin sesión no hay a nombre de quién radicar.
      if (
        this.handleCitizenDenied(error, {
          scope: 'folder',
          anonAnnouncement: 'Necesita iniciar sesión para radicar su solicitud.',
        })
      ) {
        return;
      }
      this.errorMessage.set(NO_SE_PUDO_RADICAR);
      void error;
    } finally {
      this.submitting.set(false);
    }
  }

  // ─── Mis solicitudes (SH-4) ─────────────────────────────────────────────────
  goToApplications(): void {
    this.accessNotice.set('');
    this.navigate('applications');
  }

  private async loadApplications(): Promise<void> {
    this.loading.set(true);
    try {
      const apps = await this.#api.applications(this.apiBase());
      this.applications.set(apps);
      this.applicationsLoaded.set(true);
      this.citizenAccess.set('ok');
      if (!this.#api.degraded) {
        consumirRadicacionDelEnlace();
      }
    } catch (error) {
      if (this.handleCitizenDenied(error, { scope: 'folder' })) {
        return;
      }
      this.errorMessage.set('No pudimos cargar sus solicitudes. Intente de nuevo.');
      void error;
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Traduce un 401/403 de la carpeta del ciudadano al estado que lo sabe pintar, y VACÍA
   * lo que ya no se puede mostrar. Devuelve `true` si el error era uno de esos dos, para
   * que quien llama corte ahí.
   *
   * Aterriza SIEMPRE en la vista `applications` (única que renderiza los paneles), venga
   * de donde venga (carpeta, detalle, adjuntar). Si no, el rechazo en el detalle dejaba al
   * usuario vidente sin ninguna señal: el aviso solo iba a la región aria-live (sr-only).
   *
   *  - **401 → `'anon'`**: no hay sesión. La carpeta queda HONESTA (`applications=[]` +
   *    `applicationsLoaded=true`) para que el badge del nav no siga mostrando un conteo
   *    viejo mientras el cuerpo pide iniciar sesión.
   *  - **403 con `scope:'folder'`**: la carpeta entera está vedada para esta cuenta. Se
   *    vacía igual, pero NO se ofrece login: ya hay sesión y volver a entrar no cambia nada.
   *  - **403 con `scope:'record'`**: el expediente pedido no es suyo. Su propia carpeta SÍ
   *    lo es, así que se vuelve al listado y se recarga, con el aviso de que ese no era
   *    suyo. Aquí es donde el mock pintaba el expediente de otro bajo el id pedido.
   *
   * En los tres casos se descarta el detalle abierto y el adjunto a medias: son de la
   * sesión que el servidor acaba de rechazar, y dejarlos en pantalla es la misma mentira.
   */
  private handleCitizenDenied(
    error: unknown,
    options: { scope: 'folder' | 'record'; anonAnnouncement?: string; forbiddenNotice?: string },
  ): boolean {
    const anon = isGovUnauthorized(error);
    if (!anon && !isGovForbidden(error)) {
      return false;
    }

    this.errorMessage.set('');
    this.activeApplication.set(null);
    this.activeThreadId.set(null);
    this.clearUpload();

    // 403 sobre UN expediente: la sesión vale y el listado propio sigue siendo legítimo.
    if (!anon && options.scope === 'record') {
      const notice =
        options.forbiddenNotice ??
        'Esa solicitud no es suya. Solo puede ver las solicitudes radicadas con su cuenta.';
      this.citizenAccess.set('ok');
      this.applicationsLoaded.set(false); // refrescar el listado real, no el que había
      if (this.view() !== 'applications') {
        this.navigate('applications');
      } else {
        void this.loadApplications();
      }
      // Después de navegar: `applyRoute` limpia el aviso en cada navegación del usuario.
      this.accessNotice.set(notice);
      this.announce(notice);
      return true;
    }

    this.citizenAccess.set(anon ? 'anon' : 'forbidden');
    this.accessNotice.set('');
    this.applications.set([]);
    this.applicationsLoaded.set(true);
    // Solo aquí se pinta el panel. La rama de arriba (403 sobre UN expediente) deja
    // `citizenAccess` en 'ok' y vuelve al listado propio: no hay panel que enfocar, y el
    // aviso viaja por la región aria-live.
    this.requestAccessPanelFocus();
    this.announce(
      anon
        ? (options.anonAnnouncement ?? 'Necesita iniciar sesión para ver sus solicitudes.')
        : 'Su cuenta no tiene acceso a esta carpeta de solicitudes.',
    );
    if (this.view() !== 'applications') {
      this.navigate('applications');
    }
    return true;
  }

  /**
   * Login del CMS de vuelta a ESTA página (con su hash, para caer en la misma vista).
   * Es un método y no un `computed` a propósito: el hash cambia con la navegación y un
   * computed cacheado devolvería el de la primera lectura.
   */
  loginUrl(): string {
    if (typeof window === 'undefined') {
      return LOGIN_PATH;
    }
    const here = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    return `${LOGIN_PATH}?returnUrl=${encodeURIComponent(here)}`;
  }

  openApplication(app: ApplicationSummary): void {
    this.accessNotice.set('');
    this.navigate('application', app.id);
  }

  private async loadApplication(id: string): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set('');
    try {
      const detail = await this.#api.application(this.apiBase(), id);
      this.activeApplication.set(detail);
      this.#llaveDelActo = null;
      this.activeThreadId.set(null);
      this.citizenAccess.set('ok');
      this.accessNotice.set('');
      // View was already set by `applyRoute` before dispatch — do not re-route.
    } catch (error) {
      // Deep-link a un expediente ajeno o sin sesión. 401 → panel "inicie sesión"; 403 →
      // de vuelta al listado con "no es suya". Nunca se pinta el expediente de otro.
      if (this.handleCitizenDenied(error, { scope: 'record' })) {
        return;
      }
      this.errorMessage.set('No pudimos abrir su solicitud. Intente de nuevo.');
      void error;
    } finally {
      this.loading.set(false);
    }
  }

  /** El paso que avisa el shell; entrar a «Revise sus respuestas» pide llevar la vista a la casilla. */
  onFormStep(step: string): void {
    this.formStep.set(step);
    this.#casillaPendiente.set(step === 'review');
  }

  /** La casilla de la notificación electrónica. */
  onNotificationConsentChange(event: Event): void {
    this.aceptaNotificacion.set((event.target as HTMLInputElement | null)?.checked === true);
  }

  /** Cómo le cuenta la consola al funcionario lo que el ciudadano contestó al radicar. */
  consentLabel(state: NotificationConsentState): string {
    switch (state) {
      case 'accepted':
        return this.txt.aceptada;
      case 'declined':
        return this.txt.noAceptada;
      default:
        return this.txt.noConsta;
    }
  }

  // ─── Subsanar (009, D-2) ─────────────────────────────────────────────────────
  resubmit(): void {
    const app = this.activeApplication();
    if (!app || !app.actions.includes('resubmit') || this.loading()) {
      return;
    }
    void this.#resubmit(app.id);
  }

  async #resubmit(applicationId: string): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set('');
    try {
      const detail = await this.#api.resubmit(this.apiBase(), applicationId, this.resubmitNote().trim(), this.#llavePara('subsanacion'));
      this.activeApplication.set(detail);
      this.#llaveDelActo = null;
      this.resubmitNote.set('');
      this.applicationsLoaded.set(false); // la carpeta refleja el nuevo estado
      this.announce(this.txt.subsanado);
    } catch (error) {
      if (this.handleCitizenDenied(error, { scope: 'record' })) {
        return;
      }
      this.#rechazoDelActo(error, this.txt.subsanarFallo, () => this.loadApplication(applicationId));
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Un «no» de un acto sobre el expediente, dicho por su código (009, T039): el expediente ya cambió —otro funcionario,
   * otra pestaña— o está cerrado, y entonces se relee para mostrar dónde quedó y el acto siguiente es otra intención; la
   * radicación no existe; o, sin código, el fallo de ese acto, y reintentar es la misma intención.
   */
  #rechazoDelActo(error: unknown, fallo: string, releer: () => Promise<void>): void {
    const code = isGovRechazoDelActo(error) ? error.code : '';
    const terminado =
      code === 'workflow.transition_not_allowed' ? this.txt.expedienteCambio
      : code === 'workflow.instance_closed' ? this.txt.expedienteCerrado
      : code === 'flow.original_no_encontrada' ? this.txt.solicitudNoExiste
      : null;
    if (terminado === null) {
      this.errorMessage.set(fallo);
      return;
    }
    this.#llaveDelActo = null;
    void releer().then(() => {
      this.errorMessage.set(terminado);
      this.announce(terminado);
    });
  }

  // ─── Subir documento ────────────────────────────────────────────────────────
  /**
   * T6: se RETIENE el `File`, no solo su nombre. Antes se guardaba `files[0].name` y el
   * objeto se soltaba — por eso el binario nunca salía del navegador y el expediente se
   * quedaba con un adjunto que no existía.
   */
  onDocumentFile(event: Event): void {
    const files = (event.target as HTMLInputElement | null)?.files;
    if (files && files.length > 0) {
      this.uploadFile.set(files[0]);
      this.uploadName.set(files[0].name);
    }
  }

  uploadDocument(): void {
    const app = this.activeApplication();
    const file = this.uploadFile();
    // Sin FICHERO no se sube: el nombre suelto ya no basta (era justo el bug de T6).
    if (!app || !file || this.loading()) {
      return;
    }
    void this.#upload(app.id, file);
  }

  async #upload(applicationId: string, file: File): Promise<void> {
    this.loading.set(true);
    try {
      const doc = await this.#api.uploadDocument(this.apiBase(), { applicationId, file });
      // Reflect the new document in the open detail (optimistic reconcile).
      this.activeApplication.update((current) =>
        current ? { ...current, documents: [...current.documents, doc] } : current,
      );
      this.clearUpload();
      this.announce(`Documento "${doc.name}" adjuntado.`);
    } catch (error) {
      // Sesión expirada a mitad del detalle, o expediente ajeno: se rebota a la carpeta
      // (antes fallaba en silencio — el aviso solo iba a la región sr-only y la vista de
      // detalle no pinta el panel). `handleCitizenDenied` ya suelta el fichero elegido.
      if (
        this.handleCitizenDenied(error, {
          scope: 'record',
          anonAnnouncement: 'Su sesión expiró. Inicie sesión para adjuntar el documento.',
          forbiddenNotice: 'No puede adjuntar documentos a una solicitud que no es suya.',
        })
      ) {
        return;
      }
      this.errorMessage.set('No pudimos subir el documento. Intente de nuevo.');
      void error;
    } finally {
      this.loading.set(false);
    }
  }

  private clearUpload(): void {
    this.uploadName.set('');
    this.uploadFile.set(null);
  }

  /** Etiqueta legible del peso de un adjunto (los bytes crudos no dicen nada al ciudadano). */
  documentSizeLabel(bytes: number | undefined): string {
    if (!bytes || bytes <= 0) {
      return '';
    }
    if (bytes < 1024) {
      return `${bytes} B`;
    }
    if (bytes < 1024 * 1024) {
      return `${Math.round(bytes / 1024)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  // ─── Correspondencia (SH-7) ─────────────────────────────────────────────────
  onThreadSelect(message: { id: string }): void {
    this.activeThreadId.set(message.id);
  }

  onSendMessage(event: { body: string }): void {
    const app = this.activeApplication();
    const body = event.body.trim();
    if (!app || body === '' || this.sendingMessage()) {
      return;
    }
    // Optimistic local append (no message-send endpoint in the contract; the
    // correspondence graph is server-driven via decisions, so we reflect locally).
    const local = {
      id: `local-${Date.now().toString(36)}`,
      author: 'Usted',
      body,
      createdAtUtc: new Date().toISOString(),
      outgoing: true,
    };
    this.activeApplication.update((current) =>
      current ? { ...current, messages: [...current.messages, local] } : current,
    );
    this.activeThreadId.set(local.id);
    this.announce('Mensaje enviado a la agencia.');
  }

  // ─── Funcionario: cola (SH-5) ───────────────────────────────────────────────
  goToQueue(): void {
    this.navigate('queue');
  }

  onConsoleFilterChange(filter: string): void {
    this.queueFilter.set(filter);

    // Los filtros de PLAZO no existen en el backend: `?status=overdue` no es un
    // estado y devolvería la cola vacía. Se resuelven acá, sobre las filas que
    // ya llegaron —que llegan todas, porque esta cola no pagina— y por eso no
    // se recarga: pedirle al servidor un estado que no conoce sería cambiar una
    // pantalla útil por una vacía sin que nada fallara.
    if (SLA_FILTERS.has(filter)) {
      return;
    }

    this.queueLoaded.set(false);
    void this.loadQueue();
  }

  /**
   * Las filas que ve la consola: las de la cola, recortadas por el filtro de
   * plazo cuando hay uno activo.
   *
   * `slaDaysLeft` es negativo cuando el término YA venció, así que «vencidas» es
   * `< 0` y no `<= 0`: un expediente que vence hoy todavía se puede atender, y
   * meterlo en la misma bolsa que los incumplidos le quita a la lista la única
   * cosa que la hace útil — saber cuáles ya son un problema.
   */
  readonly consoleRows = computed<readonly QueueCase[]>(() => {
    const filtro = this.queueFilter();
    const casos = this.queueCases();
    if (filtro === 'overdue') {
      return casos.filter((c) => c.slaDaysLeft < 0);
    }
    if (filtro === 'due-soon') {
      return casos.filter((c) => c.slaDaysLeft >= 0 && c.slaDaysLeft <= 7);
    }
    return casos;
  });

  private async loadQueue(): Promise<void> {
    this.loading.set(true);
    try {
      const cases = await this.#api.queue(this.apiBase(), this.agency(), this.queueFilter());
      this.queueCases.set(cases);
      this.queueLoaded.set(true);
      this.officerAccess.set('ok');
    } catch (error) {
      if (this.handleOfficerDenied(error)) {
        return;
      }
      this.errorMessage.set('No pudimos cargar la cola de casos. Intente de nuevo.');
      void error;
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Traduce un 401/403 de la consola del funcionario a `officerAccess` y vacía la cola/caso
   * para no dejar a la vista datos que ya no debe ver. Devuelve `true` si era ese error.
   * - 401 → `'anon'` (ofrecer login), 403 → `'forbidden'` (no autorizado; login no ayuda).
   */
  private handleOfficerDenied(error: unknown): boolean {
    const anon = isGovUnauthorized(error);
    if (!anon && !isGovForbidden(error)) {
      return false;
    }
    this.officerAccess.set(anon ? 'anon' : 'forbidden');
    this.errorMessage.set('');
    this.queueCases.set([]);
    this.activeCase.set(null);
    this.requestAccessPanelFocus();
    this.announce(anon
      ? 'Inicie sesión como funcionario para ver la cola.'
      : 'Su cuenta no tiene permiso de funcionario.');
    // Aterriza SIEMPRE en 'queue' (única vista que pinta el panel), venga de la cola o de
    // un expediente — igual que el ciudadano cae siempre en 'applications'.
    if (this.view() !== 'queue') {
      this.navigate('queue');
    }
    return true;
  }

  onConsoleRowAction(event: ConsoleRowActionEvent<QueueCase>): void {
    if (event.actionId === 'open') {
      this.openCase(event.row.id);
    }
  }

  openCase(caseId: string): void {
    this.navigate('case', caseId);
  }

  private async loadCase(caseId: string): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set('');
    try {
      const kase = await this.#api.case(this.apiBase(), caseId);
      this.activeCase.set(kase);
      this.#llaveDelActo = null;
      this.decisionNote.set('');
      this.officerAccess.set('ok');
      // View was already set by `applyRoute` before dispatch — do not re-route.
    } catch (error) {
      if (this.handleOfficerDenied(error)) {
        return;
      }
      this.errorMessage.set('No pudimos abrir el caso. Intente de nuevo.');
      void error;
    } finally {
      this.loading.set(false);
    }
  }

  backToQueue(): void {
    this.queueLoaded.set(false);
    this.navigate('queue');
  }

  // ─── Tomar el expediente (009, D-1) ─────────────────────────────────────────
  take(): void {
    const kase = this.activeCase();
    if (!kase || !kase.actions.includes('take') || this.loading()) {
      return;
    }
    void this.#take(kase.application.id);
  }

  async #take(caseId: string): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set('');
    try {
      const kase = await this.#api.take(this.apiBase(), caseId, this.#llavePara('toma'));
      this.activeCase.set(kase);
      this.#llaveDelActo = null;
      this.queueLoaded.set(false); // la cola refleja el nuevo estado
      this.announce(this.txt.tomado);
    } catch (error) {
      if (this.handleOfficerDenied(error)) {
        return;
      }
      this.#rechazoDelActo(error, this.txt.tomarFallo, () => this.loadCase(caseId));
    } finally {
      this.loading.set(false);
    }
  }

  // ─── Decisión (aprobar/rechazar/pedir info + nota) ──────────────────────────
  decide(outcome: DecisionOutcome): void {
    const kase = this.activeCase();
    // Sólo lo servido: una decisión que el proceso no permite desde aquí no sale (009, D-3).
    if (!kase || !kase.actions.includes(outcome) || this.loading()) {
      return;
    }
    void this.#decide(kase.application.id, outcome);
  }

  async #decide(caseId: string, outcome: DecisionOutcome): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set('');
    try {
      const kase = await this.#api.decide(this.apiBase(), {
        caseId,
        outcome,
        note: this.decisionNote().trim(),
      }, this.#llavePara(`decision-${outcome}`));
      this.activeCase.set(kase);
      this.#llaveDelActo = null;
      this.decisionNote.set('');
      this.queueLoaded.set(false); // queue must refetch to reflect the new status
      this.announce(`El caso pasó a: ${STATUS_LABELS[kase.application.status]}.`);
      this.casedecided.emit({ caseId, outcome });
    } catch (error) {
      // La sesión pudo expirar a mitad de la revisión, o perder el rol: mismo rebote.
      if (this.handleOfficerDenied(error)) {
        return;
      }
      this.#rechazoDelActo(error, 'No pudimos registrar la decisión. Intente de nuevo.', () => this.loadCase(caseId));
    } finally {
      this.loading.set(false);
    }
  }

  // ─── Labels / helpers (lenguaje claro) ──────────────────────────────────────
  statusLabel(status: ApplicationStatus): string {
    return STATUS_LABELS[status];
  }

  statusHint(status: ApplicationStatus): string {
    return STATUS_HINTS[status];
  }

  outcomeLabel(outcome: DecisionOutcome): string {
    return OUTCOME_LABELS[outcome];
  }

  /** El rótulo del botón de una decisión servida, de la sección `Gov.Tramite`. */
  actionLabel(outcome: DecisionOutcome): string {
    switch (outcome) {
      case 'approve':
        return this.txt.aprobar;
      case 'reject':
        return this.txt.rechazar;
      default:
        return this.txt.pedirInformacion;
    }
  }

  isClosed(status: ApplicationStatus): boolean {
    return isClosedStatus(status);
  }

  priorityLabel(priority: string): string {
    switch (priority) {
      case 'urgent':
        return 'Urgente';
      case 'high':
        return 'Alta';
      case 'low':
        return 'Baja';
      default:
        return 'Normal';
    }
  }

  slaLabel(daysLeft: number): string {
    if (daysLeft < 0) {
      return `Vencido hace ${Math.abs(daysLeft)} día(s)`;
    }
    if (daysLeft === 0) {
      return 'Vence hoy';
    }
    return daysLeft === 1 ? '1 día restante' : `${daysLeft} días restantes`;
  }

  /**
   * Qué decir del cobro de la tasa, o `''` cuando no hay nada que decir.
   *
   * **Las tres respuestas son distintas y ninguna se parece a las otras** (CMS#116):
   * un trámite exento no tiene cobro; uno con tasa y sin estado es «no consta», que
   * NO es «pagada»; y un estado conocido se traduce. Lo que no se reconoce se enseña
   * tal cual en vez de caer a un rótulo bonito: un estado nuevo del motor de pago
   * tiene que verse raro, no verse cobrado.
   */
  feeStatusLabel(feeStatus: string | null, feeMinor: number): string {
    if (!feeStatus) {
      return feeMinor > 0 ? 'Tasa: sin dato del cobro' : '';
    }
    switch (feeStatus) {
      case 'captured':
        return 'Tasa pagada';
      case 'authorized':
        return 'Tasa autorizada, sin cobrar';
      case 'pending':
      case 'requires-action':
        return 'Tasa pendiente de pago';
      case 'failed':
        return 'Cobro de la tasa rechazado';
      case 'cancelled':
        return 'Cobro de la tasa cancelado';
      case 'refunded':
        return 'Tasa devuelta';
      case 'unavailable':
        return 'No se pudo cobrar la tasa';
      default:
        return `Tasa: ${feeStatus}`;
    }
  }

  /**
   * Si esa tasa necesita que alguien la mire. Todo lo que no sea «cobrada» lo
   * necesita — incluido «no consta», que es justo el estado que nadie perseguiría si
   * se pintara igual que el resto.
   */
  feeNeedsAttention(feeStatus: string | null, feeMinor: number): boolean {
    return this.feeStatusLabel(feeStatus, feeMinor) !== '' && feeStatus !== 'captured';
  }

  feeLabel(feeMinor: number, currency: string): string {
    if (feeMinor <= 0) {
      return 'Gratuito';
    }
    return this.formatFee(feeMinor, currency);
  }

  // La tasa llega en unidades menores de SU moneda (ISO-4217: COP tiene 2 decimales), con la
  // misma tabla con la que el servidor la emite (CMS#196).
  formatFee(feeMinor: number, currency: string): string {
    return this.formatMoney(desdeMenores(feeMinor, currency), currency);
  }

  formatMoney(amount: number, currency: string): string {
    return formatearImporte(amount, currency);
  }

  formatDate(iso: string): string {
    if (!iso) {
      return '';
    }
    const value = iso.length <= 10 ? `${iso}T00:00:00` : iso;
    try {
      return new Intl.DateTimeFormat('es-CO', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date(value));
    } catch {
      return iso;
    }
  }

  /**
   * Publica en la región `aria-live` compartida (WCAG 4.1.3: cambios de estado sin recarga).
   *
   * GOV-BL-A11Y-05: esto era `this.announcement.set(message)`. Las señales comparan con
   * `Object.is`, así que volver a poner el MISMO string no notificaba, el DOM no cambiaba y
   * el lector no repetía — al ciudadano al que le niegan un segundo expediente ajeno el
   * "Esa solicitud no es suya" le llegaba en silencio. El arreglo NO es `set('')` + `set(msg)`:
   * las dos escrituras colapsan en un render y el '' nunca alcanza el DOM. Hace falta que las
   * dos escrituras estén separadas por un turno del event loop, y eso es exactamente lo que
   * hace `LiveAnnouncerService` — se reutiliza en vez de escribir un tercer mecanismo.
   */
  private announce(message: string): void {
    this.#announcer.announce(message);
  }
}

/** Las categorías de un catálogo, una vez cada una y en el orden en que aparecen. */
function categoriasDe(servicios: readonly GovService[]): readonly string[] {
  const vistas = new Set<string>();
  for (const servicio of servicios) {
    const categoria = servicio.category.trim();
    if (categoria) {
      vistas.add(categoria);
    }
  }
  return [...vistas];
}
