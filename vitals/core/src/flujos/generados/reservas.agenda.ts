// ─── El flujo reservas.agenda por la puerta (núcleo N3) ───
// GENERADO por tools/contrato-http.mjs desde Synergos.Bff.Reservas.json (repo del CMS). NO se edita a mano.
// Una función por operación que el orquestador marca: `pedirAlFlujo` con la clave y la operación
// puestas, y sus argumentos y su respuesta tipados por el contrato generado.

import { pedirAlFlujo, type OpcionesDePedido } from '../coordinador';
import type { ArgsDe, OperacionesDeLaPuerta, RespuestaDe } from '../puerta';
import type { ResultadoDelFlujo } from '../transporte';

/** La clave del flujo, como la marca su orquestador. */
export const FLUJO_RESERVAS_AGENDA = "reservas.agenda";

type Operaciones = OperacionesDeLaPuerta[typeof FLUJO_RESERVAS_AGENDA];

/** `detalle`: POST con cuerpo; llave ninguna. */
export function detalleReservasAgenda(
  desde: Element,
  args: ArgsDe<Operaciones["detalle"]>,
  opciones?: OpcionesDePedido,
): Promise<ResultadoDelFlujo<RespuestaDe<Operaciones["detalle"]>>> {
  return pedirAlFlujo(desde, FLUJO_RESERVAS_AGENDA, "detalle", args, opciones);
}
