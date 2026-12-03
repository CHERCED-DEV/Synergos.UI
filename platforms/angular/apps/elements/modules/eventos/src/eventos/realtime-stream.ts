/**
 * El canal de check-in de Eventos (T7, ADR 0111) sobre el cliente SSE compartido.
 *
 * El cliente vivía aquí mientras Eventos era su único consumidor. Con el segundo, la agenda
 * del día de las reservas (011-booking-reserva, D-011-R3), se mudó a
 * `@synergos/vitals-core/en-vivo`, su propio subcamino, para no entrar en el índice que
 * importan todas las apps. Aquí queda lo que es de Eventos: el evento que escucha.
 */
import {
  subscribeToChannel as suscribir,
  type RealtimeHandlers,
  type RealtimeSubscription,
} from '@synergos/vitals-core/en-vivo';

export type { RealtimeHandlers, RealtimeSubscription };

/** El nombre de evento que el canal de check-in emite (contrato con el backend). */
const CHECKIN_EVENT = 'checkin';

/** Abre `GET {apiBase}/realtime/stream?channel=…` y escucha el check-in. */
export function subscribeToChannel(
  streamUrl: string,
  channel: string,
  handlers: RealtimeHandlers,
): RealtimeSubscription {
  return suscribir(streamUrl, channel, [CHECKIN_EVENT], handlers);
}
