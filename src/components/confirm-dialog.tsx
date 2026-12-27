import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FontSize, MinTouchTarget, MotorColors, Radii, Shadows, Spacing } from '@/constants/theme';

export interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  /** Destructive confirmations get the solid red button — the warned action. */
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * In-app styled confirmation dialog (backdrop + card) for destructive or
 * irreversible actions — replaces the platform Alert so the dialog speaks the
 * MotorCare visual language. Dismissing via the backdrop or the hardware back
 * button behaves exactly like pressing cancel.
 */
export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel,
  destructive,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      accessibilityViewIsModal
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <ThemedText type="smallBold" style={styles.title}>
            {title}
          </ThemedText>
          <ThemedText type="small" style={styles.message}>
            {message}
          </ThemedText>
          <View style={styles.actions}>
            <Pressable
              onPress={onCancel}
              accessibilityRole="button"
              style={({ pressed }) => [styles.button, styles.cancel, pressed && styles.pressed]}
            >
              <ThemedText type="smallBold" style={styles.cancelText}>
                {cancelLabel}
              </ThemedText>
            </Pressable>
            <Pressable
              onPress={onConfirm}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.button,
                destructive ? styles.confirmDestructive : styles.confirm,
                pressed && styles.pressed,
              ]}
            >
              <ThemedText type="smallBold" style={styles.confirmText}>
                {confirmLabel}
              </ThemedText>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 33, 38, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: MotorColors.surface,
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: MotorColors.border,
    padding: Spacing.four,
    gap: Spacing.three,
    ...Shadows.card,
  },
  title: {
    color: MotorColors.text,
    fontSize: FontSize.cardTitle,
  },
  message: {
    color: MotorColors.textSecondary,
    lineHeight: 20,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
    marginTop: Spacing.one,
  },
  button: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: MinTouchTarget,
    borderRadius: Radii.medium,
    borderWidth: 1,
  },
  cancel: {
    borderColor: MotorColors.border,
    backgroundColor: MotorColors.surface,
  },
  cancelText: {
    color: MotorColors.text,
  },
  confirm: {
    borderColor: MotorColors.action,
    backgroundColor: MotorColors.action,
  },
  confirmText: {
    color: MotorColors.surface,
  },
  // The warned action gets maximum visibility: solid dark red + white text.
  confirmDestructive: {
    borderColor: MotorColors.error,
    backgroundColor: MotorColors.error,
  },
  pressed: {
    opacity: 0.65,
  },
});
