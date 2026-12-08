import { h } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from '../../shared/ui.jsx';
import { cameraSupported, startScanner, openCamera, stopStream, captureFrame, compressImageFile } from '../../shared/camera.js';
import { native } from '../native.js';

// Full-screen QR scanner with a typed-code fallback.
export function ScannerView({ title, hint, onResult, onClose, manualLabel = 'Type the code instead', manualPlaceholder = 'ABC123', onManual }) {
  const video = useRef(null);
  const [err, setErr] = useState(cameraSupported() ? '' : 'nocam');
  const [manual, setManual] = useState(!cameraSupported());
  const [code, setCode] = useState('');
  const done = useRef(false);

  useEffect(() => {
    if (!cameraSupported()) return undefined;
    let scanner = null;
    let cancelled = false;
    startScanner(video.current, (text) => {
      if (done.current) return;
      done.current = true;
      native.vibrate(60);
      Promise.resolve(onResult(text)).catch(() => {}).finally(() => { setTimeout(() => { done.current = false; }, 1500); });
    }).then((s) => { scanner = s; if (cancelled) s.stop(); }).catch(() => { if (!cancelled) { setErr('denied'); setManual(true); } });
    return () => { cancelled = true; if (scanner) scanner.stop(); };
  }, []);

  const submit = (e) => {
    e.preventDefault();
    if (code.trim()) (onManual || onResult)(code.trim());
  };

  return (
    <div class="screen rise" style={{ background: '#000' }}>
      <div class="cam">
        {err ? null : <video ref={video} muted playsInline />}
        {err ? null : <div class="frame" />}
        <div class="cam-top">
          <button class="iconbtn" onClick={onClose} aria-label="Close"><Icon name="x" size={22} /></button>
          <b style={{ fontFamily: 'var(--display)', fontSize: 18 }}>{title}</b>
        </div>
        <div class="cam-bottom">
          {err ? (
            <div style={{ padding: '0 8px 8px', color: '#D6D8EA' }}>
              <Icon name="camera-off" size={36} />
              <p style={{ margin: '10px 0 0' }}>{err === 'denied' ? 'The camera is blocked. Allow camera access in Settings, or type the code below.' : 'Scanning needs the SideQuest app or a secure page. Type the code below instead.'}</p>
            </div>
          ) : <div style={{ color: '#E9EAF5', fontSize: 15, maxWidth: 300 }}>{hint}</div>}
          {manual ? (
            <form class="stack" style={{ width: '100%' }} onSubmit={submit}>
              <input class="input" style={{ textAlign: 'center', fontFamily: 'var(--display)', fontSize: 20, letterSpacing: '0.08em' }} value={code} placeholder={manualPlaceholder} onInput={(e) => setCode(e.target.value)} autoFocus aria-label="Code" />
              <button class="btn primary" type="submit" disabled={!code.trim()}>Continue</button>
            </form>
          ) : (
            <button class="btn small" style={{ background: 'rgba(255,255,255,.14)' }} onClick={() => setManual(true)}><Icon name="keyboard" size={18} />{manualLabel}</button>
          )}
        </div>
      </div>
    </div>
  );
}

// Photo proof: in-app camera when possible, otherwise the phone's own camera/gallery picker.
export function PhotoCapture({ onPhoto, onClose, prompt }) {
  const video = useRef(null);
  const stream = useRef(null);
  const [live, setLive] = useState(false);
  const [err, setErr] = useState('');
  const fileCam = useRef(null);
  const fileGal = useRef(null);

  useEffect(() => {
    if (!cameraSupported()) return undefined;
    let cancelled = false;
    openCamera(video.current, 'environment')
      .then((s) => { if (cancelled) stopStream(s); else { stream.current = s; setLive(true); } })
      .catch(() => setErr('The camera is blocked. Pick a photo from your gallery instead.'));
    return () => { cancelled = true; stopStream(stream.current, video.current); };
  }, []);

  const shoot = () => {
    if (!video.current || !video.current.videoWidth) return;
    native.vibrate(20);
    const url = captureFrame(video.current, 1280, 0.82);
    stopStream(stream.current, video.current);
    onPhoto(url);
  };
  const pickFile = async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    try { onPhoto(await compressImageFile(f)); } catch (x) { setErr(x.message); }
  };

  return (
    <div class="screen rise" style={{ background: '#000' }}>
      <div class="cam">
        {cameraSupported() && !err ? <video ref={video} muted playsInline /> : null}
        <div class="cam-top">
          <button class="iconbtn" onClick={onClose} aria-label="Close"><Icon name="x" size={22} /></button>
          <b style={{ fontFamily: 'var(--display)', fontSize: 18, flex: 1 }}>Photo proof</b>
        </div>
        <div class="cam-bottom">
          <div style={{ color: '#E9EAF5', fontSize: 15, maxWidth: 300 }}>{err || prompt}</div>
          <input ref={fileCam} type="file" accept="image/*" capture="environment" style={{ display: 'none' }} onChange={pickFile} />
          <input ref={fileGal} type="file" accept="image/*" style={{ display: 'none' }} onChange={pickFile} />
          {live ? (
            <div class="row" style={{ width: '100%', justifyContent: 'space-around' }}>
              <button class="iconbtn" style={{ background: 'rgba(255,255,255,.14)', width: 54, height: 54 }} onClick={() => fileGal.current.click()} aria-label="Choose from gallery"><Icon name="image" size={24} /></button>
              <button class="shutter" onClick={shoot} aria-label="Take photo" />
              <span style={{ width: 54 }} />
            </div>
          ) : (
            <div class="stack" style={{ width: '100%' }}>
              {!native.isApp ? <button class="btn primary" onClick={() => fileCam.current.click()}><Icon name="camera" size={20} />Take a photo</button> : null}
              <button class={'btn' + (native.isApp ? ' primary' : '')} onClick={() => fileGal.current.click()}><Icon name="image" size={20} />Choose from gallery</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
