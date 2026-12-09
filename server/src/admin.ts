/**
 * Admin commands, run next to the server's data:
 *   node server/src/admin.ts reset-password <email>   → sets and prints a new random password
 *   (Docker: docker compose exec synapse node server/src/admin.ts reset-password <email>)
 */
import { generatePassword, printCredentials } from './bootstrap.ts';
import { all, get, parse, run as sqlRun } from './db.ts';
import { hashPassword } from './security.ts';

const [cmd, emailArg] = process.argv.slice(2);
if (cmd === 'reset-password' && emailArg) {
  const u = get('SELECT * FROM users WHERE email=?', emailArg.toLowerCase());
  if (!u) {
    console.error(`No user ${emailArg}. Users: ${all('SELECT email FROM users').map((r) => r.email).join(', ') || '(none)'}`);
    process.exit(1);
  }
  const password = generatePassword();
  sqlRun('UPDATE users SET password_hash=?, settings_json=? WHERE id=?', hashPassword(password), JSON.stringify({ ...parse(u.settings_json, {}), passwordGenerated: true }), u.id);
  printCredentials('Password reset', u.email, password, 'Sign in and change it in Settings.');
} else {
  console.log('Usage: node server/src/admin.ts reset-password <email>');
  process.exit(cmd ? 1 : 0);
}
