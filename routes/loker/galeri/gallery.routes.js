const express = require('express');
const router = express.Router();
const controller = require('../../../controllers/loker/gallery.controller');
const multer = require('multer');
const path = require('path');

/* ===== MULTER CONFIG ===== */
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/gallery');
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + '-' + file.originalname);
  }
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/jpg', 'image/webp'];
    if (!allowed.includes(file.mimetype)) {
      cb(new Error('Format gambar tidak valid'), false);
    } else {
      cb(null, true);
    }
  }
});

/* ================= ROUTES ================= */
router.get('/web', controller.getGalleryHome);
// WEB / PUBLIC
router.get('/', controller.getAllGallery);
router.get('/:id', controller.getGalleryById);

// ADMIN
router.post('/', upload.single('image'), controller.createGallery);
router.put("/:id", upload.single("image"), controller.updateGallery);
router.delete('/:id', controller.deleteGallery);

module.exports = router;
