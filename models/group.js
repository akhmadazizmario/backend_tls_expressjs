'use strict';
const { Model } = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class Group extends Model {
    static associate(models) {
      Group.belongsTo(models.User, { as: 'creator', foreignKey: 'createdBy' });
      Group.hasMany(models.GroupMember, { foreignKey: 'groupId' });
      Group.hasMany(models.GroupChat, { foreignKey: 'groupId' });
    }
  }
  Group.init({
    name: DataTypes.STRING,
    image: DataTypes.STRING,
    createdBy: DataTypes.INTEGER
  }, {
    sequelize,
    modelName: 'Group',
  });
  return Group;
};
