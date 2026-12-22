import { Entry } from '@napi-rs/keyring';

// One entry in the system credential store (ADR-0007). A function, because creating it can fail without a keyring.
const entry = () => new Entry('drime-mcp', 'default');

export function saveToken(token: string): void {
  entry().setPassword(token);
  if (entry().getPassword() !== token) throw new Error('The credential store did not keep the token');
}

/** Credential store first, then DRIME_API_TOKEN (meant for CI only). */
export function loadToken(): string | undefined {
  try {
    const saved = entry().getPassword();
    if (saved) return saved;
  } catch {
    // No usable keyring on this system.
  }
  return process.env.DRIME_API_TOKEN || undefined;
}
