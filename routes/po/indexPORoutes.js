const express = require("express");
const router = express.Router();
const { getLaporanTerima } = require("../../controllers/po/lapterimaController");

// router.get("/marks", getMarkList);
// GET /api/laporan-terima?beginDate=2026-10-05&endDate=2026-10-05&edateFrom=2026-10&edateTo=2026-12
router.get("/", getLaporanTerima);

module.exports = router;