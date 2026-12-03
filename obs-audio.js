document.documentElement.dataset.theme = localStorage.getItem('theme') || 'dark';

function relayUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new Error('Enter the relay’s HTTPS address with no path.');
  }
  return url.origin;
}

function listenForSpeech(relay, pair) {
  const endpoint = new URL('/listen', relay);
  endpoint.protocol = 'wss:';
  endpoint.searchParams.set('pair', pair);
  const audio = new Audio();
  let activeUrl;
  function stop() {
    audio.onended = audio.onerror = null;
    audio.pause();
    audio.removeAttribute('src');
    if (activeUrl) URL.revokeObjectURL(activeUrl);
    activeUrl = null;
  }
  function connect() {
    const socket = new WebSocket(endpoint);
    socket.binaryType = 'arraybuffer';
    socket.onclose = () => {
      stop();
      setTimeout(connect, 3000);
    };
    socket.onmessage = ({ data }) => {
      stop();
      if (!(data instanceof ArrayBuffer) || data.byteLength < 18) return;
      const header = new Uint8Array(data, 0, 17);
      const id = Array.from(header.subarray(0, 16), byte => byte.toString(16).padStart(2, '0')).join('');
      const url = URL.createObjectURL(new Blob([data.slice(17)], { type: 'audio/mpeg' }));
      activeUrl = url;
      function finish(result) {
        if (activeUrl !== url) return;
        stop();
        if (socket.readyState === WebSocket.OPEN) socket.send(`${id}:${result}`);
      }
      audio.src = url;
      audio.playbackRate = Math.min(1.2, Math.max(0.7, header[16] / 100));
      audio.preservesPitch = true;
      audio.onended = () => finish('played');
      audio.onerror = () => finish('failed');
      audio.play().catch(() => finish('failed'));
    };
  }
  connect();
}

function showSetup() {
  const get = id => document.getElementById(id);
  const relay = get('relay');
  const output = get('output');
  const source = get('source-url');
  const status = get('obs-status');
  const reset = get('reset-pair');
  get('obs-setup').hidden = false;
  relay.value = localStorage.getItem('obs_audio_relay') || '';
  output.value = localStorage.getItem('obs_audio_mode') || 'local';
  function render() {
    const address = localStorage.getItem('obs_audio_relay');
    const pair = localStorage.getItem('obs_audio_pairing');
    get('pairing').hidden = reset.hidden = !address || !pair;
    const url = new URL(location.pathname, location.origin);
    if (address && pair) url.hash = new URLSearchParams({ relay: address, pair });
    source.value = address && pair ? url.href : '';
  }
  function newPair() {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    localStorage.setItem('obs_audio_pairing', Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join(''));
  }
  get('obs-form').onsubmit = event => {
    event.preventDefault();
    try {
      const address = relay.value.trim() ? relayUrl(relay.value.trim()) : '';
      if (!address && output.value !== 'local') throw new Error('Enter the OBS relay address first.');
      if (address && !localStorage.getItem('obs_audio_pairing')) newPair();
      localStorage.setItem('obs_audio_relay', address);
      localStorage.setItem('obs_audio_mode', output.value);
      render();
      status.textContent = 'OBS audio settings saved.';
    } catch (error) {
      status.textContent = error.message;
    }
  };
  reset.onclick = () => {
    newPair();
    render();
    status.textContent = 'Pairing replaced. Update the Browser Source URL in OBS.';
  };
  get('copy-url').onclick = async () => {
    try {
      await navigator.clipboard.writeText(source.value);
      status.textContent = 'Browser Source URL copied.';
    } catch {
      source.select();
      status.textContent = 'The URL is selected. Copy it using your browser’s copy command.';
    }
  };
  render();
}

const pairing = new URLSearchParams(location.hash.slice(1));
const pair = pairing.get('pair');
if (pair && /^[a-f0-9]{64}$/.test(pair)) {
  document.documentElement.style.background = document.body.style.background = 'transparent';
  listenForSpeech(relayUrl(pairing.get('relay')), pair);
} else {
  showSetup();
}
