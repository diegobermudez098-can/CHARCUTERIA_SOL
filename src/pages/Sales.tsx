import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { formatCOP, formatQuantity, lineTotal, parseCOP } from '../lib/money'
import { errMsg, toInt } from '../lib/db'
import { paymentsPayload, validatePayments } from '../lib/sales'
import type { Customer, Product } from '../lib/types'
import { catalogForSale, posKey, readPos, savePos, type LocalPos, type PendingSale } from '../lib/localPos'
import { Alert, Btn, Choice, Empty, Field, inputCls } from '../components/ui'
import ProductPhoto from '../components/ProductPhoto'
import Receipt from '../components/Receipt'

type PayMode = 'cash' | 'transfer' | 'credit' | 'mixed'
const payModes: { value: PayMode; label: string; icon: string }[] = [
  { value: 'cash', label: 'Efectivo', icon: '💵' }, { value: 'transfer', label: 'Transferencia', icon: '📱' },
  { value: 'credit', label: 'Fiado', icon: '📒' }, { value: 'mixed', label: 'Varias formas', icon: '🔀' },
]

const money = (s: string): number => (s.trim() === '' ? 0 : parseCOP(s))
const gramChips: [number, string][] = [[250, '¼ kilo'], [500, '½ kilo'], [1000, '1 kilo'], [2000, '2 kilos']]

