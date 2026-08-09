const express = require("express");
const router = express.Router();
const pkbDownloadController = require("../../controllers/pkbfile/pkbDownloadController");

// export excel
router.get("/export", pkbDownloadController.exportExcel);
router.get("/filter", pkbDownloadController.getVisitorCount);

// GET semua data
router.get("/", pkbDownloadController.getAll);

// GET berdasarkan ID
router.get("/:id", pkbDownloadController.getById);

// POST tambah data
router.post("/", pkbDownloadController.create);
router.post("/validate-nik", pkbDownloadController.validateNik);

// PUT update data
router.put("/:id", pkbDownloadController.update);

// DELETE data
router.delete("/:id", pkbDownloadController.delete);

module.exports = router;
