import { initializeApp } from 'firebase/app';
import {
  initializeAuth, onAuthStateChanged, browserSessionPersistence, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signOut,
} from 'firebase/auth';
import { getDatabase, ref, onValue, set, query, orderByChild, limitToLast } from 'firebase/database';

// Public web app identifiers. Access is enforced by database.rules.json.
const app = initializeApp({
  projectId: 'inkbyte-store',
  appId: '1:759028198028:web:2e4ed3586fd0f5989229a9',
  authDomain: 'inkbyte-store.firebaseapp.com',
  apiKey: 'AIzaSyDRxg-twWCENywjljI2RwTvmbjp1FAHN5Q',
  databaseURL: 'https://inkbyte-store-default-rtdb.asia-southeast1.firebasedatabase.app',
});
export const auth = initializeAuth(app, { persistence: browserSessionPersistence });
const action = { url: 'https://inkbyte.co/?account=signin' };
export const logout = () => signOut(auth);

export async function restore() {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (user?.emailVerified) return user;
  if (user) await logout();
  return null;
}

export async function authenticate(mode: 'signin' | 'register' | 'resend', email: string, password: string) {
  const start = mode === 'register' ? createUserWithEmailAndPassword : signInWithEmailAndPassword;
  const { user } = await start(auth, email, password);
  if (user.emailVerified) return user;
  // Verification links are handled by Firebase. Require a fresh sign-in afterwards.
  try {
    if (mode !== 'signin') await sendEmailVerification(user, action);
  } catch (err) {
    throw {verificationFailed: true, code:(err as {code?:string})?.code};
  } finally {
    await logout();
  }
  return null;
}

export async function reset(email: string) {
  try { await sendPasswordResetEmail(auth, email, action); }
  catch (e) { if ((e as {code?:string}).code !== 'auth/user-not-found') throw e; }
}

export type Change = { group: 'saved' | 'quotes'; id: string; add: boolean };
export function connect(uid: string, update: (saved: string[], quotes: string[]) => void,
                        status: (online: boolean) => void, failed: () => void, expired: () => void) {
  const authWatch = onAuthStateChanged(auth, current => { if (current?.uid !== uid) expired(); });
  const db = getDatabase(app);
  const root = 'customers/' + uid;
  const watch = onValue(ref(db, root), snapshot => {
    const ids = (name: string) => Object.keys(snapshot.child(name).val() || {});
    update(ids('saved'), ids('quotes').filter(x => /^IB-QUOTE-[A-Z0-9]{5,18}$/.test(x)).sort().reverse());
  }, failed);
  const online = onValue(ref(db, '.info/connected'), snapshot => status(snapshot.val() === true));
  const change = (event: Event) => {
    const { group, id, add } = (event as CustomEvent<Change>).detail;
    if (auth.currentUser?.uid !== uid || !/^[A-Za-z0-9_-]{1,128}$/.test(id) ||
        !['saved','quotes'].includes(group)) return;
    set(ref(db, root + '/' + group + '/' + id), add ? true : null).catch(failed);
  };
  window.addEventListener('inkbyte:change', change);
  return () => {
    window.removeEventListener('inkbyte:change', change);
    authWatch();
    watch();
    online();
  };
}

// Only owner sessions can subscribe to the latest submission.
export function newRequests(after:number,received:()=>void,denied:()=>void){
 const latest=query(ref(getDatabase(app),'office/inbox'),orderByChild('created'),limitToLast(1));
 return onValue(latest,s=>{s.forEach(row=>{if(row.child('created').val()>after)received()})},denied);
}
export function watchUpdates(uid:string,update:(orders:{ref:string;stage:string}[])=>void){
 return onValue(ref(getDatabase(app),'office/status/'+uid),s=>{
   update(Object.entries(s.val()||{}).map(([ref,stage])=>({ref,stage:String(stage)})));
 },()=>{});
}
