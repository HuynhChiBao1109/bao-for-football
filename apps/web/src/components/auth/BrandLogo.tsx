type BrandLogoProps = {
  className?: string;
  compact?: boolean;
};

export function BrandLogo({ className = '', compact = false }: BrandLogoProps) {
  return (
    <div className={`brand-logo ${compact ? 'brand-logo--compact' : ''} ${className}`.trim()}>
      <img
        src="/app/redlock-mark.svg"
        alt="RedLock"
        className="brand-logo__image rl-card-raise"
        width={76}
        height={76}
      />
      {!compact && (
        <div className="brand-logo__text">
          <p className="brand-logo__title">RedLock</p>
          <p className="brand-logo__subtitle">Học viện bóng đá sinh tồn</p>
        </div>
      )}
    </div>
  );
}
