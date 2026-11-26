// Server-side validation. The browser checks the same rules, but never trust the browser.
exports.str = x => (typeof x === 'string' ? x.trim() : '');

exports.nameErr = n => (n.length < 2 || n.length > 80 ? 'Enter your full name.' : null);

exports.emailErr = e =>
  e.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? 'Enter a valid email address.' : null;

exports.passwordErr = p => {
  if (typeof p !== 'string' || p.length < 8 || !/[a-z]/.test(p) || !/[A-Z]/.test(p) || !/\d/.test(p))
    return 'Password does not meet the requirements.';
  if (Buffer.byteLength(p) > 72) return 'Password is too long (72 bytes at most).';
  return null;
};
