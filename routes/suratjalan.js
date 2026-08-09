const express = require('express');
const router = express.Router();
const SuratjalanController = require('../controllers/SuratjalanController');
// import { exportMultiplePdf } from '../controllers/suratJalanController.js'


router.get('/export_multiplepdf', SuratjalanController.exportMultiplePdf)
// routes/suratjalan.js
router.get('/all_nomor', SuratjalanController.allNomor);
router.get('/search_nomor', SuratjalanController.searchNomor);

// --- RUTE BARU UNTUK RIWAYAT/AUTOCOMPLETE ---
router.get('/riwayat/nomor_surat',  SuratjalanController.getNomorSuratRiwayat);
router.get('/riwayat/keterangan',  SuratjalanController.getKeteranganRiwayat);
router.get('/riwayat/cust_bond_nomor',  SuratjalanController.getCustBondNomorRiwayat);
router.get('/riwayat/kendaraan',  SuratjalanController.getKendaraanRiwayat);
router.get('/riwayat/nopol',  SuratjalanController.getNopolRiwayat);
// Riwayat untuk items (nama_barang)
router.get('/riwayat_item/nama_barang', SuratjalanController.getNamaBarangRiwayat);



router.get('/', SuratjalanController.index);
router.get('/:id', SuratjalanController.show);
router.post('/', SuratjalanController.create);
router.put('/:id', SuratjalanController.update);
router.delete('/:id', SuratjalanController.destroy);

module.exports = router;
