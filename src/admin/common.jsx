import { h } from 'preact';
import { useState } from 'preact/hooks';
import { QR } from '../shared/ui.jsx';
import { Btn } from './parts.jsx';

export const desktop = window.sqDesktop || null;

export function go(path) {
  location.hash = '#/' + path;
}

export function hubUrl(network, address) {
  if (!network) return null;
  const a = address || (network.addresses && network.addresses[0] && network.addresses[0].address);
  if (window.SQ_DEMO_NETWORK && window.SQ_DEMO_NETWORK.url) return window.SQ_DEMO_NETWORK.url;
  return a ? `http://${a}:${network.port}/app/` : null;
}

export function PairPanel({ network, compact }) {
  const [sel, setSel] = useState(null);
  const addresses = (network && network.addresses) || [];
  const address = sel || (addresses[0] && addresses[0].address);
  const url = hubUrl(network, address);
  return (
    <div class="pair">
      <div class="qrbox">{url ? <QR text={url} size={compact ? 150 : 190} label="QR code to connect a phone" /> : <div style={{ width: 150, height: 150 }} />}</div>
      <div class="stack" style={{ gap: 8 }}>
        <div class="lbl">Scan with the SideQuest app</div>
        {url ? <span class="url">{url}</span> : <span class="muted">{(network && network.note) || 'No network found. Connect this computer to Wi-Fi.'}</span>}
        {addresses.length > 1 && !compact ? (
          <select class="select" style={{ height: 36 }} value={address} onChange={(e) => setSel(e.target.value)} aria-label="Network address">
            {addresses.map((a) => <option value={a.address}>{a.address} · {a.name}{a.virtual ? ' (virtual)' : ''}</option>)}
          </select>
        ) : null}
        <ol class="steps-list">
          <li>Put the phone on the <b>same Wi-Fi</b> as this computer.</li>
          <li>Open SideQuest → <b>Scan hub code</b>, or tap <b>Find on Wi-Fi</b>.</li>
          <li>No app? Scan with the camera to open the web version.</li>
        </ol>
        {desktop && desktop.openPhone && !compact ? (
          <div><Btn small icon="smartphone" onClick={() => desktop.openPhone()}>Preview the phone app on this computer</Btn></div>
        ) : null}
      </div>
    </div>
  );
}
