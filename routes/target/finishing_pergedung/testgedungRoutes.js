const express = require("express");
const router = express.Router();
const controller = require("../../../controllers/target/linking_pergedung/testgedungController");

router.get("/test-gedung", controller.getLatestFinishingData);
router.post("/test-gedung", controller.upsertPelengkapPOFinishingGedung);

module.exports = router;
