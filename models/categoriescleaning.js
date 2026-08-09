'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Categoriescleaning extends Model {
    static associate(models) {
      // Relasi ke Questionscleaning
      Categoriescleaning.hasMany(models.Questionscleaning, {
        foreignKey: 'category_id',
        as: 'questions',
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE'
      });

      // Relasi ke InspectioncleaningReports
      Categoriescleaning.hasMany(models.InspectioncleaningReports, {
        foreignKey: 'category_id',
        as: 'reports',
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE'
      });
    }
  }

  Categoriescleaning.init({
    name: {
      type: DataTypes.STRING,
      allowNull: false
    },
    description: {
      type: DataTypes.TEXT
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    }
  }, {
    sequelize,
    modelName: 'Categoriescleaning',
    tableName: 'Categoriescleaning'
  });

  return Categoriescleaning;
};