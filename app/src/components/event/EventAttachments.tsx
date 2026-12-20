/**
 * Lampiran event (2.5.2) — rundown, brosur, materi dari Portal. Ketuk → dibuka di browser
 * dalam app. `terkunci` = jumlah lampiran khusus peserta yang belum boleh dilihat.
 */
import { Pressable, Text, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { useTranslation } from 'react-i18next';
import { ChevronRight, File, FileImage, FileSpreadsheet, FileText, Lock, Presentation } from 'lucide-react-native';

import { env } from '@/config/env';
import { gx } from '@/theme/gradient';
import type { EventLampiran } from '@/types/event';

const fileHref = (u: string) => (u.startsWith('http') ? u : `${env.apiBaseUrl}${u}`);
const sizeLabel = (b: number | null | undefined) =>
  !b ? '' : b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;

function iconFor(mime: string) {
  if (mime.startsWith('image/')) return FileImage;
  if (mime.includes('sheet') || mime.includes('excel')) return FileSpreadsheet;
  if (mime.includes('presentation') || mime.includes('powerpoint')) return Presentation;
  if (mime.includes('pdf') || mime.includes('word') || mime.startsWith('text/')) return FileText;
  return File;
}

function typeLabel(mime: string, name: string | null) {
  const ext = (name ?? '').split('.').pop();
  if (ext && ext.length <= 5 && name?.includes('.')) return ext.toUpperCase();
  if (mime.includes('pdf')) return 'PDF';
  if (mime.startsWith('image/')) return mime.slice(6).toUpperCase();
  return '';
}

export function EventAttachments({ files, terkunci }: { files: EventLampiran[]; terkunci: number }) {
  const { t } = useTranslation();
  return (
    <View className="bg-card rounded-2xl p-3 border border-neutral-100 gap-2">
      {files.map((f) => {
        const Icon = iconFor(f.fileMime);
        const meta = [typeLabel(f.fileMime, f.fileName), sizeLabel(f.fileSize)].filter(Boolean).join(' · ');
        return (
          <Pressable
            key={f.id}
            accessibilityRole="link"
            onPress={() => void WebBrowser.openBrowserAsync(fileHref(f.fileUrl)).catch(() => {})}
            className="flex-row items-center gap-3 rounded-xl p-2.5 bg-neutral-50 border border-neutral-100 active:opacity-70"
          >
            <View {...gx('w-10 h-10 rounded-xl bg-brand-500 items-center justify-center')}>
              <Icon size={18} color="#FFFFFF" />
            </View>
            <View className="flex-1 min-w-0">
              <View className="flex-row items-center gap-1.5 flex-wrap">
                <Text className="text-sm font-bold text-neutral-900 flex-shrink" numberOfLines={2}>
                  {f.nama}
                </Text>
                {f.visibilitas === 'PESERTA' ? (
                  <View className="flex-row items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-50 border border-amber-200">
                    <Lock size={10} color="#B45309" />
                    <Text className="text-[10px] font-semibold text-amber-700">{t('event.att_peserta')}</Text>
                  </View>
                ) : null}
              </View>
              {f.deskripsi ? (
                <Text className="text-xs text-neutral-600 mt-0.5" numberOfLines={3}>
                  {f.deskripsi}
                </Text>
              ) : null}
              {meta ? (
                <Text className="text-[11px] text-neutral-400 mt-0.5" numberOfLines={1}>
                  {meta}
                </Text>
              ) : null}
            </View>
            <ChevronRight size={16} color="#A3A3A3" />
          </Pressable>
        );
      })}
      {terkunci > 0 ? (
        <View className="flex-row items-center gap-2 rounded-xl p-3 bg-neutral-50 border border-dashed border-neutral-200">
          <Lock size={16} color="#737373" />
          <Text className="flex-1 text-xs text-neutral-600">{t('event.att_locked', { count: terkunci })}</Text>
        </View>
      ) : null}
    </View>
  );
}
