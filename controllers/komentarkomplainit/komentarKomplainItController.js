const { KomentarKomplainIt, KomplainIt, User } = require('../../models');
const firebaseAdmin = require('firebase-admin');

exports.listKomentar = async (req, res) => {
  try {
    const { komplainId } = req.params;
    const komentar = await KomentarKomplainIt.findAll({
      where: { komplain_it_id: komplainId },
      include: [{ model: User, as: 'user', attributes: ['id', 'name'] }],
      
      order: [['created_at', 'DESC']],
    });
    res.json(komentar);
  } catch (error) {
    res.status(500).json({ message: 'Gagal mengambil komentar', error: error.message });
  }
};

exports.tambahKomentar = async (req, res) => {
  try {
    const { komplainId } = req.params;
    const { user_id, pesan } = req.body;

    const komplain = await KomplainIt.findByPk(komplainId, {
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'fcm_token'] }],
    });
    if (!komplain) return res.status(404).json({ message: 'Komplain tidak ditemukan' });

    const pengirim = await User.findByPk(user_id, { attributes: ['id', 'name', 'fcm_token'] });

    const komentar = await KomentarKomplainIt.create({
      komplain_it_id: komplainId,
      user_id,
      pesan,
    });

    // Kirim notifikasi ke pemilik komplain (jika bukan dirinya sendiri)
    if (komplain.user_id !== user_id && komplain.user?.fcm_token) {
      await firebaseAdmin.messaging().send({
        token: komplain.user.fcm_token,
        notification: {
          title: `Komentar baru dari ${pengirim.name} untuk postingan IT ${komplain.detail}`,
          body: pesan,
        },
        data: {
          type: 'komentar_baru',
          komplain_id: komplainId.toString(),
        },
      });
    }

    // Kirim notifikasi ke semua user lain yang sudah berkomentar di komplain ini
    const semuaKomentar = await KomentarKomplainIt.findAll({
      where: { komplain_it_id: komplainId },
      include: [{ model: User, as: 'user', attributes: ['id', 'fcm_token'] }],
    });

    const userUnik = new Set();
    semuaKomentar.forEach(k => {
      if (k.user && k.user.fcm_token && k.user.id !== user_id && k.user.id !== komplain.user_id) {
        userUnik.add(k.user.fcm_token);
      }
    });

    for (const token of userUnik) {
      await firebaseAdmin.messaging().send({
        token,
        notification: {
          title: `Komentar baru dari ${pengirim.name} untuk postingan IT ${komplain.detail}`,
          body: pesan,
        },
        data: {
          type: 'komentar_baru',
          komplain_id: komplainId.toString(),
        },
      });
    }

    res.status(201).json(komentar);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Gagal menambah komentar', error: error.message });
  }
};

exports.hapusKomentar = async (req, res) => {
  try {
    const { id } = req.params;
    const komentar = await KomentarKomplainIt.findByPk(id, {
      include: [
        { model: User, as: 'user', attributes: ['id', 'name', 'fcm_token'] },
        { model: KomplainIt, as: 'komplain', include: [{ model: User, as: 'user', attributes: ['id', 'fcm_token'] }] },
      ],
    });
    if (!komentar) return res.status(404).json({ message: 'Komentar tidak ditemukan' });

    await komentar.destroy();

    // Kirim notifikasi ke pemilik komplain dan user yang berkomentar
    const notifTargets = new Set();

    if (komentar.komplain?.user?.fcm_token)
      notifTargets.add(komentar.komplain.user.fcm_token);

    if (komentar.user?.fcm_token)
      notifTargets.add(komentar.user.fcm_token);

    for (const token of notifTargets) {
      await firebaseAdmin.messaging().send({
        token,
        notification: {
          title: 'Komentar dihapus',
          body: `Komentar pada komplain #${komentar.komplain_it_id} telah dihapus.`,
        },
        data: {
          type: 'komentar_dihapus',
          komplain_id: komentar.komplain_it_id.toString(),
        },
      });
    }

    res.json({ message: 'Komentar berhasil dihapus' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Gagal menghapus komentar', error: error.message });
  }
};
