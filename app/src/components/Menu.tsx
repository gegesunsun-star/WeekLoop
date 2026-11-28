import { useEffect } from 'react';
import { useUI } from '../store/ui';
import { Icon, type IconName } from './Icons';

export function Menu() {
  const menu = useUI((s) => s.menu);
  const closeMenu = useUI((s) => s.closeMenu);

  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!t.closest('.menu-pop')) closeMenu();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenu();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [menu, closeMenu]);

  if (!menu) return null;

  const x = Math.min(menu.x, window.innerWidth - 252);
  const y = Math.min(menu.y, window.innerHeight - menu.items.length * 34 - 40);

  return (
    <div className="menu-pop in" style={{ left: x, top: y }}>
      {menu.items.map((it, i) => (
        <button
          key={i}
          className={`menu-item${it.danger ? ' danger' : ''}`}
          onClick={() => {
            closeMenu();
            it.action();
          }}
        >
          {it.icon && <Icon name={it.icon as IconName} size={15} />}
          {it.label}
        </button>
      ))}
    </div>
  );
}
