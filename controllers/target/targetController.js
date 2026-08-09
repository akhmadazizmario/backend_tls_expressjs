const { sql, poolPromise } = require("../../config/mssql");
const ExcelJS = require("exceljs");

// 📘 GET TARGET DATA BY DATE RANGE
exports.getTargetData = async (req, res) => {
    try {
        // Ambil parameter dari query string atau body
        const { pBeginDate, pEndDate } = req.query; // misal: ?pBeginDate=2025-10-23&pEndDate=2025-10-23

        // Controller tetap memerlukan parameter untuk bekerja
        if (!pBeginDate || !pEndDate) {
            return res.status(400).json({
                success: false,
                message: "Parameter pBeginDate dan pEndDate wajib diisi",
            });
        }
        
        // ... (Logika koneksi database dan eksekusi stored procedure tetap sama) ...

        // Ambil koneksi pool
        const pool = await poolPromise;
        const request = pool.request();

        // Tambahkan parameter ke stored procedure
        request.input("pBeginDate", sql.DateTime, new Date(pBeginDate));
        request.input("pEndDate", sql.DateTime, new Date(pEndDate));
        
        // Catatan: Jika Anda ingin memfilter IDP di backend, Anda perlu menambahkan parameter pIdps di sini:
        // const { pBeginDate, pEndDate, pIdps } = req.query;
        // request.input("pIdps", sql.VarChar(sql.MAX), pIdps || null); 
        // dan modifikasi Stored Procedure Anda (dbo.tls_web_target_new_2025)

        // Jalankan stored procedure
        const result = await request.execute("dbo.tls_web_target_new_2025");

        // Kirim hasil ke frontend
        res.json({
            success: true,
            total: result.recordset.length,
            data: result.recordset,
        });
    } catch (err) {
        console.error("❌ Error getTargetData:", err);
        res.status(500).json({
            success: false,
            error: err.message,
        });
    }
};

