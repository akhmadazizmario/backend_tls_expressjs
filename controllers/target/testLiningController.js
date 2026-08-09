const { sql, poolPromise } = require("../../config/mssql");

// 📘 GET PROD TEST LINING DATA
exports.getProdTestLining = async (req, res) => {
    try {
        // Ambil parameter dari query string
        const {
            pBeginDate,
            pEndDate,
            pPO,
            pIsPO
        } = req.query;

        // Validasi parameter wajib
        if (!pBeginDate || !pEndDate) {
            return res.status(400).json({
                success: false,
                message: "Parameter pBeginDate dan pEndDate wajib diisi",
            });
        }

        // Ambil koneksi pool
        const pool = await poolPromise;
        const request = pool.request();

        // Kirim parameter ke Stored Procedure
        request.input("pBeginDate", sql.DateTime, new Date(pBeginDate));
        request.input("pEndDate", sql.DateTime, new Date(pEndDate));
        request.input("pPO", sql.VarChar(48), pPO || null);
        request.input("pIsPO", sql.Int, pIsPO ? Number(pIsPO) : 0);

        // Eksekusi Stored Procedure
        const result = await request.execute(
            "dbo.sp_prod_test_linning_tlsi_2026"
        );

        // Response ke frontend
        res.json({
            success: true,
            total: result.recordset.length,
            data: result.recordset,
        });

    } catch (err) {
        console.error("❌ Error getProdTestLining:", err);
        res.status(500).json({
            success: false,
            error: err.message,
        });
    }
};


// 🔍 AUTOCOMPLETE xPO / STYLE IDP 
exports.searchXPO = async (req, res) => {
    try {
        const { q } = req.query;

        // minimal 2 karakter biar gak spam DB
        if (!q || q.length < 0) {
            return res.json({
                success: true,
                data: [],
            });
        }

        const pool = await poolPromise;
        const request = pool.request();

        request.input("keyword", sql.VarChar(50), q);

        const result = await request.query(`
            SELECT TOP (20)
                s.sId        AS rStyle_Id,
                i.xPO,
                s.xSetCode,
                i.xPOMark,
                s.xSecKind
            FROM et_style s WITH (NOLOCK)
            INNER JOIN et_shipment i WITH (NOLOCK)
                ON s.sId = i.mId
            WHERE s.xSetType = 3
              AND i.xPO LIKE @keyword + '%'
            ORDER BY i.xPO
        `);

        res.json({
            success: true,
            total: result.recordset.length,
            data: result.recordset,
        });

    } catch (err) {
        console.error("❌ searchXPO error:", err);
        res.status(500).json({
            success: false,
            error: err.message,
        });
    }
};