import React, { useEffect, useState } from 'react';
import { autoTrimLogoFromDataUrl } from '../lib/imageCompression';

const trimmedLogoCache = new Map<string, string>();
const inflightTrimMap = new Map<string, Promise<string>>();

async function resolveTrimmedLogo(src: string): Promise<string> {
  if (!src) return src;
  const cached = trimmedLogoCache.get(src);
  if (cached) return cached;

  const existing = inflightTrimMap.get(src);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const result = await autoTrimLogoFromDataUrl(src);
      const finalUrl = result.trimmed && result.dataUrl ? result.dataUrl : src;
      trimmedLogoCache.set(src, finalUrl);
      return finalUrl;
    } catch {
      trimmedLogoCache.set(src, src);
      return src;
    } finally {
      inflightTrimMap.delete(src);
    }
  })();

  inflightTrimMap.set(src, promise);
  return promise;
}

interface SmartBrandLogoProps {
  src?: string;
  alt: string;
  className?: string;
  theme?: 'light' | 'dark';
  logoUrlLight?: string;
  logoUrlDark?: string;
}

export const SmartBrandLogo: React.FC<SmartBrandLogoProps> = ({
  src = '',
  alt,
  className = '',
  theme,
  logoUrlLight,
  logoUrlDark,
}) => {
  const effectiveSrc = React.useMemo(() => {
    if (theme === 'dark') {
      return (logoUrlDark && logoUrlDark.trim()) || (src && src.trim()) || (logoUrlLight && logoUrlLight.trim()) || '';
    }
    if (theme === 'light') {
      return (logoUrlLight && logoUrlLight.trim()) || (src && src.trim()) || (logoUrlDark && logoUrlDark.trim()) || '';
    }
    return (src && src.trim()) || (logoUrlLight && logoUrlLight.trim()) || (logoUrlDark && logoUrlDark.trim()) || '';
  }, [theme, src, logoUrlLight, logoUrlDark]);

  const [resolvedSrc, setResolvedSrc] = useState<string>(
    () => trimmedLogoCache.get(effectiveSrc) || effectiveSrc,
  );

  useEffect(() => {
    let active = true;
    if (!effectiveSrc) {
      setResolvedSrc('');
      return;
    }
    const cached = trimmedLogoCache.get(effectiveSrc);
    if (cached) {
      setResolvedSrc(cached);
      return;
    }
    setResolvedSrc(effectiveSrc);
    void resolveTrimmedLogo(effectiveSrc).then((trimmed) => {
      if (active && trimmed) {
        setResolvedSrc(trimmed);
      }
    });
    return () => {
      active = false;
    };
  }, [effectiveSrc]);

  if (!resolvedSrc) {
    return (
      <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-sky-600 to-indigo-600 flex items-center justify-center text-white text-xs font-black shrink-0">
        G
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className}
    />
  );
};
