import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  InjectionToken,
  input,
  OnInit,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { HostIdentityService } from '@synergos/core';
import {
  coerceStringEnumInput,
  coerceTrimmedStringInput,
  createConfigInputTransform,
  omitUndefinedProperties,
  resolveConfigValue,
  ButtonComponent,
  SelectComponent,
  type SelectOption,
} from '@synergos/shared';
import type { ReservaProps, ServicioReservable } from '@synergos/contracts';
import {
  AVISOS_DE_LOS_FLUJOS,
  clasificarRechazo,
  elegirMensaje,
  formatearImporte,
  hayCoordinador,
  horaEnZona,
  t,
  zonaValida,
  type ClaseDeRechazo,
  type RechazoDelFlujo,
} from '@synergos/vitals-core';
import {
  diasAbiertos,
  esDiaDeLaSemana,
  franjaLegible,
  horasDelDia,
  minutosDe,
  rangoDelDia,
  ventanaDe,
  type Ventana,
} from './reserva.horario';
import {
  FLUJO_RESERVA,
  abrirReserva,
  cancelarReserva,
  cerrarReserva,
  consultarReserva,
  cotizarReserva,
  escribirYAsentar,
  franjasDelServicio,
  guardarEleccion,
  guardarPendiente,
  leerPendiente,
  llaveDeLaIntencion,
  misReservas,
  olvidarPendiente,
  tomarEleccion,
  type FranjaLeida,
  type Importe,
  type EleccionGuardada,
  type PaginaDeReservas,
  type PendienteGuardada,
  type ReservaAsentada,
  type ReservaLeida,
} from './reserva.strategy';
import {
  cancelableHasta,
  cancelarConfirmada,
  hayCancelacion,
  misCancelaciones,
  sePuedeCancelar,
  type CancelacionLeida,
} from './reserva.cancelacion';

/**
 * El `config` que manda el CMS tiene la forma de `ReservaProps`, GENERADO del record C# (ADR 0135):
 * lo del editor, el servicio reservable que eligió (leído de su ficha) y, del sitio (ADR 0137), por
 * dónde reserva y en qué zona horaria. El precio NO viaja: lo dice la cotización del servidor.
 */
export type ReservaConfig = Partial<ReservaProps>;

/** Por dónde reserva el elemento, como lo decide el CMS. Otra palabra no reserva. */
const CAMINOS = ['puerta', 'apagada', 'no-disponible'] as const;
type Camino = (typeof CAMINOS)[number];

/** El servicio tal como llega, o `undefined` si le falta algo para reservarse: no se completa. */
function servicioSaneado(valor: unknown): ServicioReservable | undefined {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) return undefined;
  const v = valor as Partial<Record<keyof ServicioReservable, unknown>>;
  const id = coerceTrimmedStringInput(v.id);
  const nombre = coerceTrimmedStringInput(v.nombre);
  const duracion = typeof v.duracionMinutos === 'number' && Number.isInteger(v.duracionMinutos) ? v.duracionMinutos : 0;
  const dias = Array.isArray(v.dias) ? [...new Set(v.dias.filter(esDiaDeLaSemana))] : [];
  const abre = coerceTrimmedStringInput(v.abre);
  const cierra = coerceTrimmedStringInput(v.cierra);
  const desde = abre === undefined ? null : minutosDe(abre);
  const hasta = cierra === undefined ? null : minutosDe(cierra);
  if (!id || !nombre || duracion <= 0 || dias.length === 0 || desde === null || hasta === null || desde >= hasta) {
    return undefined;
  }
  // Sin un plazo que se lea, `NaN`: nunca se ofrece cancelar en línea, porque no se sabe lo que la agenda dejará (D-011-R2).
  const plazo =
    typeof v.plazoCancelacionHoras === 'number' && Number.isInteger(v.plazoCancelacionHoras) && v.plazoCancelacionHoras >= 0
      ? v.plazoCancelacionHoras
      : Number.NaN;
  return {
    id,
    nombre,
    duracionMinutos: duracion,
    dias,
    abre: abre as string,
    cierra: cierra as string,
    plazoCancelacionHoras: plazo,
  };
}

/** Los servicios que el bloque ofrece, cada uno saneado; los incompletos no se ofrecen. Sin ninguno, `undefined`. */
function serviciosSaneados(valor: unknown): ServicioReservable[] | undefined {
  if (!Array.isArray(valor)) return undefined;
  const servicios = valor.map(servicioSaneado).filter((s): s is ServicioReservable => s !== undefined);
  return servicios.length > 0 ? servicios : undefined;
}

/**
 * Lo que llega en `config`, saneado. Exportado: `contrato-synhost.spec.ts` lo ejecuta con el
 * `config` real de la vista.
 */
export function sanitizeReservaConfig(value: ReservaConfig): ReservaConfig {
  return omitUndefinedProperties<ReservaProps>({
    heading: coerceTrimmedStringInput(value.heading),
    subheading: coerceTrimmedStringInput(value.subheading),
    servicio: servicioSaneado(value.servicio),
    servicios: serviciosSaneados(value.servicios),
    enlaceAlternativo: coerceTrimmedStringInput(value.enlaceAlternativo),
    camino: coerceStringEnumInput(value.camino, CAMINOS),
    zona: coerceTrimmedStringInput(value.zona),
  });
}

/** El reloj de la pantalla: qué horas de hoy ya pasaron. Los specs lo fijan. */
export const RESERVA_RELOJ = new InjectionToken<() => number>('RESERVA_RELOJ', {
  providedIn: 'root',
  factory: () => () => Date.now(),
});

/**
 * El parámetro de la consulta con el que llega la reserva del enlace del aviso: el de
 * `Synergos:Puerta:Flujos:reservas.servicio:Aviso:Ruta` del CMS, que `gate:avisos` (G-15) cruza.
 */
export const PARAMETRO_DE_LA_RESERVA = AVISOS_DE_LOS_FLUJOS[FLUJO_RESERVA].parametro;

/** Qué pinta el elemento. Las cuatro primeras no llaman a nada. */
export type Pantalla =
  | 'apagada'
  | 'no-disponible'
  | 'sin-servicio'
  | 'sesion'
  | 'elegir'
  | 'revisando'
  | 'apartada'
  | 'sin-respuesta'
  | 'desconocida'
  | 'confirmada';

