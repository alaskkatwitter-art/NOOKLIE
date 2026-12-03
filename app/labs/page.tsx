import Labs from './Labs';
import './labs.css';

export const metadata = { title: 'Nooklie Labs', robots: { index: false, follow: false } };

export default function LabsPage() {
  return <Labs section="home" />;
}
