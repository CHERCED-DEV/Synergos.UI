import { InjectionToken } from '@angular/core';
import { coerceStringEnumInput, coerceTrimmedStringInput, omitUndefinedProperties } from '@synergos/shared';
import type { AgendaProps, ServicioReservable } from '@synergos/contracts';
import { t } from '@synergos/vitals-core';

// Lo que `<synergos-agenda>` recibe del CMS y cómo lo dice (D-011-R3): el `config` saneado, los textos del
// diccionario y las direcciones del borde. Vive aparte del componente para que éste quede en su papel.

/**
 * El `config` que manda el CMS tiene la forma de `AgendaProps`, GENERADO del record C# (ADR 0135): lo
 * del editor, los servicios reservables del sitio, el camino y la zona (ADR 0137), y quién mira.
 */
export type AgendaConfig = Partial<AgendaProps>;

const CAMINOS = ['puerta', 'apagada', 'no-disponible'] as const;
export type Camino = (typeof CAMINOS)[number];

/** Quién mira, como lo decide el CMS con la sesión y los roles de la puerta. Otra palabra no es del personal. */
const ACCESOS = ['personal', 'sin-sesion', 'sin-rol'] as const;
export type Acceso = (typeof ACCESOS)[number];

/** La base del borde de la agenda en el CMS (`AgendaDeReservasController`). */
export const BASE_DE_LA_AGENDA = '/api/reservas/agenda';
/** El canal en vivo de la agenda: cerrado sin el rol del personal (D-011-R3). */
export const CANAL_DE_LA_AGENDA = 'reservas:agenda';
export const STREAM_EN_VIVO = '/api/realtime/stream';
/** Lo que el canal avisa: una reserva confirmada y una cancelada. El nombre de quien reservó nunca viaja por él. */
export const EVENTOS_DE_LA_AGENDA = ['confirmada', 'cancelada'] as const;

/** El reloj de la pantalla: qué día es hoy en el sitio. Los specs lo fijan. */
export const AGENDA_RELOJ = new InjectionToken<() => number>('AGENDA_RELOJ', {
  providedIn: 'root',
  factory: () => () => Date.now(),
});

/** Un servicio de la agenda tal como llega, o `undefined` si no se lee su horario: no se completa. */
function servicioDeLaAgenda(valor: unknown): ServicioReservable | undefined {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) return undefined;
  const v = valor as Partial<Record<keyof ServicioReservable, unknown>>;
  const id = coerceTrimmedStringInput(v.id);
  const nombre = coerceTrimmedStringInput(v.nombre);
  const abre = coerceTrimmedStringInput(v.abre);
  const cierra = coerceTrimmedStringInput(v.cierra);
  const dias = Array.isArray(v.dias) ? v.dias.filter((d): d is string => typeof d === 'string') : [];
  if (!id || !nombre || !abre || !cierra) return undefined;
  return {
    id,
    nombre,
    duracionMinutos: typeof v.duracionMinutos === 'number' && Number.isInteger(v.duracionMinutos) ? v.duracionMinutos : 0,
    dias,
    abre,
    cierra,
    plazoCancelacionHoras:
      typeof v.plazoCancelacionHoras === 'number' && Number.isInteger(v.plazoCancelacionHoras) ? v.plazoCancelacionHoras : Number.NaN,
  };
}

/**
 * Lo que llega en `config`, saneado. Exportado: `contrato-synhost.spec.ts` lo ejecuta con el `config`
 * real de la vista.
 */
export function sanitizeAgendaConfig(value: AgendaConfig): AgendaConfig {
  const servicios = Array.isArray(value.servicios)
    ? value.servicios.map(servicioDeLaAgenda).filter((s): s is ServicioReservable => s !== undefined)
    : [];
  return omitUndefinedProperties<AgendaProps>({
    heading: coerceTrimmedStringInput(value.heading),
    subheading: coerceTrimmedStringInput(value.subheading),
    servicios: servicios.length > 0 ? servicios : undefined,
    camino: coerceStringEnumInput(value.camino, CAMINOS),
    zona: coerceTrimmedStringInput(value.zona),
    acceso: coerceStringEnumInput(value.acceso, ACCESOS),
    // D-016-Y4: sólo el 1 cambia algo (el título de la agenda pasa a h1); cualquier otro valor la deja en su h2.
    headingLevel: value.headingLevel === 1 ? 1 : undefined,
  });
}

/** Los textos de la pantalla, del diccionario `Booking.Agenda` que declara `AgendaProps` (ADR 0136). */
export function textosDeLaAgenda() {
  return {
    titulo: t('Booking.Agenda.Defaults.Heading', 'Agenda del día'),
    soloPersonal: t('Booking.Agenda.OnlyStaff', 'Esta agenda es sólo para el personal del negocio.'),
    iniciarSesion: t('Booking.Agenda.SignIn', 'Inicia sesión'),
    cargando: t('Booking.Agenda.Loading', 'Cargando la agenda del día…'),
    noDisponible: t('Booking.Agenda.Unavailable', 'La agenda no está disponible ahora.'),
    anterior: t('Booking.Agenda.Previous', 'Día anterior'),
    siguiente: t('Booking.Agenda.Next', 'Día siguiente'),
    hoy: t('Booking.Agenda.Today', 'Hoy'),
    hora: t('Booking.Agenda.Time', 'Hora'),
    servicio: t('Booking.Agenda.Service', 'Servicio'),
    cliente: t('Booking.Agenda.Customer', 'A nombre de'),
    estado: t('Booking.Agenda.Status', 'Estado'),
    reservas: t('Booking.Agenda.Bookings', 'Reservas del día'),
    ocupacion: t('Booking.Agenda.Occupancy', 'Ocupación'),
    canceladas: t('Booking.Agenda.CancelledCount', 'Canceladas'),
    vacio: t('Booking.Agenda.Empty', 'No hay reservas este día.'),
    nueva: t('Booking.Agenda.NewBooking', 'Entró una reserva.'),
    cancelada: t('Booking.Agenda.CancelledBooking', 'Se canceló una reserva.'),
    error: t('Booking.Agenda.Error', 'No se pudo leer la agenda. Intenta de nuevo.'),
    sinNombre: t('Booking.Agenda.NoName', 'Sin nombre'),
    alDia: t('Booking.Agenda.Live', 'Al día: las reservas nuevas aparecen solas.'),
    reconectando: t('Booking.Agenda.Reconnecting', 'Reconectando…'),
    estados: {
      Confirmed: t('Booking.Agenda.States.Confirmed', 'Confirmada'),
      Cancelled: t('Booking.Agenda.States.Cancelled', 'Cancelada'),
    } as Readonly<Record<string, string>>,
  } as const;
}
