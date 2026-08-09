const express = require("express");
const router = express.Router();
const linkingpergedungRoutes = require("../../../controllers/target/linking_pergedung/linkingpergedungController");

router.get("/linking_pergedung", linkingpergedungRoutes.getReceiveData);
router.get("/summary-line", linkingpergedungRoutes.getSummaryLine);
// 1. Ambil data dari tabel pelengkappolinking
router.get("/pelengkap", linkingpergedungRoutes.getPelengkap);
router.get("/pelengkapview", linkingpergedungRoutes.getPelengkapview);
// 2. Simpan atau Update data (Upsert)
router.post("/pelengkap/upsert", linkingpergedungRoutes.upsertPelengkap);
//
router.post("/pelengkap/upsertmassal", linkingpergedungRoutes.upsertPelengkapMassal);
// 3. Hapus data berdasarkan xMark
router.delete("/pelengkap/:xMark", linkingpergedungRoutes.deletePelengkap);


router.post("/pelengkap/auto-trigger", linkingpergedungRoutes.manualTriggerPelengkap);


module.exports = router;
