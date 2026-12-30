# VoiceNote

單檔純 ASR，入口 src/index.html。首頁只保留錄音、選檔與本機處理提示。使用說明見 README.md，建置與測試見 notes/build.md。測試使用自備音檔，不提交使用者資料。驗證範圍包括桌面 Chrome / Edge 檔案轉錄、無頭瀏覽器模擬錄音與 WebKit 網頁匯入，實體麥克風及行動裝置仍待驗。變更發行狀態前先確認 UI、授權、內容與離線測試。

長段逐字稿時間碼已固定單行。選檔不依賴 MIME 篩選，交由瀏覽器解碼。WebKit 與 Chrome 已測五種寬度、AAC/M4A 有無副檔名。iPad 原生檔案選取器與實際錄音仍待確認。

開頁進度以 HTML 解析位置計算，模型區塊可各自解碼。準備引擎時不顯示百分比，就緒後移除。Chrome、WebKit 已驗慢速分段載入及離線轉錄。

自 v0.2.0 起使用 Apache-2.0，v0.1.0-preview 維持 GPL-3.0-or-later。GitHub Pages 使用 gh-pages 分支，index.html 與同版 Release 的 VoiceNote.html 應完全一致。

已整合 TinyASR Relaxed SIMD、標準 SIMD 備援、TinyPar、點詞回聽和匯入檔的轉錄倍速。TXT 保留模型換行與分段。兩種引擎結果可能略有不同。網頁及 README 明示 TinyASR 來源。新版已在 Linux Chrome、WebKit 測試，Windows 11 VM Chrome 與 Edge 已驗離線匯入、點詞回聽與 TXT。實體 iPad 待驗。

頁首 GitHub 圖示連向 VoiceNote 專案。TinyASR 來源連結保留在標題下。即時錄音使用原版引擎，未納入上游 #77。
