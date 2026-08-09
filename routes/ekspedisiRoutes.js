const express = require('express');
const router = express.Router();
const ekspedisiController = require('../controllers/ekspedisiController');

// GET /api/ekspedisi/report
router.get("/report", ekspedisiController.getReport);
router.get("/daily-output-total", ekspedisiController.getDailyOutputTotal);

module.exports = router;
