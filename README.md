# StandBy Hong Kong v4

呢個版本針對 1024 × 768 舊 iPad landscape 重新排版。

## 今次修正

1. 設定按鈕固定在右下角安全範圍，不會因 mode 或 card 位置改變
2. Dashboard 改用固定四行 grid，Calendar 狀態文字不再壓住第三項行程
3. 相片加入改為真正按鈕觸發 Photos Picker
4. 相片會先縮放及轉為 JPEG，再寫入 IndexedDB，降低 HEIC 及大相片造成的失敗
5. 加入匯入進度、成功及錯誤提示
6. 設定頁改為 iOS bottom sheet 風格
7. 加入 Web App manifest 及主畫面 icon

## 更新 GitHub Pages

將整個資料夾內容放在 repository 根目錄：

index.html
style.css
app.js
data.json
config.json
manifest.webmanifest
assets/

舊版本加入主畫面後可能仍有快取。更新完成後：

1. 從主畫面刪除舊 StandBy icon
2. Safari 開啟 GitHub Pages 網址
3. 重新整理一次
4. Share → Add to Home Screen
5. 由新 icon 開啟

## 測試相片

第一次只選一張普通 iPhone 相片測試。
成功後再加入整批相片。
畫面會顯示「正在加入相片」進度，完成後會顯示加入張數。


## v4.1 (2027-01-01)

正式入口：https://yutintinmarco.github.io/doordash/

原有 v4 UI、IndexedDB 及 localStorage key 保留。天氣直接讀香港天文台公開 API；四條巴士路線從九巴/城巴公開 API 查核上車總站及方向，再每分鐘取得 ETA。無資料或失敗時顯示未能更新，不顯示預設資料。日曆需用戶在本機輸入私人 HTTPS Calendar Bridge（JSON: events array with time/title/person/color, optional flight with enabled/flightNo/route/person/departure/leaveHome）。請勿公開私人日曆連結、憑證、活動或航班資料；GitHub Pages 不可直接存取 iPad 系統 Calendar。相片在本機 IndexedDB。舊 Safari 相容性改善並非實機測試；HEIC 無法解碼時改用 JPEG/PNG。

QR Code: [qr.svg](qr.svg)

Local regression tests: `node tests/smoke.cjs` (mock API responses; not a live-data or iPad-device test).

## v4.1.1

固定香港時區（HKT），避免旅行或裝置時區改變影響顯示及自動模式；改善時鐘日期與天氣預報卡的間距。
