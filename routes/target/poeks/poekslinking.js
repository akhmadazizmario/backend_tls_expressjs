const express = require('express');
const router = express.Router();
const ppclinkingController = require('../../../controllers/target/po_eks/view_poekslinking');
const ppclinkingViewController = require('../../../controllers/target/po_eks/po_linking');

router.get("/style", ppclinkingViewController.getPrefixAndMarkDatalinking);
//
router.get("/kombineddata", ppclinkingController.getKombinasiProdlinking);

router.get("/combined", ppclinkingViewController.getCombinedKombinasiDatalinking);
router.post("/upsertpo", ppclinkingViewController.upsertKombinasiSelectedlinking);
router.delete("/upsertpo/row", ppclinkingViewController.deleteKombinasiByRangelinking);

module.exports = router;
