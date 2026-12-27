import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../types'

const disco = new Map<string, unknown>()
vi.mock('../offline', () => ({
  guardarLocal: (k: string, v: unknown) => { disco.set(k, structuredClone(v)); return Promise.resolve() },
  leerLocal: (k: string) => Promise.resolve(disco.get(k) ?? null),
  borrarLocal: (k: string) => { disco.delete(k); return Promise.resolve() },
}))

let token = ''
let conSenal = true
let quien = 'ana'
const enviados: string[] = []
const vacio = { completo: true, usuarios: [], formas: [], presentaciones: [], productos: [{ id: 'p1', nombreComercial: 'Prueba' }], lotes: [], movimientos: [], ventas: [], devoluciones: [], faltantes: [], incidentes: [], notificaciones: [], configuracion: {} }

vi.mock('../client', () => ({
  hayToken: () => !!token,
  guardarToken: (t: string) => { token = t },
  borrarToken: () => { token = '' },
  almacenSesion: () => null,
  http: {
    get: () => Promise.resolve(vacio),
    post: (ruta: string) => {
      if (ruta === '/auth/login') return Promise.resolve({ accessToken: 't', usuario: { id: quien, nombre: quien, rol: 'regente' } })
      if (!conSenal) return Promise.reject(new ApiError(0, 'SIN_CONEXION', 'sin señal'))
      enviados.push(ruta)
      return Promise.resolve({})
    },
  },
}))

vi.stubGlobal('window', { setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {}, addEventListener: () => {} })
vi.stubGlobal('document', { addEventListener: () => {}, visibilityState: 'hidden' })

const store = await import('.')
const esperar = () => new Promise((r) => setTimeout(r, 0))
const enCola = () => (disco.get('cola') as { usuarioId?: string }[] | undefined) ?? []
const entrar = async (usuario: string) => { quien = usuario; await store.login(usuario, 'x'); await esperar() }

describe('cola sin conexión', () => {
  beforeEach(() => { enviados.length = 0 })

  it('no se pierde al cerrarse la sesión y solo la envía quien la hizo', async () => {
    await entrar('ana')
    conSenal = false
    await store.registrarEntrada({ productoId: 'p1', codigoLote: 'l1', fechaVencimiento: '2030-01-31', cajas: 2 })
    store.cerrarSesion()
    await esperar()
    expect(enCola()).toHaveLength(1)

    conSenal = true
    await entrar('beto')
    await store.enviarPendientes()
    expect(enviados).toEqual([])
    expect(enCola()).toHaveLength(1)

    store.cerrarSesion()
    await entrar('ana')
    await store.enviarPendientes()
    await esperar()
    expect(enviados).toEqual(['/entradas'])
    expect(enCola()).toHaveLength(0)
  })
})
