const mongoose = require('mongoose');

// Generic registry for every uploaded file, regardless of which module it
// belongs to. Keeping storage metadata in one collection means the
// local-disk-vs-S3 decision (see services/storage.js) only has to be made
// in one place.
const fileSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    originalName: { type: String, required: true },
    storedName: { type: String, required: true },
    mimeType: String,
    sizeBytes: Number,
    storageProvider: { type: String, default: 'local' }, // 'local' | 's3' (future)
    storagePath: { type: String, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('File', fileSchema);
