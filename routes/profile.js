const express = require("express");
const router = express.Router();
const multer = require("multer");
const path = require("path");
const { User } = require("../models");

// setup multer untuk upload file profil
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads/profil"); // folder penyimpanan
  },
  filename: (req, file, cb) => {
    cb(
      null,
      Date.now() + "-" + Math.round(Math.random() * 1e9) + path.extname(file.originalname)
    );
  },
});

const upload = multer({ storage });

// GET profil by id
router.get("/:id", async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ message: "User tidak ditemukan" });

    res.json(user);
  } catch (err) {
    console.error("Get profil error:", err);
    res.status(500).json({ error: err.message });
  }
});

// UPDATE profil
// ... (kode di atas tetap sama)

// UPDATE profil
router.put("/update-profil/:id", upload.single("image"), async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ message: "User tidak ditemukan" });

    // Tambahkan password di sini
    const { name, email, phone, nopegawai, dept, jabatan, password } = req.body;

    let updateData = { name, email, phone, nopegawai, dept, jabatan };

    if (req.file) {
      updateData.image = `uploads/profil/${req.file.filename}`;
    }

    // Hanya tambahkan password ke updateData jika tidak kosong
    if (password) {
      updateData.password = password;
    }

    await user.update(updateData);

    res.json({ message: "Profil berhasil diperbarui", user });
  } catch (err) {
    console.error("Update profil error:", err);
    res.status(500).json({ error: err.message, stack: err.stack });
  }
});


module.exports = router;
