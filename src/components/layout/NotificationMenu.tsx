'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck, ChevronRight } from 'lucide-react';
import { useAuth } from '@/providers/AuthProvider';
type Notice = {
  id: number;
  message: string;
  link?: string;
  is_read: boolean | number | null;
  created_at?: string;
};
const timeAgo = (value: string) => {
  const minutes = Math.round((Date.now() - new Date(/Z$|[+-]\d\d:?\d\d$/.test(value) ? value : `${value.replace(' ', 'T')}Z`).getTime()) / 60000);
  return minutes < 1 ? 'Just now' : minutes < 60 ? `${minutes} min ago` : minutes < 1440 ? `${Math.round(minutes / 60)} h ago` : `${Math.round(minutes / 1440)} d ago`;
};
export default function NotificationMenu() {
  const {
    user
  } = useAuth();
  const router = useRouter();
  const [notifications, setNotifications] = useState<Notice[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [error, setError] = useState('');
  const dropdown = useRef<HTMLDivElement>(null);
  const bell = useRef<HTMLButtonElement>(null);
  const load = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch('/api/notifications');
      if (res.ok) setNotifications(await res.json());
    } catch {}
  }, [user]);
  const unread = notifications.filter(item => !item.is_read);
  const markRead = async (item?: Notice) => {
    setError('');
    try {
      const response = await fetch(item ? `/api/notifications/${item.id}/read` : '/api/notifications/read-all', {
        method: 'PATCH'
      });
      if (!response.ok) throw new Error();
      setNotifications(previous => previous.map(n => !item || n.id === item.id ? {
        ...n,
        is_read: 1
      } : n));
      if (item) {
        setNotificationsOpen(false);
        router.push(item.link?.startsWith('/') && !item.link.startsWith('//') ? item.link : '/dashboard');
      }
    } catch {
      setError('Could not update notifications. Please try again.');
    }
  };
  useEffect(() => {
    load();
    const interval = setInterval(() => document.hidden || load(), 45000);
    const outside = (event: MouseEvent) => {
      if (!dropdown.current?.contains(event.target as Node) && !bell.current?.contains(event.target as Node)) setNotificationsOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNotificationsOpen(false);
    };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', key);
    return () => {
      clearInterval(interval);
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', key);
    };
  }, [load]);
  return <div className="notification-anchor"><button ref={bell} className="icon-button notification-bell" aria-label={`Notifications, ${unread.length} unread`} aria-expanded={notificationsOpen} onClick={() => {
      setNotificationsOpen(open => !open);
      load();
    }}><Bell size={19} />{unread.length > 0 && <span className="notification-dot" />}</button>{notificationsOpen && <div ref={dropdown} className="notification-panel"><div className="panel-title"><h3>Notifications <span className="count-pill">{unread.length}</span></h3><button className="icon-button" onClick={() => markRead()} aria-label="Mark all as read" title="Mark all as read"><CheckCheck size={18} /></button></div>{error && <p role="alert" className="form-error">{error}</p>}<div className="notification-list">{notifications.length ? notifications.map(item => <button key={item.id} className={`notification-item${!item.is_read ? ' unread' : ''}`} onClick={() => markRead(item)}><span className="notification-item-icon"><Bell size={16} /></span><span>{item.message}{item.created_at && <small>{timeAgo(item.created_at)}</small>}</span><ChevronRight size={14} /></button>) : <div className="empty-state"><CheckCheck size={28} /><strong>You’re all caught up</strong><p>New updates will appear here.</p></div>}</div></div>}</div>;
}
