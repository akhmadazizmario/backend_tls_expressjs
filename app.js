const express = require('express');
const cron = require('node-cron');
const http = require('http'); // Tambahan untuk socket.io
const cookieParser = require('cookie-parser');
const cors = require('cors');
const bodyParser = require('body-parser');
const { Server } = require('socket.io');
const firebaseAdmin = require('firebase-admin');
const serviceAccount = require('./tlsiapp-firebase-adminsdk-fbsvc-9a4baefb5b.json');
const app = express();
app.use(express.json({ limit: '50mb' })); 
app.use(express.urlencoded({ limit: '50mb', extended: true }));
const server = http.createServer(app); // Ubah app.listen jadi server.listen

// Make sure this is at the top of the file
firebaseAdmin.initializeApp({
  credential: firebaseAdmin.credential.cert(serviceAccount)
});

// TAMBAH LIMIT BODY UNTUK MENERIMA BASE64 TTD
app.use(express.json({ limit: '50mb' })); 
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use(bodyParser.json({ limit: '50mb' }));

app.use(cors({
  // origin: 'http://localhost:5173',
   origin: ['http://localhost:5173', 'http://192.168.7.16', 'http://localhost:3001', 'http://192.168.7.16:8090', 'https://rekrutmen-pttlsi.my.id', 'http://192.168.8.88:8090', 'http://localhost:9001', 'http://192.168.8.88:5173'],
  credentials: true
}));

// Pasang body parser global (supaya POST/PUT/PATCH tidak kosong)
app.use(bodyParser.json());
app.use(cookieParser());

// Routes tetap seperti biasa
const authRoutes = require('./routes/auth');
const protectedRoutes = require('./routes/protected');
const suratjalanRoutes = require('./routes/suratjalan');
const complainRoutes = require('./routes/complainRoutes');
const userRoutes = require('./routes/userRoutes');
const profileRoutes = require("./routes/profile");
const ekspedisiRoutes = require('./routes/ekspedisiRoutes');
const suratRoutes = require('./routes/suratmaker');
const chatRoutes = require('./routes/chatRoutes');
const complainBuilding = require('./routes/complainBuilding');

//test Email
const emailRoutes777 = require("./routes/testEmailRoutes");
const emailFinishing01 = require("./routes/test_email/testEmailfinishing01Routes");
const emailFinishing02 = require("./routes/test_email/testEmailfinishing02Routes"); 
const emailLinking01 = require("./routes/test_email/testEmaillinking01Routes");

//barcode
const barcodeRequestRoutes = require('./routes/barcodeRequest');
const BarangItRoutes = require('./routes/barangItroutes');
const PesananItRoutes = require('./routes/pesananBarangItroutes');
// komplain it 
const KomplainItRoutes = require('./routes/komplainitRoutes');
// idp pi
const idpPoRoutes = require('./routes/idpPoRoutes');
// daftar komputer
const komputerRoutes = require('./routes/komputerRoutes');
//Gudang
const gudangRoutes = require('./routes/gudang/gudang');
const pesanangudangRoutes = require('./routes/gudang/pesananGudang');
//loker
const lokerRoutes = require('./routes/loker/loker');
const pelamarRoutes = require('./routes/loker/pelamar');
const contactRoutes = require("./routes/contact");
// planning erp
const planningOfficeRoutes = require("./routes/planningerp/planningOffice");
// komentar komplain it
const komentarRoutes = require('./routes/komentarkomplainit/komentarKomplainIt');
// Target
const targetRoutes = require('./routes/target/target');
// pkb file
const filepkbRoutes = require('./routes/filepkb/filepkbRoutes');
const pkbDownloadRoutes = require("./routes/filepkb/pkbDownloadRoutes");
// buku-tamu
const bukuTamuRoutes = require("./routes/buku_tamu/guestRoutes");
//tv
const sontextvRoutes = require("./routes/tv/sontexRoutes");
const sulamtvRoutes = require("./routes/tv/sulamRoutes");
const linkingatvRoutes = require("./routes/tv/linkingaRoutes");
const linkingbtvRoutes = require("./routes/tv/linkingbRoutes");
const linkingctvRoutes = require("./routes/tv/linkingcRoutes");
const officetvRoutes = require("./routes/tv/officeRoutes");
const sewingtvRoutes = require("./routes/tv/sewingRoutes");
const lotvRoutes = require("./routes/tv/loRoutes");
//tvbaru
const tvBaruRts = require("./routes/tv/tv-baru/indeextvbaruRoutes");

const blogRekrutmenRoutes = require("./routes/loker/blog/blogRecruitment.routes");
const galeryRekrutmenRoutes = require("./routes/loker/galeri/gallery.routes");
const FormFcoRoutes = require("./routes/fco/form.routes");
//tv-new
const LinkingAtargetRoutes = require('./routes/tv/tv-new/linkingaRoutesnew');

