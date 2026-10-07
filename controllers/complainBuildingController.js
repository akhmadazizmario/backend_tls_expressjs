const { ComplainBuilding, User } = require('../models');
const { Op } = require('sequelize'); 

const puppeteer = require('puppeteer');
const ExcelJS = require('exceljs');

const dayjs = require('dayjs');
const ejs = require('ejs');

const fs = require('fs');
const path = require('path');
const firebaseAdmin = require('firebase-admin');

function parseDateRange(req) {
  const from = req.query.from ? dayjs(req.query.from).startOf('day').toDate() : null;
  const to = req.query.to ? dayjs(req.query.to).endOf('day').toDate() : null;
  return { from, to };
}

module.exports = {
  // CREATE COMPLAIN (user pelapor)
  async create(req, res) {
    try {
      const userId = req.user.id;
      const { keluhan, kategori, deadline, lokasi } = req.body;
      const image1 = req.file ? req.file.filename : null;

      const complain = await ComplainBuilding.create({
        user_id: userId,
        keluhan,
        kategori,
        deadline,
        lokasi,
        image1
      });

      // === Bagian Notifikasi Push ===
      const users = await User.findAll({
        attributes: ['fcm_token'],
        where: { fcm_token: { [Op.ne]: null } }
      });
      const fcmTokens = users.map(user => user.fcm_token);
      console.log(`Ditemukan ${fcmTokens.length} token FCM yang akan dikirimkan notifikasi.`);

      if (fcmTokens.length > 0) {
        const messagePayload = {
          notification: {
            title: `Keluhan Building Baru di ${lokasi} 🔔`,
            body: `Kategori: ${kategori}\nKeluhan: ${keluhan}\nDeadline: ${deadline}`
          },
          data: {
            complainId: complain.id.toString(),
            page: 'complain_detail'
          }
        };

        try {
            const response = await firebaseAdmin.messaging().sendEachForMulticast({
                ...messagePayload,
                tokens: fcmTokens
            });
            console.log('Notifikasi ke semua pengguna berhasil dikirim:', response.successCount);
            if (response.failureCount > 0) {
                response.responses.forEach((resp) => {
                    if (!resp.success) {
                        console.error('Gagal mengirim notifikasi:', resp.error);
                    }
                });
            }
        } catch (error) {
            console.error('Error saat mengirim notifikasi multicast:', error);
        }
      } else {
        console.log('Tidak ada token FCM yang ditemukan di database. Notifikasi tidak dikirim.');
      }

      // === SOCKET.IO EMIT ===
      const io = req.app.get('io');
      io.emit('complain:new', complain);
      res.status(201).json(complain);
    } catch (err) {
      console.error('Error saat membuat komplain:', err);
      res.status(500).json({ message: err.message });
    }
  },

  // UPDATE COMPLAIN (pelapor hanya bisa update image1, deadline, keluhan, lokasi, status)
//   async updateByReporter(req, res) {
//     try {
//       const userId = req.user.id;
//       const { id } = req.params;
//       const complain = await ComplainBuilding.findByPk(id);

//       if (!complain) return res.status(404).json({ message: 'Not found' });
//       if (complain.user_id !== userId) return res.status(403).json({ message: 'Forbidden' });

//       const { keluhan, deadline, lokasi, status } = req.body;
//       if (req.file) complain.image1 = req.file.filename;

//       complain.keluhan = keluhan || complain.keluhan;
//       complain.deadline = deadline || complain.deadline;
//       complain.lokasi = lokasi || complain.lokasi;
//       if (status) complain.status = status;

//       await complain.save();

//       // === SOCKET.IO EMIT ===
//       const io = req.app.get('io');
//       io.emit('complain:updated', complain);

//       res.json(complain);
//     } catch (err) {
//       res.status(500).json({ message: err.message });
//     }
//   },
async updateByReporter(req, res) {
    try {
        const userId = req.user.id;
        const { id } = req.params;
        const complain = await ComplainBuilding.findByPk(id);

        if (!complain) return res.status(404).json({ message: 'Not found' });
        if (complain.user_id !== userId) return res.status(403).json({ message: 'Forbidden' });

        const { keluhan, deadline, lokasi, status } = req.body;
        if (req.file) complain.image1 = req.file.filename;

        complain.keluhan = keluhan || complain.keluhan;
        complain.deadline = deadline || complain.deadline;
        complain.lokasi = lokasi || complain.lokasi;
        if (status) complain.status = status;

        await complain.save();

        // --- Tambahan untuk Notifikasi ---
        // Cek jika complain memiliki worker_id
        if (complain.worker_id) {
            const worker = await User.findByPk(complain.worker_id, {
                attributes: ['fcm_token', 'name']
            });

            // Kirim notifikasi jika pekerja ditugaskan
            if (worker && worker.fcm_token) {
                const message = {
                    notification: {
                        title: `Pembaruan Komplain #${complain.id}`,
                        body: `Komplain telah diperbarui oleh pelapor. Cek detailnya sekarang.`
                    },
                    data: {
                        complainId: complain.id.toString(),
                        page: 'complain_detail'
                    },
                    token: worker.fcm_token
                };

                try {
                    await firebaseAdmin.messaging().send(message);
                    console.log(`Notifikasi berhasil dikirim ke pekerja: ${worker.name}`);
                } catch (error) {
                    console.error('Gagal mengirim notifikasi:', error);
                }
            } else {
                console.log('Pekerja belum memiliki token FCM atau tidak ditemukan.');
            }
        } else {
            console.log('Komplain belum ditugaskan ke pekerja. Notifikasi tidak dikirim.');
        }
        // --- Akhir Tambahan untuk Notifikasi ---

        // === SOCKET.IO EMIT ===
        const io = req.app.get('io');
        io.emit('complain:updated', complain);

        res.json(complain);
    } catch (err) {
        console.error("Error in updateByReporter:", err);
        res.status(500).json({ message: err.message });
    }
},

  // UPDATE OLEH PEKERJA (hanya boleh upload image2, otomatis status review)
//   async updateByWorker(req, res) {
//     try {
//       const userId = req.user.id;
//       const { id } = req.params;
//       const complain = await ComplainBuilding.findByPk(id);

//       if (!complain) return res.status(404).json({ message: 'Not found' });
//       if (complain.worker_id !== userId) return res.status(403).json({ message: 'Forbidden' });

//       if (req.file) {
//         complain.image2 = req.file.filename;
//         complain.status = 'review'; // otomatis jadi review
//       }

//       await complain.save();

//       // === SOCKET.IO EMIT ===
//       const io = req.app.get('io');
//       io.emit('complain:workerUpdated', complain);

//       res.json(complain);
//     } catch (err) {
//       res.status(500).json({ message: err.message });
//     }
//   },

async updateByWorker (req, res) {
    try {
        const userId = req.user.id;
        const { id } = req.params;
        const complain = await ComplainBuilding.findByPk(id);

        if (!complain) return res.status(404).json({ message: 'Not found' });
        if (complain.worker_id !== userId) return res.status(403).json({ message: 'Forbidden' });

        if (req.file) {
            complain.image2 = req.file.filename;
            complain.status = 'review'; // otomatis jadi review
        }

        await complain.save();

        // --- TAMBAHAN UNTUK NOTIFIKASI ---
        // 1. Dapatkan data pelapor dari complain.user_id
        const reporter = await User.findByPk(complain.user_id, {
            attributes: ['fcm_token']
        });

        // 2. Kirim notifikasi ke pelapor
        if (reporter && reporter.fcm_token) {
            const message = {
                notification: {
                    title: `Komplain #${complain.id} Selesai! 🎉`,
                    body: `Komplain Anda telah selesai diperbaiki. Silakan periksa hasilnya.`
                },
                data: {
                    complainId: complain.id.toString(),
                    page: 'complain_detail'
                },
                token: reporter.fcm_token
            };

            try {
                await firebaseAdmin.messaging().send(message);
                console.log(`Notifikasi berhasil dikirim ke pelapor: ${complain.user_id}`);
            } catch (error) {
                console.error('Gagal mengirim notifikasi ke pelapor:', error);
            }
        } else {
            console.log('Pelapor tidak memiliki token FCM atau tidak ditemukan.');
        }
        // --- AKHIR TAMBAHAN UNTUK NOTIFIKASI ---

        // === SOCKET.IO EMIT ===
        const io = req.app.get('io');
        io.emit('complain:workerUpdated', complain);

        res.json(complain);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
},

  // READ ALL
async list(req, res) {
  try {
    // Ubah logika tanggal dari 3 bulan menjadi 12 bulan (1 tahun)
    const oneYearAgo = new Date();
    oneYearAgo.setMonth(oneYearAgo.getMonth() - 12);

    const data = await ComplainBuilding.findAll({
      // Urutkan data dari yang terbaru ke terlama
      order: [
        ['createdAt', 'DESC'], 
      ],
      where: {
        createdAt: {
          // Gunakan tanggal yang sudah diubah
          [Op.gte]: oneYearAgo,
        },
      },
      include: [
        {
          model: User,
          as: 'pelapor',
          attributes: ['name', 'image']
        },
        {
          model: User,
          as: 'pekerja',
          attributes: ['name', 'image']
        }
      ]
    });
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Internal Server Error', error: err.message });
  }
},

  // DELETE (hanya pelapor yang boleh)
  async delete(req, res) {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      const complain = await ComplainBuilding.findByPk(id);

      if (!complain) return res.status(404).json({ message: 'Not found' });
      if (complain.user_id !== userId) return res.status(403).json({ message: 'Forbidden' });

      await complain.destroy();

      // === SOCKET.IO EMIT ===
      const io = req.app.get('io');
      io.emit('complain:deleted', { id });

      res.json({ message: 'Deleted' });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  },

  async takeComplain(req, res) {
  try {
    const userId = req.user.id;
    const { id } = req.params;

    const complain = await ComplainBuilding.findByPk(id);

    // 1. Cek apakah komplain ada
    if (!complain) {
      return res.status(404).json({ message: 'Komplain tidak ditemukan.' });
    }

    // 2. Cek apakah komplain sudah memiliki pekerja
    if (complain.worker_id !== null) {
      return res.status(409).json({ message: 'Komplain ini sudah dikerjakan oleh orang lain.' });
    }
    
    // 3. Cek apakah user yang mencoba mengambil adalah pelapornya sendiri
    if (complain.user_id === userId) {
      return res.status(403).json({ message: 'Anda tidak dapat mengambil komplain yang Anda buat sendiri.' });
    }

    // 4. Update data komplain
    complain.worker_id = userId;
    complain.status = 'dalam_proses';
    await complain.save();

    // === SOCKET.IO EMIT ===
    const io = req.app.get('io');
    io.emit('complain:taken', complain);

    return res.status(200).json({ message: 'Komplain berhasil diambil.', complain });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Terjadi kesalahan server.', error: err.message });
  }
},

// async updateStatusByReporter(req, res) {
//   try {
//     const userId = req.user.id;
//     const { id } = req.params;
//     const { status, deadline } = req.body;

//     const complain = await ComplainBuilding.findByPk(id);

//     // 1. Cek komplain
//     if (!complain) {
//       return res.status(404).json({ message: 'Komplain tidak ditemukan.' });
//     }

//     // 2. Verifikasi pelapor
//     if (complain.user_id !== userId) {
//       return res.status(403).json({ message: 'Anda tidak memiliki hak untuk mengubah status komplain ini.' });
//     }

//     // 3. Verifikasi status yang valid
//     if (status !== 'selesai' && status !== 'ditolak') {
//       return res.status(400).json({ message: 'Status tidak valid.' });
//     }

//     // 4. Update status dan deadline
//     complain.status = status;
//     if (status === 'ditolak' && deadline) {
//         complain.deadline = new Date(deadline);
//         // Optional: Reset worker_id agar bisa diambil ulang
//         complain.worker_id = null;
//         // Optional: Hapus image2
//         if (complain.image2) {
//           const fs = require('fs');
//           const path = require('path');
//           const imagePath = path.join('uploads/building', complain.image2);
//           if (fs.existsSync(imagePath)) {
//             fs.unlinkSync(imagePath);
//           }
//           complain.image2 = null;
//         }
//     }

//     await complain.save();

//     // === SOCKET.IO EMIT ===
//     const io = req.app.get('io');
//     io.emit('complain:statusUpdated', complain);

//     return res.status(200).json({ message: 'Status komplain berhasil diperbarui.', complain });
//   } catch (err) {
//     console.error(err);
//     return res.status(500).json({ message: 'Terjadi kesalahan server.', error: err.message });
//   }
// },

async updateStatusByReporter(req, res) {
    try {
        const userId = req.user.id;
        const { id } = req.params;
        const { status, deadline } = req.body;

        const complain = await ComplainBuilding.findByPk(id);

        // 1. Cek komplain
        if (!complain) {
            return res.status(404).json({ message: 'Komplain tidak ditemukan.' });
        }

        // Simpan worker_id sebelum komplain di-update
        const workerId = complain.worker_id;

        // 2. Verifikasi pelapor
        if (complain.user_id !== userId) {
            return res.status(403).json({ message: 'Anda tidak memiliki hak untuk mengubah status komplain ini.' });
        }

        // 3. Verifikasi status yang valid
        if (status !== 'selesai' && status !== 'ditolak') {
            return res.status(400).json({ message: 'Status tidak valid.' });
        }

        // 4. Update status dan deadline
        complain.status = status;
        if (status === 'ditolak' && deadline) {
            complain.deadline = new Date(deadline);
            // Optional: Reset worker_id agar bisa diambil ulang
            complain.worker_id = null;
            // Optional: Hapus image2
            if (complain.image2) {
                const fs = require('fs');
                const path = require('path');
                const imagePath = path.join('uploads/building', complain.image2);
                if (fs.existsSync(imagePath)) {
                    fs.unlinkSync(imagePath);
                }
                complain.image2 = null;
            }
        }

        await complain.save();

        // --- TAMBAHAN UNTUK NOTIFIKASI ---
        if (workerId) {
            const worker = await User.findByPk(workerId, {
                attributes: ['fcm_token', 'name']
            });

            if (worker && worker.fcm_token) {
                let messageTitle;
                let messageBody;
                
                if (status === 'selesai') {
                    messageTitle = `Kerja Bagus! Komplain #${complain.id} Selesai 🎉`;
                    messageBody = `Pelapor telah mengonfirmasi pekerjaan Anda.`;
                } else if (status === 'ditolak') {
                    messageTitle = `Komplain #${complain.id} Ditolak ⚠️`;
                    messageBody = `Pekerjaan Anda ditolak oleh pelapor. Mohon periksa kembali.`;
                }

                const message = {
                    notification: {
                        title: messageTitle,
                        body: messageBody
                    },
                    data: {
                        complainId: complain.id.toString(),
                        page: 'complain_detail'
                    },
                    token: worker.fcm_token
                };

                try {
                    await firebaseAdmin.messaging().send(message);
                    console.log(`Notifikasi status berhasil dikirim ke pekerja: ${worker.name}`);
                } catch (error) {
                    console.error('Gagal mengirim notifikasi status:', error);
                }
            }
        } else {
            console.log('Komplain belum ditugaskan ke pekerja. Notifikasi tidak dikirim.');
        }
        // --- AKHIR TAMBAHAN UNTUK NOTIFIKASI ---

        // === SOCKET.IO EMIT ===
        const io = req.app.get('io');
        io.emit('complain:statusUpdated', complain);

        return res.status(200).json({ message: 'Status komplain berhasil diperbarui.', complain });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: 'Terjadi kesalahan server.', error: err.message });
    }
},

