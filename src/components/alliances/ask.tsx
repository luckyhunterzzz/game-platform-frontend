import { createRoot } from 'react-dom/client';
import { ShieldCheck } from 'lucide-react';

export function ask(ru: boolean, message: string, initial?: string, action?: string) {
  return new Promise<string | null>(resolve => {
    const dialog = document.createElement('dialog');
    dialog.dataset.warScroll = '';
    dialog.className = 'm-auto w-[min(92vw,28rem)] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-0 text-[var(--foreground)] shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm';
    dialog.setAttribute('aria-label', message);
    document.body.append(dialog);
    const root = createRoot(dialog);
    let value: string | null = null;
    dialog.onclose = () => { root.unmount(); dialog.remove(); resolve(value); };
    root.render(<form className="space-y-5 p-6" onSubmit={event => {
      event.preventDefault();
      value = initial === undefined ? 'ok' : String(new FormData(event.currentTarget).get('answer'));
      dialog.close();
    }}>
      <div className="flex items-center gap-2 text-sm font-bold text-[var(--accent-text)]"><ShieldCheck size={21}/>{ru ? 'Альянсовые войны' : 'Alliance wars'}</div>
      <p className="whitespace-pre-line [overflow-wrap:anywhere]">{message}</p>
      {initial !== undefined && <input name="answer" required autoComplete="off" defaultValue={initial} aria-label={message}
        ref={node => { if (node) { node.focus(); node.select(); } }}
        className="w-full rounded-xl border border-[var(--border)] bg-[var(--input-bg)] p-3 focus:border-blue-500" />}
      <div className="flex flex-wrap justify-end gap-3 text-sm font-semibold">
        <button type="button" className="rounded-xl border border-[var(--border)] px-4 py-2" onClick={() => dialog.close()}>{ru ? 'Отмена' : 'Cancel'}</button>
        <button className="rounded-xl bg-blue-600 px-4 py-2 text-white hover:bg-blue-500">{action ?? (ru ? 'Подтвердить' : 'Confirm')}</button>
      </div>
    </form>);
    dialog.showModal();
  });
}
