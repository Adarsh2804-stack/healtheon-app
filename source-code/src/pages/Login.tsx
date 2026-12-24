import { useState } from 'react'
import type { CSSProperties } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { login } from '../api/auth'
import { useAuthStore } from '../store/authStore'
import './Login.css'
import { BrandLogo } from '../components/layout/BrandLogo'
import { TEAMMATE_INFO, TeammateAvatar, type TeammateKey } from '../components/common/TeammateAvatar'

// The platform's AI teammates, shown as a plain list (portraits match the rest of the platform).
const TEAMMATES: { id: TeammateKey; role: string }[] = [
  { id: 'eva', role: 'Eligibility & scheduling' },
  { id: 'cody', role: 'Medical coding' },
  { id: 'ari', role: 'Prior authorization' },
  { id: 'clara', role: 'Claims' },
  { id: 'remy', role: 'Remittance' },
  { id: 'victor', role: 'Denials & appeals' },
]
// Stock photo (Unsplash licence: free to use). If it can't load, the blue panel shows on its own.
const PHOTO = 'https://images.unsplash.com/photo-1638202993928-7267aad84c31?auto=format&fit=crop&w=1600&q=80'

const labelStyle: CSSProperties = {
  display: 'block', fontSize: 12, color: '#3f4558', margin: '0 0 7px', fontWeight: 600, letterSpacing: '.2px',
}
const inputStyle: CSSProperties = {
  width: '100%', padding: '12px 14px', borderRadius: 12, background: '#f7f8fc',
  border: '1px solid rgba(31,42,100,.16)', color: '#171b2b', fontSize: 14,
  fontFamily: "'Manrope',sans-serif", marginBottom: 16, transition: 'border-color .2s,box-shadow .2s',
}

interface FormValues {
  email: string
  password: string
}

