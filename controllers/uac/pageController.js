const { Page } = require('../../models');

exports.getAllPages = async (req, res) => {
  try {
    const pages = await Page.findAll({ order: [['id', 'ASC']] });
    res.json(pages);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.createPage = async (req, res) => {
  try {
    const { code, name, path } = req.body;
    const page = await Page.create({ code, name, path });
    res.status(201).json(page);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};
