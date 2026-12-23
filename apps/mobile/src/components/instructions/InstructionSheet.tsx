/**
 * logic.md 7.8 IU1 / IU5: the sheet with one player's instructions. The lineup
 * screen opens it from a slot, the live match from its "Cá nhân" tab; each
 * gives its own footer and decides what a change means.
 */
import type { ComponentProps, ReactNode } from 'react';
import { useT } from '@/i18n';
import { displayPosition } from '@/lib/formations';
import { Sheet } from '@/ui';
import { InstructionControls } from './InstructionControls';

type InstructionSheetProps = ComponentProps<typeof InstructionControls> & {
  visible: boolean;
  onClose: () => void;
  /** Whose instructions: a new player starts the controls afresh. */
  playerId: number | string;
  name: string;
  /** Pinned under the controls: the action of the screen that opened the sheet. */
  footer?: ReactNode;
  /** Under the controls: what came of the last action. */
  children?: ReactNode;
};

export function InstructionSheet({
  visible,
  onClose,
  playerId,
  name,
  footer,
  children,
  ...controls
}: InstructionSheetProps) {
  const t = useT();
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('instructions.sheetTitle', { name })}
      hint={t('instructions.sheetHint', { position: displayPosition(controls.position) })}
      footer={footer}
    >
      <InstructionControls key={`${playerId}:${controls.position}`} {...controls} />
      {children}
    </Sheet>
  );
}
