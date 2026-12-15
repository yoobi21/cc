import {useEffect, useRef, useState} from 'react';
import {t} from '../lib/i18n';
import {loadGoogle} from '../lib/google';
import type {Route} from '../lib/route';

type Point = {lat: number; lon: number};
type Props = {
  start?: Point;
  end?: Point;
  route: Route | null;
  onPick: (kind: 'start' | 'end', p: Point) => void;
};

const DARK_STYLE = [
  {elementType: 'geometry', stylers: [{color: '#1b1b21'}]},
  {elementType: 'labels.text.fill', stylers: [{color: '#8B8F99'}]},
  {elementType: 'labels.text.stroke', stylers: [{color: '#0A0A0B'}]},
  {featureType: 'road', elementType: 'geometry', stylers: [{color: '#2f2f39'}]},
  {featureType: 'water', elementType: 'geometry', stylers: [{color: '#0f1115'}]},
];

// Google map: click (or search) to set the start (A), then the destination (B). Shows the planned route.
export function RouteMap({start, end, route, onPick}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const g = useRef<any>(null);
  const map = useRef<any>(null);
  const markers = useRef<Record<string, any>>({});
  const line = useRef<any>(null);
  const nextKind = useRef<'start' | 'end'>('start');
  const pick = useRef(onPick);
  pick.current = onPick; // always call the latest handler from the map listener
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');

  const choose = (p: Point) => {
    pick.current(nextKind.current, p);
    nextKind.current = nextKind.current === 'start' ? 'end' : 'start';
  };

  useEffect(() => {
    let cancelled = false;
    loadGoogle()
      .then(async (google) => {
        const {Map} = await google.maps.importLibrary('maps');
        if (cancelled || !box.current) return;
        g.current = google;
        map.current = new Map(box.current, {
          center: {lat: -6.9, lng: 107.2},
          zoom: 8,
          styles: DARK_STYLE,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
        });
        map.current.addListener('click', (e: any) => choose({lat: e.latLng.lat(), lon: e.latLng.lng()}));
        setReady(true);
      })
      .catch(() => setError(t('gerr')));
    return () => {
      cancelled = true;
    };
  }, []);

  // Pins for A and B
  useEffect(() => {
    if (!ready) return;
    (['start', 'end'] as const).forEach((kind, i) => {
      const p = kind === 'start' ? start : end;
      markers.current[kind]?.setMap(null);
      markers.current[kind] = p
        ? new g.current.maps.Marker({
            position: {lat: p.lat, lng: p.lon},
            map: map.current,
            label: i ? 'B' : 'A',
          })
        : null;
    });
  }, [ready, start, end]);

  // Planned route
  useEffect(() => {
    if (!ready) return;
    line.current?.setMap(null);
    if (!route) return;
    const path = route.points.map((p) => ({lat: p.lat, lng: p.lon}));
    line.current = new g.current.maps.Polyline({
      path,
      map: map.current,
      strokeColor: '#CDB27A',
      strokeWeight: 4,
    });
    const bounds = new g.current.maps.LatLngBounds();
    path.forEach((p) => bounds.extend(p));
    map.current.fitBounds(bounds, 40);
  }, [ready, route]);

  const search = async () => {
    if (!query.trim() || !ready) return;
    try {
      const {Geocoder} = await g.current.maps.importLibrary('geocoding');
      const {results} = await new Geocoder().geocode({address: query});
      const loc = results[0].geometry.location;
      map.current.panTo(loc);
      map.current.setZoom(12);
      choose({lat: loc.lat(), lon: loc.lng()});
      setError('');
    } catch {
      setError(t('gnf'));
    }
  };

  return (
    <div className="glass" style={{marginTop: 18}}>
      <div className="row" style={{marginBottom: 12}}>
        <span className="mu">{t('gpick')}</span>
        <form
          className="row"
          style={{gap: 8, width: '100%'}}
          onSubmit={(e) => {
            e.preventDefault();
            search();
          }}
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('gsearch')}
            style={{flex: 1, minWidth: 160}}
          />
          <button className="btn g">{t('gsearch')}</button>
        </form>
      </div>
      {error && <p className="cr">{error}</p>}
      <div ref={box} style={{height: 340, borderRadius: 14, background: 'var(--sf2)'}} />
    </div>
  );
}
