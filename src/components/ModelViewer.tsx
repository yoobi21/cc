import {useEffect, useRef, useState} from 'react';
import {t} from '../lib/i18n';

declare global {
  namespace JSX {
    interface IntrinsicElements {
      'model-viewer': any;
    }
  }
}

// Interactive 3D viewer for a GLB model, based on Google's <model-viewer> web component.
export function ModelViewer({
  model,
  height = 360,
}: {
  model: {name: string; url: string};
  height?: number | string;
}) {
  const viewer = useRef<any>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    import('@google/model-viewer'); // registers the custom element (client-side only)
  }, []);

  useEffect(() => {
    const el = viewer.current;
    if (!el) return;
    const onLoad = () => setState('ready');
    const onError = () => setState('error');
    setState('loading');
    el.addEventListener('load', onLoad);
    el.addEventListener('error', onError);
    return () => {
      el.removeEventListener('load', onLoad);
      el.removeEventListener('error', onError);
    };
  }, [model.url]);

  return (
    <div style={{position: 'relative', width: '100%', height}}>
      <model-viewer
        ref={viewer}
        key={model.url}
        src={model.url}
        alt={model.name}
        auto-rotate=""
        camera-controls=""
        shadow-intensity="1"
        exposure="0.9"
        style={{width: '100%', height: '100%', background: 'var(--sf2)', borderRadius: 14}}
      />
      {state !== 'ready' && (
        <div
          className={'mu ' + (state === 'error' ? 'cr' : '')}
          style={{
            position: 'absolute',
            inset: 0,
            display: 'grid',
            placeItems: 'center',
            textAlign: 'center',
            padding: 16,
            pointerEvents: 'none',
          }}
        >
          {t(state === 'error' ? 'mfail' : 'mload')}
        </div>
      )}
    </div>
  );
}
