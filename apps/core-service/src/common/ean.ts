/** Dos códigos son el mismo aunque difieran en ceros a la izquierda (UPC/EAN). */
export const mismoEan = (a: string, b: string) =>
  a.trim().replace(/^0+/, '') === b.trim().replace(/^0+/, '');

/** Un producto puede traer varios códigos de barras: el principal y los adicionales. */
export const codigosDe = (p: { ean: string; eans_extra?: string[] | null }) =>
  [p.ean, ...(p.eans_extra ?? [])].filter(Boolean);

export const tieneEan = (
  p: { ean: string; eans_extra?: string[] | null },
  codigo: string,
) => codigosDe(p).some((e) => mismoEan(e, codigo));
