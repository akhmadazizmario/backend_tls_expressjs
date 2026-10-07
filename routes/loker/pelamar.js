const express = require('express');
const router = express.Router();
const controller = require('../../controllers/loker/pelamarController');
const path = require('path');
const multer = require('multer');

// Konfigurasi multer untuk upload dokumen tambahan
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads/pelamar");
  },
  filename: (req, file, cb) => {
    try {
      const ext = path.extname(file.originalname);

      // ambil data dari body
      const namaLengkap = req.body.nama_lengkap?.replace(/\s+/g, "_") || "noname";
      const nik = req.body.nik || "nonik";
      const posisi = req.body.posisi?.replace(/\s+/g, "_") || "noposisi";

      // tanggal hari ini (YYYY-MM-DD)
      const today = new Date().toISOString().split("T")[0];

      const filename = `${namaLengkap}-${nik}-${today}-${posisi}${ext}`;
      cb(null, filename);
    } catch (err) {
      cb(err, null);
    }
  },
});
// const upload = multer({ storage });
// Middleware upload dengan limit 5 MB
const fileFilter = (req, file, cb) => {
  const allowedTypes = /pdf/;
  const ext = path.extname(file.originalname).toLowerCase();

  if (allowedTypes.test(ext)) {
    cb(null, true);
  } else {
    cb(new Error("Format file tidak diizinkan. Hanya PDF, JPG, PNG."), false);
  }
};
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter,
})

// Export single pelamar ke PDF
router.get("/export-pdf/:id", controller.exportSinglePelamarPdf);
router.get("/export-excel", controller.exportPelamarExcel);
// Export pelamar yang pernah kerja di TLS -> ZIP (Excel + PDF lamaran tiap orang)
router.get("/export-tls-zip", controller.exportPelamarTlsZip);

// Routes CRUD
router.get('/', controller.getAllPelamar);
router.get('/:id', controller.getPelamarById);
router.post('/', upload.single('dokumen_tambahan'), controller.createPelamar);
router.put('/:id', upload.single('dokumen_tambahan'), controller.updatePelamar);
router.delete('/:id', controller.deletePelamar);
router.delete("/pelamar/mass-delete", controller.deletePelamarMassal);
// Hapus massal berdasarkan status pengalaman kerja di TLS ("Ya" / "Tidak")
router.delete("/pelamar/mass-delete-tls-status", controller.deletePelamarByTlsStatus);

module.exports = router;
