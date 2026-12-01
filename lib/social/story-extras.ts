export const storyMoodLimit = 80;
export const storyImageLimit = 5 * 1024 * 1024;
export const storyVideoLimit = 20 * 1024 * 1024;
export const storyVideoTypes = ['video/mp4', 'video/webm'];

export function storyExtras(form: FormData) {
  const rawLink = String(form.get('link') ?? '').trim();
  const pollQuestion = String(form.get('poll_question') ?? '').trim();
  const options = form.getAll('poll_option').map(value => String(value).trim()).filter(Boolean);
  let link = null;
  if (rawLink) {
    try {
      const url = new URL(rawLink);
      if (rawLink.length > 1000 || url.protocol !== 'https:' || url.username || url.password) throw Error();
      link = url.href;
      if (link.length > 1000) throw Error();
    } catch {
      throw Error('Informe um link HTTPS de até 1000 caracteres.');
    }
  }
  if ((pollQuestion || options.length) && (
    !pollQuestion || pollQuestion.length > 120 || options.length < 2 || options.length > 4 ||
    options.some(option => option.length > 60) || new Set(options.map(option => option.toLowerCase())).size !== options.length
  )) throw Error('A enquete precisa de uma pergunta e de 2 a 4 opções diferentes.');
  return { link, pollQuestion: pollQuestion || null, options: options.length ? options : null };
}
