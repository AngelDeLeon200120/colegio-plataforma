import { createInterface } from 'node:readline';
import { pool } from '../src/config/database.js';
import { hashPassword } from '../src/core/security/password.js';
import { platformRepository } from '../src/modules/platform/platform.repository.js';

const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) });
const lines = rl[Symbol.asyncIterator]();
let hidden = false;
rl._writeToOutput = (text) => {
  if (!hidden) return rl.output.write(text);
  if (text.startsWith(rl.getPrompt())) rl.output.write(rl.getPrompt());
};

async function ask(question, { secret = false } = {}) {
  rl.setPrompt(question);
  rl.prompt();
  hidden = secret;
  const { value = '' } = await lines.next();
  hidden = false;
  if (secret) process.stdout.write('\n');
  return secret ? value : value.trim();
}

try {
  console.log('Crear cuenta de super admin de la plataforma\n');
  const firstName = await ask('Nombre: ');
  const lastName = await ask('Apellido: ');
  const email = (await ask('Correo: ')).toLowerCase();
  if (!firstName || !lastName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Nombre, apellido y un correo válido son obligatorios');
  if (await platformRepository.findAdminByEmail(email)) throw new Error('Ya existe un super admin con ese correo');

  const password = await ask('Contraseña (mínimo 12 caracteres, no se muestra): ', { secret: true });
  if (password.length < 12) throw new Error('La contraseña debe tener al menos 12 caracteres');
  const repeat = await ask('Repite la contraseña: ', { secret: true });
  if (repeat !== password) throw new Error('Las contraseñas no coinciden');

  await platformRepository.insertAdmin({ email, firstName, lastName, passwordHash: await hashPassword(password) });
  console.log(`\nListo: ${email} ya puede entrar en /plataforma`);
} catch (err) {
  console.error(`\nNo se creó la cuenta: ${err.message}`);
  process.exitCode = 1;
} finally {
  rl.close();
  await pool.end();
}
