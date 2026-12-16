import './board.css';
import { createBoardController } from './board';
import { openBoardChannel } from './protocol';
import { createLazyBoardStore } from './store';

const CURSOR_IDLE_MS = 3000;

const root = document.getElementById('board');
if (!(root instanceof HTMLElement)) {
  throw new Error('Missing #board root');
}

const store = createLazyBoardStore();
const controller = createBoardController({ root, store });
const channel = openBoardChannel((message) => {
  controller.handleMessage(message);
});
controller.start();

window.addEventListener('storage', () => {
  void controller.refresh();
});
window.addEventListener('contextmenu', (event) => {
  event.preventDefault();
});
window.addEventListener('pagehide', () => {
  controller.stop();
  channel.close();
});

let cursorTimer = window.setTimeout(() => {
  document.body.classList.add('cursor-hidden');
}, CURSOR_IDLE_MS);

function wakeCursor(): void {
  document.body.classList.remove('cursor-hidden');
  window.clearTimeout(cursorTimer);
  cursorTimer = window.setTimeout(() => {
    document.body.classList.add('cursor-hidden');
  }, CURSOR_IDLE_MS);
}

window.addEventListener('pointermove', wakeCursor);
window.addEventListener('pointerdown', wakeCursor);
