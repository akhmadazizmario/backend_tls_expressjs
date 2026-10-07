const express = require('express');
const router = express.Router();
const planningProdController = require('../../../controllers/target/planningppc/Planningprodcontrollerbaru');
// ^ sesuaikan path require di atas dengan lokasi asli controller di project kamu
 
// ---- Halaman CREATE ----
router.get('/source', planningProdController.getSourceItems);
router.get('/teams', planningProdController.getTeams);
router.get('/list', planningProdController.getPlanningList);
router.get('/planned-dates', planningProdController.getPlannedDates);        // BARU - dipakai tab Create
router.get('/detail-days', planningProdController.getPlanningDetailDays);    // BARU - dipakai tab Update
router.get('/capacity-detail', planningProdController.getCapacityDetail);
// ---- Laporan PPC ----
router.get('/report-plan', planningProdController.getReportPlanPpc);
router.get('/team-target', planningProdController.getTeamTarget);

// ---- Master Team Target ----
router.post('/team-target', planningProdController.createTeamTarget);         // [BARU] Tambah tim target
router.put('/team-target', planningProdController.updateTeamTarget);          // [BARU] Update tim target
router.delete('/team-target/:id', planningProdController.deleteTeamTarget);
 
router.post('/create', planningProdController.createPlanning);               // BARU - gantikan /upsert
router.post('/update', planningProdController.updatePlanning);               // BARU - gantikan /upsert
router.post('/delete-dates', planningProdController.deletePlanningDates);    // BARU
router.post('/delete', planningProdController.deletePlanning);

 
module.exports = router;