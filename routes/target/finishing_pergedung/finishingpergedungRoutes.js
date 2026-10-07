const express = require("express");
const router = express.Router();
const finishingpergedungRoutes = require("../../../controllers/target/linking_pergedung/finishingpergedungController");
// controller akum perdept
const finishingAkumpergedungRoutes = require("../../../controllers/target/linking_pergedung/finishingakumperdeptController");

router.get("/finishing_pergedung", finishingpergedungRoutes.getReceiveData);
router.get("/summary-line", finishingpergedungRoutes.getSummaryLine);

router.get("/pelengkap-lainlain", finishingpergedungRoutes.getLainLainData);

// PELENGKAP PO LINKING
router.get("/pelengkap", finishingpergedungRoutes.getPelengkap);
router.get("/pelengkap/referensi-gedung", finishingpergedungRoutes.getGedungReferensi);
router.get("/pelengkap/historis-gedung", finishingpergedungRoutes.getGedungHistoris);
router.post("/pelengkap/upsert", finishingpergedungRoutes.upsertPelengkap);
router.post("/pelengkap/upsertmassal", finishingpergedungRoutes.upsertPelengkapMassal);
router.delete("/pelengkap/:xMark", finishingpergedungRoutes.deletePelengkap);

// TOMBOL SYNKRON PERGEDUNG
router.post("/pelengkap/auto-sync", finishingpergedungRoutes.manualUpsertPelengkap);

// LINKING P 
router.get("/pelengkap-turun", finishingpergedungRoutes.getPelengkapTurun);
router.get("/pelengkap-turunakum", finishingpergedungRoutes.getPelengkapTurunAkumulasi);
router.post("/pelengkap-turun/savemasal", finishingpergedungRoutes.upsertPelengkapTurunBulk);
router.post("/pelengkap-turun/sync-range", finishingpergedungRoutes.syncPelengkapRange);
router.post("/pelengkap-turun/upsert", finishingpergedungRoutes.upsertPelengkapTurun);
router.delete("/pelengkap-turun/:id", finishingpergedungRoutes.deletePelengkapTurun);

// SOOM
router.get("/pelengkap-turunsoom", finishingpergedungRoutes.getPelengkapTurunSoom);
router.get("/pelengkap-turunsoomakum", finishingpergedungRoutes.getPelengkapTurunSoomAkumulasi);
router.post("/pelengkap-turunsoom/savemasal", finishingpergedungRoutes.upsertPelengkapTurunSoomBulk);
router.post("/pelengkap-turunsoom/sync-range", finishingpergedungRoutes.syncPelengkapRangeSoom);
router.post("/pelengkap-turunsoom/upsert", finishingpergedungRoutes.upsertPelengkapTurunSoom);
router.delete("/pelengkap-turunsoom/:id", finishingpergedungRoutes.deletePelengkapTurunSoom);

// LAIN LAIN
router.get("/pelengkap-turunlainlain", finishingpergedungRoutes.getPelengkapTurunLainLain);
router.post("/pelengkap-turunlainlain/upsert", finishingpergedungRoutes.upsertPelengkapTurunLainLain);
router.delete("/pelengkap-turunlainlain/:id", finishingpergedungRoutes.deletePelengkapTurunLainLain);

// TAMBAHAN plan linking di finishing
// router.get("/list", finishingpergedungRoutes.getDataLK);
// router.post("/upsert", finishingpergedungRoutes.upsertDataLK);
// router.post("/upsert-batch", finishingpergedungRoutes.upsertBatchDataLK);
// router.delete("/delete/:xMark", finishingpergedungRoutes.deleteDataLK);
// router.post("/sync", finishingpergedungRoutes.syncDataLK);
router.get("/xmark-list", finishingpergedungRoutes.getXMarkMasterList);
router.get("/list", finishingpergedungRoutes.getDataLK);
router.get("/list-kirim", finishingpergedungRoutes.getDataKR);
router.post("/upsert", finishingpergedungRoutes.upsertDataLK);
router.post("/upsert-kirim", finishingpergedungRoutes.upsertDataKR);
router.post("/upsert-batch", finishingpergedungRoutes.upsertBatchDataLK);
router.post("/upsert-batch-kirim", finishingpergedungRoutes.upsertBatchDataKR);
router.delete("/delete/:xMark", finishingpergedungRoutes.deleteDataLK);
router.delete("/delete/:xMark/:tanggal", finishingpergedungRoutes.deleteDataLK);
router.delete("/delete-kirim/:xMark", finishingpergedungRoutes.deleteDataKR);
router.delete("/delete-kirim/:xMark/:tanggal", finishingpergedungRoutes.deleteDataKR);
router.post("/sync", finishingpergedungRoutes.syncDataLK);

//akum perdept
router.get("/pelengkap-akumperdept", finishingAkumpergedungRoutes.getPelengkapAkumPerDept);
router.get("/pelengkap-akumperdept/total-history", finishingAkumpergedungRoutes.getPelengkapAkumTotalHistory);
router.get("/pelengkap-turunlainlainhasilhariini", finishingAkumpergedungRoutes.getPelengkapTurunLainLainHariIni);
router.get("/pelengkap-turunlainlainhasilakum", finishingAkumpergedungRoutes.getPelengkapTurunLainLainAkum);
router.get("/tampilan-akumperdept", finishingAkumpergedungRoutes.getPelengkapAkumDetailDates);
router.post("/pelengkap-akumperdept/upsert", finishingAkumpergedungRoutes.upsertPelengkapAkumPerDept);
// Sesuaikan dengan file router kamu, pastikan parameternya adalah :id
router.delete("/pelengkap-akumperdept/delete/:id", finishingAkumpergedungRoutes.deletePelengkapAkumPerDept);

// akum bantuan
router.get("/akumulasi-gedung-dept", finishingpergedungRoutes.getAkumulasiPerGedungDept);

module.exports = router;
