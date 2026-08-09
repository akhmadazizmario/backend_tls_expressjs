const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const filepkbController = require('../../controllers/pkbfile/filepkbController');

// 🗂️ Konfigurasi multer untuk upload
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/filepkb'); // pastikan folder ada
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + '-' + file.originalname);
  }
});

const upload = multer({ storage });

// Routes
router.get('/', filepkbController.getAllFiles);
router.post('/', upload.single('file'), filepkbController.uploadFile);
router.put('/:id', upload.single('file'), filepkbController.updateFile);
router.delete('/:id', filepkbController.deleteFile);

module.exports = router;
