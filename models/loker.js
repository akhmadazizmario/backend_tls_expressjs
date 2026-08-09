'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Loker extends Model {
    static associate(models) {
      // Relasi: 1 Loker punya banyak Pelamar
      Loker.hasMany(models.Pelamar, {
        foreignKey: 'lokerId',
        as: 'pelamars'
      });
    }
  }

  Loker.init({
    posisi: {
      type: DataTypes.STRING,
      allowNull: false
    },
    jenjang_pendidikan: {
      type: DataTypes.STRING,
      allowNull: false
    },
    gambar_loker: DataTypes.STRING,
    tanggal_mulai_loker: DataTypes.DATEONLY,
    tanggal_selesai_loker: DataTypes.DATEONLY,
    deskripsi: DataTypes.TEXT,
    status: {
      type: DataTypes.ENUM('open', 'closed'),
      defaultValue: 'open'
    },
    gender_target: {
      type: DataTypes.ENUM('Laki-laki', 'Perempuan', 'Semua'),
      defaultValue: 'Semua',
      allowNull: false
    },
  }, {
    sequelize,
    modelName: 'Loker',
    tableName: 'Loker'
  });

  return Loker;
};
