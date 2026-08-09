'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Response extends Model {
    static associate(models) {
      Response.belongsTo(models.Form, { foreignKey: 'formId' });
      Response.hasMany(models.Answer, { foreignKey: 'responseId' });
    }
  }

  Response.init(
    {
      formId: {
        type: DataTypes.INTEGER,
        allowNull: false
      },
      nik: {
        type: DataTypes.STRING(20),
        allowNull: false
      },
      respondent_name: {
        type: DataTypes.STRING,
        allowNull: false
      }
    },
    {
      sequelize,
      modelName: 'Response',
      tableName: 'responses'
    }
  );

  return Response;
};
