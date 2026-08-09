const { Gudang } = require('../../models');
const path = require('path');
const fs = require('fs');

// CREATE Gudang (hanya IT & Administrasi)
// exports.createGudang = async (req, res) => {
//   try {
//     // 1. Cek Hak Akses
//     if (req.user.dept !== 'IT' && req.user.dept !== 'Administrasi') {
//       return res.status(403).json({
//         message: 'Akses ditolak. Hanya IT & Administrasi yang boleh input data.',
//       });
//     }

//     // 2. Ambil data dari body (Semua data dari req.body adalah STRING setelah Multer)
//     const { nama_barang, qty, satuan } = req.body;

//     // 3. Ambil Path Gambar dari Multer (Jika ada file, req.file terisi)
//     const gambarPath = req.file ? `/uploads/gudang/${req.file.filename}` : null;

//     const data = {
//       nama_barang,
//       qty: parseInt(qty),
//       satuan,
//       gambar: gambarPath,
//     };

//     // 5. Buat entri di database
//     const barang = await Gudang.create(data);

//     // 6. Kembalikan respons sukses + URL full gambar
//     const baseUrl = `${req.protocol}://${req.get('host')}/api`; 
//     const responseData = {
//       ...barang.toJSON(),
//       gambarUrl: barang.gambar ? `${baseUrl}${barang.gambar}` : null,
//     };

//     res.status(201).json(responseData);
//   } catch (err) {
//     console.error('Error creating Gudang:', err);

//     if (err.code === 'LIMIT_FILE_SIZE') {
//       return res
//         .status(400)
//         .json({ message: 'Ukuran file gambar terlalu besar. Maksimal 5MB.' });
//     }
//     if (err.name === 'SequelizeValidationError' || err.name === 'TypeError') {
//       return res
//         .status(400)
//         .json({ message: 'Data tidak valid. Pastikan Qty berupa angka.' });
//     }

//     res.status(500).json({ message: 'Gagal membuat barang: ' + err.message });
//   }
// };
// === CREATE ===
exports.createGudang = async (req, res) => {
  try {
    if (req.user.dept !== 'IT' && req.user.dept !== 'Administrasi') {
       return res.status(403).json({
         message: 'Akses ditolak. Hanya IT & Administrasi yang boleh input data.',
      });
    }
    const { nama_barang, qty, satuan } = req.body;
    // const user = req.user;

    // Cek apakah nama barang sudah ada
    const existing = await Gudang.findOne({
      where: { nama_barang: nama_barang.trim() }
    });

    if (existing) {
      return res.status(400).json({
        message: `Nama barang "${nama_barang}" sudah dibuat sebelumnya`
      });
    }

    // Simpan gambar jika ada
    const gambar = req.file ? `/uploads/gudang/${req.file.filename}` : null;

    // Buat komplain baru
    const gudangs = await Gudang.create({
      nama_barang,
       qty: parseInt(qty),
       satuan,
       gambar,
    });

    return res.status(201).json({ message: 'Komplain berhasil dibuat', data: gudangs });

  } catch (err) {
    console.error("ERROR CREATE KOMPLAIN:", err);
    return res.status(500).json({ message: err.message });
  }
};




