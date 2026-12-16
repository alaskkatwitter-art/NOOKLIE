'use client';

import { useState } from 'react';
import { Cloud } from 'lucide-react';

const themes = [
  { id: 'primavera', name: 'Jardim em Flor', season: 'Primavera', color: '#a44d68', description: 'Pétalas cor-de-rosa dançam sobre colinas verdes.' },
  { id: 'inverno', name: 'Silêncio de Neve', season: 'Inverno', color: '#4a719d', description: 'Flocos caem devagar entre pinheiros e montanhas.' },
  { id: 'chuva', name: 'Chuva na Janela', season: 'Chuva', color: '#406977', description: 'Janelas acesas iluminam gotas e reflexos na água.' },
  { id: 'rosa-perola', name: 'Rosa Pérola', season: 'Rosa branquinho', color: '#c26d98', description: 'Ondas de cetim rosa quase branco com pérolas e brilhos suaves.' },
  { id: 'lua-e-cosmos', name: 'Órbita de Prata', season: 'Lua e cosmos', color: '#6e52a5', description: 'Lua cheia prateada e estrelas que piscam em ritmos diferentes.' },
] as const;

export default function AnimatedThemes() {
  const [themeIndex, setThemeIndex] = useState(0);
  const [motion, setMotion] = useState(true);
  const theme = themes[themeIndex];
  const image = `/planos/temas/${theme.id}${motion ? '' : '?movimento=0'}`;

  return (
    <section id="temas-animados" className="plans-section" aria-labelledby="themes-heading">
      <div className="plans-section-heading">
        <h2 id="themes-heading">Temas animados</h2>
        <p>Experimente os fundos em um perfil de exemplo.</p>
      </div>

      <div className="plans-theme-preview">
        {/* A imagem usa a sessão do navegador para acessar a rota privada. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image} width={1200} height={720} alt="" loading="lazy" decoding="async" />
        <div className="plans-theme-copy" aria-live="polite">
          <span>{theme.season}</span>
          <h3>{theme.name}</h3>
          <p>{theme.description}</p>
        </div>
        <div className="plans-theme-profile">
          <span className="plans-theme-avatar"><Cloud size={22} aria-hidden="true" /></span>
          <div>
            <strong>Clara</strong>
            <small>@claradepapel</small>
          </div>
          <p>Escrevo histórias para ler quando o mundo desacelera.</p>
        </div>
      </div>

      <div className="plans-theme-options" role="group" aria-label="Escolher tema">
        {themes.map((option, index) => (
          <button type="button" key={option.id} aria-pressed={themeIndex === index} onClick={() => setThemeIndex(index)}>
            <span className="plans-theme-swatch" style={{ backgroundColor: option.color }} aria-hidden="true" />
            {option.season}
          </button>
        ))}
      </div>
      <button type="button" className="plans-button plans-theme-motion" onClick={() => setMotion(current => !current)}>
        {motion ? 'Ver sem animação' : 'Ver com animação'}
      </button>
    </section>
  );
}
