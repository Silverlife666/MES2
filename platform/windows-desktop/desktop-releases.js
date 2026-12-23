import {sharedSession} from './shared-session.js?v=firmowe-20261223-14';
export function installReleaseNotice() {
  async function check() {
    if(!window.chrome?.webview || !sharedSession.member || !navigator.onLine) return;
    try {
      await sharedSession.client.currentMember();
      const session=JSON.parse(sessionStorage.getItem('mes2-auth-hjadatjvyrjexgmicggi.supabase.co')||'null');
      if(session?.accessToken) window.chrome.webview.postMessage({type:'mes2-update-check',token:session.accessToken});
    } catch {}
  }
  sharedSession.initialize().then(check);
  window.addEventListener('mes2-session-started',check);
  window.addEventListener('online',check);
  setInterval(check,3600000);
}
