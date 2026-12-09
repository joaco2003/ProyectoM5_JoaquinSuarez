import { createContext, useContext, useEffect, useReducer, type ReactNode } from 'react';
import {
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signInWithPopup, GoogleAuthProvider, signOut, type User,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import type { Role } from '../types';

// El estado completo de la sesión, en un solo objeto
interface AuthState { user: User | null; role: Role | null; loading: boolean; }

// Única acción: Firebase nos avisa que cambió la sesión (alguien entró o salió)
type AuthAction = { type: 'AUTH_CHANGED'; user: User | null; role: Role | null };

// El reducer recibe el estado actual y una acción, y devuelve el estado nuevo
function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'AUTH_CHANGED':
      return { user: action.user, role: action.role, loading: false }; // Todo se actualiza junto
  }
}

// Lo que ofrece el contexto al resto de la app
interface AuthValue extends AuthState {
  isAdmin: boolean;
  login: (e: string, p: string) => Promise<unknown>;
  register: (e: string, p: string) => Promise<unknown>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}
const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  // Arranca sin usuario y con loading en true, hasta que Firebase responda
  const [state, dispatch] = useReducer(authReducer, { user: null, role: null, loading: true });

  useEffect(() => {
    return onAuthStateChanged(auth, async (u) => {
      let role: Role | null = null;                           // Sin sesión, sin rol
      if (u) {
        try {
          const snap = await getDoc(doc(db, 'users', u.uid)); // Perfil del usuario en Firestore
          role = snap.exists() ? (snap.data().role as Role) : 'customer';
        } catch { role = 'customer'; }                        // Ante cualquier error, el rol más limitado
      }
      dispatch({ type: 'AUTH_CHANGED', user: u, role });      // Una sola acción actualiza usuario, rol y loading
    });
  }, []);

  const value: AuthValue = {
    ...state,                                                 // user, role y loading
    isAdmin: state.role === 'admin',
    login: (e, p) => signInWithEmailAndPassword(auth, e, p),
    register: async (email, password) => {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await setDoc(doc(db, 'users', cred.user.uid), { email, role: 'customer' });
    },
    loginWithGoogle: async () => {
      const cred = await signInWithPopup(auth, new GoogleAuthProvider());
      const ref = doc(db, 'users', cred.user.uid);
      const snap = await getDoc(ref);
      if (!snap.exists()) await setDoc(ref, { email: cred.user.email, role: 'customer' });
    },
    logout: () => signOut(auth),
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}