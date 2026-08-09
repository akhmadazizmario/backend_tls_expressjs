const { poolPromise } = require("../../config/mssql");

const syncDataKemarin = async (req, res) => {
 try {
    // Memakai koneksi pool mssql
    const pool = await poolPromise;
    
    // Query MERGE (Upsert) menggunakan tabel [ERPDB].[dbo].[pelengkappolinking]
    const query = `
      MERGE INTO [ERPDB].[dbo].[pelengkappolinking] AS target
      USING (
        SELECT sID, xDateTime, xMark, gedung, kebutuhan, po
        FROM [ERPDB].[dbo].[pelengkappolinking]
        -- Ambil data yang tanggalnya persis kemarin (H-1)
        WHERE CAST(xDateTime AS DATE) = CAST(DATEADD(day, -1, GETDATE()) AS DATE)
      ) AS source
      ON (target.sID = source.sID AND target.xDateTime = source.xDateTime)
      
      -- Jika data sudah ada, perbarui (UPDATE)
      WHEN MATCHED THEN
        UPDATE SET 
          target.xMark = source.xMark,
          target.gedung = source.gedung,
          target.kebutuhan = source.kebutuhan,
          target.po = source.po
          
      -- Jika data belum ada, masukkan (INSERT)
      WHEN NOT MATCHED THEN
        INSERT (sID, xDateTime, xMark, gedung, kebutuhan, po)
        VALUES (source.sID, source.xDateTime, source.xMark, source.gedung, source.kebutuhan, source.po);
    `;
    
    const result = await pool.request().query(query);
    const totalRows = result.rowsAffected.reduce((a, b) => a + b, 0);
    
    console.log(`[CRON OK] Upsert selesai. Total baris terproses: ${totalRows}`);
    
    // Respon jika dipanggil manual via HTTP/Postman
    if (res) {
      return res.status(200).json({ 
        success: true, 
        message: 'Sinkronisasi Upsert data kemarin berhasil!',
        rowsAffected: totalRows
      });
    }
  } catch (err) {
    console.error('[CRON ERROR] Gagal sinkronisasi:', err);
    if (res) {
      return res.status(500).json({ success: false, error: err.message });
    }
  }
};

module.exports = { syncDataKemarin };