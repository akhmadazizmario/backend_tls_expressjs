'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class DaftarTempatTujuan extends Model {
    static associate(models) {
      DaftarTempatTujuan.hasMany(models.Booking, { foreignKey: 'tujuan_id', as: 'bookings' });
    }
  }

  DaftarTempatTujuan.init({
    nama_lokasi: {
      type: DataTypes.STRING,
      allowNull: false
    }
  }, {
    sequelize,
    modelName: 'DaftarTempatTujuan',
    tableName: 'daftar_tempat_tujuan'
  });

  return DaftarTempatTujuan;
};