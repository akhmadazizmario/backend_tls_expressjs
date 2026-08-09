const express = require("express");
const router = express.Router();
const ctrl = require("../controllers/barangITController");
const authMiddleware = require('../middleware/authMiddleware');

// Lihat daftar barang (semua boleh lihat — kalau mau khusus web, atur di frontend)
router.get("/", ctrl.getAll);

// CRUD khusus IT
router.post("/", ctrl.create);
router.put("/:id", ctrl.update);
router.delete("/:id", ctrl.remove);

module.exports = router;
