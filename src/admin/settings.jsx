import { h } from 'preact';
import { useState } from 'preact/hooks';
import { Icon } from '../shared/ui.jsx';
import { Btn, Modal, Switch } from './parts.jsx';
import { PairPanel, desktop } from './common.jsx';

export function Settings({ hub }) {
  const v = hub.view;
  const [name, setName] = useState(v.hub.name);
  const [confirm, setConfirm] = useState(false);
  const speeds = [[0.5, 'Calm'], [1, 'Normal'], [2, 'Busy'], [4, 'Rush hour']];
  return (
    <div>
      <div class="topbar">
        <div class="titles">
          <h1>Settings</h1>
          <div class="sub">This computer is the hub. Everything is stored locally; nothing is sent to the cloud.</div>
        </div>
      </div>
      <div class="grid cols-2">
        <div class="card">
          <div class="card-h"><Icon name="landmark" size={18} /><h3>Hub</h3></div>
          <div class="field">
            <label for="s-name">Name shown on phones</label>
            <div class="row">
              <input id="s-name" class="input" value={name} maxLength={48} onInput={(e) => setName(e.target.value)} />
              <Btn kind="dark" disabled={!name.trim() || name === v.hub.name} onClick={() => hub.call('updateSettings', { hubName: name }).then(() => hub.toast({ title: 'Hub renamed', icon: 'check' }))}>Save</Btn>
            </div>
            <span class="help">Usually the municipality or region that runs SideQuest.</span>
          </div>
        </div>

        <div class="card">
          <div class="card-h"><Icon name="activity" size={18} /><h3>Demo activity</h3><Switch on={v.settings.simulator} label="Demo activity" onChange={(on) => hub.call('updateSettings', { simulator: on })} /></div>
          <p class="muted small" style={{ marginTop: 0 }}>26 simulated students complete missions, send photos, walk for the team quest and redeem rewards, so the dashboard looks alive during a presentation. Real phones are always shown separately.</p>
          <div class="tabs">
            {speeds.map(([s, label]) => <button class={v.settings.simSpeed === s ? 'on' : ''} onClick={() => hub.call('updateSettings', { simSpeed: s, simulator: true })}>{label}</button>)}
          </div>
          <div style={{ marginTop: 12 }}><Btn small icon="play" onClick={() => hub.call('simTick')}>Simulate one event now</Btn></div>
        </div>

        <div class="card span-2">
          <div class="card-h"><Icon name="smartphone" size={18} /><h3>Connect phones</h3><span class="hint">Port {hub.network ? hub.network.port : '…'}</span></div>
          <PairPanel network={hub.network} />
        </div>

        <div class="card">
          <div class="card-h"><Icon name="shield-check" size={18} /><h3>Data & privacy</h3></div>
          <ul class="small muted" style={{ margin: 0, paddingLeft: 18 }}>
            <li>Stored per young person: first name, age, school, class, avatar and mission progress.</li>
            <li>Under-13s need a parent's approval before they can join missions.</li>
            <li>Photos are stored on this computer only and can be deleted with the account.</li>
            <li>Students can delete their own account from the app at any time.</li>
          </ul>
          {desktop ? <div style={{ marginTop: 14 }}><Btn small icon="folder-open" onClick={() => desktop.openDataFolder()}>Open data folder</Btn></div> : null}
        </div>

        <div class="card">
          <div class="card-h"><Icon name="rotate-ccw" size={18} /><h3>Reset demo</h3></div>
          <p class="muted small" style={{ marginTop: 0 }}>Reloads fresh missions, students and three weeks of history. Connected phones stay signed in but their progress is cleared.</p>
          <Btn kind="danger" icon="rotate-ccw" onClick={() => setConfirm(true)}>Reset demo data</Btn>
        </div>

        <div class="card span-2">
          <div class="card-h"><Icon name="info" size={18} /><h3>About this prototype</h3></div>
          <p class="muted small" style={{ margin: 0 }}>
            SideQuest Hub 1.0 · a working prototype for INFC75 Digital Innovation. Hosts (schools, libraries, clubs, gyms and the municipality) post missions;
            young people complete them in real life and earn sponsored rewards. Missions are verified by quiz, the phone's step sensor, QR check-in or photo approval.
          </p>
        </div>
      </div>
      {confirm ? (
        <Modal title="Reset all demo data?" onClose={() => setConfirm(false)}>
          <p class="muted" style={{ margin: 0 }}>Missions, rewards, simulated students and history go back to the starting seed. Missions you created are removed.</p>
          <div class="row" style={{ justifyContent: 'flex-end' }}>
            <Btn onClick={() => setConfirm(false)}>Cancel</Btn>
            <Btn kind="dark" icon="rotate-ccw" onClick={() => hub.call('resetDemo').then(() => setConfirm(false))}>Reset</Btn>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
