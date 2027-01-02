/*
  study13 準備階段：下載完此組別的所有檔案並啟動 AR 後，才能開始實驗。
  流程：run() 下載檔案（顯示轉圈圈）→ 使用者按「啟動相機」（camera-start.js）→ main(video) 啟動 AR 與模型 → finish()（由 main.js 的 hide_loading 呼叫）
  - 相機或 AR 啟動失敗時顯示原因與「重試」，需成功啟動才能開始實驗
  - 三款手錶模型：保留在記憶體，main.js 的 load_model 以 getModel() 取用，切換錶款不再下載
  - 影片（A、B、C、D 組）：存入 Cache Storage，播放時由 vto13-sw.js 提供
  - 其他（手部追蹤模型、環境光、評論、手錶描述）：先下載到瀏覽器快取
  任何檔案下載失敗時不會進入實驗，改顯示錯誤與「重新載入」按鈕。
*/
const AssetPreloader = (function () {
  const VIDEO_CACHE = 'study13-video'; // 需與 vto13-sw.js 相同
  const STALL_TIMEOUT = 30000;         // 超過此時間（毫秒）沒有收到任何資料即視為失敗

  const START_TIMEOUT = 45000;         // 相機就緒後，AR 超過此時間（毫秒）仍未啟動即視為失敗

  const _models = {};   // 模型網址 → ArrayBuffer
  let _assets = null;
  let _startTimer = null;
  let _isFailed = false;
  let _isFinished = false;

  function getElement(id) {
    return document.getElementById(id);
  }

  // 載入或啟動中顯示轉圈圈；等待使用者點按時隱藏
  function setSpinner(isVisible) {
    getElement('loadingSpinner').style.display = isVisible ? 'block' : 'none';
  }

  function setStatus(text) {
    getElement('loadingStatus').textContent = text;
  }

  function listAssets() {
    const group = new URLSearchParams(window.location.search).get('g');
    const assets = [];
    const add = function (type, urls) {
      new Set(urls).forEach(function (url) {
        assets.push({ type: type, url: url, isDone: false });
      });
    };
    add('model', Object.values(_settings.watchModelsMaterials));
    add('other', _settings.NNsPaths);
    add('other', ['assets/hotel_room_1k.hdr']);
    if (['A', 'B', 'C', 'D'].includes(group)) {
      add('video', Object.values(videoData[group]).map(getVideoUrl));
    }
    if (marqueeData.study13[group]) {
      add('other', Object.values(marqueeData.study13[group]));
      add('other', ['study13/study13_intro.json']);
    }
    return assets;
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
      const chunks = [];
      const reader = response.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        resetTimer();
        chunks.push(value);
      }
      const blob = new Blob(chunks);
      if (asset.type === 'model') {
        _models[asset.url] = await blob.arrayBuffer();
      } else if (asset.type === 'video') {
        await storeVideo(asset.url, blob);
      }
      asset.isDone = true;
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
    setSpinner(false);
    setStatus(message);
    const button = getElement('loadingAction');
    button.textContent = label;
    button.style.display = 'inline-block';
    return new Promise(function (resolve) {
      button.onclick = function () {
        button.style.display = 'none';
        setSpinner(true);
        resolve();
      };
    });
  }

  // 顯示失敗原因與「重試」
  function waitForStartRetry(message, err) {
    const code = (err && err.name !== 'Error' && err.name) || String((err && err.message) || err);
    return waitForTap(`${message}（代碼：${code}）`, '重試');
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

  function finish() {
    if (_isFinished) return;
    _isFinished = true;
    clearTimeout(_startTimer);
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
