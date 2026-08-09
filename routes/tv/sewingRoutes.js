const express = require('express');
const router = express.Router();
const sewing = require('../../controllers/tv/SewingController');

router.get("/summary", sewing.getSummary1);
router.get("/top5", sewing.getTop51);
router.get("/bottom5", sewing.getBottom51);
router.get("/last5days", sewing.getLast5DaysFinish1);
router.get("/summary-lines", sewing.getSummaryAllLines1);

module.exports = router;
