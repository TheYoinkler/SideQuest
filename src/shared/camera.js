// Camera helpers: live QR scanning (BarcodeDetector when available, jsQR otherwise),
// grabbing a still frame, and shrinking photos before they are sent to the hub.

import jsQR from 'jsqr';

export function cameraSupported() {
  return !!(typeof navigator !== 'undefined' && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) &&
    (typeof window === 'undefined' || window.isSecureContext !== false);
}

export async function openCamera(video, facingMode = 'environment') {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
    audio: false,
  });
  video.srcObject = stream;
  video.setAttribute('playsinline', '');
  video.muted = true;
  await video.play().catch(() => {});
  return stream;
}

export function stopStream(stream, video) {
  if (stream) stream.getTracks().forEach((t) => t.stop());
  if (video) video.srcObject = null;
}

export async function startScanner(video, onResult, facingMode = 'environment') {
  const stream = await openCamera(video, facingMode);
  let detector = null;
  if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
    try {
      const formats = await window.BarcodeDetector.getSupportedFormats();
      if (formats.includes('qr_code')) detector = new window.BarcodeDetector({ formats: ['qr_code'] });
    } catch (e) { detector = null; }
  }
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let stopped = false;
  let busy = false;
  let last = 0;
  const loop = async (t) => {
    if (stopped) return;
    if (!busy && t - last > 150 && video.readyState >= 2 && video.videoWidth) {
      last = t;
      busy = true;
      try {
        let text = null;
        if (detector) {
          const codes = await detector.detect(video);
          if (codes && codes.length) text = codes[0].rawValue;
        } else {
          const w = video.videoWidth, hgt = video.videoHeight;
          const scale = Math.min(1, 720 / Math.max(w, hgt));
          canvas.width = Math.round(w * scale);
          canvas.height = Math.round(hgt * scale);
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' });
          if (code && code.data) text = code.data;
        }
        if (text && !stopped) onResult(text);
      } catch (e) { /* keep scanning */ }
      busy = false;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return {
    stop() { stopped = true; stopStream(stream, video); },
  };
}

export function captureFrame(video, maxSize = 1280, quality = 0.82) {
  const w = video.videoWidth, hgt = video.videoHeight;
  const scale = Math.min(1, maxSize / Math.max(w, hgt));
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale);
  c.height = Math.round(hgt * scale);
  c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', quality);
}

export function compressImageFile(file, maxSize = 1280, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read that image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('That file is not an image we can read.'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * scale);
        c.height = Math.round(img.naturalHeight * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
