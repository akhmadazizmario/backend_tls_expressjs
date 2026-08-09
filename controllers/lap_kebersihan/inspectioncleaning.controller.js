const {
  InspectioncleaningReports,
  InspectioncleaningAnswers,
  InspectioncleaningPhotos,
  Questionscleaning,
  Categoriescleaning,
  User
} = require('../../models');

// const { Op } = require('sequelize');
const ExcelJS = require("exceljs");
const dayjs = require("dayjs");


const { Op } = require('sequelize');
const fs = require('fs');
const path = require('path');


// Helper untuk menghapus file agar tidak berulang-ulang kodenya
const deletePhysicalFiles = (files) => {
  files.forEach(file => {
    // process.cwd() adalah folder root backend kamu
    const filename = file.filename || file.photo_url || file;
    const filePath = path.join(process.cwd(), 'uploads', 'inspection', filename);
    
    console.log("Mencoba menghapus file (Helper):", filePath);

    if (fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch (err) {
        console.error("Gagal hapus file:", filePath, err);
      }
    }
  });
};
// ======================================================
// ✅ USER CREATE REPORT + ANSWERS + MULTIPLE PHOTOS
// ======================================================
exports.createReport = async (req, res) => {
  let t;
  try {
    const { user_id, category_id, inspection_date, notes } = req.body;
    const answers = req.body.answers ? JSON.parse(req.body.answers) : [];

    // 1️⃣ Strict duplicate check (CEK SEBELUM TRANSACTION)
    const existingReport = await InspectioncleaningReports.findOne({
      where: { category_id, inspection_date }
    });

    if (existingReport) {
      // PENTING: Jika sudah ada laporan, hapus gambar yang baru saja terupload oleh multer
      if (req.files && req.files.length > 0) {
        deletePhysicalFiles(req.files);
      }
      return res.status(400).json({
        message: 'Kategori ini sudah diinspeksi hari ini.'
      });
    }

    t = await InspectioncleaningReports.sequelize.transaction();

    // 2️⃣ Create report
    const report = await InspectioncleaningReports.create(
      { user_id, category_id, inspection_date, notes },
      { transaction: t }
    );

    // 3️⃣ Insert answers
    if (answers.length > 0) {
      for (const item of answers) {
        const question = await Questionscleaning.findByPk(item.question_id);
        await InspectioncleaningAnswers.create({
          report_id: report.id,
          question_id: item.question_id,
          question_text_snapshot: question ? question.question_text : 'Question not found',
          answer: item.answer,
          note: item.note || ''
        }, { transaction: t });
      }
    }

    // 4️⃣ Insert photos
    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        await InspectioncleaningPhotos.create({
          report_id: report.id,
          photo_url: file.filename
        }, { transaction: t });
      }
    }

    await t.commit();
    res.status(201).json({ message: 'Inspection report created successfully', report_id: report.id });

  } catch (error) {
    if (t) await t.rollback();
    // Jika error di tengah jalan, hapus gambar yang sudah terlanjur diupload
    if (req.files && req.files.length > 0) {
      deletePhysicalFiles(req.files);
    }
    console.error('ERROR CREATE REPORT:', error);
    res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
  }
};

// ======================================================
// ✅ ADMIN GET ALL REPORTS
// ======================================================
exports.getAllReports = async (req, res) => {
  try {
    const { date } = req.query;

    let whereCondition = {};

    if (date) {
      whereCondition.inspection_date = date;
    }

    const reports = await InspectioncleaningReports.findAll({
      where: whereCondition,
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'name']
        },
        {
          model: Categoriescleaning,
          as: 'category',
          attributes: ['id', 'name']
        },
        {
          model: InspectioncleaningPhotos,
          as: 'photos'
        }
      ],
      order: [['inspection_date', 'DESC']]
    });

    res.json(reports);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ======================================================
// ✅ ADMIN GET DETAIL REPORT
// ======================================================
exports.getReportDetail = async (req, res) => {
  try {
    const { id } = req.params;

    const report = await InspectioncleaningReports.findByPk(id, {
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'name']
        },
        {
          model: Categoriescleaning,
          as: 'category',
          attributes: ['id', 'name']
        },
        {
          model: InspectioncleaningAnswers,
          as: 'answers'
        },
        {
          model: InspectioncleaningPhotos,
          as: 'photos'
        }
      ]
    });

    if (!report) {
      return res.status(404).json({ message: 'Report not found' });
    }

    res.json(report);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ======================================================
