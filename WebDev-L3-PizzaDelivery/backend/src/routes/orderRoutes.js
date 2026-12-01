import express from 'express';
import {
  createOrder,
  verifyPayment,
  markPaymentFailed,
  markPaymentCancelled,
  mockPayment,
  getMyOrders,
  getOrderById,
} from '../controllers/orderController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

router.post('/', protect, createOrder);
router.get('/my', protect, getMyOrders);
router.post('/verify-payment', protect, verifyPayment);
router.post('/payment-failed', protect, markPaymentFailed);
router.post('/payment-cancelled', protect, markPaymentCancelled);
router.post('/mock-payment', protect, mockPayment);
router.get('/:id', protect, getOrderById);

export default router;