/** En qué punto de la reserva está la pantalla. */
type Paso =
  | { readonly tipo: 'elegir' }
  | { readonly tipo: 'revisando' }
  | { readonly tipo: 'apartada'; readonly reserva: ReservaLeida }
  | { readonly tipo: 'sin-respuesta'; readonly pendiente: PendienteGuardada }
  | { readonly tipo: 'desconocida'; readonly id: string }
  | { readonly tipo: 'confirmada'; readonly reserva: ReservaLeida };

/**
 * Las franjas del día elegido, de la lectura de la agenda (NB-3). `sin-lectura`: la puerta no la tiene o no
 * contestó, y se ofrecen las horas del horario sin marcar ninguna (el modo de antes de NB-2/NB-3).
 */
type Lectura =
  | { readonly estado: 'sin-lectura' }
  | { readonly estado: 'leyendo'; readonly dia: string }
  | { readonly estado: 'ok'; readonly dia: string; readonly franjas: readonly FranjaLeida[] };

/** «Mis reservas»: cerrada, leyéndose, leída o lo que dijo la puerta. */
type Mias =
  | { readonly estado: 'cerrado' }
  | { readonly estado: 'cargando' }
  | { readonly estado: 'ok'; readonly pagina: PaginaDeReservas }
  | { readonly estado: 'error'; readonly mensaje: string };

/** La cotización de la franja elegida: el total es SIEMPRE el del servidor. */
type Cotizacion =
  | { readonly estado: 'nada' }
  | { readonly estado: 'cotizando' }
  | { readonly estado: 'ok'; readonly total: Importe | null };

/** Los rechazos que piden elegir otra hora: la franja ya no sirve. */
const DE_LA_FRANJA = new Set([
  'booking.at_capacity',
  'booking.slot_taken',
  'booking.insufficient_capacity',
  'booking.outside_opening_hours',
  'booking.crosses_midnight',
  'booking.bad_slot_length',
  'reservas.franja_invalida',
  'booking.window_in_the_past',
  'booking.hold_expired',
  'booking.hold_released',
]);

/** Una reserva deshecha sin rechazo que la explique: la franja venció (el abandono la suelta). */
const SIN_MOTIVO: RechazoDelFlujo = {
  code: 'booking.hold_expired',
  status: 0,
  transient: false,
  detail: '',
  origen: 'servidor',
  extra: {},
};

/**
 * Los textos de la pantalla, del diccionario `Booking.Slot` que declara `ReservaProps` (ADR 0136).
 * El respaldo es el es-CO de uSync: es lo que se ve standalone, o si la página no publicó la sección.
 */
function textosDeReserva() {
  return {
    dia: t('Booking.Slot.Day', 'Día'),
    hora: t('Booking.Slot.Time', 'Hora'),
    duracion: t('Booking.Slot.Duration', 'Duración'),
    minutos: t('Booking.Slot.Minutes', 'min'),
    total: t('Booking.Slot.Total', 'Total'),
    cotizando: t('Booking.Slot.Quoting', 'Calculando el total'),
    iniciarSesion: t('Booking.Slot.SignIn', 'Inicia sesión para reservar'),
    reservar: t('Booking.Slot.Reserve', 'Reservar esta hora'),
    apartada: t('Booking.Slot.Pending', 'Tu franja está apartada. Confirma para pagar y asegurarla.'),
    confirmar: t('Booking.Slot.Confirm', 'Confirmar y pagar'),
    cancelar: t('Booking.Slot.Cancel', 'Cancelar la reserva'),
    confirmada: t('Booking.Slot.Confirmed', 'Reserva confirmada'),
    numero: t('Booking.Slot.Number', 'Número de reserva'),
    cancelada: t('Booking.Slot.Cancelled', 'Reserva cancelada: no se cobró nada.'),
    revisando: t('Booking.Slot.Checking', 'Revisando el estado de tu reserva'),
    revisar: t('Booking.Slot.Check', 'Revisar mi reserva'),
    noDisponible: t('Booking.Slot.Unavailable', 'La reserva en línea no está disponible ahora.'),
    alternativa: t('Booking.Slot.Alternative', 'Escríbenos para reservar'),
    noConfigurado: t('Booking.Slot.NotConfigured', 'Este bloque todavía no tiene un servicio reservable.'),
    conElNegocio: t('Booking.Slot.ManageWithBusiness', 'Para cambiar o cancelar una reserva confirmada, contacta al negocio.'),
    sinCupo: t('Booking.Slot.Full', 'sin cupo'),
    servicioElegible: t('Booking.Slot.Service', 'Servicio'),
    sinHoras: t('Booking.Slot.NoTimesLeft', 'No quedan horas libres ese día. Elige otro.'),
    apartadaHasta: t('Booking.Slot.HeldUntil', 'Apartada hasta las'),
    misReservas: t('Booking.Slot.MyBookings', 'Mis reservas'),
    sinReservas: t('Booking.Slot.NoBookings', 'Todavía no tienes reservas.'),
    proximas: t('Booking.Slot.Upcoming', 'Próximas'),
    pasadas: t('Booking.Slot.PastBookings', 'Pasadas'),
    cancelableHasta: t('Booking.Slot.CancelUntil', 'Puedes cancelarla en línea, y te devolvemos todo, hasta el'),
    preguntaCancelar: t('Booking.Slot.CancelQuestion', '¿Cancelar esta reserva?'),
    seDevuelve: t('Booking.Slot.RefundAll', 'Te devolvemos'),
    sinCobro: t('Booking.Slot.NothingCharged', 'No se cobró nada.'),
    siCancelar: t('Booking.Slot.CancelYes', 'Sí, cancelar'),
    volver: t('Booking.Slot.Back', 'Volver'),
    canceladaHecha: t('Booking.Slot.CancelledDone', 'Reserva cancelada.'),
    devuelto: t('Booking.Slot.Refunded', 'Te devolvemos al mismo medio de pago'),
    estadoCancelada: t('Booking.Slot.States.Cancelled', 'Cancelada'),
    estados: {
      Running: t('Booking.Slot.States.Running', 'Apartada, sin confirmar'),
      Completed: t('Booking.Slot.States.Completed', 'Confirmada'),
      Compensating: t('Booking.Slot.States.Compensating', 'Cancelándose'),
      // Deshecha: la cancelaste tú, o no se pudo completar (la hora se llenó, el pago no pasó). Nada quedó cobrado.
      Compensated: t('Booking.Slot.States.Compensated', 'Sin completar (sin cobro)'),
      CompensationFailed: t('Booking.Slot.States.CompensationFailed', 'En revisión por el negocio'),
    } as Readonly<Record<string, string>>,
  } as const;
}

