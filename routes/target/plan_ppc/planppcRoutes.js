const express = require('express');
const router = express.Router();
const ppcController = require('../../../controllers/target/planningppc/planningController');
const ppcLinkingController = require('../../../controllers/target/planningppc/planningLinkingController');

// =========================================================
// EXISTING ROUTES
// =========================================================
router.get("/view-target", ppcController.getTargetPlan);
router.get("/view-target2", ppcController.viewTarget);
router.get("/view-targetorder", ppcController.viewTargetOrderqty);

// ppc linking
router.get("/view-target-linking", ppcLinkingController.getTargetPlan1);
router.get("/view-target2-linking", ppcLinkingController.viewTarget1);
router.post("/sync-target", ppcController.triggerSyncTargetPlan);
router.post("/update-target", ppcController.updateQty);

// ppc linking
router.post("/update-target-linking", ppcLinkingController.updateQty1);

// =========================================================
// NEW ROUTES: Master Target Team (plan_ppc_tlsi_target_jmlh_target)
// =========================================================
router.get("/team-target", ppcController.getTeamTarget);             // View/Get All/Filter
router.get("/team-target-hasilprimarykurangkirim", ppcController.getAkumLinkingMinusKirim);
router.post("/team-target", ppcController.createTeamTarget);          // Create Baru
router.put("/team-target", ppcController.updateTeamTarget);           // Update Data
router.delete("/team-target/:id", ppcController.deleteTeamTarget); // Delete Data


// router.get("/target_fs", ppcController.getTargetPlanPPC);

module.exports = router;