// GET semua barang (semua orang)
exports.getAllGudang = async (req, res) => {
 try {
    const data = await Gudang.findAll({
      order: [['createdAt', 'DESC']] // terbaru di awal
    });
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// UPDATE Gudang (hanya IT & Administrasi)
// exports.updateGudang = async (req, res) => {
//   try {
//     if (req.user.dept !== 'IT' && req.user.dept !== 'Administrasi') {
//       return res.status(403).json({ message: 'Akses ditolak. Hanya IT & Administrasi yang boleh update data.' });
//     }

//     const { id } = req.params;
//     const barang = await Gudang.findByPk(id);
//     if (!barang) return res.status(404).json({ message: 'Barang tidak ditemukan' });

//     await barang.update(req.body);
//     res.json(barang);
//   } catch (err) {
//     res.status(500).json({ message: err.message });
//   }
// };

exports.updateGudang = async (req, res) => {
  try {
    if (req.user.dept !== 'IT' && req.user.dept !== 'Administrasi') {
      return res.status(403).json({
        message: 'Akses ditolak. Hanya IT & Administrasi yang boleh update data.'
      });
    }

    const { id } = req.params;
    const barang = await Gudang.findByPk(id);
    if (!barang) return res.status(404).json({ message: 'Barang tidak ditemukan' });

    // --- UPDATE GAMBAR ---
    let gambarBaru = barang.gambar;  // default gambar lama

    // Kalau ada file upload baru
    if (req.file) {
      gambarBaru = `/uploads/gudang/${req.file.filename}`;
    }

    await barang.update({
      nama_barang: req.body.nama_barang,
      qty: req.body.qty,
      satuan: req.body.satuan,
      gambar: gambarBaru,
    });

    res.json({ message: "Barang berhasil diupdate", data: barang });

  } catch (err) {
    console.error("ERROR UPDATE GUDANG:", err);
    res.status(500).json({ message: err.message });
  }
};

// DELETE Gudang (hanya IT & Administrasi)
exports.deleteGudang = async (req, res) => {
  try {
    if (req.user.dept !== 'IT' && req.user.dept !== 'Administrasi') {
      return res.status(403).json({ message: 'Akses ditolak. Hanya IT & Administrasi yang boleh hapus data.' });
    }

    const { id } = req.params;
    const barang = await Gudang.findByPk(id);
    if (!barang) return res.status(404).json({ message: 'Barang tidak ditemukan' });

    await barang.destroy();
    res.json({ message: 'Barang berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};



///////////////////////////  WEB ////////////////
// GET semua barang (versi web / Vue.js)
exports.getAllGudangWeb = async (req, res) => {
  try {
    const data = await Gudang.findAll({
      attributes: ['id', 'nama_barang', 'qty', 'satuan', 'gambar'], // contoh: tampilkan kolom tertentu saja
      order: [['createdAt', 'DESC']], // misal urutkan biar rapi di web
    });
    res.json({
      message: "Data gudang versi web",
      data: data
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// CREATE barang (Web)
exports.createGudangWeb = async (req, res) => {
  try {
    // if (req.user.dept !== 'IT' && req.user.dept !== 'Administrasi') {
    //   return res.status(403).json({
    //     message: 'Akses ditolak. Hanya IT & Administrasi yang boleh input data.',
    //   });
    // }

    const { nama_barang, qty, satuan } = req.body;
    const gambar = req.file ? `/uploads/gudang/${req.file.filename}` : null;

    const gudang = await Gudang.create({
      nama_barang,
      qty: parseInt(qty),
      satuan,
      gambar,
    });

    return res.status(201).json({
      message: 'Barang berhasil ditambahkan (Web)',
      data: gudang,
    });
  } catch (err) {
    console.error("ERROR CREATE GUDANG WEB:", err);
    return res.status(500).json({ message: err.message });
  }
};

// UPDATE barang (Web)
exports.updateGudangWeb = async (req, res) => {
  try {
    const { id } = req.params;
    const { nama_barang, qty, satuan } = req.body;

    const gudang = await Gudang.findByPk(id);
    if (!gudang) {
      return res.status(404).json({ message: "Barang tidak ditemukan" });
    }

    // kalau ada file baru, hapus file lama dari uploads
    if (req.file) {
      if (gudang.gambar) {
        const oldPath = path.join(__dirname, '..', gudang.gambar);
        if (fs.existsSync(oldPath)) {
          fs.unlinkSync(oldPath);
        }
      }
      gudang.gambar = `/uploads/gudang/${req.file.filename}`;
    }

    gudang.nama_barang = nama_barang || gudang.nama_barang;
    gudang.qty = qty ? parseInt(qty) : gudang.qty;
    gudang.satuan = satuan || gudang.satuan;

    await gudang.save();

    return res.json({
      message: "Barang berhasil diupdate (Web)",
      data: gudang
    });
  } catch (err) {
    console.error("ERROR UPDATE GUDANG WEB:", err);
    res.status(500).json({ message: err.message });
  }
};

// DELETE barang (Web)
exports.deleteGudangWeb = async (req, res) => {
  try {
    const { id } = req.params;

    const gudang = await Gudang.findByPk(id);
    if (!gudang) {
      return res.status(404).json({ message: "Barang tidak ditemukan" });
    }

    // hapus file gambar kalau ada
    if (gudang.gambar) {
      const oldPath = path.join(__dirname, '..', gudang.gambar);
      if (fs.existsSync(oldPath)) {
        fs.unlinkSync(oldPath);
      }
    }

    await gudang.destroy();

    return res.json({ message: "Barang berhasil dihapus (Web)" });
  } catch (err) {
    console.error("ERROR DELETE GUDANG WEB:", err);
    res.status(500).json({ message: err.message });
  }
};