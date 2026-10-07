const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const verifyToken = require('../middleware/authMiddleware');

router.get('/my-access', verifyToken, authController.getMyAccess);
router.post('/login', authController.login);
router.post('/logout', authController.logout);


module.exports = router;
