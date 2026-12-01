import Razorpay from 'razorpay';
import crypto from 'crypto';
import mongoose from 'mongoose';
import Order from '../models/Order.js';
import Ingredient from '../models/Ingredient.js';
import Payment from '../models/Payment.js';
import { computeServerOrderPricing } from '../utils/pricing.js';

const PLACEHOLDER_KEYS = new Set([
  'your_razorpay_key_id',
  'your_razorpay_key_secret',
  'your_test_key_id',
  'your_test_key_secret',
]);

const getRazorpay = () => {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret || PLACEHOLDER_KEYS.has(keyId) || PLACEHOLDER_KEYS.has(keySecret)) {
    return null;
  }
  return new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
};

const getUniqueIngredientIds = (selectedIngredients = {}) => {
  const { base, sauce, cheese, vegetables = [] } = selectedIngredients || {};
  return [...new Set([base, sauce, cheese, ...(Array.isArray(vegetables) ? vegetables : [])].filter(Boolean).map(String))];
};

const validateStockForOrder = async (selectedIngredients, quantity = 1) => {
  const ids = getUniqueIngredientIds(selectedIngredients);
  const ingredients = await Ingredient.find({ _id: { $in: ids } });
  const ingMap = new Map(ingredients.map((i) => [i._id.toString(), i]));

  const insufficientItems = [];
  for (const id of ids) {
    const ing = ingMap.get(id);
    if (!ing || ing.stock < quantity) {
      insufficientItems.push(ing ? ing.name : 'Selected ingredient');
    }
  }
  return insufficientItems;
};

const reserveAndDeductStock = async (selectedIngredients, quantity = 1) => {
  const ids = getUniqueIngredientIds(selectedIngredients);
  const deductedIds = [];

  for (const id of ids) {
    const updated = await Ingredient.findOneAndUpdate(
      { _id: id, stock: { $gte: quantity } },
      { $inc: { stock: -quantity } },
      { returnDocument: 'after' }
    );

    if (!updated) {
      if (deductedIds.length > 0) {
        await Ingredient.updateMany(
          { _id: { $in: deductedIds } },
          { $inc: { stock: quantity } }
        );
      }
      const failedIng = await Ingredient.findById(id).select('name');
      return { ok: false, failedName: failedIng?.name || 'Ingredient' };
    }
    deductedIds.push(id);
  }

  return { ok: true };
};

const populateOrderById = (orderId) =>
  Order.findById(orderId)
    .populate('user', 'name email')
    .populate('pizza', 'name basePrice category image')
    .populate('selectedIngredients.base selectedIngredients.sauce selectedIngredients.cheese selectedIngredients.vegetables');

const verifyRazorpaySignature = (orderId, paymentId, signature) => {
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keySecret || PLACEHOLDER_KEYS.has(keySecret)) return false;
  if (typeof signature !== 'string' || !/^[a-f0-9]+$/i.test(signature)) return false;

  const expectedSignature = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedSignature, 'hex');
  const receivedBuf = Buffer.from(signature, 'hex');
  if (expectedBuf.length === 0 || expectedBuf.length !== receivedBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
};

