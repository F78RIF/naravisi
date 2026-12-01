# NaraVisi · ai-service/tests/test_kuota.py
# Fungsi   : Tes "tahan kuota habis": 429/RESOURCE_EXHAUSTED dibedakan dari 504/timeout; Gemini diistirahatkan sampai
#            kuotanya pulih (RetryInfo / kuota harian / 60 dtk) dan TIDAK dipanggil lagi selama istirahat; permintaan
#            langsung ke OpenRouter; tanpa OpenRouter → 429 MODEL_BUSY (backend mengembalikan kuota pengguna);
#            /health menampilkan status siap/istirahat tanpa rahasia. Semua memakai klien palsu (tanpa internet).
# Kebutuhan: PF-13, PF-04
from __future__ import annotations

import json
import unittest
from datetime import datetime, timezone

import httpx
from fastapi.testclient import TestClient
from google.genai import errors

from app.cloud import OpenAICompatCaptioner
from app.kuota import (DEFAULT_COOLDOWN, retry_after_from_gemini, retry_after_from_headers,
                       seconds_until_pacific_midnight)
from app.main import build_service, create_app
from app.providers import ProviderError
from tests.test_chain import OR_KEY, FakeHttp, chat, settings
from tests.test_gemini import KEY, FakeClient, answer, b64, image, response


def quota_error(retry="37s", quota_id="GenerateRequestsPerMinutePerProjectPerModel-FreeTier"):
    details = [
        {"@type": "type.googleapis.com/google.rpc.QuotaFailure", "violations": [{"quotaId": quota_id}]},
        {"@type": "type.googleapis.com/google.rpc.RetryInfo", "retryDelay": retry},
    ]
    return errors.ClientError(429, {"error": {"code": 429, "message": "You exceeded your current quota.",
                                              "status": "RESOURCE_EXHAUSTED", "details": details}})


class Jam:
    """Jam palsu (detik) untuk CaptionRouter."""

    def __init__(self):
        self.t = 1000.0

    def __call__(self):
        return self.t


def rantai(gemini_script, openrouter=None):
    s = settings(["gemini", "openrouter"], openrouter_api_key=OR_KEY if openrouter else "", openrouter_model="m/vision:free")
    clients = {"gemini": FakeClient(*gemini_script)}
    if openrouter:
        clients["openrouter"] = openrouter
    r = build_service(s, clients=clients)
    jam = Jam()
    r._clock = jam
    return s, r, clients["gemini"], jam


class TestLamaIstirahat(unittest.TestCase):
    def test_retry_info_dipakai(self):
        self.assertEqual(retry_after_from_gemini(quota_error("37s")), 37.0)
        self.assertEqual(retry_after_from_gemini(quota_error("2.5s")), 2.5)

    def test_tanpa_petunjuk_60_detik(self):
        err = errors.ClientError(429, {"error": {"code": 429, "message": "quota", "status": "RESOURCE_EXHAUSTED"}})
        self.assertEqual(retry_after_from_gemini(err), DEFAULT_COOLDOWN)

    def test_pesan_please_retry_in(self):
        err = errors.ClientError(429, {"error": {"code": 429, "message": "Please retry in 12.3s.", "status": "RESOURCE_EXHAUSTED"}})
        self.assertAlmostEqual(retry_after_from_gemini(err), 12.3)

    def test_kuota_harian_sampai_tengah_malam_pasifik(self):
        now = datetime(2026, 12, 1, 12, 0, tzinfo=timezone.utc)  # 04.00 PST → reset 20 jam lagi (+5 dtk)
        err = quota_error("20s", "GenerateRequestsPerDayPerProjectPerModel-FreeTier")
        self.assertAlmostEqual(retry_after_from_gemini(err, now), 20 * 3600 + 5, delta=1)
        self.assertAlmostEqual(seconds_until_pacific_midnight(now), 20 * 3600 + 5, delta=1)

    def test_header_openrouter(self):
        self.assertEqual(retry_after_from_headers({"Retry-After": "15"}), 15.0)
        now = datetime(2026, 12, 1, tzinfo=timezone.utc)
        reset_ms = str(int((now.timestamp() + 42) * 1000))
        self.assertAlmostEqual(retry_after_from_headers({"X-RateLimit-Reset": reset_ms}, now), 42.0, delta=0.01)
        self.assertEqual(retry_after_from_headers({}), DEFAULT_COOLDOWN)

    def test_header_tidak_lazim(self):
        # Retry-After berupa tanggal HTTP (bukan detik) → coba X-RateLimit-Reset; nilai bukan angka → 60 dtk.
        self.assertEqual(retry_after_from_headers({"Retry-After": "Wed, 21 Oct 2026 07:28:00 GMT"}), DEFAULT_COOLDOWN)
        self.assertEqual(retry_after_from_headers({"X-RateLimit-Reset": "besok"}), DEFAULT_COOLDOWN)
        self.assertEqual(retry_after_from_headers({"X-RateLimit-Reset": "30"}), 30.0)  # detik relatif
        self.assertEqual(retry_after_from_headers({"Retry-After": "0"}), 1.0)  # batas bawah 1 dtk

    def test_openrouter_429_membawa_retry_after(self):
        def handler(_req):
            return httpx.Response(429, headers={"Retry-After": "9"}, json={"error": "rate limit"})

        cap = OpenAICompatCaptioner("openrouter", OR_KEY, "m", client=httpx.Client(transport=httpx.MockTransport(handler)))
        with self.assertRaises(ProviderError) as ctx:
            cap.describe_structured(image())
        self.assertEqual(ctx.exception.code, "MODEL_BUSY")
        self.assertEqual(ctx.exception.retry_after, 9.0)