export default function Sales({ userId }: { userId: string }) {
  const storageKey = posKey(userId)
  const [pos, setPos] = useState<LocalPos | null>(() => {
    try { return readPos(storageKey) } catch { return null }
  })
  const posRef = useRef(pos)
  const { cart, discount, orders, sales, orderId } = pos ?? { cart: [], discount: '', orders: [], sales: [], orderId: null }
  const [online, setOnline] = useState(navigator.onLine)
  const [syncing, setSyncing] = useState(false)
  const syncLock = useRef(false)
  const [syncError, setSyncError] = useState('')
  const [notice, setNotice] = useState('')
  const [orderName, setOrderName] = useState('')
  const [orderNote, setOrderNote] = useState('')
  const [customers, setCustomers] = useState<Customer[]>([])
  const [search, setSearch] = useState('')
  const [mobileView, setMobileView] = useState<'catalog' | 'ticket'>('catalog')
  const mobileSwitch = useRef<HTMLDivElement>(null)
  const registerTitle = useRef<HTMLDivElement>(null)
  const [payMode, setPayMode] = useState<PayMode>('cash')
  const [mixed, setMixed] = useState({ cash: '', transfer: '', credit: '' })
  const [customerId, setCustomerId] = useState('')
  const [newCustomer, setNewCustomer] = useState('')
  const [error, setError] = useState('')
  const [receiptId, setReceiptId] = useState<string | null>(null)

  const updatePos = useCallback((update: (current: LocalPos) => LocalPos) => {
    if (!posRef.current) return false
    try {
      const next = update(readPos(storageKey))
      savePos(storageKey, next)
      posRef.current = next
      setPos(next)
      return true
    } catch {
      setError('No se pudo guardar en este equipo. Revisa el almacenamiento del navegador antes de cobrar.')
      return false
    }
  }, [storageKey])

  const load = useCallback(async () => {
    if (!navigator.onLine) return
    const [p, c] = await Promise.all([
      supabase.from('products').select('*').eq('active', true).order('name'),
      supabase.from('customers').select('*').order('name'),
    ])
    if (p.error) setError(errMsg(p.error))
    else if (!syncLock.current) updatePos((current) => ({ ...current, catalog: p.data as Product[] }))
    if (!c.error) setCustomers((c.data as Customer[]).filter((x) => x.active !== false))
  }, [updatePos])

  const sync = useCallback(async (showReceipt = false) => {
    if (syncLock.current || !navigator.onLine || !posRef.current?.sales.length) return
    syncLock.current = true
    setSyncing(true)
    setSyncError('')
    try {
      for (const { total, createdAt, ...payload } of posRef.current.sales) {
        const { data, error } = await supabase.rpc('create_sale', payload)
        if (error || !data) {
          setSyncError(`Cobro del ${new Date(createdAt).toLocaleString('es-CO')} por ${formatCOP(total)} pendiente. ${errMsg(error)}`)
          break
        }
        const saved = updatePos((current) => ({
          ...current,
          catalog: current.catalog && catalogForSale(current.catalog, [{ ...payload, total, createdAt }]),
          sales: current.sales.filter((sale) => sale.p_key !== payload.p_key),
        }))
        if (!saved) break
        if (showReceipt) setReceiptId(data as string)
      }
    } catch {
      setSyncError('No se pudo sincronizar. Los cobros siguen guardados en este equipo.')
    } finally {
      syncLock.current = false
      setSyncing(false)
      void load()
    }
  }, [load, updatePos])

  useEffect(() => {
    const onOnline = () => { setOnline(true); void load(); void sync() }
    const onOffline = () => setOnline(false)
    onOnline()
    setOnline(navigator.onLine)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [load, sync])

  const products = pos?.catalog ? catalogForSale(pos.catalog, sales) : null
  const byId = new Map(products?.map((product) => [product.id, product]))

  const lines = cart.map((line) => {
    const product = byId.get(line.product.id) ?? { ...line.product, stock: 0 }
    const l = { ...line, product }
    const q = toInt(l.qty)
    const ok = Number.isInteger(q) && q > 0 && q <= l.product.stock
    const problem = ok ? '' : Number.isInteger(q) && q > l.product.stock
      ? `Solo hay ${formatQuantity(l.product.sale_mode, l.product.stock)}`
      : 'Escribe una cantidad mayor que cero'
    return { ...l, q, ok, problem, total: ok ? lineTotal(l.product.sale_mode, l.product.price, q) : 0 }
  })
  const subtotal = lines.reduce((s, l) => s + l.total, 0)
  const disc = money(discount)
  const discOk = Number.isInteger(disc) && disc >= 0 && disc <= subtotal
  const total = discOk ? subtotal - disc : 0
  const nums = payMode === 'mixed'
    ? { cash: money(mixed.cash), transfer: money(mixed.transfer), credit: money(mixed.credit) }
    : { cash: payMode === 'cash' ? total : 0, transfer: payMode === 'transfer' ? total : 0, credit: payMode === 'credit' ? total : 0 }
  const payError = lines.length === 0 ? null : validatePayments(total, nums, customerId !== '')
  const canConfirm = !!pos && !syncing && (online || payMode === 'cash') && lines.length > 0 && lines.every((l) => l.ok) && discOk && !payError
  const mixedLeft = total - (nums.cash + nums.transfer + nums.credit)
  const showCustomerNow = payMode === 'credit' || payMode === 'mixed'

  function showMobileView(view: typeof mobileView) {
    setMobileView(view)
    if (mobileSwitch.current?.getClientRects().length) registerTitle.current?.scrollIntoView?.()
  }

  function add(p: Product) {
    updatePos((current) => current.cart.some((l) => l.product.id === p.id) ? current : {
      ...current, cart: [...current.cart, { product: p, qty: p.sale_mode === 'weight' ? '250' : '1' }],
    })
  }
  const setQty = (id: string, qty: string) => updatePos((current) => ({
    ...current, cart: current.cart.map((x) => x.product.id === id ? { ...x, qty } : x),
  }))
  const setDiscount = (value: string) => updatePos((current) => ({ ...current, discount: value }))

  async function addCustomer() {
    if (!online || !newCustomer.trim()) return
    const { data, error } = await supabase.from('customers').insert({ name: newCustomer.trim() }).select().single()
    if (error) return setError(errMsg(error))
    setCustomers((c) => [...c, data as Customer])
    setCustomerId((data as Customer).id)
    setNewCustomer('')
  }

  function confirm() {
    if (!canConfirm) return
    setError('')
    const sale: PendingSale = {
      p_items: lines.map((l) => ({ product_id: l.product.id, quantity: l.q })),
      p_payments: paymentsPayload(nums),
      p_customer_id: customerId || null,
      p_discount: disc,
      p_key: crypto.randomUUID(),
      total,
      createdAt: new Date().toISOString(),
    }
    if (!updatePos((current) => ({
      ...current, cart: [], discount: '', orderId: null,
      orders: current.orders.filter((order) => order.id !== current.orderId),
      sales: [...current.sales, sale],
    }))) return
    setPayMode('cash'); setMixed({ cash: '', transfer: '', credit: '' }); setCustomerId('')
    setOrderName(''); setOrderNote('')
    showMobileView('catalog')
    setNotice(`Cobro de ${formatCOP(total)} guardado en este equipo.`)
    void sync(sales.length === 0)
  }

  function saveOrder() {
    if (!cart.length || !orderName.trim()) return
    const order = {
      id: orderId ?? crypto.randomUUID(), name: orderName.trim(), note: orderNote.trim(),
      ready: orders.find((item) => item.id === orderId)?.ready ?? false, cart, discount,
    }
    if (!updatePos((current) => ({
      ...current, cart: [], discount: '', orderId: null,
      orders: [...current.orders.filter((item) => item.id !== order.id), order],
    }))) return
    setOrderName(''); setOrderNote('')
    showMobileView('catalog')
    setNotice('Pedido guardado en este equipo.')
  }

  const results = (products ?? []).filter((p) => p.stock > 0 && p.name.toLowerCase().includes(search.toLowerCase())).slice(0, 60)

  const customerBlock = (
    <div className="space-y-3">
      <Field label={payMode === 'cash' || payMode === 'transfer' ? 'Cliente (opcional)' : 'Cliente (obligatorio para fiar)'}>
        <select className={inputCls} value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
          <option value="">— Elegir cliente —</option>
          {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </Field>
      <div className="grid grid-cols-[1fr_auto] gap-2 items-end">
        <Field label="¿No está en la lista? Escribe su nombre">
          <input className={inputCls} value={newCustomer} onChange={(e) => setNewCustomer(e.target.value)} />
        </Field>
        <Btn variant="ghost" disabled={!online} onClick={addCustomer}>Crear</Btn>
      </div>
    </div>
  )

  return (
    <>
      <div ref={registerTitle} className="register-title"><h1>Nueva venta</h1><p>Agrega productos para cobrar o guardar un pedido.</p></div>
      {error && <div className="mb-4"><Alert>{error}</Alert></div>}
      {!pos && <Alert>No se pudo leer la caja local de este navegador.</Alert>}
      {!online && <p role="status" className="mb-3 font-semibold">Sin internet · Cobros solo en efectivo y pedidos locales</p>}
      {notice && <p role="status" className="mb-3">{notice}</p>}
      {sales.length > 0 && (
        <div className="mb-4 rounded-xl border bg-white p-3">
          <p role="status">{sales.length} cobros pendientes de sincronizar · {formatCOP(sales.reduce((sum, sale) => sum + sale.total, 0))}</p>
          {syncError && <Alert>{syncError}</Alert>}
          <Btn variant="ghost" disabled={!online || syncing} onClick={() => void sync()}>{syncing ? 'Sincronizando…' : 'Reintentar sincronización'}</Btn>
        </div>
      )}
      {orders.length > 0 && (
        <section aria-label="Pedidos de este equipo" className="mb-4 rounded-xl border bg-white p-3">
          <h2 className="text-lg font-bold">Pedidos de este equipo</h2>
          <ul className="space-y-2">
            {orders.map((order) => (
              <li key={order.id} className="flex flex-wrap items-center gap-2">
                <span className="flex-1"><b>{order.name}</b> · {order.ready ? 'Listo' : 'Pendiente'}{order.note && ` · ${order.note}`}</span>
                {!order.ready && <Btn variant="ghost" onClick={() => updatePos((current) => ({
                  ...current, orders: current.orders.map((item) => item.id === order.id ? { ...item, ready: true } : item),
                }))}>Marcar listo</Btn>}
                <Btn variant="ghost" disabled={cart.length > 0} onClick={() => {
                  if (updatePos((current) => ({ ...current, cart: order.cart, discount: order.discount, orderId: order.id }))) {
                    setOrderName(order.name); setOrderNote(order.note)
                    showMobileView('ticket')
                    if (!mobileSwitch.current?.getClientRects().length) document.getElementById('venta-actual')?.scrollIntoView?.()
                  }
                }}>Abrir pedido</Btn>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div ref={mobileSwitch} className="register-switch" role="group" aria-label="Vista de venta en celular">
        <button type="button" aria-pressed={mobileView === 'catalog'} aria-controls="catalogo-venta"
          onClick={() => showMobileView('catalog')}>Productos</button>
        <button type="button" aria-pressed={mobileView === 'ticket'} aria-controls="venta-actual"
          onClick={() => showMobileView('ticket')}>
          Venta{lines.length > 0 && <strong>{formatCOP(total)}</strong>}
        </button>
      </div>
      <div className="register-grid" data-mobile-view={mobileView}>
        <section id="catalogo-venta" aria-label="Productos" className="register-catalog">
          <div className="register-section-title">
            <h2>Catálogo</h2>
            {products && <span>{products.filter((product) => product.stock > 0).length} disponibles</span>}
          </div>
          <input role="searchbox" aria-label="Buscar producto" placeholder="Buscar por nombre…" value={search}
            onChange={(e) => setSearch(e.target.value)} className="register-search" />
          {products === null ? <Empty>{online ? 'Cargando productos…' : 'Conéctate una vez para descargar el catálogo de caja.'}</Empty> : !products.some((p) => p.stock > 0) ? (
            <div className="bg-white rounded-2xl border-2 border-gray-200 text-center p-8 space-y-4">
              <p className="text-2xl font-bold">Todavía no hay productos para vender</p>
              <p className="text-lg text-gray-700">Un producto aparece aquí cuando tiene existencias. Ve a Productos, agrégalo y escribe cuánto tienes.</p>
              <Link to="/productos" className="inline-block rounded-xl bg-sol-700 hover:bg-sol-900 text-white font-bold text-lg px-6 py-3">Ir a Productos</Link>
            </div>
          ) : results.length === 0 ? <Empty>No encontré “{search}”</Empty> : (
            <ul className="register-products">
              {results.map((p) => {
                const inCart = cart.some((l) => l.product.id === p.id)
                return (
                  <li key={p.id}>
                    <button type="button" onClick={() => add(p)} aria-label={`Agregar ${p.name}`}
                      className="register-product" data-selected={inCart}>
                      {p.image_url && !p.image_url.startsWith('emoji:')
                        ? <ProductPhoto key={p.image_url} name={p.name} url={p.image_url} className="register-thumb" />
                        : <span aria-hidden="true" className="register-thumb register-monogram">{p.name.trim().slice(0, 2).toUpperCase()}</span>}
                      <span className="register-product-copy">
                        <strong>{p.name}</strong>
                        <span>{formatCOP(p.price)}{p.sale_mode === 'weight' ? ' / kg' : ''}</span>
                        <small>Hay {formatQuantity(p.sale_mode, p.stock)}</small>
                      </span>
                      <span aria-hidden="true" className="register-add">{inCart ? '✓' : '+'}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section id="venta-actual" aria-label="Venta actual" className="register-ticket">
          <div className="register-section-title"><h2>Venta actual</h2><span>{lines.length} en la venta</span></div>
          {lines.length === 0 ? (
            <>
              <div className="register-empty">
                <strong>La venta está vacía</strong>
                <p>Selecciona un producto del catálogo para comenzar.</p>
              </div>
              <div className="register-empty-total"><span>Total a cobrar</span><b>{formatCOP(0)}</b></div>
            </>
          ) : (
            <ul className="divide-y-2 divide-gray-100">
              {lines.map((l) => {
                const weight = l.product.sale_mode === 'weight'
                const q = Number.isInteger(l.q) ? l.q : 0
                return (
                  <li key={l.product.id} className="py-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-lg font-bold leading-tight">{l.product.name}</span>
                      <button type="button" aria-label={`Quitar ${l.product.name}`} onClick={() => updatePos((current) => ({
                        ...current, cart: current.cart.filter((x) => x.product.id !== l.product.id),
                      }))}
                        className="rounded-xl border-2 border-red-300 text-red-700 px-3 py-1 text-base font-semibold hover:bg-red-50">Quitar</button>
                    </div>
                    {weight ? (
                      <div className="flex flex-wrap gap-2">
                        {gramChips.map(([g, label]) => (
                          <button key={g} type="button" aria-pressed={q === g} onClick={() => setQty(l.product.id, String(g))}
                            className={`rounded-xl border-2 px-3 py-2 text-base font-bold ${q === g ? 'border-sol-700 bg-sol-100 text-sol-900' : 'border-gray-300 bg-white hover:bg-gray-50'}`}>{label}</button>
                        ))}
                      </div>
                    ) : (
                      <div className="flex items-center gap-3">
                        <button type="button" aria-label="Menos" onClick={() => setQty(l.product.id, String(Math.max(1, q - 1)))}
                          className="h-12 w-12 rounded-xl border-2 border-gray-300 text-3xl font-bold leading-none hover:bg-gray-50">−</button>
                        <span className="text-2xl font-extrabold w-10 text-center">{q}</span>
                        <button type="button" aria-label="Más" onClick={() => setQty(l.product.id, String(q + 1))}
                          className="h-12 w-12 rounded-xl border-2 border-gray-300 text-3xl font-bold leading-none hover:bg-gray-50">+</button>
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      {weight && (
                        <>
                          <input aria-label={`Gramos de ${l.product.name}`} inputMode="numeric" value={l.qty} onChange={(e) => setQty(l.product.id, e.target.value)}
                            className={`w-28 border-2 rounded-xl px-3 py-2 text-lg ${l.ok ? 'border-gray-300' : 'border-red-600'}`} />
                          <span className="text-base text-gray-700">gramos</span>
                        </>
                      )}
                      <b className="ml-auto text-xl">{formatCOP(l.total)}</b>
                    </div>
                    {!l.ok && <p role="alert" className="text-base font-semibold text-red-700">{l.problem}</p>}
                  </li>
                )
              })}
            </ul>
          )}

          {lines.length > 0 && (
            <div className="border-t-2 pt-4 space-y-4">
              <p className="register-total">
                <span className="text-xl font-bold">Total a cobrar</span>
                <span className="register-amount">{formatCOP(total)}</span>
              </p>

              <div className="register-pay-desktop">
                <p className="text-base font-semibold">¿Cómo paga?</p>
                <Choice<PayMode> value={payMode} onChange={setPayMode} options={payModes} />
              </div>
              <div className="register-pay-mobile">
                <label htmlFor="venta-medio-pago">Medio de pago</label>
                <select id="venta-medio-pago" value={payMode} onChange={(event) => {
                  const method = payModes.find(({ value }) => value === event.target.value)
                  if (method) setPayMode(method.value)
                }}>
                  {payModes.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>

              {payMode === 'mixed' && (
                <div className="space-y-3">
                  <Field label="Pagó en efectivo"><input inputMode="numeric" className={inputCls} value={mixed.cash} onChange={(e) => setMixed({ ...mixed, cash: e.target.value })} /></Field>
                  <Field label="Pagó por transferencia"><input inputMode="numeric" className={inputCls} value={mixed.transfer} onChange={(e) => setMixed({ ...mixed, transfer: e.target.value })} /></Field>
                  <Field label="Queda fiado"><input inputMode="numeric" className={inputCls} value={mixed.credit} onChange={(e) => setMixed({ ...mixed, credit: e.target.value })} /></Field>
                  <p className="text-lg font-bold">{mixedLeft === 0 ? '✓ Está completo' : mixedLeft > 0 ? `Falta por anotar: ${formatCOP(mixedLeft)}` : `Se pasó por: ${formatCOP(-mixedLeft)}`}</p>
                </div>
              )}

              {showCustomerNow && customerBlock}

              <details className="rounded-xl border-2 border-gray-200 p-3">
                <summary className="cursor-pointer text-base font-semibold">Descuento{showCustomerNow ? '' : ' y cliente'} (opcional)</summary>
                <div className="space-y-3 mt-3">
                  <Field label="Descuento en pesos">
                    <input inputMode="numeric" className={inputCls} value={discount} onChange={(e) => setDiscount(e.target.value)} />
                  </Field>
                  {!discOk && <Alert>El descuento no puede ser mayor que el valor de la venta.</Alert>}
                  {!showCustomerNow && customerBlock}
                </div>
              </details>

              {payError && <Alert>{payError}</Alert>}
              {!online && payMode !== 'cash' && <Alert>Selecciona efectivo para cobrar sin internet.</Alert>}
              <Btn variant="good" onClick={confirm} disabled={!canConfirm} className="register-charge w-full py-4 text-2xl">
                {syncing ? 'Sincronizando…' : `Cobrar ${formatCOP(total)}`}
              </Btn>
              <details open={orderId ? true : undefined} className="rounded-xl border-2 border-gray-200 p-3">
                <summary className="cursor-pointer font-semibold">Guardar como pedido</summary>
                <Field label="Nombre para el pedido"><input className={inputCls} value={orderName} onChange={(e) => setOrderName(e.target.value)} /></Field>
                <Field label="Nota del pedido"><input className={inputCls} value={orderNote} onChange={(e) => setOrderNote(e.target.value)} /></Field>
                <Btn variant="ghost" disabled={!orderName.trim()} onClick={saveOrder}>Guardar pedido</Btn>
              </details>
            </div>
          )}
        </section>
      </div>
      {receiptId && <Receipt saleId={receiptId} onClose={() => setReceiptId(null)} />}
    </>
  )
}
