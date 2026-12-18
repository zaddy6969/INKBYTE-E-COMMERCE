'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, Heart, UserRound, X, MailCheck } from 'lucide-react';
import type { User } from 'firebase/auth';
import business from '@/lib/business.json';
import { findProduct } from '@/lib/catalogue';

type Mode = 'signin' | 'register' | 'resend' | 'reset';
const labels = { signin: 'Sign in', register: 'Create account', reset: 'Send reset link', resend: 'Resend verification' };
const marker = 'inkbyte-account-session';
const empty = {saved: [] as string[], quotes: [] as string[]};
const load = () => import('@/lib/customer');
function errorMessage(error: unknown, mode: Mode) {
  switch ((error as {code?:string})?.code) {
    case 'auth/too-many-requests': return 'Too many attempts. Please wait before trying again.';
    case 'auth/network-request-failed': return 'Check your internet connection and try again.';
    case 'auth/invalid-email': return 'Enter a valid email address.';
    case 'auth/weak-password': return 'Choose a stronger password with at least 8 characters.';
    case 'auth/email-already-in-use': return 'Try signing in or resetting your password.';
    case 'auth/invalid-credential': case 'auth/user-not-found': case 'auth/wrong-password':
      return mode === 'register' ? 'Try signing in or resetting your password.' : 'Check your email and password, or reset your password.';
    default: return 'Couldn’t complete this step. Try again or contact ' + business.email + '.';
  }
}

