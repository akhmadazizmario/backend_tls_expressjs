const express = require("express");
const router = express.Router();
const controller = require("../../controllers/target/testLiningController");


router.get("/prod-test-lining", controller.getProdTestLining);
router.get("/xpo/search", controller.searchXPO);


module.exports = router;
