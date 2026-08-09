const { BarcodeRequest, User } = require('../models');
const { Op } = require('sequelize');
const firebaseAdmin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

// exports.getAll = async (req, res) => {
//   try {
//     const { status, page = 1, limit = 100000 } = req.query; // default page=1, limit=10
//     const where = {};
//     if (status) where.status = status;

//     const offset = (page - 1) * limit;

//     const { count, rows } = await BarcodeRequest.findAndCountAll({
//       where,
//       include: [
//         { model: User, as: 'requester', attributes: ['id', 'name', 'dept', 'jabatan'] },
//         { model: User, as: 'approver', attributes: ['id', 'name', 'dept', 'jabatan'] }
//       ],
//       order: [['createdAt', 'DESC']],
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
//     console.error(err);
//     return res.status(500).json({ message: err.message });
//   }
// };

exports.getAll = async (req, res) => {
  try {
    const BarcodeRequests = await BarcodeRequest.findAll({
      include: [
        { model: User, as: 'requester', attributes: ['id', 'name', 'dept', 'jabatan'] },
        { model: User, as: 'approver', attributes: ['id', 'name', 'dept', 'jabatan'] }
      ],
      order: [['createdAt', 'DESC']]
    });
    res.json({ data: BarcodeRequests });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// === CREATE ===
exports.create = async (req, res) => {
  try {
    const { detail } = req.body;
    const user = req.user;

    // DEBUG: cek user login
    console.log("DEBUG USER CREATE BARCODE:", {
      id: user.id,
      name: user.name,
      dept: user.dept,
      jabatan: user.jabatan,
    });

    // daftar dept yang boleh buat
    const allowedDepts = [
      'LINKING',
      'IT',
      'SEKRETARIS',
      'SOOMSONTEX',
      'LO',
      'IT LEETEX',
      'PPIC LEETEX',
      'PPC LEETEX',
      'QC RAJUT',
    ];

    const userDept = user.dept ? user.dept.toUpperCase() : null;

    if (!allowedDepts.includes(userDept)) {
      return res.status(403).json({
        message: `Anda tidak boleh membuat permintaan barcode (dept Anda: ${user.dept})`,
      });
    }

    // Ambil nama file upload (kalau ada)
    const gambar = req.file ? `/uploads/barcoderequest/${req.file.filename}` : null;

    // buat request baru
    const request = await BarcodeRequest.create({
      requested_by: user.id,
      detail,
      gambar,
      status: 'dalam_proses',
    });

    // === kirim notifikasi hanya ke dept tertentu ===
    const users = await User.findAll({
      attributes: ['fcm_token'],
      where: {
        fcm_token: { [Op.ne]: null },
        dept: {
          [Op.in]: [
            'IT',
            'PPIC LEETEX',
            'IT LEETEX',
            'LINKING',
            'SOOMSONTEX',
            'LO',
            'PPC LEETEX',
            'QC RAJUT',
          ],
        },
      },
    });

    const tokens = users.map((u) => u.fcm_token);

    if (tokens.length > 0) {
      await firebaseAdmin.messaging().sendEachForMulticast({
        tokens,
        notification: {
          title: 'Permintaan Barcode Baru 📦',
          body: `${user.name} (${user.jabatan} ${user.dept}) membuat permintaan Barcode baru, mohon di kerjakan 😇`,
        },
        data: { id: request.id.toString(), page: 'barcode_request' },
      });
    }

    return res.status(201).json(request);
  } catch (err) {
    console.error("ERROR CREATE BARCODE:", err);
    return res.status(500).json({ message: err.message });
  }
};


// === UPDATE ===
// exports.update = async (req, res) => {
//   try {
//     const { id } = req.params;
//     const user = req.user;
//     const request = await BarcodeRequest.findByPk(id);

//     if (!request) return res.status(404).json({ message: 'Data tidak ditemukan' });

//     // === Kalau pembuat laporan sendiri ===
//     if (request.requested_by === user.id) {
//       const { detail, pesan_approve } = req.body;
//       request.detail = detail || request.detail;
//       request.pesan_approve = pesan_approve || request.pesan_approve;
//       await request.save();
//       return res.json({ message: 'Update berhasil', data: request });
//     }

//     // === Kalau dept tertentu ===
//     const allowedRoles = ['IT', 'IT LEETEX', 'PPIC LEETEX'];
//     const userDept = user.dept ? user.dept.toUpperCase() : null;

//     if (allowedRoles.includes(userDept)) {
//       const { status, pesan_approve, approved_by } = req.body;

//       // validasi status
//       const validStatuses = ['dalam_proses', 'approve', 'dibatalkan'];
//       if (status && !validStatuses.includes(status)) {
//         return res.status(400).json({ message: 'Status tidak valid' });
//       }

//       if (status) request.status = status;
//       if (pesan_approve) request.pesan_approve = pesan_approve;
//       if (approved_by) request.approved_by = approved_by;
//       await request.save();

//       // === Notifikasi ke pembuat laporan ===
//       const requester = await User.findByPk(request.requested_by);
//       if (requester?.fcm_token) {
//         await firebaseAdmin.messaging().send({
//           token: requester.fcm_token,
//           notification: {
//             title: 'Status Permintaan Barcode ✅',
//             body: `Permintaan Anda telah ${request.status} oleh ${user.name} (${user.dept})`
//           },
//           data: { id: request.id.toString(), page: 'barcode_request_detail' }
//         });
//       }

//       return res.json({ message: 'Update berhasil', data: request });
//     }

//     // === Kalau bukan requester atau dept yang boleh ===
//     return res.status(403).json({ message: 'Anda tidak punya akses update' });
//   } catch (err) {
//     console.error("ERROR UPDATE BARCODE:", err);
//     return res.status(500).json({ message: err.message });
//   }
// };
// Anda mungkin perlu memastikan model User, BarcodeRequest, dan library
// seperti Op (Sequelize/ORM) dan firebaseAdmin sudah diimpor dengan benar.

exports.update = async (req, res) => {
  try {
    const { id } = req.params;
    const user = req.user;
    // Cari data permintaan, termasuk pelapornya
    const request = await BarcodeRequest.findByPk(id, {
      include: [{ model: User, as: 'requester', attributes: ['fcm_token', 'name', 'dept'] }]
    });

    if (!request) {
      return res.status(404).json({ message: 'Data tidak ditemukan' });
    }

    const userDept = user.dept ? user.dept.toUpperCase() : null;
    const allowedIT = ['IT', 'IT LEETEX', 'PPIC LEETEX', 'PPC LEETEX'];
    const isRequester = request.requested_by === user.id;
    const isApprover = allowedIT.includes(userDept);

    const { detail, status, pesan_approve } = req.body;
    let notificationBody = '';

    // =======================================================
    // === 1. LOGIKA UPDATE UNTUK PELAPOR ===
    // =======================================================
    if (isRequester) {
      // Pelapor hanya bisa: 
      // 1. Ubah detail
      // 2. Upload gambar (jika ada)
      // 3. Ubah status menjadi 'dibatalkan'
      
      if (detail) request.detail = detail;
      
      // Pelapor HANYA boleh membatalkan atau mengubah status menjadi 'approve'
      // *Catatan: Logika 'approve' di sini diasumsikan sebagai konfirmasi selesai oleh pelapor.*
      const validRequesterStatuses = ['dalam_proses','dibatalkan', 'approve'];
      if (status && validRequesterStatuses.includes(status.toLowerCase())) {
        request.status = status.toLowerCase();
      }

      // Upload gambar bukti jika ada (req.file akan tersedia jika menggunakan multipart/form-data)
      if (req.file) { 
        // Hapus file lama jika ada (logika opsional)
        // if (request.gambar) fs.unlinkSync(path.join(__dirname, '../public/uploads/', request.gambar));
        request.gambar = `/uploads/barcoderequest/${req.file.filename}`;
      }
      
      await request.save();
      
      notificationBody = `${user.name} (${user.jabatan} ${user.dept}) ${request.status === 'dibatalkan' ? 'membatalkan' : 'memperbarui'} permintaan: ${request.detail} (status: ${request.status})`;

    } 
    // =======================================================
    // === 2. LOGIKA UPDATE UNTUK IT/APPROVER ===
    // =======================================================
    else if (isApprover) {
      // IT/Approver hanya bisa:
      // 1. Ubah status: sedang_dikirim, approve, dibatalkan
      // 2. Tambahkan pesan_approve
      
      const validApproverStatuses = ['dalam_proses','sedang_dikirim', 'dibatalkan', 'approve'];
      
      if (status && validApproverStatuses.includes(status)) {
        request.status = status;
      }
      
      // Jika ada pesan_approve, update, termasuk jika dikirim string kosong untuk menghapus
      if (pesan_approve !== undefined) request.pesan_approve = pesan_approve;
      
      request.approved_by = user.id;
      await request.save();

      notificationBody = `${user.name} (${user.jabatan} ${user.dept}) memperbarui status menjadi: ${request.status}${pesan_approve ? ' — ' + pesan_approve : ''}`;

    } 
    // =======================================================
    // === 3. TIDAK PUNYA AKSES UPDATE ===
    // =======================================================
    else {
      return res.status(403).json({ message: 'Anda tidak punya akses update di postingan orang lain.' });
    }

    // =======================================================
    // === KIRIM NOTIFIKASI KE PELAPOR DAN IT/APPROVER ===
    // =======================================================
    const requester = request.requester; // Sudah di-include di findByPk
    const itUsers = await User.findAll({
      attributes: ['fcm_token'],
      where: {
        fcm_token: { [Op.ne]: null },
        dept: { [Op.in]: allowedIT },
      },
    });

    const tokens = [
      ...(requester?.fcm_token ? [requester.fcm_token] : []), // Pelapor
      ...itUsers.map((u) => u.fcm_token), // Semua IT
    ].filter((token, index, self) => token && self.indexOf(token) === index); // Filter duplikat dan null

    if (tokens.length > 0) {
      await firebaseAdmin.messaging().sendEachForMulticast({
        tokens,
        notification: {
          title: `Permintaan Barcode Diperbarui - Status: ${request.status.toUpperCase()}`,
          body: notificationBody,
        },
        data: { id: request.id.toString(), page: 'barcode_request_detail' },
      });
    }

    return res.json({ message: 'Update berhasil', data: request });
  } catch (err) {
    console.error("ERROR UPDATE BARCODE:", err);
    return res.status(500).json({ message: err.message });
  }
};


// === DELETE ===
exports.delete = async (req, res) => {
  try {
    const { id } = req.params;
    const user = req.user;
    const request = await BarcodeRequest.findByPk(id);

    if (!request) return res.status(404).json({ message: 'Data tidak ditemukan' });

    if (request.requested_by !== user.id && user.dept !== 'IT') {
      return res.status(403).json({ message: 'Anda tidak boleh menghapus' });
    }

    // ✅ Hapus file gambar jika ada
    // ✅ Hapus file gambar jika ada
    if (request.gambar) {
      try {
        console.log('🧭 __dirname:', __dirname);
        console.log('🧭 request.gambar:', request.gambar);

        // naik 1 folder dari /controller ke root project
        const rootDir = path.resolve(__dirname, '../');
        const relativePath = request.gambar.replace(/^\//, ''); // hapus / di depan
        const filePath = path.join(rootDir, relativePath);

        console.log('🧭 filePath final:', filePath);

        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
          console.log(`🗑️ File gambar dihapus: ${filePath}`);
        } else {
          console.warn(`⚠️ File gambar tidak ditemukan di: ${filePath}`);
        }
      } catch (err) {
        console.warn('⚠️ Gagal menghapus file gambar:', err.message);
      }
    }

    await request.destroy();

    // notifikasi kalau IT yg hapus
    if (user.dept === 'IT' && request.requested_by !== user.id) {
      const requester = await User.findByPk(request.requested_by);
      if (requester?.fcm_token) {
        await firebaseAdmin.messaging().send({
          token: requester.fcm_token,
          notification: {
            title: 'Permintaan Barcode Dihapus ❌',
            body: 'Permintaan Anda dihapus oleh IT'
          }
        });
      }
    }

    return res.json({ message: 'Permintaan berhasil dihapus' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
};


//////////////////////////////////////////////////////////////////////////////////////////////////////
/////////      WEB     //////////////////////////////////////////////////////////////////////////////
////////////////////////////////////////////////////////////////////////////////////////////////////


exports.getAllWeb = async (req, res) => {
  try {
    const { status, page = 1, limit = 100000 } = req.query; // default page=1, limit=10
    const where = {};
    if (status) where.status = status;

    const offset = (page - 1) * limit;

    const { count, rows } = await BarcodeRequest.findAndCountAll({
      where,
      include: [
        { model: User, as: 'requester', attributes: ['id', 'name', 'dept', 'jabatan', 'email'] }, // bisa tambahin field web butuh
        { model: User, as: 'approver', attributes: ['id', 'name', 'dept', 'jabatan', 'email'] }
      ],
      order: [['createdAt', 'DESC']],
      limit: parseInt(limit),
      offset: parseInt(offset),
    });

    return res.json({
      success: true,
      message: "Data barcode request untuk web",
      data: rows,
      total: count,
      page: parseInt(page),
      totalPages: Math.ceil(count / limit),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
};

// === CREATE (Web) ===
// exports.createWeb = async (req, res) => {
//   try {
//     const { detail } = req.body;
//     const user = req.user;

//     const allowedDepts = [
//       'LINKING',
//       'IT',
//       'SEKRETARIS',
//       'SOOMSONTEX',
//       'LO',
//       'IT LEETEX',
//       'PPIC LEETEX',
//     ];

//     const userDept = user.dept ? user.dept.toUpperCase() : null;

//     if (!allowedDepts.includes(userDept)) {
//       return res.status(403).json({
//         message: `Anda tidak boleh membuat permintaan barcode (dept Anda: ${user.dept})`,
//       });
//     }

//     const request = await BarcodeRequest.create({
//       requested_by: user.id,
//       detail,
//       status: 'dalam_proses',
//     });

//     return res.status(201).json({
//       success: true,
//       message: 'Permintaan barcode berhasil dibuat (WEB)',
//       data: request,
//     });
//   } catch (err) {
//     console.error("ERROR CREATE WEB BARCODE:", err);
//     return res.status(500).json({ message: err.message });
//   }
// };
// exports.createWeb = async (req, res) => {
//   try {
//     const { detail, user } = req.body; // user dikirim dari frontend

//     if (!user) {
//       return res.status(400).json({ message: "User tidak ditemukan di body request" });
//     }

//     const allowedDepts = [
//       'LINKING',
//       'IT',
//       'SEKRETARIS',
//       'SOOMSONTEX',
//       'LO',
//       'IT LEETEX',
//       'PPIC LEETEX',
//     ];

//     const userDept = user.dept ? user.dept.toUpperCase() : null;
//     if (!allowedDepts.includes(userDept)) {
//       return res.status(403).json({
//         message: `Anda tidak boleh membuat permintaan barcode (dept Anda: ${user.dept})`,
//       });
//     }

//     const request = await BarcodeRequest.create({
//       requested_by: user.id,
//       detail,
//       status: 'dalam_proses',
//     });

//     return res.status(201).json(request);
//   } catch (err) {
//     console.error("ERROR CREATE BARCODE (WEB):", err);
//     return res.status(500).json({ message: err.message });
//   }
// };


// === UPDATE WEB (dengan update gambar & hapus gambar lama) ===
exports.updateWeb = async (req, res) => {
  try {
    const { id } = req.params;
    const { detail, pesan_approve, status, userId } = req.body;

    const request = await BarcodeRequest.findByPk(id);
    if (!request) {
      return res.status(404).json({ message: "Barcode request tidak ditemukan" });
    }

    // --- HANDLE UPDATE GAMBAR ---
    let gambarBaru = request.gambar; // default tetap gambar lama

    if (req.file) {
      // path gambar baru
      gambarBaru = `/uploads/barcoderequest/${req.file.filename}`;

      // hapus gambar lama jika ADA
      if (request.gambar) {
        const oldPath = path.join(__dirname, "..", request.gambar);

        fs.unlink(oldPath, (err) => {
          if (!err) {
            console.log("Gambar lama dihapus:", oldPath);
          }
        });
      }
    }

    // Update field
    request.detail = detail || request.detail;
    request.pesan_approve = pesan_approve || request.pesan_approve;

    // Update status & approved_by
    if (status && status !== request.status) {
      request.status = status;
      request.approved_by = userId || request.approved_by;
    }

    // Update gambar (jika ada upload baru)
    request.gambar = gambarBaru;

    await request.save();

    res.status(200).json({
      message: "Barcode request berhasil diupdate",
      data: request,
    });
  } catch (err) {
    console.error("ERROR UPDATE WEB BARCODE:", err);
    res.status(500).json({ message: "Gagal update barcode request", error: err.message });
  }
};


// === DELETE WEB (hapus file gambar juga) ===
exports.deleteWeb = async (req, res) => {
  try {
    const { id } = req.params;
    const { userId } = req.body;

    const request = await BarcodeRequest.findByPk(id);
    if (!request) {
      return res.status(404).json({ message: "Barcode request tidak ditemukan" });
    }

    // Simpan deleted_by (optional)
    if (userId) {
      request.deleted_by = userId;
      await request.save();
    }

    // Hapus gambar jika ada
    if (request.gambar) {
      const filePath = path.join(__dirname, "..", request.gambar);

      fs.unlink(filePath, (err) => {
        if (!err) console.log("Gambar terhapus:", filePath);
      });
    }

    // Hapus record
    await request.destroy();

    res.status(200).json({ message: "Barcode request berhasil dihapus" });
  } catch (err) {
    console.error("ERROR DELETE WEB BARCODE:", err);
    res.status(500).json({ message: "Gagal delete barcode request", error: err.message });
  }
};


// === CREATE (WEB, tanpa authMiddleware, kirim notifikasi FCM) ===
exports.createWeb = async (req, res) => {
  try {
    const { detail, requested_by, name, dept, jabatan } = req.body;

    // Validasi simple agar tidak kosong
    if (!requested_by || !detail) {
      return res.status(400).json({
        message: "Field 'requested_by' dan 'detail' wajib diisi."
      });
    }

    // Ambil gambar jika ada
    const gambar = req.file
      ? `/uploads/barcoderequest/${req.file.filename}`
      : null;

    // Simpan ke DB
    const request = await BarcodeRequest.create({
      requested_by,
      detail,
      gambar,
      status: "dalam_proses"
    });

    console.log("BARCODE REQUEST BARU VIA WEB:", {
      id: request.id,
      requested_by,
      name,
      dept,
      jabatan,
    });

    // === Kirim Notifikasi HANYA ke dept tertentu ===
    const userTarget = await User.findAll({
      attributes: ['fcm_token'],
      where: {
        fcm_token: { [Op.ne]: null },
        dept: { [Op.in]: ['IT LEETEX', 'PPC LEETEX', 'IT'] }
      }
    });

    const tokens = userTarget.map(u => u.fcm_token);

    if (tokens.length > 0) {
      await firebaseAdmin.messaging().sendEachForMulticast({
        tokens,
        notification: {
          title: 'Permintaan Barcode Baru 📦 (via Web)',
          body: `${name ?? 'User Web'} (${jabatan ?? ''} ${dept ?? ''}) membuat permintaan Barcode baru.`,
        },
        data: {
          id: request.id.toString(),
          page: 'barcode_request'
        },
      });

      console.log("NOTIF FCM TERKIRIM KE:", tokens.length, "device");
    } else {
      console.log("TIDAK ADA TOKEN FCM UNTUK DEPT TARGET");
    }

    return res.status(201).json({
      message: "Barcode request berhasil dibuat & notifikasi terkirim!",
      data: request
    });

  } catch (err) {
    console.error("ERROR CREATE WEB BARCODE:", err);
    return res.status(500).json({ message: err.message });
  }
};
