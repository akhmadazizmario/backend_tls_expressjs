const { Komputer } = require('../../models');

exports.getAll = async (req, res) => {
  try {
    const data = await Komputer.findAll({ order: [['createdAt', 'DESC']] });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.getOne = async (req, res) => {
  try {
    const data = await Komputer.findByPk(req.params.id);
    if (!data) return res.status(404).json({ message: 'Not Found' });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.create = async (req, res) => {
  try {
    const { name_ip, name_laptop, nama_pengguna } = req.body;
    const data = await Komputer.create({ name_ip, name_laptop, nama_pengguna });
    res.status(201).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.update = async (req, res) => {
  try {
    const { name_ip, name_laptop, nama_pengguna } = req.body;
    const komputer = await Komputer.findByPk(req.params.id);
    if (!komputer) return res.status(404).json({ message: 'Not Found' });

    await komputer.update({ name_ip, name_laptop, nama_pengguna });
    res.json(komputer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.delete = async (req, res) => {
  try {
    const komputer = await Komputer.findByPk(req.params.id);
    if (!komputer) return res.status(404).json({ message: 'Not Found' });

    await komputer.destroy();
    res.json({ message: 'Deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
