const mongoose = require('mongoose');

const bankAccountSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    bankName: String,
    accountNumber: String,
    accountType: String,
    balance: { type: Number, default: 0 },
    currency: { type: String, default: 'INR' },
    fileId: { type: mongoose.Schema.Types.ObjectId, ref: 'File', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('BankAccount', bankAccountSchema);
