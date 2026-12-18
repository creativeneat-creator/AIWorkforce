import React from 'react';

interface SmartBrandLogoProps {
  src?: string;
  alt: string;
  className?: string;
  theme?: 'light' | 'dark';
  logoUrlLight?: string;
  logoUrlDark?: string;
  width?: number;
  height?: number;
}

export const SmartBrandLogo: React.FC<SmartBrandLogoProps> = ({
  src = '',
  alt,
  className = '',
  theme,
  logoUrlLight,
  logoUrlDark,
  width = 240,
  height = 72,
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

  if (!effectiveSrc) {
    return (
      <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-sky-600 to-indigo-600 flex items-center justify-center text-white text-xs font-black shrink-0">
        G
      </div>
    );
  }

  return (
    <img
      src={effectiveSrc}
      alt={alt}
      width={width}
      height={height}
      decoding="async"
      referrerPolicy="no-referrer"
      className={className}
    />
  );
};
