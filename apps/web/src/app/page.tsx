import { redirect } from 'next/navigation';

// Until real screens are approved (CLAUDE.md, UX process), the app opens on the prototype index.
export default function Home() {
  redirect('/dev/screens');
}
