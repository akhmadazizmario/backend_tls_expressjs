const express = require('express');
const router = express.Router();
const controller = require('../controllers/idppo/idpPoController');


// Export Excel
router.get("/export", controller.exportExcel);

// --- RUTE BARU UNTUK RIWAYAT/AUTOCOMPLETE ---
router.get('/riwayat/idp',  controller.getIdpRiwayat);
router.get('/riwayat/nama_kontrak',  controller.getNamaKontrakRiwayat);

router.get('/', controller.getAll);
router.post('/', controller.create);
router.put('/:id', controller.update);
router.delete('/:id', controller.delete);

module.exports = router;
