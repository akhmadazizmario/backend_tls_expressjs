const express = require("express");
const router = express.Router();
const { getSummaryTolakanDanPerbaikan } = require("../../../controllers/target/retur_panel/indexController");

// Endpoint GET untuk mengambil summary
// Akses: GET /api/summary/tolakan-perbaikan?filterDate=2026-08-03
router.get("/", getSummaryTolakanDanPerbaikan);

module.exports = router;