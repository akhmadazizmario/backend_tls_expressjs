// const jwt = require('jsonwebtoken');
// const JWT_SECRET = 'secret_key_anda'; // sesuaikan

// module.exports = (req, res, next) => {
//   const token = req.cookies.token;
//   if (!token) return res.status(401).json({ message: 'Token tidak ditemukan' });

//   try {
//     const decoded = jwt.verify(token, JWT_SECRET);
//     req.user = decoded;
//     next();
//   } catch (error) {
//     return res.status(401).json({ message: 'Token tidak valid' });
//   }
// };


const jwt = require('jsonwebtoken');
const JWT_SECRET = 'secret_key_anda'; // gunakan env variable di production

module.exports = (req, res, next) => {
  // Cek token di cookie atau header Authorization
  let token = req.cookies.token;

  if (!token && req.headers.authorization) {
    const authHeader = req.headers.authorization;
    if (authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    }
  }

  if (!token) return res.status(401).json({ message: 'Token tidak ditemukan' });

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Token tidak valid' });
  }
};