/* Single sign-on options. The developer connects each one to the identity provider in the backend. */
const SSO = [
  { id: 'microsoft', label: 'Microsoft', hint: 'Continue with Microsoft', icon: <svg width="14" height="14" viewBox="0 0 21 21" aria-hidden="true"><rect x="1" y="1" width="9" height="9" fill="#f25022" /><rect x="11" y="1" width="9" height="9" fill="#7fba00" /><rect x="1" y="11" width="9" height="9" fill="#00a4ef" /><rect x="11" y="11" width="9" height="9" fill="#ffb900" /></svg> },
  { id: 'google', label: 'Google', hint: 'Continue with Google', icon: <svg width="14" height="14" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M45.1 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8c-.5 2.8-2.1 5.1-4.4 6.7v5.5h7.1c4.2-3.8 6.6-9.5 6.6-16.2z" /><path fill="#34A853" d="M24 46c5.9 0 10.9-2 14.5-5.3l-7.1-5.5c-2 1.3-4.5 2.1-7.4 2.1-5.7 0-10.5-3.8-12.2-9H4.5v5.7C8.1 41.1 15.5 46 24 46z" /><path fill="#FBBC05" d="M11.8 28.3c-.4-1.3-.7-2.8-.7-4.3s.3-3 .7-4.3V14H4.5C3 17 2.2 20.4 2.2 24s.8 7 2.3 10l7.3-5.7z" /><path fill="#EA4335" d="M24 10.7c3.2 0 6.1 1.1 8.4 3.3l6.3-6.3C34.9 4.1 29.9 2 24 2 15.5 2 8.1 6.9 4.5 14l7.3 5.7c1.7-5.2 6.5-9 12.2-9z" /></svg> },
  { id: 'saml', label: 'SSO', hint: 'Sign in with SSO (SAML / Okta)', icon: <span className="material-symbols-outlined text-[15px] text-[#3346d3]" aria-hidden="true">key</span> },
]

export default function Login() {
  const [submitting, setSubmitting] = useState(false)
  const [pwVisible, setPwVisible] = useState(false)
  const [remember, setRemember] = useState(true)
  const navigate = useNavigate()
  const setAuth = useAuthStore((s) => s.setAuth)
  const { register, handleSubmit } = useForm<FormValues>()

  async function onSubmit(values: FormValues) {
    setSubmitting(true)
    try {
      const res = await login(values.email, values.password)
      setAuth(res.access_token, res.user)
      navigate('/dashboard')
    } catch (err) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
        (err as Error).message ??
        'Authentication failed'
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="rcm-login grid h-[100dvh] w-full overflow-hidden bg-white text-[#171b2b] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]" style={{ fontFamily: "'Manrope',system-ui,sans-serif" }}>
      {/* ===== LEFT: photo with the message and the teammates ===== */}
      <aside className="relative hidden min-h-0 overflow-hidden lg:block">
        <div className="relative h-full overflow-hidden bg-[#1f2a8a]">
          <img src={PHOTO} alt="Doctor in a white coat holding a stethoscope" className="absolute inset-0 h-full w-full object-cover object-[30%_center]" loading="eager" />
          <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(16,22,74,.10) 0%, rgba(16,22,74,.35) 45%, rgba(16,22,74,.90) 100%)' }} />
          <div className="relative flex h-full flex-col justify-end p-10 text-white">
            <h1 className="m-0 max-w-[560px] text-[32px] font-bold leading-[1.12] tracking-[-0.8px]" style={{ fontFamily: "'Geist',sans-serif" }}>
              Every RCM workflow.<br /><span className="text-[#c7cdf7]">One intelligent AI workforce.</span>
            </h1>
            <p className="mb-6 mt-3 max-w-[520px] text-[14px] leading-relaxed text-white/80">
              AI teammates work across the revenue cycle, from eligibility to denial recovery, with a person approving every step that matters.
            </p>
            <ul className="m-0 grid max-w-[600px] list-none grid-cols-2 gap-x-8 gap-y-3 border-t border-white/15 p-0 pt-5 xl:grid-cols-3">
              {TEAMMATES.map((m) => (
                <li key={m.id} className="flex min-w-0 items-center gap-2.5">
                  <TeammateAvatar id={m.id} size={30} className="ring-2 ring-white/25" />
                  <span className="min-w-0 leading-tight">
                    <span className="block text-[13.5px] font-semibold">{TEAMMATE_INFO[m.id].name}</span>
                    <span className="block truncate text-[11.5px] text-white/65">{m.role}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </aside>

      {/* ===== RIGHT: sign-in ===== */}
      <main className="flex min-h-0 flex-col overflow-y-auto px-6 py-6 sm:px-12">
        <div className="m-auto w-full max-w-[380px] py-4">
          <form className="rcm-form" onSubmit={handleSubmit(onSubmit)}>
            {/* HealtheonAI is the platform, so its logo leads the form */}
            <BrandLogo subtitle={null} className="mb-9" />

            <h2 style={{ fontFamily: "'Geist',sans-serif", fontWeight: 700, fontSize: 27, margin: '0 0 6px', letterSpacing: '-.3px', color: '#171b2b' }}>Welcome back</h2>
            <p style={{ margin: '0 0 24px', color: '#5c6377', fontSize: 13.5, lineHeight: 1.5 }}>Sign in to your organization&apos;s workspace.</p>

            <label style={labelStyle}>Email</label>
            <input className="fld" type="email" placeholder="you@organization.com" autoComplete="email" {...register('email', { required: true })} style={inputStyle} />

            <label style={labelStyle}>Password</label>
            <div style={{ position: 'relative', marginBottom: 16 }}>
              <input
                className="fld"
                type={pwVisible ? 'text' : 'password'}
                placeholder="••••••••••••"
                autoComplete="current-password"
                {...register('password', { required: true })}
                style={{ ...inputStyle, marginBottom: 0, padding: '12px 48px 12px 14px' }}
              />
              <button onClick={() => setPwVisible((v) => !v)} type="button" style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', color: '#6b7183', fontSize: 11, fontFamily: "'JetBrains Mono',monospace", cursor: 'pointer', padding: '6px 8px' }}>
                {pwVisible ? 'HIDE' : 'SHOW'}
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 22, whiteSpace: 'nowrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: '#3f4558', cursor: 'pointer', userSelect: 'none' }}>
                <span onClick={() => setRemember((v) => !v)} style={{ width: 17, height: 17, borderRadius: 5, border: '1px solid rgba(31,42,100,.25)', background: remember ? 'linear-gradient(135deg,#3346d3,#1f2a8a)' : '#f7f8fc', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', transition: 'background .2s' }}>
                  <span style={{ width: 7, height: 7, borderRadius: 2, background: '#fff', opacity: remember ? 1 : 0 }} />
                </span>
                Remember me
              </label>
              <a href="#" className="lnk" onClick={(e) => e.preventDefault()} style={{ fontSize: 12.5, color: '#2a37b0', textDecoration: 'none', fontWeight: 600 }}>Forgot password?</a>
            </div>

            <button className="btnPrimary" type="submit" disabled={submitting} style={{ width: '100%', padding: 13, borderRadius: 12, border: 'none', cursor: 'pointer', fontFamily: "'Geist',sans-serif", fontWeight: 600, fontSize: 14.5, color: '#fff', background: 'linear-gradient(135deg,#3346d3,#1f2a8a)', boxShadow: '0 14px 30px -14px rgba(31,42,138,.85)' }}>
              {submitting ? 'Please wait…' : 'Sign in'}
            </button>

            {/* other ways in: small, after the main button */}
            <div className="mb-3 mt-5 flex items-center gap-3 text-[11.5px] text-slate-500"><span className="h-px flex-1 bg-slate-200" />or continue with<span className="h-px flex-1 bg-slate-200" /></div>
            <div className="grid grid-cols-3 gap-2">
              {SSO.map((s) => (
                <button key={s.id} type="button" title={s.hint} aria-label={s.hint} onClick={() => toast.info(`${s.label} sign-in is connected by your administrator. For this demo, use your email and password.`)}
                  className="flex h-9 min-w-0 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 transition-colors hover:border-[#3346d3] hover:bg-[#f7f8fc]">
                  {s.icon}{s.label}
                </button>
              ))}
            </div>

            <p style={{ textAlign: 'center', margin: '20px 0 0', fontSize: 12.5, color: '#5c6377', lineHeight: 1.5 }}>
              New here? Accounts are by invitation only. Ask your administrator to invite you.
            </p>
          </form>
        </div>
        <p className="m-0 text-center text-[11.5px] text-slate-400">© HealtheonAI · Secure sign-in · Every action is audited</p>
      </main>
    </div>
  )
}
