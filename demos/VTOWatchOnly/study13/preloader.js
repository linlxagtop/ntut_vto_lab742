/*
  study13 準備階段：下載完此組別的所有檔案並啟動 AR 後，才能開始實驗。
  流程：run() 下載檔案（進度 0～95%）→ 使用者按「啟動相機」（camera-start.js）→ main(video) 啟動 AR 與模型 → finish()（100%，由 main.js 的 hide_loading 呼叫）
  - 相機或 AR 啟動失敗時顯示原因與「重試」；重試後仍失敗，另提供「略過 AR，直接開始」（main.js 的 start_without_ar）
  - 三款手錶模型：保留在記憶體，main.js 的 load_model 以 getModel() 取用，切換錶款不再下載
  - 影片（A、B、C、D 組）：存入 Cache Storage，播放時由 vto13-sw.js 提供
  - 其他（手部追蹤模型、環境光、評論、手錶描述）：先下載到瀏覽器快取
  任何檔案下載失敗時不會進入實驗，改顯示錯誤與「重新載入」按鈕。
*/
const AssetPreloader = (function () {
  const VIDEO_CACHE = 'study13-video'; // 需與 vto13-sw.js 相同
  const DOWNLOAD_SHARE = 0.95;         // 下載佔進度條的比例，其餘為啟動相機與模型
  const STALL_TIMEOUT = 30000;         // 超過此時間（毫秒）沒有收到任何資料即視為失敗

  const START_TIMEOUT = 45000;         // 相機就緒後，AR 超過此時間（毫秒）仍未啟動即視為失敗
  const FAILURES_BEFORE_SKIP = 2;      // 失敗幾次後可略過 AR（第一次失敗、重試一次仍失敗）
  const FAILURE_KEY = 'study13-start-failures';

  const _models = {};   // 模型網址 → ArrayBuffer
  let _assets = null;
  let _startTimer = null;
  let _isFailed = false;
  let _isFinished = false;

  function getElement(id) {
    return document.getElementById(id);
  }

  function setProgress(ratio) {
    const percent = Math.floor(ratio * 100);
    getElement('loadingBarFill').style.width = percent + '%';
    getElement('loadingBar').setAttribute('aria-valuenow', percent);
    getElement('loadingPercent').textContent = percent + '%';
  }

  function setStatus(text) {
    getElement('loadingStatus').textContent = text;
  }

  // weight：概略大小（MB），用來計算各檔案佔進度的比例
  function listAssets() {
    const group = new URLSearchParams(window.location.search).get('g');
    const assets = [];
    const add = function (type, urls, weight) {
      new Set(urls).forEach(function (url) {
        assets.push({ type: type, url: url, weight: weight, ratio: 0, isDone: false });
      });
    };
    add('model', Object.values(_settings.watchModelsMaterials), 16);
    add('other', _settings.NNsPaths, 4);
    add('other', ['assets/hotel_room_1k.hdr'], 1.5);
    if (['A', 'B', 'C', 'D'].includes(group)) {
      add('video', Object.values(videoData[group]).map(getVideoUrl), 5.5);
    }
    if (marqueeData.study13[group]) {
      add('other', Object.values(marqueeData.study13[group]), 0.05);
      add('other', ['study13/study13_intro.json'], 0.05);
    }
    return assets;
  }

  function updateDownloadProgress() {
    let loaded = 0;
    let total = 0;
    _assets.forEach(function (asset) {
      loaded += asset.weight * asset.ratio;
      total += asset.weight;
    });
    setProgress(DOWNLOAD_SHARE * loaded / total);
  }

  async function download(asset) {
    const controller = new AbortController();
    let timer = null;
    const resetTimer = function () {
      clearTimeout(timer);
      timer = setTimeout(function () { controller.abort(); }, STALL_TIMEOUT);
    };
    resetTimer();
    try {
      const response = await fetch(asset.url, { signal: controller.signal });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      // 有壓縮（gzip）時 Content-Length 不是解壓後的大小，改用概略大小估算
      const length = response.headers.get('content-encoding') ? 0 : Number(response.headers.get('content-length'));
      const total = length || asset.weight * 1024 * 1024;
      const chunks = [];
      let received = 0;
      const reader = response.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        resetTimer();
        chunks.push(value);
        received += value.length;
        asset.ratio = Math.max(asset.ratio, Math.min(received / total, 0.99));
        updateDownloadProgress();
      }
      const blob = new Blob(chunks);
      if (asset.type === 'model') {
        _models[asset.url] = await blob.arrayBuffer();
      } else if (asset.type === 'video') {
        await storeVideo(asset.url, blob);
      }
      asset.isDone = true;
      asset.ratio = 1;
      updateDownloadProgress();
    } finally {
      clearTimeout(timer);
    }
  }

  // 無法使用快取時（例如部分 App 內建瀏覽器、無痕模式）不擋實驗，播放時改為直接串流
  async function storeVideo(url, blob) {
    try {
      const cache = await caches.open(VIDEO_CACHE);
      await cache.put(url, new Response(blob, { headers: { 'Content-Type': 'video/mp4' } }));
    } catch (err) {
      console.warn('Video cache unavailable, will stream instead:', url, err);
    }
  }

  // 註冊影片快取用的 Service Worker，並等它接管此頁（最多 5 秒）
  async function startVideoCache() {
    if (!('serviceWorker' in navigator)) return;
    try {
      const controlled = new Promise(function (resolve) {
        if (navigator.serviceWorker.controller) resolve();
        navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true });
        setTimeout(resolve, 5000);
      });
      await navigator.serviceWorker.register('vto13-sw.js', { scope: './vto13.html' });
      await controlled;
    } catch (err) {
      console.warn('Service Worker unavailable, videos will stream:', err);
    }
  }

  // 顯示訊息與按鈕，等使用者點按後 resolve
  function waitForTap(message, label) {
    setStatus(message);
    const button = getElement('loadingAction');
    button.textContent = label;
    button.style.display = 'inline-block';
    return new Promise(function (resolve) {
      button.onclick = function () {
        button.style.display = 'none';
        getElement('loadingSkip').style.display = 'none';
        resolve();
      };
    });
  }

  // 累計相機／AR 啟動失敗次數。AR 失敗需重新整理頁面才能重試，因此存在 sessionStorage；
  // 無法儲存時視為已重試過，避免使用者永遠無法略過
  function countFailure() {
    try {
      const count = Number(sessionStorage.getItem(FAILURE_KEY)) + 1;
      sessionStorage.setItem(FAILURE_KEY, count);
      return count;
    } catch (err) {
      return FAILURES_BEFORE_SKIP;
    }
  }

  function clearFailures() {
    try { sessionStorage.removeItem(FAILURE_KEY); } catch (err) { /* 無法使用時不需處理 */ }
  }

  // 顯示失敗原因與「重試」；重試後仍失敗才出現「略過 AR」
  function waitForStartRetry(message, err) {
    if (countFailure() >= FAILURES_BEFORE_SKIP) {
      const button = getElement('loadingSkip');
      button.style.display = 'inline-block';
      button.onclick = skip;
    }
    const code = (err && err.name !== 'Error' && err.name) || String((err && err.message) || err);
    return waitForTap(`${message}（代碼：${code}）`, '重試');
  }

  // 略過 AR，直接進入實驗（沒有相機畫面與試戴的手錶）
  function skip() {
    clearTimeout(_startTimer);
    getElement('loadingAction').style.display = 'none';
    getElement('loadingSkip').style.display = 'none';
    CameraStarter.release();
    start_without_ar();
  }

  async function startCamera() {
    await waitForTap('載入完成！請按「啟動相機」，並在跳出的視窗中選擇「允許」。', '啟動相機');
    while (true) {
      setStatus('正在啟動相機…');
      try {
        return await CameraStarter.start();
      } catch (err) {
        console.error('Camera start failed:', err);
        await waitForStartRetry(CameraStarter.getMessage(err), err);
      }
    }
  }

  // 全部檔案下載完成（失敗時只重新下載未完成的檔案）且相機啟動後，以相機的 video 元素 resolve
  async function run() {
    _assets = listAssets();
    const videoCacheReady = _assets.some(function (asset) { return asset.type === 'video'; })
      ? startVideoCache() : Promise.resolve();

    while (true) {
      setStatus('實驗內容載入中，請稍候…');
      const pending = _assets.filter(function (asset) { return !asset.isDone; });
      const results = await Promise.allSettled(pending.map(download));
      const failures = results.filter(function (result) { return result.status === 'rejected'; });
      if (failures.length === 0) break;
      results.forEach(function (result, i) {
        if (result.status === 'rejected') console.error('Preload failed:', pending[i].url, result.reason);
      });
      await waitForTap('載入失敗，請確認網路連線後再試一次。', '重新載入');
    }

    await videoCacheReady;
    const video = await startCamera();
    setStatus('正在啟動 AR…');
    _startTimer = setTimeout(function () { fail('AR_TIMEOUT'); }, START_TIMEOUT);
    return video;
  }

  // AR 或模型啟動失敗：函式庫無法重新啟動，重試時需重新整理頁面
  function fail(err) {
    if (_isFinished || _isFailed) return;
    _isFailed = true;
    clearTimeout(_startTimer);
    console.error('AR start failed:', err);
    CameraStarter.release();
    waitForStartRetry('AR 無法啟動。請關閉其他 App 或分頁後，再按「重試」。', err).then(function () {
      window.location.reload();
    });
  }

  // isARReady：略過 AR 進入時為 false
  function finish(isARReady) {
    if (_isFinished) return;
    _isFinished = true;
    clearTimeout(_startTimer);
    if (isARReady) clearFailures();
    setProgress(1);
    setStatus('載入完成');
    document.querySelector('.instructionsOK').disabled = false;
  }

  return {
    run: run,
    fail: fail,
    finish: finish,
    hasFailed: function () { return _isFailed; },
    getModel: function (url) { return _models[url]; }
  };
})();
