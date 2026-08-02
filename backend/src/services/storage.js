// Storage abstraction layer.
//
// Today everything is written to a local `uploads/` folder. To migrate to S3
// later, implement the same three methods (save, getReadStream/getBuffer,
// remove) against the AWS SDK and swap the export — nothing in routes/
// or services/extraction.js needs to change because they only call
// this module's functions, never `fs` directly for user files.

const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const PROVIDER = 'local';

function extOf(originalName) {
  return path.extname(originalName || '').toLowerCase();
}

/**
 * Persist an uploaded file buffer to storage.
 * Returns metadata to be saved in the `files` table.
 */
function saveFile({ buffer, originalName, mimeType }) {
  const storedName = `${uuidv4()}${extOf(originalName)}`;
  const fullPath = path.join(UPLOAD_DIR, storedName);
  fs.writeFileSync(fullPath, buffer);
  return {
    original_name: originalName,
    stored_name: storedName,
    mime_type: mimeType,
    size_bytes: buffer.length,
    storage_provider: PROVIDER,
    storage_path: fullPath, // absolute local path today; would be an S3 key later
  };
}

function getFileBuffer(storagePath) {
  return fs.readFileSync(storagePath);
}

function removeFile(storagePath) {
  if (fs.existsSync(storagePath)) fs.unlinkSync(storagePath);
}

module.exports = { saveFile, getFileBuffer, removeFile, UPLOAD_DIR };
