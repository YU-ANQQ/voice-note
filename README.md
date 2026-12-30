# VoiceNote

單一 HTML 的本機語音轉錄工具。以繁體中文為主，可保留部分英文詞。沒有摘要、登入、歷史紀錄或外部推論服務。

下載發行檔 **VoiceNote.html** 並儲存在電腦。用新版 Chrome 或 Edge 開啟，選取音檔、拖入音檔，或按「開始錄音」。點逐字稿左側的時間碼回聽。離開前請匯出 TXT，現場錄音另存 WAV。麥克風需要瀏覽器權限。長音檔會用到較多記憶體，建議分段處理。

![下載檔案、中斷網路、開啟檔案、轉錄存檔](assets/guide.png)

## 如何驗證離線

1. 將 HTML 和測試錄音存到本機，關閉瀏覽器。
2. 關掉 Wi-Fi、拔掉網路線，確認其他網路也已中斷。
3. 從檔案總管開啟 VoiceNote.html，選擇錄音，確認有逐字稿。
4. 點時間碼回聽，下載 TXT 並核對文字。保持斷網，關閉後重新開檔再試一次。

手機與平板以瀏覽器網頁體驗為主。檔案預覽可能無法執行程式。網頁下載按鈕會另存同一份 HTML。錄音和文字由頁面在本機處理，匯出檔與剪貼簿則由使用者的系統管理。

## 建置和驗證

以 Python 3.11 以上執行 `python3 scripts/build.py`，不需連網。輸出為 `dist/VoiceNote.html`，上限 60 MB。建置只讀取原始碼、固定模型、引擎與圖檔。

完整檢查使用 Node.js、Ruff 和 uv，執行 `scripts/check.sh`。另以一段開頭就有人聲的 16 kHz 單聲道 WAV 做瀏覽器測試，指定 Chrome 執行檔路徑與自備樣本，請勿提交錄音。

```sh
CHROME=/usr/bin/google-chrome uv run --no-project --isolated --with playwright python tests/offline.py sample.wav --extended
```

## 來源與授權

GPL-3.0-or-later。詳見 [授權](LICENSE) 和 [來源與聲明](THIRD_PARTY_NOTICES.md)。介面背景和說明圖由 OpenAI 圖像模型生成。TinyASR 的原始碼、單執行緒 WebAssembly、建置腳本在 third_party/tinyasr，選用的模型在 assets。上游單元測試的選用資料路徑改成相對路徑，移除一處檔尾空行。若要重建單執行緒引擎，在具備 wasm32-unknown-unknown 目標的 Rust 環境執行下列指令，重新核對引擎雜湊與測試。

```sh
cd third_party/tinyasr/web/wasm
CARGO_PROFILE_RELEASE_TRIM_PATHS=all RUSTFLAGS="-C target-feature=+simd128" cargo build --release --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/tinyasr_web.wasm ../tinyasr.wasm
```
