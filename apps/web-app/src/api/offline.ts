// Almacén local (IndexedDB) para trabajar sin internet: guarda la última copia de los datos y la cola
// de ventas y entradas que aún no llegaron al servidor. Si IndexedDB no existe, todo sigue funcionando en línea.
const NOMBRE = 'farmacontrol-offline'
const TABLA = 'kv'

function abrir(): Promise<IDBDatabase> {
  return new Promise((ok, mal) => {
    if (typeof indexedDB === 'undefined') return mal(new Error('sin_idb'))
    const r = indexedDB.open(NOMBRE, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(TABLA)
    r.onsuccess = () => ok(r.result)
    r.onerror = () => mal(r.error ?? new Error('idb'))
  })
}

async function operar<T>(modo: IDBTransactionMode, f: (t: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const bd = await abrir()
  try {
    return await new Promise<T>((ok, mal) => {
      const req = f(bd.transaction(TABLA, modo).objectStore(TABLA))
      req.onsuccess = () => ok(req.result)
      req.onerror = () => mal(req.error ?? new Error('idb'))
    })
  } finally {
    bd.close()
  }
}

export async function leerLocal<T>(clave: string): Promise<T | undefined> {
  try {
    return (await operar('readonly', (t) => t.get(clave))) as T | undefined
  } catch {
    return undefined
  }
}

export async function guardarLocal(clave: string, valor: unknown): Promise<void> {
  try {
    await operar('readwrite', (t) => t.put(valor, clave))
  } catch {
    // sin espacio o sin IndexedDB: se sigue en línea
  }
}

export async function borrarLocal(clave: string): Promise<void> {
  try {
    await operar('readwrite', (t) => t.delete(clave))
  } catch {
    // nada que borrar
  }
}
