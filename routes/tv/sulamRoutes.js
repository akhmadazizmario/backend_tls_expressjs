const express = require('express');
const router = express.Router();
const controller = require('../../controllers/tv/SulamController');

// GET ALL
router.get("/summary", controller.getSummary);
router.get("/top5", controller.getTop5);
router.get("/bottom5", controller.getBottom5);
router.get("/last5days", controller.getLast5DaysFinish);
router.get("/summary-lines", controller.getSummaryAllLines);



module.exports = router;
