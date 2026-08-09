const { BarangIT } = require("../models");

// ini sudah dipake oleh WEB VUE JS
// GET list (semua user boleh lihat – kalau mau khusus web, batasi di front-end)
exports.getAll = async (req, res) => {
  try {
    const items = await BarangIT.findAll({ order: [["nama_barang", "DESC"]] });
    res.json(items);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

// CREATE (IT only)
exports.create = async (req, res) => {
  try {
    const { nama_barang, qty } = req.body;
    if (!nama_barang) return res.status(400).json({ message: "nama_barang wajib" });
    const item = await BarangIT.create({ nama_barang, qty: Number(qty) || 0 });
    res.status(201).json(item);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

// UPDATE (IT only)
exports.update = async (req, res) => {
  try {
    const { id } = req.params;
    const item = await BarangIT.findByPk(id);
    if (!item) return res.status(404).json({ message: "Data tidak ditemukan" });
    const { nama_barang, qty } = req.body;
    if (nama_barang !== undefined) item.nama_barang = nama_barang;
    if (qty !== undefined) item.qty = Number(qty);
    await item.save();
    res.json(item);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

// DELETE (IT only)
exports.remove = async (req, res) => {
  try {
    const { id } = req.params;
    const item = await BarangIT.findByPk(id);
    if (!item) return res.status(404).json({ message: "Data tidak ditemukan" });
    await item.destroy();
    res.json({ message: "Berhasil dihapus" });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};
