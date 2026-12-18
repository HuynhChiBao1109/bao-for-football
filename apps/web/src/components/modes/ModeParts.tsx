import { DEFAULT_COUNTRY_IMAGE, resolveCountryImage } from '../../lib/referenceImage';

/** One figure of the strip on top of the tour / story popups. */
export function ModeStat({ label, value, tone }: { label: string; value: string; tone?: 'gold' }) {
  return (
    <div className="club-mini-stat" data-tone={tone}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export function Flag({ slug, name, large }: { slug: string; name: string; large?: boolean }) {
  return (
    <img
      className="mode-flag"
      data-size={large ? 'large' : undefined}
      src={resolveCountryImage({ slug })}
      alt=""
      title={name}
      onError={(event) => {
        event.currentTarget.onerror = null;
        event.currentTarget.src = DEFAULT_COUNTRY_IMAGE;
      }}
    />
  );
}