export default function Account() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [user,setUser] = useState<User|null>(null);
  const [items,setItems] = useState(empty);
  const [online,setOnline] = useState(false);
  const [syncError,setSyncError] = useState(false);
  const [mode,setMode] = useState<Mode>('signin');
  const [email,setEmail] = useState('');
  const [busy,setBusy] = useState(false);
  const [show,setShow] = useState(false);
  const [notice,setNotice] = useState('');
  const [error,setError] = useState('');
  const [retry,setRetry] = useState(0);
  const [waiting,setWaiting] = useState(false);

  function switchMode(next: Mode, message = '') {
    setMode(next); setShow(false); setError(''); setNotice(message);
    if (dialog.current) dialog.current.querySelector('form')?.reset();
  }
  function start() {
    dialog.current?.showModal();
    dialog.current?.querySelector('input')?.focus();
  }
  function enter(customer: User | null) {
    setItems(empty); setUser(customer); setEmail(''); setOnline(false); setSyncError(false);
    try {
      if (customer) sessionStorage.setItem(marker,customer.uid);
      else sessionStorage.removeItem(marker);
    } catch { /* In-memory sessions still work. */ }
  }
  useEffect(() => {
    // A previous page can be restored after sign-out using the Back button.
    const restorePage = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      try {
        if (sessionStorage.getItem(marker) !== (user?.uid ?? null)) location.reload();
      } catch { if (user) location.reload(); }
    };
    window.addEventListener('pageshow',restorePage);
    return () => window.removeEventListener('pageshow',restorePage);
  },[user]);
  useEffect(() => {
    let live = true;
    if (new URLSearchParams(location.search).get('account') === 'signin') {
      const url = new URL(location.href);
      url.searchParams.delete('account');
      history.replaceState(history.state, '', url);
      start();
    }
    try {
      if (sessionStorage.getItem(marker)) {
        setBusy(true);
        load().then(api => api.restore()).then(current => { if (live) enter(current); })
          .catch(() => { if (live) setError('Please sign in again to restore your session.'); })
          .finally(() => { if (live) setBusy(false); });
      }
    } catch { /* Guest shopping requires no storage. */ }
    return () => {live=false;};
  }, []);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setWaiting(false),60000);
    return () => clearTimeout(timer);
  }, [waiting]);

  useEffect(() => {
    if (!user) return;
    let active = true, stop: (()=>void) | undefined;
    let saved: string[] = [];
    const publish = () => window.dispatchEvent(new CustomEvent('inkbyte:customer', {detail:{uid:user.uid,saved}}));
    publish();
    window.addEventListener('inkbyte:sync',publish);
    const failed = () => {
      if (!active) return;
      setSyncError(true);
      window.dispatchEvent(new Event('inkbyte:sync-error'));
    };
    load().then(api => {
      if (!active) return;
      stop = api.connect(user.uid,(ids,quotes) => {
        if (!active) return;
        saved = ids.filter(id => findProduct(id));
        setItems({saved,quotes});
        publish();
      },connected => {if(active) setOnline(connected);},failed,()=>{
        if (!active) return;
        enter(null);
        window.dispatchEvent(new CustomEvent('inkbyte:customer',{detail:null}));
        setNotice('Your session has ended. Sign in again to sync your favourites.');
      });
    }).catch(failed);
    return () => {
      active=false; stop?.();
      window.removeEventListener('inkbyte:sync',publish);
    };
  }, [user,retry]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const password = String(new FormData(form).get('password') || '');
    setBusy(true); setError(''); setNotice('');
    try {
      const api = await load();
      if (mode==='reset') {
        await api.reset(email.trim());
        switchMode('signin','If an account exists for this email, a reset link is on its way. Check your spam folder too.');
      } else {
        const customer = await api.authenticate(mode,email.trim(),password);
        if (customer) {
          enter(customer);
          switchMode('signin');
        } else {
          if (mode!=='signin') setWaiting(true);
          switchMode('signin', (mode==='signin'?'Verify your email first.':'Verification sent to '+email.trim()+'.')+' Open the link in your inbox, then sign in here.');
        }
      }
    } catch (err) {
      setError(errorMessage(err,mode));
    } finally { setBusy(false); }
  }
  async function signOut() {
    setBusy(true); setError('');
    try {
      await (await load()).logout();
      enter(null);
      window.dispatchEvent(new CustomEvent('inkbyte:customer',{detail:null}));
      switchMode('signin','You’re signed out. Your guest favourites are available again.');
    } catch {setError('Couldn’t sign out. Please try again.');}
    finally {setBusy(false);}
  }

  return <>
    <button className="ib-user" aria-haspopup="dialog" onClick={start} type="button"
      aria-label={user?'My account':'Sign in'} title={user?'My account':'Sign in'}>
      <UserRound size={22}/><span>{user?'Account':'Sign in'}</span>
      {user && <i className={online && !syncError?'connected':''}/>}
    </button>
    <dialog className="ib-account" ref={dialog} aria-labelledby="ib-title"
      onCancel={e=>{if (busy) e.preventDefault()}} onClose={()=>{if (!busy) {switchMode('signin'); setEmail('');}}}>
      <div className="ib-body">
        <button type="button" aria-label="Close account" disabled={busy} className="ib-close" onClick={()=>dialog.current?.close()}><X size={20}/></button>
        <div className="ib-kicker"><UserRound size={17}/> Inkbyte account</div>
        <h2 id="ib-title">{user?'My account':mode==='signin'?'Welcome back':mode==='register'?'Create an account':mode==='reset'?'Reset password':'Verify your email'}</h2>
        {user ? <>
          <p className="ib-email"><MailCheck size={18}/>{user.email}</p>
          {(syncError || !online) && <p role="status">{syncError?'Sync failed. Check your connection or sign in again.':'Connecting… Changes may be lost if you leave before syncing.'}
            {syncError && <button className="ib-link" onClick={()=>{setSyncError(false);setRetry(v=>v+1);}}>Retry</button>}</p>}
          <a className="ib-primary" href="#/saved" onClick={()=>dialog.current?.close()}><Heart size={17}/> Saved products ({items.saved.length}) <ArrowRight size={17}/></a>
          <h3>Quote references</h3>
          <p>For quotes you’ve already sent, tap a reference to follow up on WhatsApp.</p>
          <ul>{items.quotes.map(id=><li key={id}>
            <a target="_blank" rel="noopener noreferrer" href={'https://wa.me/'+business.phone.slice(1)+'?text='+encodeURIComponent('Hello Inkbyte, could you check my enquiry '+id+'?')}>{id} ↗</a>
            <button aria-label={'Remove '+id+' from account'} onClick={()=>window.dispatchEvent(new CustomEvent('inkbyte:change',{detail:{group:'quotes',id,add:false}}))}><X size={16}/></button>
          </li>)}</ul>
          {online && !items.quotes.length && <p>No references saved yet.</p>}
          <p className="ib-note">Full quote drafts stay in this tab until you sign out. Download a PDF to keep a copy. Your cart stays on this device.</p>
          <button className="ib-link" disabled={busy} onClick={signOut}>Sign out</button>
        </> : <>
          <p>{mode==='reset'?'Enter your email to request a password reset link.':mode==='resend'?'Enter your email and password to request another verification link.':'Save favourites and quote references across devices. You can also shop as a guest.'}</p>
          {notice && <p role="status" className="ib-notice">{notice}</p>}
          <form method="post" onSubmit={submit}>
            <label htmlFor="ib-email">Email address</label>
            <input id="ib-email" name="email" type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required disabled={busy}/>
            {mode!=='reset' && <>
              <label htmlFor="ib-password">Password{mode==='register'?' (at least 8 characters)':''}</label>
              <div className="ib-password">
                <input key={mode} id="ib-password" type={show?'text':'password'} name="password" required disabled={busy}
                  minLength={mode==='register'?8:undefined} autoComplete={mode==='register'?'new-password':'current-password'}/>
                <button type="button" aria-label={show?'Hide password':'Show password'} onClick={()=>setShow(!show)}>{show?<EyeOff size={18}/>:<Eye size={18}/>}</button>
              </div>
            </>}
            {mode==='signin' && <button className="ib-link" disabled={busy} type="button" onClick={()=>switchMode('reset')}>Forgot password?</button>}
            <button type="submit" className="ib-primary" disabled={busy || (mode==='resend' && waiting)}>{busy?'Please wait…':labels[mode]} <ArrowRight size={17}/></button>
          </form>
          <div className="ib-options">
            {mode==='signin'?<>
              <button disabled={busy} onClick={()=>switchMode('register')}>Create account</button>
              <button disabled={busy || waiting} onClick={()=>switchMode('resend')}>{waiting?'Resend in a minute':'Resend verification'}</button>
            </>:<button disabled={busy} onClick={()=>switchMode('signin')}>Back to sign in</button>}
          </div>
          <button className="ib-guest" disabled={busy} onClick={()=>dialog.current?.close()}>Continue as guest</button>
        </>}
        {error && <p className="ib-error" role="alert">{error}</p>}
      </div>
    </dialog>
  </>;
}
