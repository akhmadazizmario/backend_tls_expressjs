const express = require("express");
const router = express.Router();
const laporanPOLinkingController = require("../../controllers/po/lapPOLKController");

// Method GET untuk menarik data utama laporan PO Linking
router.get("/", laporanPOLinkingController.getLaporanPOLinking);
router.post("/laporan-po-linking/ai", laporanPOLinkingController.askAI);

module.exports = router;