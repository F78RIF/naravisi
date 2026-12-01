# NaraVisi · ai-service/tests/test_model_gemini.py
# Fungsi   : Tes beberapa model Gemini berurutan (GEMINI_MODELS, kuota gratis dihitung per model): model 1 429 →
#            model 2; model yang 429 diistirahatkan sendiri-sendiri (per menit / sampai reset harian); semua Gemini 429
#            → OpenRouter; semua gagal → 429 MODEL_BUSY (backend mengembalikan kuota, extension memakai hasil lokal);
#            /health per model; Gemma = mode teks (tanpa JSON mode/system instruction) dengan validasi.
#            Semua memakai klien palsu (tanpa internet).
# Kebutuhan: PF-13, PF-04
from __future__ import annotations

import json
import os
import unittest
from unittest import mock

from fastapi.testclient import TestClient
from google.genai import errors

from app.config import load_settings, parse_models, production_problems
from app.gemini import GeminiCaptioner, json_mode_default
from app.main import build_service, create_app
from app.providers import ProviderError
from tests.test_chain import OR_KEY, FakeHttp, chat, settings
from tests.test_gemini import KEY, answer, b64, image, response
from tests.test_kuota import Jam, quota_error

M1, M2, GEMMA = "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemma-4-31b-it"


class FakePerModel:
    """Klien google-genai palsu: jawaban/galat berbeda per model; mencatat model yang dipanggil."""

    def __init__(self, **scripts):
        self.scripts = {k.replace("_", "-").replace("--", "."): list(v) for k, v in scripts.items()}
        self.calls: list[str] = []
        self.kwargs: list[dict] = []
        self.models = self

    def generate_content(self, **kw):
        model = kw["model"]
        self.calls.append(model)
        self.kwargs.append(kw)
        script = self.scripts[model]
        item = script.pop(0) if len(script) > 1 else script[0]
        if isinstance(item, Exception):
            raise item
        return item


def fake(m1=None, m2=None, gemma=None):
    f = FakePerModel()
    f.scripts = {M1: list(m1 or [response(answer())]), M2: list(m2 or [response(answer())]),
                 GEMMA: list(gemma or [response(answer())])}
    return f


def rantai(client, models=(M1, M2), openrouter=None):
    s = settings(["gemini", "openrouter"], gemini_models=tuple(models), gemini_model=models[0],
                 openrouter_api_key=OR_KEY if openrouter else "", openrouter_model="m/vision:free")
    clients = {"gemini": client}
    if openrouter:
        clients["openrouter"] = openrouter
    r = build_service(s, clients=clients)
    jam = Jam()
    r._clock = jam
    return s, r, jam


class TestKonfigurasiModel(unittest.TestCase):
    def test_parse_models_urut_unik_tanpa_awalan(self):
        self.assertEqual(parse_models(f" {M1}, models/{M2} ,{M1},, "), (M1, M2))
        self.assertEqual(parse_models(""), ())

    def test_gemini_models_menang_atas_gemini_model(self):
        env = {"CAPTION_CHAIN": "gemini,openrouter", "GEMINI_API_KEY": KEY, "GEMINI_MODEL": "lama",
               "GEMINI_MODELS": f"{M1},{M2}"}
        with mock.patch.dict(os.environ, env, clear=True):
            s = load_settings()
        self.assertEqual(s.gemini_model_list, (M1, M2))
        self.assertEqual(s.gemini_model, M1)

    def test_gemini_model_lama_tetap_didukung(self):
        env = {"CAPTION_PROVIDER": "gemini", "GEMINI_API_KEY": KEY, "GEMINI_MODEL": M1, "FALLBACK_PROVIDER": "none"}
        with mock.patch.dict(os.environ, env, clear=True):
            s = load_settings()
        self.assertEqual(s.gemini_model_list, (M1,))

    def test_production_cukup_gemini_models(self):
        env = {"APP_ENV": "production", "CAPTION_PROVIDER": "gemini", "GEMINI_API_KEY": KEY, "GEMINI_MODELS": M1,
               "CAPTION_CHAIN": "gemini,openrouter", "ENABLE_BLIP_FALLBACK": "false"}
        with mock.patch.dict(os.environ, env, clear=True):
            self.assertEqual(production_problems(), [])
        env.pop("GEMINI_MODELS")
        with mock.patch.dict(os.environ, env, clear=True):
            self.assertTrue(any("GEMINI_MODELS" in p for p in production_problems()))

    def test_satu_mata_rantai_per_model(self):
        _, r, _ = rantai(fake(), models=(M1, M2, GEMMA))
        self.assertEqual([link.model_name for link in r.links], [M1, M2, GEMMA])


