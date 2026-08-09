// routes/komplainIt.js
const express = require('express');
const router = express.Router();
const multer = require('multer');
const komplainItController = require('../controllers/komplainItController');

// Konfigurasi multer (upload image)
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/komplainit'); // pastikan folder ada
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + '-' + file.originalname);
  }
});
const upload = multer({ storage });

// middleware auth (pastikan user login & req.user terisi)
const authMiddleware = require('../middleware/authMiddleware');


router.post("/", upload.single("gambar"), authMiddleware, komplainItController.create);


// === CRUD Komplain IT ===
router.get('/', authMiddleware, komplainItController.getAll);         // GET /komplain-it?status=pending&page=1&limit=10
router.post('/', authMiddleware, komplainItController.create);        // POST /komplain-it
//router.put('/:id', authMiddleware, komplainItController.update);      // PUT /komplain-it/:id
// Gunakan multer di route update
router.put(
  '/:id',
  authMiddleware,                 // <- pastikan user sudah terautentikasi dulu
  upload.single('gambar'),        // <- baru multer menangani file
  komplainItController.update
);

router.delete('/:id', authMiddleware, komplainItController.delete);   // DELETE /komplain-it/:id


// === WEB API ===
router.get('/web', komplainItController.getAllWeb);

module.exports = router;
