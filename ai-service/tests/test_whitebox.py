# NaraVisi · ai-service/tests/test_whitebox.py
# Fungsi   : Tes jalur dasar (basis path) White Box untuk CaptionRouter.describe (app/service.py).
#            Setiap tes = satu jalur di docs/testing/WHITEBOX_NaraVisi.md bagian F6. Tidak mengubah kode aplikasi.
# Kebutuhan: PF-04, PF-13
from __future__ import annotations

import unittest
from unittest import mock

from PIL import Image

from app.providers import ProviderError
from app.service import CaptionResult, CaptionRouter, FallbackSlot

IMG = Image.new("RGB", (4, 4), "white")


class FakeSvc:
    """Provider palsu: `hasil` berupa teks (berhasil) atau ProviderError (gagal)."""

    def __init__(self, provider: str, hasil):
        self.provider = provider
        self.model_name = provider
        self.hasil = hasil
        self.dipanggil = 0

    def describe(self, image, lang="id", context=None):
        self.dipanggil += 1
        if isinstance(self.hasil, Exception):
            raise self.hasil
        return CaptionResult(text=self.hasil, text_en="", lang=lang, model=self.provider, latency_ms=1, provider=self.provider)


def slot_belum_siap(name="blip") -> FallbackSlot:
    """FallbackSlot tanpa layanan (service None), seperti BLIP yang belum/gagal dimuat."""
    return FallbackSlot(name, None)


class TestCaptionRouterBasisPath(unittest.TestCase):
    def test_jalur_1_tanpa_provider_model_unavailable(self):
        with self.assertRaises(ProviderError) as ctx:
            CaptionRouter(links=[]).describe(IMG)
        self.assertEqual(ctx.exception.code, "MODEL_UNAVAILABLE")

    def test_jalur_2_provider_pertama_berhasil_tanpa_cadangan(self):
        a, b = FakeSvc("gemini", "Kucing."), FakeSvc("blip", "Cadangan.")
        r = CaptionRouter(links=[a, b]).describe(IMG)
        self.assertEqual((r.text, r.provider, r.fallback, r.fallback_reason), ("Kucing.", "gemini", False, None))
        self.assertEqual(b.dipanggil, 0)

    def test_jalur_3_pertama_gagal_kode_cadangan_kedua_berhasil(self):
        a = FakeSvc("gemini", ProviderError("MODEL_BUSY", "kuota"))
        b = FakeSvc("blip", "Cadangan.")
        r = CaptionRouter(links=[a, b]).describe(IMG)
        self.assertEqual((r.provider, r.fallback, r.fallback_reason), ("blip", True, "MODEL_BUSY"))

    def test_jalur_4_galat_bukan_kode_cadangan_langsung_dilempar(self):
        a = FakeSvc("gemini", ProviderError("MODEL_SAFETY", "ditahan"))
        b = FakeSvc("blip", "Cadangan.")
        with self.assertRaises(ProviderError) as ctx:
            CaptionRouter(links=[a, b]).describe(IMG)
        self.assertEqual(ctx.exception.code, "MODEL_SAFETY")
        self.assertEqual(b.dipanggil, 0)

    def test_jalur_5_satu_provider_gagal_tanpa_sisa_galat_pertama_dilempar(self):
        a = FakeSvc("gemini", ProviderError("MODEL_TIMEOUT", "lama"))
        with self.assertRaises(ProviderError) as ctx:
            CaptionRouter(links=[a]).describe(IMG)
        self.assertEqual(ctx.exception.code, "MODEL_TIMEOUT")

    def test_jalur_6_hanya_cadangan_belum_siap_tanpa_galat(self):
        slot = slot_belum_siap()
        with mock.patch.object(slot, "retry_if_failed", wraps=slot.retry_if_failed) as retry,                 mock.patch("app.service.log.warning") as warning:
            with self.assertRaises(ProviderError) as ctx:
                CaptionRouter(links=[slot]).describe(IMG)
        self.assertEqual(ctx.exception.code, "MODEL_UNAVAILABLE")
        retry.assert_called_once()
        warning.assert_not_called()  # tanpa galat sebelumnya → node 4 bernilai salah, tidak ada peringatan

    def test_jalur_7_utama_gagal_cadangan_belum_siap_dicatat_lalu_galat_utama(self):
        a = FakeSvc("gemini", ProviderError("MODEL_BUSY", "kuota"))
        slot = slot_belum_siap()
        with mock.patch.object(slot, "retry_if_failed", wraps=slot.retry_if_failed) as retry, \
                self.assertLogs("naravisi.ai", level="WARNING") as logs:
            with self.assertRaises(ProviderError) as ctx:
                CaptionRouter(links=[a, slot]).describe(IMG)
        self.assertEqual(ctx.exception.code, "MODEL_BUSY")
        retry.assert_called_once()
        self.assertTrue(any("belum siap" in m for m in logs.output))

    def test_jalur_8_cadangan_belum_siap_dilewati_lalu_provider_berikutnya_berhasil(self):
        slot = slot_belum_siap("lokal")
        b = FakeSvc("openrouter", "Dari cloud.")
        r = CaptionRouter(links=[slot, b]).describe(IMG)
        self.assertEqual((r.provider, r.fallback), ("openrouter", False))


