import './panel.css';
import type { BoardChannel } from '../board/protocol';
import { DEFAULT_EVENT_NAME } from '../board/store';
import type { BoardMeta, BoardStore, ScoreRecord } from '../board/store';
import { localDateKey } from '../game/leaderboard';
import { buildScoresCsv } from './csv';
import type { HealthSnapshot } from './health';
import { formatBytes, formatFps, formatP95, readUsedHeapBytes } from './health';
import { createHoldController } from './hold';
import { createPinCredentials, isValidPin, verifyPin } from './pin';
import type { SettingsBus } from './settings';
import { persistSettings, settingsFromMeta } from './settings';

const EVENT_NAME_MAX_LENGTH = 40;
const HEALTH_REFRESH_MS = 1000;
const SCORE_LIST_LIMIT = 100;
const KEYPAD_KEYS: readonly string[] = [
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  'clear',
  '0',
  'del',
];

export interface OperatorPanelOptions {
  readonly store: BoardStore;
  readonly channel: BoardChannel;
  readonly settings: SettingsBus;
  readonly onScoresChanged?: () => void;
  readonly onOpen?: () => void;
  readonly now?: () => Date;
  readonly holdDurationMs?: number | undefined;
}

export interface OperatorPanelController {
  open(): void;
  close(): void;
  isOpen(): boolean;
}

function createElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className !== undefined) {
    element.className = className;
  }
  if (text !== undefined) {
    element.textContent = text;
  }
  return element;
}

function createButton(className: string, text: string, testId?: string): HTMLButtonElement {
  const button = createElement('button', className, text);
  button.type = 'button';
  if (testId !== undefined) {
    button.dataset.testid = testId;
  }
  return button;
}

function formatScore(score: number): string {
  return Math.round(score).toLocaleString('en-US');
}

function createRing(): SVGSVGElement {
  const namespace = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(namespace, 'svg');
  svg.setAttribute('class', 'operator-ring');
  svg.setAttribute('viewBox', '0 0 36 36');
  svg.setAttribute('aria-hidden', 'true');
  const track = document.createElementNS(namespace, 'circle');
  track.setAttribute('class', 'operator-ring-track');
  track.setAttribute('cx', '18');
  track.setAttribute('cy', '18');
  track.setAttribute('r', '14');
  const progress = document.createElementNS(namespace, 'circle');
  progress.setAttribute('class', 'operator-ring-progress');
  progress.setAttribute('cx', '18');
  progress.setAttribute('cy', '18');
  progress.setAttribute('r', '14');
  svg.append(track, progress);
  return svg;
}

