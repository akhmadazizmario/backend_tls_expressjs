'use strict';
module.exports = (sequelize, DataTypes) => {
  const SuratMakerItem = sequelize.define('SuratMakerItem', {
    suratmaker_id: DataTypes.INTEGER,
    nama_barang: DataTypes.STRING,
    warna: DataTypes.STRING,
    size: DataTypes.STRING,
    qty: DataTypes.INTEGER,
    keterangan: DataTypes.STRING,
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
    tableName: 'suratmaker_items',
    timestamps: true,        // aktifkan timestamp
    createdAt: 'created_at', // pakai field created_at
    updatedAt: 'updated_at'  // pakai field updated_at
  });

  SuratMakerItem.associate = function(models) {
    SuratMakerItem.belongsTo(models.SuratMaker, { foreignKey: 'suratmaker_id', as: 'surat' });
  };

  return SuratMakerItem;
};
