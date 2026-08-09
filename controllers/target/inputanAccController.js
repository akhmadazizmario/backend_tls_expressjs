const { sql, poolPromise } = require("../../config/mssql");
const { sql: sql2, poolPromise2 } = require("../../config/mssql2");

/* =====================================================
   GET ALL
===================================================== */
exports.getInputanAcc = async (req, res) => {
  try {
    const pool = await poolPromise;
    const result = await pool.request().query(`
      SELECT id, xPO, kategori, qty, xDate, createdAt, updatedAt
      FROM dbo.inputan_acc_tlsi_03122026
      ORDER BY createdAt DESC
    `);

    res.json({ success: true, data: result.recordset });
  } catch (err) {
    console.error("❌ Error getInputanAcc:", err);
    res.status(500).json({ success: false, error: err.message });
  }
};

/* =====================================================
   CREATE
===================================================== */
exports.createInputanAcc = async (req, res) => {
  try {
    const { xPO, kategori, qty, xDate } = req.body;

    if (!xPO || !kategori || !qty || !xDate)
      return res.status(400).json({ success: false, message: "Semua field wajib diisi" });

    const pool = await poolPromise;
    await pool.request()
      .input("xPO", sql.VarChar, xPO)
      .input("kategori", sql.VarChar, kategori)
      .input("qty", sql.VarChar, qty)
      .input("xDate", sql.Date, xDate)
      .query(`
        INSERT INTO dbo.inputan_acc_tlsi_03122026 (xPO, kategori, qty, xDate) 
        VALUES (@xPO, @kategori, @qty, @xDate)
      `);

    res.json({ success: true, message: "Data berhasil ditambahkan" });
  } catch (err) {
    console.error("❌ Error createInputanAcc:", err);
    res.status(500).json({ success: false, error: err.message });
  }
};

/* =====================================================
   UPDATE
===================================================== */
exports.updateInputanAcc = async (req, res) => {
  try {
    const { id } = req.params;
    const { xPO, kategori, qty, xDate } = req.body;

    if (!id || !xPO || !kategori || !qty || !xDate)
      return res.status(400).json({ success: false, message: "Data tidak lengkap" });

    const pool = await poolPromise;
    const result = await pool.request()
      .input("id", sql.Int, id)
      .input("xPO", sql.VarChar, xPO)
      .input("kategori", sql.VarChar, kategori)
      .input("qty", sql.VarChar, qty)
      .input("xDate", sql.Date, xDate)
      .query(`
        UPDATE dbo.inputan_acc_tlsi_03122026
        SET xPO = @xPO, kategori = @kategori, qty = @qty, xDate = @xDate, updatedAt = GETDATE()
        WHERE id = @id
      `);

    if (result.rowsAffected[0] === 0)
      return res.status(404).json({ success: false, message: "Data tidak ditemukan" });

    res.json({ success: true, message: "Data berhasil diperbarui" });
  } catch (err) {
    console.error("❌ Error updateInputanAcc:", err);
    res.status(500).json({ success: false, error: err.message });
  }
};

/* =====================================================
   DELETE
===================================================== */
exports.deleteInputanAcc = async (req, res) => {
  try {
    const { id } = req.params;
    const pool = await poolPromise;
    const result = await pool.request()
      .input("id", sql.Int, id)
      .query(`DELETE FROM dbo.inputan_acc_tlsi_03122026 WHERE id = @id`);

    if (result.rowsAffected[0] === 0)
      return res.status(404).json({ success: false, message: "Data tidak ditemukan" });

    res.json({ success: true, message: "Data berhasil dihapus" });
  } catch (err) {
    console.error("❌ Error deleteInputanAcc:", err);
    res.status(500).json({ success: false, error: err.message });
  }
};

/* =====================================================
   GET RIWAYAT XPO (AUTOCOMPLETE)
===================================================== */
exports.getRiwayatXPO = async (req, res) => {
  try {
    const { query } = req.query;
    // Jika tidak ada input, gunakan wildcard untuk menampilkan semua PO aktif
    const searchQuery = query ? `%${query}%` : `%%`;

    const pool = await poolPromise;

    const result = await pool
      .request()
      .input("query", sql.VarChar, searchQuery)
      .query(`
        SELECT DISTINCT xPO 
        FROM (
            SELECT
                MAX(i.xPOPrefix + i.xPOMark) +
                '(' +
                STUFF((
                    SELECT '/' + i2.xPOMark
                    FROM et_shipment i2 (NOLOCK)
                    WHERE i2.mID = i.mID
                      AND i2.xTagStr = i.xTagStr
                    FOR XML PATH(''), TYPE
                ).value('.', 'varchar(max)'), 1, 1, '') +
                ')' AS xPO
            FROM et_shipment i (NOLOCK)
            INNER JOIN pt_prod p (NOLOCK) ON p.rShip_ID = i.sID
            WHERE i.xStatus = 1
              AND ISNULL(p.xIsDone, 0) = 0
            GROUP BY i.mID, i.xTagStr
        ) AS CombinedPO
        WHERE xPO LIKE @query
        ORDER BY xPO
      `);

    const data = result.recordset.map(r => r.xPO);
    res.json(data);
  } catch (error) {
    console.error("Error getRiwayatXPO:", error);
    res.status(500).json({
      message: "Gagal mengambil referensi xPO",
      error: error.message,
    });
  }
};




