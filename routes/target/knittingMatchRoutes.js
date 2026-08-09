const express = require("express");
const router = express.Router();
const officeController = require("../../controllers/target/knittingMatchController");

router.get("/knit-matching", officeController.getKnitMatching);

module.exports = router;
