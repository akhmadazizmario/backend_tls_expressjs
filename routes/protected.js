const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');

router.get('/dashboard', authMiddleware, (req, res) => {
  res.json({
    message: `Halo ${req.user.nopegawai}, ini data dashboard yang hanya bisa diakses user yang sudah login.`,
    user: req.user
  });
});

module.exports = router;
