# pixel-racing

第一人稱 3D 像素賽車（PS1 風），跑真實賽道並對照真實圈速。手機瀏覽器遊玩，單一 `index.html`，不依賴外部套件。

- 遊玩網址：https://denice914.github.io/pixel-racing/
- 開發紀錄與規劃：[docs/PLAN.md](docs/PLAN.md)
- 測試：`node test/lihpao.cjs` 等（需要 Playwright 與 Chrome，會用無頭瀏覽器跑物理、圈速與穩定性）

## 資料來源

- 麗寶賽道外形：© OpenStreetMap 貢獻者，依 ODbL 授權（way 779852386）
- 高程：Open-Meteo Elevation API（Copernicus DEM GLO-90）
