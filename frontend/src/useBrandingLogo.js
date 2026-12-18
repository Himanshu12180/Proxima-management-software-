import { useEffect, useState } from 'react';
import { api } from './api';

const LOGO_CACHE_KEY = 'salonLogoUrl';

export default function useBrandingLogo() {
  const [logoUrl, setLogoUrl] = useState(() => localStorage.getItem(LOGO_CACHE_KEY) || '');

  useEffect(() => {
    let active = true;
    api('/api/public/branding')
      .then(({ logoUrl: latestLogoUrl }) => {
        if (!active) return;
        if (latestLogoUrl) localStorage.setItem(LOGO_CACHE_KEY, latestLogoUrl);
        else localStorage.removeItem(LOGO_CACHE_KEY);
        setLogoUrl(latestLogoUrl || '');
      })
      .catch((error) => {
        if (active) console.error('Branding load failed:', error);
      });
    return () => { active = false; };
  }, []);

  function hideBrokenLogo() {
    if (localStorage.getItem(LOGO_CACHE_KEY) === logoUrl) {
      localStorage.removeItem(LOGO_CACHE_KEY);
    }
    setLogoUrl('');
  }

  return { logoUrl, hideBrokenLogo };
}
