"""Verify the release file and repository without reading personal recordings."""

import base64
import gzip
import hashlib
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_payload():
    page = (ROOT / "dist/VoiceNote.html").read_bytes()
    assert 0 < len(page) < 60_000_000
    assert b"connect-src 'none'" in page
    assert b"@@" not in page
    payload = dict(
        re.findall(
            rb'<script type="text/plain" id="(wasm|fast|para|vad)">([a-zA-Z0-9+/=]+)</script>',
            page,
        )
    )
    blocks = re.findall(
        rb'<script type="text/plain" data-model>([a-zA-Z0-9+/=]+)</script>', page
    )
    assert all(len(block) % 4 == 0 for block in blocks)
    payload[b"zh"] = b"".join(blocks)
    for key, path in [
        (b"wasm", "third_party/tinyasr/web/tinyasr.wasm"),
        (b"fast", "third_party/tinyasr/web/tinyasr-relaxed.wasm"),
        (b"para", "assets/tinypar.tpar.gz"),
        (b"vad", "assets/silero_vad.onnx.gz"),
        (b"zh", "assets/zh.tzf.gz"),
    ]:
        binary = base64.b64decode(payload[key], validate=True)
        original = (ROOT / path).read_bytes()
        assert (
            gzip.decompress(binary) if key in (b"wasm", b"fast") else binary
        ) == original
    for name in ["ink", "guide"]:
        assert base64.b64encode((ROOT / f"assets/{name}.png").read_bytes()) in page


def test_assets():
    checks = {
        "assets/tinypar.tpar.gz": "e8b35212b43fd673de7fd86ced813fe44a2b126132a52b1c394d227e04917f4c",
        "third_party/tinyasr/web/tinyasr-relaxed.wasm": "02f5b68c069a71596817992adfdfeb1657e979b39fdb9463c48ecbef7acf1e1d",
        "assets/zh.tzf.gz": "d3063b238c5644c5eeefeb4846a696ed7f7745737008e123f8d57e6795f3bbb3",
        "assets/silero_vad.onnx.gz": "f6cc71cfaeca7a04cef97f1dcc7a0fe548e9cd58ad559661aa83ca4b2683bdbc",
        "third_party/tinyasr/web/tinyasr.wasm": "feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7",
    }
    for path, digest in checks.items():
        assert hashlib.sha256((ROOT / path).read_bytes()).hexdigest() == digest


def test_public_files():
    names = (
        subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT)
        .decode()
        .split("\0")
    )
    private = re.compile(
        rb"/(?:home|Users)/[^/\s]+/|\.ts\.net\b|-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----|gh[pousr]_[a-zA-Z0-9]{30}|github_pat_[a-zA-Z0-9_]{40}|sk-[A-Za-z0-9_-]{30}"
    )
    for name in filter(None, names):
        path = ROOT / name
        assert not path.is_symlink()
        assert not re.search(
            r"(?i)\.(wav|mp3|m4a|mp4|webm|flac|key|pem|log|env)$|(^|/)(tmp|dist|\.env)(/|$)",
            name,
        )
        data = path.read_bytes()
        if name.endswith(".gz"):
            data = gzip.decompress(data)
        assert not private.search(data), name


def test_loading_progress():
    page = (ROOT / "dist/VoiceNote.html").read_bytes()
    assert page.index(b'id="loadbar"') < 16384
    steps = list(re.finditer(rb"<script>loadStep\(([ 0-9]{3})\)</script>", page))
    assert len(steps) > 10
    assert steps[0].start() < len(page) // 10
    assert steps[-1].start() > len(page) * 0.98
    for step in steps:
        assert int(step[1]) == 100 * step.start(1) // len(page)
