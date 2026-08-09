const express = require('express');
const router = express.Router();
const complainBuildingController = require('../controllers/complainBuildingController');
const multer = require('multer');
const authMiddleware = require('../middleware/authMiddleware');

// Konfigurasi multer (upload image)
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/building'); // pastikan folder ada
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + '-' + file.originalname);
  }
});
const upload = multer({ storage });

// ================== ROUTES ==================

// ambil data (dipakai DataTable ajax)
router.get('/building', complainBuildingController.getBuildingReport);
// generate PDF (query params: from, to) -> returns { url }
router.get('/building/pdf', complainBuildingController.generateBuildingPdf);
// generate Excel (query params: from, to) -> returns { url }
router.get('/building/excel', complainBuildingController.generateBuildingExcel);

// pelapor buat laporan
router.post('/', upload.single('image1'), authMiddleware, complainBuildingController.create);

// pelapor edit laporan
router.put('/:id/reporter', upload.single('image1'), authMiddleware, complainBuildingController.updateByReporter);

// pekerja update bukti (image2)
router.put('/:id/worker', upload.single('image2'), authMiddleware, complainBuildingController.updateByWorker);

// get all complain
router.get('/', complainBuildingController.list);

// delete complain
router.delete('/:id', authMiddleware, complainBuildingController.delete);

// RUTE BARU: Pekerja mengambil komplain
router.put('/:id/take', authMiddleware, complainBuildingController.takeComplain);
router.put('/:id/status', authMiddleware, complainBuildingController.updateStatusByReporter);

module.exports = router;
