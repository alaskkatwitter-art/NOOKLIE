'use client';
import { Suspense } from 'react';
import LiteraryEvents from '@/components/LiteraryEvents';
export default function EventsPage(){return <Suspense fallback={<p>Carregando eventos…</p>}><LiteraryEvents /></Suspense>;}
