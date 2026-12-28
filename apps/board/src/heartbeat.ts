import type ReconnectingWebSocket from 'partysocket/ws';

// The server closes a connection that stays silent for three minutes.
const PING_INTERVAL_MS = 30_000;

// A network that goes away closes nothing. A ping with no answer shows it, and the socket then connects again.
// Answers how to stop it.
export function startHeartbeat(socket: ReconnectingWebSocket): () => void {
  let hasAnswer = true;

  socket.addEventListener('message', () => {
    hasAnswer = true;
  });

  const pings = setInterval(() => {
    if (socket.readyState !== WebSocket.OPEN) {
      return;
    }

    if (hasAnswer) {
      hasAnswer = false;
      socket.send('ping');
    } else {
      hasAnswer = true;
      socket.reconnect();
    }
  }, PING_INTERVAL_MS);

  return () => {
    clearInterval(pings);
  };
}
