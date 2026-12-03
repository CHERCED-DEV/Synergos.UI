import { Injectable } from '@angular/core';

/**
 * El cliente de la agenda contra `AgendaDeReservasController` del CMS (D-011-R3). Sólo esta ruta:
 *
 *  - `GET /api/reservas/agenda/nombres?claves=a,b` → `{ nombres: { "<clave>": "Nombre" } }` 🔒 personal (403 si no)
 *
 * Las reservas NO pasan por aquí: se leen por la puerta (`reservas.agenda` → `detalle`). Esto sólo
 * pone el nombre visible de quien reservó, y sólo al personal: ni correo ni teléfono, y nunca por el
 * canal en vivo.
 *
 * **Sin el nombre, la fila no se inventa uno**: cualquier fallo devuelve las claves sin nombre, y
 * la pantalla dice «Sin nombre».
 */
@Injectable()
export class AgendaApiClient {
  /** El nombre visible de cada clave que el CMS conoce; las demás no vuelven. */
  async nombres(apiBase: string, claves: readonly string[]): Promise<Readonly<Record<string, string>>> {
    if (claves.length === 0) return {};
    const url = `${apiBase}/nombres?claves=${encodeURIComponent(claves.join(','))}`;
    try {
      const respuesta = await fetch(url, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
      if (!respuesta.ok) {
        // Un cuerpo sin leer deja la conexión colgada en Windows: se suelta.
        await respuesta.body?.cancel();
        return {};
      }
      return nombresDe(await respuesta.json());
    } catch {
      return {};
    }
  }
}

/** `{ nombres: { clave: nombre } }`, sólo las entradas de texto. Lo demás no se lee. */
export function nombresDe(valor: unknown): Readonly<Record<string, string>> {
  const nombres =
    typeof valor === 'object' && valor !== null ? (valor as { readonly nombres?: unknown }).nombres : undefined;
  if (typeof nombres !== 'object' || nombres === null || Array.isArray(nombres)) return {};
  const salida: Record<string, string> = {};
  for (const [clave, nombre] of Object.entries(nombres)) {
    if (typeof nombre === 'string' && nombre.trim()) salida[clave] = nombre.trim();
  }
  return salida;
}
