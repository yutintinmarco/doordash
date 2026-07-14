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
