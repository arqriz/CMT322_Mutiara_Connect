// Optional photo upload: one JPG or PNG, 5 MB or less, stored under a random name.
// Type is checked twice: the declared type before saving, and the real file signature after saving.
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png' };

const uploader = multer({
  storage: multer.diskStorage({
    destination: function (req, file, cb) { cb(null, UPLOAD_DIR); },
    filename: function (req, file, cb) { cb(null, crypto.randomUUID() + (EXT[file.mimetype] || '')); }
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 10 },
  fileFilter: function (req, file, cb) {
    if (!EXT[file.mimetype]) { const e = new Error('Choose a JPG or PNG image.'); e.code = 'BAD_FILE_TYPE'; return cb(e); }
    cb(null, true);
  }
}).single('photo');

function looksLikeImage(file) {
  const fd = fs.openSync(file, 'r');
  const buf = Buffer.alloc(8);
  fs.readSync(fd, buf, 0, 8, 0);
  fs.closeSync(fd);
  const jpg = buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF;
  const png = buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]));
  return jpg || png;
}

function upload(req, res, next) {
  uploader(req, res, function (err) {
    if (err) {
      const message = err.code === 'LIMIT_FILE_SIZE' ? 'Choose a JPG or PNG image of 5 MB or less.' : err.code === 'BAD_FILE_TYPE' ? err.message : 'The upload could not be read.';
      return res.status(400).json({ error: 'validation', message: message, fields: { photo: message } });
    }
    if (req.file && !looksLikeImage(req.file.path)) {
      fs.unlink(req.file.path, function () {});
      return res.status(400).json({ error: 'validation', message: 'Choose a JPG or PNG image.', fields: { photo: 'Choose a JPG or PNG image.' } });
    }
    next();
  });
}

module.exports = { upload, UPLOAD_DIR };
