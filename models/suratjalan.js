'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Suratjalan extends Model {
    static associate(models) {
      Suratjalan.hasMany(models.SuratjalanItem, {
        foreignKey: 'suratjalan_id',
        as: 'items',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      });
    }
  }
  Suratjalan.init({
    nomor_surat: DataTypes.STRING,
    tanggal: DataTypes.DATEONLY,
    kirim_ke: DataTypes.STRING,
    bc_no: DataTypes.STRING,
    keterangan: DataTypes.STRING,
    cust_bond_nomor: DataTypes.STRING,
    kendaraan: DataTypes.STRING,
    nopol: DataTypes.STRING,
     created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
    }
  }, {
    sequelize,
    modelName: 'Suratjalan',
    tableName: 'Suratjalans',   // Persis sama dengan migrasi
    freezeTableName: true,
    underscored: true,
  });
  return Suratjalan;
};
