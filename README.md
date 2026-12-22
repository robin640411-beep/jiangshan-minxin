# 江山與民心 1927–1949

繁體中文網頁試玩版 0.2。含十年內戰、全面抗戰、國共決戰三個獨立劇本。可執掌國府或中共對抗深思型電腦，也可在同一裝置輪流操作。軍閥與日軍分別依指令牌自動行動。未包含連玩大戰役。

## 開啟

在本目錄執行下列指令，以瀏覽器開啟 http://127.0.0.1:8797/ 。靜態檔案已放在 dist，不必編譯或安裝遊戲套件。直接雙擊 HTML 可能無法載入模組或運算執行緒。

```sh
python3 -m http.server 8797 --bind 127.0.0.1 --directory dist
```

點選劇本、陣營和「開始戰役」。依提示完成調度後，點選手牌，再選事件或行動。拖曳地圖尋找目標，兩指縮放或按加減。行動面板可獨立捲動。右上角有新手指南、規則書、圖鑑及存檔。玩法差異見 [網頁版補判](dist/notes.html)。

兵力圖層直接顯示主官實際算子、姓名與全格總兵力。無將領時顯示兵種算子，混編格的代表圖依正規軍、灰軍、游擊隊順序選擇。圓形數字永遠計入三種兵力。金色旗帶代表兵團，疊邊代表有多位將領。點選同格算子可展開將領列，以金框標示主官，再點將領可查閱正反面。拉動地圖會收起將領列。

進度在目前來源與瀏覽器的 localStorage，自動存檔一格，另有三格手動存檔。手機、私人站和本機之間透過 JSON 匯出匯入。舊版牌效及合法行動順序若改動，存檔可能無法重播。存檔包含所有隱藏資訊。

## 專案結構

- dist/engine.mjs 管理盤面、合法行動、事件、中斷、回合、戰鬥、計分、序列化及玩家可見資訊。行動索引搭配初始種子可重播。
- dist/ai.mjs 評估候選並抽樣推演。dist/worker.mjs 在瀏覽器背景運算。正式介面只提供深思模式。測試程式的短時限僅供驗證。
- dist/game.mjs、style.css 及 index.html 構成介面。dist/data.mjs 和 dist/art 收錄遊戲資料、劇本照片、卡牌、將領及雙面算子。terrain.jpg 為版圖底圖。
- dist/rules.html 取自 v4.1 排版程式正文與表格，卡牌與算子圖另見圖鑑。
- [測試報告](qa/report.md) 和 [逐牌覆蓋紀錄](qa/card-coverage.json) 描述測試範圍與限制。

## 資料與維護

上層 ftp-china-1927-1949 保留原始成品及來源。qa/data.py 從 data 及 scripts/render_trilogy_rulebook_and_aid.py 匯入三部曲 156 張牌、日軍 30 張、軍閥 24 張、90 位將領和 90 格版圖。qa/assets.py 使用 Python、Pillow 與 cwebp 讀取 cards、counters 及 assets/photos。照片資料見上層 assets/photos/photo_manifest.json。qa/counters.sh 從 print/counter_sheets_300dpi 輸出六張圖集。以上重建作業需有完整上層素材，並不影響從 dist 直接啟動。部署目錄僅 dist，測試資料不隨網頁提供。
