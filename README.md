# JavaScript/WebGL lightweight and robust hand tracking library

## Table of contents

* [NTUT ar vto and avatar experiment](#ntut-ar-vto-and-avatar-experiment)
* [Virtual Try-on and object manipulation](#virtual-try-on-and-object-manipulation)
* [Hosting](#hosting)
* [About the tech](#about-the-tech)
* [License](#license)
* [References](#references)

## NTUT ar vto and avatar experiment

This is a research project focused on Virtual Try-On (VTO) and avatar experimentation at National Taipei University of Technology (NTUT). The project explores augmented reality applications for virtual try-on experiences and avatar interactions.

### Study11 進入點（無跑馬燈）

四組皆進入 `demos/VTOWatchOnly/vto11.html?s=11&g=...&res=materials`，偵測到手腕後開始播放對應媒體。音樂組與虛擬人組都可切換三款手錶，但媒體檔固定、不隨錶款更換。

| 進入頁 | 參數 `g` | 媒體 | 說明 |
| --- | --- | --- | --- |
| `study11/index_vto_mu.html` 或根目錄 `s11_vto_mu.html` | `mu` | `assets/music/Wi.AR+Audio-TW-High.mp3` | 背景音樂，無影片、無跑馬燈 |
| `study11/index_vto_mu_zilin.html` 或 `s11_vto_mu_zilin.html` | `mu_zilin` | `assets/music/Wi.AR+Audio-TW-zilin-High.mp3` | 同上 |
| `study11/index_vto_avat.html` 或 `s11_vto_avat.html` | `avat` | `Wi.AR+Avatar-TW-High.mp4` | 右上角播放器比例 468:688 |
| `study11/index_vto_avat_zilin.html` 或 `s11_vto_avat_zilin.html` | `avat_zilin` | `Wi.AR+Avatar-TW.zi.Lin-High.mp4` | 同上 |

影片由 `/demos/VTOWatchOnly/assets/video/` 載入。總覽頁：`demos/VTOWatchOnly/study11/index.html`。

Study11 與 Study12（`vto12.html?s=12&g=...&res=materials`，情境與媒體同 Study11）的手錶模型定義在 `main.js` 的 `watchModelsMaterialsOr`：red → `watchOr_red.glb`，gblue → `watchOr_gblue.glb`，leather → `watchOr_leather.glb`。其他使用 `res=materials` 的 study 仍使用 `watchModelsMaterials`。

### Study13（Study10＋載入進度條）

Study13 複製自 Study10，八個情境、模型、影片與問卷連結皆相同，進入 `demos/VTOWatchOnly/vto13.html?s=13&g=...&res=materials`（根目錄 `s13_start.html` 隨機分派，`s13_vto_*.html` 指定情境）。差別是實驗前會顯示載入進度條，該組別的三款模型與影片全部下載完成後才能按 OK 開始；下載失敗會顯示「重新載入」按鈕。下載完成後由使用者按「啟動相機」；相機或 AR 啟動失敗時顯示原因代碼與「重試」，重試後仍失敗才出現「略過 AR，直接開始」。略過者看不到試戴的手錶，影片、評論、倒數與問卷連結照常，且問卷代碼與一般受試者相同。

* `study13/preloader.js`：下載檔案與進度條。
* `study13/camera-start.js`：啟動相機、逾時與失敗原因說明；LINE 內建瀏覽器無法取得相機權限時，提示改用瀏覽器開啟。
* `vto13-sw.js`：播放時提供已下載的影片（Service Worker，只作用於 `vto13.html`）。瀏覽器不支援時改為直接串流。

## Virtual Try-on ,object manipulation and 3D Model

* Hand VTO:
  * Wrist and ring VTO: [live demo](https://webar.rocks/demos/hand/demos/VTO/), [source code](/demos/VTO/)
  * Wrist watch realistic VTO: [live demo](https://webar.rocks/demos/hand/demos/VTOWatchOnly/), [source code](/demos/VTOWatchOnly/)

* 3D Object manipulation: 
  * Boilerplate: [live demo](https://webar.rocks/demos/hand/demos/objectManip/), [source code](/demos/objectManip)
  * Velociraptor demo: [live demo](https://webar.rocks/demos/hand/demos/objectManip2/), [source code](/demos/objectManip2)
  * Cute ghost demo: [live demo](https://webar.rocks/demos/hand/demos/objectManip3/), [source code](/demos/objectManip3)
  * Velociraptor demo with persistency if hand tracking is lost: [live demo](https://webar.rocks/demos/hand/demos/objectManip4/), [source code](/demos/objectManip4)

* 3D Model:
  * Watch: [live demo](https://ntutvtolab742-production.up.railway.app/demos/VTOWatchOnly/index.html), [source code](/dev/model3D/watchDw/)

## Hosting

本專案部署於 Railway：`https://ntutvtolab742-production.up.railway.app/`（部署分支：`railway`）。實驗進入頁皆以根目錄相對路徑提供，例如 `/s10_vto_A.html`、`/s11_start.html`、`/s12_start.html`。影片由本站 `/demos/VTOWatchOnly/assets/video/` 提供（`demos/VTOWatchOnly/main.js` 的 `VIDEO_BASE_PATH` 與 `playVideo`）。

### 影片檔案（不進 git，另行上傳）

`demos/VTOWatchOnly/assets/video/` 已列入 `.gitignore`，不隨 git 部署。這個資料夾是主機的掛載路徑，排除後部署時不會覆蓋主機上的影片。

* **新增或更換影片**：把 `.mp4` 直接上傳到主機的掛載資料夾 `/demos/VTOWatchOnly/assets/video/`（網址 `https://ntutvtolab742-production.up.railway.app/demos/VTOWatchOnly/assets/video/<影片ID>.mp4`），不要 commit 進 repo。
* **程式對應**：`demos/VTOWatchOnly/main.js` 的 `playVideo(videoId)` 會組出 `/demos/VTOWatchOnly/assets/video/${videoId}.mp4`（路徑定義在 `VIDEO_BASE_PATH`）。影片 ID 必須列在 `videoData.availableVideos`，否則改播預設的 `Welcome_High`。
* **檔名**：檔名（不含 `.mp4`）必須與影片 ID 完全一致，大小寫也要相同。
* 本機 `assets/video/` 內的 `.txt` 是轉檔指令筆記（轉 516×688、H.265 壓縮），同樣不進 git。

#### 影片與 `main.js` `videoData` 對照表

依 URL 參數 `s`（study）與 `g`（組別）挑選影片；有錶款的組別再依目前選的 `color` 對應。也可以用 `?v=<影片ID>` 直接指定影片。

| Study (`s`) | 組別 `g`（`videoData` key） | 錶款 `color` → 影片檔 |
| --- | --- | --- |
| 1 | `uti`、`hed` | red → `ClassicCanterbury_High.mp4`，black → `ClassicGlasgow_High.mp4`，gold → `ClassicAuburn_High.mp4` |
| 2、4 | `comm` | 同上（High 版） |
| 3 | `high` | 同上（High 版） |
| 3 | `low` | red → `ClassicCanterbury_Low.mp4`，black → `ClassicGlasgow_Low.mp4`，gold → `ClassicAuburn_Low.mp4` |
| 5、6 | `v2026` | leather → `ClassicStMawes_leather.mp4`，happy → `ClassicSheffield_happy.mp4`，silver → `Petite_silver.mp4` |
| 7、8 | `av`、`ew` | 同 `v2026` |
| 9 | `nom` | 同 `v2026` |
| 9 | `music` | leather → `ClassicStMawes_leather_mus.mp4`，happy → `ClassicSheffield_happy_mus.mp4`，silver → `Petite_silver_mus.mp4` |
| 10、13 | `A` | red → `A1.mp4`，gblue → `A2.mp4`，leather → `A3.mp4` |
| 10、13 | `B` | red → `B1.mp4`，gblue → `B2.mp4`，leather → `B3.mp4` |
| 10、13 | `C` | red → `C1.mp4`，gblue → `C2.mp4`，leather → `C3.mp4` |
| 10、13 | `D` | red → `D1.mp4`，gblue → `D2.mp4`，leather → `D3.mp4` |
| 11、12 | `avat` | 固定 `Wi.AR+Avatar-TW-High.mp4`（不隨錶款切換） |
| 11、12 | `avat_zilin` | 固定 `Wi.AR+Avatar-TW.zi.Lin-High.mp4`（不隨錶款切換） |
| — | `default` | `Welcome_High.mp4`（ID 無效或沒有對應時使用） |

其他列在 `availableVideos`、但目前沒有組別引用的檔案：`Welcome_Low`、`AW`、`BW`、`CW`，可用 `?v=` 直接播放。
注意：本機 `assets/video/` 目前沒有 `Classic*_High/Low` 與 `Welcome_*`（含預設影片 `Welcome_High`），主機的掛載資料夾也要放這些檔案，否則這些組別會播不出影片。

You need to host the library through a HTTPS server. Indeed, the webcam JavaScript API requires that. For development purpose, you can use a local server with a self-signed certificate.

## About the tech

### Under the hood

This library relies on WebAR.rocks WebGL engine to track the hand. The neural network models have been trained using TensorFlow.

### Compatibility

* If `WebGL2` is available, it uses `WebGL2` and no specific extension is required,
* If `WebGL2` is not available but `WebGL1`, we require either `OES_TEXTURE_FLOAT` extension or `OES_TEXTURE_HALF_FLOAT` extension,
* If `WebGL2` is not available, and if `WebGL1` is not available or neither `OES_TEXTURE_FLOAT` or `OES_HALF_TEXTURE_FLOAT` are implemented, the user is not compatible.

In all cases, WebRTC should be implemented in the web browser, otherwise FaceFilter API will not be able to get the webcam video feed. Here are the compatibility tables from [caniuse.com](https://caniuse.com/) here: [WebGL1](https://caniuse.com/#feat=webgl), [WebGL2](https://caniuse.com/#feat=webgl2), [WebRTC](https://caniuse.com/#feat=stream).

If a compatibility error is triggered, please post an issue on this repository. If this is a problem with iOS, please first try to launch your Safari browser in desktop mode (even if you are on mobile). You should also check if the webpage is properly served through HTTPS.

## License

This code repository is dual licensed. You can choose between:

* commercial license
* GPLv3 license

Please contact us at [contact@webar.rocks](mailto:contact@webar.rocks) for more information.

## References

* [WebAR.rocks website](https://webar.rocks)
* [Blender website](https://www.blender.org)