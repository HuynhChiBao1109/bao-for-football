import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { color, space } from '@/theme';
import type { StoryIssue } from '@/types';
import { Button, Notice, Sheet, Txt } from '@/ui';

/**
 * What the writers of story.md need to know: the sample chapters are showing,
 * or some lines of the file could not be read. Players rarely see either.
 */
export function AuthorNotes({ sample, issues }: { sample: boolean; issues: StoryIssue[] }) {
  const [open, setOpen] = useState(false);
  if (!sample && !issues.length) return null;

  const errors = issues.filter((item) => item.level === 'error').length;
  const warnings = issues.filter((item) => item.level === 'warning').length;

  return (
    <View style={styles.notes}>
      {sample ? (
        <Notice>
          story.md chưa có chương nào, nên đang hiện chương mẫu trong story.sample.md. Viết chương vào story.md theo hướng
          dẫn ở đầu file mẫu.
        </Notice>
      ) : null}
      {issues.length ? (
        <>
          <Notice tone={errors ? 'error' : 'info'}>
            story.md có {errors} lỗi, {warnings} cảnh báo. Màn bị lỗi được bỏ qua; màn chỉ có cảnh báo vẫn chơi được.
          </Notice>
          <Button label="Xem từng dòng lỗi" variant="quiet" onPress={() => setOpen(true)} />
        </>
      ) : null}

      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title="Lỗi trong story.md"
        hint={`${errors} lỗi, ${warnings} cảnh báo. Sửa trong story.md rồi mở lại Story.`}
      >
        <View>
          {issues.map((item, index) => (
            <View key={`${item.line}-${index}`} style={styles.issue}>
              <Txt variant="smallStrong" tone={item.level === 'error' ? 'danger' : 'ash'}>
                {item.level === 'error' ? 'Lỗi' : 'Cảnh báo'}, dòng {item.line}
                {item.stage ? ` (${item.stage})` : item.chapter ? ` (${item.chapter})` : ''}
              </Txt>
              <Txt variant="body">{item.message}</Txt>
            </View>
          ))}
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  notes: { paddingHorizontal: space.xl, gap: space.md },
  issue: { gap: 2, paddingVertical: space.md, borderBottomWidth: 1, borderBottomColor: color.line },
});
