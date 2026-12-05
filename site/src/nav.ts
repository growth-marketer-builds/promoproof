// Calls a module makes into a step above it: moving between steps, loading copy, drawing a checklist card,
// filling the settings form. The modules that own them fill these in when they load, so a lower module can
// make the call without importing the one above it back.
import { type CheckSettings, type Finding } from '../../src/core/types.js';

export const nav: {
  goTo: (step: number, focus?: boolean, push?: boolean) => void;
  openItem: (key: string) => void;
  renderChecklist: () => void;
  item: (f: Finding, all?: Finding[]) => HTMLElement;
  useSpan: (f: Finding, start: number, end: number) => void;
  setDocument: (id: string, title: string, text: string, hasImages: boolean, settings?: CheckSettings) => void;
  fitEditor: () => void;
  loadSample: (id: string) => void;
  renderRoom: () => void;
  guessCountries: () => void;
  syncSettingsForm: () => void;
} = {
  goTo: () => {},
  openItem: () => {},
  renderChecklist: () => {},
  item: () => document.createElement('li'),
  useSpan: () => {},
  setDocument: () => {},
  fitEditor: () => {},
  loadSample: () => {},
  renderRoom: () => {},
  guessCountries: () => {},
  syncSettingsForm: () => {},
};
