import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  InjectionToken,
  input,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import {
  ButtonComponent,
  coerceStringEnumInput,
  coerceTrimmedStringInput,
  createConfigInputTransform,
  omitUndefinedProperties,
  resolveConfigValue,
} from '@synergos/shared';
import { ConsoleShellComponent, type ConsoleColumn, type ConsoleKpi, type ConsoleShellConfig } from '@synergos/shells';
import type { AgendaProps, ServicioReservable } from '@synergos/contracts';
import { detalleReservasAgenda, FLUJO_RESERVAS_AGENDA, hayCoordinador, horaEnZona, t, zonaValida } from '@synergos/vitals-core';
import { subscribeToChannel, type RealtimeSubscription } from '@synergos/vitals-core/en-vivo';
import { AgendaApiClient } from './agenda-api.client';
import {
  CANCELADA,
  CONFIRMADA,
  enOrden,
  fechaLegible,
  filasDelServicio,
  hoyEnLaZona,
  indicadores,
  rangoDelDia,
  sumarDias,
  type FilaDeLaAgenda,
} from './agenda.dia';

/**
 * El `config` que manda el CMS tiene la forma de `AgendaProps`, GENERADO del record C# (ADR 0135): lo
 * del editor, los servicios reservables del sitio, el camino y la zona (ADR 0137), y quién mira.
 */
export type AgendaConfig = Partial<AgendaProps>;

const CAMINOS = ['puerta', 'apagada', 'no-disponible'] as const;
type Camino = (typeof CAMINOS)[number];

/** Quién mira, como lo decide el CMS con la sesión y los roles de la puerta. Otra palabra no es del personal. */
const ACCESOS = ['personal', 'sin-sesion', 'sin-rol'] as const;
type Acceso = (typeof ACCESOS)[number];

/** La base del borde de la agenda en el CMS (`AgendaDeReservasController`). */
export const BASE_DE_LA_AGENDA = '/api/reservas/agenda';
/** El canal en vivo de la agenda: cerrado sin el rol del personal (D-011-R3). */
export const CANAL_DE_LA_AGENDA = 'reservas:agenda';
export const STREAM_EN_VIVO = '/api/realtime/stream';
/** Lo que el canal avisa: una reserva confirmada y una cancelada. El nombre de quien reservó nunca viaja por él. */
export const EVENTOS_DE_LA_AGENDA = ['confirmada', 'cancelada'] as const;

/** El reloj de la pantalla: qué día es hoy en el sitio. Los specs lo fijan. */
export const AGENDA_RELOJ = new InjectionToken<() => number>('AGENDA_RELOJ', {
  providedIn: 'root',
  factory: () => () => Date.now(),
});

/** Un servicio de la agenda tal como llega, o `undefined` si no se lee su horario: no se completa. */
function servicioDeLaAgenda(valor: unknown): ServicioReservable | undefined {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) return undefined;
  const v = valor as Partial<Record<keyof ServicioReservable, unknown>>;
  const id = coerceTrimmedStringInput(v.id);
  const nombre = coerceTrimmedStringInput(v.nombre);
  const abre = coerceTrimmedStringInput(v.abre);
  const cierra = coerceTrimmedStringInput(v.cierra);
  const dias = Array.isArray(v.dias) ? v.dias.filter((d): d is string => typeof d === 'string') : [];
  if (!id || !nombre || !abre || !cierra) return undefined;
  return {
    id,
    nombre,
    duracionMinutos: typeof v.duracionMinutos === 'number' && Number.isInteger(v.duracionMinutos) ? v.duracionMinutos : 0,
    dias,
    abre,
    cierra,
    plazoCancelacionHoras:
      typeof v.plazoCancelacionHoras === 'number' && Number.isInteger(v.plazoCancelacionHoras) ? v.plazoCancelacionHoras : Number.NaN,
  };
}

/**
 * Lo que llega en `config`, saneado. Exportado: `contrato-synhost.spec.ts` lo ejecuta con el `config`
 * real de la vista.
 */
export function sanitizeAgendaConfig(value: AgendaConfig): AgendaConfig {
  const servicios = Array.isArray(value.servicios)
    ? value.servicios.map(servicioDeLaAgenda).filter((s): s is ServicioReservable => s !== undefined)
    : [];
  return omitUndefinedProperties<AgendaProps>({
    heading: coerceTrimmedStringInput(value.heading),
    subheading: coerceTrimmedStringInput(value.subheading),
    servicios: servicios.length > 0 ? servicios : undefined,
    camino: coerceStringEnumInput(value.camino, CAMINOS),
    zona: coerceTrimmedStringInput(value.zona),
    acceso: coerceStringEnumInput(value.acceso, ACCESOS),
  });
}

