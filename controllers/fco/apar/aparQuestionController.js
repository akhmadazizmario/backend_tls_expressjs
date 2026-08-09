const { AparQuestion } = require('../../../models');

exports.createQuestion = async (req, res) => {
  try {
    const { pertanyaan } = req.body;

    const q = await AparQuestion.create({
      pertanyaan,
      is_active: true
    });

    res.json({
      message: 'Pertanyaan berhasil dibuat',
      data: q
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.getQuestions = async (req, res) => {
  try {
    const data = await AparQuestion.findAll({
      where: { is_active: true }
    });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
