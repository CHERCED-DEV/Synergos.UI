import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  definirCoordinador,
  type CoordinadorDelFlujo,
  type Enviar,
  type Peticion,
  type ResultadoDelFlujo,
} from '@synergos/vitals-core';
import { RESERVA_RELOJ, ReservaElementComponent, sanitizeReservaConfig, servicioDelEnlace } from './reserva';
import { cancelableHasta, sePuedeCancelar } from './reserva.cancelacion';
import { leerPendiente } from './reserva.strategy';
import { asentar } from '../../../../../../tools/asentar';

/**
 * La reserva de un servicio vista desde el navegador (011-booking-reserva, ADR 0140).
 *
 * **La puerta es de mentira y con la forma de la de verdad**: el `<synergos-flujo>` real, con su
 * `enviar` sustituido por un guion por OPERACIÓN. Lo que se mira es lo que viaja (qué operaciones,
 * con qué llave y qué cuerpo) y lo que la pantalla afirma con lo que contestó el servidor.
 */

function drenar(veces = 10): Promise<void> {
  return asentar(veces);
}

const SERVICIO = {
  id: '51e3c7f8-96f8-4458-a650-5adec6126174',
  nombre: 'Masaje terapéutico · 60 min',
  duracionMinutos: 60,
  dias: ['Monday', 'Wednesday', 'Friday'],
  abre: '08:00',
  cierra: '18:00',
  plazoCancelacionHoras: 24,
};

const CONFIG = {
  heading: 'Reserva tu cita',
  subheading: 'Elige el día y la hora',
  servicio: SERVICIO,
  enlaceAlternativo: '/contacto/',
  camino: 'puerta',
  zona: 'America/Bogota',
};

/** Lunes 19 de octubre de 2026, 07:00 en Bogotá (UTC−5). */
const AHORA = Date.parse('2026-10-19T12:00:00Z');
const MIERCOLES = '2026-10-21';
const VENTANA = { start: '2026-10-21T15:00:00Z', end: '2026-10-21T16:00:00Z' };
const TOTAL = { amount: 140000, currency: 'COP' };

function respuesta(estado: string, extra: Record<string, unknown> = {}) {
  return {
    id: 'rs-1',
    flujo: 'reservas.servicio',
    numero: 'R-0001',
    estado,
    datos: { servicio: { kind: 'reservas.servicio', id: SERVICIO.id }, ventana: VENTANA, total: TOTAL },
    compensacionesPendientes: 0,
    error: null,
    deshaciendo: false,
    ...extra,
  };
}

const ok = (valor: unknown): ResultadoDelFlujo<unknown> => ({ ok: true, valor, estado: 200, correlacion: 'c-1' });

function no(code: string, status: number, transient = false, origen: 'servidor' | 'red' | 'forma' = 'servidor'): ResultadoDelFlujo<unknown> {
  return { ok: false, rechazo: { code, status, transient, detail: '', origen, extra: {} }, correlacion: 'c-1' };
}

type Respondedor = (p: Peticion) => ResultadoDelFlujo<unknown>;
type Guion = Partial<
  Record<'abrir' | 'cotizar' | 'cerrar' | 'consultar' | 'cancelar' | 'disponibilidad' | 'listar', Respondedor | Respondedor[]>
>;

/** La puerta de mentira: contesta por operación (una lista se consume en orden) y anota lo que vio. */
function puerta(guion: Guion) {
  const vistas: Peticion[] = [];
  const operacion = (p: Peticion) => p.url.split('?')[0]?.split('/').pop() ?? '';
  const enviar: Enviar = (p) => {
    vistas.push(p);
    const r = guion[operacion(p) as keyof Guion];
    const responder = Array.isArray(r) ? r.shift() : r;
    return Promise.resolve(responder ? responder(p) : no('prueba.sin_guion', 500));
  };
  return {
    enviar,
    vistas,
    ops: () => vistas.map(operacion),
    de: (op: string) => vistas.filter((p) => operacion(p) === op),
  };
}

/** Las franjas del miércoles en Bogotá (UTC−5) como las lista la agenda: la de las 09:00, sin cupo. */
function franjas(...libres: Array<[hora: string, libres: number]>): Respondedor {
  return () =>
    ok({
      flujo: 'reservas.servicio',
      datos: {
        franjas: libres.map(([hora, n]) => {
          const inicio = Date.parse(`${MIERCOLES}T${hora}:00-05:00`);
          return { inicio: new Date(inicio).toISOString(), fin: new Date(inicio + 3_600_000).toISOString(), libres: n };
        }),
      },
    });
}

const COTIZA: Respondedor = () => ok({ flujo: 'reservas.servicio', datos: { servicio: { kind: 'reservas.servicio', id: SERVICIO.id }, ventana: VENTANA, total: TOTAL } });
const MIEMBRO = { member: { key: 'm-1', displayName: 'Ada Lovelace', email: 'ada@example.com', roles: [] } };

