"use strict";
module.exports = (sequelize, DataTypes) => {
  const PkbDownload = sequelize.define(
    "PkbDownload",
    {
      id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true,
      },
      name: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      no_kp: {
        type: DataTypes.STRING,
        allowNull: false,
      },
    },
    {
      tableName: "pkb_downloads",
      timestamps: true,
    }
  );

  return PkbDownload;
};
