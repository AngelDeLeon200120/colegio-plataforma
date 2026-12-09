import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';

export function CredentialsDialog({ title, intro, rows, onClose }) {
  const [copied, setCopied] = useState(false);
  const text = rows.map(([label, value]) => `${label}: ${value}`).join('\n');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      footer={
        <Button variant="primary" onClick={onClose}>
          Ya los guardé
        </Button>
      }
    >
      <div className="space-y-4 text-sm">
        <p className="text-zinc-600">{intro}</p>
        <dl className="divide-y divide-zinc-200 rounded-lg bg-zinc-50 ring-1 ring-zinc-200">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-center gap-3 px-3 py-2">
              <dt className="w-28 shrink-0 text-xs text-zinc-500">{label}</dt>
              <dd className="min-w-0 flex-1 truncate font-mono font-semibold text-zinc-900 select-all">{value}</dd>
            </div>
          ))}
        </dl>
        <Button size="sm" onClick={copy}>
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? 'Copiados' : 'Copiar todo'}
        </Button>
        <p className="text-xs text-amber-700">La contraseña solo se muestra ahora. Si se pierde, restablécela desde este panel.</p>
      </div>
    </Dialog>
  );
}
