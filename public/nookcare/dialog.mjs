let nextDialogId = 0;
const mascot = `<svg class="nc-cloud" viewBox="0 0 200 124" width="168" height="104" aria-hidden="true" focusable="false">
  <g class="nc-float"><g class="nc-breathe">
    <path d="M45 105c-16 0-30-11-30-26s11-26 25-29c3-15 16-25 31-25 6 0 11 1 16 4C94 15 106 8 121 8c21 0 39 15 42 36 13 3 23 14 23 28 0 18-14 33-33 33z" fill="#EDC0D6"/>
    <path d="M26 75c3-11 11-16 22-17 3-13 12-21 24-22" stroke="#fff" stroke-opacity=".34" fill="none" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="66" cy="80" rx="10" ry="5.5" fill="#DFA0B9"/>
    <ellipse cx="133" cy="80" rx="10" ry="5.5" fill="#DFA0B9"/>
    <path d="M76 61q5-1 9-5m29 0q4 4 9 5M93 86q7-9 14 0" fill="none" stroke="#75465D" stroke-width="2.8" stroke-linecap="round"/>
    <g class="nc-eyes" fill="#75465D">
      <ellipse cx="82" cy="70" rx="3.8" ry="5"/>
      <ellipse cx="118" cy="70" rx="3.8" ry="5"/>
    </g>
  </g></g>
</svg>`;

export function askNookCare(level, compact = false) {
  return new Promise(resolve => {
    const id = 'nookcare-' + ++nextDialogId;
    const dialog = document.createElement('dialog');
    dialog.className = compact ? 'nc-dialog nc-compact' : 'nc-dialog';
    dialog.setAttribute('aria-labelledby', id + '-title');
    dialog.setAttribute('aria-describedby', id + '-description' + (level === 3 ? ' ' + id + '-hold' : ''));
    dialog.innerHTML = `<div class="nc-panel">
      ${compact ? '' : mascot}
      <h2 id="${id}-title">${compact ? 'Enviar para análise?' : 'Que tal repensar suas palavras?'}</h2>
      <p id="${id}-description">Identificamos expressões que podem tornar a convivência desconfortável para outras pessoas. Ajude-nos a manter o Nooklie um lugar acolhedor.</p>
      ${level === 3 ? `<p class="nc-hold" id="${id}-hold">Se você enviar, o conteúdo ficará aguardando avaliação da equipe antes de ser publicado.</p>` : ''}
      <div class="nc-buttons">
        <button class="nc-review" type="button" autofocus>Revisar publicação</button>
        <button class="nc-send" type="button">${level === 3 ? 'Enviar para análise' : 'Publicar mesmo assim'}</button>
      </div>
      <footer>Cuidar da nossa comunidade também é uma forma de carinho.</footer>
    </div>`;
    let closing = false;
    const close = allow => {
      if (closing) return;
      closing = true;
      dialog.classList.add('nc-closing');
      const delay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 155;
      window.setTimeout(() => {
        dialog.close();
        dialog.remove();
        resolve(allow);
      }, delay);
    };
    dialog.querySelector('.nc-review').addEventListener('click', () => close(false));
    dialog.querySelector('.nc-send').addEventListener('click', () => close(true));
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      close(false);
    });
    dialog.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const first = dialog.querySelector('.nc-review');
      const last = dialog.querySelector('.nc-send');
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}
