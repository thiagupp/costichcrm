import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const req = createRequire(import.meta.url);
const L = req('../js/costich-logic.js'), sitemap = req('../api/sitemap.js'), ficha = req('../api/ficha.js');

test('versión en formato título, con siglas y sin espacios dobles', () => {
  const casos = { 'DIAMOND 4X4': 'Diamond 4X4', 'SR 4x2  2.4': 'SR 4x2 2.4', 'SRX 4X4': 'SRX 4X4', 'VTI FEEL PK MY25': 'VTI Feel PK MY25', 'XL SAFETY 2.2': 'XL Safety 2.2',
    TRENDLINE: 'Trendline', '1.3 GSE STYLE': '1.3 GSE Style', 'TREND 2.0': 'Trend 2.0', 'PREMIER 7AS 1.8': 'Premier 7AS 1.8', 'Highline': 'Highline', 'LT 1.0T': 'LT 1.0T' };
  for (const [a, b] of Object.entries(casos)) assert.equal(L.versionVehiculo(a), b);
  assert.equal(L.versionVehiculo(null), '');
});
test('marca, tipo y descripción', () => {
  assert.equal(L.nombreVehiculo('CITROEN'), 'Citroën'); assert.equal(L.nombreVehiculo('Citroën'), 'Citroën'); assert.equal(L.nombreVehiculo('c3'), 'C3'); assert.equal(L.nombreVehiculo('bmw'), 'BMW');
  assert.equal(L.tipoVehiculo('suv'), 'SUV'); assert.equal(L.tipoVehiculo('Sedán'), 'Sedán');
  assert.equal(L.textoWeb('Citroen C3  VTI '), 'Citroën C3 VTI');
  assert.equal(L.detectarVehiculo('Citroën C3').modelo, L.detectarVehiculo('CITROEN C3').modelo);
});
const v = { marca: 'CITROEN', modelo: 'C3', version: 'VTI FEEL', anio: 2025, kilometraje: 0, combustible: 'Nafta', transmision: 'Manual', precio_publico: 1, fotos: Array(6).fill('x') };
test('publicar exige 6 fotos y los datos básicos (0 km es válido)', () => {
  assert.deepEqual(L.faltanParaPublicar(v), []);
  assert.match(L.faltanParaPublicar({ ...v, fotos: Array(5).fill('x') })[0], /tiene 5 de 6/);
  assert.equal(L.faltanParaPublicar({ fotos: [] }).length, 8);
  assert.equal(L.cantidadFotos({ fotos: [], foto_url: 'x' }), 1);
});
test('descripción sugerida', () => {
  assert.equal(L.descripcionSugerida(v, 'aire, cámara.'), 'Citroën C3 VTI Feel, año 2025, 0 km. Motor nafta, transmisión manual. Equipamiento: aire, cámara.');
  assert.ok(!/Equipamiento/.test(L.descripcionSugerida(v)));
});
test('vista previa al compartir usa los mismos nombres que la web', () => {
  assert.match(ficha.datos({ ...v, slug: 'a', precio: 1, moneda: 'ARS' }, 'https://a.b').titulo, /^Citroën C3 VTI Feel 2025/);
});
test('sitemap: 4 páginas y las unidades no vendidas', () => {
  const x = sitemap.armar([{ slug: 'a-1', estado: 'Disponible', actualizado: '2026-12-20T10:00:00Z' }, { slug: 'b', estado: 'Reservado' }, { slug: 'c', estado: 'Vendido' }]);
  assert.equal(x.match(/<url>/g).length, 6); assert.match(x, /unidad=a-1<\/loc><lastmod>2026-12-20/); assert.ok(!x.includes('unidad=c'));
});
test('datos estructurados de la agencia', () => {
  const html = readFileSync(new URL('../web/index.html', import.meta.url), 'utf8');
  const d = JSON.parse(html.match(/id="ld-agencia">([\s\S]*?)<\/script>/)[1]);
  assert.equal(d['@type'], 'AutoDealer'); assert.equal(d.sameAs.length, 3); assert.equal(d.openingHoursSpecification.dayOfWeek.length, 6);
});
