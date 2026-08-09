const fs = require('fs');
const path = require('path');
const { Filedownloadpkb } = require('../../models');

// 📋 GET semua file PKB
exports.getAllFiles = async (req, res) => {
  try {
    const files = await Filedownloadpkb.findAll({
      order: [['createdAt', 'DESC']],
    });
    res.status(200).json(files);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Gagal mengambil daftar file PKB.' });
  }
};

// 📤 POST upload file PKB (admin)
exports.uploadFile = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Tidak ada file yang diupload.' });
    }

    const filename = req.file ? `/uploads/filepkb/${req.file.filename}` : null;

    // Simpan ke database
    await Filedownloadpkb.create({ file: filename });

    res.status(201).json({
      message: 'File PKB berhasil diupload.',
      file: filename,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Gagal upload file PKB.' });
  }
};

// ✏️ PUT / UPDATE file PKB berdasarkan ID
exports.updateFile = async (req, res) => {
  try {
    const { id } = req.params;

    const fileRecord = await Filedownloadpkb.findByPk(id);
    if (!fileRecord) {
      return res.status(404).json({ message: "File tidak ditemukan di database." });
    }

    if (req.file) {
          if (fileRecord.file) {
            const oldPath = path.join(__dirname, '../..', fileRecord.file);
            if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
          }
          fileRecord.file = `/uploads/filepkb/${req.file.filename}`;
        }

    // Update record di database
    await fileRecord.save();

    res.status(200).json({
      message: "File PKB berhasil diperbarui.",
      file: fileRecord.file,
    });
  } catch (err) {
    console.error("Error updateFile:", err);
    res.status(500).json({ message: "Gagal memperbarui file PKB." });
  }
};


// 🗑️ DELETE file PKB berdasarkan ID
exports.deleteFile = async (req, res) => {
  try {
    const { id } = req.params;

    const fileRecord = await Filedownloadpkb.findByPk(id);
    if (!fileRecord) {
      return res.status(404).json({ message: "File tidak ditemukan di database." });
    }

    // Ambil nama file dari record database
    if (fileRecord.file) {
      const filePath = path.join(__dirname, "../../", fileRecord.file);

      console.log("🧭 File yang akan dihapus:", filePath);

      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        console.log("✅ File fisik berhasil dihapus.");
      } else {
        console.log("⚠️ File fisik tidak ditemukan:", filePath);
      }
    }

    // Hapus data di database
    await fileRecord.destroy();

    res.status(200).json({ message: "File PKB berhasil dihapus." });
  } catch (err) {
    console.error("❌ Error deleteFile:", err);
    res.status(500).json({ message: "Gagal menghapus file PKB." });
  }
};
