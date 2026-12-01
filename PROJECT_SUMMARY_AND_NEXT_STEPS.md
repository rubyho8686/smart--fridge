# 🧊 冷凍智慧冰箱 (Smart Fridge) - 專案交接與開發進度紀錄

這份文件記錄了本專案的完整技術架構、Supabase 雲端資料庫串接紀錄、修改歷程以及未來接手指南。
你可以直接把整份文件存下來、寄給自己，或下次在其他電腦直接貼給 AI 快速接續開發！

---

## 📌 一、專案基本資訊

* **專案名稱**：冷凍智慧冰箱（Smart Fridge）
* **技術棧**：React 19 + TypeScript + Vite + Tailwind CSS + Lucide Icons + Supabase BaaS
* **目前專案目錄**：`smart-fridge-source-aae6f10e`
* **部署方式**：Netlify（目前使用 Netlify Drop 拖曳上傳 `dist` 目錄）
* **核心功能**：
  1. 18 分區智慧冰箱（日系溫暖黏土 3D 動物主題）。
  2. 食材生命週期管理（數量、價格、效期燈號、標籤、拍照）。
  3. 即期食材料理食譜建議與費用統計。
  4. 雲端資料庫即時同步（Supabase）。

---

## ☁️ 二、Supabase 雲端資料庫配置

* **專案名稱**：`a0986191981@gmail.com's Project`
* **Project Reference ID**：`eepggbczqufssykuqhtj`
* **Project URL**：`https://eepggbczqufssykuqhtj.supabase.co`
* **Publishable Anon Key**：`sb_publishable_bhOt5Ze_BiZHNRtaF5fx9w_WnoQUwCy`

### 資料表架構（Table: `food_items`）
已在 Supabase 建立並啟用 RLS 及 Realtime 廣播：
```sql
CREATE TABLE IF NOT EXISTS food_items (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    zone INTEGER NOT NULL,
    name TEXT NOT NULL,
    tags TEXT[] DEFAULT '{}'::TEXT[],
    quantity INTEGER NOT NULL DEFAULT 1,
    price NUMERIC NOT NULL DEFAULT 0,
    expiry TEXT NOT NULL,
    images TEXT[] DEFAULT '{}'::TEXT[],
    created_at BIGINT NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint
);

-- RLS 安全政策（允許公開讀寫，無需登入即可由前端連動）
ALTER TABLE food_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow public read" ON food_items FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Allow public insert" ON food_items FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Allow public update" ON food_items FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Allow public delete" ON food_items FOR DELETE TO anon, authenticated USING (true);

GRANT ALL ON TABLE public.food_items TO anon, authenticated, service_role;
ALTER PUBLICATION supabase_realtime ADD TABLE food_items;
```

---

## 🛠️ 三、已完成的程式碼修改與成果

1. **環境變數檔案**：
   * 建立了 `.env` 配置 `VITE_SUPABASE_URL` 與 `VITE_SUPABASE_ANON_KEY`。
2. **連線與 API 模組 (`src/utils/supabaseApi.ts`)**：
   * 使用瀏覽器標準 `fetch` 直連 Supabase REST API（免除相依套件依賴，任何環境皆可運行）。
   * 包含：`fetchFoodItems()`、`insertFoodItem()`、`deleteFoodItem()`、`updateFoodItem()`。
   * 自動處理欄位映射（資料庫 `created_at` ↔ 前端 `createdAt`）。
3. **主程式連動 (`src/App.tsx`)**：
   * **保留 100% 原始畫面結構與 CSS 樣式，UI 完全未動**。
   * 網頁載入時自動從 Supabase 資料庫讀取現存食材。
   * 點選任何分區新增食材並點擊「儲存」時，即時寫入 Supabase 資料庫。
   * 刪除食材時同步從 Supabase 移除。
4. **編譯打包與發布驗證**：
   * 安裝了 Bun 執行環境，完成專案打包建置（`bun run build`）。
   * 產出純靜態 `dist/` 資料夾，並包含 Netlify SPA 重定向檔案 `_redirects`。
   * **實測成功**：已成功在 Netlify 上線，並驗證從網站新增食材可即時存入 Supabase 資料庫！

---

## 💻 四、回到家後的接手與操作步驟

### 1. 怎麼把檔案帶回家？
你可以直接把整個資料夾 `smart-fridge-source-aae6f10e` 壓縮（Zip）上傳到 Google Drive、隨身碟，或是如果你會用 Git，推送到 GitHub。

### 2. 在家裡的電腦如何啟動或重新打包？
* **安裝依賴套件**：
  ```bash
  npm install
  # 或使用 bun
  bun install
  ```
* **啟動本機測試**：
  ```bash
  npm run dev
  # 或
  bun run dev
  ```
* **重新打包（產生新的 dist）**：
  ```bash
  npm run build
  # 或
  bun run build
  ```
  打包完成後，直接把 `dist` 資料夾拖進 Netlify 即可更新網站。

---

## 🤖 五、下次給 AI 的「一鍵接手提示詞（Prompt）」

> 下次在任何 AI 助手（例如 Antigravity、ChatGPT、Claude、Cursor 等）開啟新對話時，直接複製以下這段文字貼給它：

```markdown
你好，這是我正在開發的「冷凍智慧冰箱（Smart Fridge）」Web 專案。
專案技術棧為：React 19 + TypeScript + Vite + Tailwind CSS，並已串接 Supabase 雲端資料庫。
網站目前部署於 Netlify。

【已完成的進度】：
1. 畫面結構保持不變，所有 18 分區、黏土萌寵圖示、食譜與統計皆正常。
2. 已建立 Supabase 資料庫表 `food_items`，並已在 `src/utils/supabaseApi.ts` 完成 CRUD 邏輯。
3. `src/App.tsx` 已接通 Supabase，網頁開啟時會載入雲端資料，新增與刪除食材會即時同步至 Supabase。
4. Supabase Project Ref: eepggbczqufssykuqhtj (URL: https://eepggbczqufssykuqhtj.supabase.co)。

【我想請你接續協助的工作】：
（在此填寫你想要新增的功能，例如：
1. 替換拍照功能，讓照片上傳到 Supabase Storage 而不是存 Base64
2. 讓 Supabase Realtime 監聽資料變化，達到真正的全家多手機即時同步
3. 設定 Netlify 自動連動 GitHub CI/CD 部署
4. 建立家庭代碼 / 多冰箱功能）
```

---

## 🚀 六、推薦的後續升級方向（Roadmap）

1. **Supabase Realtime 即時推播**：
   * 目前多裝置需要重新整理才能看到他人新增的食材。改用 Supabase WebSocket Realtime 監聽後，家人手機畫面可秒級自動更新。
2. **Supabase Storage 照片儲存**：
   * 拍照後直接上傳至 Supabase Storage Bucket（例如 `fridge-images`），避免 Base64 塞爆瀏覽器記憶體。
3. **家族分享代碼（Household Code）**：
   * 在資料表加入 `household_id`，同家庭輸入相同代碼即可共同管理同一台冰箱。
4. **Netlify Plugin / GitHub 自動部署**：
   * 設定 GitHub 連動，以後改好程式碼直接推送，完全不需要手動拖曳上傳！
