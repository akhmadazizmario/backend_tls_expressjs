const { Gallery } = require('../../models');
const fs = require('fs');
const path = require('path');

/* ================= GET ALL (WEB / ADMIN) ================= */
exports.getAllGallery = async (req, res) => {
  try {
    const data = await Gallery.findAll({
      order: [['id', 'DESC']]
    });

    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

/* ================= GET BY ID ================= */
exports.getGalleryById = async (req, res) => {
  try {
    const data = await Gallery.findByPk(req.params.id);
    if (!data) {
      return res.status(404).json({ message: 'Data tidak ditemukan' });
    }

    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

/* ================= CREATE ================= */
exports.createGallery = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Gambar wajib diupload' });
    }

    const data = await Gallery.create({
      image: req.file.filename
    });

    res.status(201).json({
      message: 'Galeri berhasil ditambahkan',
      data
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

/* ================= DELETE ================= */
exports.deleteGallery = async (req, res) => {
  try {
    const data = await Gallery.findByPk(req.params.id);
    if (!data) {
      return res.status(404).json({ message: 'Data tidak ditemukan' });
    }

    // hapus file fisik
    const filePath = path.join(
      __dirname,
      '../../uploads/gallery',
      data.image
    );

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    await data.destroy();

    res.json({ message: 'Galeri berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

/* ================= GET LIMIT 5 (FOR HOME) ================= */
exports.getGalleryHome = async (req, res) => {
  try {
    const data = await Gallery.findAll({
      order: [['id', 'DESC']],
      limit: 5 // Mengambil hanya 5 data terbaru
    });
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};


exports.updateGallery = async (req, res) => {
  try {
    const gallery = await Gallery.findByPk(req.params.id);
    if (!gallery) return res.status(404).json({ message: "Data tidak ditemukan" });

    if (req.file && gallery.image) {
      const oldPath = path.join(
        __dirname,
        "../../uploads/gallery",
        gallery.image
      );
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }

    await gallery.update({
      image: req.file ? req.file.filename : gallery.image
    });

    res.json({ success: true, data: gallery });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};