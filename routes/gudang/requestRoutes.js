const express = require('express');
const router = express.Router();
const RequestController= require('../../controllers/gudang/requestController');

router.get('/requests/export/excel', RequestController.exportRequestExcel);
router.get('/requests', RequestController.getAllRequests);
router.post('/requests', RequestController.createRequest);
router.patch('/requests/:id/status', RequestController.updateStatus); // Gunakan PATCH untuk update status
router.delete('/requests/:id', RequestController.deleteRequest);

module.exports = router;