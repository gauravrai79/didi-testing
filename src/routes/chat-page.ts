export function renderTestPage(): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Didi Test Chat</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #ece5dd; color: #111; }
  .layout { display: grid; grid-template-columns: 280px 1fr; height: 100vh; }
  .sidebar { background: #f5f3ee; border-right: 1px solid #d8d3c4; overflow-y: auto; padding: 12px; }
  .sidebar h2 { margin: 4px 0 12px; font-size: 14px; text-transform: uppercase; color: #555; }
  .sidebar .session { font-size: 11px; color: #777; word-break: break-all; margin-bottom: 12px; }
  .scenario { padding: 8px 10px; margin: 4px 0; background: white; border-radius: 6px; cursor: pointer; border: 1px solid #e5e1d3; font-size: 13px; }
  .scenario:hover { background: #fafaf6; }
  .scenario .name { font-weight: 600; }
  .scenario .desc { color: #666; font-size: 11px; margin-top: 2px; }
  .scenario .steps { color: #888; font-size: 10px; margin-top: 4px; font-family: monospace; }
  .scenario.builtin { border-left: 3px solid #25d366; }
  .scenario.custom { border-left: 3px solid #6b8afd; }
  .add-form { background: white; border-radius: 6px; padding: 10px; margin-top: 12px; }
  .add-form input, .add-form textarea { width: 100%; padding: 6px; margin: 4px 0; border: 1px solid #ddd; border-radius: 4px; font-size: 12px; font-family: inherit; }
  .add-form button { width: 100%; padding: 8px; background: #25d366; color: white; border: none; border-radius: 4px; cursor: pointer; font-weight: 600; margin-top: 4px; }
  .reset-btn { width: 100%; padding: 8px; background: #d44; color: white; border: none; border-radius: 4px; cursor: pointer; margin-top: 12px; font-weight: 600; }
  .export-btn { width: 100%; padding: 8px; background: #555; color: white; border: none; border-radius: 4px; cursor: pointer; margin-top: 6px; }
  .chat { display: flex; flex-direction: column; height: 100vh; }
  .header { background: #075e54; color: white; padding: 12px 16px; font-weight: 600; }
  .header small { font-weight: normal; opacity: 0.8; margin-left: 8px; }
  .messages { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 6px; }
  .msg { max-width: 70%; padding: 8px 12px; border-radius: 8px; white-space: pre-wrap; word-wrap: break-word; font-size: 14px; line-height: 1.4; position: relative; }
  .msg.bot { background: white; align-self: flex-start; border-top-left-radius: 0; }
  .msg.user { background: #dcf8c6; align-self: flex-end; border-top-right-radius: 0; }
  .msg .time { font-size: 10px; color: #888; margin-top: 4px; }
  .msg .actions { display: flex; gap: 4px; margin-top: 6px; padding-top: 6px; border-top: 1px solid #eee; }
  .msg .actions button { padding: 2px 8px; font-size: 11px; border: 1px solid #ccc; background: white; border-radius: 4px; cursor: pointer; }
  .msg .actions button.ok { color: #2a8; }
  .msg .actions button.flag { color: #d44; }
  .msg .actions button.acted { background: #def; }
  .msg .note { width: 100%; padding: 4px; margin-top: 4px; font-size: 11px; border: 1px solid #ddd; border-radius: 4px; display: none; }
  .msg .note.show { display: block; }
  .composer { display: flex; padding: 12px; gap: 8px; background: #f0f0f0; border-top: 1px solid #ddd; }
  .composer input { flex: 1; padding: 10px; border: 1px solid #ccc; border-radius: 20px; font-size: 14px; }
  .composer button { padding: 10px 18px; background: #075e54; color: white; border: none; border-radius: 20px; cursor: pointer; font-weight: 600; }
  .composer button:disabled { opacity: 0.5; cursor: not-allowed; }
  .running { background: #fffbe6; padding: 8px; margin: 8px; border-radius: 4px; text-align: center; font-size: 12px; color: #666; }
</style>
</head>
<body>
<div class="layout">
  <div class="sidebar">
    <h2>Session</h2>
    <div class="session" id="sessionId"></div>
    <div style="font-size:12px;margin-bottom:8px"><b id="testerLabel"></b> · <a href="#" onclick="changeName(event)" style="color:#666">change</a></div>
    <button class="reset-btn" onclick="resetSession()">↺ Reset session</button>
    <button class="export-btn" onclick="exportFeedback()">⬇ Download my notes (optional)</button>

    <h2 style="margin-top:20px">Scenarios</h2>
    <div id="scenarios"></div>

    <div class="add-form">
      <input id="newName" placeholder="New scenario name" />
      <input id="newDesc" placeholder="Description (optional)" />
      <textarea id="newSteps" rows="3" placeholder="Steps (one per line)"></textarea>
      <button onclick="addScenario()">+ Add scenario</button>
    </div>
  </div>

  <div class="chat">
    <div class="header">Didi Test Chat <small id="status">connected</small></div>
    <div class="messages" id="messages"></div>
    <div class="composer">
      <input id="input" placeholder="Type a message..." onkeydown="if(event.key==='Enter')sendMessage()" />
      <button id="sendBtn" onclick="sendMessage()">Send</button>
    </div>
  </div>
</div>

<script>
const SESSION_KEY = 'didi-test-session';
const NAME_KEY = 'didi-test-tester-name';
let sessionId = localStorage.getItem(SESSION_KEY);
if (!sessionId) {
  sessionId = 'web:' + crypto.randomUUID();
  localStorage.setItem(SESSION_KEY, sessionId);
}
let testerName = localStorage.getItem(NAME_KEY);
if (!testerName) {
  testerName = (prompt('Welcome! Your name (so we can attribute your feedback):') || '').trim();
  if (testerName) localStorage.setItem(NAME_KEY, testerName);
}
document.getElementById('sessionId').textContent = sessionId;
document.getElementById('testerLabel').textContent = testerName || '(anonymous)';

function changeName(e) {
  e.preventDefault();
  const v = (prompt('Your name:', testerName || '') || '').trim();
  if (v) {
    testerName = v;
    localStorage.setItem(NAME_KEY, v);
    document.getElementById('testerLabel').textContent = v;
  }
}

let lastTimestamp = new Date(0).toISOString();
let isRunningScenario = false;

function escapeHtml(s) { return s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

function appendMessage(side, text, messageId, timestamp) {
  const div = document.createElement('div');
  div.className = 'msg ' + side;
  const t = timestamp ? new Date(timestamp).toLocaleTimeString() : new Date().toLocaleTimeString();
  let html = '<div>' + escapeHtml(text) + '</div><div class="time">' + t + '</div>';
  if (side === 'bot' && messageId) {
    html += '<div class="actions">' +
      '<button class="ok" data-id="' + messageId + '">👍 OK</button>' +
      '<button class="flag" data-id="' + messageId + '">🚩 Flag</button>' +
      '</div><textarea class="note" data-id="' + messageId + '" placeholder="optional note (then click 🚩 again)"></textarea>';
  }
  div.innerHTML = html;
  document.getElementById('messages').appendChild(div);
  document.getElementById('messages').scrollTop = document.getElementById('messages').scrollHeight;
  return div;
}

document.getElementById('messages').addEventListener('click', async (e) => {
  const btn = e.target;
  if (btn.tagName !== 'BUTTON' || !btn.dataset.id) return;
  const messageId = btn.dataset.id;
  const wrapper = btn.closest('.msg');
  const note = wrapper.querySelector('.note');
  if (btn.classList.contains('ok')) {
    await sendFeedback(messageId, 'ok', '');
    btn.classList.add('acted');
    btn.textContent = '✓ OK';
  } else if (btn.classList.contains('flag')) {
    if (!note.classList.contains('show')) {
      note.classList.add('show');
      note.focus();
      return;
    }
    await sendFeedback(messageId, 'flag', note.value);
    btn.classList.add('acted');
    btn.textContent = '✓ Flagged';
    note.disabled = true;
  }
});

async function sendFeedback(messageId, rating, note) {
  await fetch('/chat/feedback', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId, testerName, messageId, rating, note }),
  });
}

async function sendMessage() {
  const input = document.getElementById('input');
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  appendMessage('user', text);
  await fetch('/chat/send', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId, text }),
  });
}

async function poll() {
  try {
    const res = await fetch('/chat/poll?sessionId=' + encodeURIComponent(sessionId) + '&since=' + encodeURIComponent(lastTimestamp));
    const messages = await res.json();
    for (const m of messages) {
      appendMessage('bot', m.text, m.id, m.timestamp);
      lastTimestamp = m.timestamp;
    }
    document.getElementById('status').textContent = 'connected';
  } catch (e) {
    document.getElementById('status').textContent = 'reconnecting…';
  }
  setTimeout(poll, 2000);
}

async function loadScenarios() {
  const res = await fetch('/chat/scenarios');
  const list = await res.json();
  const container = document.getElementById('scenarios');
  container.innerHTML = '';
  for (const s of list) {
    const div = document.createElement('div');
    div.className = 'scenario ' + (s.builtin ? 'builtin' : 'custom');
    div.innerHTML =
      '<div class="name">' + escapeHtml(s.name) + '</div>' +
      (s.description ? '<div class="desc">' + escapeHtml(s.description) + '</div>' : '') +
      '<div class="steps">' + s.steps.map(escapeHtml).join(' → ') + '</div>';
    div.onclick = () => runScenario(s);
    container.appendChild(div);
  }
}

async function runScenario(s) {
  if (isRunningScenario) return;
  isRunningScenario = true;
  document.getElementById('sendBtn').disabled = true;
  for (const step of s.steps) {
    document.getElementById('input').value = step;
    await sendMessage();
    await new Promise(r => setTimeout(r, 2500));  // wait for bot reply between steps
  }
  isRunningScenario = false;
  document.getElementById('sendBtn').disabled = false;
}

async function addScenario() {
  const name = document.getElementById('newName').value.trim();
  const description = document.getElementById('newDesc').value.trim();
  const steps = document.getElementById('newSteps').value.split('\\n').map(s => s.trim()).filter(Boolean);
  if (!name || steps.length === 0) { alert('name and at least one step required'); return; }
  await fetch('/chat/scenarios', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, description, steps }),
  });
  document.getElementById('newName').value = '';
  document.getElementById('newDesc').value = '';
  document.getElementById('newSteps').value = '';
  loadScenarios();
}

async function resetSession() {
  if (!confirm('Reset this session? Wipes all data for this test user.')) return;
  await fetch('/chat/reset/' + encodeURIComponent(sessionId), { method: 'POST' });
  document.getElementById('messages').innerHTML = '';
  lastTimestamp = new Date(0).toISOString();
}

async function exportFeedback() {
  const res = await fetch('/chat/feedback/' + encodeURIComponent(sessionId));
  const data = await res.json();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'feedback-' + sessionId.replace('web:', '') + '.json';
  a.click();
}

loadScenarios();
poll();
</script>
</body>
</html>`;
}
