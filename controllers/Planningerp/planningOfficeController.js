const { sql, poolPromise } = require("../../config/mssql");

// 📘 GET ALL
exports.getAll = async (req, res) => {
  try {
    const pool = await poolPromise;
    const result = await pool.request().query(`
      SELECT id, xDate, planning, kategori_gedung 
      FROM dbo.PlanningOfficeTls
      ORDER BY xDate DESC
    `);

    res.json({ success: true, data: result.recordset });
  } catch (err) {
    console.error("❌ Error getAll:", err);
    res.status(500).json({ success: false, error: err.message });
  }
};

// 📘 GET BY ID
exports.getById = async (req, res) => {
  try {
    const { id } = req.params;
    const pool = await poolPromise;
    const result = await pool.request()
      .input("id", sql.Int, id)
      .query(`SELECT id, xDate, planning, kategori_gedung FROM dbo.PlanningOfficeTls WHERE id = @id`);

    if (result.recordset.length === 0)
      return res.status(404).json({ success: false, message: "Data not found" });

    res.json({ success: true, data: result.recordset[0] });
  } catch (err) {
    console.error("❌ Error getById:", err);
    res.status(500).json({ success: false, error: err.message });
  }
};

// 📗 CREATE
exports.create = async (req, res) => {
  try {
    const { xDate, planning, kategori_gedung } = req.body;

    // kategori_gedung tidak masuk validasi wajib karena nullable
    if (!xDate || !planning)
      return res.status(400).json({ success: false, message: "xDate & planning required" });

    const pool = await poolPromise;
    await pool.request()
      .input("xDate", sql.DateTime, new Date(xDate))
      .input("planning", sql.Int, planning) // Pastikan tipe data sesuai (Int/VarChar)
      .input("kategori_gedung", sql.VarChar, kategori_gedung || null) // Kirim null jika kosong
      .query(`
        INSERT INTO dbo.PlanningOfficeTls (xDate, planning, kategori_gedung) 
        VALUES (@xDate, @planning, @kategori_gedung)
      `);

    res.json({ success: true, message: "Data created successfully" });
  } catch (err) {
    console.error("❌ Error create:", err);
    res.status(500).json({ success: false, error: err.message });
  }
};

// ✅ UPDATE
exports.update = async (req, res) => {
  try {
    const { id } = req.params;
    const { xDate, planning, kategori_gedung } = req.body;

    if (!id || !xDate || !planning) {
      return res.status(400).json({ success: false, message: "Data tidak lengkap" });
    }

    const pool = await poolPromise;
    const result = await pool.request()
      .input("id", sql.Int, id)
      .input("xDate", sql.Date, xDate)
      .input("planning", sql.Int, planning)
      .input("kategori_gedung", sql.VarChar, kategori_gedung || null)
      .query(`
        UPDATE dbo.PlanningOfficeTls
        SET xDate = @xDate, 
            planning = @planning, 
            kategori_gedung = @kategori_gedung
        WHERE id = @id
      `);

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({ success: false, message: "Data tidak ditemukan" });
    }

    res.json({ success: true, message: "Planning berhasil diperbarui" });
  } catch (err) {
    console.error("❌ Error update:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// 📕 DELETE (Tetap sama)
exports.remove = async (req, res) => {
  try {
    const { id } = req.params;
    const pool = await poolPromise;
    const result = await pool.request()
      .input("id", sql.Int, id)
      .query(`DELETE FROM dbo.PlanningOfficeTls WHERE id = @id`);

    if (result.rowsAffected[0] === 0)
      return res.status(404).json({ success: false, message: "Data not found" });

    res.json({ success: true, message: "Data deleted successfully" });
  } catch (err) {
    console.error("❌ Error remove:", err);
    res.status(500).json({ success: false, error: err.message });
  }
};