// POST /api/payments/create-order (and POST /api/orders)
export const createOrder = async (req, res) => {
  try {
    const razorpay = getRazorpay();
    if (!razorpay) {
      return res.status(503).json({
        message: 'Razorpay Test Mode credentials are not configured on the server.',
      });
    }

    const {
      orderId,
      pizzaId,
      sizeId,
      crustId,
      selectedIngredients,
      quantity,
      deliveryAddress,
      phone,
    } = req.body;

    // Retry payment on an existing unpaid / failed / cancelled order
    if (orderId) {
      if (!mongoose.Types.ObjectId.isValid(String(orderId))) {
        return res.status(400).json({ message: 'Invalid order ID' });
      }

      const existingOrder = await Order.findById(orderId);
      if (!existingOrder) {
        return res.status(404).json({ message: 'Order not found' });
      }
      if (existingOrder.user.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: 'Not authorized to pay for this order' });
      }
      if (existingOrder.paymentStatus === 'paid') {
        return res.status(400).json({ message: 'This order has already been paid and confirmed' });
      }

      // If caller updated quantity or ingredients on summary before retrying, recompute on server
      if (selectedIngredients && quantity !== undefined) {
        const pricing = await computeServerOrderPricing({
          pizzaId: pizzaId || existingOrder.pizza,
          sizeId: sizeId || 'medium',
          crustId: crustId || 'thin',
          selectedIngredients,
          quantity,
        });
        existingOrder.pizza = pricing.pizzaDoc?._id || existingOrder.pizza;
        existingOrder.pizzaName = pricing.pizzaName;
        existingOrder.pizzaSize = pricing.pizzaSize;
        existingOrder.pizzaCrust = pricing.pizzaCrust;
        existingOrder.selectedIngredients = pricing.resolvedIngredients;
        existingOrder.quantity = pricing.quantity;
        existingOrder.subtotal = pricing.subtotal;
        existingOrder.deliveryFee = pricing.deliveryFee;
        existingOrder.totalAmount = pricing.totalAmount;
      } else {
        const insufficient = await validateStockForOrder(
          existingOrder.selectedIngredients,
          existingOrder.quantity
        );
        if (insufficient.length > 0) {
          return res.status(400).json({
            message: `Insufficient stock for: ${insufficient.join(', ')}`,
          });
        }
      }

      if (deliveryAddress !== undefined) existingOrder.deliveryAddress = String(deliveryAddress).trim();
      if (phone !== undefined) existingOrder.phone = String(phone).trim();

      const rzpOrder = await razorpay.orders.create({
        amount: Math.round(existingOrder.totalAmount * 100),
        currency: 'INR',
        receipt: `retry_${existingOrder._id.toString().slice(-10)}_${Date.now().toString().slice(-6)}`,
        notes: {
          orderId: existingOrder._id.toString(),
          userId: req.user._id.toString(),
        },
      });

      existingOrder.razorpayOrderId = rzpOrder.id;
      existingOrder.paymentStatus = 'pending';
      existingOrder.orderStatus = 'Not Confirmed';
      existingOrder.paymentProvider = 'razorpay';
      existingOrder.failureReason = '';
      await existingOrder.save();

      const populatedOrder = await populateOrderById(existingOrder._id);
      return res.status(200).json({
        order: populatedOrder,
        razorpayOrderId: rzpOrder.id,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        keyId: process.env.RAZORPAY_KEY_ID.trim(),
      });
    }

    // New order — compute price strictly from MongoDB
    const pricing = await computeServerOrderPricing({
      pizzaId,
      sizeId,
      crustId,
      selectedIngredients,
      quantity: quantity || 1,
    });

    const rzpOrder = await razorpay.orders.create({
      amount: Math.round(pricing.totalAmount * 100),
      currency: 'INR',
      receipt: `pizzahub_${Date.now()}`,
      notes: {
        userId: req.user._id.toString(),
      },
    });

    const order = await Order.create({
      user: req.user._id,
      pizza: pricing.pizzaDoc?._id || null,
      pizzaName: pricing.pizzaName,
      pizzaSize: pricing.pizzaSize,
      pizzaCrust: pricing.pizzaCrust,
      selectedIngredients: pricing.resolvedIngredients,
      quantity: pricing.quantity,
      subtotal: pricing.subtotal,
      deliveryFee: pricing.deliveryFee,
      totalAmount: pricing.totalAmount,
      deliveryAddress: deliveryAddress ? String(deliveryAddress).trim() : '',
      phone: phone ? String(phone).trim() : '',
      orderStatus: 'Not Confirmed',
      paymentStatus: 'pending',
      paymentProvider: 'razorpay',
      razorpayOrderId: rzpOrder.id,
      stockDeducted: false,
    });

    const populatedOrder = await populateOrderById(order._id);
    return res.status(201).json({
      order: populatedOrder,
      razorpayOrderId: rzpOrder.id,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency,
      keyId: process.env.RAZORPAY_KEY_ID.trim(),
    });
  } catch (error) {
    const status = error.statusCode || 500;
    return res.status(status).json({ message: error.message || 'Failed to create payment order' });
  }
};

