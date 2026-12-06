import { Map as MapIcon, Globe, Moon } from 'lucide-react';

export const MAP_STYLES = [
  {
    id: 'streets',
    label: 'Mapa',
    icon: MapIcon,
    // Estilo de navegação: ruas legíveis e menos pontos comerciais que o streets-v12.
    styleUrl: 'mapbox://styles/mapbox/navigation-day-v1',
  },
  {
    id: 'satellite',
    label: 'Satélite',
    icon: Globe,
    styleUrl: 'mapbox://styles/mapbox/satellite-streets-v12',
  },
  {
    id: 'dark',
    label: 'Noturno',
    icon: Moon,
    styleUrl: 'mapbox://styles/mapbox/navigation-night-v1',
  },
];

export const DEFAULT_MAP_STYLE = MAP_STYLES[0].styleUrl;
