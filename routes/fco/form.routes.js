const express = require("express");
const router = express.Router();
const formController = require("../../controllers/fco/form.controller");

// LIST FORM (INI YANG KURANG)
router.get("/", formController.getForms);
router.get("/:id", formController.getFormDetail);
// hasil survey
router.get("/:id/result", formController.getResult);

router.get('/:id/export-excel', formController.exportResultExcel);


// create form
router.post("/", formController.createForm);

// submit jawaban
router.post("/:id/submit", formController.submitForm);

router.delete("/:id", formController.deleteForm);


module.exports = router;
