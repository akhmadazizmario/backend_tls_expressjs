const { apar_tls } = require('../../../models');

/**
 * GET all APAR
 * GET /api/apartls
 */
exports.getAll = async (req, res) => {
  try {
    const data = await apar_tls.findAll({
      order: [['id', 'ASC']]
    });

    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.getById = async (req, res) => {
  try {
    const apar = await apar_tls.findByPk(req.params.id);

    if (!apar) {
      return res.status(404).json({
        message: 'APAR tidak ditemukan'
      });
    }

    res.json(apar);
  } catch (err) {
    res.status(500).json({
      message: err.message
    });
  }
};


/**
 * CREATE APAR
 * POST /api/apar
 */
exports.create = async (req, res) => {
  try {
    const {
      kode_apar,
      kategori,
      tanggal_kadaluarsa,
      kondisi,
      riwayat_kerusakan,
      catatan
    } = req.body;

    if (!kode_apar || !kategori || !tanggal_kadaluarsa) {
      return res.status(400).json({
        message: 'kode_apar, kategori, dan tanggal_kadaluarsa wajib diisi'
      });
    }

    const data = await apar_tls.create({
      kode_apar,
      kategori,
      tanggal_kadaluarsa,
      kondisi,
      riwayat_kerusakan,
      catatan
    });

    return res.status(201).json({
      message: 'APAR berhasil dibuat',
      data
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};


/**
 * UPDATE APAR
 * PUT /api/apar/:id
 */
exports.update = async (req, res) => {
  try {
    const { id } = req.params;

    const apar = await apar_tls.findByPk(id);
    if (!apar) {
      return res.status(404).json({
        message: 'APAR tidak ditemukan'
      });
    }

    const {
      kode_apar,
      kategori,
      tanggal_kadaluarsa,
      kondisi,
      riwayat_kerusakan,
      catatan
    } = req.body;

    await apar.update({
      kode_apar: kode_apar ?? apar.kode_apar,
      kategori: kategori ?? apar.kategori,
      tanggal_kadaluarsa: tanggal_kadaluarsa ?? apar.tanggal_kadaluarsa,
      kondisi: kondisi ?? apar.kondisi,
      riwayat_kerusakan: riwayat_kerusakan ?? apar.riwayat_kerusakan,
      catatan: catatan ?? apar.catatan
    });

    return res.json({
      message: 'APAR berhasil diupdate',
      data: apar
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};


/**
 * DELETE APAR
 * DELETE /api/apar/:id
 */
exports.delete = async (req, res) => {
  try {
    const { id } = req.params;

    const apar = await apar_tls.findByPk(id);
    if (!apar) {
      return res.status(404).json({
        message: 'APAR tidak ditemukan'
      });
    }

    await apar.destroy();

    return res.json({
      message: 'APAR berhasil dihapus'
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};
