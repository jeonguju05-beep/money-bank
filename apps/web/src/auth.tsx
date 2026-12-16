import type { Session } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase } from './lib/api'

interface AuthState { session: Session | null; loading: boolean; error: string | null }
const AuthContext = createContext<AuthState>({ session: null, loading: true, error: null })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, loading: true, error: null })
  useEffect(() => {
    let unsub = () => {}
    supabase()
      .then(async (sb) => {
        const { data } = await sb.auth.getSession()
        setState({ session: data.session, loading: false, error: null })
        const { data: sub } = sb.auth.onAuthStateChange((_e, session) => setState({ session, loading: false, error: null }))
        unsub = () => sub.subscription.unsubscribe()
      })
      .catch((e: Error) => setState({ session: null, loading: false, error: e.message }))
    return () => unsub()
  }, [])
  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)

export async function signOut() {
  await (await supabase()).auth.signOut()
}
