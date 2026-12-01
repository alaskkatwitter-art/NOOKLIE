const palettes = {
  rose: ['#291125', '#662b53', '#ffc1e2'],
  violet: ['#201731', '#513c79', '#deccff'],
  peach: ['#361b2b', '#894b4f', '#ffd4b7'],
} as const;

export const cardStyles = { rose: 'Rosa', violet: 'Lavanda', peach: 'Pêssego' };
export type CardStyle = keyof typeof palettes;

export function renderShareCard(canvas: HTMLCanvasElement, text: string, style: CardStyle) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const [dark, glow, accent] = palettes[style];
  const width = canvas.width;
  const height = canvas.height;
  const background = context.createLinearGradient(0, height, width, 0);
  background.addColorStop(0, dark);
  background.addColorStop(1, glow);
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);

  context.strokeStyle = accent + '55';
  context.lineWidth = 2;
  context.strokeRect(24, 24, width - 48, height - 48);
  for (const radius of [110, 146, 183]) {
    context.beginPath();
    context.arc(width - 58, 66, radius, 0, Math.PI * 2);
    context.stroke();
  }
  context.fillStyle = accent;
  context.textBaseline = 'middle';
  context.font = 'bold 23px system-ui';
  context.fillText('ENTRE NOOKS', 60, 76);
  context.font = '42px Georgia';
  context.fillText('✦', width - 116, 107);
  const [title, ...paragraphs] = text.trim().split('\n');
  context.font = 'bold 47px Georgia';
  let y = drawLines(context, title || 'Entre Nooks', 60, 151, width - 170, 53, 3);
  context.fillStyle = '#fff7fc';
  context.font = '26px system-ui';
  const summary = paragraphs.map(line => line.trim()).filter(line => line && !/^https?:\/\//.test(line)).join('\n');
  y += 22;
  drawLines(context, summary, 60, y, width - 120, 37, Math.min(8, Math.floor((height - 94 - y) / 37)));
  context.fillStyle = accent;
  context.font = 'bold 19px system-ui';
  context.fillText('nooklie.app', 60, height - 57);
}

function drawLines(context: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, step: number, limit: number) {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? line + ' ' + word : word;
      if (line && context.measureText(next).width > width) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
  }

  lines.slice(0, limit).forEach((line, index) => {
    const truncated = index === limit - 1 && lines.length > limit;
    let characters = Array.from(line);
    while (characters.length && context.measureText(characters.join('') + (truncated ? '…' : '')).width > width) {
      characters.pop();
    }
    if (characters.length < Array.from(line).length) {
      while (characters.length && context.measureText(characters.join('') + '…').width > width) characters.pop();
    }
    context.fillText(characters.join('') + (truncated || characters.join('') !== line ? '…' : ''), x, y + index * step);
  });
  return y + Math.min(lines.length, limit) * step;
}
