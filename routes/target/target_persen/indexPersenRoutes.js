const express = require("express");
const router = express.Router();
const persenRoutes = require("../../../controllers/target/target_persen/targetPersenController");

router.get("/report-operator", persenRoutes.getReport);
router.get("/report-operatorunder50persen", persenRoutes.getReportEmployeeUnder50);
router.get("/report-operatorunder50persenpermonth", persenRoutes.getReportEmployeeUnderMonth);

module.exports = router;
