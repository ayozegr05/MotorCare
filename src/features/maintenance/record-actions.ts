/**
 * Destructive record actions. Extracted from the screen so the confirmation
 * contract — cancel does nothing, confirm deletes, failure stays honest — is
 * unit-testable without rendering UI.
 */

import { Alert } from 'react-native';

export interface DeleteMaintenanceRecordDeps {
  /** Translator, e.g. `t` from useTranslation. */
  t: (key: string) => string;
  recordId: number;
  /** Persistence call, e.g. `deleteMaintenanceRecord` bound to the db. */
  deleteRecord: (id: number) => void;
  /** Runs after a successful delete — typically `router.back()`. */
  onDeleted: () => void;
  /** Runs when the delete throws — the screen shows a translated error. */
  onError: () => void;
}

/** Confirmation dialog for deleting one maintenance record. */
export function confirmDeleteMaintenanceRecord(deps: DeleteMaintenanceRecordDeps): void {
  const { t, recordId, deleteRecord, onDeleted, onError } = deps;
  Alert.alert(t('maintenance.deleteTitle'), t('maintenance.deleteMessage'), [
    { text: t('common.cancel'), style: 'cancel' },
    {
      text: t('common.delete'),
      style: 'destructive',
      onPress: () => {
        try {
          deleteRecord(recordId);
          onDeleted();
        } catch (error) {
          // Stay on screen and surface a translated, retryable error.
          console.error('Maintenance record delete failed', error);
          onError();
        }
      },
    },
  ]);
}
