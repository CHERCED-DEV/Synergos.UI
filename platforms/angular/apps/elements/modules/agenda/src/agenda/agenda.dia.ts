import type { ServicioReservable } from '@synergos/contracts';
import { fechaEnZona, instanteEnZona } from '@synergos/vitals-core';

/**
 * El día de la agenda del personal en la ZONA DEL SITIO (011-booking-reserva, D-011-R3).
 *
 * <p>El día que se mira es el de calendario del sitio, no el del navegador: quien abre la agenda
 * desde otro huso ve las reservas del día del negocio. Lo que viaja a la lectura es el intervalo
 * [00:00, 00:00 del día siguiente) de esa zona, en UTC; la aritmética de la zona es la de
 * `vitals/core` (`formato/hora-del-sitio.ts`).</p>
 *
 * Funciones puras: el instante «ahora» lo pasa quien llama.
 */

/** El intervalo de un día del sitio, en ISO-8601 UTC, como lo pide la lectura (`desde`, `hasta`). */
export interface RangoDelDia {
  readonly desde: string;
  readonly hasta: string;
}

/** Una reserva de la agenda, del servicio que la tiene. `cliente` es la clave de quien reservó, si se lee. */
export interface FilaDeLaAgenda {
  readonly id: string;
  readonly inicio: string;
  readonly fin: string;
  readonly estado: string;
  readonly servicio: string;
  readonly cliente: string | null;
}

/** Lo que la lectura devuelve por reserva (el contrato de `reservas.agenda` → `detalle`). */
export interface ReservaDeLaLectura {
  readonly id: string;
  readonly inicio: string;
  readonly fin: string;
  readonly estado: string;
  readonly clienteKind: string;
  readonly clienteId: string;
}

/** Los tres indicadores del día. `ocupacion` en [0, 1], o `null` si ningún servicio abre ese día. */
export interface IndicadoresDelDia {
  readonly reservas: number;
  readonly canceladas: number;
  readonly ocupacion: number | null;
}

/** Los estados de la agenda (`ReservationStatus` del servicio de reservas): sólo hay dos. */
export const esConfirmada = (fila: FilaDeLaAgenda): boolean => fila.estado === 'Confirmed';
export const esCancelada = (fila: FilaDeLaAgenda): boolean => fila.estado === 'Cancelled';

const FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;
const HORA = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * `DayOfWeek` de .NET —como lo escribe el CMS— por su índice de `Date.getUTCDay()`. Son los nombres
 * en inglés de `Intl`: el 7 de enero de 2024 fue domingo.
 */
const DIAS_DE_LA_SEMANA: readonly string[] = Array.from({ length: 7 }, (_, i) =>
  new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(Date.UTC(2024, 0, 7 + i)),
);

const sinMilisegundos = (instante: number): string => new Date(instante).toISOString().replace(/\.\d{3}Z$/, 'Z');

function minutosDe(hora: string): number | null {
  const m = HORA.exec(hora);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** `fecha` más `dias` días de calendario. Una fecha que no se lee vuelve tal cual. */
export function sumarDias(fecha: string, dias: number): string {
  const f = FECHA.exec(fecha);
  if (!f) return fecha;
  return new Date(Date.UTC(Number(f[1]), Number(f[2]) - 1, Number(f[3]) + dias)).toISOString().slice(0, 10);
}

/** El día de calendario del sitio en el instante `ahora`. */
export function hoyEnLaZona(ahora: number, zona: string): string {
  return fechaEnZona(ahora, zona);
}

/** [00:00, 00:00 del día siguiente) de `fecha` en `zona`, o `null` si no se lee. También con cambio de hora. */
export function rangoDelDia(fecha: string, zona: string): RangoDelDia | null {
  const desde = instanteEnZona(fecha, '00:00', zona);
  const hasta = instanteEnZona(sumarDias(fecha, 1), '00:00', zona);
  return Number.isFinite(desde) && Number.isFinite(hasta) && desde < hasta
    ? { desde: sinMilisegundos(desde), hasta: sinMilisegundos(hasta) }
    : null;
}

/** `fecha` como se lee en pantalla («martes, 20 de octubre»), en la zona del sitio. */
export function fechaLegible(fecha: string, zona: string, locale: string): string {
  const mediodia = instanteEnZona(fecha, '12:00', zona);
  if (!Number.isFinite(mediodia)) return fecha;
  return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: zona }).format(mediodia);
}

/** La clave de quien reservó, en 32 hexadecimales, si el sujeto es una: así la pide la lectura de los nombres. */
export function claveDelCliente(id: string): string | null {
  const clave = id.replace(/-/g, '').toLowerCase();
  return /^[0-9a-f]{32}$/.test(clave) ? clave : null;
}

/** Las reservas de un servicio, como filas de la agenda. */
export function filasDelServicio(servicio: ServicioReservable, reservas: readonly ReservaDeLaLectura[] | null): FilaDeLaAgenda[] {
  return (reservas ?? []).map((r) => ({
    id: r.id,
    inicio: r.inicio,
    fin: r.fin,
    estado: r.estado,
    servicio: servicio.nombre,
    cliente: claveDelCliente(r.clienteId),
  }));
}

/** Por hora de inicio y, a la misma hora, por número: el orden no cambia entre una lectura y otra. */
export function enOrden(filas: readonly FilaDeLaAgenda[]): FilaDeLaAgenda[] {
  return [...filas].sort((a, b) => Date.parse(a.inicio) - Date.parse(b.inicio) || a.id.localeCompare(b.id));
}

/** Los minutos que un servicio atiende en `fecha`: cero si ese día no abre. */
function minutosAbiertos(servicio: ServicioReservable, fecha: string): number {
  const f = FECHA.exec(fecha);
  if (!f) return 0;
  const dia = DIAS_DE_LA_SEMANA[new Date(Date.UTC(Number(f[1]), Number(f[2]) - 1, Number(f[3]))).getUTCDay()];
  if (!dia || !servicio.dias.includes(dia)) return 0;
  const abre = minutosDe(servicio.abre);
  const cierra = minutosDe(servicio.cierra);
  return abre !== null && cierra !== null && cierra > abre ? cierra - abre : 0;
}

/**
 * Las reservas confirmadas, las canceladas y la ocupación: los minutos confirmados sobre los que los
 * servicios atienden ese día (una franja a la vez por servicio). Lo cancelado no ocupa.
 */
export function indicadores(filas: readonly FilaDeLaAgenda[], servicios: readonly ServicioReservable[], fecha: string): IndicadoresDelDia {
  const confirmadas = filas.filter(esConfirmada);
  const reservados = confirmadas.reduce((total, f) => total + Math.max(0, (Date.parse(f.fin) - Date.parse(f.inicio)) / 60_000), 0);
  const abiertos = servicios.reduce((total, s) => total + minutosAbiertos(s, fecha), 0);
  return {
    reservas: confirmadas.length,
    canceladas: filas.filter(esCancelada).length,
    ocupacion: abiertos > 0 ? Math.min(1, reservados / abiertos) : null,
  };
}
