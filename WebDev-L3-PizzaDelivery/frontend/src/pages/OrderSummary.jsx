import { useState } from 'react'
import { useLocation, useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import api from '../utils/api'
import { openRazorpayCheckout } from '../utils/razorpay'
import toast from 'react-hot-toast'

const DELIVERY_FEE = 0

export default function OrderSummary() {
  const { state } = useLocation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [quantity, setQuantity] = useState(state?.quantity || 1)
  const [address, setAddress] = useState('')
  const [phone, setPhone] = useState('')

  // idle | creating_order | checkout_open | verifying | succeeded | failed | cancelled
  const [paymentState, setPaymentState] = useState('idle')
  const [activeOrderId, setActiveOrderId] = useState(null)
  const [paymentError, setPaymentError] = useState('')
  const [verifiedOrder, setVerifiedOrder] = useState(null)

  if (!state?.selection) {
    return (
      <div style={{ minHeight: '80vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: '2rem' }}>
        <p style={{ fontSize: '3rem' }}>🍕</p>
        <p style={{ color: 'var(--text-muted)' }}>
          No pizza selected. <Link to="/build" style={{ color: '#FF4D00', fontWeight: 700 }}>Build one →</Link>
        </p>
      </div>
    )
  }

  const { selection, totalPrice, pizzaId, sizeId, crustId, pizzaName, pizzaSize, pizzaCrust } = state
  const subtotal = totalPrice * quantity
  const finalTotal = subtotal + DELIVERY_FEE

  const rows = [
    { label: '🍞 Base', item: selection.base },
    { label: '🍅 Sauce', item: selection.sauce },
    { label: '🧀 Cheese', item: selection.cheese },
    ...(selection.vegetables || []).map(v => ({ label: '🥦 Veggie', item: v })),
  ]

  const isBusy =
    paymentState === 'creating_order' ||
    paymentState === 'checkout_open' ||
    paymentState === 'verifying'

  const startPayment = async () => {
    if (!user) {
      toast.error('Please login to complete your order')
      navigate('/login', { state: { from: '/order-summary', ...state, quantity } })
      return
    }

    if (isBusy) return

    setPaymentError('')
    setPaymentState('creating_order')

    try {
      const payload = {
        ...(activeOrderId ? { orderId: activeOrderId } : {}),
        ...(pizzaId ? { pizzaId, sizeId, crustId } : {}),
        selectedIngredients: {
          base: selection.base._id,
          sauce: selection.sauce._id,
          cheese: selection.cheese._id,
          vegetables: (selection.vegetables || []).map(v => v._id),
        },
        quantity,
        deliveryAddress: address.trim(),
        phone: phone.trim(),
      }

      const { data } = await api.post('/payments/create-order', payload)
      const orderId = data.order._id
      setActiveOrderId(orderId)
      setPaymentState('checkout_open')

      await openRazorpayCheckout({
        keyId: data.keyId,
        amount: data.amount,
        currency: data.currency || 'INR',
        razorpayOrderId: data.razorpayOrderId,
        orderId,
        description: `${pizzaName || 'Custom Craft Pizza'} × ${quantity}`,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
          contact: phone.trim(),
        },
        onVerifying: () => {
          setPaymentState('verifying')
        },
        onSuccess: (verifyData) => {
          setVerifiedOrder(verifyData.order)
          setPaymentState('succeeded')
          setPaymentError('')
          toast.success('Payment verified! Order confirmed 🎉')
        },
        onFailure: (message) => {
          setPaymentState('failed')
          setPaymentError(message || 'Payment failed. Your order has not been confirmed.')
          toast.error('Payment failed — order not confirmed')
        },
        onCancel: () => {
          setPaymentState('cancelled')
          setPaymentError('Razorpay checkout was cancelled. Your order has not been paid or confirmed.')
          toast('Payment cancelled — order not confirmed')
        },
      })
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Unable to start payment'
      setPaymentState('failed')
      setPaymentError(msg)
      toast.error(msg)
    }
  }

  // Confirmed view ONLY after backend HMAC verification succeeds
  if (paymentState === 'succeeded' && verifiedOrder) {
    return (
      <div style={{ background: 'var(--bg-page)', minHeight: '100vh', padding: '2.5rem 1rem 4rem' }}>
        <div style={{ maxWidth: 640, margin: '0 auto', background: 'var(--bg-surface)', borderRadius: 24, boxShadow: 'var(--shadow-lg)', overflow: 'hidden', border: '1.5px solid var(--border-success)' }}>
          <div style={{ background: 'linear-gradient(135deg,#059669,#10B981)', padding: '2.2rem 1.5rem', textAlign: 'center', color: '#fff' }}>
            <div style={{ width: 68, height: 68, borderRadius: '50%', background: 'rgba(255,255,255,0.2)', margin: '0 auto 14px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 32, fontWeight: 900 }}>✓</div>
            <h1 style={{ fontSize: '1.8rem', fontWeight: 900, margin: '0 0 6px' }}>Order Confirmed! 🍕</h1>
            <p style={{ margin: 0, opacity: 0.9, fontSize: '0.92rem' }}>
              Payment verified by backend &amp; sent to our kitchen
            </p>
          </div>

          <div style={{ padding: '24px' }}>
            <div style={{ background: 'var(--bg-surface-2)', borderRadius: 16, padding: '16px 20px', marginBottom: 20, border: '1px solid var(--border-color)' }}>
              {[
                ['Order ID', `#${verifiedOrder._id.slice(-8).toUpperCase()}`],
                ['Order Status', verifiedOrder.orderStatus],
                ['Payment Status', 'PAID (Verified)'],
                ['Payment Provider', 'Razorpay Test Mode'],
                ['Razorpay Payment ID', verifiedOrder.razorpayPaymentId || verifiedOrder.paymentId || '—'],
                ['Razorpay Order ID', verifiedOrder.razorpayOrderId || '—'],
                ['Amount Paid', `৳${verifiedOrder.totalAmount}`],
              ].map(([k, v]) => (
                <div key={k} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--border-subtle)', fontSize: '0.88rem', gap: 12 }}>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{k}</span>
                  <span style={{ color: k === 'Payment Status' ? 'var(--text-success)' : 'var(--text-primary)', fontWeight: 800, wordBreak: 'break-all', textAlign: 'right' }}>{v}</span>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <button
                onClick={() => navigate('/orders')}
                style={{ flex: 2, minWidth: 180, padding: '14px 20px', borderRadius: 12, border: 'none', background: 'linear-gradient(135deg,#FF4D00,#FF8C42)', color: '#fff', fontWeight: 800, fontSize: '0.96rem', cursor: 'pointer', boxShadow: '0 6px 20px rgba(255,77,0,0.3)' }}
              >
                Track My Order →
              </button>
              <Link
                to="/build"
                style={{ flex: 1, minWidth: 140, textAlign: 'center', padding: '14px 16px', borderRadius: 12, border: '2px solid var(--border-color)', color: 'var(--text-secondary)', fontWeight: 700, fontSize: '0.92rem', textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                Order Another
              </Link>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div style={{ background: 'var(--bg-page)', minHeight: '100vh', paddingBottom: '4rem' }}>
      <div style={{ background: 'linear-gradient(135deg,#1A0500,#3D0A00)', padding: 'clamp(1.5rem,4vw,3rem) 1.5rem', textAlign: 'center' }}>
        <h1 style={{ fontSize: 'clamp(1.8rem,4vw,2.8rem)', fontWeight: 900, color: '#fff' }}>Order Summary 📋</h1>
        <p style={{ color: 'rgba(255,255,255,0.5)', marginTop: 6 }}>Review your pizza &amp; complete Razorpay Test Payment</p>
      </div>

      <div style={{ maxWidth: 700, margin: '0 auto', padding: '2rem 1rem' }}>
        {/* Payment Verification In-Progress Banner */}
        {paymentState === 'verifying' && (
          <div style={{ background: 'var(--bg-info-soft)', border: '1.5px solid var(--border-info)', color: 'var(--text-info)', padding: '16px 20px', borderRadius: 16, marginBottom: 20, display: 'flex', alignItems: 'center', gap: 12, fontWeight: 700 }}>
            <div style={{ width: 22, height: 22, border: '3px solid var(--border-info)', borderTopColor: '#2563EB', borderRadius: '50%', animation: 'spin 0.8s linear infinite', flexShrink: 0 }} />
            <span>Verifying payment signature with server... Please do not refresh.</span>
          </div>
        )}

        {/* Payment Failed / Cancelled Banner with Retry notice */}
        {(paymentState === 'failed' || paymentState === 'cancelled') && (
          <div style={{
            background: paymentState === 'failed' ? 'var(--bg-danger-soft)' : 'var(--bg-warning-soft)',
            border: `1.5px solid ${paymentState === 'failed' ? 'var(--border-danger)' : 'var(--border-warning)'}`,
            color: paymentState === 'failed' ? 'var(--text-danger)' : 'var(--text-warning)',
            padding: '16px 20px',
            borderRadius: 16,
            marginBottom: 20,
          }}>
            <p style={{ fontWeight: 900, margin: '0 0 4px', fontSize: '0.98rem' }}>
              {paymentState === 'failed' ? '❌ Payment Failed — Order Not Confirmed' : '⚠️ Payment Cancelled — Order Not Confirmed'}
            </p>
            <p style={{ margin: 0, fontSize: '0.86rem', lineHeight: 1.5 }}>
              {paymentError}
            </p>
          </div>
        )}

        {/* Pizza Details */}
        <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 20, overflow: 'hidden', boxShadow: 'var(--shadow-md)', marginBottom: 20 }}>
          <div style={{ background: 'linear-gradient(135deg,#FF4D00,#FF8C42)', padding: '16px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h3 style={{ color: '#fff', fontWeight: 900, margin: 0, fontSize: '1.1rem' }}>
                🍕 {pizzaName || 'Your Custom Pizza'}
              </h3>
              {pizzaCrust && (
                <p style={{ color: 'rgba(255,255,255,0.88)', fontSize: '0.78rem', margin: '3px 0 0', fontWeight: 600 }}>
                  Crust: {pizzaCrust}
                </p>
              )}
            </div>
            {pizzaSize && (
              <span style={{ background: 'rgba(255,255,255,0.22)', color: '#fff', fontSize: '0.78rem', fontWeight: 800, padding: '4px 10px', borderRadius: 20 }}>
                {pizzaSize}
              </span>
            )}
          </div>
          <div style={{ padding: '20px 24px' }}>
            {rows.map(({ label, item }, i) => item && (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: i < rows.length - 1 ? '1px solid var(--border-subtle)' : 'none', gap: 12 }}>
                <div>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', fontWeight: 600 }}>{label}</span>
                  <p style={{ color: 'var(--text-primary)', fontWeight: 700, margin: '2px 0 0', fontSize: '0.95rem' }}>{item.name}</p>
                </div>
                <span style={{ color: '#FF4D00', fontWeight: 800 }}>+৳{item.price}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Quantity */}
        <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 20, padding: '20px 24px', boxShadow: 'var(--shadow-md)', marginBottom: 20 }}>
          <p style={{ fontWeight: 800, color: 'var(--text-primary)', marginBottom: 14, fontSize: '1rem' }}>Quantity</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <button disabled={isBusy} onClick={() => setQuantity(q => Math.max(1, q - 1))} style={{ width: 40, height: 40, borderRadius: 10, border: '2px solid var(--border-color)', background: 'var(--bg-surface-2)', fontSize: '1.2rem', fontWeight: 800, cursor: isBusy ? 'not-allowed' : 'pointer', color: '#FF4D00' }}>−</button>
            <span style={{ fontWeight: 900, fontSize: '1.4rem', color: 'var(--text-primary)', minWidth: 32, textAlign: 'center' }}>{quantity}</span>
            <button disabled={isBusy} onClick={() => setQuantity(q => q + 1)} style={{ width: 40, height: 40, borderRadius: 10, border: '2px solid var(--border-color)', background: 'var(--bg-surface-2)', fontSize: '1.2rem', fontWeight: 800, cursor: isBusy ? 'not-allowed' : 'pointer', color: '#FF4D00' }}>+</button>
          </div>
        </div>

        {/* Delivery Details */}
        <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 20, padding: '20px 24px', boxShadow: 'var(--shadow-md)', marginBottom: 20 }}>
          <p style={{ fontWeight: 800, color: 'var(--text-primary)', marginBottom: 14, fontSize: '1rem' }}>📍 Delivery Details (Optional)</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input
              type="text"
              placeholder="House #, Street / Road, Area, City"
              value={address}
              disabled={isBusy}
              onChange={e => setAddress(e.target.value)}
              style={{ width: '100%', padding: '11px 14px', borderRadius: 10, border: '1.5px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box' }}
            />
            <input
              type="tel"
              placeholder="Contact Phone Number (e.g. +880 1712-345678)"
              value={phone}
              disabled={isBusy}
              onChange={e => setPhone(e.target.value)}
              style={{ width: '100%', padding: '11px 14px', borderRadius: 10, border: '1.5px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box' }}
            />
          </div>
        </div>

        {/* Price Summary */}
        <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 20, padding: '20px 24px', boxShadow: 'var(--shadow-md)', marginBottom: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            <span>Pizza subtotal (৳{totalPrice} × {quantity})</span>
            <span>৳{subtotal}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            <span>Delivery charge</span>
            <span style={{ color: '#10B981', fontWeight: 700 }}>
              {DELIVERY_FEE === 0 ? '৳0 (FREE)' : `৳${DELIVERY_FEE}`}
            </span>
          </div>
          <div style={{ height: 1, background: 'var(--border-color)', margin: '12px 0' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.2rem', fontWeight: 900, color: 'var(--text-primary)' }}>
            <span>Final Payable Amount</span>
            <span style={{ color: '#FF4D00' }}>৳{finalTotal}</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button
            disabled={isBusy}
            onClick={() => navigate(-1)}
            style={{ flex: '1 1 140px', textAlign: 'center', padding: '14px', borderRadius: 12, border: '2px solid var(--border-color)', background: 'var(--bg-surface)', color: 'var(--text-secondary)', fontWeight: 700, fontSize: '0.95rem', cursor: isBusy ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            ← Back / Modify
          </button>
          <button
            onClick={startPayment}
            disabled={isBusy}
            style={{
              flex: '2 1 200px',
              padding: '14px',
              borderRadius: 12,
              border: 'none',
              background: isBusy ? '#ccc' : 'linear-gradient(135deg,#FF4D00,#FF8C42)',
              color: '#fff',
              fontWeight: 800,
              fontSize: '1rem',
              cursor: isBusy ? 'not-allowed' : 'pointer',
              boxShadow: isBusy ? 'none' : '0 6px 24px rgba(255,77,0,0.35)',
            }}
          >
            {paymentState === 'creating_order'
              ? 'Creating Razorpay Order...'
              : paymentState === 'checkout_open'
                ? 'Razorpay Checkout Open...'
                : paymentState === 'verifying'
                  ? 'Verifying Payment...'
                  : (paymentState === 'failed' || paymentState === 'cancelled')
                    ? `Retry Payment ৳${finalTotal} 💳`
                    : `Pay Now ৳${finalTotal} 💳`}
          </button>
        </div>

        <p style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.78rem', marginTop: 16 }}>
          🔒 Razorpay Checkout Test Mode • Server-side amount &amp; HMAC SHA256 verification
        </p>
      </div>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
