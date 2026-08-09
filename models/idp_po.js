'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class idp_po extends Model {
    static associate(models) {
      // kalau ada relasi ke tabel lain bisa ditaruh di sini
    }
  }
  idp_po.init(
    {
      idp: DataTypes.STRING,
      tanggal_po: DataTypes.DATEONLY,
      pcs: DataTypes.STRING,
      nama_kontrak: DataTypes.TEXT,
    },
    {
      sequelize,
      modelName: 'idp_po',
      tableName: 'idp_po',
    }
  );
  return idp_po;
};
