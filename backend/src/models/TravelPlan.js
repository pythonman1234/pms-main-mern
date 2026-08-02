const mongoose = require('mongoose');

const travelPlanSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true },
    destination: String,
    startDate: String,
    endDate: String,
    notes: String,
    fileId: { type: mongoose.Schema.Types.ObjectId, ref: 'File', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('TravelPlan', travelPlanSchema);
