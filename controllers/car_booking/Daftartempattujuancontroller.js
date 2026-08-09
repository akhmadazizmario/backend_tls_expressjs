'use strict';
const { DaftarTempatTujuan } = require('../../models');

module.exports = {
  // GET /tujuan
  async getAll(req, res) {
    try {
      const data = await DaftarTempatTujuan.findAll({ order: [['nama_lokasi', 'ASC']] });
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // GET /tujuan/:id
  async getById(req, res) {
    try {
      const tujuan = await DaftarTempatTujuan.findByPk(req.params.id);
      if (!tujuan) return res.status(404).json({ success: false, message: 'Tujuan tidak ditemukan' });
      return res.status(200).json({ success: true, data: tujuan });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // POST /tujuan
  async create(req, res) {
    try {
      const { nama_lokasi } = req.body;
      if (!nama_lokasi) {
        return res.status(400).json({ success: false, message: 'nama_lokasi wajib diisi' });
      }
      const tujuan = await DaftarTempatTujuan.create({ nama_lokasi });
      return res.status(201).json({ success: true, data: tujuan });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // PUT /tujuan/:id
  async update(req, res) {
    try {
      const tujuan = await DaftarTempatTujuan.findByPk(req.params.id);
      if (!tujuan) return res.status(404).json({ success: false, message: 'Tujuan tidak ditemukan' });

      const { nama_lokasi } = req.body;
      await tujuan.update({ nama_lokasi });
      return res.status(200).json({ success: true, data: tujuan });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // DELETE /tujuan/:id
  async remove(req, res) {
    try {
      const tujuan = await DaftarTempatTujuan.findByPk(req.params.id);
      if (!tujuan) return res.status(404).json({ success: false, message: 'Tujuan tidak ditemukan' });

      await tujuan.destroy();
      return res.status(200).json({ success: true, message: 'Tujuan berhasil dihapus' });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  }
};