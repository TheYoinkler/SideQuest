import { h } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon, Avatar, HostMark, timeAgo, fmt, burstConfetti } from '../shared/ui.jsx';
import { cameraSupported, startScanner } from '../shared/camera.js';
import { Btn, Bar, Modal, UserCell } from './parts.jsx';

function Redeem({ hub }) {
  const [code, setCode] = useState('');
  const [found, setFound] = useState(null);
  const [err, setErr] = useState('');
  const [scanning, setScanning] = useState(false);
  const videoRef = useRef(null);
  const scanner = useRef(null);

  const lookup = async (c) => {
    const value = (c != null ? c : code).trim();
    if (!value) return;
    setErr('');
    setFound(null);
    try {
      const v = await hub.client.call('findVoucher', value);
      setFound(v);
      setCode(v.code);
    } catch (e) {
      setErr(e.message);
    }
  };
  const redeem = async () => {
    try {
      const v = await hub.call('redeemVoucher', found.code);
      setFound(v);
      burstConfetti();
      hub.toast({ title: 'Voucher redeemed', body: `${v.reward.title} for ${v.user ? v.user.name : 'student'}`, icon: 'ticket' });
    } catch (e) { /* toast shown */ }
  };

  useEffect(() => {
    if (!scanning) return undefined;
    let cancelled = false;
    startScanner(videoRef.current, (text) => {
      if (cancelled) return;
      cancelled = true;
      setScanning(false);
      lookup(text);
    }, 'user').then((s) => { scanner.current = s; if (cancelled) s.stop(); }).catch(() => {
      setScanning(false);
      setErr('Could not open the webcam. Type the code instead.');
    });
    return () => { cancelled = true; if (scanner.current) scanner.current.stop(); scanner.current = null; };
  }, [scanning]);

  return (
    <div class="card">
      <div class="card-h"><Icon name="scan-line" size={18} /><h3>Redeem a voucher</h3><span class="hint">For staff at the cinema, café, club or gym</span></div>
      <div class="redeem-box">
        <div class="stack">
          <form class="row" onSubmit={(e) => { e.preventDefault(); lookup(); }}>
            <input class="input mono" style={{ fontSize: 17, height: 48, textTransform: 'uppercase' }} value={code} placeholder="SQ-XXXX-XXXX" onInput={(e) => setCode(e.target.value)} aria-label="Voucher code" />
            <Btn kind="dark" type="submit" icon="search">Check</Btn>
            {cameraSupported() ? <Btn icon={scanning ? 'x' : 'camera'} onClick={() => setScanning(!scanning)}>{scanning ? 'Stop' : 'Scan'}</Btn> : null}
          </form>
          {scanning ? <video ref={videoRef} class="scan-video" muted playsInline aria-label="Webcam preview" /> : null}
          {err ? <div class="voucher-result used"><Icon name="circle-x" size={22} style={{ color: 'var(--bad)' }} /><div><b>Not valid</b><div class="small muted">{err}</div></div></div> : null}
          {found ? (
            <div class={'voucher-result ' + (found.status === 'redeemed' ? 'used' : 'ok')}>
              <HostMark host={found.reward.sponsor} size={46} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <b style={{ fontSize: 16 }}>{found.reward.title}</b>
                <div class="small muted">{found.reward.sponsor ? found.reward.sponsor.name : ''} · earned for “{found.missionTitle}”</div>
                <div class="row small" style={{ marginTop: 6, gap: 8 }}>
                  <Avatar user={found.user} size={22} /><span>{found.user ? `${found.user.name}, ${found.user.age}` : 'Deleted account'}</span>
                  <span class="faint">· issued {timeAgo(found.issuedAt)}</span>
                </div>
              </div>
              {found.status === 'redeemed' ? (
                <span class="chip" style={{ background: '#FFE3E8', color: 'var(--bad)' }}><Icon name="check-check" size={13} />Used {timeAgo(found.redeemedAt)}</span>
              ) : (
                <Btn kind="good" icon="check" onClick={redeem}>Mark as redeemed</Btn>
              )}
            </div>
          ) : null}
        </div>
        <div class="small muted" style={{ maxWidth: 260 }}>
          Students show the voucher in their SideQuest wallet. Type or scan the code, check the name, then mark it as used. Their phone updates instantly.
        </div>
      </div>
    </div>
  );
}

