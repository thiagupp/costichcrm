import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ficha = createRequire(import.meta.url)(path.join(raiz, 'api', 'ficha.js'));
const html = readFileSync(path.join(raiz, 'web', 'index.html'), 'utf8');
const og = (h, k) => (h.match(new RegExp('<meta property="' + k + '" content="([^"]*)"')) || [])[1];

const v = { slug: 'toyota-hilux-sr-2-4-4x2-2025', marca: 'TOYOTA', modelo: 'hilux', version: 'SR 2.4 4x2', anio: 2025, kilometraje: 15000,
  combustible: 'Diésel', transmision: 'Manual', precio: 67000000, moneda: 'ARS', estado: 'Disponible', fotos: ['https://x.supabase.co/f.jpg'] };

test('vista previa de una unidad: título, precio, foto y enlace', () => {
  const h = ficha.armar(html, ficha.datos(v, 'https://costichcrm.vercel.app'));
  assert.equal(og(h, 'og:title'), 'Toyota Hilux SR 2.4 4x2 2025 — $ 67.000.000');
  assert.equal(og(h, 'og:image'), 'https://x.supabase.co/f.jpg');
  assert.equal(og(h, 'og:url'), 'https://costichcrm.vercel.app/web/?unidad=toyota-hilux-sr-2-4-4x2-2025');
  assert.match(og(h, 'og:description'), /2025 · 15\.000 km · Diésel · Manual/);
  assert.equal((h.match(/property="og:image"/g) || []).length, 1);
  assert.ok(!/og:image:width/.test(h), 'quita las medidas de la imagen por defecto');
  assert.match(h, /<title>Toyota Hilux SR 2\.4 4x2 2025 — \$ 67\.000\.000 \| Costich Automotores<\/title>/);
  assert.match(h, /src="\/web\/web\.js"/, 'sigue cargando la web normal');
});

test('vista previa: escapa texto, usa imagen por defecto y respeta vendido/reservado', () => {
  const d = ficha.datos({ ...v, version: '"<b>x</b>', fotos: [], estado: 'Vendido' }, 'https://a.b');
  const h = ficha.armar(html, d);
  assert.ok(!h.includes('<b>x</b>'));
  assert.equal(og(h, 'og:image'), 'https://a.b/web/img/compartir.jpg');
  assert.match(og(h, 'og:title'), /— Vendido$/);
  assert.match(ficha.datos({ ...v, estado: 'Reservado' }, 'https://a.b').descripcion, /^Reservado\. /);
});
