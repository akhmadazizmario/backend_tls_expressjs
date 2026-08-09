const { Categoriescleaning } = require('../../models');


// 🔹 CREATE
exports.create = async (req, res) => {
  try {
    const { name, description } = req.body;

    const category = await Categoriescleaning.create({
      name,
      description
    });

    res.status(201).json({
      message: 'Category created successfully',
      data: category
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};


// 🔹 GET ALL
exports.findAll = async (req, res) => {
  try {
    const categories = await Categoriescleaning.findAll({
      order: [['createdAt', 'DESC']]
    });

    res.json(categories);

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};


// 🔹 GET BY ID
exports.findOne = async (req, res) => {
  try {
    const { id } = req.params;

    const category = await Categoriescleaning.findByPk(id);

    if (!category) {
      return res.status(404).json({ message: 'Category not found' });
    }

    res.json(category);

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};


// 🔹 UPDATE
exports.update = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, is_active } = req.body;

    const category = await Categoriescleaning.findByPk(id);

    if (!category) {
      return res.status(404).json({ message: 'Category not found' });
    }

    await category.update({
      name,
      description,
      is_active
    });

    res.json({
      message: 'Category updated successfully',
      data: category
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};


// 🔹 DELETE (Hard Delete)
exports.delete = async (req, res) => {
  try {
    const { id } = req.params;

    const category = await Categoriescleaning.findByPk(id);

    if (!category) {
      return res.status(404).json({ message: 'Category not found' });
    }

    await category.destroy();

    res.json({ message: 'Category deleted successfully' });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};