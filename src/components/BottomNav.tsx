import React from 'react';
import { 
  Home, 
  Receipt, 
  Plus, 
  BarChart2,
  HandCoins
} from 'lucide-react';
import { AppTab } from '../types/finance';
import { triggerFeedback } from '../lib/haptics';
import './approved-shell.css';

interface BottomNavProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  onQuickAdd: () => void;
  pendingLendCount?: number;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onTabChange,
  onQuickAdd,
  pendingLendCount = 0,
}) => {
  return (
    <nav aria-label="Primary navigation" className="approved-bottom-nav md:hidden fixed bottom-0 left-0 right-0 z-40 safe-area-pb">
      <div className="flex items-center justify-between relative w-full max-w-md mx-auto h-14">
        {/* Tab 1: Dashboard */}
        <button
          type="button"
          onClick={() => {
            triggerFeedback('tap');
            onTabChange('dashboard');
          }}
          className={`flex-1 flex flex-col items-center justify-center h-full transition-all cursor-pointer ${
            activeTab === 'dashboard' ? 'text-[#116b4e] font-bold' : 'text-slate-400 hover:text-slate-700'
          }`}
          aria-current={activeTab === 'dashboard' ? 'page' : undefined}
        >
          <Home className={`w-5 h-5 ${activeTab === 'dashboard' ? 'stroke-[2.5]' : ''}`} />
          <span className="text-[10px] mt-0.5">Home</span>
        </button>

        {/* Tab 2: Transactions */}
        <button
          type="button"
          onClick={() => {
            triggerFeedback('tap');
            onTabChange('transactions');
          }}
          className={`flex-1 flex flex-col items-center justify-center h-full transition-all cursor-pointer ${
            activeTab === 'transactions' ? 'text-[#116b4e] font-bold' : 'text-slate-400 hover:text-slate-700'
          }`}
          aria-current={activeTab === 'transactions' ? 'page' : undefined}
        >
          <Receipt className={`w-5 h-5 ${activeTab === 'transactions' ? 'stroke-[2.5]' : ''}`} />
          <span className="text-[10px] mt-0.5">Records</span>
        </button>

        {/* Central Floating Action Button (+ Add) */}
        <div className="flex-1 flex items-center justify-center relative">
          <button
            type="button"
            onClick={() => {
              triggerFeedback('tap');
              onQuickAdd();
            }}
            className="approved-add w-12 h-12 -mt-5 rounded-full text-white flex items-center justify-center cursor-pointer border-2 border-white"
            aria-label="Add transaction"
          >
            <Plus className="w-6 h-6 stroke-[3]" />
          </button>
        </div>

        {/* Tab 3: Lend & Borrow */}
        <button
          type="button"
          onClick={() => {
            triggerFeedback('tap');
            onTabChange('lend');
          }}
          className={`flex-1 flex flex-col items-center justify-center h-full transition-all cursor-pointer relative ${
            activeTab === 'lend' ? 'text-[#116b4e] font-bold' : 'text-slate-400 hover:text-slate-700'
          }`}
          aria-current={activeTab === 'lend' ? 'page' : undefined}
        >
          <div className="relative">
            <HandCoins className={`w-5 h-5 ${activeTab === 'lend' ? 'stroke-[2.5]' : ''}`} />
            {pendingLendCount > 0 && (
              <span className="absolute -top-1 -right-2.5 bg-amber-500 text-white text-[9px] font-black min-w-[15px] h-[15px] px-0.5 rounded-full flex items-center justify-center shadow-xs">
                {pendingLendCount > 9 ? '9+' : pendingLendCount}
              </span>
            )}
          </div>
          <span className="text-[10px] mt-0.5">Lend/Borrow</span>
        </button>

        {/* Tab 4: Analytics */}
        <button
          type="button"
          onClick={() => {
            triggerFeedback('tap');
            onTabChange('analytics');
          }}
          className={`flex-1 flex flex-col items-center justify-center h-full transition-all cursor-pointer ${
            activeTab === 'analytics' ? 'text-[#116b4e] font-bold' : 'text-slate-400 hover:text-slate-700'
          }`}
          aria-current={activeTab === 'analytics' ? 'page' : undefined}
        >
          <BarChart2 className={`w-5 h-5 ${activeTab === 'analytics' ? 'stroke-[2.5]' : ''}`} />
          <span className="text-[10px] mt-0.5">Analytics</span>
        </button>
      </div>
    </nav>
  );
};
