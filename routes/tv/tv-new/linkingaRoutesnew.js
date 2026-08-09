const express = require('express');
const router = express.Router();
const controller = require('../../../controllers/tv/tv-new/linkIngAproduksiController');
//linking
const LinkingEmployeunder60persen = require('../../../controllers/tv/tv-new/linking/karyawandibawah60persen');
const SoomsontexEmployeunder60persen = require('../../../controllers/tv/tv-new/sontex/karyawandibawah60persen');
const SulamEmployeunder60persen = require('../../../controllers/tv/tv-new/sulam/karyawandibawah60persen');
const SewingloEmployeunder60persen = require('../../../controllers/tv/tv-new/sewinglo/karyawandibawah60persen');

// GET ALL
router.get("/hasil-produksi", controller.getTargetLinkingDay);
router.get("/hasil-produksi-lo", controller.getTargetSewingLODay);
// router.get("/hasil-produksi-sontex", controller.getTargetSontexDay);
router.get("/hasil-produksi-sulam", controller.getTargetSulamDay);
router.get("/hasil-produksi-sewing", controller.getTargetSewingDay);
router.get("/hasil-linking", controller.getSummaryLinking);
router.get("/summary-linking", controller.getSummaryAllDepartments );
router.get("/hasil-lo", controller.getSummaryLO);
router.get("/hasil-sulam", controller.getSummarySulam);
router.get("/hasil-sontex", controller.getSummarySontex);
router.get("/hasil-sewing", controller.getSummarySewing);
router.get("/hasil-ekspedisi", controller.getExpedisi);

//linking
router.get("/karayawanunder60persen", LinkingEmployeunder60persen.getLinkingWarning );

// soom sontex
router.get("/karayawansontexunder60persen", SoomsontexEmployeunder60persen.getSontexWarning );

// sulam
router.get("/karayawansulamunder60persen", SulamEmployeunder60persen.getSulamWarning );

//sewing lo
router.get("/karayawansewinglounder60persen", SewingloEmployeunder60persen.getSewingloWarning );

module.exports = router;
