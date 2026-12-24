import { useMemo, useRef, useState } from 'react';
import { CalendarDays, Check, CreditCard, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { Transaction, FilterState } from '../types/finance';
import { formatCurrency, getLocalDateString, getPresetRange } from '../lib/calculations';
import { resolveCategoryIcon } from '../lib/icons';
import './approved-records.css';
import './approved-dialogs.css';

type Props = {
  transactions: Transaction[]; currency: string; filter: FilterState;
  onFilterChange: (filter: FilterState) => void; onEdit: (tx: Transaction) => void;
  onDelete: (tx: Transaction) => void; onBulkDelete: (ids: string[]) => void;
};

const localDate = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

export function ApprovedRecordsView({ transactions, currency, filter, onFilterChange, onEdit, onDelete, onBulkDelete }: Props) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [query, setQuery] = useState(filter.searchQuery || '');
  const [payment, setPayment] = useState<'All' | 'Cash' | 'Card'>(filter.paymentMethod === 'Cash' || filter.paymentMethod === 'Card' ? filter.paymentMethod : 'All');
  const [selected, setSelected] = useState<string[]>([]);
  const [detail, setDetail] = useState<Transaction | null>(null);
  const [confirmBulk, setConfirmBulk] = useState(false);
  const pressTimer = useRef<number | null>(null);

  const records = useMemo(() => transactions.filter((tx) => {
    const needle = query.trim().toLowerCase();
    const paymentMatch = payment === 'All' || tx.paymentMethod === payment;
    return paymentMatch && (!needle || [tx.category, tx.notes, tx.amount, tx.paymentMethod].join(' ').toLowerCase().includes(needle));
  }), [transactions, query, payment]);
  const expenses = selected.reduce((total, id) => total + (transactions.find(tx => tx.id === id)?.type === 'cash_added' ? 0 : (transactions.find(tx => tx.id === id)?.amount || 0)), 0);
  const income = selected.reduce((total, id) => total + (transactions.find(tx => tx.id === id)?.type === 'cash_added' ? (transactions.find(tx => tx.id === id)?.amount || 0) : 0), 0);

  const setPeriod = (type: 'all' | 'today' | 'week' | 'month') => {
    const dates = getPresetRange(type) || { startDate: '', endDate: '' };
    onFilterChange({ ...filter, type, ...dates, paymentMethod: payment, searchQuery: query });
  };
  const select = (id: string) => setSelected(value => value.includes(id) ? value.filter(item => item !== id) : [...value, id]);
  const hold = (id: string) => { if (!selected.length) pressTimer.current = window.setTimeout(() => setSelected([id]), 600); };
  const clearHold = () => { if (pressTimer.current) window.clearTimeout(pressTimer.current); pressTimer.current = null; };

  return <section className="m15-react" aria-label="Records">
    <div className="m15-card">
      <header className="m15-toolbar">
        {selected.length ? <><button onClick={() => setSelected([])}>Cancel</button><strong>{selected.length} selected</strong><button onClick={() => setSelected(records.map(tx => tx.id))}>Select all</button></> : <><h2>Records</h2><div><button aria-label="Search records" className={searchOpen ? 'on' : ''} onClick={() => setSearchOpen(value => !value)}><Search /></button><button aria-label="Filter records" className={filterOpen ? 'on' : ''} onClick={() => setFilterOpen(value => !value)}><SlidersHorizontal /></button></div></>}
      </header>
      {searchOpen && <label className="m15-search"><Search /><input autoFocus value={query} onChange={event => { setQuery(event.target.value); onFilterChange({ ...filter, searchQuery: event.target.value }); }} placeholder="Search records" /><button aria-label="Clear search" onClick={() => setQuery('')}><X /></button></label>}
      {filterOpen && <div className="m15-filter"><span>Payment method</span>{(['All', 'Cash', 'Card'] as const).map(value => <button key={value} className={payment === value ? 'on' : ''} onClick={() => { setPayment(value); onFilterChange({ ...filter, paymentMethod: value }); }}>{value}</button>)}</div>}
      <nav className="m15-periodtabs" aria-label="Record period">{(['all', 'today', 'week', 'month'] as const).map(value => <button key={value} className={filter.type === value ? 'on' : ''} onClick={() => setPeriod(value)}>{value === 'all' ? 'All' : value[0].toUpperCase() + value.slice(1)}</button>)}</nav>
      <div className="m15-list">{records.length ? records.map(tx => {
        const Icon = resolveCategoryIcon(tx.category); const isIncome = tx.type === 'cash_added'; const checked = selected.includes(tx.id);
        return <button className={`m15-record ${checked ? 'selected' : ''}`} key={tx.id} onPointerDown={() => hold(tx.id)} onPointerUp={clearHold} onPointerCancel={clearHold} onClick={() => selected.length ? select(tx.id) : setDetail(tx)}>
          {selected.length > 0 && <span className={`m15-circle ${checked ? 'checked' : ''}`}>{checked && <Check />}</span>}<span className={`m15-art ${isIncome ? 'income' : 'expense'}`}><Icon /></span><span className="m15-copy"><b>{tx.notes || tx.category}</b><small>{localDate(tx.date)} · {tx.time || '—'}</small></span><span className={isIncome ? 'income' : 'expense'}>{isIncome ? '+' : '−'} {formatCurrency(tx.amount, currency)}<small>{tx.paymentMethod}</small></span>
        </button>;
      }) : <p className="m15-empty">No matching records</p>}</div>
    </div>
    {selected.length > 0 && <footer className="m15-management"><div><span>Selected income<strong className="income">{formatCurrency(income, currency)}</strong></span><span>Selected expenses<strong>{formatCurrency(expenses, currency)}</strong></span></div><button onClick={() => setConfirmBulk(true)}><Trash2 /> Delete selected ({selected.length})</button></footer>}
    {detail && <div className="m15-veil" role="presentation" onClick={() => setDetail(null)}><section className="m15-sheet" role="dialog" aria-modal="true" aria-label="Transaction details" onClick={event => event.stopPropagation()}><i /><header><span /><h3>Transaction details</h3><button aria-label="Close" onClick={() => setDetail(null)}><X /></button></header><div className="m15-hero"><span className="m15-art expense">{(() => { const Icon = resolveCategoryIcon(detail.category); return <Icon />; })()}</span><b>{detail.notes || detail.category}<small>{detail.category}</small></b><strong className={detail.type === 'cash_added' ? 'income' : 'expense'}>{detail.type === 'cash_added' ? '+' : '−'} {formatCurrency(detail.amount, currency)}</strong></div><dl><div><dt>Category</dt><dd>{detail.category}</dd></div><div><dt>Payment method</dt><dd>{detail.paymentMethod}</dd></div><div><dt>Date</dt><dd>{new Date(`${detail.date}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}</dd></div><div><dt>Time</dt><dd>{detail.time || '—'}</dd></div></dl><footer><button className="edit" onClick={() => { setDetail(null); onEdit(detail); }}>Edit</button><button className="delete" onClick={() => { onDelete(detail); setDetail(null); }}>Delete</button></footer></section></div>}
    {confirmBulk && <div className="m15-veil" onClick={() => setConfirmBulk(false)}><section className="m15-confirm" role="dialog" aria-modal="true" aria-label="Confirm delete" onClick={event => event.stopPropagation()}><h3>Delete selected records?</h3><p>This removes {selected.length} selected record{selected.length === 1 ? '' : 's'} from this local workspace.</p><footer><button onClick={() => setConfirmBulk(false)}>Cancel</button><button className="delete" onClick={() => { onBulkDelete(selected); setSelected([]); setConfirmBulk(false); }}>Delete selected</button></footer></section></div>}
  </section>;
}