// cek apar
const checkaparRoutes = require("./routes/fco/aparRoutes");
const checkaparQuestion = require("./routes/fco/aparQuestion");
const ApartlsQuestRoutes = require("./routes/fco/apar_tls/aparQuestionsRoutes");
const ApartlsRoutes = require("./routes/fco/apar_tls/aparTlsRoutes");
const AparCheckRoutes = require("./routes/fco/apar_tls/aparCheckRoutes");
//Lining 
const TestLiningRoutes = require("./routes/target/testLiningRoutes");
const knittingMatchRoutes = require("./routes/target/knittingMatchRoutes");
// penerimaan barang
const lapTerimaBarangA1toA2Routes = require("./routes/target/lapTerimaBarangA1toA2Routes")
//
const inputanAccRoutes = require('./routes/target/inputanAccRoutes');
// kebersaihan GA
const categoriescleaningRoutes = require('./routes/lap_kebersihan/categoriescleaning.routes');
const questionscleaningRoutes = require('./routes/lap_kebersihan/questionscleaning.routes');
const inspectioncleaningRoutes = require('./routes/lap_kebersihan/inspectioncleaning.routes');

const itemRoutes = require('./routes/gudang/itemRoutes');
const requestRoutes = require('./routes/gudang/requestRoutes');
const itemnostockRoutes = require('./routes/gudang/itemnostockRoutes');
//
const indexPersenTarget = require('./routes/target/target_persen/indexPersenRoutes');
const linkingpergedungController = require('./routes/target/linking_pergedung/linkingpergedungRoutes');
const finishingpergedungController = require('./routes/target/finishing_pergedung/finishingpergedungRoutes');
const testGedungfinishing =  require('./routes/target/finishing_pergedung/testgedungRoutes');
// plan ppc
const testPPCPlan =  require('./routes/target/plan_ppc/planppcRoutes');
//poeks
const poeks = require('./routes/target/poeks/poeks');
//poeks linking
const poekslinking = require('./routes/target/poeks/poekslinking');

// car booking
const carBooking = require('./routes/car_booking/CarbookRoutes');

//sinkronisasi
const synkronisasiRoutes = require('./routes/synkronisasiRoutes');
const { syncDataKemarin } = require('./controllers/sinkronisasi/indexController');

// retur panel
const returPanel = require('./routes/target/retur_panel/returPanelRoutes');

// pkwtHRD
const pkwtHRD = require('./routes/pkwthrd/employeeRoutes');

const {
  startAutoSync
} = require("./controllers/tv/summaryReceive.controller");
const {
  startAutoSyncSontex
} = require("./controllers/tv/jmlKaryawanSontexController");
const {
  startAutoSyncLinking
} = require("./controllers/tv/jmlKaryawanLinkingController");
const {
  startAutoSyncLo
} = require("./controllers/tv/jmlKaryawanLoController");
const { startCronPelengkap } = require("./controllers/target/linking_pergedung/linkingpergedungController");
// const { startCronSyncPPC } = require("./controllers/target/planningppc/planningController");

// const strtAutomateSendEmailFinishing = require("./automate_email/autoSendSummaryfinishing");
//uac
const isAdmin = require('./middleware/isAdmin');
const uacPages = require('./routes/uac/pages');
const uacUserPageAccess = require('./routes/uac/userPageAccess');

/////////////////////////// RULES API //////////////////////////////////////////////////

app.use('/api/auth', authRoutes);
app.use('/api', protectedRoutes);
app.use('/api/suratjalan', suratjalanRoutes);
// Static folder untuk akses file barcode
app.use('/api/uploads', express.static('uploads'));
// Routes complain
app.use('/api/complains', complainRoutes);
// user
app.use('/api/users', userRoutes);
app.use("/api/profile", profileRoutes);

// test email
app.use("/api/email", emailRoutes777);
app.use("/api/emailfinishing01", emailFinishing01);
app.use("/api/emailfinishing02", emailFinishing02);
app.use("/api/emaillinking01", emailLinking01);