class Jam:
    def __init__(self):
        self.t = 100.0

    def __call__(self):
        return self.t


def router(links, jam=None):
    return CaptionRouter(links=links, clock=jam or Jam())


class TestCaptionRouterBasisPathRevisi(unittest.TestCase):
    """F6 revisi 1 Desember 2026 (429 → istirahat): V(G) = 12, jalur J1..J10 layak, J11 & J12 tidak layak.
    Nomor jalur = WHITEBOX_NaraVisi.md bagian F6 (revisi). Kelas di atas = analisis 29 November (regresi)."""

    def test_r_jalur_1_rantai_kosong(self):
        with self.assertRaises(ProviderError) as ctx:
            router([]).describe(IMG)
        self.assertEqual(ctx.exception.code, "MODEL_UNAVAILABLE")

    def test_r_jalur_2_pertama_berhasil(self):
        a, b = FakeSvc("gemini", "Kucing."), FakeSvc("openrouter", "Cadangan.")
        r = router([a, b]).describe(IMG)
        self.assertEqual((r.provider, r.fallback), ("gemini", False))
        self.assertEqual(b.dipanggil, 0)

    def test_r_jalur_3_timeout_tanpa_istirahat_lalu_berikutnya(self):
        a = FakeSvc("gemini", ProviderError("MODEL_TIMEOUT", "lama"))
        b = FakeSvc("openrouter", "Cloud.")
        rt = router([a, b])
        r = rt.describe(IMG)
        self.assertEqual((r.provider, r.fallback, r.fallback_reason), ("openrouter", True, "MODEL_TIMEOUT"))
        self.assertEqual(rt.resting_seconds("gemini"), 0)  # node 13 salah: tidak diistirahatkan

    def test_r_jalur_4_safety_langsung_dilempar(self):
        a = FakeSvc("gemini", ProviderError("MODEL_SAFETY", "ditahan"))
        b = FakeSvc("openrouter", "Cloud.")
        with self.assertRaises(ProviderError) as ctx:
            router([a, b]).describe(IMG)
        self.assertEqual(ctx.exception.code, "MODEL_SAFETY")
        self.assertEqual(b.dipanggil, 0)

    def test_r_jalur_5_satu_provider_timeout_galat_pertama(self):
        with self.assertRaises(ProviderError) as ctx:
            router([FakeSvc("gemini", ProviderError("MODEL_TIMEOUT", "lama"))]).describe(IMG)
        self.assertEqual(ctx.exception.code, "MODEL_TIMEOUT")

    def test_r_jalur_6_hanya_slot_belum_siap(self):
        slot = slot_belum_siap()
        with mock.patch.object(slot, "retry_if_failed", wraps=slot.retry_if_failed) as retry:
            with self.assertRaises(ProviderError) as ctx:
                router([slot]).describe(IMG)
        self.assertEqual(ctx.exception.code, "MODEL_UNAVAILABLE")
        retry.assert_called_once()

    def test_r_jalur_7_timeout_lalu_slot_belum_siap(self):
        a = FakeSvc("gemini", ProviderError("MODEL_TIMEOUT", "lama"))
        slot = slot_belum_siap()
        with self.assertLogs("naravisi.ai", level="WARNING") as logs:
            with self.assertRaises(ProviderError) as ctx:
                router([a, slot]).describe(IMG)
        self.assertEqual(ctx.exception.code, "MODEL_TIMEOUT")  # node 18 salah: tidak ada MODEL_BUSY
        self.assertTrue(any("belum siap" in m for m in logs.output))

    def test_r_jalur_8_429_diistirahatkan_lalu_berikutnya(self):
        a = FakeSvc("gemini", ProviderError("MODEL_BUSY", "kuota", retry_after=30))
        b = FakeSvc("openrouter", "Cloud.")
        rt = router([a, b])
        r = rt.describe(IMG)
        self.assertEqual((r.provider, r.fallback_reason), ("openrouter", "MODEL_BUSY"))
        self.assertEqual(rt.resting_seconds("gemini"), 30)

    def test_r_jalur_9_sedang_istirahat_dilewati_tanpa_dipanggil(self):
        a, b = FakeSvc("gemini", "Kucing."), FakeSvc("openrouter", "Cloud.")
        rt = router([a, b])
        rt.rest("gemini", 20)
        r = rt.describe(IMG)
        self.assertEqual((r.provider, r.fallback, r.fallback_reason), ("openrouter", True, "MODEL_BUSY"))
        self.assertEqual(a.dipanggil, 0)

    def test_r_jalur_10_satu_satunya_provider_istirahat_model_busy(self):
        a = FakeSvc("gemini", "Kucing.")
        jam = Jam()
        rt = router([a], jam)
        rt.rest("gemini", 20)
        with self.assertRaises(ProviderError) as ctx:
            rt.describe(IMG)
        self.assertEqual(ctx.exception.code, "MODEL_BUSY")
        self.assertEqual(a.dipanggil, 0)
        jam.t += 21  # istirahat selesai → dipanggil lagi
        self.assertEqual(rt.describe(IMG).provider, "gemini")


