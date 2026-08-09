// controllers/komplainItController.js
const { KomplainIt, User } = require('../models');
const { Op } = require('sequelize');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const firebaseAdmin = require('firebase-admin');
// exports.getAll = async (req, res) => {
//   try {
//     const { status, page = 1, limit = 100000 } = req.query;
//     const where = {};
//     if (status) where.status = status;

//     const offset = (page - 1) * limit;

//     const { count, rows } = await KomplainIt.findAndCountAll({
//       where,
//       include: [{ model: User, as: 'user', attributes: ['id', 'name', 'dept', 'jabatan', 'image'] }],
//       order: [['created_at', 'DESC']],
//       limit: parseInt(limit),
//       offset: parseInt(offset),
//     });

//     return res.json({
//       data: rows,
//       total: count,
//       page: parseInt(page),
//       totalPages: Math.ceil(count / limit),
//     });
//   } catch (err) {
//     console.error("ERROR GET KOMPLAIN:", err);
//     return res.status(500).json({ message: err.message });
//   }
// };

exports.getAll = async (req, res) => {
  try {
    const KomplainIts = await KomplainIt.findAll({
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'dept', 'jabatan', 'image'] }],
      order: [['created_at', 'DESC']]
    });
    res.json({ data: KomplainIts });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// === CREATE ===
exports.create = async (req, res) => {
  try {
    const { detail, lokasi } = req.body;
    const user = req.user;

    // Simpan gambar jika ada
    const gambar = req.file ? `/uploads/komplainit/${req.file.filename}` : null;

    // Buat komplain baru
    const komplain = await KomplainIt.create({
      user_id: user.id, // siapa yang buat komplain
      detail,
      lokasi,
      gambar,
      status: 'pending',
    });

    // === NOTIFIKASI ===

    // 1️⃣ Notifikasi ke pelapor berdasarkan user_id di komplain
    const pelapor = await User.findByPk(komplain.user_id);
    if (pelapor?.fcm_token) {
      try {
        await firebaseAdmin.messaging().send({
          token: pelapor.fcm_token,
          notification: {
            title: 'Komplain Dibuat ✅',
            body: `Komplain Anda berhasil dibuat`,
          },
        });
      } catch (err) {
        console.error(`Gagal kirim notifikasi ke pelapor: ${pelapor.name}`, err);
      }
    }

    // 2️⃣ Notifikasi ke semua IT aktif (fcm_token ada) kecuali pelapor
    const itUsers = await User.findAll({
      where: {
        dept: { [Op.like]: '%IT%' },
        fcm_token: { [Op.ne]: null },
        id: { [Op.ne]: komplain.user_id },
      },
    });

    for (const itUser of itUsers) {
      try {
        await firebaseAdmin.messaging().send({
          token: itUser.fcm_token,
          notification: {
            title: 'Komplain Baru 🛠️',
            body: `Komplain baru dari ${pelapor.name}`,
          },
        });
      } catch (err) {
        console.error(`Gagal kirim notifikasi ke IT: ${itUser.name}`, err);
      }
    }

    return res.status(201).json({ message: 'Komplain berhasil dibuat', data: komplain });

  } catch (err) {
    console.error("ERROR CREATE KOMPLAIN:", err);
    return res.status(500).json({ message: err.message });
  }
};

