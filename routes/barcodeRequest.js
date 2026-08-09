const express = require('express');
const router = express.Router();
const controller = require('../controllers/barcodeRequestController');
const authMiddleware = require('../middleware/authMiddleware');
const { auth } = require('firebase-admin');
const multer = require('multer');
const path = require('path');


// Konfigurasi multer untuk upload gambar Barcode Request
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/barcoderequest'); // folder upload
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname);
    const filename = Date.now() + '-' + file.originalname.replace(/\s+/g, '_');
    cb(null, filename);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // maksimal 5 MB
  fileFilter: function (req, file, cb) {
    const allowedTypes = /jpeg|jpg|png|gif/;
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowedTypes.test(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Hanya file gambar yang diizinkan (jpg, jpeg, png, gif)'));
    }
  },
});


// GET all
router.get('/', authMiddleware, controller.getAll);

// CREATE
router.post('/', authMiddleware, upload.single('gambar'), controller.create);

// UPDATE
router.put('/:id', upload.single('gambar'), authMiddleware, controller.update);

// DELETE
router.delete('/:id', authMiddleware, controller.delete);


// === WEB API ===
router.get('/web', controller.getAllWeb);
router.post('/web', upload.single('gambar'), controller.createWeb);
router.put('/web/:id', upload.single('gambar'), controller.updateWeb);
router.delete('/web/:id', controller.deleteWeb);

module.exports = router;
