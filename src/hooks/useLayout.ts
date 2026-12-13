import {useEffect, useState} from 'react';
import type {Layout} from 'react-grid-layout';
import {api} from '../lib/utils';

// Saved position/size on top of the default, never smaller than the widget's minimum size.
const merge = (d: Layout, s?: Layout): Layout =>
  s ? {...d, x: s.x, y: s.y, w: Math.max(s.w, d.minW ?? 1), h: Math.max(s.h, d.minH ?? 1)} : d;

// Dashboard layout: loaded from / saved to the user's account (Firestore via the API).
export function useLayout(defaults: Layout[]) {
  const [layout, setLayout] = useState<Layout[]>(defaults);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    api('layout')
      .then((saved: Layout[] | null) => {
        // Use the saved layout only if it covers every current widget; otherwise fall back to the defaults.
        if (saved?.length && defaults.every((d) => saved.some((x) => x.i === d.i)))
          setLayout(
            defaults.map((d) =>
              merge(
                d,
                saved.find((x) => x.i === d.i),
              ),
            ),
          );
      })
      .catch(() => {});
  }, []);

  const save = async () => {
    await api('layout', 'PUT', {layout});
    setEditing(false);
  };
  const reset = async () => {
    setLayout(defaults);
    await api('layout', 'PUT', {layout: null});
  };

  return {layout, setLayout, editing, setEditing, save, reset};
}
