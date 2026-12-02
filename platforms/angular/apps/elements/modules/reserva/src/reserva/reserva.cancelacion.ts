import type { BffReservas } from '@synergos/contracts';
import {
  FLUJO_RESERVAS_CANCELACION,
  abrirReservasCancelacion,
  hayCoordinador,
  listarReservasCancelacion,
  type ResultadoDelFlujo,
} from '@synergos/vitals-core';
import type { Importe } from './reserva.strategy';

/**
 * Cancelar una reserva YA confirmada (011-booking-reserva, D-011-R2, política B) por la puerta: el flujo posterior
 * `reservas.cancelacion`, con el coordinador que la vista anida dentro del de la reserva. Se cancela en línea hasta el plazo
 * de la ficha —la agenda lo hace cumplir con el mismo número— y se devuelve todo lo cobrado; después, el contacto.
 */

const HORA = 3_600_000;

/** Una cancelación como la contestó el servidor. */
export interface CancelacionLeida {
  readonly id: string;
  /** La reserva (la saga de `reservas.servicio`) que cancela. */
  readonly reserva: string;
  readonly estado: string;
  /** Lo que se cobró, que se devuelve entero; `null` si el servidor no lo dio. */
  readonly total: Importe | null;
}

/** Hasta cuándo se cancela en línea: el inicio menos el plazo de la ficha. `NaN` si el inicio no se lee. */
export function cancelableHasta(inicio: string, plazoHoras: number): number {
  return Date.parse(inicio) - Math.max(0, plazoHoras) * HORA;
}

/** Si en `ahora` todavía se cancela en línea: la misma regla que la agenda (`ahora ≤ inicio − plazo`). */
export function sePuedeCancelar(inicio: string, plazoHoras: number, ahora: number): boolean {
  const limite = cancelableHasta(inicio, plazoHoras);
  return Number.isFinite(limite) && ahora <= limite;
}

/**
 * La llave de la intención: una por reserva. La puerta la ata al cliente; repetirla devuelve la MISMA cancelación (una
 * devolución caída se reintenta sin devolver dos veces) y otra cancelación de la misma reserva la rechaza la agenda.
 */
export const llaveDeLaCancelacion = (reserva: string): string => `cancelacion:${reserva}`;

/** Si la vista puso el coordinador de la cancelación: sin él no se ofrece cancelar una confirmada. */
export function hayCancelacion(desde: Element): boolean {
  return hayCoordinador(desde, FLUJO_RESERVAS_CANCELACION);
}

export function leerCancelacion(r: BffReservas.ReservasCancelacionRespuesta): CancelacionLeida {
  return { id: r.id, reserva: r.datos.reserva ?? '', estado: r.estado, total: r.datos.total };
}

/** Cancela la reserva confirmada `reserva`, en una llamada. */
export async function cancelarConfirmada(desde: Element, reserva: string): Promise<ResultadoDelFlujo<CancelacionLeida>> {
  const r = await abrirReservasCancelacion(desde, { cuerpo: { reserva }, llave: llaveDeLaCancelacion(reserva) });
  return r.ok ? { ...r, valor: leerCancelacion(r.valor) } : r;
}

/**
 * Las cancelaciones completadas del cliente de la sesión, por la reserva que cancela cada una. Sin el coordinador la vista
 * no ofrece cancelar, así que desde aquí no se canceló ninguna: la lista vacía es la verdad.
 */
export async function misCancelaciones(desde: Element): Promise<ResultadoDelFlujo<ReadonlyMap<string, CancelacionLeida>>> {
  const r = await listarReservasCancelacion(desde, { consulta: { limit: 50 } });
  if (!r.ok) {
    return r.rechazo.code === 'cliente.sin_coordinador' ? { ok: true, valor: new Map(), estado: 200, correlacion: r.correlacion } : r;
  }
  const completadas = r.valor.items.map(leerCancelacion).filter((c) => c.estado === 'Completed' && c.reserva);
  return { ...r, valor: new Map(completadas.map((c) => [c.reserva, c])) };
}
