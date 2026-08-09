const { idp_po } = require('../../models');
const { Op } = require("sequelize");
const ExcelJS = require("exceljs");
const dayjs = require("dayjs");


// helper parse range
function parseDateRange(req) {
  let { from, to } = req.query;
  let startDate = from ? new Date(from) : null;
  let endDate = to ? new Date(to) : null;

  // pastikan endDate jam 23:59:59
  if (endDate) {
    endDate.setHours(23, 59, 59, 999);
  }

  return { from: startDate, to: endDate };
}

// GET all
exports.getAll = async (req, res) => {
  try {
      const { from, to } = parseDateRange(req);
      const where = {};

      if (from && to) {
        where.tanggal_po = { [Op.between]: [from, to] };
      }

      const rows = await idp_po.findAll({
        where,
        order: [["id", "DESC"]],
      });

      res.json(rows);
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: "Error fetch data", error: err.message });
    }
};

// CREATE
exports.create = async (req, res) => {
  try {
    const { idp, tanggal_po, pcs, nama_kontrak } = req.body;
    const newData = await idp_po.create({ idp, tanggal_po, pcs, nama_kontrak });
    res.status(201).json(newData);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// UPDATE
exports.update = async (req, res) => {
  try {
    const { id } = req.params;
    const { idp, tanggal_po, pcs, nama_kontrak } = req.body;
    const data = await idp_po.findByPk(id);
    if (!data) return res.status(404).json({ message: 'Data not found' });

    await data.update({ idp, tanggal_po, pcs, nama_kontrak });
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// DELETE
exports.delete = async (req, res) => {
  try {
    const { id } = req.params;
    const data = await idp_po.findByPk(id);
    if (!data) return res.status(404).json({ message: 'Data not found' });

    await data.destroy();
    res.json({ message: 'Deleted successfully' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};


exports.exportExcel = async (req, res) => {
  try {
    const { from, to } = parseDateRange(req);
    const where = {};

    if (from && to) {
      where.tanggal_po = { [Op.between]: [from, to] };
    }

    const rows = await idp_po.findAll({
      where,
      order: [["tanggal_po", "DESC"]],
    });

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Laporan IDP PO");

    sheet.columns = [
      { header: "No", key: "no", width: 6 }, // urutan manual
      { header: "IDP", key: "idp", width: 15 },
      { header: "Tanggal PO", key: "tanggal_po", width: 20 },
      { header: "PCS", key: "pcs", width: 15 },
      { header: "Nama Kontrak", key: "nama_kontrak", width: 40 },
    ];

    rows.forEach((r, index) => {
      sheet.addRow({
        no: index + 1, // nomor urut mulai dari 1
        idp: r.idp,
        tanggal_po: r.tanggal_po
          ? dayjs(r.tanggal_po).format("YYYY-MM-DD")
          : "-",
        pcs: r.pcs,
        nama_kontrak: r.nama_kontrak,
      });
    });

    const ts = Date.now();
    const filename = `report-idp-po-${ts}.xlsx`;

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${filename}"`
    );

    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error("Excel generation error:", err);
    res.status(500).json({
      message: "Failed to generate Excel",
      error: err.message,
    });
  }
};


exports.getIdpRiwayat = async (req, res) => {
    try {
      const { query } = req.query;
      const idp_pos = await idp_po.findAll({
        attributes: ['idp'],
        where: {
          idp: {
            [Op.like]: `%${query}%`
          }
        },
        group: ['idp'],
        order: [['idp', 'DESC']],
        limit: 10,
      });
      res.json(idp_pos.map(s => s.idp));
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  };

exports.getNamaKontrakRiwayat = async (req, res) => {
    try {
      const { query } = req.query;
      const idp_pos = await idp_po.findAll({
        attributes: ['nama_kontrak'],
        where: {
          idp: {
            [Op.like]: `%${query}%`
          }
        },
        group: ['nama_kontrak'],
        order: [['nama_kontrak', 'DESC']],
        limit: 10,
      });
      res.json(idp_pos.map(s => s.nama_kontrak));
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  };

