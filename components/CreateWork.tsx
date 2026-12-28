'use client';

import StoryCoverFormatPicker from '@/components/StoryCoverFormatPicker';
import { storyCoverFormats, type StoryCoverOrientation } from '@/lib/stories/cover-orientation';

import { NooklieCloud } from "@/components/NooklieCloud";
import { SpotifyField } from '@/components/SpotifyLink';
import {contentMediaUrl} from '@/lib/security/content-media';
import StoryMetadataFields, { StoryKindFields } from '@/components/StoryMetadataFields';
import WritingPanel from '@/components/WritingPanel';
import { emptyStoryMetadata, StoryMetadata } from '@/lib/stories/metadata';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

export default function CreateWork({au=false}:{au?:boolean}) {
  const router = useRouter();
  const [step,setStep]=useState(0);
  const stepTitle=useRef<HTMLHeadingElement>(null);
  function goToStep(value:number){setStep(value);requestAnimationFrame(()=>{stepTitle.current?.focus();stepTitle.current?.scrollIntoView({block:'start',behavior:'smooth'});});}

  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const [storyMetadata, setStoryMetadata] = useState<StoryMetadata>(emptyStoryMetadata);
  const [title, setTitle] = useState('');
  const [spotifyUrl, setSpotifyUrl] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState('Em andamento');

  const [coverOrientation, setCoverOrientation] = useState<StoryCoverOrientation>('portrait');
  const [cover, setCover] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState('');

  const [genre, setGenre] = useState('');
  const [rating, setRating] = useState('');

  const [importing, setImporting] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function handleCoverChange(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    if (!file) return;

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
    ];

    if (!allowedTypes.includes(file.type)) {
      setError('Use uma capa em JPG, PNG ou WEBP.');
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      setError('A capa pode ter no máximo 8 MB.');
      return;
    }

    setError('');
    setCover(file);

    const previewUrl = URL.createObjectURL(file);
    setCoverPreview(previewUrl);
  }

  function addTag() {
    const newTag = tagInput.trim();

    if (!newTag) return;

    if (newTag.length > 50) {
      setError('Cada tag pode ter no máximo 50 caracteres.');
      return;
    }

    const alreadyExists = tags.some(
      (tag) =>
        tag.toLowerCase() === newTag.toLowerCase()
    );

    if (alreadyExists) {
      setTagInput('');
      return;
    }

    if (tags.length >= 30) {
      setError('Você pode adicionar no máximo 30 tags.');
      return;
    }

    setTags((currentTags) => [
      ...currentTags,
      newTag,
    ]);

    setTagInput('');
    setError('');
  }

  function removeTag(tagToRemove: string) {
    setTags((currentTags) =>
      currentTags.filter(
        (tag) => tag !== tagToRemove
      )
    );
  }

  function handleTagKeyDown(
    event: React.KeyboardEvent<HTMLInputElement>
  ) {
    if (
      event.key === 'Enter' ||
      event.key === ','
    ) {
      event.preventDefault();
      addTag();
    }

    if (
      event.key === 'Backspace' &&
      !tagInput &&
      tags.length > 0
    ) {
      setTags((currentTags) =>
        currentTags.slice(0, -1)
      );
    }
  }

  function validateStoryBasics() {
    if (!title.trim()) {
      setError('Dê um título para a história.');
      return false;
    }
    if (!storyMetadata.story_kind) {
      setError('Escolha Obra original ou Fanfic.');
      return false;
    }
    return true;
  }

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    if (saving) return;

    setError('');

    if (!validateStoryBasics()) {
      goToStep(0);
      return;
    }

    // Se o usuário digitou uma tag e esqueceu de apertar Enter,
    // ela também será adicionada automaticamente.
    let finalTags = [...tags];

    const pendingTag = tagInput.trim();

    if (pendingTag) {
      const alreadyExists = finalTags.some(
        (tag) =>
          tag.toLowerCase() ===
          pendingTag.toLowerCase()
      );

      if (!alreadyExists) {
        finalTags.push(pendingTag);
      }
    }

    if (au && !finalTags.some(tag => tag.toLowerCase() === 'nookau')) {
      if (finalTags.length >= 30) {
        setError('Reserve uma das 30 tags para NookAU.');
        return;
      }
      finalTags.unshift('NookAU');
    }
    if (finalTags.length > 30) {
      setError(
        'Você pode adicionar no máximo 30 tags.'
      );
      return;
    }

    setSaving(true);
    try {
      const formData = new FormData();
      if (spotifyUrl.trim()) formData.set('spotify_url', spotifyUrl);
      Object.entries(storyMetadata).forEach(([key, value]) => formData.set(key, String(value ?? '')));

      formData.append('title', title);
      formData.append(
        'description',
        description
      );
      formData.append('status', status);
      formData.append('genre', genre);
      formData.append('rating', rating);

      // A API recebe as tags separadas por vírgula.
      formData.append(
        'tags',
        finalTags.join(', ')
      );

      formData.set('cover_orientation',coverOrientation);
      if (cover) {
        formData.append('cover', cover);
      }

      const response = await fetch(
        '/api/stories/create',
        {
          method: 'POST',
          body: formData,
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setError(
          data.error ||
            'Não foi possível criar a história.'
        );
        return;
      }

      const path = `/editar-historia/${data.story.id}`;
      if (au) {
        let target = path;
        try {
          const res = await fetch('/api/chapters/create',{method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({story_id:data.story.id,title:'Parte 1',body:'<p><br></p>',publication_status:'draft'})});
          const {chapter} = await res.json();
          if (res.ok && chapter?.id) target += '?chapter='+encodeURIComponent(chapter.id)+(importing?'&importar=x':'');
        } catch { /* Keep the new work accessible if its first draft could not be opened. */ }
        router.push(target);
        return;
      }
      router.push(path);
      router.refresh();
    } catch {
      setError(
        'Não foi possível criar a história. Tente novamente.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <main data-writing-page className="min-h-screen bg-[#100b12] text-white">
      <div className="mx-auto max-w-3xl px-4 py-7 sm:px-5 sm:py-10">
        <div className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-ui-accent">
            {au ? 'NookAU' : 'Nova história'}
          </p>

          <h1 ref={stepTitle} tabIndex={-1} className="mt-2 text-3xl font-bold outline-none scroll-mt-20">
            {au ? 'Criar AU' : 'Criar História'}
          </h1>

          <p className="mt-3 max-w-2xl text-sm leading-6 text-white/40">
            {au ? 'Escolha como começar. A primeira parte será aberta em rascunho com a tag NookAU na obra.' : 'Crie a página da sua história e depois adicione os capítulos.'}
          </p>
        </div>

        <nav className="writing-steps" aria-label="Etapas da nova história">{[au?'Sua AU':'Sua história','Capa e descoberta','Avisos e permissões'].map((name,index)=><button type="button" key={name} aria-current={step===index?'step':undefined} onClick={()=>goToStep(index)}><span>{index+1}</span>{name}</button>)}</nav>
        <form
          onSubmit={e=>{if(step<2){e.preventDefault();if (step === 0 && !validateStoryBasics()) return;setError('');goToStep(step+1);}else void handleSubmit(e);}}
          className="space-y-6"
        >
          {/* ================================================= */}
          {/* INFORMAÇÕES PRINCIPAIS */}
          {/* ================================================= */}

          <div hidden={step!==0}>
          {au && <div className="mb-5 grid grid-cols-2 gap-2">
            {['Começar do zero','Importar do X'].map((item,index)=><button type="button" key={item} aria-pressed={importing===!!index} onClick={()=>setImporting(!!index)}
              className="rounded-2xl border border-white/15 px-3 py-4 font-bold aria-pressed:border-ui-accent aria-pressed:bg-ui-accent/10 aria-pressed:text-ui-accent">{item}</button>)}
            <p className="col-span-2 py-2 text-sm leading-6 text-white/75">{importing?'Depois de criar a AU, cole a thread, selecione tweets.js ou adicione prints no editor. Você poderá revisar antes de publicar.':'Crie perfis, posts e conversas fictícias no editor.'}</p>
          </div>}
          <section className="rounded-3xl border border-white/10 bg-[#191219] p-6 md:p-8">
            <div className="mb-6">
              <h2 className="text-xl font-black">
                Informações principais
              </h2>

              <p className="mt-1 text-sm text-white/35">
                Essas informações aparecerão na página da história.
              </p>
            </div>

            <div className="space-y-5">
              <StoryKindFields value={storyMetadata} onChange={setStoryMetadata} />
              {/* TÍTULO */}

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label htmlFor="story-title" className="text-sm font-semibold text-white/80">
                    Título
                  </label>

                  <span className="text-xs text-white/30">
                    {title.length}/100
                  </span>
                </div>

                <input
                  id="story-title"
                  type="text"
                  value={title}
                  onChange={(event) =>
                    setTitle(event.target.value)
                  }
                  maxLength={100}
                  placeholder="Nome da sua história"
                  className="w-full rounded-2xl border border-white/10 bg-[#100b12] px-4 py-3 text-sm text-white outline-none transition placeholder:text-white/20 focus:border-ui-accent/60"
                />
              </div>

              {/* SINOPSE */}

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-sm font-semibold text-white/80">
                    Sinopse
                  </label>

                  <span className="text-xs text-white/30">
                    {description.length}/2000
                  </span>
                </div>

                <WritingPanel value={description} onChange={setDescription} />
                <SpotifyField label="Trilha da história" value={spotifyUrl} onChange={setSpotifyUrl} playlistOnly />
              </div>

              {/* STATUS */}

              <div>
                <label htmlFor="story-status" className="mb-2 block text-sm font-semibold text-white/80">
                  Status
                </label>

                <select
                  id="story-status"
                  value={status}
                  onChange={(event) =>
                    setStatus(event.target.value)
                  }
                  className="w-full rounded-2xl border border-white/10 bg-[#100b12] px-4 py-3 text-sm text-white outline-none transition focus:border-ui-accent/60"
                >
                  <option value="Em andamento">
                    Em andamento
                  </option>

                  <option value="Concluída">
                    Concluída
                  </option>
                </select>
              </div>
            </div>
          </section>

          </div>
          {/* ================================================= */}
          {/* CAPA */}
          {/* ================================================= */}

          <div hidden={step!==1} className="space-y-5">
          <section className="rounded-3xl border border-white/10 bg-[#191219] p-6 md:p-8">
            <div className="mb-6">
              <h2 className="text-xl font-black">
                Capa
              </h2>

              <p className="mt-1 text-sm text-white/35">
                JPG, PNG ou WEBP. Máximo de 8 MB.
              </p>
            </div>

            <StoryCoverFormatPicker value={coverOrientation} onChange={setCoverOrientation} disabled={saving} />
            <button
              type="button"
              style={{aspectRatio:storyCoverFormats[coverOrientation].ratio}}
              onClick={() =>
                coverInputRef.current?.click()
              }
              className="group relative mx-auto mt-3 block w-full max-w-56 overflow-hidden rounded-3xl border border-dashed border-white/15 bg-[#100b12] transition hover:border-ui-accent/50"
            >
              {coverPreview ? (
                <>
                  <img
                    src={contentMediaUrl(coverPreview)}
                    alt="Prévia da capa"
                    className="h-full w-full object-contain"
                  />

                  <div className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition group-hover:opacity-100">
                    <span className="rounded-full bg-[#191219] px-5 py-2.5 text-sm font-bold">
                      Alterar capa
                    </span>
                  </div>
                </>
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-ui-accent/10 text-3xl text-ui-accent">
                    +
                  </div>

                  <p className="mt-4 text-sm font-bold text-white/70">
                    Adicionar capa
                  </p>

                  <p className="mt-1 text-xs text-white/30">
                    Toque aqui para escolher uma imagem
                  </p>
                </div>
              )}
            </button>

            <input
              ref={coverInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleCoverChange}
              className="hidden"
            />
          </section>

          {/* ================================================= */}
          {/* ORGANIZAÇÃO */}
          {/* ================================================= */}

          <section className="rounded-3xl border border-white/10 bg-[#191219] p-6 md:p-8">
            <div className="mb-6">
              <h2 className="text-xl font-black">
                Organização
              </h2>

              <p className="mt-1 text-sm leading-6 text-white/35">
                Ajude outras pessoas a encontrar sua história.
              </p>
            </div>

            <div className="space-y-5">
              {/* GÊNERO + CLASSIFICAÇÃO */}

              <div className="grid gap-5 md:grid-cols-2">
                <div>
                  <label htmlFor="story-genre" className="mb-2 block text-sm font-semibold text-white/80">
                    Gênero
                  </label>

                  <input
                    id="story-genre"
                    type="text"
                    value={genre}
                    onChange={(event) =>
                      setGenre(event.target.value)
                    }
                    maxLength={50}
                    placeholder="Ex.: Romance"
                    className="w-full rounded-2xl border border-white/10 bg-[#100b12] px-4 py-3 text-sm text-white outline-none transition placeholder:text-white/20 focus:border-ui-accent/60"
                  />
                </div>

                <div>
                  <label htmlFor="story-rating" className="mb-2 block text-sm font-semibold text-white/80">
                    Classificação
                  </label>

                  <select
                    id="story-rating"
                    value={rating}
                    onChange={(event) =>
                      setRating(event.target.value)
                    }
                    className="w-full rounded-2xl border border-white/10 bg-[#100b12] px-4 py-3 text-sm text-white outline-none transition focus:border-ui-accent/60"
                  >
                    <option value="">
                      Selecionar
                    </option>

                    <option value="Livre">
                      Livre
                    </option>

                    <option value="10">
                      10 anos
                    </option>

                    <option value="12">
                      12 anos
                    </option>

                    <option value="14">
                      14 anos
                    </option>

                    <option value="16">
                      16 anos
                    </option>

                    <option value="18">
                      18 anos
                    </option>
                  </select>
                </div>
              </div>

              {/* TAGS */}

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label htmlFor="tag-input" className="text-sm font-semibold text-white/80">
                    Tags
                  </label>

                  <span className="text-xs text-white/30">
                    {tags.length}/30
                  </span>
                </div>

                <div
                  className="
                    min-h-[52px]
                    w-full
                    rounded-2xl
                    border
                    border-white/10
                    bg-[#100b12]
                    px-3
                    py-2
                    transition
                    focus-within:border-ui-accent/60
                  "
                  onClick={() => {
                    document
                      .getElementById('tag-input')
                      ?.focus();
                  }}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    {tags.map((tag) => (
                      <span
                        key={tag}
                        className="
                          inline-flex
                          items-center
                          gap-2
                          rounded-full
                          border
                          border-ui-accent/20
                          bg-ui-accent/10
                          px-3
                          py-1.5
                          text-xs
                          font-semibold
                          text-ui-accent
                        "
                      >
                        {tag}

                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            removeTag(tag);
                          }}
                          aria-label={`Remover tag ${tag}`}
                          className="text-ui-accent/60 transition hover:text-white"
                        >
                          ×
                        </button>
                      </span>
                    ))}

                    <input
                      id="tag-input"
                      type="text"
                      value={tagInput}
                      onChange={(event) =>
                        setTagInput(event.target.value)
                      }
                      onKeyDown={handleTagKeyDown}
                      maxLength={50}
                      placeholder={
                        tags.length === 0
                          ? 'Ex.: slow burn, enemies to lovers...'
                          : 'Adicionar outra tag...'
                      }
                      className="
                        min-w-[180px]
                        flex-1
                        bg-transparent
                        px-1
                        py-2
                        text-sm
                        text-white
                        outline-none
                        placeholder:text-white/20
                      "
                    />
                  </div>
                </div>

                <p className="mt-2 text-xs text-white/25">
                  Pressione Enter ou vírgula para adicionar uma tag.
                </p>
              </div>
            </div>
          </section>

          </div>
          {/* ================================================= */}
          {/* ERRO */}
          {/* ================================================= */}

          <div hidden={step!==2}><StoryMetadataFields value={storyMetadata} onChange={setStoryMetadata} /></div>
          {error && (
            <div className="rounded-2xl border border-red-400/20 bg-red-400/5 px-5 py-4 text-sm text-red-300">
              {error}
            </div>
          )}

          {/* ================================================= */}
          {/* BOTÃO */}
          {/* ================================================= */}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5"><button type="button" className="discovery-secondary" onClick={()=>step>0?goToStep(step-1):router.push('/minhas-historias')}>{step>0?'Etapa anterior':'Cancelar'}</button>{step<2?<button type="button" className="nook-primary" onClick={()=>{if (step === 0 && !validateStoryBasics()) return;setError('');goToStep(step+1);}}>Continuar</button>:<button type="submit" disabled={saving} className="nook-primary">{saving?'Criando…':au?'Criar AU':'Criar História'}</button>}</div>
        </form>
      </div>
    </main>
  );
}

function CloudLogo() {
  return (
    <NooklieCloud width="48" height="30" aria-label="Logo Nooklie" className="nooklie-brand-mark" />
  );
}
