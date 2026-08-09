module.exports = (req, res, next) => {
  // asumsi req.user sudah diisi dari auth middleware
  if (!req.user) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  if (
    req.user.nopegawai === '1001' ||
    req.user.jabatan?.toLowerCase() === 'admin' ||
    req.user.dept?.toLowerCase() === 'it'
  ) {
    return next();
  }

  return res.status(403).json({ message: 'Forbidden (Admin only)' });
};
