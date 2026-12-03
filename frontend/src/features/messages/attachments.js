import { formatBytes } from '@/lib/format';
import { ACCEPTED_EXTENSIONS, MAX_FILES, MAX_FILE_BYTES } from '@/features/homework/model';

export const ACCEPT = ACCEPTED_EXTENSIONS.map((extension) => `.${extension}`).join(',');

const extensionOf = (name) => name.toLowerCase().split('.').pop();

export function checkMessageFiles(current, incoming) {
  const accepted = [];
  let problem = null;
  for (const file of incoming) {
    if (current.length + accepted.length >= MAX_FILES) {
      problem = `Máximo ${MAX_FILES} archivos por mensaje.`;
      break;
    }
    if (!ACCEPTED_EXTENSIONS.includes(extensionOf(file.name)))
      problem = `«${file.name}» no es un formato permitido (PDF, imágenes, Word, Excel, PowerPoint o ZIP).`;
    else if (file.size > MAX_FILE_BYTES) problem = `«${file.name}» pesa ${formatBytes(file.size)}; el máximo es ${formatBytes(MAX_FILE_BYTES)}.`;
    else accepted.push(file);
  }
  return { accepted, problem };
}
