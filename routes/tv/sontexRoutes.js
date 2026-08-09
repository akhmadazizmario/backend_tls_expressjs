const express = require('express');
const router = express.Router();
const controller = require('../../controllers/tv/SontextvController');

// GET ALL
router.get('/getlast5', controller.getLast5DaysFinish);
router.get("/summary-all-lines", controller.getSummaryAllLines);
router.get("/summary", controller.getSummary);

// new
router.get('/top5', controller.getTop5);
router.get('/bottom5', controller.getBottom5);

router.get('/', controller.getSontexQty);



module.exports = router;
