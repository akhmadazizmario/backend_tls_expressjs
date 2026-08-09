const multer = require("multer");
const path = require("path");

// Set penyimpanan file
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "images/profil"); // folder penyimpanan
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname)); // ex: 123456.png
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 2 * 1024 * 1024 }, // max 2 MB
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png/;
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowedTypes.test(ext)) {
      cb(null, true);
    } else {
      cb(new Error("Hanya menerima file JPG/PNG"));
    }
  }
});

module.exports = upload;
