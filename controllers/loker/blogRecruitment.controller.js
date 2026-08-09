const fs = require("fs");
const path = require("path");
const XLSX = require("xlsx");
const {
  BlogRecruitment,
  BlogRecruitmentRow
} = require("../../models");

// ================= CREATE =================
exports.createBlog = async (req, res) => {
  try {
    const blog = await BlogRecruitment.create({
      judul: req.body.judul,
      deskripsi: req.body.deskripsi,
      tanggal_berangkat: req.body.tanggal_berangkat || null,
      gambar: req.file ? req.file.filename : null
    });

    res.json({ success: true, data: blog });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ================= UPDATE =================
exports.updateBlog = async (req, res) => {
  try {
    const blog = await BlogRecruitment.findByPk(req.params.id);
    if (!blog) return res.status(404).json({ message: "Data tidak ditemukan" });

    if (req.file && blog.gambar) {
      const oldPath = path.join(
        __dirname,
        "../../uploads/blog-recruitment",
        blog.gambar
      );
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }

    await blog.update({
      judul: req.body.judul,
      deskripsi: req.body.deskripsi,
      tanggal_berangkat: req.body.tanggal_berangkat || null,
      gambar: req.file ? req.file.filename : blog.gambar
    });

    res.json({ success: true, data: blog });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ================= DELETE =================
exports.deleteBlog = async (req, res) => {
  try {
    const blog = await BlogRecruitment.findByPk(req.params.id);
    if (!blog) return res.status(404).json({ message: "Data tidak ditemukan" });

    if (blog.gambar) {
      const filePath = path.join(
        __dirname,
        "../../uploads/blog-recruitment",
        blog.gambar
      );
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }

    await blog.destroy();
    res.json({ success: true, message: "Blog berhasil dihapus" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ================= GET WEB =================
exports.getAllBlogsWeb = async (req, res) => {
  const data = await BlogRecruitment.findAll({
    include: [
      {
        model: BlogRecruitmentRow,
        as: "rows",
        required: false
      }
    ],
    order: [["createdAt", "DESC"]]
  });

  res.json(data);
};

exports.getBlogById = async (req, res) => {
  const blog = await BlogRecruitment.findByPk(req.params.id, {
    include: [{ model: BlogRecruitmentRow, as: "rows", required: false }]
  });

  if (!blog) return res.status(404).json({ message: "Data tidak ditemukan" });
  res.json(blog);
};

// ================= IMPORT EXCEL (OPSIONAL) =================
exports.importExcel = async (req, res) => {
  try {
    if (!req.file)
      return res.json({
        success: true,
        message: "Tidak ada file Excel diupload"
      });

    const blog = await BlogRecruitment.findByPk(req.params.id);
    if (!blog)
      return res.status(404).json({ message: "Blog tidak ditemukan" });

    const workbook = XLSX.readFile(req.file.path);
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet);

    if (!rows.length) {
      fs.unlinkSync(req.file.path);
      return res.json({ success: true, message: "Excel kosong" });
    }

    const data = rows.map(r => ({
      blog_recruitment_id: blog.id,
      nama: r.Nama || "",
      jenjang_pendidikan: r.Jenjang_Pendidikan || "",
      posisi: r.Posisi || "",
      status: r.Status || ""
    }));

    await BlogRecruitmentRow.bulkCreate(data);

    fs.unlinkSync(req.file.path); // hapus file excel

    res.json({
      success: true,
      message: "Excel berhasil diimport",
      total: data.length
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