/** Un texto por `code` (los de `contracts/puerta-y-orquestador.md` de la línea) y uno por clase. */
function rechazosDeReserva(): {
  readonly porCodigo: Readonly<Record<string, string>>;
  readonly porClase: Readonly<Record<ClaseDeRechazo, string>>;
} {
  const tomada = t('Booking.Slot.Errors.Taken', 'Esa hora ya no está. Elige otra.');
  const fuera = t('Booking.Slot.Errors.OutsideHours', 'Esa hora está fuera del horario del servicio.');
  const pasada = t('Booking.Slot.Errors.Past', 'Esa hora ya pasó.');
  const vencida = t(
    'Booking.Slot.Errors.Expired',
    'Tu franja venció antes de confirmar. Si se alcanzó a cobrar, se devuelve entero. Elige otra hora.',
  );
  const noReservable = t('Booking.Slot.Errors.NotBookable', 'Este servicio no se puede reservar en línea ahora.');
  const pago = t('Booking.Slot.Errors.Payment', 'El pago no pasó. Puedes intentar de nuevo.');
  const ocupada = t('Booking.Slot.Errors.Busy', 'Estamos terminando otra operación sobre esta reserva. Intenta en un momento.');
  const generico = t('Booking.Slot.Errors.Generic', 'Algo falló. Revisa el estado de tu reserva antes de intentar de nuevo.');
  return {
    porCodigo: {
      'booking.at_capacity': tomada,
      'booking.slot_taken': tomada,
      'booking.insufficient_capacity': tomada,
      'booking.outside_opening_hours': fuera,
      'booking.crosses_midnight': fuera,
      'booking.bad_slot_length': fuera,
      'reservas.franja_invalida': fuera,
      'booking.window_in_the_past': pasada,
      'booking.hold_expired': vencida,
      'booking.hold_released': vencida,
      'reservas.servicio_no_reservable': noReservable,
      'booking.resource_not_found': noReservable,
      'pricing.price_not_found': noReservable,
      'pricing.price_not_in_effect': noReservable,
      'pricing.no_price': noReservable,
      'payments.declined': pago,
      'payments.payment_declined': pago,
      'payments.payment_failed': pago,
      'payments.capture_failed': pago,
      'flow.busy': ocupada,
      'reservas.compensation_in_flight': ocupada,
      'booking.cancellation_too_late': t('Booking.Slot.Errors.TooLate', 'Ya no se cancela en línea: el plazo de este servicio venció.'),
      'booking.already_cancelled': t('Booking.Slot.Errors.AlreadyCancelled', 'Esta reserva ya estaba cancelada.'),
    },
    porClase: {
      sesion: t('Booking.Slot.SignIn', 'Inicia sesión para reservar'),
      reintentable: generico,
      no_disponible: t('Booking.Slot.Unavailable', 'La reserva en línea no está disponible ahora.'),
      defecto: generico,
      negado: generico,
    },
  };
}

/**
 * El parámetro con el que el botón de una ficha lleva a «Reservar» (`?servicio=`): el mismo que lee el formulario de
 * solicitud (D-016-C24). Trae el nombre del servicio —o su clave— y preselecciona ese servicio.
 */
export const PARAMETRO_DEL_SERVICIO = 'servicio';

const normalizado = (texto: string): string =>
  texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/**
 * El servicio que pide la dirección (`?servicio=`), entre los ofrecidos: por su clave, por su nombre, o por el comienzo de
 * su nombre si sólo uno empieza así («Masaje terapéutico» → «Masaje terapéutico · 60 min»). Si no, ninguno: no se adivina.
 */
export function servicioDelEnlace(ofrecidos: readonly ServicioReservable[], busqueda: string): ServicioReservable | undefined {
  const pedido = new URLSearchParams(busqueda).get(PARAMETRO_DEL_SERVICIO)?.trim();
  if (!pedido) return undefined;
  const buscado = normalizado(pedido);
  const exacto = ofrecidos.find((s) => s.id === pedido || normalizado(s.nombre) === buscado);
  if (exacto) return exacto;
  const empiezan = ofrecidos.filter((s) => normalizado(s.nombre).startsWith(buscado));
  return empiezan.length === 1 ? empiezan[0] : undefined;
}

/** La reserva del enlace del aviso: `?reserva={id}`. Vacío sin ella. */
function reservaDelEnlace(): string {
  if (typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.search).get(PARAMETRO_DE_LA_RESERVA)?.trim() ?? '';
}

/** La consulta de la página sin `?reserva=`: se usa una vez, y lo que quede lo reabriría cada recarga. */
function consultaSinLaReserva(): URLSearchParams {
  const consulta = new URLSearchParams(window.location.search);
  consulta.delete(PARAMETRO_DE_LA_RESERVA);
  return consulta;
}

function consumirReservaDelEnlace(): void {
  if (typeof window === 'undefined' || !new URLSearchParams(window.location.search).has(PARAMETRO_DE_LA_RESERVA)) return;
  const texto = consultaSinLaReserva().toString();
  window.history.replaceState(window.history.state, '', `${window.location.pathname}${texto ? `?${texto}` : ''}${window.location.hash}`);
}

