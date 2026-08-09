'use strict';
module.exports = (sequelize, DataTypes) => {
  const KomentarKomplainIt = sequelize.define('KomentarKomplainIt', {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: true,
    },
    komplain_it_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    pesan: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
  }, {
    tableName: 'komentar_komplainit',
    underscored: true,
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  });

  KomentarKomplainIt.associate = function(models) {
    KomentarKomplainIt.belongsTo(models.KomplainIt, {
      foreignKey: 'komplain_it_id',
      as: 'komplain',
    });
    KomentarKomplainIt.belongsTo(models.User, {
      foreignKey: 'user_id',
      as: 'user',
    });
  };

  return KomentarKomplainIt;
};
