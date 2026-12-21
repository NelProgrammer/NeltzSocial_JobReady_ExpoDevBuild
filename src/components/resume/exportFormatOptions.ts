import { MaterialCommunityIcons } from '@expo/vector-icons';

export type ExportFormatKey = 'pdf' | 'word_layout' | 'word_text' | 'google_docs';

export type ExportFormatOption =
  | { key: ExportFormatKey; kind: 'text'; text: string; label: string }
  | { key: ExportFormatKey; kind: 'icon'; icon: keyof typeof MaterialCommunityIcons.glyphMap; label: string };

/** Same semantics as mobile preview export row. */
export const MOBILE_EXPORT_FORMAT_OPTIONS: ExportFormatOption[] = [
  { key: 'pdf', kind: 'text', text: 'PDF', label: 'PDF' },
  { key: 'word_layout', kind: 'icon', icon: 'file-word', label: 'Word (Layout)' },
  { key: 'word_text', kind: 'icon', icon: 'file-document-outline', label: 'Word (Text)' },
  { key: 'google_docs', kind: 'icon', icon: 'google', label: 'Google Docs' },
];