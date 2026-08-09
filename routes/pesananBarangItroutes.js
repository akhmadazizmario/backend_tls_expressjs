const express = require("express");
const router = express.Router();
const ctrl = require("../controllers/pesananBarangItcontroller");
const authMiddleware = require('../middleware/authMiddleware');


// ... (imports di atas) ...

router.get("/export/pdf", ctrl.generatePesananPdf);
router.get("/export/excel", ctrl.generatePesananExcel);
router.get("/getriwayat", ctrl.getPesananReport);

// ... (route lainnya) ...

// semua user bisa akses list pesanan (bisa difilter by user_id/status lewat query)
router.get("/", authMiddleware, ctrl.getAll);

// semua user bisa create pesanan
router.post("/", authMiddleware, ctrl.create);

// update status: owner boleh 'selesai'/'dibatalkan', IT boleh set status lain juga
router.put("/:id", authMiddleware, ctrl.update);

module.exports = router;
