export function cronAllowed(secret: string | undefined, header: string | null) {
  return !!secret && secret.length >= 32 && header === "Bearer " + secret;
}
export function validDevice(ticket: any) {
  return (
    ticket?.kind === "device" &&
    /^[0-9a-f]{64}$/.test(ticket.generation) &&
    ticket.expires > Date.now()
  );
}
export function syncGuard(row: {
  id: number;
  auth_version: number;
  session_hash: string;
}) {
  return (
    "?id=eq." +
    row.id +
    "&auth_version=eq." +
    row.auth_version +
    "&session_hash=eq." +
    row.session_hash
  );
}
