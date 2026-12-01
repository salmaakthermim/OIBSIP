import mongoose from 'mongoose';

const orderSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },

  // Optional menu pizza reference (null for custom builder orders)
  pizza: { type: mongoose.Schema.Types.ObjectId, ref: 'Pizza', default: null },
  pizzaName: { type: String, default: 'Custom Craft Pizza' },
  pizzaSize: { type: String, default: '' },
  pizzaCrust: { type: String, default: '' },

  // Custom pizza builder / mapped selections
  selectedIngredients: {
    base: { type: mongoose.Schema.Types.ObjectId, ref: 'Ingredient' },
    sauce: { type: mongoose.Schema.Types.ObjectId, ref: 'Ingredient' },
    cheese: { type: mongoose.Schema.Types.ObjectId, ref: 'Ingredient' },
    vegetables: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Ingredient' }],
  },

  quantity: { type: Number, default: 1, min: 1 },
  subtotal: { type: Number },
  deliveryFee: { type: Number, default: 0 },
  totalAmount: { type: Number, required: true },

  deliveryAddress: { type: String, default: '' },
  phone: { type: String, default: '' },

  orderStatus: {
    type: String,
    enum: ['Not Confirmed', 'Order Received', 'In Kitchen', 'Sent to Delivery', 'Payment Failed'],
    default: 'Not Confirmed',
  },

  paymentStatus: {
    type: String,
    enum: ['pending', 'paid', 'failed', 'cancelled'],
    default: 'pending',
  },
  paymentProvider: {
    type: String,
    enum: ['razorpay', 'mock'],
    default: 'razorpay',
  },
  paymentId: { type: String },
  razorpayPaymentId: { type: String },
  razorpayOrderId: { type: String, index: true },
  failureReason: { type: String, default: '' },
  paidAt: { type: Date },

  // Prevent double stock deduction
  stockDeducted: { type: Boolean, default: false },
}, { timestamps: true });

export default mongoose.model('Order', orderSchema);
