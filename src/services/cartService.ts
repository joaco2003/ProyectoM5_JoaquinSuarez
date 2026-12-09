import { doc, getDoc, setDoc } from 'firebase/firestore'
import { db } from '../firebase'
import type { CartItem } from '../types'

// Lee el carrito guardado de un usuario (lista vacía si todavía no tiene)
export async function getCart(uid: string): Promise<CartItem[]> {
  const snap = await getDoc(doc(db, 'carts', uid))      // El ID del documento es el uid del usuario
  return snap.exists() ? (snap.data().items as CartItem[]) : []
}

// Guarda el carrito completo, pisando el anterior
export async function saveCart(uid: string, items: CartItem[]): Promise<void> {
  await setDoc(doc(db, 'carts', uid), { items, updatedAt: Date.now() })
}