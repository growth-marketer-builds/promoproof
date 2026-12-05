// The page's state: the copy, its settings and what is saved in this browser.
import { type CheckSettings, type Product } from '../../src/core/types.js';
import { type ApprovalEntry } from '../../src/core/approval.js';
import { store } from './ui.js';

// ---------- State ----------

interface State {
  step: number;
  reached: number;
  docId: string;
  title: string;
  text: string;
  settings: CheckSettings;
  hasImages: boolean;
  editing: boolean;
  dismissed: Record<string, string>;
  rewrites: Record<string, string>;
  added: Record<string, true>;
  logs: Record<string, ApprovalEntry[]>;
  typeTouched: boolean;
  /** True once the person has ticked or unticked a product, so a guess never overwrites their answer. */
  productsTouched?: boolean;
  /** True when FairPromo could not guess the kind of copy, so the person has to pick one. */
  typeNeeded?: boolean;
  /** True once the person has ticked or unticked a country for this copy, so a guess never overwrites it. */
  countriesTouched?: boolean;
  open?: string;
}

export const DEFAULT_SETTINGS: CheckSettings = { contentType: 'social-post', audience: 'retail', countries: ['GB'], excludedCountries: [], channels: [] };
export const state: State = {
  step: 1,
  reached: 1,
  docId: 'custom',
  title: 'Your copy',
  text: '',
  // Your own answers are remembered on this device, so the second check skips straight past them.
  settings: { ...DEFAULT_SETTINGS, ...store<Partial<CheckSettings>>('settings', {}) },
  hasImages: false,
  editing: false,
  dismissed: {},
  rewrites: {},
  added: {},
  logs: store<Record<string, ApprovalEntry[]>>('logs', {}),
  typeTouched: false,
};

export const PRODUCT_CHOICE: Record<Product, string> = {
  investments: 'Investments or funds',
  crypto: 'Crypto',
  savings: 'Savings or bank accounts',
  payments: 'Payments or cards',
  credit: 'Loans or credit',
};
export const PRODUCT_NONE = 'Nothing ticked, so every rule runs. Tick what it promotes to skip rules that do not fit.';
