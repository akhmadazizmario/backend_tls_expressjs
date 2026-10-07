// controllers/prodController.js
const { poolPromise, sql } = require("../../../config/mssql");

const getKombinasiProd = async (req, res) => {
    try {
        const { startDate } = req.query; // Menerima string '2026-07-02' dari Vue

        if (!startDate) {
            return res.status(400).json({
                success: false,
                message: "Parameter startDate wajib diisi."
            });
        }

        const pool = await poolPromise;
        const request = pool.request();

        // PAKAI DATETIME LANGSUNG: Ambil string mentahnya murni tanpa diubah jadi objek 'new Date()'
        // Pola ini terbukti sukses di kueri PROD 008 & 007 Anda!
        request.input("pDate", sql.DateTime, startDate);

        const result = await request.execute("tls_po_ekspedisi_20260704new");

        return res.status(200).json({
            success: true,
            message: "Data berhasil ditarik.",
            count: result.recordset.length,
            data: result.recordset
        });

    } catch (error) {
        console.error("Error on tls_po_ekspedisi_20260704new:", error);
        return res.status(500).json({
            success: false,
            message: "Terjadi kesalahan pada server.",
            error: error.message
        });
    }
};

// const getPrefixAndMarkData = async (pool) => {
//   const query = `
//     WITH Data AS (
//     SELECT 
//         LEFT(p.xPO, CHARINDEX('-', p.xPO + '-') - 1) AS xPOPrefix,
//         LEFT(et.xOKUser, CHARINDEX('-', et.xOKUser + '-') - 1) AS xMarkPrefix,
//         MAX(
//             CASE 
//                 WHEN NULLIF(LEFT(et.xOKUser, CHARINDEX('-', et.xOKUser + '-') - 1), '') IS NOT NULL
//                 THEN LEFT(et.xOKUser, CHARINDEX('-', et.xOKUser + '-') - 1)
//                 ELSE LEFT(p.xPO, CHARINDEX('-', p.xPO + '-') - 1)
//             END
//         ) AS xMark
//     FROM pt_prod p
//     INNER JOIN et_shipment et
//         ON p.rShip_ID = et.sID
//     WHERE p.sStatus = 6
//       AND p.xIsDone = 0
//       AND NOT (
//           LEFT(p.xPO, CHARINDEX('-', p.xPO + '-') - 1) = '521252'
//           AND RIGHT(p.xPO, 1) = 'B'
//       )
//     GROUP BY
//         LEFT(p.xPO, CHARINDEX('-', p.xPO + '-') - 1),
//         LEFT(et.xOKUser, CHARINDEX('-', et.xOKUser + '-') - 1)
// )
// SELECT
//     d.*,
//     pf.gedung
// FROM Data d
// LEFT JOIN (
//     SELECT xMark, gedung
//     FROM (
//         SELECT
//             xMark,
//             gedung,
//             ROW_NUMBER() OVER (
//                 PARTITION BY xMark
//                 ORDER BY xDateTime DESC
//             ) AS rn
//         FROM pelengkappofinishing
//     ) a
//     WHERE rn = 1
// ) pf
// ON d.xMark = pf.xMark;
//   `;
//   const result = await pool.request().query(query);
//   return result.recordset;
// };

module.exports = {
    getKombinasiProd
};