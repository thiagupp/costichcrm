// Postgres (PGlite) compartido entre pestañas del mismo origen. Solo modo demo.
import { PGlite } from 'https://cdn.jsdelivr.net/npm/@electric-sql/pglite@0.3.16/dist/index.js';
import { worker } from 'https://cdn.jsdelivr.net/npm/@electric-sql/pglite@0.3.16/dist/worker/index.js';

worker({
  async init() {
    // relaxedDurability: escribe en IndexedDB en segundo plano (mucho más rápido; son datos de prueba).
    return new PGlite('idb://costich-demo-v1', { relaxedDurability: true });
  },
});