//----------------------------------------------- WEB -----------------------------

async getBuildingReport(req, res) {
  try {
    const { from, to } = parseDateRange(req);
    const where = {};

    // kalau ada filter tanggal, baru tambahkan ke where
    if (from && to) {
      where.createdAt = { [Op.between]: [from, to] };
    }

    const rows = await ComplainBuilding.findAll({
  where,
  include: [
    { model: User, as: 'pelapor', attributes: ['id', 'name', 'email'] },
    { model: User, as: 'pekerja', attributes: ['id', 'name'] }
  ],
  order: [['createdAt', 'DESC']]
});


    res.json({ data: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error', error: err.message });
  }
},

async generateBuildingPdf(req, res) {
    const io = req.app.get('io');
    try {
        const { from, to } = parseDateRange(req);
        const where = {};

        if (from && to) {
            where.createdAt = { [Op.between]: [from, to] };
        }

        const rows = await ComplainBuilding.findAll({
            where,
            include: [
                { model: User, as: 'pelapor', attributes: ['id', 'name', 'email'] },
                { model: User, as: 'pekerja', attributes: ['id', 'name'] }
            ],
            order: [['createdAt', 'DESC']]
        });

        // Render EJS template to HTML
        const templatePath = path.join(__dirname, '..', 'templates', 'report_template.ejs');
        const html = await ejs.renderFile(templatePath, { rows, from: req.query.from, to: req.query.to, dayjs });

        // Generate filename
        const ts = Date.now();
        const filename = `report-building-${ts}.pdf`;

        // Launch Puppeteer browser
        const browser = await puppeteer.launch({ args: ['--no-sandbox', '--disable-setuid-sandbox'] });
        const page = await browser.newPage();
        await page.setContent(html, { waitUntil: 'networkidle0' });

        if (io) io.emit('report:progress', { step: 'rendering_html' });

        // Generate PDF buffer directly instead of saving to a file
        const pdfBuffer = await page.pdf({ format: 'A4', printBackground: true });

        await browser.close();

        // Set headers for direct download
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

        // Send the PDF buffer as a response
        res.send(pdfBuffer);

        if (io) io.emit('report:progress', { step: 'pdf_streamed' });

    } catch (err) {
        console.error('PDF generation error:', err);
        res.status(500).json({ message: 'Failed to generate PDF', error: err.message });
    }
},

// async generateBuildingExcel(req, res) {
//     const io = req.app.get('io');
//     try {
//         const { from, to } = parseDateRange(req);
//         const where = {};

//         if (from && to) {
//             where.createdAt = { [Op.between]: [from, to] };
//         }

//         const rows = await ComplainBuilding.findAll({
//             where,
//             include: [
//                 { model: User, as: 'pelapor', attributes: ['id', 'name', 'email'] },
//                 { model: User, as: 'pekerja', attributes: ['id', 'name'] }
//             ],
//             order: [['createdAt', 'DESC']]
//         });

//         const workbook = new ExcelJS.Workbook();
//         const sheet = workbook.addWorksheet('Laporan Complain');

//         sheet.columns = [
//             { header: 'ID', key: 'id', width: 8 },
//             { header: 'Pelapor', key: 'reporter', width: 20 },
//             { header: 'Dikerjakan Oleh', key: 'worker', width: 20 },
//             { header: 'Keluhan', key: 'keluhan', width: 50 },
//             { header: 'Status', key: 'status', width: 15 },
//             { header: 'Deadline', key: 'deadline', width: 20 },
//             { header: 'Lokasi', key: 'lokasi', width: 20 },
//             { header: 'Tanggal', key: 'createdAt', width: 20 }
//         ];

//         rows.forEach(r => {
//             sheet.addRow({
//                 id: r.id,
//                 reporter: r.pelapor ? r.pelapor.name : '-',
//                 worker: r.pekerja ? r.pekerja.name : '-',
//                 keluhan: r.keluhan,
//                 status: r.status,
//                 deadline: r.deadline ? dayjs(r.deadline).format('YYYY-MM-DD') : '-',
//                 lokasi: r.lokasi || '-',
//                 createdAt: dayjs(r.createdAt).format('YYYY-MM-DD HH:mm')
//             });
//         });

//         const ts = Date.now();
//         const filename = `report-building-${ts}.xlsx`;

//         // Generate Excel buffer instead of saving to a file
//         const excelBuffer = await workbook.xlsx.writeBuffer();

//         // Set headers for direct download
//         res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
//         res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

//         // Send the buffer as a response
//         res.send(excelBuffer);

//         if (io) io.emit('report:progress', { step: 'excel_streamed' });

//     } catch (err) {
//         console.error('Excel generation error:', err);
//         res.status(500).json({ message: 'Failed to generate Excel', error: err.message });
//     }
// }


async generateBuildingExcel(req, res) {
    const io = req.app.get('io');
    try {
        const { from, to } = parseDateRange(req);
        const where = {};

        if (from && to) {
            where.createdAt = { [Op.between]: [from, to] };
        }

        const rows = await ComplainBuilding.findAll({
            where,
            include: [
                { model: User, as: 'pelapor', attributes: ['id', 'name', 'email'] },
                { model: User, as: 'pekerja', attributes: ['id', 'name'] }
            ],
            order: [['createdAt', 'DESC']]
        });

        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet('Laporan Complain');

        // Tambahkan kolom image
        sheet.columns = [
            { header: 'ID', key: 'id', width: 8 },
            { header: 'Pelapor', key: 'reporter', width: 20 },
            { header: 'Dikerjakan Oleh', key: 'worker', width: 20 },
            { header: 'Keluhan', key: 'keluhan', width: 50 },
            { header: 'Status', key: 'status', width: 15 },
            { header: 'Deadline', key: 'deadline', width: 20 },
            { header: 'Lokasi', key: 'lokasi', width: 20 },
            { header: 'Tanggal', key: 'createdAt', width: 20 },
            { header: 'Before', key: 'image1', width: 20 },
            { header: 'After', key: 'image2', width: 20 }
        ];

        let rowIndex = 2; // karena row 1 header
        for (const r of rows) {
            sheet.addRow({
                id: r.id,
                reporter: r.pelapor ? r.pelapor.name : '-',
                worker: r.pekerja ? r.pekerja.name : '-',
                keluhan: r.keluhan,
                status: r.status,
                deadline: r.deadline ? dayjs(r.deadline).format('YYYY-MM-DD') : '-',
                lokasi: r.lokasi || '-',
                createdAt: dayjs(r.createdAt).format('YYYY-MM-DD HH:mm')
            });

            // === Masukkan image1 ===
            if (r.image1) {
                const imagePath1 = path.join(__dirname, '../uploads/building', r.image1);
                if (fs.existsSync(imagePath1)) {
                    const imageId1 = workbook.addImage({
                        filename: imagePath1,
                        extension: path.extname(imagePath1).substring(1), // misal 'png' atau 'jpg'
                    });
                    // tempelkan gambar ke cell (rowIndex, colIndex)
                    sheet.addImage(imageId1, {
                        tl: { col: 8, row: rowIndex - 1 }, // kolom ke-9 (Image1)
                        ext: { width: 80, height: 80 }
                    });
                }
            }

            // === Masukkan image2 ===
            if (r.image2) {
                const imagePath2 = path.join(__dirname, '../uploads/building', r.image2);
                if (fs.existsSync(imagePath2)) {
                    const imageId2 = workbook.addImage({
                        filename: imagePath2,
                        extension: path.extname(imagePath2).substring(1),
                    });
                    sheet.addImage(imageId2, {
                        tl: { col: 9, row: rowIndex - 1 }, // kolom ke-10 (Image2)
                        ext: { width: 80, height: 80 }
                    });
                }
            }

            rowIndex++;
        }

        const ts = Date.now();
        const filename = `report-building-${ts}.xlsx`;

        const excelBuffer = await workbook.xlsx.writeBuffer();

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

        res.send(excelBuffer);

        if (io) io.emit('report:progress', { step: 'excel_streamed' });

    } catch (err) {
        console.error('Excel generation error:', err);
        res.status(500).json({ message: 'Failed to generate Excel', error: err.message });
    }
}



};