/** Los textos de la pantalla, del diccionario `Booking.Agenda` que declara `AgendaProps` (ADR 0136). */
function textosDeLaAgenda() {
  return {
    titulo: t('Booking.Agenda.Defaults.Heading', 'Agenda del día'),
    soloPersonal: t('Booking.Agenda.OnlyStaff', 'Esta agenda es sólo para el personal del negocio.'),
    iniciarSesion: t('Booking.Agenda.SignIn', 'Inicia sesión'),
    cargando: t('Booking.Agenda.Loading', 'Cargando la agenda del día…'),
    noDisponible: t('Booking.Agenda.Unavailable', 'La agenda no está disponible ahora.'),
    anterior: t('Booking.Agenda.Previous', 'Día anterior'),
    siguiente: t('Booking.Agenda.Next', 'Día siguiente'),
    hoy: t('Booking.Agenda.Today', 'Hoy'),
    hora: t('Booking.Agenda.Time', 'Hora'),
    servicio: t('Booking.Agenda.Service', 'Servicio'),
    cliente: t('Booking.Agenda.Customer', 'A nombre de'),
    estado: t('Booking.Agenda.Status', 'Estado'),
    reservas: t('Booking.Agenda.Bookings', 'Reservas del día'),
    ocupacion: t('Booking.Agenda.Occupancy', 'Ocupación'),
    canceladas: t('Booking.Agenda.CancelledCount', 'Canceladas'),
    vacio: t('Booking.Agenda.Empty', 'No hay reservas este día.'),
    nueva: t('Booking.Agenda.NewBooking', 'Entró una reserva.'),
    cancelada: t('Booking.Agenda.CancelledBooking', 'Se canceló una reserva.'),
    error: t('Booking.Agenda.Error', 'No se pudo leer la agenda. Intenta de nuevo.'),
    sinNombre: t('Booking.Agenda.NoName', 'Sin nombre'),
    alDia: t('Booking.Agenda.Live', 'Al día: las reservas nuevas aparecen solas.'),
    reconectando: t('Booking.Agenda.Reconnecting', 'Reconectando…'),
    estados: {
      [CONFIRMADA]: t('Booking.Agenda.States.Confirmed', 'Confirmada'),
      [CANCELADA]: t('Booking.Agenda.States.Cancelled', 'Cancelada'),
    } as Readonly<Record<string, string>>,
  } as const;
}

/** Qué pinta el elemento. Sólo `agenda` llama a algo. */
export type PantallaDeLaAgenda = 'agenda' | 'sin-sesion' | 'sin-rol' | 'no-disponible';

/**
 * `<synergos-agenda>` — la agenda del día de las reservas, para el personal del negocio
 * (011-booking-reserva, D-011-R3).
 *
 * <p><b>La guarda vive en el código, no en la página</b>: la página es pública, y el CMS dice en
 * `acceso` quién mira. Sin el rol, el elemento dice que es sólo para el personal y no llama a nada; con
 * él, lee por la puerta (`reservas.agenda` → `detalle`, una lectura por servicio del día del sitio), que
 * vuelve a pedir el rol, y lo mismo el canal y los nombres.</p>
 *
 * <p><b>En vivo</b>: el canal `reservas:agenda` avisa cuando una reserva se confirma o se cancela, y la
 * agenda se vuelve a leer: lo que se pinta sale siempre de la lectura, no del aviso. El nombre de quien
 * reservó lo pone la lectura de los nombres, sólo para el personal: el canal nunca lo lleva.</p>
 */
@Component({
  selector: 'synergos-agenda',
  standalone: true,
  templateUrl: './agenda.html',
  styleUrl: './agenda.scss',
  imports: [ButtonComponent, ConsoleShellComponent],
  providers: [AgendaApiClient],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'sg-agenda' },
})
export class AgendaElementComponent implements OnInit, OnDestroy {
  readonly #reloj = inject(AGENDA_RELOJ);
  readonly #api = inject(AgendaApiClient);
  /** El `<synergos-agenda>`: desde él la lectura encuentra, por ancestro, su `<synergos-flujo>`. */
  readonly #host: HTMLElement = inject(ElementRef<HTMLElement>).nativeElement;

  // ── Lo que el CMS pasa ─────────────────────────────────────────────────

  readonly config = input<AgendaConfig | undefined, unknown>(undefined, {
    transform: createConfigInputTransform<AgendaProps>(sanitizeAgendaConfig),
  });
  readonly headingInput = input<string | undefined>(undefined, { alias: 'heading' });
  readonly subheadingInput = input<string | undefined>(undefined, { alias: 'subheading' });

