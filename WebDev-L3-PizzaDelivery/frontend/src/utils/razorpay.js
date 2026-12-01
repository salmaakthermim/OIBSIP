import api from './api'

const RAZORPAY_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js'

/**
 * Dynamically ensures Razorpay Checkout SDK is loaded on window.Razorpay.
 */
export const loadRazorpayScript = () => {
  if (typeof window !== 'undefined' && window.Razorpay) {
    return Promise.resolve(true)
  }

  return new Promise((resolve) => {
    const existing = document.querySelector(`script[src="${RAZORPAY_SCRIPT_URL}"]`)
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)), { once: true })
      existing.addEventListener('error', () => resolve(false), { once: true })
      // In case script already loaded or errored before listener attached
      setTimeout(() => resolve(Boolean(window.Razorpay)), 1500)
      return
    }

    const script = document.createElement('script')
    script.src = RAZORPAY_SCRIPT_URL
    script.async = true
    script.onload = () => resolve(Boolean(window.Razorpay))
    script.onerror = () => resolve(false)
    document.body.appendChild(script)
  })
}

/**
 * Opens Razorpay Checkout in Test Mode and performs backend HMAC verification
 * before confirming any order.
 */
export const openRazorpayCheckout = async ({
  keyId,
  amount,
  currency = 'INR',
  razorpayOrderId,
  orderId,
  description = 'PizzaHub Order',
  prefill = {},
  onVerifying,
  onSuccess,
  onFailure,
  onCancel,
}) => {
  const sdkLoaded = await loadRazorpayScript()
  if (!sdkLoaded || !window.Razorpay) {
    throw new Error('Unable to load Razorpay Checkout SDK. Please check your internet connection.')
  }

  const resolvedKey = keyId || import.meta.env.VITE_RAZORPAY_KEY_ID
  if (!resolvedKey || resolvedKey === 'your_razorpay_key_id' || !razorpayOrderId) {
    throw new Error('Razorpay order configuration is incomplete.')
  }

  let settled = false

  const options = {
    key: resolvedKey,
    amount,
    currency,
    name: 'PizzaHub',
    description,
    order_id: razorpayOrderId,
    remember_customer: false,
    prefill: {
      name: prefill.name || 'Test Customer',
      email: prefill.email || 'test@pizzahub.com',
      contact: prefill.contact || '9876543210',
    },
    notes: {
      orderId: String(orderId),
    },
    theme: {
      color: '#FF4D00',
    },
    handler: async (response) => {
      settled = true
      onVerifying?.()
      try {
        const verifyRes = await api.post('/payments/verify', {
          orderId,
          razorpayOrderId: response.razorpay_order_id,
          razorpayPaymentId: response.razorpay_payment_id,
          razorpaySignature: response.razorpay_signature,
        })

        if (verifyRes.data?.verified && verifyRes.data?.order?.paymentStatus === 'paid') {
          onSuccess?.(verifyRes.data)
        } else {
          onFailure?.(verifyRes.data?.message || 'Payment verification failed. Order not confirmed.')
        }
      } catch (err) {
        const msg = err.response?.data?.message || 'Payment verification failed. Order not confirmed.'
        onFailure?.(msg)
      }
    },
    modal: {
      ondismiss: async () => {
        if (settled) return
        settled = true
        try {
          const cancelRes = await api.post('/payments/cancel', {
            orderId,
            razorpayOrderId,
          })
          onCancel?.(cancelRes.data?.order)
        } catch {
          onCancel?.(null)
        }
      },
    },
  }

  const rzp = new window.Razorpay(options)

  rzp.on('payment.failed', async (response) => {
    if (settled) return
    settled = true
    const reason =
      response?.error?.description ||
      response?.error?.reason ||
      'Payment failed in Razorpay Checkout.'
    const failedPaymentId = response?.error?.metadata?.payment_id

    let updatedOrder = null
    try {
      const failRes = await api.post('/payments/fail', {
        orderId,
        razorpayOrderId,
        razorpayPaymentId: failedPaymentId,
        reason,
      })
      updatedOrder = failRes.data?.order || null
    } catch {
      // Ignore recording error and still show failure UI
    }
    onFailure?.(reason, updatedOrder)
  })

  rzp.open()
}
