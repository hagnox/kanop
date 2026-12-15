// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Characters a terminal acts on instead of showing: C0 controls (ESC starts cursor moves, title changes and
 * OSC 52 clipboard writes), DEL, C1 controls (U+009B is a one-character CSI) and the bidi controls that reorder
 * what is displayed. Tab and line feed are left to the output formats that need them.
 */
const TERMINAL_CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

/** Not escaped by JSON.stringify, which already escapes the C0 range; U+2028/9 end lines in some viewers. */
const JSON_UNESCAPED_CONTROL = /[\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\u2028\u2029]/g;

const hex = (char: string, width: number) => char.charCodeAt(0).toString(16).padStart(width, '0');

/** Text for the terminal: every control shown as `\xNN` (or `\uNNNN`), CRLF read as a line feed. */
export function escapeControls(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(TERMINAL_CONTROL, (char) => (char.charCodeAt(0) < 0x100 ? `\\x${hex(char, 2)}` : `\\u${hex(char, 4)}`));
}

/** `JSON.stringify` output with the controls it leaves raw written as `\uNNNN`: the same JSON value. */
export function escapeJsonControls(json: string): string {
  return json.replace(JSON_UNESCAPED_CONTROL, (char) => `\\u${hex(char, 4)}`);
}
