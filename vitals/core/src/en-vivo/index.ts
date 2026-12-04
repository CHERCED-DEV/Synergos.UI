/**
 * Suscripción a un canal EN VIVO del CMS (T7, ADR 0111) sobre `EventSource`.
 *
 * Es una envoltura mínima a propósito: `EventSource` ya trae **reconexión automática**,
 * que es la razón por la que el proyecto eligió SSE en vez de meter un cliente de
 * SignalR en cada bundle. Lo único que hace falta encima es tipar el mensaje, tolerar un
 * payload corrupto y **poder cerrar**: un stream que nadie cierra es una conexión
 * abierta por cada vez que el usuario entra a la consola.
 *
 * Nació en el módulo `eventos` (el check-in) y se mudó aquí con el SEGUNDO consumidor, la
 * agenda del día de las reservas (011-booking-reserva, D-011-R3). Vive en su propio
 * subcamino, `@synergos/vitals-core/en-vivo`, y NO en el índice de `vitals-core`: ese índice
 * lo importan todas las apps, y un módulo que sólo usan dos no puede mover el bundle de
 * las demás.
 *
 * Quien se suscribe dice qué eventos escucha: el canal no se los inventa. `ready` y el
 * error de la conexión los escucha siempre.
 */
export interface RealtimeSubscription {
  /** Cierra la conexión. Idempotente: llamarlo dos veces no rompe. */
  close(): void;
}

export interface RealtimeHandlers {
  /** Un evento del canal, ya parseado. */
  readonly onEvent: (eventName: string, payload: Record<string, unknown>) => void;
  /** El servidor confirmó que el canal está abierto (evento `ready`). */
  readonly onOpen?: () => void;
  /**
   * La conexión se cayó. NO hay que reconectar a mano: `EventSource` reintenta solo.
   * Sirve para avisar en pantalla («reconectando…»), no para orquestar reintentos.
   */
  readonly onError?: () => void;
}

const READY_EVENT = 'ready';

/**
 * Abre `GET {streamUrl}?channel=…` y escucha los eventos nombrados.
 *
 * La cookie de sesión viaja sola (same-origin): es lo que hace que el servidor pueda
 * autorizar el canal. No se fuerza `withCredentials`: mandaría la cookie a orígenes
 * ajenos si la URL fuera absoluta.
 */
export function subscribeToChannel(
  streamUrl: string,
  channel: string,
  events: readonly string[],
  handlers: RealtimeHandlers,
): RealtimeSubscription {
  // Sin EventSource (SSR, jsdom sin polyfill) se devuelve una suscripción inerte en vez
  // de reventar: la consola sigue funcionando, sólo que sin actualizaciones en vivo.
  if (typeof EventSource === 'undefined') {
    return { close: () => undefined };
  }

  const url = `${streamUrl}?channel=${encodeURIComponent(channel)}`;
  const source = new EventSource(url);
  let closed = false;

  const parse = (raw: string): Record<string, unknown> => {
    try {
      const value: unknown = JSON.parse(raw);
      return typeof value === 'object' && value !== null && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
    } catch {
      // Un payload corrupto no puede tumbar el stream: se ignora ese mensaje.
      return {};
    }
  };

  source.addEventListener(READY_EVENT, () => {
    if (!closed) handlers.onOpen?.();
  });
  for (const name of new Set(events)) {
    if (name === READY_EVENT || name === 'error') continue;
    source.addEventListener(name, (event) => {
      if (!closed) handlers.onEvent(name, parse((event as MessageEvent<string>).data));
    });
  }
  source.addEventListener('error', () => {
    // `EventSource` reintenta solo; esto es sólo para reflejarlo en la UI.
    if (!closed) handlers.onError?.();
  });

  return {
    close: () => {
      if (closed) return;
      closed = true;
      source.close();
    },
  };
}
