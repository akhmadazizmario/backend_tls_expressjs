'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Gallery extends Model {
    static associate(models) {
      // future relation (kalau perlu)
    }
  }

  Gallery.init(
    {
      image: {
        type: DataTypes.STRING,
        allowNull: false
      }
    },
    {
      sequelize,
      modelName: 'Gallery',
      tableName: 'galleries'
    }
  );

  return Gallery;
};
