"""Package VoiceNote with no network or external dependencies."""

import base64
import gzip
import html
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def encode(data):
    return base64.b64encode(data).decode("ascii")


def build():
    src = ROOT / "src"
    assets = ROOT / "assets"
    parts = {
        key: (src / (key + ".js")).read_text(encoding="utf-8")
        for key in ["app", "worker", "audio"]
    }
    parts["css"] = (src / "style.css").read_text(encoding="utf-8")
    parts["github"] = encode((assets / "github.svg").read_bytes())
    parts["ink"] = encode((assets / "ink.png").read_bytes())
    parts["step"] = "<script>loadStep(##%)</script>"
    parts["guide"] = encode((assets / "guide.png").read_bytes())
    parts["license"] = html.escape(
        "\n".join(
            (ROOT / f).read_text(encoding="utf-8")
            for f in ["THIRD_PARTY_NOTICES.md", "LICENSE"]
        )
    )
    for key, name in [("wasm", "tinyasr.wasm"), ("fast", "tinyasr-relaxed.wasm")]:
        data = (ROOT / "third_party/tinyasr/web" / name).read_bytes()
        parts[key] = encode(gzip.compress(data, compresslevel=5, mtime=0))
    for key, name in [
        ("zh", "zh.tzf.gz"),
        ("vad", "silero_vad.onnx.gz"),
        ("para", "tinypar.tpar.gz"),
    ]:
        parts[key] = encode((assets / name).read_bytes())
    # Inline scripts run as the parser reaches each chunk, even with no Content-Length.
    model = parts["zh"]
    stride = 1024 * 1024  # multiple of four so every Base64 block decodes independently
    parts["zh"] = "".join(
        f'<script type="text/plain" data-model>{model[i : i + stride]}</script>'
        + parts["step"]
        for i in range(0, len(model), stride)
    )
    page = re.sub(
        r"@@(\w+)@@",
        lambda m: parts[m[1]],
        (src / "index.html").read_text(encoding="utf-8"),
    )
    data = page.encode()
    # Fixed-width substitutions preserve offsets in the UTF-8 document.
    total = len(data)
    data = re.sub(rb"##%", lambda m: b"%3d" % (100 * m.start() // total), data)
    if len(data) >= 60_000_000 or "@@" in page or "connect-src 'none'" not in page:
        raise ValueError("Invalid bundle")
    out = ROOT / "dist/VoiceNote.html"
    out.parent.mkdir(exist_ok=True)
    out.write_bytes(data)
    print(out.name, len(data))


if __name__ == "__main__":
    build()
