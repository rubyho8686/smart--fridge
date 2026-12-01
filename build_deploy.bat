@echo off
chcp 65001 >nul
echo.
echo ╔══════════════════════════════════════════════════╗
echo ║   智慧冰箱 - 一鍵打包部署腳本                      ║
echo ╚══════════════════════════════════════════════════╝
echo.

:: 1. 切換到專案目錄
cd /d "C:\Users\黃宇彤\OneDrive\Desktop\智慧工廠Supabase"
if errorlevel 1 (
    echo [ERROR] 找不到專案目錄
    pause
    exit /b 1
)

:: 2. 安裝依賴
echo [1/4] 安裝 npm 依賴套件...
call npm install --legacy-peer-deps
if errorlevel 1 (
    echo [WARNING] npm install 有警告，嘗試繼續...
)

:: 3. 執行 Vite 生產環境建置
echo.
echo [2/4] 執行 Vite 生產環境建置 (vite build)...
call npx vite build
if errorlevel 1 (
    echo [ERROR] 建置失敗！請檢查錯誤訊息。
    pause
    exit /b 1
)

:: 4. 檢查 dist 是否產生
if not exist dist (
    echo [ERROR] 找不到 dist 資料夾，建置可能失敗！
    pause
    exit /b 1
)

:: 5. 建立桌面「智慧冰箱」資料夾
echo.
echo [3/4] 複製到桌面「智慧冰箱」資料夾...
set "DEST=C:\Users\黃宇彤\OneDrive\Desktop\智慧冰箱"
if exist "%DEST%" rmdir /s /q "%DEST%"
mkdir "%DEST%"

:: 複製 dist 內容（建置後的靜態網站）
xcopy dist "%DEST%" /E /I /Y /Q

:: 複製原始碼（供 DBeaver 連接用的參考）
mkdir "%DEST%\source"
xcopy src "%DEST%\source\src" /E /I /Y /Q
copy package.json "%DEST%\source\package.json" /Y >nul
copy tsconfig.json "%DEST%\source\tsconfig.json" /Y >nul
copy vite.config.ts "%DEST%\source\vite.config.ts" /Y >nul
copy index.html "%DEST%\source\index.html" /Y >nul
if exist .env copy .env "%DEST%\source\.env" /Y >nul

:: 6. 建立 Supabase 連線資訊文件
echo.
echo [4/4] 產生 Supabase 與 DBeaver 連線設定文件...

(
echo # 智慧冰箱 - Supabase ^& DBeaver 連線指南
echo.
echo ## Supabase 專案資訊
echo - URL: https://eepggbczqufssykuqhtj.supabase.co
echo - Anon Key: sb_publishable_bhOt5Ze_BiZHNRtaF5fx9w_WnoQUwCy
echo.
echo ## DBeaver 連線設定
echo 1. 開啟 DBeaver ^> 新增連線 ^> 選擇 PostgreSQL
echo 2. 填入以下連線資訊:
echo    - Host: db.eepggbczqufssykuqhtj.supabase.co
echo    - Port: 5432
echo    - Database: postgres
echo    - Username: postgres
echo    - Password: （你在 Supabase Dashboard 設定的資料庫密碼）
echo 3. 在 SSL 分頁 ^> 勾選「Use SSL」^> SSL Mode 選「require」
echo 4. 測試連線 ^> 完成
echo.
echo ## 部署方式
echo ### 方式 A：直接開啟 index.html（本地預覽）
echo   用瀏覽器打開此資料夾內的 index.html
echo.
echo ### 方式 B：使用靜態伺服器（推薦）
echo   npx serve .
echo   然後用瀏覽器打開 http://localhost:3000
echo.
echo ### 方式 C：部署到 Netlify / Vercel / Cloudflare Pages
echo   將此資料夾直接拖曳上傳至 Netlify Drop
echo   https://app.netlify.com/drop
echo.
echo ## 資料表結構 (food_items^)
echo   id        UUID      主鍵
echo   zone      INTEGER   冰箱分區 (0-17^)
echo   name      TEXT      食材名稱
echo   tags      TEXT[]    標籤陣列
echo   quantity  INTEGER   數量
echo   price     NUMERIC   金額
echo   expiry    DATE      有效期限
echo   images    TEXT[]    照片 (base64 或 URL^)
echo   created_at BIGINT   建立時間戳
) > "%DEST%\連線指南.md"

echo.
echo ╔══════════════════════════════════════════════════╗
echo ║   ✅ 打包完成！                                    ║
echo ║   📁 位置: 桌面\智慧冰箱                            ║
echo ╚══════════════════════════════════════════════════╝
echo.
dir "%DEST%" /B
echo.
echo 按任意鍵結束...
pause >nul