export function mountOperatorPanel(options: OperatorPanelOptions): OperatorPanelController {
  const now = options.now ?? ((): Date => new Date());
  let isOpenFlag = false;
  let unlocked = false;
  let authMode: 'setup' | 'unlock' = 'unlock';
  let pinEntry = '';
  let pinMessage = '';
  let pinHash: string | null = null;
  let pinSalt: string | null = null;
  let pinBusy = false;
  let currentMeta: BoardMeta | null = null;
  let healthTimer: number | null = null;
  let entriesToken = 0;

  const holdTarget = createElement('div', 'operator-hold');
  holdTarget.dataset.testid = 'operator-hold';
  holdTarget.append(createRing());

  const overlay = createElement('div', 'operator-overlay');
  overlay.hidden = true;
  overlay.dataset.testid = 'operator-overlay';

  const panel = createElement('section', 'operator-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', 'Operator panel');

  const header = createElement('header', 'operator-header');
  const title = createElement('h2', 'operator-title', 'Operator');
  const closeButton = createButton('operator-close', 'X');
  closeButton.setAttribute('aria-label', 'Close operator panel');
  closeButton.dataset.testid = 'operator-close';
  header.append(title, closeButton);

  const authSection = createElement('div', 'operator-auth');
  const authTitle = createElement('h3', 'operator-auth-title', 'Enter PIN');
  const pinBox = createElement('div', 'operator-pin-box');
  const pinDots = createElement('div', 'operator-pin-dots');
  pinDots.setAttribute('aria-label', 'PIN entry');
  const pinMessageElement = createElement('p', 'operator-pin-message');
  pinMessageElement.setAttribute('role', 'status');
  pinBox.append(pinDots, pinMessageElement);

  const keypad = createElement('div', 'operator-keypad');
  const keyButtons: HTMLButtonElement[] = [];
  for (const key of KEYPAD_KEYS) {
    const label = key === 'clear' ? 'C' : key === 'del' ? 'Del' : key;
    const button = createButton('operator-key', label);
    button.dataset.key = key;
    button.dataset.testid = `operator-key-${key}`;
    button.addEventListener('click', () => {
      handleKeypad(key);
    });
    keyButtons.push(button);
    keypad.append(button);
  }
  const setPinButton = createButton('operator-primary', 'Set PIN');
  setPinButton.dataset.testid = 'operator-set-pin';
  setPinButton.addEventListener('click', () => {
    void submitSetPin();
  });
  authSection.append(authTitle, pinBox, keypad, setPinButton);

  const body = createElement('div', 'operator-body');

  const eventSection = createElement('section', 'operator-section operator-wide');
  const eventLabel = createElement('label', 'operator-label', 'Event name');
  eventLabel.htmlFor = 'operator-event-name';
  const eventRow = createElement('div', 'operator-row');
  const eventInput = createElement('input', 'operator-input');
  eventInput.id = 'operator-event-name';
  eventInput.type = 'text';
  eventInput.maxLength = EVENT_NAME_MAX_LENGTH;
  eventInput.dataset.testid = 'operator-event-name';
  const eventSave = createButton('operator-secondary', 'Save');
  eventSave.dataset.testid = 'operator-save-event';
  eventSave.addEventListener('click', () => {
    void saveEventName();
  });
  eventInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      void saveEventName();
    }
  });
  eventRow.append(eventInput, eventSave);
  eventSection.append(eventLabel, eventRow);

  const healthSection = createElement('section', 'operator-section');
  const healthTitle = createElement('h3', 'operator-section-title', 'Health');
  const healthGrid = createElement('dl', 'operator-health');
  const sessionsValue = addHealthItem(healthGrid, 'Sessions played', 'operator-health-sessions');
  const fpsValue = addHealthItem(healthGrid, 'FPS', 'operator-health-fps');
  const p95Value = addHealthItem(healthGrid, 'Frame p95', 'operator-health-p95');
  const heapValue = addHealthItem(healthGrid, 'Heap used', 'operator-health-heap');
  healthSection.append(healthTitle, healthGrid);

  const toggleSection = createElement('section', 'operator-section');
  const toggleTitle = createElement('h3', 'operator-section-title', 'Booth settings');
  const toggleRow = createElement('div', 'operator-row operator-row-wrap');
  const soundToggle = createButton('operator-toggle', 'Sound: On');
  soundToggle.dataset.testid = 'operator-toggle-sound';
  soundToggle.addEventListener('click', () => {
    void toggleSound();
  });
  const motionToggle = createButton('operator-toggle', 'Reduced motion: Off');
  motionToggle.dataset.testid = 'operator-toggle-motion';
  motionToggle.addEventListener('click', () => {
    void toggleMotion();
  });
  toggleRow.append(soundToggle, motionToggle);
  toggleSection.append(toggleTitle, toggleRow);

  const scoresSection = createElement('section', 'operator-section operator-wide');
  const scoresTitle = createElement('h3', 'operator-section-title', "Today's scores");
  const scoresList = createElement('ul', 'operator-scores');
  scoresList.dataset.testid = 'operator-scores';
  const resetButton = createButton('operator-danger', "Reset today's board");
  resetButton.dataset.testid = 'operator-reset-today';
  const confirmRow = createElement('div', 'operator-confirm');
  confirmRow.hidden = true;
  const confirmText = createElement('span', 'operator-confirm-text', 'Remove all of today\'s scores?');
  const confirmCancel = createButton('operator-secondary', 'Cancel');
  confirmCancel.dataset.testid = 'operator-reset-cancel';
  const confirmReset = createButton('operator-danger', 'Reset today');
  confirmReset.dataset.testid = 'operator-reset-confirm';
  confirmRow.append(confirmText, confirmCancel, confirmReset);
  resetButton.addEventListener('click', () => {
    confirmRow.hidden = false;
    resetButton.hidden = true;
  });
  confirmCancel.addEventListener('click', () => {
    confirmRow.hidden = true;
    resetButton.hidden = false;
  });
  confirmReset.addEventListener('click', () => {
    void resetToday();
  });
  scoresSection.append(scoresTitle, resetButton, confirmRow, scoresList);

  const exportSection = createElement('section', 'operator-section');
  const exportTitle = createElement('h3', 'operator-section-title', 'Export');
  const exportButton = createButton('operator-secondary', 'Export scores CSV (all-time)');
  exportButton.dataset.testid = 'operator-export-csv';
  exportButton.addEventListener('click', () => {
    void exportCsv();
  });
  exportSection.append(exportTitle, exportButton);

  const panelMessage = createElement('p', 'operator-message operator-wide');
  panelMessage.setAttribute('role', 'status');
  panelMessage.dataset.testid = 'operator-message';

  body.append(eventSection, healthSection, toggleSection, scoresSection, exportSection, panelMessage);
  panel.append(header, authSection, body);
  overlay.append(panel);

  document.body.append(holdTarget, overlay);

  const hold = createHoldController({
    ...(options.holdDurationMs === undefined ? {} : { durationMs: options.holdDurationMs }),
    onStart: () => {
      holdTarget.classList.add('holding');
    },
    onCancel: () => {
      holdTarget.classList.remove('holding');
    },
    onComplete: () => {
      holdTarget.classList.remove('holding');
      openPanel();
    },
  });
  let holdPointerId: number | null = null;

  function cancelHold(): void {
    hold.cancel();
    holdPointerId = null;
  }

  holdTarget.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || isOpenFlag) {
      return;
    }
    event.preventDefault();
    holdPointerId = event.pointerId;
    try {
      holdTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is best effort; move-out still cancels the hold.
    }
    hold.start();
  });
  holdTarget.addEventListener('pointermove', (event) => {
    if (!hold.isHolding() || event.pointerId !== holdPointerId) {
      return;
    }
    const rect = holdTarget.getBoundingClientRect();
    const inside =
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom;
    if (!inside) {
      cancelHold();
    }
  });
  holdTarget.addEventListener('pointerup', cancelHold);
  holdTarget.addEventListener('pointercancel', cancelHold);
  holdTarget.addEventListener('pointerleave', cancelHold);
  holdTarget.addEventListener('contextmenu', (event) => {
    event.preventDefault();
  });

  closeButton.addEventListener('click', closePanel);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpenFlag) {
      event.preventDefault();
      closePanel();
    }
  });

  function setPanelMessage(text: string): void {
    panelMessage.textContent = text;
  }

  function setPinMessage(text: string): void {
    pinMessage = text;
    pinMessageElement.textContent = text;
  }

  function renderPinDots(): void {
    const fragment = document.createDocumentFragment();
    for (let index = 0; index < 4; index += 1) {
      const dot = createElement('span', 'operator-pin-dot');
      if (index < pinEntry.length) {
        dot.classList.add('filled');
      }
      fragment.append(dot);
    }
    pinDots.replaceChildren(fragment);
    pinDots.setAttribute('aria-label', `PIN entry, ${pinEntry.length} of 4 digits`);
  }

  function renderAuth(): void {
    authSection.hidden = unlocked;
    body.hidden = !unlocked;
    if (unlocked) {
      return;
    }
    authTitle.textContent = authMode === 'setup' ? 'Set a 4-digit PIN' : 'Enter PIN';
    setPinButton.hidden = authMode !== 'setup';
    setPinButton.disabled = pinEntry.length !== 4 || pinBusy;
    for (const button of keyButtons) {
      button.disabled = pinBusy;
    }
    renderPinDots();
    pinMessageElement.textContent = pinMessage;
  }

  function renderToggles(): void {
    const current = options.settings.get();
    soundToggle.textContent = current.soundMuted ? 'Sound: Off' : 'Sound: On';
    soundToggle.setAttribute('aria-pressed', String(current.soundMuted));
    soundToggle.classList.toggle('active', current.soundMuted);
    motionToggle.textContent = current.reducedMotion
      ? 'Reduced motion: On'
      : 'Reduced motion: Off';
    motionToggle.setAttribute('aria-pressed', String(current.reducedMotion));
    motionToggle.classList.toggle('active', current.reducedMotion);
  }

  function renderHealth(): void {
    const debug = window.__skyshot;
    const stats = debug?.frameStats();
    const heap = readUsedHeapBytes();
    const snapshot: HealthSnapshot = {
      sessionsPlayed: currentMeta?.sessionsPlayed ?? 0,
      fps: stats?.fps ?? null,
      frameP95Ms: stats?.p95Ms ?? null,
      heapUsedBytes: heap,
    };
    sessionsValue.textContent = String(snapshot.sessionsPlayed);
    fpsValue.textContent = formatFps(snapshot.fps);
    p95Value.textContent = formatP95(snapshot.frameP95Ms);
    heapValue.textContent = heap === null ? 'n/a' : formatBytes(heap);
  }

  function renderEntries(records: readonly ScoreRecord[]): void {
    const fragment = document.createDocumentFragment();
    if (records.length === 0) {
      const empty = createElement('li', 'operator-scores-empty', 'No scores today');
      fragment.append(empty);
    } else {
      for (const record of records) {
        const row = createElement('li', 'operator-score-row');
        row.dataset.scoreId = String(record.id);
        const initials = createElement('span', 'operator-score-initials', record.initials);
        const score = createElement('span', 'operator-score-value', formatScore(record.score));
        const remove = createButton('operator-delete', 'Delete');
        remove.dataset.testid = `operator-delete-${record.id}`;
        remove.setAttribute('aria-label', `Delete score ${formatScore(record.score)} for ${record.initials}`);
        remove.addEventListener('click', () => {
          void removeScore(record.id);
        });
        row.append(initials, score, remove);
        fragment.append(row);
      }
    }
    scoresList.replaceChildren(fragment);
  }

  async function refreshEntries(): Promise<void> {
    const token = entriesToken + 1;
    entriesToken = token;
    try {
      const records = await options.store.topToday(localDateKey(now()), SCORE_LIST_LIMIT);
      if (token !== entriesToken) {
        return;
      }
      renderEntries(records);
    } catch {
      if (token === entriesToken) {
        renderEntries([]);
      }
    }
  }

  async function loadMeta(): Promise<BoardMeta | null> {
    try {
      const meta = await options.store.getMeta();
      currentMeta = meta;
      return meta;
    } catch {
      currentMeta = null;
      return null;
    }
  }

  async function refreshPanelData(): Promise<void> {
    const meta = await loadMeta();
    if (meta !== null) {
      pinHash = meta.pinHash;
      pinSalt = meta.pinSalt;
      eventInput.value = meta.eventName;
      options.settings.set(settingsFromMeta(meta));
    }
    renderToggles();
    renderHealth();
    await refreshEntries();
  }

  function startHealthTimer(): void {
    stopHealthTimer();
    healthTimer = window.setInterval(() => {
      renderHealth();
    }, HEALTH_REFRESH_MS);
  }

  function stopHealthTimer(): void {
    if (healthTimer !== null) {
      window.clearInterval(healthTimer);
      healthTimer = null;
    }
  }

  function openPanel(): void {
    if (isOpenFlag) {
      return;
    }
    isOpenFlag = true;
    unlocked = false;
    pinEntry = '';
    pinBusy = false;
    pinMessage = '';
    confirmRow.hidden = true;
    resetButton.hidden = false;
    setPanelMessage('');
    options.onOpen?.();
    overlay.hidden = false;
    renderAuth();
    startHealthTimer();
    void refreshPanelData().then(() => {
      if (!isOpenFlag) {
        return;
      }
      authMode = pinHash !== null && pinSalt !== null ? 'unlock' : 'setup';
      setPinMessage(authMode === 'setup' ? 'Choose a 4-digit PIN for booth staff.' : '');
      renderAuth();
    });
  }

  function closePanel(): void {
    if (!isOpenFlag) {
      return;
    }
    isOpenFlag = false;
    unlocked = false;
    pinEntry = '';
    pinBusy = false;
    pinMessage = '';
    confirmRow.hidden = true;
    resetButton.hidden = false;
    overlay.hidden = true;
    stopHealthTimer();
    renderAuth();
  }

  function shakePinBox(): void {
    pinBox.classList.remove('shake');
    pinBox.getBoundingClientRect();
    pinBox.classList.add('shake');
    window.setTimeout(() => {
      pinBox.classList.remove('shake');
    }, 450);
  }

  function handleKeypad(key: string): void {
    if (pinBusy || unlocked) {
      return;
    }
    if (key === 'clear') {
      pinEntry = '';
      setPinMessage('');
      renderAuth();
      return;
    }
    if (key === 'del') {
      pinEntry = pinEntry.slice(0, -1);
      renderAuth();
      return;
    }
    if (pinEntry.length >= 4) {
      return;
    }
    pinEntry += key;
    setPinMessage('');
    renderAuth();
    if (authMode === 'unlock' && pinEntry.length === 4) {
      void submitUnlock();
    }
  }

  async function submitUnlock(): Promise<void> {
    if (pinBusy || pinHash === null || pinSalt === null) {
      return;
    }
    pinBusy = true;
    renderAuth();
    let ok = false;
    try {
      ok = await verifyPin(pinEntry, pinSalt, pinHash);
    } catch {
      ok = false;
    }
    pinBusy = false;
    if (ok) {
      unlocked = true;
      pinEntry = '';
      setPinMessage('');
      setPanelMessage('');
      renderAuth();
      await refreshPanelData();
      return;
    }
    pinEntry = '';
    setPinMessage('Wrong PIN. Try again.');
    renderAuth();
    shakePinBox();
  }

  async function submitSetPin(): Promise<void> {
    if (pinBusy || !isValidPin(pinEntry)) {
      return;
    }
    pinBusy = true;
    renderAuth();
    try {
      const credentials = await createPinCredentials(pinEntry);
      await options.store.setMeta({
        pinHash: credentials.pinHash,
        pinSalt: credentials.pinSalt,
      });
      pinHash = credentials.pinHash;
      pinSalt = credentials.pinSalt;
      authMode = 'unlock';
      unlocked = true;
      pinEntry = '';
      setPinMessage('');
      setPanelMessage('PIN saved.');
    } catch {
      setPinMessage('Could not save PIN. Try again.');
    }
    pinBusy = false;
    renderAuth();
    if (unlocked) {
      await refreshPanelData();
    }
  }

  async function saveEventName(): Promise<void> {
    const raw = eventInput.value.trim();
    const name = raw.length === 0 ? DEFAULT_EVENT_NAME : raw.slice(0, EVENT_NAME_MAX_LENGTH);
    eventInput.value = name;
    try {
      await options.store.setMeta({ eventName: name });
      options.channel.post({ type: 'event-name', name });
      if (currentMeta !== null) {
        currentMeta = { ...currentMeta, eventName: name };
      }
      setPanelMessage('Event name saved.');
    } catch {
      setPanelMessage('Could not save event name.');
    }
  }

  async function resetToday(): Promise<void> {
    const dateKey = localDateKey(now());
    try {
      await options.store.clearToday(dateKey);
      options.channel.post({ type: 'reset-today' });
      options.onScoresChanged?.();
      setPanelMessage("Today's board reset.");
    } catch {
      setPanelMessage('Could not reset the board.');
    }
    confirmRow.hidden = true;
    resetButton.hidden = false;
    await refreshEntries();
  }

  async function removeScore(id: number): Promise<void> {
    try {
      await options.store.removeScore(id);
      options.channel.post({ type: 'scores-changed' });
      options.onScoresChanged?.();
      setPanelMessage('Score removed.');
    } catch {
      setPanelMessage('Could not remove the score.');
    }
    await refreshEntries();
  }

  async function toggleSound(): Promise<void> {
    const next = !options.settings.get().soundMuted;
    options.settings.set({ soundMuted: next });
    renderToggles();
    try {
      await persistSettings(options.store, { soundMuted: next });
      setPanelMessage(next ? 'Sound muted.' : 'Sound on.');
    } catch {
      setPanelMessage('Could not save sound setting.');
    }
  }

  async function toggleMotion(): Promise<void> {
    const next = !options.settings.get().reducedMotion;
    options.settings.set({ reducedMotion: next });
    renderToggles();
    try {
      await persistSettings(options.store, { reducedMotion: next });
      setPanelMessage(next ? 'Reduced motion on.' : 'Reduced motion off.');
    } catch {
      setPanelMessage('Could not save motion setting.');
    }
  }

  async function exportCsv(): Promise<void> {
    try {
      const records = await options.store.exportAll();
      const csv = buildScoresCsv(records);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'sky-shot-scores.csv';
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1000);
      setPanelMessage(`Exported ${records.length} scores.`);
    } catch {
      setPanelMessage('Could not export scores.');
    }
  }

  return {
    open() {
      openPanel();
    },
    close() {
      closePanel();
    },
    isOpen() {
      return isOpenFlag;
    },
  };
}

function addHealthItem(
  list: HTMLDListElement,
  label: string,
  testId: string,
): HTMLSpanElement {
  const term = createElement('dt', 'operator-health-label', label);
  const value = createElement('dd', 'operator-health-value', 'n/a');
  value.dataset.testid = testId;
  list.append(term, value);
  return value;
}
