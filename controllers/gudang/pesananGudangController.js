const { PesananGudang, Gudang, User } = require('../../models');
const firebaseAdmin = require('firebase-admin');
const { Op } = require('sequelize');
const ExcelJS = require('exceljs');

// CREATE Pesanan (hanya IT & Administrasi)
exports.createPesanan = async (req, res) => {
  try {
    // 1. Cek Hak Akses
    if (req.user.dept !== 'IT' && req.user.dept !== 'Administrasi' && req.user.dept !== 'Mekanik' && req.user.dept !== 'Teknisi') {
      return res.status(403).json({ message: 'Akses ditolak. Hanya IT & Administrasi yang boleh membuat pesanan.' });
    }

    const { gudang_id, qty, peminta, dept_peminta } = req.body;

    // 2. Validasi Data Masukan
    if (!gudang_id || !qty || !peminta || !dept_peminta) {
        return res.status(400).json({ message: 'Semua field wajib diisi: gudang_id, qty, peminta, dept_peminta.' });
    }
    
    // 3. Cari Barang dan Cek Ketersediaan Stok
    const gudang = await Gudang.findByPk(gudang_id);
    if (!gudang) return res.status(404).json({ message: 'Barang tidak ditemukan' });

    if (gudang.qty < qty) return res.status(400).json({ message: `Stok tidak cukup. Stok tersedia: ${gudang.qty}` });

    // 4. Buat Pesanan
    const pesanan = await PesananGudang.create({
      gudang_id,
      peminta,
      dept_peminta,
      qty,
      dibuat_oleh: req.user.name,
      status: 'pending'
    });

    // 5. Kurangi Stok Gudang
    gudang.qty -= qty;
    await gudang.save();

    // 6. Kirim Notifikasi (FCM) - MENGGUNAKAN NAMA KOLOM 'fcm_token'
    try {
        // Cari user yang punya token DAN berada di departemen yang Anda inginkan
        const users = await User.findAll({
          // 👇 UBAH fcmToken menjadi fcm_token
          attributes: ['fcm_token', 'name'], 
          where: { 
              fcm_token: { [Op.ne]: null },
              // 👇 Targetkan Departemen yang harus menerima notifikasi
              dept: {
                  [Op.in]: ['IT', 'Administrasi', 'Mekanik', 'Teknisi'],
              }
          },
        });

        // 👇 UBAH fcmToken menjadi fcm_token
        const tokens = users.map(u => u.fcm_token).filter(Boolean);

        if (tokens.length > 0) {
            const message = {
                notification: {
                    title: 'Pesanan Gudang Baru Dibuat 📦',
                    body: `Oleh ${req.user.name}: ${gudang.nama_barang} (Qty: ${qty}) untuk ${peminta} (${dept_peminta})`
                },
                tokens: tokens, // Kirim ke semua token yang terdaftar
            };

            firebaseAdmin.messaging().sendEachForMulticast(message)
                .then(response => {
                    console.log('Notifikasi terkirim:', response.successCount);
                })
                .catch(error => {
                    console.error('Gagal kirim notifikasi FCM:', error);
                });
        }
    } catch (notificationError) {
        // Ini akan menangkap error 'Unknown column' jika Anda lupa update DB
        console.error("Notifikasi gagal (Non-Fatal):", notificationError.message);
    }

    // 7. Beri Respons Sukses
    res.status(201).json({ 
      message: "Pesanan berhasil dibuat",
      data: pesanan
    });

  } catch (err) {
    // 8. Penanganan Error Server Umum
    console.error("Error creating pesanan (FATAL):", err);
    res.status(500).json({ message: 'Internal Server Error: ' + err.message });
  }
};