// POST /api/payments/verify (and POST /api/orders/verify-payment)
export const verifyPayment = async (req, res) => {
  try {
    const orderId = req.body.orderId;
    const razorpayOrderId = req.body.razorpayOrderId || req.body.razorpay_order_id;
    const razorpayPaymentId = req.body.razorpayPaymentId || req.body.razorpay_payment_id;
    const razorpaySignature = req.body.razorpaySignature || req.body.razorpay_signature;

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return res.status(400).json({
        verified: false,
        message: 'razorpayOrderId, razorpayPaymentId and razorpaySignature are required',
      });
    }

    if (!getRazorpay()) {
      return res.status(503).json({
        verified: false,
        message: 'Razorpay credentials are not configured on the server',
      });
    }

    let order = null;
    if (orderId) {
      if (!mongoose.Types.ObjectId.isValid(String(orderId))) {
        return res.status(400).json({ verified: false, message: 'Invalid order ID' });
      }
      order = await Order.findById(orderId);
      if (order && order.razorpayOrderId && order.razorpayOrderId !== razorpayOrderId) {
        return res.status(400).json({
          verified: false,
          message: 'Razorpay order ID does not match this order',
        });
      }
    } else {
      order = await Order.findOne({ razorpayOrderId });
    }

    if (!order) {
      return res.status(404).json({ verified: false, message: 'Order not found' });
    }

    // Ownership check: a user can only verify their own order
    if (order.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        verified: false,
        message: 'Not authorized to verify payment for this order',
      });
    }

    // Idempotent duplicate response protection
    if (order.paymentStatus === 'paid' && order.stockDeducted) {
      if (order.razorpayPaymentId === razorpayPaymentId || order.paymentId === razorpayPaymentId) {
        const populatedOrder = await populateOrderById(order._id);
        return res.status(200).json({
          verified: true,
          alreadyVerified: true,
          message: 'Payment already verified and order confirmed',
          order: populatedOrder,
        });
      }
      return res.status(409).json({
        verified: false,
        message: 'Order has already been paid with a different transaction',
      });
    }

    // Verify HMAC SHA256 signature
    const isSignatureValid = verifyRazorpaySignature(
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature
    );

    if (!isSignatureValid) {
      order.paymentStatus = 'failed';
      order.orderStatus = 'Not Confirmed';
      order.failureReason = 'Payment signature verification failed';
      await order.save();

      await Payment.create({
        orderId: order._id,
        userId: order.user,
        provider: 'razorpay',
        providerOrderId: razorpayOrderId,
        providerPaymentId: razorpayPaymentId,
        amount: order.totalAmount,
        status: 'failed',
        failureReason: 'Invalid HMAC SHA256 signature',
      }).catch((err) => console.error('Failed payment record error:', err.message));

      return res.status(400).json({
        verified: false,
        message: 'Payment signature verification failed. Order not confirmed.',
      });
    }

    // Atomically claim stock deduction so concurrent requests cannot deduct twice
    const claimedOrder = await Order.findOneAndUpdate(
      { _id: order._id, stockDeducted: false, paymentStatus: { $ne: 'paid' } },
      { $set: { stockDeducted: true } },
      { returnDocument: 'after' }
    );

    if (!claimedOrder) {
      const latestOrder = await populateOrderById(order._id);
      if (latestOrder?.paymentStatus === 'paid') {
        return res.status(200).json({
          verified: true,
          alreadyVerified: true,
          message: 'Payment already verified and order confirmed',
          order: latestOrder,
        });
      }
      return res.status(409).json({
        verified: false,
        message: 'Payment verification is already in progress',
      });
    }

    // Deduct stock atomically
    const deductionResult = await reserveAndDeductStock(
      claimedOrder.selectedIngredients,
      claimedOrder.quantity || 1
    );

    if (!deductionResult.ok) {
      await Order.findByIdAndUpdate(claimedOrder._id, {
        $set: {
          stockDeducted: false,
          paymentStatus: 'failed',
          orderStatus: 'Payment Failed',
          failureReason: `Stock became insufficient for: ${deductionResult.failedName}`,
        },
      });
      return res.status(400).json({
        verified: false,
        message: `Stock became insufficient for: ${deductionResult.failedName}`,
      });
    }

    const updatedOrder = await Order.findByIdAndUpdate(
      claimedOrder._id,
      {
        $set: {
          paymentStatus: 'paid',
          orderStatus: 'Order Received',
          paymentProvider: 'razorpay',
          razorpayOrderId,
          razorpayPaymentId,
          paymentId: razorpayPaymentId,
          failureReason: '',
          paidAt: new Date(),
        },
      },
      { returnDocument: 'after' }
    );

    // Log Payment once per payment ID
    const existingPayment = await Payment.findOne({
      providerPaymentId: razorpayPaymentId,
      status: 'success',
    });
    if (!existingPayment) {
      await Payment.create({
        orderId: updatedOrder._id,
        userId: updatedOrder.user,
        provider: 'razorpay',
        providerOrderId: razorpayOrderId,
        providerPaymentId: razorpayPaymentId,
        amount: updatedOrder.totalAmount,
        status: 'success',
      }).catch((err) => console.error('Payment record create error:', err.message));
    }

    const populatedOrder = await populateOrderById(updatedOrder._id);

    // Emit socket events only after verified confirmation
    const io = req.app.get('io');
    if (io) {
      io.emit('orderStatusUpdate', {
        orderId: populatedOrder._id,
        status: populatedOrder.orderStatus,
        order: populatedOrder,
      });
      io.emit('newOrder', populatedOrder);
    }

    return res.status(200).json({
      verified: true,
      message: 'Payment verified and order confirmed',
      order: populatedOrder,
    });
  } catch (error) {
    return res.status(500).json({ verified: false, message: error.message });
  }
};

