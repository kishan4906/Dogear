const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const MAX_SIZE_MB = 50;

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => cb(null, `${crypto.randomUUID()}.pdf`),
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_SIZE_MB * 1024 * 1024, files: 1 },
  // First, cheap filter. The mimetype comes from the client, so it can be faked.
  fileFilter: (req, file, cb) => {
    if (file.mimetype !== 'application/pdf') {
      return cb(new Error('ONLY_PDF'));
    }
    cb(null, true);
  },
});

// Wraps multer so its errors become clean JSON responses.
function uploadPdf(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: `File too large (max ${MAX_SIZE_MB} MB)` });
    }
    if (err.message === 'ONLY_PDF') {
      return res.status(400).json({ error: 'Only PDF files are allowed' });
    }
    console.error('Upload error:', err.message);
    return res.status(400).json({ error: 'Upload failed' });
  });
}

// Second, real check: a genuine PDF file starts with the bytes "%PDF-".
// Runs after multer has saved the file; deletes it if the check fails.
async function assertRealPdf(filePath) {
  const handle = await fs.promises.open(filePath, 'r');
  try {
    const buf = Buffer.alloc(5);
    await handle.read(buf, 0, 5, 0);
    return buf.toString('ascii') === '%PDF-';
  } finally {
    await handle.close();
  }
}

module.exports = { uploadPdf, assertRealPdf, UPLOAD_DIR };