  readonly txt = textosDeLaAgenda();

  readonly heading = computed(() =>
    resolveConfigValue(coerceTrimmedStringInput(this.headingInput()), this.config()?.heading, this.txt.titulo),
  );
  readonly subheading = computed(() =>
    resolveConfigValue(coerceTrimmedStringInput(this.subheadingInput()), this.config()?.subheading, ''),
  );
  readonly servicios = computed<readonly ServicioReservable[]>(() => this.config()?.servicios ?? []);
  /** Sin acceso declarado nadie es del personal: el CMS lo manda siempre, y standalone no hay sesión. */
  readonly acceso = computed<Acceso>(() => (this.config()?.acceso as Acceso | undefined) ?? 'sin-sesion');
  readonly camino = computed<Camino>(() => (this.config()?.camino as Camino | undefined) ?? 'no-disponible');
  readonly zona = computed(() => {
    const zona = this.config()?.zona;
    return zonaValida(zona) ? zona : null;
  });

  readonly #locale = typeof document !== 'undefined' && document.documentElement.lang ? document.documentElement.lang : 'es-CO';

  // ── Estado de pantalla ─────────────────────────────────────────────────

  /** Sin coordinador arriba, o la puerta negó por sesión o rol a mitad de camino. */
  readonly #sinCoordinador = signal(false);
  readonly #negado = signal<'sin-sesion' | 'sin-rol' | null>(null);

  readonly pantalla = computed<PantallaDeLaAgenda>(() => {
    const negado = this.#negado();
    if (negado) return negado;
    const acceso = this.acceso();
    if (acceso !== 'personal') return acceso;
    if (this.camino() !== 'puerta' || !this.zona() || this.servicios().length === 0 || this.#sinCoordinador()) {
      return 'no-disponible';
    }
    return 'agenda';
  });

  /** El día que se mira, de calendario del sitio. */
  readonly fecha = signal('');
  readonly estado = signal<'cargando' | 'ok' | 'error'>('cargando');
  readonly filas = signal<readonly FilaDeLaAgenda[]>([]);
  readonly nombres = signal<Readonly<Record<string, string>>>({});
  readonly enVivo = signal<'conectando' | 'al-dia' | 'reconectando'>('conectando');
  /** La región viva: nace vacía y sólo dice lo que acaba de pasar (regla 42). */
  readonly anuncio = signal('');

