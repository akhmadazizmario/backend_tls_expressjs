'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class SuratjalanItem extends Model {
    static associate(models) {
      SuratjalanItem.belongsTo(models.Suratjalan, {
        foreignKey: 'suratjalan_id',
        as: 'suratjalan',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      });
    }
  }
  SuratjalanItem.init({
    suratjalan_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'Suratjalans',  // Sama persis dengan migrasi
        key: 'id',
      },
    },
    nama_barang: DataTypes.STRING,
    idp: DataTypes.STRING,
    color: DataTypes.STRING,
    size: DataTypes.STRING,
    qty: DataTypes.STRING,
    pack: DataTypes.STRING,
  }, {
    sequelize,
    modelName: 'SuratjalanItem',
    tableName: 'SuratjalanItems',   // Persis sama dengan migrasi
    freezeTableName: true,
    underscored: true,
  });
  return SuratjalanItem;
};
