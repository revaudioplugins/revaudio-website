/* Dev only (walk-deck.ts loads it under import.meta.env.DEV; the build never sees it):
   a small switch in the page's lower-left corner to flip the pile between today's motion
   and the candidates A, B and C in place, at the same scroll position. The pick is kept
   in the address (?deal=a), so a reload stays on it. Keys 0-3 switch too. */
type Deck = { names: string[]; get: () => string; set: (name: string) => void; isOn: () => boolean };

const LABELS: Record<string, string> = {
  today: 'Today',
  a: 'A · Clean slide',
  b: 'B · Toss and land',
  c: 'C · Heavy hand',
};

export function mountDealSwitch(): void {
  const deck = (window as unknown as { __deck?: Deck }).__deck;
  if (!deck || document.getElementById('deal-switch')) return;
  const box = document.createElement('div');
  box.id = 'deal-switch';
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'Pile motion (dev only)');
  box.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2147483000;display:flex;gap:4px;align-items:center;padding:6px 8px;border-radius:10px;background:rgba(12,10,8,.86);border:1px solid rgba(232,200,120,.45);font:600 12px/1 ui-monospace,Menlo,monospace;color:#e8dcc0;box-shadow:0 6px 18px rgba(0,0,0,.45)';
  const title = document.createElement('span');
  title.textContent = 'DEAL';
  title.style.cssText = 'opacity:.6;margin-right:4px;letter-spacing:.12em';
  box.append(title);
  const buttons = deck.names.map((name, k) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = `${k} ${LABELS[name] ?? name}`;
    b.dataset.deal = name;
    b.style.cssText = 'all:unset;cursor:pointer;padding:6px 9px;border-radius:7px;white-space:nowrap';
    b.addEventListener('click', () => pick(name));
    box.append(b);
    return b;
  });
  const paint = (): void => {
    const cur = deck.get();
    for (const b of buttons) {
      const on = b.dataset.deal === cur;
      b.style.background = on ? '#e8c878' : 'transparent';
      b.style.color = on ? '#1a1408' : '#e8dcc0';
      b.setAttribute('aria-pressed', String(on));
    }
    box.style.display = deck.isOn() ? 'flex' : 'none';
  };
  const pick = (name: string): void => {
    deck.set(name);
    const url = new URL(location.href);
    if (name === 'today') url.searchParams.delete('deal');
    else url.searchParams.set('deal', name);
    history.replaceState(history.state, '', url);
    paint();
  };
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.closest?.('input,textarea,[contenteditable]')) return;
    const name = deck.names[Number(e.key)];
    if (name) pick(name);
  });
  addEventListener('resize', paint);
  document.body.append(box);
  paint();
}
