// La función que trae fotos para la imagen de redes no debe servir de proxy abierto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const foto = createRequire(import.meta.url)('../api/foto.js');

test('api/foto: solo hosts de fotos conocidos y por https', () => {
  assert.ok(foto.permitido('https://lh3.googleusercontent.com/d/abc=w1600'));
  assert.ok(foto.permitido('https://lvfcgfumjohlrqwcyuxp.supabase.co/storage/v1/object/public/costich-vehicle-photos/a.jpg'));
  for (const u of ['https://evil.com/a.jpg', 'http://lh3.googleusercontent.com/d/a', 'https://lh3.googleusercontent.com.evil.com/a', 'file:///etc/passwd', 'https://169.254.169.254/', 'https://otro.supabase.co/a.jpg', 'no es url'])
    assert.equal(foto.permitido(u), false, u);
});

test('api/foto: sin sesión responde 401 y no sale a buscar nada', async () => {
  let codigo, cuerpo; const res = { setHeader() {}, end(b) { cuerpo = b; }, set statusCode(c) { codigo = c; } };
  await foto({ method: 'GET', headers: {}, url: '/api/foto?url=https://lh3.googleusercontent.com/d/x' }, res);
  assert.equal(codigo, 401); assert.match(cuerpo, /Sesión/);
});
