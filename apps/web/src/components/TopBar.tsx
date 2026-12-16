import { BarChart3, BookOpen, Gamepad2, LogOut } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { signOut } from '../auth'
import { useBank } from '../bank'

export function BrandMark() {
  return <span className="brand-mark" aria-hidden><i /></span>
}

export default function TopBar() {
  const { bank } = useBank()
  return (
    <header className="topbar">
      <NavLink to="/hall" className="brand"><BrandMark />{bank?.owner_name ? `${bank.owner_name} 은행` : 'MONEY BANK'}</NavLink>
      <nav className="nav">
        <NavLink to="/hall"><Gamepad2 size={16} /><span>홀</span></NavLink>
        <NavLink to="/history"><BookOpen size={16} /><span>가계부</span></NavLink>
        <NavLink to="/report"><BarChart3 size={16} /><span>비교</span></NavLink>
        <button className="icon-btn" title="로그아웃" aria-label="로그아웃" onClick={() => void signOut()}><LogOut size={18} /></button>
      </nav>
    </header>
  )
}
