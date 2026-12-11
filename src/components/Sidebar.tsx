import React from 'react';
import { 
  LayoutDashboard, 
  Wind, 
  Globe2,
  Flame, 
  CloudSun, 
  Cpu, 
  BarChart3, 
  GitBranch, 
  ChevronLeft, 
  ChevronRight,
  ShieldCheck
} from 'lucide-react';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  collapsed: boolean;
  setCollapsed: (val: boolean) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  collapsed,
  setCollapsed,
}) => {
  const menuItems = [
    { id: 'landing', label: '3D Earth Home', icon: Globe2, badge: '3D' },
    { id: 'overview', label: 'Overview', icon: LayoutDashboard, badge: 'Live' },
    { id: 'air-quality', label: 'Air Quality', icon: Wind },
    { id: 'sources', label: 'Fire & Sources', icon: Flame },
    { id: 'meteorology', label: 'Meteorology', icon: CloudSun },
    { id: 'forecast', label: 'AI Prediction', icon: Cpu, badge: 'LSTM/CNN' },
    { id: 'analytics', label: 'Ground Stations', icon: BarChart3 },
    { id: 'pipeline', label: 'Model Pipeline', icon: GitBranch },
  ];

  return (
    <aside
      className={`hidden lg:flex bg-slate-950 text-slate-300 border-r border-slate-800 transition-all duration-300 flex-col justify-between shrink-0 z-30 ${
        collapsed ? 'w-16' : 'w-64'
      }`}
    >
      {/* Top Branding / Section */}
      <div>
        <div className="h-16 flex items-center justify-between px-3.5 border-b border-slate-800">
          {!collapsed && (
            <div className="flex items-center space-x-2">
              <div className="w-2.5 h-2.5 rounded-full bg-sky-400 ring-4 ring-sky-500/20"></div>
              <span className="text-xs font-mono font-semibold tracking-wider text-slate-100 uppercase">
                Navigation
              </span>
            </div>
          )}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-900 transition-colors ml-auto"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* Navigation list */}
        <nav className="p-2.5 space-y-1">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center rounded-xl px-3.5 py-3 text-sm font-medium transition-all group relative ${
                  isActive
                    ? 'bg-sky-500/15 text-sky-300 font-semibold border border-sky-500/40 shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 transition-transform ${isActive ? 'text-sky-400' : 'text-slate-400 group-hover:text-white group-hover:scale-110'}`} />
                
                {!collapsed && (
                  <span className="ml-3 truncate tracking-wide">{item.label}</span>
                )}

                {!collapsed && item.badge && (
                  <span className={`ml-auto text-[10px] font-mono px-1.5 py-0.5 rounded ${
                    isActive 
                      ? 'bg-sky-950 text-sky-300 border border-sky-700/60' 
                      : 'bg-slate-900 text-slate-300 border border-slate-800'
                  }`}>
                    {item.badge}
                  </span>
                )}

                {/* Tooltip on collapsed hover */}
                {collapsed && (
                  <div className="absolute left-full ml-2 px-2.5 py-1 bg-slate-900 text-white text-xs font-medium rounded-md shadow-lg border border-slate-700 whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50">
                    {item.label}
                  </div>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom info section */}
      <div className="p-3 border-t border-slate-800 space-y-2">
        {!collapsed && (
          <div className="bg-slate-900 p-3 rounded-xl border border-slate-800 space-y-1.5">
            <div className="flex items-center space-x-1.5 text-xs font-mono text-sky-400 font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Global Telemetry Ready</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-tight">
              Open-Meteo, ERA5 &amp; TensorFlow LSTM/CNN pipeline.
            </p>
          </div>
        )}

        <div className="flex items-center justify-between text-xs text-slate-400 px-1 font-mono">
          {!collapsed && <span>AeroTwin AI</span>}
          <span className="text-[10px] bg-slate-900 px-1.5 py-0.5 rounded text-slate-300">INDIA</span>
        </div>
      </div>
    </aside>
  );
};
