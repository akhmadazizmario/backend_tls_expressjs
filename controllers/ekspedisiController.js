const { sql, poolPromise } = require("../config/mssql");

exports.getReport = async (req, res) => {
  try {
    const { selected_date, xOwner, xPC } = req.query;
    console.log("Query Params:", { selected_date, xOwner, xPC });

    const pool = await poolPromise;
    const result = await pool.request()
      .input("pTableIndex", sql.Int, 68)
      .input("pSelectedDate", sql.DateTime, selected_date ? new Date(selected_date) : null)
      .input("pOwner", sql.VarChar, xOwner || "")
      .input("pPC", sql.VarChar, xPC || "")
      .execute("dbo.repor_scan_ekspedisi");

    res.json({
      success: true,
      data: result.recordset
    });
  } catch (err) {
    console.error("❌ Error getReport:", err);
    res.status(500).json({ success: false, error: err.message });
  }
};

exports.getDailyOutputTotal = async (req, res) => {
  try {
    // 1. Ambil parameter tanggal dari query request (misal: /api/report?startDate=2026-07-01&endDate=2026-07-23)
    const { startDate, endDate } = req.query;
    console.log("Query Params Filter Tanggal:", { startDate, endDate });

    // Validasi input tanggal
    if (!startDate || !endDate) {
      return res.status(400).json({
        success: false,
        message: "TanggalAwal (startDate) dan TanggalAkhir (endDate) wajib diisi!"
      });
    }

    // 2. Ambil instance koneksi database
    const pool = await poolPromise;

    // 3. Eksekusi Stored Procedure dengan memasukkan parameter Tanggal
    const result = await pool
      .request()
      .input("TanggalAwal", sql.Date, startDate)
      .input("TanggalAkhir", sql.Date, endDate)
      .execute("dbo.tls_daily_output_total_20260724");

    // 4. Kirimkan output JSON ke frontend
    res.json({
      success: true,
      total_data: result.recordset.length,
      data: result.recordset
    });

  } catch (err) {
    console.error("❌ Error getDailyOutputTotal:", err);
    res.status(500).json({ 
      success: false, 
      message: "Terjadi kesalahan pada server",
      error: err.message 
    });
  }
};