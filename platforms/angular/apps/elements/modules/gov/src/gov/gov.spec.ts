import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { GovApiClient, isGovForbidden } from './gov-api.client';
import { GovElementComponent } from './gov';
import { OUTCOME_TO_STATUS, isClosedStatus, type ApplicationSummary } from './gov.model';
import { MOCK_FORMS } from './gov.mock';
import { asentar } from '../../../../../../tools/asentar';
import { GOV_SYNHOST } from '@synergos/contracts';
import { definirCoordinador } from '@synergos/vitals-core';

/** La configuración de negocio que el CMS manda con los valores base de su sección (ADR 0137). */
const NEGOCIO_DEL_CMS = { apiBase: GOV_SYNHOST.ejemplo.apiBase };

/**
 * Smoke tests (directiva: tests solo smoke) for the Gobierno v2 dual-face SPA.
 * The 4 canonical shapes (empty / happy / filter / idempotent) over the offline
 * (mock-degraded) graph, plus the api-client degradation + reactive-identity
 * contracts.
 *
 * fetch rejection is a macrotask in jsdom, so we yield to real timers between
 * microtask drains to let each fetch().then() hop resolve.
 */
async function flushMicrotasks(times = 12): Promise<void> {
  await asentar(times);
}

type FetchDoble = (url: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

/**
 * Un borde de Gobierno que contesta las ESCRITURAS con la forma del de verdad y se apaga
 * por MÉTODO y ruta (UI#92; reglas 14, 16 y 18).
 *
 * Las formas son las de `GovController` del CMS: `ApplicationResponse` (un
 * `ApplicationSummaryDto` con `feeStatus` declarada y nula), `CaseResponse` (con su
 * `DecisionDto`) y `DocumentResponse`. La carpeta (`GET /applications`) lleva ESTADO, como
 * la de verdad: lo radicado aparece en ella.
 *
 * **Lo que se mira no lo puede producir el respaldo de antes** (regla 7): el radicado es
 * `RAD-2026-000777` y la solicitud `app_77` (el `catch` acuñaba `GOV-2026-1xxxx` y
 * `APP-<ts>-n`), y el caso decidido vuelve con el radicado `RAD-2026-000444` y la hora fija
 * de la decisión, que el respaldo no podía dar (devolvía el del almacén y la hora de ahora).
 *
 * Las LECTURAS que no se declaran caen como hasta ahora (almacén de ejemplo con su cartel).
 */
function bordeDeGobierno(
  opciones: {
    readonly caidas?: readonly string[];
    /** El expediente que sirve `GET /case/{id}`: estado, acciones servidas y si el proceso no contestó. */
    readonly caso?: {
      readonly status: string;
      readonly actions: readonly string[];
      readonly stale?: boolean;
      readonly notificationConsent?: string;
    };
    /** La solicitud que sirve `GET /application/{id}` al dueño: estado, acciones, hitos y adjuntos. */
    readonly solicitud?: {
      readonly status: string;
      readonly actions: readonly string[];
      readonly timeline?: readonly Record<string, unknown>[];
      readonly documents?: readonly Record<string, unknown>[];
    };
    /** Los «no» con código de un acto (`POST /case/{id}/take`…), uno por llamada y en orden (009, T039). */
    readonly rechazos?: Readonly<Record<string, readonly { readonly code: string; readonly status: number }[]>>;
  } = {},
): {
  readonly fetchDoble: ReturnType<typeof vi.fn<FetchDoble>>;
  readonly llamadas: (clave: string) => number;
  /** La llave de la intención con que salió cada acto, `«MÉTODO ruta» llave`, en orden. */
  readonly llaves: () => readonly string[];
} {
  const caidas = new Set(opciones.caidas ?? []);
  const rechazos = new Map(Object.entries(opciones.rechazos ?? {}).map(([clave, lista]) => [clave, [...lista]]));
  const llaves: string[] = [];
  const casoServido = opciones.caso ?? { status: 'submitted', actions: ['take'] };
  /**
   * Un `CaseResponse` como el de `GovController`, con lo que el proceso le permite al funcionario
   * (009, D-3): el elemento pinta `actions`, no las deduce del estado.
   */
  const caso = (
    id: string,
    status: string,
    actions: readonly string[],
    extra: Record<string, unknown> = {},
  ): { case: Record<string, unknown> } => ({
    case: {
      application: {
        id,
        reference: 'RAD-2026-000444',
        serviceName: 'Trámite',
        citizenName: 'Ciudadana del servidor',
        status,
        submittedAt: '2026-09-01T10:00:00+00:00',
        currentStage: status,
        feeMinor: 0,
        feeStatus: null,
      },
      answers: [],
      documents: [],
      timeline: [],
      notifications: [],
      decision: null,
      actions,
      stale: false,
      ...extra,
    },
  });
  const vistas: string[] = [];
  const radicadas: Record<string, unknown>[] = [];
  const responder = (status: number, body: unknown): Promise<Response> =>
    Promise.resolve({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) } as Response);

  /** Un `ApplicationDetailResponse` como el de `GovController`, con las acciones del ciudadano (009, D-3). */
  const solicitud = (
    id: string,
    status: string,
    actions: readonly string[],
    extra: Record<string, unknown> = {},
  ): Record<string, unknown> => ({
    id,
    reference: 'RAD-2026-000555',
    serviceId: 'svc-pasaporte',
    serviceName: 'Pasaporte',
    status,
    submittedAt: '2026-09-01T10:00:00+00:00',
    currentStage: status,
    timeline: [],
    documents: [],
    messages: [],
    feeMinor: 0,
    feeStatus: null,
    actions,
    stale: false,
    ...extra,
  });

  const fetchDoble = vi.fn<FetchDoble>((url, init) => {
    const metodo = (init?.method ?? 'GET').toUpperCase();
    const ruta = new URL(String(url), 'http://borde.test').pathname.replace(/^\/api\/gov/, '');
    const clave = `${metodo} ${ruta}`;
    vistas.push(clave);
    const llave = new Headers(init?.headers).get('Idempotency-Key');
    if (metodo === 'POST' && llave) {
      llaves.push(`${clave} ${llave}`);
    }
    if (caidas.has(clave)) {
      return Promise.reject(new Error('offline'));
    }
    const rechazo = rechazos.get(clave)?.shift();
    if (rechazo) {
      return responder(rechazo.status, { code: rechazo.code, transient: rechazo.status >= 500, detail: 'guionado' });
    }
    const cuerpo =
      init?.body && typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {};
    const delCaso = /^\/case\/([^/]+)$/.exec(ruta);
    if (metodo === 'GET' && delCaso) {
      return responder(
        200,
        caso(decodeURIComponent(delCaso[1]), casoServido.status, casoServido.actions, {
          stale: casoServido.stale === true,
          notificationConsent: casoServido.notificationConsent ?? 'unknown',
        }),
      );
    }
    const deLaSolicitud = /^\/application\/([^/]+)$/.exec(ruta);
    if (metodo === 'GET' && deLaSolicitud && opciones.solicitud) {
      return responder(200, {
        application: solicitud(decodeURIComponent(deLaSolicitud[1]), opciones.solicitud.status, opciones.solicitud.actions, {
          timeline: opciones.solicitud.timeline ?? [],
          documents: opciones.solicitud.documents ?? [],
        }),
      });
    }
    const subsanar = /^\/application\/([^/]+)\/resubmit$/.exec(ruta);
    if (metodo === 'POST' && subsanar) {
      // Subsanado, vuelve a revisión: al ciudadano ya no le queda nada que hacer.
      return responder(200, { application: solicitud(decodeURIComponent(subsanar[1]), 'in-review', []) });
    }
    const tomar = /^\/case\/([^/]+)\/take$/.exec(ruta);
    if (metodo === 'POST' && tomar) {
      // Tomado, el proceso le permite al funcionario las tres decisiones, en su orden.
      return responder(200, caso(decodeURIComponent(tomar[1]), 'in-review', ['approve', 'reject', 'request-info']));
    }
    switch (clave) {
      case 'POST /application': {
        const radicada = {
          id: 'app_77',
          reference: 'RAD-2026-000777',
          serviceId: cuerpo['serviceId'],
          serviceName: 'Trámite radicado en el servidor',
          status: 'submitted',
          submittedAt: '2026-10-03T10:00:00+00:00',
          currentStage: 'Radicada',
          feeMinor: 0,
          feeStatus: null,
        };
        radicadas.push(radicada);
        return responder(200, { application: radicada });
      }
      case 'GET /applications':
        return responder(200, { applications: radicadas });
      case 'POST /decision':
        return responder(200, {
          case: {
            application: {
              id: cuerpo['caseId'],
              reference: 'RAD-2026-000444',
              serviceName: 'Trámite',
              citizenName: 'Ciudadana del servidor',
              status: cuerpo['outcome'] === 'approve' ? 'approved' : 'info-requested',
              submittedAt: '2026-09-01T10:00:00+00:00',
              currentStage: cuerpo['outcome'] === 'approve' ? 'Aprobada' : 'Información solicitada',
              feeMinor: 0,
              feeStatus: null,
            },
            answers: [],
            documents: [],
            timeline: [],
            notifications: [],
            decision: {
              outcome: cuerpo['outcome'],
              note: cuerpo['note'],
              decidedAtUtc: '2026-10-03T10:00:00+00:00',
              decidedBy: 'funcionaria@agencia.gov.co',
            },
            // Aprobado está cerrado; en «información solicitada» se espera al ciudadano: al
            // funcionario no le queda nada que hacer en ninguno de los dos.
            actions: [],
            stale: false,
          },
        });
      default:
        return Promise.reject(new Error('offline'));
    }
  });

  return { fetchDoble, llamadas: (clave) => vistas.filter((vista) => vista === clave).length, llaves: () => [...llaves] };
}

