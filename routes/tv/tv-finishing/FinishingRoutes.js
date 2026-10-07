const express = require("express");
const router = express.Router();
const tvDisplayController = require("../../../controllers/tv/tv-finishing/TvfinishingController"); // Sesuaikan path controller Anda

router.get("/tv-d", tvDisplayController.getTvDisplayData);

module.exports = router;