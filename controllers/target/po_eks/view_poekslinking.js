// controllers/prodController.js
const { poolPromise, sql } = require("../../../config/mssql");

const getKombinasiProdlinking = async (req, res) => {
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

        const result = await request.execute("tls_po_linking_20260704new");

        return res.status(200).json({
            success: true,
            message: "Data berhasil ditarik.",
            count: result.recordset.length,
            data: result.recordset
        });

    } catch (error) {
        console.error("Error on tls_po_linking_20260704new:", error);
        return res.status(500).json({
            success: false,
            message: "Terjadi kesalahan pada server.",
            error: error.message
        });
    }
};


module.exports = {
    getKombinasiProdlinking
};