class TestModelBerurutan(unittest.TestCase):
    # [PF-13] Cadangan AI cloud gratis — diuji: model 1 429 → model 2 sukses; model 1 istirahat sendiri
    def test_model1_429_model2_sukses_lalu_model1_istirahat(self):
        client = fake(m1=[quota_error("37s"), response(answer())])
        _, r, jam = rantai(client)
        res = r.describe(image(), "id")
        self.assertEqual((res.provider, res.model, res.fallback, res.fallback_reason), ("gemini", M2, True, "MODEL_BUSY"))
        self.assertEqual(client.calls, [M1, M2])
        r.describe(image(), "id")
        self.assertEqual(client.calls, [M1, M2, M2])  # model 1 tidak dipanggil selama istirahat
        states = [(p["model"], p["state"]) for p in r.status() if p["name"] == "gemini"]
        self.assertEqual(states, [(M1, "istirahat"), (M2, "ready")])
        jam.t += 38
        self.assertEqual(r.describe(image(), "id").model, M1)

    def test_kuota_harian_model1_model2_tetap_dipakai(self):
        client = fake(m1=[quota_error("10s", "GenerateRequestsPerDayPerProjectPerModel-FreeTier")])
        _, r, _ = rantai(client)
        self.assertEqual(r.describe(image(), "id").model, M2)
        rest = next(p for p in r.status() if p["model"] == M1)["istirahat_detik"]
        self.assertGreater(rest, 60)  # sampai tengah malam Pasifik, bukan 60 dtk
        self.assertLessEqual(rest, 24 * 3600 + 5)

    # [PF-13] Cadangan AI cloud gratis — diuji: semua model Gemini 429 → OpenRouter
    def test_semua_gemini_429_lalu_openrouter(self):
        client = fake(m1=[quota_error("30s")], m2=[quota_error("30s")])
        orr = FakeHttp(chat(answer(ringkasan="Kucing tidur")))
        _, r, _ = rantai(client, openrouter=orr)
        res = r.describe(image(), "id")
        self.assertEqual((res.provider, res.fallback_reason), ("openrouter", "MODEL_BUSY"))
        r.describe(image(), "id")
        self.assertEqual(client.calls, [M1, M2])  # kedua model istirahat
        self.assertEqual(len(orr.requests), 2)

    # [PF-13] Cadangan AI cloud gratis — diuji: semua gagal → 429 MODEL_BUSY (backend: kuota kembali, extension: lokal)
    def test_semua_gagal_model_busy(self):
        client = fake(m1=[quota_error("30s")], m2=[quota_error("30s")])
        s, r, _ = rantai(client, openrouter=FakeHttp((429, {"error": "rate"})))
        res = TestClient(create_app(s, r)).post("/caption", json={"image_base64": b64()})
        self.assertEqual(res.status_code, 429)
        self.assertEqual(res.json()["detail"]["code"], "MODEL_BUSY")

    def test_health_per_model_tanpa_rahasia(self):
        client = fake(m1=[quota_error("45s")])
        s, r, _ = rantai(client)
        app = TestClient(create_app(s, r))
        self.assertEqual(app.post("/caption", json={"image_base64": b64()}).status_code, 200)
        body = app.get("/health").json()
        gem = [(p["model"], p["state"]) for p in body["providers"] if p["name"] == "gemini"]
        self.assertEqual(gem, [(M1, "istirahat"), (M2, "ready")])
        self.assertNotIn(KEY, json.dumps(body))


class TestGemmaModeTeks(unittest.TestCase):
    def test_gemma_mode_teks_tanpa_schema_dan_instruksi_di_prompt(self):
        self.assertFalse(json_mode_default(GEMMA))
        self.assertTrue(json_mode_default(M1))
        client = fake(gemma=[response("```json\n" + answer(jenis="foto", ringkasan="Dua anak bermain bola") + "\n```")])
        cap = GeminiCaptioner(api_key=KEY, model_name=GEMMA, client=client)
        out = cap.describe_structured(image())
        self.assertEqual((out["jenis"], out["ringkasan"]), ("foto", "Dua anak bermain bola"))
        cfg = client.kwargs[0]["config"]
        self.assertIsNone(cfg.response_schema)
        self.assertIsNone(cfg.system_instruction)
        self.assertIn("NaraVisi", client.kwargs[0]["contents"][1])  # aturan ikut di prompt

    def test_gemma_jawaban_bukan_json_keyakinan_rendah(self):
        client = fake(gemma=[response("Seekor kucing oranye tidur di atas sofa.")])
        out = GeminiCaptioner(api_key=KEY, model_name=GEMMA, client=client).describe_structured(image())
        self.assertEqual((out["jenis"], out["keyakinan"]), ("lainnya", "rendah"))

    def test_gemma_jenis_tak_dikenal_jadi_lainnya_dan_kosong_ditolak(self):
        client = fake(gemma=[response(answer(jenis="lukisan"))])
        out = GeminiCaptioner(api_key=KEY, model_name=GEMMA, client=client).describe_structured(image())
        self.assertEqual(out["jenis"], "lainnya")
        with self.assertRaises(ProviderError) as ctx:
            GeminiCaptioner(api_key=KEY, model_name=GEMMA, client=fake(gemma=[response("")])).describe_structured(image())
        self.assertEqual(ctx.exception.code, "MODEL_BAD_OUTPUT")

    def test_model_menolak_json_mode_beralih_otomatis_sekali(self):
        tolak = errors.ClientError(400, {"error": {"code": 400, "message": "JSON mode is not enabled for models/x",
                                                  "status": "INVALID_ARGUMENT"}})
        client = fake(m1=[tolak, response(answer())])
        cap = GeminiCaptioner(api_key=KEY, model_name=M1, client=client)
        out = cap.describe_structured(image())
        self.assertEqual(out["jenis"], "grafik")
        self.assertFalse(cap.json_mode)
        self.assertEqual(len(client.calls), 2)
        self.assertIsNone(client.kwargs[1]["config"].response_schema)

    def test_gemma_paling_akhir_di_rantai_gemini(self):
        client = fake(m1=[quota_error("30s")], m2=[quota_error("30s")])
        _, r, _ = rantai(client, models=(M1, M2, GEMMA))
        self.assertEqual(r.describe(image(), "id").model, GEMMA)
        self.assertEqual(client.calls, [M1, M2, GEMMA])


if __name__ == "__main__":
    unittest.main()
