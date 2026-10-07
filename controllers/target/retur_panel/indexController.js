const { poolPromise, sql } = require("../../../config/mssql");

const getSummaryTolakanDanPerbaikan = async (req, res) => {
  try {
    // Ambil tanggal dari query parameter, jika tidak ada default ke hari ini
    const { filterDate } = req.query;
    const targetDate = filterDate || new Date().toISOString().split("T")[0];

    // Hubungkan ke koneksi MSSQL
    const pool = await poolPromise;

    // Eksekusi Stored Procedure (hanya berisi master xIdp, xMColor, xSize)
    const result = await pool
      .request()
      .input("FilterDate", sql.Date, targetDate)
      .execute("TLS_GetSummaryTolakanDanPerbaikan_20260803");

    // Ambil data yang SUDAH PERNAH diinput/disimpan untuk tanggal yang sama,
    // dari tabel tls_retur_tolakan_20260911 (SP summary di atas TIDAK meng-JOIN tabel ini).
    const savedResult = await pool
      .request()
      .input("FilterDate", sql.Date, targetDate)
      .query(`
        SELECT xIdp, xMColor, xSize, input_tolakan, input_hasilperbaikan
        FROM [dbo].[tls_retur_tolakan_20260911]
        WHERE CAST(xDatetime AS DATE) = @FilterDate
      `);

    // Buat map key gabungan (dinormalisasi: trim + uppercase) supaya tidak meleset
    // karena beda spasi/kapital antara master data dan data tersimpan.
    const normKey = (idp, color, size) =>
      `${String(idp || "").trim().toUpperCase()}|${String(color || "").trim().toUpperCase()}|${String(size || "").trim().toUpperCase()}`;

    const savedMap = new Map();
    for (const row of savedResult.recordset) {
      savedMap.set(normKey(row.xIdp, row.xMColor, row.xSize), row);
    }

    // Gabungkan: kalau ada data tersimpan untuk kombinasi xIdp+xMColor+xSize itu,
    // pakai nilainya (termasuk kalau nilainya 0). Kalau tidak ada, biarkan null
    // supaya frontend tahu ini benar-benar belum pernah diinput.
    const mergedData = result.recordset.map((row) => {
      const saved = savedMap.get(normKey(row.xIdp, row.xMColor, row.xSize));
      return {
        ...row,
        input_tolakan: saved ? saved.input_tolakan : null,
        input_hasilperbaikan: saved ? saved.input_hasilperbaikan : null,
      };
    });

    // Kirim respons JSON
    return res.status(200).json({
      success: true,
      filterDate: targetDate,
      totalRows: mergedData.length,
      data: mergedData,
    });
  } catch (error) {
    console.error("Error executing SP TLS_GetSummaryTolakanDanPerbaikan_20260803:", error);
    return res.status(500).json({
      success: false,
      message: "Terjadi kesalahan pada server saat mengambil data.",
      error: error.message,
    });
  }
};

// --- TAMBAHKAN FUNGSI BARU DI BAWAH INI ---
const manageReturTolakan = async (req, res) => {
  try {
    // Tangkap data dari body request (frontend mengirimkan payload JSON)
    const { 
      action, // Wajib diisi: 'UPSERT' atau 'DELETE'
      xIdp, 
      xMColor, 
      xSize, 
      input_tolakan = 0, 
      input_hasilperbaikan = 0, 
      filterDate // Dari tanggal yang dipilih user
    } = req.body;

    // Validasi sederhana memastikan parameter utama tidak kosong
    if (!action || !xIdp || !xMColor || !xSize || !filterDate) {
      return res.status(400).json({
        success: false,
        message: "Data tidak lengkap. Pastikan action, xIdp, xMColor, xSize, dan filterDate sudah terisi."
      });
    }

    // Hubungkan ke koneksi MSSQL
    const pool = await poolPromise;

    // Eksekusi Stored Procedure TLS_ManageReturTolakan
    await pool
      .request()
      .input("Action", sql.VarChar(10), action)
      .input("xIdp", sql.VarChar(50), xIdp)
      .input("xMColor", sql.VarChar(50), xMColor)
      .input("xSize", sql.VarChar(20), xSize)
      .input("input_tolakan", sql.Int, input_tolakan)
      .input("input_hasilperbaikan", sql.Int, input_hasilperbaikan)
      .input("xDatetime", sql.DateTime, filterDate)
      .execute("tls_upsert_ManageReturTolakan_20260911");

    // Kirim respons sukses
    return res.status(200).json({
      success: true,
      message: `Data berhasil di-${action.toLowerCase()} ke sistem.`
    });

  } catch (error) {
    console.error("Error executing database stored procedured tls_upsert_ManageReturTolakan_20260911:", error);
    return res.status(500).json({
      success: false,
      message: "Terjadi kesalahan pada server saat memproses data.",
      error: error.message,
    });
  }
};