/**
 * `<synergos-reserva>` — la reserva de un servicio por franja (011-booking-reserva, ADR 0140).
 *
 * <p>El servicio es el de la página: lo eligió el editor y el CMS lo manda con su duración, sus
 * días y su horario. En una página que no es una ficha («Reservar») el CMS manda los servicios
 * reservables del sitio y quien reserva elige primero uno (D-011-R1). Al elegir el día, la agenda dice qué horas quedan libres (la lectura
 * `disponibilidad`, abierta también a quien no inició sesión); sin esa lectura se ofrecen las del
 * horario sin marcar ninguna. El total lo cotiza el servidor. Reservar es de miembros: sin sesión,
 * el enlace al login, que vuelve aquí con la misma franja elegida.</p>
 *
 * <p>Todo va por el `<synergos-flujo>` que la vista coloca alrededor (`reserva.strategy.ts`): abrir
 * aparta y autoriza, confirmar captura y confirma, cancelar deshace lo no confirmado. Lo que la
 * pantalla afirma sale de la respuesta del servidor; si no contestó con la reserva, se consulta
 * antes de decir nada. Una reserva pendiente se resuelve —terminar o cancelar— antes de abrir otra.</p>
 *
 * <p>Con `apagada` el elemento muestra el enlace alternativo del editor; con `no-disponible`, o sin
 * coordinador arriba, lo dice. En los dos casos no llama a nada.</p>
 */
@Component({
  selector: 'synergos-reserva',
  standalone: true,
  templateUrl: './reserva.html',
  styleUrl: './reserva.scss',
  imports: [ButtonComponent, NgTemplateOutlet, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'sg-reserva' },
})
export class ReservaElementComponent implements OnInit {
  readonly #identidad = inject(HostIdentityService);
  readonly #reloj = inject(RESERVA_RELOJ);
  /** El `<synergos-reserva>`: desde él la reserva encuentra, por ancestro, su `<synergos-flujo>`. */
  readonly #host: HTMLElement = inject(ElementRef<HTMLElement>).nativeElement;

  // ── Lo que el CMS pasa ─────────────────────────────────────────────────

  readonly config = input<ReservaConfig | undefined, unknown>(undefined, {
    transform: createConfigInputTransform<ReservaProps>(sanitizeReservaConfig),
  });
  readonly headingInput = input<string | undefined>(undefined, { alias: 'heading' });
  readonly subheadingInput = input<string | undefined>(undefined, { alias: 'subheading' });

  readonly txt = textosDeReserva();
  readonly #rechazos = rechazosDeReserva();

