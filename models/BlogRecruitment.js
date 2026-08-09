module.exports = (sequelize, DataTypes) => {
  const BlogRecruitment = sequelize.define(
    'BlogRecruitment',
    {
      judul: DataTypes.STRING,
      deskripsi: DataTypes.TEXT,
      tanggal_berangkat: DataTypes.DATE,
      gambar: DataTypes.STRING
    },
    {
      tableName: 'blog_recruitment',
      underscored: false,      // ⬅️ PENTING
      timestamps: true
    }
  );

  BlogRecruitment.associate = models => {
    BlogRecruitment.hasMany(models.BlogRecruitmentRow, {
      foreignKey: 'blog_recruitment_id',
      as: 'rows'
    });
  };

  return BlogRecruitment;
};
