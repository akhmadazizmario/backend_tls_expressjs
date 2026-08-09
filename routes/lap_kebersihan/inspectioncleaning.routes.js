const express = require('express');
const router = express.Router();
const controller = require('../../controllers/lap_kebersihan/inspectioncleaning.controller');
const multer = require('multer');
const path = require('path');

// ============================
// MULTER CONFIG
// ============================
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/inspection');
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname);
    const filename =
      Date.now() + '-' + file.originalname.replace(/\s+/g, '_');
    cb(null, filename);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: function (req, file, cb) {
    const allowedTypes = /jpeg|jpg|png|gif/;
    const ext = path.extname(file.originalname).toLowerCase();

    if (allowedTypes.test(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Hanya file gambar (jpg, jpeg, png, gif)'));
    }
  }
});

// ============================
// USER CREATE REPORT
// ============================
router.post('/', upload.array('photos', 10), controller.createReport);

// ============================
// ADMIN
// ============================
router.get('/export', controller.exportExcel);
router.get('/', controller.getAllReports);
router.get('/:id', controller.getReportDetail);
router.delete('/:id', controller.deleteReport);

module.exports = router;




// const express = require('express');
// const router = express.Router();
// const controller = require('../../controllers/lap_kebersihan/inspectioncleaning.controller');

// // USER
// router.post('/', controller.createReport);

// // ADMIN
// router.get('/export', controller.exportExcel);   // ⬅ pindah ke atas
// router.get('/', controller.getAllReports);
// router.get('/:id', controller.getReportDetail);
// router.delete('/:id', controller.deleteReport);

// module.exports = router;