// The "memory shard": the lecture video over the game, from an evidence moment's start to its
// end, with the quote as a caption. Plain DOM, so the browser's own video controls work.
import type { Evidence } from './spec';

let el: HTMLDivElement | null = null;
let closedAt = -Infinity;

export function playClip(src: string, ev: Evidence, onClose?: () => void): void {
  closeClip();
  el = document.createElement('div');
  el.id = 'clip';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Lecture replay');
  el.innerHTML = `
    <div class="clip-box">
      <video playsinline controls preload="auto"></video>
      <p class="clip-quote"></p>
      <div class="clip-row"><span class="clip-time"></span><button type="button" class="clip-close">Back to the game</button></div>
    </div>`;
  document.body.appendChild(el);
  const video = el.querySelector('video')!;
  (el.querySelector('.clip-quote') as HTMLElement).textContent = `"${ev.quote}"`;
  (el.querySelector('.clip-time') as HTMLElement).textContent =
    `Lecture ${fmt(ev.t0)}–${fmt(ev.t1)}${ev.source === 'slide' ? ' (on the slide)' : ''}`;
  const close = () => { closeClip(); onClose?.(); };
  el.querySelector('.clip-close')!.addEventListener('click', close);
  el.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  // Keys pressed in the replay stay in the replay: the game listens on the window.
  el.addEventListener('keydown', e => e.stopPropagation());
  el.addEventListener('keyup', e => e.stopPropagation());
  video.src = src;
  video.addEventListener('loadedmetadata', () => {
    video.currentTime = ev.t0;
    void video.play().catch(() => { /* autoplay blocked: the controls are there */ });
  }, { once: true });
  video.addEventListener('timeupdate', () => { if (video.currentTime >= ev.t1) video.pause(); });
  (el.querySelector('.clip-close') as HTMLButtonElement).focus();
  window.dispatchEvent(new CustomEvent('clip', { detail: { t0: ev.t0, t1: ev.t1 } }));
}

export function closeClip(): void {
  if (!el) return;
  const v = el.querySelector('video');
  v?.pause();
  el.remove();
  el = null;
  closedAt = performance.now();
}

export function clipOpen(): boolean {
  return el !== null;
}

/** Open, or closed a moment ago. Phaser handles key events on its next frame, so the key that
 * closed the replay arrives after it is gone; game shortcuts must ignore that key too. */
export function clipBusy(): boolean {
  return el !== null || performance.now() - closedAt < 250;
}

export function fmt(t: number): string {
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}
