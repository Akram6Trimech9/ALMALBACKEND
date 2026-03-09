const multer  = require('multer');
const path    = require('path');
const fs      = require('fs');
const { v4: uuid } = require('uuid');

const UPLOAD_DIR = path.join(__dirname, '..', 'public', 'uploads', 'products');

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename:    (_req, file, cb) => {
    const ext      = path.extname(file.originalname).toLowerCase();
    const filename = `${uuid()}${ext}`;
    cb(null, filename);
  },
});

const fileFilter = (_req, file, cb) => {
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  allowed.includes(file.mimetype)
    ? cb(null, true)
    : cb(new Error('Only JPEG, PNG, WebP and GIF images are allowed'), false);
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 20 * 1024 * 1024, // 20 MB per file
    files:    10,
  },
});

/**
 * Wraps multer so that MulterError (e.g. FILE_TOO_LARGE) is forwarded
 * as a proper 400 JSON response instead of crashing the request.
 *
 * Usage in routes:
 *   router.post('/', uploadImages('images'), yourController);
 */
const uploadImages = (fieldName = 'images') => (req, res, next) => {
  upload.array(fieldName, 10)(req, res, (err) => {
    if (!err) return next();

    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ message: 'Each image must be 20 MB or less.' });
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({ message: 'You can upload a maximum of 10 images.' });
    }
    if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({ message: `Unexpected field: ${err.field}` });
    }

    // fileFilter rejection or any other error
    return res.status(400).json({ message: err.message || 'Upload failed.' });
  });
};

module.exports = { upload, uploadImages };