const express = require('express');
const router = express.Router();
const complainController = require('../controllers/ComplainController');
const multer = require('multer');
const path = require('path');
const authMiddleware = require('../middleware/authMiddleware');

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/komplenerp');
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + path.extname(file.originalname));
  }
});
const upload = multer({ storage });

router.get('/complains', authMiddleware, complainController.getComplainFlutter);
router.post('/complains', authMiddleware, complainController.createComplainFlutter);

router.get('/', complainController.getAllComplains);
router.get('/status/pending', complainController.getPendingComplains);

// di routes/complain.js atau file router-mu
router.get('/count/pending', complainController.getPendingCount);


router.get('/:id', complainController.getComplainById);
router.post('/', upload.single('file_barcode'), complainController.createComplain);
router.put('/:id', upload.single('file_barcode'), complainController.updateComplain);
router.delete('/:id', complainController.deleteComplain);

module.exports = router;
