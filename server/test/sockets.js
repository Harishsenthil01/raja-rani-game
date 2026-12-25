// Connections for the tests. A test that fails leaves its connections open. They would try to connect again for ever,
// so the run would never end and never say what has failed. closeSockets() in a file's after() closes what is left.
import { io } from 'socket.io-client';

const open = new Set();
export function connect(...how) {
  const socket = io(...how);
  open.add(socket);
  return socket;
}
export function closeSockets() {
  for (const socket of open) socket.close();
  open.clear();
}
