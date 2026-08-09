# 🏭 Textile Factory API - Backend Services

![Node.js](https://img.shields.io/badge/Node.js-43853D?style=for-the-badge&logo=node.js&logoColor=white)
![Express.js](https://img.shields.io/badge/Express.js-404D59?style=for-the-badge)
![SQL Server](https://img.shields.io/badge/SQL_Server-CC292B?style=for-the-badge&logo=microsoft-sql-server&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-00000F?style=for-the-badge&logo=mysql&logoColor=white)

Backend API tangguh berbasis **Express.js** yang dirancang khusus untuk memenuhi kebutuhan operasional dan digitalisasi pabrik tekstil. Sistem ini mengadopsi pendekatan *Dual-Database* yang menghubungkan **SQL Server** (untuk sinkronisasi data ERP legacy) dan **MySQL** (untuk pencatatan data transaksional mesin dan web app yang lebih cepat).

## ✨ Fitur Utama

- **📦 Manajemen Inventori Gudang:** Melacak stok bahan baku (kapas, benang, pewarna) hingga barang jadi (kain).
- **⚙️ Monitoring Produksi:** Mencatat output produksi harian, *downtime*, dan jadwal *maintenance*.
- Monitoring Laporan Kebersihan untuk Umum
- Monitoring  Laporan Purchase Order
- Monitoring Komplainan ERP 
- dll
- **🔀 Integrasi Dual Database:**
  - `SQL Server`: Menyimpan master data, data HR, dan integrasi dengan sistem ERP pabrik.
  - `MySQL`: Menangani log operasional, sistem order (PO), dan *microservices* internal.
- **🔐 Autentikasi & Otorisasi:** Sistem role-based access control (RBAC) menggunakan JWT untuk Admin, Operator Mesin, dan Gudang.

---

## 🛠️ Prasyarat

Sebelum memulai, pastikan kamu telah menginstal:
- [Node.js](https://nodejs.org/en/) (v16.x atau lebih baru)
- SQL Server (Lokal atau Cloud)
- MySQL Server (Lokal atau Cloud)