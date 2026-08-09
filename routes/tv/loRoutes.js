const express = require('express');
const router = express.Router();
const lo = require('../../controllers/tv/LoController');

router.get("/summary", lo.getSummary);
router.get("/top5", lo.getTop5);
router.get("/bottom5", lo.getBottom5);
router.get("/last5days", lo.getLast5DaysFinish);
router.get("/summary-lines", lo.getSummaryAllLines);

module.exports = router;
