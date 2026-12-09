// NaraVisi · extension/pages/selamat-datang.js
// Fungsi   : Tab sambutan setelah dipasang: pemberitahuan & persetujuan data (wajib dipilih sebelum gambar dikirim),
//            lalu formulir Masuk/Daftar & atur pintasan. "Hanya fitur di perangkat" → tanpa akun, tidak ada yang dikirim.
// Kebutuhan: PF-01, RF-01, RF-05, RF-18, RNF-13
// Terkait  : selamat-datang.html, shared/persetujuan.js, shared/auth-forms.js, shared/guide.js, background.js
import { mountAuthForms } from '../shared/auth-forms.js';
import { getSession } from '../shared/config.js';
import { currentShortcut, lokalText, openShortcutsPage, setujuText, speakGuide, spokenShortcut } from '../shared/guide.js';
import { aktifkanPerintahSuara, getPerintahSuara, PERINTAH_SUARA_KEY, setPerintahSuara, TEKS_SUARA_MATI } from '../shared/perintah-suara.js';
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

// [PF-12] Kartu setup cepat perintah suara tepat setelah masuk
const suaraInput = $('perintah-suara');
const suaraStatus = $('status-perintah-suara');
function perbaruiSuara(aktif) {
  suaraInput.checked = aktif;
  suaraStatus.textContent = aktif
    ? 'Status: aktif — ucapkan "deteksi" di halaman mana pun untuk memindai gambar.'
    : 'Status: belum aktif.';
}
suaraInput.addEventListener('change', async () => {
  if (!suaraInput.checked) {
    await setPerintahSuara(false);
    perbaruiSuara(false);
    say(TEKS_SUARA_MATI, 'ok');
    speakGuide(TEKS_SUARA_MATI);
    return;
  }
  const res = await aktifkanPerintahSuara();
  if (!res.ok) {
    perbaruiSuara(false);
    say(res.pesan, 'error');
    speakGuide(res.pesan);
    return;
  }
  perbaruiSuara(true);
  say(res.pesan, 'ok');
  speakGuide(res.pesan);
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[PERINTAH_SUARA_KEY]) {
    perbaruiSuara(Boolean(changes[PERINTAH_SUARA_KEY].newValue));
  }
});

mountAuthForms($('auth'), { say, headingLevel: 3, onSuccess: (_user, greeting) => showMember(greeting) });

(async () => {
  const shortcut = await currentShortcut();
  $('shortcut').textContent = shortcut || 'pintasan NaraVisi (belum diatur)';
  $('shortcut-missing').hidden = Boolean(shortcut);
  for (const kbd of document.querySelectorAll('.shortcut-kbd')) kbd.textContent = shortcut || 'pintasan NaraVisi (belum diatur)';

  const [session, izin, suaraAktif] = await Promise.all([getSession(), bacaPersetujuan(), getPerintahSuara()]);
  perbaruiSuara(suaraAktif);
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
