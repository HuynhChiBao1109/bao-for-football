import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useT } from '@/i18n';
import { color, space } from '@/theme';
import type { StoryIssue } from '@/types';
import { Button, Notice, Sheet, Txt } from '@/ui';

/**
 * What the writers of story.md need to know: the sample chapters are showing,
 * or some lines of the file could not be read. Players rarely see either.
 */
export function AuthorNotes({ sample, issues }: { sample: boolean; issues: StoryIssue[] }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!sample && !issues.length) return null;

  const errors = issues.filter((item) => item.level === 'error').length;
  const warnings = issues.filter((item) => item.level === 'warning').length;

  return (
    <View style={styles.notes}>
      {sample ? <Notice>{t('modes.authorSample')}</Notice> : null}
      {issues.length ? (
        <>
          <Notice tone={errors ? 'error' : 'info'}>{t('modes.authorIssues', { errors, warnings })}</Notice>
          <Button label={t('modes.authorViewIssues')} variant="quiet" onPress={() => setOpen(true)} />
        </>
      ) : null}

      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title={t('modes.authorSheetTitle')}
        hint={t('modes.authorSheetHint', { errors, warnings })}
      >
        <View>
          {issues.map((item, index) => (
            <View key={`${item.line}-${index}`} style={styles.issue}>
              <Txt variant="smallStrong" tone={item.level === 'error' ? 'danger' : 'ash'}>
                {t(item.level === 'error' ? 'modes.authorIssueError' : 'modes.authorIssueWarning', {
                  line: item.line,
                })}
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
