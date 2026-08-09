const express = require('express');
const router = express.Router();
const ItemNoStokController = require('../../controllers/gudang/itemNoStokController');

router.get('/export/excel', ItemNoStokController.exportExcel);
router.get('/', ItemNoStokController.getAll);
router.post('/', ItemNoStokController.create);
// Update items (menghapus data lama berdasarkan PO, lalu insert data baru)
router.put('/:groupkey', ItemNoStokController.update);
// router.patch('/:id/confirm', ItemNoStokController.confirmStatus);
router.get('/:id/print', ItemNoStokController.printPO);
router.get('/print/group/:groupKey', ItemNoStokController.printPOByGroup);
router.get('/printnpb/group/:groupKey', ItemNoStokController.printNPBByGroup);
router.delete('/:groupkey', ItemNoStokController.delete);

module.exports = router;