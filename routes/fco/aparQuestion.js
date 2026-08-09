const express = require('express');
const router = express.Router();
const controller = require('../../controllers/fco/apar/aparQuestionController');

router.post('/', controller.createQuestion);
router.get('/', controller.getQuestions);

module.exports = router;
