const mongoose = require('mongoose');

const deviceSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true },
    category: String,
    purchaseDate: String,
    warrantyExpiry: { type: String, index: true },
    serialNumber: String,
    purchaseAmount: Number,
    fileId: { type: mongoose.Schema.Types.ObjectId, ref: 'File', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Device', deviceSchema);