// const getSummaryTolakanDanPerbaikan = async (req, res) => {
//   try {
//     // Ambil tanggal dari query parameter, jika tidak ada default ke hari ini
//     const { filterDate } = req.query;
//     const targetDate = filterDate || new Date().toISOString().split("T")[0];

//     // Hubungkan ke koneksi MSSQL
//     const pool = await poolPromise;

//     // Eksekusi Stored Procedure
//     const result = await pool
//       .request()
//       .input("FilterDate", sql.Date, targetDate)
//       .execute("TLS_GetSummaryTolakanDanPerbaikan_20260803");

//     // Kirim respons JSON
//     return res.status(200).json({
//       success: true,
//       filterDate: targetDate,
//       totalRows: result.recordset.length,
//       data: result.recordset,
//     });
//   } catch (error) {
//     console.error("Error executing SP TLS_GetSummaryTolakanDanPerbaikan_20260803:", error);
//     return res.status(500).json({
//       success: false,
//       message: "Terjadi kesalahan pada server saat mengambil data.",
//       error: error.message,
//     });
//   }
// };

// // --- TAMBAHKAN FUNGSI BARU DI BAWAH INI ---
// const manageReturTolakan = async (req, res) => {
//   try {
//     // Tangkap data dari body request (frontend mengirimkan payload JSON)
//     const { 
//       action, // Wajib diisi: 'UPSERT' atau 'DELETE'
//       xIdp, 
//       xMColor, 
//       xSize, 
//       input_tolakan = 0, 
//       input_hasilperbaikan = 0, 
//       filterDate // Dari tanggal yang dipilih user
//     } = req.body;

//     // Validasi sederhana memastikan parameter utama tidak kosong
//     if (!action || !xIdp || !xMColor || !xSize || !filterDate) {
//       return res.status(400).json({
//         success: false,
//         message: "Data tidak lengkap. Pastikan action, xIdp, xMColor, xSize, dan filterDate sudah terisi."
//       });
//     }

//     // Hubungkan ke koneksi MSSQL
//     const pool = await poolPromise;

//     // Eksekusi Stored Procedure TLS_ManageReturTolakan
//     await pool
//       .request()
//       .input("Action", sql.VarChar(10), action)
//       .input("xIdp", sql.VarChar(50), xIdp)
//       .input("xMColor", sql.VarChar(50), xMColor)
//       .input("xSize", sql.VarChar(20), xSize)
//       .input("input_tolakan", sql.Int, input_tolakan)
//       .input("input_hasilperbaikan", sql.Int, input_hasilperbaikan)
//       .input("xDatetime", sql.DateTime, filterDate)
//       .execute("tls_upsert_ManageReturTolakan_20260911");

//     // Kirim respons sukses
//     return res.status(200).json({
//       success: true,
//       message: `Data berhasil di-${action.toLowerCase()} ke sistem.`
//     });

//   } catch (error) {
//     console.error("Error executing database stored procedured tls_upsert_ManageReturTolakan_20260911:", error);
//     return res.status(500).json({
//       success: false,
//       message: "Terjadi kesalahan pada server saat memproses data.",
//       error: error.message,
//     });
//   }
// };

module.exports = {
  getSummaryTolakanDanPerbaikan,
  manageReturTolakan,
};