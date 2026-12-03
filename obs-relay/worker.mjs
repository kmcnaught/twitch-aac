export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pair = url.searchParams.get('pair');
    const origins = (env.ALLOWED_ORIGINS || '').split(',').map(value => value.trim());
    if (!request.headers.get('Origin') || !origins.includes(request.headers.get('Origin'))) {
      return new Response('Origin not allowed', { status: 403 });
    }
    if (!['/speech', '/listen'].includes(url.pathname) || !/^[a-f0-9]{64}$/.test(pair || '')) {
      return new Response('Invalid pairing', { status: 400 });
    }
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('WebSocket required', { status: 426 });
    }
    return env.PAIRS.get(env.PAIRS.idFromName(pair)).fetch(request);
  }
};

export class SpeechPair {
  constructor(state) {
    this.state = state;
  }

  async fetch(request) {
    const listening = new URL(request.url).pathname === '/listen';
    const listener = this.active('listener');
    if (listening ? listener : !listener) {
      return new Response('OBS listener unavailable', { status: 409 });
    }
    const [client, server] = Object.values(new WebSocketPair());
    if (!listening) {
      const speaker = this.active('speaker');
      speaker?.close(1000, 'Speech replaced');
      if (speaker) listener.send('stop');
    }
    this.state.acceptWebSocket(server, [listening ? 'listener' : 'speaker']);
    return new Response(null, { status: 101, webSocket: client });
  }

  active(role) {
    return this.state.getWebSockets(role).find(socket => socket.readyState === 1);
  }

  webSocketMessage(socket, message) {
    const listener = this.active('listener');
    const speaker = this.active('speaker');
    if (socket === listener) {
      const reply = typeof message === 'string' && /^([a-f0-9]{32}):(played|failed)$/.exec(message);
      if (speaker && reply && reply[1] === speaker.deserializeAttachment()) speaker.send(reply[2]);
    } else if (socket === speaker) {
      if (socket.deserializeAttachment() || !(message instanceof ArrayBuffer) || message.byteLength < 18 || message.byteLength > 2_000_000 || !listener) {
        socket.close(1008, 'Invalid or unavailable audio');
        return;
      }
      const id = Array.from(new Uint8Array(message, 0, 16), byte => byte.toString(16).padStart(2, '0')).join('');
      socket.serializeAttachment(id);
      listener.send(message);
    }
  }

  webSocketClose(socket) {
    if (this.state.getTags(socket).includes('listener')) this.active('speaker')?.close(1000, 'OBS disconnected');
    else if (!this.active('speaker')) this.active('listener')?.send('stop');
  }

  webSocketError(socket) {
    this.webSocketClose(socket);
  }
}
