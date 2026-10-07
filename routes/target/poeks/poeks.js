// const express = require('express');
// const router = express.Router();
// const ppcController = require('../../../controllers/target/po_eks/poeks');
// const ppcViewController = require('../../../controllers/target/po_eks/view_poeksController');

// router.get("/prod8", ppcController.getProd8Data);
// router.get("/prod7", ppcController.getProd7Data);
// router.get("/style", ppcController.getPrefixAndMarkData);
// router.get("/style-update", ppcController.getPrefixAndMarkDataupdate);
// //
// router.get("/kombineddata", ppcViewController.getKombinasiProd);

// router.get("/combined", ppcController.getCombinedKombinasiData);
// router.get("/combined-update", ppcController.getCombinedKombinasiDataupdate);
// router.post("/upsertpo", ppcController.upsertKombinasiSelected);
// router.delete("/upsertpo/row", ppcController.deleteKombinasiByRange);

// module.exports = router;


const express = require('express');
const router = express.Router();
const ppcController = require('../../../controllers/target/po_eks/poeks');
const ppcViewController = require('../../../controllers/target/po_eks/view_poeksController');

// router.get("/prod8", ppcController.getProd8Data);
// router.get("/prod7", ppcController.getProd7Data);
router.get("/style", ppcController.getPrefixAndMarkData);
router.get("/style-update", ppcController.getPrefixAndMarkDataupdate);
//
router.get("/kombineddata", ppcViewController.getKombinasiProd);

router.get("/combined", ppcController.getCombinedKombinasiData);
router.get("/combined-update", ppcController.getCombinedKombinasiDataupdate);
//router.post("/upsertpo", ppcController.upsertKombinasiSelected);
router.post('/upserterp', ppcController.upsertKombinasiErp);
router.post('/upserta1s1', ppcController.upsertA1S1Selected);
router.delete("/upsertpo/row", ppcController.deleteKombinasiByRange);
router.get("/lastinput", ppcController.getLastA1S1Data);

module.exports = router;