const express = require('express');
const router = express.Router();
const controller = require('../controllers/suratmakerController');

router.get('/export_multiplepdf', controller.exportMultiplePdf)
router.get('/all_nomor', controller.allNomor);
router.get('/search_nomor', controller.searchNomor);

// --- RUTE BARU UNTUK RIWAYAT/AUTOCOMPLETE ---
router.get('/riwayat/nomor_surat',  controller.getNomorSuratRiwayat);
router.get('/riwayat/style', controller.getStyleSuratRiwayat);
router.get('/riwayat/kirim_ke',  controller.getKirimkeSuratRiwayat);
router.get('/riwayat/alamat', controller.getAlamatSuratRiwayat);
router.get('/riwayat/pack', controller.getPackSuratRiwayat);
router.get('/riwayat/nama_barang', controller.getNamaBarangSuratRiwayat);
router.get('/riwayat/warna', controller.getWarnaSuratRiwayat);
router.get('/riwayat/size', controller.getSizeSuratRiwayat);
router.get('/riwayat/qty', controller.getQtySuratRiwayat);
router.get('/riwayat/keterangan', controller.getKeteranganSuratRiwayat);

router.get('/', controller.getAll);
router.get('/:id', controller.getById);
router.post('/', controller.create);
router.put('/:id', controller.update);
router.delete('/:id', controller.remove);

module.exports = router;