// ✅ DELETE REPORT + DELETE FILE FISIK
// ======================================================
exports.deleteReport = async (req, res) => {
  try {
    const { id } = req.params;

    const report = await InspectioncleaningReports.findByPk(id, {
      include: [{ model: InspectioncleaningPhotos, as: 'photos' }]
    });

    if (!report) {
      return res.status(404).json({ message: 'Report not found' });
    }

    // 1️⃣ Hapus file fisik menggunakan path absolut root
    if (report.photos && report.photos.length > 0) {
      report.photos.forEach(photo => {
        // Gunakan process.cwd() agar tidak pusing dengan ../..
        const filePath = path.join(process.cwd(), 'uploads', 'inspection', photo.photo_url);
        
        console.log("Menghapus file report:", filePath);

        if (fs.existsSync(filePath)) {
          try {
            fs.unlinkSync(filePath);
          } catch (err) {
            console.error("Gagal menghapus file:", photo.photo_url, err);
          }
        }
      });
    }

    // 2️⃣ Hapus data di database
    await report.destroy();

    res.json({ message: 'Report deleted successfully' });
  } catch (error) {
    console.error("ERROR DELETE:", error);
    res.status(500).json({ error: error.message });
  }
};

exports.exportExcel = async (req, res) => {
  try {
    const { date } = req.query;
    if (!date) return res.status(400).json({ message: "Tanggal wajib dipilih" });

    // 1. Sertakan model Photos agar gambar bisa ditarik
    const reports = await InspectioncleaningReports.findAll({
      where: { inspection_date: date },
      include: [
        { model: User, as: 'user' },
        { model: Categoriescleaning, as: 'category' },
        { model: InspectioncleaningAnswers, as: 'answers' },
        { model: InspectioncleaningPhotos, as: 'photos' } // Tambahkan ini
      ]
    });

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Inspection Report");

    const thinBorder = {
      top: { style: 'thin' }, left: { style: 'thin' },
      bottom: { style: 'thin' }, right: { style: 'thin' }
    };

    const centerStyle = { vertical: 'middle', horizontal: 'center' };

    // Atur Lebar Kolom
    const colWidths = [35, 10, 10, 20]; 
    ['A','B','C','D'].forEach((col, idx) => worksheet.getColumn(col).width = colWidths[idx]);
    worksheet.getColumn('E').width = 5; 
    ['F','G','H','I'].forEach((col, idx) => worksheet.getColumn(col).width = colWidths[idx]);

    let startRow = 1;
    let maxRowInSet = 1;

    for (let i = 0; i < reports.length; i++) {
      const report = reports[i];
      const isEven = i % 2 !== 0; 
      const colOffset = isEven ? 5 : 0; 
      
      let r = startRow;
      const getCol = (idx) => String.fromCharCode(65 + idx + colOffset);

      // --- HEADER ---
      worksheet.mergeCells(`${getCol(0)}${r}:${getCol(2)}${r}`);
      const catCell = worksheet.getCell(`${getCol(0)}${r}`);
      catCell.value = report.category.name.toUpperCase();
      catCell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      catCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4E73DF' } };
      catCell.border = thinBorder;

      worksheet.mergeCells(`${getCol(3)}${r}:${getCol(3)}${r + 2}`);
      const staffCell = worksheet.getCell(`${getCol(3)}${r}`);
      staffCell.value = "AREA PETUGAS";
      staffCell.alignment = centerStyle;
      staffCell.font = { size: 9, bold: true };
      staffCell.border = thinBorder;
      r++;

      // --- WAKTU ---
      const waktuLabel = worksheet.getCell(`${getCol(0)}${r}`);
      waktuLabel.value = "Waktu";
      waktuLabel.border = thinBorder;
      worksheet.mergeCells(`${getCol(1)}${r}:${getCol(2)}${r}`);
      const waktuVal = worksheet.getCell(`${getCol(1)}${r}`);
      waktuVal.value = dayjs(report.inspection_date).format("DD MMMM YYYY");
      waktuVal.border = thinBorder;
      waktuVal.alignment = centerStyle;
      r++;

      // --- USER & YA/TIDAK ---
      const userCell = worksheet.getCell(`${getCol(0)}${r}`);
      userCell.value = `Petugas: ${report.user?.name || '-'}`;
      userCell.font = { size: 9, italic: true };
      userCell.border = thinBorder;
      const yaHead = worksheet.getCell(`${getCol(1)}${r}`);
      yaHead.value = "Ya"; yaHead.alignment = centerStyle; yaHead.border = thinBorder;
      const tdkHead = worksheet.getCell(`${getCol(2)}${r}`);
      tdkHead.value = "Tidak"; tdkHead.alignment = centerStyle; tdkHead.border = thinBorder;
      r++;

      // --- PERTANYAAN ---
      for (const ans of report.answers) {
        const qCell = worksheet.getCell(`${getCol(0)}${r}`);
        qCell.value = ans.question_text_snapshot;
        qCell.border = thinBorder;

        const yCell = worksheet.getCell(`${getCol(1)}${r}`);
        const nCell = worksheet.getCell(`${getCol(2)}${r}`);
        yCell.border = thinBorder; nCell.border = thinBorder;
        yCell.alignment = centerStyle; nCell.alignment = centerStyle;

        if (ans.answer.toLowerCase() === "ya") {
          yCell.value = "✔";
          yCell.font = { color: { argb: 'FF00B050' }, bold: true };
        } else {
          nCell.value = "✔";
          nCell.font = { color: { argb: 'FFFF0000' }, bold: true };
        }
        worksheet.getCell(`${getCol(3)}${r}`).border = thinBorder;
        r++;
      }

      // --- FOTO DOKUMENTASI (BARU) ---
      if (report.photos && report.photos.length > 0) {
        // Tambah Label Foto
        worksheet.mergeCells(`${getCol(0)}${r}:${getCol(3)}${r}`);
        const photoLabel = worksheet.getCell(`${getCol(0)}${r}`);
        photoLabel.value = "FOTO DOKUMENTASI";
        photoLabel.font = { size: 8, bold: true };
        photoLabel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } };
        photoLabel.border = thinBorder;
        r++;

        for (const photo of report.photos) {
          const imagePath = path.join(process.cwd(), 'uploads', 'inspection', photo.photo_url);
          
          if (fs.existsSync(imagePath)) {
            const imageId = workbook.addImage({
              filename: imagePath,
              extension: 'jpeg',
            });

            // Set tinggi baris agar gambar tidak tertutup (sekitar 120 pixel)
            worksheet.getRow(r).height = 90; 

            // Masukkan gambar ke kolom pertama (A atau F)
            // Edit col: colOffset (0 atau 5), row: r-1 (karena index base 0)
            worksheet.addImage(imageId, {
              tl: { col: colOffset + 0.1, row: r - 1 + 0.1 }, // sedikit margin
              ext: { width: 120, height: 115 }
            });
            
            // Beri border kosong pada cell gambar agar terlihat rapi
            worksheet.getCell(`${getCol(0)}${r}`).border = thinBorder;
            worksheet.getCell(`${getCol(1)}${r}`).border = thinBorder;
            worksheet.getCell(`${getCol(2)}${r}`).border = thinBorder;
            worksheet.getCell(`${getCol(3)}${r}`).border = thinBorder;
            
            r++;
          }
        }
      }

      // Track baris paling bawah
      if (r > maxRowInSet) maxRowInSet = r;

      if (isEven || i === reports.length - 1) {
        startRow = maxRowInSet + 2;
      }
    }

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename=Laporan_Inspection_${date}.xlsx`);

    await workbook.xlsx.write(res);
    res.end();

  } catch (error) {
    console.error("EXCEL EXPORT ERROR:", error);
    res.status(500).json({ error: error.message });
  }
};


// ======================================================
// ✅ USER CREATE REPORT + ANSWERS (STRICT DUPLICATE CHECK)
// ======================================================
// exports.createReport = async (req, res) => {
//   // Pastikan transaction didefinisikan di luar try agar catch bisa mengaksesnya
//   let t; 
  
//   try {
//     t = await InspectioncleaningReports.sequelize.transaction();

//     const { user_id, category_id, inspection_date, notes, answers } = req.body;

//     // 1. Validasi field wajib
//     if (!user_id || !category_id || !inspection_date) {
//       await t.rollback();
//       return res.status(400).json({ message: 'Data tidak lengkap (User, Kategori, atau Tanggal kosong)' });
//     }

//     // 2. CEK DUPLIKAT (Hanya berdasarkan tabel report itu sendiri)
//     const existingReport = await InspectioncleaningReports.findOne({
//       where: {
//         category_id: category_id,
//         inspection_date: inspection_date
//       }
//       // Kita hapus "include: [User]" agar tidak menyebabkan error relasi
//     });

//     if (existingReport) {
//       await t.rollback();
//       return res.status(400).json({ 
//         message: 'Kategori ini sudah diinspeksi hari ini. Tidak boleh melakukan inspeksi ganda pada tanggal yang sama.' 
//       });
//     }

//     // 3. Jika lolos pengecekan, buat report baru
//     const report = await InspectioncleaningReports.create({
//       user_id,
//       category_id,
//       inspection_date,
//       notes
//     }, { transaction: t });

//     // 4. Insert semua jawaban
//     if (answers && answers.length > 0) {
//       for (const item of answers) {
//         // Ambil snapshot teks pertanyaan agar jika di masa depan pertanyaan diubah, data lama tetap akurat
//         const question = await Questionscleaning.findByPk(item.question_id);
        
//         await InspectioncleaningAnswers.create({
//           report_id: report.id,
//           question_id: item.question_id,
//           question_text_snapshot: question ? question.question_text : "Question not found",
//           answer: item.answer,
//           note: item.note || ""
//         }, { transaction: t });
//       }
//     }

//     // 5. Commit transaksi jika semua berhasil
//     await t.commit();

//     res.status(201).json({
//       message: 'Inspection report created successfully',
//       report_id: report.id
//     });

//   } catch (error) {
//     // 6. Rollback jika terjadi error teknis
//     if (t) await t.rollback();
    
//     // Log error ke terminal backend agar Anda bisa melihat jika ada masalah struktur tabel
//     console.error("CRITICAL ERROR IN CREATEREPORT:", error);
    
//     res.status(500).json({ 
//       error: "Terjadi kesalahan internal server", 
//       details: error.message 
//     });
//   }
// };

// ======================================================
// ✅ ADMIN GET ALL REPORTS (FILTER TANGGAL)
// ======================================================
// exports.getAllReports = async (req, res) => {
//   try {

//     const { date } = req.query;

//     let whereCondition = {};

//     if (date) {
//       whereCondition.inspection_date = date;
//     }

//     const reports = await InspectioncleaningReports.findAll({
//       where: whereCondition,
//       include: [
//         {
//           model: User,
//           as: 'user',
//           attributes: ['id', 'name']
//         },
//         {
//           model: Categoriescleaning,
//           as: 'category',
//           attributes: ['id', 'name']
//         }
//       ],
//       order: [['inspection_date', 'DESC']]
//     });

//     res.json(reports);

//   } catch (error) {
//     res.status(500).json({ error: error.message });
//   }
// };



// ======================================================
// ✅ ADMIN GET DETAIL REPORT + ANSWERS
// ======================================================
// exports.getReportDetail = async (req, res) => {
//   try {

//     const { id } = req.params;

//     const report = await InspectioncleaningReports.findByPk(id, {
//       include: [
//         {
//           model: User,
//           as: 'user',
//           attributes: ['id', 'name']
//         },
//         {
//           model: Categoriescleaning,
//           as: 'category',
//           attributes: ['id', 'name']
//         },
//         {
//           model: InspectioncleaningAnswers,
//           as: 'answers'
//         }
//       ]
//     });

//     if (!report) {
//       return res.status(404).json({ message: 'Report not found' });
//     }

//     res.json(report);

//   } catch (error) {
//     res.status(500).json({ error: error.message });
//   }
// };



// ======================================================
// ✅ DELETE REPORT (ADMIN)
// ======================================================
// exports.deleteReport = async (req, res) => {
//   try {

//     const { id } = req.params;

//     const report = await InspectioncleaningReports.findByPk(id);

//     if (!report) {
//       return res.status(404).json({ message: 'Report not found' });
//     }

//     await report.destroy();

//     res.json({ message: 'Report deleted successfully' });

//   } catch (error) {
//     res.status(500).json({ error: error.message });
//   }
// };


// exports.exportExcel = async (req, res) => {
//   try {
//     const { date } = req.query;
//     if (!date) return res.status(400).json({ message: "Tanggal wajib dipilih" });

//     const reports = await InspectioncleaningReports.findAll({
//       where: { inspection_date: date },
//       include: [
//         { model: User, as: 'user' },
//         { model: Categoriescleaning, as: 'category' },
//         { model: InspectioncleaningAnswers, as: 'answers' }
//       ]
//     });

//     const workbook = new ExcelJS.Workbook();
//     const worksheet = workbook.addWorksheet("Inspection Report");

//     // Styling Border & Alignment
//     const thinBorder = {
//       top: { style: 'thin' }, left: { style: 'thin' },
//       bottom: { style: 'thin' }, right: { style: 'thin' }
//     };

//     const centerStyle = { vertical: 'middle', horizontal: 'center' };

//     // Atur Lebar Kolom (A-D Kiri, F-I Kanan)
//     const colWidths = [35, 10, 10, 20]; // Pertanyaan, Ya, Tidak, Area Petugas
//     ['A','B','C','D'].forEach((col, idx) => worksheet.getColumn(col).width = colWidths[idx]);
//     worksheet.getColumn('E').width = 5; // Spacer tengah
//     ['F','G','H','I'].forEach((col, idx) => worksheet.getColumn(col).width = colWidths[idx]);

//     let startRow = 1;
//     let maxRowInSet = 1;

//     for (let i = 0; i < reports.length; i++) {
//       const report = reports[i];
//       const isEven = i % 2 !== 0; // Index 1, 3, 5 dst adalah posisi Kanan
//       const colOffset = isEven ? 5 : 0; // Geser 5 kolom ke kanan (mulai dari F)
      
//       let r = startRow;

//       // Fungsi bantu untuk mendapatkan alamat cell berdasarkan offset
//       const getCol = (idx) => String.fromCharCode(65 + idx + colOffset); // 65 = 'A'

//       // 1. Header Kategori & Area Petugas
//       worksheet.mergeCells(`${getCol(0)}${r}:${getCol(2)}${r}`);
//       const catCell = worksheet.getCell(`${getCol(0)}${r}`);
//       catCell.value = report.category.name.toUpperCase();
//       catCell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
//       catCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4E73DF' } }; // Warna Biru Modern
//       catCell.border = thinBorder;

//       worksheet.mergeCells(`${getCol(3)}${r}:${getCol(3)}${r + 2}`);
//       const staffCell = worksheet.getCell(`${getCol(3)}${r}`);
//       staffCell.value = "AREA PETUGAS";
//       staffCell.alignment = centerStyle;
//       staffCell.font = { size: 9, bold: true };
//       staffCell.border = thinBorder;

//       r++;

//       // 2. Waktu
//       const waktuLabel = worksheet.getCell(`${getCol(0)}${r}`);
//       waktuLabel.value = "Waktu";
//       waktuLabel.border = thinBorder;

//       worksheet.mergeCells(`${getCol(1)}${r}:${getCol(2)}${r}`);
//       const waktuVal = worksheet.getCell(`${getCol(1)}${r}`);
//       waktuVal.value = dayjs(report.inspection_date).format("DD MMMM YYYY");
//       waktuVal.border = thinBorder;
//       waktuVal.alignment = { horizontal: 'center' };

//       r++;

//       // 3. User & Ya/Tidak
//       const userCell = worksheet.getCell(`${getCol(0)}${r}`);
//       userCell.value = `Petugas: ${report.user?.name || '-'}`;
//       userCell.font = { size: 9, italic: true };
//       userCell.border = thinBorder;

//       const yaHead = worksheet.getCell(`${getCol(1)}${r}`);
//       yaHead.value = "Ya";
//       yaHead.alignment = centerStyle;
//       yaHead.border = thinBorder;

//       const tdkHead = worksheet.getCell(`${getCol(2)}${r}`);
//       tdkHead.value = "Tidak";
//       tdkHead.alignment = centerStyle;
//       tdkHead.border = thinBorder;

//       r++;

//       // 4. Pertanyaan
//       for (const ans of report.answers) {
//         const qCell = worksheet.getCell(`${getCol(0)}${r}`);
//         qCell.value = ans.question_text_snapshot;
//         qCell.border = thinBorder;

//         const yCell = worksheet.getCell(`${getCol(1)}${r}`);
//         const nCell = worksheet.getCell(`${getCol(2)}${r}`);
//         yCell.border = thinBorder;
//         nCell.border = thinBorder;
//         yCell.alignment = centerStyle;
//         nCell.alignment = centerStyle;

//         if (ans.answer.toLowerCase() === "ya") {
//           yCell.value = "✔";
//           yCell.font = { color: { argb: 'FF00B050' }, bold: true };
//         } else {
//           nCell.value = "✔";
//           nCell.font = { color: { argb: 'FFFF0000' }, bold: true };
//         }

//         // Garis kolom Area Petugas agar konsisten ke bawah
//         worksheet.getCell(`${getCol(3)}${r}`).border = thinBorder;
//         r++;
//       }

//       // Track baris paling bawah dalam satu set (Kiri/Kanan)
//       if (r > maxRowInSet) maxRowInSet = r;

//       // Jika sudah memproses data Kanan (Genap), geser startRow untuk set berikutnya di bawahnya
//       if (isEven || i === reports.length - 1) {
//         startRow = maxRowInSet + 2; // Space 2 baris di bawah setiap set
//       }
//     }

//     res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
//     res.setHeader("Content-Disposition", `attachment; filename=Laporan_Inspection_Grid_${date}.xlsx`);

//     await workbook.xlsx.write(res);
//     res.end();

//   } catch (error) {
//     res.status(500).json({ error: error.message });
//   }
// };
