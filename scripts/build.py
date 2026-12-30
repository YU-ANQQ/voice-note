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
    parts["css"] = (
        (src / "style.css")
        .read_text(encoding="utf-8")
        .replace("@@ink@@", encode((assets / "ink.png").read_bytes()))
    )
    parts["guide"] = encode((assets / "guide.png").read_bytes())
    parts["license"] = html.escape(
        "\n".join(
            (ROOT / f).read_text(encoding="utf-8")
            for f in ["THIRD_PARTY_NOTICES.md", "LICENSE"]
        )
    )
    parts["wasm"] = encode(
        gzip.compress(
            (ROOT / "third_party/tinyasr/web/tinyasr.wasm").read_bytes(),
            compresslevel=5,
            mtime=0,
        )
    )
    for key, name in [("zh", "zh.tzf.gz"), ("vad", "silero_vad.onnx.gz")]:
        parts[key] = encode((assets / name).read_bytes())
    page = re.sub(
        r"@@(\w+)@@",
        lambda m: parts[m[1]],
        (src / "index.html").read_text(encoding="utf-8"),
    )
    data = page.encode()
    if len(data) >= 60_000_000 or "@@" in page or "connect-src 'none'" not in page:
        raise ValueError("Invalid bundle")
    out = ROOT / "dist/VoiceNote.html"
    out.parent.mkdir(exist_ok=True)
    out.write_bytes(data)
    print(out.name, len(data))


if __name__ == "__main__":
    build()
