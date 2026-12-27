import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { IcSalir, Marca } from '../components/iconos'
import { Avatar } from '../components/ui'
import { useAuth, useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { Arte } from '../components/Arte'
import { seccionesDe } from '../layout/secciones'

function Check() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  )
}

export default function Modo() {
  const usuario = useUsuario()
  const { salir } = useAuth()
  const nav = useNavigate()
  const db = api.useDb()
  const avisos = api.notificacionesDe(usuario.rol).filter((n) => !n.leidaPor.includes(usuario.id)).length
  const nombre = usuario.nombre.split(' ')[0]

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      if (e.key.toLowerCase() === 'v') nav('/vender')
      if (e.key.toLowerCase() === 'i') nav('/inicio')
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [nav])

  const veVender = seccionesDe(usuario.rol).some((x) => x.id === 'vender')

  return (
    <div className="modo">
      <header>
        <Marca />
        <b>FarmaControl</b>
        <span className="sede">{db.configuracion.nombreDrogueria}</span>
        <Avatar nombre={usuario.nombre} />
        <span className="nom">{usuario.nombre}</span>
        <button type="button" className="ib" aria-label="Cerrar sesión" onClick={() => { salir(); nav('/ingreso') }}>
          <IcSalir size={18} />
        </button>
      </header>

      <h1>Hola, {nombre}. ¿En qué vas a trabajar?</h1>

      <div className="modo-tarjetas">
        {veVender && (
          <button type="button" className="vender" onClick={() => nav('/vender')}>
            <Arte de="vender" />
            <strong>Vender</strong>
            <span>Mostrador a pantalla completa. Escaneas, la app asigna el lote y cobras.</span>
            <ul>
              <li><Check />Precio y total al escanear</li>
              <li><Check />Lote que vence primero, asignado solo</li>
              <li><Check />Bloquea productos apagados o sin INVIMA vigente</li>
            </ul>
          </button>
        )}
        <button type="button" className="inventario" onClick={() => nav('/inicio')}>
          <Arte de="inventario" />
          <strong>Inventario</strong>
          <span>Entradas, existencias por lote, kardex y avisos de vencimiento.</span>
          <ul>
            <li><Check />Registrar mercancía por lote</li>
            <li><Check />Existencias y kardex</li>
            <li><Check />{avisos} avisos pendientes en la campana</li>
          </ul>
        </button>
      </div>
    </div>
  )
}
