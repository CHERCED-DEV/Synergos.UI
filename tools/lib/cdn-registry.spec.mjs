import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { conDependenciasDelFuente } from './cdn-registry.mjs';

/**
 * Las `dependencies` del registry de la CDN salen del registro fuente en cada publicación (D-016-E1).
 * El CMS emite el `<script>` de cada una leyendo el de la CDN; la razón y lo medido están en
 * `conDependenciasDelFuente`.
 */

const PUBLISH = readFileSync(path.resolve(import.meta.dirname, '../publish.mjs'), 'utf8');

describe('las dependencias de la CDN las manda el registro fuente', () => {
  it('las pone, las reemplaza y las borra cuando el fuente ya no las declara', () => {
    expect(conDependenciasDelFuente({ name: 'storefront' }, { dependencies: ['rating-stars'] })).toEqual({
      name: 'storefront',
      dependencies: ['rating-stars'],
    });
    expect(
      conDependenciasDelFuente(
        { name: 'eventos', dependencies: ['countdown-clock'] },
        { dependencies: ['countdown-clock', 'qr-code', 'seat-map'] },
      ).dependencies,
    ).toEqual(['countdown-clock', 'qr-code', 'seat-map']);
    expect(conDependenciasDelFuente({ name: 'gov', dependencies: ['qr-code'] }, {})).toEqual({ name: 'gov' });
    expect(conDependenciasDelFuente({ name: 'gov', dependencies: ['qr-code'] }, { dependencies: [] })).toEqual({ name: 'gov' });
  });

  it('copia la lista: tocar la de la CDN no toca la del fuente', () => {
    const fuente = { dependencies: ['qr-code'] };
    conDependenciasDelFuente({}, fuente).dependencies.push('otra');
    expect(fuente.dependencies).toEqual(['qr-code']);
  });

  it('publish.mjs la aplica a cada elemento que publica, antes de escribir el registry', () => {
    const upsert = PUBLISH.indexOf('for (const item of published)');
    const escribe = PUBLISH.indexOf("join(CDN_SYNERGOS, 'registry.json'),", upsert);
    expect(upsert).toBeGreaterThan(0);
    expect(escribe).toBeGreaterThan(upsert);
    expect(PUBLISH.slice(upsert, escribe)).toMatch(/conDependenciasDelFuente\(byElement\.get\(item\.name\), item\)/);
  });
});
