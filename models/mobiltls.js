'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class MobilTls extends Model {
    static associate(models) {
      MobilTls.hasMany(models.Booking, { foreignKey: 'mobil_id', as: 'bookings' });
      MobilTls.hasMany(models.ServisKendaraan, { foreignKey: 'mobil_id', as: 'servis_history' });
    }
  }

  MobilTls.init({
    kode_mobil: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true
    },
    nama_mobil: {
      type: DataTypes.STRING,
      allowNull: false
    },
    jenis: {
      type: DataTypes.STRING,
      allowNull: false
    },
    plat_nomor: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true
    },
    status: {
      type: DataTypes.ENUM('Tersedia', 'Dibooking', 'Dalam Perjalanan', 'Servis'),
      defaultValue: 'Tersedia',
      allowNull: false
    },
    cc_mesin: {
      type: DataTypes.INTEGER,
      allowNull: true
    },
    kapasitas_tangki: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: false,
      defaultValue: 45.00
    },
    rasio_bbm_kml: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: false,
      defaultValue: 10.00
    },
    sisa_bbm_liter: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: false,
      defaultValue: 45.00
    },
  }, {
    sequelize,
    modelName: 'MobilTls',
    tableName: 'mobil_tls'
  });

  return MobilTls;
};