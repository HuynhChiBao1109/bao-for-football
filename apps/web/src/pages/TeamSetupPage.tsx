import { useState, type FormEvent } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useCreateStarterTeamMutation } from '../hooks/useReference';
import { DEFAULT_CLUB_IMAGE } from '../lib/referenceImage';
import {
  MANAGER_NAME_MAX_LENGTH,
  TEAM_NAME_MAX_LENGTH,
  cleanTeamName,
  managerNameError,
  teamNameError,
} from '../lib/teamName';
import { OnboardingCinematic } from '../onboarding/OnboardingCinematic';
import { STARTER_CRESTS, crestUrl } from '../onboarding/crests';
import { hasSeenOnboarding, markOnboardingSeen } from '../onboarding/onboardingSeen';
import { startTutorialForNewTeam } from '../onboarding/tutorial/tutorialProgress';
import '../onboarding/teamSetup.css';

type SetupStep = 'logo' | 'name' | 'manager';

const STEPS: Array<{ key: SetupStep; label: string; title: string; copy: string }> = [
  {
    key: 'logo',
    label: 'Logo',
    title: 'Chọn logo CLB',
    copy: 'Logo hiện ở sảnh CLB và trên các trận của bạn.',
  },
  {
    key: 'name',
    label: 'Tên CLB',
    title: 'Đặt tên câu lạc bộ',
    copy: `3–${TEAM_NAME_MAX_LENGTH} ký tự: chữ, số, khoảng trắng và . ' - &. Tên này hiện trên bảng tỉ số.`,
  },
  {
    key: 'manager',
    label: 'Tên HLV',
    title: 'Tên của bạn, huấn luyện viên trưởng',
    copy: `2–${MANAGER_NAME_MAX_LENGTH} ký tự: chữ, khoảng trắng và . ' -. Câu chuyện sẽ gọi bạn bằng tên này.`,
  },
];

/**
 * logic.md 1.9 OB7: a new account (after the opening, OB1) builds its club in
 * three steps: crest, club name, manager name. Every new team gets the same
 * starter squad (OB8); the prologue and the guided tour follow on the hub.
 */
