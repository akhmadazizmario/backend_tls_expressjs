const { InputanAcc } = require('../../models');
const { sql: sql2, poolPromise2 } = require("../../config/mssql2");


/* =====================================================
   GET ALL
===================================================== */
exports.getInputanAcc = async (req, res) => {
  try {
    const data = await InputanAcc.findAll({
      order: [["createdAt", "DESC"]],
    });

    res.json(data);
  } catch (error) {
    res.status(500).json({
      message: "Gagal mengambil data",
      error: error.message,
    });
  }
};


/* =====================================================
   CREATE
===================================================== */
exports.createInputanAcc = async (req, res) => {
  try {
    const { xPO, kategori, qty, xDate } = req.body;

    if (!xPO || !kategori || !qty || !xDate) {
      return res.status(400).json({
        message: 'Semua field wajib diisi',
      });
    }

    const data = await InputanAcc.create({
      xPO,
      kategori,
      qty,
      xDate,
    });

    res.status(201).json({
      message: 'Data berhasil ditambahkan',
      data,
    });
  } catch (error) {
    res.status(500).json({
      message: 'Gagal menambahkan data',
      error: error.message,
    });
  }
};

/* =====================================================
   UPDATE
===================================================== */
exports.updateInputanAcc = async (req, res) => {
  try {
    const { id } = req.params;
    const { xPO, kategori, qty, xDate } = req.body;

    const data = await InputanAcc.findByPk(id);

    if (!data) {
      return res.status(404).json({
        message: 'Data tidak ditemukan',
      });
    }

    await data.update({
      xPO,
      kategori,
      qty,
      xDate,
    });

    res.json({
      message: 'Data berhasil diupdate',
      data,
    });
  } catch (error) {
    res.status(500).json({
      message: 'Gagal update data',
      error: error.message,
    });
  }
};

/* =====================================================
   DELETE
===================================================== */
exports.deleteInputanAcc = async (req, res) => {
  try {
    const { id } = req.params;

    const data = await InputanAcc.findByPk(id);

    if (!data) {
      return res.status(404).json({
        message: 'Data tidak ditemukan',
      });
    }

    await data.destroy();

    res.json({
      message: 'Data berhasil dihapus',
    });
  } catch (error) {
    res.status(500).json({
      message: 'Gagal menghapus data',
      error: error.message,
    });
  }
};

/* =====================================================
   GET RIWAYAT xPO (DB MSSQL KE-2)
===================================================== */
exports.getRiwayatXPO = async (req, res) => {
  try {
    const { query } = req.query;
    if (!query || query.length < 1) {
      return res.json([]);
    }

    const pool = await poolPromise2;

    const result = await pool
      .request()
      .input("query", sql2.VarChar, `%${query}%`)
      .query(`
        SELECT DISTINCT
          MAX(i.xPOPrefix + i.xPOMark)
          + '(' +
          STUFF((
              SELECT '/' + i2.xPOMark
              FROM et_shipment i2
              WHERE i2.mID = i.mID
                AND i2.xTagStr = i.xTagStr
              FOR XML PATH(''), TYPE
          ).value('.', 'varchar(max)'), 1, 1, '')
          + ')' AS xPO
        FROM pt_prod p
        INNER JOIN et_shipment i 
          ON p.rShip_ID = i.sID
        WHERE ISNULL(p.xIsDone, 0) = 0
          AND (i.xPOPrefix + i.xPOMark) LIKE @query
        GROUP BY i.mID, i.xTagStr
        ORDER BY xPO
      `);

    const data = result.recordset.map(r => r.xPO);
    res.json(data);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Gagal mengambil referensi xPO",
      error: error.message,
    });
  }
};
