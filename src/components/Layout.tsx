import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { BUSINESS_NAME } from '../lib/brand'
import './workspace.css'

// Lo que se usa todos los días va siempre a la vista; lo demás está en "Más".
const main: [string, string][] = [
  ['/', 'Vender'], ['/pedidos', 'Pedidos'], ['/productos', 'Productos'], ['/caja', 'Caja'],
]
const more: [string, string][] = [
  ['/clientes', 'Clientes'], ['/deudas', 'Quién me debe'], ['/gastos', 'Gastos'], ['/historial', 'Ventas hechas'],
  ['/reportes', 'Reportes'], ['/auditoria', 'Registro de cambios'], ['/ajustes', 'Ajustes'],
]

export default function Layout() {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const inMore = more.some(([to]) => pathname.startsWith(to))
  return (
    <div className="workspace">
      <header className="workspace-rail print:hidden">
        <div className="workspace-brand">
          <img src="/icon.svg" width="34" height="34" alt="" />
          <span aria-label={BUSINESS_NAME}><small>Charcutería</small>Doña Sol</span>
          <button type="button" className="workspace-exit workspace-exit-mobile" onClick={() => supabase.auth.signOut()}>Salir</button>
        </div>
        <nav className="workspace-nav" aria-label="Principal">
          {main.map(([to, label]) => (
            <NavLink key={to} to={to} end={to === '/'} onClick={() => setOpen(false)}>{label}</NavLink>
          ))}
          <button type="button" aria-expanded={open} aria-controls={open ? 'workspace-more' : undefined} data-current={inMore}
            onClick={() => setOpen(!open)}>Más <span aria-hidden="true">{open ? '−' : '+'}</span></button>
        </nav>
        {open && <nav id="workspace-more" className="workspace-more" aria-label="Más opciones">
          {more.map(([to, label]) => <NavLink key={to} to={to} onClick={() => setOpen(false)}>{label}</NavLink>)}
          <a className="workspace-store-mobile" href="/tienda" target="_blank" rel="noreferrer">Ver tienda ↗</a>
        </nav>}
        <div className="workspace-foot">
          <a href="/tienda" target="_blank" rel="noreferrer">Ver tienda ↗</a>
          <button type="button" className="workspace-exit" onClick={() => supabase.auth.signOut()}>Salir</button>
        </div>
      </header>
      <main className="workspace-main"><Outlet /></main>
    </div>
  )
}
