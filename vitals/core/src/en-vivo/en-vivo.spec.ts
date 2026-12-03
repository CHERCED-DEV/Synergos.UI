import { afterEach, describe, expect, it, vi } from 'vitest';
import { subscribeToChannel } from './index';

type Escucha = (event: MessageEvent<string> | Event) => void;

class FakeEventSource {
  static readonly creadas: FakeEventSource[] = [];
  readonly escuchas = new Map<string, Escucha[]>();
  cerrada = false;

  constructor(readonly url: string) {
    FakeEventSource.creadas.push(this);
  }

  addEventListener(nombre: string, escucha: Escucha): void {
    this.escuchas.set(nombre, [...(this.escuchas.get(nombre) ?? []), escucha]);
  }

  close(): void {
    this.cerrada = true;
  }

  emitir(nombre: string, data?: string): void {
    for (const escucha of this.escuchas.get(nombre) ?? []) {
      escucha(data === undefined ? new Event(nombre) : new MessageEvent(nombre, { data }));
    }
  }
}

function instalar(): FakeEventSource[] {
  FakeEventSource.creadas.length = 0;
  vi.stubGlobal('EventSource', FakeEventSource);
  return FakeEventSource.creadas;
}

afterEach(() => vi.unstubAllGlobals());

describe('subscribeToChannel (el cliente SSE compartido)', () => {
  it('abre el canal pedido, escapado en la URL', () => {
    const fuentes = instalar();
    subscribeToChannel('/api/realtime/stream', 'reservas:agenda', ['confirmada'], { onEvent: () => undefined });
    expect(fuentes.map((f) => f.url)).toEqual(['/api/realtime/stream?channel=reservas%3Aagenda']);
  });

  it('entrega sólo los eventos nombrados, ya parseados', () => {
    const fuentes = instalar();
    const vistos: Array<[string, Record<string, unknown>]> = [];
    subscribeToChannel('/s', 'c', ['confirmada', 'cancelada'], { onEvent: (n, p) => vistos.push([n, p]) });

    fuentes[0].emitir('confirmada', '{"id":"r1"}');
    fuentes[0].emitir('cancelada', '{"id":"r2"}');
    fuentes[0].emitir('checkin', '{"id":"x"}');

    expect(vistos).toEqual([
      ['confirmada', { id: 'r1' }],
      ['cancelada', { id: 'r2' }],
    ]);
  });

  it('un payload corrupto o que no es un objeto llega vacío y no tumba el stream', () => {
    const fuentes = instalar();
    const vistos: Array<Record<string, unknown>> = [];
    subscribeToChannel('/s', 'c', ['confirmada'], { onEvent: (_, p) => vistos.push(p) });

    fuentes[0].emitir('confirmada', '{roto');
    fuentes[0].emitir('confirmada', '[1,2]');
    fuentes[0].emitir('confirmada', '{"id":"r3"}');

    expect(vistos).toEqual([{}, {}, { id: 'r3' }]);
  });

  it('avisa el ready y el error, y nada después de cerrar', () => {
    const fuentes = instalar();
    const onOpen = vi.fn();
    const onError = vi.fn();
    const onEvent = vi.fn();
    const sub = subscribeToChannel('/s', 'c', ['confirmada'], { onEvent, onOpen, onError });

    fuentes[0].emitir('ready');
    fuentes[0].emitir('error');
    sub.close();
    sub.close();
    fuentes[0].emitir('ready');
    fuentes[0].emitir('error');
    fuentes[0].emitir('confirmada', '{}');

    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onEvent).not.toHaveBeenCalled();
    expect(fuentes[0].cerrada).toBe(true);
  });

  it('sin EventSource devuelve una suscripción inerte', () => {
    vi.stubGlobal('EventSource', undefined);
    const sub = subscribeToChannel('/s', 'c', ['confirmada'], { onEvent: () => undefined });
    expect(() => sub.close()).not.toThrow();
  });
});