describe('<synergos-reserva>', () => {
  let fixture: ComponentFixture<ReservaElementComponent>;
  let component: ReservaElementComponent;

  beforeAll(() => definirCoordinador());

  afterEach(() => {
    document.querySelectorAll('synergos-flujo').forEach((flujo) => flujo.remove());
    delete (window as { synergos?: unknown }).synergos;
    sessionStorage.clear();
    window.history.replaceState(null, '', '/');
    TestBed.resetTestingModule();
  });

  /** Monta el elemento como lo coloca el CMS: dentro de su `<synergos-flujo>`, con un miembro. */
  async function montar(
    config: Record<string, unknown> = CONFIG,
    opciones: {
      readonly guion?: ReturnType<typeof puerta>;
      readonly coordinador?: boolean;
      readonly bridge?: unknown;
      /** La puerta de `reservas.cancelacion`: con ella, la vista anida su coordinador (D-011-R2). */
      readonly cancelacion?: ReturnType<typeof puerta>;
      readonly reloj?: number;
    } = {},
  ): Promise<void> {
    const bridge = 'bridge' in opciones ? opciones.bridge : MIEMBRO;
    if (bridge !== undefined) (window as { synergos?: unknown }).synergos = bridge;
    await TestBed.configureTestingModule({
      imports: [ReservaElementComponent],
      providers: [provideZonelessChangeDetection(), { provide: RESERVA_RELOJ, useValue: () => opciones.reloj ?? AHORA }],
    }).compileComponents();
    fixture = TestBed.createComponent(ReservaElementComponent);
    component = fixture.componentInstance;
    if (opciones.coordinador ?? true) {
      const flujo = document.createElement('synergos-flujo') as CoordinadorDelFlujo;
      flujo.setAttribute('flujo', 'reservas.servicio');
      flujo.enviar = (opciones.guion ?? puerta({})).enviar;
      document.body.appendChild(flujo);
      if (opciones.cancelacion) {
        const cancelacion = document.createElement('synergos-flujo') as CoordinadorDelFlujo;
        cancelacion.setAttribute('flujo', 'reservas.cancelacion');
        cancelacion.enviar = opciones.cancelacion.enviar;
        flujo.appendChild(cancelacion);
        cancelacion.appendChild(fixture.nativeElement as HTMLElement);
      } else {
        flujo.appendChild(fixture.nativeElement as HTMLElement);
      }
    }
    fixture.componentRef.setInput('config', config);
    fixture.detectChanges();
    await drenar();
    fixture.detectChanges();
  }

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const texto = (selector: string): string => host().querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const aviso = (): string => texto('.sg-reserva__aviso');

  async function pintar(): Promise<void> {
    await drenar();
    fixture.detectChanges();
  }

  async function elegir(fecha = MIERCOLES, hora = '10:00'): Promise<void> {
    component.elegirDia({ target: { value: fecha } } as unknown as Event);
    component.elegirHora({ target: { value: hora } } as unknown as Event);
    await pintar();
  }

  // ── Elegir dentro del horario publicado ─────────────────────────────────────

  it('sin la lectura de la agenda ofrece sólo días y horas de su horario, sin marcar ninguna como libre ni llamar a otra cosa', async () => {
    // La puerta sin la lectura (un CMS de antes de NB-3, o que no contesta): el modo de T016.
    const guion = puerta({ disponibilidad: () => no('puerta.operacion_desconocida', 404) });
    await montar(CONFIG, { guion });

    expect(texto('.sg-reserva__servicio')).toBe(SERVICIO.nombre);
    expect(texto('.sg-reserva__meta')).toBe('Duración: 60 min');
    expect(component.dias().slice(0, 4).map((d) => d.fecha)).toEqual(['2026-10-19', '2026-10-21', '2026-10-23', '2026-10-26']);
    component.elegirDia({ target: { value: '2026-10-19' } } as unknown as Event);
    expect(component.horas()).toEqual(['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00']);
    await pintar();
    expect(host().querySelectorAll('option').length).toBeGreaterThan(10);
    expect(host().querySelector('[class*="libre"], [class*="free"]')).toBeNull();
    expect(host().querySelector('option:disabled:not([value=""])')).toBeNull();
    expect(guion.ops()).toEqual(['disponibilidad']);
  });

  // ── Feliz: cotizar → abrir → confirmar → comprobante ────────────────────────

  it('elegir cotiza el total DEL SERVIDOR; abrir lleva la llave de la intención; confirmar deja el comprobante con número, franja y total', async () => {
    const guion = puerta({ cotizar: COTIZA, abrir: () => ok(respuesta('Running')), cerrar: () => ok(respuesta('Completed')) });
    await montar(CONFIG, { guion });

    await elegir();
    expect(texto('.sg-reserva__total strong')).toBe('$ 140.000');
    await component.reservar();
    await pintar();
    expect(component.pantalla()).toBe('apartada');
    expect(aviso()).toBe('Tu franja está apartada. Confirma para pagar y asegurarla.');
    // Sin el vencimiento del servidor (NB-5) no se muestra ninguno: la pantalla no lo calcula por su cuenta.
    expect(host().textContent).not.toMatch(/vence|expira|minutos/i);
    expect(leerPendiente(SERVICIO.id)?.id).toBe('rs-1');

    await component.confirmar();
    await pintar();

    expect(guion.ops()).toEqual(['disponibilidad', 'cotizar', 'abrir', 'cerrar']);
    const [abrir] = guion.de('abrir');
    expect(abrir!.cabeceras['Idempotency-Key']).toMatch(/^[0-9a-f]{32}$/);
    expect(JSON.parse(abrir!.cuerpo ?? '{}')).toEqual({ servicio: { kind: 'reservas.servicio', id: SERVICIO.id }, ventana: VENTANA });
    expect(guion.de('cerrar')[0]!.url).toBe('/api/flujos/reservas.servicio/cerrar?id=rs-1');
    expect(component.pantalla()).toBe('confirmada');
    expect(texto('.sg-reserva__numero strong')).toBe('R-0001');
    expect(texto('.sg-reserva__comprobante')).toContain('10:00–11:00');
    expect(texto('.sg-reserva__comprobante .sg-reserva__total strong')).toBe('$ 140.000');
    expect(texto('.sg-reserva__comprobante')).toContain('contacta al negocio');
    expect(leerPendiente(SERVICIO.id)).toBeNull();
  });

  it('sin total del servidor no se muestra ningún precio', async () => {
    const guion = puerta({ cotizar: () => ok({ flujo: 'reservas.servicio', datos: { servicio: SERVICIO.id, ventana: VENTANA, total: null } }) });
    await montar(CONFIG, { guion });

    await elegir();

    expect(component.cotizacion().estado).toBe('ok');
    expect(host().querySelector('.sg-reserva__total')).toBeNull();
    expect(host().textContent).not.toMatch(/\$/);
  });

  it('el pedido no sale sin franja ni total cotizado: reservar antes de cotizar no llama a abrir', async () => {
    const guion = puerta({ cotizar: () => no('booking.unreachable', 503, true) });
    await montar(CONFIG, { guion });

    await elegir();
    await component.reservar();

    expect(guion.ops()).toEqual(['disponibilidad', 'cotizar']);
    expect(component.puedeReservar()).toBe(false);
  });

  // ── Lo que falla, dicho sin inventar ────────────────────────────────────────

  it('abrir con un 503 transitorio NO se reintenta solo: una sola petición, y reintentar repite la MISMA llave', async () => {
    const guion = puerta({ cotizar: COTIZA, abrir: [() => no('booking.unreachable', 503, true), () => ok(respuesta('Running'))] });
    await montar(CONFIG, { guion });

    await elegir();
    await component.reservar();
    await pintar();

    expect(guion.ops()).toEqual(['disponibilidad', 'cotizar', 'abrir']);
    expect(component.pantalla()).toBe('sin-respuesta');
    expect(aviso()).toBe('Algo falló. Revisa el estado de tu reserva antes de intentar de nuevo.');
    expect(leerPendiente(SERVICIO.id)?.id).toBeNull();

    await component.reintentar();
    await pintar();

    const [primera, segunda] = guion.de('abrir');
    expect(segunda!.cabeceras['Idempotency-Key']).toBe(primera!.cabeceras['Idempotency-Key']);
    expect(component.pantalla()).toBe('apartada');
  });

  it('la puerta que no abre el flujo (503 puerta.flujo_no_disponible) dice «no disponible» y no reintenta', async () => {
    const guion = puerta({ cotizar: COTIZA, abrir: () => no('puerta.flujo_no_disponible', 503) });
    await montar(CONFIG, { guion });

    await elegir();
    await component.reservar();
    await pintar();

    expect(guion.ops()).toEqual(['disponibilidad', 'cotizar', 'abrir']);
    expect(component.pantalla()).toBe('no-disponible');
    expect(texto('.sg-reserva__nota')).toBe('La reserva en línea no está disponible ahora.');
    expect(leerPendiente(SERVICIO.id)).toBeNull();
  });

  it('la franja tomada al apartar pide otra hora: el texto por code y la hora sin elegir', async () => {
    const guion = puerta({ cotizar: COTIZA, abrir: () => no('booking.at_capacity', 409) });
    await montar(CONFIG, { guion });

    await elegir();
    await component.reservar();
    await pintar();

    expect(aviso()).toBe('Esa hora ya no está. Elige otra.');
    expect(component.pantalla()).toBe('elegir');
    expect(component.hora()).toBe('');
    expect(leerPendiente(SERVICIO.id)).toBeNull();
  });

  it('confirmar sin una respuesta legible CONSULTA antes de afirmar: si quedó completa, el comprobante', async () => {
    const guion = puerta({
      cotizar: COTIZA,
      abrir: () => ok(respuesta('Running')),
      cerrar: () => no('cliente.respuesta_ilegible', 200, false, 'forma'),
      consultar: () => ok(respuesta('Completed')),
    });
    await montar(CONFIG, { guion });

    await elegir();
    await component.reservar();
    await component.confirmar();
    await pintar();

    expect(guion.ops()).toEqual(['disponibilidad', 'cotizar', 'abrir', 'cerrar', 'consultar']);
    expect(component.pantalla()).toBe('confirmada');
  });

  it('si tampoco se puede leer en qué quedó, no afirma nada: «revisa tu reserva», nunca «no se cobró»', async () => {
    const guion = puerta({
      cotizar: COTIZA,
      abrir: () => ok(respuesta('Running')),
      cerrar: () => no('booking.unreachable', 503, true),
      consultar: [() => no('cliente.red', 0, true, 'red'), () => ok(respuesta('Completed'))],
    });
    await montar(CONFIG, { guion });

    await elegir();
    await component.reservar();
    await component.confirmar();
    await pintar();

    expect(component.pantalla()).toBe('desconocida');
    expect(aviso()).toBe('Algo falló. Revisa el estado de tu reserva antes de intentar de nuevo.');
    expect(host().textContent).not.toContain('no se cobró');
    expect(leerPendiente(SERVICIO.id)?.id).toBe('rs-1');

    component.revisarDeNuevo();
    await pintar();
    expect(component.pantalla()).toBe('confirmada');
  });

  it('el pago rechazado al confirmar: consulta, la reserva quedó deshecha, lo dice y vuelve a elegir', async () => {
    const guion = puerta({
      cotizar: COTIZA,
      abrir: () => ok(respuesta('Running')),
      cerrar: () => no('payments.capture_failed', 402),
      consultar: () => ok(respuesta('Compensated')),
    });
    await montar(CONFIG, { guion });

    await elegir();
    await component.reservar();
    await component.confirmar();
    await pintar();

    expect(guion.ops()).toEqual(['disponibilidad', 'cotizar', 'abrir', 'cerrar', 'consultar']);
    expect(aviso()).toBe('El pago no pasó. Puedes intentar de nuevo.');
    expect(component.pantalla()).toBe('elegir');
    expect(leerPendiente(SERVICIO.id)).toBeNull();
  });

  it('cancelar lo no confirmado: deshecha del todo → «no se cobró nada»; deshaciéndose → no lo afirma', async () => {
    const guion = puerta({
      cotizar: COTIZA,
      abrir: [() => ok(respuesta('Running')), () => ok(respuesta('Running', { id: 'rs-2' }))],
      cancelar: [() => ok(respuesta('Compensated')), () => ok(respuesta('Compensating', { id: 'rs-2', compensacionesPendientes: 1 }))],
    });
    await montar(CONFIG, { guion });

    await elegir();
    await component.reservar();
    await component.cancelar();
    await pintar();
    expect(aviso()).toBe('Reserva cancelada: no se cobró nada.');
    expect(component.pantalla()).toBe('elegir');

    await elegir(MIERCOLES, '11:00');
    await component.reservar();
    await component.cancelar();
    await pintar();
    expect(component.pantalla()).toBe('desconocida');
    expect(aviso()).toBe('Revisando el estado de tu reserva');
  });

  it('una pendiente se resuelve antes de abrir otra: reservar con una pendiente la pone en pantalla y no abre', async () => {
    const guion = puerta({ cotizar: COTIZA, abrir: () => ok(respuesta('Running', { id: 'rs-9' })), consultar: () => ok(respuesta('Running')) });
    await montar(CONFIG, { guion });
    await elegir();
    // Otro bloque de la misma página dejó una reserva abierta de este servicio.
    sessionStorage.setItem(
      `synergos:reserva:pendiente:${SERVICIO.id}`,
      JSON.stringify({ servicio: SERVICIO.id, ventana: VENTANA, llave: 'f'.repeat(32), id: 'rs-1' }),
    );

    await component.reservar();
    await pintar();

    expect(guion.ops()).toEqual(['disponibilidad', 'cotizar', 'consultar']);
    expect(component.pantalla()).toBe('apartada');
    expect(component.reserva()?.id).toBe('rs-1');
  });

  it('al volver con una pendiente guardada, la consulta y la ofrece para terminar o cancelar', async () => {
    sessionStorage.setItem(
      `synergos:reserva:pendiente:${SERVICIO.id}`,
      JSON.stringify({ servicio: SERVICIO.id, ventana: VENTANA, llave: 'f'.repeat(32), id: 'rs-1' }),
    );
    const guion = puerta({ consultar: () => ok(respuesta('Running')) });
    await montar(CONFIG, { guion });

    expect(guion.ops()).toEqual(['consultar']);
    expect(component.pantalla()).toBe('apartada');
    expect(Array.from(host().querySelectorAll('.sg-reserva__comprobante button'), (b) => b.textContent?.trim())).toEqual([
      'Confirmar y pagar',
      'Cancelar la reserva',
    ]);
  });


  // ── Las franjas libres del día (T031, NB-2/NB-3) y el vencimiento (T018, NB-5) ──

  it('sin sesión ve las horas que dio la agenda: las llenas se ven sin cupo y no se eligen, y no se pide nada más', async () => {
    const guion = puerta({ disponibilidad: franjas(['08:00', 1], ['09:00', 0], ['10:00', 2]), cotizar: COTIZA });
    await montar(CONFIG, { guion, bridge: { member: null } });

    component.elegirDia({ target: { value: MIERCOLES } } as unknown as Event);
    await pintar();

    expect(component.horas()).toEqual(['08:00', '09:00', '10:00']);
    const opciones = Array.from(host().querySelectorAll<HTMLOptionElement>('option.sg-reserva__hora--libre, option.sg-reserva__hora--llena'));
    expect(opciones.map((o) => [o.value, o.disabled, o.textContent?.trim()])).toEqual([
      ['08:00', false, '08:00'],
      ['09:00', true, '09:00 · sin cupo'],
      ['10:00', false, '10:00'],
    ]);
    expect(guion.ops()).toEqual(['disponibilidad']);
    const [lectura] = guion.de('disponibilidad');
    expect(lectura!.cabeceras['Idempotency-Key']).toBeUndefined();
    expect(JSON.parse(lectura!.cuerpo ?? '{}')).toEqual({
      servicio: { kind: 'reservas.servicio', id: SERVICIO.id },
      desde: '2026-10-21T05:00:00Z',
      hasta: '2026-10-22T05:00:00Z',
    });
  });

  it('un día sin ninguna hora libre lo dice', async () => {
    const guion = puerta({ disponibilidad: franjas(['08:00', 0], ['09:00', 0]) });
    await montar(CONFIG, { guion });

    component.elegirDia({ target: { value: MIERCOLES } } as unknown as Event);
    await pintar();

    expect(texto('.sg-reserva__form')).toContain('No quedan horas libres ese día. Elige otro.');
  });

  it('reservar sin sesión pide el login y, al volver con el miembro, retoma la misma franja y la cotiza', async () => {
    const guion = puerta({ disponibilidad: franjas(['10:00', 1]) });
    await montar(CONFIG, { guion, bridge: { member: null } });
    await elegir(MIERCOLES, '10:00');

    const login = host().querySelector<HTMLAnchorElement>('a.sg-reserva__cta')!;
    login.addEventListener('click', (e) => e.preventDefault());
    login.click();

    document.querySelectorAll('synergos-flujo').forEach((flujo) => flujo.remove());
    TestBed.resetTestingModule();
    const deVuelta = puerta({ disponibilidad: franjas(['10:00', 1]), cotizar: COTIZA });
    await montar(CONFIG, { guion: deVuelta });
    await pintar();

    expect(component.dia()).toBe(MIERCOLES);
    expect(component.hora()).toBe('10:00');
    // Y la pantalla lo enseña elegido: el valor del <select> se aplica antes de que existan sus opciones.
    expect(Array.from(host().querySelectorAll('select'), (s) => s.value)).toEqual([MIERCOLES, '10:00']);
    expect(deVuelta.ops().sort()).toEqual(['cotizar', 'disponibilidad']);
    expect(JSON.parse(deVuelta.de('cotizar')[0]!.cuerpo ?? '{}').ventana).toEqual(VENTANA);
    expect(texto('.sg-reserva__total strong')).toBe('$ 140.000');
  });

  it('ante una carrera (la hora se llenó entre leer y apartar) vuelve a leer el día y ya no la ofrece', async () => {
    const guion = puerta({
      disponibilidad: [franjas(['10:00', 1], ['11:00', 1]), franjas(['10:00', 0], ['11:00', 1])],
      cotizar: COTIZA,
      abrir: () => no('booking.at_capacity', 409),
    });
    await montar(CONFIG, { guion });

    await elegir(MIERCOLES, '10:00');
    await component.reservar();
    await pintar();

    expect(guion.ops()).toEqual(['disponibilidad', 'cotizar', 'abrir', 'disponibilidad']);
    expect(aviso()).toBe('Esa hora ya no está. Elige otra.');
    expect(component.hora()).toBe('');
    expect(component.llenas().has('10:00')).toBe(true);
    expect(host().querySelector<HTMLOptionElement>('option[value="10:00"]')?.disabled).toBe(true);
  });

  it('apartada: dice hasta qué hora con el vencimiento que dio la agenda, en la zona del sitio', async () => {
    const vence = '2026-10-19T12:17:00Z';
    const guion = puerta({
      cotizar: COTIZA,
      abrir: () => ok(respuesta('Running', { datos: { servicio: { kind: 'reservas.servicio', id: SERVICIO.id }, ventana: VENTANA, total: TOTAL, vence } })),
    });
    await montar(CONFIG, { guion });

    await elegir();
    await component.reservar();
    await pintar();

    expect(component.reserva()?.vence).toBe(vence);
    expect(texto('.sg-reserva__vence')).toBe('Apartada hasta las 07:17');
  });

  // ── Mis reservas (T035, NB-6) ───────────────────────────────────────────────

  const PASADA = { start: '2026-10-12T15:00:00Z', end: '2026-10-12T16:00:00Z' };

  it('mis reservas: las del miembro que da la puerta, próximas y pasadas con su estado; la apartada de aquí se retoma', async () => {
    const guion = puerta({
      listar: () =>
        ok({
          items: [
            respuesta('Running', { id: 'rs-3', numero: 'R-0003' }),
            respuesta('Compensated', { id: 'rs-2', numero: 'R-0002', datos: { servicio: { kind: 'reservas.servicio', id: 'otro' }, ventana: PASADA, total: null } }),
            respuesta('Completed', { id: 'rs-1', numero: 'R-0001' }),
          ],
          total: 3,
          offset: 0,
          hasMore: false,
        }),
      consultar: () => ok(respuesta('Running', { id: 'rs-3' })),
    });
    await montar(CONFIG, { guion });

    await component.verMisReservas();
    await pintar();

    expect(guion.de('listar')[0]!.url).toBe('/api/flujos/reservas.servicio/listar?limit=20');
    const grupos = Array.from(host().querySelectorAll('.sg-reserva__grupo'), (g) => g.textContent?.trim());
    expect(grupos).toEqual(['Próximas', 'Pasadas']);
    expect(Array.from(host().querySelectorAll('.sg-reserva__estado'), (e) => e.textContent?.trim())).toEqual([
      'Apartada, sin confirmar',
      'Confirmada',
      'Sin completar (sin cobro)',
    ]);
    expect(texto('.sg-reserva__lista')).toContain('Número de reserva R-0001');

    const retomar = host().querySelectorAll<HTMLButtonElement>('.sg-reserva__item button');
    expect(retomar.length).toBe(1);
    retomar[0]!.click();
    await pintar();

    expect(guion.de('consultar')[0]!.url).toBe('/api/flujos/reservas.servicio/consultar?id=rs-3');
    expect(component.pantalla()).toBe('apartada');
    expect(host().querySelector('.sg-reserva__lista')).toBeNull();
  });

  it('mis reservas sin ninguna lo dice; y sin sesión no se ofrece', async () => {
    const guion = puerta({ listar: () => ok({ items: [], total: 0, offset: 0, hasMore: false }) });
    await montar(CONFIG, { guion });
    await component.verMisReservas();
    await pintar();
    expect(texto('.sg-reserva__mias')).toContain('Todavía no tienes reservas.');

    document.querySelectorAll('synergos-flujo').forEach((flujo) => flujo.remove());
    TestBed.resetTestingModule();
    await montar(CONFIG, { guion: puerta({}), bridge: { member: null } });
    expect(host().querySelector('.sg-reserva__mias')).toBeNull();
  });

  // ── Cancelar una confirmada (D-011-R2, política B: hasta el plazo de la ficha, todo) ──────

  /** El límite del masaje confirmado el miércoles a las 10:00 en Bogotá: 24 h antes, el martes a las 10:00. */
  const LIMITE = Date.parse(VENTANA.start) - 24 * 3_600_000;

  function cancelada(extra: Record<string, unknown> = {}) {
    return {
      id: 'cx-1',
      flujo: 'reservas.cancelacion',
      numero: 'C-0001',
      estado: 'Completed',
      datos: { reserva: 'rs-1', total: TOTAL },
      compensacionesPendientes: 0,
      error: null,
      deshaciendo: false,
      ...extra,
    };
  }

  const SIN_CANCELACIONES: Respondedor = () => ok({ items: [], total: 0, offset: 0, hasMore: false });

  /** Llega por el enlace del aviso a una reserva confirmada (`?reserva=rs-1`). */
  async function confirmada(
    opciones: { readonly cancelacion?: ReturnType<typeof puerta>; readonly config?: Record<string, unknown>; readonly reloj?: number } = {},
  ): Promise<void> {
    window.history.replaceState(null, '', '/booking/reservar/?reserva=rs-1');
    await montar(opciones.config ?? CONFIG, {
      guion: puerta({ consultar: () => ok(respuesta('Completed')) }),
      cancelacion: opciones.cancelacion,
      reloj: opciones.reloj,
    });
    await pintar();
  }

  const botones = (selector: string): HTMLButtonElement[] => Array.from(host().querySelectorAll<HTMLButtonElement>(`${selector} syn-button button`));

  it('confirmada y dentro del plazo de su ficha: dice hasta cuándo, pregunta con lo que devuelve y cancela por la puerta', async () => {
    const cancelacion = puerta({ listar: SIN_CANCELACIONES, abrir: () => ok(cancelada()) });
    await confirmada({ cancelacion });

    expect(component.pantalla()).toBe('confirmada');
    expect(texto('.sg-reserva__comprobante')).toContain('Puedes cancelarla en línea, y te devolvemos todo, hasta el');
    expect(texto('.sg-reserva__comprobante')).toContain('20 de octubre');
    expect(texto('.sg-reserva__comprobante')).not.toContain('contacta al negocio');

    botones('.sg-reserva__comprobante')[0]!.click();
    await pintar();
    expect(texto('.sg-reserva__cancelar')).toContain('¿Cancelar esta reserva? Te devolvemos');
    expect(texto('.sg-reserva__cancelar')).toContain('140.000');
    expect(cancelacion.de('abrir')).toHaveLength(0);

    botones('.sg-reserva__cancelar')[0]!.click();
    await pintar();

    const abrir = cancelacion.de('abrir');
    expect(abrir).toHaveLength(1);
    expect(abrir[0]!.url).toBe('/api/flujos/reservas.cancelacion/abrir');
    expect(JSON.parse(abrir[0]!.cuerpo ?? '{}')).toEqual({ reserva: 'rs-1' });
    expect(abrir[0]!.cabeceras['Idempotency-Key']).toBe('cancelacion:rs-1');
    expect(aviso()).toContain('Reserva cancelada. Te devolvemos al mismo medio de pago');
    expect(texto('.sg-reserva__comprobante')).toContain('Cancelada');
    expect(botones('.sg-reserva__comprobante')).toHaveLength(0);
  });

  it('volver no cancela nada; y la reserva gratis dice que no se cobró nada', async () => {
    const cancelacion = puerta({ listar: SIN_CANCELACIONES });
    window.history.replaceState(null, '', '/booking/reservar/?reserva=rs-1');
    await montar(CONFIG, {
      guion: puerta({ consultar: () => ok(respuesta('Completed', { datos: { servicio: { kind: 'reservas.servicio', id: SERVICIO.id }, ventana: VENTANA, total: { amount: 0, currency: 'COP' } } })) }),
      cancelacion,
    });
    await pintar();

    botones('.sg-reserva__comprobante')[0]!.click();
    await pintar();
    expect(texto('.sg-reserva__cancelar')).toContain('¿Cancelar esta reserva? No se cobró nada.');
    botones('.sg-reserva__cancelar')[1]!.click();
    await pintar();

    expect(host().querySelector('.sg-reserva__cancelar')).toBeNull();
    expect(cancelacion.de('abrir')).toHaveLength(0);
  });

  it('pasado el plazo, sin el coordinador de la cancelación o sin plazo conocido no se ofrece: dice que se contacte al negocio', async () => {
    await confirmada({ cancelacion: puerta({ listar: SIN_CANCELACIONES }), reloj: LIMITE + 60_000 });
    expect(texto('.sg-reserva__comprobante')).toContain('contacta al negocio');
    expect(botones('.sg-reserva__comprobante')).toHaveLength(0);
    TestBed.resetTestingModule();
    document.querySelectorAll('synergos-flujo').forEach((flujo) => flujo.remove());

    await confirmada();
    expect(texto('.sg-reserva__comprobante')).toContain('contacta al negocio');
    expect(botones('.sg-reserva__comprobante')).toHaveLength(0);
    TestBed.resetTestingModule();
    document.querySelectorAll('synergos-flujo').forEach((flujo) => flujo.remove());

    const { plazoCancelacionHoras: _sinPlazo, ...sinPlazo } = SERVICIO;
    await confirmada({ cancelacion: puerta({ listar: SIN_CANCELACIONES }), config: { ...CONFIG, servicio: sinPlazo } });
    expect(texto('.sg-reserva__comprobante')).toContain('contacta al negocio');
    expect(botones('.sg-reserva__comprobante')).toHaveLength(0);
  });

  it('justo en el límite todavía se ofrece, como en la agenda (ahora ≤ inicio − plazo)', async () => {
    await confirmada({ cancelacion: puerta({ listar: SIN_CANCELACIONES }), reloj: LIMITE });
    expect(botones('.sg-reserva__comprobante')).toHaveLength(1);
  });

  it('la regla del plazo es la de la agenda: hasta el inicio menos el plazo; sin plazo que se lea, nunca', () => {
    expect(sePuedeCancelar(VENTANA.start, 24, LIMITE)).toBe(true);
    expect(sePuedeCancelar(VENTANA.start, 24, LIMITE + 1)).toBe(false);
    expect(sePuedeCancelar(VENTANA.start, Number.NaN, AHORA)).toBe(false);
    expect(cancelableHasta(VENTANA.start, 0)).toBe(Date.parse(VENTANA.start));
    expect(sanitizeReservaConfig({ servicio: SERVICIO } as never).servicio?.plazoCancelacionHoras).toBe(24);
    expect(sanitizeReservaConfig({ servicio: { ...SERVICIO, plazoCancelacionHoras: -1 } } as never).servicio?.plazoCancelacionHoras).toBeNaN();
  });

  it('si la agenda dice que ya es tarde, lo dice con su nombre y no afirma que canceló', async () => {
    const cancelacion = puerta({ listar: SIN_CANCELACIONES, abrir: () => no('booking.cancellation_too_late', 409) });
    await confirmada({ cancelacion });

    botones('.sg-reserva__comprobante')[0]!.click();
    await pintar();
    botones('.sg-reserva__cancelar')[0]!.click();
    await pintar();

    expect(aviso()).toBe('Ya no se cancela en línea: el plazo de este servicio venció.');
    expect(texto('.sg-reserva__comprobante')).not.toContain('Cancelada');
  });

  it('en mis reservas la confirmada se cancela desde la lista, y la ya cancelada se lee «Cancelada» sin ofrecerlo', async () => {
    const guion = puerta({
      listar: () =>
        ok({
          items: [respuesta('Completed', { id: 'rs-1', numero: 'R-0001' }), respuesta('Completed', { id: 'rs-4', numero: 'R-0004' })],
          total: 2,
          offset: 0,
          hasMore: false,
        }),
    });
    const cancelacion = puerta({
      listar: () => ok({ items: [cancelada({ id: 'cx-4', datos: { reserva: 'rs-4', total: TOTAL } })], total: 1, offset: 0, hasMore: false }),
    });
    await montar(CONFIG, { guion, cancelacion });

    await component.verMisReservas();
    await pintar();

    expect(Array.from(host().querySelectorAll('.sg-reserva__estado'), (e) => e.textContent?.trim())).toEqual(['Confirmada', 'Cancelada']);
    const items = host().querySelectorAll('.sg-reserva__item');
    expect(items[0]!.querySelectorAll('syn-button')).toHaveLength(1);
    expect(items[1]!.querySelectorAll('syn-button')).toHaveLength(0);
  });

  // ── «Reservar»: varios servicios, el de entrada y sin la puerta (D-011-R1) ──────

  const ASESORIA = { ...SERVICIO, id: 'b1f0c2d4-0000-4000-8000-000000000030', nombre: 'Asesoría express · 30 min', duracionMinutos: 30 };
  const RESERVAR = { ...CONFIG, servicio: undefined, servicios: [SERVICIO, ASESORIA] };

  it('en «Reservar» se elige primero el servicio: sin él no hay día, y elegido lee SUS franjas y reserva ESE', async () => {
    const guion = puerta({ disponibilidad: franjas(['10:00', 1]), cotizar: COTIZA, abrir: () => ok(respuesta('Running')) });
    await montar(RESERVAR, { guion });

    expect(component.pantalla()).toBe('elegir');
    expect(texto('.sg-reserva__form label')).toContain('Servicio');
    expect(Array.from(host().querySelectorAll('select')[0]!.options, (o) => o.textContent?.trim())).toEqual([
      '—',
      SERVICIO.nombre,
      ASESORIA.nombre,
    ]);
    expect(host().querySelectorAll<HTMLSelectElement>('select')[1]!.disabled).toBe(true);
    expect(host().querySelector('.sg-reserva__servicio')).toBeNull();

    const elige = host().querySelectorAll<HTMLSelectElement>('select')[0]!;
    elige.value = SERVICIO.id;
    elige.dispatchEvent(new Event('change'));
    await elegir(MIERCOLES, '10:00');
    await component.reservar();
    await pintar();

    expect(JSON.parse(guion.de('disponibilidad')[0]!.cuerpo ?? '{}').servicio).toEqual({ kind: 'reservas.servicio', id: SERVICIO.id });
    expect(JSON.parse(guion.de('abrir')[0]!.cuerpo ?? '{}').servicio).toEqual({ kind: 'reservas.servicio', id: SERVICIO.id });
    expect(component.pantalla()).toBe('apartada');
    expect(texto('.sg-reserva__comprobante .sg-reserva__servicio')).toBe(SERVICIO.nombre);
  });

  it('el botón de la ficha (?servicio=<nombre>) entra con ese servicio elegido', async () => {
    window.history.replaceState(null, '', '/booking/reservar?servicio=Masaje%20terap%C3%A9utico');
    await montar(RESERVAR, { guion: puerta({}) });

    expect(component.servicio()?.id).toBe(SERVICIO.id);
    expect(host().querySelector<HTMLSelectElement>('select')!.value).toBe(SERVICIO.id);
  });

  it('el servicio de la dirección: por clave, por nombre o por el comienzo de UN nombre; si no, ninguno', () => {
    const ofrecidos = [SERVICIO, ASESORIA];
    expect(servicioDelEnlace(ofrecidos, `?servicio=${ASESORIA.id}`)?.id).toBe(ASESORIA.id);
    expect(servicioDelEnlace(ofrecidos, '?servicio=asesoria%20EXPRESS%20%C2%B7%2030%20min')?.id).toBe(ASESORIA.id);
    expect(servicioDelEnlace(ofrecidos, '?servicio=Masaje')?.id).toBe(SERVICIO.id);
    expect(servicioDelEnlace([SERVICIO, { ...ASESORIA, nombre: 'Masaje relajante' }], '?servicio=Masaje')).toBeUndefined();
    expect(servicioDelEnlace(ofrecidos, '?servicio=Yoga')).toBeUndefined();
    expect(servicioDelEnlace(ofrecidos, '')).toBeUndefined();
  });

  it('en «Reservar», lo pendiente de un servicio lo elige y lo consulta antes que nada', async () => {
    sessionStorage.setItem(
      `synergos:reserva:pendiente:${ASESORIA.id}`,
      JSON.stringify({ servicio: ASESORIA.id, ventana: VENTANA, llave: 'f'.repeat(32), id: 'rs-1' }),
    );
    const guion = puerta({ consultar: () => ok(respuesta('Running', { datos: { servicio: { kind: 'reservas.servicio', id: ASESORIA.id }, ventana: VENTANA, total: TOTAL } })) });
    await montar(RESERVAR, { guion });

    expect(guion.ops()).toEqual(['consultar']);
    expect(component.servicio()?.id).toBe(ASESORIA.id);
    expect(component.pantalla()).toBe('apartada');
  });

  it('sin la puerta (503 en el despliegue) lo dice con el enlace alternativo, sin horario y sin llamar a nada', async () => {
    const guion = puerta({});
    await montar({ ...RESERVAR, camino: 'no-disponible', enlaceAlternativo: '/synergos/contacto/' }, { guion });

    expect(guion.vistas).toEqual([]);
    expect(texto('.sg-reserva__nota')).toBe('La reserva en línea no está disponible ahora.');
    expect(host().querySelector<HTMLAnchorElement>('a.sg-reserva__cta')?.getAttribute('href')).toBe('/synergos/contacto/');
    expect(host().querySelector('select')).toBeNull();
  });

  // ── Sesión y enlace del aviso ───────────────────────────────────────────────

  it('con el CMS delante y sin miembro: elegir lee las franjas y no cotiza, y el enlace al login vuelve a esta página', async () => {
    const guion = puerta({ cotizar: COTIZA });
    await montar(CONFIG, { guion, bridge: { member: null } });

    await elegir();

    expect(guion.ops()).toEqual(['disponibilidad']);
    const enlace = host().querySelector<HTMLAnchorElement>('a.sg-reserva__cta');
    expect(enlace?.textContent?.trim()).toBe('Inicia sesión para reservar');
    expect(enlace?.getAttribute('href')).toBe(`/account/login?returnUrl=${encodeURIComponent('/')}`);
    expect(host().querySelector('button.sg-reserva__cta')).toBeNull();
  });

  it('la sesión que vence a mitad (401) lleva al login y no afirma nada', async () => {
    const guion = puerta({ cotizar: COTIZA, abrir: () => no('puerta.sesion_requerida', 401) });
    await montar(CONFIG, { guion });

    await elegir();
    await component.reservar();
    await pintar();

    expect(component.pantalla()).toBe('sesion');
    expect(host().querySelector('a.sg-reserva__cta')?.getAttribute('href')).toContain('/account/login?returnUrl=');
  });

  it('el enlace del aviso (?reserva=) consulta esa reserva, muestra el comprobante y sale de la URL', async () => {
    window.history.replaceState(null, '', '/booking/reservar/?reserva=rs-1');
    const guion = puerta({ consultar: () => ok(respuesta('Completed')) });
    await montar(CONFIG, { guion });

    expect(guion.de('consultar')[0]!.url).toBe('/api/flujos/reservas.servicio/consultar?id=rs-1');
    expect(component.pantalla()).toBe('confirmada');
    expect(window.location.search).toBe('');
  });

  it('el enlace del aviso sin sesión pide el login con un returnUrl que conserva ?reserva=, sin llamar a nada', async () => {
    window.history.replaceState(null, '', '/booking/reservar/?reserva=rs-1');
    const guion = puerta({ consultar: () => ok(respuesta('Completed')) });
    await montar(CONFIG, { guion, bridge: { member: null } });

    expect(guion.vistas).toEqual([]);
    expect(component.pantalla()).toBe('sesion');
    expect(host().querySelector('a.sg-reserva__cta')?.getAttribute('href')).toBe(
      `/account/login?returnUrl=${encodeURIComponent('/booking/reservar/?reserva=rs-1')}`,
    );
  });

  // ── Lo que no reserva, y no llama a nada ────────────────────────────────────

  it('apagada: el enlace alternativo del editor y CERO llamadas a la puerta', async () => {
    const guion = puerta({ cotizar: COTIZA, abrir: () => ok(respuesta('Running')) });
    await montar({ ...CONFIG, camino: 'apagada' }, { guion });

    await elegir();
    await component.reservar();

    expect(guion.vistas).toEqual([]);
    const enlace = host().querySelector<HTMLAnchorElement>('a.sg-reserva__cta');
    expect(enlace?.getAttribute('href')).toBe('/contacto/');
    expect(enlace?.textContent?.trim()).toBe('Escríbenos para reservar');
  });

  it('no-disponible (la puerta no abre el flujo en el despliegue): lo dice y no llama a nada', async () => {
    const guion = puerta({ cotizar: COTIZA });
    await montar({ ...CONFIG, camino: 'no-disponible' }, { guion });

    await elegir();

    expect(guion.vistas).toEqual([]);
    expect(texto('.sg-reserva__nota')).toBe('La reserva en línea no está disponible ahora.');
  });

  it('sin <synergos-flujo> arriba no hay reserva: «no disponible», sin red', async () => {
    await montar(CONFIG, { coordinador: false });

    expect(component.pantalla()).toBe('no-disponible');
  });

  it('un servicio al que le falta algo no se ofrece: «servicio no configurado»', async () => {
    await montar({ ...CONFIG, servicio: { ...SERVICIO, dias: [] } });

    expect(component.pantalla()).toBe('sin-servicio');
    expect(texto('.sg-reserva__nota')).toBe('Este bloque todavía no tiene un servicio reservable.');
  });

  it('el sanitizador cierra el camino y descarta el servicio incompleto', () => {
    expect(sanitizeReservaConfig({ camino: 'directa' } as never).camino).toBeUndefined();
    expect(sanitizeReservaConfig({ camino: ' Apagada ' } as never).camino).toBe('apagada');
    expect(sanitizeReservaConfig({ servicio: { ...SERVICIO, abre: '18:00', cierra: '08:00' } } as never).servicio).toBeUndefined();
    expect(sanitizeReservaConfig({ servicio: { ...SERVICIO, dias: ['Lunes', 'Monday'] } } as never).servicio?.dias).toEqual(['Monday']);
    expect(sanitizeReservaConfig({ servicios: [SERVICIO, { ...SERVICIO, dias: [] }, 'x'] } as never).servicios).toEqual([SERVICIO]);
    expect(sanitizeReservaConfig({ servicios: [{ ...SERVICIO, dias: [] }] } as never).servicios).toBeUndefined();
  });
});
