const express = require('express');
const router = express.Router();
//linking
const controller = require('../../../controllers/tv/tvbaru/linking/targetper3jam');
const controller2 = require('../../../controllers/tv/tvbaru/sulam/targetper3jam');
const controller3 = require('../../../controllers/tv/tvbaru/sontex/targetper3jam');
const controller4 = require('../../../controllers/tv/tvbaru/sewinglo/targetper3jam');
const controller5 = require('../../../controllers/tv/tvbaru/office/officetvController');

// GET ALL
router.get("/target3jam-linking", controller.getLinkingReport);
router.get("/under50linking", controller.getLinkingWarning);
router.get("/linkingreport", controller.getLinkingReport2);

// Sontex
router.get("/target3jam-sontex", controller3.getSontexReport);
router.get("/under50sontex", controller3.getSontexWarning);
router.get("/sontexreport", controller3.getSontexReport2);

// Sulam
router.get("/target3jam-sulam", controller2.getSulamReport);
router.get("/under50sulam", controller2.getSulamWarning);
router.get("/sulamreport", controller2.getSulamReport2);

// Sewinglo
router.get("/target3jam-sewinglo", controller4.getSewingloReport);
router.get("/under50sewinglo", controller4.getSewingloWarning);
router.get("/sewingloreport", controller4.getSewingloReport2);

// office
router.get("/officereportlinking", controller5.getLinkingWarningoffice);
router.get("/officereportsontex", controller5.getSontexWarningoffice);
// Daftarkan ke router Anda
router.get("/officereport-slide2", controller5.getSlide2Warningoffice);

module.exports = router;
