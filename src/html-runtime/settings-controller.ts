import { markSettingsDirty } from '../lib/pendingSync';
import { saveStoredAlertPhone, saveStoredBudgetConfig, saveStoredCategoryDefs, saveStoredProfile, type CategoryDef } from '../lib/storage';
import type { BudgetConfig } from '../types/finance';
import type { HtmlRuntimeStore } from './store';
import type { WorkspaceController } from './workspace-controller';

export class SettingsController {
  constructor(private readonly store: HtmlRuntimeStore, private readonly workspace: WorkspaceController) {}

  setAppearance(appearance: 'light' | 'dark' | 'system'): void {
    this.store.update((state) => ({ ...state, settings: { ...state.settings, appearance } }));
  }

  setCurrency(currency: string): void {
    this.workspace.assertLegacyWritable();
    const value = currency.trim();
    if (!value || value.length > 8) throw new Error('Choose a valid currency label.');
    this.store.update((state) => ({ ...state, settings: { ...state.settings, currency: value } }));
    this.markDirty();
  }

  updateBudget(budget: BudgetConfig): void {
    this.workspace.assertLegacyWritable();
    if (!Number.isFinite(budget.monthlyBudget) || budget.monthlyBudget < 0) throw new Error('Budget cannot be negative.');
    const scope = this.workspace.getScope();
    saveStoredBudgetConfig(budget, scope);
    this.store.update((state) => ({ ...state, workspace: state.workspace ? { ...state.workspace, budget } : state.workspace }));
    this.markDirty();
  }

  updateCategories(categories: CategoryDef[]): void {
    this.workspace.assertLegacyWritable();
    if (!categories.every((category) => category.name.trim())) throw new Error('Category names are required.');
    const scope = this.workspace.getScope();
    saveStoredCategoryDefs(categories, scope);
    this.store.update((state) => ({ ...state, workspace: state.workspace ? { ...state.workspace, categories } : state.workspace }));
    this.markDirty();
  }

  updateProfile(profile: { name?: string; email?: string; avatar?: string | null }): void {
    this.workspace.assertLegacyWritable();
    const scope = this.workspace.getScope();
    saveStoredProfile(profile, scope);
    this.store.update((state) => ({ ...state, workspace: state.workspace ? { ...state.workspace, profile: { ...state.workspace.profile, ...profile } } : state.workspace }));
    this.markDirty();
  }

  updateAlertPhone(phone: string): void {
    this.workspace.assertLegacyWritable();
    const scope = this.workspace.getScope();
    saveStoredAlertPhone(phone.trim(), scope);
    this.store.update((state) => ({ ...state, settings: { ...state.settings, alertPhone: phone.trim() } }));
    this.markDirty();
  }

  private markDirty(): void {
    const scope = this.workspace.getScope();
    markSettingsDirty(scope);
    this.store.update((state) => ({ ...state, sync: { ...state.sync, phase: 'queued', settingsDirty: true } }));
  }
}
