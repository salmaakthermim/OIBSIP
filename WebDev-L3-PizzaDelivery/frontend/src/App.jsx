import { Routes, Route, useLocation } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import Home from './pages/Home'
import Menu from './pages/Menu'
import About from './pages/About'
import Contact from './pages/Contact'
import Login from './pages/Login'
import Register from './pages/Register'
import VerifyEmail from './pages/VerifyEmail'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import PizzaBuilder from './pages/PizzaBuilder'
import PizzaDetails from './pages/PizzaDetails'
import OrderSummary from './pages/OrderSummary'
import OrderHistory from './pages/OrderHistory'
import Profile from './pages/Profile'
import AdminDashboard from './pages/admin/Dashboard'
import AdminLogin from './pages/admin/AdminLogin'
import Navbar from './components/Navbar'

const NO_NAVBAR_ROUTES = ['/admin']

function App() {
  const location = useLocation()
  const isHome = location.pathname === '/'
  const hideNavbar = NO_NAVBAR_ROUTES.some(r => location.pathname.startsWith(r))

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--bg-page)',
        color: 'var(--text-primary)',
        transition: 'background-color 0.25s ease, color 0.25s ease',
      }}
    >
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3500,
          style: {
            borderRadius: '12px',
            fontWeight: 600,
            fontSize: '0.88rem',
            background: '#1A0500',
            color: '#fff',
            border: '1px solid rgba(255,140,66,0.28)',
          },
          success: { style: { background: '#1A0500', color: '#fff', border: '1px solid rgba(16,185,129,0.4)' } },
          error: { style: { background: '#1A0500', color: '#fff', border: '1px solid rgba(239,68,68,0.45)' } },
        }}
      />
      {!hideNavbar && <Navbar />}
      <div style={{ paddingTop: hideNavbar ? 0 : isHome ? 0 : 66 }}>
        <Routes>
          {/* Public */}
          <Route path="/" element={<Home />} />
          <Route path="/menu" element={<Menu />} />
          <Route path="/pizza/:id" element={<PizzaDetails />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />

          {/* Customer */}
          <Route path="/build" element={<PizzaBuilder />} />
          <Route path="/order-summary" element={<OrderSummary />} />
          <Route path="/orders" element={<OrderHistory />} />
          <Route path="/profile" element={<Profile />} />

          {/* Admin */}
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin" element={<AdminDashboard />} />

          {/* 404 */}
          <Route path="*" element={
            <div style={{ minHeight: '80vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: '2rem', textAlign: 'center' }}>
              <span style={{ fontSize: '5rem' }}>🍕</span>
              <h2 style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: '1.8rem' }}>Page not found</h2>
              <a href="/" style={{ color: '#FF4D00', fontWeight: 700, textDecoration: 'none' }}>Go home →</a>
            </div>
          } />
        </Routes>
      </div>
    </div>
  )
}

export default App
