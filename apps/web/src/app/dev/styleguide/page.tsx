import type { Metadata } from 'next';
import { StyleGuide } from './styleguide';

export const metadata: Metadata = { title: 'Style guide' };

export default function Page() {
  return <StyleGuide />;
}
