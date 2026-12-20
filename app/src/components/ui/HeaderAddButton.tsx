/**
 * Tombol tambah (+) di header (2.5.2): satu desain untuk semua halaman — bulatan 36 px
 * bergradien oranye, ikon + putih. `disabled` = abu-abu (mis. batas tercapai, tetap bisa
 * diketuk bila `onPress` menampilkan alasannya).
 */
import { Pressable } from 'react-native';
import { Plus } from 'lucide-react-native';

import { gx } from '@/theme/gradient';

export function HeaderAddButton({ onPress, label, disabled }: { onPress: () => void; label: string; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      {...gx(`w-9 h-9 rounded-full items-center justify-center ${disabled ? 'bg-neutral-300' : 'bg-brand-500'}`)}
    >
      <Plus size={20} color="#FFFFFF" />
    </Pressable>
  );
}
