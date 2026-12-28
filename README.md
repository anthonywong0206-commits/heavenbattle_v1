# 西遊記：大鬧天宮 — 網頁飛行空戰

香港中華文化日／嘉年華可用的獨立遊戲。繁體中文。以 Three.js WebGL 即時渲染三維座標場景、透視、投射物及粒子；為忠實保留概念圖的精緻風格並照顧手機效能，角色使用高解析度透明 3D 渲染圖像作為可在立體場景活動的 billboard，天宮採高解析度環境背景及立體粒子層。本版本是 2.5D 美術＋3D 遊戲引擎，不是完全骨骼動畫的 AAA 原生 3D 遊戲。

## 遊玩
* 電腦：WASD／方向鍵移動；移動滑鼠即可改變準星及射擊方向（毋須先按鍵）；J 長按或滑鼠左鍵射擊；Q 分身、Shift 加速、Space 閃避、E 大絕招、Esc 暫停。
* 手機：橫向推薦，也支援直向。左下搖桿控制飛行，右側中央瞄準搖桿控制準星（微推精準、全推快速、放開保留方向、輕點中心回中），五個攻擊及技能鍵環繞中央。預設長按中央瞄準即可連射，也可用外圍攻擊按鈕按住拖動同時瞄準射擊。空白戰場上滑動可控制準星，輕點可直接瞄準及射擊；在遊戲設定中選「手機體感」，平穩握手機按啟用／校準，並同意系統授權。
* 輔助瞄準只鎖定準星附近的敵人，並在觸控微調時減慢瞄準速度，可關閉。觸控瞄準靈敏度有低／中／高，亦可關閉「按住瞄準時連射」。飛行與射擊方向互相獨立。
* iOS Safari／Android Chrome 的感應器資料取決於裝置、瀏覽器及權限。請使用頂層 HTTPS 網頁（Vercel 或 GitHub Pages），不要嵌入第三方 iframe。沒有陀螺儀、權限遭拒或無資料時，仍可用觸控搖桿。
* 嘉年華模式：60 秒；劇情模式：100 秒內迎戰哪吒、二郎神，擊破二郎神完勝；無盡模式：逐波增難；自訂模式：20–300 秒、3–18 名同時敵人及速度。
* 最高紀錄及遊戲設定儲存在目前瀏覽器 localStorage，無登入、無網絡帳戶、無後端及無跨裝置排行榜。

## GitHub Pages（靜態網站）
1. 解壓 ZIP，將壓縮檔根目錄下的 **所有內容**（index.html、style.css、game.js、assets/、vendor/、.nojekyll、vercel.json 等）放到 GitHub repository 根目錄；不要只上載 ZIP。
2. Repository Settings → Pages → Build and deployment → Deploy from a branch，選擇 main，資料夾 /(root)。
3. 等待 Pages 成功部署，再開啟 GitHub 提供的 HTTPS 網址。
4. 全部資源採相對路徑，repo 子目錄也可運行。

## Vercel（靜態網站）
1. 將上述檔案推送 GitHub，然後 Vercel 新建 Project，Import 你的 repository。
2. Framework Preset 選 Other（純靜態網站），Root Directory 選存放 index.html 的目錄（通常是 ./）。
3. 不需要 Install Command，也不需要 Build Command。若要求 Output Directory，設定 "."（根目錄），並按 Deploy。
4. 若手機或學生掃 QR code 時出現 Vercel 登入畫面，請使用正式 Production Deployment 網址並檢查專案的 Deployment Protection / Vercel Authentication 設定是否限制訪客（若你要公開活動，請按需要配置訪客權限）。
5. Vercel/GitHub Pages 的 HTTPS 有助陀螺儀 API 使用。某些瀏覽器仍需使用者授權，不保證所有手機會提供資料。

## 本機測試
於網站根目錄執行：
```bash
python -m http.server 8000
```
再開啟 http://localhost:8000/ 。或直接開啟另外提供的單一離線 HTML；離線頁沒有外部依賴，但手機體感通常需要 HTTPS。

## 美術與程式
* assets/：專門生成的原創西遊記美術，已轉 WebP。
* vendor/three.min.js：Three.js r160.1，MIT，授權檔見 vendor/THREE-LICENSE.txt。
* game.js：透視場景、遊戲循環、敵人 AI、技能、計分、體感及手動控制。
* style.css：自適應桌面、橫向與直向觸控介面。
* 無外部 CDN、無付費 API、無網站登入。
