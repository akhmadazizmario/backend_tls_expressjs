const express = require('express');
const router = express.Router();
const controller = require('../../controllers/loker/lokerController');
const multer = require('multer');

// Konfigurasi multer (upload image)
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/loker'); // pastikan folder 'uploads/loker' sudah dibuat
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + '-' + file.originalname);
  }
});
const upload = multer({ storage });

router.get('/bagian', controller.getAllLokerNuxt);

// CRUD Loker
router.get('/', controller.getAllLoker);
router.post('/', upload.single('gambar_loker'), controller.createLoker);
router.put('/:id', upload.single('gambar_loker'), controller.updateLoker);
router.get('/:id', controller.getLokerById)
router.delete('/:id', controller.deleteLoker);

module.exports = router;
