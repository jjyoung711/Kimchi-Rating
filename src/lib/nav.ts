import type { NavigateFunction } from 'react-router-dom';

/** Go back inside the app; if this screen was opened directly (no in-app history), go to Top Ranking. */
export function goBack(navigate: NavigateFunction, fallback = '/') {
  const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
  if (idx > 0) navigate(-1);
  else navigate(fallback, { replace: true });
}
