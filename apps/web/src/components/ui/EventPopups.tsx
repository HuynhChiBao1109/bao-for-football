import { useState, type ReactNode } from 'react';
import { BoltIcon, FlameIcon, MoonIcon } from '../icons';

type EventInfo = {
  id: string;
  icon: ReactNode;
  title: string;
  subtitle: string;
  reward: string;
  detail: string;
};

const EVENTS: EventInfo[] = [
  {
    id: 'ego-rush',
    icon: <BoltIcon size={20} />,
    title: 'EGO RUSH',
    subtitle: '20:00 - 22:00 mỗi ngày',
    reward: '300 energy + 1 booster',
    detail: 'Hoàn thành 5 trận liên tiếp để mở buff tốc độ và tăng tỉ lệ ra cầu thủ hiếm.',
  },
  {
    id: 'rival-break',
    icon: <FlameIcon size={20} />,
    title: 'RIVAL BREAK',
    subtitle: 'Liên server cuối tuần',
    reward: 'Rank coin + avatar frame',
    detail: 'Đánh chuỗi trận PvP để lấy điểm bảng xếp hạng và mở booster chiến thuật theo mùa.',
  },
  {
    id: 'flow-night',
    icon: <MoonIcon size={20} />,
    title: 'FLOW NIGHT',
    subtitle: 'Nhiệm vụ ngày, làm mới lúc 05:00',
    reward: 'Vé gacha đặc biệt',
    detail: 'Làm chuỗi nhiệm vụ để tăng pity nhanh và mở banner giới hạn trong ngày.',
  },
];

void EVENTS;

export function EventPopups() {
  const [activeEvent, setActiveEvent] = useState<EventInfo | null>(null);

  return (
    <>
      {/* <aside className="wuxia-events" aria-label="Sự kiện nổi bật">
        <p className="wuxia-events__title">Sự kiện RedLock</p>
        <div className="wuxia-events__list">
          {EVENTS.map((event, index) => (
            <button
              key={event.id}
              type="button"
              className="wuxia-event-chip"
              style={{ '--event-index': index } as CSSProperties}
              onClick={() => setActiveEvent(event)}
            >
              <span className="wuxia-event-chip__icon" aria-hidden="true">
                {event.icon}
              </span>
              <span className="wuxia-event-chip__text">
                <strong>{event.title}</strong>
                <small>{event.subtitle}</small>
              </span>
              <span className="wuxia-event-chip__spark" aria-hidden="true" />
            </button>
          ))}
        </div>
      </aside> */}

      {activeEvent && (
        <div className="game-modal-backdrop" onClick={() => setActiveEvent(null)}>
          <article
            className="game-modal-card game-panel game-panel--accent wuxia-event-modal"
            role="dialog"
            aria-modal="true"
            aria-label={activeEvent.title}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="game-panel__content">
              <div className="wuxia-event-modal__header">
                <div>
                  <p className="game-header-kicker">Sự kiện</p>
                  <h3 className="game-title wuxia-event-modal__title">{activeEvent.title}</h3>
                </div>
                <button
                  type="button"
                  className="game-button-ghost"
                  onClick={() => setActiveEvent(null)}
                >
                  Đóng
                </button>
              </div>

              <div className="wuxia-event-modal__body">
                <img
                  src="/app/redlock-mark.svg"
                  alt=""
                  className="wuxia-event-modal__logo"
                  loading="lazy"
                />
                <div>
                  <p className="wuxia-event-modal__subtitle">{activeEvent.subtitle}</p>
                  <p className="wuxia-event-modal__reward">{activeEvent.reward}</p>
                  <p className="game-copy">{activeEvent.detail}</p>
                </div>
              </div>
            </div>
          </article>
        </div>
      )}
    </>
  );
}

