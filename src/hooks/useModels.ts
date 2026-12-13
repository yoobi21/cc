import {useEffect, useState} from 'react';
import {api} from '../lib/utils';

// Loads the 3D model library (id, name, url) from the API.
export function useModels(refresh = 0) {
  const [models, setModels] = useState<any[]>([]);
  useEffect(() => {
    api('models')
      .then(setModels)
      .catch(() => setModels([]));
  }, [refresh]);
  return models;
}