class TestGeminiDescribeBasisPath(unittest.TestCase):
    """F12 GeminiCaptioner.describe_structured (1 Desember 2026): V(G) = 7, jalur G1..G7 semuanya layak."""

    def cap(self, model, *script):
        from tests.test_model_gemini import FakePerModel

        client = FakePerModel()
        client.scripts = {model: list(script)}
        from app.gemini import GeminiCaptioner

        return GeminiCaptioner(api_key="kunci-uji", model_name=model, client=client), client

    def test_g1_json_mode_sukses(self):
        from tests.test_gemini import answer, response
        cap, client = self.cap("gemini-x", response(answer()))
        self.assertEqual(cap.describe_structured(IMG)["jenis"], "grafik")
        self.assertEqual(len(client.calls), 1)

    def test_g2_tolak_json_mode_lalu_mode_teks(self):
        from google.genai import errors
        from tests.test_gemini import answer, response
        tolak = errors.ClientError(400, {"error": {"code": 400, "message": "Developer instruction is not enabled", "status": "INVALID_ARGUMENT"}})
        cap, client = self.cap("gemini-x", tolak, response(answer(jenis="foto")))
        self.assertEqual(cap.describe_structured(IMG)["jenis"], "foto")
        self.assertFalse(cap.json_mode)
        self.assertEqual(len(client.calls), 2)

    def test_g3_filter_keamanan(self):
        from tests.test_gemini import response
        cap, _ = self.cap("gemini-x", response(None, finish_reason="SAFETY"))
        with self.assertRaises(ProviderError) as ctx:
            cap.describe_structured(IMG)
        self.assertEqual(ctx.exception.code, "MODEL_SAFETY")

    def test_g4_gemma_mode_teks_langsung(self):
        from tests.test_gemini import response
        cap, client = self.cap("gemma-4-31b-it", response("Kucing tidur di sofa."))
        out = cap.describe_structured(IMG)
        self.assertEqual((out["jenis"], out["keyakinan"]), ("lainnya", "rendah"))
        self.assertEqual(len(client.calls), 1)

    def test_g5_json_terpotong_max_tokens(self):
        from tests.test_gemini import response
        cap, _ = self.cap("gemini-x", response('{"jenis": "foto", "ringk', finish_reason="MAX_TOKENS"))
        with self.assertLogs("naravisi.ai", level="WARNING") as logs, self.assertRaises(ProviderError) as ctx:
            cap.describe_structured(IMG)
        self.assertEqual(ctx.exception.code, "MODEL_BAD_OUTPUT")
        self.assertTrue(any("terpotong" in m for m in logs.output))

    def test_g6_json_rusak(self):
        from tests.test_gemini import response
        cap, _ = self.cap("gemini-x", response("{rusak"))
        with self.assertLogs("naravisi.ai", level="WARNING") as logs, self.assertRaises(ProviderError) as ctx:
            cap.describe_structured(IMG)
        self.assertEqual(ctx.exception.code, "MODEL_BAD_OUTPUT")
        self.assertTrue(any("tidak valid" in m for m in logs.output))

    def test_g7_ringkasan_hanya_pembuka(self):
        from tests.test_gemini import answer, response
        cap, _ = self.cap("gemini-x", response(answer(ringkasan="Gambar ini menunjukkan")))
        with self.assertRaises(ProviderError) as ctx:
            cap.describe_structured(IMG)
        self.assertEqual(ctx.exception.code, "MODEL_BAD_OUTPUT")


if __name__ == "__main__":
    unittest.main()
