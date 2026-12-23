export type ErrorCode =
  | 'AUTH_MISSING'
  | 'AUTH_INVALID'
  | 'SCOPE_MISSING'
  | 'ROUTE_BLOCKED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'INVALID_PARAMS'
  | 'RATE_LIMITED'
  | 'UNCERTAIN'
  | 'SERVER_ERROR'
  | 'HTTP_ERROR'
  | 'BAD_INPUT'
  | 'LOCAL_PATH_DENIED'
  | 'PREFS_BROKEN'
  | 'TERMINAL_ONLY'
  | 'DECLINED'
  | 'AMBIGUOUS'
  | 'CONFLICT'
  | 'LOCAL_EXISTS'
  | 'LOCAL_ERROR'
  | 'NO_BROWSER'
  | 'WORKSPACE_LOCKED';

const HINTS: Record<ErrorCode, string> = {
  AUTH_MISSING: 'No token configured. The user must run `drime-mcp setup` in a terminal; never ask for the token in chat.',
  AUTH_INVALID: 'The token is wrong or was deleted. The user must run `drime-mcp setup` with a new token.',
  SCOPE_MISSING: 'The token lacks this permission. The user can create a token with it in the Drime settings.',
  ROUTE_BLOCKED: 'Restricted tokens cannot use this endpoint at all.',
  FORBIDDEN: 'This account has no right to do this to that item.',
  NOT_FOUND: 'Check the id (a number, not the hash) or look the item up again.',
  INVALID_PARAMS: 'Fix the fields listed in `fields` and call again.',
  RATE_LIMITED: 'Too many requests. Wait before calling again.',
  UNCERTAIN: 'The change may or may not have happened. Check the current state before repeating it.',
  SERVER_ERROR: 'Drime is not answering correctly right now. Try again later.',
  HTTP_ERROR: 'Unexpected answer from Drime.',
  BAD_INPUT: 'Fix the arguments and call again.',
  LOCAL_PATH_DENIED: 'Ask the user for another location. Do not try to reach this one in a different way.',
  PREFS_BROKEN: 'The user must fix or delete the preferences file; nothing is guessed, because it may restrict file access.',
  TERMINAL_ONLY: 'Only the user can change this, in a terminal: `drime-mcp prefs set <key> <value>`.',
  AMBIGUOUS: 'Several entries have this name. Ask the user which one, then use its id.',
  CONFLICT: 'The name is taken. Ask the user what to do: another name, or keep the existing one.',
  LOCAL_EXISTS: 'A local file with this name exists. Set overwrite: true only if the user agrees, or use another name.',
  LOCAL_ERROR: 'The local file or folder could not be used. Tell the user.',
  WORKSPACE_LOCKED: 'The user chose the workspaces that may be changed (writeWorkspaces in drime_prefs). Tell them what you wanted to do and where; only they can widen this. Do not try another way.',
  NO_BROWSER: 'Only the picture is missing: drime_page_read still shows the whole page as text. Tell the user.',
  DECLINED: 'Nobody said yes: the user refused, or this client could not show them the question. Nothing was changed. Say that; do not repeat the call unless they ask for it again.',
};

export class DrimeError extends Error {
  readonly code: ErrorCode;
  readonly http: number | undefined;
  /** Validation messages per field (422). */
  readonly fields: unknown;
  /** What the model should do now, when that is more specific than the hint of the code. */
  next?: string;
  /** The request was sent before and got no clear answer, so an earlier try may have worked. */
  retried?: boolean;

  constructor(code: ErrorCode, message: string, http?: number, fields?: unknown) {
    super(message);
    this.name = 'DrimeError';
    this.code = code;
    this.http = http;
    this.fields = fields;
  }

  /** What the model sees (PLAN §3.9). */
  toJSON() {
    return { code: this.code, http: this.http, drime: this.message, hint: HINTS[this.code], fields: this.fields };
  }
}

/** Maps a final (not retried) error answer; `body` must already be redacted. */
export function errorFromResponse(status: number, body: unknown): DrimeError {
  const { message, errors } = (body ?? {}) as { message?: unknown; errors?: unknown };
  const text = typeof message === 'string' && message ? message : `HTTP ${status}`;
  return new DrimeError(codeFor(status, text), text, status, errors);
}

function codeFor(status: number, message: string): ErrorCode {
  if (status === 401) return 'AUTH_INVALID';
  if (status === 403) {
    if (/missing the required scope/i.test(message)) return 'SCOPE_MISSING';
    if (/restricted API key/i.test(message)) return 'ROUTE_BLOCKED';
    return 'FORBIDDEN';
  }
  if (status === 404) return 'NOT_FOUND';
  if (status === 422) return 'INVALID_PARAMS';
  if (status === 429) return 'RATE_LIMITED';
  return status >= 500 ? 'SERVER_ERROR' : 'HTTP_ERROR';
}
