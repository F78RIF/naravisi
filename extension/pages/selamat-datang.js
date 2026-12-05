// NaraVisi · extension/pages/selamat-datang.js
// Fungsi   : Tab sambutan setelah dipasang: pemberitahuan & persetujuan data (wajib dipilih sebelum gambar dikirim),
//            lalu formulir Masuk/Daftar & atur pintasan. "Hanya fitur di perangkat" → tanpa akun, tidak ada yang dikirim.
// Kebutuhan: PF-01, RF-01, RF-05, RF-18, RNF-13
// Terkait  : selamat-datang.html, shared/persetujuan.js, shared/auth-forms.js, shared/guide.js, background.js
import { mountAuthForms } from '../shared/auth-forms.js';
import { getSession } from '../shared/config.js';
import { currentShortcut, lokalText, openShortcutsPage, setujuText, speakGuide, spokenShortcut } from '../shared/guide.js';
import { bacaPersetujuan, simpanPersetujuan, TEKS_PERSETUJUAN } from '../shared/persetujuan.js';
import { mintaIzinSitus, TEKS_IZIN_DITOLAK } from '../shared/izin-situs.js';
import { $, say } from './common.js';

const BAGIAN = ['persetujuan', 'lokal', 'guest', 'member'];
function tampilkan(id) {
  for (const b of BAGIAN) $(b).hidden = b !== id;
}

// [PF-01] Pemandu suara — tab sambutan: tampilan setelah masuk
function showMember(text) {
  tampilkan('member');
  $('member-text').textContent = text;
  $('member-title').focus();
}

// Isi pemberitahuan dari satu sumber (sama dengan yang dibacakan service worker).
$('persetujuan-title').textContent = TEKS_PERSETUJUAN.judul;
$('persetujuan-poin').replaceChildren(...TEKS_PERSETUJUAN.poin.map((p) => Object.assign(document.createElement('li'), { textContent: p })));

async function setuju() {
  // Paket toko: dialog izin Chrome (akses gambar di semua situs) — dipanggil pertama, selagi klik masih berlaku.
  const izinSitus = await mintaIzinSitus();
  await simpanPersetujuan(true);
  // Izin ditolak: peringatan digabung ke pesan berikutnya (pesan/suara baru menimpa yang lama, jadi jangan dipisah).
  const catatan = izinSitus ? '' : ` ${TEKS_IZIN_DITOLAK}`;
  const session = await getSession();
  if (session?.token && session.user) {
    showMember(`Persetujuan disimpan. Anda sudah masuk sebagai ${session.user.nama}.${catatan}`);
    speakGuide(`Persetujuan disimpan. Anda sudah masuk sebagai ${session.user.nama}.${catatan}`);
    return;
  }
  tampilkan('guest');
  say(`Persetujuan disimpan. Silakan masuk atau daftar.${catatan}`, izinSitus ? 'ok' : 'info');
  $('guest-title').setAttribute('tabindex', '-1');
  $('guest-title').focus();
  speakGuide(`${setujuText(await spokenShortcut())}${catatan}`);
}

async function tolak() {
  await simpanPersetujuan(false);
  tampilkan('lokal');
  $('lokal-title').focus();
  speakGuide(lokalText(await spokenShortcut()));
}

$('setuju').addEventListener('click', setuju);
$('ubah-setuju').addEventListener('click', setuju);
$('tolak').addEventListener('click', tolak);
$('set-shortcut').addEventListener('click', () => openShortcutsPage());

mountAuthForms($('auth'), { say, headingLevel: 3, onSuccess: (_user, greeting) => showMember(greeting) });

(async () => {
  const shortcut = await currentShortcut();
  $('shortcut').textContent = shortcut || 'pintasan NaraVisi (belum diatur)';
  $('shortcut-missing').hidden = Boolean(shortcut);
  for (const kbd of document.querySelectorAll('.shortcut-kbd')) kbd.textContent = shortcut || 'pintasan NaraVisi (belum diatur)';

  const [session, izin] = await Promise.all([getSession(), bacaPersetujuan()]);
  if (!izin || location.hash === '#persetujuan') {
    // Belum memilih (baru dipasang / diperbarui dari versi lama): pemberitahuan lebih dulu. Teksnya sudah dibacakan
    // service worker; Tab berikutnya langsung ke tombol Setuju.
    tampilkan('persetujuan');
    $(location.hash === '#persetujuan' ? 'persetujuan-title' : 'title').focus();
  } else if (session?.token && session.user) {
    showMember(`Anda sudah masuk sebagai ${session.user.nama}.`);
  } else if (izin.status === 'tolak') {
    tampilkan('lokal');
    $('lokal-title').focus();
  } else {
    tampilkan('guest');
    if (location.hash === '#masuk') $('login-email').focus(); // dibuka karena belum/tidak lagi masuk
    else $('title').focus();
  }
})();
