import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './auth'
import { BankProvider, useBank } from './bank'
import TopBar from './components/TopBar'
import World from './game/World'
import Entrance from './pages/Entrance'
import Hall from './pages/Hall'
import History from './pages/History'
import Login from './pages/Login'
import Report from './pages/Report'

export function Loading() {
  return <div className="loading"><div className="spinner" /><span>가상공간 접속 중…</span></div>
}

function Signed() {
  const { bank, error } = useBank()
  const { pathname } = useLocation()
  const dim = pathname === '/history' || pathname === '/report'
  return (
    <>
      <World tier={bank?.interior ?? 'mid'} dim={dim} />
      {error ? <div className="center-screen"><p className="muted">{error}</p></div> : !bank ? <Loading /> : (
        <Routes>
          <Route path="/" element={<Entrance />} />
          <Route path="/hall" element={bank.owner_name ? <Hall /> : <Navigate to="/" replace />} />
          <Route path="/history" element={<><TopBar /><History /></>} />
          <Route path="/report" element={<><TopBar /><Report /></>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      )}
    </>
  )
}

export default function App() {
  const { session, loading, error } = useAuth()
  if (loading) return <><World /><Loading /></>
  if (error) return <><World tier="low" /><div className="center-screen"><p className="muted">{error}</p></div></>
  if (!session) return <><World /><Login /></>
  return (
    <BankProvider key={session.user.id}>
      <Signed />
    </BankProvider>
  )
}
