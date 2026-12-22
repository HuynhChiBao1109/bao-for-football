import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Rect } from 'react-native-svg';
import { FORMATION_NAMES, FORMATION_SLOTS } from '@/lib/formations';
import { color, space } from '@/theme';
import { hapticTap, Icon, Sheet, Txt } from '@/ui';

const SKETCH_WIDTH = 46;
const SKETCH_HEIGHT = 60;

/** The shape of a formation at a glance: eleven dots on a small pitch. */
function FormationSketch({ formation }: { formation: string }) {
  return (
    <Svg width={SKETCH_WIDTH} height={SKETCH_HEIGHT}>
      <Rect x={0} y={0} width={SKETCH_WIDTH} height={SKETCH_HEIGHT} fill={color.grass} />
      <Rect x={0} y={0} width={SKETCH_WIDTH} height={SKETCH_HEIGHT / 2} fill={color.grassDark} />
      {FORMATION_SLOTS[formation].map((slot) => (
        <Circle
          key={slot.slotId}
          cx={(slot.x / 100) * SKETCH_WIDTH}
          cy={(slot.y / 100) * SKETCH_HEIGHT}
          r={3}
          fill={color.cyan}
        />
      ))}
    </Svg>
  );
}

/** "4-3-3" → "4 hậu vệ, 3 tiền vệ, 3 tiền đạo". */
function describe(formation: string) {
  const [defenders, midfielders, forwards] = formation.split('-');
  return `${defenders} hậu vệ, ${midfielders} tiền vệ, ${forwards} tiền đạo`;
}

export function FormationSheet({
  visible,
  current,
  onPick,
  onClose,
}: {
  visible: boolean;
  current: string;
  onPick: (formation: string) => void;
  onClose: () => void;
}) {
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Sơ đồ"
      hint="Đổi sơ đồ đưa mọi ô về chỗ mặc định. Cầu thủ đang đá chính được xếp vào ô hợp nhất."
    >
      <View accessibilityRole="radiogroup" accessibilityLabel="Sơ đồ chiến thuật">
        {FORMATION_NAMES.map((formation) => {
          const active = formation === current;
          return (
            <Pressable
              key={formation}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              accessibilityLabel={`${formation}, ${describe(formation)}`}
              onPress={() => {
                hapticTap();
                onPick(formation);
              }}
              style={({ pressed }) => [
                styles.row,
                active ? styles.rowActive : null,
                pressed ? styles.rowPressed : null,
              ]}
            >
              <FormationSketch formation={formation} />
              <View style={styles.text}>
                <Txt variant="h2">{formation}</Txt>
                <Txt variant="small" tone="ash">
                  {describe(formation)}
                </Txt>
              </View>
              {active ? <Icon name="check" size={24} tone="cyanInk" /> : null}
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    paddingVertical: space.md,
    paddingHorizontal: space.md,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
    borderLeftWidth: 3,
    borderLeftColor: 'transparent',
  },
  rowActive: { backgroundColor: color.cyanWash, borderLeftColor: color.cyan },
  rowPressed: { opacity: 0.6 },
  text: { flex: 1 },
});
