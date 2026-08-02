const mongoose = require('mongoose');

const subscriptionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true },
    category: String, // OTT | phone | utility | other
    amount: Number,
    billingCycle: { type: String, default: 'monthly' },
    nextDueDate: String,
    fileId: { type: mongoose.Schema.Types.ObjectId, ref: 'File', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Subscription', subscriptionSchema);
