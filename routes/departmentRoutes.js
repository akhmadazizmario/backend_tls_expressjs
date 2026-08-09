// routes/departmentRoutes.js
const express = require("express");
const router = express.Router();
const departmentController = require("../controllers/departmentController");

// Ambil semua department
router.get("/", departmentController.getAll);

// Tambah department
router.post("/", departmentController.create);

module.exports = router;
