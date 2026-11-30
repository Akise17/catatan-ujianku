const words = {
  en: {
    demo: 'Demo session · Sample identity · Actual extension UI',
    window: 'Chrome extension', label: 'Example session',
    promo: ['Your exam.\nClearly recorded.', 'Local logs, optional screen recording and Google Drive.', 'Chrome · Firefox · Open source'],
    setup: ['01 / Prepare', 'Your exam.\nYour choices.', 'Choose local logs, Google Drive, and screen recording from one popup.', ['Google Drive is optional', 'Screen permission is requested on Start', 'English and Indonesian']],
    identity: ['02 / Start', 'Your details.\nA fresh session.', 'Enter your name, ID and exam code, then review what will be recorded.', ['Clear notice before you start', 'A separate record for each session', 'No extension account required']],
    active: ['03 / Record', 'Keep track of\nyour session.', 'Follow browser activity while you work through your exam.', ['Active tabs and time away', 'AI request metadata, with context', 'Logging continues when the popup closes']],
    finished: ['04 / Save', 'Finish. Save.\nSubmit.', 'Keep a readable record to submit with your Colab notebook.', ['Download JSON and CSV', 'Optional Drive upload after the exam', 'Local records stay available']]
  },
  id: {
    demo: 'Sesi contoh · Identitas contoh · UI extension asli',
    window: 'Extension Chrome', label: 'Sesi contoh',
    promo: ['Ujianmu.\nTercatat jelas.', 'Log lokal, rekaman layar dan Google Drive opsional.', 'Chrome · Firefox · Open source'],
    setup: ['01 / Persiapan', 'Ujianmu.\nPilihanmu.', 'Atur log lokal, Google Drive, dan rekaman layar dari satu popup.', ['Google Drive bersifat opsional', 'Izin layar diminta saat Mulai ujian', 'Bahasa Indonesia dan English']],
    identity: ['02 / Mulai', 'Isi identitas.\nMulai ujian.', 'Masukkan nama, ID dan kode ujian, lalu baca pemberitahuan pencatatan.', ['Pemberitahuan sebelum mulai', 'Catatan terpisah untuk setiap sesi', 'Tanpa akun extension']],
    active: ['03 / Pencatatan', 'Ikuti aktivitas\nsesi ujianmu.', 'Lihat status pencatatan saat kamu mengerjakan ujian.', ['Tab aktif dan waktu keluar browser', 'Metadata request AI dengan konteks', 'Popup ditutup, log tetap berjalan']],
    finished: ['04 / Penyimpanan', 'Selesai. Simpan.\nKumpulkan.', 'Simpan catatan untuk dikumpulkan bersama notebook Colab.', ['Unduh JSON dan CSV', 'Kirim ke Drive jika diaktifkan', 'Catatan lokal tetap tersedia']]
  }
};
window.storePoster = (language, phase = 'setup', kind = 'screenshot') => {
  const copy = words[language];
  document.documentElement.lang = language;
  document.documentElement.className = kind === 'icon' ? 'icon' : '';
  document.body.className = kind === 'icon' ? 'icon' : kind === 'screenshot' ? '' : `promo ${kind === 'small' ? 'small' : ''}`;
  const [eyebrow, headline, description, features] = copy[phase];
  for (const [id, value] of Object.entries({eyebrow, headline, description, demo: copy.demo, 'window-title':copy.window, 'window-label':copy.label, 'promo-headline':copy.promo[0], 'promo-description':copy.promo[1], 'promo-badge':copy.promo[2]})) document.getElementById(id).textContent = value;
  document.getElementById('features').replaceChildren(...features.map(text => {const item = document.createElement('li');item.textContent=text;return item;}));
  document.querySelectorAll('.steps span').forEach((node,index) => node.classList.toggle('active', index === ['setup','identity','active','finished'].indexOf(phase)));
};
window.storePoster('en');
