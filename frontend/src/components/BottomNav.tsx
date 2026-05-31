import { NavLink } from 'react-router-dom';
import { Home, Clock, Settings } from 'lucide-react';

export default function BottomNav() {
  const navItems = [
    { path: '/', icon: Home, label: '首页' },
    { path: '/history', icon: Clock, label: '历史' },
    { path: '/settings', icon: Settings, label: '设置' },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur border-t border-ink-border/30 z-50">
      <div className="max-w-md mx-auto px-4">
        <div className="flex items-center justify-around py-2">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) => `
                flex flex-col items-center gap-1 px-4 py-2 rounded-lg
                transition-all duration-200 btn-press
                ${isActive
                  ? 'text-ink-red'
                  : 'text-ink-black/50 hover:text-ink-black/70'
                }
              `}
            >
              <item.icon className="w-5 h-5" />
              <span className="text-xs font-hand">{item.label}</span>
            </NavLink>
          ))}
        </div>
      </div>
    </nav>
  );
}