// const { InputanAcc } = require('../../models');
// const { sql: sql2, poolPromise2 } = require("../../config/mssql2");


// /* =====================================================
//    GET ALL
// ===================================================== */
// exports.getInputanAcc = async (req, res) => {
//   try {
//     const data = await InputanAcc.findAll({
//       order: [["createdAt", "DESC"]],
//     });

//     res.json(data);
//   } catch (error) {
//     res.status(500).json({
//       message: "Gagal mengambil data",
//       error: error.message,
//     });
//   }
// };


// /* =====================================================
//    CREATE
// ===================================================== */
// exports.createInputanAcc = async (req, res) => {
//   try {
//     const { xPO, kategori, qty, xDate } = req.body;

//     if (!xPO || !kategori || !qty || !xDate) {
//       return res.status(400).json({
//         message: 'Semua field wajib diisi',
//       });
//     }

//     const data = await InputanAcc.create({
//       xPO,
//       kategori,
//       qty,
//       xDate,
//     });

//     res.status(201).json({
//       message: 'Data berhasil ditambahkan',
//       data,
//     });
//   } catch (error) {
//     res.status(500).json({
//       message: 'Gagal menambahkan data',
//       error: error.message,
//     });
//   }
// };

// /* =====================================================
//    UPDATE
// ===================================================== */
// exports.updateInputanAcc = async (req, res) => {
//   try {
//     const { id } = req.params;
//     const { xPO, kategori, qty, xDate } = req.body;

//     const data = await InputanAcc.findByPk(id);

//     if (!data) {
//       return res.status(404).json({
//         message: 'Data tidak ditemukan',
//       });
//     }

//     await data.update({
//       xPO,
//       kategori,
//       qty,
//       xDate,
//     });

//     res.json({
//       message: 'Data berhasil diupdate',
//       data,
//     });
//   } catch (error) {
//     res.status(500).json({
//       message: 'Gagal update data',
//       error: error.message,
//     });
//   }
// };

// /* =====================================================
//    DELETE
// ===================================================== */
// exports.deleteInputanAcc = async (req, res) => {
//   try {
//     const { id } = req.params;

//     const data = await InputanAcc.findByPk(id);

//     if (!data) {
//       return res.status(404).json({
//         message: 'Data tidak ditemukan',
//       });
//     }

//     await data.destroy();

//     res.json({
//       message: 'Data berhasil dihapus',
//     });
//   } catch (error) {
//     res.status(500).json({
//       message: 'Gagal menghapus data',
//       error: error.message,
//     });
//   }
// };

// /* =====================================================
//    GET RIWAYAT xPO (DB MSSQL KE-2)
// ===================================================== */
// exports.getRiwayatXPO = async (req, res) => {
//   try {
//     const { query } = req.query;
//     if (!query || query.length < 1) {
//       return res.json([]);
//     }

//     const pool = await poolPromise2;

//     const result = await pool
//       .request()
//       .input("query", sql2.VarChar, `%${query}%`)

//       .query(`
//     SELECT *
//     FROM (
//         SELECT DISTINCT
//             MAX(i.xPOPrefix + i.xPOMark)
//             + '(' +
//             STUFF((
//                 SELECT '/' + i2.xPOMark
//                 FROM et_shipment i2
//                 WHERE i2.mID = i.mID
//                   AND i2.xTagStr = i.xTagStr
//                 FOR XML PATH(''), TYPE
//             ).value('.', 'varchar(max)'), 1, 1, '')
//             + ')' AS xPO
//         FROM pt_prod p
//         INNER JOIN et_shipment i 
//           ON p.rShip_ID = i.sID
//         WHERE ISNULL(p.xIsDone, 0) = 0
//         GROUP BY i.mID, i.xTagStr
//     ) grouped
//     WHERE grouped.xPO LIKE @query
//     ORDER BY xPO
// `);

//     const data = result.recordset.map(r => r.xPO);
//     res.json(data);
//   } catch (error) {
//     console.error(error);
//     res.status(500).json({
//       message: "Gagal mengambil referensi xPO",
//       error: error.message,
//     });
//   }
// };
