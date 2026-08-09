const { Apar, sequelize } = require('../../../models');
const { Op } = require('sequelize');

exports.createApar = async (req, res) => {
  try {
    const { kode_apar, lokasi, tanggal_kadaluarsa } = req.body;

    const apar = await Apar.create({ kode_apar, lokasi, tanggal_kadaluarsa });

    res.json({
      message: 'APAR berhasil ditambahkan',
      data: apar
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.getAllApar = async (req, res) => {
  try {
    const data = await Apar.findAll({
      order: [['kode_apar', 'ASC']]
    });

    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// controllers/apar.controller.js
exports.getKodeAparList = async (req, res) => {
  try {
    const data = await Apar.findAll({
      attributes: [
        [sequelize.fn("DISTINCT", sequelize.col("kode_apar")), "kode_apar"]
      ],
      order: [["kode_apar", "ASC"]]
    });

    res.json(data.map(d => d.kode_apar));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.getAparByKode = async (req, res) => {
  try {
    const { kode_apar } = req.query;

    const where = {};
    if (kode_apar) where.kode_apar = kode_apar;

    const data = await Apar.findAll({ where });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

