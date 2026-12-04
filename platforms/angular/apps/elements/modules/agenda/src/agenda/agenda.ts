import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, OnDestroy, OnInit, signal } from '@angular/core';
import { ButtonComponent, coerceTrimmedStringInput, createConfigInputTransform, resolveConfigValue } from '@synergos/shared';
import { ConsoleShellComponent, type ConsoleColumn, type ConsoleKpi, type ConsoleShellConfig } from '@synergos/shells';
import type { AgendaProps, ServicioReservable } from '@synergos/contracts';
import { detalleReservasAgenda, FLUJO_RESERVAS_AGENDA, hayCoordinador, horaEnZona, zonaValida } from '@synergos/vitals-core';
import { subscribeToChannel, type RealtimeSubscription } from '@synergos/vitals-core/en-vivo';
import { AgendaApiClient } from './agenda-api.client';
import {
  enOrden,
  fechaLegible,
  filasDelServicio,
  hoyEnLaZona,
  indicadores,
  rangoDelDia,
  sumarDias,
  type FilaDeLaAgenda,
} from './agenda.dia';
import {
  AGENDA_RELOJ,
  BASE_DE_LA_AGENDA,
  CANAL_DE_LA_AGENDA,
  EVENTOS_DE_LA_AGENDA,
  sanitizeAgendaConfig,
  STREAM_EN_VIVO,
  textosDeLaAgenda,
  type Acceso,
  type AgendaConfig,
  type Camino,
} from './agenda.config';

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
  /** La agenda es lo principal de su página (D-016-Y4): su título es el h1. */
  readonly esTituloDeLaPagina = computed(() => this.config()?.headingLevel === 1);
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