function NewReward({ hub, onClose }) {
  const sponsors = hub.view.hosts;
  const [d, setD] = useState({ title: '', sponsorId: (sponsors.find((x) => x.type === 'business') || sponsors[0]).id, detail: '', stock: 20, kind: 'treat' });
  const set = (p) => setD((x) => ({ ...x, ...p }));
  const save = async () => {
    try {
      await hub.call('createReward', d);
      hub.toast({ title: 'Reward added', body: 'Pick it when you create a mission.', icon: 'gift' });
      onClose();
    } catch (e) { /* toast shown */ }
  };
  return (
    <Modal title="New reward" onClose={onClose}>
      <div class="field"><label for="r-t">Reward</label><input id="r-t" class="input" value={d.title} placeholder="e.g. Free swim session" onInput={(e) => set({ title: e.target.value })} /></div>
      <div class="field"><label for="r-s">Sponsored by</label>
        <select id="r-s" class="select" value={d.sponsorId} onChange={(e) => set({ sponsorId: e.target.value })}>{sponsors.map((s) => <option value={s.id}>{s.name}</option>)}</select>
      </div>
      <div class="field"><label for="r-d">Details</label><input id="r-d" class="input" value={d.detail} placeholder="Any conditions, e.g. weekdays only" onInput={(e) => set({ detail: e.target.value })} /></div>
      <div class="field"><label for="r-n">How many</label><input id="r-n" class="input" type="number" min="0" value={d.stock} onInput={(e) => set({ stock: e.target.value })} /><span class="help">Leave empty for unlimited (e.g. school credits).</span></div>
      <div class="row" style={{ justifyContent: 'flex-end' }}><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" icon="plus" disabled={!d.title.trim()} onClick={save}>Add reward</Btn></div>
    </Modal>
  );
}

export function Rewards({ hub, now }) {
  const v = hub.view;
  const [adding, setAdding] = useState(false);
  return (
    <div>
      <div class="topbar">
        <div class="titles">
          <h1>Rewards</h1>
          <div class="sub">Perks sponsored by local businesses and partners. Vouchers are issued automatically when a mission is verified.</div>
        </div>
        <div class="actions"><Btn kind="primary" icon="plus" onClick={() => setAdding(true)}>New reward</Btn></div>
      </div>

      <Redeem hub={hub} />

      <div class="grid cols-3" style={{ marginTop: 18 }}>
        {v.rewards.map((r) => {
          const total = r.stock == null ? null : r.stock + r.issued;
          return (
            <div class="card rw">
              <div class="ticket" style={{ background: r.sponsor ? r.sponsor.color : '#12131F' }}>
                <div class="row" style={{ alignItems: 'flex-start' }}>
                  <div style={{ flex: 1 }}>
                    <div class="small" style={{ opacity: 0.85, fontWeight: 600 }}>{r.sponsor ? r.sponsor.name : ''}</div>
                    <div style={{ fontFamily: 'var(--display)', fontSize: 20, fontWeight: 700, lineHeight: 1.15, marginTop: 2 }}>{r.title}</div>
                  </div>
                  <Icon name="gift" size={22} />
                </div>
              </div>
              <div class="small muted">{r.detail}</div>
              <div>
                <div class="row small" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                  <span><b>{r.stock == null ? 'Unlimited' : fmt(r.stock) + ' left'}</b>{total ? <span class="faint"> of {fmt(total)}</span> : null}</span>
                  <span class="faint">{fmt(r.issued)} issued · {fmt(r.redeemed)} used</span>
                </div>
                <Bar value={total ? r.stock / total : 1} color={r.sponsor ? r.sponsor.color : undefined} height={6} />
              </div>
              {r.stock != null ? (
                <div class="row">
                  <Btn small icon="plus" onClick={() => hub.call('updateReward', r.id, { stock: r.stock + 10 })}>Add 10</Btn>
                  {r.stock === 0 ? <span class="chip pending">Out of stock</span> : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <div class="card flush" style={{ marginTop: 18 }}>
        <div class="card-h" style={{ padding: '18px 20px 0' }}><h3>Latest vouchers</h3></div>
        <table class="table">
          <thead><tr><th>Code</th><th>Reward</th><th>Young person</th><th>Issued</th><th>Status</th></tr></thead>
          <tbody>
            {v.vouchers.slice(0, 14).map((x) => (
              <tr style={{ cursor: 'default' }}>
                <td class="mono small">{x.code}</td>
                <td><span class="row" style={{ gap: 8 }}><HostMark host={x.reward && x.reward.sponsor} size={22} />{x.reward ? x.reward.title : ''}</span></td>
                <td><UserCell user={x.user} /></td>
                <td class="small muted">{timeAgo(x.issuedAt, now)}</td>
                <td>{x.status === 'redeemed' ? <span class="chip"><Icon name="check-check" size={13} />Used {timeAgo(x.redeemedAt, now)}</span> : <span class="chip live">Active</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {adding ? <NewReward hub={hub} onClose={() => setAdding(false)} /> : null}
    </div>
  );
}
