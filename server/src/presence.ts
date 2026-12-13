// userId -> number of open sockets (a user can have several tabs/devices)
const connections = new Map<string, number>();

export const isOnline = (userId: string): boolean => (connections.get(String(userId)) ?? 0) > 0;

/** Returns true if this is the user's first connection (they just came online). */
export function addConnection(userId: string): boolean {
  const n = (connections.get(userId) ?? 0) + 1;
  connections.set(userId, n);
  return n === 1;
}

/** Returns true if this was the user's last connection (they just went offline). */
export function removeConnection(userId: string): boolean {
  const n = (connections.get(userId) ?? 1) - 1;
  if (n <= 0) {
    connections.delete(userId);
    return true;
  }
  connections.set(userId, n);
  return false;
}
