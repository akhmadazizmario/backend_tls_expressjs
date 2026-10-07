const express = require('express');
const router = express.Router();
const controller = require('../../../controllers/fco/apar_tls/AparTLSCheckController');

// router.get('/rekap-harian', controller.rekapHarian);
// router.get('/export-excel', controller.exportExcel);
// router.get('/export-pdf', controller.exportPDF);


// router.post('/', controller.create);
// router.get('/rekap', controller.rekapBulanan);
// router.get('/:apar_id/:tanggal', controller.detail);
// router.delete('/:apar_id/:tanggal', controller.deleteByAparTanggal);

router.post('/', controller.create);

router.get('/rekap-harian', controller.rekapHarian);
router.get('/rekap', controller.rekapBulanan);

router.get('/export-excel', controller.exportExcel);
router.get('/export-pdf', controller.exportPDF);

router.get('/:apar_id/:tanggal', controller.detail);
router.delete('/:apar_id/:tanggal', controller.deleteByAparTanggal);



module.exports = router;
