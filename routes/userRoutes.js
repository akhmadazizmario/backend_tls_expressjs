// const express = require('express');
// const router = express.Router();
// const userController = require('../controllers/userController');
// const authMiddleware = require('../middleware/authMiddleware');

// router.get('/search', userController.searchUsers);
// router.get('/users', authMiddleware, userController.getAllUsers);

// router.post('/', userController.createUser);       // tambah user baru
// router.get('/', userController.getUsers);          // lihat semua user
// router.get('/:id', userController.getUserById);    // lihat user by id
// router.put('/:id', userController.updateUser);     // edit user
// router.delete('/:id', userController.deleteUser);  // hapus user

// module.exports = router;


// userRoutes.js
const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const authMiddleware = require('../middleware/authMiddleware');

router.get('/search', userController.searchUsers); // Endpoint search user
router.get('/all', authMiddleware, userController.getAllUsers); // Ganti rute menjadi /all
router.post('/fcm-token', authMiddleware, userController.saveFcmToken)

router.post('/', userController.createUser); // tambah user baru
router.get('/', userController.getUsers); // lihat semua user (dengan pagination)
router.get('/:id', userController.getUserById); // lihat user by id
router.put('/:id', userController.updateUser); // edit user
router.delete('/:id', userController.deleteUser); // hapus user

module.exports = router;