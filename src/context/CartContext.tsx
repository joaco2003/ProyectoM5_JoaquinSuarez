import { createContext, useContext, useEffect, useReducer, useRef, type Dispatch, type ReactNode } from 'react'
import { cartReducer, getTotal, mergeCarts, type CartAction } from './cartReducer'
import { useAuth } from './AuthContext'                  // Necesitamos saber quién está logueado
import { getCart, saveCart } from '../services/cartService'
import type { CartItem } from '../types'

interface CartValue { items: CartItem[]; total: number; dispatch: Dispatch<CartAction> }
const CartContext = createContext<CartValue | null>(null)

const GUEST_KEY = 'cart'   // En localStorage queda SOLO el carrito del visitante sin sesión

function readGuestCart(): CartItem[] {
  try { return JSON.parse(localStorage.getItem(GUEST_KEY) ?? '[]') as CartItem[] } catch { return [] }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const uid = user?.uid                                  // undefined si no hay sesión
  const [items, dispatch] = useReducer(cartReducer, [], readGuestCart)

  // readyUid: de qué usuario ya cargamos el carrito de la nube. Mientras no coincida, NO guardamos,
  // así evitamos pisar el carrito guardado con uno vacío
  const readyUid = useRef<string | null>(null)
  const prevUid = useRef<string | undefined>(undefined)  // Para detectar el momento en que se cierra sesión

  // 1) Al iniciar sesión: traer el carrito de la nube y fusionarlo con el de visitante
  useEffect(() => {
    if (!uid) { readyUid.current = null; return }
    let alive = true                                     // Si el efecto se cancela, ignoramos la respuesta
    getCart(uid)
      .then((cloud) => {
        if (!alive) return
        const guest = readGuestCart()
        localStorage.removeItem(GUEST_KEY)               // El de visitante ya se absorbió: lo borramos
        dispatch({ type: 'SET', items: mergeCarts(cloud, guest) })
        readyUid.current = uid                           // Recién ahora se permite guardar
      })
      .catch((e) => console.error('No se pudo cargar el carrito', e)) // Si falla, no se guarda nada
    return () => { alive = false }
  }, [uid])

  // 2) Al cerrar sesión: vaciar el carrito en pantalla (el de la nube queda guardado)
  useEffect(() => {
    if (prevUid.current && !uid) dispatch({ type: 'CLEAR' })
    prevUid.current = uid
  }, [uid])

  // 3) Guardar cada cambio
  useEffect(() => {
    if (!uid) { localStorage.setItem(GUEST_KEY, JSON.stringify(items)); return } // Visitante: localStorage
    if (readyUid.current !== uid) return                 // Todavía cargando: no guardar
    // Usuario logueado: Firestore, esperando 500 ms por si hay más cambios seguidos
    const t = setTimeout(() => { saveCart(uid, items).catch((e) => console.error('No se pudo guardar el carrito', e)) }, 500)
    return () => clearTimeout(t)
  }, [items, uid])

  return <CartContext.Provider value={{ items, total: getTotal(items), dispatch }}>{children}</CartContext.Provider>
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart debe usarse dentro de CartProvider')
  return ctx
}