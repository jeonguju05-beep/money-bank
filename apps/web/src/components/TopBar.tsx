import { LogOut } from 'lucide-react'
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
      <NavLink to="/" className="brand"><BrandMark />{bank?.owner_name ? `${bank.owner_name} 은행` : '머니 뱅크'}</NavLink>
      <nav className="nav">
        <NavLink to="/hall">창구</NavLink>
        <NavLink to="/history">가계부</NavLink>
        <NavLink to="/report">비교</NavLink>
        <button className="icon-btn" title="로그아웃" aria-label="로그아웃" onClick={() => void signOut()}><LogOut size={18} /></button>
      </nav>
    </header>
  )
}
