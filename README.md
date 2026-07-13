# Apple StandBy for Hong Kong v3

這個版本已完成第一個真正可用的 StandBy 核心。

## 已完成

1. 電子相架模式
2. 從 iPad Photos 手動選擇多張相片
3. 相片只儲存在該部 iPad 的 IndexedDB，不會上傳 GitHub
4. 相片淡入淡出輪播
5. 點一下相架即時切換 Dashboard
6. Dashboard 可返回相架
7. 星期一至五指定時間自動顯示 Dashboard
8. 夜間指定時間自動切換低亮度模式
9. 設定頁可手動切換模式或回復自動
10. Calendar Bridge URL 預留欄位
11. 冇航班時自動改顯示「出門提醒」

## GitHub Pages 更新方法

將以下檔案放到 repository 根目錄並覆蓋舊版本：

index.html
style.css
app.js
data.json
config.json

GitHub Pages 更新後，用 iPad Safari 重新整理。

## iPad 設定

1. Safari 開啟 GitHub Pages 網址
2. Share
3. Add to Home Screen
4. 從主畫面開啟
5. 點右下角設定
6. 點「選擇相片」
7. 在 Photos Picker 開啟「門口相架」album
8. 選擇相片後完成

相片不會上傳 GitHub。

## 預設模式

星期一至五 06:30 至 09:30：Dashboard
每日 23:30 至 06:00：夜間
其餘時間：電子相架

以上時間可在設定頁修改。

## 下一步

完成 iPad 實機測試後，再建立 Calendar Bridge，接兩個 Apple Calendar。
之後接九巴、城巴及香港天文台即時資料。
