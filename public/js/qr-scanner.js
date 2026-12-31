// Reads a learner's check-in QR with the camera (jsQR) and submits the check-in form.
(function () {
  var box = document.querySelector('[data-qr-scanner]');
  var form = document.querySelector('[data-qr-form]');
  if (!box || !form || !window.jsQR || !navigator.mediaDevices) return; // typing the code still works

  var button = box.querySelector('[data-qr-start]');
  var video = box.querySelector('[data-qr-video]');
  var status = box.querySelector('[data-qr-status]');
  var canvas = document.createElement('canvas');
  var context = canvas.getContext('2d', { willReadFrequently: true });
  var stream = null;
  var starting = false;
  box.hidden = false;

  function stop() {
    if (stream) stream.getTracks().forEach(function (track) { track.stop(); });
    stream = null;
    video.hidden = true;
    button.textContent = 'Scan QR with camera';
  }

  function tick() {
    if (!stream) return;
    if (video.readyState >= 2 && video.videoWidth) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      context.drawImage(video, 0, 0);
      var image = context.getImageData(0, 0, canvas.width, canvas.height);
      var result = window.jsQR(image.data, image.width, image.height);
      var code = result ? result.data.trim().toUpperCase() : '';
      if (/^[A-HJ-NP-Z2-9]{8}$/.test(code)) {
        stop();
        form.elements.code.value = code;
        status.textContent = 'QR read. Recording check-in…';
        form.requestSubmit();
        return;
      }
      if (code) status.textContent = 'This QR is not a check-in code.';
    }
    window.requestAnimationFrame(tick);
  }

  button.addEventListener('click', function () {
    if (stream) {
      stop();
      status.textContent = '';
      return;
    }
    if (starting) return;
    starting = true;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then(function (media) {
        stream = media;
        video.srcObject = media;
        video.hidden = false;
        button.textContent = 'Stop camera';
        status.textContent = 'Point the camera at the learner’s QR code.';
        return video.play();
      })
      .then(tick)
      .catch(function () {
        stop();
        status.textContent = 'The camera could not be opened. Allow camera access or type the code.';
      })
      .finally(function () { starting = false; });
  });

  window.addEventListener('pagehide', stop);
})();
