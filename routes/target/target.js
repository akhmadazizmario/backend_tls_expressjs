const express = require("express");
const router = express.Router();
const targetController = require("../../controllers/target/targetController");


// Endpoint baru
router.get("/linking-scanbarcode", targetController.getIssueLinking);
// Endpoint baru
router.get("/po-laporantarget", targetController.getTargetPenerimaanPO);
router.get("/linking-scanbarcode-canceli", targetController.getCancelLinking);
router.get("/linking-scanbarcode-receive", targetController.getTargetReceiveLinkingSontek);
router.get("/linking-scanbarcode-transfer", targetController.getTargetTransferTLSI);
router.get("/finishing", targetController.getTargetFinishing);
router.get("/export-excel", targetController.exportTargetExcel); // ⬅️ route baru
router.get("/piece-transfer", targetController.getQtyRemoveData); // ⬅️ route baru
router.get("/getprod4a", targetController.getProd004A);
router.get("/", targetController.getTargetData);

module.exports = router;