  constructor() {
    afterNextRender(() => this.#pintado.set(true));
  }

  readonly heading = computed(() =>
    resolveConfigValue(
      coerceTrimmedStringInput(this.headingInput()),
      this.config()?.heading,
      t('Booking.Slot.Defaults.Heading', 'Reserva tu cita'),
    ),
  );
  readonly subheading = computed(() =>
    resolveConfigValue(coerceTrimmedStringInput(this.subheadingInput()), this.config()?.subheading, ''),
  );
  /** Lo que el bloque ofrece: los servicios del sitio en «Reservar», o el de la ficha. */
  readonly ofrecidos = computed<readonly ServicioReservable[]>(() => {
    const config = this.config();
    return config?.servicios ?? (config?.servicio ? [config.servicio] : []);
  });
  /** Quien reserva elige el servicio: el bloque no trae uno de entrada y ofrece alguno. */
  readonly eligeServicio = computed(() => !this.config()?.servicio && this.ofrecidos().length > 0);
  /** La clave del servicio elegido entre los ofrecidos. */
  readonly servicioElegido = signal('');
  /**
   * Lo que se le pasa al átomo `syn-select`: el elegido, desde el primer pintado. El átomo fija `value` antes de pintar sus
   * opciones, y un servicio que llega ya elegido (lo pendiente, lo de antes del login, `?servicio=`) se perdería y mostraría
   * «—»; pasado después, sus opciones ya existen.
   */
  readonly valorDelServicio = computed(() => (this.#pintado() ? this.servicioElegido() : ''));
  readonly #pintado = signal(false);
  /** Las opciones del átomo `syn-select` en «Reservar»: «—» y los servicios ofrecidos, por su nombre. */
  readonly opcionesDeServicio = computed<readonly SelectOption[]>(() => [
    { value: '', label: '—' },
    ...this.ofrecidos().map((s) => ({ value: s.id, label: s.nombre })),
  ]);
  readonly servicio = computed<ServicioReservable | null>(
    () => this.config()?.servicio ?? this.ofrecidos().find((s) => s.id === this.servicioElegido()) ?? null,
  );
  readonly enlaceAlternativo = computed(() => this.config()?.enlaceAlternativo ?? '');
  /** Sin camino declarado no se reserva: el CMS lo manda siempre, y standalone no hay puerta. */
  readonly camino = computed<Camino>(() => (this.config()?.camino as Camino | undefined) ?? 'no-disponible');
  readonly zona = computed(() => {
    const zona = this.config()?.zona;
    return zonaValida(zona) ? zona : null;
  });

  readonly #locale = typeof document !== 'undefined' && document.documentElement.lang ? document.documentElement.lang : 'es-CO';

  // ── Estado de pantalla ─────────────────────────────────────────────────

  readonly paso = signal<Paso>({ tipo: 'elegir' });
  /** La puerta o el coordinador dijeron que la reserva no está abierta aquí. */
  readonly noDisponible = signal(false);
  /** La puerta contestó que falta la sesión (venció, o se llegó por el enlace del aviso sin ella). */
  readonly sesionRequerida = signal(false);
  /** Una escritura en vuelo: no se pide dos veces. */
  readonly ocupado = signal(false);
  /** Lo que se le dice a la persona: la región viva existe siempre y sólo cambia su texto (regla 42). */
  readonly aviso = signal('');

  readonly dia = signal('');
  readonly hora = signal('');
  readonly cotizacion = signal<Cotizacion>({ estado: 'nada' });
  #cotizacionEnCurso = 0;
  readonly lectura = signal<Lectura>({ estado: 'sin-lectura' });
  #lecturaEnCurso = 0;
  readonly mias = signal<Mias>({ estado: 'cerrado' });
  /** Las cancelaciones completadas de quien reservó, por la reserva que cancela cada una (D-011-R2). */
  readonly cancelaciones = signal<ReadonlyMap<string, CancelacionLeida>>(new Map());
  /** La reserva confirmada que se está por cancelar: se pregunta antes, con lo que se devuelve. */
  readonly porCancelar = signal<string | null>(null);
  /** Si la vista puso el coordinador de la cancelación: sin él no se ofrece cancelar (degradar por ausencia). */
  readonly conCancelacion = signal(false);

  /** La reserva del enlace del aviso, ya fuera de la URL: sólo el login la devuelve al volver. */
  #reservaDelEnlace = '';

  /** Con el CMS delante y sin miembro: reservar pide la sesión ANTES de cualquier llamada. */
  readonly sinMiembro = computed(() => this.#identidad.hasHost() && !this.#identidad.isAuthenticated());

  readonly pantalla = computed<Pantalla>(() => {
    const camino = this.camino();
    if (camino === 'apagada') return 'apagada';
    if (camino !== 'puerta' || this.noDisponible()) return 'no-disponible';
    if ((!this.servicio() && !this.eligeServicio()) || !this.zona()) return 'sin-servicio';
    if (this.sesionRequerida()) return 'sesion';
    return this.paso().tipo;
  });

  readonly dias = computed(() => {
    const servicio = this.servicio();
    const zona = this.zona();
    return servicio && zona ? diasAbiertos(servicio, zona, this.#reloj(), this.#locale) : [];
  });

  /** Las franjas que leyó la agenda para el día elegido, o `null` si no las hay (se ofrece el horario). */
  readonly #franjasDelDia = computed(() => {
    const lectura = this.lectura();
    return lectura.estado === 'ok' && lectura.dia === this.dia() ? lectura.franjas : null;
  });

  /** Si las horas que se ofrecen salen de la agenda: sólo entonces una se marca libre o sin cupo. */
  readonly conLectura = computed(() => this.#franjasDelDia() !== null);

  readonly horas = computed(() => {
    const servicio = this.servicio();
    const zona = this.zona();
    const dia = this.dia();
    if (!servicio || !zona || !dia) return [];
    const franjas = this.#franjasDelDia();
    if (!franjas) return horasDelDia(servicio, dia, zona, this.#reloj());
    const ahora = this.#reloj();
    return franjas.filter((f) => Date.parse(f.ventana.start) > ahora).map((f) => horaEnZona(f.ventana.start, zona));
  });

  /** Las horas que la agenda dio sin cupo: se ven, y no se eligen. */
  readonly llenas = computed(() => {
    const zona = this.zona();
    const franjas = this.#franjasDelDia();
    return new Set(zona && franjas ? franjas.filter((f) => f.libres <= 0).map((f) => horaEnZona(f.ventana.start, zona)) : []);
  });

  /** La agenda contestó y ese día no queda ninguna hora libre. */
  readonly sinHorasLibres = computed(() => this.conLectura() && this.horas().every((h) => this.llenas().has(h)));

  /** La franja elegida, como viaja. */
  readonly ventana = computed<Ventana | null>(() => {
    const servicio = this.servicio();
    const zona = this.zona();
    return servicio && zona && this.dia() && this.hora() ? ventanaDe(servicio, this.dia(), this.hora(), zona) : null;
  });

  /** Reservar exige la franja, el total ya cotizado por el servidor y nada en vuelo. */
  readonly puedeReservar = computed(
    () => this.ventana() !== null && this.cotizacion().estado === 'ok' && !this.ocupado() && !this.sinMiembro(),
  );

  readonly duracion = computed(() => {
    const servicio = this.servicio();
    return servicio ? `${this.txt.duracion}: ${servicio.duracionMinutos} ${this.txt.minutos}` : '';
  });

  /** La reserva en pantalla (apartada o confirmada), para el comprobante. */
  readonly reserva = computed<ReservaLeida | null>(() => {
    const paso = this.paso();
    return paso.tipo === 'apartada' || paso.tipo === 'confirmada' ? paso.reserva : null;
  });

  /** «Mis reservas» es de miembros, con la reserva abierta en este sitio. */
  readonly puedeVerMias = computed(
    () => !this.sinMiembro() && !['apagada', 'no-disponible', 'sin-servicio', 'sesion'].includes(this.pantalla()),
  );

  /** Las de «mis reservas» que todavía no terminan, y las que ya pasaron. */
  readonly proximas = computed(() => this.#mias().filter((r) => this.#porVenir(r)));
  readonly pasadas = computed(() => this.#mias().filter((r) => !this.#porVenir(r)));

  readonly #mias = computed<readonly ReservaLeida[]>(() => {
    const mias = this.mias();
    return mias.estado === 'ok' ? mias.pagina.reservas : [];
  });

  #porVenir(r: ReservaLeida): boolean {
    return r.ventana !== null && Date.parse(r.ventana.end) > this.#reloj();
  }

  ngOnInit(): void {
    if (this.camino() !== 'puerta' || !this.zona() || (!this.servicio() && !this.eligeServicio())) return;
    if (!hayCoordinador(this.#host, FLUJO_RESERVA)) {
      this.noDisponible.set(true);
      return;
    }
    this.conCancelacion.set(hayCancelacion(this.#host));

    const delEnlace = reservaDelEnlace();
    consumirReservaDelEnlace();
    if (delEnlace) {
      this.#reservaDelEnlace = delEnlace;
      if (this.sinMiembro()) {
        this.sesionRequerida.set(true);
        return;
      }
      void this.revisar(delEnlace);
      return;
    }

    // En «Reservar» se entra con el servicio que tiene algo pendiente, el que se eligió antes de ir al login o el que
    // pide el botón de la ficha (?servicio=).
    let eleccionDeEntrada: EleccionGuardada | null = null;
    if (this.eligeServicio()) {
      const ofrecidos = this.ofrecidos();
      const conEleccion = ofrecidos.map((s) => ({ servicio: s, eleccion: tomarEleccion(s.id) })).find((x) => x.eleccion);
      const busqueda = typeof window === 'undefined' ? '' : window.location.search;
      const deEntrada =
        ofrecidos.find((s) => leerPendiente(s.id)) ?? conEleccion?.servicio ?? servicioDelEnlace(ofrecidos, busqueda);
      if (deEntrada) this.servicioElegido.set(deEntrada.id);
      eleccionDeEntrada = conEleccion?.servicio.id === deEntrada?.id ? (conEleccion?.eleccion ?? null) : null;
    }
    const servicio = this.servicio();
    if (!servicio) return;

    const pendiente = leerPendiente(servicio.id);
    if (pendiente?.id) {
      void this.revisar(pendiente.id);
    } else if (pendiente) {
      this.paso.set({ tipo: 'sin-respuesta', pendiente });
      this.aviso.set(this.#rechazos.porClase.reintentable);
    } else {
      // De vuelta del login: la misma franja que se eligió antes de ir.
      const eleccion = this.eligeServicio() ? eleccionDeEntrada : tomarEleccion(servicio.id);
      if (eleccion) {
        this.dia.set(eleccion.dia);
        this.hora.set(eleccion.hora);
        void this.leerFranjas();
        void this.cotizar();
      }
    }
  }

  // ── Elegir ─────────────────────────────────────────────────────────────

  /** El servicio, en «Reservar»: cambiarlo empieza la elección de nuevo. */
  elegirServicio(id: string): void {
    this.servicioElegido.set(id);
    this.dia.set('');
    this.hora.set('');
    this.#cotizacionEnCurso++;
    this.cotizacion.set({ estado: 'nada' });
    this.#lecturaEnCurso++;
    this.lectura.set({ estado: 'sin-lectura' });
    this.aviso.set('');
  }

  elegirDia(evento: Event): void {
    this.dia.set((evento.target as HTMLSelectElement | null)?.value ?? '');
    this.hora.set('');
    this.#cotizacionEnCurso++;
    this.cotizacion.set({ estado: 'nada' });
    void this.leerFranjas();
  }

  /**
   * Las franjas del día elegido, de la agenda. Sin sesión también: la puerta abre esta lectura a invitados, con
   * su freno. Si no contesta, se ofrece el horario sin marcar ninguna; lo que quede libre lo dice abrir.
   */
  async leerFranjas(): Promise<void> {
    const servicio = this.servicio();
    const zona = this.zona();
    const dia = this.dia();
    const turno = ++this.#lecturaEnCurso;
    const rango = servicio && zona && dia && this.pantalla() === 'elegir' ? rangoDelDia(dia, zona) : null;
    if (!servicio || !rango) {
      this.lectura.set({ estado: 'sin-lectura' });
      return;
    }
    this.lectura.set({ estado: 'leyendo', dia });
    const r = await franjasDelServicio(this.#host, servicio.id, rango);
    if (turno !== this.#lecturaEnCurso) return;
    this.lectura.set(r.ok ? { estado: 'ok', dia, franjas: r.valor } : { estado: 'sin-lectura' });
    if (this.llenas().has(this.hora())) {
      this.hora.set('');
      this.#cotizacionEnCurso++;
      this.cotizacion.set({ estado: 'nada' });
    }
  }

  /** Quien va a iniciar sesión vuelve a la misma franja: se guarda antes de irse. */
  recordarEleccion(): void {
    const servicio = this.servicio();
    if (servicio && this.dia() && this.hora()) guardarEleccion(servicio.id, { dia: this.dia(), hora: this.hora() });
  }

  elegirHora(evento: Event): void {
    this.hora.set((evento.target as HTMLSelectElement | null)?.value ?? '');
    void this.cotizar();
  }

  /** El total de la franja elegida, del servidor. Sin miembro no se pide: la puerta es de miembros. */
  async cotizar(): Promise<void> {
    const servicio = this.servicio();
    const ventana = this.ventana();
    const turno = ++this.#cotizacionEnCurso;
    if (!servicio || !ventana || this.sinMiembro() || this.pantalla() !== 'elegir') {
      this.cotizacion.set({ estado: 'nada' });
      return;
    }
    this.cotizacion.set({ estado: 'cotizando' });
    const r = await cotizarReserva(this.#host, servicio.id, ventana);
    if (turno !== this.#cotizacionEnCurso) return;
    if (r.ok) {
      this.cotizacion.set({ estado: 'ok', total: r.valor });
      this.aviso.set('');
      return;
    }
    this.cotizacion.set({ estado: 'nada' });
    this.#rechazado(r.rechazo);
  }

  /**
   * Abre la reserva de la franja elegida. Si hay una pendiente de este servicio —la dejó otro bloque
   * de la página, o una vuelta del login— no abre otra: la pone en pantalla para terminarla o
   * cancelarla.
   */
  async reservar(): Promise<void> {
    const servicio = this.servicio();
    const ventana = this.ventana();
    if (!servicio || !ventana || !this.puedeReservar() || this.pantalla() !== 'elegir') return;
    const pendiente = leerPendiente(servicio.id);
    if (pendiente) {
      if (pendiente.id) {
        await this.revisar(pendiente.id);
      } else {
        this.paso.set({ tipo: 'sin-respuesta', pendiente });
        this.aviso.set(this.#rechazos.porClase.reintentable);
      }
      return;
    }
    await this.#abrir({ servicio: servicio.id, ventana, llave: llaveDeLaIntencion(servicio.id, ventana), id: null });
  }

  /** Abrir no contestó: se vuelve a pedir la MISMA intención, con la misma llave. */
  async reintentar(): Promise<void> {
    const paso = this.paso();
    if (paso.tipo !== 'sin-respuesta' || this.ocupado()) return;
    await this.#abrir(paso.pendiente);
  }

  async #abrir(pendiente: PendienteGuardada): Promise<void> {
    // Se guarda ANTES de pedir: si la respuesta no llega, al volver se sabe qué se pidió y con qué llave.
    guardarPendiente(pendiente);
    this.ocupado.set(true);
    try {
      const r = await abrirReserva(this.#host, pendiente.servicio, pendiente.ventana, pendiente.llave);
      if (r.ok) {
        guardarPendiente({ ...pendiente, id: r.valor.id });
        this.#asentar(r.valor, null, 'abrir');
        return;
      }
      // Sin una respuesta del servidor no se sabe si apartó: nada se reintenta solo, y la persona
      // vuelve a pedir la misma intención (la misma llave devuelve la reserva si existe).
      if (r.rechazo.transient || r.rechazo.origen !== 'servidor') {
        this.paso.set({ tipo: 'sin-respuesta', pendiente });
        this.aviso.set(this.#mensaje(r.rechazo));
        return;
      }
      olvidarPendiente(pendiente.servicio);
      this.paso.set({ tipo: 'elegir' });
      this.#rechazado(r.rechazo);
    } finally {
      this.ocupado.set(false);
    }
  }

  // ── La reserva abierta ─────────────────────────────────────────────────

  async confirmar(): Promise<void> {
    const paso = this.paso();
    if (paso.tipo !== 'apartada' || this.ocupado()) return;
    await this.#escribir(paso.reserva.id, cerrarReserva, 'cerrar');
  }

  async cancelar(): Promise<void> {
    const paso = this.paso();
    if (paso.tipo !== 'apartada' || this.ocupado()) return;
    await this.#escribir(paso.reserva.id, cancelarReserva, 'cancelar');
  }

  /** Lee en qué quedó una reserva y la pone en pantalla. */
  async revisar(id: string): Promise<void> {
    this.paso.set({ tipo: 'revisando' });
    this.aviso.set(this.txt.revisando);
    const r = await consultarReserva(this.#host, id);
    if (r.ok) {
      this.#asentar(r.valor, null, 'consultar');
      return;
    }
    if (clasificarRechazo(r.rechazo) === 'sesion') {
      this.sesionRequerida.set(true);
      return;
    }
    if (r.rechazo.status === 404) {
      const servicio = this.servicio();
      if (servicio) olvidarPendiente(servicio.id);
      this.paso.set({ tipo: 'elegir' });
      this.aviso.set(this.#mensaje(r.rechazo));
      return;
    }
    this.paso.set({ tipo: 'desconocida', id });
    this.aviso.set(this.#mensaje(r.rechazo));
  }

  revisarDeNuevo(): void {
    const paso = this.paso();
    if (paso.tipo === 'desconocida') void this.revisar(paso.id);
  }

  // ── Mis reservas ───────────────────────────────────────────────────────

  /** Abre o cierra «mis reservas»: las del miembro de la sesión, que pone la puerta. */
  async verMisReservas(): Promise<void> {
    if (this.mias().estado !== 'cerrado') {
      this.mias.set({ estado: 'cerrado' });
      return;
    }
    this.mias.set({ estado: 'cargando' });
    const r = await misReservas(this.#host);
    if (r.ok) {
      this.mias.set({ estado: 'ok', pagina: r.valor });
      void this.#cargarCancelaciones();
      return;
    }
    if (clasificarRechazo(r.rechazo) === 'sesion') {
      this.mias.set({ estado: 'cerrado' });
      this.sesionRequerida.set(true);
      return;
    }
    this.mias.set({ estado: 'error', mensaje: this.#mensaje(r.rechazo) });
  }

  /** Una de «mis reservas» de un servicio que ofrece este bloque, apartada y sin confirmar: se retoma. */
  esRetomable(r: ReservaLeida): boolean {
    return r.estado === 'Running' && this.ofrecidos().some((s) => s.id === r.servicio);
  }

  retomar(r: ReservaLeida): void {
    if (!this.esRetomable(r)) return;
    this.mias.set({ estado: 'cerrado' });
    void this.revisar(r.id);
  }

  /** El plazo de la ficha del servicio de `r`, si este bloque lo ofrece; `null` si no se sabe. */
  plazoDe(r: ReservaLeida): number | null {
    const plazo = this.ofrecidos().find((s) => s.id === r.servicio)?.plazoCancelacionHoras;
    return typeof plazo === 'number' && Number.isFinite(plazo) ? plazo : null;
  }

  /**
   * Si se ofrece cancelar `r` en línea: confirmada, sin cancelar, con el coordinador de la cancelación y dentro del plazo de
   * su ficha, con la misma regla que la agenda. Sin plazo conocido no se ofrece: la pantalla no promete lo que no sabe.
   */
  cancelableEnLinea(r: ReservaLeida): boolean {
    const plazo = this.plazoDe(r);
    return (
      this.conCancelacion() &&
      r.estado === 'Completed' &&
      !this.cancelaciones().has(r.id) &&
      r.ventana !== null &&
      plazo !== null &&
      sePuedeCancelar(r.ventana.start, plazo, this.#reloj())
    );
  }

  /** Hasta cuándo se cancela `r` en línea, en la hora del sitio; `''` sin plazo o sin zona. */
  hastaCuando(r: ReservaLeida): string {
    const plazo = this.plazoDe(r);
    const zona = this.zona();
    if (plazo === null || !zona || !r.ventana) return '';
    const limite = cancelableHasta(r.ventana.start, plazo);
    if (!Number.isFinite(limite)) return '';
    return new Intl.DateTimeFormat(this.#locale, {
      timeZone: zona,
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(limite);
  }

  /** «Puedes cancelarla en línea… hasta el {día y hora}.», o `''` si no se sabe hasta cuándo. */
  plazoDeCancelar(r: ReservaLeida): string {
    const hasta = this.hastaCuando(r);
    return hasta ? `${this.txt.cancelableHasta} ${hasta}.` : '';
  }

  /** Lo que se pregunta antes de cancelar `r`, con lo que se devuelve: todo lo cobrado, o nada si no se cobró. */
  preguntaDe(r: ReservaLeida): string {
    return r.total && r.total.amount > 0
      ? `${this.txt.preguntaCancelar} ${this.txt.seDevuelve} ${this.plata(r.total)}.`
      : `${this.txt.preguntaCancelar} ${this.txt.sinCobro}`;
  }

  /** El estado de `r` como se lee: «Cancelada» si se canceló por la puerta, aunque la reserva quedó completada. */
  estadoDe(r: ReservaLeida): string {
    return this.cancelaciones().has(r.id) ? this.txt.estadoCancelada : this.estadoLegible(r.estado);
  }

  /** Cancela la reserva confirmada `r` (ya preguntado): lo que se devuelve lo dice el servidor, no la pantalla. */
  async confirmarCancelacion(r: ReservaLeida): Promise<void> {
    if (this.ocupado() || !this.cancelableEnLinea(r)) return;
    this.ocupado.set(true);
    try {
      const c = await cancelarConfirmada(this.#host, r.id);
      if (c.ok) {
        this.cancelaciones.update((m) => new Map(m).set(r.id, c.valor));
        const total = c.valor.total;
        this.aviso.set(
          total && total.amount > 0
            ? `${this.txt.canceladaHecha} ${this.txt.devuelto} ${this.plata(total)}.`
            : `${this.txt.canceladaHecha} ${this.txt.sinCobro}`,
        );
      } else if (clasificarRechazo(c.rechazo) === 'sesion') {
        this.sesionRequerida.set(true);
      } else {
        this.aviso.set(this.#mensaje(c.rechazo));
      }
    } finally {
      this.porCancelar.set(null);
      this.ocupado.set(false);
    }
  }

  async #cargarCancelaciones(): Promise<void> {
    if (!this.conCancelacion()) return;
    const r = await misCancelaciones(this.#host);
    if (r.ok) this.cancelaciones.set(r.valor);
  }

  estadoLegible(estado: string): string {
    return this.txt.estados[estado] ?? '';
  }

  async #escribir(
    id: string,
    escribir: (desde: Element, id: string) => ReturnType<typeof cerrarReserva>,
    operacion: 'cerrar' | 'cancelar',
  ): Promise<void> {
    this.ocupado.set(true);
    try {
      const asentada: ReservaAsentada = await escribirYAsentar(this.#host, id, escribir);
      if (asentada.tipo === 'sesion') {
        this.sesionRequerida.set(true);
      } else if (asentada.tipo === 'desconocida') {
        this.paso.set({ tipo: 'desconocida', id });
        this.aviso.set(this.#mensaje(asentada.rechazo));
      } else {
        this.#asentar(asentada.reserva, asentada.rechazo, operacion);
      }
    } finally {
      this.ocupado.set(false);
    }
  }

  /**
   * Lo que dice la pantalla de una reserva LEÍDA del servidor. «No se cobró nada» sólo cuando la
   * persona la canceló, el servidor la dio por deshecha y no queda nada por deshacer.
   */
  #asentar(reserva: ReservaLeida, rechazo: RechazoDelFlujo | null, operacion: 'abrir' | 'cerrar' | 'cancelar' | 'consultar'): void {
    // En «Reservar», la reserva leída (el enlace del aviso, «mis reservas») elige su servicio.
    if (this.eligeServicio() && this.ofrecidos().some((s) => s.id === reserva.servicio)) {
      this.servicioElegido.set(reserva.servicio ?? '');
    }
    const servicio = this.servicio();
    switch (reserva.estado) {
      case 'Completed':
        if (servicio) olvidarPendiente(servicio.id);
        this.paso.set({ tipo: 'confirmada', reserva });
        this.aviso.set(this.txt.confirmada);
        void this.#cargarCancelaciones();
        return;
      case 'Running':
        if (servicio && reserva.ventana) {
          const guardada = leerPendiente(servicio.id);
          guardarPendiente({
            servicio: servicio.id,
            ventana: reserva.ventana,
            llave: guardada?.llave ?? llaveDeLaIntencion(servicio.id, reserva.ventana),
            id: reserva.id,
          });
        }
        this.paso.set({ tipo: 'apartada', reserva });
        this.aviso.set(rechazo ? this.#mensaje(rechazo) : this.txt.apartada);
        return;
      case 'Compensated':
        if (!reserva.deshaciendo) {
          if (servicio) olvidarPendiente(servicio.id);
          this.paso.set({ tipo: 'elegir' });
          if (operacion === 'cancelar' && !rechazo) {
            this.aviso.set(this.txt.cancelada);
          } else {
            this.#rechazado(rechazo ?? SIN_MOTIVO);
          }
          return;
        }
        break;
      default:
        break;
    }
    // Deshaciéndose (o rendida): no se afirma qué pasó con la plata hasta que termine.
    this.paso.set({ tipo: 'desconocida', id: reserva.id });
    this.aviso.set(rechazo ? this.#mensaje(rechazo) : this.txt.revisando);
  }

  /** Un rechazo en pantalla: la sesión, «no disponible», o su texto (y otra hora si la franja ya no sirve). */
  #rechazado(rechazo: RechazoDelFlujo): void {
    const clase = clasificarRechazo(rechazo);
    if (clase === 'sesion') {
      this.sesionRequerida.set(true);
      return;
    }
    if (clase === 'no_disponible') {
      this.noDisponible.set(true);
      return;
    }
    if (DE_LA_FRANJA.has(rechazo.code)) {
      this.hora.set('');
      this.cotizacion.set({ estado: 'nada' });
      // Otro la tomó entre leer y apartar: se vuelve a leer el día, para no ofrecerla otra vez como libre.
      void this.leerFranjas();
    }
    this.aviso.set(this.#mensaje(rechazo));
  }

  #mensaje(rechazo: RechazoDelFlujo): string {
    return elegirMensaje(rechazo, this.#rechazos.porCodigo, this.#rechazos.porClase);
  }

  // ── Lo que se pinta ────────────────────────────────────────────────────

  plata(importe: Importe): string {
    return formatearImporte(importe.amount, importe.currency, { locale: this.#locale });
  }

  franja(ventana: Ventana | null): string {
    const zona = this.zona();
    return ventana && zona ? franjaLegible(ventana, zona, this.#locale) : '';
  }

  /** Hasta qué hora está apartada, como la dio la agenda; `''` si no lo dijo: nunca se calcula aquí. */
  vence(r: ReservaLeida): string {
    const zona = this.zona();
    return r.vence && zona ? horaEnZona(r.vence, zona) : '';
  }

  /** El total cotizado, o `null`: sin total del servidor no se muestra precio. */
  totalCotizado(): Importe | null {
    const c = this.cotizacion();
    return c.estado === 'ok' ? c.total : null;
  }

  /**
   * Login del CMS de vuelta a ESTA página. Método y no `computed`: la URL cambia con la navegación.
   * `?reserva=` viaja sólo si se llegó por el enlace del aviso: es la reserva que esa persona vino a ver.
   */
  loginUrl(): string {
    if (typeof window === 'undefined') return '/account/login';
    const consulta = consultaSinLaReserva();
    if (this.#reservaDelEnlace) consulta.set(PARAMETRO_DE_LA_RESERVA, this.#reservaDelEnlace);
    const texto = consulta.toString();
    const aqui = `${window.location.pathname}${texto ? `?${texto}` : ''}${window.location.hash}`;
    return `/account/login?returnUrl=${encodeURIComponent(aqui)}`;
  }
}
