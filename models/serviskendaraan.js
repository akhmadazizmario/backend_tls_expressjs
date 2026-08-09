'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class ServisKendaraan extends Model {
    static associate(models) {
      ServisKendaraan.belongsTo(models.MobilTls, { foreignKey: 'mobil_id', as: 'mobil' });
    }
  }

  ServisKendaraan.init({
    mobil_id: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    jenis_servis: {
      type: DataTypes.STRING,
      allowNull: false
    },
    tgl_servis: {
      type: DataTypes.DATEONLY,
      allowNull: false
    },
    biaya: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false
    },
    km_saat_servis: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    bengkel_penyedia: DataTypes.STRING,
    keterangan: DataTypes.TEXT
  }, {
    sequelize,
    modelName: 'ServisKendaraan',
    tableName: 'servis_kendaraan'
  });

  return ServisKendaraan;
};