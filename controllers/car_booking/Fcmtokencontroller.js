'use strict';
// controllers/fcmTokenController.js
//
// Dipanggil dari app Flutter driver setelah login & Firebase Messaging
// sudah dapat token device, supaya backend tahu ke token mana notif dikirim.
//
// Route yang perlu didaftarkan di routes-mu (contoh):
//   router.patch('/users/:id/fcm-token', fcmTokenController.update);
//
// ASUMSI: model User punya kolom `fcm_token` (STRING, nullable). Kalau belum
// ada, tambahkan migration:
//   fcm_token: { type: DataTypes.STRING, allowNull: true }

const { User } = require('../../models');

module.exports = {
  // PATCH /users/:id/fcm-token
  // body: { fcm_token: string }
  async update(req, res) {
    try {
      const user = await User.findByPk(req.params.id);
      if (!user) return res.status(404).json({ success: false, message: 'User tidak ditemukan' });

      const { fcm_token } = req.body;
      if (!fcm_token) {
        return res.status(400).json({ success: false, message: 'fcm_token wajib diisi' });
      }

      await user.update({ fcm_token });
      return res.status(200).json({ success: true, message: 'Token notifikasi berhasil disimpan' });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  // DELETE /users/:id/fcm-token
  // Dipanggil saat logout, supaya HP yang sudah logout tidak lagi kebagian notif.
  async remove(req, res) {
    try {
      const user = await User.findByPk(req.params.id);
      if (!user) return res.status(404).json({ success: false, message: 'User tidak ditemukan' });

      await user.update({ fcm_token: null });
      return res.status(200).json({ success: true, message: 'Token notifikasi dihapus' });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  }
};