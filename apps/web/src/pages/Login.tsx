import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/api'
import { Suspense } from 'react'
import { Backdrop3D } from '../App'

export default function Login() {
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    const sb = await supabase()
    if (mode === 'in') {
      const { error } = await sb.auth.signInWithPassword({ email, password })
      if (error) setMsg({ ok: false, text: error.message.includes('Invalid') ? '이메일 또는 비밀번호가 맞지 않아요.' : error.message.includes('confirm') ? '메일함에서 인증 링크를 먼저 눌러주세요.' : error.message })
    } else {
      const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/` } })
      if (error) setMsg({ ok: false, text: error.message.includes('Password') ? '비밀번호는 6자 이상이어야 해요.' : error.message })
      else if (!data.session) setMsg({ ok: true, text: '인증 메일을 보냈어요. 메일의 링크를 누르면 바로 시작돼요.' })
    }
    setBusy(false)
  }

  return (
    <div className="center-screen">
      <Suspense fallback={<div className="backdrop-fallback" />}><Backdrop3D /></Suspense>
      <form className="auth glass" onSubmit={submit}>
                <span className="eyebrow-label">MONEY BANK</span>
        <h1>{mode === 'in' ? <>다시 오셨네요.<br />금고 문을 열어드릴게요.</> : <>가상공간에<br />나만의 은행을 세우세요.</>}</h1>
        <p className="lead">숫자로 흘러가는 돈, 이제 은행을 털어야만 쓸 수 있어요.</p>
        <div className="field">
          <label htmlFor="email">이메일</label>
          <input id="email" className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="pw">비밀번호</label>
          <input id="pw" className="input" type="password" minLength={6} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <p className={`form-msg ${msg ? (msg.ok ? 'ok' : 'err') : ''}`} role="status">{msg?.text}</p>
        <button className="g-btn primary wide" disabled={busy}>{mode === 'in' ? '로그인' : '가입하기'}</button>
        <p style={{ textAlign: 'center', marginTop: 18 }}>
          <span className="muted">{mode === 'in' ? '처음이신가요? ' : '이미 계정이 있나요? '}</span>
          <button type="button" className="link-btn" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setMsg(null) }}>
            {mode === 'in' ? '가입하기' : '로그인'}
          </button>
        </p>
      </form>
    </div>
  )
}
