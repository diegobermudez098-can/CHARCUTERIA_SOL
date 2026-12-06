import { useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { supabase } from './lib/supabase'
import Layout from './components/Layout'
import { Alert } from './components/ui'
import { BUSINESS_NAME } from './lib/brand'
import './login.css'
import Sales from './pages/Sales'
import SalesHistory from './pages/SalesHistory'
import Cash from './pages/Cash'
import Products from './pages/Products'
import Customers from './pages/Customers'
import Debts from './pages/Debts'
import Expenses from './pages/Expenses'
import Orders from './pages/Orders'
import Reports from './pages/Reports'
import Audit from './pages/Audit'
import Settings from './pages/Settings'
import Store from './pages/Store'
import OrderStatus from './pages/OrderStatus'

function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) setError('El correo o la contraseña no coinciden. Revisa que el correo esté bien escrito y sin espacios.')
    setLoading(false)
  }

  return (
    <main className="login">
      <div className="login-shell">
        <header className="login-hero">
          <div className="login-brand">
            <img src="/icon.svg" alt="" width="42" height="42" />
            <p aria-label={BUSINESS_NAME}><span>Charcutería</span>Doña Sol</p>
          </div>
        </header>
        <section className="login-panel" aria-labelledby="login-heading">
          <form onSubmit={onSubmit} className="login-form">
            <div className="login-intro">
              <h1 id="login-heading">Entra a tu caja</h1>
              <p>Gestiona tus pedidos, ventas e inventario.</p>
            </div>
            <div className="login-field">
              <label htmlFor="login-email">Correo electrónico</label>
              <input id="login-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
                autoComplete="username" autoCapitalize="none" spellCheck={false} />
            </div>
            <div className="login-field">
              <label htmlFor="login-password">Contraseña</label>
              <div className="login-password">
                <input id="login-password" type={show ? 'text' : 'password'} required value={password}
                  onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
                <button type="button" onClick={() => setShow(!show)} aria-controls="login-password"
                  aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                  {show ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>
            </div>
            {error && <Alert>{error}</Alert>}
            <button type="submit" disabled={loading} className="login-submit">
              {loading ? 'Entrando…' : 'Entrar a la caja'} <span aria-hidden="true">→</span>
            </button>
            <Link className="login-store" to="/tienda">Ir a la tienda <span aria-hidden="true">↗</span></Link>
          </form>
        </section>
      </div>
    </main>
  )
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true) })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  if (!ready) return <p className="p-6 text-xl">Cargando…</p>

  return (
    <Routes>
      {/* Públicas: no requieren cuenta */}
      <Route path="/tienda" element={<Store />} />
      <Route path="/pedido/:token" element={<OrderStatus />} />
      <Route path="/ingresar" element={session ? <Navigate to="/" replace /> : <Login />} />
      {/* Internas: requieren sesión */}
      <Route element={session ? <Layout /> : <Navigate to="/ingresar" replace />}>
        <Route path="/" element={session && <Sales key={session.user.id} userId={session.user.id} />} />
        <Route path="/pedidos" element={<Orders />} />
        <Route path="/historial" element={<SalesHistory />} />
        <Route path="/caja" element={session && <Cash userId={session.user.id} />} />
        <Route path="/productos" element={<Products />} />
        <Route path="/clientes" element={<Customers />} />
        <Route path="/deudas" element={<Debts />} />
        <Route path="/gastos" element={<Expenses />} />
        <Route path="/reportes" element={<Reports />} />
        <Route path="/auditoria" element={<Audit />} />
        <Route path="/ajustes" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
