'use client';

import { HomeView } from '../home-view';

// Home › To do (2996): on a phone, Home's to-do list as the full list (MobileTodosScreen, filtered with the Segment);
// on a desk, Home itself (its "Needs your action" card is the list).
export default function YxHomeTodosPage() {
  return <HomeView todosOnly />;
}
