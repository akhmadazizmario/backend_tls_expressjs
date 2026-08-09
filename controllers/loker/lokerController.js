const { Loker } = require('../../models');
// controllers/lokerController.js NUXT JS
const { Op } = require("sequelize");
const dayjs = require("dayjs");
const fs = require("fs");
const path = require("path");

// GET all loker
exports.getAllLoker = async (req, res) => {
  try {
    //const loker = await Loker.findAll();
    const loker = await Loker.findAll({
      order: [['createdAt', 'DESC']] // ⬅ terbaru muncul paling atas
    });
    res.status(200).json(loker);
  } catch (error) {
    res.status(500).json({ message: 'Gagal mengambil data loker', error: error.message });
  }
};

// controllers/lokerController.js NUXT JS
exports.getAllLokerNuxt = async (req, res) => {
  try {
    const loker = await Loker.findAll();
    res.status(200).json(loker);
  } catch (error) {
    res.status(500).json({ 
      message: 'Gagal mengambil data loker', 
      error: error.message 
    });
  }
};


// CREATE loker
exports.createLoker = async (req, res) => {
  try {
    const { 
      posisi, 
      jenjang_pendidikan, 
      gender_target, // 👈 'Laki-laki', 'Perempuan', 'Semua'
      tanggal_mulai_loker, 
      tanggal_selesai_loker, 
      deskripsi, 
      status 
    } = req.body;

    const gambar_loker = req.file ? `/uploads/loker/${req.file.filename}` : null;

    const newLoker = await Loker.create({
      posisi,
      jenjang_pendidikan,
      gender_target: gender_target || 'Semua', // Default 'Semua' jika kosong
      gambar_loker,
      tanggal_mulai_loker,
      tanggal_selesai_loker,
      deskripsi,
      status
    });

    res.status(201).json(newLoker);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Gagal membuat loker', error: error.message });
  }
};

// UPDATE loker
exports.updateLoker = async (req, res) => {
  try {
    const { id } = req.params;
    const { 
      posisi, 
      jenjang_pendidikan, 
      gender_target, 
      tanggal_mulai_loker, 
      tanggal_selesai_loker, 
      deskripsi, 
      status 
    } = req.body;

    const loker = await Loker.findByPk(id);
    if (!loker) return res.status(404).json({ message: 'Loker tidak ditemukan' });

    let gambar_loker = loker.gambar_loker;
    if (req.file) {
      if (loker.gambar_loker) {
        const oldPath = path.join(__dirname, "..", "..", loker.gambar_loker.replace(/^\//, "")); 
        if (fs.existsSync(oldPath)) {
          fs.unlinkSync(oldPath);
        }
      }
      gambar_loker = `/uploads/loker/${req.file.filename}`;
    }

    await loker.update({
      posisi,
      jenjang_pendidikan,
      gender_target,
      gambar_loker,
      tanggal_mulai_loker,
      tanggal_selesai_loker,
      deskripsi,
      status
    });

    res.status(200).json(loker);
  } catch (error) {
    res.status(500).json({ message: 'Gagal mengupdate loker', error: error.message });
  }
};

// DELETE loker
exports.deleteLoker = async (req, res) => {
  try {
    const { id } = req.params;
    const loker = await Loker.findByPk(id);

    if (!loker) {
      return res.status(404).json({ message: 'Loker tidak ditemukan' });
    }

    // ✅ Hapus file gambar jika ada
    if (loker.gambar_loker) {
      try {
        // Buat path absolut ke file di server
        const filePath = path.join(__dirname, '..', '..', loker.gambar_loker.replace(/^\//, ''));

        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
          console.log(`🗑️ File gambar dihapus: ${filePath}`);
        }
      } catch (err) {
        console.warn('⚠️ Gagal menghapus file gambar_loker:', err.message);
      }
    }

    // ✅ Hapus record dari database
    await loker.destroy();

    res.status(200).json({ message: 'Loker dan file gambar berhasil dihapus' });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: 'Gagal menghapus loker',
      error: error.message,
    });
  }
};

// GET loker by ID untuk Nuxt
exports.getLokerById = async (req, res) => {
  try {
    const { id } = req.params
    const loker = await Loker.findByPk(id)
    if (!loker) return res.status(404).json({ message: 'Loker tidak ditemukan' })

    res.status(200).json(loker)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Gagal mengambil data loker', error: error.message })
  }
}
