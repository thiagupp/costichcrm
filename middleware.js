/* Vercel Routing Middleware: corre antes que los archivos estáticos.
   Solo los enlaces a una unidad (/web/?unidad=slug) pasan por api/ficha, que agrega la
   vista previa para WhatsApp y redes. Todo lo demás sigue igual. */
export const config = { matcher: ['/web', '/web/'] };

export default function middleware(request) {
  const url = new URL(request.url);
  if (!url.searchParams.get('unidad')) return;
  const destino = new URL('/api/ficha', url);
  destino.search = url.search;
  return new Response(null, { headers: { 'x-middleware-rewrite': destino.toString() } });
}
