// Loads the Google Maps JavaScript API once. Needs PUBLIC_GOOGLE_MAPS_KEY in .env.
const KEY = import.meta.env.PUBLIC_GOOGLE_MAPS_KEY as string | undefined;

export const hasGoogle = Boolean(KEY);

let loading: Promise<any> | null = null;

export function loadGoogle(): Promise<any> {
  if (!KEY) return Promise.reject(new Error('PUBLIC_GOOGLE_MAPS_KEY is not set'));
  const w = window as any;
  if (w.google?.maps?.importLibrary) return Promise.resolve(w.google);
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${KEY}&v=weekly&loading=async`;
    script.async = true;
    script.onload = () => resolve(w.google);
    script.onerror = () => reject(new Error('Google Maps failed to load'));
    document.head.append(script);
  });
  return loading;
}
