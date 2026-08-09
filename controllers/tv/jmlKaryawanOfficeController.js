"use strict";

const {
  JmlKaryawanLinking,
  JmlKaryawanLo,
  JmlKaryawanSontex
} = require("../../models");
const { Op } = require("sequelize");

/* =====================================================
   GET DATA OFFICE (LINKING / LO / SONTEX)
===================================================== */
exports.getJmlKaryawanOffice = async (req, res) => {
  try {
    // ambil max 8 hari terakhir
    const dataWhere = {
      order: [["xDate", "ASC"]],
      limit: 30
    };

    const [linking, lo, sontex] = await Promise.all([
      JmlKaryawanLinking.findAll(dataWhere),
      JmlKaryawanLo.findAll(dataWhere),
      JmlKaryawanSontex.findAll(dataWhere)
    ]);

    // ===============================
    // SATUKAN BERDASARKAN TANGGAL
    // ===============================
    const map = {};

    const merge = (rows, key) => {
      rows.forEach(r => {
        const date = r.xDate;
        if (!map[date]) {
          map[date] = {
            xDate: date,
            linking: 0,
            lo: 0,
            sontex: 0
          };
        }
        map[date][key] = r.qty;
      });
    };

    merge(linking, "linking");
    merge(lo, "lo");
    merge(sontex, "sontex");

    const result = Object.values(map).sort(
      (a, b) => new Date(a.xDate) - new Date(b.xDate)
    );

    res.json({
      success: true,
      data: result
    });
  } catch (err) {
    console.error("[OFFICE JML ERROR]", err);
    res.status(500).json({
      success: false,
      message: "Gagal mengambil data jumlah karyawan office"
    });
  }
};