describe('GovElementComponent (v2 dual face)', () => {
  let fixture: ComponentFixture<GovElementComponent>;
  let component: GovElementComponent;

  async function createComponent(
    config: object = NEGOCIO_DEL_CMS,
    // Offline por defecto → seeded demo data across both faces. Las escrituras que un
    // test necesita ver contestar las pone un `bordeDeGobierno` (UI#92).
    fetchDoble: unknown = vi.fn(() => Promise.reject(new Error('offline'))),
  ): Promise<void> {
    vi.stubGlobal('fetch', fetchDoble);
    if (typeof window !== 'undefined') {
      window.location.hash = '';
    }
    await TestBed.configureTestingModule({
      imports: [GovElementComponent],
      providers: [provideZonelessChangeDetection(), GovApiClient],
    }).compileComponents();

    fixture = TestBed.createComponent(GovElementComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', config);
    fixture.detectChanges();
    await flushMicrotasks();
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
    // `LiveAnnouncerService` cuelga su región de <body>, que es estado GLOBAL del jsdom y
    // sobrevive al reset del TestBed: sin esto, `lastLiveRegion()` leería la región del test
    // anterior y el fallo aparecería donde no está la causa.
    document.querySelectorAll('[data-syn-live-announcer]').forEach((node) => node.remove());
  });

  /** La región aria-live COMPARTIDA (`@synergos/shared`), o null si nadie la creó. */
  function lastLiveRegion(): HTMLElement | null {
    const regions = document.querySelectorAll<HTMLElement>('[data-syn-live-announcer]');
    return regions.length ? regions[regions.length - 1] : null;
  }

  /** El servicio escribe el mensaje 100 ms después de limpiar; hay que dejarlo llegar. */
  async function settleAnnouncer(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 160));
  }

  // ── D-VERT-2.1: la faceta «Categoría» sale de las categorías del catálogo ─────
  /** Un servidor que contesta el catálogo con estos trámites; lo demás cae como siempre. */
  function catalogoDelServidor(servicios: readonly Record<string, unknown>[]): ReturnType<typeof vi.fn> {
    return vi.fn((url: string) =>
      String(url).includes('/services')
        ? Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ services: servicios }) } as Response)
        : Promise.reject(new Error('offline')),
    );
  }

  const tramite = (id: string, category: string): Record<string, unknown> => ({
    id, name: id, summary: '', category, agency: 'Ventanilla', estimatedDays: 1, feeMinor: 0, currency: 'COP',
  });

  it('la faceta de categoría trae las categorías del catálogo, una vez cada una y en su orden', async () => {
    await createComponent(
      NEGOCIO_DEL_CMS,
      catalogoDelServidor([tramite('a', 'Identidad'), tramite('b', 'Subsidios'), tramite('c', 'Identidad')]),
    );

    const [faceta] = component.categoryFacets();
    expect(faceta.key).toBe('category');
    expect(faceta.values).toEqual([
      { value: 'Identidad', label: 'Identidad' },
      { value: 'Subsidios', label: 'Subsidios' },
    ]);
  });

  it('un catálogo sin categorías no pinta la faceta: no vuelve a una lista de la app', async () => {
    await createComponent(NEGOCIO_DEL_CMS, catalogoDelServidor([tramite('a', ''), tramite('b', '  ')]));

    expect(component.categoryFacets()).toEqual([]);
  });

  it('sin el servidor, la faceta sale del catálogo de ejemplo, como sus tarjetas', async () => {
    await createComponent();

    expect(component.categoryFacets()[0].values.map((v) => v.value)).toEqual([
      'Identidad',
      'Vehículos',
      'Salud',
      'Empresa',
      'Tributario',
    ]);
  });

  // ── empty: pristine portal, citizen face, seeded catalogue, no active state ───
  // ── UI#91: el scope con espacio, tilde y «:» no rompe los enlaces profundos ──
  //
  // El router armaba la base con el scope CRUDO y la comparaba con `location.hash`, que
  // el navegador devuelve codificado: con `Mi sitio: ñ` no casaba nunca y recargar,
  // volver atrás o entrar por enlace dejaba la vista donde estaba. Hoy lee y escribe con
  // `segmentosDeRuta`/`baseDeRuta` de `@synergos/vitals-core`, la misma pieza en las ocho.
  it('sin la base de la API no llama a nada y degrada, visible (ADR 0137, CMS#196)', async () => {
    await createComponent({});

    // createComponent pone una red caída; sin base, ni eso se toca.
    expect(fetch).not.toHaveBeenCalled();
    expect(component.services().length).toBeGreaterThan(0);
    expect(component.degraded()).toBe(true);
  });

  it('un scope con espacio, tilde y «:» sigue reconociendo sus rutas (UI#91)', async () => {
    await createComponent();
    fixture.componentRef.setInput('scope', 'Mi sitio: ñ');
    fixture.detectChanges();

    // El enlace que alguien pega o teclea: el navegador lo guarda CODIFICADO.
    window.location.hash = '#/Mi sitio: ñ/mis-solicitudes';
    expect(window.location.hash).toBe('#/Mi%20sitio:%20%C3%B1/mis-solicitudes');
    await flushMicrotasks();
    fixture.detectChanges();
    expect(component.view()).toBe('applications');

    // Y lo que la vertical escribe al navegar es suyo: codificado y reconocible.
    component.navigate('catalog');
    await flushMicrotasks();
    expect(window.location.hash).toBe('#/Mi%20sitio%3A%20%C3%B1');
  });

  it('opens on the catalogue with seeded services (empty case)', async () => {
    await createComponent();

    expect(component).toBeTruthy();
    expect(component.role()).toBe('citizen');
    expect(component.view()).toBe('catalog');
    expect(component.services().length).toBeGreaterThan(0);
    expect(component.confirmedApplication()).toBeNull();
    expect(component.activeApplication()).toBeNull();
    expect(component.degraded()).toBe(true);
  });

  // ── El <h1> del hero se COMPONE desde el CMS, no está baked ───────────────────
  // El defecto que cierra: el emitter fusiona TODOS los props en UN atributo
  // `config='{...}'` (DefaultSynHostEmitter), y `sanitizeConfig` RECONSTRUYE el objeto
  // clave por clave — toda clave ausente del whitelist DESAPARECE en silencio, sin error
  // ni warning. El título del editor se descartaba y la app pintaba un <h1> hardcodeado,
  // violando el principio rector nº1 ("componer, nunca hardcodear").
  // Por eso el test entra por el MISMO camino que el mount del CMS (config como STRING
  // JSON) y afirma sobre el DOM renderizado: un test que solo mirase el input() flat
  // pasaría en verde con el whitelist roto.
  it('compone el heading y el subheading del hero desde el config del CMS', async () => {
    await createComponent();
    expect(component.view()).toBe('catalog');

    // Antes de que el CMS mande nada: los defaults = el texto que estaba baked.
    expect(component.heading()).toBe('¿Qué trámite necesita hacer?');
    expect(component.subheading()).toBe(
      'Busque por nombre, entidad o palabra clave. Sin filas ni papeleo.',
    );

    // El mount del CMS llega SIEMPRE por el JSON de `config`, después de construir.
    fixture.componentRef.setInput(
      'config',
      JSON.stringify({ heading: 'X', subheading: 'Y' }),
    );
    fixture.detectChanges();
    await flushMicrotasks();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.catalog__title')?.textContent?.trim()).toBe('X');
    expect(host.querySelector('.catalog__lead')?.textContent?.trim()).toBe('Y');
  });

  /** Catálogo → ficha → formulario SH-9 de antecedentes, listo para radicar. */
  async function abrirFormularioDeAntecedentes(): Promise<void> {
    const service = component.services().find((s) => s.id === 'svc-antecedentes');
    expect(service).toBeTruthy();
    component.openService(service!);
    await flushMicrotasks();
    component.startApplication();
    await flushMicrotasks();
    expect(component.view()).toBe('apply');
  }

  // ── UI#92: un radicado que no existe no se entrega ────────────────────────────
  it('con el POST /application caído NO entrega radicado: se queda en el formulario y lo dice', async () => {
    const borde = bordeDeGobierno({ caidas: ['POST /application'] });
    await createComponent(NEGOCIO_DEL_CMS, borde.fetchDoble);
    const radicadas: unknown[] = [];
    component.applicationsubmitted.subscribe((payload) => radicadas.push(payload));
    await abrirFormularioDeAntecedentes();

    component.onFormSubmit({ answers: { motivoConsulta: 'laboral', aceptaTratamiento: 'true' } });
    await flushMicrotasks();
    fixture.detectChanges();

    expect(component.view()).toBe('apply');
    expect(component.confirmedApplication()).toBeNull();
    expect(radicadas).toEqual([]);
    expect(component.errorMessage()).toBe('No pudimos radicar la solicitud. Intente de nuevo.');
  });

  // ── happy: discovery → ficha → SH-9 form radica → receipt → mis solicitudes ───
  //
  // Corría con la red caída y lo que probaba era el `GOV-2026-1xxxx` que acuñaba el
  // `catch` (UI#92, regla 16): «Radicar ya no degrada», decía el componente, y el cliente
  // degradaba. Hoy el borde contesta con la forma de verdad.
  it('opens a service, radica the SH-9 form and lands the receipt (happy case)', async () => {
    await createComponent(NEGOCIO_DEL_CMS, bordeDeGobierno().fetchDoble);

    const service = component.services().find((s) => s.id === 'svc-antecedentes');
    expect(service).toBeTruthy();
    component.openService(service!);
    await flushMicrotasks();
    expect(component.view()).toBe('service');
    expect(component.service()?.id).toBe('svc-antecedentes');

    component.startApplication();
    await flushMicrotasks();
    expect(component.view()).toBe('apply');
    // The SH-9 schema came from the contract form endpoint (mock).
    expect(component.formSchema().sections.length).toBeGreaterThan(0);

    // Radicar directly through the SH-9 submit output (shell owns validation).
    component.onFormSubmit({ answers: { motivoConsulta: 'laboral', aceptaTratamiento: 'true' } });
    await flushMicrotasks();

    expect(component.view()).toBe('receipt');
    const app = component.confirmedApplication();
    expect(app).not.toBeNull();
    expect(app?.reference).toBe('RAD-2026-000777');
    expect(app?.status).toBe('submitted');

    // The new application shows up in "mis solicitudes".
    component.goToApplications();
    await flushMicrotasks();
    expect(component.applications().some((a) => a.id === app?.id)).toBe(true);
  });

  // ── filter: officer queue narrows by status (contract ?status=) ───────────────
  it('switches to the officer queue and filters by status (filter case)', async () => {
    await createComponent();

    component.setRole('officer');
    await flushMicrotasks();
    expect(component.role()).toBe('officer');
    expect(component.view()).toBe('queue');
    const all = component.queueCases().length;
    expect(all).toBeGreaterThan(0);

    component.onConsoleFilterChange('approved');
    await flushMicrotasks();
    expect(component.queueCases().length).toBeGreaterThan(0);
    expect(component.queueCases().every((c) => c.status === 'approved')).toBe(true);
    expect(component.queueCases().length).toBeLessThanOrEqual(all);
  });

  // ── CMS#116 · la tasa pendiente se VE, y no sólo abriendo el expediente ──────
  it('la cola del funcionario enseña la tasa que no se cobró', async () => {
    await createComponent();

    component.setRole('officer');
    await flushMicrotasks();
    fixture.detectChanges();

    const conTasa = component.queueCases().find((c) => c.feeStatus === 'unavailable');
    expect(conTasa).toBeTruthy();

    // Y se ve EN LA COLA: un cobro que sólo aparece abriendo los expedientes de uno
    // en uno no lo persigue nadie. El caso sembrado es el único con tasa, así que
    // pintar todas iguales no pasaría por aquí.
    const host: HTMLElement = fixture.nativeElement;
    const tasas = Array.from(host.querySelectorAll('.fee-tag--attention')).map((n) =>
      n.textContent?.trim(),
    );
    expect(tasas).toContain('No se pudo cobrar la tasa');
  });

  it('«no consta» no se pinta como «pagada», y un exento no se pinta como pendiente', async () => {
    await createComponent();
    const componente = component;

    // Con tasa y sin estado, la verdad es que no se sabe — y hay que mirarlo.
    expect(componente.feeStatusLabel(null, 42000)).toBe('Tasa: sin dato del cobro');
    expect(componente.feeNeedsAttention(null, 42000)).toBe(true);
    // Sin tasa no hay nada que decir ni nada que perseguir.
    expect(componente.feeStatusLabel(null, 0)).toBe('');
    expect(componente.feeNeedsAttention(null, 0)).toBe(false);
    // Cobrada es lo ÚNICO que no pide atención.
    expect(componente.feeNeedsAttention('captured', 42000)).toBe(false);
    expect(componente.feeNeedsAttention('unavailable', 42000)).toBe(true);
    // Un estado que el motor de pago estrene tiene que verse RARO, no verse cobrado.
    expect(componente.feeStatusLabel('en-disputa', 42000)).toBe('Tasa: en-disputa');
    expect(componente.feeNeedsAttention('en-disputa', 42000)).toBe(true);
  });

  /**
   * Cara del funcionario con un caso pendiente abierto: el servidor le ofrece TOMARLO, no decidir
   * (009, P4: tomar antes de decidir).
   */
  async function abrirCasoPendiente(): Promise<string> {
    component.setRole('officer');
    await flushMicrotasks();
    const pending = component.queueCases().find((c) => c.status === 'submitted');
    expect(pending).toBeTruthy();

    component.openCase(pending!.id);
    await flushMicrotasks();
    expect(component.view()).toBe('case');
    expect(component.activeCase()?.application.id).toBe(pending!.id);
    expect(component.canTake()).toBe(true);
    expect(component.caseOutcomes()).toEqual([]);
    return pending!.id;
  }

  /** Lo toma: vuelve en revisión con las tres decisiones que sirve el proceso. */
  async function tomarCaso(): Promise<void> {
    component.take();
    await flushMicrotasks();
    expect(component.activeCase()?.application.status).toBe('in-review');
    expect(component.caseOutcomes()).toEqual(['approve', 'reject', 'request-info']);
  }

  /** Los botones de la columna de la decisión, por su texto. */
  function botonesDeLaDecision(): string[] {
    fixture.detectChanges();
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.case__actions .case__buttons button'),
    ).map((b) => (b.textContent ?? '').trim());
  }

  // ── happy (officer): open a case → decide → status advances + queue refetch ───
  it('opens a case, takes it and records an approve decision (officer happy case)', async () => {
    await createComponent(NEGOCIO_DEL_CMS, bordeDeGobierno().fetchDoble);
    await abrirCasoPendiente();
    await tomarCaso();

    component.decisionNote.set('Documentación completa.');
    component.decide('approve');
    await flushMicrotasks();

    expect(component.activeCase()?.application.status).toBe('approved');
    expect(component.activeCase()?.decision?.outcome).toBe('approve');
    // El caso que devolvió el SERVIDOR: su radicado y la hora a la que quedó la decisión.
    expect(component.activeCase()?.application.reference).toBe('RAD-2026-000444');
    expect(component.activeCase()?.decision?.decidedAtUtc).toBe('2026-10-03T10:00:00+00:00');
    // Closed → no further decisions offered.
    expect(component.caseOutcomes()).toEqual([]);
  });

  // ── UI#92: una decisión que no se registró no se anuncia ni cambia el caso ────
  it('con el POST /decision caído el caso NO cambia, no se anuncia y se dice', async () => {
    await createComponent(NEGOCIO_DEL_CMS, bordeDeGobierno({ caidas: ['POST /decision'] }).fetchDoble);
    const decididos: unknown[] = [];
    component.casedecided.subscribe((payload) => decididos.push(payload));
    await abrirCasoPendiente();
    await tomarCaso();

    component.decisionNote.set('Documentación completa.');
    component.decide('approve');
    await flushMicrotasks();

    expect(component.activeCase()?.application.status).toBe('in-review');
    expect(component.activeCase()?.decision ?? null).toBeNull();
    expect(component.caseOutcomes().length).toBeGreaterThan(0);
    // La nota sigue escrita para reintentar (regla 18b).
    expect(component.decisionNote()).toBe('Documentación completa.');
    expect(decididos).toEqual([]);
    expect(component.errorMessage()).toBe('No pudimos registrar la decisión. Intente de nuevo.');
  });

  // ── idempotent: deciding on a closed case is a no-op ──────────────────────────
  it('ignores a decision on an already-closed case (idempotent case)', async () => {
    await createComponent();

    component.setRole('officer');
    await flushMicrotasks();
    const closed = component.queueCases().find((c) => c.status === 'approved');
    expect(closed).toBeTruthy();

    component.openCase(closed!.id);
    await flushMicrotasks();
    const before = component.activeCase()?.application.status;
    expect(isClosedStatus(before!)).toBe(true);
    expect(component.caseOutcomes()).toEqual([]);

    // decide() must bail because the case is closed.
    component.decide('reject');
    await flushMicrotasks();
    expect(component.activeCase()?.application.status).toBe(before);
  });

  // ── 009, D-3: la consola pinta SÓLO las acciones que sirve el CMS ─────────────
  it('un expediente radicado ofrece sólo «Tomar el expediente», y no las decisiones', async () => {
    await createComponent(NEGOCIO_DEL_CMS, bordeDeGobierno().fetchDoble);
    await abrirCasoPendiente();

    expect(botonesDeLaDecision()).toEqual(['Tomar el expediente']);
  });

  it('tomar llama a POST /case/{id}/take y el caso vuelve con las decisiones servidas, en su orden', async () => {
    const borde = bordeDeGobierno();
    await createComponent(NEGOCIO_DEL_CMS, borde.fetchDoble);
    const id = await abrirCasoPendiente();

    await tomarCaso();

    expect(borde.llamadas(`POST /case/${id}/take`)).toBe(1);
    expect(botonesDeLaDecision()).toEqual(['Aprobar', 'Rechazar', 'Pedir información']);
    expect(component.errorMessage()).toBe('');
  });

  it('con el POST /take caído el caso NO cambia y se dice', async () => {
    const id = 'app-seed-4';
    await createComponent(NEGOCIO_DEL_CMS, bordeDeGobierno({ caidas: [`POST /case/${id}/take`] }).fetchDoble);
    component.setRole('officer');
    await flushMicrotasks();
    component.openCase(id);
    await flushMicrotasks();

    component.take();
    await flushMicrotasks();

    expect(component.activeCase()?.application.status).toBe('submitted');
    expect(component.canTake()).toBe(true);
    expect(component.errorMessage()).toBe('No pudimos tomar el expediente. Intente de nuevo.');
  });

  // ── 009, T039: cada acto lleva la llave de su INTENCIÓN —el CMS la lleva a la puerta en un expediente de la puerta—, y
  //    un «no» se dice por su código ───────────────────────────────────────────────────────────────────────────────────
  async function abrirCaso(id: string): Promise<void> {
    component.setRole('officer');
    await flushMicrotasks();
    component.openCase(id);
    await flushMicrotasks();
  }

  it('tomar manda la llave de su intención: el reintento tras un corte es la misma y el acto siguiente, otra', async () => {
    const id = 'app-seed-4';
    const borde = bordeDeGobierno({ rechazos: { [`POST /case/${id}/take`]: [{ code: 'workflow.no_disponible', status: 503 }] } });
    await createComponent(NEGOCIO_DEL_CMS, borde.fetchDoble);
    await abrirCaso(id);

    component.take();
    await flushMicrotasks();
    expect(component.errorMessage()).toBe('No pudimos tomar el expediente. Intente de nuevo.');
    component.take();
    await flushMicrotasks();
    component.decisionNote.set('Cumple.');
    component.decide('approve');
    await flushMicrotasks();

    const [primera, reintento, decision] = borde.llaves();
    expect(primera).toMatch(new RegExp(`^POST /case/${id}/take toma-[0-9a-f]{32}$`));
    expect(reintento).toBe(primera);
    expect(decision).toMatch(/^POST \/decision decision-approve-[0-9a-f]{32}$/);
  });

  it('«el expediente ya cambió», por su código: lo dice, relee el expediente y el acto siguiente es otra intención', async () => {
    const id = 'app-seed-4';
    const borde = bordeDeGobierno({
      rechazos: { [`POST /case/${id}/take`]: [{ code: 'workflow.transition_not_allowed', status: 409 }] },
    });
    await createComponent(NEGOCIO_DEL_CMS, borde.fetchDoble);
    await abrirCaso(id);
    const lecturas = borde.llamadas(`GET /case/${id}`);

    component.take();
    await flushMicrotasks();

    expect(component.errorMessage()).toBe('El expediente ya cambió.');
    expect(borde.llamadas(`GET /case/${id}`)).toBe(lecturas + 1);
    component.take();
    await flushMicrotasks();
    const [primera, segunda] = borde.llaves();
    expect(segunda).not.toBe(primera);
  });

  it('decidir sobre un expediente que ya se cerró lo dice por su código', async () => {
    const borde = bordeDeGobierno({
      caso: { status: 'in-review', actions: ['approve', 'reject', 'request-info'] },
      rechazos: { 'POST /decision': [{ code: 'workflow.instance_closed', status: 409 }] },
    });
    await createComponent(NEGOCIO_DEL_CMS, borde.fetchDoble);
    await abrirCaso('app-seed-3');

    component.decisionNote.set('No cumple.');
    component.decide('reject');
    await flushMicrotasks();

    expect(component.errorMessage()).toBe('El expediente está cerrado.');
  });

  it('en «información solicitada» al funcionario no se le ofrece nada: se espera al ciudadano', async () => {
    await createComponent(
      NEGOCIO_DEL_CMS,
      bordeDeGobierno({ caso: { status: 'info-requested', actions: [] } }).fetchDoble,
    );
    component.setRole('officer');
    await flushMicrotasks();
    component.openCase('app-seed-2');
    await flushMicrotasks();

    expect(botonesDeLaDecision()).toEqual([]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Esperando la respuesta del ciudadano');
  });

  it('sin estado del trámite (stale) no ofrece nada y lo DICE', async () => {
    await createComponent(
      NEGOCIO_DEL_CMS,
      bordeDeGobierno({ caso: { status: 'in-review', actions: [], stale: true } }).fetchDoble,
    );
    component.setRole('officer');
    await flushMicrotasks();
    component.openCase('app-seed-3');
    await flushMicrotasks();

    expect(botonesDeLaDecision()).toEqual([]);
    const aviso = (fixture.nativeElement as HTMLElement).querySelector('.case__stale');
    expect(aviso?.textContent).toContain('No pudimos consultar el estado del trámite');
    // Sin acciones servidas, decidir no sale aunque se pida.
    component.decide('approve');
    await flushMicrotasks();
    expect(component.activeCase()?.application.status).toBe('in-review');
  });

  it('el almacén de ejemplo no ofrece acciones: se lee, no se actúa sobre él', async () => {
    await createComponent();
    component.setRole('officer');
    await flushMicrotasks();
    const pending = component.queueCases().find((c) => c.status === 'submitted');
    component.openCase(pending!.id);
    await flushMicrotasks();

    expect(component.degraded()).toBe(true);
    expect(component.canTake()).toBe(false);
    expect(component.caseOutcomes()).toEqual([]);
    expect(botonesDeLaDecision()).toEqual([]);
  });

  it('los textos nuevos salen del diccionario Gov.Tramite, y el respaldo es el es-CO', async () => {
    (window as unknown as { synergos?: unknown }).synergos = {
      i18n: { keys: { 'Gov.Tramite.Action.Take': 'Take the case' } },
    };
    try {
      await createComponent(NEGOCIO_DEL_CMS, bordeDeGobierno().fetchDoble);
      await abrirCasoPendiente();

      expect(component.txt.tomar).toBe('Take the case');
      expect(botonesDeLaDecision()).toEqual(['Take the case']);
      // La clave que la página no trae sale por su respaldo, no vacía.
      expect(component.txt.tomarFallo).toBe('No pudimos tomar el expediente. Intente de nuevo.');
    } finally {
      delete (window as unknown as { synergos?: unknown }).synergos;
    }
  });

  // ── 009, D-2: el ciudadano subsana, y sólo cuando el proceso se lo permite ──────
  /** El hito de la petición de información, como lo inserta el CMS mientras está en subsanación. */
  const HITO_DE_LA_PETICION = { id: 'subsanacion', label: 'Información solicitada', date: '2026-10-01T10:00:00+00:00', state: 'current', note: 'Falta el certificado.' };
  const ADJUNTO_DE_ANTES = { id: 'doc-1', name: 'cedula.pdf', status: 'accepted', uploadedAt: '2026-09-20T10:00:00+00:00' };
  const ADJUNTO_DE_DESPUES = { id: 'doc-2', name: 'certificado.pdf', status: 'accepted', uploadedAt: '2026-10-02T10:00:00+00:00' };

  async function abrirSolicitud(id: string): Promise<void> {
    component.setRole('citizen');
    await flushMicrotasks();
    component.openApplication({ id } as ApplicationSummary);
    await flushMicrotasks();
    expect(component.view()).toBe('application');
    expect(component.activeApplication()?.id).toBe(id);
  }

  function seccionDeSubsanar(): HTMLElement | null {
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).querySelector('.subsanar');
  }

  it('en «información solicitada» ofrece «Enviar la subsanación» y avisa si no adjuntó nada desde la petición', async () => {
    await createComponent(
      NEGOCIO_DEL_CMS,
      bordeDeGobierno({
        solicitud: { status: 'info-requested', actions: ['resubmit'], timeline: [HITO_DE_LA_PETICION], documents: [ADJUNTO_DE_ANTES] },
      }).fetchDoble,
    );
    await abrirSolicitud('app_77');

    expect(component.canResubmit()).toBe(true);
    const seccion = seccionDeSubsanar();
    expect(seccion?.querySelector('button')?.textContent?.trim()).toBe('Enviar la subsanación');
    expect(seccion?.querySelector('.subsanar__aviso')?.textContent).toContain(
      'No ha adjuntado documentos desde que se le pidió información.',
    );
  });

  it('con un adjunto posterior a la petición no avisa', async () => {
    await createComponent(
      NEGOCIO_DEL_CMS,
      bordeDeGobierno({
        solicitud: {
          status: 'info-requested',
          actions: ['resubmit'],
          timeline: [HITO_DE_LA_PETICION],
          documents: [ADJUNTO_DE_ANTES, ADJUNTO_DE_DESPUES],
        },
      }).fetchDoble,
    );
    await abrirSolicitud('app_77');

    expect(component.sinAdjuntosDesdeLaPeticion()).toBe(false);
    expect(seccionDeSubsanar()?.querySelector('.subsanar__aviso')).toBeNull();
  });

  it('en cualquier otro estado no se ofrece: sólo lo que sirve el proceso', async () => {
    await createComponent(
      NEGOCIO_DEL_CMS,
      bordeDeGobierno({ solicitud: { status: 'submitted', actions: [] } }).fetchDoble,
    );
    await abrirSolicitud('app_77');

    expect(component.canResubmit()).toBe(false);
    expect(seccionDeSubsanar()).toBeNull();
  });

  it('subsanar llama a POST /application/{id}/resubmit con la nota, aunque avise, y vuelve en revisión', async () => {
    const borde = bordeDeGobierno({
      solicitud: { status: 'info-requested', actions: ['resubmit'], timeline: [HITO_DE_LA_PETICION], documents: [] },
    });
    await createComponent(NEGOCIO_DEL_CMS, borde.fetchDoble);
    await abrirSolicitud('app_77');
    expect(component.sinAdjuntosDesdeLaPeticion()).toBe(true); // avisa, y deja enviar igual

    component.resubmitNote.set('Lo pedido va en el mensaje.');
    component.resubmit();
    await flushMicrotasks();

    expect(borde.llamadas('POST /application/app_77/resubmit')).toBe(1);
    const llamada = borde.fetchDoble.mock.calls.find(([u, init]) =>
      String(u).endsWith('/application/app_77/resubmit') && (init?.method ?? 'GET').toUpperCase() === 'POST');
    expect(JSON.parse(String(llamada?.[1]?.body))).toEqual({ note: 'Lo pedido va en el mensaje.' });
    expect(component.activeApplication()?.status).toBe('in-review');
    expect(component.canResubmit()).toBe(false);
    expect(component.resubmitNote()).toBe('');
    expect(component.errorMessage()).toBe('');
  });

  it('con el POST /resubmit caído la solicitud NO cambia, la nota sigue y se dice', async () => {
    await createComponent(
      NEGOCIO_DEL_CMS,
      bordeDeGobierno({
        caidas: ['POST /application/app_77/resubmit'],
        solicitud: { status: 'info-requested', actions: ['resubmit'], timeline: [HITO_DE_LA_PETICION] },
      }).fetchDoble,
    );
    await abrirSolicitud('app_77');

    component.resubmitNote.set('Lo pedido va en el mensaje.');
    component.resubmit();
    await flushMicrotasks();

    expect(component.activeApplication()?.status).toBe('info-requested');
    expect(component.canResubmit()).toBe(true);
    expect(component.resubmitNote()).toBe('Lo pedido va en el mensaje.');
    expect(component.errorMessage()).toBe('No pudimos enviar la subsanación. Intente de nuevo.');
  });

  it('subsanar manda la llave de su intención (009, T039)', async () => {
    const borde = bordeDeGobierno({ solicitud: { status: 'info-requested', actions: ['resubmit'], timeline: [HITO_DE_LA_PETICION] } });
    await createComponent(NEGOCIO_DEL_CMS, borde.fetchDoble);
    await abrirSolicitud('app_77');

    component.resubmit();
    await flushMicrotasks();

    expect(borde.llaves()).toEqual([expect.stringMatching(/^POST \/application\/app_77\/resubmit subsanacion-[0-9a-f]{32}$/)]);
  });

  // ── 009, S-7: la notificación electrónica se acepta EXPRESAMENTE al radicar ─────
  /** El cuerpo con que se radicó, tal como salió hacia el borde. */
  function cuerpoDeLaRadicacion(borde: ReturnType<typeof bordeDeGobierno>): Record<string, unknown> {
    const llamada = borde.fetchDoble.mock.calls.find(([u, init]) =>
      String(u).endsWith('/application') && (init?.method ?? 'GET').toUpperCase() === 'POST');
    expect(llamada).toBeTruthy();
    return JSON.parse(String(llamada?.[1]?.body)) as Record<string, unknown>;
  }

  it('en «Revise sus respuestas» aparece la casilla, SIN marcar, con el texto de Gov.Tramite', async () => {
    await createComponent(NEGOCIO_DEL_CMS, bordeDeGobierno().fetchDoble);
    await abrirFormularioDeAntecedentes();

    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.consentimiento')).toBeNull();

    component.formStep.set('review'); // lo avisa el shell al entrar a «Revise sus respuestas»
    fixture.detectChanges();
    const casilla = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('.consentimiento input[type=checkbox]');
    expect(casilla).toBeTruthy();
    expect(casilla!.checked).toBe(false);
    expect((fixture.nativeElement as HTMLElement).querySelector('.consentimiento')?.textContent).toContain(
      'Acepto que la entidad me notifique electrónicamente',
    );
  });

  it('marcada, la aceptación viaja con la radicación y la versión del texto', async () => {
    const borde = bordeDeGobierno();
    await createComponent(NEGOCIO_DEL_CMS, borde.fetchDoble);
    await abrirFormularioDeAntecedentes();
    component.formStep.set('review');
    fixture.detectChanges();

    const casilla = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('.consentimiento input[type=checkbox]')!;
    casilla.checked = true;
    casilla.dispatchEvent(new Event('change'));
    component.onFormSubmit({ answers: { motivoConsulta: 'laboral', aceptaTratamiento: 'true' } });
    await flushMicrotasks();

    expect(cuerpoDeLaRadicacion(borde)['notificationConsent']).toEqual({ accepted: true, textVersion: '2026-10-v1' });
    expect(component.view()).toBe('receipt');
  });

  it('sin marcarla viaja que NO la aceptó, y radica igual: no aceptarla no impide radicar', async () => {
    const borde = bordeDeGobierno();
    await createComponent(NEGOCIO_DEL_CMS, borde.fetchDoble);
    await abrirFormularioDeAntecedentes();

    component.onFormSubmit({ answers: { motivoConsulta: 'laboral', aceptaTratamiento: 'true' } });
    await flushMicrotasks();

    expect(cuerpoDeLaRadicacion(borde)['notificationConsent']).toEqual({ accepted: false, textVersion: '2026-10-v1' });
    expect(component.view()).toBe('receipt');
  });

  /** El aviso del shell al cambiar de paso, por la plantilla: como llega en el navegador. */
  function avisarPaso(paso: string): void {
    const shell = fixture.debugElement.query(By.css('syn-dynamic-form'));
    expect(shell).toBeTruthy(); // control: el formulario está pintado
    (shell.componentInstance as { stepchange: { emit(valor: string): void } }).stepchange.emit(paso);
  }

  // Medido en vivo (T018, copia piloto, 375×812): la casilla va antes del shell y quedaba 891 px por
  // encima de «Radicar solicitud», y detrás del lector de pantalla en el orden del documento.
  it('al entrar a «Revise sus respuestas» la casilla recibe el foco', async () => {
    await createComponent(NEGOCIO_DEL_CMS, bordeDeGobierno().fetchDoble);
    await abrirFormularioDeAntecedentes();
    fixture.detectChanges();

    avisarPaso('0'); // control: un paso de datos ni la pinta ni mueve el foco
    fixture.detectChanges();
    await flushMicrotasks();
    expect((fixture.nativeElement as HTMLElement).querySelector('.consentimiento')).toBeNull();

    avisarPaso('review');
    fixture.detectChanges();
    await flushMicrotasks();
    const casilla = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('.consentimiento input[type=checkbox]');
    expect(casilla).not.toBeNull();
    expect(document.activeElement).toBe(casilla);
  });

  it('el foco lo mueve la navegación del ciudadano, no que la casilla aparezca por otra vía', async () => {
    await createComponent(NEGOCIO_DEL_CMS, bordeDeGobierno().fetchDoble);
    await abrirFormularioDeAntecedentes();
    fixture.detectChanges();
    const antes = document.activeElement;

    component.formStep.set('review');
    fixture.detectChanges();
    await flushMicrotasks();
    expect((fixture.nativeElement as HTMLElement).querySelector('.consentimiento input[type=checkbox]')).not.toBeNull(); // control: está
    expect(document.activeElement).toBe(antes);
  });

  it('la consola dice si consta la aceptación, y sin ella no ofrece «Notificar»', async () => {
    await createComponent(
      NEGOCIO_DEL_CMS,
      bordeDeGobierno({ caso: { status: 'in-review', actions: ['approve', 'reject', 'request-info'], notificationConsent: 'declined' } }).fetchDoble,
    );
    component.setRole('officer');
    await flushMicrotasks();
    component.openCase('app-seed-3');
    await flushMicrotasks();
    fixture.detectChanges();

    const raiz = fixture.nativeElement as HTMLElement;
    expect(raiz.querySelector('.case__consent')?.textContent).toContain('No aceptó la notificación electrónica');
    expect(raiz.textContent).toContain('Sin la aceptación del ciudadano no se notifica por aquí.');
    expect(Array.from(raiz.querySelectorAll('button')).some((b) => b.textContent?.includes('Poner en conocimiento'))).toBe(false);
  });

  it('con la aceptación sí se ofrece «Notificar»', async () => {
    await createComponent(
      NEGOCIO_DEL_CMS,
      bordeDeGobierno({ caso: { status: 'in-review', actions: ['approve', 'reject', 'request-info'], notificationConsent: 'accepted' } }).fetchDoble,
    );
    component.setRole('officer');
    await flushMicrotasks();
    component.openCase('app-seed-3');
    await flushMicrotasks();
    fixture.detectChanges();

    const raiz = fixture.nativeElement as HTMLElement;
    expect(raiz.querySelector('.case__consent')?.textContent).toContain('Aceptó la notificación electrónica.');
    expect(Array.from(raiz.querySelectorAll('button')).some((b) => b.textContent?.includes('Poner en conocimiento'))).toBe(true);
  });

  // ── reactive identity: an input landing AFTER construction re-fetches ─────────
  // Guardaba la lección con `citizen`, que murió con T2 (la identidad ya no la pone el
  // cliente). La lección NO murió: en Angular Elements los inputs aterrizan después del
  // constructor, así que se afirma con `apiBase`, que sigue siendo componible.
  it('re-fetches when the apiBase input lands after construction', async () => {
    // El backend solo "existe" en la base que manda el CMS; la default cae a mock.
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/api/gov-live/applications')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              applications: [
                {
                  id: 'app-live-1',
                  reference: 'GOV-2026-77777',
                  serviceName: 'Trámite en vivo',
                  status: 'in-review',
                  submittedAt: '2026-07-05T10:00:00Z',
                  currentStage: 'En revisión',
                },
              ],
            }),
        } as Response);
      }
      return Promise.reject(new Error('offline'));
    });
    vi.stubGlobal('fetch', fetchMock);
    if (typeof window !== 'undefined') {
      window.location.hash = '#/gov/mis-solicitudes';
    }

    await TestBed.configureTestingModule({
      imports: [GovElementComponent],
      providers: [provideZonelessChangeDetection(), GovApiClient],
    }).compileComponents();

    fixture = TestBed.createComponent(GovElementComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', NEGOCIO_DEL_CMS);
    fixture.detectChanges();
    await flushMicrotasks();
    expect(component.view()).toBe('applications');
    expect(component.degraded()).toBe(true); // /api/gov default → offline → mock

    // The CMS mount sets `apiBase` AFTER construction (Angular Elements lifecycle).
    fixture.componentRef.setInput('apiBase', '/api/gov-live');
    fixture.detectChanges();
    await flushMicrotasks();

    expect(component.applications().some((a) => a.reference === 'GOV-2026-77777')).toBe(true);
    expect(component.degraded()).toBe(false);
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes('/api/gov-live'))).toBe(true);
  });

  // ── T2: sin sesión el 401 NO se degrada a datos de ejemplo ────────────────────
  // El bug que cierra: el 401 caía en el catch genérico → markDegraded → la carpeta se
  // llenaba con las solicitudes sembradas. Un anónimo veía expedientes ajenos con un
  // cartelito de "datos de ejemplo".
  it('pide iniciar sesión cuando el backend responde 401 (no degrada a mock)', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/applications')) {
        return Promise.resolve({
          ok: false,
          status: 401,
          json: () => Promise.resolve({ error: 'Se requiere iniciar sesión.' }),
        } as Response);
      }
      return Promise.reject(new Error('offline'));
    });
    vi.stubGlobal('fetch', fetchMock);
    if (typeof window !== 'undefined') {
      window.location.hash = '#/gov/mis-solicitudes';
    }

    await TestBed.configureTestingModule({
      imports: [GovElementComponent],
      providers: [provideZonelessChangeDetection(), GovApiClient],
    }).compileComponents();

    fixture = TestBed.createComponent(GovElementComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', NEGOCIO_DEL_CMS);
    fixture.detectChanges();
    await flushMicrotasks();

    expect(component.view()).toBe('applications');
    expect(component.unauthenticated()).toBe(true);
    // Lo que importa: NADA de solicitudes sembradas, y sin cartel de "datos de ejemplo".
    expect(component.applications()).toEqual([]);
    expect(component.errorMessage()).toBe('');
    // El enlace vuelve a esta misma página tras el login.
    expect(component.loginUrl()).toContain('/account/login?returnUrl=');
  });

  // ── T2: la identidad ya no viaja en la URL ────────────────────────────────────
  it('nunca manda ?citizen= al pedir la carpeta', async () => {
    const fetchMock = vi.fn((url: string) => {
      void url;
      return Promise.reject(new Error('offline'));
    });
    vi.stubGlobal('fetch', fetchMock);
    if (typeof window !== 'undefined') {
      window.location.hash = '#/gov/mis-solicitudes';
    }

    await TestBed.configureTestingModule({
      imports: [GovElementComponent],
      providers: [provideZonelessChangeDetection(), GovApiClient],
    }).compileComponents();

    fixture = TestBed.createComponent(GovElementComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', NEGOCIO_DEL_CMS);
    fixture.detectChanges();
    await flushMicrotasks();

    const applicationCalls = fetchMock.mock.calls
      .map(([u]) => String(u))
      .filter((u) => u.includes('/applications'));
    expect(applicationCalls.length).toBeGreaterThan(0); // control: se pidió de verdad
    expect(applicationCalls.every((u) => !u.includes('citizen'))).toBe(true);
  });

  // ── T2 (review): un 401 en el DETALLE rebota a la carpeta y la deja honesta ────
  // Bug de la revisión: loadApplication en 401 iba a 'applications' pero NO limpiaba la
  // lista → el badge del nav seguía mostrando el conteo viejo mientras el cuerpo pedía
  // iniciar sesión. Deep-link a un expediente con sesión expirada.
  it('un 401 al abrir un expediente rebota a la carpeta y limpia el badge', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/application/')) {
        return Promise.resolve({
          ok: false, status: 401,
          json: () => Promise.resolve({ error: 'Se requiere iniciar sesión.' }),
        } as Response);
      }
      return Promise.reject(new Error('offline'));
    });
    vi.stubGlobal('fetch', fetchMock);
    if (typeof window !== 'undefined') {
      window.location.hash = '#/gov/solicitud/app-cualquiera';
    }

    await TestBed.configureTestingModule({
      imports: [GovElementComponent],
      providers: [provideZonelessChangeDetection(), GovApiClient],
    }).compileComponents();

    fixture = TestBed.createComponent(GovElementComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', NEGOCIO_DEL_CMS);
    fixture.detectChanges();
    await flushMicrotasks();

    // Aterriza en la carpeta (única vista que pinta el panel), no en el detalle.
    expect(component.view()).toBe('applications');
    expect(component.unauthenticated()).toBe(true);
    expect(component.activeApplication()).toBeNull();
    // Badge honesto: nada de conteo viejo mientras se pide iniciar sesión.
    expect(component.applications()).toEqual([]);
  });

  // ── T2 (review): un 401 al SUBIR documento no falla en silencio ───────────────
  // Bug de la revisión: la vista de detalle no pinta el panel de login y el aviso solo
  // iba a la región sr-only → para un vidente la subida fallaba sin señal. Ahora rebota.
  it('un 401 al subir documento rebota a la carpeta (no falla en silencio)', async () => {
    const detail = {
      id: 'app-1', reference: 'GOV-2026-11111', serviceId: 'svc-x', serviceName: 'Trámite',
      status: 'in-review', submittedAt: '2026-07-05T10:00:00Z', currentStage: 'En revisión',
      timeline: [], documents: [], messages: [],
    };
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url.includes('/document') && init?.method === 'POST') {
        return Promise.resolve({
          ok: false, status: 401,
          json: () => Promise.resolve({ error: 'Se requiere iniciar sesión.' }),
        } as Response);
      }
      if (url.includes('/application/')) {
        return Promise.resolve({
          ok: true, status: 200,
          json: () => Promise.resolve({ application: detail }),
        } as Response);
      }
      return Promise.reject(new Error('offline'));
    });
    vi.stubGlobal('fetch', fetchMock);
    if (typeof window !== 'undefined') {
      window.location.hash = '#/gov/solicitud/app-1';
    }

    await TestBed.configureTestingModule({
      imports: [GovElementComponent],
      providers: [provideZonelessChangeDetection(), GovApiClient],
    }).compileComponents();

    fixture = TestBed.createComponent(GovElementComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', NEGOCIO_DEL_CMS);
    fixture.detectChanges();
    await flushMicrotasks();

    // Control: el detalle cargó con sesión (200).
    expect(component.view()).toBe('application');
    expect(component.activeApplication()?.id).toBe('app-1');

    // La sesión "expira": subir un documento devuelve 401.
    component.uploadFile.set(new File(['x'], 'cedula.pdf', { type: 'application/pdf' }));
    component.uploadName.set('cedula.pdf');
    component.uploadDocument();
    await flushMicrotasks();

    // No se queda en el detalle en silencio: rebota al panel "Inicie sesión".
    expect(component.unauthenticated()).toBe(true);
    expect(component.view()).toBe('applications');
    expect(component.uploadName()).toBe('');
  });

  // ── T2 (review): el banner "datos de ejemplo" NO convive con "Inicie sesión" ──
  it('no muestra el banner de datos de ejemplo estando sin sesión', async () => {
    // service/{id} → 404 real (degrada a mock, prende el latch); applications → 401.
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/service/')) {
        return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) } as Response);
      }
      if (url.includes('/applications')) {
        return Promise.resolve({
          ok: false, status: 401, json: () => Promise.resolve({ error: 'x' }),
        } as Response);
      }
      return Promise.reject(new Error('offline'));
    });
    vi.stubGlobal('fetch', fetchMock);
    if (typeof window !== 'undefined') {
      window.location.hash = '';
    }

    await TestBed.configureTestingModule({
      imports: [GovElementComponent],
      providers: [provideZonelessChangeDetection(), GovApiClient],
    }).compileComponents();

    fixture = TestBed.createComponent(GovElementComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', NEGOCIO_DEL_CMS);
    fixture.detectChanges();
    await flushMicrotasks();

    // Un trámite inexistente prende el latch `degraded`.
    component.openService({ id: 'no-existe', name: 'x', summary: '', category: '', agency: '',
      estimatedDays: 0, feeMinor: 0, currency: 'COP' });
    await flushMicrotasks();
    expect(component.degraded()).toBe(true);

    // Ahora la carpeta: 401 → unauthenticated. El banner se apaga aunque degraded siga true.
    component.goToApplications();
    await flushMicrotasks();
    expect(component.unauthenticated()).toBe(true);

    const notice = (fixture.nativeElement as HTMLElement).querySelector('.gov__notice');
    expect(notice).toBeNull();
  });

  // ── T2 (RBAC funcionario): la cola sin rol NO se degrada a mock ───────────────
  // El bug que cierra: queue/case/decision eran anónimas. Un visitante pulsaba
  // "Funcionario" y veía la cola con la PII de otros ciudadanos (cédula/correo).
  async function bootOfficer(status: 401 | 403): Promise<ReturnType<typeof vi.fn>> {
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/queue') || url.includes('/case/')) {
        return Promise.resolve({
          ok: false, status,
          json: () => Promise.resolve({ error: 'x' }),
        } as Response);
      }
      return Promise.reject(new Error('offline'));
    });
    vi.stubGlobal('fetch', fetchMock);
    if (typeof window !== 'undefined') {
      window.location.hash = '#/gov/gestion'; // ruta de la cola del funcionario
    }

    await TestBed.configureTestingModule({
      imports: [GovElementComponent],
      providers: [provideZonelessChangeDetection(), GovApiClient],
    }).compileComponents();

    fixture = TestBed.createComponent(GovElementComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('role', 'officer');
    fixture.componentRef.setInput('config', NEGOCIO_DEL_CMS);
    fixture.detectChanges();
    await flushMicrotasks();
    return fetchMock;
  }

  it('un 401 en la cola del funcionario pide iniciar sesión (no mock)', async () => {
    await bootOfficer(401);

    expect(component.view()).toBe('queue');
    expect(component.officerAccess()).toBe('anon');
    // Lo que importa: NINGÚN caso sembrado con PII a la vista.
    expect(component.queueCases()).toEqual([]);
    const panel = (fixture.nativeElement as HTMLElement).querySelector('.signin__title');
    expect(panel?.textContent).toContain('Inicie sesión como funcionario');
  });

  it('un 403 en la cola del funcionario dice "no autorizado" (no login, no mock)', async () => {
    await bootOfficer(403);

    expect(component.view()).toBe('queue');
    expect(component.officerAccess()).toBe('forbidden');
    expect(component.queueCases()).toEqual([]);
    const panel = (fixture.nativeElement as HTMLElement).querySelector('.signin__title');
    expect(panel?.textContent).toContain('no tiene permiso de funcionario');
    // 403: iniciar sesión NO ayuda → no se ofrece el enlace de login.
    const loginLink = (fixture.nativeElement as HTMLElement).querySelector('.signin a');
    expect(loginLink).toBeNull();
  });

  // ── WCAG 2.4.3: el panel de acceso RECIBE el foco ─────────────────────────────
  // El bug que cierran: el markup ya traía `tabindex="-1"` + `#signinPanel`, pero ningún
  // .ts consumía la ref (`grep ViewChild|viewChild|signinPanel` en los .ts daba CERO), así
  // que el foco no se movía: media solución, conductualmente inerte. El 401 destruye el
  // control enfocado al navegar, el foco cae a <body> y el usuario de teclado tiene que
  // tabular la página entera para llegar al "Iniciar sesión" que se le acaba de ofrecer.
  it('un 401 en la cola mueve el foco al CONTENEDOR del panel, no al botón de login', async () => {
    await bootOfficer(401);
    fixture.detectChanges();
    await flushMicrotasks();

    const panel = (fixture.nativeElement as HTMLElement).querySelector('.signin');
    expect(panel).not.toBeNull(); // control: el panel se pintó de verdad
    // El CONTENEDOR: enfocándolo, el lector lee el título y el porqué ANTES que las
    // acciones. Por eso el markup es `tabindex="-1"` y no `0`.
    expect(document.activeElement).toBe(panel);
    const loginLink = (fixture.nativeElement as HTMLElement).querySelector('.signin a');
    expect(loginLink).not.toBeNull(); // control: sí había un botón al que enfocar por error
    expect(document.activeElement).not.toBe(loginLink);
  });

  it('el 403 del funcionario también enfoca el panel (no solo el 401)', async () => {
    await bootOfficer(403);
    fixture.detectChanges();
    await flushMicrotasks();

    const panel = (fixture.nativeElement as HTMLElement).querySelector('.signin');
    expect(panel).not.toBeNull();
    expect(document.activeElement).toBe(panel);
  });

  // El foco se mueve SOLO cuando la negativa viene de una acción del usuario, NUNCA por el
  // mero hecho de que el panel aparezca. `handleCitizenDenied` deja `applicationsLoaded` en
  // true, así que salir de la carpeta y volver NO dispara fetch ni negativa nueva: solo
  // destruye el panel y lo vuelve a pintar. Si el `.focus()` colgara de esa aparición, cada
  // ida y vuelta del usuario por el nav le arrancaría el foco.
  it('volver a un panel ya denegado NO vuelve a robar el foco', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/applications')) {
        return Promise.resolve({
          ok: false,
          status: 401,
          json: () => Promise.resolve({ error: 'Se requiere iniciar sesión.' }),
        } as Response);
      }
      return Promise.reject(new Error('offline'));
    });
    vi.stubGlobal('fetch', fetchMock);
    if (typeof window !== 'undefined') {
      window.location.hash = '#/gov/mis-solicitudes';
    }

    await TestBed.configureTestingModule({
      imports: [GovElementComponent],
      providers: [provideZonelessChangeDetection(), GovApiClient],
    }).compileComponents();

    fixture = TestBed.createComponent(GovElementComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', NEGOCIO_DEL_CMS);
    fixture.detectChanges();
    await flushMicrotasks();
    fixture.detectChanges();
    await flushMicrotasks();

    const firstPanel = (fixture.nativeElement as HTMLElement).querySelector('.signin');
    expect(firstPanel).not.toBeNull();
    expect(document.activeElement).toBe(firstPanel); // control: la 1.ª negativa sí enfocó

    /** Solo las llamadas a la carpeta: el catálogo sí puede refetchear, y da igual. */
    const folderCalls = (): number =>
      fetchMock.mock.calls.filter(([u]) => String(u).includes('/applications')).length;
    const callsAfterDenial = folderCalls();

    // El usuario se va al catálogo y vuelve a su carpeta por su propio pie.
    component.navigate('catalog');
    await flushMicrotasks();
    fixture.detectChanges();
    component.navigate('applications');
    await flushMicrotasks();
    fixture.detectChanges();
    await flushMicrotasks();

    // control: fue navegación pura — la carpeta no se volvió a pedir, luego no hubo negativa.
    expect(folderCalls()).toBe(callsAfterDenial);
    const secondPanel = (fixture.nativeElement as HTMLElement).querySelector('.signin');
    expect(secondPanel).not.toBeNull();
    expect(secondPanel).not.toBe(firstPanel); // control: el panel se re-creó de verdad
    // Y aun así el foco NO saltó al panel nuevo.
    expect(document.activeElement).not.toBe(secondPanel);
  });

  // ── GOV-BL-A11Y-05: el MISMO mensaje se vuelve a anunciar ─────────────────────
  // `announce()` era `this.announcement.set(message)`. Las señales comparan con `Object.is`,
  // así que repetir el mismo string no notificaba → el DOM no cambiaba → el lector callaba.
  it('re-anuncia el MISMO mensaje cuando llega una segunda negativa idéntica', async () => {
    const fetchMock = await bootOfficer(401);
    fixture.detectChanges();
    await settleAnnouncer();

    const region = lastLiveRegion();
    expect(region).not.toBeNull(); // control: se usa la región compartida, no un signal
    expect(region?.textContent).toContain('Inicie sesión como funcionario');

    // Se marca el nodo: si el segundo aviso NO se escribe, la marca sobrevive — que es
    // exactamente lo que pasaba con la señal.
    region!.textContent = '((no se re-anunció))';
    const callsBefore = fetchMock.mock.calls.length;

    // Segunda negativa IDÉNTICA: filtrar la cola la vuelve a pedir y vuelve a dar 401 con
    // el mismo texto.
    component.onConsoleFilterChange('assigned');
    await flushMicrotasks();
    expect(fetchMock.mock.calls.length).toBeGreaterThan(callsBefore); // control: se pidió
    expect(component.officerAccess()).toBe('anon');

    await settleAnnouncer();
    expect(lastLiveRegion()?.textContent).toContain('Inicie sesión como funcionario');
  });

  // ── T6: el FICHERO viaja de verdad (multipart), no solo su nombre ────────────
  // El bug que cierra: la UI leía files[0].name, soltaba el File y mandaba JSON. El
  // ciudadano adjuntaba su cédula, el API decía "accepted" y no existía nada.
  it('sube el documento como multipart con los BYTES, no un JSON con el nombre', async () => {
    const detail = {
      id: 'app-1', reference: 'GOV-2026-11111', serviceId: 'svc-x', serviceName: 'Trámite',
      status: 'in-review', submittedAt: '2026-07-05T10:00:00Z', currentStage: 'En revisión',
      timeline: [], documents: [], messages: [],
    };
    let uploadInit: RequestInit | undefined;
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url.includes('/document') && init?.method === 'POST') {
        uploadInit = init;
        return Promise.resolve({
          ok: true, status: 200,
          json: () => Promise.resolve({
            document: {
              id: 'doc_1', name: 'cedula.pdf', status: 'accepted',
              uploadedAt: '2026-07-05T11:00:00Z', contentType: 'application/pdf',
              sizeBytes: 5, downloadUrl: '/api/gov/document/app-1/doc_1',
            },
          }),
        } as Response);
      }
      if (url.includes('/application/')) {
        return Promise.resolve({
          ok: true, status: 200, json: () => Promise.resolve({ application: detail }),
        } as Response);
      }
      return Promise.reject(new Error('offline'));
    });
    vi.stubGlobal('fetch', fetchMock);
    if (typeof window !== 'undefined') {
      window.location.hash = '#/gov/solicitud/app-1';
    }

    await TestBed.configureTestingModule({
      imports: [GovElementComponent],
      providers: [provideZonelessChangeDetection(), GovApiClient],
    }).compileComponents();

    fixture = TestBed.createComponent(GovElementComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', NEGOCIO_DEL_CMS);
    fixture.detectChanges();
    await flushMicrotasks();
    expect(component.view()).toBe('application'); // control: el detalle cargó

    component.uploadFile.set(new File(['%PDF-'], 'cedula.pdf', { type: 'application/pdf' }));
    component.uploadName.set('cedula.pdf');
    component.uploadDocument();
    await flushMicrotasks();

    // LO QUE T6 CIERRA: el cuerpo es un FormData con el fichero dentro, no JSON.
    expect(uploadInit?.body).toBeInstanceOf(FormData);
    const sent = uploadInit!.body as FormData;
    const sentFile = sent.get('file');
    expect(sentFile).toBeInstanceOf(File);
    expect((sentFile as File).name).toBe('cedula.pdf');
    expect(sent.get('applicationId')).toBe('app-1');
    // El Content-Type lo pone el navegador con su boundary: fijarlo rompe el multipart.
    const headers = (uploadInit?.headers ?? {}) as Record<string, string>;
    expect(headers['Content-Type']).toBeUndefined();

    // El adjunto entra al detalle con su enlace de descarga.
    const doc = component.activeApplication()!.documents.at(-1)!;
    expect(doc.downloadUrl).toBe('/api/gov/document/app-1/doc_1');
    expect(component.uploadFile()).toBeNull(); // se limpió tras subir
  });

  // ── UI#92: un documento que no llegó no se da por «recibido» ──────────────────
  it('con el POST /document caído el documento NO entra al expediente y el fichero se queda', async () => {
    const detail = {
      id: 'app-1', reference: 'GOV-2026-11111', serviceId: 'svc-x', serviceName: 'Trámite',
      status: 'info-requested', submittedAt: '2026-07-05T10:00:00Z', currentStage: 'Información solicitada',
      timeline: [], documents: [], messages: [],
    };
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url.includes('/application/') && (init?.method ?? 'GET') === 'GET') {
        return Promise.resolve({
          ok: true, status: 200, json: () => Promise.resolve({ application: detail }),
        } as Response);
      }
      // El POST /document (y todo lo demás) se cae.
      return Promise.reject(new Error('offline'));
    });
    if (typeof window !== 'undefined') {
      window.location.hash = '#/gov/solicitud/app-1';
    }
    await TestBed.configureTestingModule({
      imports: [GovElementComponent],
      providers: [provideZonelessChangeDetection(), GovApiClient],
    }).compileComponents();
    vi.stubGlobal('fetch', fetchMock);
    fixture = TestBed.createComponent(GovElementComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', NEGOCIO_DEL_CMS);
    fixture.detectChanges();
    await flushMicrotasks();
    expect(component.view()).toBe('application'); // control: el detalle cargó

    const cedula = new File(['%PDF-'], 'cedula.pdf', { type: 'application/pdf' });
    component.uploadFile.set(cedula);
    component.uploadName.set('cedula.pdf');
    component.uploadDocument();
    await flushMicrotasks();

    expect(component.activeApplication()?.documents).toEqual([]);
    // El fichero elegido sigue ahí para reintentar (regla 18b), y se dice.
    expect(component.uploadFile()).toBe(cedula);
    expect(component.errorMessage()).toBe('No pudimos subir el documento. Intente de nuevo.');
  });

  it('sin fichero elegido no intenta subir nada', async () => {
    await createComponent();

    component.uploadName.set('solo-un-nombre.pdf'); // nombre sin File
    component.uploadDocument();
    await flushMicrotasks();

    // No debe haber salido ninguna petición de subida: el nombre suelto ya no basta.
    expect(component.uploadFile()).toBeNull();
  });

  it('solo ofrece descarga cuando hay binario detrás', async () => {
    await createComponent();

    // Documento de T6 (con fichero) vs documento previo (metadata sin fichero).
    expect(component.documentSizeLabel(2048)).toBe('2 KB');
    expect(component.documentSizeLabel(undefined)).toBe('');
    expect(component.documentSizeLabel(0)).toBe('');
  });

  // ── T2 (live-caught): "Ir al portal ciudadano" NO puede ser un botón muerto ───
  // Deep-link a #/gov/gestion con el rol POR DEFECTO (citizen, el toggle nunca se pulsó):
  // la vista es la cola pero role()==='citizen', así que setRole('citizen') haría early-return
  // y el botón quedaría muerto en el panel. goToCitizenPortal navega igual.
  it('sale del panel del funcionario aunque el rol ya sea citizen (deep-link)', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/queue')) {
        return Promise.resolve({ ok: false, status: 401, json: () => Promise.resolve({ error: 'x' }) } as Response);
      }
      return Promise.reject(new Error('offline'));
    });
    vi.stubGlobal('fetch', fetchMock);
    if (typeof window !== 'undefined') {
      window.location.hash = '#/gov/gestion'; // deep-link a la cola SIN pulsar "Funcionario"
    }

    await TestBed.configureTestingModule({
      imports: [GovElementComponent],
      providers: [provideZonelessChangeDetection(), GovApiClient],
    }).compileComponents();

    fixture = TestBed.createComponent(GovElementComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', NEGOCIO_DEL_CMS);
    fixture.detectChanges();
    await flushMicrotasks();

    // Control: estamos en la cola con el panel de acceso denegado.
    expect(component.view()).toBe('queue');
    expect(component.officerAccess()).toBe('anon');

    // La precondición EXACTA del bug: el rol ya es 'citizen' (el toggle nunca se pulsó),
    // así que un `setRole('citizen')` haría early-return y el botón quedaría muerto.
    component.role.set('citizen');

    // El botón del panel: navega al catálogo de verdad (no es un no-op).
    component.goToCitizenPortal();
    await flushMicrotasks();
    expect(component.view()).toBe('catalog');
    expect(component.officerAccess()).toBe('ok');
  });

  // ── Barrido IDOR: un 403 de expediente AJENO no pinta el expediente de otro ────
  // El bug más grave del lado ciudadano: `application(id)` degradaba a mock en el catch y,
  // como el id ajeno NO está en el store local, caía en `?? [...values()][0]` → devolvía EL
  // PRIMER expediente sembrado, rotulado con el id que se pidió. No era "mostrar datos de
  // ejemplo": era fabricar un registro inexistente y presentarlo como el solicitado, justo
  // a quien el servidor acababa de negarle el acceso.
  it('un 403 al abrir un expediente ajeno vuelve al listado y NO pinta otro expediente', async () => {
    const mios = [
      {
        id: 'app-mio', reference: 'GOV-2026-77777', serviceId: 'svc-x', serviceName: 'Mi trámite',
        status: 'in-review', submittedAt: '2026-07-05T10:00:00Z', currentStage: 'En revisión',
      },
    ];
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/application/')) {
        return Promise.resolve({
          ok: false, status: 403,
          json: () => Promise.resolve({ error: 'Esa solicitud no es suya.' }),
        } as Response);
      }
      if (url.includes('/applications')) {
        return Promise.resolve({
          ok: true, status: 200,
          json: () => Promise.resolve({ applications: mios }),
        } as Response);
      }
      return Promise.reject(new Error('offline'));
    });
    vi.stubGlobal('fetch', fetchMock);
    if (typeof window !== 'undefined') {
      window.location.hash = '#/gov/solicitud/app-de-otro';
    }

    await TestBed.configureTestingModule({
      imports: [GovElementComponent],
      providers: [provideZonelessChangeDetection(), GovApiClient],
    }).compileComponents();

    fixture = TestBed.createComponent(GovElementComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', NEGOCIO_DEL_CMS);
    fixture.detectChanges();
    await flushMicrotasks();

    // LO QUE CIERRA EL BUG: ningún expediente pintado bajo el id ajeno.
    expect(component.activeApplication()).toBeNull();
    expect(component.view()).toBe('applications');
    // No se le pide iniciar sesión: YA tiene sesión, el expediente simplemente no es suyo.
    expect(component.unauthenticated()).toBe(false);
    expect(component.citizenAccess()).toBe('ok');
    expect(component.accessNotice()).toContain('no es suya');
    // Y su carpeta REAL sí se muestra: eso sí es suyo, y lo dice el servidor.
    expect(component.applications().map((app) => app.id)).toEqual(['app-mio']);
  });

  // ── Barrido IDOR: 403 al adjuntar a un expediente ajeno ───────────────────────
  it('un 403 al subir documento saca del detalle y suelta el fichero', async () => {
    const detail = {
      id: 'app-1', reference: 'GOV-2026-11111', serviceId: 'svc-x', serviceName: 'Trámite',
      status: 'in-review', submittedAt: '2026-07-05T10:00:00Z', currentStage: 'En revisión',
      timeline: [], documents: [], messages: [],
    };
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url.includes('/document') && init?.method === 'POST') {
        return Promise.resolve({
          ok: false, status: 403, json: () => Promise.resolve({ error: 'No es suyo.' }),
        } as Response);
      }
      if (url.includes('/application/')) {
        return Promise.resolve({
          ok: true, status: 200, json: () => Promise.resolve({ application: detail }),
        } as Response);
      }
      return Promise.reject(new Error('offline'));
    });
    vi.stubGlobal('fetch', fetchMock);
    if (typeof window !== 'undefined') {
      window.location.hash = '#/gov/solicitud/app-1';
    }

    await TestBed.configureTestingModule({
      imports: [GovElementComponent],
      providers: [provideZonelessChangeDetection(), GovApiClient],
    }).compileComponents();

    fixture = TestBed.createComponent(GovElementComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', NEGOCIO_DEL_CMS);
    fixture.detectChanges();
    await flushMicrotasks();

    // Control: el detalle cargó (200) antes de intentar adjuntar.
    expect(component.activeApplication()?.id).toBe('app-1');

    component.uploadFile.set(new File(['x'], 'cedula.pdf', { type: 'application/pdf' }));
    component.uploadName.set('cedula.pdf');
    component.uploadDocument();
    await flushMicrotasks();

    // Sale del detalle con el aviso — sin pedir login (la sesión es válida).
    expect(component.view()).toBe('applications');
    expect(component.activeApplication()).toBeNull();
    expect(component.unauthenticated()).toBe(false);
    expect(component.uploadName()).toBe('');
    expect(component.uploadFile()).toBeNull();
  });
});

