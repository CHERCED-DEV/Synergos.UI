import { registrarElementoAngular } from '@synergos/core';
import { definirCoordinador } from '@synergos/vitals-core';
import { appConfig } from './app.config';
import { AgendaElementComponent } from './agenda/agenda';

// El coordinador de la agenda (<synergos-flujo>, ADR 0140 F4) lo define el participante al cargar su bundle, y ANTES
// de registrarse: así ninguna lectura llega antes que su oyente. Es idempotente (la primera definición gana).
definirCoordinador();
registrarElementoAngular('synergos-agenda', AgendaElementComponent, appConfig);
