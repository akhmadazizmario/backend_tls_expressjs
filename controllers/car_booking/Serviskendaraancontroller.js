'use strict';
const { ServisKendaraan, MobilTls, sequelize } = require('../../models');

module.exports = {
  // GET /servis
  async getAll(req, res) {
    try {
      const { mobil_id } = req.query;
      const where = {};
      if (mobil_id) where.mobil_id = mobil_id;

      const data = await ServisKendaraan.findAll({
        where,
        include: [{ model: MobilTls, as: 'mobil', attributes: ['id', 'kode_mobil', 'nama_mobil', 'plat_nomor'] }],
        order: [['tgl_servis', 'DESC']]
      });
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // GET /servis/:id
  async getById(req, res) {
    try {
      const servis = await ServisKendaraan.findByPk(req.params.id, {
        include: [{ model: MobilTls, as: 'mobil' }]
      });
      if (!servis) return res.status(404).json({ success: false, message: 'Data servis tidak ditemukan' });
      return res.status(200).json({ success: true, data: servis });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // POST /servis
  // Mencatat servis + otomatis set status mobil jadi 'Servis'
  async create(req, res) {
    const t = await sequelize.transaction();
    try {
      const { mobil_id, jenis_servis, tgl_servis, biaya, km_saat_servis, bengkel_penyedia, keterangan } = req.body;

      if (!mobil_id || !jenis_servis || !tgl_servis || biaya === undefined || km_saat_servis === undefined) {
        await t.rollback();
        return res.status(400).json({ success: false, message: 'mobil_id, jenis_servis, tgl_servis, biaya, km_saat_servis wajib diisi' });
      }

      const mobil = await MobilTls.findByPk(mobil_id, { transaction: t });
      if (!mobil) {
        await t.rollback();
        return res.status(404).json({ success: false, message: 'Mobil tidak ditemukan' });
      }

      const servis = await ServisKendaraan.create(
        { mobil_id, jenis_servis, tgl_servis, biaya, km_saat_servis, bengkel_penyedia, keterangan },
        { transaction: t }
      );

      await mobil.update({ status: 'Servis' }, { transaction: t });

      await t.commit();
      return res.status(201).json({ success: true, data: servis });
    } catch (error) {
      await t.rollback();
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // PUT /servis/:id
  async update(req, res) {
    try {
      const servis = await ServisKendaraan.findByPk(req.params.id);
      if (!servis) return res.status(404).json({ success: false, message: 'Data servis tidak ditemukan' });

      const { jenis_servis, tgl_servis, biaya, km_saat_servis, bengkel_penyedia, keterangan } = req.body;
      await servis.update({ jenis_servis, tgl_servis, biaya, km_saat_servis, bengkel_penyedia, keterangan });
      return res.status(200).json({ success: true, data: servis });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // PATCH /servis/:id/selesai
  // Menandai servis selesai -> mobil kembali 'Tersedia'
  async selesai(req, res) {
    const t = await sequelize.transaction();
    try {
      const servis = await ServisKendaraan.findByPk(req.params.id, { transaction: t });
      if (!servis) {
        await t.rollback();
        return res.status(404).json({ success: false, message: 'Data servis tidak ditemukan' });
      }

      const mobil = await MobilTls.findByPk(servis.mobil_id, { transaction: t });
      if (mobil) {
        await mobil.update({ status: 'Tersedia' }, { transaction: t });
      }

      await t.commit();
      return res.status(200).json({ success: true, message: 'Servis selesai, mobil kembali tersedia', data: mobil });
    } catch (error) {
      await t.rollback();
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // DELETE /servis/:id
  async remove(req, res) {
    try {
      const servis = await ServisKendaraan.findByPk(req.params.id);
      if (!servis) return res.status(404).json({ success: false, message: 'Data servis tidak ditemukan' });

      await servis.destroy();
      return res.status(200).json({ success: true, message: 'Data servis berhasil dihapus' });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  }
};