describe('OUTCOME_TO_STATUS (model)', () => {
  it('maps each officer outcome to a status', () => {
    expect(OUTCOME_TO_STATUS.approve).toBe('approved');
    expect(OUTCOME_TO_STATUS.reject).toBe('rejected');
    expect(OUTCOME_TO_STATUS['request-info']).toBe('info-requested');
  });

  it('marks approved/rejected as closed', () => {
    expect(isClosedStatus('approved')).toBe(true);
    expect(isClosedStatus('rejected')).toBe(true);
    expect(isClosedStatus('in-review')).toBe(false);
    expect(isClosedStatus('info-requested')).toBe(false);
  });
});

describe('GovApiClient (v2 contract)', () => {
  function createClient(): GovApiClient {
    TestBed.configureTestingModule({ providers: [GovApiClient] });
    return TestBed.inject(GovApiClient);
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('normalises a live services response (happy case)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              services: [
                {
                  id: 'svc-x',
                  name: 'Registro de marca',
                  summary: 'Proteja el nombre de su negocio.',
                  category: 'empresa',
                  agency: 'SIC',
                  estimatedDays: 20,
                  feeMinor: 100000000,
                  currency: 'COP',
                },
              ],
            }),
        } as Response),
      ),
    );
    const client = createClient();
    const services = await client.services('/api/gov', '', '');

    expect(services).toHaveLength(1);
    expect(services[0].id).toBe('svc-x');
    expect(services[0].feeMinor).toBe(100000000);
    expect(client.degraded).toBe(false);
  });

  it('filters the seeded catalogue by category when offline (filter case)', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
    const client = createClient();

    // Como el servidor: la categoría casa sin importar tildes ni mayúsculas.
    const services = await client.services('/api/gov', '', 'vehiculos');
    expect(client.degraded).toBe(true);
    expect(services.length).toBeGreaterThan(0);
    expect(services.every((s) => s.category === 'Vehículos')).toBe(true);
  });

  // ── CMS#116 · la tasa que el expediente escribía y nadie leía ────────────────

  /** Un borde que contesta `GET /application/{id}` con el cuerpo que se le dé. */
  function bordeConExpediente(application: Record<string, unknown>): () => Promise<Response> {
    return () =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ application }),
      } as Response);
  }

  /** El expediente sin lo que no se está probando. */
  function expedienteBase(): Record<string, unknown> {
    return {
      id: 'app-1',
      reference: 'GOV-2026-10001',
      serviceId: 'svc-matricula',
      serviceName: 'Renovación de matrícula mercantil',
      status: 'submitted',
      submittedAt: '2026-07-02T15:20:00Z',
      currentStage: 'Radicada',
      timeline: [],
      documents: [],
      messages: [],
    };
  }

  it('el estado de la tasa se LEE — antes se escribía y no salía de ninguna parte', async () => {
    // El fixture lleva el caso que el default NO produce: una tasa que NO se cobró.
    // Con todo `captured` —o con todo exento— emitir la clave o no daría el mismo JSON.
    vi.stubGlobal(
      'fetch',
      vi.fn(bordeConExpediente({ ...expedienteBase(), feeMinor: 42000, feeStatus: 'unavailable' })),
    );
    const client = createClient();

    const detail = await client.application('/api/gov', 'app-1');
    expect(detail.feeStatus).toBe('unavailable');
    expect(detail.feeMinor).toBe(42000);
  });

  it('sin estado de la tasa es «no consta», y NO se repone a «cobrada»', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(bordeConExpediente({ ...expedienteBase(), feeMinor: 42000, feeStatus: null })),
    );
    const client = createClient();

    const detail = await client.application('/api/gov', 'app-1');
    // `null` y no `''`: la pantalla distingue «no consta» de «sin tasa» mirando el
    // monto, y con una cadena vacía las dos se verían igual (es decir, no se verían).
    expect(detail.feeStatus).toBeNull();
    expect(detail.feeMinor).toBe(42000);
  });

  // ── Barrido IDOR (cliente): el 403 se re-lanza, no se degrada ────────────────
  it('un 403 en application(id) re-lanza en vez de devolver el expediente de otro', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: false, status: 403, json: () => Promise.resolve({ error: 'No es suyo.' }),
    } as Response)));
    const client = createClient();

    const error = await client.application('/api/gov', 'app-de-otro').then(() => null, (e) => e);
    // Se discrimina por `name` (el guard real), no por `instanceof`: esa es la garantía
    // que sobrevive a que la clase se duplique en otro bundle.
    expect(isGovForbidden(error)).toBe(true);
    // Y NO se encendió el latch de "datos de ejemplo": un 403 no es una caída del backend.
    expect(client.degraded).toBe(false);
  });

  // Control del MISMO fabricador sin auth de por medio: offline, un id desconocido ya no
  // sirve el primer expediente del store rotulado con el id pedido.
  it('offline, un id desconocido falla en vez de devolver el primer expediente', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
    const client = createClient();

    await expect(client.application('/api/gov', 'no-existe-en-ningun-lado')).rejects.toThrow();
    // Control opuesto: un id SÍ sembrado sigue resolviendo offline (la demo no se rompió).
    const seeded = await client.application('/api/gov', 'app-seed-4');
    expect(seeded.id).toBe('app-seed-4');
  });

  it('radica con el radicado que devuelve el borde, en el contrato exacto (happy case)', async () => {
    vi.stubGlobal('fetch', bordeDeGobierno().fetchDoble);
    const client = createClient();

    const summary = await client.createApplication('/api/gov', {
      serviceId: 'svc-sisben',
      answers: { personasHogar: '3' },
    });
    expect(summary).toMatchObject({ id: 'app_77', reference: 'RAD-2026-000777', status: 'submitted' });
    // `feeStatus: null` es «no consta» y se queda así (CMS#116).
    expect(summary.feeStatus).toBeNull();
  });

  // ── EL QUE MUERDE: con la red caída no hay radicado, ni documento, ni decisión ─
  it('con la red caída radicar, adjuntar y decidir LANZAN y no tocan el almacén de ejemplo (UI#92)', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
    const client = createClient();
    const fallo = { name: 'GovWriteFailedError' };
    const antes = (await client.applications('/api/gov')).map((app) => app.id);

    await expect(
      client.createApplication('/api/gov', { serviceId: 'svc-sisben', answers: { personasHogar: '3' } }),
    ).rejects.toMatchObject({ ...fallo, endpoint: 'POST /api/gov/application' });
    await expect(
      client.uploadDocument('/api/gov', {
        applicationId: 'app-seed-4',
        file: new File(['%PDF-'], 'cedula.pdf', { type: 'application/pdf' }),
      }),
    ).rejects.toMatchObject(fallo);
    // Seeded app-seed-4 is 'submitted': el respaldo de antes lo pasaba a 'info-requested'.
    await expect(
      client.decide('/api/gov', { caseId: 'app-seed-4', outcome: 'request-info', note: 'Falta un documento.' }),
    ).rejects.toMatchObject(fallo);

    // Las LECTURAS siguen degradando, y no llevan nada de lo que no se escribió.
    expect((await client.applications('/api/gov')).map((app) => app.id)).toEqual(antes);
    const seed = await client.application('/api/gov', 'app-seed-4');
    expect(seed.status).toBe('submitted');
    expect(seed.documents.some((doc) => doc.name === 'cedula.pdf')).toBe(false);
  });

  it('lee las acciones servidas ESTRICTO: sólo nombres de cable, una vez; sin la clave, ninguna', async () => {
    const responder = (kase: Record<string, unknown>) =>
      vi.fn(() => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ case: kase }) } as Response));
    const base = {
      application: { id: 'c-1', reference: 'RAD-1', status: 'in-review' },
      answers: [],
      documents: [],
      timeline: [],
    };

    vi.stubGlobal('fetch', responder({ ...base, actions: ['approve', 'APPROVE', 'archivar', 42, ' reject '], stale: false }));
    expect((await createClient().case('/api/gov', 'c-1')).actions).toEqual(['approve', 'reject']);
    TestBed.resetTestingModule();

    // Sin la clave: ninguna, nunca la lista fija de antes.
    vi.stubGlobal('fetch', responder(base));
    const sinClave = await createClient().case('/api/gov', 'c-1');
    expect(sinClave.actions).toEqual([]);
    expect(sinClave.stale).toBe(false);
    TestBed.resetTestingModule();

    vi.stubGlobal('fetch', responder({ ...base, actions: [], stale: true }));
    expect((await createClient().case('/api/gov', 'c-1')).stale).toBe(true);
  });

  it('resubmit() no se degrada: con el borde caído lanza en vez de fingir una subsanación enviada', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
    const client = createClient();

    await expect(client.resubmit('/api/gov', 'app-seed-4', 'Lo pedido.')).rejects.toMatchObject({
      endpoint: 'POST /api/gov/application/{id}/resubmit',
    });
  });

  it('la aceptación del expediente se lee ESTRICTA: lo que no es accepted ni declined es «no consta»', async () => {
    const responder = (kase: Record<string, unknown>) =>
      vi.fn(() => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ case: kase }) } as Response));
    const base = { application: { id: 'c-1', reference: 'RAD-1', status: 'in-review' }, answers: [], documents: [], timeline: [] };

    for (const [crudo, leido] of [['ACCEPTED', 'accepted'], ['declined', 'declined'], ['yes', 'unknown'], [undefined, 'unknown']] as const) {
      vi.stubGlobal('fetch', responder({ ...base, notificationConsent: crudo }));
      expect((await createClient().case('/api/gov', 'c-1')).notificationConsent).toBe(leido);
      TestBed.resetTestingModule();
    }
  });

  it('take() no se degrada: con el borde caído lanza en vez de fingir un expediente tomado', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
    const client = createClient();

    await expect(client.take('/api/gov', 'app-seed-4')).rejects.toMatchObject({
      endpoint: 'POST /api/gov/case/{id}/take',
    });
  });

  it('records a decision with the case the server returns (happy case)', async () => {
    vi.stubGlobal('fetch', bordeDeGobierno().fetchDoble);
    const client = createClient();

    const kase = await client.decide('/api/gov', {
      caseId: 'app-seed-4',
      outcome: 'request-info',
      note: 'Falta un documento.',
    });
    expect(kase.application.status).toBe('info-requested');
    expect(kase.application.reference).toBe('RAD-2026-000444');
    expect(kase.decision).toEqual({
      outcome: 'request-info',
      note: 'Falta un documento.',
      decidedAtUtc: '2026-10-03T10:00:00+00:00',
    });
  });

  // Regresión del hallazgo BLOQUEANTE de la auditoría de la ola "un 401/403 no se
  // disfraza de datos": `mockDecide` tenía un `?? [...mockStore().values()][0]`, así que
  // si el POST de la decisión caía, devolvía el PRIMER caso sembrado. En pantalla: el
  // funcionario aprueba, la UI anuncia éxito, la decisión no se registra en ninguna
  // parte, y queda abierto el expediente de OTRO ciudadano con su nombre y sus
  // documentos. Fingir una escritura que no ocurrió es peor que no escribir.
  it('does NOT fabricate a decision on a different case when the id is unknown', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
    const client = createClient();

    await expect(
      client.decide('/api/gov', {
        caseId: 'CASE-REAL-DEL-BACKEND-9999',
        outcome: 'approve',
        note: 'Aprobado.',
      }),
    ).rejects.toThrow();
  });

  it('scopes the queue by status when offline (filter case)', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
    const client = createClient();

    const approved = await client.queue('/api/gov', '', 'approved');
    expect(client.degraded).toBe(true);
    expect(approved.length).toBeGreaterThan(0);
    expect(approved.every((c) => c.status === 'approved')).toBe(true);
  });

  it('degrades a bad-shape services payload to seeded data (degradation case)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ foo: 'bar' }) } as Response),
      ),
    );
    const client = createClient();

    const services = await client.services('/api/gov', '', '');
    expect(services.length).toBeGreaterThan(0);
    expect(client.degraded).toBe(true);
  });

  // ─── Actos administrativos notificados (HU CMS#62 · #20) ──────────────────────
  //
  // Lo que se prueba acá no es que la pantalla pinte: es que las TRES reglas que
  // sostienen un plazo legal se cumplan. Si alguna se rompe, el acuse deja de
  // probar nada y el término empieza (o no empieza) cuando no debe.
  describe('bandeja de actos notificados', () => {
    /** Un acto sin abrir, como lo manda el backend: SIN cuerpo. */
    const SIN_ABRIR = {
      id: 'act-1',
      caseId: 'case-1',
      reference: 'RAD-2026-000481',
      title: 'Resolución 1042 de 2026',
      body: null,
      documentRef: null,
      notifiedAt: '2026-09-01T14:00:00Z',
      acknowledgeBefore: '2026-09-16T23:59:59Z',
      openedAt: null,
      openedWith: null,
      opened: false,
    };

    const ABIERTO = {
      ...SIN_ABRIR,
      body: 'Se resuelve conceder lo solicitado.',
      openedAt: '2026-09-11T10:30:00Z',
      openedWith: 'IdentityToken',
      opened: true,
    };

    function clientWith(handler: (url: string, init?: RequestInit) => unknown): GovApiClient {
      vi.stubGlobal(
        'fetch',
        vi.fn((url: string, init?: RequestInit) =>
          Promise.resolve({
            ok: true,
            status: 200,
            json: () => Promise.resolve(handler(url, init)),
          }),
        ),
      );
      return createClient();
    }

    it('vacío: sin actos la bandeja no inventa nada', async () => {
      const client = clientWith(() => ({ notifications: [] }));

      await expect(client.notifications('/api/gov')).resolves.toEqual([]);
    });

    it('el listado NO trae el cuerpo — si lo trajera, el acuse sería decoración', async () => {
      const client = clientWith(() => ({ notifications: [SIN_ABRIR] }));

      const [acto] = await client.notifications('/api/gov');

      expect(acto.title).toBe('Resolución 1042 de 2026');
      // `null` es «todavía no te toca verlo», no «vacío».
      expect(acto.body).toBeNull();
      expect(acto.opened).toBe(false);
    });

    it('abrir es POST — con GET lo dispararía un prefetch y el término arrancaría solo', async () => {
      const llamadas: { url: string; method?: string }[] = [];
      const client = clientWith((url, init) => {
        llamadas.push({ url, method: init?.method });
        return { notification: ABIERTO };
      });

      await client.openNotification('/api/gov', 'act-1');

      expect(llamadas).toHaveLength(1);
      expect(llamadas[0].method).toBe('POST');
      expect(llamadas[0].url).toContain('/notification/act-1/open');
    });

    it('al abrir llegan el cuerpo y la fecha desde la que corre el término', async () => {
      const client = clientWith(() => ({ notification: ABIERTO }));

      const acto = await client.openNotification('/api/gov', 'act-1');

      expect(acto.opened).toBe(true);
      expect(acto.body).toBe('Se resuelve conceder lo solicitado.');
      expect(acto.openedAt).toBe('2026-09-11T10:30:00Z');
      // Con qué se afirmó la identidad lo decide la capacidad, no este lado.
      expect(acto.openedWith).toBe('IdentityToken');
    });

    it('abrir NO se degrada: si falla, falla a la vista', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(() => Promise.reject(new Error('offline'))),
      );
      const client = createClient();

      // A diferencia de la bandeja, acá no hay mock que devolver: decirle a la
      // persona que abrió cuando la entidad no registró nada es lo único que esta
      // HU no puede hacer.
      await expect(client.openNotification('/api/gov', 'act-1')).rejects.toThrow();
    });

    it('la bandeja SÍ se degrada — el expediente se sigue leyendo con la capacidad caída', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(() => Promise.reject(new Error('offline'))),
      );
      const client = createClient();

      await expect(client.notifications('/api/gov')).resolves.toEqual([]);
      expect(client.degraded).toBe(true);
    });

    it('un 403 al abrir no se degrada: el acto es de otra persona', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(() =>
          Promise.resolve({ ok: false, status: 403, json: () => Promise.resolve({}) }),
        ),
      );
      const client = createClient();

      await expect(client.openNotification('/api/gov', 'act-1')).rejects.toSatisfy(isGovForbidden);
    });
  });

});

