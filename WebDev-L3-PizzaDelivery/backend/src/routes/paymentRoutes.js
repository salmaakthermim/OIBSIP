import express from 'express';
import {
  createOrder,
  verifyPayment,
  markPaymentFailed,
  markPaymentCancelled,
  getOrderPaymentStatus,
} from '../controllers/orderController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

router.post('/create-order', protect, createOrder);
router.post('/verify', protect, verifyPayment);
router.post('/fail', protect, markPaymentFailed);
router.post('/cancel', protect, markPaymentCancelled);
router.get('/order/:orderId', protect, getOrderPaymentStatus);

export default router;
