'use strict';
module.exports = (sequelize, DataTypes) => {
  const SuratMaker = sequelize.define('SuratMaker', {
    nomor_surat: DataTypes.STRING,
    kendaraan: DataTypes.STRING,
    style: DataTypes.STRING,
    idp_no: DataTypes.STRING,
    kirim_ke: DataTypes.STRING,
    alamat: DataTypes.STRING,
    tanggal: DataTypes.DATEONLY,
    pack: DataTypes.STRING,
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
    tableName: 'suratmaker',
    timestamps: true,        // aktifkan timestamp
    createdAt: 'created_at', // pakai field created_at
    updatedAt: 'updated_at'  // pakai field updated_at
  });

  SuratMaker.associate = function(models) {
    SuratMaker.hasMany(models.SuratMakerItem, { foreignKey: 'suratmaker_id', as: 'items' });
  };

  return SuratMaker;
};
