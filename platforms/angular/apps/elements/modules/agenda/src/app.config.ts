import { ApplicationConfig, provideZonelessChangeDetection } from '@angular/core';

/**
 * El arranque de isla de `<synergos-agenda>` — la agenda del día de las reservas para el personal
 * (011-booking-reserva, D-011-R3).
 *
 * Zoneless (sólo señales), como todos los elementos de Synergos. Las reservas se leen por la puerta del
 * CMS, a través del `<synergos-flujo>` que la vista coloca alrededor (ADR 0140); el cliente de los
 * nombres lo provee el propio componente.
 */
export const appConfig: ApplicationConfig = {
  providers: [provideZonelessChangeDetection()],
};
