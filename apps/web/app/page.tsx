import { redirect } from 'next/navigation';

// The app's root goes straight to sign-in. The public website is apps/site.
export default function Home() {
  redirect('/yx/sign-in');
}
