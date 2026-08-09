// routes/pesananGudang.js
const express = require('express');
const router = express.Router();
const controller = require('../../controllers/gudang/pesananGudangController');
const authMiddleware = require('../../middleware/authMiddleware');


// GET versi web
router.get('/web', controller.getAllPesananWeb);
// Export Excel
router.get('/export/excel', controller.exportPesananExcel);
//web
router.post('/web', controller.createPesananWeb);
router.put('/web/:id', controller.updatePesananWeb);
router.delete('/web/:id', controller.deletePesananWeb);


// flutter
router.get('/', controller.getAllPesanan);
router.post('/', authMiddleware, controller.createPesanan);
router.put('/:id', authMiddleware, controller.updatePesanan);
router.delete('/:id', authMiddleware, controller.deletePesanan);


module.exports = router;
