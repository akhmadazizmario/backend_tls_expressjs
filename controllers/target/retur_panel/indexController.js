const { poolPromise, sql } = require("../../../config/mssql");

const getSummaryTolakanDanPerbaikan = async (req, res) => {
  try {
    // Ambil tanggal dari query parameter, jika tidak ada default ke hari ini
    const { filterDate } = req.query;
    const targetDate = filterDate || new Date().toISOString().split("T")[0];

    // Hubungkan ke koneksi MSSQL
    const pool = await poolPromise;

    // Eksekusi Stored Procedure
    const result = await pool
      .request()
      .input("FilterDate", sql.Date, targetDate)
      .execute("TLS_GetSummaryTolakanDanPerbaikan_20260803");

    // Kirim respons JSON
    return res.status(200).json({
      success: true,
      filterDate: targetDate,
      totalRows: result.recordset.length,
      data: result.recordset,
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

module.exports = {
  getSummaryTolakanDanPerbaikan,
};