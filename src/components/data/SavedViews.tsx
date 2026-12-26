'use client';

import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import { BookmarkPlus, Trash2 } from 'lucide-react';
import Dialog from '@/components/ui/Dialog';
import { useAuth } from '@/providers/AuthProvider';
export interface ViewFilters {
  query: string;
  filter: string;
  sort: string;
}
interface SavedView extends ViewFilters {
  name: string;
}
export default function SavedViews({
  scope,
  current,
  onApply
}: {
  scope: string;
  current: ViewFilters;
  onApply: (view: ViewFilters) => void;
}) {
  const {
    user
  } = useAuth();
  const [views, setViews] = useState<SavedView[]>([]);
  const [selected, setSelected] = useState('');
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const key = `erp:views:${user?.id || 'guest'}:${scope}`;
  useEffect(() => {
    try {
      const value = JSON.parse(localStorage.getItem(key) || '[]');
      setViews(Array.isArray(value) ? value.filter(view => typeof view.name === 'string' && typeof view.query === 'string' && typeof view.filter === 'string' && typeof view.sort === 'string').slice(0, 10) : []);
    } catch {
      setViews([]);
    }
    setSelected('');
  }, [key]);
  useEffect(() => {
    const view = views.find(item => item.name === selected);
    if (view && (view.query !== current.query || view.filter !== current.filter || view.sort !== current.sort)) setSelected('');
  }, [current.query, current.filter, current.sort, selected, views]);
  const store = (next: SavedView[]) => {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setViews(next);
      return true;
    } catch {
      setError('This device could not save the view. Please free some browser storage and try again.');
      return false;
    }
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    const next = [...views.filter(view => view.name.toLowerCase() !== cleanName.toLowerCase()), {
      name: cleanName,
      ...current
    }].slice(-10);
    if (store(next)) {
      setSelected(cleanName);
      setOpen(false);
    }
  };
  return <div className="saved-views">
    <select aria-label="Saved views" value={selected} onChange={event => {
      const view = views.find(item => item.name === event.target.value);
      if (view) {
        setSelected(view.name);
        onApply(view);
      }
    }}><option value="">Saved views</option>{views.map(view => <option key={view.name} value={view.name}>{view.name}</option>)}</select>
    <button className="btn btn-sec" onClick={() => {
      setName(current.filter === 'All' ? '' : current.filter);
      setError('');
      setOpen(true);
    }}><BookmarkPlus size={15} />Save view</button>
    {selected && <button className="icon-button" aria-label="Delete saved view" title="Delete saved view" onClick={() => {
      if (store(views.filter(view => view.name !== selected))) setSelected('');
    }}><Trash2 size={15} /></button>}
    {open && <Dialog title="Save view" onClose={() => setOpen(false)}><form onSubmit={save}>{error && <p className="form-error" role="alert">{error}</p>}<label className="form-field">View name<input required maxLength={60} placeholder="e.g. Active customers" value={name} onChange={event => setName(event.target.value)} /></label><div className="dialog-footer"><button type="button" className="btn btn-sec" onClick={() => setOpen(false)}>Cancel</button><button className="btn btn-primary">Save view</button></div></form></Dialog>}
  </div>;
}
