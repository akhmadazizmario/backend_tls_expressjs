// controllers/departmentController.js
const { Department } = require("../models");

module.exports = {
  async getAll(req, res) {
    try {
      const departments = await Department.findAll();
      res.json(departments);
    } catch (error) {
      res.status(500).json({ message: "Gagal mengambil data", error: error.message });
    }
  },

  async create(req, res) {
    try {
      const { name_dept } = req.body;
      const dept = await Department.create({ name_dept });
      res.status(201).json(dept);
    } catch (error) {
      res.status(500).json({ message: "Gagal membuat department", error: error.message });
    }
  }
};
