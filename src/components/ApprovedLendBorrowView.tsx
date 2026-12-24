import { FormEvent, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, CalendarDays, ChevronDown, Plus, Search, SlidersHorizontal, X } from 'lucide-react';
import { LendItem, LendStatus, LendType } from '../types/finance';
import { formatCurrency, getLocalDateString } from '../lib/calculations';
import './approved-lend-borrow.css';

type Props = {
  items: LendItem[]; currency: string;
  onAddItem: (item: Omit<LendItem, 'id' | 'createdAt'>) => void;
  onToggleStatus: (id: string) => void; onDeleteItem: (id: string) => void;
};

const labelDate = (value: string, long = false) => new Date(`${value}T00:00:00`).toLocaleDateString('en-GB', long ? { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' } : { weekday: 'short', day: 'numeric', month: 'short' });

export function ApprovedLendBorrowView({ items, currency, onAddItem, onToggleStatus, onDeleteItem }: Props) {
  const [tab, setTab] = useState<'All' | 'Lent' | 'Borrowed' | 'Pending' | 'Settled'>('All');
  const [searchOpen, setSearchOpen] = useState(false); const [filterOpen, setFilterOpen] = useState(false);
  const [query, setQuery] = useState(''); const [status, setStatus] = useState<'all' | LendStatus>('all');
  const [selected, setSelected] = useState<LendItem | null>(null); const [formType, setFormType] = useState<LendType | null>(null);
  const [name, setName] = useState(''); const [amount, setAmount] = useState(''); const [note, setNote] = useState(''); const [date, setDate] = useState(getLocalDateString());
  const filtered = useMemo(() => items.filter(item => {
    const text = `${item.personName} ${item.thingsOrReason} ${item.amount}`.toLowerCase();
    return (tab === 'All' || tab === (item.type === 'lent' ? 'Lent' : 'Borrowed') || tab === (item.status === 'pending' ? 'Pending' : 'Settled')) &&
      (status === 'all' || item.status === status) && (!query || text.includes(query.toLowerCase()));
  }), [items, tab, status, query]);
  const lent = items.filter(item => item.type === 'lent' && item.status === 'pending').reduce((sum, item) => sum + item.amount, 0);
  const borrowed = items.filter(item => item.type === 'borrowed' && item.status === 'pending').reduce((sum, item) => sum + item.amount, 0);
  const add = (event: FormEvent) => { event.preventDefault(); const value = Number(amount); if (!formType || !name.trim() || !value) return; onAddItem({ personName: name.trim(), thingsOrReason: note.trim() || (formType === 'lent' ? 'Money lent' : 'Money borrowed'), amount: value, type: formType, status: 'pending', date }); setFormType(null); setName(''); setAmount(''); setNote(''); };
  return <section className="l7-react" aria-label="Lend and borrow">
    <div className="l7-period"><h2>Lend &amp; Borrow</h2><button aria-label="Custom date range"><span>Custom date</span><CalendarDays /><ChevronDown /></button></div>
    <section className="l7-panel l7-summary"><div><ArrowUpRight /><small>I Lent</small><strong>{formatCurrency(lent, currency)}</strong><button onClick={() => setFormType('lent')}><Plus /> Lend money</button></div><div><ArrowDownLeft /><small>I Borrowed</small><strong>{formatCurrency(borrowed, currency)}</strong><button onClick={() => setFormType('borrowed')}><Plus /> Borrow money</button></div></section>
    <section className="l7-panel l7-records"><header><h3>Lending records</h3><div><button aria-label="Search lending records" className={searchOpen ? 'on' : ''} onClick={() => setSearchOpen(value => !value)}><Search /></button><button aria-label="Filter lending records" className={filterOpen ? 'on' : ''} onClick={() => setFilterOpen(value => !value)}><SlidersHorizontal /></button></div></header>
      {searchOpen && <label className="l7-search"><Search /><input autoFocus value={query} onChange={event => setQuery(event.target.value)} placeholder="Search records" /><button onClick={() => setQuery('')} aria-label="Clear"><X /></button></label>}
      {filterOpen && <div className="l7-filter"><span>Status</span>{(['all', 'pending', 'settled'] as const).map(value => <button key={value} className={status === value ? 'on' : ''} onClick={() => setStatus(value)}>{value[0].toUpperCase() + value.slice(1)}</button>)}</div>}
      <nav>{(['All', 'Lent', 'Borrowed', 'Pending', 'Settled'] as const).map(value => <button key={value} onClick={() => setTab(value)} className={tab === value ? 'on' : ''}>{value}</button>)}</nav>
      {(['pending', 'settled'] as const).map(group => { const groupItems = filtered.filter(item => item.status === group); return groupItems.length ? <div key={group}><p className="l7-group">{group === 'pending' ? 'Pending' : 'Settled'}<span>{groupItems.length} records</span></p>{groupItems.map(item => <button className="l7-entry" onClick={() => setSelected(item)} key={item.id}><span className={item.type === 'lent' ? 'lent' : 'borrowed'}>{item.type === 'lent' ? <ArrowUpRight /> : <ArrowDownLeft />}</span><span><b>{item.personName || 'Lending record'}</b>{item.thingsOrReason && <small>{item.thingsOrReason}</small>}<small>{labelDate(item.date)}</small></span><span><strong>{formatCurrency(item.amount, currency)}</strong><small className={group === 'settled' ? 'settled' : ''}>{group === 'pending' ? 'Pending' : 'Settled'}</small></span></button>)}</div> : null; })}
      {!filtered.length && <p className="l7-empty">No matching records</p>}
    </section>
    {(selected || formType) && <div className="l7-veil" onClick={() => { setSelected(null); setFormType(null); }}><section className="l7-sheet" role="dialog" aria-modal="true" aria-label={formType ? 'Add lending record' : 'Lending details'} onClick={event => event.stopPropagation()}><i /><header><span /><h3>{formType ? (formType === 'lent' ? 'Lend money' : 'Borrow money') : 'Lending details'}</h3><button onClick={() => { setSelected(null); setFormType(null); }} aria-label="Close"><X /></button></header>{formType ? <form onSubmit={add}><label>Person name<input value={name} onChange={event => setName(event.target.value)} autoFocus required /></label><label>Amount<input type="number" min="1" value={amount} onChange={event => setAmount(event.target.value)} required /></label><label>Date<input type="date" value={date} onChange={event => setDate(event.target.value)} /></label><label>Note<input value={note} onChange={event => setNote(event.target.value)} /></label><button className="primary" type="submit">Save record</button></form> : selected && <><div className={`l7-hero ${selected.type}`}><span>{selected.type === 'lent' ? <ArrowUpRight /> : <ArrowDownLeft />}</span><b>{selected.personName}<small>{selected.thingsOrReason}</small></b><strong>{formatCurrency(selected.amount, currency)}</strong></div><dl><div><dt>Status</dt><dd>{selected.status === 'pending' ? 'Pending' : 'Settled'}</dd></div><div><dt>Date</dt><dd>{labelDate(selected.date, true)}</dd></div><div><dt>Outstanding</dt><dd>{formatCurrency(selected.amount, currency)}</dd></div><div><dt>Note</dt><dd>{selected.thingsOrReason || '—'}</dd></div></dl><footer><button className="primary" onClick={() => { onToggleStatus(selected.id); setSelected(null); }}>{selected.status === 'pending' ? 'Settle' : 'Reopen'}</button><button className="danger" onClick={() => { onDeleteItem(selected.id); setSelected(null); }}>Delete</button></footer></>}</section></div>}
  </section>;
}
