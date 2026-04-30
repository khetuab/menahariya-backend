import { Schema, model } from 'mongoose';

const paymentMethodSchema = new Schema({
  name: { type: String, required: true },
  code: { type: String, required: true, unique: true },
  icon: String,
  minAmount: Number,
  maxAmount: Number,
  isActive: { type: Boolean, default: true },
  config: {
    type: Map,
    of: Schema.Types.Mixed
  }
}, {
  timestamps: true
});

export default model('PaymentMethod', paymentMethodSchema);