exports.update = async (req, res) => {
  try {
    const { id } = req.params;
    const user = req.user;

    const komplain = await KomplainIt.findByPk(id);
    if (!komplain) return res.status(404).json({ message: 'Komplain tidak ditemukan' });

    // Ambil field dari body
    const detail = req.body?.detail;
    const lokasi = req.body?.lokasi;
    const status = req.body?.status;

    // Upload gambar baru
    if (req.file) {
      if (komplain.gambar) {
        const oldPath = path.join(__dirname, '..', komplain.gambar);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }
      komplain.gambar = `/uploads/komplainit/${req.file.filename}`;
    }

    let statusSebelumUpdate = komplain.status;

    // IT bisa update semua field dan status
    if (user.dept?.toUpperCase().includes('IT')) {
      if (detail !== undefined) komplain.detail = detail;
      if (lokasi !== undefined) komplain.lokasi = lokasi;
      if (status !== undefined) komplain.status = status;

      await komplain.save();

      // Jika status berubah menjadi 'selesai', kirim notifikasi ke pelapor
      if (status === 'selesai' && statusSebelumUpdate !== 'selesai') {
        const pelapor = await User.findByPk(komplain.user_id);
        if (pelapor?.fcm_token) {
          try {
            await firebaseAdmin.messaging().send({
              token: pelapor.fcm_token,
              notification: {
                title: 'Komplain Selesai ✅',
                body: 'Komplain Anda telah selesai dikerjakan oleh IT',
              },
            });
          } catch (err) {
            console.error(`Gagal kirim notifikasi ke pelapor: ${pelapor.name}`, err);
          }
        }
      }

      return res.json({ message: 'Update berhasil', data: komplain });
    }

    // Pelapor bisa update detail & lokasi, atau batalkan komplain
    if (komplain.user_id === user.id) {
      if (detail !== undefined) komplain.detail = detail;
      if (lokasi !== undefined) komplain.lokasi = lokasi;

      // Jika pelapor membatalkan komplain
      if (status === 'dibatalkan') {
        komplain.status = 'dibatalkan';
        await komplain.save();

        // Kirim notifikasi ke semua IT aktif selain pelapor
        const itUsers = await User.findAll({
          where: {
            dept: { [Op.like]: '%IT%' },
            fcm_token: { [Op.ne]: null },
            id: { [Op.ne]: user.id },
          },
        });

        for (const itUser of itUsers) {
          try {
            await firebaseAdmin.messaging().send({
              token: itUser.fcm_token,
              notification: {
                title: 'Komplain Dibatalkan ❌',
                body: `Komplain dari ${user.name} dibatalkan`,
              },
            });
          } catch (err) {
            console.error(`Gagal kirim notifikasi ke IT: ${itUser.name}`, err);
          }
        }

        return res.json({ message: 'Komplain dibatalkan', data: komplain });
      }

      await komplain.save();
      return res.json({ message: 'Update berhasil', data: komplain });
    }

    // User lain tidak punya akses
    return res.status(403).json({ message: 'Anda tidak punya akses update' });

  } catch (err) {
    console.error("ERROR UPDATE KOMPLAIN:", err);
    return res.status(500).json({ message: err.message });
  }
};

 
// === DELETE ===
exports.delete = async (req, res) => {
  try {
    const { id } = req.params;
    const user = req.user;
    const komplain = await KomplainIt.findByPk(id);

    if (!komplain) 
      return res.status(404).json({ message: 'Komplain tidak ditemukan' });

    // Cek hak akses: pelapor sendiri atau IT
    if (komplain.user_id !== user.id && !user.dept?.toUpperCase().includes('IT')) {
      return res.status(403).json({ message: 'Anda tidak boleh menghapus komplain ini' });
    }

    // Hapus file gambar jika ada
    if (komplain.gambar) {
      const filePath = path.join(__dirname, '..', komplain.gambar);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        console.log("File gambar dihapus:", filePath);
      }
    }

    // Hapus record komplain
    await komplain.destroy();

    // Kalau IT yang hapus, kirim notifikasi ke pelapor
    if (user.dept?.toUpperCase().includes('IT') && komplain.user_id !== user.id) {
      const requester = await User.findByPk(komplain.user_id);
      if (requester?.fcm_token) {
        await firebaseAdmin.messaging().send({
          token: requester.fcm_token,
          notification: {
            title: 'Komplain Dihapus ❌',
            body: 'Komplain Anda dihapus oleh IT',
          },
        });
      }
    }

    return res.json({ message: 'Komplain berhasil dihapus' });
  } catch (err) {
    console.error("ERROR DELETE KOMPLAIN:", err);
    return res.status(500).json({ message: err.message });
  }
};


/////////////////////////  WEB  /////////////////////////////

exports.getAllWeb = async (req, res) => {
  try {
    const { status, page = 1, limit = 100000 } = req.query; // default page=1, limit=10
    const where = {};
    if (status) where.status = status;

    const offset = (page - 1) * limit;

    const { count, rows } = await KomplainIt.findAndCountAll({
      where,
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'dept', 'jabatan', 'image'] }],
      order: [['created_at', 'DESC']],
      limit: parseInt(limit),
      offset: parseInt(offset),
    });

    return res.json({
      data: rows,
      total: count,
      page: parseInt(page),
      totalPages: Math.ceil(count / limit),
    });
  } catch (err) {
    console.error("ERROR GET KOMPLAIN:", err);
    return res.status(500).json({ message: err.message });
  }
};