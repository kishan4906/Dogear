const mongoose = require('mongoose');

const bookSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true },
    originalName: { type: String, required: true },
    // Random name on disk. We never use the user's filename for storage.
    storedName: { type: String, required: true },
    fileSize: { type: Number, required: true },
    // Filled in by the frontend once PDF.js has loaded the document.
    pageCount: { type: Number, default: null },
    // Where the user stopped reading (1-based page number).
    lastPage: { type: Number, default: 1 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Book', bookSchema);
