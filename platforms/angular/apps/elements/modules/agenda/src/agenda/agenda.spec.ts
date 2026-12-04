import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  definirCoordinador,
  type CoordinadorDelFlujo,
  type Enviar,
  type Peticion,
  type ResultadoDelFlujo,
} from '@synergos/vitals-core';
import { AgendaElementComponent } from './agenda';
import { AGENDA_RELOJ, sanitizeAgendaConfig } from './agenda.config';
import { claveDelCliente, indicadores, rangoDelDia } from './agenda.dia';
import { nombresDe } from './agenda-api.client';
import { asentar } from '../../../../../../tools/asentar';

/**
 * La agenda del día del personal vista desde el navegador (011-booking-reserva, D-011-R3).
 *
 * **La puerta, el canal y los nombres son de mentira y con la forma de los de verdad**: el
 * `<synergos-flujo>` real con su `enviar` sustituido, un `EventSource` que se dispara a mano y un
 * `fetch` que contesta la lectura de los nombres. Lo que se mira es qué se pide, con qué intervalo, y
 * que sin el rol no se pide nada.
 */

const MASAJE = {
  id: '51e3c7f8-96f8-4458-a650-5adec6126174',
  nombre: 'Masaje terapéutico · 60 min',
  duracionMinutos: 60,
  dias: ['Monday', 'Wednesday', 'Friday'],
  abre: '08:00',
  cierra: '18:00',
  plazoCancelacionHoras: 24,
};
const FACIAL = { ...MASAJE, id: '7a1c0f4e-2b3d-4c5e-8f90-a1b2c3d4e5f6', nombre: 'Limpieza facial', abre: '09:00', cierra: '13:00' };

const PERSONAL = {
  heading: 'Agenda del día',
  subheading: 'Las reservas de hoy, al día',
  servicios: [MASAJE, FACIAL],
  camino: 'puerta',
  zona: 'America/Bogota',
  acceso: 'personal',
};

/** Lunes 19 de octubre de 2026, 22:30 en Bogotá (UTC−5): ya es martes en UTC, y la agenda es la del lunes del sitio. */
const AHORA = Date.parse('2026-10-20T03:30:00Z');
const ADA = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const GRACE = '0f9e8d7c6b5a49382716051423324150';

const ok = (valor: unknown): ResultadoDelFlujo<unknown> => ({ ok: true, valor, estado: 200, correlacion: 'c-1' });
const no = (code: string, status: number): ResultadoDelFlujo<unknown> => ({
  ok: false,
  rechazo: { code, status, transient: false, detail: '', origen: 'servidor', extra: {} },
  correlacion: 'c-1',
});

function reserva(id: string, hora: string, estado: string, cliente: string, minutos = 60) {
  const inicio = Date.parse(`2026-10-19T${hora}:00-05:00`);
  return {
    id,
    inicio: new Date(inicio).toISOString(),
    fin: new Date(inicio + minutos * 60_000).toISOString(),
    estado,
    clienteKind: 'miembro',
    clienteId: cliente,
  };
}

type Respondedor = (p: Peticion) => ResultadoDelFlujo<unknown>;

/** La puerta de mentira: contesta `detalle` por servicio (por su clave en el cuerpo) y anota lo que vio. */
function puerta(porServicio: Record<string, Respondedor | Respondedor[]>) {
  const vistas: Peticion[] = [];
  const cuerpo = (p: Peticion) =>
    JSON.parse(p.cuerpo ?? '{}') as { servicio: { kind: string; id: string }; desde: string; hasta: string };
  const enviar: Enviar = (p) => {
    vistas.push(p);
    const r = porServicio[cuerpo(p).servicio.id];
    const responder = Array.isArray(r) ? r.shift() : r;
    return Promise.resolve(responder ? responder(p) : no('prueba.sin_guion', 500));
  };
  return { enviar, vistas, cuerpos: () => vistas.map(cuerpo), urls: () => vistas.map((p) => p.url) };
}

const agenda = (...reservas: ReturnType<typeof reserva>[]): Respondedor => () =>
  ok({ flujo: 'reservas.agenda', datos: { reservas } });

class FakeEventSource {
  static readonly creadas: FakeEventSource[] = [];
  readonly escuchas = new Map<string, Array<(e: Event) => void>>();
  cerrada = false;
  constructor(readonly url: string) {
    FakeEventSource.creadas.push(this);
  }
  addEventListener(nombre: string, escucha: (e: Event) => void): void {
    this.escuchas.set(nombre, [...(this.escuchas.get(nombre) ?? []), escucha]);
  }
  close(): void {
    this.cerrada = true;
  }
  emitir(nombre: string, data = '{}'): void {
    for (const escucha of this.escuchas.get(nombre) ?? []) escucha(new MessageEvent(nombre, { data }));
  }
}

