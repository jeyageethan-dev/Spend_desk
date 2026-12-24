import { createInitialHtmlRuntimeState, type HtmlRuntimeRoute } from './contracts';
import { AuthenticationController } from './authentication-controller';
import { LendingController } from './lending-controller';
import { IntegrationController } from './integration-controller';
import { SettingsController } from './settings-controller';
import { HtmlRuntimeStore } from './store';
import { SynchronizationController } from './synchronization-controller';
import { TransactionController } from './transaction-controller';
import { WorkspaceController } from './workspace-controller';

/** Composition root for one native HTML document. Controllers share one state
 * store and one workspace owner, so the MPA path cannot create competing data
 * writers inside a page. */
export class SpendDeskApplicationEngine {
  readonly store: HtmlRuntimeStore;
  readonly workspace: WorkspaceController;
  readonly transactions: TransactionController;
  readonly lending: LendingController;
  readonly settings: SettingsController;
  readonly synchronization: SynchronizationController;
  readonly authentication: AuthenticationController;
  readonly integrations: IntegrationController;

  constructor(route: HtmlRuntimeRoute) {
    this.store = new HtmlRuntimeStore(createInitialHtmlRuntimeState(route));
    this.workspace = new WorkspaceController(this.store);
    this.transactions = new TransactionController(this.store, this.workspace);
    this.lending = new LendingController(this.store, this.workspace);
    this.settings = new SettingsController(this.store, this.workspace);
    this.synchronization = new SynchronizationController(this.store, this.workspace);
    this.authentication = new AuthenticationController(this.store, this.workspace);
    this.integrations = new IntegrationController(this.store);
  }

  async initialize(): Promise<void> {
    await this.authentication.initialize(this.store.getState().route);
    if (!this.store.getState().workspace) await this.workspace.initialize();
    this.synchronization.rehydrateQueue();
  }

  async dispose(): Promise<void> {
    this.authentication.dispose();
    await this.workspace.dispose();
    this.store.dispose();
  }
}
