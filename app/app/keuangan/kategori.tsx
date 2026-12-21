/** Catatan Keuangan — kelola kategori dompet (?dompet=…&jenis=…&add=1). */
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react-native';

import { TextInput } from '@/components/ui/ThemedTextInput';
import { Modal } from '@/components/ui/Modal';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { Button } from '@/components/ui/Button';
import { appAlert } from '@/components/ui/AppDialog';
import { useToast } from '@/components/ui/Toast';
import { createKategori, deleteKategori, getDompet, updateKategori, type JenisTx, type KeuKategori } from '@/api/keuangan';
import { KEU_ICON_KEYS, KEU_ICONS, KategoriIcon, KeuHeader, KeuTabs } from '@/components/keuangan/KeuBits';
import { ApiError } from '@/types/api';
import { goBack } from '@/utils/nav';
import { gx } from '@/theme/gradient';
import { nc } from '@/theme/ThemeRoot';

export default function KelolaKategori() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const showToast = useToast((s) => s.show);
  const p = useLocalSearchParams<{ dompet: string; jenis?: string; add?: string }>();
  const q = useQuery({ queryKey: ['keu', 'dompet', p.dompet], queryFn: () => getDompet(p.dompet), enabled: !!p.dompet });
  const d = q.data;
  const [jenis, setJenis] = useState<JenisTx>(p.jenis === 'MASUK' ? 'MASUK' : 'KELUAR');
  const [form, setForm] = useState<{ edit: KeuKategori | null } | null>(p.add === '1' ? { edit: null } : null);

  const onErr = (e: unknown) => showToast(e instanceof ApiError ? e.message : t('error.network'), 'error');
  const toggle = useMutation({
    mutationFn: (k: KeuKategori) => updateKategori(k.id, { isHidden: !k.isHidden }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['keu', 'dompet', p.dompet] }),
    onError: onErr,
  });
  const del = useMutation({
    mutationFn: (k: KeuKategori) => deleteKategori(k.id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['keu', 'dompet', p.dompet] });
      showToast(t('keu.category_deleted'), 'success');
    },
    onError: onErr,
  });

  const list = (d?.kategori ?? []).filter((k) => k.jenis === jenis);
  return (
    <View className="flex-1 bg-neutral-50">
      <KeuHeader title={t('keu.categories')} sub={d?.nama} onBack={() => goBack(router)} />
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 28, gap: 10 }}>
        <KeuTabs
          value={jenis}
          onChange={setJenis}
          options={[
            { value: 'KELUAR', label: t('keu.expense') },
            { value: 'MASUK', label: t('keu.income') },
          ]}
        />
        {!d ? (
          <ActivityIndicator color="#F97316" style={{ marginTop: 24 }} />
        ) : (
          <View className="bg-card border border-neutral-100 rounded-2xl px-3 py-1">
            {list.map((k, i) => (
              <View key={k.id} className={`flex-row items-center gap-2.5 py-2.5 ${i ? 'border-t border-neutral-100' : ''}`} style={k.isHidden ? { opacity: 0.5 } : undefined}>
                <KategoriIcon ikon={k.ikon} size={32} radius={10} />
                <View className="flex-1">
                  <Text className="text-[13px] font-bold text-neutral-900" numberOfLines={1}>
                    {k.nama}
                  </Text>
                  <Text className="text-[10.5px] text-neutral-500" numberOfLines={1}>
                    {[k.bawaan ? t('keu.default_cat') : k.dibuatOleh ? t('keu.made_by', { name: k.dibuatOleh.split(' ')[0] }) : null, k.isHidden ? t('keu.hidden') : null, t('keu.n_tx', { count: k.dipakai })]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
                {!k.bawaan ? (
                  <Pressable onPress={() => setForm({ edit: k })} className="w-8 h-8 items-center justify-center" accessibilityLabel={t('keu.edit')}>
                    <Pencil size={15} color={nc('#737373')} />
                  </Pressable>
                ) : null}
                <Pressable onPress={() => toggle.mutate(k)} className="w-8 h-8 items-center justify-center" accessibilityLabel={k.isHidden ? t('keu.show') : t('keu.hide')}>
                  {k.isHidden ? <Eye size={16} color={nc('#737373')} /> : <EyeOff size={16} color={nc('#737373')} />}
                </Pressable>
                {!k.bawaan ? (
                  <Pressable
                    onPress={() =>
                      appAlert(t('keu.delete_cat_title'), t('keu.delete_cat_body', { name: k.nama }), [
                        { text: t('common.cancel'), style: 'cancel' },
                        { text: t('keu.delete'), style: 'destructive', onPress: () => del.mutate(k) },
                      ])
                    }
                    className="w-8 h-8 items-center justify-center"
                    accessibilityLabel={t('keu.delete')}
                  >
                    <Trash2 size={15} color="#DC2626" />
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>
        )}
        <Text className="text-[11px] text-neutral-500 leading-4 px-1">{t('keu.categories_hint')}</Text>
        <Pressable onPress={() => setForm({ edit: null })} className="flex-row items-center justify-center gap-2 h-12 rounded-2xl bg-card border border-brand-200">
          <Plus size={16} color={nc('#C2410C')} />
          <Text className="text-[13px] font-bold text-brand-700">{t('keu.add_category')}</Text>
        </Pressable>
      </ScrollView>
      {form && d ? (
        <KategoriForm
          dompetId={d.id}
          jenis={form.edit?.jenis ?? jenis}
          edit={form.edit}
          onClose={() => setForm(null)}
          onSaved={(fromAdd) => {
            setForm(null);
            void qc.invalidateQueries({ queryKey: ['keu', 'dompet', p.dompet] });
            showToast(t('keu.saved'), 'success');
            // Dibuka dari layar Catat (tombol Tambah) → kembali ke sana.
            if (fromAdd && p.add === '1') goBack(router);
          }}
        />
      ) : null}
    </View>
  );
}

function KategoriForm({
  dompetId,
  jenis: jenis0,
  edit,
  onClose,
  onSaved,
}: {
  dompetId: string;
  jenis: JenisTx;
  edit: KeuKategori | null;
  onClose: () => void;
  onSaved: (fromAdd: boolean) => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const kbH = useKeyboardHeight();
  const showToast = useToast((s) => s.show);
  const [nama, setNama] = useState(edit?.nama ?? '');
  const [jenis, setJenis] = useState<JenisTx>(jenis0);
  const [ikon, setIkon] = useState(edit?.ikon ?? 'tag');
  const save = useMutation({
    mutationFn: () => (edit ? updateKategori(edit.id, { nama: nama.trim(), ikon }) : createKategori(dompetId, { nama: nama.trim(), jenis, ikon })),
    onSuccess: () => onSaved(!edit),
    onError: (e) => showToast(e instanceof ApiError ? e.message : t('error.network'), 'error'),
  });
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable className="flex-1 bg-black/40" onPress={onClose} />
      <View className="bg-card rounded-t-3xl px-4 pt-2.5" style={{ maxHeight: '90%', paddingBottom: (kbH > 0 ? kbH : insets.bottom) + 14 }}>
        <View className="w-10 h-1.5 rounded-full bg-neutral-300 self-center mb-2" />
        <Text className="text-[15px] font-extrabold text-neutral-900 mb-3">{edit ? t('keu.edit_category') : t('keu.new_category')}</Text>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 4 }}>
        <Text className="text-[11px] font-extrabold text-neutral-600 mb-1.5">{t('keu.name')}</Text>
        <View className="flex-row items-center bg-neutral-50 border border-neutral-200 rounded-2xl px-3">
          <TextInput
            value={nama}
            onChangeText={setNama}
            maxLength={40}
            autoFocus
            placeholder={t('keu.category_name_ph')}
            placeholderTextColor={nc('#A3A3A3')}
            className="flex-1 py-3 text-[13px] font-semibold text-neutral-900"
          />
          <Text className="text-[10px] text-neutral-400">{nama.length}/40</Text>
        </View>
        {!edit ? (
          <>
            <Text className="text-[11px] font-extrabold text-neutral-600 mb-1.5 mt-3">{t('keu.type')}</Text>
            <KeuTabs
              value={jenis}
              onChange={setJenis}
              options={[
                { value: 'KELUAR', label: t('keu.expense') },
                { value: 'MASUK', label: t('keu.income') },
              ]}
            />
          </>
        ) : null}
        <Text className="text-[11px] font-extrabold text-neutral-600 mb-1.5 mt-3">{t('keu.icon')}</Text>
        <View className="flex-row flex-wrap" style={{ rowGap: 8 }}>
          {KEU_ICON_KEYS.map((k) => {
            const Icon = KEU_ICONS[k]!;
            const on = k === ikon;
            return (
              <View key={k} style={{ width: `${100 / 7}%`, alignItems: 'center' }}>
                <Pressable onPress={() => setIkon(k)} {...gx(`w-10 h-10 rounded-xl items-center justify-center ${on ? 'bg-brand-500' : 'bg-neutral-100'}`)}>
                  <Icon size={17} color={on ? '#fff' : nc('#525252')} />
                </Pressable>
              </View>
            );
          })}
        </View>
        <View className="mt-4">
          <Button label={t('keu.save_category')} onPress={() => save.mutate()} loading={save.isPending} disabled={nama.trim().length < 2} fullWidth size="lg" />
        </View>
        </ScrollView>
      </View>
    </Modal>
  );
}