// ══ LA RADICACIÓN POR LA PUERTA (009-gobierno-tramite T031 y T033) ══════════════════════════════════
//
// El portal radica por el `<synergos-flujo flujo="gobierno.radicacion">` que coloca la vista, con el envoltorio
// GENERADO del flujo, cuando el CMS declara ese camino: abrir autoriza la tasa que cotiza el SERVIDOR, el CMS guarda las
// respuestas y acuña el radicado, y cerrar captura y hace nacer el expediente. Lo que se mira es lo que viajó —la llave
// de la intención, el trámite con su clase, la aceptación con su versión— y lo que contestó el servidor.

type OperacionDeLaRadicacion = 'abrir' | 'cerrar' | 'cancelar' | 'consultar' | 'cotizar';

interface RespuestaDelCms {
  readonly status: number;
  readonly code?: string;
  readonly transient?: boolean;
}

interface GuionDeLaRadicacion {
  /** La tasa que dice el servidor, en unidades MAYORES. */
  readonly total?: number;
  readonly rechazos?: Partial<Record<OperacionDeLaRadicacion, { readonly code: string; readonly status?: number }>>;
  /** Lo que contesta el CMS a cada guardado de respuestas, en orden; sin guion, el radicado. */
  readonly respuestas?: readonly RespuestaDelCms[];
  /** Lo que contesta el CMS a «Mis solicitudes»: la carpeta del miembro, o 401 sin sesión; sin guion, cae (muestra). */
  readonly misSolicitudes?: 'sin-sesion' | readonly object[];
}

