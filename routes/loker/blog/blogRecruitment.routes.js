const express = require("express");
const router = express.Router();
const controller = require("../../../controllers/loker/blogRecruitment.controller");
const multer = require("multer");

// ===== MULTER CONFIG =====
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "uploads/blog-recruitment");
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + "-" + file.originalname);
  }
});

const upload = multer({ storage });

// ================= ROUTES =================

// WEB (PUBLIC)
router.get("/web", controller.getAllBlogsWeb);
router.get("/web/:id", controller.getBlogById);

// ADMIN / HRD
router.post("/", upload.single("gambar"), controller.createBlog);
router.put("/:id", upload.single("gambar"), controller.updateBlog);
router.delete("/:id", controller.deleteBlog);

// IMPORT EXCEL (OPSIONAL)
router.post(
  "/:id/import-excel",
  upload.single("file"),
  controller.importExcel
);

module.exports = router;
