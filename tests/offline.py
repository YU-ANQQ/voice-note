"""Exercise a local bundle with a speech WAV supplied by its owner."""

import argparse
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("sample", type=Path)
parser.add_argument("--html", type=Path, default=Path("dist/VoiceNote.html"))
parser.add_argument("--extended", action="store_true")
args = parser.parse_args()
sample = args.sample.resolve(strict=True)
html = args.html.resolve(strict=True)
with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=os.getenv("CHROME", "/usr/bin/google-chrome"),
        args=[
            "--use-fake-device-for-media-stream",
            "--use-fake-ui-for-media-stream",
            f"--use-file-for-fake-audio-capture={sample}",
        ],
    )
    page = b.new_page(offline=True, viewport={"width": 1200, "height": 810})
    errors = []
    page.on(
        "request",
        lambda r: (
            errors.append("unexpected network request")
            if r.url.startswith(("http:", "https:"))
            else None
        ),
    )
    page.on("pageerror", lambda e: errors.append(str(e)[:150]))
    page.on(
        "console", lambda m: errors.append(m.text[:150]) if m.type == "error" else None
    )
    page.on("dialog", lambda d: d.accept())
    page.goto(html.as_uri())
    expect(page.locator("#file")).to_be_enabled(timeout=16000)
    repo = page.locator("#repo")
    expect(repo).to_have_attribute("href", "https://github.com/YU-ANQQ/voice-note")
    assert repo.locator("img").evaluate("img => img.naturalWidth > 0")
    page.click("#help")
    assert page.evaluate('document.querySelector("dialog img").naturalWidth > 0')
    page.keyboard.press("Escape")
    if args.extended:
        assert page.locator("#file").get_attribute("accept") is None
        for width in [320, 390, 768, 1200]:
            page.set_viewport_size({"width": width, "height": 810})
            expect(repo.locator("img")).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.set_input_files(
            "#file", {"name": "bad.wav", "mimeType": "audio/wav", "buffer": b"bad"}
        )
        expect(page.locator("#status")).to_contain_text("無法解碼")
        page.set_input_files("#file", sample)
        page.click("#cancel")
        page.click("#again")
        expect(page.locator("#file")).to_be_enabled(timeout=16000)
        print("PASS layout, bad file, cancel, restart")
    page.set_input_files("#file", sample)
    expect(page.locator("#status")).to_contain_text("轉錄完成", timeout=150000)
    expect(page.locator("#status")).to_contain_text("×")
    page.locator(".token").first.click()
    expect(page.locator("audio")).to_have_js_property("paused", False)
    page.locator("audio").evaluate("(a)=>a.pause()")
    page.locator(".stamp").first.click()
    expect(page.locator("audio")).to_have_js_property("paused", False)
    expect(page.locator("audio")).not_to_have_js_property("currentTime", 0)
    page.locator("audio").evaluate("(a)=>a.pause()")
    with page.expect_download() as download:
        page.click("#txt")
    expected = page.evaluate("""() => words.map((w, i) =>
        (i && !w.join && w.text.trim() && words[i-1].text.trim() ? " " : "") + w.text
    ).join("")""")
    assert (
        expected.strip()
        and download.value.path().read_text(encoding="utf-8") == expected
    )
    print("PASS cold start, guide, ASR, playback, TXT", b.version, len(expected))
    if args.extended:
        page.evaluate(r"""() => {
            words = ["甲。", "乙。", "\n", "丙。", "\n\n", "丁。"].map(
                (text, i) => ({text, start: i * 20, join: true}));
            render();
        }""")
        assert page.evaluate("text()") == "甲。乙。\n丙。\n\n丁。"
        assert page.locator(".paragraph").count() == 1
        print("PASS word replay, speed, line and paragraph breaks")
        # Exercise the real result row with long, unbroken text before discarding it.
        page.locator(".words").first.evaluate(
            "(el) => el.textContent = '測試VoiceNote'.repeat(60)"
        )
        page.locator(".stamp").first.evaluate("(el) => el.textContent = '105:29'")
        for width in [320, 390, 768, 990, 1366]:
            page.set_viewport_size({"width": width, "height": 810})
            assert page.locator("#out").evaluate("""el => {
                const range = document.createRange();
                range.selectNodeContents(el.querySelector('.stamp'));
                return range.getClientRects().length === 1 && el.scrollWidth <= el.clientWidth;
            }"""), width
        print("PASS single-line timestamps, unfiltered file picker")
    page.click("#again")
    page.click("#mic")
    expect(page.locator("#live")).to_be_visible(timeout=10000)
    expect(page.locator("#out")).not_to_be_empty(timeout=22000)
    page.click("#pause")
    before = page.inner_text("#clock")
    page.wait_for_timeout(1300)
    assert page.inner_text("#clock") == before
    page.click("#pause")
    page.wait_for_timeout(3000)
    assert page.inner_text("#clock") != before
    page.click("#stop")
    expect(page.locator("#status")).to_contain_text("轉錄完成", timeout=20000)
    with page.expect_download() as download:
        page.click("#save")
    wav = download.value.path().read_bytes()
    assert wav.startswith(b"RIFF") and len(wav) > 32000
    print("PASS live text, pause, resume, stop, WAV")
    if args.extended:
        page.click("#again")
        page.add_init_script("WebAssembly.validate = () => false")
        page.reload()
        expect(page.locator("#file")).to_be_enabled(timeout=16000)
        page.set_input_files("#file", sample)
        expect(page.locator("#status")).to_contain_text("轉錄完成", timeout=150000)
        page.locator(".token").first.evaluate(
            "e => {getSelection().selectAllChildren(e); e.click()}"
        )
        expect(page.locator("audio")).to_have_js_property("paused", True)
        print("PASS standard SIMD fallback and text selection")
    b.close()
    assert not errors, errors[:3]
    print("PASS no HTTP(S) requests or console errors")
