import type { NextFunction, Request, Response } from 'express';

/** Vistas previas de Vercel del proyecto web (una dirección distinta por cada despliegue). */
const VISTA_PREVIA =
  /^https:\/\/farmacontrol-[a-z0-9]+-carlos961214s-projects\.vercel\.app$/;

export function origenPermitido(origen: string | undefined, lista?: string) {
  if (!origen) return true;
  const permitidos = (lista ?? 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''));
  return permitidos.includes(origen) || VISTA_PREVIA.test(origen);
}

export const opcionesCors = (lista?: string) => ({
  origin: (
    origen: string | undefined,
    devolver: (e: Error | null, permitir?: boolean) => void,
  ) => devolver(null, origenPermitido(origen, lista)),
  // El navegador recuerda el permiso: sin esto cada petición hace dos viajes
  maxAge: 24 * 60 * 60,
});

/** La API solo entrega JSON: nada de enmarcarla, adivinar tipos ni guardar respuestas. */
export function cabecerasSeguras(
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; frame-ancestors 'none'",
  );
  res.setHeader(
    'Strict-Transport-Security',
    'max-age=63072000; includeSubDomains',
  );
  res.setHeader('Cache-Control', 'no-store');
  next();
}
