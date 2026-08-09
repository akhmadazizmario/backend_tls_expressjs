const cron = require("node-cron");
const { sql, poolPromise } = require("../../../config/mssql");

// 1. Ambil data gabungan xMark & xLine langsung dari Kueri Master Anda
const getLatestFinishingData = async (req, res) => {
    try {
        const pool = await poolPromise;
        
        const result = await pool.request().query(`
            ;WITH RawData AS (
                SELECT 
                    LEFT(p.xPO, CHARINDEX('-', p.xPO + '-') - 1) AS xPOPrefix,
                    LEFT(et.xOKUser, CHARINDEX('-', et.xOKUser + '-') - 1) AS xMarkPrefix,
                    CASE
                        WHEN ISNULL(e.xGroup, '') LIKE '%Line %' AND PATINDEX('%Line [A-Z]%', ISNULL(e.xGroup, '')) > 0
                        THEN SUBSTRING(e.xGroup, PATINDEX('%Line [A-Z]%', e.xGroup) + 5, 1)
                        ELSE NULL
                    END AS xLine,
                    n.xDate,
                    ROW_NUMBER() OVER (
                        PARTITION BY LEFT(p.xPO, CHARINDEX('-', p.xPO + '-') - 1) 
                        ORDER BY n.xDate DESC
                    ) AS RowNum
                FROM lt_sum_receive69 AS m
                INNER JOIN lt_sum_receive69_card AS n ON m.sId=n.mId
                LEFT JOIN zt_dept AS d ON m.rDept_ID=d.sId
                -- FIX: Mengubah rPO_ID menjadi rPO_Id (d kecil) agar sesuai kolom asli tabel m
                LEFT JOIN pt_prod AS p ON m.rPO_Id=p.sId
                LEFT JOIN et_shipment AS et ON p.rShip_ID = et.sID
                LEFT JOIN et_style AS s ON p.rStyle_ID = s.sId
                LEFT JOIN zt_empl AS e ON n.rEmpl_ID=e.sId
                LEFT JOIN zt_redo AS r ON n.rRedo_ID = r.sId
                LEFT JOIN zt_working AS w ON n.rWork_ID=w.sId
                LEFT JOIN zt_machine AS me ON n.rMach_ID = me.sId
                LEFT JOIN pt_card AS c ON n.rCard_ID=c.xCard
                LEFT JOIN pt_cardK AS k ON c.rCardK_ID=k.sId
                LEFT JOIN et_style_mcolor AS mc ON k.rMColor_ID = mc.sId
                LEFT JOIN pt_prod_working AS pw ON m.rPO_Id=pw.mId AND n.rWork_Id=pw.rWork_Id
                WHERE n.xDate BETWEEN '20200101' AND '20260606'
            ),
            SourceData AS (
                SELECT 
                    xPOPrefix, 
                    xMarkPrefix,
                    COALESCE(NULLIF(xMarkPrefix, ''), xPOPrefix) AS xMark, 
                    xLine,
                    xDate AS TanggalTerakhirJalan
                FROM RawData
                WHERE RowNum = 1 
                  AND xLine IS NOT NULL 
                  AND xLine <> ''
            )
            SELECT 
                xPOPrefix,
                xMarkPrefix,
                xMark,
                xLine,
                TanggalTerakhirJalan
            FROM SourceData
            GROUP BY 
                xPOPrefix, 
                xMarkPrefix,
                xMark,  -- Ditambahkan kolom xMark agar valid di fungsi GROUP BY
                xLine,
                TanggalTerakhirJalan;
        `);

        return res.status(200).json({
            success: true,
            message: "Data referensi gedung berhasil diambil",
            totalData: result.recordset.length,
            data: result.recordset
        });

    } catch (error) {
        console.error("Node.js Controller Error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Gagal mengambil data gedung dari database",
            error: error.message
        });
    }
};

// 2. Kirim data yang dicentang dari Frontend, lalu UPSERT ke tabel tujuan (Kolom lain dikosongkan/0)
const upsertPelengkapPOFinishingGedung = async (req, res) => {
    try {
        const { syncData } = req.body;

        if (!syncData || !Array.isArray(syncData) || syncData.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Tidak ada data dari web yang dikirim untuk disinkronkan."
            });
        }

        const pool = await poolPromise;

        // Eksekusi upsert massal menggunakan payload dari Vue
        await Promise.all(syncData.map(async (row) => {
            if (!row.xLine || row.xLine === '-') return;

            const formattedDate = row.TanggalTerakhirJalan ? row.TanggalTerakhirJalan.substring(0, 10) : null;

            await pool.request()
                .input('po', sql.VarChar, row.xPOPrefix || '-')
                .input('xMark', sql.VarChar, row.xMark)
                .input('gedung', sql.VarChar, row.xLine)
                .input('tgl_po', sql.VarChar, formattedDate)
                .query(`
                    MERGE [dbo].[pelengkappofinishinggedung] AS Target
                    USING (SELECT @po AS po, @gedung AS gedung) AS Source
                    ON (Target.po = Source.po AND Target.gedung = Source.gedung)
                    
                    -- 1. Jika data ada, perbarui data utama penandanya
                    WHEN MATCHED THEN
                        UPDATE SET 
                            Target.[xDateTime] = GETDATE(),
                            Target.[xMark] = @xMark,
                            Target.[tgl_po] = @tgl_po
                    
                    -- 2. Jika baru, masukkan xMark dan gedung, sisanya (kebutuhan, dll) dikosongkan/0
                    WHEN NOT MATCHED THEN
                        INSERT ([xDateTime], [xMark], [gedung], [kebutuhan], [po], [tgl_po])
                        VALUES (GETDATE(), @xMark, @gedung, 0, @po, @tgl_po);
                `);
        }));

        return res.status(200).json({
            success: true,
            message: "Berhasil melakukan sinkronisasi massal data pelengkappofinishinggedung."
        });

    } catch (error) {
        console.error("Error pada upsertPelengkapPOFinishingGedung:", error.message);
        return res.status(500).json({
            success: false,
            message: "Gagal menyimpan sinkronisasi ke tabel pelengkappofinishinggedung",
            error: error.message
        });
    }
};

module.exports = {
    getLatestFinishingData, 
    upsertPelengkapPOFinishingGedung
};