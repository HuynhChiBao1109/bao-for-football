import {
  COACH_PLAY_STYLE_CARDS,
  MENTALITY_OPTIONS,
  PLAY_STYLE_OPTIONS,
} from '../lib/tactics';
import type { CoachPlayStyle, Tactics, TacticsMentality, TacticsPlayStyle } from '../types';
import './TacticsControls.css';

type TacticsControlsProps = {
  value: Tactics;
  onChange: (value: Tactics) => void;
  disabled?: boolean;
  compact?: boolean;
};

export function TacticsControls({
  value,
  onChange,
  disabled = false,
  compact = false,
}: TacticsControlsProps) {
  const update = (changes: Partial<Tactics>) => onChange({ ...value, ...changes });

  return (
    <div className={`grid gap-4 ${compact ? '' : 'rounded-[6px] border border-white/10 bg-black/30 p-4'}`}>
      <PlayStylePicker
        value={value.playStyle ?? null}
        disabled={disabled}
        compact={compact}
        onChange={(playStyle) => update({ playStyle })}
      />

      <section className="grid gap-3 border-t border-white/10 pt-4">
        <div>
          <p className="game-field-label">Nhịp độ / triết lý</p>
          <p className="mt-1 text-xs text-slate-400">
            Điều chỉnh độ mạo hiểm, tốc độ luân chuyển và mức dâng đội hình.
          </p>
        </div>
        <TacticSelect
          label="Nhịp độ"
          value={value.mentality}
          options={MENTALITY_OPTIONS}
          disabled={disabled}
          onChange={(mentality) => update({ mentality })}
        />
      </section>

      <section className="grid gap-3 border-t border-white/10 pt-4">
        <div>
          <p className="game-field-label">Phòng thủ</p>
          <p className="mt-1 text-xs text-slate-400">
            Độ rộng quyết định compactness; độ sâu điều khiển hàng thủ và pressing.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <LevelField
            label="Rộng"
            value={value.defensiveWidth}
            max={10}
            disabled={disabled}
            onChange={(defensiveWidth) => update({ defensiveWidth })}
          />
          <LevelField
            label="Độ sâu"
            value={value.defensiveDepth}
            max={10}
            disabled={disabled}
            onChange={(defensiveDepth) => update({ defensiveDepth })}
          />
        </div>
      </section>

      <section className="grid gap-3 border-t border-white/10 pt-4">
        <div>
          <p className="game-field-label">Tấn công</p>
          <p className="mt-1 text-xs text-slate-400">
            {value.playStyle
              ? 'Lối chơi HLV quyết định cách triển khai; các thanh dưới đây tinh chỉnh thêm.'
              : 'Chọn cách triển khai, tạo cơ hội và số lượng cầu thủ tham gia pha bóng.'}
          </p>
        </div>
        {/* logic.md 7.7 PS3: a coach's style replaces these two selects. */}
        {value.playStyle ? null : (
          <div className="grid gap-3 sm:grid-cols-2">
            <TacticSelect
              label="Xây dựng lối chơi"
              value={value.buildUpPlay}
              options={PLAY_STYLE_OPTIONS}
              disabled={disabled}
              onChange={(buildUpPlay) => update({ buildUpPlay })}
            />
            <TacticSelect
              label="Tạo cơ hội"
              value={value.chanceCreation}
              options={PLAY_STYLE_OPTIONS}
              disabled={disabled}
              onChange={(chanceCreation) => update({ chanceCreation })}
            />
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <LevelField
            label="Rộng"
            value={value.attackingWidth}
            max={10}
            disabled={disabled}
            onChange={(attackingWidth) => update({ attackingWidth })}
          />
          <LevelField
            label="Cầu thủ trong vòng cấm"
            value={value.playersInBox}
            max={10}
            disabled={disabled}
            onChange={(playersInBox) => update({ playersInBox })}
          />
          <LevelField
            label="Đá phạt góc"
            value={value.corners}
            max={5}
            disabled={disabled}
            onChange={(corners) => update({ corners })}
          />
          <LevelField
            label="Đá phạt"
            value={value.freeKicks}
            max={5}
            disabled={disabled}
            onChange={(freeKicks) => update({ freeKicks })}
          />
        </div>
      </section>
    </div>
  );
}

/** logic.md 7.7: the six coach play styles, each with its traits, strengths and weaknesses. */
function PlayStylePicker({
  value,
  disabled,
  compact,
  onChange,
}: {
  value: CoachPlayStyle | null;
  disabled: boolean;
  compact: boolean;
  onChange: (value: CoachPlayStyle | null) => void;
}) {
  const selected = COACH_PLAY_STYLE_CARDS.find((card) => card.value === value) ?? null;
  return (
    <section className="grid gap-3">
      <div className="play-style-picker__head">
        <div>
          <p className="game-field-label">Lối chơi HLV</p>
          <p className="mt-1 text-xs text-slate-400">
            {selected
              ? `Đang chọn: ${selected.label} · ${selected.english}`
              : 'Chưa chọn lối chơi: đội đá theo "Xây dựng lối chơi" và "Tạo cơ hội" bên dưới.'}
          </p>
        </div>
        {selected ? (
          <button
            type="button"
            className="play-style-picker__clear"
            disabled={disabled}
            onClick={() => onChange(null)}
          >
            Bỏ chọn
          </button>
        ) : null}
      </div>
      <div
        className={`play-style-picker ${compact ? 'play-style-picker--compact' : ''}`}
        role="radiogroup"
        aria-label="Lối chơi HLV"
      >
        {COACH_PLAY_STYLE_CARDS.map((card) => {
          const active = card.value === value;
          return (
            <button
              key={card.value}
              type="button"
              role="radio"
              aria-checked={active}
              className="play-style-card"
              data-active={active}
              disabled={disabled}
              onClick={() => onChange(card.value)}
            >
              <span className="play-style-card__name">
                <strong>{card.label}</strong>
                <span>{card.english}</span>
              </span>
              <span className="play-style-card__traits">{card.traits}</span>
              {compact && !active ? null : (
                <dl className="play-style-card__notes">
                  <div>
                    <dt>Điểm mạnh</dt>
                    <dd>{card.strengths}</dd>
                  </div>
                  <div>
                    <dt>Điểm yếu</dt>
                    <dd>{card.weaknesses}</dd>
                  </div>
                </dl>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function TacticSelect<T extends TacticsMentality | TacticsPlayStyle>({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  disabled: boolean;
  onChange: (value: T) => void;
}) {
  return (
    <label className="block">
      <span className="game-field-label">{label}</span>
      <select
        className="game-input"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value as T)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function LevelField({
  label,
  value,
  max,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  disabled: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block rounded-[6px] border border-white/8 bg-[var(--rl-locker)] p-3">
      <span className="flex items-center justify-between gap-3 text-[13px] font-semibold text-slate-300">
        {label}
        <strong className="font-[family-name:var(--font-display)] text-lg font-extrabold leading-none text-white tabular-nums">
          {value}/{max}
        </strong>
      </span>
      <input
        type="range"
        className="game-range mt-3 w-full"
        min={1}
        max={max}
        step={1}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}
