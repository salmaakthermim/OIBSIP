import { useEffect, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import api from '../utils/api'

export default function VerifyEmail() {
  const [searchParams] = useSearchParams()
  const [status, setStatus] = useState('loading') // loading | success | error
  const [message, setMessage] = useState('')

  useEffect(() => {
    const token = searchParams.get('token')
    if (!token) { setStatus('error'); setMessage('No verification token found'); return }

    api.get(`/auth/verify-email?token=${token}`)
      .then(res => { setStatus('success'); setMessage(res.data.message) })
      .catch(err => { setStatus('error'); setMessage(err.response?.data?.message || 'Verification failed') })
  }, [searchParams])

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-page)', padding: '2rem 1rem' }}>
      <div style={{ textAlign: 'center', width: '100%', maxWidth: 440, background: 'var(--bg-surface)', padding: 'clamp(2rem, 5vw, 3rem) clamp(1.25rem, 4vw, 2rem)', borderRadius: 24, boxShadow: 'var(--shadow-lg)', border: '1px solid var(--border-subtle)' }}>
        {status === 'loading' && (
          <>
            <div style={{ width: 60, height: 60, border: '4px solid var(--border-color)', borderTopColor: '#FF4D00', borderRadius: '50%', margin: '0 auto 20px', animation: 'spin 0.8s linear infinite' }} />
            <p style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Verifying your email...</p>
          </>
        )}
        {status === 'success' && (
          <>
            <div style={{ width: 80, height: 80, background: 'linear-gradient(135deg,#10B981,#059669)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 36, margin: '0 auto 20px', color: '#fff' }}>✓</div>
            <h2 style={{ fontWeight: 900, color: 'var(--text-primary)', fontSize: '1.8rem', marginBottom: 12 }}>Email Verified! 🎉</h2>
            <p style={{ color: 'var(--text-muted)', marginBottom: 24 }}>{message}</p>
            <Link to="/login" style={{ background: 'linear-gradient(135deg,#FF4D00,#FF8C42)', color: '#fff', textDecoration: 'none', padding: '13px 32px', borderRadius: 12, fontWeight: 800, display: 'inline-block' }}>Login Now →</Link>
          </>
        )}
        {status === 'error' && (
          <>
            <div style={{ width: 80, height: 80, background: 'linear-gradient(135deg,#EF4444,#DC2626)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 36, margin: '0 auto 20px', color: '#fff' }}>✕</div>
            <h2 style={{ fontWeight: 900, color: 'var(--text-primary)', fontSize: '1.8rem', marginBottom: 12 }}>Verification Failed</h2>
            <p style={{ color: 'var(--text-muted)', marginBottom: 24 }}>{message}</p>
            <Link to="/register" style={{ background: 'linear-gradient(135deg,#FF4D00,#FF8C42)', color: '#fff', textDecoration: 'none', padding: '13px 32px', borderRadius: 12, fontWeight: 800, display: 'inline-block' }}>Register Again →</Link>
          </>
        )}
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    </div>
  )
}