// GET semua pesanan (semua orang)
exports.getAllPesanan = async (req, res) => {
  try {
    const data = await PesananGudang.findAll({ include: ['Gudang'] });
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// UPDATE Pesanan (ubah status)
exports.updatePesanan = async (req, res) => {
  try {
    // hanya IT & Administrasi yang boleh update status
    if (req.user.dept !== 'IT' && req.user.dept !== 'Administrasi' && req.user.dept !== 'Mekanik' && req.user.dept !== 'Teknisi') {
      return res.status(403).json({ message: 'Akses ditolak. Hanya IT & Administrasi yang boleh update pesanan.' });
    }

    const { id } = req.params;
    const pesanan = await PesananGudang.findByPk(id, { include: [Gudang] });
    if (!pesanan) return res.status(404).json({ message: 'Pesanan tidak ditemukan' });

    const { status } = req.body;

    // Validasi status
    const allowedStatus = ['pending', 'diproses', 'selesai', 'dibatalkan', 'return'];
    if (!allowedStatus.includes(status)) {
      return res.status(400).json({ message: 'Status tidak valid' });
    }

    // kalau dibatalkan / return -> stok dikembalikan (hanya jika belum dikembalikan sebelumnya)
    if ((status === 'dibatalkan' || status === 'return') && pesanan.status !== status) {
      pesanan.Gudang.qty += pesanan.qty;
      await pesanan.Gudang.save();
    }

    await pesanan.update({ status });
    res.json({ message: `Pesanan berhasil diubah ke ${status}`, pesanan });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};


// DELETE Pesanan
exports.deletePesanan = async (req, res) => {
  try {
    if (req.user.dept !== 'IT' && req.user.dept !== 'Administrasi') {
      return res.status(403).json({ message: 'Akses ditolak. Hanya IT & Administrasi yang boleh hapus pesanan.' });
    }

    const { id } = req.params;
    const pesanan = await PesananGudang.findByPk(id, { include: [Gudang] });
    if (!pesanan) return res.status(404).json({ message: 'Pesanan tidak ditemukan' });

    // kalau pesanan masih pending -> stok dikembalikan
    if (pesanan.status === 'pending') {
      pesanan.Gudang.qty += pesanan.qty;
      await pesanan.Gudang.save();
    }

    await pesanan.destroy();
    res.json({ message: 'Pesanan berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};



////////////   WEB //////////////

exports.getAllPesananWeb = async (req, res) => {
  try {
    const { nama_barang, peminta, status, startDate, endDate } = req.query;

    // Filter utama
    const where = {};
    if (peminta) {
      where.peminta = { [Op.like]: `%${peminta}%` };
    }
    if (status) {
      where.status = status;
    }
    if (startDate && endDate) {
      where.createdAt = {
        [Op.between]: [new Date(startDate), new Date(endDate)],
      };
    }

    // Filter gudang (biar gak bikin data hilang)
    const includeGudang = {
      model: Gudang,
      as: "Gudang",
    };

    if (nama_barang) {
      includeGudang.where = {
        nama_barang: { [Op.like]: `%${nama_barang}%` },
      };
    }

    const data = await PesananGudang.findAll({
      where,
      include: [includeGudang],
      order: [["createdAt", "DESC"]],
    });

    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};


// EXPORT ke Excel
exports.exportPesananExcel = async (req, res) => {
  try {
    const { nama_barang, peminta, status, startDate, endDate } = req.query;

    const where = {};
    if (peminta) {
      where.peminta = { [Op.like]: `%${peminta}%` };
    }
    if (status) {
      where.status = status;
    }
    if (startDate && endDate) {
      where.createdAt = {
        [Op.between]: [new Date(startDate), new Date(endDate)],
      };
    }

    const includeGudang = {
      model: Gudang,
      as: "Gudang",
    };

    if (nama_barang) {
      includeGudang.where = {
        nama_barang: { [Op.like]: `%${nama_barang}%` },
      };
    }

    const data = await PesananGudang.findAll({
      where,
      include: [includeGudang],
      order: [["createdAt", "DESC"]],
    });

    // === ExcelJS ===
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("PesananGudang");

    worksheet.columns = [
      { header: "ID", key: "id", width: 10 },
      { header: "Nama Barang", key: "nama_barang", width: 30 },
      { header: "Qty", key: "qty", width: 15 },
      { header: "Peminta", key: "peminta", width: 25 },
      { header: "Status", key: "status", width: 20 },
      { header: "Tanggal Pesan", key: "createdAt", width: 25 },
    ];

    data.forEach((item) => {
      worksheet.addRow({
        id: item.id,
        nama_barang: item.Gudang ? item.Gudang.nama_barang : "-",
        qty: item.qty,
        peminta: item.peminta,
        status: item.status,
        createdAt: item.createdAt
          ? item.createdAt.toISOString().slice(0, 19).replace("T", " ")
          : "",
      });
    });

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=pesanan_gudang.xlsx"
    );

    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// DELETE pesanan 
exports.deletePesananWeb = async (req, res) => { 
  try { const { id } = req.params; 
    const pesanan = await PesananGudang.findByPk(id); 
    if (!pesanan) { return res.status(404).json({ message: "Pesanan tidak ditemukan" }); } 
     await pesanan.destroy(); res.json({ message: "Pesanan berhasil dihapus" }); } catch (err) { res.status(500).json({ message: err.message }); 
  } 
};


// CREATE Pesanan (hanya IT & Administrasi)
exports.createPesananWeb = async (req, res) => {
  try {
    // Ambil data user_dept dan user_name dari body yang dikirim frontend
    const { gudang_id, qty, peminta, dept_peminta, user_dept, user_name } = req.body;

    // 1. Cek Hak Akses (Gunakan user_dept dari body)
    const allowedDepts = ['IT', 'Administrasi', 'Mekanik', 'Teknisi'];
    if (!allowedDepts.includes(user_dept)) {
      return res.status(403).json({ message: 'Akses ditolak. Dept Anda tidak diizinkan.' });
    }

    // 2. Validasi Data Masukan
    if (!gudang_id || !qty || !peminta || !dept_peminta) {
        return res.status(400).json({ message: 'Semua field wajib diisi.' });
    }
    
    // 3. Cari Barang
    const gudang = await Gudang.findByPk(gudang_id);
    if (!gudang) return res.status(404).json({ message: 'Barang tidak ditemukan' });

    if (gudang.qty < qty) return res.status(400).json({ message: `Stok tersedia: ${gudang.qty}` });

    // 4. Buat Pesanan
    const pesanan = await PesananGudang.create({
      gudang_id,
      peminta,
      dept_peminta,
      qty,
      dibuat_oleh: user_name, // Gunakan user_name dari body
      status: 'pending'
    });

    // 5. Kurangi Stok
    gudang.qty -= qty;
    await gudang.save();

    res.status(201).json({ message: "Pesanan berhasil dibuat", data: pesanan });

  } catch (err) {
    console.error("Error:", err);
    res.status(500).json({ message: 'Internal Server Error' });
  }
};

// UPDATE Pesanan (ubah status)
exports.updatePesananWeb = async (req, res) => {
  try {
    // 1. Ambil data dari body dan params
    const { id } = req.params;
    const { status, user_dept } = req.body; // Ambil user_dept dari body frontend

    // 2. Cek Hak Akses (Gunakan user_dept dari body)
    const allowedDepts = ['it', 'administrasi', 'mekanik', 'teknisi'];
    if (!user_dept || !allowedDepts.includes(user_dept.toLowerCase())) {
      return res.status(403).json({ 
        message: 'Akses ditolak. Dept Anda tidak memiliki otoritas mengubah status.' 
      });
    }

    // 3. Cari Pesanan beserta data barangnya (Gudang)
    const pesanan = await PesananGudang.findByPk(id, { include: [Gudang] });
    if (!pesanan) return res.status(404).json({ message: 'Pesanan tidak ditemukan' });

    // 4. Validasi Status Baru
    const allowedStatus = ['pending', 'diproses', 'selesai', 'dibatalkan', 'return'];
    if (!allowedStatus.includes(status)) {
      return res.status(400).json({ message: 'Status tidak valid' });
    }

    // 5. Logika Pengembalian Stok
    // Jika status berubah menjadi 'dibatalkan' atau 'return', stok di gudang harus bertambah kembali
    const statusLama = pesanan.status;
    if ((status === 'dibatalkan' || status === 'return') && statusLama !== status) {
      if (pesanan.Gudang) {
        pesanan.Gudang.qty += pesanan.qty;
        await pesanan.Gudang.save();
      }
    } 
    // Jika status diubah balik dari 'dibatalkan' ke 'pending/proses', stok dikurangi lagi
    else if ((statusLama === 'dibatalkan' || statusLama === 'return') && (status === 'pending' || status === 'diproses' || status === 'selesai')) {
       if (pesanan.Gudang) {
        pesanan.Gudang.qty -= pesanan.qty;
        await pesanan.Gudang.save();
      }
    }

    // 6. Update Status Pesanan
    await pesanan.update({ status });
    
    res.status(200).json({ 
      message: `Status pesanan berhasil diperbarui menjadi ${status}`, 
      data: pesanan 
    });

  } catch (err) {
    console.error("Error Update Pesanan:", err);
    res.status(500).json({ message: 'Internal Server Error' });
  }
};
