import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AvisosDeLaTienda } from '../comun/avisos';
import { ConfiguracionDeLaTienda } from '../comun/configuracion';
import { TEXTOS_DE_LA_TIENDA, type TextosDeLaTienda } from '../comun/textos';
import { asentar } from '../../../../../../tools/asentar';
import { CatalogoDeLaTienda } from './catalogo';

/**
 * «Ofertas del día» (D-VERT-1): el riel de la portada salía de la página cargada del catálogo, y la portada trae 12 de 24
 * productos: mostraba 2 de las 4 ofertas. Ahora las pide con la faceta de oferta que el catálogo devuelve. El doble es
 * la respuesta del SERVIDOR (la lectura genérica, `GET /api/lecturas/tienda/catalogo`).
 */
const LECTURAS = '/api/lecturas/tienda';

function producto(id: string, monto: number, antes: number | null) {
  return {
    id,
    titulo: id,
    imagen: null,
    precio: { monto, moneda: 'COP', texto: `$ ${monto}` },
    precioAntes: antes === null ? null : { monto: antes, moneda: 'COP', texto: `$ ${antes}` },
    calificacion: null,
    disponibles: 5,
    atributos: { marca: 'Bruma', categoria: 'Ropa' },
  };
}

const FACETA_DE_OFERTA = {
  campo: 'oferta',
  titulo: 'Ofertas',
  tipo: 'MultiSelect',
  valores: [{ valor: 'En oferta', etiqueta: 'En oferta', cantidad: 4 }],
};

/** La primera página: 12 productos, y sólo 2 de las 4 ofertas caen en ella. */
const PAGINA_UNO = {
  elementos: [
    producto('OFERTA-1', 245000, 299000),
    producto('OFERTA-2', 320000, 380000),
    ...Array.from({ length: 10 }, (_, i) => producto(`NORMAL-${i}`, 50000, null)),
  ],
  facetas: [FACETA_DE_OFERTA],
  total: 24,
  pagina: 1,
  porPagina: 12,
};

/** Lo que contesta el servidor con `filtro.oferta=En oferta`: las 4. */
const LAS_OFERTAS = {
  elementos: [
    producto('OFERTA-1', 245000, 299000),
    producto('OFERTA-2', 320000, 380000),
    producto('OFERTA-3', 115000, 139000),
    producto('OFERTA-4', 45000, 55000),
  ],
  facetas: [FACETA_DE_OFERTA],
  total: 4,
  pagina: 1,
  porPagina: 12,
};

function servidor(pagina: unknown, ofertas: unknown): string[] {
  const pedidas: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      pedidas.push(String(url));
      const cuerpo = new URL(String(url), 'http://sitio').searchParams.has('filtro.oferta') ? ofertas : pagina;
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(cuerpo) } as Response);
    }),
  );
  return pedidas;
}

function catalogo(): CatalogoDeLaTienda {
  TestBed.configureTestingModule({
    providers: [
      CatalogoDeLaTienda,
      ConfiguracionDeLaTienda,
      AvisosDeLaTienda,
      { provide: TEXTOS_DE_LA_TIENDA, useValue: {} as TextosDeLaTienda },
    ],
  });
  TestBed.inject(ConfiguracionDeLaTienda).conectar({
    apiBase: signal('/api/shop'),
    lecturasBase: signal(LECTURAS),
    zonaHoraria: signal(''),
    purchasePath: signal(undefined),
    shippingCountry: signal('CO'),
    filtrosFijos: signal([]),
  });
  return TestBed.inject(CatalogoDeLaTienda);
}

/** La pedida de las ofertas sale después de la búsqueda, sin que nadie la espere: se deja que llegue. */
async function esperarLasOfertas(): Promise<void> {
  await asentar(5);
}

describe('Ofertas del día', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('muestra las 4 ofertas del catálogo aunque la página cargada traiga 2', async () => {
    const pedidas = servidor(PAGINA_UNO, LAS_OFERTAS);
    const tienda = catalogo();

    await tienda.runSearch();
    await esperarLasOfertas();

    expect(tienda.products().filter((p) => p.listAmount)).toHaveLength(2);
    expect(tienda.deals().map((p) => p.id)).toEqual(['OFERTA-1', 'OFERTA-2', 'OFERTA-3', 'OFERTA-4']);
    const pedidaDeOfertas = pedidas.map((u) => new URL(u, 'http://sitio')).find((u) => u.searchParams.has('filtro.oferta'));
    expect(pedidaDeOfertas?.pathname).toBe(`${LECTURAS}/catalogo`);
    expect(pedidaDeOfertas?.searchParams.get('filtro.oferta')).toBe('En oferta');
  });

  it('las pide una sola vez: otra búsqueda no las vuelve a pedir', async () => {
    const pedidas = servidor(PAGINA_UNO, LAS_OFERTAS);
    const tienda = catalogo();

    await tienda.runSearch();
    await esperarLasOfertas();
    await tienda.runSearch();
    await esperarLasOfertas();

    expect(pedidas.filter((u) => new URL(u, 'http://sitio').searchParams.has('filtro.oferta'))).toHaveLength(1);
  });

  it('sin faceta de oferta, el riel sigue con las ofertas de la página', async () => {
    const pedidas = servidor({ ...PAGINA_UNO, facetas: [] }, LAS_OFERTAS);
    const tienda = catalogo();

    await tienda.runSearch();
    await esperarLasOfertas();

    expect(tienda.deals().map((p) => p.id)).toEqual(['OFERTA-1', 'OFERTA-2']);
    expect(pedidas).toHaveLength(1);
  });
});
