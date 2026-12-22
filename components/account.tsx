'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, Heart, LayoutDashboard, UserRound, X, MailCheck } from 'lucide-react';
import type { User } from 'firebase/auth';
import { office } from '@/lib/office/client';
import {Centre} from './order-centre';
import business from '@/lib/business.json';
import { findProduct } from '@/lib/catalogue';

type Mode = 'signin' | 'register' | 'resend' | 'reset';
const labels = { signin: 'Sign in', register: 'Create account', reset: 'Send reset link', resend: 'Resend verification' };
const mailDomain = 'inkbyte-store.firebaseapp.com';
const gmailSearch = 'https://mail.google.com/mail/#search/' + encodeURIComponent('in:anywhere from:' + mailDomain);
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
  const [restoring,setRestoring] = useState(true);
  const [isOwner,setIsOwner] = useState(false);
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
  const [verify,setVerify] = useState(false);
  const [until,setUntil] = useState(0);
  const [seconds,setSeconds] = useState(0);
  const resendLabel = seconds ? 'Resend in ' + seconds + 's' : 'Resend verification';

  function switchMode(next: Mode, message = '') {
    setVerify(false); setMode(next); setShow(false); setError(''); setNotice(message);
    if (dialog.current) dialog.current.querySelector('form')?.reset();
  }
  function start() {
    dialog.current?.showModal();
    dialog.current?.querySelector('input')?.focus();
  }
  useEffect(()=>{
    function submitRequest(event:Event){
      const {data,resolve,reject,uid}=(event as CustomEvent).detail;
      if(restoring||(user?.uid||null)!==uid){reject(new Error('Account is loading. Try again.'));return;}
      office('submit',user,data).then(resolve,reject);
    }
    window.addEventListener('inkbyte:submit',submitRequest);
    return ()=>window.removeEventListener('inkbyte:submit',submitRequest);
  },[user,restoring]);
  const [updates,setUpdates]=useState<{ref:string;stage:string}[]|null>([]);
  function enter(customer: User | null) {
    setIsOwner(false);
    setUpdates([]);setItems(empty); setUser(customer); setEmail(''); setOnline(false); setSyncError(false);
    if (!customer) window.dispatchEvent(new CustomEvent('inkbyte:customer',{detail:null}));
  }
  useEffect(() => {
    let live = true;
    let stop: (() => void) | undefined;
    // A cached page can belong to a different account after a change in another tab.
    const restorePage = (event: PageTransitionEvent) => {
      if (event.persisted) location.reload();
    };
    window.addEventListener('pageshow',restorePage);
    if (new URLSearchParams(location.search).get('account') === 'signin') {
      const url = new URL(location.href);
      url.searchParams.delete('account');
      history.replaceState(history.state, '', url);
      start();
    }
    // Listen even on a new tab with no sessionStorage. Ignore the temporary
    // unverified user created during registration and verification requests.
    load().then(({auth}) => {
      if (!live) return;
      let previous: string | null = null;
      stop = auth.onAuthStateChanged(current => {
        if (!live) return;
        const verified = current?.emailVerified ? current : null;
        if (previous !== (verified?.uid ?? null)) {
          previous = verified?.uid ?? null;
          enter(verified);
          switchMode('signin');
        }
        setRestoring(false);
      });
    }).catch(() => {
      if (live) {
        setRestoring(false);
        setError('Couldn’t load your account. Refresh to try again.');
      }
    });
    return () => {
      live=false;
      stop?.();
      window.removeEventListener('pageshow',restorePage);
    };
  }, []);
  useEffect(() => {
    if (!until) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0,Math.ceil((until-Date.now())/1000));
      setSeconds(remaining);
      if (!remaining) setUntil(0);
    },1000);
    return () => clearInterval(timer);
  }, [until]);
  useEffect(() => {
    if (verify) dialog.current?.querySelector<HTMLElement>('#ib-title')?.focus();
  }, [verify]);

  useEffect(() => {
    if (!user) return;
    let active = true, stop: (()=>void) | undefined, stopUpdates: (()=>void) | undefined;
    let saved: string[] = [];
    const publish = () => window.dispatchEvent(new CustomEvent('inkbyte:customer', {detail:{uid:user.uid,saved}}));
    publish();
    office<{owner:boolean}>('access',user).then(result=>{
      if (active) setIsOwner(result.owner === true);
    }).catch(()=>{if (active) setIsOwner(false);});
    office<{orders:{ref:string;stage:string}[]}>('login',user,{registered:Date.parse(user.metadata.creationTime||'')}).then(r=>{
      if(active)setUpdates(r.orders);
    }).catch(()=>{if(active)setUpdates(null);});
    window.addEventListener('inkbyte:sync',publish);
    const failed = () => {
      if (!active) return;
      setSyncError(true);
      window.dispatchEvent(new Event('inkbyte:sync-error'));
    };
    load().then(api => {
      if (!active) return;
      stopUpdates=api.watchUpdates(user.uid,orders=>{if(active)setUpdates(orders)});
      stop = api.connect(user.uid,(ids,quotes) => {
        if (!active) return;
        saved = ids.filter(id => findProduct(id)||id.startsWith("sku-"));
        setItems({saved,quotes});
        publish();
      },connected => {if(active) setOnline(connected);},failed);
    }).catch(failed);
    return () => {
      active=false; stop?.();stopUpdates?.();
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
        if (!customer) {
          if (mode!=='signin') {
            setSeconds(60);
            setUntil(Date.now()+60000);
          }
          switchMode('signin',mode==='signin'?'Verify your email first.':'Verification email requested.');
          setVerify(true);
        }
      }
    } catch (err) {
      if ((err as {verificationFailed?:boolean})?.verificationFailed) {
        switchMode('resend');
        setError('Your account exists, but we couldn’t send the link. '+errorMessage(err,mode));
      } else setError(errorMessage(err,mode));
    } finally { setBusy(false); }
  }
  async function signOut() {
    setBusy(true); setError('');
    try {
      await (await load()).logout();
      switchMode('signin','You’re signed out. Your guest favourites are available again.');
    } catch {setError('Couldn’t sign out. Please try again.');}
    finally {setBusy(false);}
  }

  return <>
    <Centre key={user?.uid ?? 'guest'} user={user} updates={updates} dialog={dialog}/>
    {user && isOwner && <a className="ib-admin-shortcut" href="/admin"><LayoutDashboard size={17}/> Dashboard</a>}
    <button className="ib-user" disabled={restoring} aria-busy={restoring} aria-haspopup="dialog" onClick={start} type="button"
      aria-label={restoring?'Restoring account':user?'My account':'Sign in'} title={restoring||user?'My account':'Sign in'}>
      <UserRound size={22}/><span>{restoring||user?'Account':'Sign in'}</span>
      {user && <i className={online && !syncError?'connected':''}/>}
    </button>
    <dialog className="ib-account" ref={dialog} aria-labelledby="ib-title"
      onCancel={e=>{if (busy) e.preventDefault()}} onClose={()=>{if (!busy) {switchMode('signin'); setEmail('');}}}>
      <div className="ib-body">
        <button type="button" aria-label="Close account" disabled={busy} className="ib-close" onClick={()=>dialog.current?.close()}><X size={20}/></button>
        <div className="ib-kicker"><UserRound size={17}/> Inkbyte account</div>
        <h2 id="ib-title" tabIndex={-1}>{restoring?'Checking account…':verify?'Check your email':user?'My account':mode==='signin'?'Welcome back':mode==='register'?'Create an account':mode==='reset'?'Reset password':'Verify your email'}</h2>
        {restoring ? null : user ? <>
          <p className="ib-email"><MailCheck size={18}/>{user.email}</p>
          {(syncError || !online) && <p role="status">{syncError?'Sync failed. Check your connection.':'Connecting… Changes may be lost if you leave before syncing.'}
            {syncError && <button className="ib-link" onClick={()=>{setSyncError(false);setRetry(v=>v+1);}}>Retry</button>}</p>}
          {isOwner && <a className="ib-primary ib-owner-link" href="/admin"><LayoutDashboard size={18}/> Open dashboard <ArrowRight size={17}/></a>}
          <a className="ib-primary" href="#/saved" onClick={()=>dialog.current?.close()}><Heart size={17}/> Saved products ({items.saved.length}) <ArrowRight size={17}/></a>
          <div id="ib-account-orders"/>
          {!updates && <p role="status">Order updates are temporarily unavailable.</p>}
          {items.quotes.length>0&&<details><summary>Saved references ({items.quotes.length})</summary>
          <ul>{items.quotes.map(id=><li key={id}>
            <a target="_blank" rel="noopener noreferrer" href={'mailto:'+business.email+'?subject='+encodeURIComponent('Update on '+id)}>{id} ↗</a>
            <button aria-label={'Remove '+id+' from account'} onClick={()=>window.dispatchEvent(new CustomEvent('inkbyte:change',{detail:{group:'quotes',id,add:false}}))}><X size={16}/></button>
          </li>)}</ul>
          <p className="ib-note">Removing a reference won’t cancel an order.</p></details>}
          {error && <p role="alert" className="ib-error">{error}</p>}
          <button className="ib-link" disabled={busy} onClick={signOut}>Sign out</button>
        </> : verify ? <div className="ib-verify">
          <p role="status" className="ib-notice">{notice} Look for a message at <strong>{email.trim()}</strong>.</p>
          <p>Open <strong>Verify your email for INKBYTE</strong>. Follow the newest link, then sign in with your password.</p>
          <p>Can’t find it? Check <strong>Spam or Junk</strong> in the mailbox above. Search for <strong>{mailDomain}</strong>.</p>
          {/@(gmail|googlemail)\.com$/i.test(email.trim()) &&
            <a className="ib-mail-search" href={gmailSearch} target="_blank" rel="noopener noreferrer"><MailCheck size={18}/> Search Gmail including Spam</a>}
          <button type="button" className="ib-primary" onClick={()=>switchMode('signin')}>I’ve verified my email <ArrowRight size={17}/></button>
          <div className="ib-options">
            <button disabled={seconds>0} onClick={()=>switchMode('resend')}>{resendLabel}</button>
            <button onClick={()=>{setEmail('');switchMode('register');}}>Use another email</button>
          </div>
          <button className="ib-guest" onClick={()=>dialog.current?.close()}>Continue as guest</button>
        </div> : <>
          <p>{mode==='reset'?'Enter your email to request a password reset link.':mode==='resend'?'Enter your email and password to request another verification link.':'Save favourites and request references across devices. Inkbyte records verified sign-ins, orders and enquiries. You can also shop as a guest.'}</p>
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
            <button type="submit" className="ib-primary" disabled={busy || (mode==='resend' && seconds>0)}>{busy?'Please wait…':labels[mode]} <ArrowRight size={17}/></button>
          </form>
          <div className="ib-options">
            {mode==='signin'?<>
              <button disabled={busy} onClick={()=>switchMode('register')}>Create account</button>
              <button disabled={busy || seconds>0} onClick={()=>switchMode('resend')}>{resendLabel}</button>
            </>:<button disabled={busy} onClick={()=>switchMode('signin')}>Back to sign in</button>}
          </div>
          <button className="ib-guest" disabled={busy} onClick={()=>dialog.current?.close()}>Continue as guest</button>
        </>}
        {error && <p className="ib-error" role="alert">{error}</p>}
      </div>
    </dialog>
  </>;
}
