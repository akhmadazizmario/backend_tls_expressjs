// models/komplainit.js
'use strict';
module.exports = (sequelize, DataTypes) => {
  const KomplainIt = sequelize.define('KomplainIt', {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: true,
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    detail: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    lokasi: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    gambar: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM('pending', 'dalam_proses', 'selesai', 'dibatalkan'),
      allowNull: false,
      defaultValue: 'pending',
    },
  }, {
    tableName: 'komplainit',
    underscored: true,
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  });

  KomplainIt.associate = function(models) {
    // jika ingin relasi ke User:
    KomplainIt.belongsTo(models.User, { foreignKey: 'user_id', as: 'user' });
  };

  return KomplainIt;
};
