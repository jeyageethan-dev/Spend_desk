import {
  initAuthListener, readAuthStatus, sendPasswordResetSupabase, setNewPasswordSupabase,
  signInWithGoogleSupabase, signInWithPasswordSupabase, signOutSupabase, signUpWithPasswordSupabase,
} from '../lib/supabase';
import { clearWorkspaceTokenState } from '../lib/workspaceAuth';
import { rememberHtmlRuntimeReturnRoute } from './navigation';
import type { HtmlRuntimeRoute } from './contracts';
import type { HtmlRuntimeStore } from './store';
import type { WorkspaceController } from './workspace-controller';

export class AuthenticationController {
  private unsubscribe: (() => void) | null = null;
  constructor(private readonly store: HtmlRuntimeStore, private readonly workspace: WorkspaceController) {}

  async initialize(returnRoute: HtmlRuntimeRoute): Promise<void> {
    rememberHtmlRuntimeReturnRoute(returnRoute);
    this.unsubscribe?.();
    this.unsubscribe = initAuthListener({
      onSignedIn: (user) => { void this.workspace.initialize(user.email, user.id); },
      onSignedOut: (reason) => {
        if (reason === 'session_lost') this.store.update((state) => ({ ...state, identity: { ...state.identity, authStatus: 'expired' } }));
        void this.workspace.initialize();
      },
    });
    this.store.update((state) => ({ ...state, identity: { ...state.identity, authStatus: readAuthStatus() } }));
  }

  signInWithGoogle() { return signInWithGoogleSupabase('HTML runtime'); }
  signInWithPassword(email: string, password: string) { return signInWithPasswordSupabase(email, password); }
  signUp(email: string, password: string) { return signUpWithPasswordSupabase(email, password); }
  sendPasswordReset(email: string) { return sendPasswordResetSupabase(email); }
  updatePassword(password: string) { return setNewPasswordSupabase(password); }

  async signOut(): Promise<void> {
    await this.workspace.dispose();
    clearWorkspaceTokenState();
    await signOutSupabase();
    await this.workspace.initialize();
  }

  dispose(): void { this.unsubscribe?.(); this.unsubscribe = null; }
}
