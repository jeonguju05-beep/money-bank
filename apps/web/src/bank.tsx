import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, type Bank } from './lib/api'

interface BankState { bank: Bank | null; error: string | null; reload: () => Promise<void>; setBank: (b: Bank) => void }
const BankContext = createContext<BankState>({ bank: null, error: null, reload: async () => {}, setBank: () => {} })

export function BankProvider({ children }: { children: ReactNode }) {
  const [bank, setBank] = useState<Bank | null>(null)
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(async () => {
    try {
      setBank(await api<Bank>('/bank'))
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [])
  useEffect(() => { void reload() }, [reload])
  return <BankContext.Provider value={{ bank, error, reload, setBank }}>{children}</BankContext.Provider>
}

export const useBank = () => useContext(BankContext)
