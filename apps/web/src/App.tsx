import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth'
import { BankProvider, useBank } from './bank'
import TopBar from './components/TopBar'
import Entrance from './pages/Entrance'
import Hall from './pages/Hall'
import History from './pages/History'
import Login from './pages/Login'
import Report from './pages/Report'

export function Loading() {
  return <div className="loading"><div className="spinner" /></div>
}

function Signed() {
  const { bank, error } = useBank()
  if (error) return <div className="center-screen"><p className="muted">{error}</p></div>
  if (!bank) return <Loading />
  const named = bank.owner_name !== ''
  return (
    <Routes>
      <Route path="/" element={<Entrance />} />
      <Route path="/hall" element={named ? <><TopBar /><Hall /></> : <Navigate to="/" replace />} />
      <Route path="/history" element={<><TopBar /><History /></>} />
      <Route path="/report" element={<><TopBar /><Report /></>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  const { session, loading, error } = useAuth()
  if (loading) return <Loading />
  if (error) return <div className="center-screen"><p className="muted">{error}</p></div>
  if (!session) return <Login />
  return (
    <BankProvider key={session.user.id}>
      <Signed />
    </BankProvider>
  )
}
