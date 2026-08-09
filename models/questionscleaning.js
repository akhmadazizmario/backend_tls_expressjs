'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Questionscleaning extends Model {
    static associate(models) {
      Questionscleaning.belongsTo(models.Categoriescleaning, {
        foreignKey: 'category_id',
        as: 'category'
      });

      Questionscleaning.hasMany(models.InspectioncleaningAnswers, {
        foreignKey: 'question_id',
        as: 'answers'
      });
    }
  }

  Questionscleaning.init({
    category_id: {
      type: DataTypes.INTEGER,
      allowNull: true
    },
    question_text: {
      type: DataTypes.TEXT,
      allowNull: false
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    }
  }, {
    sequelize,
    modelName: 'Questionscleaning',
    tableName: 'Questionscleaning'
  });

  return Questionscleaning;
};