  readonly esHoy = computed(() => {
    const zona = this.zona();
    return zona !== null && this.fecha() === hoyEnLaZona(this.#reloj(), zona);
  });

  readonly consola = computed<ConsoleShellConfig>(() => {
    const zona = this.zona();
    return {
      sections: [{ id: 'dia', label: zona ? fechaLegible(this.fecha(), zona, this.#locale) : this.fecha(), kind: 'table' }],
      navLabel: this.heading(),
      kpisLabel: this.heading(),
      emptyTitle: this.txt.vacio,
      emptyMessage: '',
      loadingMessage: this.txt.cargando,
      errorMessage: this.estado() === 'error' ? this.txt.error : undefined,
    };
  });

  readonly columnas: readonly ConsoleColumn[] = [
    { key: 'hora', label: this.txt.hora },
    { key: 'servicio', label: this.txt.servicio },
    { key: 'cliente', label: this.txt.cliente },
    { key: 'estado', label: this.txt.estado },
  ];

  readonly kpis = computed<readonly ConsoleKpi[]>(() => {
    if (this.estado() !== 'ok') return [];
    const ind = indicadores(this.filas(), this.servicios(), this.fecha());
    const numero = new Intl.NumberFormat(this.#locale);
    return [
      { id: 'reservas', label: this.txt.reservas, value: numero.format(ind.reservas) },
      {
        id: 'ocupacion',
        label: this.txt.ocupacion,
        value: ind.ocupacion === null ? '—' : new Intl.NumberFormat(this.#locale, { style: 'percent' }).format(ind.ocupacion),
      },
      { id: 'canceladas', label: this.txt.canceladas, value: numero.format(ind.canceladas) },
    ];
  });

  /** El enlace al login, que vuelve aquí. Sólo una ruta local. */
  readonly login = computed(() => {
    const aqui = typeof window === 'undefined' ? '/' : `${window.location.pathname}${window.location.search}`;
    return `/account/login?returnUrl=${encodeURIComponent(aqui.startsWith('/') && !aqui.startsWith('//') ? aqui : '/')}`;
  });

  #lectura = 0;
  #leyendo = false;
  #otraVez = false;
  #canal: RealtimeSubscription | null = null;

  ngOnInit(): void {
    const zona = this.zona();
    if (this.pantalla() !== 'agenda' || zona === null) return;
    if (!hayCoordinador(this.#host, FLUJO_RESERVAS_AGENDA)) {
      this.#sinCoordinador.set(true);
      return;
    }
    this.fecha.set(hoyEnLaZona(this.#reloj(), zona));
    void this.leer();
    this.#canal = subscribeToChannel(STREAM_EN_VIVO, CANAL_DE_LA_AGENDA, EVENTOS_DE_LA_AGENDA, {
      onOpen: () => this.enVivo.set('al-dia'),
      onError: () => this.enVivo.set('reconectando'),
      onEvent: (evento) => this.#alAviso(evento),
    });
  }

  ngOnDestroy(): void {
    this.#canal?.close();
    this.#canal = null;
  }

  moverDia(dias: number): void {
    if (this.pantalla() !== 'agenda') return;
    this.fecha.set(sumarDias(this.fecha(), dias));
    this.filas.set([]);
    void this.leer();
  }

  irAHoy(): void {
    const zona = this.zona();
    if (this.pantalla() !== 'agenda' || zona === null) return;
    this.fecha.set(hoyEnLaZona(this.#reloj(), zona));
    this.filas.set([]);
    void this.leer();
  }

  /**
   * Lee el día que se mira: una lectura por servicio, todas o ninguna. Si un servicio no contesta, la
   * agenda no se pinta a medias como si estuviera completa: dice que no se pudo leer.
   */
  async leer(): Promise<void> {
    const zona = this.zona();
    const rango = zona === null ? null : rangoDelDia(this.fecha(), zona);
    if (this.pantalla() !== 'agenda' || rango === null) return;
    if (this.#leyendo) {
      this.#otraVez = true;
      return;
    }
    this.#leyendo = true;
    const lectura = ++this.#lectura;
    const fecha = this.fecha();
    if (this.filas().length === 0) this.estado.set('cargando');

    const servicios = this.servicios();
    const respuestas = await Promise.all(
      servicios.map((s) =>
        detalleReservasAgenda(this.#host, {
          cuerpo: { servicio: { kind: 'reservas.servicio', id: s.id }, desde: rango.desde, hasta: rango.hasta },
        }),
      ),
    );
    this.#leyendo = false;
    if (lectura !== this.#lectura || fecha !== this.fecha()) {
      void this.leer();
      return;
    }

    const rechazo = respuestas.find((r) => !r.ok);
    if (rechazo && !rechazo.ok) {
      if (rechazo.rechazo.status === 401) this.#negado.set('sin-sesion');
      else if (rechazo.rechazo.status === 403) this.#negado.set('sin-rol');
      this.estado.set('error');
      if (this.#negado()) this.ngOnDestroy();
    } else {
      const filas = respuestas.flatMap((r, i) => (r.ok ? filasDelServicio(servicios[i] as ServicioReservable, r.valor.datos.reservas) : []));
      this.filas.set(enOrden(filas));
      this.estado.set('ok');
      void this.#ponerNombres(this.filas());
    }

    if (this.#otraVez) {
      this.#otraVez = false;
      void this.leer();
    }
  }

  franja(fila: FilaDeLaAgenda): string {
    const zona = this.zona();
    return zona === null ? '' : `${horaEnZona(fila.inicio, zona)}–${horaEnZona(fila.fin, zona)}`;
  }

  nombreDe(fila: FilaDeLaAgenda): string {
    return (fila.cliente !== null ? this.nombres()[fila.cliente] : undefined) ?? this.txt.sinNombre;
  }

  estadoDe(fila: FilaDeLaAgenda): string {
    return this.txt.estados[fila.estado] ?? fila.estado;
  }

  /** Un aviso del canal: se dice y se vuelve a leer. Lo que se pinta sale de la lectura, no del aviso. */
  #alAviso(evento: string): void {
    if (this.pantalla() !== 'agenda') return;
    this.anuncio.set(evento === 'cancelada' ? this.txt.cancelada : this.txt.nueva);
    void this.leer();
  }

  /** Los nombres que faltan, de una vez. Sin respuesta, las filas dicen «Sin nombre». */
  async #ponerNombres(filas: readonly FilaDeLaAgenda[]): Promise<void> {
    const conocidos = this.nombres();
    const claves = [...new Set(filas.map((f) => f.cliente).filter((c): c is string => c !== null && !(c in conocidos)))];
    if (claves.length === 0) return;
    const nuevos = await this.#api.nombres(BASE_DE_LA_AGENDA, claves);
    this.nombres.update((n) => ({ ...n, ...nuevos }));
  }
}
