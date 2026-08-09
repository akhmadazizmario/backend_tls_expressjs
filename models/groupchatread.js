'use strict';
const { Model } = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class GroupChatRead extends Model {
    static associate(models) {
      GroupChatRead.belongsTo(models.GroupChat, { foreignKey: 'groupChatId' });
      GroupChatRead.belongsTo(models.User, { foreignKey: 'userId' });
    }
  }
  GroupChatRead.init({
    groupChatId: DataTypes.INTEGER,
    userId: DataTypes.INTEGER,
    readAt: DataTypes.DATE
  }, {
    sequelize,
    modelName: 'GroupChatRead',
  });
  return GroupChatRead;
};
