const express = require('express');
const router = express.Router();

const aparController = require('../../controllers/fco/apar/aparController');
const aparCheckController = require('../../controllers/fco/apar/aparCheckController');
const aparQuestionController = require('../../controllers/fco/apar/aparQuestionController');

// CHECKLIST
router.post('/check', aparCheckController.createCheck);
router.get('/recap', aparCheckController.getDailyRecap);
router.delete('/check/:id', aparCheckController.deleteCheck);

// APAR
router.get('/kode-list', aparController.getKodeAparList);
router.get('/', aparController.getAparByKode);
router.post('/', aparController.createApar);

// QUESTION
router.get('/question', aparQuestionController.getQuestions);

module.exports = router;
