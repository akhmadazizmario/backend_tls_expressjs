'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Komputer extends Model {
    static associate(models) {
      // define association here kalau ada relasi
    }
  }
  Komputer.init({
    name_ip: {
      type: DataTypes.STRING,
      allowNull: false
    },
    name_laptop: {
      type: DataTypes.STRING,
      allowNull: false
    },
    nama_pengguna: {
      type: DataTypes.STRING,
      allowNull: false
    }
  }, {
    sequelize,
    modelName: 'Komputer',
    tableName: 'Komputers', // pastikan sama dengan nama tabel di migration
    timestamps: true
  });
  return Komputer;
};