describe('<synergos-agenda>', () => {
  let fixture: ComponentFixture<AgendaElementComponent>;
  let component: AgendaElementComponent;
  let nombresPedidos: string[];

  beforeAll(() => definirCoordinador());

  beforeEach(() => {
    FakeEventSource.creadas.length = 0;
    nombresPedidos = [];
    vi.stubGlobal('EventSource', FakeEventSource);
    vi.stubGlobal('fetch', (url: string) => {
      nombresPedidos.push(url);
      return Promise.resolve(
        new Response(JSON.stringify({ nombres: { [ADA]: 'Ada Lovelace' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });
  });

  afterEach(() => {
    document.querySelectorAll('synergos-flujo').forEach((flujo) => flujo.remove());
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
  });

  async function pintar(): Promise<void> {
    await asentar(10);
    fixture.detectChanges();
    await asentar(10);
    fixture.detectChanges();
  }

  /** Monta el elemento como lo coloca el CMS: dentro de su `<synergos-flujo flujo="reservas.agenda">`. */
  async function montar(
    config: Record<string, unknown> = PERSONAL,
    opciones: { readonly guion?: ReturnType<typeof puerta>; readonly coordinador?: boolean } = {},
  ): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [AgendaElementComponent],
      providers: [provideZonelessChangeDetection(), { provide: AGENDA_RELOJ, useValue: () => AHORA }],
    }).compileComponents();
    fixture = TestBed.createComponent(AgendaElementComponent);
    component = fixture.componentInstance;
    if (opciones.coordinador ?? true) {
      const flujo = document.createElement('synergos-flujo') as CoordinadorDelFlujo;
      flujo.setAttribute('flujo', 'reservas.agenda');
      flujo.enviar = (opciones.guion ?? puerta({})).enviar;
      document.body.appendChild(flujo);
      flujo.appendChild(fixture.nativeElement as HTMLElement);
    }
    fixture.componentRef.setInput('config', config);
    fixture.detectChanges();
    await pintar();
  }

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const texto = (selector: string): string =>
    host().querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const filas = (): string[] =>
    Array.from(host().querySelectorAll('tbody tr')).map((tr) => tr.textContent?.replace(/\s+/g, ' ').trim() ?? '');
  const kpis = (): string[] =>
    Array.from(host().querySelectorAll('.syn-console__kpi')).map((k) =>
      Array.from(k.querySelectorAll('p'))
        .map((p) => p.textContent?.replace(/\s+/g, ' ').trim() ?? '')
        .filter(Boolean)
        .join(' '),
    );

  // ── La guarda: sin el rol no se pide nada ─────────────────────────────────────

  it('sin sesión dice que es del personal, ofrece el login que vuelve aquí y no lee, no abre el canal ni pide nombres', async () => {
    const guion = puerta({});
    await montar({ ...PERSONAL, acceso: 'sin-sesion' }, { guion });

    expect(texto('.sg-agenda__nota')).toBe('Esta agenda es sólo para el personal del negocio.');
    expect(host().querySelector('.sg-agenda__cta')?.getAttribute('href')).toMatch(/^\/account\/login\?returnUrl=%2F/);
    expect(host().querySelector('syn-console-shell')).toBeNull();
    expect(guion.vistas).toEqual([]);
    expect(FakeEventSource.creadas).toEqual([]);
    expect(nombresPedidos).toEqual([]);
  });

  it('con sesión y sin el rol lo dice, sin enlace, y no pide nada', async () => {
    const guion = puerta({});
    await montar({ ...PERSONAL, acceso: 'sin-rol' }, { guion });

    expect(texto('.sg-agenda__nota')).toBe('Esta agenda es sólo para el personal del negocio.');
    expect(host().querySelector('.sg-agenda__cta')).toBeNull();
    expect(guion.vistas).toEqual([]);
    expect(FakeEventSource.creadas).toEqual([]);
  });

  it('un acceso que no es una de las tres palabras no es del personal', () => {
    expect(sanitizeAgendaConfig({ ...PERSONAL, acceso: 'admin' }).acceso).toBeUndefined();
  });

  // ── El título: h1 sólo si el editor la marcó como el título de la página (D-016-Y4) ──

  it('marcada como el título de la página, la agenda titula en h1 aunque quien mira no sea del personal', async () => {
    await montar({ ...PERSONAL, acceso: 'sin-sesion', headingLevel: 1 });

    expect(host().querySelector('h1.sg-agenda__title')?.textContent?.trim()).toBe('Agenda del día');
    expect(host().querySelector('h2')).toBeNull();
  });

  it('sin marcar, o con otro nivel, titula en h2', async () => {
    await montar({ ...PERSONAL, acceso: 'sin-sesion' });

    expect(host().querySelector('h2.sg-agenda__title')?.textContent?.trim()).toBe('Agenda del día');
    expect(host().querySelector('h1')).toBeNull();
    expect(sanitizeAgendaConfig({ ...PERSONAL, headingLevel: 2 }).headingLevel).toBeUndefined();
  });

  it('sin el coordinador o sin la puerta dice que no está disponible y no pide nada', async () => {
    const guion = puerta({});
    await montar(PERSONAL, { coordinador: false });
    expect(texto('.sg-agenda__nota')).toBe('La agenda no está disponible ahora.');
    expect(FakeEventSource.creadas).toEqual([]);
    TestBed.resetTestingModule();

    await montar({ ...PERSONAL, camino: 'no-disponible' }, { guion });
    expect(texto('.sg-agenda__nota')).toBe('La agenda no está disponible ahora.');
    expect(guion.vistas).toEqual([]);
    expect(FakeEventSource.creadas).toEqual([]);
  });

  // ── El personal: el día del sitio, por la puerta ──────────────────────────────

  it('lee cada servicio del día DEL SITIO (no el del navegador), en orden, con el nombre que da la lectura de nombres', async () => {
    const guion = puerta({
      [MASAJE.id]: agenda(reserva('r-2', '15:00', 'Confirmed', GRACE), reserva('r-1', '09:00', 'Confirmed', ADA)),
      [FACIAL.id]: agenda(reserva('r-3', '10:00', 'Cancelled', `${ADA.slice(0, 8)}-${ADA.slice(8, 12)}-${ADA.slice(12, 16)}-${ADA.slice(16, 20)}-${ADA.slice(20)}`)),
    });
    await montar(PERSONAL, { guion });

    expect(guion.urls().every((u) => u.endsWith('/api/flujos/reservas.agenda/detalle'))).toBe(true);
    expect(guion.cuerpos()).toEqual([
      { servicio: { kind: 'reservas.servicio', id: MASAJE.id }, desde: '2026-10-19T05:00:00Z', hasta: '2026-10-20T05:00:00Z' },
      { servicio: { kind: 'reservas.servicio', id: FACIAL.id }, desde: '2026-10-19T05:00:00Z', hasta: '2026-10-20T05:00:00Z' },
    ]);
    expect(filas()).toEqual([
      '09:00–10:00 Masaje terapéutico · 60 min Ada Lovelace Confirmada',
      '10:00–11:00 Limpieza facial Ada Lovelace Cancelada',
      '15:00–16:00 Masaje terapéutico · 60 min Sin nombre Confirmada',
    ]);
    expect(nombresPedidos).toEqual([`/api/reservas/agenda/nombres?claves=${encodeURIComponent([ADA, GRACE].join(','))}`]);
  });

  it('los indicadores cuentan las confirmadas, las canceladas aparte, y la ocupación sobre las horas que se atiende', async () => {
    const guion = puerta({
      [MASAJE.id]: agenda(reserva('r-1', '09:00', 'Confirmed', ADA), reserva('r-2', '10:00', 'Confirmed', GRACE)),
      [FACIAL.id]: agenda(reserva('r-3', '10:00', 'Cancelled', ADA)),
    });
    await montar(PERSONAL, { guion });

    // 120 min confirmados sobre 600 (masaje) + 240 (facial) = 14 %.
    const porcentaje = new Intl.NumberFormat('es-CO', { style: 'percent' }).format(120 / 840).replace(/\s+/g, ' ');
    expect(kpis()).toEqual(['Reservas del día 2', `Ocupación ${porcentaje}`, 'Canceladas 1']);
    expect(porcentaje).toMatch(/^14\s?%$/);
  });

  it('si un servicio no contesta no pinta la agenda a medias: dice que no se pudo leer', async () => {
    const guion = puerta({
      [MASAJE.id]: agenda(reserva('r-1', '09:00', 'Confirmed', ADA)),
      [FACIAL.id]: () => no('flow.unavailable', 503),
    });
    await montar(PERSONAL, { guion });

    expect(filas()).toEqual([]);
    expect(host().textContent).toContain('No se pudo leer la agenda. Intenta de nuevo.');
    expect(kpis()).toEqual([]);
  });

  it('si la puerta niega por el rol, dice que es del personal y cierra el canal', async () => {
    const guion = puerta({ [MASAJE.id]: () => no('puerta.personal_requerido', 403), [FACIAL.id]: () => no('puerta.personal_requerido', 403) });
    await montar(PERSONAL, { guion });

    expect(texto('.sg-agenda__nota')).toBe('Esta agenda es sólo para el personal del negocio.');
    expect(FakeEventSource.creadas[0]?.cerrada).toBe(true);
    expect(nombresPedidos).toEqual([]);
  });

  it('el día siguiente lee el intervalo siguiente del sitio', async () => {
    const guion = puerta({ [MASAJE.id]: agenda(), [FACIAL.id]: agenda() });
    await montar(PERSONAL, { guion });

    component.moverDia(1);
    await pintar();

    expect(guion.cuerpos().slice(2).map((c) => [c.desde, c.hasta])).toEqual([
      ['2026-10-20T05:00:00Z', '2026-10-21T05:00:00Z'],
      ['2026-10-20T05:00:00Z', '2026-10-21T05:00:00Z'],
    ]);
    expect(component.esHoy()).toBe(false);
    expect(texto('.syn-console__state, syn-empty-state')).toContain('No hay reservas este día.');
  });

  // ── En vivo ───────────────────────────────────────────────────────────────────

  it('abre el canal de la agenda, y un aviso se dice y vuelve a leer: lo que se pinta sale de la lectura', async () => {
    const guion = puerta({
      [MASAJE.id]: [agenda(), agenda(reserva('r-9', '11:00', 'Confirmed', ADA))],
      [FACIAL.id]: [agenda(), agenda()],
    });
    await montar(PERSONAL, { guion });

    const canal = FakeEventSource.creadas[0];
    expect(canal?.url).toBe('/api/realtime/stream?channel=reservas%3Aagenda');
    expect(texto('.sg-agenda__anuncio')).toBe('');
    canal?.emitir('ready');
    await pintar();
    expect(texto('.sg-agenda__vivo')).toBe('Al día: las reservas nuevas aparecen solas.');

    // El aviso trae los datos de la operación; aunque dijera otra cosa, la fila sale de la lectura.
    canal?.emitir('confirmada', JSON.stringify({ servicio: { id: 'otro' } }));
    await pintar();

    expect(texto('.sg-agenda__anuncio')).toBe('Entró una reserva.');
    expect(guion.vistas).toHaveLength(4);
    expect(filas()).toEqual(['11:00–12:00 Masaje terapéutico · 60 min Ada Lovelace Confirmada']);
  });

  it('una caída del canal se dice como «reconectando», y al destruirse el elemento lo cierra', async () => {
    await montar(PERSONAL, { guion: puerta({ [MASAJE.id]: agenda(), [FACIAL.id]: agenda() }) });
    const canal = FakeEventSource.creadas[0];
    canal?.emitir('error');
    await pintar();
    expect(texto('.sg-agenda__vivo')).toBe('Reconectando…');

    fixture.destroy();
    expect(canal?.cerrada).toBe(true);
  });
});

describe('el día de la agenda (funciones puras)', () => {
  it('el día del sitio dura 23 o 25 horas con cambio de hora', () => {
    expect(rangoDelDia('2026-03-29', 'Europe/Madrid')).toEqual({ desde: '2026-03-28T23:00:00Z', hasta: '2026-03-29T22:00:00Z' });
    expect(rangoDelDia('2026-10-25', 'Europe/Madrid')).toEqual({ desde: '2026-10-24T22:00:00Z', hasta: '2026-10-25T23:00:00Z' });
    expect(rangoDelDia('no es una fecha', 'America/Bogota')).toBeNull();
  });

  it('la clave de quien reservó se lee con o sin guiones; lo demás no es una clave', () => {
    expect(claveDelCliente('A1B2C3D4-E5F6-0718-293A-4B5C6D7E8F90')).toBe(ADA);
    expect(claveDelCliente('anonimo')).toBeNull();
  });

  it('un día que ningún servicio atiende no tiene ocupación', () => {
    expect(indicadores([], [MASAJE], '2026-10-20').ocupacion).toBeNull();
  });

  it('los nombres sólo se leen como texto', () => {
    expect(nombresDe({ nombres: { [ADA]: ' Ada ', [GRACE]: 3, x: '' } })).toEqual({ [ADA]: 'Ada' });
    expect(nombresDe(['no'])).toEqual({});
  });
});
