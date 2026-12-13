import {useEffect, useState} from 'react';
import {api} from '../lib/utils';
export function useTelemetry(v: any) {
  const [d, setD] = useState<any>(null),
    [err, setE] = useState('');
  useEffect(() => {
    setD(null);
    setE('');
    if (!v || v.status !== 'active') return;
    const f = () =>
      api('telemetry/' + v.id)
        .then(setD)
        .catch(setE);
    f();
    const i = setInterval(f, 3000);
    return () => clearInterval(i);
  }, [v?.id, v?.status]);
  return {d, err};
}
