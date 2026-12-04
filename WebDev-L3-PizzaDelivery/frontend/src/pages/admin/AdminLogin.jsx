import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import ThemeToggle from '../../components/ThemeToggle'
import api from '../../utils/api'
import toast from 'react-hot-toast'

export default function AdminLogin() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { login } = useAuth()
  const { isDark } = useTheme()
  const navigate = useNavigate()

  const handleFillDemo = () => {
    setEmail('admin@pizzahub.com')
    setPassword('admin123')
    setError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const { data } = await api.post('/admin/login', { email, password })
      localStorage.setItem('token', data.token)
      localStorage.setItem('user', JSON.stringify(data.user))
      api.defaults.headers.common['Authorization'] = `Bearer ${data.token}`
      
      // Update AuthContext state
      await login(email, password)
      
      toast.success('Welcome back, Admin! 🍕')
      navigate('/admin')
    } catch (err) {
      setError(err.response?.data?.message || 'Admin authentication failed.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: isDark
        ? 'radial-gradient(ellipse at top, #2D0A00 0%, #0F0300 70%, #050100 100%)'
        : 'radial-gradient(ellipse at top, #FFE8D9 0%, #FFF8F3 70%, #FFF2EA 100%)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '3.5rem 1rem 2rem',
      position: 'relative',
      overflow: 'hidden',
      transition: 'background 0.25s ease',
    }}>
      <div style={{ position: 'absolute', top: 16, right: 16, zIndex: 10 }}>
        <ThemeToggle style={isDark ? {} : { background: '#1A0500', color: '#fff' }} />
      </div>
      {/* Background ambient glow blobs */}
      <div style={{
        position: 'absolute',
        top: '-15%',
        left: '20%',
        width: 450,
        height: 450,
        background: 'radial-gradient(circle, rgba(255,77,0,0.18) 0%, transparent 70%)',
        borderRadius: '50%',
        filter: 'blur(50px)',
        pointerEvents: 'none',
      }} />
      <div style={{
        position: 'absolute',
        bottom: '-10%',
        right: '15%',
        width: 400,
        height: 400,
        background: 'radial-gradient(circle, rgba(255,140,66,0.12) 0%, transparent 70%)',
        borderRadius: '50%',
        filter: 'blur(50px)',
        pointerEvents: 'none',
      }} />

      <div style={{
        width: '100%',
        maxWidth: 440,
        background: isDark ? 'rgba(26, 7, 2, 0.88)' : 'var(--bg-surface)',
        backdropFilter: 'blur(20px)',
        border: `1px solid ${isDark ? 'rgba(255, 140, 66, 0.25)' : 'var(--border-color)'}`,
        borderRadius: 24,
        padding: 'clamp(1.6rem, 4vw, 2.5rem) clamp(1.25rem, 4vw, 2rem)',
        boxShadow: isDark
          ? '0 20px 60px rgba(0,0,0,0.7), 0 0 40px rgba(255,77,0,0.1)'
          : 'var(--shadow-lg)',
        position: 'relative',
        zIndex: 1,
        animation: 'slideUp 0.6s ease',
      }}>
        {/* Header Logo */}
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div style={{
            width: 58,
            height: 58,
            background: 'linear-gradient(135deg, #FF4D00, #FF8C42)',
            borderRadius: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 28,
            margin: '0 auto 16px',
            boxShadow: '0 6px 25px rgba(255,77,0,0.5)',
          }}>
            🛡️
          </div>
          <span style={{
            background: 'rgba(255,140,66,0.15)',
            border: '1px solid rgba(255,140,66,0.35)',
            color: '#FF4D00',
            fontSize: 11,
            fontWeight: 800,
            letterSpacing: 2,
            padding: '4px 14px',
            borderRadius: 20,
            display: 'inline-block',
            marginBottom: 10,
          }}>
            RESTRICTED ACCESS
          </span>
          <h1 style={{
            fontSize: '1.8rem',
            fontWeight: 900,
            color: isDark ? '#fff' : 'var(--text-primary)',
            margin: '4px 0',
            letterSpacing: '-0.5px',
          }}>
            Admin Portal ⚙️
          </h1>
          <p style={{ color: isDark ? 'rgba(255,255,255,0.55)' : 'var(--text-muted)', fontSize: '0.85rem' }}>
            PizzaHub Management & Operations Console
          </p>
        </div>

        {/* Demo credentials pill */}
        <div style={{
          background: isDark ? 'rgba(255,255,255,0.04)' : 'var(--bg-surface-2)',
          border: '1px dashed rgba(255,140,66,0.5)',
          borderRadius: 12,
          padding: '12px 14px',
          marginBottom: 20,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
        }}>
          <div>
            <p style={{ color: isDark ? '#FFD700' : '#D97706', fontSize: '0.75rem', fontWeight: 700, margin: 0 }}>
              💡 DEMO CREDENTIALS
            </p>
            <p style={{ color: isDark ? 'rgba(255,255,255,0.7)' : 'var(--text-secondary)', fontSize: '0.78rem', margin: '2px 0 0' }}>
              admin@pizzahub.com • admin123
            </p>
          </div>
          <button
            type="button"
            onClick={handleFillDemo}
            style={{
              background: 'rgba(255,77,0,0.15)',
              border: '1px solid rgba(255,77,0,0.4)',
              color: '#FF4D00',
              padding: '6px 12px',
              borderRadius: 8,
              fontSize: '0.75rem',
              fontWeight: 800,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              transition: 'all 0.2s',
            }}
            onMouseEnter={e => { e.target.style.background = '#FF4D00'; e.target.style.color = '#fff' }}
            onMouseLeave={e => { e.target.style.background = 'rgba(255,77,0,0.15)'; e.target.style.color = '#FF4D00' }}
          >
            Auto Fill
          </button>
        </div>

        {error && (
          <div style={{
            background: 'var(--bg-danger-soft)',
            border: '1px solid var(--border-danger)',
            color: 'var(--text-danger)',
            padding: '10px 14px',
            borderRadius: 10,
            fontSize: '0.85rem',
            marginBottom: 18,
          }}>
            ⚠️ {error}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: isDark ? 'rgba(255,255,255,0.75)' : 'var(--text-secondary)', marginBottom: 6 }}>
              Administrator Email
            </label>
            <input
              type="email"
              placeholder="admin@pizzahub.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              style={{
                width: '100%',
                padding: '12px 14px',
                borderRadius: 10,
                border: `1.5px solid ${isDark ? 'rgba(255,255,255,0.15)' : 'var(--border-color)'}`,
                background: isDark ? 'rgba(255,255,255,0.06)' : 'var(--bg-input)',
                color: isDark ? '#fff' : 'var(--text-primary)',
                fontSize: '0.92rem',
                outline: 'none',
                boxSizing: 'border-box',
                transition: 'all 0.2s',
              }}
              onFocus={e => { e.target.style.borderColor = '#FF4D00' }}
              onBlur={e => { e.target.style.borderColor = isDark ? 'rgba(255,255,255,0.15)' : 'var(--border-color)' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: isDark ? 'rgba(255,255,255,0.75)' : 'var(--text-secondary)', marginBottom: 6 }}>
              Admin Secret Password
            </label>
            <input
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              style={{
                width: '100%',
                padding: '12px 14px',
                borderRadius: 10,
                border: `1.5px solid ${isDark ? 'rgba(255,255,255,0.15)' : 'var(--border-color)'}`,
                background: isDark ? 'rgba(255,255,255,0.06)' : 'var(--bg-input)',
                color: isDark ? '#fff' : 'var(--text-primary)',
                fontSize: '0.92rem',
                outline: 'none',
                boxSizing: 'border-box',
                transition: 'all 0.2s',
              }}
              onFocus={e => { e.target.style.borderColor = '#FF4D00' }}
              onBlur={e => { e.target.style.borderColor = isDark ? 'rgba(255,255,255,0.15)' : 'var(--border-color)' }}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            style={{
              marginTop: 8,
              background: loading ? '#666' : 'linear-gradient(135deg, #FF4D00, #FF8C42)',
              color: '#fff',
              border: 'none',
              padding: '14px',
              borderRadius: 12,
              fontWeight: 800,
              fontSize: '0.95rem',
              cursor: loading ? 'not-allowed' : 'pointer',
              boxShadow: '0 6px 25px rgba(255,77,0,0.4)',
              transition: 'transform 0.2s, box-shadow 0.2s',
            }}
            onMouseEnter={e => { if (!loading) { e.target.style.transform = 'scale(1.02)'; e.target.style.boxShadow = '0 8px 30px rgba(255,77,0,0.6)' } }}
            onMouseLeave={e => { if (!loading) { e.target.style.transform = 'scale(1)'; e.target.style.boxShadow = '0 6px 25px rgba(255,77,0,0.4)' } }}
          >
            {loading ? 'Authenticating...' : 'Enter Admin Console 🚀'}
          </button>
        </form>

        <div style={{
          marginTop: 24,
          paddingTop: 18,
          borderTop: `1px solid ${isDark ? 'rgba(255,255,255,0.08)' : 'var(--border-color)'}`,
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
          fontSize: '0.8rem',
        }}>
          <Link to="/login" style={{ color: isDark ? 'rgba(255,255,255,0.6)' : 'var(--text-muted)', textDecoration: 'none' }}>
            ← Customer Login
          </Link>
          <Link to="/" style={{ color: '#FF4D00', textDecoration: 'none', fontWeight: 700 }}>
            Back to PizzaHub
          </Link>
        </div>
      </div>
    </div>
  )
}
