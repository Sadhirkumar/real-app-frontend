import { MessageSquare, ShieldCheck, Zap, Globe, User, Lock, Eye, EyeOff, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { createApi } from '../lib/api'
import { useAuth } from '../state/auth'

export function LoginPage() {
  const nav = useNavigate()
  const { token, setSession } = useAuth()
  const api = useMemo(() => createApi(''), [])

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState('login')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [showPass, setShowPass] = useState(false)

  if (token) nav('/')

  async function onSubmit(e) {
    e.preventDefault()
    setError('')
    const u = username.trim()
    if (u.length < 2) return setError('Username must be at least 2 characters.')
    if (password.length < 6) return setError('Password must be at least 6 characters.')
    setLoading(true)
    try {
      const endpoint = mode === 'register' ? '/auth/register' : '/auth/login'
      const res = await api.post(endpoint, { username: u, password })
      setSession(res.data)
      nav('/')
    } catch (err) {
      setError(err?.response?.data?.error || 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  function switchMode(m) {
    setMode(m)
    setError('')
  }

  return (
    <div
      className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg-base)] transition-colors duration-300"
    >
      <div className="w-full max-w-sm">
        {/* Card */}
        <div
          className="rounded-3xl p-6 sm:p-8 glass shadow-2xl transition-all duration-300"
          style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border)',
          }}
        >
          {/* Logo mark */}
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center mb-6 shadow-lg transition-transform hover:scale-110"
            style={{
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border)',
            }}
          >
            <MessageSquare className="w-5 h-5" style={{ color: 'var(--text-primary)' }} />
          </div>

          <h1
            className="text-2xl font-black mb-1"
            style={{ color: 'var(--text-primary)' }}
          >
            {mode === 'login' ? 'Sign in' : 'Create account'}
          </h1>
          <p
            className="text-sm mb-8 font-medium"
            style={{ color: 'var(--text-secondary)' }}
          >
            {mode === 'login' ? 'Continue to Realtime Chat' : 'Join Realtime Chat'}
          </p>

          {/* Tab switcher */}
          <div
            className="flex rounded-2xl p-1 gap-1 mb-8"
            style={{ background: 'var(--input-bg)' }}
          >
            {['login', 'register'].map(m => (
              <button
                key={m}
                type="button"
                onClick={() => switchMode(m)}
                className="flex-1 rounded-xl py-2.5 text-xs font-black uppercase tracking-widest transition-all cursor-pointer"
                style={{
                  background: mode === m ? 'var(--bg-elevated)' : 'transparent',
                  color: mode === m ? 'var(--text-primary)' : 'var(--text-muted)',
                  boxShadow: mode === m ? '0 4px 12px rgba(0,0,0,0.1)' : 'none',
                  border: mode === m ? '1px solid var(--border)' : '1px solid transparent',
                }}
              >
                {m === 'login' ? 'Sign in' : 'Register'}
              </button>
            ))}
          </div>

          <form onSubmit={onSubmit} className="space-y-4">
            {/* Username */}
            <div>
              <label
                className="block text-[10px] font-black uppercase tracking-widest mb-2 pl-1"
                style={{ color: 'var(--text-muted)' }}
              >
                Username
              </label>
              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 opacity-50 pointer-events-none" />
                <input
                  value={username}
                  onChange={e => setUsername(e.target.value)}
                  placeholder="e.g. tanis"
                  autoFocus
                  autoComplete="username"
                  className="input-control w-full h-12 rounded-2xl pl-11 pr-4 text-sm font-bold"
                  style={{
                    background: 'var(--input-bg)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label
                className="block text-[10px] font-black uppercase tracking-widest mb-2 pl-1"
                style={{ color: 'var(--text-muted)' }}
              >
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 opacity-50 pointer-events-none" />
                <input
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  type={showPass ? 'text' : 'password'}
                  placeholder="••••••••"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  className="input-control w-full h-12 rounded-2xl pl-11 pr-11 text-sm font-bold"
                  style={{
                    background: 'var(--input-bg)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPass(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                >
                  {showPass ? <EyeOff className="w-4 h-4 opacity-70" /> : <Eye className="w-4 h-4 opacity-70" />}
                </button>
              </div>
              <p className="text-[10px] font-bold uppercase tracking-tighter mt-2 ml-1" style={{ color: 'var(--text-muted)' }}>
                Minimum 6 characters
              </p>
            </div>

            {/* Error */}
            {error && (
              <div
                className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm"
                style={{
                  background: 'rgba(239, 68, 68, 0.12)',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  color: '#ef4444',
                }}
              >
                <TriangleAlert className="w-4 h-4 flex-shrink-0" />
                {error}
              </div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 rounded-2xl text-sm font-black uppercase tracking-widest text-white transition-all cursor-pointer disabled:opacity-50 hover:scale-[1.02] active:scale-[0.98] shadow-xl"
              style={{
                background: 'var(--accent)',
                boxShadow: '0 8px 24px var(--accent-glow)',
              }}
            >
              {loading ? 'Working…' : mode === 'login' ? 'Step Inside' : 'Create Account'}
            </button>
          </form>

          {/* Switch mode link */}
          <p className="text-center text-xs mt-5" style={{ color: 'var(--text-secondary)' }}>
            {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
            <button
              type="button"
              onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
              className="cursor-pointer underline underline-offset-2 transition-colors"
              style={{ color: 'var(--text-primary)' }}
            >
              {mode === 'login' ? 'Register' : 'Sign in'}
            </button>
          </p>

          {/* Divider + badges */}
          <div
            className="mt-6 pt-5"
            style={{ borderTop: '1px solid var(--border)' }}
          >
            <div className="flex items-center justify-center gap-6">
              {[
                { label: 'Secure', icon: ShieldCheck },
                { label: 'Realtime', icon: Zap },
                { label: 'Anywhere', icon: Globe },
              ].map(({ label, icon: Icon }) => (
                <div
                  key={label}
                  className="flex items-center gap-1.5 text-xs"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <Icon className="w-3 h-3" />
                  {label}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
