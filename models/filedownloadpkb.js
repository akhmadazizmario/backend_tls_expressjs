'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Filedownloadpkb extends Model {
    static associate(models) {
      // Jika nanti ada relasi dengan tabel lain, bisa didefinisikan di sini
    }
  }

  Filedownloadpkb.init(
    {
      file: {
        type: DataTypes.STRING,
        allowNull: false
      }
    },
    {
      sequelize,
      modelName: 'Filedownloadpkb',
      tableName: 'file_downloadpkb', // harus sama dengan migration
      timestamps: true // otomatis tambahkan createdAt & updatedAt
    }
  );

  return Filedownloadpkb;
};
