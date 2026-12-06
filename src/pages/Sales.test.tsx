import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import { posKey, readPos } from '../lib/localPos'
import Sales from './Sales'

const { rpc, from } = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }))
vi.mock('../lib/supabase', () => ({ supabase: { rpc, from } }))
vi.mock('../components/Receipt', () => ({ default: () => null }))

const userId = 'cashier'
const product = {
  id: 'ham', name: 'Jamón', sale_mode: 'weight', price: 24000, stock: 1000, active: true,
}

function setOnline(online: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online)
  act(() => { window.dispatchEvent(new Event(online ? 'online' : 'offline')) })
}

function openPos() {
  return render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Sales userId={userId} /></MemoryRouter>)
}

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
  rpc.mockReset()
})

test('recupera un pedido y un cobro offline y reintenta con la misma clave', async () => {
  setOnline(true)
  from.mockImplementation((table: string) => {
    const query = {
      select: () => query,
      eq: () => query,
      order: async () => ({ data: table === 'products' ? [product] : [], error: null }),
    }
    return query
  })
  rpc.mockResolvedValueOnce({ data: null, error: { message: 'Conexión interrumpida' } })
  rpc.mockResolvedValueOnce({ data: 'sale-id', error: null })

  let view = openPos()
  fireEvent.click(await screen.findByRole('button', { name: 'Agregar Jamón' }))
  fireEvent.change(screen.getByLabelText('Gramos de Jamón'), { target: { value: '500' } })
  setOnline(false)
  fireEvent.change(screen.getByLabelText('Nombre para el pedido'), { target: { value: 'Ana' } })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar pedido' }))
  view.unmount()

  view = openPos()
  expect(screen.getByText('Ana')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Marcar listo' }))
  fireEvent.click(screen.getByRole('button', { name: 'Abrir pedido' }))
  expect((screen.getByLabelText('Gramos de Jamón') as HTMLInputElement).value).toBe('500')
  fireEvent.click(screen.getByRole('button', { name: /Cobrar/i }))
  expect(rpc).not.toHaveBeenCalled()
  expect(readPos(posKey(userId)).orders).toHaveLength(0)
  const [pending] = readPos(posKey(userId)).sales
  expect(pending.total).toBe(12000)
  expect(pending.p_items).toEqual([{ product_id: 'ham', quantity: 500 }])
  view.unmount()

  openPos()
  expect(screen.getByText(/1 cobros pendientes/)).toBeTruthy()
  expect(screen.getByText(/Hay 500 g/)).toBeTruthy()
  setOnline(true)
  await screen.findByText(/Conexión interrumpida/)
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar sincronización' }))
  await waitFor(() => expect(readPos(posKey(userId)).sales).toHaveLength(0))
  expect(rpc).toHaveBeenCalledTimes(2)
  expect(rpc.mock.calls[0]).toEqual(rpc.mock.calls[1])
  expect(rpc.mock.calls[0][1].p_key).toBe(pending.p_key)
})