// biar file profil bisa diakses via URL
app.use("/uploads", express.static("uploads"));
// Routes department
const departmentRoutes = require("./routes/departmentRoutes");
app.use("/api/departments", departmentRoutes);
//ekspedisi scan
app.use("/api/ekspedisi", ekspedisiRoutes);
//suratmaker
app.use('/api/suratmaker', suratRoutes);
//chat
app.use('/api/chats', chatRoutes);
// Routes
app.use('/api/buildingcomplain', complainBuilding);
//barcode
app.use('/api/barcode-requests', barcodeRequestRoutes);
// inventory IT
app.use("/api/barangit", BarangItRoutes);
app.use("/api/pesanan-barang-it", PesananItRoutes);
//komplain IT
app.use("/api/komplainit", KomplainItRoutes);
// Import routes idp po
app.use('/api/idp-po', idpPoRoutes);
//daftar komputer
app.use('/api/komputer', komputerRoutes);
// gudang
app.use('/api/gudang', gudangRoutes);
app.use('/api/pesanan-gudang', pesanangudangRoutes);
//loker
app.use('/api/loker', lokerRoutes);
app.use('/api/rekruitment-tlsi', pelamarRoutes);
// const path = require("path");
// app.use("/exports", express.static(path.join(__dirname, "exports")));
app.use("/api/contact", contactRoutes);
// planning erp
app.use("/api/planningoffice", planningOfficeRoutes);
// komentar komplain  it
app.use('/api/komentar-komplainit', komentarRoutes);
// target
app.use('/api/target', targetRoutes);
// pkb file
app.use('/api/filepkb', filepkbRoutes);
app.use("/api/pkb-downloads", pkbDownloadRoutes);
// buku-tamu
app.use(`/api/buku-tamu`, bukuTamuRoutes);
//tv
app.use(`/api/tv-sontex`, sontextvRoutes);
app.use(`/api/tv-sulam`, sulamtvRoutes);
app.use(`/api/tv-linkinga`, linkingatvRoutes);
app.use(`/api/tv-linkingb`, linkingbtvRoutes);
app.use(`/api/tv-linkingc`, linkingctvRoutes);
app.use(`/api/tv-office`, officetvRoutes);
app.use(`/api/tv-sewing`, sewingtvRoutes);
app.use(`/api/tv-lo`, lotvRoutes);
// tv- new
app.use('/api/tv-target-linkinga', LinkingAtargetRoutes);
app.use('/api/tv-baru', tvBaruRts);

// blog rekruitmen
app.use('/api/blog-recruitment', blogRekrutmenRoutes);
app.use('/api/gallery-rekrutmen', galeryRekrutmenRoutes);
app.use('/api/form-fco', FormFcoRoutes);
//cek apar
app.use('/api/apar', checkaparRoutes);
app.use('/api/apar-question', checkaparQuestion);
app.use('/api/apartlsquestion', ApartlsQuestRoutes);
app.use('/api/apartls', ApartlsRoutes);
app.use('/api/apartlscheck', AparCheckRoutes);
// lining
app.use('/api/test-lining', TestLiningRoutes);
app.use('/api/knitting-match', knittingMatchRoutes);
//uac
app.use('/api/uac/pages', uacPages);
app.use('/api/uac/user-page-access', uacUserPageAccess);
//lapterima barang a1 to a2
app.use("/api/terima-warehouse", lapTerimaBarangA1toA2Routes);
//
app.use('/api/inputan-acc', inputanAccRoutes);
// kebersihan GA
app.use('/api/categoriescleaning', categoriescleaningRoutes);
app.use('/api/questionscleaning', questionscleaningRoutes);
app.use('/api/inspectioncleaning', inspectioncleaningRoutes);
//
app.use('/api/item', itemRoutes);
app.use('/api/request', requestRoutes);
app.use('/api/itemnostock', itemnostockRoutes);
// 
app.use('/api/report-operator', indexPersenTarget);
app.use('/api/receive', linkingpergedungController);
app.use('/api/receivefinishing',finishingpergedungController);
app.use('/api/test-gedung', testGedungfinishing);
// plan ppc
app.use('/api/planppc', testPPCPlan);
// poeks
app.use('/api/poeks', poeks);
app.use('/api/poekslinking', poekslinking);
//car booking
app.use('/api/carbook', carBooking);
// retur panel
app.use('/api/returhasilperbaikandantolakan', returPanel);
// pkwt hrd
app.use('/api/pkwthrd', pkwtHRD);

//synkronisasi
// Routes HTTP
app.use('/api', synkronisasiRoutes);

// strtAutomateSendEmailFinishing();

// aktifkan auto sync 2 jam
startAutoSync();
//sontex
startAutoSyncSontex();
startAutoSyncLinking();
startAutoSyncLo();
// AKTIFKAN SINKRONISASI CRON JAM 6 PAGI
startCronPelengkap();
//startCronSyncPPC();

cron.schedule('0 3 * * *', async () => {
  console.log(`[${new Date().toISOString()}] Menjalankan CRON Upsert Jam 03:00 Subuh...`);
  await syncDataKemarin();
}, {
  timezone: "Asia/Jakarta" // Memastikan patokan jam 3 sesuai WIB
});

// Setup Socket.io
const io = new Server(server, {
  cors: {
    // origin: 'http://localhost:5173',
     origin: ['http://localhost:5173', 'http://192.168.7.16', 'http://localhost:3001', 'http://192.168.7.16:8090', 'https://rekrutmen-pttlsi.my.id', 'http://192.168.8.88:8090', 'http://localhost:9001', 'http://192.168.8.88:5173'],
    methods: ['GET', 'POST', 'PUT', 'DELETE']
  }
});

// simpan io ke app supaya bisa dipakai di controller
app.set('io', io);

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // join ke room berdasarkan userId
  socket.on('register', (userId) => {
    console.log(`User ${userId} joined room`);
    socket.join(`user_${userId}`);
  });

  socket.on('send_message', (data) => {
    console.log('Message received:', data);
    io.emit('receive_message', data);
  });

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));