class TestIstirahat(unittest.TestCase):
    # [PF-13] Cadangan AI cloud gratis — diuji: 429 → langsung OpenRouter; permintaan berikutnya Gemini TIDAK dipanggil sampai kuotanya pulih
    def test_429_lompat_ke_openrouter_lalu_gemini_istirahat(self):
        orr = FakeHttp(chat(answer(ringkasan="Kucing tidur di sofa")))
        _, r, gem, jam = rantai([quota_error("37s"), response(answer())], orr)
        first = r.describe(image(), "id")
        self.assertEqual(first.provider, "openrouter")
        self.assertTrue(first.fallback)
        self.assertEqual(first.fallback_reason, "MODEL_BUSY")
        self.assertEqual(len(gem.calls), 1)

        second = r.describe(image(), "id")
        self.assertEqual(second.provider, "openrouter")
        self.assertEqual(len(gem.calls), 1)  # tidak dipanggil selama istirahat
        self.assertEqual(len(orr.requests), 2)
        gstat = next(p for p in r.status() if p["name"] == "gemini")
        self.assertEqual(gstat["state"], "istirahat")
        self.assertEqual(gstat["istirahat_detik"], 37)

        jam.t += 38  # kuota per menit pulih
        third = r.describe(image(), "id")
        self.assertEqual(third.provider, "gemini")
        self.assertEqual(len(gem.calls), 2)
        self.assertEqual(next(p for p in r.status() if p["name"] == "gemini")["state"], "ready")

    # [PF-13] Cadangan AI cloud gratis — diuji: 504/timeout = Google lambat → MODEL_TIMEOUT, tidak diulang, Gemini TIDAK diistirahatkan
    def test_504_bukan_kuota(self):
        err = errors.ServerError(504, {"error": {"code": 504, "message": "Deadline exceeded", "status": "DEADLINE_EXCEEDED"}})
        orr = FakeHttp(chat(answer()))
        _, r, gem, _ = rantai([err, response(answer())], orr)
        res = r.describe(image(), "id")
        self.assertEqual(res.provider, "openrouter")
        self.assertEqual(res.fallback_reason, "MODEL_TIMEOUT")
        self.assertEqual(len(gem.calls), 1)  # 504 tidak diulang
        self.assertEqual(r.resting_seconds("gemini"), 0)
        self.assertEqual(r.describe(image(), "id").provider, "gemini")  # langsung dicoba lagi

    def test_504_tanpa_cadangan_http_504(self):
        err = errors.ServerError(504, {"error": {"code": 504, "message": "Deadline exceeded", "status": "DEADLINE_EXCEEDED"}})
        s, r, _, _ = rantai([err])
        res = TestClient(create_app(s, r)).post("/caption", json={"image_base64": b64()})
        self.assertEqual(res.status_code, 504)
        self.assertEqual(res.json()["detail"]["code"], "MODEL_TIMEOUT")

    # [PF-13] Cadangan AI cloud gratis — diuji: 429 tanpa OpenRouter → 429 MODEL_BUSY (backend: kuota kembali + extension: hasil lokal)
    def test_429_tanpa_openrouter_model_busy_dan_tanpa_panggilan_ulang(self):
        s, r, gem, _ = rantai([quota_error("30s")])
        self.assertEqual(r.skipped, ["openrouter"])
        client = TestClient(create_app(s, r))
        for _ in range(2):
            res = client.post("/caption", json={"image_base64": b64()})
            self.assertEqual(res.status_code, 429)
            self.assertEqual(res.json()["detail"]["code"], "MODEL_BUSY")
        self.assertEqual(len(gem.calls), 1)

    def test_429_lalu_openrouter_500_tetap_model_busy(self):
        s, r, _, _ = rantai([quota_error("30s")], FakeHttp((500, {"error": "x"})))
        res = TestClient(create_app(s, r)).post("/caption", json={"image_base64": b64()})
        self.assertEqual(res.status_code, 429)
        self.assertEqual(res.json()["detail"]["code"], "MODEL_BUSY")

    def test_keduanya_429_keduanya_istirahat(self):
        orr = FakeHttp((429, {"error": "rate limit"}))
        _, r, gem, _ = rantai([quota_error("30s")], orr)
        for _ in range(3):
            with self.assertRaises(ProviderError) as ctx:
                r.describe(image(), "id")
            self.assertEqual(ctx.exception.code, "MODEL_BUSY")
        self.assertEqual(len(gem.calls), 1)
        self.assertEqual(len(orr.requests), 1)
        self.assertEqual({p["name"]: p["state"] for p in r.status()}, {"gemini": "istirahat", "openrouter": "istirahat"})

    # [PF-13] Cadangan AI cloud gratis — diuji: /health menampilkan siap/istirahat tanpa nilai kunci
    def test_health_status_istirahat_tanpa_rahasia(self):
        s, r, _, _ = rantai([quota_error("45s")], FakeHttp(chat(answer())))
        client = TestClient(create_app(s, r))
        self.assertEqual(client.post("/caption", json={"image_base64": b64()}).status_code, 200)
        body = client.get("/health").json()
        states = {p["name"]: p["state"] for p in body["providers"]}
        self.assertEqual(states, {"gemini": "istirahat", "openrouter": "ready"})
        text = json.dumps(body)
        for secret in (KEY, OR_KEY):
            self.assertNotIn(secret, text)


if __name__ == "__main__":
    unittest.main()
