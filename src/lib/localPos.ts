import type { Product } from './types'

export type CartLine = { product: Product; qty: string }
export type LocalOrder = {
  id: string; name: string; note: string; ready: boolean; cart: CartLine[]; discount: string
}
export type PendingSale = {
  p_key: string
  p_items: { product_id: string; quantity: number }[]
  p_payments: { method: string; amount: number }[]
  p_customer_id: string | null
  p_discount: number
  total: number
  createdAt: string
}
export interface LocalPos {
  cart: CartLine[]
  discount: string
  orderId: string | null
  catalog: Product[] | null
  orders: LocalOrder[]
  sales: PendingSale[]
}

export const posKey = (userId: string) => `sol:pos:v1:${userId}`

export function readPos(key: string): LocalPos {
  const saved = localStorage.getItem(key)
  if (saved) return JSON.parse(saved) as LocalPos
  return { cart: [], discount: '', orderId: null, catalog: null, orders: [], sales: [] }
}

export function savePos(key: string, state: LocalPos) {
  localStorage.setItem(key, JSON.stringify(state))
}

export function catalogForSale(catalog: Product[], sales: PendingSale[]) {
  const reserved = new Map<string, number>()
  for (const sale of sales) {
    for (const { product_id, quantity } of sale.p_items) {
      reserved.set(product_id, (reserved.get(product_id) ?? 0) + quantity)
    }
  }
  return catalog.map((product) => ({
    ...product,
    stock: Math.max(0, product.stock - (reserved.get(product.id) ?? 0)),
  }))
}
