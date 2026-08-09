'use strict';
const { Model } = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class GroupMember extends Model {
    static associate(models) {
      GroupMember.belongsTo(models.Group, { foreignKey: 'groupId' });
      GroupMember.belongsTo(models.User, { foreignKey: 'userId' });
    }
  }
  GroupMember.init({
    groupId: DataTypes.INTEGER,
    userId: DataTypes.INTEGER,
    role: DataTypes.ENUM('admin', 'member'),
    joinedAt: DataTypes.DATE
  }, {
    sequelize,
    modelName: 'GroupMember',
  });
  return GroupMember;
};