// POST /api/payments/fail — record a Razorpay Checkout failure (never marks paid)
export const markPaymentFailed = async (req, res) => {
  try {
    const { orderId, razorpayOrderId, razorpayPaymentId, reason } = req.body;
    const order = orderId
      ? await Order.findById(orderId)
      : await Order.findOne({ razorpayOrderId });

    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (order.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    if (order.paymentStatus === 'paid') {
      return res.status(400).json({ message: 'Cannot fail an already paid order' });
    }

    order.paymentStatus = 'failed';
    order.orderStatus = 'Payment Failed';
    order.failureReason = reason ? String(reason).slice(0, 300) : 'Payment failed during checkout';
    if (razorpayPaymentId) {
      order.razorpayPaymentId = razorpayPaymentId;
      order.paymentId = razorpayPaymentId;
    }
    await order.save();

    await Payment.create({
      orderId: order._id,
      userId: order.user,
      provider: 'razorpay',
      providerOrderId: order.razorpayOrderId || razorpayOrderId,
      providerPaymentId: razorpayPaymentId || undefined,
      amount: order.totalAmount,
      status: 'failed',
      failureReason: order.failureReason,
    }).catch((err) => console.error('Payment fail record error:', err.message));

    const populatedOrder = await populateOrderById(order._id);
    return res.json({ message: 'Payment failure recorded', order: populatedOrder });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// POST /api/payments/cancel — record user dismissing/cancelling Razorpay Checkout
export const markPaymentCancelled = async (req, res) => {
  try {
    const { orderId, razorpayOrderId } = req.body;
    const order = orderId
      ? await Order.findById(orderId)
      : await Order.findOne({ razorpayOrderId });

    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (order.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    if (order.paymentStatus === 'paid') {
      return res.status(400).json({ message: 'Order is already paid' });
    }

    order.paymentStatus = 'cancelled';
    order.orderStatus = 'Not Confirmed';
    order.failureReason = 'Checkout cancelled by customer';
    await order.save();

    await Payment.create({
      orderId: order._id,
      userId: order.user,
      provider: 'razorpay',
      providerOrderId: order.razorpayOrderId || razorpayOrderId,
      amount: order.totalAmount,
      status: 'cancelled',
      failureReason: order.failureReason,
    }).catch((err) => console.error('Payment cancel record error:', err.message));

    const populatedOrder = await populateOrderById(order._id);
    return res.json({ message: 'Payment cancellation recorded', order: populatedOrder });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// GET /api/payments/order/:orderId — customer checks own order payment status
export const getOrderPaymentStatus = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.orderId)) {
      return res.status(400).json({ message: 'Invalid order ID' });
    }
    const order = await Order.findById(req.params.orderId).select(
      'user paymentStatus orderStatus paymentProvider razorpayOrderId razorpayPaymentId totalAmount subtotal deliveryFee failureReason paidAt createdAt'
    );
    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (order.user.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not authorized' });
    }
    return res.json(order);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// POST /api/orders/mock-payment — blocked whenever Razorpay Test Mode is active
export const mockPayment = async (req, res) => {
  try {
    if (getRazorpay()) {
      return res.status(403).json({
        message: 'Mock payment bypass is disabled while Razorpay Test Mode is active. Use Razorpay Checkout.',
      });
    }
    return res.status(503).json({
      message: 'Razorpay Test Mode credentials are required for payment.',
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// GET /api/orders/my
export const getMyOrders = async (req, res) => {
  try {
    const orders = await Order.find({ user: req.user._id })
      .populate('pizza', 'name basePrice category image')
      .populate('selectedIngredients.base selectedIngredients.sauce selectedIngredients.cheese selectedIngredients.vegetables')
      .sort({ createdAt: -1 });
    res.json(orders);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET /api/orders/:id
export const getOrderById = async (req, res) => {
  try {
    const order = await populateOrderById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (order.user._id.toString() !== req.user._id.toString() && req.user.role !== 'admin')
      return res.status(403).json({ message: 'Not authorized' });
    res.json(order);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET /api/admin/orders
export const getAllOrders = async (req, res) => {
  try {
    const orders = await Order.find()
      .populate('user', 'name email')
      .populate('pizza', 'name basePrice category image')
      .populate('selectedIngredients.base selectedIngredients.sauce selectedIngredients.cheese selectedIngredients.vegetables')
      .sort({ createdAt: -1 });
    res.json(orders);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// PATCH /api/admin/orders/:id/status
export const updateOrderStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const allowedStatuses = ['Order Received', 'In Kitchen', 'Sent to Delivery'];
    if (!allowedStatuses.includes(status))
      return res.status(400).json({ message: 'Invalid status' });

    const existing = await Order.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Order not found' });
    if (existing.paymentStatus !== 'paid') {
      return res.status(400).json({
        message: 'Cannot advance kitchen/delivery status for an unpaid order',
      });
    }

    existing.orderStatus = status;
    await existing.save();
    const order = await populateOrderById(existing._id);

    // Real-time update via Socket.IO
    const io = req.app.get('io');
    if (io) {
      io.emit('orderStatusUpdate', { orderId: order._id, status: order.orderStatus, order });
    }

    res.json(order);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET /api/admin/dashboard
export const getAdminDashboard = async (req, res) => {
  try {
    const totalOrders = await Order.countDocuments();
    const paidOrders = await Order.countDocuments({ paymentStatus: 'paid' });
    const revenue = await Order.aggregate([
      { $match: { paymentStatus: 'paid' } },
      { $group: { _id: null, total: { $sum: '$totalAmount' } } },
    ]);
    const lowStockCount = await Ingredient.countDocuments({
      $expr: { $lte: ['$stock', '$lowStockThreshold'] },
    });
    const recentOrders = await Order.find({ paymentStatus: 'paid' })
      .populate('user', 'name email')
      .populate('selectedIngredients.base selectedIngredients.sauce selectedIngredients.cheese selectedIngredients.vegetables')
      .sort({ createdAt: -1 })
      .limit(5);

    res.json({
      totalOrders,
      paidOrders,
      totalRevenue: revenue[0]?.total || 0,
      lowStockCount,
      recentOrders,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