// 📘 GET TARGET FINISHING DATA
exports.getTargetFinishing = async (req, res) => {
  try {
    // Ambil parameter dari query string
    const { pDate, pDept, pProcess } = req.query;

    // Validasi parameter utama
    if (!pDate) {
      return res.status(400).json({
        success: false,
        message: "Parameter pDate wajib diisi (format: YYYY-MM-DD)",
      });
    }

    // Ambil koneksi pool
    const pool = await poolPromise;
    const request = pool.request();

    // Tambahkan parameter ke stored procedure
    request.input("pDate", sql.DateTime, new Date(pDate));
    request.input("pDept", sql.VarChar(100), pDept || ""); // bisa kosong
    request.input("pProcess", sql.VarChar(100), pProcess || ""); // bisa kosong

    // Jalankan stored procedure baru
    const result = await request.execute("dbo.tls_web_target_finishing_new_2025");

    // Kirim hasil ke frontend
    res.json({
      success: true,
      total: result.recordset.length,
      data: result.recordset,
    });
  } catch (err) {
    console.error("❌ Error getTargetFinishing:", err);
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
};


// 📘 GET TARGET ISSUE LINKING DATA
exports.getIssueLinking = async (req, res) => {
  try {
    // Ambil parameter dari query string
    const { pPO, pSysBeginDate, pSysEndDate } = req.query;

    // Validasi parameter utama
    if (!pSysBeginDate || !pSysEndDate) {
      return res.status(400).json({
        success: false,
        message: "Parameter pSysBeginDate dan pSysEndDate wajib diisi (format: YYYY-MM-DD)",
      });
    }

    // Ambil koneksi pool
    const pool = await poolPromise;
    const request = pool.request();

    // Tambahkan parameter ke stored procedure
    request.input("pPO", sql.VarChar(50), pPO || "");
    request.input("pSysBeginDate", sql.DateTime, new Date(pSysBeginDate));
    request.input("pSysEndDate", sql.DateTime, new Date(pSysEndDate));

    // Jalankan stored procedure
    const result = await request.execute("dbo.tls_target_issue_linking_new_2025");

    // Kirim hasil ke frontend
    res.json({
      success: true,
      total: result.recordset.length,
      data: result.recordset,
    });
  } catch (err) {
    console.error("❌ Error getTargetIssueLinking:", err);
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
};


// 📘 GET TARGET ISSUE LINKING DATA
exports.getCancelLinking = async (req, res) => {
  try {
    // Ambil parameter dari query string
    const { pPO, pSysBeginDate, pSysEndDate } = req.query;

    // Validasi parameter utama
    if (!pSysBeginDate || !pSysEndDate) {
      return res.status(400).json({
        success: false,
        message: "Parameter pSysBeginDate dan pSysEndDate wajib diisi (format: YYYY-MM-DD)",
      });
    }

    // Ambil koneksi pool
    const pool = await poolPromise;
    const request = pool.request();

    // Tambahkan parameter ke stored procedure
    request.input("pPO", sql.VarChar(50), pPO || "");
    request.input("pSysBeginDate", sql.DateTime, new Date(pSysBeginDate));
    request.input("pSysEndDate", sql.DateTime, new Date(pSysEndDate));

    // Jalankan stored procedure
    const result = await request.execute("dbo.tls_target_canceli_linking_new_2025");

    // Kirim hasil ke frontend
    res.json({
      success: true,
      total: result.recordset.length,
      data: result.recordset,
    });
  } catch (err) {
    console.error("❌ Error getTargetIssueLinking:", err);
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
};

// 📘 GET TARGET RECEIVE LINKING & SONTEK DATA
exports.getTargetReceiveLinkingSontek = async (req, res) => {
  try {
    // Ambil parameter dari query string
    const { pPO, pSysBeginDate, pSysEndDate, pProcessType } = req.query;

    // Validasi parameter wajib
    if (!pSysBeginDate || !pSysEndDate) {
      return res.status(400).json({
        success: false,
        message: "Parameter pSysBeginDate dan pSysEndDate wajib diisi (format: YYYY-MM-DD)",
      });
    }

    // Koneksi pool MSSQL
    const pool = await poolPromise;
    const request = pool.request();

    // Masukkan parameter ke stored procedure
    request.input("pPO", sql.VarChar(50), pPO || "");
    request.input("pSysBeginDate", sql.DateTime, new Date(pSysBeginDate));
    request.input("pSysEndDate", sql.DateTime, new Date(pSysEndDate));
    request.input("pProcessType", sql.VarChar(10), pProcessType || "");

    // Jalankan stored procedure
    const result = await request.execute("dbo.tls_target_receive_linkingsontex_new_2025");

    // Kirim hasil ke frontend
    res.json({
      success: true,
      total: result.recordset.length,
      data: result.recordset,
    });
  } catch (err) {
    console.error("❌ Error getTargetReceiveLinkingSontek:", err);
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
};


// 📘 GET TARGET TRANSFER TLSI (Linking, QC, Warehouse, dll)
exports.getTargetTransferTLSI = async (req, res) => {
  try {
    // Ambil parameter dari query string
    const { pPO, pSysBeginDate, pSysEndDate, pProcessType } = req.query;

    // Validasi parameter wajib
    if (!pSysBeginDate || !pSysEndDate) {
      return res.status(400).json({
        success: false,
        message: "Parameter pSysBeginDate dan pSysEndDate wajib diisi (format: YYYY-MM-DD)",
      });
    }

    // Koneksi pool MSSQL
    const pool = await poolPromise;
    const request = pool.request();

    // Masukkan parameter ke stored procedure
    request.input("pPO", sql.VarChar(50), pPO || "");
    request.input("pSysBeginDate", sql.DateTime, new Date(pSysBeginDate));
    request.input("pSysEndDate", sql.DateTime, new Date(pSysEndDate));
    request.input("pProcessType", sql.VarChar(10), pProcessType || "");

    // 🔹 Jalankan stored procedure baru
    const result = await request.execute("dbo.tls_target_transfer_tlsi_new_2025");

    // Kirim hasil ke frontend
    res.json({
      success: true,
      total: result.recordset.length,
      data: result.recordset,
    });
  } catch (err) {
    console.error("❌ Error getTargetTransferTLSI:", err);
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
};


// 📘 DOWNLOAD EXCEL SESUAI FILTER TANGGAL
exports.exportTargetExcel = async (req, res) => {
    try {
        const { pBeginDate, pEndDate } = req.query;

        if (!pBeginDate || !pEndDate) {
            return res.status(400).json({
                success: false,
                message: "Parameter pBeginDate dan pEndDate wajib diisi",
            });
        }

        const pool = await poolPromise;
        const request = pool.request();
        request.input("pBeginDate", sql.DateTime, new Date(pBeginDate));
        request.input("pEndDate", sql.DateTime, new Date(pEndDate));

        const result = await request.execute("dbo.tls_web_target_new_2025");
        const data = result.recordset || [];

        // 🧾 Buat workbook Excel
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet("Laporan Target");

        // 🔹 Style umum
        const headerStyle = {
            font: { bold: true, color: { argb: "FFFFFFFF" } },
            fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF006400" } },
            alignment: { vertical: "middle", horizontal: "center", wrapText: true },
            border: {
                top: { style: "thin" },
                left: { style: "thin" },
                bottom: { style: "thin" },
                right: { style: "thin" },
            },
        };

        const cellBorder = {
            top: { style: "thin" },
            left: { style: "thin" },
            bottom: { style: "thin" },
            right: { style: "thin" },
        };

        // 🔹 Header utama (2 baris)
        sheet.mergeCells("A1:F1");
        sheet.getCell("A1").value = "INFORMATION";

        sheet.mergeCells("G1:I1");
        sheet.getCell("G1").value = "LINKING BODY";

        sheet.mergeCells("J1:L1");
        sheet.getCell("J1").value = "LINKING KERAH";

        sheet.mergeCells("M1:O1");
        sheet.getCell("M1").value = "LO";

        sheet.mergeCells("P1:Q1");
        sheet.getCell("P1").value = "STEAM";

        sheet.mergeCells("R1:S1");
        sheet.getCell("R1").value = "SEWING";

        sheet.mergeCells("T1:V1");
        sheet.getCell("T1").value = "SONTEK";

        sheet.mergeCells("W1:X1");
        sheet.getCell("W1").value = "QC LAMPU";

        sheet.mergeCells("Y1:Z1");
        sheet.getCell("Y1").value = "SULAM";

        sheet.mergeCells("AA1:AB1");
        sheet.getCell("AA1").value = "AKUM KIRIM";

        sheet.mergeCells("AC1:AC2");
        sheet.getCell("AC1").value = "SISA";

        // Baris 2 (subheader)
        const subHeaders = [
            "TGL", "PO", "QTY", "IDP", "TERIMA", "AKUM",
            "HASIL", "AKUM", "BELUM", // Linking Body
            "HASIL", "AKUM", "BELUM", // Linking Kerah
            "HASIL", "AKUM", "BELUM", // LO
            "HASIL", "AKUM",           // STEAM
            "HASIL", "AKUM",           // SEWING
            "HASIL", "AKUM", "BELUM",  // SONTEK
            "HASIL", "AKUM",           // QC
            "HASIL", "AKUM",           // SULAM
            "HASIL", "AKUM",           // KIRIM
        ];

        sheet.addRow(subHeaders);

        // Terapkan style untuk header
        sheet.getRow(1).eachCell((cell) => Object.assign(cell, { style: headerStyle }));
        sheet.getRow(2).eachCell((cell) => Object.assign(cell, { style: headerStyle }));

        // 🔹 Isi data
        data.forEach((row) => {
            sheet.addRow([
                new Date(row.tgl_ekspor).toLocaleDateString("id-ID"),
                row.xPO,
                row.total_qty_keseluruhan,
                row.xMark,
                row.qty_total_exp_hari_ini,
                row.exp_keseluruhan,

                row.xTls_Qty_Body,
                row.tTls_Qty_Body,
                row.xBelumLinkBody,

                row.xTls_Qty_Primary,
                row.tTLS_Qty_Primary,
                row.xBelumLinkKrah,

                row.qty_total_LO_hari_ini,
                row.LO_keseluruhan,
                row.xBelumLO,

                row.qty_total_steam_hari_ini,
                row.steam_keseluruhan,

                row.qty_total_sewing_hari_ini,
                row.sewing_keseluruhan,

                row.qty_total_sontex_hari_ini,
                row.sontex_keseluruhan,
                row.xBelumSontek,

                row.qty_total_qc_hari_ini,
                row.qc_keseluruhan,

                row.aty_total_sulam_hari_ini,
                row.sulam_keseluruhan,

                row.qty_total_kirim_hari_ini,
                row.kirim_keseluruhan,

                row.kirim_keseluruhan - row.exp_keseluruhan,
            ]);
        });

        // Style border untuk seluruh tabel
        sheet.eachRow((row) => {
            row.eachCell((cell) => {
                cell.border = cellBorder;
                cell.alignment = { vertical: "middle", horizontal: "center" };
            });
        });

        // Auto width semua kolom
        sheet.columns.forEach((col) => {
            col.width = 14;
        });

        // 🔹 Buat nama file
        const filename = `Laporan_Target_${pBeginDate}_sd_${pEndDate}.xlsx`;

        // Set header HTTP untuk download
        res.setHeader(
            "Content-Type",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        );
        res.setHeader("Content-Disposition", `attachment; filename=${filename}`);

        // Kirim file Excel
        await workbook.xlsx.write(res);
        res.end();
    } catch (err) {
        console.error("❌ Error exportTargetExcel:", err);
        res.status(500).json({
            success: false,
            error: err.message,
        });
    }
};


// 📘 GET QTY REMOVE DATA (by date, dept, PO)
exports.getQtyRemoveData = async (req, res) => {
  try {
    // Ambil parameter dari query string
    const {
      pSysBeginDate,
      pSysEndDate,
      rRDeptID,
      rSDeptID,
      pPO,
    } = req.query;

    // Validasi tanggal
    if (!pSysBeginDate || !pSysEndDate) {
      return res.status(400).json({
        success: false,
        message: "Parameter pSysBeginDate dan pSysEndDate wajib diisi (format: YYYY-MM-DD)",
      });
    }

    // Koneksi ke pool MSSQL
    const pool = await poolPromise;
    const request = pool.request();

    // 🔹 Parameter wajib
    request.input("pID", sql.Int, 0);
    request.input("pPO", sql.NVarChar(80), pPO || "");
    request.input("pRDeptID", sql.Int, rRDeptID || 0);
    request.input("pSDeptID", sql.Int, rSDeptID || 0);
    request.input("pDataType", sql.Int, 1); // ✅ default sesuai instruksi
    request.input("pType1", sql.Int, 0);
    request.input("pType2", sql.Int, 0);
    request.input("pType3", sql.Int, 0);
    request.input("pType4", sql.Int, 0);
    request.input("pType5", sql.Int, 0);
    request.input("pINCID", sql.Int, 0);
    request.input("pDateType", sql.Int, 1); // pakai xDateTime
    request.input("pSysBeginDate", sql.DateTime, new Date(pSysBeginDate));
    request.input("pSysEndDate", sql.DateTime, new Date(pSysEndDate));
    request.input("pSysStatus", sql.Int, 0);
    request.input("pSysOwner", sql.VarChar(20), "*");
    request.input("pSysGroupID", sql.Int, 0);
    request.input("pSysOrderFieldIndex", sql.Int, 1);
    request.input("pSysLimit", sql.Int, 0);
    request.input("pExtID", sql.Int, 0);
    request.input("pUserID", sql.Int, 1); // ✅ default userID 1
    request.input("pTag", sql.Int, 0);
    request.input("pDataFrom2", sql.Int, 0);
    request.input("pCustPO", sql.NVarChar(80), "");
    request.input("pStyleNo", sql.NVarChar(80), "");
    request.input("pShipStatus", sql.Int, 0);
    request.input("pToPack", sql.Int, 0);

    // Jalankan stored procedure
    const result = await request.execute("dbo.lp_qty_remove_view");

    // Kirim hasil ke frontend
    res.json({
      success: true,
      total: result.recordset.length,
      data: result.recordset,
    });
  } catch (err) {
    console.error("❌ Error getQtyRemoveData:", err);
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
};


// 📘 GET DATA RP-PROD-004A
exports.getProd004A = async (req, res) => {
  try {
    // Ambil parameter dari query string
    const { pBeginDate, pEndDate } = req.query;

    // Validasi parameter wajib
    if (!pBeginDate || !pEndDate) {
      return res.status(400).json({
        success: false,
        message: "Parameter pBeginDate dan pEndDate wajib diisi (format: YYYY-MM-DD)",
      });
    }

    // Ambil koneksi pool
    const pool = await poolPromise;
    const request = pool.request();

    // Input parameter ke stored procedure
    request.input("pBeginDate", sql.DateTime, new Date(pBeginDate));
    request.input("pEndDate", sql.DateTime, new Date(pEndDate));

    // Jalankan stored procedure (ganti nama SP sesuai aslinya)
    const result = await request.execute("dbo.ltx_Sp_PROD_004A");

    // Kirim hasil ke frontend
    res.json({
      success: true,
      total: result.recordset.length,
      data: result.recordset,
    });
  } catch (err) {
    console.error("❌ Error getProd004A:", err);
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
};



// ======================================================
// GET TARGET PENERIMAAN PO (PERSINGKAT DATA)
// ======================================================

exports.getTargetPenerimaanPO = async (req, res) => {
    try {
        const pool = await poolPromise;

        // 1. Ambil tanggal dari Query String
        const { beginDate, endDate } = req.query;
        const today = new Date().toISOString().split('T')[0];
        const pBeginDate = beginDate || today;
        const pEndDate   = endDate   || today;

        /* ===============================================
           2️⃣ EKSEKUSI SP (tls_Sp_laporantarget_...)
        =============================================== */
        const result = await pool.request()
            .input("pBeginDate", sql.DateTime, pBeginDate)
            .input("pEndDate", sql.DateTime, pEndDate)
            .input("pDeptName", sql.VarChar(80), "TLS Transfer") // Sesuai kebutuhan Dept
            .input("pIsMaster", sql.Int, 0)
            .input("pIsDiff", sql.Int, -1)
            .execute("tls_Sp_laporantarget_penerimaan_PO_prod_03092026");

        const rawData = result.recordset || [];

        /* ===============================================
           3️⃣ MAPPING / PERSINGKAT DATA (Hanya xMark, PO, Ship Date)
        =============================================== */
        const simplifiedData = rawData.map(item => ({
            xMark: item.xMark,
            PO: item["PO Number"],      // Mengambil dari alias [PO Number] di SP
            ShipDate: item["Ship Date"], // Mengambil dari alias [Ship Date] di SP
            // Tambahkan Order Qty jika diperlukan untuk frontend
            PO_target: item["PO_target"] 
        }));

        res.json({
            status: "success",
            filter: { pBeginDate, pEndDate },
            total: simplifiedData.length,
            data: simplifiedData
        });

    } catch (err) {
        console.error("ERROR getTargetPenerimaanPO :", err);
        res.status(500).json({
            status: "error",
            message: "Internal Server Error: " + err.message
        });
    }
}