export function TeamSetupPage() {
  const { session, isAdmin } = useAuth();
  const userId = session?.user?.id ?? null;
  // logic.md 1.9 OB1: a new account sees the opening once before the set-up; admins never.
  const [showOpening, setShowOpening] = useState(() => !isAdmin && !hasSeenOnboarding(userId));
  const [step, setStep] = useState<SetupStep>('logo');
  const [logo, setLogo] = useState<string>(STARTER_CRESTS[0].slug);
  const [clubName, setClubName] = useState('');
  const [managerName, setManagerName] = useState('');
  const [touched, setTouched] = useState<Record<SetupStep, boolean>>({
    logo: false,
    name: false,
    manager: false,
  });
  const [error, setError] = useState('');
  const createTeam = useCreateStarterTeamMutation();

  const stepIndex = STEPS.findIndex((item) => item.key === step);
  const current = STEPS[stepIndex];
  const clubError = teamNameError(clubName);
  const managerError = managerNameError(managerName);
  const stepError = step === 'name' ? clubError : step === 'manager' ? managerError : null;
  const crest = STARTER_CRESTS.find((item) => item.slug === logo) ?? STARTER_CRESTS[0];

  function finishOpening() {
    markOnboardingSeen(userId);
    setShowOpening(false);
  }

  function goBack() {
    setError('');
    if (stepIndex > 0) setStep(STEPS[stepIndex - 1].key);
  }

  async function goNext(event?: FormEvent) {
    event?.preventDefault();
    setTouched((value) => ({ ...value, [step]: true }));
    if (stepError) return;
    if (step !== 'manager') {
      setStep(STEPS[stepIndex + 1].key);
      return;
    }
    if (clubError) {
      setStep('name');
      return;
    }
    setError('');
    try {
      await createTeam.mutateAsync({
        logo,
        name: cleanTeamName(clubName),
        managerName: cleanTeamName(managerName),
      });
      // logic.md 1.9 OB9 / TU1: the prologue and the tour start on the hub.
      startTutorialForNewTeam(userId);
      window.location.reload();
    } catch (cause) {
      setError((cause as Error).message);
    }
  }

  const showError = touched[step] ? stepError : null;
  const previewName = cleanTeamName(clubName) || 'Tên CLB của bạn';
  const previewManager = cleanTeamName(managerName) || 'Tên của bạn';

  return (
    <section className="team-setup-page team-setup-page--redlock">
      {showOpening ? <OnboardingCinematic onFinish={finishOpening} /> : null}

      <header className="team-setup-page__hero game-panel game-panel--accent p-5 sm:p-7">
        <div className="game-panel__content">
          <p className="game-header-kicker">Bắt đầu sự nghiệp</p>
          <h1 className="game-title mt-3 text-4xl font-bold text-white sm:text-5xl">
            Lập câu lạc bộ của bạn
          </h1>
          <p className="game-copy mt-3 max-w-3xl text-base sm:text-lg">
            Chọn logo, đặt tên CLB và tên của bạn. Đội khởi đầu được xếp sẵn, ngôi sao sẽ đến sau.
          </p>
          {!isAdmin ? (
            <button
              type="button"
              className="game-button-ghost mt-4"
              onClick={() => setShowOpening(true)}
            >
              Xem lại phần mở đầu
            </button>
          ) : null}
        </div>
      </header>

      <ol className="club-setup-steps" aria-label="Các bước lập CLB">
        {STEPS.map((item, index) => (
          <li
            key={item.key}
            data-active={item.key === step}
            data-done={index < stepIndex}
            aria-current={item.key === step ? 'step' : undefined}
          >
            <span>{index + 1}</span>
            {item.label}
          </li>
        ))}
      </ol>

      <div className="club-setup">
        <form className="club-setup__panel game-panel game-panel--soft" onSubmit={(event) => void goNext(event)}>
          <div className="game-panel__content">
            <p className="game-header-kicker">Bước {stepIndex + 1}</p>
            <h2 className="team-setup-section-title mt-2">{current.title}</h2>
            <p className="club-setup__copy">{current.copy}</p>

            {step === 'logo' ? (
              <div className="club-crest-grid" role="radiogroup" aria-label="Logo CLB">
                {STARTER_CRESTS.map((item) => (
                  <button
                    key={item.slug}
                    type="button"
                    role="radio"
                    aria-checked={item.slug === logo}
                    className="club-crest-option"
                    data-active={item.slug === logo}
                    onClick={() => setLogo(item.slug)}
                  >
                    <img src={crestUrl(item.slug)} alt="" width={64} height={64} />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            ) : step === 'name' ? (
              <label className="club-setup__field">
                <span className="game-field-label">Tên CLB</span>
                <input
                  className="game-input"
                  value={clubName}
                  maxLength={TEAM_NAME_MAX_LENGTH + 10}
                  autoComplete="off"
                  spellCheck={false}
                  autoFocus
                  placeholder="Ví dụ: Sao Đỏ Hà Nội"
                  aria-invalid={Boolean(showError)}
                  onChange={(event) => setClubName(event.target.value)}
                  onBlur={() => setTouched((value) => ({ ...value, name: true }))}
                />
              </label>
            ) : (
              <label className="club-setup__field">
                <span className="game-field-label">Tên huấn luyện viên</span>
                <input
                  className="game-input"
                  value={managerName}
                  maxLength={MANAGER_NAME_MAX_LENGTH + 10}
                  autoComplete="nickname"
                  spellCheck={false}
                  autoFocus
                  placeholder="Ví dụ: Lê Quang Huy"
                  aria-invalid={Boolean(showError)}
                  onChange={(event) => setManagerName(event.target.value)}
                  onBlur={() => setTouched((value) => ({ ...value, manager: true }))}
                />
              </label>
            )}

            {showError ? <p className="club-setup__error">{showError}</p> : null}
            {error ? <p className="game-notice game-notice--error mt-4">{error}</p> : null}

            <div className="club-setup__actions">
              {stepIndex > 0 ? (
                <button type="button" className="game-button-secondary" onClick={goBack}>
                  Quay lại
                </button>
              ) : (
                <span />
              )}
              <button
                type="submit"
                className="game-button-primary"
                disabled={createTeam.isPending}
              >
                {step !== 'manager' ? 'Tiếp' : createTeam.isPending ? 'Đang tạo đội...' : 'Tạo đội'}
              </button>
            </div>
          </div>
        </form>

        <aside className="club-setup__preview game-panel game-panel--accent" aria-label="Xem trước CLB">
          <div className="game-panel__content">
            <img
              className="club-setup__crest"
              src={crestUrl(crest.slug)}
              alt={`Logo ${crest.label}`}
              width={160}
              height={160}
              onError={(event) => {
                event.currentTarget.onerror = null;
                event.currentTarget.src = DEFAULT_CLUB_IMAGE;
              }}
            />
            <strong className="club-setup__name" data-empty={!cleanTeamName(clubName)}>
              {previewName}
            </strong>
            <span className="club-setup__manager" data-empty={!cleanTeamName(managerName)}>
              HLV {previewManager}
            </span>
          </div>
        </aside>
      </div>
    </section>
  );
}
