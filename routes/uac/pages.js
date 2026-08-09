const express = require('express');
const router = express.Router();
const pageController = require('../../controllers/uac/pageController');

router.get('/', pageController.getAllPages);
router.post('/', pageController.createPage);

module.exports = router;
