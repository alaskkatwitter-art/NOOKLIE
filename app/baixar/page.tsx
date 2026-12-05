import { ArrowDownToLine, BookOpen, ShieldCheck, Smartphone, Sparkles } from 'lucide-react';
import { NooklieCloud } from '@/components/NooklieCloud';
import styles from './page.module.css';

export const metadata = {
  title: 'Baixar o Nooklie para Android',
  description: 'Baixe o APK beta oficial do Nooklie e leve suas histórias para o Android.',
};

const apk = '/downloads/Nooklie-0.9.0-Beta.apk';

export default function AndroidDownloadPage() {
  return (
    <main className={styles.page}>
      <section className={styles.hero} aria-labelledby="android-title">
        <div className={styles.intro}>
          <p className={styles.platform}><Smartphone size={16} aria-hidden="true" /> Android · Beta</p>
          <h1 id="android-title">Nooklie <em>no seu bolso.</em></h1>
          <p className={styles.description}>Leve suas histórias para onde você for. Leia, escreva e coloque um pedacinho do Nooklie na tela inicial com os NookWidgets.</p>
          <a href={apk} download className={styles.download}>
            <ArrowDownToLine size={20} aria-hidden="true" /> Baixar APK do Nooklie
          </a>
          <p className={styles.details}>Versão 0.9.0 · 1,4 MB · Android 8 ou superior</p>
        </div>
        <div className={styles.art} aria-hidden="true">
          <Sparkles className={styles.spark} size={34} />
          <div className={styles.phone}>
            <span className={styles.camera} />
            <div className={styles.tile}><NooklieCloud size={64} /></div>
            <div className={styles.widget}><BookOpen size={20} /><span /><span /></div>
          </div>
          <NooklieCloud className={styles.orbit} outlined size={96} />
        </div>
      </section>

      <div className={styles.guide}>
        <section className={styles.card} aria-labelledby="install-title">
          <h2 id="install-title">Como instalar</h2>
          <ol>
            <li>Baixe o APK pelo botão acima no seu celular Android.</li>
            <li>Abra o arquivo em <strong>Downloads</strong>.</li>
            <li>Siga as instruções do Android para instalar e abrir o Nooklie.</li>
          </ol>
        </section>
        <section className={styles.card} aria-labelledby="security-title">
          <h2 id="security-title"><ShieldCheck size={21} aria-hidden="true" /> Aviso de segurança do Android</h2>
          <p>O Nooklie ainda não está disponível na Google Play. Como você está instalando um APK baixado do site, o Android pode exibir um aviso de segurança.</p>
          <p>Confira se o arquivo veio de <strong>nooklie.app</strong>. Se o Play Protect apontar um risco ou bloquear a instalação, siga a orientação do Android.</p>
        </section>
      </div>

      <section className={styles.play} aria-labelledby="play-title">
        <span className={styles.playIcon}><Sparkles size={22} aria-hidden="true" /></span>
        <div>
          <h2 id="play-title">Em breve na Google Play</h2>
          <p>Estamos aguardando a aprovação da documentação. A disponibilidade na loja ainda não tem data confirmada.</p>
        </div>
      </section>
    </main>
  );
}
