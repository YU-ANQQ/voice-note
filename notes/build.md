# 建置與測試

以 Python 3.11 以上執行 `python3 scripts/build.py`，不需連網。輸出為 `dist/VoiceNote.html`，上限 60 MB。建置只讀取原始碼、固定模型、引擎與圖檔。

完整檢查使用 Node.js、Ruff 和 uv，執行 `scripts/check.sh`。另以一段開頭就有人聲的 16 kHz 單聲道 WAV 做瀏覽器測試，指定 Chrome 執行檔路徑與自備樣本，請勿提交錄音。

```sh
CHROME=/usr/bin/google-chrome uv run --no-project --isolated --with playwright python tests/offline.py sample.wav --extended
```

## 來源與授權

Apache-2.0。詳見 [授權](../LICENSE) 和 [來源與聲明](../THIRD_PARTY_NOTICES.md)。介面背景和說明圖由 OpenAI 圖像模型生成。TinyASR 的原始碼、單執行緒 WebAssembly、建置腳本在 third_party/tinyasr，選用的模型在 assets。上游單元測試的選用資料路徑改成相對路徑，移除一處檔尾空行。若要重建單執行緒引擎，在具備 wasm32-unknown-unknown 目標的 Rust 環境執行下列指令，重新核對引擎雜湊與測試。

```sh
cd third_party/tinyasr/web/wasm
CARGO_PROFILE_RELEASE_TRIM_PATHS=all RUSTFLAGS="-C target-feature=+simd128" cargo build --release --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/tinyasr_web.wasm ../tinyasr.wasm
```

加速版使用相同指令，將 `+simd128` 換成 `+simd128,+relaxed-simd`，輸出另存為 `../tinyasr-relaxed.wasm`。兩版都內嵌，瀏覽器無法驗證加速版時使用一般版。兩條運算路徑的辨識結果可能略有差異。TinyPar 取自同一上游版本的 `models/tinypar.tpar.gz`。
