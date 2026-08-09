'use strict';

module.exports = (sequelize, DataTypes) => {
  const InputanAcc = sequelize.define(
    'InputanAcc',
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },

      xPO: {
        type: DataTypes.STRING,
        allowNull: false,
      },

      kategori: {
        type: DataTypes.ENUM(
          'kerah',
          'plaket',
          'kerah+plaket',
          'kantong',
          'rib tangan',
          'rib badan',
          'ruffle',
          'linking',
          'cbs maker',
          'panel',
          'ppthread'
        ),
        allowNull: false,
      },

      // qty: {
      //   type: DataTypes.INTEGER,
      //   allowNull: false,
      // },
      qty: {
        type: DataTypes.STRING(50),
        allowNull: false,
      },

      xDate: {
        type: DataTypes.DATEONLY,
        allowNull: false,
      },
    },
    {
      tableName: 'inputan_acc',
      timestamps: true,
    }
  );

  return InputanAcc;
};
