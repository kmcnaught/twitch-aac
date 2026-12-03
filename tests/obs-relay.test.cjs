const test = require('node:test');
const assert = require('node:assert/strict');

test('relay forwards audio, ignores stale acknowledgments, and stops on disconnect', async () => {
  const { SpeechPair } = await import('../obs-relay/worker.mjs');
  const makeSocket = () => ({
    readyState: 1, messages: [], attachment: null,
    send(message) { this.messages.push(message); },
    serializeAttachment(value) { this.attachment = value; },
    deserializeAttachment() { return this.attachment; }
  });
  const listener = makeSocket();
  const speaker = makeSocket();
  const relay = new SpeechPair({
    getWebSockets: role => [role === 'listener' ? listener : speaker],
    getTags: socket => [socket === listener ? 'listener' : 'speaker']
  });
  const frame = new Uint8Array(18);
  frame.fill(0x12, 0, 16);
  relay.webSocketMessage(speaker, frame.buffer);
  assert.deepEqual(listener.messages, [frame.buffer]);
  relay.webSocketMessage(listener, `${'00'.repeat(16)}:played`);
  assert.deepEqual(speaker.messages, []);
  relay.webSocketMessage(listener, `${'12'.repeat(16)}:played`);
  assert.deepEqual(speaker.messages, ['played']);
  speaker.readyState = 3;
  relay.webSocketClose(speaker);
  assert.deepEqual(listener.messages, [frame.buffer, 'stop']);
});
