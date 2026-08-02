const mongoose = require('mongoose');

const healthRecordSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    recordType: String, // report | prescription | weight
    title: String,
    recordDate: String,
    weightKg: Number,
    heightCm: Number,
    notes: String,
    fileId: { type: mongoose.Schema.Types.ObjectId, ref: 'File', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('HealthRecord', healthRecordSchema);
