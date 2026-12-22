/** A plain printed card over everything, for the two things the game cannot fix by itself: no WebGL2, or the GPU went away. */
let card: HTMLElement | null = null;

export function showNotice(title: string, text: string, button = ''): void {
  hideNotice();
  const el = (card = document.createElement('div'));
  el.setAttribute('role', 'alert');
  el.style.cssText = 'position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:24px;background:#f6c9a0;color:#2a2050;font-family:Khand,"Arial Narrow",sans-serif;text-align:center';
  const box = el.appendChild(document.createElement('div'));
  box.style.cssText = 'max-width:460px;padding:30px 34px 28px;background:#fff1d8;box-shadow:7px 7px 0 #ff2e74;border:3px solid #2a2050;transform:rotate(-1deg)';
  const h = box.appendChild(document.createElement('h1')), p = box.appendChild(document.createElement('p'));
  h.textContent = title; h.style.cssText = 'margin:0 0 10px;font:700 40px/1 "Passion One",Impact,sans-serif';
  p.textContent = text; p.style.cssText = 'margin:0;font-size:21px;line-height:1.35';
  if (button) {
    const b = box.appendChild(document.createElement('button')); b.textContent = button; b.onclick = () => location.reload();
    b.style.cssText = 'margin-top:20px;padding:9px 24px 6px;border:0;background:#ff2e74;color:#fff1d8;font:700 23px Khand,sans-serif;cursor:pointer';
  }
  document.body.append(el);
}
export function hideNotice(): void { card?.remove(); card = null; }

export function hasWebGL2(): boolean {
  try { const gl = document.createElement('canvas').getContext('webgl2'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); return !!gl; } catch { return false; }
}
