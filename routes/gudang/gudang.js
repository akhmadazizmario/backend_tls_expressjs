// routes/gudang.js
const express = require('express');
const router = express.Router();
const controller = require('../../controllers/gudang/gudangController');
const authMiddleware = require('../../middleware/authMiddleware');
const multer = require('multer');

// Konfigurasi multer (upload image)
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/gudang'); // pastikan folder ada
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + '-' + file.originalname);
  }
});
const upload = multer({ storage });

//web
router.get('/gudang/web', controller.getAllGudangWeb);
router.post('/gudang/web', upload.single('gambar'), controller.createGudangWeb);
router.put('/gudang/web/:id', upload.single('gambar'), controller.updateGudangWeb);
router.delete('/gudang/web/:id', controller.deleteGudangWeb);

// Fluter Middleware upload.single('gambar') akan memproses file
router.post('/', authMiddleware, upload.single('gambar'), controller.createGudang); 
router.get('/', controller.getAllGudang);  
//router.put('/:id', authMiddleware, controller.updateGudang);
router.put('/:id', authMiddleware, upload.single('gambar'), controller.updateGudang);
router.delete('/:id', authMiddleware, controller.deleteGudang)

module.exports = router;