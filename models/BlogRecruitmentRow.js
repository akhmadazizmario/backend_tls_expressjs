module.exports = (sequelize, DataTypes) => {
  const BlogRecruitmentRow = sequelize.define(
    'BlogRecruitmentRow',
    {
      nama: DataTypes.STRING,
      jenjang_pendidikan: DataTypes.STRING,
      posisi: DataTypes.STRING,
      status: DataTypes.STRING
    },
    {
      tableName: 'blog_recruitment_rows',
      underscored: true,
      timestamps: false
    }
  );

  BlogRecruitmentRow.associate = models => {
    BlogRecruitmentRow.belongsTo(models.BlogRecruitment, {
      foreignKey: 'blog_recruitment_id',
      as: 'blog'
    });
  };

  return BlogRecruitmentRow;
};
