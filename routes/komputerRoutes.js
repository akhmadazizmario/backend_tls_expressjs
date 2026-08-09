const express = require('express');
const router = express.Router();
const komputerController = require('../controllers/komputer/komputerController');

// CRUD
router.get('/', komputerController.getAll);
router.get('/:id', komputerController.getOne);
router.post('/', komputerController.create);
router.put('/:id', komputerController.update);
router.delete('/:id', komputerController.delete);

module.exports = router;
