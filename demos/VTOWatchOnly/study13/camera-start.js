/*
  study13 啟動相機：由使用者點按後呼叫 CameraStarter.start()，成功時回傳正在播放相機畫面的 video 元素，
  再交給 main.js 的 main(video) 使用（AR 函式庫不再自行開啟相機）。
  AR 函式庫自行開啟時，開始播放約 0.7 秒內沒有畫面就視為失敗，且無法重試、不提供原因，因此改由此處處理。
*/
const CameraStarter = (function () {
  const PERMISSION_TIMEOUT = 30000; // 等待使用者允許相機的時間（毫秒）
  const FRAME_TIMEOUT = 10000;      // 開始播放後等待第一個畫面的時間（毫秒）

  // 依序嘗試：先用與 AR 函式庫相近的條件，再放寬為任何相機
  const CONSTRAINTS = [
    { video: { facingMode: { ideal: 'user' }, width: { ideal: 800 }, height: { ideal: 600 } }, audio: false },
    { video: true, audio: false }
  ];

  let _video = null;
  let _isPlayBlocked = false; // 已取得相機，但瀏覽器不允許播放；下次點按時直接再播放

  function createError(name) {
    const err = new Error(name);
    err.name = name;
    return err;
  }

  function wait(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function stopStream(stream) {
    stream.getTracks().forEach(function (track) { track.stop(); });
  }

  function release() {
    if (_video && _video.srcObject) {
      stopStream(_video.srcObject);
      _video.srcObject = null;
    }
    _video = null;
    _isPlayBlocked = false;
  }

  // 逾時後才取得的相機會立即釋放，避免占用而影響重試
  function requestStream(constraints) {
    return new Promise(function (resolve, reject) {
      let isTimeout = false;
      const timer = setTimeout(function () {
        isTimeout = true;
        reject(createError('PermissionTimeout'));
      }, PERMISSION_TIMEOUT);
      navigator.mediaDevices.getUserMedia(constraints).then(function (stream) {
        clearTimeout(timer);
        if (isTimeout) stopStream(stream);
        else resolve(stream);
      }, function (err) {
        clearTimeout(timer);
        reject(err);
      });
    });
  }

  async function openCamera() {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      throw createError('NotSupported');
    }
    try {
      return await requestStream(CONSTRAINTS[0]);
    } catch (err) {
      // 使用者拒絕或沒有回應時，換條件再請求也沒有意義
      if (['NotAllowedError', 'SecurityError', 'PermissionTimeout'].includes(err.name)) throw err;
      console.warn('Camera failed, retry with basic constraints:', err);
      await wait(500);
      return requestStream(CONSTRAINTS[1]);
    }
  }

  function createVideo(stream) {
    const video = document.createElement('video');
    ['autoplay', 'playsinline', 'webkit-playsinline', 'muted'].forEach(function (name) {
      video.setAttribute(name, '');
    });
    video.muted = true;
    video.srcObject = stream;
    return video;
  }

  async function waitForFrame(video) {
    const deadline = Date.now() + FRAME_TIMEOUT;
    while (Date.now() < deadline) {
      if (video.readyState >= 2 && video.videoWidth > 0 && video.currentTime > 0) return;
      await wait(100);
    }
    throw createError('NoCameraFrame');
  }

  async function start() {
    if (!_isPlayBlocked) {
      release();
      _video = createVideo(await openCamera());
    }
    // 重試時此行在點按事件內同步執行，符合瀏覽器對播放的限制
    const playing = _video.play();
    // 部分瀏覽器的 play() 可能一直不回應，因此同時以是否有畫面判斷
    const blocked = new Promise(function (resolve, reject) {
      Promise.resolve(playing).catch(function (err) {
        reject(createError(err && err.name === 'NotAllowedError' ? 'PlayBlocked' : 'PlayFailed'));
      });
    });
    try {
      await Promise.race([waitForFrame(_video), blocked]);
    } catch (err) {
      if (err.name === 'PlayBlocked') _isPlayBlocked = true;
      else release();
      throw err;
    }
    _isPlayBlocked = false;
    return _video;
  }

  // LINE 內建瀏覽器的 User-Agent 含有「Line/版本號」
  function isLineBrowser() {
    return /\bLine\//i.test(navigator.userAgent || '');
  }

  function getMessage(err) {
    const name = err && err.name;
    if (isLineBrowser() && ['NotAllowedError', 'SecurityError', 'PermissionTimeout', 'NotSupported'].includes(name)) {
      return '請點選右下方三點改用瀏覽器開啟，謝謝';
    }
    switch (name) {
      case 'NotAllowedError':
      case 'SecurityError':
        return '相機權限未開啟。請在瀏覽器或手機「設定」中，允許此瀏覽器使用相機，再按「重試」。';
      case 'PermissionTimeout':
        return '尚未取得相機權限。請按「重試」，並在跳出的視窗中選擇「允許」。';
      case 'NotFoundError':
      case 'OverconstrainedError':
        return '找不到可使用的相機。請確認裝置有相機後，再按「重試」。';
      case 'NotReadableError':
      case 'AbortError':
        return '相機可能正被其他程式使用。請關閉其他使用相機的 App 或分頁，再按「重試」。';
      case 'NotSupported':
        return '此瀏覽器不支援相機。請改用 Safari 或 Chrome 開啟此頁面。';
      case 'PlayBlocked':
      case 'PlayFailed':
      case 'NoCameraFrame':
        return '相機已開啟，但沒有顯示畫面。請關閉低耗電模式後，再按「重試」。';
      default:
        return '相機無法啟動，請再按「重試」。';
    }
  }

  return { start: start, release: release, getMessage: getMessage };
})();
