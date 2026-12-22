/**
 * Choosing a player's shirt number (logic.md 6.6 UI3, SN6): every number from
 * 1 to 99, with the ones other players wear marked. A taken number is traded
 * with its holder, and the sheet says so before and after.
 */
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useChangeShirtNumber } from '@/hooks/useKit';
import { shirtNumberLabel } from '@/lib/kit';
import { color, radius, space } from '@/theme';
import type { UserPlayerCard } from '@/types';
import { Button, hapticSuccess, hapticTap, Notice, Sheet, Txt } from '@/ui';

const NUMBERS = Array.from({ length: 99 }, (_, index) => index + 1);
const CELL = 44;

type ShirtNumberSheetProps = {
  card: UserPlayerCard;
  /** The whole squad: who wears which number. */
  cards: UserPlayerCard[];
  visible: boolean;
  onClose: () => void;
  /** The change is stored; `message` says who wears what now. */
  onChanged: (message: string) => void;
};

export function ShirtNumberSheet({ card, cards, visible, onClose, onChanged }: ShirtNumberSheetProps) {
  const change = useChangeShirtNumber();
  const own = card.shirtNumber ?? null;
  const [picked, setPicked] = useState<number | null>(null);

  const holders = useMemo(() => {
    const byNumber = new Map<number, UserPlayerCard>();
    for (const item of cards) {
      if (item.userPlayerId !== card.userPlayerId && item.shirtNumber) byNumber.set(item.shirtNumber, item);
    }
    return byNumber;
  }, [card.userPlayerId, cards]);

  const holder = picked === null ? null : (holders.get(picked) ?? null);
  const explain =
    picked === null
      ? 'Chạm một số để chọn. Ô xám là số cầu thủ khác đang mặc.'
      : holder
        ? own
          ? `Số ${picked} đang là của ${holder.name}. Hai cầu thủ sẽ đổi số cho nhau: ${card.name} mặc số ${picked}, ${holder.name} mặc số ${own}.`
          : `Số ${picked} đang là của ${holder.name}. ${card.name} sẽ mặc số ${picked}, ${holder.name} nhận số trống kế tiếp.`
        : `Số ${picked} chưa có ai mặc.`;
  const action =
    picked === null ? 'Chọn một số' : holder ? `Đổi số với ${holder.name}` : `Nhận số ${picked}`;

  function close() {
    setPicked(null);
    change.reset();
    onClose();
  }

  function submit() {
    if (picked === null) return;
    change.mutate(
      { userPlayerId: card.userPlayerId, number: picked },
      {
        onSuccess: (result) => {
          hapticSuccess();
          const swapped = result.swappedWith;
          onChanged(
            swapped
              ? `Đã đổi số: ${card.name} mặc số ${shirtNumberLabel(result.shirtNumber)}, ${swapped.name} mặc số ${shirtNumberLabel(swapped.shirtNumber)}.`
              : `${card.name} đã nhận số ${shirtNumberLabel(result.shirtNumber)}.`,
          );
          setPicked(null);
          onClose();
        },
      },
    );
  }

  return (
    <Sheet
      visible={visible}
      onClose={close}
      title={`Số áo của ${card.name}`}
      hint={own ? `Đang mặc số ${own}. Mỗi số chỉ một cầu thủ trong đội được mặc.` : 'Chưa có số. Mỗi số chỉ một cầu thủ trong đội được mặc.'}
      tall
      footer={
        <View style={styles.footer}>
          <Notice>{explain}</Notice>
          {change.error ? <Notice tone="error">{change.error.message}</Notice> : null}
          <Button
            label={change.isPending ? 'Đang lưu số áo…' : action}
            size="lg"
            full
            disabled={picked === null || change.isPending}
            onPress={submit}
          />
        </View>
      }
    >
      <View accessibilityRole="radiogroup" style={styles.grid}>
        {NUMBERS.map((number) => {
          const mine = number === own;
          const selected = number === picked;
          const wornBy = holders.get(number);
          return (
            <Pressable
              key={number}
              accessibilityRole="radio"
              accessibilityState={{ selected, disabled: mine }}
              accessibilityLabel={
                mine
                  ? `Số ${number}, đang mặc`
                  : wornBy
                    ? `Số ${number}, ${wornBy.name} đang mặc`
                    : `Số ${number}, chưa có ai mặc`
              }
              disabled={mine || change.isPending}
              onPress={() => {
                hapticTap();
                change.reset();
                setPicked(number);
              }}
              style={[
                styles.cell,
                wornBy ? styles.cellTaken : null,
                mine ? styles.cellMine : null,
                selected ? styles.cellPicked : null,
              ]}
            >
              <Txt variant="figure" tone={mine ? 'ink' : wornBy ? 'ash' : 'ink'}>
                {number}
              </Txt>
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  footer: { gap: space.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  cell: {
    width: CELL,
    height: CELL,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: color.paper,
    backgroundColor: color.paper,
  },
  cellTaken: { backgroundColor: color.fog, borderColor: color.fog },
  // His own number is the cyan plane of this sheet.
  cellMine: { backgroundColor: color.cyan, borderColor: color.cyan },
  cellPicked: { borderColor: color.ink },
});
