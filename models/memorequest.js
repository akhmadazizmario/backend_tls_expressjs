'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class MemoRequest extends Model {
    static associate(models) {
      // Tidak ada relasi wajib ke Item karena data stok di-snapshot dari kalkulasi summary
    }
  }
  MemoRequest.init({
    no_memo: {
      type: DataTypes.STRING,
      allowNull: false
    },
    item_name: DataTypes.STRING,
    spesifikasi: DataTypes.TEXT,
    stok_akhir_saat_ini: DataTypes.FLOAT,
    unit: DataTypes.STRING,
    qty_permintaan: {
      type: DataTypes.FLOAT,
      allowNull: false
    },
    nama_peminta: DataTypes.STRING,
    akses_kode: DataTypes.STRING,
    nama_pemimpin: DataTypes.STRING,
    nama_kabag: DataTypes.STRING,
    nama_checker: DataTypes.STRING,
    kategori: DataTypes.STRING,
    attention: DataTypes.STRING,
    min_stock : DataTypes.STRING,
    max_stock : DataTypes.STRING,
    untuk_apa : DataTypes.STRING,
    tgl_memo: {
      type: DataTypes.DATEONLY,
      defaultValue: DataTypes.NOW
    },
    status_memo: {
      type: DataTypes.ENUM('Pending', 'Approved', 'Rejected'),
      defaultValue: 'Pending'
    }
  }, {
    sequelize,
    modelName: 'MemoRequest',
    tableName: 'MemoRequests',
    paranoid: true,
  });
  return MemoRequest;
};