interface PedidoALaRadicacion {
  readonly operacion: string;
  readonly url: string;
  readonly llave: string | null;
  readonly cuerpo: { tramite?: { kind: string; id: string }; notificacionElectronica?: boolean; versionDelTexto?: string } | null;
}

/** La puerta de la radicación, la ruta del CMS que guarda las respuestas y la ruta directa; lo demás cae (muestra). */
function puertaDeLaRadicacion(guion: GuionDeLaRadicacion = {}) {
  const pedidos: PedidoALaRadicacion[] = [];
  const rutas: string[] = [];
  const guardadas: { radicacion: string; answers: Record<string, string> }[] = [];
  const respuestas = [...(guion.respuestas ?? [])];
  let estado = 'Running';
  let tramite = { kind: 'gobierno.tramite', id: '' };
  const total = { amount: guion.total ?? 70_000, currency: 'COP' };
  const json = (status: number, body: unknown): Promise<Response> =>
    Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
  const radicacion = () => ({
    id: 'rad-1',
    flujo: 'gobierno.radicacion',
    numero: 'RAD00001',
    estado,
    datos: {
      tramite,
      total,
      expediente: estado === 'Completed' ? 'inst-1' : null,
      estado: estado === 'Completed' ? 'submitted' : null,
      notificacionElectronica: true,
      versionDelTexto: '2026-10-v1',
    },
    compensacionesPendientes: 0,
    error: null,
    deshaciendo: false,
  });
  const fetchDoble = vi.fn((url: string, init?: RequestInit): Promise<Response> => {
    const ruta = String(url);
    const metodo = (init?.method ?? 'GET').toUpperCase();
    rutas.push(`${metodo} ${ruta}`);
    const guardar = /\/api\/gov\/radicaciones\/([^/]+)\/respuestas$/.exec(ruta);
    if (guardar) {
      guardadas.push({ radicacion: decodeURIComponent(guardar[1]), answers: JSON.parse(String(init?.body)).answers });
      const r = respuestas.shift();
      return r && r.status >= 300
        ? json(r.status, { code: r.code ?? '', transient: r.transient ?? false, title: 'guionado', detail: 'guionado' })
        : json(200, { radicado: 'SG-2026-009001', caseId: 'case_rad_1' });
    }
    if (metodo === 'GET' && ruta.endsWith('/api/gov/applications') && guion.misSolicitudes) {
      return guion.misSolicitudes === 'sin-sesion'
        ? json(401, { code: 'gov.sesion_requerida' })
        : json(200, { applications: guion.misSolicitudes });
    }
    if (metodo === 'POST' && ruta.endsWith('/api/gov/application')) {
      return json(200, {
        application: {
          id: 'app_77',
          reference: 'RAD-2026-000777',
          serviceId: 'svc-antecedentes',
          serviceName: 'Por la ruta directa',
          status: 'submitted',
          submittedAt: '2026-10-25T10:00:00+00:00',
          currentStage: 'Radicada',
          feeMinor: 0,
          feeStatus: null,
        },
      });
    }
    const m = /\/api\/flujos\/gobierno\.radicacion\/([a-z]+)/.exec(ruta);
    if (!m) {
      return Promise.reject(new Error('offline'));
    }
    const operacion = m[1] as OperacionDeLaRadicacion;
    const cuerpo = init?.body ? (JSON.parse(String(init.body)) as PedidoALaRadicacion['cuerpo']) : null;
    pedidos.push({ operacion, url: ruta, llave: new Headers(init?.headers).get('Idempotency-Key'), cuerpo });
    if (cuerpo?.tramite) tramite = cuerpo.tramite;
    const rechazo = guion.rechazos?.[operacion];
    if (rechazo) {
      const status = rechazo.status ?? 409;
      return json(status, { code: rechazo.code, detail: 'guionado', title: 'Conflict', transient: status >= 500 });
    }
    switch (operacion) {
      case 'abrir':
        return json(201, radicacion());
      case 'cerrar':
        estado = 'Completed';
        return json(200, radicacion());
      default:
        return json(200, radicacion());
    }
  });
  return {
    fetchDoble,
    pedidos,
    guardadas,
    veces: (operacion: OperacionDeLaRadicacion) => pedidos.filter((p) => p.operacion === operacion).length,
    directas: () => rutas.filter((r) => r === 'POST /api/gov/application').length,
    alaPuerta: () => rutas.filter((r) => r.includes('/api/flujos')).length,
  };
}

