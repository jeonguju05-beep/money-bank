import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth'
import { BankProvider, useBank } from './bank'
import TopBar from './components/TopBar'
import Entrance from './pages/Entrance'
import History from './pages/History'
import Login from './pages/Login'
import Report from './pages/Report'

// 3D 화면은 무거우니 필요할 때 불러온다
const Hall = lazy(() => import('./pages/Hall'))
export const Backdrop3D = lazy(() => import('./three/Backdrop3D'))

export function Loading({ text = '불러오는 중' }: { text?: string }) {
  return <div className="loading"><div className="spinner" /><span>{text}</span></div>
}

function Signed() {
  const { bank, error } = useBank()
  if (error) return <div className="center-screen"><p className="muted">{error}</p></div>
  if (!bank) return <Loading />
  return (
    <Suspense fallback={<Loading text="가상공간 접속 중" />}>
      <Routes>
        <Route path="/" element={<Entrance />} />
        <Route path="/hall" element={bank.owner_name ? <Hall /> : <Navigate to="/" replace />} />
        <Route path="/history" element={<><TopBar /><History /></>} />
        <Route path="/report" element={<><TopBar /><Report /></>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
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