/** Lo que el CMS manda cuando el sitio declara la puerta para la radicación. */
const POR_LA_PUERTA = { ...NEGOCIO_DEL_CMS, camino: 'puerta' };

const RESPUESTAS = { motivoConsulta: 'laboral', aceptaTratamiento: 'true' };

describe('La radicación por la puerta (009-gobierno-tramite T031 y T033)', () => {
  let fixture: ComponentFixture<GovElementComponent>;
  let component: GovElementComponent;

  beforeAll(() => definirCoordinador());

  async function montar(puerta: ReturnType<typeof puertaDeLaRadicacion>, config: object = POR_LA_PUERTA): Promise<void> {
    window.location.hash = '';
    vi.stubGlobal('fetch', puerta.fetchDoble);
    await TestBed.configureTestingModule({
      imports: [GovElementComponent],
      providers: [provideZonelessChangeDetection(), GovApiClient],
    }).compileComponents();
    fixture = TestBed.createComponent(GovElementComponent);
    component = fixture.componentInstance;
    // Como lo coloca el CMS: dentro de su <synergos-flujo>, que la radicación encuentra por ancestro.
    const flujo = document.createElement('synergos-flujo');
    flujo.setAttribute('flujo', 'gobierno.radicacion');
    document.body.appendChild(flujo);
    flujo.appendChild(fixture.nativeElement as HTMLElement);
    fixture.componentRef.setInput('config', config);
    fixture.detectChanges();
    await flushMicrotasks();
  }

  afterEach(() => {
    document.querySelectorAll('synergos-flujo').forEach((flujo) => flujo.remove());
    window.location.hash = '';
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
    document.querySelectorAll('[data-syn-live-announcer]').forEach((node) => node.remove());
  });

  async function hastaElFormulario(): Promise<void> {
    component.openService(component.services().find((s) => s.id === 'svc-antecedentes')!);
    await flushMicrotasks();
    component.startApplication();
    await flushMicrotasks();
    expect(component.view()).toBe('apply');
  }

  async function radicar(): Promise<void> {
    component.onFormSubmit({ answers: RESPUESTAS });
    await flushMicrotasks(40);
    fixture.detectChanges();
  }

  it('«puerta»: abre con la llave de la intención, el trámite y la aceptación; el CMS guarda; cierra; el comprobante dice el radicado y la tasa del SERVIDOR', async () => {
    const puerta = puertaDeLaRadicacion({ total: 70_000 });
    await montar(puerta);
    await hastaElFormulario();
    component.aceptaNotificacion.set(true);

    await radicar();

    expect(puerta.pedidos.map((p) => p.operacion)).toEqual(['abrir', 'cerrar']);
    const abrir = puerta.pedidos[0]!;
    expect(abrir.llave).toMatch(/^radicacion-svc-antecedentes-[0-9a-f]{32}$/);
    expect(abrir.cuerpo).toEqual({
      tramite: { kind: 'gobierno.tramite', id: 'svc-antecedentes' },
      notificacionElectronica: true,
      versionDelTexto: component.txt.versionDeLaAceptacion,
    });
    expect(puerta.guardadas).toEqual([{ radicacion: 'rad-1', answers: RESPUESTAS }]);
    expect(puerta.pedidos[1]!.url).toContain('id=rad-1');
    expect(puerta.directas()).toBe(0);
    expect(component.view()).toBe('receipt');
    expect(component.confirmedApplication()?.reference).toBe('SG-2026-009001');
    // La ficha dice «gratuito» (0) y el servidor cobró 70.000: el comprobante dice lo que cobró el servidor.
    expect(component.service()?.feeMinor).toBe(0);
    expect(component.receiptFacts().find((f) => f.id === 'tasa')?.value).toBe(component.formatMoney(70_000, 'COP'));
  });

  it('reintentar tras un corte es la MISMA intención: la misma llave, un solo comprobante', async () => {
    const puerta = puertaDeLaRadicacion({ respuestas: [{ status: 503, code: 'gov.orquestador_no_disponible', transient: true }] });
    await montar(puerta);
    await hastaElFormulario();

    await radicar();
    expect(component.view()).toBe('apply');
    expect(component.errorMessage()).toBe('La radicación en línea no está disponible ahora.');
    expect(puerta.veces('cerrar')).toBe(0);

    await radicar();

    const llaves = puerta.pedidos.filter((p) => p.operacion === 'abrir').map((p) => p.llave);
    expect(llaves).toHaveLength(2);
    expect(llaves[1]).toBe(llaves[0]);
    expect(component.view()).toBe('receipt');
  });

  it('cerrar que no termina por una caída dice que repetir no cobra dos veces, y repetir es la misma intención (001-P10)', async () => {
    const puerta = puertaDeLaRadicacion({ rechazos: { cerrar: { code: 'workflow.no_disponible', status: 503 } } });
    await montar(puerta);
    await hastaElFormulario();

    await radicar();
    expect(component.errorMessage()).toBe(
      'No pudimos terminar la radicación. Vuelva a intentarlo: no se le cobra dos veces y, si no se completa, se le devuelve lo que se le haya cobrado.',
    );
    expect(component.view()).toBe('apply');
    await radicar();

    const llaves = puerta.pedidos.filter((p) => p.operacion === 'abrir').map((p) => p.llave);
    expect(llaves).toHaveLength(2);
    expect(llaves[1]).toBe(llaves[0]);
  });

  it('sin sesión dice «Inicie sesión para radicar» y no guarda ni cierra nada', async () => {
    const puerta = puertaDeLaRadicacion({ rechazos: { abrir: { code: 'puerta.sesion_requerida', status: 401 } } });
    await montar(puerta);
    await hastaElFormulario();

    await radicar();

    expect(component.errorMessage()).toBe('Inicie sesión para radicar.');
    expect(puerta.guardadas).toEqual([]);
    expect(puerta.veces('cerrar')).toBe(0);
    expect(component.view()).toBe('apply');
  });

  it('sin destino dice que no está disponible y NUNCA cae a la ruta directa', async () => {
    const puerta = puertaDeLaRadicacion({ rechazos: { abrir: { code: 'puerta.flujo_no_disponible', status: 503 } } });
    await montar(puerta);
    await hastaElFormulario();

    await radicar();

    expect(component.errorMessage()).toBe('La radicación en línea no está disponible ahora.');
    expect(puerta.directas()).toBe(0);
    expect(component.confirmedApplication()).toBeNull();
  });

  it.each([
    ['abrir', 'pricing.price_not_found', 404, 'Este trámite no se puede radicar en línea ahora.'],
    ['abrir', 'pricing.price_not_in_effect', 409, 'Este trámite no se puede radicar en línea ahora.'],
    ['abrir', 'payments.payment_declined', 409, 'No se pudo cobrar la tasa; no se radicó nada.'],
    ['cerrar', 'payments.capture_failed', 409, 'No se pudo cobrar la tasa; no se radicó nada.'],
  ] as const)('el «no» de %s (%s) se dice con el texto de su código', async (operacion, code, status, texto) => {
    const puerta = puertaDeLaRadicacion({ rechazos: { [operacion]: { code, status } } });
    await montar(puerta);
    await hastaElFormulario();

    await radicar();

    expect(component.errorMessage()).toBe(texto);
    expect(component.view()).toBe('apply');
    expect(component.confirmedApplication()).toBeNull();
  });

  it('«no-disponible»: el sitio declaró la puerta y no hay orquestador; lo dice sin una sola petición', async () => {
    const puerta = puertaDeLaRadicacion();
    await montar(puerta, { ...NEGOCIO_DEL_CMS, camino: 'no-disponible' });
    await hastaElFormulario();

    await radicar();

    expect(component.errorMessage()).toBe('La radicación en línea no está disponible ahora.');
    expect(puerta.alaPuerta()).toBe(0);
    expect(puerta.directas()).toBe(0);
  });

  it.each([
    ['«directa»', { ...NEGOCIO_DEL_CMS, camino: 'directa' }],
    ['sin camino (un CMS anterior)', NEGOCIO_DEL_CMS],
  ])('%s: radica por la ruta directa, con 0 peticiones a /api/flujos (T033)', async (_, config) => {
    const puerta = puertaDeLaRadicacion();
    await montar(puerta, config);
    await hastaElFormulario();

    await radicar();

    expect(puerta.alaPuerta()).toBe(0);
    expect(puerta.directas()).toBe(1);
    expect(component.confirmedApplication()?.reference).toBe('RAD-2026-000777');
  });

  it('radicar otro trámite en la misma visita pide SU formulario, no reutiliza el del anterior', async () => {
    await montar(puertaDeLaRadicacion());
    await hastaElFormulario();
    expect(component.form()?.id).toBe(MOCK_FORMS['svc-antecedentes']!.id);

    component.backToCatalog();
    await flushMicrotasks();
    component.openService(component.services().find((s) => s.id === 'svc-pasaporte')!);
    await flushMicrotasks();
    component.startApplication();
    await flushMicrotasks();

    expect(component.view()).toBe('apply');
    expect(component.service()?.id).toBe('svc-pasaporte');
    expect(component.form()?.id).toBe(MOCK_FORMS['svc-pasaporte']!.id);
  });

  const SOLICITUD_RADICADA = {
    id: 'case_rad_1',
    reference: 'SG-2026-009001',
    serviceId: 'svc-antecedentes',
    serviceName: 'Certificado de antecedentes',
    status: 'submitted',
    submittedAt: '2026-10-25T10:00:00+00:00',
    currentStage: 'Radicada',
    feeMinor: 70_000,
    feeStatus: 'captured',
  };

  it('el enlace del correo (?radicacion=) abre «Mis solicitudes», donde el CMS confirma el expediente, y quita el parámetro (FR-019)', async () => {
    window.history.replaceState(null, '', '/gobierno/?radicacion=pta-1&utm=correo');
    try {
      const puerta = puertaDeLaRadicacion({ misSolicitudes: [SOLICITUD_RADICADA] });
      await montar(puerta);
      await flushMicrotasks(20);

      expect(component.view()).toBe('applications');
      expect(window.location.hash).toContain('mis-solicitudes');
      expect(component.applications().map((a) => a.reference)).toEqual(['SG-2026-009001']);
      expect(puerta.alaPuerta()).toBe(0);
      // Leído, el parámetro sale de la URL (lo demás de la consulta se queda): si no, cada recarga lo reabriría.
      expect(window.location.search).toBe('?utm=correo');
    } finally {
      window.history.replaceState(null, '', '/');
    }
  });

  it('sin sesión el enlace del correo pide entrar y CONSERVA el parámetro para volver', async () => {
    window.history.replaceState(null, '', '/gobierno/?radicacion=pta-1');
    try {
      await montar(puertaDeLaRadicacion({ misSolicitudes: 'sin-sesion' }));
      await flushMicrotasks(20);

      expect(component.view()).toBe('applications');
      expect(component.citizenAccess()).toBe('anon');
      expect(window.location.search).toBe('?radicacion=pta-1');
      expect(component.loginUrl()).toContain(encodeURIComponent('?radicacion=pta-1'));
    } finally {
      window.history.replaceState(null, '', '/');
    }
  });
});
